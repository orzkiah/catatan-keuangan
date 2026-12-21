import { router } from 'expo-router';
import { ChevronRight, ShieldCheck } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatShort } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Text } from '@/components';
import type { SafeToSpend } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Satu angka: berapa yang aman dipakai hari ini tanpa mengganggu tagihan sampai gajian. Ketuk untuk mengatur jadwal gaji & tagihan. */
export function SafeToSpendCard({ s }: { s: SafeToSpend }) {
  const { colors } = useTheme();
  const over = s.amount < 0;
  const used = s.daily ? Math.min(1, s.spentToday / s.daily) : 1;
  const until = s.basis === 'SALARY' ? `gajian ${formatShort(s.payday)}` : 'akhir bulan';

  return (
    <Pressable
      onPress={() => router.push('/recurring')}
      accessibilityRole="button"
      accessibilityLabel={`Aman dibelanjakan hari ini ${formatRupiah(s.amount)}. Jatah ${formatRupiah(s.daily)} per hari sampai ${until}.`}
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border }]}
    >
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: over ? colors.expenseSoft : colors.incomeSoft }]}>
          <ShieldCheck size={20} color={over ? colors.expense : colors.income} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="caption" color="textMuted">
            {over ? 'Melewati jatah hari ini' : 'Aman dibelanjakan hari ini'}
          </Text>
          <Text variant="heading" color={over ? 'expense' : 'text'}>
            {formatRupiah(Math.abs(s.amount))}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.textMuted} />
      </View>

      <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
        <View style={[styles.fill, { width: `${used * 100}%`, backgroundColor: over ? colors.expense : colors.primary }]} />
      </View>

      <View style={styles.row}>
        <Text variant="tiny" color="textMuted">
          Terpakai {formatRupiah(s.spentToday)} dari {formatRupiah(s.daily)}
        </Text>
        <Text variant="tiny" color="textMuted">
          {s.days} hari ke {until}
        </Text>
      </View>
      <Text variant="tiny" color="textMuted">
        {s.basis === 'SALARY'
          ? `Saldo siap pakai ${formatRupiah(s.balance)}, tagihan sebelum gajian ${formatRupiah(s.bills)}`
          : 'Atur jadwal gaji di Transaksi berulang agar hitungan lebih tepat'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, marginBottom: spacing.xxl },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: spacing.xs },
  fill: { height: '100%', borderRadius: 3 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
});
