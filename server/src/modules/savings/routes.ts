import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isValidISODate, isValidTime, nowTimeJakarta, todayJakarta } from '../../../../shared/dates.ts';
import { MAX_AMOUNT } from '../../../../shared/money.ts';
import { prisma } from '../../db.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { isoDate, toDbDate } from '../../lib/serialize.ts';
import { accountBalances } from '../../services/ledger.ts';
import { attachmentKeys, removeFiles } from '../attachments/routes.ts';
import { addEntry, getOwnedGoal, goalInclude, settleGoal, summarizeGoal } from './service.ts';

const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');
const amount = (label: string) =>
  z
    .number({ error: `${label} wajib diisi.` })
    .int(`${label} harus bilangan bulat rupiah.`)
    .positive(`${label} harus lebih dari 0.`)
    .max(MAX_AMOUNT, `${label} terlalu besar.`);
const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Warna harus format #RRGGBB.');

// Tanpa nilai bawaan: .partial() tetap mengisi .default() (lihat AccountFields di modul akun).
const GoalFields = z.object({
  name: z.string().trim().min(1, 'Nama target wajib diisi.').max(80, 'Nama target maksimal 80 karakter.'),
  targetAmount: amount('Nominal target'),
  deadline: isoDateSchema.nullish(),
  /** Kosong → akun tabungan baru dibuat otomatis dengan nama target. */
  savingsAccountId: z.uuid().nullish(),
  color,
  icon: z.string().max(40),
});
const GoalBody = GoalFields.extend({ color: color.default('#7339D6'), icon: GoalFields.shape.icon.default('piggy-bank') });
const GoalUpdate = GoalFields.partial().extend({ archived: z.boolean().optional() });

const EntryBody = z.object({
  kind: z.enum(['DEPOSIT', 'WITHDRAW']),
  amount: amount('Nominal'),
  date: isoDateSchema.optional(),
  time: z.string().refine(isValidTime, 'Jam harus format HH:mm.').optional(),
  accountId: z.uuid('Akun wajib dipilih.'),
  note: z.string().trim().max(1000).nullish(),
  clientRequestId: z.uuid().nullish(),
});

const idParam = z.object({ id: z.uuid() });

async function resolveSavingsAccount(userId: string, name: string, savingsAccountId: string | null | undefined) {
  if (!savingsAccountId) {
    // Nama akun unik per pengguna: tambahkan nomor bila sudah ada.
    let accName = `Tabungan ${name}`.slice(0, 60);
    // Nomornya disisihkan dulu: nama panjang yang dipotong setelah diberi nomor akan selalu sama dan berputar tanpa henti.
    for (let i = 2; await prisma.account.findFirst({ where: { userId, name: accName } }); i++) accName = `${`Tabungan ${name}`.slice(0, 59 - String(i).length)} ${i}`;
    const max = await prisma.account.aggregate({ where: { userId }, _max: { sortOrder: true } });
    const acc = await prisma.account.create({ data: { userId, name: accName, type: 'SAVINGS', color: '#7339D6', icon: 'piggy-bank', sortOrder: (max._max.sortOrder ?? -1) + 1 } });
    return acc.id;
  }
  const acc = await prisma.account.findFirst({ where: { id: savingsAccountId, userId } });
  if (!acc) throw badRequest('Akun tabungan tidak ditemukan.');
  if (acc.type !== 'SAVINGS') throw badRequest('Pilih akun bertipe Tabungan untuk menyimpan dana target.');
  if (acc.isArchived) throw badRequest('Akun tabungan sudah diarsipkan.');
  return acc.id;
}

export async function savingsRoutes(app: FastifyInstance) {
  app.get('/savings', async (req) => {
    const goals = await prisma.savingsGoal.findMany({
      where: { userId: req.userId },
      include: goalInclude,
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
    });
    const today = todayJakarta();
    const items = await Promise.all(goals.map((g) => summarizeGoal(g, today)));
    const visible = items.filter((g) => g.status !== 'ARCHIVED');
    return {
      totalCollected: items.reduce((s, g) => s + g.collected, 0),
      totalTarget: visible.reduce((s, g) => s + g.targetAmount, 0),
      activeCount: items.filter((g) => g.status === 'ACTIVE').length,
      achievedCount: items.filter((g) => g.status === 'ACHIEVED').length,
      items,
    };
  });

  app.post('/savings', async (req, reply) => {
    const body = GoalBody.parse(req.body);
    const savingsAccountId = await resolveSavingsAccount(req.userId, body.name, body.savingsAccountId);
    const g = await prisma.savingsGoal.create({
      data: {
        userId: req.userId,
        name: body.name,
        targetAmount: BigInt(body.targetAmount),
        deadline: body.deadline ? toDbDate(body.deadline) : null,
        savingsAccountId,
        color: body.color,
        icon: body.icon,
      },
      include: goalInclude,
    });
    return reply.status(201).send({ goal: await summarizeGoal(g) });
  });

  app.get('/savings/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const g = await getOwnedGoal(req.userId, id);
    const entries = await prisma.savingsTransaction.findMany({
      where: { goalId: id },
      include: { transaction: { include: { account: { select: { name: true } }, toAccount: { select: { name: true } } } } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    const balances = await accountBalances(req.userId, todayJakarta());
    return {
      goal: await summarizeGoal(g),
      savingsAccountBalance: balances.get(g.savingsAccountId) ?? 0,
      entries: entries.map((e) => ({
        id: e.id,
        kind: e.kind,
        amount: Number(e.amount),
        date: isoDate(e.date),
        transactionId: e.transactionId,
        note: e.transaction.note,
        // Akun di sisi lain transfer (sumber setoran / tujuan penarikan).
        account: e.kind === 'DEPOSIT' ? e.transaction.account.name : (e.transaction.toAccount?.name ?? '-'),
      })),
    };
  });

  app.put('/savings/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const body = GoalUpdate.parse(req.body);
    const g = await getOwnedGoal(req.userId, id);
    let savingsAccountId: string | undefined;
    if (body.savingsAccountId && body.savingsAccountId !== g.savingsAccountId) {
      const used = await prisma.savingsTransaction.count({ where: { goalId: id } });
      if (used > 0) throw badRequest('Akun tabungan tidak dapat diganti setelah ada setoran. Buat target baru bila perlu.');
      savingsAccountId = await resolveSavingsAccount(req.userId, body.name ?? g.name, body.savingsAccountId);
    }
    await prisma.$transaction(async (tx) => {
      await tx.savingsGoal.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.targetAmount !== undefined ? { targetAmount: BigInt(body.targetAmount) } : {}),
          ...(body.deadline !== undefined ? { deadline: body.deadline ? toDbDate(body.deadline) : null } : {}),
          ...(body.color !== undefined ? { color: body.color } : {}),
          ...(body.icon !== undefined ? { icon: body.icon } : {}),
          ...(savingsAccountId ? { savingsAccountId } : {}),
          ...(body.archived === true ? { status: 'ARCHIVED' } : body.archived === false ? { status: 'ACTIVE' } : {}),
        },
      });
      // Target diubah / diaktifkan kembali → status tercapai dihitung ulang.
      await settleGoal(tx, id);
    });
    return { goal: await summarizeGoal(await getOwnedGoal(req.userId, id)) };
  });

  /** Menghapus target saja. Transfer yang sudah terjadi tetap tercatat sebagai transfer biasa (uangnya memang sudah pindah). */
  app.delete('/savings/:id', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    await getOwnedGoal(req.userId, id);
    await prisma.savingsGoal.delete({ where: { id } });
    return reply.status(204).send();
  });

  app.post('/savings/:id/entries', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    const body = EntryBody.parse(req.body);
    const r = await addEntry(req.userId, id, {
      ...body,
      date: body.date ?? todayJakarta(),
      time: body.time ?? nowTimeJakarta(),
    });
    return reply.status(r.created ? 201 : 200).send({ entryId: r.entryId, duplicate: !r.created, goal: await summarizeGoal(await getOwnedGoal(req.userId, id)) });
  });

  /** Membatalkan setor/tarik: transfernya ikut dihapus sehingga saldo akun kembali. */
  app.delete('/savings/:id/entries/:entryId', async (req, reply) => {
    const { id, entryId } = z.object({ id: z.uuid(), entryId: z.uuid() }).parse(req.params);
    await getOwnedGoal(req.userId, id);
    const entry = await prisma.savingsTransaction.findFirst({ where: { id: entryId, goalId: id } });
    if (!entry) throw notFound('Riwayat setoran tidak ditemukan.');
    const files = await attachmentKeys(prisma, [entry.transactionId]);
    await prisma.$transaction(async (tx) => {
      await tx.transaction.delete({ where: { id: entry.transactionId } });
      await settleGoal(tx, id);
    });
    await removeFiles(files);
    return reply.status(204).send();
  });
}
