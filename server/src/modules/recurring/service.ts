// Transaksi berulang & tagihan.
// - Mode AUTO: transaksi dibuat otomatis oleh penjadwal untuk setiap kejadian ≤ hari ini.
// - Mode REMINDER (tagihan): kejadian hanya dijadwalkan; pengguna menandai "dibayar" → transaksi dibuat saat itu.
// Unik (recurringId, occurrenceDate) di tabel transaksi menjamin satu kejadian tidak pernah tercatat dua kali,
// walaupun penjadwal berjalan berulang kali atau bersamaan.
import { z } from 'zod';
import { addDays, addMonths, diffDays, isValidISODate, todayJakarta } from '../../../../shared/dates.ts';
import { MAX_AMOUNT } from '../../../../shared/money.ts';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { isoDate, isoDateOrNull, toDbDate } from '../../lib/serialize.ts';
import { afterExpenseChange } from '../budgets/service.ts';
import { PaymentMethod } from '../transactions/service.ts';

const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');

export const RecurringBody = z
  .object({
    name: z.string().trim().min(1, 'Nama wajib diisi.').max(120, 'Nama maksimal 120 karakter.'),
    type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
    amount: z.number({ error: 'Nominal wajib diisi.' }).int('Nominal harus bilangan bulat rupiah.').positive('Nominal harus lebih dari 0.').max(MAX_AMOUNT, 'Nominal terlalu besar.'),
    accountId: z.uuid('Akun wajib dipilih.'),
    toAccountId: z.uuid().nullish(),
    categoryId: z.uuid().nullish(),
    subcategoryId: z.uuid().nullish(),
    paymentMethod: PaymentMethod.nullish(),
    note: z.string().trim().max(1000).nullish(),
    frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']),
    interval: z.number().int().min(1, 'Interval minimal 1.').max(365, 'Interval maksimal 365.').default(1),
    startDate: isoDateSchema,
    endDate: isoDateSchema.nullish(),
    mode: z.enum(['AUTO', 'REMINDER']).default('AUTO'),
    kind: z.enum(['SALARY', 'BILL', 'INSTALLMENT', 'SUBSCRIPTION', 'RENT', 'OTHER', 'ARISAN']).default('OTHER'),
    /** Arisan: jumlah anggota (= jumlah putaran) dan giliran pengguna menerima. */
    arisanMembers: z.number().int().min(2, 'Anggota minimal 2.').max(200, 'Anggota maksimal 200.').nullish(),
    arisanTurn: z.number().int().min(1).nullish(),
    isActive: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'TRANSFER') {
      if (!v.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Akun tujuan wajib dipilih.' });
      else if (v.toAccountId === v.accountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Akun tujuan harus berbeda dari akun asal.' });
    } else if (!v.categoryId) ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Kategori wajib dipilih.' });
    if (v.kind === 'ARISAN' && (!v.arisanMembers || !v.arisanTurn || v.arisanTurn > v.arisanMembers))
      ctx.addIssue({ code: 'custom', path: ['arisanTurn'], message: 'Giliran harus antara 1 dan jumlah anggota.' });
    if (v.endDate && v.endDate < v.startDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'Tanggal berakhir harus setelah tanggal mulai.' });
  });
export type RecurringInput = z.infer<typeof RecurringBody>;

export const recurringInclude = {
  account: { select: { id: true, name: true, color: true, icon: true } },
  toAccount: { select: { id: true, name: true, color: true, icon: true } },
  category: { select: { id: true, name: true, color: true, icon: true, type: true } },
  subcategory: { select: { id: true, name: true } },
} satisfies Prisma.RecurringTransactionInclude;
type Rec = Prisma.RecurringTransactionGetPayload<{ include: typeof recurringInclude }>;
type RecLike = { frequency: string; interval: number; startDate: Date | string; endDate: Date | string | null };

const asIso = (d: Date | string) => (typeof d === 'string' ? d : isoDate(d));
const MAX_OCCURRENCES = 1000;

/** Tanggal kejadian ke-n (n = 0 → tanggal mulai). Bulanan/tahunan selalu dihitung dari tanggal mulai agar tgl 31 tidak "bergeser". */
function nth(r: RecLike, n: number): string {
  const start = asIso(r.startDate);
  switch (r.frequency) {
    case 'DAILY':
      return addDays(start, n * r.interval);
    case 'WEEKLY':
      return addDays(start, n * 7 * r.interval);
    case 'MONTHLY':
      return addMonths(start, n * r.interval);
    default:
      return addMonths(start, n * 12 * r.interval);
  }
}

/** Semua tanggal kejadian di [from, to] (inklusif), dibatasi tanggal berakhir. */
export function occurrencesBetween(r: RecLike, from: string, to: string): string[] {
  const start = asIso(r.startDate);
  const end = r.endDate ? asIso(r.endDate) : null;
  const last = end && end < to ? end : to;
  if (last < start || last < from) return [];
  // Lompat langsung mendekati "from" agar rentang jauh dari tanggal mulai tetap cepat.
  let n = 0;
  if (from > start) {
    const days = diffDays(start, from);
    const approx =
      r.frequency === 'DAILY' ? days / r.interval : r.frequency === 'WEEKLY' ? days / (7 * r.interval) : r.frequency === 'MONTHLY' ? days / (31 * r.interval) : days / (366 * r.interval);
    n = Math.max(0, Math.floor(approx) - 1);
  }
  const out: string[] = [];
  for (let i = 0; i < MAX_OCCURRENCES * 4; i++, n++) {
    const d = nth(r, n);
    if (d > last) break;
    if (d >= from) out.push(d);
    if (out.length >= MAX_OCCURRENCES) break;
  }
  return out;
}

/** Kejadian berikutnya pada atau setelah tanggal tertentu (null bila sudah berakhir). */
export function nextOccurrence(r: RecLike, onOrAfter: string): string | null {
  return occurrencesBetween(r, onOrAfter, addDays(onOrAfter, 366 * r.interval + 1))[0] ?? null;
}

export async function validateRecurringRefs(userId: string, v: RecurringInput) {
  const acc = await prisma.account.findFirst({ where: { id: v.accountId, userId } });
  if (!acc) throw badRequest('Akun tidak ditemukan.');
  if (v.type === 'TRANSFER') {
    if (!(await prisma.account.findFirst({ where: { id: v.toAccountId!, userId } }))) throw badRequest('Akun tujuan tidak ditemukan.');
    return;
  }
  const cat = await prisma.category.findFirst({ where: { id: v.categoryId!, userId } });
  if (!cat) throw badRequest('Kategori tidak ditemukan.');
  if (cat.type !== v.type) throw badRequest(v.type === 'INCOME' ? 'Pilih kategori pemasukan.' : 'Pilih kategori pengeluaran.');
  if (v.subcategoryId && !(await prisma.subcategory.findFirst({ where: { id: v.subcategoryId, categoryId: cat.id } }))) throw badRequest('Subkategori tidak sesuai dengan kategori.');
}

export function recurringData(v: RecurringInput) {
  const transfer = v.type === 'TRANSFER';
  return {
    name: v.name,
    type: v.type,
    amount: BigInt(v.amount),
    accountId: v.accountId,
    toAccountId: transfer ? v.toAccountId! : null,
    categoryId: transfer ? null : v.categoryId!,
    subcategoryId: transfer ? null : (v.subcategoryId ?? null),
    paymentMethod: v.paymentMethod ?? null,
    note: v.note || null,
    frequency: v.frequency,
    interval: v.interval,
    startDate: toDbDate(v.startDate),
    endDate: v.endDate ? toDbDate(v.endDate) : null,
    mode: v.mode,
    kind: v.kind,
    arisanMembers: v.kind === 'ARISAN' ? v.arisanMembers! : null,
    arisanTurn: v.kind === 'ARISAN' ? v.arisanTurn! : null,
    isActive: v.isActive,
  };
}

export type OccurrenceStatus = 'PAID' | 'UPCOMING' | 'DUE_TODAY' | 'OVERDUE' | 'SKIPPED';

/** Status satu kejadian. Untuk mode AUTO, kejadian lampau yang belum tercatat = menunggu penjadwal. */
export function occurrenceStatus(date: string, paid: boolean, today: string): OccurrenceStatus {
  if (paid) return 'PAID';
  if (date === today) return 'DUE_TODAY';
  return date < today ? 'OVERDUE' : 'UPCOMING';
}

/**
 * Tanggal yang benar-benar ditagih: sejak jadwalnya terakhir diubah atau diaktifkan lagi (nextRunDate).
 * Tanpa ini, mengganti tanggal tagihan membuat bulan-bulan yang sudah dibayar di tanggal lama tampak terlambat.
 */
export const isBilled = (r: { nextRunDate: Date }, date: string) => date >= isoDate(r.nextRunDate);

export async function getOwnedRecurring(userId: string, id: string) {
  const r = await prisma.recurringTransaction.findFirst({ where: { id, userId }, include: recurringInclude });
  if (!r) throw notFound('Transaksi berulang tidak ditemukan.');
  return r;
}

export async function serializeRecurring(r: Rec, today = todayJakarta()) {
  // Kejadian yang belum dibayar sampai hari ini (khusus tagihan/pengingat) + kejadian berikutnya.
  const from = addDays(today, -90);
  const dates = r.isActive ? occurrencesBetween(r, from > asIso(r.startDate) ? from : asIso(r.startDate), today) : [];
  const paid = await prisma.transaction.findMany({
    where: { recurringId: r.id, occurrenceDate: { not: null } },
    select: { occurrenceDate: true },
    orderBy: { occurrenceDate: 'desc' },
    take: 400,
  });
  const paidSet = new Set(paid.map((p) => isoDate(p.occurrenceDate!)));
  const unpaid = r.mode === 'REMINDER' ? dates.filter((d) => isBilled(r, d) && !paidSet.has(d)) : [];
  let next = r.isActive ? nextOccurrence(r, addDays(today, 1)) : null;
  while (next && paidSet.has(next)) next = nextOccurrence(r, addDays(next, 1));
  return {
    id: r.id,
    name: r.name,
    type: r.type,
    amount: Number(r.amount),
    account: r.account,
    toAccount: r.toAccount,
    category: r.category,
    subcategory: r.subcategory,
    paymentMethod: r.paymentMethod,
    note: r.note,
    frequency: r.frequency,
    interval: r.interval,
    startDate: isoDate(r.startDate),
    endDate: isoDateOrNull(r.endDate),
    mode: r.mode,
    kind: r.kind,
    arisanMembers: r.arisanMembers,
    arisanTurn: r.arisanTurn,
    isActive: r.isActive,
    nextDate: unpaid[0] ?? (dates.includes(today) && !paidSet.has(today) ? today : next),
    unpaidDates: unpaid,
    lastPaidDate: paid[0] ? isoDate(paid[0].occurrenceDate!) : null,
    paidCount: paid.length,
  };
}

/** Data transaksi untuk satu kejadian. */
function txData(r: Rec | Prisma.RecurringTransactionGetPayload<object>, date: string, over: { amount?: number; accountId?: string; paidDate?: string } = {}) {
  return {
    userId: r.userId,
    type: r.type,
    name: r.name,
    amount: over.amount !== undefined ? BigInt(over.amount) : r.amount,
    date: toDbDate(over.paidDate ?? date),
    time: '00:00',
    accountId: over.accountId ?? r.accountId,
    toAccountId: r.toAccountId,
    categoryId: r.categoryId,
    subcategoryId: r.subcategoryId,
    paymentMethod: r.paymentMethod,
    note: r.note,
    status: 'COMPLETED' as const,
    recurringId: r.id,
    occurrenceDate: toDbDate(date),
  };
}

/**
 * Jalankan transaksi berulang mode AUTO sampai hari ini. Aman dijalankan berkali-kali (createMany skipDuplicates
 * pada unik (recurringId, occurrenceDate)). Mengembalikan jumlah transaksi yang benar-benar dibuat.
 */
export async function runRecurring(opts: { userId?: string; today?: string; log?: { error: (o: unknown, m: string) => void } } = {}) {
  const today = opts.today ?? todayJakarta();
  const due = await prisma.recurringTransaction.findMany({
    where: { isActive: true, mode: 'AUTO', nextRunDate: { lte: toDbDate(today) }, ...(opts.userId ? { userId: opts.userId } : {}) },
  });
  let created = 0;
  for (const r of due) {
    const dates = occurrencesBetween(r, isoDate(r.nextRunDate), today);
    if (dates.length) {
      const res = await prisma.transaction.createMany({ data: dates.map((d) => txData(r, d)), skipDuplicates: true });
      created += res.count;
      if (res.count && r.type === 'EXPENSE') await afterExpenseChange(r.userId, dates, opts.log);
    }
    const next = nextOccurrence(r, addDays(today, 1));
    await prisma.recurringTransaction.update({
      where: { id: r.id },
      data: next ? { nextRunDate: toDbDate(next) } : { nextRunDate: toDbDate(addDays(today, 1)), isActive: false },
    });
  }
  return created;
}

/** Tandai satu kejadian tagihan sebagai dibayar → transaksi dibuat. Idempoten per kejadian. */
export async function payOccurrence(userId: string, id: string, date: string, over: { amount?: number; accountId?: string; paidDate?: string }) {
  const r = await getOwnedRecurring(userId, id);
  if (!occurrencesBetween(r, date, date).length) throw badRequest('Tanggal tersebut bukan jadwal tagihan ini.');
  if (over.accountId && !(await prisma.account.findFirst({ where: { id: over.accountId, userId } }))) throw badRequest('Akun tidak ditemukan.');
  const existing = await prisma.transaction.findUnique({ where: { recurringId_occurrenceDate: { recurringId: id, occurrenceDate: toDbDate(date) } } });
  if (existing) return { transactionId: existing.id, created: false };
  // Dibayar sebelum jatuh tempo → uangnya keluar hari ini. Tanggal mendatang tidak mengurangi saldo.
  const today = todayJakarta();
  const paidDate = over.paidDate ?? (date > today ? today : date);
  try {
    const t = await prisma.transaction.create({ data: txData(r, date, { ...over, paidDate }) });
    // Pengingat untuk jadwal ini tidak relevan lagi setelah dibayar.
    await prisma.notification.deleteMany({ where: { userId, dedupeKey: { startsWith: `bill:${id}:${date}:` } } });
    if (r.type === 'EXPENSE') await afterExpenseChange(userId, [isoDate(t.date)]);
    return { transactionId: t.id, created: true };
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') {
      const t = await prisma.transaction.findUniqueOrThrow({ where: { recurringId_occurrenceDate: { recurringId: id, occurrenceDate: toDbDate(date) } } });
      return { transactionId: t.id, created: false };
    }
    throw e;
  }
}

/** Tanggal mulai penjadwal saat dibuat/diubah: kejadian pertama ≥ max(mulai, hari ini) untuk mode AUTO. */
export function initialNextRun(v: { frequency: string; interval: number; startDate: string; endDate?: string | null }, today = todayJakarta()) {
  const r = { ...v, endDate: v.endDate ?? null };
  // Kejadian lampau sejak tanggal mulai ikut dibuat (mis. gaji yang dicatat terlambat), maks. 1 tahun ke belakang.
  const floor = addDays(today, -366);
  const from = v.startDate > floor ? v.startDate : floor;
  return nextOccurrence(r, from) ?? v.startDate;
}

