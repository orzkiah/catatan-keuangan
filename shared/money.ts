// Nominal selalu bilangan bulat rupiah. Tidak ada floating point dalam perhitungan uang.

const rupiahFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

/**
 * Mata uang tampilan (pengaturan pengguna). Nominal tetap bilangan bulat dalam satuan mata uang itu;
 * mengganti mata uang hanya mengubah simbol, tidak mengonversi kurs.
 */
export const CURRENCIES = [
  { code: 'IDR', symbol: 'Rp', label: 'Rupiah Indonesia' },
  { code: 'USD', symbol: 'US$', label: 'Dolar Amerika' },
  { code: 'SGD', symbol: 'S$', label: 'Dolar Singapura' },
  { code: 'MYR', symbol: 'RM', label: 'Ringgit Malaysia' },
  { code: 'EUR', symbol: '€', label: 'Euro' },
  { code: 'JPY', symbol: '¥', label: 'Yen Jepang' },
] as const;
let currencySymbolValue = 'Rp';
export function setDisplayCurrency(code: string) {
  currencySymbolValue = CURRENCIES.find((c) => c.code === code)?.symbol ?? 'Rp';
}
export function currencySymbol() {
  return currencySymbolValue;
}

/** Mode privasi (pengaturan perangkat): semua nominal tampil sebagai "Rp••••••". Input form tidak terpengaruh. */
const MASK = '••••••';
let amountsHidden = false;
export function setAmountsHidden(hidden: boolean) {
  amountsHidden = hidden;
}
/** Untuk export/cetak: berkas selalu berisi nominal asli walau mode privasi aktif. */
export function withAmountsShown<T>(fn: () => T): T {
  const prev = amountsHidden;
  amountsHidden = false;
  try {
    return fn();
  } finally {
    amountsHidden = prev;
  }
}

/** Teks bebas dari server (mis. isi notifikasi) yang memuat nominal: samarkan angkanya bila mode privasi aktif. */
export function maskAmountsInText(text: string): string {
  if (!amountsHidden) return text;
  return text.replace(/(Rp|IDR|US\$|S\$|RM|€|¥)\.?\s?\d[\d.,]*/gi, `${currencySymbolValue}${MASK}`);
}

/** 1500000 → "Rp1.500.000"; -25000 → "-Rp25.000" */
export function formatRupiah(value: number, opts: { sign?: boolean } = {}): string {
  const c = currencySymbolValue;
  if (amountsHidden) return `${c}${MASK}`;
  const abs = rupiahFormatter.format(Math.abs(Math.round(value)));
  if (value < 0) return `-${c}${abs}`;
  if (opts.sign && value > 0) return `+${c}${abs}`;
  return `${c}${abs}`;
}

/** Versi ringkas untuk sel kalender & sumbu grafik: 1.500.000 → "1,5 jt" */
export function formatRupiahShort(value: number): string {
  if (amountsHidden) return '•••';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  if (abs >= 1_000_000_000) return `${sign}${fmt(abs / 1_000_000_000)} M`;
  if (abs >= 1_000_000) return `${sign}${fmt(abs / 1_000_000)} jt`;
  if (abs >= 1_000) return `${sign}${fmt(abs / 1_000)} rb`;
  return `${sign}${abs}`;
}

/**
 * Mengurai input pengguna "1.500.000" / "Rp 1.500.000" → 1500000. Mengembalikan null jika tidak valid.
 * Desimal tempelan ("150.000,00" atau "5,000.00") dibuang. Titik saja tidak dianggap desimal: "5.00" = "5.000" yang sedang dihapus satu angka.
 */
export function parseRupiahInput(text: string): number | null {
  const whole = /,.*\./.test(text) ? text.replace(/\.\d*$/, '') : text.replace(/,\d{0,2}$/, '');
  const digits = whole.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

/** Menampilkan angka di kolom input dengan pemisah ribuan: 1500000 → "1.500.000" */
export function formatThousands(value: number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return rupiahFormatter.format(value);
}

/** Batas aman nominal satu transaksi: 1 triliun rupiah. */
export const MAX_AMOUNT = 1_000_000_000_000;

/** Persentase bulat tiap bagian yang selalu berjumlah 100: sisa pembulatan diberikan ke pecahan terbesar. */
/** Naik/turun itu baik atau buruk? `key` = kunci atau nama pos laporan. Pengeluaran naik = buruk; transfer bukan keduanya. */
export function changeTone(key: string, pct: number): 'income' | 'expense' | 'neutral' {
  if (pct === 0 || /transfer/i.test(key)) return 'neutral';
  const badWhenUp = /expense|pengeluaran|topCategory|payable|spent|percentage/i.test(key);
  return (badWhenUp ? pct < 0 : pct > 0) ? 'income' : 'expense';
}

export function percentParts(values: number[]): number[] {
  const total = values.reduce((s, v) => s + v, 0);
  if (!total) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 100);
  const out = exact.map(Math.floor);
  const left = 100 - out.reduce((s, v) => s + v, 0);
  const byFraction = exact.map((_, i) => i).sort((a, b) => (exact[b]! % 1) - (exact[a]! % 1));
  for (const i of byFraction.slice(0, left)) out[i]!++;
  return out;
}

/** Persentase bulat yang aman terhadap pembagian dengan nol. */
export function percent(part: number, whole: number): number {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}
