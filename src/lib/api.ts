// Klien API REST. Alamat server diatur lewat EXPO_PUBLIC_API_URL (lihat .env.example).
// Di HP fisik, gunakan IP komputer di jaringan Wi-Fi yang sama, bukan localhost.

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
};

/** Batas tunggu satu permintaan. Server gratis (Render) butuh ±50 detik untuk bangun dari tidur. */
const TIMEOUT_MS = 75_000;

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  opts.signal?.addEventListener('abort', () => ctrl.abort());
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    });
    text = await res.text(); // sinyal bisa putus di tengah jawaban: tetap galat jaringan
  } catch {
    throw ctrl.signal.aborted && !opts.signal?.aborted
      ? new ApiError(0, 'TIMEOUT', 'Server belum merespons. Coba lagi sebentar lagi.')
      : new ApiError(0, 'NETWORK_ERROR', 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
  } finally {
    clearTimeout(timer);
  }

  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'HTTP_ERROR', err?.message ?? `Permintaan gagal (${res.status}).`, err?.details);
  }
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Permintaan mentah (berkas/unggahan). Mengembalikan Response; error HTTP diubah menjadi ApiError. */
export async function rawRequest(path: string, init: RequestInit = {}, token?: string | null): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers: { ...(init.headers as Record<string, string>), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
  }
  if (!res.ok) {
    const data = safeJson(await res.text().catch(() => '')) as { error?: { code?: string; message?: string; details?: unknown } } | null;
    throw new ApiError(res.status, data?.error?.code ?? 'HTTP_ERROR', data?.error?.message ?? `Permintaan gagal (${res.status}).`, data?.error?.details);
  }
  return res;
}
