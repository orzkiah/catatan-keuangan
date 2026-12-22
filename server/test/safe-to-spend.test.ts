import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, todayJakarta } from '../../shared/dates.ts';
import { computeSafeToSpend, safeToSpend } from '../src/services/safeToSpend.ts';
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

describe('Aman dibelanjakan', () => {
  it('rumus: saldo awal hari dikurangi tagihan, dibagi hari sampai gajian', () => {
    const r = computeSafeToSpend({ today: '2026-12-21', balance: 900_000, spentToday: 100_000, bills: 500_000, payday: '2026-12-25', basis: 'SALARY' });
    expect(r).toMatchObject({ days: 4, daily: 125_000, amount: 25_000 });
    // Tagihan melebihi saldo: jatah nol, bukan minus.
    expect(computeSafeToSpend({ today: '2026-12-21', balance: 100_000, spentToday: 0, bills: 500_000, payday: '2026-12-22', basis: 'SALARY' }).daily).toBe(0);
  });

  it('memakai jadwal gaji dan tagihan pengingat yang belum dibayar', async () => {
    const u = await registerUser(app);
    const today = todayJakarta();
    const payday = addDays(today, 5);
    const post = (path: string, body: object) => u.call('POST', path, body).then((r) => expect(r.statusCode, r.body).toBeLessThan(300));
    await post('/transactions', { type: 'INCOME', name: 'Saldo', amount: 2_000_000, date: today, time: '08:00', accountId: u.cash.id, categoryId: u.category('Gaji').id, tags: [] });
    await post('/transactions', { type: 'EXPENSE', name: 'Kopi', amount: 50_000, date: today, time: '09:00', accountId: u.cash.id, categoryId: u.category('Makanan dan Minuman').id, tags: [] });
    await post('/recurring', { name: 'Gaji', type: 'INCOME', amount: 5_000_000, accountId: u.cash.id, categoryId: u.category('Gaji').id, frequency: 'MONTHLY', startDate: payday, kind: 'SALARY' });
    await post('/recurring', { name: 'Listrik', type: 'EXPENSE', amount: 450_000, accountId: u.cash.id, categoryId: u.category('Tagihan dan Utilitas').id, frequency: 'MONTHLY', startDate: addDays(today, 2), mode: 'REMINDER', kind: 'BILL' });

    const d = (await u.call('GET', '/dashboard')).json();
    // (1.950.000 + 50.000 − 450.000) / 5 hari = 310.000; sudah terpakai 50.000.
    expect(d.safeToSpend).toMatchObject({ payday, days: 5, bills: 450_000, daily: 310_000, spentToday: 50_000, amount: 260_000, basis: 'SALARY' });
  });
});

describe('Aman dibelanjakan tanpa jadwal gaji', () => {
  it('memakai tanggal gajian di Pengaturan; bila belum diatur, sampai akhir bulan', async () => {
    const u = await registerUser(app);
    expect(await safeToSpend(u.user.id, '2026-12-22', 5)).toMatchObject({ payday: '2027-01-05', days: 14, basis: 'SALARY' });
    expect(await safeToSpend(u.user.id, '2026-12-22', 1)).toMatchObject({ payday: '2027-01-01', days: 10, basis: 'MONTH_END' });
  });
});

describe('Periode gajian, paylater, arisan', () => {
  it('periode gajian dimulai di tanggal gajian', async () => {
    const { cycleStart, cycleEnd } = await import('../../shared/periods.ts');
    expect(cycleStart('2026-12-21', 25)).toBe('2026-11-25');
    expect(cycleEnd('2026-12-21', 25)).toBe('2026-12-24');
    expect(cycleStart('2026-12-25', 25)).toBe('2026-12-25');
    expect(cycleStart('2026-12-21', 1)).toBe('2026-12-01');
    const u = await registerUser(app);
    const r = await u.call('PATCH', '/me', { paydayDay: 25 });
    expect(r.json().user.paydayDay).toBe(25);
  });

  it('paylater: cicilan tetap termasuk bunga', async () => {
    const u = await registerUser(app);
    const today = todayJakarta();
    const r = await u.call('POST', '/debts', {
      kind: 'PAYABLE', counterparty: 'Shopee PayLater', principal: 1_200_000, startDate: today,
      isInstallment: true, installmentCount: 3, installmentAmount: 450_000, provider: 'shopee-paylater',
    });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().debt).toMatchObject({ total: 1_350_000, interest: 150_000, remaining: 1_350_000, provider: 'shopee-paylater' });
    const bad = await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'X', principal: 1_200_000, startDate: today, isInstallment: true, installmentCount: 3, installmentAmount: 100_000 });
    expect(bad.statusCode).toBe(400);
  });

  it('arisan: giliran wajib dalam jumlah anggota', async () => {
    const u = await registerUser(app);
    const base = { name: 'Arisan RT', type: 'EXPENSE', amount: 100_000, accountId: u.cash.id, categoryId: u.category('Sosial dan Ibadah').id, frequency: 'MONTHLY', startDate: todayJakarta(), mode: 'REMINDER', kind: 'ARISAN' };
    expect((await u.call('POST', '/recurring', { ...base, arisanMembers: 10, arisanTurn: 11 })).statusCode).toBe(400);
    const ok = await u.call('POST', '/recurring', { ...base, arisanMembers: 10, arisanTurn: 3 });
    expect(ok.statusCode, ok.body).toBeLessThan(300);
    const items = (await u.call('GET', '/recurring')).json().items;
    expect(items[0]).toMatchObject({ kind: 'ARISAN', arisanMembers: 10, arisanTurn: 3 });
  });
});
