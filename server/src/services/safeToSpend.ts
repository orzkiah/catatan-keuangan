// "Aman dibelanjakan hari ini": saldo yang bisa dipakai, dikurangi tagihan sampai gajian, dibagi sisa hari.
import { addDays, addMonths, diffDays } from '../../../shared/dates.ts';
import { cycleStart } from '../../../shared/periods.ts';
import { prisma } from '../db.ts';
import { isoDate, toDbDate } from '../lib/serialize.ts';
import { isBilled, nextOccurrence, occurrencesBetween } from '../modules/recurring/service.ts';
import { accountBalances } from './ledger.ts';

/** Akun yang uangnya siap dipakai (tabungan dan kartu kredit tidak dihitung). */
const SPENDABLE = ['CASH', 'BANK', 'EWALLET', 'DIGITAL_WALLET'] as const;

export type SafeToSpend = {
  /** Sisa yang aman dipakai hari ini (negatif = sudah melewati batas). */
  amount: number;
  /** Jatah per hari sampai gajian. */
  daily: number;
  spentToday: number;
  balance: number;
  bills: number;
  payday: string;
  days: number;
  /** SALARY = sampai hari gajian (jadwal gaji atau tanggal gajian di Pengaturan); MONTH_END = keduanya belum diatur, sampai akhir bulan. */
  basis: 'SALARY' | 'MONTH_END';
};

/** Rumus murni. Jatah harian dihitung dari saldo awal hari, jadi belanja hari ini tidak mengecilkan jatahnya sendiri. */
export function computeSafeToSpend(i: { today: string; balance: number; spentToday: number; bills: number; payday: string; basis: SafeToSpend['basis'] }): SafeToSpend {
  const days = Math.max(1, diffDays(i.today, i.payday));
  // Dibulatkan ke bawah ke ribuan agar mudah dibaca.
  const daily = Math.max(0, Math.floor((i.balance + i.spentToday - i.bills) / days / 1000) * 1000);
  return { ...i, amount: daily - i.spentToday, daily, days };
}

export async function safeToSpend(userId: string, today: string, paydayDay = 1): Promise<SafeToSpend> {
  const [accounts, balances, recs, spent] = await Promise.all([
    prisma.account.findMany({ where: { userId, isArchived: false, type: { in: [...SPENDABLE] } }, select: { id: true } }),
    accountBalances(userId, today),
    prisma.recurringTransaction.findMany({
      where: { userId, isActive: true, OR: [{ type: 'EXPENSE' }, { type: 'INCOME', kind: 'SALARY' }] },
      select: { id: true, type: true, mode: true, amount: true, accountId: true, frequency: true, interval: true, startDate: true, endDate: true, nextRunDate: true },
    }),
    // Tagihan rutin dan utang yang dibayar hari ini sudah disisihkan (bills), jadi tidak memakan jatah harian.
    prisma.transaction.aggregate({
      where: { userId, status: 'COMPLETED', type: 'EXPENSE', recurringId: null, debtPayment: null, date: toDbDate(today), account: { type: { in: [...SPENDABLE] } } },
      _sum: { amount: true },
    }),
  ]);
  const ids = new Set(accounts.map((a) => a.id));
  const balance = [...ids].reduce((s, id) => s + (balances.get(id) ?? 0), 0);

  const paydays = recs
    .filter((r) => r.type === 'INCOME')
    .map((r) => nextOccurrence(r, addDays(today, 1)))
    .filter((d): d is string => !!d)
    .sort();
  // Tanpa jadwal gaji: sampai awal periode gajian berikutnya (tanggal gajian di Pengaturan).
  const payday = paydays[0] ?? addMonths(cycleStart(today, paydayDay), 1);

  // Tagihan dari akun siap pakai yang jatuh tempo sebelum gajian dan belum dibayar (termasuk pengingat yang terlambat).
  const bills = recs.filter((r) => r.type === 'EXPENSE' && ids.has(r.accountId));
  const since = addDays(today, -90);
  const paid = bills.length
    ? await prisma.transaction.findMany({
        where: { recurringId: { in: bills.map((r) => r.id) }, occurrenceDate: { gte: toDbDate(since), lt: toDbDate(payday) } },
        select: { recurringId: true, occurrenceDate: true },
      })
    : [];
  const paidSet = new Set(paid.map((p) => `${p.recurringId}|${isoDate(p.occurrenceDate!)}`));
  // Cicilan utang/paylater yang jatuh tempo sebelum gajian (termasuk yang terlambat).
  const inst = await prisma.debtPayment.aggregate({
    where: { status: 'SCHEDULED', dueDate: { lt: toDbDate(payday) }, debt: { userId, kind: 'PAYABLE' } },
    _sum: { amount: true },
  });
  // Utang sekali bayar: sisanya disisihkan bila jatuh tempo sebelum gajian.
  const lump = await prisma.debt.findMany({
    where: { userId, kind: 'PAYABLE', isInstallment: false, status: { not: 'PAID' }, dueDate: { lt: toDbDate(payday) } },
    select: { principal: true, payments: { select: { amount: true } } },
  });
  let due = Number(inst._sum.amount ?? 0) + lump.reduce((s, d) => s + Number(d.principal) - d.payments.reduce((a, p) => a + Number(p.amount), 0), 0);
  for (const r of bills) {
    const dates = occurrencesBetween(r, r.mode === 'REMINDER' ? since : today, addDays(payday, -1)).filter((d) => isBilled(r, d));
    due += dates.filter((d) => !paidSet.has(`${r.id}|${d}`)).length * Number(r.amount);
  }

  return computeSafeToSpend({ today, balance, spentToday: Number(spent._sum.amount ?? 0), bills: due, payday, basis: paydays[0] || paydayDay > 1 ? 'SALARY' : 'MONTH_END' });
}
