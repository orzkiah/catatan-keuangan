// Utang (PAYABLE) & piutang (RECEIVABLE).
// Sisa = pokok − Σ pembayaran berstatus PAID. Setiap pembayaran membuat transaksi arus kas:
//   bayar utang      → PENGELUARAN Keuangan › Pembayaran utang
//   terima piutang   → PEMASUKAN Pendapatan lainnya
import { addDays, addMonths, todayJakarta } from '../../../../shared/dates.ts';
import { formatRupiah } from '../../../../shared/money.ts';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { isoDate, isoDateOrNull, toDbDate } from '../../lib/serialize.ts';

type Db = Prisma.TransactionClient | typeof prisma;

export const debtInclude = {
  account: { select: { id: true, name: true } },
  payments: { orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] },
} satisfies Prisma.DebtInclude;
type DebtRow = Prisma.DebtGetPayload<{ include: typeof debtInclude }>;

export async function getOwnedDebt(userId: string, id: string, db: Db = prisma) {
  const d = await db.debt.findFirst({ where: { id, userId }, include: debtInclude });
  if (!d) throw notFound('Data utang/piutang tidak ditemukan.');
  return d;
}

/** Total yang harus dibayar: jadwal cicilan (bisa termasuk bunga) atau pokok. */
function totalDue(d: DebtRow) {
  return d.isInstallment && d.payments.length ? d.payments.reduce((s, p) => s + Number(p.amount), 0) : Number(d.principal);
}

function computeStatus(d: DebtRow, today: string) {
  const paid = d.payments.filter((p) => p.status === 'PAID').reduce((s, p) => s + Number(p.amount), 0);
  const remaining = Math.max(0, totalDue(d) - paid);
  const overdueInstallments = d.payments.filter((p) => p.status === 'SCHEDULED' && isoDate(p.dueDate) < today);
  let status: 'ACTIVE' | 'PAID' | 'OVERDUE' = 'ACTIVE';
  if (remaining === 0) status = 'PAID';
  else if ((d.dueDate && isoDate(d.dueDate) < today) || overdueInstallments.length > 0) status = 'OVERDUE';
  return { paid, remaining, status, overdueInstallments };
}

/** Menyimpan status hasil hitung (dipakai untuk filter/indeks). Dipanggil setelah setiap perubahan. */
export async function settleDebt(db: Db, debtId: string) {
  const d = await db.debt.findUniqueOrThrow({ where: { id: debtId }, include: debtInclude });
  const { status } = computeStatus(d, todayJakarta());
  if (status !== d.status) await db.debt.update({ where: { id: debtId }, data: { status } });
}

export function serializeDebt(d: DebtRow, today = todayJakarta()) {
  const { paid, remaining, status, overdueInstallments } = computeStatus(d, today);
  const principal = Number(d.principal);
  const total = totalDue(d);
  const next = d.payments.find((p) => p.status === 'SCHEDULED');
  return {
    id: d.id,
    kind: d.kind,
    counterparty: d.counterparty,
    principal,
    paid,
    remaining,
    percentage: total > 0 ? Math.round((paid / total) * 1000) / 10 : 0,
    total,
    /** Bunga/biaya = total cicilan − pokok. */
    interest: Math.max(0, total - principal),
    provider: d.provider,
    installmentAmount: d.installmentAmount === null ? null : Number(d.installmentAmount),
    startDate: isoDate(d.startDate),
    dueDate: isoDateOrNull(d.dueDate),
    isInstallment: d.isInstallment,
    installmentCount: d.installmentCount,
    installmentsPaid: d.payments.filter((p) => p.status === 'PAID').length,
    overdueCount: overdueInstallments.length,
    nextPayment: next ? { id: next.id, dueDate: isoDate(next.dueDate), amount: Number(next.amount) } : null,
    /** Semua yang belum dibayar sampai ±40 hari ke depan (mencakup satu periode gajian), termasuk yang terlambat. */
    dueSoon: d.payments.filter((p) => p.status === 'SCHEDULED' && isoDate(p.dueDate) <= addDays(today, 40)).map((p) => ({ dueDate: isoDate(p.dueDate), amount: Number(p.amount) })),
    account: d.account,
    note: d.note,
    status,
    createdAt: d.createdAt.toISOString(),
  };
}

export function serializePayment(p: DebtRow['payments'][number]) {
  return {
    id: p.id,
    dueDate: isoDate(p.dueDate),
    amount: Number(p.amount),
    status: p.status,
    paidAt: isoDateOrNull(p.paidAt),
    transactionId: p.transactionId,
  };
}

/** Jadwal cicilan bulanan: nominal tetap (paylater, termasuk bunga) atau pokok dibagi rata dengan sisa pembulatan di cicilan terakhir. */
export function buildSchedule(principal: number, count: number, firstDue: string, fixed?: number | null) {
  if (fixed) return Array.from({ length: count }, (_, i) => ({ dueDate: addMonths(firstDue, i), amount: fixed }));
  const base = Math.floor(principal / count);
  return Array.from({ length: count }, (_, i) => ({
    dueDate: addMonths(firstDue, i),
    amount: i === count - 1 ? principal - base * (count - 1) : base,
  }));
}

/** Kategori arus kas bawaan. Jika pengguna menghapus/mengganti namanya, minta kategori dipilih manual. */
export async function cashflowCategory(db: Db, userId: string, type: 'INCOME' | 'EXPENSE', categoryId?: string | null) {
  if (categoryId) {
    const c = await db.category.findFirst({ where: { id: categoryId, userId, type } });
    if (!c) throw badRequest(type === 'INCOME' ? 'Pilih kategori pemasukan.' : 'Pilih kategori pengeluaran.');
    return { categoryId: c.id, subcategoryId: null };
  }
  if (type === 'INCOME') {
    const c = await db.category.findFirst({ where: { userId, type, name: 'Pendapatan lainnya' } });
    if (!c) throw badRequest('Kategori "Pendapatan lainnya" tidak ditemukan. Pilih kategori pemasukan secara manual.');
    return { categoryId: c.id, subcategoryId: null };
  }
  const c = await db.category.findFirst({ where: { userId, type, name: 'Keuangan' }, include: { subcategories: true } });
  if (!c) throw badRequest('Kategori "Keuangan" tidak ditemukan. Pilih kategori pengeluaran secara manual.');
  return { categoryId: c.id, subcategoryId: c.subcategories.find((s) => s.name === 'Pembayaran utang')?.id ?? null };
}

export type PaymentInput = {
  paymentId?: string | null;
  amount?: number | null;
  date: string;
  time: string;
  accountId: string;
  categoryId?: string | null;
  note?: string | null;
  clientRequestId?: string | null;
};

/**
 * Mencatat pembayaran: membayar cicilan terjadwal (paymentId) atau pembayaran bebas (utang non-cicilan).
 * Transaksi arus kas + status pembayaran + status utang diubah dalam satu transaksi DB.
 */
export async function recordPayment(userId: string, debtId: string, v: PaymentInput) {
  if (v.clientRequestId) {
    const existing = await prisma.transaction.findUnique({
      where: { userId_clientRequestId: { userId, clientRequestId: v.clientRequestId } },
      include: { debtPayment: true },
    });
    if (existing?.debtPayment) return { created: false, date: isoDate(existing.date) };
  }
  const debt = await getOwnedDebt(userId, debtId);
  const account = await prisma.account.findFirst({ where: { id: v.accountId, userId } });
  if (!account) throw badRequest('Akun tidak ditemukan.');
  const { remaining } = computeStatus(debt, todayJakarta());
  if (remaining === 0) throw badRequest('Sudah lunas. Tidak ada sisa yang perlu dibayar.');

  let amount: number;
  let scheduled: DebtRow['payments'][number] | undefined;
  if (debt.isInstallment) {
    if (!v.paymentId) throw badRequest('Pilih cicilan yang dibayar.');
    scheduled = debt.payments.find((p) => p.id === v.paymentId);
    if (!scheduled) throw notFound('Cicilan tidak ditemukan.');
    if (scheduled.status === 'PAID') throw badRequest('Cicilan ini sudah dibayar.');
    amount = Number(scheduled.amount);
  } else {
    if (!v.amount) throw badRequest('Nominal pembayaran wajib diisi.');
    if (v.amount > remaining) throw badRequest(`Nominal melebihi sisa (${formatRupiah(remaining)}).`);
    amount = v.amount;
  }

  const payable = debt.kind === 'PAYABLE';
  const type = payable ? 'EXPENSE' : 'INCOME';
  try {
    await prisma.$transaction(async (tx) => {
      const cat = await cashflowCategory(tx, userId, type, v.categoryId);
      const label = scheduled ? ` (cicilan ${debt.payments.indexOf(scheduled) + 1}/${debt.payments.length})` : '';
      const t = await tx.transaction.create({
        data: {
          userId,
          type,
          name: `${payable ? 'Bayar utang ke' : 'Terima piutang dari'} ${debt.counterparty}${label}`.slice(0, 120),
          amount: BigInt(amount),
          date: toDbDate(v.date),
          time: v.time,
          accountId: account.id,
          ...cat,
          note: v.note || null,
          status: 'COMPLETED',
          clientRequestId: v.clientRequestId ?? null,
        },
      });
      if (scheduled) {
        // Kondisi status di WHERE mencegah cicilan yang sama dibayar dua kali bersamaan.
        const r = await tx.debtPayment.updateMany({
          where: { id: scheduled.id, status: 'SCHEDULED' },
          data: { status: 'PAID', paidAt: t.date, transactionId: t.id },
        });
        if (r.count !== 1) throw badRequest('Cicilan ini sudah dibayar.');
        // Pengingat cicilan ini tidak relevan lagi setelah dibayar.
        await tx.notification.deleteMany({ where: { userId, dedupeKey: { startsWith: `inst:${scheduled.id}:` } } });
      } else {
        await tx.debtPayment.create({ data: { debtId, dueDate: t.date, amount: t.amount, status: 'PAID', paidAt: t.date, transactionId: t.id } });
        const after = computeStatus(await getOwnedDebt(userId, debtId, tx), todayJakarta());
        if (Number(debt.principal) - after.paid < 0) throw badRequest(`Nominal melebihi sisa (${formatRupiah(remaining)}).`);
        if (after.remaining === 0) await tx.notification.deleteMany({ where: { userId, dedupeKey: { startsWith: `debt:${debtId}:` } } });
      }
      await settleDebt(tx, debtId);
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002' && v.clientRequestId) return { created: false, date: v.date };
    throw e;
  }
  return { created: true, date: v.date };
}

/** Membatalkan pembayaran: transaksinya dihapus; cicilan kembali "terjadwal", pembayaran bebas dihapus. */
export async function undoPayment(db: Db, paymentId: string) {
  const p = await db.debtPayment.findUniqueOrThrow({ where: { id: paymentId }, include: { debt: true } });
  if (p.transactionId) await db.transaction.delete({ where: { id: p.transactionId } });
  if (p.debt.isInstallment) await db.debtPayment.update({ where: { id: p.id }, data: { status: 'SCHEDULED', paidAt: null, transactionId: null } });
  else await db.debtPayment.delete({ where: { id: p.id } });
  await settleDebt(db, p.debtId);
}
