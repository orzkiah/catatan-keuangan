import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { todayJakarta } from '../../../../shared/dates.ts';
import { MAX_AMOUNT } from '../../../../shared/money.ts';
import { prisma } from '../../db.ts';
import { notFound } from '../../lib/errors.ts';
import { isoDate, toDbDate } from '../../lib/serialize.ts';
import { budgetStatus, copyPreviousBudget, isMonth, monthStartOf, saveBudget } from './service.ts';

const MonthParam = z.object({ month: z.string().refine(isMonth, 'Bulan harus format YYYY-MM.') });
const amount = (msg: string) => z.number(msg).int('Nominal harus bilangan bulat rupiah.').positive(msg).max(MAX_AMOUNT, 'Nominal terlalu besar.');

const BudgetBody = z.object({
  totalLimit: amount('Anggaran total harus lebih dari 0.'),
  maxSpending: amount('Pengeluaran maksimal harus lebih dari 0.').nullish(),
  savingTarget: amount('Target tabungan harus lebih dari 0.').nullish(),
  categories: z
    .array(z.object({ categoryId: z.uuid('Kategori tidak valid.'), limit: amount('Batas kategori harus lebih dari 0.') }))
    .max(100)
    .default([]),
});

export async function budgetRoutes(app: FastifyInstance) {
  /** Riwayat anggaran 12 bulan terakhir + bulan berjalan. */
  app.get('/budgets', async (req) => {
    const rows = await prisma.budget.findMany({ where: { userId: req.userId }, orderBy: { month: 'desc' }, take: 13, select: { month: true } });
    const items = await Promise.all(
      rows.map(async (r) => {
        const s = await budgetStatus(req.userId, isoDate(r.month).slice(0, 7));
        return { month: s.month, limit: s.budget!.limit, spent: s.budget!.spent, percentage: s.budget!.percentage };
      }),
    );
    return { items, currentMonth: todayJakarta().slice(0, 7) };
  });

  app.get('/budgets/:month', async (req) => {
    const { month } = MonthParam.parse(req.params);
    return budgetStatus(req.userId, month);
  });

  app.put('/budgets/:month', async (req) => {
    const { month } = MonthParam.parse(req.params);
    return saveBudget(req.userId, month, BudgetBody.parse(req.body));
  });

  app.post('/budgets/:month/copy-previous', async (req) => {
    const { month } = MonthParam.parse(req.params);
    const r = await copyPreviousBudget(req.userId, month);
    if (!r) throw notFound('Bulan sebelumnya belum memiliki anggaran.');
    return r;
  });

  app.delete('/budgets/:month', async (req, reply) => {
    const { month } = MonthParam.parse(req.params);
    const { count } = await prisma.budget.deleteMany({ where: { userId: req.userId, month: toDbDate(monthStartOf(month)) } });
    if (!count) throw notFound('Anggaran tidak ditemukan.');
    return reply.status(204).send();
  });
}
