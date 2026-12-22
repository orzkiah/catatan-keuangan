// Penjadwal pengingat: dijalankan berkala oleh server (lihat startScheduler) dan juga saat pengguna membuka notifikasi.
// Setiap notifikasi punya dedupeKey unik per pengguna, sehingga menjalankan ulang tidak pernah membuat duplikat.
import { addDays, addMonths, endOfMonth, formatDMY, formatMonthYear, nowTimeJakarta, startOfMonth, todayJakarta } from '../../../shared/dates.ts';
import { incomeExpense } from './ledger.ts';
import { formatRupiah } from '../../../shared/money.ts';
import type { Prisma } from '../../generated/prisma/client.ts';
import { prisma } from '../db.ts';
import { isoDate, toDbDate } from '../lib/serialize.ts';
import { occurrencesBetween, runRecurring } from '../modules/recurring/service.ts';
import { summarizeGoal } from '../modules/savings/service.ts';

export type NotificationPrefs = {
  budget: boolean;
  bills: boolean;
  installments: boolean;
  goals: boolean;
  dailyReminder: boolean;
  dailyReminderTime: string;
  monthlySummary: boolean;
};
export const DEFAULT_PREFS: NotificationPrefs = { budget: true, bills: true, installments: true, goals: true, dailyReminder: true, dailyReminderTime: '20:00', monthlySummary: true };
export const prefsOf = (raw: unknown): NotificationPrefs => ({ ...DEFAULT_PREFS, ...((raw ?? {}) as Partial<NotificationPrefs>) });

/** Tagihan diingatkan mulai H-3 sampai dibayar. */
export const BILL_LEAD_DAYS = 3;
type Log = { error: (o: unknown, m: string) => void };

const when = (date: string, today: string) => (date === today ? 'hari ini' : date < today ? `sejak ${formatDMY(date)} (terlambat)` : `pada ${formatDMY(date)}`);

export async function checkReminders(userId: string, opts: { today?: string; now?: string } = {}) {
  const today = opts.today ?? todayJakarta();
  const now = opts.now ?? nowTimeJakarta();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } });
  if (!user) return [];
  const prefs = prefsOf(user.notificationPrefs);
  const notes: Prisma.NotificationCreateManyInput[] = [];
  const soon = addDays(today, BILL_LEAD_DAYS);

  // Tagihan & pengingat berulang (mode REMINDER) yang belum dibayar: jatuh tempo ≤ H+3, maksimal 30 hari ke belakang.
  if (prefs.bills) {
    const recs = await prisma.recurringTransaction.findMany({ where: { userId, isActive: true, mode: 'REMINDER', type: { not: 'INCOME' } } });
    for (const r of recs) {
      const dates = occurrencesBetween(r, addDays(today, -30), soon);
      if (!dates.length) continue;
      const paid = await prisma.transaction.findMany({ where: { recurringId: r.id, occurrenceDate: { in: dates.map(toDbDate) } }, select: { occurrenceDate: true } });
      const paidSet = new Set(paid.map((p) => isoDate(p.occurrenceDate!)));
      for (const d of dates.filter((x) => !paidSet.has(x))) {
        const overdue = d < today;
        notes.push({
          userId,
          type: 'BILL_DUE',
          title: overdue ? `${r.name} belum dibayar` : `${r.name} jatuh tempo ${d === today ? 'hari ini' : formatDMY(d)}`,
          body: `${formatRupiah(Number(r.amount))} jatuh tempo ${when(d, today)}.`,
          link: `/recurring/${r.id}`,
          // Kunci terpisah untuk "mendekati" dan "terlambat" agar keduanya bisa muncul sekali.
          dedupeKey: `bill:${r.id}:${d}:${overdue ? 'late' : 'soon'}`,
        });
      }
    }
  }

  // Cicilan utang yang mendekati/lewat jatuh tempo dan belum dibayar.
  if (prefs.installments) {
    const due = await prisma.debtPayment.findMany({
      where: { status: { not: 'PAID' }, dueDate: { lte: toDbDate(soon), gte: toDbDate(addDays(today, -60)) }, debt: { userId, status: { not: 'PAID' } } },
      include: { debt: { select: { id: true, kind: true, counterparty: true } } },
    });
    for (const p of due) {
      const d = isoDate(p.dueDate);
      const overdue = d < today;
      const payable = p.debt.kind === 'PAYABLE';
      notes.push({
        userId,
        type: 'INSTALLMENT_UNPAID',
        title: payable ? `Cicilan ke ${p.debt.counterparty} ${overdue ? 'belum dibayar' : 'segera jatuh tempo'}` : `Cicilan dari ${p.debt.counterparty} ${overdue ? 'belum diterima' : 'segera jatuh tempo'}`,
        body: `${formatRupiah(Number(p.amount))} jatuh tempo ${when(d, today)}.`,
        link: `/debt/${p.debt.id}`,
        dedupeKey: `inst:${p.id}:${overdue ? 'late' : 'soon'}`,
      });
    }
  }

  // Target tabungan yang tertinggal dari tenggat — paling banyak sekali per bulan per target.
  if (prefs.goals) {
    const goals = await prisma.savingsGoal.findMany({ where: { userId, status: 'ACTIVE', deadline: { not: null } }, include: { savingsAccount: { select: { id: true, name: true } } } });
    for (const g of goals) {
      const s = await summarizeGoal(g, today);
      if (s.onTrack !== false || s.remaining <= 0) continue;
      const passed = (s.daysLeft ?? 0) < 0;
      notes.push({
        userId,
        type: 'GOAL_BEHIND',
        title: passed ? `Target ${g.name} melewati tenggat` : `Target ${g.name} tertinggal`,
        body: passed
          ? `Masih kurang ${formatRupiah(s.remaining)} dari target ${formatRupiah(s.targetAmount)}.`
          : `Perlu menabung sekitar ${formatRupiah(s.requiredPerMonth ?? 0)}/bulan agar tercapai pada ${formatDMY(s.deadline!)}.`,
        link: `/goal/${g.id}`,
        dedupeKey: `goal:${g.id}:${today.slice(0, 7)}`,
      });
    }
  }

  // Pengingat harian: setelah jam yang dipilih, bila hari ini belum ada transaksi yang dicatat.
  if (prefs.dailyReminder && now >= prefs.dailyReminderTime) {
    const count = await prisma.transaction.count({ where: { userId, date: toDbDate(today) } });
    if (!count)
      notes.push({
        userId,
        type: 'DAILY_REMINDER',
        title: 'Sudah catat transaksi hari ini?',
        body: 'Belum ada transaksi tercatat hari ini. Catat sekarang agar laporan Anda tetap akurat.',
        link: '/transaction/form',
        dedupeKey: `daily:${today}`,
      });
  }

  // Ringkasan bulan lalu: dibuat sekali di awal bulan (dedupe per bulan), bila bulan lalu ada transaksi.
  if (prefs.monthlySummary) {
    const prevStart = addMonths(startOfMonth(today), -1);
    const before = addMonths(prevStart, -1);
    const [m, b] = await Promise.all([incomeExpense(userId, prevStart, endOfMonth(prevStart)), incomeExpense(userId, before, endOfMonth(before))]);
    if (m.count) {
      const change = b.expense ? Math.round(((m.expense - b.expense) / b.expense) * 100) : null;
      const vs = change === null ? '' : change === 0 ? ', sama dengan bulan sebelumnya' : `, ${change > 0 ? 'naik' : 'turun'} ${Math.abs(change)}% dari bulan sebelumnya`;
      notes.push({
        userId,
        type: 'MONTHLY_SUMMARY',
        title: `Ringkasan ${formatMonthYear(prevStart)}`,
        body: `Pemasukan ${formatRupiah(m.income)}, pengeluaran ${formatRupiah(m.expense)}${vs}. Sisa ${formatRupiah(m.income - m.expense)}.`,
        link: '/reports',
        dedupeKey: `summary:${prevStart.slice(0, 7)}`,
      });
    }
  }

  if (notes.length) await prisma.notification.createMany({ data: notes, skipDuplicates: true });
  return notes.map((n) => n.dedupeKey);
}

export type ScheduledNote = { id: string; at: string; title: string; body: string; link: string };

/**
 * Jadwal notifikasi lokal untuk HP (tanpa push server): tagihan & cicilan yang jatuh tempo dalam `days` hari
 * (diingatkan H-3 dan hari-H jam 08:00 WIB) serta pengingat harian. HP menjadwalkan ulang setiap aplikasi dibuka.
 */
export async function upcomingSchedule(userId: string, opts: { today?: string; now?: string; days?: number } = {}) {
  const today = opts.today ?? todayJakarta();
  const now = opts.now ?? nowTimeJakarta();
  const end = addDays(today, opts.days ?? 30);
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } });
  if (!user) return [];
  const prefs = prefsOf(user.notificationPrefs);
  const out: ScheduledNote[] = [];
  const at = (date: string, time: string) => `${date}T${time}:00+07:00`;
  const future = (date: string, time: string) => date > today || (date === today && time > now);
  // Satu kejadian jatuh tempo → pengingat H-3 (bila masih di depan) dan hari-H.
  const dueNotes = (key: string, due: string, title: string, body: string, link: string) => {
    const early = addDays(due, -BILL_LEAD_DAYS);
    if (future(early, '08:00')) out.push({ id: `${key}:early`, at: at(early, '08:00'), title: `${title} ${formatDMY(due)}`, body, link });
    if (future(due, '08:00')) out.push({ id: `${key}:due`, at: at(due, '08:00'), title: `${title} hari ini`, body, link });
  };

  if (prefs.bills) {
    const recs = await prisma.recurringTransaction.findMany({ where: { userId, isActive: true, mode: 'REMINDER', type: { not: 'INCOME' } } });
    for (const r of recs) {
      const dates = occurrencesBetween(r, today, addDays(end, BILL_LEAD_DAYS));
      if (!dates.length) continue;
      const paid = await prisma.transaction.findMany({ where: { recurringId: r.id, occurrenceDate: { in: dates.map(toDbDate) } }, select: { occurrenceDate: true } });
      const paidSet = new Set(paid.map((p) => isoDate(p.occurrenceDate!)));
      for (const d of dates.filter((x) => !paidSet.has(x))) dueNotes(`bill:${r.id}:${d}`, d, `${r.name} jatuh tempo`, `${formatRupiah(Number(r.amount))} perlu dibayar.`, `/recurring/${r.id}`);
    }
  }

  if (prefs.installments) {
    const due = await prisma.debtPayment.findMany({
      where: { status: { not: 'PAID' }, dueDate: { gte: toDbDate(today), lte: toDbDate(addDays(end, BILL_LEAD_DAYS)) }, debt: { userId, status: { not: 'PAID' } } },
      include: { debt: { select: { id: true, kind: true, counterparty: true } } },
    });
    for (const p of due) {
      const payable = p.debt.kind === 'PAYABLE';
      dueNotes(`inst:${p.id}`, isoDate(p.dueDate), payable ? `Cicilan ke ${p.debt.counterparty}` : `Cicilan dari ${p.debt.counterparty}`, `${formatRupiah(Number(p.amount))} jatuh tempo.`, `/debt/${p.debt.id}`);
    }
  }

  if (prefs.dailyReminder) {
    const t = prefs.dailyReminderTime;
    const loggedToday = (await prisma.transaction.count({ where: { userId, date: toDbDate(today) } })) > 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      if (i === 0 && loggedToday) continue;
      if (future(d, t)) out.push({ id: `daily:${d}`, at: at(d, t), title: 'Sudah catat transaksi hari ini?', body: 'Catat pemasukan dan pengeluaran hari ini agar laporan Anda tetap akurat.', link: '/transaction/form' });
    }
  }

  // Notifikasi HP tanggal 1 jam 08:00: ringkasan bulan lalu siap (isinya ada di daftar notifikasi).
  if (prefs.monthlySummary) {
    const first = addMonths(startOfMonth(today), 1);
    out.push({ id: `summary:${first.slice(0, 7)}`, at: at(first, '08:00'), title: `Ringkasan ${formatMonthYear(startOfMonth(today))} sudah siap`, body: 'Lihat pemasukan, pengeluaran, dan kategori terbesar bulan lalu.', link: '/notifications' });
  }

  return out.filter((n) => n.at.slice(0, 10) <= end).sort((a, b) => a.at.localeCompare(b.at)).slice(0, 60);
}

/** Satu putaran penjadwal untuk semua pengguna: transaksi berulang otomatis lalu pengingat. */
export async function runScheduledJobs(log?: Log) {
  await runRecurring({ log }).catch((e) => log?.error(e, 'Gagal menjalankan transaksi berulang'));
  const users = await prisma.user.findMany({ select: { id: true } });
  for (const u of users) await checkReminders(u.id).catch((e) => log?.error(e, 'Gagal membuat pengingat'));
}

/** Penjadwal sederhana di dalam proses server (tiap 15 menit). Tidak dijalankan saat pengujian. */
export function startScheduler(log: Log & { info: (m: string) => void }, everyMs = 15 * 60_000) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runScheduledJobs(log);
    } finally {
      running = false;
    }
  };
  const first = setTimeout(() => void tick(), 5_000);
  const timer = setInterval(() => void tick(), everyMs);
  log.info(`Penjadwal pengingat aktif (tiap ${Math.round(everyMs / 60_000)} menit).`);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
