import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';
import { storage } from '@/lib/storage';
import {
  BREAKPOINT_DESKTOP,
  BREAKPOINT_TABLET,
  themeColors,
  type Accent,
  type ColorScheme,
  type ThemeColors,
} from './tokens';

export type ThemeMode = 'system' | 'light' | 'dark';

type ThemeContextValue = {
  mode: ThemeMode;
  scheme: ColorScheme;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
  accent: Accent;
  setAccent: (accent: Accent) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = 'monex.theme';
const ACCENT_KEY = 'monex.accent';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [accent, setAccentState] = useState<Accent>('blue');

  useEffect(() => {
    storage.get(STORAGE_KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
    });
    storage.get(ACCENT_KEY).then((v) => {
      if (v === 'blue' || v === 'pink' || v === 'green') setAccentState(v);
    });
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const scheme: ColorScheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
    return {
      mode,
      scheme,
      colors: themeColors(scheme, accent),
      setMode: (m) => {
        setModeState(m);
        void storage.set(STORAGE_KEY, m);
      },
      accent,
      setAccent: (a) => {
        setAccentState(a);
        void storage.set(ACCENT_KEY, a);
      },
    };
  }, [mode, system, accent]);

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
