import { router } from 'expo-router';
import { BarChart3, Bell, CalendarDays, HandCoins, LogOut, NotebookPen, PieChart, PiggyBank, Repeat, Settings, Shapes, Wallet } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { formatLong } from '@shared/dates';
import { Card, Divider, Screen, SectionHeader, Text, useConfirm } from '@/components';
import { MenuRow } from '@/features/settings/parts';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function MoreScreen() {
  const { user, logout } = useAuth();
  const { colors } = useTheme();
  const confirm = useConfirm();

  return (
    <Screen title="Profil & Lainnya" maxWidth={720}>
      <Card style={styles.profile}>
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text variant="heading" style={{ color: colors.onPrimary }}>
            {(user?.name ?? '?').slice(0, 1).toUpperCase()}
          </Text>
        </View>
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
      </Card>

      <SectionHeader title="Kelola data" />
      <Card padded={false}>
        <MenuRow icon={Wallet} label="Akun & dompet" onPress={() => router.navigate('/accounts')} />
        <Divider />
        <MenuRow icon={Shapes} label="Kategori & subkategori" onPress={() => router.push('/categories')} />
        <Divider />
        <MenuRow icon={CalendarDays} label="Kalender keuangan" onPress={() => router.push('/calendar')} />
        <MenuRow icon={BarChart3} label="Laporan & export" onPress={() => router.push('/reports')} />
        <MenuRow icon={PieChart} label="Anggaran bulanan" onPress={() => router.push('/budget')} />
        <MenuRow icon={PiggyBank} label="Target tabungan" onPress={() => router.push('/savings')} />
        <MenuRow icon={HandCoins} label="Utang & piutang" onPress={() => router.push('/debts')} />
        <MenuRow icon={Repeat} label="Transaksi berulang & tagihan" onPress={() => router.push('/recurring')} />
        <MenuRow icon={NotebookPen} label="Catatan keuangan" onPress={() => router.push('/notes')} />
        <Divider />
        <MenuRow icon={Bell} label="Notifikasi" onPress={() => router.push('/notifications')} />
      </Card>

      <SectionHeader title="Akun & aplikasi" />
      <Card padded={false}>
        <MenuRow
          icon={Settings}
          label="Pengaturan"
          hint="Profil, password, mata uang, tanggal, tema, backup, keamanan"
          onPress={() => router.push('/settings')}
          testID="more-settings"
        />
        <Divider />
        <MenuRow
          icon={LogOut}
          label="Keluar"
          danger
          onPress={async () => {
            if (await confirm({ title: 'Keluar dari akun?', message: 'Anda perlu masuk kembali untuk melihat data.', confirmLabel: 'Keluar' })) await logout();
          }}
        />
      </Card>

      <Text variant="tiny" color="textFaint" align="center" style={{ marginTop: spacing.xl }}>
        Rupialog · data tersimpan di server dan hanya dapat diakses akun Anda.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, borderRadius: radius.xl },
  avatar: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
});
