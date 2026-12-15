// Pilihan warna kartu Total saldo di Beranda. Disimpan per perangkat (lihat ThemeProvider).
export type CardThemeId = 'gold' | 'aqua' | 'violet' | 'night';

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
};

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
  },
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
  },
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
  },
};

export const CARD_THEME_IDS = Object.keys(CARD_THEMES) as CardThemeId[];
