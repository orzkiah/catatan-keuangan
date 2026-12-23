// Target tabungan. Setoran = TRANSFER akun sumber → akun tabungan target; penarikan = sebaliknya.
// Saldo terkumpul = Σ setoran − Σ penarikan (tidak pernah negatif), jadi selalu konsisten dengan saldo akun.
import { addMonths, diffDays, todayJakarta } from '../../../../shared/dates.ts';
import { formatRupiah } from '../../../../shared/money.ts';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { isoDate, isoDateOrNull, toDbDate } from '../../lib/serialize.ts';

type Db = Prisma.TransactionClient | typeof prisma;

/** Σ setoran − Σ penarikan sebuah target. */
export async function goalCollected(db: Db, goalId: string): Promise<number> {
  const rows = await db.savingsTransaction.groupBy({ by: ['kind'], where: { goalId }, _sum: { amount: true } });
  const dep = Number(rows.find((r) => r.kind === 'DEPOSIT')?._sum.amount ?? 0);
  const wd = Number(rows.find((r) => r.kind === 'WITHDRAW')?._sum.amount ?? 0);
  return dep - wd;
}

/**
 * Dipanggil setelah setoran/penarikan berubah (di dalam transaksi DB).
 * Menolak perubahan yang membuat saldo target negatif, lalu memperbarui status tercapai/aktif.
 */
export async function settleGoal(db: Db, goalId: string) {
  const goal = await db.savingsGoal.findUniqueOrThrow({ where: { id: goalId } });
  const collected = await goalCollected(db, goalId);
  if (collected < 0) {
    throw badRequest('Perubahan ini membuat saldo target tabungan menjadi negatif. Hapus atau kurangi penarikan terlebih dahulu.');
  }
  if (goal.status !== 'ARCHIVED') {
    const status = collected >= Number(goal.targetAmount) ? 'ACHIEVED' : 'ACTIVE';
    if (status !== goal.status) await db.savingsGoal.update({ where: { id: goalId }, data: { status } });
  }
  return collected;
}

type GoalRow = Prisma.SavingsGoalGetPayload<{ include: { savingsAccount: { select: { id: true; name: true } } } }>;

/** Ringkasan satu target: terkumpul, persentase, estimasi tercapai, kebutuhan per bulan. */
export async function summarizeGoal(goal: GoalRow, today = todayJakarta()) {
  const collected = await goalCollected(prisma, goal.id);
  const target = Number(goal.targetAmount);
  const remaining = Math.max(0, target - collected);
  // Rata-rata setoran bersih per bulan, 3 bulan terakhir.
  const since = addMonths(today, -3);
  const recent = await prisma.savingsTransaction.groupBy({
    by: ['kind'],
    where: { goalId: goal.id, date: { gte: toDbDate(since) } },
    _sum: { amount: true },
  });
  const net =
    Number(recent.find((r) => r.kind === 'DEPOSIT')?._sum.amount ?? 0) - Number(recent.find((r) => r.kind === 'WITHDRAW')?._sum.amount ?? 0);
  const monthlyAverage = Math.max(0, Math.round(net / 3));
  let estimatedDate: string | null = null;
  let monthsToGo: number | null = null;
  if (remaining === 0) {
    monthsToGo = 0;
  } else if (monthlyAverage > 0) {
    monthsToGo = Math.ceil(remaining / monthlyAverage);
    estimatedDate = addMonths(today, monthsToGo);
  }
  const deadline = isoDateOrNull(goal.deadline);
  let requiredPerMonth: number | null = null;
  let daysLeft: number | null = null;
  let onTrack: boolean | null = null;
  if (deadline) {
    daysLeft = diffDays(today, deadline);
    const monthsLeft = Math.max(1, Math.ceil(daysLeft / 30));
    requiredPerMonth = remaining === 0 ? 0 : daysLeft <= 0 ? remaining : Math.ceil(remaining / monthsLeft);
    // Tertinggal = laju 3 bulan terakhir tidak cukup DAN terkumpulnya kalah dari garis lurus menuju tenggat.
    // Garisnya digeser sebulan (atau seperempat jalan untuk target pendek), karena orang biasanya menabung sebulan sekali.
    const start = todayJakarta(goal.createdAt);
    const total = Math.max(1, diffDays(start, deadline));
    const expected = (target * (diffDays(start, today) - Math.min(30, total / 4))) / total;
    onTrack = remaining === 0 || (daysLeft > 0 && collected >= expected) || (estimatedDate !== null && estimatedDate <= deadline);
  }
  return {
    id: goal.id,
    name: goal.name,
    targetAmount: target,
    collected,
    remaining,
    percentage: target > 0 ? Math.round((collected / target) * 1000) / 10 : 0,
    deadline,
    daysLeft,
    status: goal.status,
    color: goal.color,
    icon: goal.icon,
    savingsAccount: goal.savingsAccount,
    monthlyAverage,
    monthsToGo,
    estimatedDate,
    requiredPerMonth,
    onTrack,
    createdAt: goal.createdAt.toISOString(),
  };
}

export const goalInclude = { savingsAccount: { select: { id: true, name: true } } } satisfies Prisma.SavingsGoalInclude;

export async function getOwnedGoal(userId: string, id: string) {
  const g = await prisma.savingsGoal.findFirst({ where: { id, userId }, include: goalInclude });
  if (!g) throw notFound('Target tabungan tidak ditemukan.');
  return g;
}

export type EntryInput = {
  kind: 'DEPOSIT' | 'WITHDRAW';
  amount: number;
  date: string;
  time: string;
  accountId: string;
  note?: string | null;
  clientRequestId?: string | null;
};

/** Setor/tarik: satu transaksi DB membuat TRANSFER + entri tabungan, lalu memeriksa saldo target. */
export async function addEntry(userId: string, goalId: string, v: EntryInput) {
  const goal = await getOwnedGoal(userId, goalId);
  if (goal.status === 'ARCHIVED') throw badRequest('Target yang diarsipkan tidak dapat menerima setoran/penarikan. Aktifkan kembali terlebih dahulu.');
  if (v.clientRequestId) {
    const existing = await prisma.transaction.findUnique({
      where: { userId_clientRequestId: { userId, clientRequestId: v.clientRequestId } },
      include: { savingsEntry: true },
    });
    if (existing?.savingsEntry) return { entryId: existing.savingsEntry.id, created: false, date: isoDate(existing.date) };
  }
  const other = await prisma.account.findFirst({ where: { id: v.accountId, userId } });
  if (!other) throw badRequest('Akun tidak ditemukan.');
  if (other.id === goal.savingsAccountId) {
    throw badRequest(v.kind === 'DEPOSIT' ? 'Pilih akun sumber selain akun tabungan target.' : 'Pilih akun tujuan selain akun tabungan target.');
  }
  const deposit = v.kind === 'DEPOSIT';
  try {
    const entry = await prisma.$transaction(async (tx) => {
      const t = await tx.transaction.create({
        data: {
          userId,
          type: 'TRANSFER',
          name: `${deposit ? 'Setor ke' : 'Tarik dari'} tabungan: ${goal.name}`.slice(0, 120),
          amount: BigInt(v.amount),
          date: toDbDate(v.date),
          time: v.time,
          accountId: deposit ? other.id : goal.savingsAccountId,
          toAccountId: deposit ? goal.savingsAccountId : other.id,
          note: v.note || null,
          status: 'COMPLETED',
          clientRequestId: v.clientRequestId ?? null,
        },
      });
      const e = await tx.savingsTransaction.create({
        data: { goalId, transactionId: t.id, kind: v.kind, amount: t.amount, date: t.date },
      });
      const collected = await goalCollected(tx, goalId);
      if (collected < 0) {
        throw badRequest(`Penarikan melebihi saldo target. Saldo terkumpul saat ini ${formatRupiah(collected + v.amount)}.`);
      }
      await settleGoal(tx, goalId);
      return e;
    });
    return { entryId: entry.id, created: true, date: v.date };
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002' && v.clientRequestId) {
      const existing = await prisma.transaction.findUniqueOrThrow({
        where: { userId_clientRequestId: { userId, clientRequestId: v.clientRequestId } },
        include: { savingsEntry: true },
      });
      return { entryId: existing.savingsEntry?.id ?? '', created: false, date: isoDate(existing.date) };
    }
    throw e;
  }
}

