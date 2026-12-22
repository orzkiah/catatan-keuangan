// Ringkasan otomatis: perbandingan pengeluaran per kategori dengan periode sebelumnya yang sama panjang.
// Angka dikirim mentah (bukan kalimat) agar aplikasi bisa memformat & menyamarkan nominal sesuai setelan.
import { addDays, diffDays } from '../../../shared/dates.ts';
import { cycleEnd, cycleStart, previousRange } from '../../../shared/periods.ts';
import { prisma } from '../db.ts';
import { toDbDate } from '../lib/serialize.ts';
import { incomeExpense } from './ledger.ts';

export type Insight =
  | { kind: 'category_up' | 'category_down'; category: string; current: number; previous: number; pct: number }
  | { kind: 'category_new'; category: string; current: number }
  | { kind: 'expense_total'; current: number; previous: number; pct: number }
  | { kind: 'projection'; projected: number; income: number }
  | { kind: 'top_category'; category: string; current: number; share: number };

async function expenseByCategory(userId: string, from: string, to: string) {
  const rows = await prisma.transaction.groupBy({
    by: ['categoryId'],
    where: { userId, type: 'EXPENSE', status: 'COMPLETED', date: { gte: toDbDate(from), lte: toDbDate(to) } },
    _sum: { amount: true },
  });
  return new Map(rows.filter((r) => r.categoryId).map((r) => [r.categoryId!, Number(r._sum.amount ?? 0)]));
}

const pct = (now: number, before: number) => Math.round(((now - before) / before) * 100);
/** Perubahan kecil (nominal < Rp50rb atau < 15%) tidak ditampilkan agar ringkasan tidak ramai. */
const MIN_DIFF = 50_000;
const MIN_PCT = 15;

export async function periodInsights(userId: string, from: string, to: string, today: string, paydayDay = 1): Promise<Insight[]> {
  const length = diffDays(from, to) + 1;
  const prev = previousRange(from, to);
  // Periode berjalan dibandingkan sampai hari yang sama saja (mis. 1–18 Des vs 1–18 Nov), periode yang sudah lewat secara utuh.
  const cut = to > today && from <= today ? today : to;
  const sameDay = addDays(prev.from, diffDays(from, cut));
  const cutPrev = cut < to && sameDay < prev.to ? sameDay : prev.to;

  const [now, before, totals, totalsPrev] = await Promise.all([
    expenseByCategory(userId, from, cut),
    expenseByCategory(userId, prev.from, cutPrev),
    incomeExpense(userId, from, cut),
    incomeExpense(userId, prev.from, cutPrev),
  ]);
  const ids = [...new Set([...now.keys(), ...before.keys()])];
  const cats = new Map((await prisma.category.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));

  const out: Insight[] = [];
  if (totalsPrev.expense > 0 && Math.abs(totals.expense - totalsPrev.expense) >= MIN_DIFF)
    out.push({ kind: 'expense_total', current: totals.expense, previous: totalsPrev.expense, pct: pct(totals.expense, totalsPrev.expense) });

  const diffs = ids
    .map((id) => ({ id, cur: now.get(id) ?? 0, prev: before.get(id) ?? 0 }))
    .filter((d) => cats.has(d.id) && Math.abs(d.cur - d.prev) >= MIN_DIFF)
    .sort((a, b) => Math.abs(b.cur - b.prev) - Math.abs(a.cur - a.prev));
  const up = diffs.find((d) => d.cur > d.prev && (d.prev === 0 || pct(d.cur, d.prev) >= MIN_PCT));
  const down = diffs.find((d) => d.cur < d.prev && pct(d.cur, d.prev) <= -MIN_PCT);
  if (up) out.push(up.prev ? { kind: 'category_up', category: cats.get(up.id)!, current: up.cur, previous: up.prev, pct: pct(up.cur, up.prev) } : { kind: 'category_new', category: cats.get(up.id)!, current: up.cur });
  if (down) out.push({ kind: 'category_down', category: cats.get(down.id)!, current: down.cur, previous: down.prev, pct: pct(down.cur, down.prev) });

  // Proyeksi hanya untuk periode bulanan yang sedang berjalan (mulai tanggal gajian) dan setelah minimal 5 hari data.
  if (from === cycleStart(today, paydayDay) && to === cycleEnd(today, paydayDay)) {
    const elapsed = diffDays(from, today) + 1;
    if (elapsed >= 5 && totals.expense > 0) {
      const projected = Math.round((totals.expense / elapsed) * length);
      const month = await incomeExpense(userId, from, to);
      out.push({ kind: 'projection', projected, income: month.income });
    }
  }
  const top = [...now.entries()].filter(([id]) => cats.has(id)).sort((a, b) => b[1] - a[1])[0];
  if (top && totals.expense > 0 && !out.some((i) => 'category' in i && i.category === cats.get(top[0])))
    out.push({ kind: 'top_category', category: cats.get(top[0])!, current: top[1], share: Math.round((top[1] / totals.expense) * 100) });

  return out.slice(0, 4);
}
