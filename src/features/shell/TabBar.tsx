import type { ComponentProps } from 'react';
import { router, type Tabs } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { NAV_ITEMS } from './nav';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Tab bar bawah ala referensi: 4 tab + tombol "+" bulat di tengah. Disembunyikan di desktop (pakai sidebar). */
export function TabBar({ state }: BottomTabBarProps) {
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const insets = useSafeAreaInsets();
  if (isDesktop) return null;

  const tabs = NAV_ITEMS.filter((n) => n.tab);
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);

  const renderTab = (item: (typeof tabs)[number]) => {
    const route = state.routes.find((r) => r.name === item.tab);
    if (!route) return null;
    const focused = state.routes[state.index]?.key === route.key;
    return (
      <Pressable
        key={item.tab}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={item.label}
        onPress={() => {
          if (!focused) router.navigate(item.href as never);
        }}
        style={styles.tab}
      >
        <item.icon size={22} color={focused ? colors.primary : colors.textFaint} strokeWidth={focused ? 2.4 : 2} />
        <Text variant="tiny" color={focused ? 'primary' : 'textFaint'} weight={focused ? '700' : '500'} numberOfLines={1}>
          {item.label.split(' ')[0]}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      {left.map(renderTab)}
      <View style={styles.fabSlot}>
        <Pressable
          testID="fab-add"
          accessibilityRole="button"
          accessibilityLabel="Tambah transaksi"
          onPress={() => router.push('/transaction/form')}
          style={({ pressed }) => [styles.fab, { backgroundColor: pressed ? colors.primaryPressed : colors.primary, borderColor: colors.background }]}
        >
          <Plus size={28} color="#fff" strokeWidth={2.6} />
        </Pressable>
      </View>
      {right.map(renderTab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    boxShadow: '0px -4px 20px rgba(27,37,89,0.06)',
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48, justifyContent: 'center' },
  fabSlot: { flex: 1, alignItems: 'center' },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -30,
    borderWidth: 5,
    boxShadow: '0px 8px 20px rgba(45,75,255,0.35)',
  },
});
