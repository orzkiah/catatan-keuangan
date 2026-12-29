import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { guessCategory, parseBankNotif } from '../../shared/bankNotif.ts';
import { todayJakarta } from '../../shared/dates.ts';
import { prisma } from '../src/db.ts';
import { createTestApp, registerUser, resetDb, type App } from './helpers.ts';

let app: App;
beforeAll(async () => {
  app = await createTestApp();
  await resetDb();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

type C = { id: string; name: string; type: string; subcategories: { id: string; name: string }[] };
const list = async (u: Awaited<ReturnType<typeof registerUser>>) => ((await u.call('GET', '/categories')).json().items as C[]).filter((c) => c.type === 'EXPENSE');
const subs = (cats: C[], name: string) => cats.find((c) => c.name === name)!.subcategories.map((s) => s.name);

it('pengguna baru punya "Top up e-toll" dan tidak ada subkategori kembar', async () => {
  const cats = await list(await registerUser(app));
  expect(subs(cats, 'Transportasi')).toContain('Top up e-toll');
  const all = cats.flatMap((c) => c.subcategories.map((s) => s.name));
  expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
});

it('kategori "Lainnya" tetap paling bawah setelah pengguna menambah kategori', async () => {
  const u = await registerUser(app);
  await u.call('POST', '/categories', { name: 'Kucing', type: 'EXPENSE' });
  expect((await list(u)).slice(-2).map((c) => c.name)).toEqual(['Kucing', 'Lainnya']);
});

it('migrasi merapikan akun lama tanpa menyentuh subkategori yang sudah dipakai', async () => {
  const [used, unused] = [await registerUser(app), await registerUser(app)];
  for (const u of [used, unused]) {
    // Kembalikan ke susunan lama.
    await prisma.subcategory.deleteMany({ where: { category: { user: { email: u.email } }, name: { in: ['Top up e-toll', 'Cicilan / paylater'] } } });
    await prisma.subcategory.create({ data: { categoryId: u.category('Tempat Tinggal').id, name: 'Kebutuhan rumah' } });
    await prisma.subcategory.create({ data: { categoryId: u.category('Tagihan dan Utilitas').id, name: 'Cicilan' } });
    await prisma.subcategory.updateMany({ where: { categoryId: u.category('Sosial dan Ibadah').id, name: 'Donasi / sumbangan' }, data: { name: 'Sumbangan' } });
    await prisma.category.update({ where: { id: u.category('Lainnya').id }, data: { sortOrder: 9 } });
  }
  const dup = await prisma.subcategory.findFirstOrThrow({ where: { categoryId: used.category('Tempat Tinggal').id, name: 'Kebutuhan rumah' } });
  const r = await used.call('POST', '/transactions', { type: 'EXPENSE', name: 'Sapu', amount: 20_000, date: todayJakarta(), time: '09:00', accountId: used.cash.id, categoryId: used.category('Tempat Tinggal').id, subcategoryId: dup.id });
  expect(r.statusCode).toBe(201);

  const sql = readFileSync(new URL('../prisma/migrations/20261229120000_rapikan_kategori/migration.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '');
  for (let i = 0; i < 2; i++) for (const q of sql.split(/;\s*$/m).filter((x) => x.trim())) await prisma.$executeRawUnsafe(q);

  const [a, b] = [await list(used), await list(unused)];
  expect(subs(a, 'Tempat Tinggal')).toContain('Kebutuhan rumah');
  expect(subs(b, 'Tempat Tinggal')).not.toContain('Kebutuhan rumah');
  for (const cats of [a, b]) {
    expect(subs(cats, 'Transportasi')).toContain('Top up e-toll');
    expect(subs(cats, 'Sosial dan Ibadah')).toContain('Donasi / sumbangan');
  }
  // Hasil akhirnya sama persis dengan akun baru.
  const fresh = await list(await registerUser(app));
  const shape = (cats: C[]) => cats.map((c) => [c.name, ...c.subcategories.map((s) => s.name)]);
  expect(shape(b)).toEqual(shape(fresh));
  expect((await used.call('GET', `/transactions/${r.json().transaction.id}`)).json().transaction.subcategory.name).toBe('Kebutuhan rumah');
});

it('notifikasi top up e-toll langsung ditebak ke subkategorinya', () => {
  const cats = [
    { id: 'tr', name: 'Transportasi', type: 'EXPENSE', subcategories: [{ id: 'et', name: 'Top up e-toll' }] },
    { id: 'kp', name: 'Kebutuhan Pokok', type: 'EXPENSE' },
  ];
  const guess = (pkg: string, title: string, text: string, own: typeof cats = cats) => {
    const g = parseBankNotif({ pkg, title, text, at: 0 })!;
    expect(g.type).toBe('EXPENSE');
    return guessCategory({ ...g, raw: `${title} — ${text}` }, own);
  };
  const etoll = { categoryId: 'tr', subcategoryId: 'et' };
  expect(guess('id.bmri.livin', 'Livin', 'Top-up e-money Rp 100.000 berhasil')).toEqual(etoll);
  expect(guess('com.bca', 'BCA mobile', 'Top Up Flazz Rp 200.000 berhasil')).toEqual(etoll);
  expect(guess('id.co.bri.brimo', 'BRImo', 'Isi ulang BRIZZI sebesar Rp 50.000 sukses')).toEqual(etoll);
  expect(guess('com.gojek.gopay', 'GoPay', 'Top up e-toll Rp 100.000 berhasil')).toEqual(etoll);
  expect(guess('id.dana', 'DANA', 'Pembayaran Rp 100.000 untuk Kartu Tol berhasil')).toEqual(etoll);
  // Belanja memakai kartu e-money bukan top up.
  expect(guess('com.bca', 'BCA mobile', 'Pembayaran Rp 30.000 di Indomaret dengan Flazz berhasil')).toEqual({ categoryId: 'kp', subcategoryId: null });
  // Subkategorinya sudah dihapus pengguna: cukup kategorinya.
  expect(guess('com.bca', 'BCA mobile', 'Top Up Flazz Rp 200.000 berhasil', [{ ...cats[0]!, subcategories: [] }, cats[1]!])).toEqual({ categoryId: 'tr', subcategoryId: null });
});
