// Design token Rupialog. Warna semantik mengikuti spesifikasi:
// hijau = pemasukan, merah = pengeluaran, biru = saldo/informasi utama & transfer,
// oranye = peringatan anggaran / tagihan & cicilan, ungu = tabungan.

export type ColorScheme = 'light' | 'dark';

/** Warna dasar aksen (mode terang), serasi dengan warna kartu saldo. Semua lolos kontras 4.5:1 dengan teks putih. */
const BASE = {
  blue: '#2D4BFF',
  gold: '#94690F',
  red: '#C8262C',
  orange: '#B8520B',
  yellow: '#8A6600',
  green: '#047857',
  teal: '#0F766E',
  violet: '#8B2FE0',
  pink: '#D6336C',
  night: '#4F3BC9',
  gray: '#3F4550',
} as const;

/** Warna aksen tema (dipilih pengguna). Hanya warna merek yang berubah; warna semantik tetap. */
export type Accent = keyof typeof BASE;
export const ACCENT_IDS = Object.keys(BASE) as Accent[];
export const ACCENT_LABELS: Record<Accent, string> = {
  blue: 'Biru', gold: 'Emas', red: 'Merah', orange: 'Oranye', yellow: 'Kuning', green: 'Hijau',
  teal: 'Toska', violet: 'Ungu', pink: 'Merah muda', night: 'Malam', gray: 'Grafit',
};

/** Campur dua warna hex; w = bobot warna b (0..1). */
const mix = (a: string, b: string, w: number) =>
  '#' +
  [1, 3, 5]
    .map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - w) + parseInt(b.slice(i, i + 2), 16) * w))
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');

const DARK_BG = '#0A0F1F';
/** primary = isi (tombol, pilihan aktif) di belakang teks putih; primaryText = teks, ikon, garis, dan bar di atas permukaan. Keduanya lolos 4.5:1. */
function accentColors(accent: Accent, scheme: ColorScheme) {
  const base = BASE[accent];
  const primaryDeep = mix(base, '#000000', 0.3);
  const primaryPressed = mix(base, '#000000', 0.15);
  if (scheme === 'light') {
    return { primary: base, primaryText: mix(base, '#000000', 0.12), primaryPressed, primarySoft: mix(base, '#FFFFFF', 0.9), primaryDeep, primaryTint: mix(base, '#FFFFFF', 0.8) };
  }
  const primary = accent === 'gray' ? '#6B7280' : base;
  return { primary, primaryText: mix(base, '#FFFFFF', 0.4), primaryPressed, primarySoft: mix(primary, DARK_BG, 0.8), primaryDeep, primaryTint: mix(primary, DARK_BG, 0.65) };
}

export const lightColors = {
  ...accentColors('blue', 'light'),
  onPrimary: '#FFFFFF',
  // Netral abu-abu grafit: warna tema hanya untuk aksen, kartu saldo, dan grafik.
  background: '#F5F6F8',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F2F5',
  border: '#E6E8EC',
  /** Kolom isian: batasnya terlihat di atas latar abu maupun di panel putih. */
  field: '#FFFFFF',
  fieldBorder: '#CBD0DA',
  text: '#12141A',
  textMuted: '#5B6170',
  textFaint: '#686D7A',
  income: '#0F7D3D',
  incomeSoft: '#E5F6EC',
  expense: '#C82935',
  expenseSoft: '#FDE8EA',
  /** Isi tombol hapus & angka notifikasi (teks putih di atasnya), sama di mode terang dan gelap. */
  danger: '#D92D3A',
  transfer: '#2460E4',
  transferSoft: '#E6EEFD',
  warning: '#A75800',
  warningSoft: '#FFF1DC',
  saving: '#7339D6',
  savingSoft: '#F0E9FC',
  overlay: 'rgba(18, 20, 26, 0.45)',
  shadow: '#12141A',
};

export type ThemeColors = typeof lightColors;

export const darkColors: ThemeColors = {
  ...accentColors('blue', 'dark'),
  onPrimary: '#FFFFFF',
  background: '#0A0F1F',
  surface: '#141A2E',
  surfaceAlt: '#1B2239',
  border: '#262E48',
  field: '#1B2239',
  fieldBorder: '#364063',
  text: '#EEF1FA',
  textMuted: '#A3AAC2',
  textFaint: '#848BA3',
  income: '#3BC97A',
  incomeSoft: '#12301F',
  expense: '#FF6B76',
  expenseSoft: '#3A1A1F',
  danger: '#D92D3A',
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
  return { ...(scheme === 'dark' ? darkColors : lightColors), ...accentColors(accent, scheme) };
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 13, md: 15, lg: 17, xl: 20, xxl: 26, display: 34 } as const;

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
