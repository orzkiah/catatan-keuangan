import { badRequest } from './errors.ts';
import { isValidISODate } from '../../../shared/dates.ts';

/** BigInt rupiah → number (aman hingga 9 kuadriliun). */
export const num = (v: bigint | number | null | undefined): number => (v === null || v === undefined ? 0 : Number(v));
export const numOrNull = (v: bigint | null | undefined): number | null => (v === null || v === undefined ? null : Number(v));

/** Kolom @db.Date dibaca Prisma sebagai Date tengah malam UTC → "YYYY-MM-DD". */
export const isoDate = (d: Date): string => d.toISOString().slice(0, 10);
export const isoDateOrNull = (d: Date | null | undefined): string | null => (d ? isoDate(d) : null);

/** "YYYY-MM-DD" → Date untuk kolom @db.Date */
export function toDbDate(value: string): Date {
  if (!isValidISODate(value)) throw badRequest(`Tanggal tidak valid: ${value}`);
  return new Date(`${value}T00:00:00.000Z`);
}
