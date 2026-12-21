import {
  addDays,
  addMonths,
  endOfWeek,
  endOfYear,
  formatDMY,
  formatMonthYear,
  formatShort,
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

/** Tanggal gajian pengguna: "bulan" dimulai tanggal ini (1 = bulan kalender). Diatur dari profil saat masuk. */
let cycleDay = 1;
export function setCycleDay(day: number | null | undefined) {
  cycleDay = day && day >= 1 && day <= 28 ? Math.floor(day) : 1;
}

/** Awal periode gajian yang memuat tanggal ini, mis. gajian tgl 25 → 21 Des masuk periode 25 Nov. */
export function cycleStart(date: ISODate, day = cycleDay): ISODate {
  const start = addDays(startOfMonth(date), day - 1);
  return date >= start ? start : addMonths(start, -1);
}

export function cycleEnd(date: ISODate, day = cycleDay): ISODate {
  return addDays(addMonths(cycleStart(date, day), 1), -1);
}

/** Rentang tanggal sebuah preset, relatif terhadap "hari ini" (Asia/Jakarta). */
export function periodRange(preset: Exclude<PeriodPreset, 'custom'>, today: ISODate): Period {
  switch (preset) {
    case 'today':
      return { preset, from: today, to: today };
    case 'week':
      return { preset, from: startOfWeek(today), to: endOfWeek(today) };
    case 'month':
      return { preset, from: cycleStart(today), to: cycleEnd(today) };
    case 'lastMonth': {
      const m = addMonths(cycleStart(today), -1);
      return { preset, from: m, to: cycleEnd(m) };
    }
    case 'last3':
      return { preset, from: addMonths(cycleStart(today), -2), to: cycleEnd(today) };
    case 'last6':
      return { preset, from: addMonths(cycleStart(today), -5), to: cycleEnd(today) };
    case 'year':
      return { preset, from: startOfYear(today), to: endOfYear(today) };
  }
}

export function describePeriod(p: Period): string {
  if (p.preset === 'month' || p.preset === 'lastMonth') return cycleDay === 1 ? formatMonthYear(p.from) : `${formatShort(p.from)} – ${formatShort(p.to)}`;
  if (p.from === p.to) return formatDMY(p.from);
  return `${formatDMY(p.from)} – ${formatDMY(p.to)}`;
}
