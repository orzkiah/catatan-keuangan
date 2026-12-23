// Export transaksi (CSV/Excel) & import CSV. Format kolom ekspor = format impor, jadi berkas hasil export bisa diimpor kembali.
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isValidISODate, isValidTime, parseDMY } from '../../../../shared/dates.ts';
import { MAX_AMOUNT } from '../../../../shared/money.ts';
import { prisma } from '../../db.ts';
import { parseCsv, toCsv } from '../../lib/csv.ts';
import { toDbDate } from '../../lib/serialize.ts';
import { buildWorkbook } from '../../lib/xlsx.ts';
import { afterExpenseChange } from '../budgets/service.ts';
import { METHOD_LABEL, sendFile, TX_EXPORT_COLUMNS, TYPE_LABEL, txRow } from '../reports/routes.ts';
import { buildWhere, ListQuery } from '../transactions/routes.ts';
import { serializeTx, txInclude } from '../transactions/service.ts';

const EXPORT_LIMIT = 20_000;
const IMPORT_LIMIT = 5_000;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

const TYPE_FROM: Record<string, 'INCOME' | 'EXPENSE' | 'TRANSFER'> = {
  pemasukan: 'INCOME',
  income: 'INCOME',
  masuk: 'INCOME',
  pengeluaran: 'EXPENSE',
  expense: 'EXPENSE',
  keluar: 'EXPENSE',
  transfer: 'TRANSFER',
};
const METHOD_FROM: Record<string, string> = Object.fromEntries(
  Object.entries(METHOD_LABEL).flatMap(([k, v]) => [
    [norm(v), k],
    [norm(k), k],
  ]),
);

function parseDate(v: string): string | null {
  const s = v.trim();
  if (isValidISODate(s)) return s;
  return parseDMY(s.replace(/-/g, '/'));
}

/** "Rp1.500.000", "1500000", "-25.000", "1500000,50" → bilangan bulat positif (desimal dibuang). */
function parseAmount(v: string): number | null {
  const s = v.trim().replace(/[,.]\d{1,2}$/, '');
  const digits = s.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) && n > 0 && n <= MAX_AMOUNT ? n : null;
}

const fingerprint = (date: string, type: string, amount: number, name: string, accountId: string) => `${date}|${type}|${amount}|${norm(name)}|${accountId}`;

export async function ioRoutes(app: FastifyInstance) {
  app.get('/transactions/export', async (req, reply) => {
    const q = ListQuery.omit({ page: true, pageSize: true }).extend({ format: z.enum(['csv', 'xlsx']).default('xlsx') }).parse(req.query);
    const { format, sort: _s, ...filters } = q;
    const txs = await prisma.transaction.findMany({
      where: buildWhere(req.userId, filters),
      include: txInclude,
      orderBy: [{ date: 'asc' }, { time: 'asc' }, { createdAt: 'asc' }],
      take: EXPORT_LIMIT,
    });
    const rows = txs.map((t) => txRow(serializeTx(t)));
    const range = filters.from || filters.to ? `${filters.from ?? 'awal'}_${filters.to ?? 'akhir'}` : 'semua';
    if (format === 'csv') {
      const data = [TX_EXPORT_COLUMNS.map((c) => c.header), ...rows.map((r) => TX_EXPORT_COLUMNS.map((c) => (r as Record<string, unknown>)[c.key]))];
      return sendFile(reply, toCsv(data), `transaksi-${range}.csv`, 'text/csv; charset=utf-8');
    }
    const buf = await buildWorkbook([{ name: 'Transaksi', title: `Transaksi Rupialog (${txs.length})`, columns: TX_EXPORT_COLUMNS, rows }]);
    return sendFile(reply, buf, `transaksi-${range}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });

  app.get('/transactions/import/template', async (_req, reply) =>
    sendFile(reply, toCsv([TX_EXPORT_COLUMNS.map((c) => c.header)]), 'template-impor-rupialog.csv', 'text/csv; charset=utf-8'),
  );

  app.post('/transactions/import', { bodyLimit: 6 * 1024 * 1024 }, async (req) => {
    const { csv, dryRun } = z
      .object({ csv: z.string().min(1, 'Berkas CSV kosong.'), dryRun: z.boolean().default(false) })
      .parse(req.body);
    const userId = req.userId;
    const table = parseCsv(csv);
    if (table.length < 2) return { total: 0, imported: 0, duplicates: 0, failed: [{ row: 1, message: 'Berkas tidak berisi baris data.' }], dryRun };

    const header = table[0]!.map(norm);
    const col = (name: string) => header.indexOf(norm(name));
    const idx = Object.fromEntries(TX_EXPORT_COLUMNS.map((c) => [c.key, col(c.header)]));
    const missing = ['Tanggal', 'Jenis', 'Nama', 'Nominal', 'Akun'].filter((h) => col(h) < 0);
    if (missing.length) {
      return { total: table.length - 1, imported: 0, duplicates: 0, failed: [{ row: 1, message: `Kolom wajib tidak ditemukan: ${missing.join(', ')}. Gunakan template impor.` }], dryRun };
    }
    const dataRows = table.slice(1);
    if (dataRows.length > IMPORT_LIMIT) {
      return { total: dataRows.length, imported: 0, duplicates: 0, failed: [{ row: 1, message: `Maksimal ${IMPORT_LIMIT} baris per impor.` }], dryRun };
    }

    const [accounts, categories] = await Promise.all([
      prisma.account.findMany({ where: { userId } }),
      prisma.category.findMany({ where: { userId }, include: { subcategories: true } }),
    ]);
    const accByName = new Map(accounts.map((a) => [norm(a.name), a]));
    const get = (r: string[], key: string) => (idx[key]! >= 0 ? (r[idx[key]!] ?? '').trim() : '');

    type Valid = {
      line: number;
      fp: string;
      data: {
        type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
        name: string;
        amount: number;
        date: string;
        time: string;
        accountId: string;
        toAccountId: string | null;
        categoryId: string | null;
        subcategoryId: string | null;
        paymentMethod: string | null;
        status: 'COMPLETED' | 'PENDING';
        note: string | null;
        tags: string[];
      };
    };
    const valid: Valid[] = [];
    const failed: { row: number; message: string }[] = [];

    dataRows.forEach((r, i) => {
      const line = i + 2; // nomor baris di berkas (baris 1 = judul)
      const errors: string[] = [];
      const date = parseDate(get(r, 'date'));
      if (!date) errors.push('tanggal tidak valid (pakai DD/MM/YYYY)');
      const type = TYPE_FROM[norm(get(r, 'type'))];
      if (!type) errors.push('jenis harus Pemasukan, Pengeluaran, atau Transfer');
      const name = get(r, 'name');
      if (!name) errors.push('nama wajib diisi');
      if (name.length > 120) errors.push('nama maksimal 120 karakter');
      const amount = parseAmount(get(r, 'amount'));
      if (!amount) errors.push('nominal tidak valid');
      const account = accByName.get(norm(get(r, 'account')));
      if (!account) errors.push(`akun "${get(r, 'account')}" tidak ditemukan`);
      let time = get(r, 'time') || '00:00';
      if (/^\d:\d\d$/.test(time)) time = `0${time}`;
      if (!isValidTime(time)) errors.push('jam harus HH:mm');

      let toAccountId: string | null = null;
      let categoryId: string | null = null;
      let subcategoryId: string | null = null;
      if (type === 'TRANSFER') {
        const to = accByName.get(norm(get(r, 'toAccount')));
        if (!to) errors.push(`akun tujuan "${get(r, 'toAccount')}" tidak ditemukan`);
        else if (account && to.id === account.id) errors.push('akun tujuan harus berbeda dari akun asal');
        else toAccountId = to.id;
      } else if (type) {
        const cat = categories.find((c) => c.type === type && norm(c.name) === norm(get(r, 'category')));
        if (!cat) errors.push(`kategori ${type === 'INCOME' ? 'pemasukan' : 'pengeluaran'} "${get(r, 'category')}" tidak ditemukan`);
        else {
          categoryId = cat.id;
          const subName = get(r, 'subcategory');
          if (subName) {
            const sub = cat.subcategories.find((s) => norm(s.name) === norm(subName));
            if (!sub) errors.push(`subkategori "${subName}" tidak ada di ${cat.name}`);
            else subcategoryId = sub.id;
          }
        }
      }
      const methodRaw = get(r, 'paymentMethod');
      const paymentMethod = methodRaw ? (METHOD_FROM[norm(methodRaw)] ?? null) : null;
      if (methodRaw && !paymentMethod) errors.push(`metode "${methodRaw}" tidak dikenal`);
      const statusRaw = norm(get(r, 'status'));
      const status = statusRaw === 'tertunda' || statusRaw === 'pending' ? 'PENDING' : 'COMPLETED';
      const tags = get(r, 'tags')
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 10);

      if (tags.some((t) => t.length > 40)) errors.push('tag maksimal 40 karakter');

      if (errors.length) return failed.push({ row: line, message: errors.join('; ') });
      valid.push({
        line,
        fp: fingerprint(date!, type!, amount!, name, account!.id),
        data: { type: type!, name, amount: amount!, date: date!, time, accountId: account!.id, toAccountId, categoryId, subcategoryId, paymentMethod, status, note: get(r, 'note') || null, tags },
      });
    });

    // Duplikat: baris yang sidiknya sudah ada di database dilewati (jumlah kemunculan diperhitungkan,
    // sehingga dua pembelian identik di hari yang sama tetap bisa diimpor sekali, dan impor ulang tidak menggandakan).
    const dates = valid.map((v) => v.data.date).sort();
    const existing = dates.length
      ? await prisma.transaction.findMany({
          where: { userId, date: { gte: toDbDate(dates[0]!), lte: toDbDate(dates[dates.length - 1]!) } },
          select: { date: true, type: true, amount: true, name: true, accountId: true },
        })
      : [];
    const have = new Map<string, number>();
    for (const t of existing) {
      const k = fingerprint(t.date.toISOString().slice(0, 10), t.type, Number(t.amount), t.name, t.accountId);
      have.set(k, (have.get(k) ?? 0) + 1);
    }
    const toInsert: Valid[] = [];
    let duplicates = 0;
    for (const v of valid) {
      const n = have.get(v.fp) ?? 0;
      if (n > 0) {
        have.set(v.fp, n - 1);
        duplicates++;
      } else toInsert.push(v);
    }

    if (!dryRun && toInsert.length) {
      await prisma.$transaction(
        async (tx) => {
          const names = [...new Set(toInsert.flatMap((v) => v.data.tags))];
          await tx.tag.createMany({ data: names.map((name) => ({ userId, name })), skipDuplicates: true });
          const tagId = new Map((await tx.tag.findMany({ where: { userId, name: { in: names } } })).map((t) => [t.name, t.id]));
          const rows = toInsert.map((v) => ({ id: randomUUID(), ...v.data }));
          const data = rows.map(({ tags: _t, amount, date, paymentMethod, ...rest }) => ({ ...rest, userId, amount: BigInt(amount), date: toDbDate(date), paymentMethod: paymentMethod as never }));
          for (let i = 0; i < data.length; i += 2000) await tx.transaction.createMany({ data: data.slice(i, i + 2000) });
          await tx.transactionTag.createMany({ data: rows.flatMap((r) => [...new Set(r.tags)].map((name) => ({ transactionId: r.id, tagId: tagId.get(name)! }))) });
        },
        { timeout: 60_000 },
      );
      await afterExpenseChange(userId, [...new Set(toInsert.filter((v) => v.data.type === 'EXPENSE').map((v) => v.data.date))], req.log);
    }

    return {
      dryRun,
      total: dataRows.length,
      imported: dryRun ? 0 : toInsert.length,
      ready: toInsert.length,
      duplicates,
      failed,
      preview: toInsert.slice(0, 20).map((v) => ({
        row: v.line,
        date: v.data.date,
        type: TYPE_LABEL[v.data.type],
        name: v.data.name,
        amount: v.data.amount,
        account: accounts.find((a) => a.id === v.data.accountId)!.name,
      })),
    };
  });
}
