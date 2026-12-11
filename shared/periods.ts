import {
  addMonths,
  endOfMonth,
  endOfWeek,
  endOfYear,
  formatDMY,
  formatMonthYear,
  startOfMonth,
  startOfWeek,
  startOfYear,
  type ISODate,
} from './dates.ts';

export type PeriodPreset = 'today' | 'week' | 'month' | 'lastMonth' | 'last3' | 'last6' | 'year' | 'custom';

export const PERIOD_LABEL: Record<PeriodPreset, string> = {
  today: 'Hari ini',
  week: 'Minggu ini',
  month: 'Bulan ini',
  lastMonth: 'Bulan lalu',
  last3: '3 bulan terakhir',
  last6: '6 bulan terakhir',
  year: 'Tahun ini',
  custom: 'Pilih tanggal',
};

export type Period = { preset: PeriodPreset; from: ISODate; to: ISODate };

/** Rentang tanggal sebuah preset, relatif terhadap "hari ini" (Asia/Jakarta). */
export function periodRange(preset: Exclude<PeriodPreset, 'custom'>, today: ISODate): Period {
  switch (preset) {
    case 'today':
      return { preset, from: today, to: today };
    case 'week':
      return { preset, from: startOfWeek(today), to: endOfWeek(today) };
    case 'month':
      return { preset, from: startOfMonth(today), to: endOfMonth(today) };
    case 'lastMonth': {
      const m = addMonths(startOfMonth(today), -1);
      return { preset, from: m, to: endOfMonth(m) };
    }
    case 'last3':
      return { preset, from: addMonths(startOfMonth(today), -2), to: endOfMonth(today) };
    case 'last6':
      return { preset, from: addMonths(startOfMonth(today), -5), to: endOfMonth(today) };
    case 'year':
      return { preset, from: startOfYear(today), to: endOfYear(today) };
  }
}

export function describePeriod(p: Period): string {
  if (p.preset === 'month' || p.preset === 'lastMonth') return formatMonthYear(p.from);
  if (p.from === p.to) return formatDMY(p.from);
  return `${formatDMY(p.from)} – ${formatDMY(p.to)}`;
}
