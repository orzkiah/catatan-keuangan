// Laporan keuangan. Semua laporan memakai bentuk keluaran yang sama (ringkasan, grafik, tabel, detail transaksi)
// sehingga layar, export CSV/Excel, PDF, dan cetak memakai satu sumber angka.
// Aturan: hanya transaksi SELESAI yang dihitung; transfer tidak pernah masuk pemasukan/pengeluaran.
import {
  addDays,
  addMonths,
  diffDays,
  eachDay,
  endOfMonth,
  formatDMY,
  MONTHS_SHORT_ID,
  startOfMonth,
} from '../../../../shared/dates.ts';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { badRequest } from '../../lib/errors.ts';
import { isoDate, toDbDate } from '../../lib/serialize.ts';
import { accountBalances, dailyNetChanges } from '../../services/ledger.ts';
import { budgetStatus } from '../budgets/service.ts';
import { serializeDebt, debtInclude } from '../debts/service.ts';
import { goalInclude, summarizeGoal } from '../savings/service.ts';
import { serializeTx, txInclude } from '../transactions/service.ts';

export const REPORT_TYPES = ['income', 'expense', 'cashflow', 'balance', 'category', 'budget', 'savings', 'debts', 'account', 'summary'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_TITLE: Record<ReportType, string> = {
  income: 'Laporan Pemasukan',
  expense: 'Laporan Pengeluaran',
  cashflow: 'Laporan Arus Kas',
  balance: 'Laporan Saldo',
  category: 'Laporan per Kategori',
  budget: 'Laporan Anggaran',
  savings: 'Laporan Tabungan',
  debts: 'Laporan Utang & Piutang',
  account: 'Laporan per Akun',
  summary: 'Laporan Bulanan & Tahunan',
};

export type Filters = { from: string; to: string; categoryId?: string[]; accountId?: string };
type Fmt = 'money' | 'number' | 'percent' | 'text' | 'date' | 'change';
export type SummaryItem = { key: string; label: string; value: number | string | null; format: Fmt; previous?: number | null; changePct?: number | null; hint?: string };
export type Column = { key: string; label: string; format: Fmt; align?: 'left' | 'right' };
export type Chart =
  | { kind: 'bars'; series: { key: string; label: string; color: string }[]; points: { label: string; values: number[] }[] }
  | { kind: 'line'; points: { label: string; value: number }[] }
  | { kind: 'donut'; items: { label: string; value: number; color: string }[] };

export type Report = {
  type: ReportType;
  title: string;
  period: { from: string; to: string; label: string };
  previousPeriod: { from: string; to: string; label: string } | null;
  summary: SummaryItem[];
  chart: Chart | null;
  table: { title: string; columns: Column[]; rows: Record<string, unknown>[]; totals?: Record<string, unknown> } | null;
  transactions: ReturnType<typeof serializeTx>[] | null;
  transactionsTruncated: boolean;
};

const COLORS = { income: '#139A4B', expense: '#D92D3A', transfer: '#2563EB', saving: '#7339D6', warning: '#C96A00', primary: '#2D4BFF' };
const DETAIL_LIMIT = 500;

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
export const changePct = (now: number, before: number) => (before ? Math.round(((now - before) / Math.abs(before)) * 1000) / 10 : null);
const label = (from: string, to: string) => (from === to ? formatDMY(from) : `${formatDMY(from)} – ${formatDMY(to)}`);

/** Periode pembanding: bulan penuh → jumlah bulan yang sama sebelumnya; selain itu rentang sepanjang periode tepat sebelumnya. */
export function previousRange(from: string, to: string) {
  if (from === startOfMonth(from) && to === endOfMonth(to)) {
    const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
    const pFrom = addMonths(from, -months);
    return { from: pFrom, to: endOfMonth(addMonths(pFrom, months - 1)) };
  }
  const len = diffDays(from, to) + 1;
  const pTo = addDays(from, -1);
  return { from: addDays(pTo, -(len - 1)), to: pTo };
}

/** Kelompok waktu: harian bila ≤ 62 hari, selain itu bulanan. */
function buckets(from: string, to: string) {
  if (diffDays(from, to) <= 61) {
    return eachDay(from, to).map((d) => ({ key: d, label: `${Number(d.slice(8, 10))} ${MONTHS_SHORT_ID[Number(d.slice(5, 7)) - 1]}`, from: d, to: d }));
  }
  const out: { key: string; label: string; from: string; to: string }[] = [];
  for (let m = startOfMonth(from); m <= to; m = addMonths(m, 1)) {
    out.push({ key: m.slice(0, 7), label: `${MONTHS_SHORT_ID[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`, from: m < from ? from : m, to: endOfMonth(m) > to ? to : endOfMonth(m) });
  }
  return out;
}
const bucketKey = (date: string, daily: boolean) => (daily ? date : date.slice(0, 7));

type Tx = Prisma.TransactionGetPayload<{ include: typeof txInclude }>;

async function loadTx(userId: string, f: Filters, types: ('INCOME' | 'EXPENSE' | 'TRANSFER' | 'ADJUSTMENT')[], range = f) {
  const where: Prisma.TransactionWhereInput = {
    userId,
    status: 'COMPLETED',
    type: { in: types },
    date: { gte: toDbDate(range.from), lte: toDbDate(range.to) },
    ...(f.categoryId?.length ? { categoryId: { in: f.categoryId } } : {}),
    ...(f.accountId ? { OR: [{ accountId: f.accountId }, { toAccountId: f.accountId }] } : {}),
  };
  return prisma.transaction.findMany({ where, include: txInclude, orderBy: [{ date: 'desc' }, { time: 'desc' }, { createdAt: 'desc' }] });
}

const sum = (txs: Tx[], type?: string) => txs.filter((t) => !type || t.type === type).reduce((s, t) => s + Number(t.amount), 0);
const detail = (txs: Tx[]) => ({ transactions: txs.slice(0, DETAIL_LIMIT).map(serializeTx), transactionsTruncated: txs.length > DETAIL_LIMIT });

function seriesBy(txs: Tx[], f: Filters, types: string[]) {
  const bs = buckets(f.from, f.to);
  const daily = bs[0]?.key.length === 10;
  const map = new Map(bs.map((b) => [b.key, types.map(() => 0)]));
  for (const t of txs) {
    const i = types.indexOf(t.type);
    const v = map.get(bucketKey(isoDate(t.date), daily));
    if (i >= 0 && v) v[i]! += Number(t.amount);
  }
  return bs.map((b) => ({ label: b.label, key: b.key, from: b.from, to: b.to, values: map.get(b.key)! }));
}

function byCategory(txs: Tx[]) {
  const m = new Map<string, { name: string; color: string; total: number; count: number }>();
  for (const t of txs) {
    if (!t.category) continue;
    const e = m.get(t.category.id) ?? { name: t.category.name, color: t.category.color, total: 0, count: 0 };
    e.total += Number(t.amount);
    e.count += 1;
    m.set(t.category.id, e);
  }
  return [...m.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.total - a.total);
}

async function flowReport(userId: string, f: Filters, kind: 'INCOME' | 'EXPENSE'): Promise<Partial<Report>> {
  const prev = previousRange(f.from, f.to);
  const [txs, prevTxs] = await Promise.all([loadTx(userId, f, [kind]), loadTx(userId, f, [kind], prev)]);
  const total = sum(txs);
  const before = sum(prevTxs);
  const series = seriesBy(txs, f, [kind]);
  const cats = byCategory(txs);
  const prevCats = byCategory(prevTxs);
  const largest = txs.reduce<Tx | null>((m, t) => (!m || t.amount > m.amount ? t : m), null);
  const word = kind === 'INCOME' ? 'pemasukan' : 'pengeluaran';
  return {
    previousPeriod: { ...prev, label: label(prev.from, prev.to) },
    summary: [
      { key: 'total', label: `Total ${word}`, value: total, format: 'money', previous: before, changePct: changePct(total, before) },
      { key: 'count', label: 'Jumlah transaksi', value: txs.length, format: 'number' },
      { key: 'avg', label: series.length > 31 || series[0]?.key.length === 7 ? 'Rata-rata per bulan' : 'Rata-rata per hari', value: series.length ? Math.round(total / series.length) : 0, format: 'money' },
      { key: 'largest', label: `${kind === 'INCOME' ? 'Pemasukan' : 'Pengeluaran'} terbesar`, value: largest ? Number(largest.amount) : null, format: 'money', hint: largest ? `${largest.name} · ${formatDMY(isoDate(largest.date))}` : undefined },
    ],
    chart: { kind: 'bars', series: [{ key: kind, label: kind === 'INCOME' ? 'Pemasukan' : 'Pengeluaran', color: kind === 'INCOME' ? COLORS.income : COLORS.expense }], points: series.map((s) => ({ label: s.label, values: s.values })) },
    table: {
      title: `${kind === 'INCOME' ? 'Pemasukan' : 'Pengeluaran'} per kategori`,
      columns: [
        { key: 'category', label: 'Kategori', format: 'text' },
        { key: 'count', label: 'Transaksi', format: 'number', align: 'right' },
        { key: 'total', label: 'Total', format: 'money', align: 'right' },
        { key: 'share', label: 'Porsi', format: 'percent', align: 'right' },
        { key: 'previous', label: 'Periode lalu', format: 'money', align: 'right' },
        { key: 'change', label: 'Perubahan', format: 'change', align: 'right' },
      ],
      rows: cats.map((c) => {
        const p = prevCats.find((x) => x.id === c.id)?.total ?? 0;
        return { category: c.name, color: c.color, count: c.count, total: c.total, share: pct(c.total, total), previous: p, change: changePct(c.total, p) };
      }),
      totals: { category: 'Total', count: txs.length, total, share: total ? 100 : 0, previous: before, change: changePct(total, before) },
    },
    ...detail(txs),
  };
}

async function cashflowReport(userId: string, f: Filters): Promise<Partial<Report>> {
  const prev = previousRange(f.from, f.to);
  const [txs, prevTxs] = await Promise.all([loadTx(userId, f, ['INCOME', 'EXPENSE', 'TRANSFER']), loadTx(userId, f, ['INCOME', 'EXPENSE'], prev)]);
  const inc = sum(txs, 'INCOME');
  const exp = sum(txs, 'EXPENSE');
  const pInc = sum(prevTxs, 'INCOME');
  const pExp = sum(prevTxs, 'EXPENSE');
  const series = seriesBy(txs, f, ['INCOME', 'EXPENSE']);
  let running = 0;
  return {
    previousPeriod: { ...prev, label: label(prev.from, prev.to) },
    summary: [
      { key: 'income', label: 'Pemasukan', value: inc, format: 'money', previous: pInc, changePct: changePct(inc, pInc) },
      { key: 'expense', label: 'Pengeluaran', value: exp, format: 'money', previous: pExp, changePct: changePct(exp, pExp) },
      { key: 'net', label: 'Arus kas bersih', value: inc - exp, format: 'money', previous: pInc - pExp, changePct: changePct(inc - exp, pInc - pExp) },
      { key: 'transfer', label: 'Transfer antar-akun', value: sum(txs, 'TRANSFER'), format: 'money', hint: 'Tidak dihitung sebagai pemasukan/pengeluaran' },
    ],
    chart: {
      kind: 'bars',
      series: [
        { key: 'INCOME', label: 'Pemasukan', color: COLORS.income },
        { key: 'EXPENSE', label: 'Pengeluaran', color: COLORS.expense },
      ],
      points: series.map((s) => ({ label: s.label, values: s.values })),
    },
    table: {
      title: 'Arus kas per periode',
      columns: [
        { key: 'period', label: 'Periode', format: 'text' },
        { key: 'income', label: 'Pemasukan', format: 'money', align: 'right' },
        { key: 'expense', label: 'Pengeluaran', format: 'money', align: 'right' },
        { key: 'net', label: 'Bersih', format: 'money', align: 'right' },
        { key: 'cumulative', label: 'Kumulatif', format: 'money', align: 'right' },
      ],
      rows: series
        .filter((s) => s.values[0] || s.values[1] || series.length <= 31)
        .map((s) => {
          running += s.values[0]! - s.values[1]!;
          return { period: s.label, income: s.values[0], expense: s.values[1], net: s.values[0]! - s.values[1]!, cumulative: running };
        }),
      totals: { period: 'Total', income: inc, expense: exp, net: inc - exp, cumulative: inc - exp },
    },
    ...detail(txs),
  };
}

async function balanceReport(userId: string, f: Filters): Promise<Partial<Report>> {
  const [open, close, accounts, changes] = await Promise.all([
    accountBalances(userId, addDays(f.from, -1)),
    accountBalances(userId, f.to),
    prisma.account.findMany({ where: { userId, ...(f.accountId ? { id: f.accountId } : {}) }, orderBy: { createdAt: 'asc' } }),
    dailyNetChanges(userId, f.from, f.to, f.accountId),
  ]);
  const rows = accounts
    .map((a) => ({ account: a.name, color: a.color, archived: a.isArchived, opening: open.get(a.id) ?? 0, closing: close.get(a.id) ?? 0 }))
    .filter((r) => !r.archived || r.opening || r.closing)
    .map((r) => ({ ...r, change: r.closing - r.opening, changePct: changePct(r.closing, r.opening) }));
  const opening = rows.reduce((s, r) => s + r.opening, 0);
  const closing = rows.reduce((s, r) => s + r.closing, 0);
  const days = eachDay(f.from, f.to);
  const step = Math.max(1, Math.ceil(days.length / 60));
  let running = opening;
  const points: { label: string; value: number }[] = [];
  days.forEach((d, i) => {
    running += changes.get(d) ?? 0;
    if (i % step === 0 || i === days.length - 1) points.push({ label: `${Number(d.slice(8, 10))} ${MONTHS_SHORT_ID[Number(d.slice(5, 7)) - 1]}`, value: running });
  });
  const max = points.reduce((m, p) => Math.max(m, p.value), -Infinity);
  const min = points.reduce((m, p) => Math.min(m, p.value), Infinity);
  return {
    summary: [
      { key: 'opening', label: 'Saldo awal periode', value: opening, format: 'money' },
      { key: 'closing', label: 'Saldo akhir periode', value: closing, format: 'money', previous: opening, changePct: changePct(closing, opening) },
      { key: 'highest', label: 'Saldo tertinggi', value: points.length ? max : closing, format: 'money' },
      { key: 'lowest', label: 'Saldo terendah', value: points.length ? min : closing, format: 'money' },
    ],
    chart: { kind: 'line', points },
    table: {
      title: 'Saldo per akun',
      columns: [
        { key: 'account', label: 'Akun', format: 'text' },
        { key: 'opening', label: 'Saldo awal', format: 'money', align: 'right' },
        { key: 'closing', label: 'Saldo akhir', format: 'money', align: 'right' },
        { key: 'change', label: 'Perubahan', format: 'money', align: 'right' },
        { key: 'changePct', label: '%', format: 'change', align: 'right' },
      ],
      rows,
      totals: { account: 'Total', opening, closing, change: closing - opening, changePct: changePct(closing, opening) },
    },
  };
}

async function categoryReport(userId: string, f: Filters): Promise<Partial<Report>> {
  const prev = previousRange(f.from, f.to);
  const [txs, prevTxs] = await Promise.all([loadTx(userId, f, ['INCOME', 'EXPENSE']), loadTx(userId, f, ['INCOME', 'EXPENSE'], prev)]);
  const exp = txs.filter((t) => t.type === 'EXPENSE');
  const inc = txs.filter((t) => t.type === 'INCOME');
  const totalExp = sum(exp);
  const totalInc = sum(inc);
  const rows = (['EXPENSE', 'INCOME'] as const).flatMap((type) => {
    const cur = byCategory(txs.filter((t) => t.type === type));
    const before = byCategory(prevTxs.filter((t) => t.type === type));
    const total = type === 'EXPENSE' ? totalExp : totalInc;
    return cur.map((c) => {
      const p = before.find((x) => x.id === c.id)?.total ?? 0;
      return { category: c.name, color: c.color, type: type === 'EXPENSE' ? 'Pengeluaran' : 'Pemasukan', count: c.count, total: c.total, share: pct(c.total, total), previous: p, change: changePct(c.total, p) };
    });
  });
  const top = byCategory(exp);
  return {
    previousPeriod: { ...prev, label: label(prev.from, prev.to) },
    summary: [
      { key: 'expense', label: 'Total pengeluaran', value: totalExp, format: 'money' },
      { key: 'income', label: 'Total pemasukan', value: totalInc, format: 'money' },
      { key: 'top', label: 'Kategori pengeluaran terbesar', value: top[0]?.total ?? null, format: 'money', hint: top[0] ? `${top[0].name} · ${pct(top[0].total, totalExp).toLocaleString('id-ID')}%` : undefined },
      { key: 'categories', label: 'Kategori terpakai', value: rows.length, format: 'number' },
    ],
    chart: { kind: 'donut', items: top.slice(0, 8).map((c) => ({ label: c.name, value: c.total, color: c.color })) },
    table: {
      title: 'Rincian per kategori',
      columns: [
        { key: 'category', label: 'Kategori', format: 'text' },
        { key: 'type', label: 'Jenis', format: 'text' },
        { key: 'count', label: 'Transaksi', format: 'number', align: 'right' },
        { key: 'total', label: 'Total', format: 'money', align: 'right' },
        { key: 'share', label: 'Porsi', format: 'percent', align: 'right' },
        { key: 'previous', label: 'Periode lalu', format: 'money', align: 'right' },
        { key: 'change', label: 'Perubahan', format: 'change', align: 'right' },
      ],
      rows,
    },
    ...detail(txs),
  };
}

async function budgetReport(userId: string, f: Filters): Promise<Partial<Report>> {
  const months: string[] = [];
  for (let m = startOfMonth(f.from); m <= f.to && months.length < 24; m = addMonths(m, 1)) months.push(m.slice(0, 7));
  const statuses = await Promise.all(months.map((m) => budgetStatus(userId, m)));
  const rows = statuses.map((s) => ({
    month: `${MONTHS_SHORT_ID[Number(s.month.slice(5, 7)) - 1]} ${s.month.slice(0, 4)}`,
    limit: s.budget?.limit ?? null,
    spent: s.expense,
    remaining: s.budget ? s.budget.remaining : null,
    percentage: s.budget ? s.budget.percentage : null,
    status: !s.budget ? 'Tanpa anggaran' : s.budget.percentage >= 100 ? 'Melebihi' : s.budget.percentage >= 75 ? 'Hampir habis' : 'Aman',
  }));
  const withBudget = statuses.filter((s) => s.budget);
  const limit = withBudget.reduce((a, s) => a + s.budget!.limit, 0);
  const spent = withBudget.reduce((a, s) => a + s.budget!.spent, 0);
  // Rincian kategori untuk bulan terakhir yang memiliki anggaran
  const last = [...withBudget].pop();
  return {
    summary: [
      { key: 'limit', label: 'Total anggaran', value: limit, format: 'money', hint: `${withBudget.length} dari ${months.length} bulan memiliki anggaran` },
      { key: 'spent', label: 'Total terpakai', value: spent, format: 'money' },
      { key: 'percentage', label: 'Pemakaian', value: pct(spent, limit), format: 'percent' },
      { key: 'over', label: 'Bulan melebihi anggaran', value: withBudget.filter((s) => s.budget!.percentage >= 100).length, format: 'number' },
    ],
    chart:
      months.length > 1
        ? {
            kind: 'bars',
            series: [
              { key: 'limit', label: 'Anggaran', color: COLORS.primary },
              { key: 'spent', label: 'Terpakai', color: COLORS.expense },
            ],
            points: statuses.map((s, i) => ({ label: rows[i]!.month, values: [s.budget?.limit ?? 0, s.expense] })),
          }
        : last
          ? {
              kind: 'bars',
              series: [
                { key: 'limit', label: 'Batas', color: COLORS.primary },
                { key: 'spent', label: 'Terpakai', color: COLORS.expense },
              ],
              points: last.budget!.categories.map((c) => ({ label: c.category.name, values: [c.limit, c.spent] })),
            }
          : null,
    table:
      months.length > 1 || !last
        ? {
            title: 'Anggaran per bulan',
            columns: [
              { key: 'month', label: 'Bulan', format: 'text' },
              { key: 'limit', label: 'Anggaran', format: 'money', align: 'right' },
              { key: 'spent', label: 'Pengeluaran', format: 'money', align: 'right' },
              { key: 'remaining', label: 'Sisa', format: 'money', align: 'right' },
              { key: 'percentage', label: 'Pemakaian', format: 'percent', align: 'right' },
              { key: 'status', label: 'Status', format: 'text' },
            ],
            rows,
          }
        : {
            title: `Anggaran per kategori · ${rows[0]!.month}`,
            columns: [
              { key: 'category', label: 'Kategori', format: 'text' },
              { key: 'limit', label: 'Batas', format: 'money', align: 'right' },
              { key: 'spent', label: 'Terpakai', format: 'money', align: 'right' },
              { key: 'remaining', label: 'Sisa', format: 'money', align: 'right' },
              { key: 'percentage', label: 'Pemakaian', format: 'percent', align: 'right' },
            ],
            rows: last.budget!.categories.map((c) => ({ category: c.category.name, color: c.category.color, limit: c.limit, spent: c.spent, remaining: c.remaining, percentage: c.percentage })),
            totals: { category: 'Anggaran total', limit: last.budget!.limit, spent: last.budget!.spent, remaining: last.budget!.remaining, percentage: last.budget!.percentage },
          },
  };
}

async function savingsReport(userId: string, f: Filters): Promise<Partial<Report>> {
  const goals = await prisma.savingsGoal.findMany({ where: { userId }, include: goalInclude, orderBy: { createdAt: 'asc' } });
  const entries = await prisma.savingsTransaction.findMany({
    where: { goal: { userId }, date: { gte: toDbDate(f.from), lte: toDbDate(f.to) } },
  });
  const summaries = await Promise.all(goals.map((g) => summarizeGoal(g, f.to)));
  const rows = summaries.map((g) => {
    const mine = entries.filter((e) => e.goalId === g.id);
    const dep = mine.filter((e) => e.kind === 'DEPOSIT').reduce((s, e) => s + Number(e.amount), 0);
    const wd = mine.filter((e) => e.kind === 'WITHDRAW').reduce((s, e) => s + Number(e.amount), 0);
    return {
      goal: g.name,
      color: g.color,
      target: g.targetAmount,
      collected: g.collected,
      percentage: g.percentage,
      deposits: dep,
      withdrawals: wd,
      deadline: g.deadline,
      status: g.status === 'ACHIEVED' ? 'Tercapai' : g.status === 'ARCHIVED' ? 'Diarsipkan' : 'Berjalan',
    };
  });
  const dep = rows.reduce((s, r) => s + r.deposits, 0);
  const wd = rows.reduce((s, r) => s + r.withdrawals, 0);
  return {
    summary: [
      { key: 'collected', label: 'Total terkumpul (saat ini)', value: rows.reduce((s, r) => s + r.collected, 0), format: 'money' },
      { key: 'deposits', label: 'Setoran dalam periode', value: dep, format: 'money' },
      { key: 'withdrawals', label: 'Penarikan dalam periode', value: wd, format: 'money' },
      { key: 'net', label: 'Tabungan bersih periode', value: dep - wd, format: 'money' },
    ],
    chart: { kind: 'donut', items: rows.filter((r) => r.collected > 0).map((r) => ({ label: r.goal, value: r.collected, color: r.color })) },
    table: {
      title: 'Target tabungan',
      columns: [
        { key: 'goal', label: 'Target', format: 'text' },
        { key: 'target', label: 'Target', format: 'money', align: 'right' },
        { key: 'collected', label: 'Terkumpul', format: 'money', align: 'right' },
        { key: 'percentage', label: 'Progres', format: 'percent', align: 'right' },
        { key: 'deposits', label: 'Setor (periode)', format: 'money', align: 'right' },
        { key: 'withdrawals', label: 'Tarik (periode)', format: 'money', align: 'right' },
        { key: 'deadline', label: 'Tenggat', format: 'date' },
        { key: 'status', label: 'Status', format: 'text' },
      ],
      rows,
    },
  };
}

async function debtsReport(userId: string, f: Filters): Promise<Partial<Report>> {
  const debts = await prisma.debt.findMany({ where: { userId }, include: debtInclude, orderBy: { createdAt: 'asc' } });
  const rows = debts.map((d) => {
    const s = serializeDebt(d, f.to);
    const inPeriod = d.payments
      .filter((p) => p.status === 'PAID' && p.paidAt && isoDate(p.paidAt) >= f.from && isoDate(p.paidAt) <= f.to)
      .reduce((a, p) => a + Number(p.amount), 0);
    return {
      kind: s.kind === 'PAYABLE' ? 'Utang' : 'Piutang',
      rawKind: s.kind,
      counterparty: s.counterparty,
      principal: s.principal,
      paid: s.paid,
      remaining: s.remaining,
      paidInPeriod: inPeriod,
      dueDate: s.dueDate,
      status: s.status === 'PAID' ? 'Lunas' : s.status === 'OVERDUE' ? 'Terlambat' : 'Berjalan',
    };
  });
  const payable = rows.filter((r) => r.rawKind === 'PAYABLE');
  const receivable = rows.filter((r) => r.rawKind === 'RECEIVABLE');
  const tot = (rs: typeof rows, k: 'remaining' | 'paidInPeriod') => rs.reduce((s, r) => s + r[k], 0);
  return {
    summary: [
      { key: 'payable', label: 'Sisa utang', value: tot(payable, 'remaining'), format: 'money' },
      { key: 'receivable', label: 'Sisa piutang', value: tot(receivable, 'remaining'), format: 'money' },
      { key: 'paid', label: 'Utang dibayar (periode)', value: tot(payable, 'paidInPeriod'), format: 'money' },
      { key: 'received', label: 'Piutang diterima (periode)', value: tot(receivable, 'paidInPeriod'), format: 'money' },
    ],
    chart: {
      kind: 'donut',
      items: [
        { label: 'Sisa utang', value: tot(payable, 'remaining'), color: COLORS.expense },
        { label: 'Sisa piutang', value: tot(receivable, 'remaining'), color: COLORS.income },
      ].filter((i) => i.value > 0),
    },
    table: {
      title: 'Daftar utang & piutang',
      columns: [
        { key: 'kind', label: 'Jenis', format: 'text' },
        { key: 'counterparty', label: 'Pihak', format: 'text' },
        { key: 'principal', label: 'Pokok', format: 'money', align: 'right' },
        { key: 'paid', label: 'Dibayar', format: 'money', align: 'right' },
        { key: 'remaining', label: 'Sisa', format: 'money', align: 'right' },
        { key: 'paidInPeriod', label: 'Bayar (periode)', format: 'money', align: 'right' },
        { key: 'dueDate', label: 'Jatuh tempo', format: 'date' },
        { key: 'status', label: 'Status', format: 'text' },
      ],
      rows: rows.map(({ rawKind: _r, ...r }) => r),
    },
  };
}

async function accountReport(userId: string, f: Filters): Promise<Partial<Report>> {
  const [open, close, accounts, txs] = await Promise.all([
    accountBalances(userId, addDays(f.from, -1)),
    accountBalances(userId, f.to),
    prisma.account.findMany({ where: { userId, ...(f.accountId ? { id: f.accountId } : {}) }, orderBy: { createdAt: 'asc' } }),
    loadTx(userId, { ...f, categoryId: undefined }, ['INCOME', 'EXPENSE', 'TRANSFER', 'ADJUSTMENT']),
  ]);
  const rows = accounts
    .map((a) => {
      const mine = txs.filter((t) => t.accountId === a.id || t.toAccountId === a.id);
      const v = { income: 0, expense: 0, transferIn: 0, transferOut: 0, adjustment: 0 };
      for (const t of mine) {
        const amt = Number(t.amount);
        if (t.type === 'INCOME') v.income += amt;
        else if (t.type === 'EXPENSE') v.expense += amt;
        else if (t.type === 'ADJUSTMENT') v.adjustment += amt * (t.adjustmentSign ?? 1);
        else if (t.toAccountId === a.id) v.transferIn += amt;
        else v.transferOut += amt;
      }
      return { account: a.name, color: a.color, archived: a.isArchived, opening: open.get(a.id) ?? 0, ...v, closing: close.get(a.id) ?? 0, count: mine.length };
    })
    .filter((r) => !r.archived || r.count || r.opening || r.closing);
  const t = (k: 'opening' | 'income' | 'expense' | 'transferIn' | 'transferOut' | 'adjustment' | 'closing') => rows.reduce((s, r) => s + r[k], 0);
  return {
    summary: [
      { key: 'accounts', label: 'Jumlah akun', value: rows.length, format: 'number' },
      { key: 'opening', label: 'Saldo awal', value: t('opening'), format: 'money' },
      { key: 'closing', label: 'Saldo akhir', value: t('closing'), format: 'money', previous: t('opening'), changePct: changePct(t('closing'), t('opening')) },
      { key: 'transfer', label: 'Transfer antar-akun', value: t('transferIn'), format: 'money' },
    ],
    chart: {
      kind: 'bars',
      series: [
        { key: 'in', label: 'Masuk', color: COLORS.income },
        { key: 'out', label: 'Keluar', color: COLORS.expense },
      ],
      points: rows.map((r) => ({ label: r.account, values: [r.income + r.transferIn, r.expense + r.transferOut] })),
    },
    table: {
      title: 'Mutasi per akun',
      columns: [
        { key: 'account', label: 'Akun', format: 'text' },
        { key: 'opening', label: 'Saldo awal', format: 'money', align: 'right' },
        { key: 'income', label: 'Pemasukan', format: 'money', align: 'right' },
        { key: 'expense', label: 'Pengeluaran', format: 'money', align: 'right' },
        { key: 'transferIn', label: 'Transfer masuk', format: 'money', align: 'right' },
        { key: 'transferOut', label: 'Transfer keluar', format: 'money', align: 'right' },
        { key: 'adjustment', label: 'Penyesuaian', format: 'money', align: 'right' },
        { key: 'closing', label: 'Saldo akhir', format: 'money', align: 'right' },
      ],
      rows,
      totals: { account: 'Total', opening: t('opening'), income: t('income'), expense: t('expense'), transferIn: t('transferIn'), transferOut: t('transferOut'), adjustment: t('adjustment'), closing: t('closing') },
    },
    ...detail(txs),
  };
}

/** Laporan bulanan/tahunan sesuai format spesifikasi. */
async function summaryReport(userId: string, f: Filters): Promise<Partial<Report>> {
  const prev = previousRange(f.from, f.to);
  const [txs, prevTxs, close, savingsEntries, prevSavings] = await Promise.all([
    loadTx(userId, f, ['INCOME', 'EXPENSE', 'TRANSFER']),
    loadTx(userId, f, ['INCOME', 'EXPENSE', 'TRANSFER'], prev),
    accountBalances(userId, f.to),
    prisma.savingsTransaction.findMany({ where: { goal: { userId }, date: { gte: toDbDate(f.from), lte: toDbDate(f.to) } } }),
    prisma.savingsTransaction.findMany({ where: { goal: { userId }, date: { gte: toDbDate(prev.from), lte: toDbDate(prev.to) } } }),
  ]);
  const savedOf = (es: typeof savingsEntries) => es.reduce((s, e) => s + (e.kind === 'DEPOSIT' ? 1 : -1) * Number(e.amount), 0);
  const inc = sum(txs, 'INCOME');
  const exp = sum(txs, 'EXPENSE');
  const pInc = sum(prevTxs, 'INCOME');
  const pExp = sum(prevTxs, 'EXPENSE');
  const saved = savedOf(savingsEntries);
  const pSaved = savedOf(prevSavings);
  const closing = f.accountId ? (close.get(f.accountId) ?? 0) : [...close.values()].reduce((s, v) => s + v, 0);
  const topCat = byCategory(txs.filter((t) => t.type === 'EXPENSE'))[0];
  const biggest = (type: string) => txs.filter((t) => t.type === type).reduce<Tx | null>((m, t) => (!m || t.amount > m.amount ? t : m), null);
  const bigExp = biggest('EXPENSE');
  const bigInc = biggest('INCOME');
  const transfers = sum(txs, 'TRANSFER');
  const pTransfers = sum(prevTxs, 'TRANSFER');

  // Rincian per bulan (berguna untuk laporan tahunan)
  const months: { key: string; label: string; from: string; to: string }[] = [];
  for (let m = startOfMonth(f.from); m <= f.to && months.length < 36; m = addMonths(m, 1)) {
    months.push({ key: m.slice(0, 7), label: `${MONTHS_SHORT_ID[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`, from: m, to: endOfMonth(m) });
  }
  const monthRows = months.map((m) => {
    const mt = txs.filter((t) => isoDate(t.date).startsWith(m.key));
    const ms = savingsEntries.filter((e) => isoDate(e.date).startsWith(m.key));
    const i = sum(mt, 'INCOME');
    const e = sum(mt, 'EXPENSE');
    return { month: m.label, income: i, expense: e, net: i - e, savings: savedOf(ms), transfer: sum(mt, 'TRANSFER') };
  });

  return {
    previousPeriod: { ...prev, label: label(prev.from, prev.to) },
    summary: [
      { key: 'income', label: 'Total pemasukan', value: inc, format: 'money', previous: pInc, changePct: changePct(inc, pInc) },
      { key: 'expense', label: 'Total pengeluaran', value: exp, format: 'money', previous: pExp, changePct: changePct(exp, pExp) },
      { key: 'savings', label: 'Total tabungan (setor − tarik)', value: saved, format: 'money', previous: pSaved, changePct: changePct(saved, pSaved) },
      { key: 'transfer', label: 'Total transfer', value: transfers, format: 'money', previous: pTransfers, changePct: changePct(transfers, pTransfers) },
      { key: 'closing', label: 'Saldo akhir', value: closing, format: 'money', hint: `Per ${formatDMY(f.to)}` },
      { key: 'topCategory', label: 'Kategori pengeluaran terbesar', value: topCat?.total ?? null, format: 'money', hint: topCat ? `${topCat.name} · ${pct(topCat.total, exp).toLocaleString('id-ID')}%` : 'Belum ada pengeluaran' },
      { key: 'biggestExpense', label: 'Pengeluaran terbesar', value: bigExp ? Number(bigExp.amount) : null, format: 'money', hint: bigExp ? `${bigExp.name} · ${formatDMY(isoDate(bigExp.date))}` : 'Belum ada pengeluaran' },
      { key: 'biggestIncome', label: 'Pemasukan terbesar', value: bigInc ? Number(bigInc.amount) : null, format: 'money', hint: bigInc ? `${bigInc.name} · ${formatDMY(isoDate(bigInc.date))}` : 'Belum ada pemasukan' },
    ],
    chart:
      months.length > 1
        ? {
            kind: 'bars',
            series: [
              { key: 'income', label: 'Pemasukan', color: COLORS.income },
              { key: 'expense', label: 'Pengeluaran', color: COLORS.expense },
            ],
            points: monthRows.map((r) => ({ label: r.month.slice(0, 3), values: [r.income, r.expense] })),
          }
        : {
            kind: 'bars',
            series: [
              { key: 'now', label: 'Periode ini', color: COLORS.primary },
              { key: 'prev', label: 'Periode lalu', color: '#9AA6D8' },
            ],
            points: [
              { label: 'Pemasukan', values: [inc, pInc] },
              { label: 'Pengeluaran', values: [exp, pExp] },
              { label: 'Tabungan', values: [Math.max(0, saved), Math.max(0, pSaved)] },
            ],
          },
    table:
      months.length > 1
        ? {
            title: 'Rincian per bulan',
            columns: [
              { key: 'month', label: 'Bulan', format: 'text' },
              { key: 'income', label: 'Pemasukan', format: 'money', align: 'right' },
              { key: 'expense', label: 'Pengeluaran', format: 'money', align: 'right' },
              { key: 'net', label: 'Bersih', format: 'money', align: 'right' },
              { key: 'savings', label: 'Tabungan', format: 'money', align: 'right' },
              { key: 'transfer', label: 'Transfer', format: 'money', align: 'right' },
            ],
            rows: monthRows,
            totals: { month: 'Total', income: inc, expense: exp, net: inc - exp, savings: saved, transfer: transfers },
          }
        : {
            title: 'Perbandingan dengan periode sebelumnya',
            columns: [
              { key: 'item', label: 'Pos', format: 'text' },
              { key: 'now', label: 'Periode ini', format: 'money', align: 'right' },
              { key: 'prev', label: 'Periode lalu', format: 'money', align: 'right' },
              { key: 'change', label: 'Perubahan', format: 'change', align: 'right' },
            ],
            rows: [
              { item: 'Pemasukan', now: inc, prev: pInc, change: changePct(inc, pInc) },
              { item: 'Pengeluaran', now: exp, prev: pExp, change: changePct(exp, pExp) },
              { item: 'Arus bersih', now: inc - exp, prev: pInc - pExp, change: changePct(inc - exp, pInc - pExp) },
              { item: 'Tabungan', now: saved, prev: pSaved, change: changePct(saved, pSaved) },
              { item: 'Transfer', now: transfers, prev: pTransfers, change: changePct(transfers, pTransfers) },
            ],
          },
    ...detail(txs),
  };
}

export async function buildReport(userId: string, type: ReportType, f: Filters): Promise<Report> {
  if (f.from > f.to) throw badRequest('Tanggal awal harus sebelum tanggal akhir.');
  if (diffDays(f.from, f.to) > 366 * 3) throw badRequest('Rentang laporan maksimal 3 tahun.');
  if (f.accountId && !(await prisma.account.findFirst({ where: { id: f.accountId, userId } }))) throw badRequest('Akun tidak ditemukan.');
  if (f.categoryId?.length) {
    const n = await prisma.category.count({ where: { id: { in: f.categoryId }, userId } });
    if (n !== f.categoryId.length) throw badRequest('Kategori tidak ditemukan.');
  }
  const builders: Record<ReportType, (u: string, f: Filters) => Promise<Partial<Report>>> = {
    income: (u, x) => flowReport(u, x, 'INCOME'),
    expense: (u, x) => flowReport(u, x, 'EXPENSE'),
    cashflow: cashflowReport,
    balance: balanceReport,
    category: categoryReport,
    budget: budgetReport,
    savings: savingsReport,
    debts: debtsReport,
    account: accountReport,
    summary: summaryReport,
  };
  const r = await builders[type](userId, f);
  return {
    type,
    title: REPORT_TITLE[type],
    period: { from: f.from, to: f.to, label: label(f.from, f.to) },
    previousPeriod: r.previousPeriod ?? null,
    summary: r.summary ?? [],
    chart: r.chart ?? null,
    table: r.table ?? null,
    transactions: r.transactions ?? null,
    transactionsTruncated: r.transactionsTruncated ?? false,
  };
}
