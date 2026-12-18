import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays } from '../../shared/dates.ts';
import { periodInsights } from '../src/services/insights.ts';
import { createTestApp, registerUser, resetDb, type App } from './helpers.ts';

let app: App;
beforeAll(async () => {
  app = await createTestApp();
});
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  await resetDb();
});

describe('Ringkasan otomatis', () => {
  it('membandingkan kategori dengan periode sebelumnya yang sama panjang', async () => {
    const u = await registerUser(app);
    // Periode 10 hari yang sudah lewat, dan 10 hari sebelumnya sebagai pembanding.
    const from = '2026-03-11';
    const to = '2026-03-20';
    const tx = (name: string, amount: number, date: string, cat: string) =>
      u.call('POST', '/transactions', { type: 'EXPENSE', name, amount, date, time: '10:00', accountId: u.cash.id, categoryId: u.category(cat).id, tags: [] });
    await tx('Makan', 200_000, addDays(from, -5), 'Makanan dan Minuman');
    await tx('Makan', 500_000, addDays(from, 2), 'Makanan dan Minuman');
    await tx('Bensin', 300_000, addDays(from, -3), 'Transportasi');
    await tx('Bensin', 100_000, addDays(from, 3), 'Transportasi');

    const items = await periodInsights(u.user.id, from, to, '2026-12-18');
    expect(items).toContainEqual({ kind: 'category_up', category: 'Makanan dan Minuman', current: 500_000, previous: 200_000, pct: 150 });
    expect(items).toContainEqual({ kind: 'category_down', category: 'Transportasi', current: 100_000, previous: 300_000, pct: -67 });
    expect(items).toContainEqual({ kind: 'expense_total', current: 600_000, previous: 500_000, pct: 20 });
    expect(items.some((i) => i.kind === 'projection')).toBe(false);
  });
});
