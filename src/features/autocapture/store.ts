// Transaksi terdeteksi dari notifikasi bank/e-wallet (Android). Disimpan di HP sampai dicatat atau diabaikan.
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { parseBankNotif, WATCH_PREFIXES, type NotifGuess, type RawNotif } from '@shared/bankNotif';
import { nowTimeJakarta, todayJakarta } from '@shared/dates';
import { readJSON, writeJSON } from '@/lib/persist';
import reader from '../../../modules/notif-reader';

export type Detected = NotifGuess & { id: string; pkg: string; at: number; date: string; time: string; raw: string };

const FILE = 'detected';
const MAX = 50;
let items: Detected[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const save = () => writeJSON(FILE, items);

/** Modul native ada (APK baru di Android)? */
export const autoCaptureSupported = !!reader;

export function autoCaptureEnabled(): boolean {
  try {
    return !!reader?.isEnabled();
  } catch {
    return false;
  }
}

export function openAutoCaptureSettings() {
  reader?.openSettings();
}

/** Ambil notifikasi yang terkumpul di layanan native, urai, lalu tambahkan ke daftar terdeteksi. */
export async function syncDetected() {
  if (!loaded) {
    items = (await readJSON<Detected[]>(FILE)) ?? [];
    loaded = true;
    emit();
  }
  if (!reader || !autoCaptureEnabled()) return;
  let raw: RawNotif[] = [];
  try {
    reader.setWatch(WATCH_PREFIXES);
    raw = JSON.parse(reader.takePending()) as RawNotif[];
  } catch {
    return;
  }
  const fresh: Detected[] = [];
  for (const n of raw) {
    const g = parseBankNotif(n);
    if (!g) continue;
    const id = `${n.pkg}:${n.at}:${g.amount}`;
    if (items.some((i) => i.id === id) || fresh.some((i) => i.id === id)) continue;
    const d = new Date(n.at || Date.now());
    fresh.push({ ...g, id, pkg: n.pkg, at: n.at, date: todayJakarta(d), time: nowTimeJakarta(d), raw: `${n.title} — ${n.text}`.slice(0, 300) });
  }
  if (!fresh.length) return;
  items = [...fresh.reverse(), ...items].slice(0, MAX);
  await save();
  emit();
}

/** Selesai: sudah dicatat atau diabaikan. */
export async function resolveDetected(id: string) {
  if (!items.some((i) => i.id === id)) return;
  items = items.filter((i) => i.id !== id);
  await save();
  emit();
}

export function useDetected(): Detected[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => items,
  );
}

/** Pasang sekali di layout: ambil notifikasi baru saat aplikasi dibuka atau kembali aktif. */
export function AutoCaptureSync() {
  useEffect(() => {
    void syncDetected();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void syncDetected());
    return () => sub.remove();
  }, []);
  return null;
}
