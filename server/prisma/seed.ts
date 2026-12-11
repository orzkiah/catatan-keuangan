// Akun demo untuk mencoba aplikasi secara lokal: `npm run db:seed` (tambahkan `-- --reset` untuk membuat ulang).
// Data dibuat lewat API aplikasi sendiri, jadi saldo, anggaran, dan tabungan dihitung dengan aturan yang sama seperti pemakaian biasa.
// Tidak dijalankan otomatis, dan menolak berjalan di production.
import { addDays, addMonths, startOfMonth, todayJakarta } from '../../shared/dates.ts';
import { buildApp } from '../src/app.ts';
import { prisma } from '../src/db.ts';

const EMAIL = process.env.SEED_EMAIL ?? 'demo@monex.test';
const PASSWORD = process.env.SEED_PASSWORD ?? 'demo12345';
const reset = process.argv.includes('--reset');

if (process.env.NODE_ENV === 'production') {
  console.error('Seed demo tidak boleh dijalankan di production.');
  process.exit(1);
}

const app = await buildApp({ logger: false });
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
let auth: Record<string, string> = {};
async function call<T = Record<string, unknown>>(method: Method, url: string, payload?: unknown): Promise<T> {
  const r = await app.inject({ method, url, headers: auth, ...(payload !== undefined ? { payload: payload as object } : {}) });
  if (r.statusCode >= 400) throw new Error(`${method} ${url} → ${r.statusCode}: ${r.body}`);
  return (r.body ? r.json() : {}) as T;
}

try {
  const existing = await prisma.user.findUnique({ where: { email: EMAIL } });
  if (existing && !reset) {
    console.log(`Akun demo ${EMAIL} sudah ada. Jalankan dengan --reset untuk membuat ulang.`);
    process.exit(0);
  }
  if (existing) {
    await prisma.transaction.deleteMany({ where: { userId: existing.id } });
    await prisma.recurringTransaction.deleteMany({ where: { userId: existing.id } });
    await prisma.savingsGoal.deleteMany({ where: { userId: existing.id } });
    await prisma.user.delete({ where: { id: existing.id } });
  }

  const reg = await call<{ accessToken: string }>('POST', '/auth/register', { name: 'Demo Rupialog', email: EMAIL, password: PASSWORD });
  auth = { authorization: `Bearer ${reg.accessToken}` };

  type Cat = { id: string; name: string; type: string; subcategories: { id: string; name: string }[] };
  const cats = (await call<{ items: Cat[] }>('GET', '/categories')).items;
  const cat = (name: string) => {
    const c = cats.find((x) => x.name === name);
    if (!c) throw new Error(`Kategori ${name} tidak ada`);
    return c;
  };
  const sub = (c: Cat, name: string) => c.subcategories.find((s) => s.name === name)?.id;
  const cash = (await call<{ items: { id: string }[] }>('GET', '/accounts')).items[0]!.id;
  const acc = async (name: string, type: string, openingBalance: number) => (await call<{ account: { id: string } }>('POST', '/accounts', { name, type, openingBalance })).account.id;
  const bca = await acc('BCA', 'BANK', 4_500_000);
  const gopay = await acc('GoPay', 'EWALLET', 250_000);

  const today = todayJakarta();
  const tx = (type: string, name: string, amount: number, date: string, accountId: string, extra: Record<string, unknown> = {}) =>
    call('POST', '/transactions', { type, name, amount, date, time: '09:00', accountId, tags: [], ...extra });

  // Tiga bulan terakhir: gaji, kebutuhan rutin, makan, transport, belanja.
  const food = cat('Makanan dan Minuman');
  const transport = cat('Transportasi');
  const bills = cat('Tagihan dan Utilitas');
  const shopping = cat('Kebutuhan Pokok');
  for (let m = 2; m >= 0; m--) {
    const first = startOfMonth(addMonths(today, -m));
    const day = (d: number) => {
      const iso = addDays(first, d - 1);
      return iso > today ? null : iso;
    };
    const d1 = day(1);
    if (d1) await tx('INCOME', 'Gaji bulanan', 9_500_000, d1, bca, { categoryId: cat('Gaji').id });
    const d3 = day(3);
    if (d3) await tx('TRANSFER', 'Isi saldo GoPay', 500_000, d3, bca, { toAccountId: gopay });
    const d5 = day(5);
    if (d5) await tx('EXPENSE', 'Listrik & air', 620_000 + m * 15_000, d5, bca, { categoryId: bills.id, subcategoryId: sub(bills, 'Listrik') });
    for (let d = 2; d <= 28; d += 3) {
      const iso = day(d);
      if (!iso) continue;
      await tx('EXPENSE', d % 2 ? 'Makan siang' : 'Kopi & camilan', d % 2 ? 45_000 : 28_000, iso, d % 2 ? cash : gopay, { categoryId: food.id, subcategoryId: sub(food, d % 2 ? 'Makan sehari-hari' : 'Kopi'), tags: ['harian'] });
      if (d % 6 === 2) await tx('EXPENSE', 'Ojek online', 32_000, iso, gopay, { categoryId: transport.id, subcategoryId: sub(transport, 'Ojek online') });
    }
    const d15 = day(15);
    if (d15) await tx('EXPENSE', 'Belanja bulanan', 1_150_000, d15, bca, { categoryId: shopping.id, subcategoryId: sub(shopping, 'Belanja bulanan') });
    const d20 = day(20);
    if (d20) await tx('TRANSFER', 'Tarik tunai', 600_000, d20, bca, { toAccountId: cash });
  }

  // Anggaran bulan ini
  await call('PUT', `/budgets/${today.slice(0, 7)}`, {
    totalLimit: 4_000_000,
    categories: [
      { categoryId: food.id, limit: 1_200_000 },
      { categoryId: transport.id, limit: 400_000 },
      { categoryId: shopping.id, limit: 1_300_000 },
    ],
  });

  // Target tabungan + setoran
  const goal = (await call<{ goal: { id: string } }>('POST', '/savings', { name: 'Dana darurat', targetAmount: 15_000_000, deadline: addMonths(today, 10) })).goal;
  await call('POST', `/savings/${goal.id}/entries`, { kind: 'DEPOSIT', amount: 2_000_000, accountId: bca });

  // Utang dengan cicilan
  await call('POST', '/debts', { kind: 'PAYABLE', counterparty: 'Koperasi kantor', principal: 3_000_000, startDate: addMonths(today, -1), isInstallment: true, installmentCount: 6, accountId: bca, recordCashflow: false });

  // Tagihan berulang
  await call('POST', '/recurring', {
    name: 'Internet rumah',
    type: 'EXPENSE',
    amount: 350_000,
    accountId: bca,
    categoryId: bills.id,
    frequency: 'MONTHLY',
    startDate: addDays(today, 4),
    mode: 'REMINDER',
    kind: 'BILL',
  });

  await call('POST', '/notes', { title: 'Rencana bulan depan', content: 'Kurangi jajan kopi, tambah setoran dana darurat Rp500.000.', kind: 'PLAN', tags: ['rencana'] });

  console.log(`Akun demo siap: ${EMAIL} (password: ${PASSWORD === 'demo12345' ? 'demo12345 — bawaan, khusus lokal' : 'dari SEED_PASSWORD'})`);
} finally {
  await app.close();
  await prisma.$disconnect();
}
