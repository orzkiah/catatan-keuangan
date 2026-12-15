// Pilihan warna kartu Total saldo di Beranda. Disimpan per perangkat (lihat ThemeProvider).
export type CardThemeId =
  | 'gold' | 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue'
  | 'violet' | 'pink' | 'black' | 'white' | 'gray' | 'aqua' | 'night';

export type CardTheme = {
  label: string;
  /** Titik gradasi diagonal [offset, warna]. */
  stops: readonly (readonly [string, string])[];
  /** Teks utama & sekunder di atas kartu. */
  ink: string;
  ink2: string;
  /** Kotak Pemasukan/Pengeluaran. */
  tileBg: string;
  tileShadow: string;
  /** Tepi tebal di bawah kartu (efek timbul) dan garis tepi terang. */
  edge: string;
  rim: string;
  /** Warna garis/aksen yang terbaca di latar gelap (grafik tren saldo). */
  accent: string;
};

/** Kartu gelap bertinta putih: gradasi terang → tengah → gelap. */
const deep = (label: string, a: string, b: string, c: string, accent = a): CardTheme => ({
  label,
  stops: [['0', a], ['0.55', b], ['1', c]],
  ink: '#FFFFFF',
  ink2: 'rgba(255,255,255,0.86)',
  tileBg: 'rgba(255,255,255,0.18)',
  tileShadow: 'inset 0px 1px 0px rgba(255,255,255,0.4), 0px 3px 0px rgba(0,0,0,0.3), 0px 8px 14px -6px rgba(0,0,0,0.45)',
  edge: c,
  rim: 'rgba(255,255,255,0.5)',
  accent,
});

/** Kartu terang bertinta gelap. */
const pale = (label: string, a: string, b: string, c: string, ink: string, ink2: string, accent = b): CardTheme => ({
  label,
  stops: [['0', a], ['0.55', b], ['1', c]],
  ink,
  ink2,
  tileBg: 'rgba(255,255,255,0.72)',
  tileShadow: 'inset 0px 1px 0px #ffffff, 0px 3px 0px rgba(0,0,0,0.15), 0px 8px 14px -6px rgba(0,0,0,0.3)',
  edge: c,
  rim: 'rgba(255,255,255,0.9)',
  accent,
});

export const CARD_THEMES: Record<CardThemeId, CardTheme> = {
  gold: {
    label: 'Emas',
    stops: [
      ['0', '#7A5A12'],
      ['0.16', '#C9A23F'],
      ['0.3', '#F3D77E'],
      ['0.38', '#FFF4C9'],
      ['0.5', '#E8C35C'],
      ['0.68', '#B98A2B'],
      ['0.84', '#EDCF72'],
      ['1', '#8C6519'],
    ],
    ink: '#2A1D05',
    ink2: '#4D3709',
    tileBg: 'rgba(255,248,222,0.86)',
    tileShadow: 'inset 0px 1px 0px #ffffff, 0px 3px 0px rgba(120,84,16,0.45), 0px 8px 14px -6px rgba(90,60,8,0.45)',
    edge: '#8A6416',
    rim: 'rgba(255,246,210,0.95)',
    accent: '#E2B84E',
  },
  red: deep('Merah', '#FF6B6F', '#E5262B', '#8E0E12'),
  orange: deep('Oranye', '#FFB066', '#F7731C', '#A8410A'),
  yellow: pale('Kuning', '#FFF0A0', '#F9C80E', '#C79500', '#2E2300', '#5A4500'),
  green: deep('Hijau', '#6EE787', '#22B24C', '#0D6B2A'),
  teal: deep('Toska', '#5EEAD4', '#14B8A6', '#0B5F5B'),
  blue: deep('Biru', '#6CA8FF', '#2563EB', '#102F8A'),
  aqua: {
    label: 'Pelangi',
    stops: [
      ['0', '#87F5F5'],
      ['0.5', '#FFE5F1'],
      ['1', '#F042FF'],
    ],
    ink: '#2B0A3D',
    ink2: '#53286B',
    tileBg: 'rgba(255,255,255,0.72)',
    tileShadow: 'inset 0px 1px 0px #ffffff, 0px 3px 0px rgba(160,40,180,0.35), 0px 8px 14px -6px rgba(110,20,140,0.4)',
    edge: '#B52FC4',
    rim: 'rgba(255,255,255,0.9)',
    accent: '#87F5F5',
  },
  violet: {
    label: 'Ungu',
    stops: [
      ['0', '#F042FF'],
      ['0.55', '#B034FF'],
      ['1', '#7226FF'],
    ],
    ink: '#FFFFFF',
    ink2: 'rgba(255,255,255,0.86)',
    tileBg: 'rgba(255,255,255,0.18)',
    tileShadow: 'inset 0px 1px 0px rgba(255,255,255,0.45), 0px 3px 0px rgba(60,10,140,0.45), 0px 8px 14px -6px rgba(40,0,100,0.5)',
    edge: '#4A12B8',
    rim: 'rgba(255,229,241,0.7)',
    accent: '#F042FF',
  },
  pink: deep('Merah muda', '#FF9AD5', '#F0449A', '#A0145E'),
  black: deep('Hitam', '#45454F', '#18181D', '#000000', '#C9CCD3'),
  white: pale('Putih', '#FFFFFF', '#EEF0F4', '#C3C8D2', '#1A1C22', '#4A4F5C', '#FFFFFF'),
  gray: deep('Abu-abu', '#B0B6C1', '#6B7280', '#353A43'),
  night: {
    label: 'Malam',
    stops: [
      ['0', '#7226FF'],
      ['0.55', '#160078'],
      ['1', '#010030'],
    ],
    ink: '#FFFFFF',
    ink2: 'rgba(255,255,255,0.8)',
    tileBg: 'rgba(255,255,255,0.12)',
    tileShadow: 'inset 0px 1px 0px rgba(255,255,255,0.3), 0px 3px 0px rgba(0,0,0,0.5), 0px 8px 14px -6px rgba(0,0,0,0.6)',
    edge: '#05002A',
    rim: 'rgba(160,130,255,0.5)',
    accent: '#9B6BFF',
  },
};

export const CARD_THEME_IDS: CardThemeId[] = ['gold', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'violet', 'pink', 'black', 'white', 'gray', 'aqua', 'night'];
