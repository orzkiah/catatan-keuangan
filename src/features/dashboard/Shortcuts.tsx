// Tombol pintas Beranda: Anggaran bulanan, Target tabungan, Utang & piutang.
// Keterangan di bawah label diambil dari data asli (bukan teks hiasan).
import { router } from 'expo-router';
import { ChevronRight, HandCoins, PieChart, PiggyBank, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatRupiahShort } from '@shared/money';
import { Text } from '@/components';
import { useDebts, useSavings } from '@/features/data';
import type { Dashboard } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export function Shortcuts({ d }: { d?: Dashboard }) {
  const { colors } = useTheme();
  const savings = useSavings();
  const debts = useDebts();

  const budgetSub = !d ? '…' : d.budget ? `Terpakai ${d.budget.percentage.toLocaleString('id-ID')}%` : 'Belum diatur';
  const savingsSub = !savings.data
    ? '…'
    : savings.data.items.length === 0
      ? 'Buat target'
      : `Rp${formatRupiahShort(savings.data.totalCollected)} terkumpul`;
  const debtSub = !debts.data
    ? '…'
    : debts.data.summary.activeCount === 0
      ? 'Tidak ada tagihan'
      : debts.data.summary.overdueCount > 0
        ? `${debts.data.summary.overdueCount} terlambat`
        : `${debts.data.summary.activeCount} berjalan`;

  return (
    <View style={styles.row}>
      <Shortcut icon={PieChart} tone={colors.primary} label="Anggaran" sub={budgetSub} warn={!!d?.budget && d.budget.percentage >= 100} onPress={() => router.push('/budget')} />
      <Shortcut icon={PiggyBank} tone={colors.saving} label="Tabungan" sub={savingsSub} onPress={() => router.push('/savings')} />
      <Shortcut icon={HandCoins} tone={colors.warning} label="Utang & Piutang" sub={debtSub} warn={(debts.data?.summary.overdueCount ?? 0) > 0} onPress={() => router.push('/debts')} />
    </View>
  );
}

function Shortcut({ icon: Icon, tone, label, sub, warn, onPress }: { icon: LucideIcon; tone: string; label: string; sub: string; warn?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${sub}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        isDesktop && styles.tileWide,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: tone + '1A' }]}>
        <Icon size={20} color={tone} />
      </View>
      <View style={{ flex: isDesktop ? 1 : undefined, alignItems: isDesktop ? 'flex-start' : 'center', minWidth: 0 }}>
        <Text weight="700" variant={isDesktop ? 'body' : 'label'} numberOfLines={1} align={isDesktop ? undefined : 'center'}>
          {label}
        </Text>
        <Text variant="tiny" numberOfLines={1} align={isDesktop ? undefined : 'center'} style={{ color: warn ? colors.expense : colors.textMuted }}>
          {sub}
        </Text>
      </View>
      {isDesktop ? <ChevronRight size={18} color={colors.textFaint} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm + 2, marginBottom: spacing.lg },
  tile: { flex: 1, minWidth: 0, alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.sm, borderRadius: radius.lg, borderWidth: 1 },
  tileWide: { flexDirection: 'row', paddingHorizontal: spacing.lg, gap: spacing.md },
  icon: { width: 44, height: 44, borderRadius: radius.md + 2, alignItems: 'center', justifyContent: 'center' },
});
