import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isValidISODate, nowTimeJakarta, todayJakarta } from '../../../../shared/dates.ts';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { isoDate, toDbDate } from '../../lib/serialize.ts';
import { createTransaction, getOwnedTransaction, serializeTx, TransactionBody, txInclude, updateTransaction } from './service.ts';
import { attachmentKeys, removeFiles } from '../attachments/routes.ts';
import { afterExpenseChange } from '../budgets/service.ts';
import { undoPayment } from '../debts/service.ts';
import { settleGoal } from '../savings/service.ts';

const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');
const csv = <T extends z.ZodType>(item: T) =>
  z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(item)).optional();

export const ListQuery = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  type: csv(z.enum(['INCOME', 'EXPENSE', 'TRANSFER', 'ADJUSTMENT'])),
  categoryId: csv(z.uuid()),
  accountId: z.uuid().optional(),
  status: z.enum(['COMPLETED', 'PENDING']).optional(),
  tag: z.string().trim().max(40).optional(),
  search: z.string().trim().max(100).optional(),
  minAmount: z.coerce.number().int().min(0).optional(),
  maxAmount: z.coerce.number().int().min(0).optional(),
  sort: z.enum(['date_desc', 'date_asc', 'amount_desc', 'amount_asc']).default('date_desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(20),
});
export type ListFilters = z.infer<typeof ListQuery>;

/** Filter yang sama dipakai daftar, ringkasan, kalender, dan export. */
export function buildWhere(userId: string, q: Omit<ListFilters, 'sort' | 'page' | 'pageSize'>): Prisma.TransactionWhereInput {
  const and: Prisma.TransactionWhereInput[] = [{ userId }];
  if (q.from || q.to) and.push({ date: { ...(q.from ? { gte: toDbDate(q.from) } : {}), ...(q.to ? { lte: toDbDate(q.to) } : {}) } });
  if (q.type?.length) and.push({ type: { in: q.type } });
  if (q.categoryId?.length) and.push({ categoryId: { in: q.categoryId } });
  if (q.accountId) and.push({ OR: [{ accountId: q.accountId }, { toAccountId: q.accountId }] });
  if (q.status) and.push({ status: q.status });
  if (q.tag) and.push({ tags: { some: { tag: { name: q.tag.toLowerCase() } } } });
  if (q.minAmount !== undefined) and.push({ amount: { gte: BigInt(q.minAmount) } });
  if (q.maxAmount !== undefined) and.push({ amount: { lte: BigInt(q.maxAmount) } });
  if (q.search) {
    const s = q.search;
    and.push({
      OR: [
        { name: { contains: s, mode: 'insensitive' } },
        { note: { contains: s, mode: 'insensitive' } },
        { category: { name: { contains: s, mode: 'insensitive' } } },
        { subcategory: { name: { contains: s, mode: 'insensitive' } } },
        { account: { name: { contains: s, mode: 'insensitive' } } },
        { tags: { some: { tag: { name: { contains: s.toLowerCase() } } } } },
      ],
    });
  }
  return { AND: and };
}

const orderBy: Record<ListFilters['sort'], Prisma.TransactionOrderByWithRelationInput[]> = {
  date_desc: [{ date: 'desc' }, { time: 'desc' }, { createdAt: 'desc' }],
  date_asc: [{ date: 'asc' }, { time: 'asc' }, { createdAt: 'asc' }],
  amount_desc: [{ amount: 'desc' }, { date: 'desc' }],
  amount_asc: [{ amount: 'asc' }, { date: 'desc' }],
};

export async function transactionRoutes(app: FastifyInstance) {
  app.get('/transactions', async (req) => {
    const q = ListQuery.parse(req.query);
    const where = buildWhere(req.userId, q);
    // Yang tertunda tidak masuk total, kecuali memang itu yang difilter.
    const counted = q.status ? where : { AND: [where, { status: 'COMPLETED' as const }] };
    const [items, total, sums] = await Promise.all([
      prisma.transaction.findMany({
        where,
        include: txInclude,
        orderBy: orderBy[q.sort],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      prisma.transaction.count({ where }),
      prisma.transaction.groupBy({ by: ['type'], where: counted, _sum: { amount: true } }),
    ]);
    const sum = (t: string) => Number(sums.find((s) => s.type === t)?._sum.amount ?? 0);
    // Total per hari dari seluruh transaksi hari itu: satu hari bisa terpotong di batas halaman.
    const dates = [...new Set(items.map((t) => isoDate(t.date)))];
    const perDay = await prisma.transaction.groupBy({ by: ['date', 'type'], where: { AND: [counted, { date: { in: dates.map(toDbDate) } }] }, _sum: { amount: true } });
    const daySum = (d: string, t: string) => Number(perDay.find((r) => isoDate(r.date) === d && r.type === t)?._sum.amount ?? 0);
    return {
      items: items.map(serializeTx),
      days: dates.map((date) => ({ date, income: daySum(date, 'INCOME'), expense: daySum(date, 'EXPENSE') })),
      page: q.page,
      pageSize: q.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
      // Ringkasan sesuai filter. Transfer dilaporkan terpisah, tidak masuk pemasukan/pengeluaran.
      summary: { income: sum('INCOME'), expense: sum('EXPENSE'), transfer: sum('TRANSFER'), net: sum('INCOME') - sum('EXPENSE') },
    };
  });

  app.get('/transactions/:id', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    return { transaction: serializeTx(await getOwnedTransaction(req.userId, id)) };
  });

  app.post('/transactions', async (req, reply) => {
    const body = TransactionBody.parse(req.body);
    const { tx, created } = await createTransaction(req.userId, body);
    if (created) await afterExpenseChange(req.userId, [tx.date], req.log);
    return reply.status(created ? 201 : 200).send({ transaction: tx, duplicate: !created });
  });

  app.put('/transactions/:id', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const body = TransactionBody.parse(req.body);
    const transaction = await updateTransaction(req.userId, id, body);
    await afterExpenseChange(req.userId, [transaction.date], req.log);
    return { transaction };
  });

  app.delete('/transactions/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const current = await getOwnedTransaction(req.userId, id);
    const files = await attachmentKeys(prisma, [id]);
    // Entri tabungan & lampiran ikut terhapus (cascade); cicilan kembali "terjadwal", pembayaran bebas dihapus.
    await prisma.$transaction(async (tx) => {
      const payment = await tx.debtPayment.findUnique({ where: { transactionId: id } });
      if (payment) return undoPayment(tx, payment.id);
      await tx.transaction.delete({ where: { id } });
      // Menghapus setoran tidak boleh membuat saldo target negatif (ada penarikan sesudahnya).
      if (current.savingsEntry) await settleGoal(tx, current.savingsEntry.goalId);
    });
    await removeFiles(files);
    await afterExpenseChange(req.userId, [isoDate(current.date)], req.log);
    return reply.status(204).send();
  });

  /** Duplikasi: salinan dengan tanggal hari ini (atau tanggal yang diminta), tanpa ikatan ke jadwal/tabungan. */
  app.post('/transactions/:id/duplicate', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const { date } = z.object({ date: isoDateSchema.optional() }).parse(req.body ?? {});
    const src = await getOwnedTransaction(req.userId, id);
    if (src.type === 'ADJUSTMENT') return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Penyesuaian saldo tidak dapat diduplikasi.' } });
    const { tx } = await createTransaction(req.userId, {
      type: src.type as 'INCOME' | 'EXPENSE' | 'TRANSFER',
      name: src.name,
      amount: Number(src.amount),
      date: date ?? todayJakarta(),
      time: date ? src.time : nowTimeJakarta(),
      accountId: src.accountId,
      toAccountId: src.toAccountId,
      categoryId: src.categoryId,
      subcategoryId: src.subcategoryId,
      paymentMethod: src.paymentMethod,
      note: src.note,
      status: src.status,
      tags: src.tags.map((t) => t.tag.name),
      clientRequestId: randomUUID(),
    });
    await afterExpenseChange(req.userId, [tx.date], req.log);
    return reply.status(201).send({ transaction: tx });
  });

  app.get('/tags', async (req) => {
    const tags = await prisma.tag.findMany({ where: { userId: req.userId }, orderBy: { name: 'asc' }, select: { id: true, name: true } });
    return { items: tags };
  });
}
