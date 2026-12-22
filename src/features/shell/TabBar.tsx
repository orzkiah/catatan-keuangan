import type { ComponentProps } from 'react';
import { router, type Href, type Tabs } from 'expo-router';
import { ArrowLeftRight, House, Plus, UserRound, Wallet, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
type Item = { label: string; icon: LucideIcon; tab: string; href: string };

const LEFT: Item[] = [
  { label: 'Beranda', icon: House, tab: 'index', href: '/' },
  { label: 'Transaksi', icon: ArrowLeftRight, tab: 'transactions', href: '/transactions' },
];
const RIGHT: Item[] = [
  { label: 'Akun', icon: Wallet, tab: 'accounts', href: '/accounts' },
  { label: 'Profil', icon: UserRound, tab: 'more', href: '/more' },
];

const H = 64;
const PAD = 6;
const EASE = { duration: 260, easing: Easing.out(Easing.cubic) };

/** Menu bawah: dua kapsul (kiri & kanan) dipisah tombol Catat bulat di tengah. Disembunyikan di desktop. */
export function TabBar({ state }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const { isDesktop } = useBreakpoint();
  const insets = useSafeAreaInsets();
  if (isDesktop) return null;
  const current = state.routes[state.index]?.name ?? '';
  const float = scheme === 'dark' ? undefined : '0px 8px 24px rgba(18,20,26,0.10)';

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, spacing.md) }]} accessibilityRole="tablist" pointerEvents="box-none">
      <Pill items={LEFT} current={current} float={float} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Catat transaksi"
        testID="fab-add"
        onPress={() => router.push('/transaction/form')}
        style={({ pressed }) => [styles.add, { backgroundColor: pressed ? colors.primaryPressed : colors.primary, boxShadow: float, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      >
        <Plus size={26} color={colors.onPrimary} strokeWidth={2.4} />
      </Pressable>
      <Pill items={RIGHT} current={current} float={float} />
    </View>
  );
}

/** Satu kapsul berisi dua tab; sorotan bergeser halus di antara keduanya dan memudar bila tab aktif ada di kapsul lain. */
function Pill({ items, current, float }: { items: Item[]; current: string; float?: string }) {
  const { colors } = useTheme();
  const [inner, setInner] = useState(0);
  const index = items.findIndex((i) => i.tab === current);
  const half = inner / items.length;
  const highlight = useAnimatedStyle(() => ({
    width: half,
    opacity: withTiming(index >= 0 ? 1 : 0, EASE),
    transform: [{ translateX: withTiming(Math.max(index, 0) * half, EASE) }],
  }));

  return (
    <View
      style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.border, boxShadow: float }]}
      onLayout={(e) => setInner(e.nativeEvent.layout.width - PAD * 2 - 2)}
    >
      {inner > 0 ? <Animated.View style={[styles.highlight, { backgroundColor: colors.primarySoft }, highlight]} /> : null}
      {items.map((item, i) => {
        const focused = i === index;
        const Icon = item.icon;
        return (
          <Pressable
            key={item.tab}
            accessibilityRole="tab"
            aria-selected={focused}
            accessibilityLabel={item.label}
            onPress={() => {
              if (!focused) router.navigate(item.href as Href);
            }}
            style={({ pressed }) => [styles.tab, pressed && !focused && { opacity: 0.6 }]}
          >
            <Icon size={20} color={focused ? colors.primaryText : colors.textMuted} strokeWidth={focused ? 2.4 : 1.9} />
            <Text variant="tiny" weight={focused ? '600' : '500'} style={[styles.label, { color: focused ? colors.primaryText : colors.textMuted }]} numberOfLines={1}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Melayang di atas isi layar tanpa latar; layar tab sudah menyisakan ruang bawah (Screen bottomInset).
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, paddingHorizontal: spacing.lg },
  pill: { flex: 1, height: H, borderRadius: H / 2, borderWidth: 1, flexDirection: 'row', alignItems: 'center', padding: PAD },
  highlight: { position: 'absolute', left: PAD, top: PAD, height: H - PAD * 2 - 2, borderRadius: (H - PAD * 2 - 2) / 2 },
  tab: { flex: 1, height: H - PAD * 2 - 2, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 11, lineHeight: 14 },
  add: { width: H, height: H, borderRadius: H / 2, alignItems: 'center', justifyContent: 'center' },
});
