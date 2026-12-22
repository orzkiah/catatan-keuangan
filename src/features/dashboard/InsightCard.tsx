import { Lightbulb, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { IconTile, Text } from '@/components';
import type { Insight } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

type Tone = 'good' | 'bad' | 'info';
type Row = { title: string; sub: string; amount: number; note: string; tone: Tone; muted?: boolean };

const pctText = (pct: number) => `${pct > 0 ? 'Naik' : 'Turun'} ${Math.abs(pct)}%`;

/** Satu baris ringkasan dari angka mentah server (nominal ikut disamarkan bila mode sembunyikan aktif). */
function rowOf(i: Insight): Row {
  switch (i.kind) {
    case 'expense_total':
      return { title: 'Pengeluaran', sub: pctText(i.pct), amount: i.current, note: `dari ${formatRupiah(i.previous)}`, tone: i.pct > 0 ? 'bad' : 'good' };
    case 'category_up':
      return { title: i.category, sub: pctText(i.pct), amount: i.current, note: `dari ${formatRupiah(i.previous)}`, tone: 'bad' };
    case 'category_new':
      return { title: i.category, sub: 'Pengeluaran baru', amount: i.current, note: `dari ${formatRupiah(0)}`, tone: 'bad' };
    case 'category_down':
      if (!i.current) return { title: i.category, sub: 'Belum ada transaksi', amount: 0, note: `dari ${formatRupiah(i.previous)}`, tone: 'good', muted: true };
      return { title: i.category, sub: pctText(i.pct), amount: i.current, note: `dari ${formatRupiah(i.previous)}`, tone: 'good' };
    case 'top_category':
      return { title: i.category, sub: 'Pengeluaran terbesar', amount: i.current, note: `${i.share}% dari total`, tone: 'info', muted: true };
    case 'projection': {
      const over = !!i.income && i.projected > i.income;
      return {
        title: 'Perkiraan bulan ini',
        sub: i.income ? (over ? 'Melebihi pemasukan' : 'Di bawah pemasukan') : 'Sampai akhir periode',
        amount: i.projected,
        note: over ? 'Perlu hemat' : 'Aman',
        tone: over ? 'bad' : 'info',
        muted: !over,
      };
    }
  }
}

/** `running`: periode belum selesai, jadi server membandingkan sampai hari yang sama saja (Laporan memakai periode penuh). */
export function InsightCard({ items, running }: { items: Insight[]; running?: boolean }) {
  const { colors } = useTheme();
  if (!items.length) return null;
  const look: Record<Tone, { Icon: LucideIcon; color: string }> = {
    good: { Icon: TrendingDown, color: colors.income },
    bad: { Icon: TrendingUp, color: colors.expense },
    info: { Icon: Lightbulb, color: colors.transfer },
  };
  return (
    <View style={styles.list} accessibilityLabel="Ringkasan otomatis">
      {items.some((i) => 'previous' in i) ? (
        <Text variant="caption" color="textMuted">
          {running ? 'Dibanding periode lalu sampai hari yang sama' : 'Dibanding periode sebelumnya'}
        </Text>
      ) : null}
      {items.map((i, idx) => {
        const r = rowOf(i);
        const { Icon, color } = look[r.tone];
        return (
          <View key={idx} style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <IconTile icon={Icon} color={color} />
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
              <Text variant="caption" numberOfLines={1} style={[styles.num, { color: r.muted ? colors.textMuted : color }]}>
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
  left: { flex: 1, minWidth: 0, gap: 2 },
  right: { alignItems: 'flex-end', gap: 2, flexShrink: 0, maxWidth: '50%' },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right' },
});
