import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { forgetDetected } from '@/features/autocapture/store';
import { updateWidget } from '@/features/widget';
import { ApiError, rawRequest, request } from './api';
import { clearLocalNotifications } from './localNotifications';
import { flushQueue, keepQueueFor, loadQueue } from './offline';
import { readJSON, removeJSON, writeJSON } from './persist';
import { clearCache, hydrateCache, setOnline } from './query';
import { clearPin } from './pin';
import { storage } from './storage';
import type { AuthResponse, User } from './types';
import { setDisplayDateFormat } from '@shared/dates';
import { setCycleDay } from '@shared/periods';
import { setAmountsHidden, setDisplayCurrency } from '@shared/money';

// Refresh token disimpan di SecureStore (Android/iOS) / localStorage (web).
// Access token (berlaku 15 menit) hanya di memori dan diperbarui otomatis.
const REFRESH_KEY = 'monex.refreshToken';
const ONBOARDED_KEY = 'monex.onboarded';
const USER_FILE = 'user';
const OWNER_FILE = 'owner';
/** Isian pribadi yang hanya ada di HP ini: tetap ada saat pengguna yang sama masuk lagi, dibuang bila akun lain yang masuk. */
const DEVICE_FILES = ['detected', 'detected-log', 'detect-rules', 'favorites', 'last-pick'];
const HIDE_AMOUNTS_KEY = 'monex.hideAmounts';

type Status = 'loading' | 'signedOut' | 'signedIn';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type Api = <T>(path: string, opts?: { method?: Method; body?: unknown }) => Promise<T>;
export type FetchRaw = (path: string, init?: RequestInit) => Promise<Response>;

type AuthContextValue = {
  status: Status;
  user: User | null;
  onboarded: boolean;
  completeOnboarding: () => void;
  /** Mode privasi per perangkat: nominal disamarkan di semua layar. */
  hideAmounts: boolean;
  toggleHideAmounts: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
  api: Api;
  fetchRaw: FetchRaw;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUserState] = useState<User | null>(null);
  // Mata uang & format tanggal dari profil berlaku untuk semua tampilan angka/tanggal.
  const setUser = useCallback((u: User | null) => {
    if (u) {
      setDisplayCurrency(u.currency);
      setDisplayDateFormat(u.dateFormat);
      setCycleDay(u.paydayDay);
      void writeJSON(USER_FILE, u); // dipakai untuk membuka aplikasi tanpa sinyal
    }
    setUserState(u);
  }, []);
  const [onboarded, setOnboarded] = useState(false);
  const [hideAmounts, setHideAmountsState] = useState(false);
  const setHideAmounts = useCallback((hidden: boolean) => {
    setAmountsHidden(hidden);
    setHideAmountsState(hidden);
  }, []);
  const accessToken = useRef<string | null>(null);
  const refreshing = useRef<Promise<boolean> | null>(null);

  const applySession = useCallback(async (res: AuthResponse) => {
    await keepQueueFor(res.user.id);
    const owner = await readJSON<string>(OWNER_FILE);
    if (owner !== res.user.id) {
      if (owner) {
        await Promise.all(DEVICE_FILES.map(removeJSON));
        forgetDetected();
      }
      await writeJSON(OWNER_FILE, res.user.id);
    }
    accessToken.current = res.accessToken;
    await storage.set(REFRESH_KEY, res.refreshToken);
    setUser(res.user);
    setStatus('signedIn');
  }, [setUser]);

  const signOutLocal = useCallback(async () => {
    accessToken.current = null;
    await storage.remove(REFRESH_KEY);
    await clearPin(); // PIN milik akun ini; pengguna berikutnya di HP ini tidak mewarisinya.
    await removeJSON(USER_FILE);
    // Saldo di widget dan pengingat tagihan tidak boleh tertinggal di layar HP setelah keluar.
    void updateWidget(null);
    clearLocalNotifications();
    clearCache();
    setUser(null);
    setStatus('signedOut');
  }, [setUser]);

  /** Satu proses refresh untuk semua permintaan yang gagal bersamaan. */
  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (!refreshing.current) {
      refreshing.current = (async () => {
        try {
          const token = await storage.get(REFRESH_KEY);
          if (!token) return false;
          await applySession(await request<AuthResponse>('/auth/refresh', { method: 'POST', body: { refreshToken: token } }));
          return true;
        } catch (e) {
          // Jaringan putus ≠ sesi tidak valid: jangan keluarkan pengguna karena offline.
          if (e instanceof ApiError && e.status === 401) await signOutLocal();
          return false;
        } finally {
          refreshing.current = null;
        }
      })();
    }
    return refreshing.current;
  }, [applySession, signOutLocal]);

  useEffect(() => {
    (async () => {
      setOnboarded((await storage.get(ONBOARDED_KEY)) === '1');
      setHideAmounts((await storage.get(HIDE_AMOUNTS_KEY)) === '1');
      await Promise.all([hydrateCache(), loadQueue()]);
      const cachedUser = (await storage.get(REFRESH_KEY)) ? await readJSON<User>(USER_FILE) : null;
      const refresh = refreshSession();
      // Server gratis butuh ±1 menit untuk bangun: bila ada data tersimpan, jangan tahan pengguna di layar muat.
      const ok = await (cachedUser ? Promise.race([refresh, new Promise<false>((r) => setTimeout(() => r(false), 4000))]) : refresh);
      if (ok) return;
      // Belum tersambung tapi sesi masih tersimpan: buka dengan data terakhir, masuk ulang otomatis saat online.
      if (cachedUser && (await storage.get(REFRESH_KEY))) {
        setOnline(false);
        setUser(cachedUser);
        setStatus((s) => (s === 'loading' ? 'signedIn' : s));
      } else setStatus((s) => (s === 'loading' ? 'signedOut' : s));
    })();
  }, [refreshSession, setHideAmounts, setUser]);

  const api = useCallback<Api>(
    async (path, opts = {}) => {
      try {
        return await request(path, { ...opts, token: accessToken.current });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401 && (await refreshSession())) {
          return request(path, { ...opts, token: accessToken.current });
        }
        throw e;
      }
    },
    [refreshSession],
  );

  const fetchRaw = useCallback<FetchRaw>(
    async (path, init = {}) => {
      try {
        return await rawRequest(path, init, accessToken.current);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401 && (await refreshSession())) return rawRequest(path, init, accessToken.current);
        throw e;
      }
    },
    [refreshSession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      onboarded,
      completeOnboarding: () => {
        setOnboarded(true);
        void storage.set(ONBOARDED_KEY, '1');
      },
      hideAmounts,
      toggleHideAmounts: () => {
        setHideAmounts(!hideAmounts);
        void storage.set(HIDE_AMOUNTS_KEY, hideAmounts ? '0' : '1');
      },
      login: async (email, password) => {
        await applySession(await request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } }));
      },
      register: async (name, email, password) => {
        await applySession(await request<AuthResponse>('/auth/register', { method: 'POST', body: { name, email, password } }));
      },
      logout: async () => {
        // Kirim dulu transaksi yang dicatat offline agar tidak hilang saat keluar.
        await flushQueue(api).catch(() => undefined);
        const token = await storage.get(REFRESH_KEY);
        if (token) await request('/auth/logout', { method: 'POST', body: { refreshToken: token } }).catch(() => undefined);
        await signOutLocal();
      },
      setUser,
      api,
      fetchRaw,
    }),
    [status, user, onboarded, hideAmounts, setHideAmounts, applySession, signOutLocal, api, fetchRaw, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus di dalam AuthProvider');
  return ctx;
}

export function useApi() {
  return useAuth().api;
}

export function useFetchRaw() {
  return useAuth().fetchRaw;
}

/** Pesan error ramah untuk ditampilkan (termasuk error validasi per kolom). */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Terjadi kesalahan. Silakan coba lagi.';
}

export function fieldErrors(e: unknown): Record<string, string> {
  if (!(e instanceof ApiError) || !Array.isArray(e.details)) return {};
  const out: Record<string, string> = {};
  for (const d of e.details as { path: string; message: string }[]) if (d.path && !out[d.path]) out[d.path] = d.message;
  return out;
}
