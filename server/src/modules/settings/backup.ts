// Backup & restore seluruh data keuangan pengguna dalam satu berkas JSON.
// Restore selalu MENGGANTI data yang ada. Semua ID dibuat ulang dan setiap referensi diperiksa harus menunjuk ke data
// di dalam berkas yang sama, sehingga berkas yang diubah tangan tidak bisa menyentuh data pengguna lain.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { badRequest } from '../../lib/errors.ts';
import { removeFiles } from '../attachments/routes.ts';

export const BACKUP_FORMAT = 'rupialog-backup';
/** Backup dari sebelum aplikasi berganti nama (Monex) tetap bisa dipulihkan. */
export const LEGACY_BACKUP_FORMATS = ['monex-backup'] as const;
export const BACKUP_VERSION = 1;

/** Kolom uang (BigInt) disimpan sebagai string di JSON agar tidak kehilangan presisi. */
const MONEY = new Set(['amount', 'initialBalance', 'totalLimit', 'maxSpending', 'savingTarget', 'limit', 'targetAmount', 'principal', 'installmentAmount']);

function toJson<T extends object>(rows: T[], omit: string[] = ['userId']) {
  return rows.map((r) => {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) {
      if (omit.includes(k)) continue;
      o[k] = typeof v === 'bigint' ? v.toString() : v instanceof Date ? v.toISOString() : v;
    }
    return o;
  });
}

export async function buildBackup(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const [accounts, categories, tags, transactions, budgets, goals, debts, recurring, notes] = await Promise.all([
    prisma.account.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    prisma.category.findMany({ where: { userId }, orderBy: { sortOrder: 'asc' } }),
    prisma.tag.findMany({ where: { userId } }),
    prisma.transaction.findMany({ where: { userId }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] }),
    prisma.budget.findMany({ where: { userId } }),
    prisma.savingsGoal.findMany({ where: { userId } }),
    prisma.debt.findMany({ where: { userId } }),
    prisma.recurringTransaction.findMany({ where: { userId } }),
    prisma.note.findMany({ where: { userId } }),
  ]);
  const [subcategories, transactionTags, budgetCategories, savingsEntries, debtPayments, noteTags, attachments] = await Promise.all([
    prisma.subcategory.findMany({ where: { category: { userId } } }),
    prisma.transactionTag.findMany({ where: { transaction: { userId } } }),
    prisma.budgetCategory.findMany({ where: { budget: { userId } } }),
    prisma.savingsTransaction.findMany({ where: { goal: { userId } } }),
    prisma.debtPayment.findMany({ where: { debt: { userId } } }),
    prisma.noteTag.findMany({ where: { note: { userId } } }),
    prisma.attachment.count({ where: { userId } }),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    profile: { currency: user.currency, dateFormat: user.dateFormat, paydayDay: user.paydayDay, theme: user.theme, notificationPrefs: user.notificationPrefs },
    counts: { accounts: accounts.length, categories: categories.length, transactions: transactions.length, notes: notes.length, attachmentsNotIncluded: attachments },
    data: {
      accounts: toJson(accounts),
      categories: toJson(categories),
      subcategories: toJson(subcategories),
      tags: toJson(tags),
      transactions: toJson(transactions),
      transactionTags: toJson(transactionTags),
      budgets: toJson(budgets),
      budgetCategories: toJson(budgetCategories),
      goals: toJson(goals),
      savingsEntries: toJson(savingsEntries),
      debts: toJson(debts),
      debtPayments: toJson(debtPayments),
      recurring: toJson(recurring),
      notes: toJson(notes),
      noteTags: toJson(noteTags),
    },
  };
}

const Rows = z.array(z.record(z.string(), z.unknown())).max(200_000);
export const BackupFile = z.object({
  format: z.enum([BACKUP_FORMAT, ...LEGACY_BACKUP_FORMATS], { error: 'Berkas ini bukan backup Rupialog.' }),
  version: z.number().int().max(BACKUP_VERSION, 'Versi backup lebih baru dari aplikasi ini.'),
  profile: z
    .object({
      currency: z.string().length(3).optional(),
      dateFormat: z.enum(['DD/MM/YYYY', 'DD-MM-YYYY', 'YYYY-MM-DD']).optional(),
      paydayDay: z.number().int().min(1).max(28).optional(),
      theme: z.enum(['SYSTEM', 'LIGHT', 'DARK']).optional(),
      notificationPrefs: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
  data: z.object({
    accounts: Rows,
    categories: Rows,
    subcategories: Rows.default([]),
    tags: Rows.default([]),
    transactions: Rows.default([]),
    transactionTags: Rows.default([]),
    budgets: Rows.default([]),
    budgetCategories: Rows.default([]),
    goals: Rows.default([]),
    savingsEntries: Rows.default([]),
    debts: Rows.default([]),
    debtPayments: Rows.default([]),
    recurring: Rows.default([]),
    notes: Rows.default([]),
    noteTags: Rows.default([]),
  }),
});
export type BackupInput = z.infer<typeof BackupFile>;

type Row = Record<string, unknown>;

/** Mengubah baris JSON menjadi data Prisma: uang → BigInt, ID & referensi dipetakan ke ID baru. */
class Mapper {
  private ids = new Map<string, string>();
  fresh(table: string, old: unknown) {
    if (typeof old !== 'string') throw badRequest(`Backup rusak: ${table} tanpa id.`);
    const key = `${table}:${old}`;
    if (this.ids.has(key)) throw badRequest(`Backup rusak: id ${table} ganda.`);
    const id = randomUUID();
    this.ids.set(key, id);
    return id;
  }
  ref(table: string, old: unknown, optional = false): string | null {
    if (old === null || old === undefined) {
      if (optional) return null;
      throw badRequest(`Backup rusak: referensi ${table} kosong.`);
    }
    const id = this.ids.get(`${table}:${String(old)}`);
    if (!id) throw badRequest(`Backup rusak: referensi ${table} tidak ditemukan di berkas.`);
    return id;
  }
}

/** Salin kolom yang diizinkan saja; kolom uang dikonversi ke BigInt. */
function pick(r: Row, keys: string[]) {
  const o: Row = {};
  for (const k of keys) {
    if (!(k in r)) continue;
    const v = r[k];
    if (MONEY.has(k) && v !== null && v !== undefined) {
      try {
        o[k] = BigInt(String(v));
      } catch {
        throw badRequest(`Backup rusak: nilai ${k} tidak valid.`);
      }
    } else o[k] = v;
  }
  return o;
}

/** Hapus semua data keuangan pengguna (dipakai restore). Mengembalikan kunci berkas lampiran untuk dihapus setelah commit. */
export async function wipe(tx: Prisma.TransactionClient, userId: string) {
  const keys = await tx.attachment.findMany({ where: { userId }, select: { storageKey: true } });
  await tx.attachment.deleteMany({ where: { userId } });
  await tx.notification.deleteMany({ where: { userId } });
  await tx.note.deleteMany({ where: { userId } });
  await tx.transaction.deleteMany({ where: { userId } });
  await tx.recurringTransaction.deleteMany({ where: { userId } });
  await tx.savingsGoal.deleteMany({ where: { userId } });
  await tx.debt.deleteMany({ where: { userId } });
  await tx.budget.deleteMany({ where: { userId } });
  await tx.tag.deleteMany({ where: { userId } });
  await tx.category.deleteMany({ where: { userId } });
  await tx.account.deleteMany({ where: { userId } });
  return keys.map((k) => k.storageKey);
}

export async function restoreBackup(userId: string, b: BackupInput) {
  if (!b.data.accounts.length) throw badRequest('Backup tidak berisi akun.');
  const m = new Mapper();
  const d = b.data;
  const cols = {
    account: ['name', 'type', 'initialBalance', 'description', 'color', 'icon', 'isArchived', 'sortOrder', 'createdAt'],
    category: ['name', 'type', 'color', 'icon', 'sortOrder', 'isSystem', 'createdAt'],
    tx: ['type', 'name', 'amount', 'date', 'time', 'paymentMethod', 'note', 'status', 'adjustmentSign', 'occurrenceDate', 'createdAt'],
    budget: ['month', 'totalLimit', 'maxSpending', 'savingTarget', 'createdAt'],
    goal: ['name', 'targetAmount', 'deadline', 'color', 'icon', 'status', 'createdAt'],
    debt: ['kind', 'counterparty', 'principal', 'startDate', 'dueDate', 'isInstallment', 'installmentCount', 'provider', 'installmentAmount', 'note', 'status', 'createdAt'],
    rec: ['name', 'type', 'amount', 'paymentMethod', 'note', 'frequency', 'interval', 'startDate', 'endDate', 'nextRunDate', 'mode', 'kind', 'arisanMembers', 'arisanTurn', 'isActive', 'createdAt'],
    note: ['title', 'content', 'kind', 'noteDate', 'createdAt'],
  };

  // Susun semua data dulu (validasi referensi) sebelum menyentuh database.
  const accounts = d.accounts.map((r) => ({ ...pick(r, cols.account), id: m.fresh('account', r.id), userId }));
  const categories = d.categories.map((r) => ({ ...pick(r, cols.category), id: m.fresh('category', r.id), userId }));
  const subcategories = d.subcategories.map((r) => ({ name: r.name, createdAt: r.createdAt, id: m.fresh('subcategory', r.id), categoryId: m.ref('category', r.categoryId)! }));
  const tags = d.tags.map((r) => ({ name: r.name, createdAt: r.createdAt, id: m.fresh('tag', r.id), userId }));
  const recurring = d.recurring.map((r) => ({
    ...pick(r, cols.rec),
    id: m.fresh('recurring', r.id),
    userId,
    accountId: m.ref('account', r.accountId)!,
    toAccountId: m.ref('account', r.toAccountId, true),
    categoryId: m.ref('category', r.categoryId, true),
    subcategoryId: m.ref('subcategory', r.subcategoryId, true),
  }));
  const transactions = d.transactions.map((r) => ({
    ...pick(r, cols.tx),
    id: m.fresh('transaction', r.id),
    userId,
    accountId: m.ref('account', r.accountId)!,
    toAccountId: m.ref('account', r.toAccountId, true),
    categoryId: m.ref('category', r.categoryId, true),
    subcategoryId: m.ref('subcategory', r.subcategoryId, true),
    recurringId: m.ref('recurring', r.recurringId, true),
  }));
  const transactionTags = d.transactionTags.map((r) => ({ transactionId: m.ref('transaction', r.transactionId)!, tagId: m.ref('tag', r.tagId)! }));
  const budgets = d.budgets.map((r) => ({ ...pick(r, cols.budget), id: m.fresh('budget', r.id), userId }));
  const budgetCategories = d.budgetCategories.map((r) => ({ ...pick(r, ['limit']), id: m.fresh('budgetCategory', r.id), budgetId: m.ref('budget', r.budgetId)!, categoryId: m.ref('category', r.categoryId)! }));
  const goals = d.goals.map((r) => ({ ...pick(r, cols.goal), id: m.fresh('goal', r.id), userId, savingsAccountId: m.ref('account', r.savingsAccountId)! }));
  const savingsEntries = d.savingsEntries.map((r) => ({
    ...pick(r, ['kind', 'amount', 'date', 'createdAt']),
    id: m.fresh('savingsEntry', r.id),
    goalId: m.ref('goal', r.goalId)!,
    transactionId: m.ref('transaction', r.transactionId)!,
  }));
  const debts = d.debts.map((r) => ({ ...pick(r, cols.debt), id: m.fresh('debt', r.id), userId, accountId: m.ref('account', r.accountId, true) }));
  const debtPayments = d.debtPayments.map((r) => ({
    ...pick(r, ['dueDate', 'amount', 'status', 'paidAt', 'createdAt']),
    id: m.fresh('debtPayment', r.id),
    debtId: m.ref('debt', r.debtId)!,
    transactionId: m.ref('transaction', r.transactionId, true),
  }));
  const notes = d.notes.map((r) => ({ ...pick(r, cols.note), id: m.fresh('note', r.id), userId }));
  const noteTags = d.noteTags.map((r) => ({ noteId: m.ref('note', r.noteId)!, tagId: m.ref('tag', r.tagId)! }));

  type CM<T> = T extends { createMany: (a: { data: infer D }) => unknown } ? D : never;
  let removed: string[] = [];
  try {
    await prisma.$transaction(
      async (tx) => {
        removed = await wipe(tx, userId);
        await tx.account.createMany({ data: accounts as CM<typeof tx.account> });
        await tx.category.createMany({ data: categories as CM<typeof tx.category> });
        await tx.subcategory.createMany({ data: subcategories as CM<typeof tx.subcategory> });
        await tx.tag.createMany({ data: tags as CM<typeof tx.tag> });
        await tx.recurringTransaction.createMany({ data: recurring as CM<typeof tx.recurringTransaction> });
        for (let i = 0; i < transactions.length; i += 2000) await tx.transaction.createMany({ data: transactions.slice(i, i + 2000) as CM<typeof tx.transaction> });
        await tx.transactionTag.createMany({ data: transactionTags });
        await tx.budget.createMany({ data: budgets as CM<typeof tx.budget> });
        await tx.budgetCategory.createMany({ data: budgetCategories as CM<typeof tx.budgetCategory> });
        await tx.savingsGoal.createMany({ data: goals as CM<typeof tx.savingsGoal> });
        await tx.savingsTransaction.createMany({ data: savingsEntries as CM<typeof tx.savingsTransaction> });
        await tx.debt.createMany({ data: debts as CM<typeof tx.debt> });
        await tx.debtPayment.createMany({ data: debtPayments as CM<typeof tx.debtPayment> });
        await tx.note.createMany({ data: notes as CM<typeof tx.note> });
        await tx.noteTag.createMany({ data: noteTags });
        if (b.profile) {
          const { currency, dateFormat, paydayDay, theme, notificationPrefs } = b.profile;
          await tx.user.update({
            where: { id: userId },
            data: { ...(currency ? { currency } : {}), ...(dateFormat ? { dateFormat } : {}), ...(paydayDay ? { paydayDay } : {}), ...(theme ? { theme } : {}), ...(notificationPrefs ? { notificationPrefs: notificationPrefs as Prisma.InputJsonValue } : {}) },
          });
        }
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  } catch (e) {
    if ((e as { statusCode?: number }).statusCode) throw e;
    const code = (e as { code?: string }).code;
    // Data yang melanggar aturan database (enum, unik, panjang kolom) → seluruh restore dibatalkan, data lama tetap utuh.
    const name = (e as Error).name ?? '';
    if (code?.startsWith('P2') || name.startsWith('PrismaClient')) throw badRequest(`Restore dibatalkan karena isi backup tidak valid. Data Anda tidak berubah. (${code ?? name})`);
    throw e;
  }
  await removeFiles(removed);
  return {
    accounts: accounts.length,
    categories: categories.length,
    transactions: transactions.length,
    budgets: budgets.length,
    goals: goals.length,
    debts: debts.length,
    recurring: recurring.length,
    notes: notes.length,
  };
}

