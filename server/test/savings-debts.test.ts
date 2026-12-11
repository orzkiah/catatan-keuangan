import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, addMonths, todayJakarta } from '../../shared/dates.ts';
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
type U = Awaited<ReturnType<typeof registerUser>>;

const balanceOf = async (u: U, id: string) => (await u.call('GET', `/accounts/${id}`)).json().account.balance as number;
const income = (u: U, amount: number) =>
  u.call('POST', '/transactions', { type: 'INCOME', name: 'Gaji', amount, date: today, time: '08:00', accountId: u.cash.id, categoryId: u.category('Gaji').id, tags: [] });

describe('Tabungan', () => {
  it('setor & tarik = transfer; saldo target, saldo akun, dan status tercapai selalu konsisten', async () => {
    const u = await registerUser(app);
    await income(u, 5_000_000);

    // Tanpa akun tabungan → dibuat otomatis
    const g = (await u.call('POST', '/savings', { name: 'Dana darurat', targetAmount: 1_000_000, deadline: addMonths(today, 6) })).json().goal;
    expect(g).toMatchObject({ collected: 0, remaining: 1_000_000, status: 'ACTIVE' });
    const savingsAcc = g.savingsAccount.id;

    const dep = await u.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 600_000, accountId: u.cash.id });
    expect(dep.statusCode).toBe(201);
    expect(dep.json().goal).toMatchObject({ collected: 600_000, percentage: 60, monthlyAverage: 200_000, monthsToGo: 2 });
    expect(await balanceOf(u, u.cash.id)).toBe(4_400_000);
    expect(await balanceOf(u, savingsAcc)).toBe(600_000);

    // Setoran tidak dihitung sebagai pengeluaran/pemasukan
    const d = (await u.call('GET', '/dashboard')).json();
    const list = (await u.call('GET', `/transactions?from=${today}&to=${today}`)).json();
    expect(list.summary).toMatchObject({ income: 5_000_000, expense: 0, transfer: 600_000 });
    expect(d).toMatchObject({ totalSavings: 600_000, expense: 0 });

    // Tarik melebihi saldo target ditolak
    const over = await u.call('POST', `/savings/${g.id}/entries`, { kind: 'WITHDRAW', amount: 700_000, accountId: u.cash.id });
    expect(over.statusCode).toBe(400);
    expect(over.json().error.message).toContain('Rp600.000');
    expect(await balanceOf(u, savingsAcc)).toBe(600_000); // tidak ada transfer yang tertinggal

    // Tercapai
    const reach = (await u.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 400_000, accountId: u.cash.id })).json().goal;
    expect(reach).toMatchObject({ collected: 1_000_000, remaining: 0, status: 'ACHIEVED' });

    // Tarik → kembali aktif
    const w = (await u.call('POST', `/savings/${g.id}/entries`, { kind: 'WITHDRAW', amount: 100_000, accountId: u.cash.id })).json().goal;
    expect(w).toMatchObject({ collected: 900_000, status: 'ACTIVE' });

    const detail = (await u.call('GET', `/savings/${g.id}`)).json();
    expect(detail.entries).toHaveLength(3);
    expect(detail.savingsAccountBalance).toBe(900_000);
  });

  it('mengubah/menghapus transfer terkait dari menu transaksi tetap menjaga saldo target', async () => {
    const u = await registerUser(app);
    await income(u, 2_000_000);
    const g = (await u.call('POST', '/savings', { name: 'Laptop', targetAmount: 3_000_000 })).json().goal;
    await u.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 500_000, accountId: u.cash.id });
    await u.call('POST', `/savings/${g.id}/entries`, { kind: 'WITHDRAW', amount: 400_000, accountId: u.cash.id });
    const entries = (await u.call('GET', `/savings/${g.id}`)).json().entries as { kind: string; transactionId: string }[];
    const depTx = entries.find((e) => e.kind === 'DEPOSIT')!.transactionId;
    const tx = (await u.call('GET', `/transactions/${depTx}`)).json().transaction;
    const body = { type: 'TRANSFER', name: tx.name, amount: tx.amount, date: tx.date, time: tx.time, accountId: tx.account.id, toAccountId: tx.toAccount.id, tags: [] };

    // Menurunkan setoran di bawah penarikan → ditolak
    const bad = await u.call('PUT', `/transactions/${depTx}`, { ...body, amount: 300_000 });
    expect(bad.statusCode).toBe(400);
    // Menghapus setoran → ditolak (penarikan sesudahnya membuat saldo negatif)
    expect((await u.call('DELETE', `/transactions/${depTx}`)).statusCode).toBe(400);
    // Status tertunda tidak diizinkan untuk transaksi tabungan
    expect((await u.call('PUT', `/transactions/${depTx}`, { ...body, status: 'PENDING' })).statusCode).toBe(400);
    // Menaikkan nominal → saldo target ikut
    expect((await u.call('PUT', `/transactions/${depTx}`, { ...body, amount: 800_000 })).statusCode).toBe(200);
    expect((await u.call('GET', `/savings/${g.id}`)).json().goal.collected).toBe(400_000);

    // Batalkan penarikan lewat menu tabungan → transfernya ikut hilang
    const wd = (await u.call('GET', `/savings/${g.id}`)).json().entries.find((e: { kind: string }) => e.kind === 'WITHDRAW');
    expect((await u.call('DELETE', `/savings/${g.id}/entries/${wd.id}`)).statusCode).toBe(204);
    expect((await u.call('GET', `/transactions/${wd.transactionId}`)).statusCode).toBe(404);
    expect((await u.call('GET', `/savings/${g.id}`)).json().goal.collected).toBe(800_000);

    // Hapus target: transfer tetap ada sebagai transfer biasa
    expect((await u.call('DELETE', `/savings/${g.id}`)).statusCode).toBe(204);
    expect((await u.call('GET', `/transactions/${depTx}`)).json().transaction.savings).toBeNull();
  });

  it('validasi & idempotensi setoran; akun harus bertipe tabungan', async () => {
    const u = await registerUser(app);
    await income(u, 1_000_000);
    expect((await u.call('POST', '/savings', { name: '', targetAmount: 0 })).statusCode).toBe(400);
    expect((await u.call('POST', '/savings', { name: 'Motor', targetAmount: 1_000, savingsAccountId: u.cash.id })).json().error.message).toContain('Tabungan');
    const g = (await u.call('POST', '/savings', { name: 'Motor', targetAmount: 10_000_000 })).json().goal;
    const clientRequestId = '7f8c0b8e-4d3b-4c69-8b1e-0a0c0e7c4a11';
    const a = await u.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 100_000, accountId: u.cash.id, clientRequestId });
    const b = await u.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 100_000, accountId: u.cash.id, clientRequestId });
    expect(a.statusCode).toBe(201);
    expect(b.statusCode).toBe(200);
    expect(b.json().goal.collected).toBe(100_000);
    // Setor dari akun tabungan itu sendiri ditolak
    expect((await u.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 1, accountId: g.savingsAccount.id })).statusCode).toBe(400);
  });
});

describe('Utang & piutang', () => {
  it('utang cicilan: jadwal otomatis, bayar cicilan = pengeluaran Keuangan › Pembayaran utang, sisa & status', async () => {
    const u = await registerUser(app);
    await income(u, 5_000_000);
    const r = await u.call('POST', '/debts', {
      kind: 'PAYABLE',
      counterparty: 'Koperasi',
      principal: 1_000_000,
      startDate: today,
      isInstallment: true,
      installmentCount: 3,
      accountId: u.cash.id,
      recordCashflow: true,
    });
    expect(r.statusCode).toBe(201);
    const { debt, payments } = r.json();
    expect(payments.map((p: { amount: number }) => p.amount)).toEqual([333_333, 333_333, 333_334]);
    expect(payments[0].dueDate).toBe(addMonths(today, 1));
    expect(debt).toMatchObject({ remaining: 1_000_000, status: 'ACTIVE', dueDate: addMonths(today, 3) });
    // Uang pinjaman diterima dicatat sebagai pemasukan
    expect(await balanceOf(u, u.cash.id)).toBe(6_000_000);

    const pay = await u.call('POST', `/debts/${debt.id}/payments`, { paymentId: payments[0].id, accountId: u.cash.id });
    expect(pay.statusCode).toBe(201);
    expect(pay.json().debt).toMatchObject({ paid: 333_333, remaining: 666_667, installmentsPaid: 1 });
    expect(await balanceOf(u, u.cash.id)).toBe(6_000_000 - 333_333);
    // Bayar cicilan yang sama dua kali ditolak
    expect((await u.call('POST', `/debts/${debt.id}/payments`, { paymentId: payments[0].id, accountId: u.cash.id })).statusCode).toBe(400);

    const txId = pay.json().payments[0].transactionId;
    const tx = (await u.call('GET', `/transactions/${txId}`)).json().transaction;
    expect(tx).toMatchObject({ type: 'EXPENSE', category: { name: 'Keuangan' }, subcategory: { name: 'Pembayaran utang' } });
    // Nominal pembayaran tidak boleh diubah dari menu transaksi
    const body = { type: 'EXPENSE', name: tx.name, amount: 1, date: tx.date, time: tx.time, accountId: tx.account.id, categoryId: tx.category.id, tags: [] };
    expect((await u.call('PUT', `/transactions/${txId}`, body)).statusCode).toBe(400);

    // Hapus transaksinya → cicilan kembali terjadwal
    expect((await u.call('DELETE', `/transactions/${txId}`)).statusCode).toBe(204);
    const after = (await u.call('GET', `/debts/${debt.id}`)).json();
    expect(after.debt).toMatchObject({ paid: 0, remaining: 1_000_000 });
    expect(after.payments[0]).toMatchObject({ status: 'SCHEDULED', transactionId: null });

    // Lunasi semua
    for (const p of after.payments) await u.call('POST', `/debts/${debt.id}/payments`, { paymentId: p.id, accountId: u.cash.id });
    const done = (await u.call('GET', `/debts/${debt.id}`)).json().debt;
    expect(done).toMatchObject({ remaining: 0, status: 'PAID' });
    expect((await u.call('POST', `/debts/${debt.id}/payments`, { amount: 1, accountId: u.cash.id })).statusCode).toBe(400);
  });

  it('piutang tanpa cicilan: pembayaran sebagian, tidak boleh melebihi sisa, batal bayar, jatuh tempo lewat = terlambat', async () => {
    const u = await registerUser(app);
    const r = await u.call('POST', '/debts', {
      kind: 'RECEIVABLE',
      counterparty: 'Budi',
      principal: 500_000,
      startDate: addDays(today, -30),
      dueDate: addDays(today, -1),
    });
    const debt = r.json().debt;
    expect(debt.status).toBe('OVERDUE');

    const over = await u.call('POST', `/debts/${debt.id}/payments`, { amount: 600_000, accountId: u.cash.id });
    expect(over.statusCode).toBe(400);
    expect(over.json().error.message).toContain('Rp500.000');

    const part = await u.call('POST', `/debts/${debt.id}/payments`, { amount: 200_000, accountId: u.cash.id });
    expect(part.json().debt).toMatchObject({ paid: 200_000, remaining: 300_000, status: 'OVERDUE' });
    const tx = (await u.call('GET', `/transactions/${part.json().payments[0].transactionId}`)).json().transaction;
    expect(tx).toMatchObject({ type: 'INCOME', amount: 200_000, category: { name: 'Pendapatan lainnya' } });

    // Batal bayar → pembayaran & transaksinya hilang
    const undo = await u.call('DELETE', `/debts/${debt.id}/payments/${part.json().payments[0].id}`);
    expect(undo.json().payments).toHaveLength(0);
    expect((await u.call('GET', `/transactions/${tx.id}`)).statusCode).toBe(404);

    const full = await u.call('POST', `/debts/${debt.id}/payments`, { amount: 500_000, accountId: u.cash.id });
    expect(full.json().debt.status).toBe('PAID');

    const sum = (await u.call('GET', '/debts')).json().summary;
    expect(sum).toMatchObject({ receivableRemaining: 0, overdueCount: 0 });
  });

  it('validasi & isolasi antar pengguna', async () => {
    const a = await registerUser(app);
    const b = await registerUser(app);
    expect((await a.call('POST', '/debts', { kind: 'PAYABLE', counterparty: '', principal: 0, startDate: today })).statusCode).toBe(400);
    expect(
      (await a.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'X', principal: 100, startDate: today, isInstallment: true })).json().error,
    ).toBeTruthy();
    const d = (await a.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Bank', principal: 100_000, startDate: today })).json().debt;
    const g = (await a.call('POST', '/savings', { name: 'Rahasia', targetAmount: 100_000 })).json().goal;

    expect((await b.call('GET', `/debts/${d.id}`)).statusCode).toBe(404);
    expect((await b.call('POST', `/debts/${d.id}/payments`, { amount: 1, accountId: b.cash.id })).statusCode).toBe(404);
    expect((await b.call('DELETE', `/debts/${d.id}`)).statusCode).toBe(404);
    expect((await b.call('GET', `/savings/${g.id}`)).statusCode).toBe(404);
    expect((await b.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 1, accountId: b.cash.id })).statusCode).toBe(404);
    // Akun milik pengguna lain tidak bisa dipakai
    expect((await a.call('POST', `/debts/${d.id}/payments`, { amount: 1, accountId: b.cash.id })).statusCode).toBe(400);
    expect((await b.call('GET', '/debts')).json().items).toHaveLength(0);
    expect((await b.call('GET', '/savings')).json().items).toHaveLength(0);
  });
});
