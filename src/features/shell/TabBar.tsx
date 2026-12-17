import type { ComponentProps } from 'react';
import { router, type Href, type Tabs } from 'expo-router';
import { ArrowLeftRight, House, Plus, UserRound, Wallet, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ITEMS: { label: string; icon: LucideIcon; tab: string; href: string }[] = [
  { label: 'Beranda', icon: House, tab: 'index', href: '/' },
  { label: 'Transaksi', icon: ArrowLeftRight, tab: 'transactions', href: '/transactions' },
  { label: 'Akun', icon: Wallet, tab: 'accounts', href: '/accounts' },
  { label: 'Profil', icon: UserRound, tab: 'more', href: '/more' },
];

const H = 64;

/** Menu bawah berbentuk kapsul (tab aktif tampil dengan label) + tombol Catat bulat terpisah di kanan. Disembunyikan di desktop. */
export function TabBar({ state }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const { isDesktop } = useBreakpoint();
  const insets = useSafeAreaInsets();
  if (isDesktop) return null;
  const current = state.routes[state.index]?.name;
  const float = scheme === 'dark' ? undefined : '0px 8px 24px rgba(18,20,26,0.10)';

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <View style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.border, boxShadow: float }]} accessibilityRole="tablist">
        {ITEMS.map((item) => {
          const focused = item.tab === current;
          const Icon = item.icon;
          return (
            <Pressable
              key={item.label}
              accessibilityRole="tab"
              aria-selected={focused}
              accessibilityLabel={item.label}
              onPress={() => {
                if (!focused) router.navigate(item.href as Href);
              }}
              style={[styles.tab, focused && [styles.active, { backgroundColor: colors.primarySoft }]]}
            >
              <Icon size={22} color={focused ? colors.primary : colors.textMuted} strokeWidth={focused ? 2.4 : 1.9} />
              {focused ? (
                <Text variant="label" weight="600" style={{ color: colors.primary }} numberOfLines={1}>
                  {item.label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Catat transaksi"
        testID="fab-add"
        onPress={() => router.push('/transaction/form')}
        style={({ pressed }) => [styles.add, { backgroundColor: colors.surface, borderColor: colors.border, boxShadow: float, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      >
        <Plus size={26} color={colors.primary} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, paddingHorizontal: spacing.lg },
  pill: { flex: 1, height: H, borderRadius: H / 2, borderWidth: 1, flexDirection: 'row', alignItems: 'center', padding: 6 },
  tab: { flex: 1, height: H - 14, borderRadius: (H - 14) / 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  // Tab aktif melebar mengikuti labelnya; tab lain berbagi sisa ruang.
  active: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: spacing.lg },
  add: { width: H, height: H, borderRadius: H / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
