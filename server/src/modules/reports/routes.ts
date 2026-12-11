import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { endOfMonth, formatDMY, isValidISODate, startOfMonth, todayJakarta } from '../../../../shared/dates.ts';
import { toCsv } from '../../lib/csv.ts';
import { buildWorkbook, type SheetSpec } from '../../lib/xlsx.ts';
import { buildReport, REPORT_TYPES, type Column, type Report } from './service.ts';

const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');
const csvList = z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.uuid())).optional();

const Query = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  categoryId: csvList,
  accountId: z.uuid().optional(),
});

function parse(req: { params: unknown; query: unknown }) {
  const { type } = z.object({ type: z.enum(REPORT_TYPES, { error: 'Jenis laporan tidak dikenal.' }) }).parse(req.params);
  const q = Query.parse(req.query);
  const today = todayJakarta();
  return { type, filters: { from: q.from ?? startOfMonth(today), to: q.to ?? endOfMonth(today), categoryId: q.categoryId, accountId: q.accountId } };
}

/** Nilai sel untuk berkas: uang & angka tetap angka (bisa dijumlah di Excel), persen & tanggal jadi teks rapi. */
function cellValue(v: unknown, c: Column): unknown {
  if (v === null || v === undefined) return '';
  if (c.format === 'percent' || c.format === 'change') return typeof v === 'number' ? `${c.format === 'change' && v > 0 ? '+' : ''}${v.toLocaleString('id-ID')}%` : '';
  if (c.format === 'date') return typeof v === 'string' && isValidISODate(v) ? formatDMY(v) : v;
  return v;
}
function summaryValue(s: Report['summary'][number]): unknown {
  if (s.value === null) return '';
  if (s.format === 'percent') return `${Number(s.value).toLocaleString('id-ID')}%`;
  return s.value;
}

export const TX_EXPORT_COLUMNS = [
  { header: 'Tanggal', key: 'date', width: 12 },
  { header: 'Jam', key: 'time', width: 8 },
  { header: 'Jenis', key: 'type', width: 13 },
  { header: 'Nama', key: 'name', width: 32 },
  { header: 'Nominal', key: 'amount', width: 16, money: true },
  { header: 'Akun', key: 'account', width: 18 },
  { header: 'Akun tujuan', key: 'toAccount', width: 18 },
  { header: 'Kategori', key: 'category', width: 22 },
  { header: 'Subkategori', key: 'subcategory', width: 20 },
  { header: 'Metode', key: 'paymentMethod', width: 12 },
  { header: 'Status', key: 'status', width: 10 },
  { header: 'Tag', key: 'tags', width: 18 },
  { header: 'Catatan', key: 'note', width: 32 },
];
export const TYPE_LABEL: Record<string, string> = { INCOME: 'Pemasukan', EXPENSE: 'Pengeluaran', TRANSFER: 'Transfer', ADJUSTMENT: 'Penyesuaian' };
export const METHOD_LABEL: Record<string, string> = { CASH: 'Tunai', DEBIT: 'Debit', CREDIT: 'Kredit', TRANSFER: 'Transfer', EWALLET: 'E-wallet', QRIS: 'QRIS', OTHER: 'Lainnya' };

type SerializedTx = NonNullable<Report['transactions']>[number];
export function txRow(t: SerializedTx) {
  return {
    date: formatDMY(t.date),
    time: t.time,
    type: TYPE_LABEL[t.type] ?? t.type,
    name: t.name,
    amount: t.type === 'ADJUSTMENT' ? t.amount * (t.adjustmentSign ?? 1) : t.amount,
    account: t.account.name,
    toAccount: t.toAccount?.name ?? '',
    category: t.category?.name ?? '',
    subcategory: t.subcategory?.name ?? '',
    paymentMethod: t.paymentMethod ? METHOD_LABEL[t.paymentMethod] : '',
    status: t.status === 'PENDING' ? 'Tertunda' : 'Selesai',
    tags: t.tags.join(', '),
    note: t.note ?? '',
  };
}

export function sendFile(reply: FastifyReply, body: string | Buffer, filename: string, mime: string) {
  return reply
    .header('Content-Type', mime)
    .header('Content-Disposition', `attachment; filename="${filename}"`)
    .header('Access-Control-Expose-Headers', 'Content-Disposition')
    .send(body);
}

export async function reportRoutes(app: FastifyInstance) {
  app.get('/reports/:type', async (req) => {
    const { type, filters } = parse(req);
    return { report: await buildReport(req.userId, type, filters) };
  });

  app.get('/reports/:type/export', async (req, reply) => {
    const { type, filters } = parse(req);
    const { format } = z.object({ format: z.enum(['csv', 'xlsx']).default('xlsx') }).parse(req.query);
    const r = await buildReport(req.userId, type, filters);
    const base = `${r.type}-${filters.from}_${filters.to}`;

    if (format === 'csv') {
      const rows: unknown[][] = [[r.title], [`Periode: ${r.period.label}`], [], ['Ringkasan', 'Nilai', 'Keterangan']];
      for (const s of r.summary) rows.push([s.label, summaryValue(s), s.hint ?? (s.changePct !== undefined && s.changePct !== null ? `${s.changePct > 0 ? '+' : ''}${s.changePct}% vs periode lalu` : '')]);
      if (r.table) {
        rows.push([], [r.table.title], r.table.columns.map((c) => c.label));
        for (const row of r.table.rows) rows.push(r.table.columns.map((c) => cellValue(row[c.key], c)));
        if (r.table.totals) rows.push(r.table.columns.map((c) => cellValue(r.table!.totals![c.key], c)));
      }
      if (r.transactions?.length) {
        rows.push([], ['Detail transaksi'], TX_EXPORT_COLUMNS.map((c) => c.header));
        for (const t of r.transactions) {
          const x = txRow(t) as Record<string, unknown>;
          rows.push(TX_EXPORT_COLUMNS.map((c) => x[c.key]));
        }
      }
      return sendFile(reply, toCsv(rows), `${base}.csv`, 'text/csv; charset=utf-8');
    }

    const sheets: SheetSpec[] = [
      {
        name: 'Ringkasan',
        title: `${r.title} · ${r.period.label}`,
        columns: [
          { header: 'Ringkasan', key: 'label', width: 34 },
          { header: 'Nilai', key: 'value', width: 18, money: true },
          { header: 'Periode lalu', key: 'previous', width: 18, money: true },
          { header: 'Perubahan', key: 'change', width: 12 },
          { header: 'Keterangan', key: 'hint', width: 40 },
        ],
        rows: r.summary.map((s) => ({
          label: s.label,
          value: s.format === 'money' || s.format === 'number' ? s.value : summaryValue(s),
          previous: s.previous ?? '',
          change: s.changePct === undefined || s.changePct === null ? '' : `${s.changePct > 0 ? '+' : ''}${s.changePct.toLocaleString('id-ID')}%`,
          hint: s.hint ?? '',
        })),
      },
    ];
    if (r.table) {
      const t = r.table;
      sheets.push({
        name: 'Tabel',
        title: t.title,
        columns: t.columns.map((c) => ({ header: c.label, key: c.key, money: c.format === 'money' })),
        rows: [...t.rows, ...(t.totals ? [t.totals] : [])].map((row) => Object.fromEntries(t.columns.map((c) => [c.key, cellValue(row[c.key], c)]))),
      });
    }
    if (r.transactions?.length) sheets.push({ name: 'Transaksi', columns: TX_EXPORT_COLUMNS, rows: r.transactions.map(txRow) });
    const buf = await buildWorkbook(sheets);
    return sendFile(reply, buf, `${base}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });
}
