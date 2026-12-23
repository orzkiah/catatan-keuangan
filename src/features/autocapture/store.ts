// Transaksi terdeteksi dari notifikasi bank/e-wallet (Android). Disimpan di HP sampai dicatat atau diabaikan.
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { addNotifs, rereadDetected, WATCH_PREFIXES, type Detected, type NotifLog, type RawNotif } from '@shared/bankNotif';
import { readJSON, writeJSON } from '@/lib/persist';
import reader from '../../../modules/notif-reader';

export type { Detected };

const FILE = 'detected';
const LOG_FILE = 'detected-log';
let items: Detected[] = [];
/** Diagnosa: notifikasi bank/e-wallet terakhir yang sampai ke Rupialog dan hasil bacanya. */
let log: NotifLog[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Modul native ada (APK baru di Android)? */
export const autoCaptureSupported = !!reader;

function allowed(): boolean {
  try {
    return !!reader?.isEnabled();
  } catch {
    return false;
  }
}

export function openAutoCaptureSettings() {
  reader?.openSettings();
}

/** stuck = izinnya ada, tapi Android memutus layanannya (biasanya penghemat baterai): selama itu tidak ada yang tercatat. */
export type CaptureStatus = 'off' | 'on' | 'stuck';
let status: CaptureStatus = allowed() ? 'on' : 'off';
let downSince = 0;
let triedAt = 0;

function checkStatus() {
  const now = Date.now();
  const on = allowed();
  // APK lama tidak punya isConnected; di sana hanya izinnya yang bisa diperiksa.
  const down = on && reader?.isConnected?.() === false;
  downSince = down ? downSince || now : 0;
  const downFor = down ? now - downSince : 0;
  // Sesudah aplikasi dibuka, Android sendiri butuh sebentar untuk menyambung. Lewat dari itu diminta; baru disebut putus bila tetap gagal.
  if (downFor > 3_000 && now - triedAt > 60_000) {
    triedAt = now;
    reader?.reconnect?.();
  }
  const next = !on ? 'off' : downFor > 10_000 ? 'stuck' : 'on';
  if (next === status) return;
  status = next;
  emit();
}

let running: Promise<void> | null = null;
/**
 * Ambil notifikasi yang terkumpul di layanan native, urai, lalu tambahkan ke daftar terdeteksi.
 * Satu jalur saja: dua panggilan bersamaan saat aplikasi dibuka bisa menimpa draf baru dengan isi berkas lama.
 */
export function syncDetected(): Promise<void> {
  running ??= sync().finally(() => (running = null));
  return running;
}

async function sync() {
  if (!loaded) {
    const [i, l, r] = await Promise.all([readJSON<Detected[]>(FILE), readJSON<NotifLog[]>(LOG_FILE), readJSON<Record<string, Rule>>(RULES_FILE)]);
    if (!loaded) [items, log, rules] = [rereadDetected(i ?? []), l ?? [], r ?? {}];
    loaded = true;
    emit();
    try {
      // Layanan hanya menyimpan notifikasi dari aplikasi di daftar ini; dikirim dari JS agar bisa diperbarui lewat OTA.
      reader?.setWatch(WATCH_PREFIXES);
    } catch {
      return;
    }
  }
  let raw: RawNotif[] = [];
  try {
    checkStatus();
    if (reader && status !== 'off') raw = JSON.parse(reader.takePending()) as RawNotif[];
  } catch {
    return;
  }
  if (!raw.length) return;
  ({ items, log } = addNotifs(raw, items, log));
  emit();
  await Promise.all([writeJSON(FILE, items), writeJSON(LOG_FILE, log)]);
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
  emit();
  await writeJSON(FILE, items);
}

/** Akun lain masuk di HP ini: draf, riwayat, dan kebiasaan pemilik sebelumnya tidak ikut. Berkasnya dihapus di lib/auth. */
export function forgetDetected() {
  [items, log, rules, loaded] = [[], [], {}, true];
  try {
    reader?.setWatch(WATCH_PREFIXES);
    reader?.takePending();
  } catch {
    // Modul lama/rusak: tidak ada antrean yang perlu dibuang.
  }
  emit();
}

export const useDetected = () => useSyncExternalStore(subscribe, () => items);
export const useDetectedLog = () => useSyncExternalStore(subscribe, () => log);
export const useAutoCaptureStatus = () => useSyncExternalStore(subscribe, () => status);

/** Pasang sekali di layout: ambil notifikasi baru saat aplikasi dibuka, kembali aktif, dan selama terbuka. */
export function AutoCaptureSync() {
  useEffect(() => {
    void syncDetected();
    if (!reader) return;
    const tick = () => {
      if (AppState.currentState === 'active') void syncDetected();
    };
    const sub = AppState.addEventListener('change', tick);
    const timer = setInterval(tick, 5_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);
  return null;
}
