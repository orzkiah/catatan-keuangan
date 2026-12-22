// "Bulan ini" dengan tanggal gajian selain 1: Beranda, Laporan, dan Kategori harus memakai periode gajian yang sama.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
  vi.setSystemTime('2026-12-22T03:00:00Z');
});
afterEach(() => {
  vi.useRealTimers();
});

async function setup(paydayDay: number) {
  const u = await registerUser(app);
  await u.call('PATCH', '/me', { paydayDay });
  const add = async (type: 'INCOME' | 'EXPENSE', amount: number, date: string) => {
    const categoryId = u.category(type === 'INCOME' ? 'Gaji' : 'Kebutuhan Pokok').id;
    const r = await u.call('POST', '/transactions', { type, name: 'Uji', amount, date, time: '10:00', accountId: u.cash.id, categoryId, tags: [] });
    expect(r.statusCode, r.body).toBe(201);
  };
  return { u, add };
}

describe('Beranda', () => {
  it('grafik 6 bulan: tiap batang satu periode gajian, terakhir periode berjalan', async () => {
    const { u, add } = await setup(5);
    await add('EXPENSE', 50_000, '2026-07-20');
    await add('EXPENSE', 70_000, '2026-12-04'); // hari terakhir periode 5 Nov
    await add('EXPENSE', 100_000, '2026-12-05'); // hari pertama periode 5 Des
    const d = (await u.call('GET', '/dashboard?from=2026-12-05&to=2027-01-04')).json();
    expect(d.charts.monthly.map((m: { from: string; expense: number }) => [m.from, m.expense])).toEqual([
      ['2026-07-05', 50_000],
      ['2026-08-05', 0],
      ['2026-09-05', 0],
      ['2026-10-05', 0],
      ['2026-11-05', 70_000],
      ['2026-12-05', 100_000],
    ]);
  });

  it('grafik 6 bulan tidak menggambar periode yang belum mulai', async () => {
    const { u } = await setup(25);
    // "Tahun ini" berakhir 31 Des, tetapi periode 25 Des belum dimulai pada 22 Des.
    const d = (await u.call('GET', '/dashboard?from=2026-01-01&to=2026-12-31')).json();
    expect(d.charts.monthly.at(-1).month).toBe('2026-11');
  });

  it('dibandingkan dengan periode gajian sebelumnya secara utuh, termasuk hari gajiannya', async () => {
    const { u, add } = await setup(5);
    await add('INCOME', 4_000_000, '2026-01-05');
    await add('INCOME', 5_000_000, '2026-02-05');
    const d = (await u.call('GET', '/dashboard?from=2026-02-05&to=2026-03-04')).json();
    expect(d.previousPeriod).toEqual({ from: '2026-01-05', to: '2026-02-04' });
    expect(d.comparison.income).toEqual({ previous: 4_000_000, changePct: 25 });
  });

  it('perkiraan akhir periode muncul untuk periode gajian yang berjalan', async () => {
    const { u, add } = await setup(5);
    await add('EXPENSE', 360_000, '2026-12-10');
    const d = (await u.call('GET', '/dashboard?from=2026-12-05&to=2027-01-04')).json();
    // 360.000 selama 18 hari (5–22 Des) = 20.000 per hari, kali 31 hari.
    expect(d.insights).toContainEqual({ kind: 'projection', projected: 620_000, income: 0 });
  });
});

describe('Laporan', () => {
  it('satu periode gajian dibandingkan dengan periode gajian sebelumnya, tidak dipecah dua bulan', async () => {
    const { u, add } = await setup(5);
    await add('INCOME', 4_000_000, '2026-01-05');
    await add('INCOME', 5_000_000, '2026-02-05');
    const r = (await u.call('GET', '/reports/summary?from=2026-02-05&to=2026-03-04')).json().report;
    expect(r.table.rows[0]).toEqual({ item: 'Pemasukan', now: 5_000_000, prev: 4_000_000, change: 25 });
  });

  it('beberapa periode gajian dirinci per periode, bukan per bulan kalender', async () => {
    const { u, add } = await setup(5);
    await add('EXPENSE', 10_000, '2026-11-04'); // hari terakhir periode 5 Okt
    await add('EXPENSE', 20_000, '2026-11-05'); // hari pertama periode 5 Nov
    await add('EXPENSE', 40_000, '2026-12-05');
    const range = 'from=2026-10-05&to=2027-01-04';
    const summary = (await u.call('GET', `/reports/summary?${range}`)).json().report;
    expect(summary.table.rows.map((r: { month: string; expense: number }) => [r.month, r.expense])).toEqual([
      ['5 Okt – 4 Nov', 10_000],
      ['5 Nov – 4 Des', 20_000],
      ['5 Des – 4 Jan', 40_000],
    ]);
    const expense = (await u.call('GET', `/reports/expense?${range}`)).json().report;
    expect(expense.chart.points).toEqual([
      { label: '5 Okt', values: [10_000] },
      { label: '5 Nov', values: [20_000] },
      { label: '5 Des', values: [40_000] },
    ]);
  });
});

describe('Kategori', () => {
  it('pemakaian "bulan ini" mengikuti periode gajian', async () => {
    const { u, add } = await setup(5);
    await add('EXPENSE', 70_000, '2026-12-02');
    await add('EXPENSE', 100_000, '2026-12-10');
    const r = (await u.call('GET', '/categories')).json();
    expect(r.period).toEqual({ from: '2026-12-05', to: '2027-01-04' });
    expect(r.items.find((c: { name: string }) => c.name === 'Kebutuhan Pokok').total).toBe(100_000);
  });
});
