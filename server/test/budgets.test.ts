import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addMonths, startOfMonth, todayJakarta } from '../../shared/dates.ts';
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
const month = today.slice(0, 7);
const prevMonth = addMonths(startOfMonth(today), -1).slice(0, 7);

async function setup() {
  const u = await registerUser(app);
  const food = u.category('Makanan dan Minuman');
  const transport = u.category('Transportasi');
  const spend = (amount: number, categoryId = food.id, extra: Record<string, unknown> = {}) =>
    u.call('POST', '/transactions', { type: 'EXPENSE', name: 'Belanja', amount, date: today, time: '10:00', accountId: u.cash.id, categoryId, tags: [], ...extra });
  return { u, food, transport, spend };
}

// Hanya notifikasi anggaran: pengingat harian (bawaan 20:00 WIB) ikut muncul bila uji berjalan malam hari.
const notes = async (u: Awaited<ReturnType<typeof registerUser>>) => {
  const all = (await u.call('GET', '/notifications')).json() as { items: { id: string; type: string; title: string; body: string; read: boolean }[]; unreadCount: number };
  const items = all.items.filter((n) => n.type.startsWith('BUDGET_'));
  return { ...all, items, unreadCount: items.filter((n) => !n.read).length };
};

describe('Anggaran', () => {
  it('menyimpan anggaran total + per kategori dan menghitung realisasi, sisa, dan jatah harian', async () => {
    const { u, food, transport, spend } = await setup();
    await spend(300_000);
    await spend(50_000, transport.id);
    await spend(999_999, food.id, { status: 'PENDING' }); // tertunda tidak dihitung
    await u.call('POST', '/transactions', { type: 'TRANSFER', name: 'Pindah', amount: 500_000, date: today, time: '10:00', accountId: u.cash.id, toAccountId: (await u.call('POST', '/accounts', { name: 'BCA', type: 'BANK', initialBalance: 0 })).json().account.id, tags: [] });

    const r = await u.call('PUT', `/budgets/${month}`, {
      totalLimit: 2_000_000,
      maxSpending: 2_500_000,
      savingTarget: 1_000_000,
      categories: [
        { categoryId: food.id, limit: 1_000_000 },
        { categoryId: transport.id, limit: 400_000 },
      ],
    });
    expect(r.statusCode).toBe(200);
    const b = r.json().budget;
    expect(b).toMatchObject({ limit: 2_000_000, spent: 350_000, remaining: 1_650_000, percentage: 17.5, allocated: 1_400_000, maxSpending: 2_500_000, savingTarget: 1_000_000 });
    expect(b.daysLeft).toBeGreaterThan(0);
    expect(b.dailyAllowance).toBe(Math.floor(1_650_000 / b.daysLeft));
    expect(b.categories.find((c: { category: { id: string } }) => c.category.id === food.id)).toMatchObject({ spent: 300_000, percentage: 30 });

    // Dashboard memakai angka yang sama
    const d = (await u.call('GET', '/dashboard')).json();
    expect(d.budget).toMatchObject({ limit: 2_000_000, spent: 350_000, remaining: 1_650_000 });
  });

  it('validasi: batas kategori melebihi total, kategori pemasukan, nominal 0, format bulan', async () => {
    const { u, food } = await setup();
    const over = await u.call('PUT', `/budgets/${month}`, { totalLimit: 100_000, categories: [{ categoryId: food.id, limit: 200_000 }] });
    expect(over.statusCode).toBe(400);
    expect(over.json().error.message).toContain('melebihi anggaran total');
    expect((await u.call('PUT', `/budgets/${month}`, { totalLimit: 100_000, categories: [{ categoryId: u.category('Gaji').id, limit: 1 }] })).statusCode).toBe(400);
    expect((await u.call('PUT', `/budgets/${month}`, { totalLimit: 0 })).json().error.message).toBe('Anggaran total harus lebih dari 0.');
    expect((await u.call('PUT', `/budgets/${month}`, { totalLimit: 500_000, maxSpending: 100_000 })).statusCode).toBe(400);
    expect((await u.call('GET', '/budgets/2026-13')).statusCode).toBe(400);
    expect((await u.call('GET', `/budgets/${month}`)).json().budget).toBeNull();
  });

  it('mengedit anggaran mengganti baris kategori; menghapus anggaran', async () => {
    const { u, food, transport } = await setup();
    await u.call('PUT', `/budgets/${month}`, { totalLimit: 1_000_000, categories: [{ categoryId: food.id, limit: 500_000 }] });
    const r = await u.call('PUT', `/budgets/${month}`, { totalLimit: 1_200_000, categories: [{ categoryId: transport.id, limit: 300_000 }] });
    expect(r.json().budget.categories.map((c: { category: { name: string } }) => c.category.name)).toEqual(['Transportasi']);
    expect(await prisma.budgetCategory.count()).toBe(1);
    expect((await u.call('DELETE', `/budgets/${month}`)).statusCode).toBe(204);
    expect((await u.call('GET', `/budgets/${month}`)).json().budget).toBeNull();
    expect((await u.call('DELETE', `/budgets/${month}`)).statusCode).toBe(404);
  });

  it('menyalin anggaran bulan lalu', async () => {
    const { u, food } = await setup();
    expect((await u.call('POST', `/budgets/${month}/copy-previous`)).statusCode).toBe(404);
    await u.call('PUT', `/budgets/${prevMonth}`, { totalLimit: 3_000_000, savingTarget: 500_000, categories: [{ categoryId: food.id, limit: 1_500_000 }] });
    const r = await u.call('POST', `/budgets/${month}/copy-previous`);
    expect(r.statusCode).toBe(200);
    expect(r.json().budget).toMatchObject({ limit: 3_000_000, savingTarget: 500_000, allocated: 1_500_000 });
    const list = (await u.call('GET', '/budgets')).json();
    expect(list.items.map((i: { month: string }) => i.month)).toEqual([month, prevMonth]);
  });

  it('notifikasi ambang 50/75/90/100% muncul sekali per ambang, tanpa duplikat', async () => {
    const { u, food, spend } = await setup();
    await u.call('PUT', `/budgets/${month}`, { totalLimit: 1_000_000, categories: [{ categoryId: food.id, limit: 1_000_000 }] });
    expect((await notes(u)).items).toHaveLength(0);

    await spend(400_000); // 40% → belum
    expect((await notes(u)).items).toHaveLength(0);
    await spend(110_000); // 51% → 50% (total & kategori)
    let n = await notes(u);
    expect(n.items.map((i: { title: string }) => i.title).sort()).toEqual(['Anggaran Makanan dan Minuman sudah 50% dari anggaran', 'Anggaran bulanan sudah 50% dari anggaran']);
    await spend(10_000); // masih 52% → tidak ada notifikasi baru
    expect((await notes(u)).items).toHaveLength(2);

    await spend(400_000); // 92% → langsung ambang 90 (75 dilewati)
    n = await notes(u);
    expect(n.items).toHaveLength(4);
    expect(n.items.some((i: { title: string }) => i.title === 'Anggaran bulanan sudah 90% dari anggaran')).toBe(true);

    const big = (await spend(100_000)).json().transaction; // 102%
    n = await notes(u);
    expect(n.items.filter((i: { type: string }) => i.type === 'BUDGET_EXCEEDED')).toHaveLength(2);
    expect(n.unreadCount).toBe(6);

    // Edit transaksi berulang tidak membuat notifikasi ganda
    for (let i = 0; i < 3; i++)
      await u.call('PUT', `/transactions/${big.id}`, { type: 'EXPENSE', name: 'Belanja', amount: 100_000 + i, date: today, time: '10:00', accountId: u.cash.id, categoryId: food.id, tags: [] });
    expect((await notes(u)).items).toHaveLength(6);

    // Tandai dibaca
    await u.call('POST', '/notifications/read-all');
    expect((await notes(u)).unreadCount).toBe(0);
  });

  it('tidak mengirim notifikasi anggaran bila preferensi dimatikan; transfer tidak memicu ambang', async () => {
    const { u, spend } = await setup();
    await u.call('PUT', `/budgets/${month}`, { totalLimit: 100_000 });
    const bank = (await u.call('POST', '/accounts', { name: 'BCA', type: 'BANK', initialBalance: 0 })).json().account;
    await u.call('POST', '/transactions', { type: 'TRANSFER', name: 'Pindah', amount: 500_000, date: today, time: '10:00', accountId: u.cash.id, toAccountId: bank.id, tags: [] });
    expect((await notes(u)).items).toHaveLength(0);

    await u.call('PATCH', '/me', { notificationPrefs: { budget: false, bills: true, installments: true, goals: true, dailyReminder: false, dailyReminderTime: '20:00' } });
    await spend(150_000);
    expect((await notes(u)).items).toHaveLength(0);
  });

  it('pengguna lain tidak bisa melihat/mengubah anggaran & notifikasi', async () => {
    const { u, spend } = await setup();
    await u.call('PUT', `/budgets/${month}`, { totalLimit: 100_000 });
    await spend(90_000);
    const other = await registerUser(app, 'lain@monex.test');
    expect((await other.call('GET', `/budgets/${month}`)).json().budget).toBeNull();
    expect((await notes(other)).items).toHaveLength(0);
    const id = (await notes(u)).items[0]!.id;
    expect((await other.call('POST', `/notifications/${id}/read`)).statusCode).toBe(404);
    expect((await other.call('DELETE', `/notifications/${id}`)).statusCode).toBe(404);
  });
});
