import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, todayJakarta } from '../../shared/dates.ts';
import { prisma } from '../src/db.ts';
import { upcomingSchedule } from '../src/services/reminders.ts';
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

const today = todayJakarta();
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
function upload(token: string, content: Buffer) {
  const boundary = '----avatartest';
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="foto.png"\r\nContent-Type: image/png\r\n\r\n`),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return app.inject({ method: 'POST', url: '/me/avatar', payload, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
}

describe('Foto profil', () => {
  it('unggah, tampil lewat tautan bertanda tangan, lalu hapus', async () => {
    const u = await registerUser(app);
    expect((await u.call('GET', '/me')).json().user.avatarUrl).toBeNull();
    const res = await upload(u.token, PNG);
    expect(res.statusCode).toBe(200);
    const url: string = res.json().avatarUrl;
    expect((await u.call('GET', '/me')).json().user.avatarUrl).toBe(url);
    const img = await app.inject({ method: 'GET', url });
    expect(img.statusCode).toBe(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(img.rawPayload.equals(PNG)).toBe(true);
    // tanda tangan palsu ditolak
    expect((await app.inject({ method: 'GET', url: url.replace(/sig=.*/, 'sig=palsupalsupalsu') })).statusCode).toBe(404);
    // bukan gambar ditolak
    expect((await upload(u.token, Buffer.from('%PDF-1.4 bukan foto'))).statusCode).toBe(400);
    expect((await u.call('DELETE', '/me/avatar')).statusCode).toBe(204);
    expect((await u.call('GET', '/me')).json().user.avatarUrl).toBeNull();
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404);
  });
});

describe('Reset data', () => {
  it('menghapus semua data lalu kembali ke isi awal; profil tetap', async () => {
    const u = await registerUser(app);
    await u.call('POST', '/accounts', { name: 'BCA', type: 'BANK', initialBalance: 500_000 });
    await u.call('POST', '/transactions', { type: 'EXPENSE', name: 'Kopi', amount: 20_000, date: today, time: '08:00', accountId: u.cash.id, categoryId: u.category('Makanan dan Minuman').id });
    expect((await u.call('POST', '/me/reset', { password: 'salah' })).statusCode).not.toBe(200);
    expect((await u.call('POST', '/me/reset', { password: 'rahasia123' })).statusCode).toBe(200);
    const accounts = (await u.call('GET', '/accounts')).json().items;
    expect(accounts.map((a: { name: string }) => a.name)).toEqual(['Uang Tunai']);
    expect((await u.call('GET', '/transactions')).json().total).toBe(0);
    const cats = (await u.call('GET', '/categories')).json().items;
    expect(cats.length).toBe(21);
    expect((await u.call('GET', '/me')).json().user.email).toBe(u.email);
  });
});

describe('Jadwal notifikasi HP', () => {
  it('berisi cicilan yang akan jatuh tempo dan pengingat harian', async () => {
    const u = await registerUser(app);
    const start = addDays(today, -20);
    const r = await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Koperasi', principal: 300_000, startDate: start, isInstallment: true, installmentCount: 3, firstDueDate: addDays(today, 10) });
    expect(r.statusCode).toBe(201);
    const items = await upcomingSchedule(u.user.id, { today, now: '00:00' });
    expect(items.some((n) => n.id.startsWith('inst:') && n.title.includes('Koperasi'))).toBe(true);
    expect(items.filter((n) => n.id.startsWith('daily:'))).toHaveLength(7);
    expect(items.every((n, i) => i === 0 || items[i - 1]!.at <= n.at)).toBe(true);
    const api = await u.call('GET', '/notifications/schedule');
    expect(api.statusCode).toBe(200);
    await prisma.user.update({ where: { id: u.user.id }, data: { notificationPrefs: { dailyReminder: false, installments: false, monthlySummary: false } } });
    expect(await upcomingSchedule(u.user.id, { today, now: '00:00' })).toEqual([]);
  });
});
