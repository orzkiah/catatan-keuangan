import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { addMonths, isValidISODate, isValidTime, nowTimeJakarta, todayJakarta } from '../../../../shared/dates.ts';
import { MAX_AMOUNT } from '../../../../shared/money.ts';
import { prisma } from '../../db.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { toDbDate } from '../../lib/serialize.ts';
import { attachmentKeys, removeFiles } from '../attachments/routes.ts';
import { afterExpenseChange } from '../budgets/service.ts';
import {
  buildSchedule,
  cashflowCategory,
  debtInclude,
  getOwnedDebt,
  recordPayment,
  serializeDebt,
  serializePayment,
  settleDebt,
  undoPayment,
} from './service.ts';

const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');
const amount = (label: string) =>
  z
    .number({ error: `${label} wajib diisi.` })
    .int(`${label} harus bilangan bulat rupiah.`)
    .positive(`${label} harus lebih dari 0.`)
    .max(MAX_AMOUNT, `${label} terlalu besar.`);

const DebtBody = z
  .object({
    kind: z.enum(['PAYABLE', 'RECEIVABLE']),
    counterparty: z.string().trim().min(1, 'Nama pihak wajib diisi.').max(100, 'Nama pihak maksimal 100 karakter.'),
    principal: amount('Nominal awal'),
    startDate: isoDateSchema,
    dueDate: isoDateSchema.nullish(),
    isInstallment: z.boolean().default(false),
    installmentCount: z.number().int().min(2, 'Jumlah cicilan minimal 2 kali.').max(360, 'Jumlah cicilan maksimal 360 kali.').nullish(),
    firstDueDate: isoDateSchema.nullish(),
    /** Paylater/kartu kredit/leasing, mis. "shopee-paylater". */
    provider: z.string().trim().max(40).nullish(),
    /** Cicilan tetap per bulan termasuk bunga (kosong = pokok dibagi rata). */
    installmentAmount: amount('Cicilan per bulan').nullish(),
    accountId: z.uuid().nullish(),
    note: z.string().trim().max(1000).nullish(),
    /** Catat uang yang diterima (utang) / dipinjamkan (piutang) sebagai transaksi pada akun terpilih. */
    recordCashflow: z.boolean().default(false),
    cashflowCategoryId: z.uuid().nullish(),
  })
  .superRefine((v, ctx) => {
    if (v.isInstallment && !v.installmentCount) ctx.addIssue({ code: 'custom', path: ['installmentCount'], message: 'Jumlah cicilan wajib diisi.' });
    if (v.isInstallment && v.installmentCount && v.principal < v.installmentCount)
      ctx.addIssue({ code: 'custom', path: ['installmentCount'], message: 'Jumlah cicilan melebihi nominal.' });
    if (v.isInstallment && v.installmentCount && v.installmentAmount && v.installmentAmount * v.installmentCount < v.principal)
      ctx.addIssue({ code: 'custom', path: ['installmentAmount'], message: 'Total cicilan lebih kecil dari pokok.' });
    if (v.dueDate && v.dueDate < v.startDate) ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'Jatuh tempo tidak boleh sebelum tanggal mulai.' });
    if (v.firstDueDate && v.firstDueDate < v.startDate)
      ctx.addIssue({ code: 'custom', path: ['firstDueDate'], message: 'Cicilan pertama tidak boleh sebelum tanggal mulai.' });
    if (v.recordCashflow && !v.accountId) ctx.addIssue({ code: 'custom', path: ['accountId'], message: 'Pilih akun untuk mencatat arus kas.' });
  });

const DebtUpdate = z.object({
  counterparty: z.string().trim().min(1, 'Nama pihak wajib diisi.').max(100).optional(),
  principal: amount('Nominal awal').optional(),
  dueDate: isoDateSchema.nullish(),
  accountId: z.uuid().nullish(),
  note: z.string().trim().max(1000).nullish(),
});

const PaymentBody = z.object({
  paymentId: z.uuid().nullish(),
  amount: amount('Nominal pembayaran').nullish(),
  date: isoDateSchema.optional(),
  time: z.string().refine(isValidTime, 'Jam harus format HH:mm.').optional(),
  accountId: z.uuid('Akun wajib dipilih.'),
  categoryId: z.uuid().nullish(),
  note: z.string().trim().max(1000).nullish(),
  clientRequestId: z.uuid().nullish(),
});

const idParam = z.object({ id: z.uuid() });

export async function debtRoutes(app: FastifyInstance) {
  app.get('/debts', async (req) => {
    const q = z.object({ kind: z.enum(['PAYABLE', 'RECEIVABLE']).optional() }).parse(req.query);
    const rows = await prisma.debt.findMany({
      where: { userId: req.userId, ...(q.kind ? { kind: q.kind } : {}) },
      include: debtInclude,
      orderBy: [{ createdAt: 'desc' }],
    });
    const today = todayJakarta();
    const items = rows.map((d) => serializeDebt(d, today));
    // Urutan: terlambat → aktif → lunas.
    const rank = { OVERDUE: 0, ACTIVE: 1, PAID: 2 } as const;
    items.sort((a, b) => rank[a.status] - rank[b.status]);
    const open = items.filter((d) => d.status !== 'PAID');
    return {
      summary: {
        payableRemaining: open.filter((d) => d.kind === 'PAYABLE').reduce((s, d) => s + d.remaining, 0),
        receivableRemaining: open.filter((d) => d.kind === 'RECEIVABLE').reduce((s, d) => s + d.remaining, 0),
        overdueCount: items.filter((d) => d.status === 'OVERDUE').length,
        activeCount: open.length,
      },
      items,
    };
  });

  app.post('/debts', async (req, reply) => {
    const v = DebtBody.parse(req.body);
    if (v.accountId) {
      const acc = await prisma.account.findFirst({ where: { id: v.accountId, userId: req.userId } });
      if (!acc) throw badRequest('Akun tidak ditemukan.');
    }
    const schedule =
      v.isInstallment && v.installmentCount ? buildSchedule(v.principal, v.installmentCount, v.firstDueDate ?? addMonths(v.startDate, 1), v.installmentAmount) : [];
    const dueDate = schedule.length ? schedule[schedule.length - 1]!.dueDate : (v.dueDate ?? null);
    const debt = await prisma.$transaction(async (tx) => {
      const d = await tx.debt.create({
        data: {
          userId: req.userId,
          kind: v.kind,
          counterparty: v.counterparty,
          principal: BigInt(v.principal),
          startDate: toDbDate(v.startDate),
          dueDate: dueDate ? toDbDate(dueDate) : null,
          isInstallment: v.isInstallment,
          installmentCount: v.isInstallment ? v.installmentCount! : null,
          provider: v.provider || null,
          installmentAmount: v.isInstallment && v.installmentAmount ? BigInt(v.installmentAmount) : null,
          accountId: v.accountId ?? null,
          note: v.note || null,
          payments: { create: schedule.map((s) => ({ dueDate: toDbDate(s.dueDate), amount: BigInt(s.amount) })) },
        },
      });
      if (v.recordCashflow && v.accountId) {
        // Utang: uang pinjaman diterima (pemasukan). Piutang: uang dipinjamkan (pengeluaran Keuangan).
        const type = v.kind === 'PAYABLE' ? 'INCOME' : 'EXPENSE';
        const cat = await cashflowCategory(tx, req.userId, type, v.cashflowCategoryId);
        await tx.transaction.create({
          data: {
            userId: req.userId,
            type,
            name: `${v.kind === 'PAYABLE' ? 'Pinjaman dari' : 'Pinjaman ke'} ${v.counterparty}`.slice(0, 120),
            amount: BigInt(v.principal),
            date: toDbDate(v.startDate),
            time: nowTimeJakarta(),
            accountId: v.accountId,
            categoryId: cat.categoryId,
            subcategoryId: type === 'EXPENSE' ? null : cat.subcategoryId,
            note: v.note || null,
            status: 'COMPLETED',
          },
        });
      }
      await settleDebt(tx, d.id);
      return d;
    });
    if (v.recordCashflow && v.kind === 'RECEIVABLE') await afterExpenseChange(req.userId, [v.startDate], req.log);
    const full = await getOwnedDebt(req.userId, debt.id);
    return reply.status(201).send({ debt: serializeDebt(full), payments: full.payments.map(serializePayment) });
  });

  app.get('/debts/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const d = await getOwnedDebt(req.userId, id);
    return { debt: serializeDebt(d), payments: d.payments.map(serializePayment) };
  });

  app.put('/debts/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const v = DebtUpdate.parse(req.body);
    const d = await getOwnedDebt(req.userId, id);
    if (v.principal !== undefined && v.principal !== Number(d.principal)) {
      if (d.isInstallment) throw badRequest('Nominal utang cicilan tidak dapat diubah karena jadwal sudah dibuat. Hapus lalu buat ulang.');
      const paid = d.payments.filter((p) => p.status === 'PAID').reduce((s, p) => s + Number(p.amount), 0);
      if (v.principal < paid) throw badRequest('Nominal awal tidak boleh lebih kecil dari jumlah yang sudah dibayar.');
    }
    if (v.dueDate && v.dueDate < d.startDate.toISOString().slice(0, 10)) throw badRequest('Jatuh tempo tidak boleh sebelum tanggal mulai.');
    if (d.isInstallment && v.dueDate !== undefined) throw badRequest('Jatuh tempo utang cicilan mengikuti jadwal cicilan.');
    if (v.accountId) {
      const acc = await prisma.account.findFirst({ where: { id: v.accountId, userId: req.userId } });
      if (!acc) throw badRequest('Akun tidak ditemukan.');
    }
    await prisma.$transaction(async (tx) => {
      await tx.debt.update({
        where: { id },
        data: {
          ...(v.counterparty !== undefined ? { counterparty: v.counterparty } : {}),
          ...(v.principal !== undefined ? { principal: BigInt(v.principal) } : {}),
          ...(v.dueDate !== undefined ? { dueDate: v.dueDate ? toDbDate(v.dueDate) : null } : {}),
          ...(v.accountId !== undefined ? { accountId: v.accountId } : {}),
          ...(v.note !== undefined ? { note: v.note || null } : {}),
        },
      });
      await settleDebt(tx, id);
    });
    const full = await getOwnedDebt(req.userId, id);
    return { debt: serializeDebt(full), payments: full.payments.map(serializePayment) };
  });

  /** Menghapus catatan utang & jadwalnya. Transaksi pembayaran yang sudah terjadi tetap ada di riwayat transaksi. */
  app.delete('/debts/:id', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    await getOwnedDebt(req.userId, id);
    await prisma.debt.delete({ where: { id } });
    await prisma.notification.deleteMany({ where: { userId: req.userId, link: `/debt/${id}` } });
    return reply.status(204).send();
  });

  app.post('/debts/:id/payments', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    const v = PaymentBody.parse(req.body);
    const r = await recordPayment(req.userId, id, { ...v, date: v.date ?? todayJakarta(), time: v.time ?? nowTimeJakarta() });
    if (r.created) await afterExpenseChange(req.userId, [r.date], req.log);
    const full = await getOwnedDebt(req.userId, id);
    return reply
      .status(r.created ? 201 : 200)
      .send({ duplicate: !r.created, debt: serializeDebt(full), payments: full.payments.map(serializePayment) });
  });

  app.delete('/debts/:id/payments/:paymentId', async (req) => {
    const { id, paymentId } = z.object({ id: z.uuid(), paymentId: z.uuid() }).parse(req.params);
    const d = await getOwnedDebt(req.userId, id);
    const p = d.payments.find((x) => x.id === paymentId);
    if (!p) throw notFound('Pembayaran tidak ditemukan.');
    if (p.status !== 'PAID') throw badRequest('Cicilan ini belum dibayar.');
    const files = await attachmentKeys(prisma, p.transactionId ? [p.transactionId] : []);
    await prisma.$transaction((tx) => undoPayment(tx, paymentId));
    await removeFiles(files);
    const full = await getOwnedDebt(req.userId, id);
    return { debt: serializeDebt(full), payments: full.payments.map(serializePayment) };
  });
}
