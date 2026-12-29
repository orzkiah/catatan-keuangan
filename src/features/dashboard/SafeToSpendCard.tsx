import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatShort } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { IconTile, Text } from '@/components';
import { iconByName, OVER_ICON } from '@/lib/icons';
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
        <IconTile icon={over ? OVER_ICON : iconByName('shield-check')} color={over ? colors.expense : colors.income} />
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

      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.fill, { width: `${used * 100}%`, backgroundColor: over ? colors.expense : colors.primaryText }]} />
      </View>

      <Line label="Terpakai hari ini" value={`${formatRupiah(s.spentToday)} dari ${formatRupiah(s.daily)}`} />
      {s.bills ? <Line label="Disisihkan untuk tagihan" value={formatRupiah(s.bills)} /> : null}
      {s.basis === 'SALARY' ? (
        <Line label={`Gajian ${formatShort(s.payday)}`} value={`${s.days} hari lagi`} />
      ) : (
        <>
          <Line label="Sisa bulan ini" value={`${s.days} hari`} />
          <Text variant="caption" weight="600" color="primary">
            Atur jadwal gaji agar hitungan lebih tepat
          </Text>
        </>
      )}
    </Pressable>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text variant="caption" weight="500">
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, marginBottom: spacing.xxl },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginVertical: spacing.xs },
  fill: { height: '100%', borderRadius: 3 },
  // Teks sebaris tidak menyusut di Android: yang tidak muat pindah utuh ke baris berikutnya.
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.sm },
});
