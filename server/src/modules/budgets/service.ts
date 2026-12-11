import { addMonths, diffDays, endOfMonth, todayJakarta } from '../../../../shared/dates.ts';
import { formatRupiah } from '../../../../shared/money.ts';
import { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { badRequest } from '../../lib/errors.ts';
import { toDbDate } from '../../lib/serialize.ts';
import { incomeExpense } from '../../services/ledger.ts';

export const THRESHOLDS = [50, 75, 90, 100] as const;

export const isMonth = (m: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export const monthStartOf = (m: string) => `${m}-01`;

const pct = (spent: number, limit: number) => (limit > 0 ? Math.round((spent / limit) * 1000) / 10 : 0);

/**
 * Status anggaran satu bulan: total, per kategori, pengeluaran maksimal, target tabungan.
 * Realisasi = transaksi EXPENSE berstatus COMPLETED pada bulan tsb (transfer & penyesuaian tidak dihitung).
 */
export async function budgetStatus(userId: string, month: string) {
  const from = monthStartOf(month);
  const to = endOfMonth(from);
  const [budget, flow, byCat] = await Promise.all([
    prisma.budget.findUnique({
      where: { userId_month: { userId, month: toDbDate(from) } },
      include: { categories: { include: { category: { select: { id: true, name: true, color: true, icon: true } } } } },
    }),
    incomeExpense(userId, from, to),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { userId, type: 'EXPENSE', status: 'COMPLETED', date: { gte: toDbDate(from), lte: toDbDate(to) } },
      _sum: { amount: true },
    }),
  ]);
  if (!budget) return { month, budget: null, income: flow.income, expense: flow.expense };

  const today = todayJakarta();
  const limit = Number(budget.totalLimit);
  const spent = flow.expense;
  // Sisa hari termasuk hari ini; 0 untuk bulan yang sudah lewat, seluruh bulan untuk bulan mendatang.
  const daysLeft = today > to ? 0 : today < from ? diffDays(from, to) + 1 : diffDays(today, to) + 1;
  const remaining = limit - spent;
  const saved = flow.income - flow.expense;
  const maxSpending = budget.maxSpending === null ? null : Number(budget.maxSpending);
  const savingTarget = budget.savingTarget === null ? null : Number(budget.savingTarget);

  return {
    month,
    income: flow.income,
    expense: flow.expense,
    budget: {
      id: budget.id,
      limit,
      spent,
      remaining,
      percentage: pct(spent, limit),
      daysLeft,
      dailyAllowance: daysLeft > 0 && remaining > 0 ? Math.floor(remaining / daysLeft) : 0,
      maxSpending,
      maxSpendingExceeded: maxSpending !== null && spent > maxSpending,
      savingTarget,
      saved,
      savingPercentage: savingTarget ? pct(Math.max(0, saved), savingTarget) : null,
      categories: budget.categories
        .map((line) => {
          const s = Number(byCat.find((c) => c.categoryId === line.categoryId)?._sum.amount ?? 0);
          const l = Number(line.limit);
          return { category: line.category, limit: l, spent: s, remaining: l - s, percentage: pct(s, l) };
        })
        .sort((a, b) => b.percentage - a.percentage),
      allocated: budget.categories.reduce((s, c) => s + Number(c.limit), 0),
    },
  };
}

export type BudgetInput = {
  totalLimit: number;
  maxSpending?: number | null;
  savingTarget?: number | null;
  categories: { categoryId: string; limit: number }[];
};

export async function saveBudget(userId: string, month: string, v: BudgetInput) {
  const ids = v.categories.map((c) => c.categoryId);
  if (new Set(ids).size !== ids.length) throw badRequest('Satu kategori hanya boleh muncul sekali.');
  if (ids.length) {
    const owned = await prisma.category.count({ where: { userId, id: { in: ids }, type: 'EXPENSE' } });
    if (owned !== ids.length) throw badRequest('Kategori anggaran harus kategori pengeluaran milik Anda.');
  }
  const allocated = v.categories.reduce((s, c) => s + c.limit, 0);
  if (allocated > v.totalLimit)
    throw badRequest(`Jumlah batas per kategori (${formatRupiah(allocated)}) melebihi anggaran total (${formatRupiah(v.totalLimit)}).`);
  if (v.maxSpending != null && v.maxSpending < v.totalLimit)
    throw badRequest('Pengeluaran maksimal tidak boleh lebih kecil dari anggaran total.');

  const month0 = toDbDate(monthStartOf(month));
  const data = {
    totalLimit: BigInt(v.totalLimit),
    maxSpending: v.maxSpending == null ? null : BigInt(v.maxSpending),
    savingTarget: v.savingTarget == null ? null : BigInt(v.savingTarget),
  };
  // Header & baris kategori disimpan dalam satu transaksi database.
  await prisma.$transaction(async (tx) => {
    const b = await tx.budget.upsert({
      where: { userId_month: { userId, month: month0 } },
      create: { userId, month: month0, ...data },
      update: data,
    });
    await tx.budgetCategory.deleteMany({ where: { budgetId: b.id } });
    if (v.categories.length)
      await tx.budgetCategory.createMany({ data: v.categories.map((c) => ({ budgetId: b.id, categoryId: c.categoryId, limit: BigInt(c.limit) })) });
  });
  await checkBudgetThresholds(userId, monthStartOf(month));
  return budgetStatus(userId, month);
}

export async function copyPreviousBudget(userId: string, month: string) {
  const prevMonth = addMonths(monthStartOf(month), -1).slice(0, 7);
  const prev = await prisma.budget.findUnique({
    where: { userId_month: { userId, month: toDbDate(monthStartOf(prevMonth)) } },
    include: { categories: true },
  });
  if (!prev) return null;
  return saveBudget(userId, month, {
    totalLimit: Number(prev.totalLimit),
    maxSpending: prev.maxSpending === null ? null : Number(prev.maxSpending),
    savingTarget: prev.savingTarget === null ? null : Number(prev.savingTarget),
    categories: prev.categories.map((c) => ({ categoryId: c.categoryId, limit: Number(c.limit) })),
  });
}

/**
 * Buat notifikasi saat pemakaian anggaran melewati 50/75/90/100%.
 * Hanya ambang tertinggi yang tercapai yang dikirim; dedupeKey membuat setiap ambang paling banyak
 * satu kali per bulan per anggaran/kategori, meski transaksi diedit berulang kali.
 */
export async function checkBudgetThresholds(userId: string, date: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } });
  const prefs = (user?.notificationPrefs ?? {}) as { budget?: boolean };
  if (prefs.budget === false) return [];

  const month = date.slice(0, 7);
  const s = await budgetStatus(userId, month);
  if (!s.budget) return [];
  const b = s.budget;
  const label = `${month.slice(5)}/${month.slice(0, 4)}`;
  const notes: Prisma.NotificationCreateManyInput[] = [];

  const add = (key: string, percentage: number, name: string, spent: number, limit: number) => {
    const reached = THRESHOLDS.filter((t) => percentage >= t).at(-1);
    if (!reached) return;
    const over = reached >= 100;
    notes.push({
      userId,
      type: over ? 'BUDGET_EXCEEDED' : 'BUDGET_THRESHOLD',
      title: over ? `${name} melebihi anggaran` : `${name} sudah ${reached}% dari anggaran`,
      body: `${formatRupiah(spent)} dari ${formatRupiah(limit)} terpakai (bulan ${label}).`,
      link: `/budget?month=${month}`,
      dedupeKey: `budget:${month}:${key}:${reached}`,
    });
  };

  add('total', b.percentage, 'Anggaran bulanan', b.spent, b.limit);
  for (const c of b.categories) add(`cat:${c.category.id}`, c.percentage, `Anggaran ${c.category.name}`, c.spent, c.limit);
  if (b.maxSpendingExceeded && b.maxSpending !== null)
    notes.push({
      userId,
      type: 'BUDGET_EXCEEDED',
      title: 'Pengeluaran melewati batas maksimal',
      body: `${formatRupiah(b.spent)} melewati batas maksimal ${formatRupiah(b.maxSpending)} (bulan ${label}).`,
      link: `/budget?month=${month}`,
      dedupeKey: `budget:${month}:max`,
    });

  if (notes.length) await prisma.notification.createMany({ data: notes, skipDuplicates: true });
  return notes.map((n) => n.dedupeKey);
}

/** Dipanggil setelah transaksi berubah; kegagalan notifikasi tidak boleh menggagalkan simpan transaksi. */
export async function afterExpenseChange(userId: string, dates: (string | null | undefined)[], log?: { error: (o: unknown, m: string) => void }) {
  const months = [...new Set(dates.filter((d): d is string => !!d).map((d) => d.slice(0, 7)))];
  for (const m of months) {
    try {
      await checkBudgetThresholds(userId, monthStartOf(m));
    } catch (e) {
      log?.error(e, 'Gagal memeriksa ambang anggaran');
    }
  }
}
