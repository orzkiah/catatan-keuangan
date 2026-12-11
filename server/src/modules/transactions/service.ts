import { z } from 'zod';
import { isValidISODate, isValidTime } from '../../../../shared/dates.ts';
import { MAX_AMOUNT } from '../../../../shared/money.ts';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { isoDate, isoDateOrNull, toDbDate } from '../../lib/serialize.ts';
import { settleGoal } from '../savings/service.ts';

export const PaymentMethod = z.enum(['CASH', 'DEBIT', 'CREDIT', 'TRANSFER', 'EWALLET', 'QRIS', 'OTHER']);

export const TransactionBody = z
  .object({
    type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
    name: z.string().trim().min(1, 'Nama transaksi wajib diisi.').max(120, 'Nama transaksi maksimal 120 karakter.'),
    amount: z
      .number({ error: 'Nominal wajib diisi.' })
      .int('Nominal harus bilangan bulat rupiah.')
      .positive('Nominal harus lebih dari 0.')
      .max(MAX_AMOUNT, 'Nominal terlalu besar.'),
    date: z.string().refine(isValidISODate, 'Tanggal tidak valid.'),
    time: z.string().refine(isValidTime, 'Jam harus format HH:mm.').default('00:00'),
    accountId: z.uuid('Akun wajib dipilih.'),
    toAccountId: z.uuid().nullish(),
    categoryId: z.uuid().nullish(),
    subcategoryId: z.uuid().nullish(),
    paymentMethod: PaymentMethod.nullish(),
    note: z.string().trim().max(1000, 'Catatan maksimal 1000 karakter.').nullish(),
    status: z.enum(['COMPLETED', 'PENDING']).default('COMPLETED'),
    tags: z.array(z.string().trim().min(1).max(40)).max(10, 'Maksimal 10 tag.').default([]),
    clientRequestId: z.uuid().nullish(),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'TRANSFER') {
      if (!v.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Akun tujuan transfer wajib dipilih.' });
      else if (v.toAccountId === v.accountId)
        ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Akun tujuan harus berbeda dari akun asal.' });
    } else if (!v.categoryId) {
      ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Kategori wajib dipilih.' });
    }
  });

export type TransactionInput = z.infer<typeof TransactionBody>;

export const txInclude = {
  account: { select: { id: true, name: true, color: true, icon: true } },
  toAccount: { select: { id: true, name: true, color: true, icon: true } },
  category: { select: { id: true, name: true, color: true, icon: true, type: true } },
  subcategory: { select: { id: true, name: true } },
  tags: { include: { tag: { select: { name: true } } } },
  recurring: { select: { id: true, kind: true } },
  savingsEntry: { select: { goalId: true, kind: true } },
  debtPayment: { select: { debtId: true } },
} satisfies Prisma.TransactionInclude;

type TxWithRelations = Prisma.TransactionGetPayload<{ include: typeof txInclude }>;

export function serializeTx(t: TxWithRelations) {
  return {
    id: t.id,
    type: t.type,
    name: t.name,
    amount: Number(t.amount),
    date: isoDate(t.date),
    time: t.time,
    account: t.account,
    toAccount: t.toAccount,
    category: t.category,
    subcategory: t.subcategory,
    paymentMethod: t.paymentMethod,
    note: t.note,
    status: t.status,
    adjustmentSign: t.adjustmentSign,
    tags: t.tags.map((x) => x.tag.name),
    recurring: t.recurring,
    occurrenceDate: isoDateOrNull(t.occurrenceDate),
    savings: t.savingsEntry,
    debt: t.debtPayment,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

/** Memastikan akun, kategori, subkategori milik pengguna & konsisten dengan jenis transaksi. */
async function validateRefs(userId: string, v: TransactionInput) {
  const account = await prisma.account.findFirst({ where: { id: v.accountId, userId } });
  if (!account) throw badRequest('Akun tidak ditemukan.');
  if (v.type === 'TRANSFER') {
    const to = await prisma.account.findFirst({ where: { id: v.toAccountId!, userId } });
    if (!to) throw badRequest('Akun tujuan tidak ditemukan.');
    return;
  }
  const category = await prisma.category.findFirst({ where: { id: v.categoryId!, userId } });
  if (!category) throw badRequest('Kategori tidak ditemukan.');
  if (category.type !== v.type) {
    throw badRequest(v.type === 'INCOME' ? 'Pilih kategori pemasukan.' : 'Pilih kategori pengeluaran.');
  }
  if (v.subcategoryId) {
    const sub = await prisma.subcategory.findFirst({ where: { id: v.subcategoryId, categoryId: category.id } });
    if (!sub) throw badRequest('Subkategori tidak sesuai dengan kategori.');
  }
}

async function tagIds(tx: Prisma.TransactionClient, userId: string, names: string[]) {
  const unique = [...new Set(names.map((n) => n.toLowerCase()))];
  const ids: string[] = [];
  for (const name of unique) {
    const tag = await tx.tag.upsert({ where: { userId_name: { userId, name } }, update: {}, create: { userId, name } });
    ids.push(tag.id);
  }
  return ids;
}

function dataFrom(v: TransactionInput) {
  const isTransfer = v.type === 'TRANSFER';
  return {
    type: v.type,
    name: v.name,
    amount: BigInt(v.amount),
    date: toDbDate(v.date),
    time: v.time,
    accountId: v.accountId,
    toAccountId: isTransfer ? v.toAccountId! : null,
    categoryId: isTransfer ? null : v.categoryId!,
    subcategoryId: isTransfer ? null : (v.subcategoryId ?? null),
    paymentMethod: v.paymentMethod ?? null,
    note: v.note || null,
    status: v.status,
  };
}

/**
 * Membuat transaksi. Jika clientRequestId sama dengan transaksi yang sudah ada (tombol simpan ditekan dua kali,
 * atau jaringan mengulang permintaan), transaksi lama dikembalikan — tidak ada duplikat.
 */
export async function createTransaction(userId: string, v: TransactionInput, extra: Partial<Prisma.TransactionUncheckedCreateInput> = {}) {
  if (v.clientRequestId) {
    const existing = await prisma.transaction.findUnique({
      where: { userId_clientRequestId: { userId, clientRequestId: v.clientRequestId } },
      include: txInclude,
    });
    if (existing) return { tx: serializeTx(existing), created: false };
  }
  await validateRefs(userId, v);
  try {
    const created = await prisma.$transaction(async (tx) => {
      const ids = await tagIds(tx, userId, v.tags);
      return tx.transaction.create({
        data: {
          ...dataFrom(v),
          ...extra,
          userId,
          clientRequestId: v.clientRequestId ?? null,
          tags: { create: ids.map((tagId) => ({ tagId })) },
        },
        include: txInclude,
      });
    });
    return { tx: serializeTx(created), created: true };
  } catch (e) {
    // Dua permintaan identik yang tiba bersamaan: yang kalah balapan mengembalikan transaksi pemenang.
    if ((e as { code?: string }).code === 'P2002' && v.clientRequestId) {
      const existing = await prisma.transaction.findUniqueOrThrow({
        where: { userId_clientRequestId: { userId, clientRequestId: v.clientRequestId } },
        include: txInclude,
      });
      return { tx: serializeTx(existing), created: false };
    }
    throw e;
  }
}

export async function getOwnedTransaction(userId: string, id: string) {
  const t = await prisma.transaction.findFirst({ where: { id, userId }, include: txInclude });
  if (!t) throw notFound('Transaksi tidak ditemukan.');
  return t;
}

export async function updateTransaction(userId: string, id: string, v: TransactionInput) {
  const current = await getOwnedTransaction(userId, id);
  if (current.type === 'ADJUSTMENT') throw badRequest('Transaksi penyesuaian saldo tidak dapat diedit. Hapus lalu lakukan rekonsiliasi ulang.');
  if (
    current.savingsEntry &&
    (v.type !== 'TRANSFER' ||
      v.toAccountId !== current.toAccountId ||
      (current.savingsEntry.kind === 'WITHDRAW' && v.accountId !== current.accountId) ||
      v.status !== 'COMPLETED')
  ) {
    throw badRequest('Transaksi tabungan hanya dapat diubah nominal, tanggal, dan catatannya. Kelola dari menu Tabungan.');
  }
  if (current.debtPayment && (v.type !== current.type || v.amount !== Number(current.amount) || v.status !== 'COMPLETED')) {
    throw badRequest('Nominal dan jenis pembayaran utang/piutang tidak dapat diubah di sini. Batalkan pembayaran dari menu Utang & Piutang lalu catat ulang.');
  }
  await validateRefs(userId, v);
  const updated = await prisma.$transaction(async (tx) => {
    const ids = await tagIds(tx, userId, v.tags);
    await tx.transactionTag.deleteMany({ where: { transactionId: id } });
    const t = await tx.transaction.update({
      where: { id },
      data: { ...dataFrom(v), tags: { create: ids.map((tagId) => ({ tagId })) } },
      include: txInclude,
    });
    // Jaga konsistensi saldo target tabungan dengan transaksi terkait.
    if (current.savingsEntry) {
      await tx.savingsTransaction.update({ where: { transactionId: id }, data: { amount: t.amount, date: t.date } });
      await settleGoal(tx, current.savingsEntry.goalId);
    }
    if (current.debtPayment) {
      await tx.debtPayment.update({ where: { transactionId: id }, data: { paidAt: t.date } });
    }
    return t;
  });
  return serializeTx(updated);
}
