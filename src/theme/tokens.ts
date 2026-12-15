// Design token Rupialog. Warna semantik mengikuti spesifikasi:
// hijau = pemasukan, merah = pengeluaran, biru = saldo/informasi utama & transfer,
// oranye = peringatan anggaran / tagihan & cicilan, ungu = tabungan.

export type ColorScheme = 'light' | 'dark';

/** Warna aksen tema (dipilih pengguna). Hanya warna merek yang berubah; warna semantik tetap. */
export type Accent = 'blue' | 'pink' | 'green';

const accents = {
  blue: {
    light: { primary: '#2D4BFF', primaryPressed: '#1F38D6', primarySoft: '#E9EDFF', primaryDeep: '#1A2FC9', primaryTint: '#DDE3FF' },
    dark: { primary: '#5B74FF', primaryPressed: '#4760F0', primarySoft: '#1C2550', primaryDeep: '#1A2FC9', primaryTint: '#2A3570' },
  },
  pink: {
    light: { primary: '#D6336C', primaryPressed: '#B82A5C', primarySoft: '#FDE8EF', primaryDeep: '#A8234F', primaryTint: '#F9D3E0' },
    dark: { primary: '#E0457B', primaryPressed: '#C93768', primarySoft: '#3A1A28', primaryDeep: '#A8234F', primaryTint: '#5A2238' },
  },
  green: {
    light: { primary: '#047857', primaryPressed: '#03634A', primarySoft: '#E1F5EC', primaryDeep: '#035E45', primaryTint: '#C8EDDD' },
    dark: { primary: '#059669', primaryPressed: '#047857', primarySoft: '#12302A', primaryDeep: '#035E45', primaryTint: '#1E4A3C' },
  },
};

export const lightColors = {
  ...accents.blue.light,
  onPrimary: '#FFFFFF',
  // Netral abu-abu grafit: warna tema hanya untuk aksen, kartu saldo, dan grafik.
  background: '#F5F6F8',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F2F5',
  border: '#E6E8EC',
  text: '#12141A',
  textMuted: '#5B6170',
  textFaint: '#6E7380',
  income: '#139A4B',
  incomeSoft: '#E5F6EC',
  expense: '#D92D3A',
  expenseSoft: '#FDE8EA',
  transfer: '#2563EB',
  transferSoft: '#E6EEFD',
  warning: '#C96A00',
  warningSoft: '#FFF1DC',
  saving: '#7339D6',
  savingSoft: '#F0E9FC',
  overlay: 'rgba(18, 20, 26, 0.45)',
  shadow: '#12141A',
};

export type ThemeColors = typeof lightColors;

export const darkColors: ThemeColors = {
  ...accents.blue.dark,
  onPrimary: '#FFFFFF',
  background: '#0A0F1F',
  surface: '#141A2E',
  surfaceAlt: '#1B2239',
  border: '#262E48',
  text: '#EEF1FA',
  textMuted: '#A3AAC2',
  textFaint: '#737B96',
  income: '#3BC97A',
  incomeSoft: '#12301F',
  expense: '#FF6B76',
  expenseSoft: '#3A1A1F',
  transfer: '#6B9BFF',
  transferSoft: '#17264A',
  warning: '#FFAA3B',
  warningSoft: '#3A2A12',
  saving: '#B08CFF',
  savingSoft: '#2A1F45',
  overlay: 'rgba(0, 0, 0, 0.6)',
  shadow: '#000000',
};

export function themeColors(scheme: ColorScheme, accent: Accent): ThemeColors {
  return { ...(scheme === 'dark' ? darkColors : lightColors), ...accents[accent][scheme] };
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;
export const fontSize = { xs: 11, sm: 13, md: 15, lg: 17, xl: 20, xxl: 26, display: 34 } as const;

/** Lebar layar untuk tata letak desktop (sidebar) */
export const BREAKPOINT_DESKTOP = 1024;
export const BREAKPOINT_TABLET = 700;

/** Keluarga font per ketebalan (Android butuh nama font spesifik, bukan fontWeight). */
export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

export function fontForWeight(weight?: string | number): string {
  switch (String(weight ?? '400')) {
    case '500':
      return fonts.medium;
    case '600':
      return fonts.semibold;
    // Berat maksimal 600: 700–900 dipetakan ke semibold agar judul & angka tidak terlalu tebal.
    case '700':
    case 'bold':
    case '800':
    case '900':
      return fonts.semibold;
    default:
      return fonts.regular;
  }
}
