// Mengurai notifikasi aplikasi bank/e-wallet menjadi draf transaksi.
// Format tiap aplikasi berbeda dan bisa berubah: heuristiknya umum, hasilnya selalu dikonfirmasi pengguna dulu.
import { parseMoney } from './receipt';

/**
 * Kunci merek (sama dengan katalog logo akun) → awalan bagian nama paket aplikasinya.
 * Urutan penting: yang lebih spesifik dulu (blu = "bcadigital" sebelum BCA).
 */
export const BANK_APPS: { key: string; prefixes: string[] }[] = [
  { key: 'blu', prefixes: ['bcadigital'] },
  { key: 'bca', prefixes: ['bca', 'klikbca'] },
  { key: 'mandiri', prefixes: ['bmri', 'mandiri', 'livin'] },
  { key: 'bri', prefixes: ['bri', 'brimo'] },
  { key: 'bni', prefixes: ['bni', 'wondr'] },
  { key: 'bsi', prefixes: ['bankbsi', 'bsm', 'bsi'] },
  { key: 'cimb', prefixes: ['cimb', 'octo'] },
  { key: 'permata', prefixes: ['permata'] },
  { key: 'btn', prefixes: ['btn'] },
  { key: 'jago', prefixes: ['jago'] },
  { key: 'seabank', prefixes: ['seabank', 'bankbkemobile'] },
  { key: 'allo', prefixes: ['allo'] },
  { key: 'gopay', prefixes: ['gojek', 'gopay'] },
  { key: 'ovo', prefixes: ['ovo'] },
  { key: 'dana', prefixes: ['dana'] },
  { key: 'shopeepay', prefixes: ['shopeepay', 'shopee'] },
  { key: 'linkaja', prefixes: ['linkaja', 'mwallet'] },
];

/** Semua awalan, dikirim ke layanan native sebagai daftar aplikasi yang dibaca. */
export const WATCH_PREFIXES = [...new Set(BANK_APPS.flatMap((b) => b.prefixes))];

export function brandForPackage(pkg: string): string | null {
  const parts = pkg.toLowerCase().split('.');
  return BANK_APPS.find((b) => parts.some((p) => b.prefixes.some((w) => p.startsWith(w))))?.key ?? null;
}

export type RawNotif = { pkg: string; title: string; text: string; at: number };
export type NotifGuess = { brand: string | null; type: 'INCOME' | 'EXPENSE'; amount: number; counterpart: string | null };

// Promosi, OTP, dan pengingat tagihan juga memuat "Rp" tapi bukan transaksi.
const NOT_TX = /\b(promo|diskon|voucher|kupon|dapatkan|raih|yuk|ayo|hingga|s\.?d\.?|otp|kode verifikasi|jangan berikan|jatuh tempo|tagihan (?:kamu|anda) (?:akan|sebesar)|segera bayar|menunggu pembayaran|gagal|dibatalkan|ditolak)\b/i;
const TX = /\b(pengeluaran|pemasukan|berhasil|sukses|diterima|masuk|keluar|debit|kredit|db|cr|pembayaran|bayar|membayar|transfer|top ?up|isi saldo|tarik|terima|menerima|mengirim|kirim|dikirim|transaksi|pembelian|qris|refund|cashback)\b/i;
const INCOME = /\b(diterima|masuk|menerima|terima|kredit|cr|refund|pengembalian|cashback|top ?up (?:saldo )?berhasil|isi saldo berhasil|dari)\b/i;
const EXPENSE = /\b(pembayaran|bayar|membayar|dibayar|pembelian|beli|ke|kepada|mengirim|kirim|dikirim|debit|db|tarik tunai|keluar|terpotong|qris)\b/i;
// Kata kerja keluar yang lebih kuat dari "dari" (mis. "Pembayaran dari rekening ... ke Toko A").
const STRONG_EXPENSE = /\b(pengeluaran|pembayaran|membayar|pembelian|transfer ke|kirim ke|dikirim ke|tarik tunai|debit|db)\b/i;
const STRONG_INCOME = /\b(pemasukan|diterima|masuk|menerima|kredit|cr|refund)\b/i;

const AMOUNT = /(?:rp\.?|idr)\s*(\d[\d.,]*)/gi;

function firstAmount(s: string): number | null {
  for (const m of s.matchAll(AMOUNT)) {
    // Lewati angka saldo ("Saldo Rp1.000.000"): yang dicari nominal transaksinya.
    if (/saldo\s*(?:akhir|anda|kamu|terkini|tersisa)?\s*:?\s*$/i.test(s.slice(Math.max(0, m.index - 22), m.index))) continue;
    const n = parseMoney(m[1]!.replace(/[.,]$/, ''));
    if (n) return n;
  }
  return null;
}

function counterpartOf(s: string, type: NotifGuess['type']): string | null {
  const word = type === 'INCOME' ? '(?:dari|from)' : '(?:ke|kepada|di|to|at|untuk)';
  const m = new RegExp(`\\b${word}\\s+(?!rekening\\b|saldo\\b|akun\\b|kategori\\b)([A-Za-z0-9&'*][^,.\\n]{1,40}?)(?=\\s+(?:berhasil|sebesar|senilai|sejumlah|pada|tgl|tanggal|telah|sukses|via|dengan|rp)\\b|\\s*[,.\\n!]|\\s+rp|$)`, 'i').exec(s);
  const name = m?.[1]?.replace(/\s*(?:rp|idr)\s*[\d.,]+.*$/i, '').trim();
  return name && !/^\d+$/.test(name) ? name.slice(0, 40) : null;
}

/** null bila notifikasi bukan transaksi (promo, OTP, gagal, tanpa nominal). */
export function parseBankNotif(n: RawNotif): NotifGuess | null {
  const s = `${n.title}. ${n.text}`.replace(/\s+/g, ' ');
  if (NOT_TX.test(s) || !TX.test(s)) return null;
  const amount = firstAmount(s);
  if (!amount) return null;
  let type: NotifGuess['type'];
  if (STRONG_INCOME.test(s) && !STRONG_EXPENSE.test(s)) type = 'INCOME';
  else if (STRONG_EXPENSE.test(s)) type = 'EXPENSE';
  else type = INCOME.test(s) && !EXPENSE.test(s) ? 'INCOME' : 'EXPENSE';
  return { brand: brandForPackage(n.pkg), type, amount, counterpart: counterpartOf(s, type) };
}
