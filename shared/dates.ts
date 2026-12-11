// Semua tanggal bisnis memakai zona Asia/Jakarta (UTC+7, tanpa daylight saving).
// Tanggal disimpan sebagai string ISO "YYYY-MM-DD" agar tidak bergeser karena zona waktu perangkat.

export type ISODate = string; // "YYYY-MM-DD"

const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;

export const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;
export const MONTHS_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] as const;
/** Indeks 0 = Minggu (sesuai Date.getUTCDay) */
export const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;
export const DAYS_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** Waktu Jakarta saat ini sebagai Date "palsu" yang komponen UTC-nya = jam dinding Jakarta. */
function jakartaWallClock(now: Date = new Date()): Date {
  return new Date(now.getTime() + JAKARTA_OFFSET_MS);
}

export function todayJakarta(now: Date = new Date()): ISODate {
  return jakartaWallClock(now).toISOString().slice(0, 10);
}

/** "HH:mm" jam Jakarta saat ini */
export function nowTimeJakarta(now: Date = new Date()): string {
  const d = jakartaWallClock(now);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = parseISODate(value);
  return toISODate(d) === value;
}

export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Mengurai "YYYY-MM-DD" menjadi Date pada tengah malam UTC (aman untuk aritmetika hari). */
export function parseISODate(value: ISODate): Date {
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISODate(d: Date): ISODate {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = parseISODate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return toISODate(d);
}

/** Menambah bulan; tanggal 31 ke bulan pendek digeser ke hari terakhir bulan itu. */
export function addMonths(date: ISODate, months: number): ISODate {
  const d = parseISODate(date);
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = daysInMonth(target.getUTCFullYear(), target.getUTCMonth() + 1);
  target.setUTCDate(Math.min(day, last));
  return toISODate(target);
}

export function addYears(date: ISODate, years: number): ISODate {
  return addMonths(date, years * 12);
}

/** month: 1–12 */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function startOfMonth(date: ISODate): ISODate {
  return `${date.slice(0, 7)}-01`;
}

export function endOfMonth(date: ISODate): ISODate {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return `${date.slice(0, 7)}-${pad(daysInMonth(y, m))}`;
}

/** Minggu dimulai hari Senin (standar Indonesia/ISO). */
export function startOfWeek(date: ISODate): ISODate {
  const dow = parseISODate(date).getUTCDay(); // 0 = Minggu
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDays(date, diff);
}

export function endOfWeek(date: ISODate): ISODate {
  return addDays(startOfWeek(date), 6);
}

export function startOfYear(date: ISODate): ISODate {
  return `${date.slice(0, 4)}-01-01`;
}

export function endOfYear(date: ISODate): ISODate {
  return `${date.slice(0, 4)}-12-31`;
}

export function dayOfWeek(date: ISODate): number {
  return parseISODate(date).getUTCDay();
}

/** Selisih hari b − a */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000);
}

/** Daftar tanggal dari start sampai end (inklusif). */
export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Grid bulan 6×7 (Senin–Minggu) berisi tanggal, termasuk tanggal bulan sebelah. */
export function monthGrid(date: ISODate): ISODate[] {
  const first = startOfWeek(startOfMonth(date));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

export const DATE_FORMATS = ['DD/MM/YYYY', 'DD-MM-YYYY', 'YYYY-MM-DD'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];
let dateFormatValue: DateFormat = 'DD/MM/YYYY';
/** Format tanggal angka sesuai pengaturan pengguna (bawaan DD/MM/YYYY). */
export function setDisplayDateFormat(f: string) {
  dateFormatValue = (DATE_FORMATS as readonly string[]).includes(f) ? (f as DateFormat) : 'DD/MM/YYYY';
}

export function displayDateFormat(): DateFormat {
  return dateFormatValue;
}

/** "11/12/2026" (atau sesuai pengaturan: "11-12-2026", "2026-12-11") */
export function formatDMY(date: ISODate): string {
  const [y, m, d] = date.split('-');
  if (dateFormatValue === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
  return dateFormatValue === 'DD-MM-YYYY' ? `${d}-${m}-${y}` : `${d}/${m}/${y}`;
}

/** "11 Desember 2026" */
export function formatLong(date: ISODate): string {
  const d = parseISODate(date);
  return `${d.getUTCDate()} ${MONTHS_ID[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "Jumat, 11 Desember 2026" */
export function formatWithDay(date: ISODate): string {
  return `${DAYS_ID[dayOfWeek(date)]}, ${formatLong(date)}`;
}

/** "11 Des" */
export function formatShort(date: ISODate): string {
  const d = parseISODate(date);
  return `${d.getUTCDate()} ${MONTHS_SHORT_ID[d.getUTCMonth()]}`;
}

/** "Desember 2026" */
export function formatMonthYear(date: ISODate): string {
  const d = parseISODate(date);
  return `${MONTHS_ID[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Mengurai "DD/MM/YYYY" yang diketik pengguna. */
export function parseDMY(text: string): ISODate | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const iso = `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  return isValidISODate(iso) ? iso : null;
}
