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
/**
 * otherBrand: bank/e-wallet di sisi lain (mis. DANA "Kirim ke BCA") — bila pengguna punya akun itu, ini transfer antar-akun sendiri.
 * hint: kategori bawaan aplikasi bank (myBCA "di kategori Belanja").
 */
export type NotifGuess = { brand: string | null; type: 'INCOME' | 'EXPENSE'; amount: number; counterpart: string | null; otherBrand: string | null; hint: string | null };

// Nama bank/e-wallet seperti tertulis di notifikasi aplikasi lain. Dicocokkan di awal nama tujuan/asal saja,
// supaya kata umum seperti "dana" di "Dana darurat" tidak salah dikira e-wallet.
const BRAND_NAMES: [string, RegExp][] = [
  ['blu', /^blu\b/i],
  ['bca', /^(bca|bank central asia|bank bca)\b/i],
  ['mandiri', /^(bank )?mandiri\b|^livin/i],
  ['bri', /^(bank )?bri\b|^bank rakyat/i],
  ['bni', /^(bank )?bni\b|^bank negara/i],
  ['bsi', /^(bank )?bsi\b|^bank syariah indonesia/i],
  ['cimb', /^(bank )?cimb/i],
  ['permata', /^(bank )?permata/i],
  ['btn', /^(bank )?btn\b/i],
  ['jago', /^(bank )?jago\b/i],
  ['seabank', /^seabank\b|^sea bank/i],
  ['allo', /^allo( bank)?\b/i],
  ['gopay', /^(gopay|gojek)\b/i],
  ['ovo', /^ovo\b/i],
  ['dana', /^dana\b(?!\s+(darurat|pensiun|pendidikan))/i],
  ['shopeepay', /^shopee ?pay\b/i],
  ['linkaja', /^link ?aja\b/i],
];

function brandOfName(name: string | null): string | null {
  return name ? (BRAND_NAMES.find(([, re]) => re.test(name.trim()))?.[0] ?? null) : null;
}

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
  const brand = brandForPackage(n.pkg);
  const counterpart = counterpartOf(s, type);
  const other = brandOfName(counterpart);
  const hint = /\bkategori\s+([^.,\n]{2,40}?)(?:\s+(?:pada|tgl|tanggal)\b|[.,\n]|$)/i.exec(s)?.[1]?.trim() ?? null;
  return { brand, type, amount, counterpart, otherBrand: other && other !== brand ? other : null, hint };
}

/** Pasangan notifikasi dua aplikasi untuk satu transfer: keluar dari A dan masuk ke B, nominal sama, selang ≤ 30 menit. */
export function isTransferPair(a: { type: string; amount: number; brand: string | null; at: number }, b: { type: string; amount: number; brand: string | null; at: number }) {
  return a.type !== b.type && a.amount === b.amount && !!a.brand && !!b.brand && a.brand !== b.brand && Math.abs(a.at - b.at) <= 30 * 60_000;
}

// Tebakan kategori dari nama toko/tujuan. Nilainya nama kategori bawaan; dipakai hanya bila pengguna punya kategori itu.
const EXPENSE_WORDS: [RegExp, string][] = [
  [/kopi|coffee|cafe|kafe|resto|warung|makan|bakso|mie|ayam|sate|food|mcd|kfc|starbucks|janji jiwa|kenangan|chatime|pizza|burger|roti|bakery|martabak/i, 'Makanan dan Minuman'],
  [/indomaret|alfamart|alfamidi|superindo|hypermart|transmart|lotte ?mart|giant|hero|sayur|pasar|minimarket|grocer|sembako/i, 'Kebutuhan Pokok'],
  [/gojek|go-?ride|go-?car|grab|maxim|bluebird|\bkai\b|krl|commuter|\bmrt\b|transjakarta|\btol\b|parkir|pertamina|shell|spbu|bensin|\bbbm\b|traveloka|tiket\.com/i, 'Transportasi'],
  [/\bpln\b|listrik|pdam|indihome|biznet|first ?media|myrepublic|telkomsel|indosat|\bim3\b|\bxl\b|axis|smartfren|pulsa|paket data|token|bpjs/i, 'Tagihan dan Utilitas'],
  [/apotek|kimia farma|klinik|rumah sakit|\brs\b|dokter|halodoc|\bk24\b|guardian|century/i, 'Kesehatan'],
  [/netflix|spotify|youtube|disney|vidio|bioskop|\bcgv\b|\bxxi\b|steam|playstation|game|tokopedia|shopee|lazada|blibli|tiktok/i, 'Hiburan dan Lifestyle'],
  [/zakat|infaq|infak|sedekah|donasi|kitabisa|masjid|gereja/i, 'Sosial dan Ibadah'],
  [/sekolah|kuliah|kampus|kursus|\bspp\b|ruangguru|gramedia/i, 'Pendidikan'],
  [/\bkos\b|\bkost\b|sewa|kontrakan|apartemen|\bipl\b/i, 'Tempat Tinggal'],
  [/asuransi|cicilan|angsuran|pinjaman|paylater|reksadana|bibit|ajaib|biaya admin/i, 'Keuangan'],
];
const INCOME_WORDS: [RegExp, string][] = [
  [/gaji|payroll|salary/i, 'Gaji'],
  [/bonus|\bthr\b|insentif/i, 'Bonus'],
  [/komisi|fee/i, 'Komisi'],
  [/bunga|dividen|reksadana|imbal hasil/i, 'Investasi'],
  [/cashback|refund|pengembalian|hadiah/i, 'Pendapatan lainnya'],
];

type Cat = { id: string; name: string; type: string; subcategories?: { id: string; name: string }[] };
const norm = (x: string) => x.toLowerCase().replace(/&/g, 'dan').replace(/[^a-z0-9]+/g, ' ').trim();

/** Kategori (dan subkategori) dari petunjuk aplikasi bank atau kata kunci nama toko. null bila tidak yakin. */
export function guessCategory(g: Pick<NotifGuess, 'type' | 'counterpart' | 'hint'>, cats: Cat[]): { categoryId: string; subcategoryId: string | null } | null {
  const own = cats.filter((c) => c.type === g.type);
  const byName = (name: string) => {
    const n = norm(name);
    if (!n) return null;
    for (const c of own) {
      const sub = c.subcategories?.find((x) => norm(x.name) === n);
      if (sub) return { categoryId: c.id, subcategoryId: sub.id };
    }
    const c = own.find((x) => norm(x.name) === n) ?? own.find((x) => norm(x.name).includes(n) || n.includes(norm(x.name)));
    return c ? { categoryId: c.id, subcategoryId: null } : null;
  };
  if (g.hint && !/^transfer/i.test(g.hint)) {
    const hit = byName(g.hint);
    if (hit) return hit;
  }
  const text = `${g.counterpart ?? ''} ${g.hint ?? ''}`;
  const rule = (g.type === 'INCOME' ? INCOME_WORDS : EXPENSE_WORDS).find(([re]) => re.test(text));
  return rule ? byName(rule[1]) : null;
}
