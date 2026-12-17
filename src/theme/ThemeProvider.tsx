import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';
import { storage } from '@/lib/storage';
import { CARD_THEMES, type CardThemeId } from './cardThemes';
import {
  BREAKPOINT_DESKTOP,
  BREAKPOINT_TABLET,
  ACCENT_IDS,
  themeColors,
  type Accent,
  type ColorScheme,
  type ThemeColors,
} from './tokens';

export type ThemeMode = 'system' | 'light' | 'dark';
/** Pilihan warna tema: satu warna, atau 'card' = ikut warna kartu saldo. */
export type AccentChoice = Accent | 'card';

/** Warna tema yang paling serasi untuk tiap kartu saldo. */
export function accentForCard(card: CardThemeId): Accent {
  const map: Partial<Record<CardThemeId, Accent>> = { aqua: 'teal', white: 'blue', black: 'gray' };
  return map[card] ?? (card as Accent);
}

type ThemeContextValue = {
  mode: ThemeMode;
  scheme: ColorScheme;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
  /** Warna tema yang sedang dipakai (sudah diterjemahkan dari 'card'). */
  accent: Accent;
  accentChoice: AccentChoice;
  setAccent: (accent: AccentChoice) => void;
  cardTheme: CardThemeId;
  setCardTheme: (t: CardThemeId) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = 'monex.theme';
const ACCENT_KEY = 'monex.accent';
const CARD_KEY = 'monex.cardTheme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [accent, setAccentState] = useState<AccentChoice>('blue');
  const [cardTheme, setCardState] = useState<CardThemeId>('gold');

  useEffect(() => {
    storage.get(STORAGE_KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
    });
    storage.get(ACCENT_KEY).then((v) => {
      if (v === 'card' || ACCENT_IDS.includes(v as Accent)) setAccentState(v as AccentChoice);
    });
    storage.get(CARD_KEY).then((v) => {
      if (v && v in CARD_THEMES) setCardState(v as CardThemeId);
    });
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const scheme: ColorScheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
    const resolved = accent === 'card' ? accentForCard(cardTheme) : accent;
    return {
      mode,
      scheme,
      colors: themeColors(scheme, resolved),
      setMode: (m) => {
        setModeState(m);
        void storage.set(STORAGE_KEY, m);
      },
      accent: resolved,
      accentChoice: accent,
      setAccent: (a) => {
        setAccentState(a);
        void storage.set(ACCENT_KEY, a);
      },
      cardTheme,
      setCardTheme: (t) => {
        setCardState(t);
        void storage.set(CARD_KEY, t);
      },
    };
  }, [mode, system, accent, cardTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme harus dipakai di dalam ThemeProvider');
  return ctx;
}

/** Ukuran layar: HP, tablet, atau desktop (web lebar) */
export function useBreakpoint() {
  const { width } = useWindowDimensions();
  return {
    width,
    isDesktop: width >= BREAKPOINT_DESKTOP,
    isTablet: width >= BREAKPOINT_TABLET && width < BREAKPOINT_DESKTOP,
    isPhone: width < BREAKPOINT_TABLET,
  };
}
