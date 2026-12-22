import { router } from 'expo-router';
import { Clock } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatShort } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Text } from '@/components';
import { ADJUSTMENT_ICON, iconByName, TRANSFER_ICON } from '@/lib/icons';
import type { Transaction } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Warna, ikon, tanda, dan label sebuah transaksi — dipakai konsisten di semua layar. */
export function useTxVisual(t: Pick<Transaction, 'type' | 'category' | 'adjustmentSign'>) {
  const { colors } = useTheme();
  switch (t.type) {
    case 'INCOME':
      return { color: colors.income, iconColor: t.category?.color ?? colors.income, Icon: iconByName(t.category?.icon), sign: 1 };
    case 'EXPENSE':
      return { color: colors.expense, iconColor: t.category?.color ?? colors.expense, Icon: iconByName(t.category?.icon), sign: -1 };
    case 'TRANSFER':
      return { color: colors.transfer, iconColor: colors.transfer, Icon: TRANSFER_ICON, sign: 0 };
    default:
      return { color: colors.textMuted, iconColor: colors.textMuted, Icon: ADJUSTMENT_ICON, sign: t.adjustmentSign ?? 1 };
  }
}

export function formatTxAmount(t: Pick<Transaction, 'type' | 'amount' | 'adjustmentSign'>) {
  if (t.type === 'TRANSFER') return formatRupiah(t.amount);
  const sign = t.type === 'INCOME' ? 1 : t.type === 'EXPENSE' ? -1 : (t.adjustmentSign ?? 1);
  return formatRupiah(sign * t.amount, { sign: true });
}

/** boxed: tiap transaksi jadi kartu sendiri dengan jarak antar-baris (daftar Transaksi). */
export function TxRow({ t, showDate = true, onPress, boxed }: { t: Transaction; showDate?: boolean; onPress?: () => void; boxed?: boolean }) {
  const { colors } = useTheme();
  const v = useTxVisual(t);
  // 00:00 = dicatat otomatis oleh jadwal; jamnya tidak diketahui, jadi tidak ditampilkan.
  const when = showDate ? formatShort(t.date) : t.time === '00:00' ? null : t.time;
  // Waktu di depan: kalau barisnya sempit, yang terpotong nama kategorinya, bukan tanggalnya.
  const what = t.type === 'TRANSFER' ? `${t.account.name} → ${t.toAccount?.name ?? ''}` : (t.subcategory?.name ?? t.category?.name ?? (t.type === 'ADJUSTMENT' ? 'Penyesuaian saldo' : null));
  const subtitle = [when, what].filter(Boolean).join(' · ');
  return (
    <Pressable
      testID={`tx-${t.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${t.name}, ${formatTxAmount(t)}`}
      onPress={onPress ?? (() => router.push({ pathname: '/transaction/[id]', params: { id: t.id } }))}
      style={({ pressed, hovered }) => [
        styles.row,
        boxed && [styles.boxed, { borderColor: colors.border }],
        { backgroundColor: pressed || hovered ? colors.surfaceAlt : boxed ? colors.surface : 'transparent' },
      ]}
    >
      {/* Ikon netral; warna kategori hanya sebagai titik kecil (data, bukan hiasan). */}
      <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
        <v.Icon size={18} color={colors.textMuted} strokeWidth={1.75} />
        <View style={[styles.dot, { backgroundColor: v.iconColor, borderColor: colors.surface }]} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="500" numberOfLines={1}>
          {t.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {t.status === 'PENDING' ? <Clock size={12} color={colors.warning} /> : null}
          <Text variant="tiny" weight="400" color="textMuted" numberOfLines={1} style={{ flexShrink: 1, marginTop: 2 }}>
            {t.status === 'PENDING' ? 'Tertunda · ' : ''}
            {subtitle}
          </Text>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', maxWidth: '45%' }}>
        <Text weight="600" style={{ color: t.type === 'INCOME' ? colors.income : t.type === 'EXPENSE' ? colors.text : colors.textMuted }} numberOfLines={1}>
          {formatTxAmount(t)}
        </Text>
        <Text variant="tiny" color="textFaint" numberOfLines={1}>
          {t.type === 'TRANSFER' ? 'Transfer' : t.account.name}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.sm, borderRadius: radius.md, minHeight: 60 },
  boxed: { borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, minHeight: 76 },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: -2, bottom: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
