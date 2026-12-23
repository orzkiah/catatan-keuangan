import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, addMonths, endOfMonth, endOfWeek, startOfMonth, startOfWeek, todayJakarta } from '../../shared/dates.ts';
import { prisma } from '../src/db.ts';
import { occurrencesBetween, runRecurring } from '../src/modules/recurring/service.ts';
import { checkReminders } from '../src/services/reminders.ts';
import { createTestApp, registerUser, resetDb, type App } from './helpers.ts';

let app: App;
beforeAll(async () => {
  app = await createTestApp();
});
beforeEach(resetDb);
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const today = todayJakarta();
type U = Awaited<ReturnType<typeof registerUser>>;

const tx = (u: U, v: { type: 'INCOME' | 'EXPENSE'; amount: number; date: string; name?: string; time?: string; category?: string; status?: string }) =>
  u.call('POST', '/transactions', {
    type: v.type,
    name: v.name ?? (v.type === 'INCOME' ? 'Gaji' : 'Belanja'),
    amount: v.amount,
    date: v.date,
    time: v.time ?? '09:00',
    accountId: u.cash.id,
    categoryId: u.category(v.category ?? (v.type === 'INCOME' ? 'Gaji' : 'Kebutuhan Pokok')).id,
    tags: [],
    ...(v.status ? { status: v.status } : {}),
  });
const cal = async (u: U, from: string, to: string, extra = '') => {
  const r = await u.call('GET', `/calendar?from=${from}&to=${to}${extra}`);
  expect(r.statusCode).toBe(200);
  return r.json();
};

describe('Transaksi berulang', () => {
  it('jadwal bulanan tgl 31 tidak bergeser & berakhir sesuai tanggal akhir', () => {
    const r = { frequency: 'MONTHLY', interval: 1, startDate: '2026-01-31', endDate: '2026-05-31' };
    expect(occurrencesBetween(r, '2026-01-01', '2026-12-31')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
    expect(occurrencesBetween({ frequency: 'WEEKLY', interval: 2, startDate: '2026-01-01', endDate: null }, '2026-01-10', '2026-02-01')).toEqual(['2026-01-15', '2026-01-29']);
  });

  it('mode otomatis membuat transaksi sekali per kejadian, walau penjadwal dijalankan berulang', async () => {
    const u = await registerUser(app);
    const start = addDays(today, -14);
    const res = await u.call('POST', '/recurring', {
      name: 'Uang saku',
      type: 'INCOME',
      amount: 100_000,
      accountId: u.cash.id,
      categoryId: u.category('Pendapatan lainnya').id,
      frequency: 'WEEKLY',
      startDate: start,
      mode: 'AUTO',
    });
    expect(res.statusCode).toBe(201);
    const id = res.json().recurring.id;
    await runRecurring({ userId: u.user.id });
    await runRecurring({ userId: u.user.id });
    await Promise.all([runRecurring(), runRecurring()]);
    const made = await prisma.transaction.findMany({ where: { recurringId: id }, orderBy: { date: 'asc' } });
    expect(made.map((t) => t.occurrenceDate!.toISOString().slice(0, 10))).toEqual([start, addDays(start, 7), today]);
    const detail = (await u.call('GET', `/recurring/${id}`)).json();
    expect(detail.recurring.nextDate).toBe(addDays(today, 7));
    expect(detail.history).toHaveLength(3);
  });

  it('tagihan (pengingat): bayar sekali per jadwal, batal bayar, dan data pengguna lain tidak bisa disentuh', async () => {
    const u = await registerUser(app);
    const other = await registerUser(app);
    const due = addDays(today, -2);
    const bill = (
      await u.call('POST', '/recurring', {
        name: 'Listrik PLN',
        type: 'EXPENSE',
        amount: 350_000,
        accountId: u.cash.id,
        categoryId: u.category('Tagihan dan Utilitas').id,
        frequency: 'MONTHLY',
        startDate: due,
        mode: 'REMINDER',
        kind: 'BILL',
      })
    ).json().recurring;
    expect(bill.unpaidDates).toEqual([due]);
    expect(await prisma.transaction.count({ where: { recurringId: bill.id } })).toBe(0);

    expect((await u.call('POST', `/recurring/${bill.id}/pay`, { date: addDays(due, 1) })).statusCode).toBe(400);
    const p1 = await u.call('POST', `/recurring/${bill.id}/pay`, { date: due, amount: 362_500 });
    expect(p1.statusCode).toBe(201);
    const p2 = await u.call('POST', `/recurring/${bill.id}/pay`, { date: due });
    expect(p2.statusCode).toBe(200);
    expect(p2.json().transactionId).toBe(p1.json().transactionId);
    const paidTx = await prisma.transaction.findUniqueOrThrow({ where: { id: p1.json().transactionId } });
    expect(Number(paidTx.amount)).toBe(362_500);

    const after = (await u.call('GET', `/recurring/${bill.id}`)).json().recurring;
    expect(after.unpaidDates).toEqual([]);
    expect(after.lastPaidDate).toBe(due);

    expect((await other.call('GET', `/recurring/${bill.id}`)).statusCode).toBe(404);
    expect((await other.call('POST', `/recurring/${bill.id}/pay`, { date: due })).statusCode).toBe(404);
    expect((await other.call('GET', '/recurring')).json().items).toHaveLength(0);

    expect((await u.call('DELETE', `/recurring/${bill.id}/pay/${due}`)).statusCode).toBe(204);
    expect((await u.call('GET', `/recurring/${bill.id}`)).json().recurring.unpaidDates).toEqual([due]);
  });
});

describe('Kalender keuangan', () => {
  it('ringkasan, data harian, saldo akhir hari, dan transfer tidak dihitung sebagai pemasukan/pengeluaran', async () => {
    const u = await registerUser(app);
    const from = startOfMonth(today);
    const to = endOfMonth(today);
    await tx(u, { type: 'INCOME', amount: 5_000_000, date: from, time: '08:00' });
    await tx(u, { type: 'EXPENSE', amount: 150_000, date: from, time: '12:30', name: 'Belanja pasar' });
    await tx(u, { type: 'EXPENSE', amount: 900_000, date: addDays(from, 1), name: 'Sewa alat' });
    await tx(u, { type: 'EXPENSE', amount: 40_000, date: addDays(from, 1), status: 'PENDING' });
    const bank = (await u.call('POST', '/accounts', { name: 'Bank', type: 'BANK', openingBalance: 0 })).json().account;
    await u.call('POST', '/transactions', { type: 'TRANSFER', name: 'Ke bank', amount: 1_000_000, date: addDays(from, 1), time: '10:00', accountId: u.cash.id, toAccountId: bank.id, tags: [] });

    const c = await cal(u, from, to);
    expect(c.summary).toMatchObject({ income: 5_000_000, expense: 1_050_000, net: 3_950_000, transfer: 1_000_000, count: 5, openingBalance: 0 });
    expect(c.summary.biggestExpense).toMatchObject({ name: 'Sewa alat', amount: 900_000 });
    const d1 = c.days.find((d: { date: string }) => d.date === from);
    const d2 = c.days.find((d: { date: string }) => d.date === addDays(from, 1));
    expect(d1).toMatchObject({ income: 5_000_000, expense: 150_000, count: 2, closingBalance: 4_850_000 });
    expect(d2).toMatchObject({ income: 0, expense: 900_000, transfer: 1_000_000, count: 3, pendingCount: 1, closingBalance: 3_950_000 });
    expect(c.days).toHaveLength(Number(to.slice(8)));
    // Urut per jam dalam satu hari (timeline harian)
    expect(c.transactions.filter((t: { date: string }) => t.date === from).map((t: { time: string }) => t.time)).toEqual(['08:00', '12:30']);

    // Data kalender sama dengan database
    const sum = await prisma.transaction.aggregate({ where: { userId: u.user.id, type: 'EXPENSE', status: 'COMPLETED', date: { gte: new Date(from), lte: new Date(to) } }, _sum: { amount: true } });
    expect(Number(sum._sum.amount)).toBe(c.summary.expense);
  });

  it('mode hari/minggu/bulan, navigasi periode, filter, dan pembaruan otomatis setelah tambah/edit/hapus', async () => {
    const u = await registerUser(app);
    const a = (await tx(u, { type: 'EXPENSE', amount: 200_000, date: today, name: 'Makan siang', category: 'Makanan dan Minuman' })).json().transaction;
    await tx(u, { type: 'INCOME', amount: 1_000_000, date: today });
    await tx(u, { type: 'EXPENSE', amount: 70_000, date: addDays(today, -7), name: 'Bensin', category: 'Transportasi' });

    const day = await cal(u, today, today);
    expect(day.summary).toMatchObject({ income: 1_000_000, expense: 200_000, count: 2 });
    const week = await cal(u, startOfWeek(today), endOfWeek(today));
    expect(week.days).toHaveLength(7);
    expect(week.summary.expense).toBe(200_000);
    const prevWeek = await cal(u, startOfWeek(addDays(today, -7)), endOfWeek(addDays(today, -7)));
    expect(prevWeek.summary.expense).toBe(70_000);
    const month = await cal(u, startOfMonth(today), endOfMonth(today));
    const prevMonth = await cal(u, startOfMonth(addMonths(today, -1)), endOfMonth(addMonths(today, -1)));
    expect(month.summary.count + prevMonth.summary.count).toBeGreaterThanOrEqual(3);

    // Filter
    const food = u.category('Makanan dan Minuman').id;
    expect((await cal(u, startOfWeek(today), endOfWeek(today), `&categoryId=${food}`)).summary).toMatchObject({ expense: 200_000, income: 0, count: 1 });
    expect((await cal(u, today, today, '&type=INCOME')).summary).toMatchObject({ income: 1_000_000, expense: 0 });
    expect((await cal(u, today, today, '&search=makan')).transactions).toHaveLength(1);
    const other = (await u.call('POST', '/accounts', { name: 'Dompet 2', type: 'CASH', openingBalance: 0 })).json().account;
    expect((await cal(u, today, today, `&accountId=${other.id}`)).summary.count).toBe(0);

    // Edit & hapus langsung tercermin
    await u.call('PUT', `/transactions/${a.id}`, { ...a, amount: 250_000, accountId: a.account.id, categoryId: a.category.id, subcategoryId: null, tags: [] });
    expect((await cal(u, today, today)).summary.expense).toBe(250_000);
    await u.call('DELETE', `/transactions/${a.id}`);
    expect((await cal(u, today, today)).summary).toMatchObject({ expense: 0, count: 1 });

    expect((await u.call('GET', `/calendar?from=${today}&to=${addDays(today, 90)}`)).statusCode).toBe(400);
    expect((await u.call('GET', `/calendar?from=${today}&to=${addDays(today, -1)}`)).statusCode).toBe(400);
  });

  it('jadwal: tagihan (dibayar/terlambat), cicilan utang, tenggat tabungan, hanya milik pengguna sendiri', async () => {
    const u = await registerUser(app);
    const stranger = await registerUser(app);
    await tx(u, { type: 'INCOME', amount: 10_000_000, date: addDays(today, -40) });
    const mk = (name: string, startDate: string) =>
      u.call('POST', '/recurring', { name, type: 'EXPENSE', amount: 300_000, accountId: u.cash.id, categoryId: u.category('Tagihan dan Utilitas').id, frequency: 'MONTHLY', startDate, mode: 'REMINDER', kind: 'BILL' });
    const late = (await mk('Internet', addDays(today, -3))).json().recurring;
    const paid = (await mk('Air PDAM', addDays(today, -1))).json().recurring;
    await u.call('POST', `/recurring/${paid.id}/pay`, { date: addDays(today, -1) });
    await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Koperasi', principal: 900_000, startDate: today, isInstallment: true, installmentCount: 3, accountId: u.cash.id, recordCashflow: false });
    await u.call('POST', '/savings', { name: 'Liburan', targetAmount: 2_000_000, deadline: addDays(today, 5) });

    const c = await cal(u, addDays(today, -10), addDays(today, 40));
    const by = (title: string) => c.schedules.filter((s: { title: string }) => s.title.includes(title));
    expect(by('Internet')[0]).toMatchObject({ status: 'OVERDUE', tone: 'bill', recurringId: late.id });
    expect(by('Air PDAM')[0]).toMatchObject({ status: 'PAID', tone: 'bill' });
    expect(by('Koperasi').length).toBeGreaterThanOrEqual(1);
    expect(by('Koperasi')[0]).toMatchObject({ source: 'DEBT', tone: 'bill', status: expect.stringMatching(/UPCOMING|DUE_TODAY/) });
    expect(by('Liburan')[0]).toMatchObject({ source: 'GOAL', tone: 'saving', status: 'UPCOMING' });

    expect((await cal(stranger, addDays(today, -10), addDays(today, 40))).schedules).toHaveLength(0);
  });
});

describe('Catatan', () => {
  it('CRUD, jenis, tag, pencarian, lampiran, dan isolasi pengguna', async () => {
    const u = await registerUser(app);
    const other = await registerUser(app);
    const n1 = await u.call('POST', '/notes', { title: 'Rencana Desember', content: 'Sisihkan 2 juta untuk liburan akhir tahun', kind: 'PLAN', tags: ['Liburan', 'liburan', 'akhir-tahun'] });
    expect(n1.statusCode).toBe(201);
    const note = n1.json().note;
    expect(note).toMatchObject({ kind: 'PLAN', noteDate: today, tags: ['akhir-tahun', 'liburan'], attachmentCount: 0 });
    await u.call('POST', '/notes', { title: 'Belanja bulanan', content: 'beras, minyak, gula', kind: 'MONTHLY_NEEDS', noteDate: addDays(today, -3), tags: ['rumah'] });
    expect((await u.call('POST', '/notes', { title: '', kind: 'DAILY' })).statusCode).toBe(400);

    const list = (await u.call('GET', '/notes')).json();
    expect(list.items).toHaveLength(2);
    expect(list.tags).toEqual(['akhir-tahun', 'liburan', 'rumah']);
    expect((await u.call('GET', '/notes?search=MINYAK')).json().items.map((n: { title: string }) => n.title)).toEqual(['Belanja bulanan']);
    expect((await u.call('GET', '/notes?tag=liburan')).json().items).toHaveLength(1);
    expect((await u.call('GET', '/notes?kind=MONTHLY_NEEDS')).json().items).toHaveLength(1);

    const up = await u.call('PUT', `/notes/${note.id}`, { title: 'Rencana Desember (revisi)', content: 'Sisihkan 3 juta', kind: 'PLAN', tags: ['liburan'] });
    expect(up.json().note).toMatchObject({ title: 'Rencana Desember (revisi)', tags: ['liburan'] });

    // Lampiran catatan (PNG 1×1)
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const boundary = '----monex';
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="struk.png"\r\nContent-Type: image/png\r\n\r\n`),
      png,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const up1 = await app.inject({ method: 'POST', url: `/notes/${note.id}/attachments`, headers: { authorization: `Bearer ${u.token}`, 'content-type': `multipart/form-data; boundary=${boundary}` }, payload: body });
    expect(up1.statusCode).toBe(201);
    expect((await u.call('GET', `/notes/${note.id}`)).json().note.attachmentCount).toBe(1);
    expect((await other.call('GET', `/notes/${note.id}/attachments`)).statusCode).toBe(404);

    expect((await other.call('GET', `/notes/${note.id}`)).statusCode).toBe(404);
    expect((await other.call('DELETE', `/notes/${note.id}`)).statusCode).toBe(404);
    expect((await other.call('GET', '/notes')).json().items).toHaveLength(0);

    expect((await u.call('DELETE', `/notes/${note.id}`)).statusCode).toBe(204);
    expect(await prisma.attachment.count({ where: { userId: u.user.id } })).toBe(0);
  });
});

describe('Notifikasi & pengingat', () => {
  it('tagihan, cicilan, target tertinggal, pengingat harian — sesuai preferensi dan tanpa duplikat', async () => {
    const u = await registerUser(app);
    await u.call('POST', '/recurring', {
      name: 'Internet',
      type: 'EXPENSE',
      amount: 300_000,
      accountId: u.cash.id,
      categoryId: u.category('Tagihan dan Utilitas').id,
      frequency: 'MONTHLY',
      startDate: addDays(today, 2),
      mode: 'REMINDER',
      kind: 'BILL',
    });
    await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Bank', principal: 600_000, startDate: addDays(today, -30), isInstallment: true, installmentCount: 2, accountId: u.cash.id, recordCashflow: false });
    await u.call('POST', '/savings', { name: 'Laptop', targetAmount: 10_000_000, deadline: addMonths(today, 2) });
    // Target baru belum bisa disebut tertinggal; yang ini sudah berjalan sebulan tanpa setoran.
    await prisma.savingsGoal.updateMany({ where: { userId: u.user.id }, data: { createdAt: new Date(`${addMonths(today, -1)}T12:00:00+07:00`) } });

    const keys = await checkReminders(u.user.id, { now: '21:00' });
    const types = (await prisma.notification.findMany({ where: { userId: u.user.id } })).map((n) => n.type).sort();
    expect(types).toEqual(expect.arrayContaining(['BILL_DUE', 'INSTALLMENT_UNPAID', 'GOAL_BEHIND', 'DAILY_REMINDER']));
    expect(keys.length).toBe(types.length);

    // Dijalankan ulang → tidak ada duplikat
    await checkReminders(u.user.id, { now: '21:30' });
    await u.call('GET', '/notifications');
    expect(await prisma.notification.count({ where: { userId: u.user.id } })).toBe(types.length);

    // Preferensi: matikan semua kecuali tagihan; pengingat harian belum lewat jamnya
    const prefs = { budget: true, bills: true, installments: false, goals: false, dailyReminder: true, dailyReminderTime: '22:00', monthlySummary: false };
    expect((await u.call('PUT', '/notifications/prefs', prefs)).statusCode).toBe(200);
    expect((await u.call('GET', '/notifications/prefs')).json().prefs).toEqual(prefs);
    expect((await u.call('PUT', '/notifications/prefs', { ...prefs, dailyReminderTime: '25:00' })).statusCode).toBe(400);
    await prisma.notification.deleteMany({ where: { userId: u.user.id } });
    await checkReminders(u.user.id, { now: '21:00' });
    expect((await prisma.notification.findMany({ where: { userId: u.user.id } })).map((n) => n.type)).toEqual(['BILL_DUE']);

    // Sudah mencatat transaksi hari ini → tidak diingatkan
    await prisma.notification.deleteMany({ where: { userId: u.user.id } });
    await u.call('PUT', '/notifications/prefs', { ...prefs, bills: false, dailyReminderTime: '07:00' });
    await tx(u, { type: 'EXPENSE', amount: 10_000, date: today });
    await checkReminders(u.user.id, { now: '21:00' });
    expect(await prisma.notification.count({ where: { userId: u.user.id, type: 'DAILY_REMINDER' } })).toBe(0);
  });
});

describe('Pengingat dibersihkan setelah dibayar', () => {
  it('membayar tagihan menghapus pengingat tagihan tersebut', async () => {
    const u = await registerUser(app);
    const due = addDays(today, -1);
    const bill = (
      await u.call('POST', '/recurring', { name: 'Air', type: 'EXPENSE', amount: 90_000, accountId: u.cash.id, categoryId: u.category('Tagihan dan Utilitas').id, frequency: 'MONTHLY', startDate: due, mode: 'REMINDER', kind: 'BILL' })
    ).json().recurring;
    await checkReminders(u.user.id, { now: '06:00' });
    expect(await prisma.notification.count({ where: { userId: u.user.id, type: 'BILL_DUE' } })).toBe(1);
    await u.call('POST', `/recurring/${bill.id}/pay`, { date: due });
    expect(await prisma.notification.count({ where: { userId: u.user.id, type: 'BILL_DUE' } })).toBe(0);
    await checkReminders(u.user.id, { now: '06:00' });
    expect(await prisma.notification.count({ where: { userId: u.user.id, type: 'BILL_DUE' } })).toBe(0);
  });
});
