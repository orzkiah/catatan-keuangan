import { formatDMY, isValidISODate } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import type { ReportFormat } from '@/lib/types';

/** Format satu nilai laporan untuk ditampilkan (layar, PDF, cetak). */
export function formatValue(v: unknown, f: ReportFormat): string {
  if (v === null || v === undefined || v === '') return '–';
  if (f === 'money') return formatRupiah(Number(v));
  if (f === 'number') return Number(v).toLocaleString('id-ID');
  if (f === 'percent') return `${Number(v).toLocaleString('id-ID')}%`;
  if (f === 'change') {
    const n = Number(v);
    return `${n > 0 ? '+' : ''}${n.toLocaleString('id-ID')}%`;
  }
  if (f === 'date') return typeof v === 'string' && isValidISODate(v) ? formatDMY(v) : String(v);
  return String(v);
}

/** Naik/turun itu baik atau buruk? Pengeluaran naik = buruk. */
export function changeTone(key: string, pct: number): 'income' | 'expense' | 'neutral' {
  if (pct === 0) return 'neutral';
  const badWhenUp = /expense|biggestExpense|topCategory|payable|spent|percentage/.test(key);
  const good = badWhenUp ? pct < 0 : pct > 0;
  return good ? 'income' : 'expense';
}
