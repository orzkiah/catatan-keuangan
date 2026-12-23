// Satu-satunya tempat rumus saldo. Lihat docs/01 §1.5:
// saldo = saldo_awal + pemasukan − pengeluaran + transfer_masuk − transfer_keluar ± penyesuaian
// Hanya transaksi berstatus COMPLETED dengan tanggal ≤ asOf yang dihitung.
import { todayJakarta } from '../../../shared/dates.ts';
import { prisma } from '../db.ts';
import { toDbDate } from '../lib/serialize.ts';

type Row = { id: string; balance: bigint | number | string };

/** Saldo setiap akun milik pengguna per tanggal (inklusif). */
export async function accountBalances(userId: string, asOf: string): Promise<Map<string, number>> {
  const date = toDbDate(asOf);
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT a.id,
      a.initial_balance
      + COALESCE((
          SELECT SUM(CASE t.type
                       WHEN 'INCOME' THEN t.amount
                       WHEN 'EXPENSE' THEN -t.amount
                       WHEN 'TRANSFER' THEN -t.amount
                       WHEN 'ADJUSTMENT' THEN t.amount * t.adjustment_sign
                     END)
          FROM transactions t
          WHERE t.account_id = a.id AND t.status = 'COMPLETED' AND t.date <= ${date}::date
        ), 0)
      + COALESCE((
          SELECT SUM(t.amount) FROM transactions t
          WHERE t.to_account_id = a.id AND t.type = 'TRANSFER' AND t.status = 'COMPLETED' AND t.date <= ${date}::date
        ), 0) AS balance
    FROM accounts a
    WHERE a.user_id = ${userId}::uuid`;
  return new Map(rows.map((r) => [r.id, Number(r.balance)]));
}

/**
 * Total saldo seluruh akun (opsional: satu akun saja). Uang yang tersisa di akun arsip tidak dihitung, sama seperti di layar Akun.
 * Yang dikurangi sisa SAAT INI, bukan saldo pada asOf: akun yang dikosongkan lalu diarsipkan tetap ada di grafik masa lalu,
 * sehingga memindahkan uangnya ke akun lain tidak terlihat sebagai kenaikan saldo.
 */
export async function totalBalance(userId: string, asOf: string, accountId?: string): Promise<number> {
  const map = await accountBalances(userId, asOf);
  if (accountId) return map.get(accountId) ?? 0;
  let sum = 0;
  for (const v of map.values()) sum += v;
  const archived = await prisma.account.findMany({ where: { userId, isArchived: true }, select: { id: true } });
  if (archived.length) {
    const now = await accountBalances(userId, todayJakarta());
    for (const a of archived) sum -= now.get(a.id) ?? 0;
  }
  return sum;
}

/**
 * Perubahan saldo bersih per hari dalam rentang (untuk grafik tren & saldo akhir hari).
 * Tanpa filter akun, transfer saling meniadakan sehingga hanya pemasukan/pengeluaran/penyesuaian yang berpengaruh.
 */
export async function dailyNetChanges(
  userId: string,
  from: string,
  to: string,
  accountId?: string,
): Promise<Map<string, number>> {
  const f = toDbDate(from);
  const t = toDbDate(to);
  const rows = accountId
    ? await prisma.$queryRaw<{ d: Date; net: bigint }[]>`
        SELECT date AS d, SUM(
          CASE
            WHEN type = 'INCOME' AND account_id = ${accountId}::uuid THEN amount
            WHEN type = 'EXPENSE' AND account_id = ${accountId}::uuid THEN -amount
            WHEN type = 'ADJUSTMENT' AND account_id = ${accountId}::uuid THEN amount * adjustment_sign
            WHEN type = 'TRANSFER' AND account_id = ${accountId}::uuid THEN -amount
            WHEN type = 'TRANSFER' AND to_account_id = ${accountId}::uuid THEN amount
            ELSE 0
          END) AS net
        FROM transactions
        WHERE user_id = ${userId}::uuid AND status = 'COMPLETED' AND date BETWEEN ${f}::date AND ${t}::date
          AND (account_id = ${accountId}::uuid OR to_account_id = ${accountId}::uuid)
        GROUP BY date`
    : await prisma.$queryRaw<{ d: Date; net: bigint }[]>`
        SELECT date AS d, SUM(
          CASE type
            WHEN 'INCOME' THEN amount
            WHEN 'EXPENSE' THEN -amount
            WHEN 'ADJUSTMENT' THEN amount * adjustment_sign
            ELSE 0
          END) AS net
        FROM transactions
        WHERE user_id = ${userId}::uuid AND status = 'COMPLETED' AND date BETWEEN ${f}::date AND ${t}::date
        GROUP BY date`;
  return new Map(rows.map((r) => [r.d.toISOString().slice(0, 10), Number(r.net)]));
}

/** Total pemasukan & pengeluaran (transfer & penyesuaian TIDAK termasuk) dalam rentang. */
export async function incomeExpense(userId: string, from: string, to: string) {
  const rows = await prisma.transaction.groupBy({
    by: ['type'],
    where: {
      userId,
      status: 'COMPLETED',
      type: { in: ['INCOME', 'EXPENSE', 'TRANSFER'] },
      date: { gte: toDbDate(from), lte: toDbDate(to) },
    },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const get = (t: string) => rows.find((r) => r.type === t);
  return {
    income: Number(get('INCOME')?._sum.amount ?? 0),
    expense: Number(get('EXPENSE')?._sum.amount ?? 0),
    transfer: Number(get('TRANSFER')?._sum.amount ?? 0),
    count: rows.reduce((s, r) => s + r._count._all, 0),
  };
}
