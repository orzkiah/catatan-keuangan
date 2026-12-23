import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.ts';
import { testOutbox } from '../src/lib/mailer.ts';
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

const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });

describe('register', () => {
  it('membuat akun, akun Tunai, dan kategori bawaan sesuai spesifikasi', async () => {
    const u = await registerUser(app);
    expect(u.user.email).toBe(u.email);
    expect(u.user).not.toHaveProperty('passwordHash');
    const cats = (await u.call('GET', '/categories')).json().items;
    expect(cats.filter((c: { type: string }) => c.type === 'INCOME')).toHaveLength(8);
    expect(cats.filter((c: { type: string }) => c.type === 'EXPENSE')).toHaveLength(13);
    expect(u.category('Tagihan dan Utilitas').subcategories.map((s) => s.name)).toContain('Internet / WiFi');
    expect(u.category('Usaha dan Karyawan').subcategories.map((s) => s.name)).toContain('Gaji karyawan');
    expect(u.category('Transportasi').subcategories.map((s) => s.name)).toContain('Ojek online');
    expect(u.cash.name).toBe('Uang Tunai');
  });

  it('menolak email ganda (tidak peka huruf besar) dan password lemah', async () => {
    const u = await registerUser(app);
    const dup = await post('/auth/register', { name: 'B', email: u.email.toUpperCase(), password: 'rahasia123' });
    expect(dup.statusCode).toBe(400); // nama terlalu pendek terdeteksi dulu
    const dup2 = await post('/auth/register', { name: 'Budi', email: u.email.toUpperCase(), password: 'rahasia123' });
    expect(dup2.statusCode).toBe(409);
    const weak = await post('/auth/register', { name: 'Budi', email: 'lemah@contoh.id', password: 'abcdefgh' });
    expect(weak.statusCode).toBe(400);
    expect(weak.json().error.message).toContain('angka');
    const bad = await post('/auth/register', { name: 'Budi', email: 'bukan-email', password: 'rahasia123' });
    expect(bad.json().error.message).toBe('Format email tidak valid.');
  });
});

describe('login & sesi', () => {
  it('login berhasil dan pesan gagal tidak membocorkan email terdaftar', async () => {
    const u = await registerUser(app);
    const ok = await post('/auth/login', { email: u.email, password: 'rahasia123' });
    expect(ok.statusCode).toBe(200);
    const wrongPw = await post('/auth/login', { email: u.email, password: 'salah1234' });
    const noUser = await post('/auth/login', { email: 'tidakada@contoh.id', password: 'salah1234' });
    expect(wrongPw.statusCode).toBe(401);
    expect(wrongPw.json().error.message).toBe(noUser.json().error.message);
  });

  it('rute data menolak permintaan tanpa token atau dengan token palsu', async () => {
    expect((await app.inject({ method: 'GET', url: '/transactions' })).statusCode).toBe(401);
    const fake = await app.inject({ method: 'GET', url: '/accounts', headers: { authorization: 'Bearer palsu.token.x' } });
    expect(fake.statusCode).toBe(401);
  });

  it('refresh token dirotasi; token lama boleh dipakai ulang sebentar, tapi setelah penggantinya dipakai = dicuri → semua sesi dicabut', async () => {
    const u = await registerUser(app);
    const r1 = await post('/auth/refresh', { refreshToken: u.refreshToken });
    expect(r1.statusCode).toBe(200);
    const newToken = r1.json().refreshToken;
    expect(newToken).not.toBe(u.refreshToken);
    // Dalam masa tenggang (mis. dua tab bersamaan): token lama masih diterima sekali lagi
    const twin = await post('/auth/refresh', { refreshToken: u.refreshToken });
    expect(twin.statusCode).toBe(200);
    const next = await post('/auth/refresh', { refreshToken: newToken });
    expect(next.statusCode).toBe(200);
    // Lewat masa tenggang dan penggantinya sudah dipakai → dianggap dicuri: ditolak, dan semua sesi ikut dicabut
    await prisma.session.updateMany({ where: { tokenHash: { not: '' }, revokedAt: { not: null } }, data: { revokedAt: new Date(Date.now() - 120_000) } });
    expect((await post('/auth/refresh', { refreshToken: u.refreshToken })).statusCode).toBe(401);
    expect((await post('/auth/refresh', { refreshToken: next.json().refreshToken })).statusCode).toBe(401);
    expect((await post('/auth/refresh', { refreshToken: twin.json().refreshToken })).statusCode).toBe(401);
  });

  it('token yang dicabut paksa (keluar semua perangkat) tidak mendapat masa tenggang', async () => {
    const u = await registerUser(app);
    expect((await app.inject({ method: 'POST', url: '/auth/logout-all', headers: { authorization: `Bearer ${u.token}` } })).statusCode).toBeLessThan(300);
    expect((await post('/auth/refresh', { refreshToken: u.refreshToken })).statusCode).toBe(401);
  });

  it('logout mencabut refresh token', async () => {
    const u = await registerUser(app);
    expect((await post('/auth/logout', { refreshToken: u.refreshToken })).statusCode).toBe(204);
    expect((await post('/auth/refresh', { refreshToken: u.refreshToken })).statusCode).toBe(401);
  });
});

describe('lupa & reset password', () => {
  it('alur lengkap: email terkirim, token sekali pakai, sesi lama dicabut', async () => {
    const u = await registerUser(app);
    testOutbox.length = 0;
    const res = await post('/auth/forgot-password', { email: u.email });
    expect(res.statusCode).toBe(200);
    expect(testOutbox).toHaveLength(1);
    const token = /Kode reset \(berlaku \d+ menit\):\n(\S+)/.exec(testOutbox[0]!.text)![1]!;

    expect((await post('/auth/reset-password', { token, password: 'baru12345' })).statusCode).toBe(200);
    expect((await post('/auth/reset-password', { token, password: 'lagi12345' })).statusCode).toBe(400);
    expect((await post('/auth/login', { email: u.email, password: 'rahasia123' })).statusCode).toBe(401);
    expect((await post('/auth/login', { email: u.email, password: 'baru12345' })).statusCode).toBe(200);
    expect((await post('/auth/refresh', { refreshToken: u.refreshToken })).statusCode).toBe(401);
  });

  it('email yang tidak terdaftar mendapat respons sama tanpa email terkirim', async () => {
    testOutbox.length = 0;
    const res = await post('/auth/forgot-password', { email: 'tidakada@contoh.id' });
    expect(res.statusCode).toBe(200);
    expect(testOutbox).toHaveLength(0);
  });

  it('ubah password memerlukan password lama yang benar', async () => {
    const u = await registerUser(app);
    const bad = await u.call('POST', '/me/password', { currentPassword: 'salah', newPassword: 'baru12345' });
    expect(bad.statusCode).toBe(400);
    const ok = await u.call('POST', '/me/password', { currentPassword: 'rahasia123', newPassword: 'baru12345' });
    expect(ok.statusCode).toBe(200);
  });
});
