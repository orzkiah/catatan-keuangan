import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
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
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  back?: boolean;
  footer?: ReactNode;
}) {
  const { colors } = useTheme();
  const { isDesktop, isTablet } = useBreakpoint();
  const insets = useSafeAreaInsets();
  const wide = isDesktop || isTablet;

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
              Kendalikan keuanganmu, satu catatan setiap hari.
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

const styles = StyleSheet.create({
  top: { height: 48, justifyContent: 'center', marginBottom: spacing.xl },
  side: { width: '44%', maxWidth: 620, padding: 48, justifyContent: 'space-between' },
  sideArt: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl },
  artBubble: { borderRadius: radius.xl * 3, padding: spacing.xl },
});
