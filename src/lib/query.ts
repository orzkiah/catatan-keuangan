// Cache data sederhana: setiap query punya kunci (mis. "transactions?page=1").
// Setelah tambah/edit/hapus, panggil invalidate(['transactions', 'dashboard', ...]) dan semua layar
// yang memakai kunci berawalan itu otomatis memuat ulang — dashboard, daftar, dan akun selalu sinkron.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { readJSON, removeJSON, writeJSON } from './persist';

type Entry = { data?: unknown; error?: unknown; updatedAt: number; version: number };

const cache = new Map<string, Entry>();
const listeners = new Set<() => void>();
const inflight = new Set<string>();
let globalVersion = 0;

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
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => globalVersion,
  );
  return online;
}

/** Tandai kunci yang diawali salah satu prefix sebagai basi, lalu muat ulang di layar yang aktif. */
export function invalidate(prefixes: string[]) {
  for (const key of cache.keys()) {
    if (prefixes.some((p) => key === p || key.startsWith(`${p}?`) || key.startsWith(`${p}/`))) {
      const e = cache.get(key)!;
      cache.set(key, { ...e, version: -1 });
    }
  }
  emit();
}

export function clearCache() {
  cache.clear();
  void removeJSON(CACHE_FILE);
  emit();
}

/** Tandai semua data kedaluwarsa (mis. setelah ganti mata uang/format tanggal agar semua layar digambar ulang). */
export function invalidateAll() {
  for (const [key, e] of cache) cache.set(key, { ...e, version: -1 });
  emit();
}

export const ALL_FINANCE_KEYS = ['transactions', 'calendar', 'recurring', 'dashboard', 'accounts', 'categories', 'tags', 'budgets', 'notifications', 'savings', 'debts'];

export function useQuery<T>(key: string | null, fetcher: () => Promise<T>) {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => globalVersion,
  );
  const entry = key ? cache.get(key) : undefined;
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const run = useCallback(async () => {
    if (!key || inflight.has(key)) return;
    inflight.add(key);
    emit();
    try {
      const data = await fetcherRef.current();
      cache.set(key, { data, updatedAt: Date.now(), version: 1 });
      setOnline(true);
      persistSoon();
    } catch (error) {
      if ((error as { status?: number }).status === 0) setOnline(false);
      const prev = cache.get(key);
      cache.set(key, { data: prev?.data, error, updatedAt: Date.now(), version: 1 });
    } finally {
      inflight.delete(key);
      emit();
    }
  }, [key]);

  const stale = !!key && (!entry || entry.version === -1);
  useEffect(() => {
    // Memuat data adalah sinkronisasi dengan sistem eksternal (server); status disimpan di cache bersama.
    if (stale) queueMicrotask(() => void run());
  }, [stale, run]);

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
