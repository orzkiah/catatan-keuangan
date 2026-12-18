// Transaksi terdeteksi dari notifikasi bank/e-wallet (Android). Disimpan di HP sampai dicatat atau diabaikan.
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { isTransferPair, parseBankNotif, WATCH_PREFIXES, type NotifGuess, type RawNotif } from '@shared/bankNotif';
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

/** Diagnosa: notifikasi bank/e-wallet terakhir yang sampai ke Rupialog dan hasil bacanya. */
export type LogEntry = { pkg: string; title: string; text: string; at: number; result: 'saved' | 'skipped' | 'dupe' | 'paired' };
const LOG_FILE = 'detected-log';
let log: LogEntry[] = [];
const logListeners = new Set<() => void>();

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
    log = (await readJSON<LogEntry[]>(LOG_FILE)) ?? [];
    rules = (await readJSON<Record<string, Rule>>(RULES_FILE)) ?? {};
    loaded = true;
    emit();
  }
  if (!reader) return;
  try {
    // Selalu kirim daftar aplikasi: layanan hanya menyimpan notifikasi dari aplikasi di daftar ini.
    reader.setWatch(WATCH_PREFIXES);
  } catch {
    return;
  }
  if (!autoCaptureEnabled()) return;
  let raw: RawNotif[] = [];
  try {
    raw = JSON.parse(reader.takePending()) as RawNotif[];
  } catch {
    return;
  }
  const fresh: Detected[] = [];
  const entries: LogEntry[] = [];
  let paired = false;
  for (const n of raw) {
    const g = parseBankNotif(n);
    const id = g ? `${n.pkg}:${n.at}:${g.amount}` : '';
    const dupe = !!g && (items.some((i) => i.id === id) || fresh.some((i) => i.id === id));
    // Keluar dari satu aplikasi + masuk ke aplikasi lain, nominal sama: satu transfer antar-akun sendiri.
    const mate = g && !dupe ? [...fresh, ...items].find((i) => (!i.otherBrand || i.otherBrand === g.brand) && (!g.otherBrand || g.otherBrand === i.brand) && isTransferPair(i, { ...g, at: n.at })) : undefined;
    entries.push({ pkg: n.pkg, title: n.title, text: n.text.slice(0, 300), at: n.at, result: !g ? 'skipped' : dupe ? 'dupe' : mate ? 'paired' : 'saved' });
    if (!g || dupe) continue;
    if (mate) {
      if (mate.type === 'INCOME') Object.assign(mate, { type: 'EXPENSE', otherBrand: mate.brand, brand: g.brand, counterpart: g.counterpart ?? mate.counterpart });
      else mate.otherBrand = g.brand;
      mate.raw = `${mate.raw}\n${n.title} — ${n.text}`.slice(0, 400);
      paired = true;
      continue;
    }
    const d = new Date(n.at || Date.now());
    fresh.push({ ...g, id, pkg: n.pkg, at: n.at, date: todayJakarta(d), time: nowTimeJakarta(d), raw: `${n.title} — ${n.text}`.slice(0, 300) });
  }
  if (entries.length) {
    log = [...entries.reverse(), ...log].slice(0, 20);
    await writeJSON(LOG_FILE, log);
    logListeners.forEach((l) => l());
  }
  if (!fresh.length && !paired) return;
  items = [...fresh.reverse(), ...items].slice(0, MAX);
  await save();
  emit();
}

/** Pilihan pengguna untuk penerima/petunjuk yang sama, dipakai lagi lain kali (nama & kategori). */
export type Rule = { name: string; categoryId: string | null; subcategoryId: string | null };
const RULES_FILE = 'detect-rules';
let rules: Record<string, Rule> = {};

export function ruleKeyOf(d: Pick<Detected, 'type' | 'counterpart' | 'hint' | 'brand'>): string {
  const who = (d.counterpart ?? d.hint ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return `${d.type}:${who || `bank ${d.brand ?? ''}`}`;
}

export const ruleFor = (key: string): Rule | undefined => rules[key];

export async function saveRule(key: string, rule: Rule) {
  rules = { ...rules, [key]: rule };
  await writeJSON(RULES_FILE, rules);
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

export function useDetectedLog(): LogEntry[] {
  return useSyncExternalStore(
    (l) => {
      logListeners.add(l);
      return () => logListeners.delete(l);
    },
    () => log,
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
