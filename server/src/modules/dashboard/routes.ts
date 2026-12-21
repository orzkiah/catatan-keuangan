import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  addDays,
  addMonths,
  diffDays,
  eachDay,
  endOfMonth,
  isValidISODate,
  startOfMonth,
  todayJakarta,
} from '../../../../shared/dates.ts';
import { prisma } from '../../db.ts';
import { badRequest } from '../../lib/errors.ts';
import { toDbDate } from '../../lib/serialize.ts';
import { dailyNetChanges, incomeExpense, totalBalance } from '../../services/ledger.ts';
import { serializeTx, txInclude } from '../transactions/service.ts';
import { budgetStatus } from '../budgets/service.ts';
import { periodInsights } from '../../services/insights.ts';
import { safeToSpend } from '../../services/safeToSpend.ts';
import { cycleEnd, cycleStart } from '../../../../shared/periods.ts';

const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');

/** Total tabungan = Σ setoran − Σ penarikan seluruh target. */
export async function totalSavings(userId: string): Promise<number> {
  const rows = await prisma.savingsTransaction.groupBy({
    by: ['kind'],
    where: { goal: { userId } },
    _sum: { amount: true },
  });
  const dep = Number(rows.find((r) => r.kind === 'DEPOSIT')?._sum.amount ?? 0);
  const wd = Number(rows.find((r) => r.kind === 'WITHDRAW')?._sum.amount ?? 0);
  return dep - wd;
}

export async function dashboardRoutes(app: FastifyInstance) {
  app.get('/dashboard', async (req) => {
    const today = todayJakarta();
    const q = z
      .object({ from: isoDateSchema.default(startOfMonth(today)), to: isoDateSchema.default(endOfMonth(today)) })
      .parse(req.query);
    if (q.from > q.to) throw badRequest('Tanggal awal harus sebelum tanggal akhir.');
    const userId = req.userId;

    // Periode pembanding: rentang dengan panjang sama tepat sebelum periode ini.
    const length = diffDays(q.from, q.to) + 1;
    const prevTo = addDays(q.from, -1);
    const prevFrom = addDays(prevTo, -(length - 1));

    // "Bulan ini" mengikuti tanggal gajian pengguna; anggaran tetap per bulan kalender.
    const { paydayDay } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { paydayDay: true } });
    const monthStart = cycleStart(today, paydayDay);
    const monthEnd = cycleEnd(today, paydayDay);

    const [current, previous, balanceNow, savings, thisMonth, budget, recent, byCategory] = await Promise.all([
      incomeExpense(userId, q.from, q.to),
      incomeExpense(userId, prevFrom, prevTo),
      totalBalance(userId, today),
      totalSavings(userId),
      incomeExpense(userId, monthStart, monthEnd),
      budgetStatus(userId, today.slice(0, 7)),
      prisma.transaction.findMany({
        where: { userId },
        include: txInclude,
        orderBy: [{ date: 'desc' }, { time: 'desc' }, { createdAt: 'desc' }],
        take: 6,
      }),
      prisma.transaction.groupBy({
        by: ['categoryId'],
        where: { userId, type: 'EXPENSE', status: 'COMPLETED', date: { gte: toDbDate(q.from), lte: toDbDate(q.to) } },
        _sum: { amount: true },
      }),
    ]);

    // Pengeluaran per kategori (urut terbesar)
    const cats = await prisma.category.findMany({
      where: { userId, id: { in: byCategory.map((c) => c.categoryId!).filter(Boolean) } },
      select: { id: true, name: true, color: true, icon: true },
    });
    const categoryBreakdown = byCategory
      .map((c) => ({ category: cats.find((x) => x.id === c.categoryId)!, total: Number(c._sum.amount ?? 0) }))
      .filter((c) => c.category)
      .sort((a, b) => b.total - a.total)
      .map((c) => ({ ...c, percentage: current.expense ? Math.round((c.total / current.expense) * 1000) / 10 : 0 }));

    // Tren saldo dari awal periode sampai hari ini (hari mendatang tidak digambar), maks. ~60 titik.
    const trendEnd = q.to < today ? q.to : today;
    const startBalance = await totalBalance(userId, addDays(q.from, -1));
    const changes = await dailyNetChanges(userId, q.from, trendEnd);
    const days = q.from <= trendEnd ? eachDay(q.from, trendEnd) : [];
    const step = Math.max(1, Math.ceil(days.length / 60));
    const balanceTrend: { date: string; balance: number }[] = [];
    let running = startBalance;
    days.forEach((d, i) => {
      running += changes.get(d) ?? 0;
      if (i % step === 0 || i === days.length - 1) balanceTrend.push({ date: d, balance: running });
    });

    // Pemasukan vs pengeluaran 6 bulan terakhir sampai bulan dari tanggal akhir periode
    const lastMonth = startOfMonth(q.to);
    const monthly = await Promise.all(
      Array.from({ length: 6 }, (_, i) => addMonths(lastMonth, i - 5)).map(async (m) => {
        const r = await incomeExpense(userId, m, endOfMonth(m));
        return { month: m.slice(0, 7), income: r.income, expense: r.expense };
      }),
    );

    // Anggaran bulan ini vs realisasi (rumus sama dengan halaman Anggaran)
    const [insights, safe] = await Promise.all([periodInsights(userId, q.from, q.to, today), safeToSpend(userId, today, paydayDay)]);

    const budgetSummary = budget.budget ? { month: budget.month, ...budget.budget } : null;

    const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 1000) / 10 : null);

    return {
      period: { from: q.from, to: q.to },
      previousPeriod: { from: prevFrom, to: prevTo },
      totalBalance: balanceNow,
      income: current.income,
      expense: current.expense,
      net: current.income - current.expense,
      transfer: current.transfer,
      transactionCount: current.count,
      expenseRatio: current.income ? Math.round((current.expense / current.income) * 1000) / 10 : null,
      totalSavings: savings,
      thisMonth: { income: thisMonth.income, expense: thisMonth.expense, count: thisMonth.count },
      budget: budgetSummary,
      comparison: {
        income: { previous: previous.income, changePct: change(current.income, previous.income) },
        expense: { previous: previous.expense, changePct: change(current.expense, previous.expense) },
        net: { previous: previous.income - previous.expense },
      },
      charts: { monthly, categoryBreakdown, balanceTrend },
      recent: recent.map(serializeTx),
      insights,
      safeToSpend: safe,
    };
  });
}
