// Grafik "Anggaran vs Realisasi" di Beranda: donat total pemakaian + batang horizontal per kategori.
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { formatRupiah, formatRupiahShort } from '@shared/money';
import { Button, Text } from '@/components';
import { DonutChart, Legend } from '@/components/Charts';
import { budgetColor } from '@/features/budgets/colors';
import type { Dashboard } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

const MAX_ROWS = 5;

export function BudgetChart({ budget }: { budget: NonNullable<Dashboard['budget']> }) {
  const { colors } = useTheme();
  const used = budgetColor(budget.percentage, colors);
  const budgetTint = colors.primary + '38';
  const over = budget.remaining < 0;
  const cats = [...budget.categories].sort((a, b) => b.percentage - a.percentage);
  const shown = cats.slice(0, MAX_ROWS);
  const scale = Math.max(1, ...shown.map((c) => Math.max(c.limit, c.spent)));

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={styles.top}>
        <DonutChart
          size={116}
          data={[
            { label: 'Terpakai', value: Math.min(budget.spent, budget.limit), color: used },
            { label: 'Sisa', value: Math.max(0, budget.remaining), color: colors.surfaceAlt },
          ]}
          centerLabel="Terpakai"
          centerValue={`${budget.percentage.toLocaleString('id-ID')}%`}
        />
        <View style={styles.stats}>
          <Stat label="Anggaran" value={formatRupiah(budget.limit)} />
          <Stat label="Realisasi" value={formatRupiah(budget.spent)} color={used} />
          <Stat label={over ? 'Melebihi' : 'Sisa'} value={formatRupiah(Math.abs(budget.remaining))} color={over ? colors.expense : colors.income} />
        </View>
      </View>

      {shown.length ? (
        <View style={{ gap: spacing.md }}>
          <View style={styles.head}>
            <Text variant="label">Per kategori</Text>
            <Legend
              items={[
                { label: 'Anggaran', color: budgetTint },
                { label: 'Realisasi', color: colors.primary },
              ]}
            />
          </View>
          {shown.map((c) => {
            const color = budgetColor(c.percentage, colors);
            return (
              <View key={c.category.id} style={{ gap: 5 }} accessibilityLabel={`${c.category.name}: ${formatRupiah(c.spent)} dari ${formatRupiah(c.limit)}, ${c.percentage}%`}>
                <View style={styles.rowHead}>
                  <View style={[styles.dot, { backgroundColor: c.category.color }]} />
                  <Text variant="caption" weight="600" numberOfLines={1} style={{ flex: 1 }}>
                    {c.category.name}
                  </Text>
                  <Text variant="tiny" color="textMuted">
                    {formatRupiahShort(c.spent)} / {formatRupiahShort(c.limit)}
                  </Text>
                  <Text variant="tiny" weight="700" style={{ color, minWidth: 44, textAlign: 'right' }}>
                    {c.percentage.toLocaleString('id-ID')}%
                  </Text>
                </View>
                {/* Batang anggaran (latar) dan realisasi (isi) pada skala yang sama untuk semua kategori */}
                <View style={styles.track}>
                  <View style={[styles.bar, { width: `${(c.limit / scale) * 100}%`, backgroundColor: budgetTint }]} />
                  <View style={[styles.bar, styles.fill, { width: `${(c.spent / scale) * 100}%`, backgroundColor: color }]} />
                </View>
              </View>
            );
          })}
          {cats.length > MAX_ROWS ? (
            <Button title={`Lihat ${cats.length - MAX_ROWS} kategori lainnya`} variant="ghost" size="sm" onPress={() => router.push('/budget')} />
          ) : null}
        </View>
      ) : (
        <Text variant="caption" color="textMuted">
          Belum ada batas per kategori. Atur di menu Anggaran untuk melihat rinciannya di sini.
        </Text>
      )}
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text variant="label" weight="700" numberOfLines={1} style={[{ fontVariant: ['tabular-nums'] }, color ? { color } : undefined]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, flexWrap: 'wrap' },
  stats: { flex: 1, minWidth: 150, maxWidth: 300, gap: spacing.sm },
  stat: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  track: { height: 10, borderRadius: radius.pill, overflow: 'hidden' },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.pill },
  fill: { top: 2, bottom: 2 },
});
