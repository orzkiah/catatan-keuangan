import { router, type Href } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { IconButton } from './Button';
import { Text } from './Text';

const HOME = '/' as Href;

/**
 * Kerangka layar: header (tombol kembali, judul, aksi), area gulir, lebar maksimum di desktop.
 */
export function Screen({
  title,
  subtitle,
  back = false,
  right,
  children,
  scroll = true,
  refreshing,
  onRefresh,
  maxWidth = 960,
  contentStyle,
  footer,
  bottomInset = true,
  topColor,
}: {
  title?: string;
  subtitle?: string;
  back?: boolean | (() => void);
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  maxWidth?: number;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: ReactNode;
  /** Beri ruang untuk tab bar bawah di HP */
  bottomInset?: boolean;
  /** Warna area status bar (tanpa judul), mis. agar menyatu dengan header berwarna di Beranda HP. */
  topColor?: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isDesktop } = useBreakpoint();
  // Area status bar berwarna hanya selama header berwarna masih terlihat; setelah di-scroll ikut latar halaman.
  const [scrolled, setScrolled] = useState(false);

  const goBack = () => {
    if (typeof back === 'function') return back();
    if (router.canGoBack()) router.back();
    else router.replace(HOME);
  };

  const header =
    title || back || right ? (
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <View style={[styles.headerInner, { maxWidth }]}>
          {back ? <IconButton icon={ChevronLeft} accessibilityLabel="Kembali" onPress={goBack} variant="surface" /> : null}
          <View style={{ flex: 1 }}>
            {title ? (
              // Judul yang nyaris muat dikecilkan sedikit di samping tombol; yang jauh lebih panjang tetap dipotong.
              <Text variant={isDesktop ? 'title' : 'heading'} accessibilityRole="header" numberOfLines={1} fitChars={back && right && !isDesktop && title.length <= 20 ? 16 : undefined}>
                {title}
              </Text>
            ) : null}
            {subtitle ? (
              <Text variant="caption" color="textMuted" numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {right}
        </View>
      </View>
    ) : (
      <View style={{ height: insets.top, backgroundColor: topColor && !scrolled ? topColor : colors.background }} />
    );

  const inner = (
    <View style={[styles.content, { maxWidth }, contentStyle]}>{children}</View>
  );

  return (
    // Keyboard HP menyusutkan layar (bukan menutupi): kolom yang diketik dan tombol Simpan di footer tetap terlihat.
    <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={[styles.root, { backgroundColor: colors.background }]}>
      {header}
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ paddingBottom: (bottomInset && !isDesktop ? 110 : spacing.xxxl) + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={32}
          onScroll={topColor ? (e) => setScrolled(e.nativeEvent.contentOffset.y > 140) : undefined}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primaryText} /> : undefined}
        >
          {inner}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{inner}</View>
      )}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md, backgroundColor: colors.background }]}>
          <View style={{ width: '100%', maxWidth }}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, alignItems: 'center' },
  headerInner: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  content: { width: '100%', alignSelf: 'center', paddingHorizontal: spacing.lg, flexGrow: 1 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, alignItems: 'center' },
});
