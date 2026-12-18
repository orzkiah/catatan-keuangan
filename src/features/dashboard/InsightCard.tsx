import { Lightbulb, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { Text } from '@/components';
import type { Insight } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

type Tone = 'good' | 'bad' | 'info';
type Row = { title: string; sub: string; amount: number; note: string; tone: Tone; muted?: boolean };

const pctText = (pct: number) => `${pct > 0 ? 'Naik' : 'Turun'} ${Math.abs(pct)}% dari lalu`;

/** Satu baris ringkasan dari angka mentah server (nominal ikut disamarkan bila mode sembunyikan aktif). */
function rowOf(i: Insight): Row {
  switch (i.kind) {
    case 'expense_total':
      return { title: `Pengeluaran ${i.pct > 0 ? 'naik' : 'turun'}`, sub: pctText(i.pct), amount: i.current, note: `dari ${formatRupiah(i.previous)}`, tone: i.pct > 0 ? 'bad' : 'good' };
    case 'category_up':
      return { title: i.category, sub: pctText(i.pct), amount: i.current, note: `dari ${formatRupiah(i.previous)}`, tone: 'bad' };
    case 'category_new':
      return { title: 'Pengeluaran baru', sub: `Kategori ${i.category}`, amount: i.current, note: `Periode lalu ${formatRupiah(0)}`, tone: 'bad' };
    case 'category_down':
      if (!i.current) return { title: i.category, sub: 'Belum ada transaksi', amount: 0, note: `Lalu ${formatRupiah(i.previous)}`, tone: 'good', muted: true };
      return { title: i.category, sub: pctText(i.pct), amount: i.current, note: `dari ${formatRupiah(i.previous)}`, tone: 'good' };
    case 'top_category':
      return { title: i.category, sub: `Terbesar, ${i.share}% pengeluaran`, amount: i.current, note: 'Kategori teratas', tone: 'info', muted: true };
    case 'projection': {
      const over = !!i.income && i.projected > i.income;
      return {
        title: 'Perkiraan bulan ini',
        sub: i.income ? (over ? 'Melebihi pemasukan' : 'Di bawah pemasukan') : 'Sampai akhir bulan',
        amount: i.projected,
        note: over ? 'Perlu hemat' : 'Pola aman',
        tone: over ? 'bad' : 'info',
        muted: !over,
      };
    }
  }
}

export function InsightCard({ items }: { items: Insight[] }) {
  const { colors } = useTheme();
  if (!items.length) return null;
  const look: Record<Tone, { Icon: LucideIcon; color: string; bg: string }> = {
    good: { Icon: TrendingDown, color: colors.income, bg: colors.incomeSoft },
    bad: { Icon: TrendingUp, color: colors.expense, bg: colors.expenseSoft },
    info: { Icon: Lightbulb, color: colors.transfer, bg: colors.transferSoft },
  };
  return (
    <View style={styles.list} accessibilityLabel="Ringkasan otomatis">
      {items.map((i, idx) => {
        const r = rowOf(i);
        const { Icon, color, bg } = look[r.tone];
        return (
          <View key={idx} style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.icon, { backgroundColor: bg }]}>
              <Icon size={18} color={color} />
            </View>
            <View style={styles.left}>
              <Text weight="600" numberOfLines={1}>
                {r.title}
              </Text>
              <Text variant="caption" color="textMuted" numberOfLines={1}>
                {r.sub}
              </Text>
            </View>
            <View style={styles.right}>
              <Text weight="600" numberOfLines={1} style={styles.num}>
                {formatRupiah(r.amount)}
              </Text>
              <Text variant="caption" weight="600" numberOfLines={1} style={[styles.num, { color: r.muted ? colors.textMuted : color }]}>
                {r.note}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 68, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  left: { flex: 1, minWidth: 0, gap: 2 },
  right: { alignItems: 'flex-end', gap: 2, flexShrink: 0, maxWidth: '50%' },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right' },
});
