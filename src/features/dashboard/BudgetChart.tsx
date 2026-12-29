// Grafik "Anggaran terpakai" di Beranda: satu bilah progres total + batang horizontal per kategori.
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { formatRupiah, formatRupiahShort } from '@shared/money';
import { Button, ProgressBar, Text } from '@/components';
import { Legend } from '@/components/Charts';
import { budgetColor } from '@/features/budgets/colors';
import { iconByName } from '@/lib/icons';
import type { Dashboard } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

const MAX_ROWS = 5;

export function BudgetChart({ budget }: { budget: NonNullable<Dashboard['budget']> }) {
  const { colors } = useTheme();
  const used = budgetColor(budget.percentage, colors);
  const budgetTint = colors.primaryText + '38';
  const over = budget.remaining < 0;
  const cats = [...budget.categories].sort((a, b) => b.percentage - a.percentage);
  const shown = cats.slice(0, MAX_ROWS);
  const scale = Math.max(1, ...shown.map((c) => Math.max(c.limit, c.spent)));

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <View style={styles.stat}>
          <Text variant="label">{`${formatRupiah(budget.spent)} dari ${formatRupiah(budget.limit)}`}</Text>
          <Text variant="label" weight="600" style={{ color: used }}>
            {budget.percentage.toLocaleString('id-ID')}%
          </Text>
        </View>
        <ProgressBar value={budget.percentage} color={used} />
        <Text variant="caption" color={over ? 'expense' : 'textMuted'}>
          {over ? 'Melebihi anggaran' : 'Sisa'} {formatRupiah(Math.abs(budget.remaining))}
        </Text>
      </View>

      {shown.length ? (
        <View style={{ gap: spacing.md }}>
          <View style={styles.head}>
            <Text variant="label">Per kategori</Text>
            <Legend
              items={[
                { label: 'Batas', color: budgetTint },
                { label: 'Terpakai', color: colors.primaryText },
              ]}
            />
          </View>
          {shown.map((c) => {
            const color = budgetColor(c.percentage, colors);
            const v = { Icon: iconByName(c.category.icon) };
            return (
              <View key={c.category.id} style={{ gap: spacing.xs }} accessibilityLabel={`${c.category.name}: ${formatRupiah(c.spent)} dari ${formatRupiah(c.limit)}, ${c.percentage}%`}>
                <View style={styles.rowHead}>
                  <v.Icon size={14} color={c.category.color} />
                  <Text variant="caption" weight="500" numberOfLines={1} style={{ flex: 1 }}>
                    {c.category.name}
                  </Text>
                  <Text variant="tiny" color="textMuted">
                    {formatRupiahShort(c.spent)} / {formatRupiahShort(c.limit)}
                  </Text>
                  <Text variant="tiny" weight="500" style={{ color, minWidth: 44, textAlign: 'right' }}>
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

const styles = StyleSheet.create({
  stat: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { height: 10, borderRadius: radius.pill, overflow: 'hidden' },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.pill },
  fill: { top: 2, bottom: 2 },
});
