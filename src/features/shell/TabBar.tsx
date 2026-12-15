import type { ComponentProps } from 'react';
import { router, type Href, type Tabs } from 'expo-router';
import { ArrowLeftRight, House, SquarePlus, UserRound, Wallet, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** `tab` = nama rute di (tabs); tanpa `tab` = aksi (Catat membuka form transaksi). */
const ITEMS: { label: string; icon: LucideIcon; tab?: string; href: string }[] = [
  { label: 'Beranda', icon: House, tab: 'index', href: '/' },
  { label: 'Transaksi', icon: ArrowLeftRight, tab: 'transactions', href: '/transactions' },
  { label: 'Catat', icon: SquarePlus, href: '/transaction/form' },
  { label: 'Akun', icon: Wallet, tab: 'accounts', href: '/accounts' },
  { label: 'Profil', icon: UserRound, tab: 'more', href: '/more' },
];

/** Tab bar bawah: panel putih menempel di bawah, tab aktif naik dalam lingkaran. Disembunyikan di desktop (pakai sidebar). */
export function TabBar({ state }: BottomTabBarProps) {
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const insets = useSafeAreaInsets();
  if (isDesktop) return null;
  const current = state.routes[state.index]?.name;

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      {ITEMS.map((item) => {
        const focused = !!item.tab && item.tab === current;
        const Icon = item.icon;
        return (
          <Pressable
            key={item.label}
            accessibilityRole={item.tab ? 'tab' : 'button'}
            aria-selected={item.tab ? focused : undefined}
            accessibilityLabel={item.tab ? item.label : 'Catat transaksi'}
            testID={item.tab ? undefined : 'fab-add'}
            onPress={() => {
              if (!item.tab) router.push(item.href as Href);
              else if (!focused) router.navigate(item.href as Href);
            }}
            style={styles.tab}
          >
            {focused ? (
              <View style={[styles.bump, { backgroundColor: colors.surface }]}>
                <View style={[styles.bumpInner, { backgroundColor: colors.primary }]}>
                  <Icon size={22} color="#fff" strokeWidth={2.25} />
                </View>
              </View>
            ) : (
              <Icon size={22} color={colors.textMuted} strokeWidth={2.25} />
            )}
            <Text variant="tiny" weight={focused ? '600' : '500'} style={{ color: focused ? colors.text : colors.textMuted }} numberOfLines={1}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.sm,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    boxShadow: '0px -8px 28px rgba(18,20,26,0.08)',
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6, minHeight: 48 },
  // Lingkaran tab aktif menonjol ke atas panel; tingginya tidak menambah tinggi bar.
  bump: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginTop: -34,
    marginBottom: -8,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px -6px 16px rgba(18,20,26,0.08)',
  },
  bumpInner: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
});
