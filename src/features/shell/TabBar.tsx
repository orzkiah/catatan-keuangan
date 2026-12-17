import type { ComponentProps } from 'react';
import { router, type Href, type Tabs } from 'expo-router';
import { ArrowLeftRight, House, Plus, UserRound, Wallet, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, withTiming } from 'react-native-reanimated';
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
const PAD = 6;
const ACTIVE_SHARE = 0.46; // tab aktif memakai 46% lebar kapsul, tiga lainnya berbagi sisanya
const EASE = { duration: 260, easing: Easing.out(Easing.cubic) };

/** Menu bawah berbentuk kapsul: sorotan tab aktif bergeser halus ke tab yang diketuk, + tombol Catat bulat terpisah di kanan. Disembunyikan di desktop. */
export function TabBar({ state }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const { isDesktop } = useBreakpoint();
  const insets = useSafeAreaInsets();
  const [inner, setInner] = useState(0);
  const current = state.routes[state.index]?.name;
  const index = Math.max(0, ITEMS.findIndex((i) => i.tab === current));
  const activeW = inner * ACTIVE_SHARE;
  const otherW = (inner - activeW) / (ITEMS.length - 1);

  const highlight = useAnimatedStyle(() => ({
    width: activeW,
    transform: [{ translateX: withTiming(index * otherW, EASE) }],
  }));

  if (isDesktop) return null;
  const float = scheme === 'dark' ? undefined : '0px 8px 24px rgba(18,20,26,0.10)';

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <View
        style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.border, boxShadow: float }]}
        onLayout={(e) => setInner(e.nativeEvent.layout.width - PAD * 2 - 2)}
        accessibilityRole="tablist"
      >
        {inner > 0 ? <Animated.View style={[styles.highlight, { backgroundColor: colors.primarySoft }, highlight]} /> : null}
        {ITEMS.map((item, i) => (
          <Tab key={item.tab} item={item} focused={i === index} width={i === index ? activeW : otherW} ready={inner > 0} />
        ))}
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

function Tab({ item, focused, width, ready }: { item: (typeof ITEMS)[number]; focused: boolean; width: number; ready: boolean }) {
  const { colors } = useTheme();
  const Icon = item.icon;
  const size = useAnimatedStyle(() => ({ width: withTiming(width, EASE) }));
  return (
    <Animated.View style={ready ? size : styles.grow}>
      <Pressable
        accessibilityRole="tab"
        aria-selected={focused}
        accessibilityLabel={item.label}
        onPress={() => {
          if (!focused) router.navigate(item.href as Href);
        }}
        style={styles.tab}
      >
        <Icon size={22} color={focused ? colors.primary : colors.textMuted} strokeWidth={focused ? 2.4 : 1.9} />
        {focused ? (
          <Animated.View entering={FadeIn.duration(220).delay(80)} style={{ flexShrink: 1 }}>
            <Text variant="label" weight="600" style={{ color: colors.primary }} numberOfLines={1}>
              {item.label}
            </Text>
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, paddingHorizontal: spacing.lg },
  pill: { flex: 1, height: H, borderRadius: H / 2, borderWidth: 1, flexDirection: 'row', alignItems: 'center', padding: PAD },
  highlight: { position: 'absolute', left: PAD, top: PAD, height: H - PAD * 2 - 2, borderRadius: (H - PAD * 2 - 2) / 2 },
  grow: { flex: 1 },
  tab: { height: H - PAD * 2 - 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6, overflow: 'hidden' },
  add: { width: H, height: H, borderRadius: H / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
