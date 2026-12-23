// Kalender keuangan: satu endpoint untuk tampilan hari/minggu/bulan.
// Semua angka dihitung dari database untuk rentang yang sedang ditampilkan. Hanya transaksi SELESAI yang dihitung;
// transaksi tertunda tetap tampil di daftar. Transfer dihitung terpisah, tidak pernah sebagai pemasukan/pengeluaran.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { addDays, diffDays, eachDay, isValidISODate, todayJakarta } from '../../../../shared/dates.ts';
import { prisma } from '../../db.ts';
import { badRequest } from '../../lib/errors.ts';
import { isoDate, toDbDate } from '../../lib/serialize.ts';
import { dailyNetChanges, totalBalance } from '../../services/ledger.ts';
import { isBilled, occurrencesBetween, occurrenceStatus, runRecurring } from '../recurring/service.ts';
import { buildWhere } from '../transactions/routes.ts';
import { serializeTx, txInclude } from '../transactions/service.ts';

const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');
const csv = <T extends z.ZodType>(item: T) => z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(item)).optional();

const Query = z.object({
  from: isoDateSchema,
  to: isoDateSchema,
  type: csv(z.enum(['INCOME', 'EXPENSE', 'TRANSFER'])),
  categoryId: csv(z.uuid()),
  accountId: z.uuid().optional(),
  search: z.string().trim().max(100).optional(),
});

const MAX_DAYS = 62;
const MAX_TX = 3000;

/** Warna jadwal sesuai spesifikasi: hijau pemasukan, oranye tagihan & cicilan, ungu tabungan, biru transfer. */
type Tone = 'income' | 'bill' | 'saving' | 'transfer';
export type Schedule = {
  id: string;
  source: 'RECURRING' | 'DEBT' | 'GOAL';
  kind: string;
  title: string;
  date: string;
  amount: number | null;
  status: 'PAID' | 'UPCOMING' | 'DUE_TODAY' | 'OVERDUE';
  tone: Tone;
  mode?: 'AUTO' | 'REMINDER';
  recurringId?: string;
  debtId?: string;
  paymentId?: string;
  goalId?: string;
  transactionId?: string | null;
};

export async function calendarSchedules(userId: string, from: string, to: string, today = todayJakarta()): Promise<Schedule[]> {
  const out: Schedule[] = [];

  // 1. Transaksi berulang & tagihan
  const recs = await prisma.recurringTransaction.findMany({ where: { userId, isActive: true, startDate: { lte: toDbDate(to) } } });
  if (recs.length) {
    const paid = await prisma.transaction.findMany({
      where: { userId, recurringId: { in: recs.map((r) => r.id) }, occurrenceDate: { gte: toDbDate(from), lte: toDbDate(to) } },
      select: { id: true, recurringId: true, occurrenceDate: true },
    });
    const paidMap = new Map(paid.map((p) => [`${p.recurringId}|${isoDate(p.occurrenceDate!)}`, p.id]));
    for (const r of recs) {
      const tone: Tone = r.type === 'INCOME' ? 'income' : r.type === 'TRANSFER' ? 'transfer' : 'bill';
      for (const d of occurrencesBetween(r, from, to)) {
        const txId = paidMap.get(`${r.id}|${d}`) ?? null;
        if (!txId && !isBilled(r, d)) continue;
        out.push({
          id: `rec:${r.id}:${d}`,
          source: 'RECURRING',
          kind: r.kind,
          title: r.name,
          date: d,
          amount: Number(r.amount),
          status: occurrenceStatus(d, !!txId, today) as Schedule['status'],
          tone,
          mode: r.mode,
          recurringId: r.id,
          transactionId: txId,
        });
      }
    }
  }

  // 2. Utang & piutang: cicilan terjadwal + jatuh tempo pinjaman tanpa cicilan
  const debts = await prisma.debt.findMany({
    where: { userId },
    include: { payments: true },
  });
  for (const debt of debts) {
    const verb = debt.kind === 'PAYABLE' ? 'Bayar' : 'Terima';
    if (debt.installmentCount) {
      for (const p of debt.payments) {
        const d = isoDate(p.dueDate);
        if (d < from || d > to) continue;
        out.push({
          id: `debt:${p.id}`,
          source: 'DEBT',
          kind: debt.kind === 'PAYABLE' ? 'INSTALLMENT' : 'RECEIVABLE_INSTALLMENT',
          title: `${verb} cicilan · ${debt.counterparty}`,
          date: d,
          amount: Number(p.amount),
          status: occurrenceStatus(d, p.status === 'PAID', today) as Schedule['status'],
          tone: debt.kind === 'PAYABLE' ? 'bill' : 'income',
          debtId: debt.id,
          paymentId: p.id,
          transactionId: p.transactionId,
        });
      }
    } else if (debt.dueDate) {
      const d = isoDate(debt.dueDate);
      if (d >= from && d <= to) {
        out.push({
          id: `debtdue:${debt.id}`,
          source: 'DEBT',
          kind: debt.kind === 'PAYABLE' ? 'DEBT_DUE' : 'RECEIVABLE_DUE',
          title: `Jatuh tempo ${debt.kind === 'PAYABLE' ? 'utang' : 'piutang'} · ${debt.counterparty}`,
          date: d,
          // Sisa yang belum dibayar; bila sudah lunas, nominal awalnya.
          amount: Number(debt.principal) - debt.payments.reduce((s, p) => s + Number(p.amount), 0) || Number(debt.principal),
          status: occurrenceStatus(d, debt.status === 'PAID', today) as Schedule['status'],
          tone: debt.kind === 'PAYABLE' ? 'bill' : 'income',
          debtId: debt.id,
        });
      }
    }
  }

  // 3. Tenggat target tabungan
  const goals = await prisma.savingsGoal.findMany({ where: { userId, status: { not: 'ARCHIVED' }, deadline: { gte: toDbDate(from), lte: toDbDate(to) } } });
  for (const g of goals) {
    const d = isoDate(g.deadline!);
    out.push({
      id: `goal:${g.id}`,
      source: 'GOAL',
      kind: 'GOAL_DEADLINE',
      title: `Tenggat target · ${g.name}`,
      date: d,
      amount: Number(g.targetAmount),
      status: occurrenceStatus(d, g.status === 'ACHIEVED', today) as Schedule['status'],
      tone: 'saving',
      goalId: g.id,
    });
  }

  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

export async function calendarRoutes(app: FastifyInstance) {
  app.get('/calendar', async (req) => {
    const q = Query.parse(req.query);
    if (q.from > q.to) throw badRequest('Tanggal awal harus sebelum tanggal akhir.');
    if (diffDays(q.from, q.to) + 1 > MAX_DAYS) throw badRequest(`Rentang kalender maksimal ${MAX_DAYS} hari.`);
    if (q.accountId && !(await prisma.account.count({ where: { id: q.accountId, userId: req.userId } }))) throw badRequest('Akun tidak ditemukan.');
    const userId = req.userId;

    // Transaksi berulang otomatis yang sudah jatuh tempo dibuat dulu agar kalender selalu sesuai jadwal.
    await runRecurring({ userId, log: req.log });

    const where = buildWhere(userId, { from: q.from, to: q.to, type: q.type, categoryId: q.categoryId, accountId: q.accountId, search: q.search });
    const [rows, opening, changes, schedules] = await Promise.all([
      prisma.transaction.findMany({ where, include: txInclude, orderBy: [{ date: 'asc' }, { time: 'asc' }, { createdAt: 'asc' }], take: MAX_TX + 1 }),
      totalBalance(userId, addDays(q.from, -1), q.accountId),
      dailyNetChanges(userId, q.from, q.to, q.accountId),
      calendarSchedules(userId, q.from, q.to),
    ]);
    const truncated = rows.length > MAX_TX;
    const txs = rows.slice(0, MAX_TX);

    const byDay = new Map(eachDay(q.from, q.to).map((d) => [d, { date: d, income: 0, expense: 0, transfer: 0, count: 0, pendingCount: 0, closingBalance: 0 }]));
    let income = 0;
    let expense = 0;
    let transfer = 0;
    let biggest: (typeof txs)[number] | null = null;
    for (const t of txs) {
      const day = byDay.get(isoDate(t.date));
      if (!day) continue;
      day.count += 1;
      if (t.status !== 'COMPLETED') {
        day.pendingCount += 1;
        continue;
      }
      const amt = Number(t.amount);
      if (t.type === 'INCOME') {
        day.income += amt;
        income += amt;
      } else if (t.type === 'EXPENSE') {
        day.expense += amt;
        expense += amt;
        if (!biggest || t.amount > biggest.amount) biggest = t;
      } else if (t.type === 'TRANSFER') {
        day.transfer += amt;
        transfer += amt;
      }
    }
    // Saldo akhir harian = saldo semua akun (atau akun terfilter) di akhir hari, termasuk transfer & penyesuaian.
    let running = opening;
    for (const d of byDay.values()) {
      running += changes.get(d.date) ?? 0;
      d.closingBalance = running;
    }

    return {
      range: { from: q.from, to: q.to },
      summary: {
        income,
        expense,
        net: income - expense,
        transfer,
        count: txs.length,
        openingBalance: opening,
        closingBalance: running,
        biggestExpense: biggest ? { id: biggest.id, name: biggest.name, amount: Number(biggest.amount), date: isoDate(biggest.date) } : null,
      },
      days: [...byDay.values()],
      transactions: txs.map(serializeTx),
      transactionsTruncated: truncated,
      schedules,
    };
  });
}
