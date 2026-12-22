import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, ZoomIn } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Loop } from '@/components/Motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Text } from '@/components';
import { IllustrationAnalyze, LogoMark } from '@/components/Illustrations';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Kerangka halaman masuk/daftar: satu kolom di HP, dua kolom (panel biru + form) di desktop. */
export function AuthShell({
  title,
  subtitle,
  children,
  back,
  footer,
  hero,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  back?: boolean;
  footer?: ReactNode;
  /** Header biru bergelombang dengan logo di tengah (layar masuk, tampilan HP). */
  hero?: boolean;
}) {
  const { colors } = useTheme();
  const { isDesktop, isTablet } = useBreakpoint();
  const insets = useSafeAreaInsets();
  const wide = isDesktop || isTablet;

  if (hero && !wide) {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + spacing.xxl }} keyboardShouldPersistTaps="handled">
          <View style={[styles.hero, { paddingTop: insets.top + spacing.xxxl }]}>
            <HeroSurface />
            <Animated.View entering={ZoomIn.springify().damping(12)}>
              <Loop kind="float" duration={3200} distance={6} style={styles.heroLogo}>
                <LogoMark size={44} />
              </Loop>
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(150).duration(500)}>
              <Text variant="title" accessibilityRole="header" align="center" style={{ color: '#fff', marginTop: spacing.lg }}>
                {title}
              </Text>
              {subtitle ? (
                <Text align="center" style={{ color: 'rgba(255,255,255,0.85)', marginTop: spacing.xs }}>
                  {subtitle}
                </Text>
              ) : null}
            </Animated.View>
          </View>
          <Animated.View entering={FadeInUp.delay(300).duration(500)} style={{ paddingHorizontal: spacing.xxl, paddingTop: spacing.lg, flexGrow: 1 }}>
            {children}
            {footer ? <View style={{ marginTop: 'auto', paddingTop: spacing.xxl }}>{footer}</View> : null}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  const form = (
    <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
      <View style={styles.top}>
        {back ? (
          <IconButton icon={ChevronLeft} accessibilityLabel="Kembali" onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))} variant="surface" size={42} />
        ) : (
          <LogoMark size={40} />
        )}
      </View>
      <Text variant="title" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 38 }}>
        {title}
      </Text>
      {subtitle ? (
        <Text color="textMuted" style={{ marginTop: spacing.sm, marginBottom: spacing.xxl }}>
          {subtitle}
        </Text>
      ) : (
        <View style={{ height: spacing.xxl }} />
      )}
      {children}
      {footer ? <View style={{ marginTop: spacing.lg }}>{footer}</View> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {wide ? (
          <View style={[styles.side, { backgroundColor: colors.primary }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ backgroundColor: '#fff', borderRadius: 16 }}>
                <LogoMark size={44} />
              </View>
              <Text variant="heading" style={{ color: '#fff' }}>
                rupialog
              </Text>
            </View>
            <View style={styles.sideArt}>
              <View style={[styles.artBubble, { backgroundColor: 'rgba(255,255,255,0.12)' }]}>
                <IllustrationAnalyze size={300} />
              </View>
            </View>
            <Text variant="title" style={{ color: '#fff', maxWidth: 420 }}>
              Kendalikan keuangan Anda, satu catatan setiap hari.
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.8)', marginTop: spacing.md, maxWidth: 420 }}>
              Pemasukan, pengeluaran, anggaran, dan tabungan dalam satu aplikasi yang tersinkron di HP dan komputer.
            </Text>
          </View>
        ) : null}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: wide ? 'center' : 'flex-start',
            paddingHorizontal: spacing.xxl,
            paddingTop: insets.top + spacing.xl,
            paddingBottom: insets.bottom + spacing.xxl,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {form}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Gradasi satu warna tema + lingkaran tipis + tepi bawah bergelombang (warna latar halaman). */
function HeroSurface() {
  const { colors } = useTheme();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Berhenti sedikit di atas tepi bawah (di balik gelombang) supaya tidak menyisakan garis tipis berwarna. */}
      <View style={[StyleSheet.absoluteFill, { bottom: 4 }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="authHero" x1="0" y1="0" x2="0.6" y2="1">
              <Stop offset="0" stopColor={colors.primary} />
              <Stop offset="1" stopColor={colors.primaryDeep} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#authHero)" />
        </Svg>
      </View>
      {/* Hiasan bergerak pelan: cincin melayang dan "koin" kuning dari titik logo. */}
      <Loop kind="float" duration={6000} distance={14} style={[styles.ring, { width: 296, height: 296, borderRadius: 148, left: -118, top: -108 }]} />
      <Loop kind="float" duration={5000} delay={800} distance={10} style={[styles.ring, { width: 200, height: 200, borderRadius: 100, left: -70, top: -60 }]} />
      <Loop kind="float" duration={7000} delay={400} distance={12} style={[styles.ring, { width: 180, height: 180, borderRadius: 90, right: -60, top: 120 }]} />
      <Loop kind="float" duration={3600} distance={10} style={[styles.coin, { right: 44, top: 70 }]} />
      <Loop kind="float" duration={4200} delay={900} distance={8} style={[styles.coin, { width: 10, height: 10, borderRadius: 5, left: 52, top: 200, opacity: 0.7 }]} />
      <Svg width="100%" height={56} viewBox="0 0 390 56" preserveAspectRatio="none" style={styles.wave}>
        <Path d="M0 26C70 58 150 58 220 34C280 14 340 10 390 22V56H0Z" fill={colors.background} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingHorizontal: spacing.xxl, paddingBottom: 72, overflow: 'hidden' },
  heroLogo: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 24px rgba(10,20,90,0.35)' },
  wave: { position: 'absolute', left: 0, right: 0, bottom: -1 },
  ring: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  coin: { position: 'absolute', width: 16, height: 16, borderRadius: 8, backgroundColor: '#ffbd59' },
  top: { height: 48, justifyContent: 'center', marginBottom: spacing.xl },
  side: { width: '44%', maxWidth: 620, padding: 48, justifyContent: 'space-between' },
  sideArt: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl },
  artBubble: { borderRadius: radius.xl * 3, padding: spacing.xl },
});
