// Mengurai teks hasil baca foto struk (OCR) menjadi nominal total, tanggal, dan nama toko.
// Heuristik sederhana untuk struk Indonesia; hasilnya hanya mengisi form, pengguna tetap memeriksa sebelum menyimpan.

export type ReceiptGuess = { amount: number | null; date: string | null; merchant: string | null };

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, ags: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12,
};

/** "Rp 25.000", "25,000", "1.250.000,00", "25000" → 25000. Bukan angka uang → null. */
export function parseMoney(raw: string): number | null {
  const s = raw.replace(/rp\.?/gi, '').replace(/\s/g, '');
  const m = /^\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?$|^\d{3,9}(?:[.,]\d{2})?$/.exec(s);
  if (!m) return null;
  // Desimal: pemisah terakhir diikuti 1–2 digit di akhir.
  const dec = /[.,](\d{1,2})$/.exec(s);
  const whole = dec ? s.slice(0, -dec[0].length) : s;
  const n = Number(whole.replace(/[.,]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

const moneyIn = (line: string) =>
  (line.match(/(?:rp\.?\s*)?\d[\d.,]*\d|\d/gi) ?? []).map(parseMoney).filter((n): n is number => n !== null && n >= 100);

const pad = (n: number) => String(n).padStart(2, '0');
function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

function findDate(text: string, today: string): string | null {
  const cands: (string | null)[] = [];
  for (const m of text.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) cands.push(iso(+m[1]!, +m[2]!, +m[3]!));
  for (const m of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/g)) cands.push(iso(+m[3]!, +m[2]!, +m[1]!));
  for (const m of text.matchAll(/\b(\d{1,2})[\s-]*([a-z]{3})[a-z]*[\s-]*(\d{2,4})\b/gi)) {
    const mo = MONTHS[m[2]!.toLowerCase()];
    if (mo) cands.push(iso(+m[3]!, mo, +m[1]!));
  }
  // Tanggal di masa depan hampir pasti salah baca.
  return cands.find((c): c is string => !!c && c <= today) ?? null;
}

const TOTAL = /\b(grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|jumlah\s*bayar|total|jumlah|tagihan|amount\s*due)\b/i;
const NOT_TOTAL = /\b(sub\s*-?\s*total|subtotal|total\s*item|total\s*qty|item|qty|disc|diskon|hemat|ppn|tax|pajak)\b/i;
const PAID = /\b(tunai|cash|kembali|kembalian|change|bayar\s*tunai|uang)\b/i;
const SKIP_MERCHANT = /\b(struk|receipt|nota|invoice|kasir|cashier|npwp|telp|tel|jl\.?|jalan|no\.|www|http|tanggal|date|tgl)\b/i;

export function parseReceipt(lines: string[], today: string): ReceiptGuess {
  const rows = lines.flatMap((l) => l.split(/\n/)).map((l) => l.trim()).filter(Boolean);

  let amount: number | null = null;
  for (let i = 0; i < rows.length && amount === null; i++) {
    const row = rows[i]!;
    if (!TOTAL.test(row) || NOT_TOTAL.test(row) || PAID.test(row)) continue;
    const here = moneyIn(row);
    const next = here.length ? here : moneyIn(rows[i + 1] ?? '');
    if (next.length) amount = Math.max(...next);
  }
  if (amount === null) {
    // Cadangan: nominal terbesar, kecuali baris uang tunai/kembalian (sering lebih besar dari total).
    const all = rows.filter((r) => !PAID.test(r)).flatMap(moneyIn);
    amount = all.length ? Math.max(...all) : null;
  }

  const merchant =
    rows
      .slice(0, 5)
      .find((r) => r.length >= 3 && /[a-z]{3}/i.test(r) && (r.match(/\d/g)?.length ?? 0) <= r.length / 3 && !SKIP_MERCHANT.test(r) && !TOTAL.test(r))
      ?.replace(/\s{2,}/g, ' ')
      .slice(0, 60) ?? null;

  return { amount, date: findDate(rows.join('\n'), today), merchant };
}
