// Bug yang ditemukan saat pemeriksaan sebelum aplikasi dipromosikan. Tiap uji = satu bug yang pernah terjadi.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, addMonths, todayJakarta } from '../../shared/dates.ts';
import { parseRupiahInput } from '../../shared/money.ts';
import { prisma } from '../src/db.ts';
import { testOutbox } from '../src/lib/mailer.ts';
import { calendarSchedules } from '../src/modules/calendar/routes.ts';
import { checkReminders, startScheduler, upcomingSchedule } from '../src/services/reminders.ts';
import { safeToSpend } from '../src/services/safeToSpend.ts';
import { createTestApp, registerUser, resetDb, type App } from './helpers.ts';

let app: App;
beforeAll(async () => {
  app = await createTestApp();
});
beforeEach(resetDb);
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const today = todayJakarta();
const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });

describe('Arsip tidak mengubah data lain', () => {
  it('akun: saldo awal, warna, dan ikon tetap', async () => {
    const u = await registerUser(app);
    const a = (await u.call('POST', '/accounts', { name: 'BCA', type: 'BANK', initialBalance: 5_000_000, color: '#123456', icon: 'brand:bca' })).json().account;
    for (const isArchived of [true, false]) {
      const r = (await u.call('PUT', `/accounts/${a.id}`, { isArchived })).json().account;
      expect(r).toMatchObject({ isArchived, initialBalance: 5_000_000, balance: 5_000_000, color: '#123456', icon: 'brand:bca' });
    }
  });

  it('target tabungan: warna dan ikon tetap', async () => {
    const u = await registerUser(app);
    const g = (await u.call('POST', '/savings', { name: 'Umrah', targetAmount: 1_000_000, color: '#123456', icon: 'plane' })).json().goal;
    expect((await u.call('PUT', `/savings/${g.id}`, { archived: true })).json().goal).toMatchObject({ status: 'ARCHIVED', color: '#123456', icon: 'plane' });
  });
});

describe('Tabungan', () => {
  it('nama target panjang boleh dipakai berkali-kali (dulu server berputar tanpa henti)', async () => {
    const u = await registerUser(app);
    const name = 'Dana pendidikan anak pertama sampai lulus kuliah di luar kota';
    for (let i = 0; i < 3; i++) expect((await u.call('POST', '/savings', { name, targetAmount: 1_000_000 })).statusCode).toBe(201);
    const names = (await u.call('GET', '/accounts')).json().items.map((a: { name: string }) => a.name);
    expect(new Set(names).size).toBe(4);
  }, 5_000);
});

describe('Urutan akun', () => {
  it('akun tabungan untuk target baru masuk paling bawah, tidak menyelip ke atas', async () => {
    const u = await registerUser(app);
    for (const name of ['BCA', 'GoPay']) await u.call('POST', '/accounts', { name, type: 'BANK' });
    await u.call('POST', '/savings', { name: 'Umrah', targetAmount: 1_000_000 });
    const names = (await u.call('GET', '/accounts')).json().items.map((a: { name: string }) => a.name);
    expect(names).toEqual([...names.slice(0, -3), 'BCA', 'GoPay', 'Tabungan Umrah']);
  });
});

describe('Penjadwal', () => {
  it('database putus sebentar tidak mematikan server', async () => {
    vi.useFakeTimers();
    vi.spyOn(prisma.recurringTransaction, 'findMany').mockRejectedValue(new Error('koneksi putus'));
    vi.spyOn(prisma.user, 'findMany').mockRejectedValue(new Error('koneksi putus'));
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const log = { error: vi.fn(), info: vi.fn() };
    const stop = startScheduler(log);
    await vi.advanceTimersByTimeAsync(5_000);
    stop();
    vi.useRealTimers();
    await new Promise((r) => setTimeout(r, 20));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect(log.error).toHaveBeenCalledTimes(2);
  });
});

describe('Sesi', () => {
  const ageRotation = (minutes: number) =>
    prisma.session.updateMany({ where: { revokedAt: { not: null } }, data: { revokedAt: new Date(Date.now() - minutes * 60_000) } });

  it('jawaban refresh hilang di jalan (sinyal jelek): token lama masih diterima walau sudah lama', async () => {
    const u = await registerUser(app);
    const lost = (await post('/auth/refresh', { refreshToken: u.refreshToken })).json().refreshToken; // tidak pernah sampai ke HP
    await ageRotation(60);
    const again = await post('/auth/refresh', { refreshToken: u.refreshToken });
    expect(again.statusCode).toBe(200);
    // Penggantinya yang hilang tidak berlaku lagi; memakainya = tanda pencurian → semua sesi dicabut.
    expect((await post('/auth/refresh', { refreshToken: lost })).statusCode).toBe(401);
    expect((await post('/auth/refresh', { refreshToken: again.json().refreshToken })).statusCode).toBe(401);
  });

  it('kode reset lama tidak berlaku lagi setelah password direset', async () => {
    const u = await registerUser(app);
    testOutbox.length = 0;
    await post('/auth/forgot-password', { email: u.email });
    await post('/auth/forgot-password', { email: u.email });
    const [first, second] = testOutbox.map((m) => /menit\):\n(\S+)/.exec(m.text)![1]!);
    expect((await post('/auth/reset-password', { token: second, password: 'baru12345' })).statusCode).toBe(200);
    expect((await post('/auth/reset-password', { token: first, password: 'lagi12345' })).statusCode).toBe(400);
  });
});

describe('Nominal berdesimal', () => {
  it('tempelan "Rp150.000,00" tidak menjadi 15 juta; ketikan biasa tetap sama', () => {
    expect(parseRupiahInput('Rp150.000,00')).toBe(150_000);
    expect(parseRupiahInput('45.000,5')).toBe(45_000);
    expect(parseRupiahInput('IDR 5,000.00')).toBe(5_000);
    expect(parseRupiahInput('1.250.000')).toBe(1_250_000);
    expect(parseRupiahInput('5,000')).toBe(5_000);
    expect(parseRupiahInput('5.00')).toBe(500); // "5.000" yang dihapus satu angka
    expect(parseRupiahInput('5.0000')).toBe(50_000); // "5.000" yang ditambah satu angka
  });

  it('impor CSV: desimal dibuang, tag terlalu panjang dilaporkan sebagai baris bermasalah', async () => {
    const u = await registerUser(app);
    const head = 'Tanggal;Jam;Jenis;Nama;Nominal;Akun;Akun tujuan;Kategori;Subkategori;Metode;Status;Tag;Catatan';
    const row = (nama: string, nominal: string, tag = '') => `01/12/2026;09:00;Pengeluaran;${nama};${nominal};Uang Tunai;;Lainnya;;;;${tag};`;
    const csv = [head, row('a', '12.500,50'), row('b', '1,250.75'), row('c', 'Rp45.000'), row('d', '1000', 'x'.repeat(41))].join('\n');
    const r = await u.call('POST', '/transactions/import', { csv });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ imported: 3, failed: [{ row: 5 }] });
    const amounts = (await u.call('GET', '/transactions')).json().items.map((t: { amount: number }) => t.amount);
    expect(amounts.sort((a: number, b: number) => a - b)).toEqual([1_250, 12_500, 45_000]);
  });
});

describe('Batas & pesan', () => {
  it('ruang lampiran per pengguna dibatasi agar satu orang tidak menghabiskan database', async () => {
    const u = await registerUser(app);
    const t = (
      await u.call('POST', '/transactions', { type: 'EXPENSE', name: 'Struk', amount: 10_000, date: today, time: '10:00', accountId: u.cash.id, categoryId: u.category('Lainnya').id, tags: [] })
    ).json().transaction;
    await prisma.attachment.createMany({
      data: Array.from({ length: 6 }, (_, i) => ({ userId: u.user.id, transactionId: t.id, fileName: 'besar.pdf', mimeType: 'application/pdf', size: 5 * 1024 * 1024, storageKey: `uji/${i}` })),
    });
    const b = '----uji';
    const payload = `--${b}\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4\r\n--${b}--\r\n`;
    const r = await app.inject({ method: 'POST', url: `/transactions/${t.id}/attachments`, headers: { authorization: `Bearer ${u.token}`, 'content-type': `multipart/form-data; boundary=${b}` }, payload });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.message).toContain('penuh');
  });

  it('nama akun ganda dijelaskan dengan bahasa biasa', async () => {
    const u = await registerUser(app);
    const r = await u.call('POST', '/accounts', { name: 'Uang Tunai', type: 'CASH' });
    expect(r.statusCode).toBe(409);
    expect(r.json().error.message).toBe('Nama ini sudah dipakai. Gunakan nama lain.');
  });
});

type U = Awaited<ReturnType<typeof registerUser>>;
const income = (u: U, amount: number, date = today) =>
  u.call('POST', '/transactions', { type: 'INCOME', name: 'Gaji', amount, date, time: '00:00', accountId: u.cash.id, categoryId: u.category('Gaji').id, tags: [] });
const billBody = (u: U, startDate: string, name = 'Listrik') => ({
  name, type: 'EXPENSE', amount: 100_000, accountId: u.cash.id, categoryId: u.category('Tagihan dan Utilitas').id, frequency: 'MONTHLY', startDate, mode: 'REMINDER', kind: 'BILL',
});
const bill = async (u: U, startDate: string, name?: string) => (await u.call('POST', '/recurring', billBody(u, startDate, name))).json().recurring;

describe('Tagihan', () => {
  it('dibayar sebelum jatuh tempo: uangnya keluar hari ini, dan jadwal berikutnya melewati yang sudah dibayar', async () => {
    const u = await registerUser(app);
    await income(u, 1_000_000);
    const due = addDays(today, 5);
    const b = await bill(u, due);
    await u.call('POST', `/recurring/${b.id}/pay`, { date: due });
    expect((await u.call('GET', '/accounts')).json().totalBalance).toBe(900_000);
    const r = (await u.call('GET', `/recurring/${b.id}`)).json();
    expect(r.history[0]).toMatchObject({ date: today, occurrenceDate: due });
    expect(r.recurring.nextDate).toBe(addMonths(due, 1));
  });

  it('tanggalnya diganti: bulan yang sudah dibayar tidak menjadi terlambat; ubah nominal tidak menghapus tunggakan', async () => {
    const u = await registerUser(app);
    const start = addMonths(addDays(today, -5), -2);
    const b = await bill(u, start);
    const dates = [0, 1, 2].map((n) => addMonths(start, n));
    for (const date of dates.slice(0, 2)) await u.call('POST', `/recurring/${b.id}/pay`, { date });
    const put = async (over: object) => (await u.call('PUT', `/recurring/${b.id}`, { ...billBody(u, start), ...over })).json().recurring;
    expect((await put({ amount: 150_000 })).unpaidDates).toEqual([dates[2]]);
    await u.call('POST', `/recurring/${b.id}/pay`, { date: dates[2] });

    const moved = addDays(start, 2);
    expect((await put({ startDate: moved })).unpaidDates).toEqual([]);
    expect((await checkReminders(u.user.id, { now: '00:01' })).filter((k) => k.startsWith('bill:'))).toEqual([]);
    const late = (await calendarSchedules(u.user.id, addMonths(today, -2), today)).filter((s) => s.status === 'OVERDUE');
    expect(late).toEqual([]);
    expect((await safeToSpend(u.user.id, today, 1)).bills).toBe(0);
  });

  it('dijeda lalu diaktifkan lagi: bulan-bulan saat dijeda tidak ditagih', async () => {
    const u = await registerUser(app);
    const start = addMonths(addDays(today, -5), -2);
    const b = await bill(u, start);
    await u.call('PUT', `/recurring/${b.id}`, { ...billBody(u, start), isActive: false });
    const r = (await u.call('PUT', `/recurring/${b.id}`, { ...billBody(u, start), isActive: true })).json().recurring;
    expect(r.unpaidDates).toEqual([]);
  });
});

describe('Aman dibelanjakan dan utang', () => {
  it('membayar cicilan tidak memakan jatah hari ini', async () => {
    const u = await registerUser(app);
    await income(u, 3_000_000);
    const d = (await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Kredivo', principal: 600_000, startDate: today, isInstallment: true, installmentCount: 2, firstDueDate: today })).json().debt;
    const before = await safeToSpend(u.user.id, today, 1);
    const paid = await u.call('POST', `/debts/${d.id}/payments`, { paymentId: d.nextPayment.id, accountId: u.cash.id });
    expect(paid.statusCode, paid.body).toBeLessThan(300);
    expect(await safeToSpend(u.user.id, today, 1)).toMatchObject({ amount: before.amount, daily: before.daily, spentToday: 0 });
  });

  it('utang sekali bayar yang jatuh tempo sebelum gajian ikut disisihkan sebesar sisanya', async () => {
    const u = await registerUser(app);
    await income(u, 3_000_000, '2026-12-01');
    const d = (await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Budi', principal: 500_000, startDate: '2026-12-01', dueDate: '2026-12-20' })).json().debt;
    await u.call('POST', `/debts/${d.id}/payments`, { amount: 200_000, date: '2026-12-02', accountId: u.cash.id });
    await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Ani', principal: 900_000, startDate: '2026-12-01', dueDate: '2027-03-01' });
    expect((await safeToSpend(u.user.id, '2026-12-10', 25)).bills).toBe(300_000);
  });
});

describe('Ringkasan cicilan', () => {
  it('semua cicilan yang menunggak dan yang jatuh tempo sampai ±40 hari ikut, bukan satu per utang', async () => {
    const u = await registerUser(app);
    const due = [-2, -1, 0, 1, 2].map((m) => addMonths(today, m));
    await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Kredivo', principal: 500_000, startDate: addMonths(today, -3), isInstallment: true, installmentCount: 5, firstDueDate: due[0] });
    const d = (await u.call('GET', '/debts')).json().items[0];
    expect(d.dueSoon).toEqual(due.slice(0, 4).map((dueDate) => ({ dueDate, amount: 100_000 })));
  });
});

describe('Target tabungan dan tenggat', () => {
  const aged = (id: string, months: number) => prisma.savingsGoal.update({ where: { id }, data: { createdAt: new Date(`${addMonths(today, -months)}T12:00:00+07:00`) } });

  it('target yang baru dibuat belum disebut tertinggal; setelah lama tanpa setoran baru tertinggal', async () => {
    const u = await registerUser(app);
    const g = (await u.call('POST', '/savings', { name: 'Laptop', targetAmount: 12_000_000, deadline: addMonths(today, 12) })).json().goal;
    expect(g.onTrack).not.toBe(false);
    expect((await checkReminders(u.user.id, { now: '00:01' })).filter((k) => k.startsWith('goal:'))).toEqual([]);
    await aged(g.id, 3);
    expect((await u.call('GET', `/savings/${g.id}`)).json().goal.onTrack).toBe(false);
  });

  it('menabung persis sesuai kebutuhan per bulan tidak disebut tertinggal', async () => {
    const u = await registerUser(app);
    await income(u, 5_000_000);
    const g = (await u.call('POST', '/savings', { name: 'Umrah', targetAmount: 1_200_000, deadline: addMonths(today, 10) })).json().goal;
    await aged(g.id, 2);
    const r = await u.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 200_000, accountId: u.cash.id });
    expect(r.json().goal.onTrack).toBe(true);
  });
});

describe('Notifikasi', () => {
  it('yang dihapus tidak muncul lagi saat daftar dibuka', async () => {
    const u = await registerUser(app);
    await bill(u, addDays(today, 1));
    const list = async () => (await u.call('GET', '/notifications')).json();
    const first = (await list()).items.find((n: { type: string }) => n.type === 'BILL_DUE');
    expect((await u.call('DELETE', `/notifications/${first.id}`)).statusCode).toBe(204);
    const after = await list();
    expect(after.items.filter((n: { type: string }) => n.type === 'BILL_DUE')).toEqual([]);
    expect(after.unreadCount).toBe(after.items.length);
    expect((await u.call('DELETE', `/notifications/${first.id}`)).statusCode).toBe(404);
  });

  it('nama tagihan yang sangat panjang tidak menggagalkan pengingat lain', async () => {
    const u = await registerUser(app);
    await bill(u, addDays(today, 1), 'A'.repeat(120));
    await bill(u, addDays(today, 2), 'Air');
    const items = (await u.call('GET', '/notifications')).json().items.filter((n: { type: string }) => n.type === 'BILL_DUE');
    expect(items).toHaveLength(2);
  });

  it('utang tanpa cicilan juga diingatkan, lalu pengingatnya hilang setelah lunas', async () => {
    const u = await registerUser(app);
    await income(u, 1_000_000);
    const d = (await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Budi', principal: 500_000, startDate: today, dueDate: addDays(today, 2) })).json().debt;
    const notes = () => prisma.notification.findMany({ where: { userId: u.user.id, type: 'INSTALLMENT_UNPAID' } });
    await checkReminders(u.user.id, { now: '00:01' });
    expect((await notes())[0]).toMatchObject({ title: 'Utang ke Budi segera jatuh tempo', link: `/debt/${d.id}` });
    const phone = async () => (await upcomingSchedule(u.user.id, { now: '00:01' })).filter((n) => n.id.startsWith('debt:'));
    expect(await phone()).toHaveLength(1);
    await u.call('POST', `/debts/${d.id}/payments`, { amount: 500_000, accountId: u.cash.id });
    expect(await notes()).toEqual([]);
    expect(await phone()).toEqual([]);
  });
});

describe('Total saldo', () => {
  it('Beranda sama dengan layar Akun walau ada akun arsip yang masih berisi uang; grafik lama tidak melonjak', async () => {
    const u = await registerUser(app);
    const make = async (name: string, initialBalance: number) => (await u.call('POST', '/accounts', { name, type: 'BANK', initialBalance })).json().account.id as string;
    const kept = await make('Masih berisi', 700_000);
    const emptied = await make('Dikosongkan', 2_000_000);
    await u.call('POST', '/transactions', { type: 'TRANSFER', name: 'Pindah', amount: 2_000_000, date: today, time: '08:00', accountId: emptied, toAccountId: u.cash.id, tags: [] });
    for (const id of [kept, emptied]) await u.call('PUT', `/accounts/${id}`, { isArchived: true });
    const d = (await u.call('GET', `/dashboard?from=${addDays(today, -3)}&to=${today}`)).json();
    expect(d.totalBalance).toBe((await u.call('GET', '/accounts')).json().totalBalance);
    expect(d.charts.balanceTrend.map((p: { balance: number }) => p.balance)).toEqual([2_000_000, 2_000_000, 2_000_000, 2_000_000]);
  });

  it('Beranda mengirim saldo sebelum periode, supaya perubahan hari pertama ikut terhitung', async () => {
    const u = await registerUser(app);
    await income(u, 1_000_000, addDays(today, -3));
    const d = (await u.call('GET', `/dashboard?from=${addDays(today, -3)}&to=${today}`)).json();
    expect(d.charts.startBalance).toBe(0);
    expect(d.totalBalance - d.charts.startBalance).toBe(1_000_000);
  });
});

describe('Laporan', () => {
  const spend = (u: U, amount: number, date: string, category = 'Kebutuhan Pokok') =>
    u.call('POST', '/transactions', { type: 'EXPENSE', name: 'x', amount, date, time: '09:00', accountId: u.cash.id, categoryId: u.category(category).id, tags: [] });
  const report = async (u: U, type: string, q: string) => (await u.call('GET', `/reports/${type}?${q}`)).json().report;
  const value = (r: { summary: { key: string; value: number }[] }, key: string) => r.summary.find((s) => s.key === key)!.value;

  it('rata-rata per hari tidak dibagi hari yang belum lewat', async () => {
    const u = await registerUser(app);
    await spend(u, 100_000, addDays(today, -1));
    expect(value(await report(u, 'expense', `from=${addDays(today, -1)}&to=${addDays(today, 8)}`), 'avg')).toBe(50_000);
  });

  it('lingkaran per kategori mencakup semua pengeluaran walau kategorinya lebih dari delapan', async () => {
    const u = await registerUser(app);
    const cats = (await u.call('GET', '/categories')).json().items.filter((c: { type: string }) => c.type === 'EXPENSE').slice(0, 10);
    for (const c of cats) await spend(u, 10_000, today, c.name);
    const items = (await report(u, 'category', `from=${today}&to=${today}`)).chart.items as { label: string; value: number }[];
    expect(items.reduce((s, i) => s + i.value, 0)).toBe(100_000);
    expect(items).toHaveLength(9);
  });

  it('saldo tertinggi tidak terlewat pada rentang panjang', async () => {
    const u = await registerUser(app);
    await income(u, 5_000_000, '2026-01-02');
    await spend(u, 4_000_000, '2026-01-03');
    expect(value(await report(u, 'balance', 'from=2026-01-01&to=2026-06-30'), 'highest')).toBe(5_000_000);
  });

  it('utang yang jatuh tempo besok belum disebut terlambat', async () => {
    const u = await registerUser(app);
    await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Budi', principal: 500_000, startDate: today, dueDate: addDays(today, 1) });
    expect((await report(u, 'debts', `from=${today}&to=${addDays(today, 20)}`)).table.rows[0].status).toBe('Berjalan');
  });

  it('filter akun juga berlaku untuk tabungan dan transfer keluar', async () => {
    const u = await registerUser(app);
    await income(u, 1_000_000);
    const other = (await u.call('POST', '/accounts', { name: 'BCA', type: 'BANK' })).json().account.id;
    const g = (await u.call('POST', '/savings', { name: 'Umrah', targetAmount: 1_000_000 })).json().goal;
    await u.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 300_000, accountId: u.cash.id });
    const q = (id: string) => `from=${today}&to=${today}&accountId=${id}`;
    expect(value(await report(u, 'summary', q(other)), 'savings')).toBe(0);
    expect(value(await report(u, 'summary', q(u.cash.id)), 'savings')).toBe(300_000);
    expect(value(await report(u, 'account', q(u.cash.id)), 'transfer')).toBe(300_000);
  });
});

describe('Daftar transaksi', () => {
  it('total per hari dihitung dari seluruh hari itu, bukan hanya baris di halaman ini; filter Tertunda punya total', async () => {
    const u = await registerUser(app);
    const add = (amount: number, status = 'COMPLETED') =>
      u.call('POST', '/transactions', { type: 'EXPENSE', name: 'x', amount, date: today, time: '09:00', status, accountId: u.cash.id, categoryId: u.category('Lainnya').id, tags: [] });
    for (const n of [10_000, 20_000, 30_000]) await add(n);
    await add(5_000, 'PENDING');
    const page = (await u.call('GET', '/transactions?pageSize=2&page=2')).json();
    expect(page.days).toEqual([{ date: today, income: 0, expense: 60_000 }]);
    expect((await u.call('GET', '/transactions?status=PENDING')).json().summary.expense).toBe(5_000);
  });
});

describe('Backup', () => {
  it('urutan akun ikut dipulihkan', async () => {
    const a = await registerUser(app);
    const id = (await a.call('POST', '/accounts', { name: 'BCA', type: 'BANK' })).json().account.id;
    await a.call('PUT', '/accounts/order', { ids: [id, a.cash.id] });
    const b = await registerUser(app);
    const r = await b.call('POST', '/me/restore', { password: 'rahasia123', backup: (await a.call('GET', '/me/backup')).json() });
    expect(r.statusCode, r.body).toBe(200);
    expect((await b.call('GET', '/accounts')).json().items.map((x: { name: string }) => x.name)).toEqual(['BCA', 'Uang Tunai']);
  });
});
