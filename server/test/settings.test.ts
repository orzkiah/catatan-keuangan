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
const as = (token: string) => (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload !== undefined ? { payload: payload as object } : {}) });

async function seed(u: U) {
  const bank = (await u.call('POST', '/accounts', { name: 'Bank BCA', type: 'BANK', openingBalance: 2_000_000 })).json().account;
  await u.call('POST', '/transactions', { type: 'INCOME', name: 'Gaji', amount: 7_000_000, date: today, time: '08:00', accountId: u.cash.id, categoryId: u.category('Gaji').id, tags: ['kantor'] });
  const food = u.category('Makanan dan Minuman');
  await u.call('POST', '/transactions', { type: 'EXPENSE', name: 'Makan', amount: 85_000, date: today, time: '12:00', accountId: u.cash.id, categoryId: food.id, subcategoryId: food.subcategories[0]!.id, tags: ['kantor'] });
  await u.call('POST', '/transactions', { type: 'TRANSFER', name: 'Ke bank', amount: 1_000_000, date: today, time: '13:00', accountId: u.cash.id, toAccountId: bank.id, tags: [] });
  await u.call('PUT', `/budgets/${today.slice(0, 7)}`, { totalLimit: 3_000_000, categories: [{ categoryId: food.id, limit: 1_000_000 }] });
  const goal = (await u.call('POST', '/savings', { name: 'Dana darurat', targetAmount: 5_000_000, deadline: addMonths(today, 6) })).json().goal;
  await u.call('POST', `/savings/${goal.id}/entries`, { kind: 'DEPOSIT', amount: 500_000, accountId: u.cash.id });
  await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Koperasi', principal: 600_000, startDate: today, isInstallment: true, installmentCount: 3, accountId: u.cash.id, recordCashflow: false });
  await u.call('POST', '/recurring', { name: 'Internet', type: 'EXPENSE', amount: 300_000, accountId: u.cash.id, categoryId: u.category('Tagihan dan Utilitas').id, frequency: 'MONTHLY', startDate: addDays(today, 3), mode: 'REMINDER', kind: 'BILL' });
  await u.call('POST', '/notes', { title: 'Rencana', content: 'beli laptop', kind: 'PLAN', tags: ['kantor'] });
}

const snapshot = async (u: U) => {
  const acc = (await u.call('GET', '/accounts')).json();
  const tx = (await u.call('GET', '/transactions?pageSize=500')).json();
  return {
    total: acc.totalBalance,
    accounts: acc.items.map((a: { name: string; balance: number }) => `${a.name}:${a.balance}`).sort(),
    tx: tx.items.map((t: { name: string; amount: number; tags: string[]; subcategory: { name: string } | null }) => `${t.name}:${t.amount}:${t.tags.join('|')}:${t.subcategory?.name ?? ''}`).sort(),
    savings: (await u.call('GET', '/savings')).json().items.map((g: { name: string; collected: number }) => `${g.name}:${g.collected}`),
    debts: (await u.call('GET', '/debts')).json().items.map((d: { counterparty: string; remaining: number }) => `${d.counterparty}:${d.remaining}`),
    recurring: (await u.call('GET', '/recurring')).json().items.length,
    notes: (await u.call('GET', '/notes')).json().items.map((n: { title: string; tags: string[] }) => `${n.title}:${n.tags}`),
    budget: (await u.call('GET', `/budgets/${today.slice(0, 7)}`)).json().budget?.limit ?? null,
  };
};

describe('Sesi & keamanan', () => {
  it('daftar perangkat, cabut sesi berlaku seketika, ganti password mengeluarkan perangkat lain', async () => {
    const u = await registerUser(app);
    const login2 = await app.inject({ method: 'POST', url: '/auth/login', headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile' }, payload: { email: u.email, password: 'rahasia123' } });
    const other = as(login2.json().accessToken);

    const list = (await u.call('GET', '/me/sessions')).json().items;
    expect(list).toHaveLength(2);
    expect(list.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
    expect(list.map((s: { device: string }) => s.device)).toContain('Chrome · Android');

    const otherId = list.find((s: { current: boolean }) => !s.current).id;
    expect((await other('GET', '/me')).statusCode).toBe(200);
    expect((await u.call('DELETE', `/me/sessions/${otherId}`)).statusCode).toBe(204);
    expect((await other('GET', '/me')).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: login2.json().refreshToken } })).statusCode).toBe(401);

    // Sesi milik orang lain tidak bisa dicabut
    const stranger = await registerUser(app);
    const mine = (await u.call('GET', '/me/sessions')).json().items[0].id;
    expect((await stranger.call('DELETE', `/me/sessions/${mine}`)).statusCode).toBe(404);

    // Ganti password: perangkat lain keluar, perangkat ini tetap masuk
    const login3 = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: u.email, password: 'rahasia123' } });
    expect((await u.call('POST', '/me/password', { currentPassword: 'rahasia123', newPassword: 'rahasiaBaru99' })).statusCode).toBe(200);
    expect((await as(login3.json().accessToken)('GET', '/me')).statusCode).toBe(401);
    expect((await u.call('GET', '/me')).statusCode).toBe(200);
    expect((await u.call('GET', '/me/sessions')).json().items).toHaveLength(1);
  });

  it('mata uang, format tanggal, tema tersimpan di profil', async () => {
    const u = await registerUser(app);
    const r = await u.call('PATCH', '/me', { currency: 'usd', dateFormat: 'YYYY-MM-DD', theme: 'DARK' });
    expect(r.json().user).toMatchObject({ currency: 'USD', dateFormat: 'YYYY-MM-DD', theme: 'DARK' });
    expect((await u.call('PATCH', '/me', { dateFormat: 'MM/DD/YY' })).statusCode).toBe(400);
  });
});

describe('Backup, restore, export', () => {
  it('backup lalu restore ke akun lain menghasilkan data & saldo yang sama', async () => {
    const a = await registerUser(app);
    await seed(a);
    const before = await snapshot(a);
    const dl = await a.call('GET', '/me/backup');
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-disposition']).toContain('rupialog-backup-');
    const backup = dl.json();
    expect(backup).toMatchObject({ format: 'rupialog-backup', version: 1 });
    expect(JSON.stringify(backup)).not.toContain(a.user.id);

    const b = await registerUser(app);
    await b.call('POST', '/transactions', { type: 'EXPENSE', name: 'Data lama', amount: 1_000, date: today, time: '09:00', accountId: b.cash.id, categoryId: b.category('Lainnya').id, tags: [] });
    expect((await b.call('POST', '/me/restore', { password: 'salah', backup })).statusCode).toBe(400);
    const res = await b.call('POST', '/me/restore', { password: 'rahasia123', backup });
    expect(res.statusCode).toBe(200);
    expect(res.json().restored).toMatchObject({ transactions: before.tx.length, notes: 1 });
    const after = await snapshot(b);
    expect(after).toEqual(before);

    // Akun asal tidak tersentuh, dan restore ulang tidak menggandakan data
    expect(await snapshot(a)).toEqual(before);
    await b.call('POST', '/me/restore', { password: 'rahasia123', backup });
    expect(await snapshot(b)).toEqual(before);

    // Backup dari sebelum ganti nama (format 'monex-backup') tetap bisa dipulihkan
    const legacy = await b.call('POST', '/me/restore', { password: 'rahasia123', backup: { ...backup, format: 'monex-backup' } });
    expect(legacy.statusCode).toBe(200);
    expect(await snapshot(b)).toEqual(before);
  });

  it('berkas rusak / referensi asing ditolak dan data lama tetap utuh', async () => {
    const a = await registerUser(app);
    await seed(a);
    const before = await snapshot(a);
    const backup = (await a.call('GET', '/me/backup')).json();

    expect((await a.call('POST', '/me/restore', { password: 'rahasia123', backup: { hello: 1 } })).json().error.message).toBe('Berkas ini bukan backup Rupialog.');
    const foreign = structuredClone(backup);
    foreign.data.transactions[0].accountId = '11111111-1111-4111-8111-111111111111';
    const r1 = await a.call('POST', '/me/restore', { password: 'rahasia123', backup: foreign });
    expect(r1.statusCode).toBe(400);
    const badEnum = structuredClone(backup);
    badEnum.data.transactions[0].type = 'HACK';
    const r2 = await a.call('POST', '/me/restore', { password: 'rahasia123', backup: badEnum });
    expect(r2.statusCode).toBe(400);
    expect(r2.json().error.message).toContain('Data Anda tidak berubah');
    expect(await snapshot(a)).toEqual(before);
  });

  it('export seluruh data menjadi Excel', async () => {
    const a = await registerUser(app);
    await seed(a);
    const r = await a.call('GET', '/me/export');
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('spreadsheetml');
    expect(r.rawPayload.subarray(0, 2).toString()).toBe('PK');
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.rawPayload as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Akun', 'Kategori', 'Transaksi', 'Anggaran', 'Tabungan', 'Utang & Piutang', 'Transaksi berulang', 'Catatan']);
  });

  it('hapus akun: butuh password, seluruh data terhapus, token tidak berlaku', async () => {
    const a = await registerUser(app);
    const keep = await registerUser(app);
    await seed(a);
    expect((await a.call('DELETE', '/me', { password: 'salah' })).statusCode).toBe(400);
    expect((await a.call('DELETE', '/me', { password: 'rahasia123' })).statusCode).toBe(204);
    expect(await prisma.user.count({ where: { id: a.user.id } })).toBe(0);
    expect(await prisma.transaction.count({ where: { userId: a.user.id } })).toBe(0);
    expect((await a.call('GET', '/me')).statusCode).toBe(401);
    expect((await keep.call('GET', '/me')).statusCode).toBe(200);
  });
});
