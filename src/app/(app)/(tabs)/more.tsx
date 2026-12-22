import { router } from 'expo-router';
import { BarChart3, Bell, CalendarDays, ChevronRight, HandCoins, LogOut, NotebookPen, PieChart, PiggyBank, Moon, Repeat, Settings, Shapes, Wallet } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { formatLong } from '@shared/dates';
import { Card, Screen, SectionHeader, Text, useConfirm, UserAvatar } from '@/components';
import { MenuRow } from '@/features/settings/parts';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function MoreScreen() {
  const { user, logout } = useAuth();
  const confirm = useConfirm();
  const { colors } = useTheme();

  return (
    <Screen title="Profil" maxWidth={720}>
      <Card style={styles.profile} onPress={() => router.push('/profile')} accessibilityLabel="Edit profil" testID="more-profile">
        <UserAvatar size={56} />
        <View style={{ flex: 1 }}>
          <Text variant="subheading" numberOfLines={1}>
            {user?.name}
          </Text>
          <Text color="textMuted" numberOfLines={1}>
            {user?.email}
          </Text>
          {user ? (
            <Text variant="tiny" color="textFaint">
              Bergabung {formatLong(user.createdAt.slice(0, 10))}
            </Text>
          ) : null}
        </View>
        <ChevronRight size={20} color={colors.textMuted} />
      </Card>

      <SectionHeader title="Pantau" />
      <View style={styles.list}>
        <MenuRow boxed icon={BarChart3} label="Laporan & export" onPress={() => router.push('/reports')} />
        <MenuRow boxed icon={CalendarDays} label="Kalender keuangan" onPress={() => router.push('/calendar')} />
        <MenuRow boxed icon={NotebookPen} label="Catatan keuangan" onPress={() => router.push('/notes')} />
      </View>

      <SectionHeader title="Rencanakan" />
      <View style={styles.list}>
        <MenuRow boxed icon={PieChart} label="Anggaran bulanan" onPress={() => router.push('/budget')} />
        <MenuRow boxed icon={PiggyBank} label="Target tabungan" onPress={() => router.push('/savings')} />
        <MenuRow boxed icon={Repeat} label="Transaksi berulang & tagihan" onPress={() => router.push('/recurring')} />
        <MenuRow boxed icon={HandCoins} label="Utang, cicilan & paylater" onPress={() => router.push('/debts')} />
        <MenuRow boxed icon={Moon} label="Arisan, THR & zakat" onPress={() => router.push('/hari-raya')} />
      </View>

      <SectionHeader title="Atur" />
      <View style={styles.list}>
        <MenuRow boxed icon={Wallet} label="Akun & dompet" onPress={() => router.navigate('/accounts')} />
        <MenuRow boxed icon={Shapes} label="Kategori & subkategori" onPress={() => router.push('/categories')} />
        <MenuRow boxed icon={Bell} label="Notifikasi" onPress={() => router.push('/notifications')} />
        <MenuRow boxed icon={Settings} label="Pengaturan" onPress={() => router.push('/settings')} testID="more-settings" />
        <MenuRow
          boxed
          icon={LogOut}
          label="Keluar"
          danger
          onPress={async () => {
            if (await confirm({ title: 'Keluar dari akun?', message: 'Anda perlu masuk kembali untuk melihat data.', confirmLabel: 'Keluar' })) await logout();
          }}
        />
      </View>

      <Text variant="tiny" color="textFaint" align="center" style={{ marginTop: spacing.xl }}>
        Data tersimpan di server dan hanya dapat diakses akun Anda.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, borderRadius: radius.xl },
});
