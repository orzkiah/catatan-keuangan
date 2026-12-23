import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addMonths, endOfMonth, startOfMonth, todayJakarta } from '../../shared/dates.ts';
import { prisma } from '../src/db.ts';
import { env } from '../src/env.ts';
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
const mStart = startOfMonth(today);
const mEnd = endOfMonth(today);
const prevStart = addMonths(mStart, -1);
type U = Awaited<ReturnType<typeof registerUser>>;

async function seed(u: U) {
  const bank = (await u.call('POST', '/accounts', { name: 'BCA', type: 'BANK', initialBalance: 1_000_000 })).json().account;
  const tx = (body: Record<string, unknown>) => u.call('POST', '/transactions', { time: '09:00', tags: [], accountId: u.cash.id, ...body });
  await tx({ type: 'INCOME', name: 'Gaji', amount: 10_000_000, date: mStart, categoryId: u.category('Gaji').id });
  await tx({ type: 'EXPENSE', name: 'Belanja bulanan', amount: 2_000_000, date: mStart, categoryId: u.category('Kebutuhan Pokok').id });
  await tx({ type: 'EXPENSE', name: 'Makan siang', amount: 50_000, date: mStart, categoryId: u.category('Makanan dan Minuman').id });
  await tx({ type: 'TRANSFER', name: 'Ke BCA', amount: 3_000_000, date: mStart, toAccountId: bank.id });
  await tx({ type: 'EXPENSE', name: 'Tertunda', amount: 999_000, date: mStart, categoryId: u.category('Lainnya').id, status: 'PENDING' });
  // bulan lalu
  await tx({ type: 'INCOME', name: 'Gaji lalu', amount: 8_000_000, date: prevStart, categoryId: u.category('Gaji').id });
  await tx({ type: 'EXPENSE', name: 'Belanja lalu', amount: 1_000_000, date: prevStart, categoryId: u.category('Kebutuhan Pokok').id });
  return { bank };
}

const report = async (u: U, type: string, q = `from=${mStart}&to=${mEnd}`) => (await u.call('GET', `/reports/${type}?${q}`)).json().report;
const item = (r: { summary: { key: string }[] }, key: string) => r.summary.find((s) => s.key === key) as unknown as { value: number; previous?: number; changePct?: number | null; hint?: string };

describe('Laporan', () => {
  it('laporan bulanan: total, tabungan, transfer, saldo akhir, terbesar, perbandingan bulan lalu', async () => {
    const u = await registerUser(app);
    await seed(u);
    const g = (await u.call('POST', '/savings', { name: 'Darurat', targetAmount: 5_000_000 })).json().goal;
    await u.call('POST', `/savings/${g.id}/entries`, { kind: 'DEPOSIT', amount: 500_000, accountId: u.cash.id, date: mStart });

    const r = await report(u, 'summary');
    expect(item(r, 'income')).toMatchObject({ value: 10_000_000, previous: 8_000_000, changePct: 25 });
    expect(item(r, 'expense')).toMatchObject({ value: 2_050_000, previous: 1_000_000, changePct: 105 });
    expect(item(r, 'savings').value).toBe(500_000);
    expect(item(r, 'transfer').value).toBe(3_500_000); // transfer biasa + setoran tabungan
    // saldo akhir = 0 tunai awal + 1jt BCA + 10jt + 8jt − 2,05jt − 1jt
    expect(item(r, 'closing').value).toBe(15_950_000);
    expect(item(r, 'topCategory').hint).toContain('Kebutuhan Pokok');
    expect(item(r, 'biggestExpense')).toMatchObject({ value: 2_000_000 });
    expect(item(r, 'biggestIncome').hint).toContain('Gaji');
    expect(r.previousPeriod.from).toBe(prevStart);
    expect(r.transactions.length).toBe(5); // tertunda tidak dihitung

    // Laporan tahunan: rincian per bulan dengan total yang sama
    const yr = await report(u, 'summary', `from=${prevStart}&to=${mEnd}`);
    expect(yr.table.rows).toHaveLength(2);
    expect(yr.table.totals).toMatchObject({ income: 18_000_000, expense: 3_050_000 });
  });

  it('rata-rata pada rentang yang dirinci harian disebut per hari, walau lebih dari sebulan', async () => {
    const u = await registerUser(app);
    await u.call('POST', '/transactions', { type: 'EXPENSE', name: 'Belanja', amount: 610_000, date: '2026-10-10', time: '09:00', tags: [], accountId: u.cash.id, categoryId: u.category('Kebutuhan Pokok').id });
    // 1 Okt – 30 Nov = 61 hari, semuanya sudah lewat.
    const r = await report(u, 'expense', 'from=2026-10-01&to=2026-11-30');
    expect(item(r, 'avg')).toMatchObject({ value: 10_000, label: 'Rata-rata per hari' });
  });

  it('arus kas, per kategori, saldo, per akun, pemasukan/pengeluaran — transfer tidak dihitung', async () => {
    const u = await registerUser(app);
    const { bank } = await seed(u);

    const cf = await report(u, 'cashflow');
    expect(item(cf, 'net').value).toBe(10_000_000 - 2_050_000);
    expect(item(cf, 'transfer').value).toBe(3_000_000);
    expect(cf.table.totals).toMatchObject({ income: 10_000_000, expense: 2_050_000 });

    const ex = await report(u, 'expense');
    // Kuncinya menentukan warna naik/turun: pengeluaran yang naik harus merah, yang turun hijau.
    expect(item(ex, 'expense')).toMatchObject({ value: 2_050_000, previous: 1_000_000 });
    expect(item(await report(u, 'income'), 'income').value).toBe(10_000_000);
    expect(ex.table.rows[0]).toMatchObject({ category: 'Kebutuhan Pokok', total: 2_000_000, previous: 1_000_000, change: 100 });

    // filter kategori
    const exFood = await report(u, 'expense', `from=${mStart}&to=${mEnd}&categoryId=${u.category('Makanan dan Minuman').id}`);
    expect(item(exFood, 'expense').value).toBe(50_000);

    const cat = await report(u, 'category');
    expect(cat.chart.items[0]).toMatchObject({ label: 'Kebutuhan Pokok', value: 2_000_000 });

    const bal = await report(u, 'balance');
    expect(item(bal, 'opening').value).toBe(1_000_000 + 7_000_000);
    expect(item(bal, 'closing').value).toBe(8_000_000 + 7_950_000);

    const acc = await report(u, 'account', `from=${mStart}&to=${mEnd}&accountId=${bank.id}`);
    expect(acc.table.rows).toHaveLength(1);
    expect(acc.table.rows[0]).toMatchObject({ account: 'BCA', opening: 1_000_000, transferIn: 3_000_000, closing: 4_000_000 });
  });

  it('anggaran, tabungan, utang; validasi & isolasi', async () => {
    const u = await registerUser(app);
    await seed(u);
    await u.call('PUT', `/budgets/${mStart.slice(0, 7)}`, { totalLimit: 4_100_000, categories: [] });
    const b = await report(u, 'budget');
    expect(item(b, 'percentage').value).toBe(50);
    await u.call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Bank', principal: 1_000_000, startDate: mStart });
    const d = await report(u, 'debts');
    expect(item(d, 'payable').value).toBe(1_000_000);
    expect((await report(u, 'savings')).summary).toHaveLength(4);

    expect((await u.call('GET', `/reports/unknown`)).statusCode).toBe(400);
    expect((await u.call('GET', `/reports/income?from=${mEnd}&to=${mStart}`)).statusCode).toBe(400);
    const other = await registerUser(app);
    expect((await other.call('GET', `/reports/account?accountId=${u.cash.id}`)).statusCode).toBe(400);
    expect(item(await report(other, 'summary'), 'income').value).toBe(0);
  });

  it('export laporan CSV & Excel', async () => {
    const u = await registerUser(app);
    await seed(u);
    const csv = await u.call('GET', `/reports/summary/export?format=csv&from=${mStart}&to=${mEnd}`);
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toContain('.csv');
    expect(csv.body).toContain('Laporan bulanan & tahunan');
    expect(csv.body).toContain('Total pemasukan;10000000');
    const xlsx = await u.call('GET', `/reports/expense/export?format=xlsx&from=${mStart}&to=${mEnd}`);
    expect(xlsx.statusCode).toBe(200);
    expect(xlsx.rawPayload.subarray(0, 2).toString()).toBe('PK'); // berkas zip/xlsx
  });
});

describe('Export & import transaksi', () => {
  it('hasil export bisa diimpor; impor ulang tidak menggandakan; baris salah dilaporkan', async () => {
    const a = await registerUser(app);
    await seed(a);
    const exp = await a.call('GET', `/transactions/export?format=csv&from=${prevStart}&to=${mEnd}`);
    expect(exp.statusCode).toBe(200);
    const lines = exp.body.replace(/^﻿/, '').trim().split(/\r\n/);
    expect(lines[0]).toBe('Tanggal;Jam;Jenis;Nama;Nominal;Akun;Akun tujuan;Kategori;Subkategori;Metode;Status;Tag;Catatan');
    expect(lines).toHaveLength(1 + 7);

    // Impor ke pengguna lain yang punya akun bernama sama
    const b = await registerUser(app);
    await b.call('POST', '/accounts', { name: 'BCA', type: 'BANK', initialBalance: 0 });
    const csv = exp.body + '32/13/2026;09:00;Pengeluaran;Rusak;abc;Tidak ada;;Kategori X;;;;;\r\n';

    const dry = (await b.call('POST', '/transactions/import', { csv, dryRun: true })).json();
    expect(dry).toMatchObject({ dryRun: true, total: 8, ready: 7, imported: 0, duplicates: 0 });
    expect(dry.failed).toHaveLength(1);
    expect(dry.failed[0].row).toBe(9);
    expect(dry.failed[0].message).toContain('tanggal tidak valid');
    expect((await b.call('GET', '/transactions')).json().total).toBe(0);

    const real = (await b.call('POST', '/transactions/import', { csv })).json();
    expect(real).toMatchObject({ imported: 7, duplicates: 0 });
    const list = (await b.call('GET', `/transactions?from=${prevStart}&to=${mEnd}`)).json();
    expect(list.total).toBe(7);
    expect(list.summary).toMatchObject({ income: 18_000_000, expense: 3_050_000, transfer: 3_000_000 });

    const again = (await b.call('POST', '/transactions/import', { csv })).json();
    expect(again).toMatchObject({ imported: 0, duplicates: 7 });
    expect((await b.call('GET', `/transactions?from=${prevStart}&to=${mEnd}`)).json().total).toBe(7);

    // Excel
    const x = await a.call('GET', '/transactions/export?format=xlsx');
    expect(x.rawPayload.subarray(0, 2).toString()).toBe('PK');
    // Kolom wajib hilang
    const bad = (await b.call('POST', '/transactions/import', { csv: 'foo;bar\n1;2' })).json();
    expect(bad.failed[0].message).toContain('Kolom wajib');
  });
});

// Unggah multipart lewat inject
function multipartBody(filename: string, content: Buffer) {
  const boundary = '----monextest';
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { body, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);

describe('Lampiran', () => {
  it('unggah, buka lewat tautan bertanda tangan, tolak jenis tak dikenal, hanya pemilik, ikut terhapus', async () => {
    const u = await registerUser(app);
    const t = (
      await u.call('POST', '/transactions', { type: 'EXPENSE', name: 'Struk', amount: 10_000, date: today, time: '10:00', accountId: u.cash.id, categoryId: u.category('Lainnya').id, tags: [] })
    ).json().transaction;
    const up = (filename: string, content: Buffer, token = u.token, id = t.id) => {
      const m = multipartBody(filename, content);
      return app.inject({ method: 'POST', url: `/transactions/${id}/attachments`, headers: { ...m.headers, authorization: `Bearer ${token}` }, payload: m.body });
    };

    const ok = await up('struk.png', PNG);
    expect(ok.statusCode).toBe(201);
    const att = ok.json().attachment;
    expect(att).toMatchObject({ fileName: 'struk.png', mimeType: 'image/png', isImage: true });

    const file = await app.inject({ method: 'GET', url: att.url });
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.rawPayload.equals(PNG)).toBe(true);
    // Tanda tangan diubah → ditolak
    expect((await app.inject({ method: 'GET', url: att.url.replace(/sig=./, 'sig=X') })).statusCode).toBe(404);

    // Berkas teks berekstensi .png ditolak (dicek dari isi)
    const fake = await up('virus.png', Buffer.from('hello world, bukan gambar'));
    expect(fake.statusCode).toBe(400);
    // PDF diterima
    expect((await up('nota.pdf', Buffer.from('%PDF-1.4\n%test\n'))).json().attachment.mimeType).toBe('application/pdf');

    // Pengguna lain tidak bisa melihat/menambah/menghapus
    const other = await registerUser(app);
    expect((await other.call('GET', `/transactions/${t.id}/attachments`)).statusCode).toBe(404);
    expect((await up('x.png', PNG, other.token)).statusCode).toBe(404);
    expect((await other.call('DELETE', `/attachments/${att.id}`)).statusCode).toBe(404);

    const list = (await u.call('GET', `/transactions/${t.id}/attachments`)).json().items;
    expect(list).toHaveLength(2);
    // Isi berkas tersimpan di database, bukan di disk (hosting tanpa disk permanen)
    const row = await prisma.attachment.findUniqueOrThrow({ where: { id: att.id } });
    expect(Buffer.from(row.data!).equals(PNG)).toBe(true);
    expect(existsSync(path.resolve(env.UPLOAD_DIR, row.storageKey))).toBe(false);

    // Hapus transaksi → lampiran ikut terhapus
    expect((await u.call('DELETE', `/transactions/${t.id}`)).statusCode).toBe(204);
    expect(await prisma.attachment.count({ where: { transactionId: t.id } })).toBe(0);
  });
});
