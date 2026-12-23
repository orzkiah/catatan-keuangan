// Antrean transaksi yang dicatat tanpa sinyal. Disimpan di HP, dikirim otomatis begitu server terjangkau.
// Aman dikirim ulang: tiap transaksi membawa clientRequestId sehingga server tidak membuat duplikat.
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { todayJakarta } from '@shared/dates';
import { request } from './api';
import type { useApi } from './auth';
import { readJSON, removeJSON, writeJSON } from './persist';
import { invalidateAll, isOnline, setOnline } from './query';

export type Pending = { id: string; path: string; body: unknown; label: string; at: number; owner: string };

const FILE = 'pending';
let queue: Pending[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const save = () => writeJSON(FILE, queue);

export async function loadQueue() {
  queue = (await readJSON<Pending[]>(FILE)) ?? [];
  emit();
}

/**
 * Antrean tidak dihapus saat keluar (mis. sesi kedaluwarsa saat offline) agar transaksi tidak hilang.
 * Saat masuk, antrean milik akun lain dibuang; milik akun yang sama dikirim seperti biasa.
 */
export async function keepQueueFor(userId: string) {
  if (!queue.some((q) => q.owner !== userId)) return;
  queue = queue.filter((q) => q.owner === userId);
  if (queue.length) await save();
  else await removeJSON(FILE);
  emit();
}

export async function enqueue(p: Omit<Pending, 'at'>) {
  queue = [...queue.filter((q) => q.id !== p.id), { ...p, at: Date.now() }];
  await save();
  emit();
  setOnline(false); // masuk antrean berarti server baru saja tidak terjangkau
}

export function usePending(): Pending[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => queue,
  );
}

/** Galat yang berarti "belum terhubung" (bukan data ditolak server). */
export const isNetworkError = (e: unknown) => (e as { status?: number } | null)?.status === 0;

let flushing = false;
type Api = ReturnType<typeof useApi>;

/** Jawaban yang berarti datanya sendiri ditolak. Selain ini (sesi habis, terlalu sering, server galat) transaksinya disimpan dan dicoba lagi. */
const REJECTED = [400, 404, 409, 413, 422];

/** Kirim antrean satu per satu. Berhenti bila belum bisa mengirim; data yang ditolak server dibuang agar tidak macet. */
export async function flushQueue(api: Api): Promise<{ sent: number; rejected: Pending[] }> {
  const out = { sent: 0, rejected: [] as Pending[] };
  if (flushing || !queue.length) return out;
  flushing = true;
  try {
    for (const item of [...queue]) {
      try {
        await api(item.path, { method: 'POST', body: item.body });
        out.sent++;
      } catch (e) {
        const status = (e as { status?: number }).status ?? 0;
        if (status >= 500) continue; // satu transaksi yang bermasalah di server tidak menahan yang lain
        if (!REJECTED.includes(status)) break;
        out.rejected.push(item);
      }
      queue = queue.filter((q) => q.id !== item.id);
      await save();
      emit();
    }
  } finally {
    flushing = false;
  }
  return out;
}

/**
 * Pasang sekali di layout aplikasi. Saat offline, cek server tiap 20 detik; begitu terhubung,
 * kirim antrean dan muat ulang semua data.
 */
export function OfflineSync({ api, onResult }: { api: Api; onResult: (r: { sent: number; rejected: Pending[] }) => void }) {
  useEffect(() => {
    let day = todayJakarta();
    const tick = async () => {
      // Hari berganti selagi aplikasi terbuka: periode, saldo, dan jatuh tempo dimuat ulang.
      if (day !== todayJakarta()) {
        day = todayJakarta();
        invalidateAll();
      }
      if (!isOnline() || queue.length) {
        try {
          await request('/health');
        } catch {
          setOnline(false);
          return;
        }
        const wasOffline = !isOnline();
        setOnline(true);
        const r = await flushQueue(api);
        if (r.sent || r.rejected.length) onResult(r);
        if (wasOffline || r.sent) invalidateAll();
      }
    };
    void tick();
    const t = setInterval(tick, 20_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void tick());
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [api, onResult]);
  return null;
}
