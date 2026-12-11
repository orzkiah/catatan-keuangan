import { router, usePathname } from 'expo-router';
import { LogOut, Moon, Plus, Sun } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Text, useConfirm } from '@/components';
import { LogoMark } from '@/components/Illustrations';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { NAV_ITEMS } from './nav';

export function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Navigasi samping untuk layar lebar (desktop/web). */
export function Sidebar() {
  const { colors, scheme, setMode } = useTheme();
  const { user, logout } = useAuth();
  const confirm = useConfirm();
  const pathname = usePathname();

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, borderRightColor: colors.border }]} accessibilityRole="menu">
      <View style={styles.brand}>
        <LogoMark size={36} />
        <Text variant="heading">rupialog</Text>
      </View>

      <Button title="Tambah transaksi" icon={Plus} fullWidth onPress={() => router.push('/transaction/form')} style={{ marginBottom: spacing.xl }} testID="sidebar-add" />

      <View style={{ gap: 4, flex: 1 }}>
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Pressable
              key={item.href}
              accessibilityRole="menuitem"
              aria-current={active ? 'page' : undefined}
              onPress={() => router.navigate(item.href as never)}
              style={({ pressed, hovered }) => [
                styles.item,
                { backgroundColor: active ? colors.primarySoft : pressed || hovered ? colors.surfaceAlt : 'transparent' },
              ]}
            >
              <item.icon size={20} color={active ? colors.primary : colors.textMuted} strokeWidth={active ? 2.4 : 2} />
              <Text weight={active ? '700' : '500'} color={active ? 'primary' : 'textMuted'}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.profile, { borderTopColor: colors.border }]}>
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text variant="label" style={{ color: '#fff' }}>
            {(user?.name ?? '?').slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="label" numberOfLines={1}>
            {user?.name}
          </Text>
          <Text variant="tiny" color="textMuted" numberOfLines={1}>
            {user?.email}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={scheme === 'dark' ? 'Gunakan tema terang' : 'Gunakan tema gelap'}
          onPress={() => setMode(scheme === 'dark' ? 'light' : 'dark')}
          hitSlop={8}
          style={styles.iconBtn}
        >
          {scheme === 'dark' ? <Sun size={18} color={colors.textMuted} /> : <Moon size={18} color={colors.textMuted} />}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Keluar"
          hitSlop={8}
          style={styles.iconBtn}
          onPress={async () => {
            if (await confirm({ title: 'Keluar dari akun?', message: 'Anda perlu masuk kembali untuk melihat data.', confirmLabel: 'Keluar' })) await logout();
          }}
        >
          <LogOut size={18} color={colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: 260, borderRightWidth: StyleSheet.hairlineWidth, padding: spacing.xl, paddingTop: spacing.xxl },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xxl },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, height: 46, borderRadius: radius.md },
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.lg },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
});
