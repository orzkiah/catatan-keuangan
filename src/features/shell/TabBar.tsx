import type { ComponentProps } from 'react';
import { router, type Href, type Tabs } from 'expo-router';
import { ArrowLeftRight, House, Plus, UserRound, Wallet, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components';
import { storage } from '@/lib/storage';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ITEMS: { label: string; icon: LucideIcon; tab: string; href: string }[] = [
  { label: 'Beranda', icon: House, tab: 'index', href: '/' },
  { label: 'Transaksi', icon: ArrowLeftRight, tab: 'transactions', href: '/transactions' },
  { label: 'Akun', icon: Wallet, tab: 'accounts', href: '/accounts' },
  { label: 'Profil', icon: UserRound, tab: 'more', href: '/more' },
];

/** Tab bar bawah + tombol Catat bulat melayang di kanan atasnya. Disembunyikan di desktop (pakai sidebar). */
export function TabBar({ state }: BottomTabBarProps) {
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const insets = useSafeAreaInsets();
  if (isDesktop) return null;
  const current = state.routes[state.index]?.name;

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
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
      <DraggableFab />
    </View>
  );
}

const FAB = 48;
const FAB_KEY = 'monex.fabPos';
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Tombol Catat kecil yang bisa digeser; dilepas → menempel ke tepi kiri/kanan terdekat. Posisi disimpan per perangkat. */
function DraggableFab() {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const minX = -(width - FAB - spacing.lg * 2);
  const minY = -(height - 260);
  // Satu objek tetap berisi posisi terakhir & batas layar; dibaca hanya di dalam handler geser.
  const [fab] = useState(() => {
    const pos = new Animated.ValueXY({ x: 0, y: 0 });
    const box = { x: 0, y: 0, minX: 0, minY: 0 };
    const pan = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => pos.setValue({ x: clamp(box.x + g.dx, box.minX, 0), y: clamp(box.y + g.dy, box.minY, 0) }),
      onPanResponderRelease: (_, g) => {
        const left = box.x + g.dx < box.minX / 2;
        box.x = left ? box.minX : 0;
        box.y = clamp(box.y + g.dy, box.minY, 0);
        Animated.spring(pos, { toValue: { x: box.x, y: box.y }, useNativeDriver: false, friction: 7 }).start();
        void storage.set(FAB_KEY, JSON.stringify({ left, y: box.y }));
      },
    });
    const place = (left: boolean, y: number) => {
      box.x = left ? box.minX : 0;
      box.y = clamp(y, box.minY, 0);
      pos.setValue({ x: box.x, y: box.y });
    };
    const bounds = (minX: number, minY: number) => {
      const wasLeft = box.x !== 0;
      box.minX = minX;
      box.minY = minY;
      place(wasLeft, box.y);
    };
    return { pos, pan, place, bounds };
  });

  useEffect(() => fab.bounds(minX, minY), [fab, minX, minY]);

  useEffect(() => {
    storage.get(FAB_KEY).then((v) => {
      if (!v) return;
      try {
        const p = JSON.parse(v) as { left?: boolean; y?: number };
        fab.place(!!p.left, p.y ?? 0);
      } catch {
        // posisi rusak → pakai bawaan
      }
    });
  }, [fab]);

  return (
    <Animated.View style={[styles.fab, { transform: fab.pos.getTranslateTransform() }]} {...fab.pan.panHandlers}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Catat transaksi"
        accessibilityHint="Geser untuk memindahkan tombol"
        testID="fab-add"
        onPress={() => router.push('/transaction/form')}
        style={({ pressed }) => [styles.fabBtn, { backgroundColor: colors.primary, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      >
        <Plus size={22} color="#fff" strokeWidth={2.5} />
      </Pressable>
    </Animated.View>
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
  // Melayang di atas tab bar, menempel di sisi kanan layar.
  fab: {
    position: 'absolute',
    right: spacing.lg,
    top: -FAB - spacing.lg,
  },
  fabBtn: {
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 8px 18px rgba(18,20,26,0.28)',
  },
  bumpInner: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
});
