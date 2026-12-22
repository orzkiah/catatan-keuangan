import type { ThemeColors } from '@/theme/tokens';

/** Warna progres anggaran: biru aman, oranye mulai 75%, merah saat melewati 100%. */
export function budgetColor(percentage: number, colors: ThemeColors) {
  if (percentage >= 100) return colors.expense;
  if (percentage >= 75) return colors.warning;
  return colors.primaryText;
}

export function budgetLabel(percentage: number) {
  if (percentage >= 100) return 'Melebihi anggaran';
  if (percentage >= 90) return 'Hampir habis';
  if (percentage >= 75) return 'Perlu diwaspadai';
  return 'Aman';
}
