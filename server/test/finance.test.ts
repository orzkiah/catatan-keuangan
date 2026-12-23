import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, endOfMonth, startOfMonth, todayJakarta } from '../../shared/dates.ts';
import { prisma } from '../src/db.ts';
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

async function setup() {
  const u = await registerUser(app);
  const bank = (await u.call('POST', '/accounts', { name: 'Bank BCA', type: 'BANK', initialBalance: 1_000_000, color: '#2D4BFF' })).json().account;
  const tx = (payload: Record<string, unknown>) =>
    u.call('POST', '/transactions', { date: today, time: '09:00', accountId: u.cash.id, tags: [], ...payload });
  return { u, bank, tx };
}

describe('CRUD transaksi & validasi', () => {
  it('membuat, membaca, mengubah, dan menghapus transaksi', async () => {
    const { u, tx } = await setup();
    const food = u.category('Makanan dan Minuman');
    const created = await tx({ type: 'EXPENSE', name: 'Makan siang', amount: 45_000, categoryId: food.id, subcategoryId: food.subcategories[0]!.id, tags: ['Kantor'] });
    expect(created.statusCode).toBe(201);
    const t = created.json().transaction;
    expect(t.tags).toEqual(['kantor']);
    expect((await u.call('GET', `/transactions/${t.id}`)).json().transaction.amount).toBe(45_000);

    const upd = await u.call('PUT', `/transactions/${t.id}`, { type: 'EXPENSE', name: 'Makan malam', amount: 60_000, date: today, time: '19:30', accountId: u.cash.id, categoryId: food.id, tags: [] });
    expect(upd.statusCode).toBe(200);
    expect(upd.json().transaction).toMatchObject({ name: 'Makan malam', amount: 60_000, time: '19:30', tags: [] });

    expect((await u.call('DELETE', `/transactions/${t.id}`)).statusCode).toBe(204);
    expect((await u.call('GET', `/transactions/${t.id}`)).statusCode).toBe(404);
  });

  it('menolak nominal 0, negatif, desimal; kategori salah jenis; transfer ke akun sama', async () => {
    const { u, tx } = await setup();
    const salary = u.category('Gaji');
    const food = u.category('Makanan dan Minuman');
    expect((await tx({ type: 'EXPENSE', name: 'x', amount: 0, categoryId: food.id })).json().error.message).toBe('Nominal harus lebih dari 0.');
    expect((await tx({ type: 'EXPENSE', name: 'x', amount: -5, categoryId: food.id })).statusCode).toBe(400);
    expect((await tx({ type: 'EXPENSE', name: 'x', amount: 10.5, categoryId: food.id })).json().error.message).toBe('Nominal harus bilangan bulat rupiah.');
    expect((await tx({ type: 'EXPENSE', name: 'x', amount: 1000, categoryId: salary.id })).json().error.message).toBe('Pilih kategori pengeluaran.');
    expect((await tx({ type: 'EXPENSE', name: 'x', amount: 1000 })).json().error.message).toBe('Kategori wajib dipilih.');
    expect((await tx({ type: 'TRANSFER', name: 'x', amount: 1000, toAccountId: u.cash.id })).json().error.message).toBe('Akun tujuan harus berbeda dari akun asal.');
    expect((await tx({ type: 'EXPENSE', name: 'x', amount: 1000, categoryId: food.id, date: '2026-02-30' })).statusCode).toBe(400);
  });

  it('mencegah duplikat: clientRequestId yang sama hanya menyimpan satu transaksi', async () => {
    const { u, tx } = await setup();
    const food = u.category('Makanan dan Minuman');
    const clientRequestId = randomUUID();
    const payload = { type: 'EXPENSE', name: 'Kopi', amount: 25_000, categoryId: food.id, clientRequestId };
    const [a, b] = await Promise.all([tx(payload), tx(payload)]);
    const c = await tx(payload);
    const ids = new Set([a.json().transaction.id, b.json().transaction.id, c.json().transaction.id]);
    expect(ids.size).toBe(1);
    expect(c.json().duplicate).toBe(true);
    expect((await u.call('GET', '/transactions')).json().total).toBe(1);
  });

  it('duplikasi transaksi membuat salinan baru', async () => {
    const { u, tx } = await setup();
    const t = (await tx({ type: 'INCOME', name: 'Gaji', amount: 5_000_000, categoryId: u.category('Gaji').id })).json().transaction;
    const dup = await u.call('POST', `/transactions/${t.id}/duplicate`, { date: addDays(today, 1) });
    expect(dup.statusCode).toBe(201);
    expect(dup.json().transaction.id).not.toBe(t.id);
    expect(dup.json().transaction.date).toBe(addDays(today, 1));
  });
});

describe('perhitungan saldo & transfer', () => {
  it('transfer mengubah saldo dua akun tetapi tidak dihitung pemasukan/pengeluaran', async () => {
    const { u, bank, tx } = await setup();
    await tx({ type: 'INCOME', name: 'Gaji', amount: 5_000_000, categoryId: u.category('Gaji').id });
    await tx({ type: 'EXPENSE', name: 'Belanja', amount: 300_000, categoryId: u.category('Kebutuhan Pokok').id });
    await tx({ type: 'TRANSFER', name: 'Setor ke bank', amount: 2_000_000, toAccountId: bank.id });

    const accounts = (await u.call('GET', '/accounts')).json();
    const cash = accounts.items.find((a: { id: string }) => a.id === u.cash.id);
    const bca = accounts.items.find((a: { id: string }) => a.id === bank.id);
    expect(cash.balance).toBe(5_000_000 - 300_000 - 2_000_000);
    expect(bca.balance).toBe(1_000_000 + 2_000_000);
    expect(accounts.totalBalance).toBe(1_000_000 + 5_000_000 - 300_000);

    const list = (await u.call('GET', `/transactions?from=${today}&to=${today}`)).json();
    expect(list.summary).toEqual({ income: 5_000_000, expense: 300_000, transfer: 2_000_000, net: 4_700_000 });

    const dash = (await u.call('GET', '/dashboard')).json();
    expect(dash.income).toBe(5_000_000);
    expect(dash.expense).toBe(300_000);
    expect(dash.totalBalance).toBe(5_700_000);
  });

  it('saldo memperhitungkan tanggal: transaksi masa depan & tertunda tidak mengubah saldo hari ini', async () => {
    const { u, tx } = await setup();
    await tx({ type: 'INCOME', name: 'Gaji', amount: 1_000_000, categoryId: u.category('Gaji').id });
    await tx({ type: 'EXPENSE', name: 'Besok', amount: 200_000, categoryId: u.category('Lainnya').id, date: addDays(today, 1) });
    await tx({ type: 'EXPENSE', name: 'Pending', amount: 50_000, categoryId: u.category('Lainnya').id, status: 'PENDING' });
    const cash = (await u.call('GET', `/accounts/${u.cash.id}`)).json().account;
    expect(cash.balance).toBe(1_000_000);
  });

  it('rekonsiliasi membuat penyesuaian yang mengubah saldo tanpa masuk laporan', async () => {
    const { u, tx } = await setup();
    // Jam 00:00 supaya selalu lebih awal dari penyesuaian (memakai jam sekarang), jam berapa pun uji dijalankan.
    await tx({ type: 'INCOME', name: 'Gaji', amount: 1_000_000, time: '00:00', categoryId: u.category('Gaji').id });
    const r = await u.call('POST', `/accounts/${u.cash.id}/reconcile`, { actualBalance: 950_000 });
    expect(r.json()).toMatchObject({ adjusted: true, difference: -50_000 });
    expect((await u.call('GET', `/accounts/${u.cash.id}`)).json().account.balance).toBe(950_000);
    const dash = (await u.call('GET', '/dashboard')).json();
    expect(dash.expense).toBe(0);
    const mut = (await u.call('GET', `/accounts/${u.cash.id}/mutations`)).json();
    expect(mut.items[0]).toMatchObject({ type: 'ADJUSTMENT', delta: -50_000, balanceAfter: 950_000 });
    expect(mut.items[1]).toMatchObject({ type: 'INCOME', balanceAfter: 1_000_000 });
  });

  it('akun yang sudah punya transaksi tidak bisa dihapus, tapi bisa diarsipkan', async () => {
    const { u, bank, tx } = await setup();
    await tx({ type: 'TRANSFER', name: 'x', amount: 1000, toAccountId: bank.id });
    expect((await u.call('DELETE', `/accounts/${bank.id}`)).statusCode).toBe(409);
    expect((await u.call('PUT', `/accounts/${bank.id}`, { isArchived: true })).json().account.isArchived).toBe(true);
  });
});

describe('urutan akun', () => {
  it('akun baru di paling bawah, dan urutan bisa diubah', async () => {
    const u = await registerUser(app);
    const make = async (name: string) => (await u.call('POST', '/accounts', { name, type: 'BANK' })).json().account.id as string;
    const a = await make('Bank A');
    const b = await make('Bank B');
    const names = async () => (await u.call('GET', '/accounts')).json().items.map((x: { name: string }) => x.name);
    expect(await names()).toEqual(['Uang Tunai', 'Bank A', 'Bank B']);
    expect((await u.call('PUT', '/accounts/order', { ids: [b, u.cash.id, a] })).statusCode).toBe(200);
    expect(await names()).toEqual(['Bank B', 'Uang Tunai', 'Bank A']);
    // akun orang lain tidak ikut berubah
    const other = await registerUser(app);
    await other.call('PUT', '/accounts/order', { ids: [b, a] });
    expect(await names()).toEqual(['Bank B', 'Uang Tunai', 'Bank A']);
  });
});

describe('filter, pencarian, urutan, paginasi', () => {
  it('bekerja sesuai parameter', async () => {
    const { u, bank, tx } = await setup();
    const food = u.category('Makanan dan Minuman');
    const transport = u.category('Transportasi');
    await tx({ type: 'EXPENSE', name: 'Kopi susu', amount: 25_000, categoryId: food.id, note: 'pagi' });
    await tx({ type: 'EXPENSE', name: 'Bensin', amount: 100_000, categoryId: transport.id, date: addDays(today, -40) });
    await tx({ type: 'EXPENSE', name: 'Ojek', amount: 15_000, categoryId: transport.id, accountId: bank.id });
    await tx({ type: 'INCOME', name: 'Bonus', amount: 500_000, categoryId: u.category('Bonus').id });

    const get = async (qs: string) => (await u.call('GET', `/transactions?${qs}`)).json();
    expect((await get(`categoryId=${transport.id}`)).total).toBe(2);
    expect((await get('type=INCOME')).total).toBe(1);
    expect((await get(`accountId=${bank.id}`)).items[0].name).toBe('Ojek');
    expect((await get('search=KOPI')).total).toBe(1);
    expect((await get('search=pagi')).total).toBe(1);
    expect((await get(`from=${addDays(today, -7)}&to=${today}`)).total).toBe(3);
    expect((await get('sort=amount_desc')).items.map((t: { amount: number }) => t.amount)).toEqual([500_000, 100_000, 25_000, 15_000]);
    const p2 = await get('pageSize=3&page=2');
    expect(p2.items).toHaveLength(1);
    expect(p2.totalPages).toBe(2);
  });
});

describe('kategori', () => {
  it('kategori yang dipakai harus dipindahkan ke kategori pengganti sebelum dihapus', async () => {
    const { u, tx } = await setup();
    const created = (await u.call('POST', '/categories', { name: 'Hewan Peliharaan', type: 'EXPENSE', color: '#123456', icon: 'paw-print', subcategories: ['Makanan kucing'] })).json().category;
    await tx({ type: 'EXPENSE', name: 'Whiskas', amount: 80_000, categoryId: created.id });
    expect((await u.call('DELETE', `/categories/${created.id}`)).statusCode).toBe(409);
    const other = u.category('Lainnya');
    expect((await u.call('DELETE', `/categories/${created.id}?reassignTo=${u.category('Gaji').id}`)).statusCode).toBe(400);
    expect((await u.call('DELETE', `/categories/${created.id}?reassignTo=${other.id}`)).statusCode).toBe(204);
    const list = (await u.call('GET', `/transactions?categoryId=${other.id}`)).json();
    expect(list.total).toBe(1);
  });

  it('menghitung total & persentase pemakaian per kategori', async () => {
    const { u, tx } = await setup();
    await tx({ type: 'EXPENSE', name: 'a', amount: 300_000, categoryId: u.category('Transportasi').id });
    await tx({ type: 'EXPENSE', name: 'b', amount: 100_000, categoryId: u.category('Kesehatan').id });
    const items = (await u.call('GET', `/categories?type=EXPENSE&from=${startOfMonth(today)}&to=${endOfMonth(today)}`)).json().items;
    const t = items.find((c: { name: string }) => c.name === 'Transportasi');
    expect(t).toMatchObject({ total: 300_000, count: 1, percentage: 75 });
  });
});

describe('isolasi data antar pengguna', () => {
  it('pengguna B tidak dapat membaca, mengubah, atau memakai data pengguna A', async () => {
    const a = await setup();
    const b = await registerUser(app);
    const t = (await a.tx({ type: 'EXPENSE', name: 'Rahasia A', amount: 1000, categoryId: a.u.category('Lainnya').id })).json().transaction;

    expect((await b.call('GET', `/transactions/${t.id}`)).statusCode).toBe(404);
    expect((await b.call('DELETE', `/transactions/${t.id}`)).statusCode).toBe(404);
    expect((await b.call('GET', `/accounts/${a.bank.id}`)).statusCode).toBe(404);
    expect((await b.call('GET', '/transactions')).json().total).toBe(0);
    // B mencoba mencatat transaksi ke akun & kategori milik A
    const steal = await b.call('POST', '/transactions', { type: 'EXPENSE', name: 'x', amount: 1, date: today, accountId: a.bank.id, categoryId: b.category('Lainnya').id, tags: [] });
    expect(steal.statusCode).toBe(400);
    const steal2 = await b.call('POST', '/transactions', { type: 'EXPENSE', name: 'x', amount: 1, date: today, accountId: b.cash.id, categoryId: a.u.category('Lainnya').id, tags: [] });
    expect(steal2.statusCode).toBe(400);
    expect((await b.call('PUT', `/accounts/${a.bank.id}`, { name: 'dibajak' })).statusCode).toBe(404);
    expect((await b.call('GET', '/dashboard')).json().totalBalance).toBe(0);
  });
});

describe('dashboard', () => {
  it('menghitung perbandingan periode, rasio, breakdown kategori, dan tren saldo', async () => {
    const { u, tx } = await setup();
    const from = startOfMonth(today);
    await tx({ type: 'INCOME', name: 'Gaji', amount: 4_000_000, categoryId: u.category('Gaji').id, date: from });
    await tx({ type: 'EXPENSE', name: 'Makan', amount: 1_000_000, categoryId: u.category('Makanan dan Minuman').id, date: from });
    const dash = (await u.call('GET', `/dashboard?from=${from}&to=${endOfMonth(today)}`)).json();
    expect(dash.expenseRatio).toBe(25);
    expect(dash.transactionCount).toBe(2);
    expect(dash.charts.categoryBreakdown[0]).toMatchObject({ total: 1_000_000, percentage: 100 });
    expect(dash.charts.monthly).toHaveLength(6);
    expect(dash.charts.monthly.at(-1)).toMatchObject({ income: 4_000_000, expense: 1_000_000 });
    // Bank BCA (saldo awal 1 jt) sudah ada sebelum periode
    expect(dash.charts.balanceTrend[0].balance).toBe(1_000_000 + 3_000_000);
    expect(dash.charts.balanceTrend.at(-1).balance).toBe(4_000_000);
    // Grafik berhenti di hari ini, bukan di akhir bulan
    expect(dash.charts.balanceTrend.at(-1).date).toBe(today);
    expect(dash.recent).toHaveLength(2);
  });
});
