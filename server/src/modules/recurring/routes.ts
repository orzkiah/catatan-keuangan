import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { addDays, isValidISODate, todayJakarta } from '../../../../shared/dates.ts';
import { MAX_AMOUNT } from '../../../../shared/money.ts';
import { prisma } from '../../db.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { isoDate, toDbDate } from '../../lib/serialize.ts';
import { attachmentKeys, removeFiles } from '../attachments/routes.ts';
import { afterExpenseChange } from '../budgets/service.ts';
import { serializeTx, txInclude } from '../transactions/service.ts';
import {
  getOwnedRecurring,
  initialNextRun,
  nextOccurrence,
  payOccurrence,
  RecurringBody,
  recurringData,
  recurringInclude,
  runRecurring,
  serializeRecurring,
  validateRecurringRefs,
} from './service.ts';

const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');
const Id = z.object({ id: z.uuid() });

export async function recurringRoutes(app: FastifyInstance) {
  app.get('/recurring', async (req) => {
    const q = z
      .object({ mode: z.enum(['AUTO', 'REMINDER']).optional(), active: z.enum(['true', 'false']).optional() })
      .parse(req.query);
    await runRecurring({ userId: req.userId, log: req.log });
    const rows = await prisma.recurringTransaction.findMany({
      where: { userId: req.userId, ...(q.mode ? { mode: q.mode } : {}), ...(q.active ? { isActive: q.active === 'true' } : {}) },
      include: recurringInclude,
      orderBy: [{ isActive: 'desc' }, { nextRunDate: 'asc' }, { name: 'asc' }],
    });
    const today = todayJakarta();
    const items = await Promise.all(rows.map((r) => serializeRecurring(r, today)));
    const monthly = (it: (typeof items)[number]) => {
      const f = { DAILY: 30, WEEKLY: 52 / 12, MONTHLY: 1, YEARLY: 1 / 12 }[it.frequency] / it.interval;
      return it.amount * f;
    };
    const active = items.filter((i) => i.isActive);
    return {
      summary: {
        activeCount: active.length,
        unpaidCount: items.reduce((s, i) => s + i.unpaidDates.length, 0),
        monthlyIncome: Math.round(active.filter((i) => i.type === 'INCOME').reduce((s, i) => s + monthly(i), 0)),
        monthlyExpense: Math.round(active.filter((i) => i.type === 'EXPENSE').reduce((s, i) => s + monthly(i), 0)),
      },
      items,
    };
  });

  app.post('/recurring', async (req, reply) => {
    const v = RecurringBody.parse(req.body);
    await validateRecurringRefs(req.userId, v);
    const r = await prisma.recurringTransaction.create({
      data: { ...recurringData(v), userId: req.userId, nextRunDate: toDbDate(initialNextRun(v)) },
      include: recurringInclude,
    });
    await runRecurring({ userId: req.userId, log: req.log });
    return reply.status(201).send({ recurring: await serializeRecurring(await getOwnedRecurring(req.userId, r.id)) });
  });

  app.get('/recurring/:id', async (req) => {
    const { id } = Id.parse(req.params);
    const r = await getOwnedRecurring(req.userId, id);
    const history = await prisma.transaction.findMany({
      where: { userId: req.userId, recurringId: id },
      include: txInclude,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 36,
    });
    return { recurring: await serializeRecurring(r), history: history.map(serializeTx) };
  });

  app.put('/recurring/:id', async (req) => {
    const { id } = Id.parse(req.params);
    const old = await getOwnedRecurring(req.userId, id);
    const v = RecurringBody.parse(req.body);
    await validateRecurringRefs(req.userId, v);
    // Perubahan berlaku mulai hari ini: kejadian lampau yang sudah tercatat tidak diubah dan tidak dibuat ulang.
    // Tagihan yang jadwalnya tidak berubah (mis. hanya nominalnya) tetap menagih tunggakan lama.
    const sameSchedule =
      v.mode === 'REMINDER' && old.mode === v.mode && old.isActive && old.frequency === v.frequency && old.interval === v.interval && isoDate(old.startDate) === v.startDate;
    const today = todayJakarta();
    const next = nextOccurrence({ ...v, endDate: v.endDate ?? null }, v.startDate > today ? v.startDate : today) ?? addDays(today, 1);
    await prisma.recurringTransaction.update({ where: { id }, data: { ...recurringData(v), ...(sameSchedule ? {} : { nextRunDate: toDbDate(next) }) } });
    await runRecurring({ userId: req.userId, log: req.log });
    return { recurring: await serializeRecurring(await getOwnedRecurring(req.userId, id)) };
  });

  app.delete('/recurring/:id', async (req, reply) => {
    const { id } = Id.parse(req.params);
    await getOwnedRecurring(req.userId, id);
    // Transaksi yang sudah tercatat tetap ada (relasi di-set NULL), hanya jadwalnya yang dihapus.
    await prisma.recurringTransaction.delete({ where: { id } });
    await prisma.notification.deleteMany({ where: { userId: req.userId, link: `/recurring/${id}` } });
    return reply.status(204).send();
  });

  app.post('/recurring/:id/pay', async (req, reply) => {
    const { id } = Id.parse(req.params);
    const b = z
      .object({
        date: isoDateSchema,
        paidDate: isoDateSchema.optional(),
        amount: z.number().int().positive().max(MAX_AMOUNT).optional(),
        accountId: z.uuid().optional(),
      })
      .parse(req.body);
    const res = await payOccurrence(req.userId, id, b.date, b);
    return reply.status(res.created ? 201 : 200).send(res);
  });

  app.delete('/recurring/:id/pay/:date', async (req, reply) => {
    const { id, date } = z.object({ id: z.uuid(), date: isoDateSchema }).parse(req.params);
    await getOwnedRecurring(req.userId, id);
    const t = await prisma.transaction.findUnique({ where: { recurringId_occurrenceDate: { recurringId: id, occurrenceDate: toDbDate(date) } } });
    if (!t || t.userId !== req.userId) throw notFound('Pembayaran untuk jadwal ini tidak ditemukan.');
    if (t.type === 'TRANSFER' && (await prisma.savingsTransaction.count({ where: { transactionId: t.id } }))) throw badRequest('Transaksi ini terhubung ke tabungan.');
    const files = await attachmentKeys(prisma, [t.id]);
    await prisma.transaction.delete({ where: { id: t.id } });
    await removeFiles(files);
    if (t.type === 'EXPENSE') await afterExpenseChange(req.userId, [t.date.toISOString().slice(0, 10)], req.log);
    return reply.status(204).send();
  });
}
