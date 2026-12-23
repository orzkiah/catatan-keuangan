// Cache data sederhana: setiap query punya kunci (mis. "transactions?page=1").
// Setelah tambah/edit/hapus, panggil invalidate(['transactions', 'dashboard', ...]) dan semua layar
// yang memakai kunci berawalan itu otomatis memuat ulang — dashboard, daftar, dan akun selalu sinkron.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { readJSON, removeJSON, writeJSON } from './persist';

type Entry = { data?: unknown; error?: unknown; updatedAt: number; version: number };

const cache = new Map<string, Entry>();
const listeners = new Set<() => void>();
/** Permintaan yang sedang berjalan → true bila datanya berubah selagi dimuat (jawabannya sudah basi, muat sekali lagi). */
let inflight = new Map<string, boolean>();
let globalVersion = 0;
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

function emit() {
  globalVersion++;
  listeners.forEach((l) => l());
}

// Mode tanpa sinyal: data terakhir disimpan di HP dan ditampilkan saat aplikasi dibuka tanpa koneksi,
// lalu dimuat ulang dari server begitu terhubung.
const CACHE_FILE = 'cache';
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persistSoon() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const out: Record<string, unknown> = {};
    for (const [k, e] of cache) if (e.data !== undefined) out[k] = e.data;
    void writeJSON(CACHE_FILE, out);
  }, 1000);
}

/** Muat cache tersimpan (sekali saat aplikasi dibuka). Semua ditandai basi agar dimuat ulang bila online. */
export async function hydrateCache() {
  const saved = await readJSON<Record<string, unknown>>(CACHE_FILE);
  if (!saved) return;
  for (const [k, data] of Object.entries(saved)) if (!cache.has(k)) cache.set(k, { data, updatedAt: 0, version: -1 });
  emit();
}

/** Status koneksi terakhir: false bila permintaan terakhir gagal karena jaringan. */
let online = true;
export function setOnline(v: boolean) {
  if (online === v) return;
  online = v;
  emit();
}
export const isOnline = () => online;
export function useOnline() {
  useSyncExternalStore(subscribe, () => globalVersion);
  return online;
}

/** Tandai kunci yang diawali salah satu prefix sebagai basi, lalu muat ulang di layar yang aktif. */
export function invalidate(prefixes: string[]) {
  markStale((key) => prefixes.some((p) => key === p || key.startsWith(`${p}?`) || key.startsWith(`${p}/`)));
}

function markStale(match: (key: string) => boolean) {
  for (const [key, e] of cache) if (match(key)) cache.set(key, { ...e, version: -1 });
  for (const key of inflight.keys()) if (match(key)) inflight.set(key, true);
  emit();
}

export function clearCache() {
  cache.clear();
  inflight = new Map(); // jawaban yang masih di jalan milik akun/data sebelumnya: diabaikan
  void removeJSON(CACHE_FILE);
  emit();
}

/** Tandai semua data kedaluwarsa (mis. setelah ganti mata uang/format tanggal agar semua layar digambar ulang). */
export function invalidateAll() {
  markStale(() => true);
}

export const ALL_FINANCE_KEYS = ['transactions', 'calendar', 'recurring', 'dashboard', 'accounts', 'categories', 'tags', 'budgets', 'notifications', 'savings', 'debts', 'reports'];

export function useQuery<T>(key: string | null, fetcher: () => Promise<T>) {
  'use no memo'; // membaca cache di luar React saat render; React Compiler akan membekukan hasilnya
  const version = useSyncExternalStore(subscribe, () => globalVersion);
  const entry = key ? cache.get(key) : undefined;
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const run = useCallback(async () => {
    if (!key || inflight.has(key)) return;
    const mine = inflight;
    mine.set(key, false);
    emit();
    let data: unknown;
    let error: unknown;
    try {
      data = await fetcherRef.current();
      setOnline(true);
    } catch (e) {
      error = e;
      if ((e as { status?: number }).status === 0) setOnline(false);
    }
    if (mine !== inflight) return;
    cache.set(key, { data: error ? cache.get(key)?.data : data, error, updatedAt: Date.now(), version: mine.get(key) ? -1 : 1 });
    mine.delete(key);
    if (!error) persistSoon();
    emit();
  }, [key]);

  const stale = !!key && (!entry || entry.version === -1);
  useEffect(() => {
    // Memuat data adalah sinkronisasi dengan sistem eksternal (server); status disimpan di cache bersama.
    if (stale) queueMicrotask(() => void run());
  }, [stale, run, version]);

  const loading = !!key && inflight.has(key);
  return {
    data: entry?.data as T | undefined,
    error: entry?.error as Error | undefined,
    loading: loading || (stale && !entry?.data),
    refreshing: loading && !!entry?.data,
    refetch: run,
  };
}

/** Bangun query string dari objek, abaikan nilai kosong. */
export function qs(params: Record<string, string | number | boolean | null | undefined | string[]>) {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : String(v))}`);
  }
  return parts.length ? `?${parts.join('&')}` : '';
}
