import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { todayJakarta, nowTimeJakarta, isValidISODate } from '../../../../shared/dates.ts';
import { MAX_AMOUNT } from '../../../../shared/money.ts';
import { prisma } from '../../db.ts';
import { badRequest, conflict, notFound } from '../../lib/errors.ts';
import { isoDate, toDbDate } from '../../lib/serialize.ts';
import { accountBalances } from '../../services/ledger.ts';

const AccountType = z.enum(['CASH', 'BANK', 'EWALLET', 'DIGITAL_WALLET', 'SAVINGS', 'CREDIT_CARD']);
const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Warna harus format #RRGGBB.');
const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');

// Tanpa nilai bawaan: .partial() tetap mengisi .default(), sehingga mengubah satu kolom (mis. arsip) menimpa kolom lain.
const AccountFields = z.object({
  name: z.string().trim().min(1, 'Nama akun wajib diisi.').max(60),
  type: AccountType,
  initialBalance: z.number().int('Saldo awal harus bilangan bulat.').min(-MAX_AMOUNT).max(MAX_AMOUNT),
  description: z.string().trim().max(255).nullish(),
  color,
  icon: z.string().max(40),
});
const f = AccountFields.shape;
const AccountBody = AccountFields.extend({ initialBalance: f.initialBalance.default(0), color: f.color.default('#2D4BFF'), icon: f.icon.default('wallet') });
const AccountUpdate = AccountFields.partial().extend({ isArchived: z.boolean().optional() });
const ReconcileBody = z.object({
  actualBalance: z.number().int().min(-MAX_AMOUNT).max(MAX_AMOUNT),
  date: isoDateSchema.optional(),
  note: z.string().max(255).optional(),
});

type AccountRow = Awaited<ReturnType<typeof prisma.account.findFirstOrThrow>>;

function serialize(a: AccountRow, balance: number) {
  return {
    id: a.id,
    name: a.name,
    type: a.type,
    initialBalance: Number(a.initialBalance),
    balance,
    description: a.description,
    color: a.color,
    icon: a.icon,
    isArchived: a.isArchived,
    createdAt: a.createdAt.toISOString(),
  };
}

export async function getOwnedAccount(userId: string, id: string) {
  const a = await prisma.account.findFirst({ where: { id, userId } });
  if (!a) throw notFound('Akun tidak ditemukan.');
  return a;
}

export async function accountRoutes(app: FastifyInstance) {
  app.get('/accounts', async (req) => {
    const q = z.object({ includeArchived: z.coerce.boolean().optional() }).parse(req.query);
    const accounts = await prisma.account.findMany({
      where: { userId: req.userId, ...(q.includeArchived ? {} : { isArchived: false }) },
      orderBy: [{ isArchived: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    const balances = await accountBalances(req.userId, todayJakarta());
    const items = accounts.map((a) => serialize(a, balances.get(a.id) ?? 0));
    const total = items.filter((a) => !a.isArchived).reduce((s, a) => s + a.balance, 0);
    return { items, totalBalance: total };
  });

  app.post('/accounts', async (req, reply) => {
    const body = AccountBody.parse(req.body);
    const max = await prisma.account.aggregate({ where: { userId: req.userId }, _max: { sortOrder: true } });
    const a = await prisma.account.create({
      data: { ...body, initialBalance: BigInt(body.initialBalance), userId: req.userId, sortOrder: (max._max.sortOrder ?? -1) + 1 },
    });
    return reply.status(201).send({ account: serialize(a, body.initialBalance) });
  });

  // Simpan urutan akun: ids dari atas ke bawah. Akun milik pengguna lain diabaikan.
  app.put('/accounts/order', async (req) => {
    const { ids } = z.object({ ids: z.array(z.uuid()).min(1).max(200) }).parse(req.body);
    await prisma.$transaction(ids.map((id, i) => prisma.account.updateMany({ where: { id, userId: req.userId }, data: { sortOrder: i } })));
    return { ok: true };
  });

  app.get('/accounts/:id', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const a = await getOwnedAccount(req.userId, id);
    const balances = await accountBalances(req.userId, todayJakarta());
    return { account: serialize(a, balances.get(a.id) ?? 0) };
  });

  app.put('/accounts/:id', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    await getOwnedAccount(req.userId, id);
    const body = AccountUpdate.parse(req.body);
    const a = await prisma.account.update({
      where: { id },
      data: { ...body, initialBalance: body.initialBalance === undefined ? undefined : BigInt(body.initialBalance) },
    });
    const balances = await accountBalances(req.userId, todayJakarta());
    return { account: serialize(a, balances.get(a.id) ?? 0) };
  });

  app.delete('/accounts/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    await getOwnedAccount(req.userId, id);
    const used = await prisma.transaction.count({ where: { userId: req.userId, OR: [{ accountId: id }, { toAccountId: id }] } });
    const goals = await prisma.savingsGoal.count({ where: { userId: req.userId, savingsAccountId: id } });
    const recurring = await prisma.recurringTransaction.count({ where: { userId: req.userId, OR: [{ accountId: id }, { toAccountId: id }] } });
    if (used || goals || recurring) {
      throw conflict(
        'Akun ini sudah memiliki transaksi atau dipakai target tabungan/transaksi berulang, sehingga tidak dapat dihapus. Arsipkan akun agar riwayat tetap tersimpan.',
        { transactions: used, goals, recurring },
      );
    }
    await prisma.account.delete({ where: { id } });
    return reply.status(204).send();
  });

  /** Riwayat mutasi akun dengan saldo berjalan (terbaru di atas). */
  app.get('/accounts/:id/mutations', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const q = z
      .object({ from: isoDateSchema.optional(), to: isoDateSchema.optional(), limit: z.coerce.number().int().min(1).max(500).default(100) })
      .parse(req.query);
    const account = await getOwnedAccount(req.userId, id);
    const to = q.to ?? todayJakarta();
    const rows = await prisma.transaction.findMany({
      where: {
        userId: req.userId,
        status: 'COMPLETED',
        OR: [{ accountId: id }, { toAccountId: id }],
        date: { lte: toDbDate(to), ...(q.from ? { gte: toDbDate(q.from) } : {}) },
      },
      orderBy: [{ date: 'desc' }, { time: 'desc' }, { createdAt: 'desc' }],
      take: q.limit,
      include: { category: { select: { name: true, color: true, icon: true } }, account: { select: { name: true } }, toAccount: { select: { name: true } } },
    });
    const balances = await accountBalances(req.userId, to);
    let running = balances.get(id) ?? 0;
    const items = rows.map((t) => {
      const amount = Number(t.amount);
      const delta =
        t.type === 'INCOME'
          ? amount
          : t.type === 'EXPENSE'
            ? -amount
            : t.type === 'ADJUSTMENT'
              ? amount * (t.adjustmentSign ?? 1)
              : t.toAccountId === id
                ? amount
                : -amount;
      const item = {
        id: t.id,
        type: t.type,
        name: t.name,
        date: isoDate(t.date),
        time: t.time,
        amount,
        delta,
        balanceAfter: running,
        category: t.category,
        counterpart: t.type === 'TRANSFER' ? (t.toAccountId === id ? t.account.name : t.toAccount?.name) : null,
      };
      running -= delta;
      return item;
    });
    return { account: serialize(account, balances.get(id) ?? 0), items };
  });

  /** Rekonsiliasi: samakan saldo tercatat dengan saldo sebenarnya lewat transaksi penyesuaian. */
  app.post('/accounts/:id/reconcile', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const body = ReconcileBody.parse(req.body);
    const account = await getOwnedAccount(req.userId, id);
    const date = body.date ?? todayJakarta();
    const current = (await accountBalances(req.userId, date)).get(id) ?? 0;
    const diff = body.actualBalance - current;
    if (diff === 0) return { adjusted: false, difference: 0, balance: current };
    if (Math.abs(diff) > MAX_AMOUNT) throw badRequest('Selisih terlalu besar.');
    await prisma.transaction.create({
      data: {
        userId: req.userId,
        type: 'ADJUSTMENT',
        name: `Penyesuaian saldo ${account.name}`,
        amount: BigInt(Math.abs(diff)),
        adjustmentSign: diff > 0 ? 1 : -1,
        date: toDbDate(date),
        time: date === todayJakarta() ? nowTimeJakarta() : '23:59',
        accountId: id,
        note: body.note ?? 'Rekonsiliasi saldo',
      },
    });
    return { adjusted: true, difference: diff, balance: body.actualBalance };
  });
}
