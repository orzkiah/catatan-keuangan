import { router } from 'expo-router';
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Button, Card, Text } from '@/components';
import { AreaLineChart, DonutChart, GroupedBarChart, Legend } from '@/components/Charts';
import { TxRow } from '@/features/transactions/TxRow';
import type { Report, ReportColumn, ReportSummaryItem } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { changeTone, formatValue } from './format';

const GAP = spacing.md;

/** Lebar wadah (diukur saat tata letak) — dipakai untuk grid & tabel yang menyesuaikan layar. */
function useMeasuredWidth() {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };
  return { width, onLayout };
}

export function ReportView({ r }: { r: Report }) {
  const { width, onLayout } = useMeasuredWidth();
  // Kolom ringkasan menurut lebar nyata area konten (bukan lebar jendela, karena ada sidebar di desktop).
  const maxCols = width >= 860 ? 4 : width >= 560 ? 3 : 2;
  // Hindari baris terakhir yang bolong: pilih jumlah kolom terbesar yang membagi habis jumlah kartu.
  const n = r.summary.length;
  const cols = [maxCols, maxCols - 1, 2].find((c) => c >= 2 && n % c === 0) ?? maxCols;
  const tileW = width ? Math.floor((width - GAP * (cols - 1)) / cols) : undefined;
  return (
    <View style={{ gap: spacing.xl }}>
      <View style={styles.grid} onLayout={onLayout}>
        {width ? r.summary.map((s) => <SummaryTile key={s.key} s={s} width={tileW!} />) : null}
      </View>
      {r.chart ? <ChartCard r={r} /> : null}
      {r.table ? <TableCard r={r} /> : null}
      {r.transactions ? <TxCard r={r} /> : null}
    </View>
  );
}

function SummaryTile({ s, width }: { s: ReportSummaryItem; width: number }) {
  const { colors } = useTheme();
  const has = s.changePct !== undefined && s.changePct !== null;
  const tone = has ? changeTone(s.key, s.changePct!) : 'neutral';
  const toneColor = tone === 'income' ? colors.income : tone === 'expense' ? colors.expense : colors.textMuted;
  const toneBg = tone === 'income' ? colors.incomeSoft : tone === 'expense' ? colors.expenseSoft : colors.surfaceAlt;
  const Icon = !has || s.changePct === 0 ? Minus : s.changePct! > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <Card style={[styles.tile, { width }]}>
      <Text variant="caption" color="textMuted" numberOfLines={2} style={styles.tileLabel}>
        {s.label}
      </Text>
      <Text variant="subheading" numberOfLines={1} fitChars={width < 170 ? 11 : 14}>
        {formatValue(s.value, s.format)}
      </Text>
      <View style={styles.tileFoot}>
        {has ? (
          <View style={styles.change}>
            <View style={[styles.changePill, { backgroundColor: toneBg }]}>
              <Icon size={12} color={toneColor} />
              <Text variant="tiny" weight="700" style={{ color: toneColor }}>
                {formatValue(s.changePct, 'change')}
              </Text>
            </View>
            <Text variant="tiny" color="textFaint" numberOfLines={1} style={{ flexShrink: 1 }}>
              vs {formatValue(s.previous ?? 0, 'money')}
            </Text>
          </View>
        ) : null}
        {s.hint ? (
          <Text variant="tiny" color="textFaint" numberOfLines={2}>
            {s.hint}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

function ChartCard({ r }: { r: Report }) {
  const c = r.chart!;
  const empty = c.kind === 'donut' ? c.items.length === 0 : c.kind === 'bars' ? c.points.every((p) => p.values.every((v) => !v)) : c.points.length === 0;
  return (
    <Card style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="subheading">Grafik</Text>
        {c.kind === 'bars' && !empty ? <Legend items={c.series} /> : null}
      </View>
      {empty ? (
        <Text color="textMuted">Belum ada data untuk digambar pada periode ini.</Text>
      ) : c.kind === 'bars' ? (
        <GroupedBarChart data={c.points} series={c.series} height={220} />
      ) : c.kind === 'line' ? (
        <AreaLineChart points={c.points} height={220} />
      ) : (
        <View style={styles.donutRow}>
          <DonutChart
            data={c.items}
            centerLabel="Total"
            centerValue={formatValue(
              c.items.reduce((s, i) => s + i.value, 0),
              'money',
            )}
          />
          <View style={{ flex: 1, minWidth: 220, gap: spacing.md }}>
            {c.items.map((i) => (
              <View
                key={i.label}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                }}
              >
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    backgroundColor: i.color,
                  }}
                />
                <Text variant="caption" style={{ flex: 1 }} numberOfLines={1}>
                  {i.label}
                </Text>
                <Text variant="caption" weight="700">
                  {formatValue(i.value, 'money')}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </Card>
  );
}

/** Lebar minimum kolom menurut isinya. */
const minWidth = (c: ReportColumn, i: number) => (i === 0 ? 150 : c.format === 'money' ? 124 : c.format === 'text' || c.format === 'date' ? 108 : c.format === 'change' ? 100 : 84);

/**
 * Tabel: kolom pertama (nama) mendapat sisa ruang sehingga tabel selalu memenuhi lebar kartu;
 * bila layar terlalu sempit untuk lebar minimum semua kolom, tabel bisa digeser ke samping.
 */
function TableCard({ r }: { r: Report }) {
  const { colors } = useTheme();
  const t = r.table!;
  const { width: outer, onLayout } = useMeasuredWidth();
  // onLayout mengukur lebar termasuk padding kiri-kanan kartu
  const width = Math.max(0, outer - spacing.lg * 2);
  const mins = t.columns.map(minWidth);
  const total = mins.reduce((a, b) => a + b, 0);
  const extra = Math.max(0, width - total);
  // Sisa ruang: 40% untuk kolom pertama, sisanya dibagi rata ke kolom lain agar angka tidak berdesakan.
  const widths = mins.map((w, i) => (t.columns.length === 1 ? w + extra : i === 0 ? w + extra * 0.4 : w + (extra * 0.6) / (t.columns.length - 1)));
  const scrolls = width > 0 && total > width;

  const cell = (row: Record<string, unknown>, c: ReportColumn, i: number, bold?: boolean) => {
    const v = row[c.key];
    const n = typeof v === 'number' ? v : null;
    const color = c.format === 'change' && n !== null && n !== 0 ? (changeTone(c.key === 'change' ? (t.columns[1]?.key ?? '') : c.key, n) === 'income' ? colors.income : colors.expense) : undefined;
    const right = c.align === 'right';
    return (
      <View key={c.key} style={[styles.cell, { width: widths[i] }, right && styles.cellRight]}>
        {i === 0 && typeof row.color === 'string' ? <View style={[styles.dot, { backgroundColor: row.color }]} /> : null}
        <Text
          variant="caption"
          weight={bold ? '800' : i === 0 ? '600' : '400'}
          numberOfLines={2}
          style={[{ flexShrink: 1, fontVariant: ['tabular-nums'] }, right && { textAlign: 'right' }, color ? { color } : undefined]}
        >
          {formatValue(v, c.format)}
        </Text>
      </View>
    );
  };

  const table = (
    <View>
      <View style={[styles.tr, styles.thead, { backgroundColor: colors.surfaceAlt }]}>
        {t.columns.map((c, i) => (
          <View key={c.key} style={[styles.cell, styles.th, { width: widths[i] }, c.align === 'right' && styles.cellRight]}>
            <Text variant="tiny" color="textMuted" weight="700" numberOfLines={1} style={c.align === 'right' ? { textAlign: 'right' } : undefined}>
              {c.label.toUpperCase()}
            </Text>
          </View>
        ))}
      </View>
      {t.rows.map((row, k) => (
        <View
          key={k}
          style={[
            styles.tr,
            {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
            },
            k % 2 === 1 && { backgroundColor: colors.background },
          ]}
        >
          {t.columns.map((c, i) => cell(row, c, i))}
        </View>
      ))}
      {t.totals ? <View style={[styles.tr, styles.tfoot, { borderColor: colors.text, backgroundColor: colors.primarySoft }]}>{t.columns.map((c, i) => cell(t.totals!, c, i, true))}</View> : null}
    </View>
  );

  return (
    <Card style={[styles.section, { paddingHorizontal: 0 }]}>
      <View style={[styles.sectionHead, { paddingHorizontal: spacing.lg }]}>
        <Text variant="subheading">{t.title}</Text>
        {t.rows.length ? (
          <Text variant="caption" color="textFaint">
            {t.rows.length} baris
            {scrolls ? ' · geser untuk melihat semua kolom' : ''}
          </Text>
        ) : null}
      </View>
      {t.rows.length === 0 ? (
        <Text color="textMuted" style={{ paddingHorizontal: spacing.lg }}>
          Tidak ada data pada periode ini.
        </Text>
      ) : (
        <View style={{ paddingHorizontal: spacing.lg }} onLayout={onLayout}>
          {outer === 0 ? null : scrolls ? (
            <ScrollView horizontal showsHorizontalScrollIndicator style={{ marginHorizontal: -spacing.lg }} contentContainerStyle={{ paddingHorizontal: spacing.lg }}>
              {table}
            </ScrollView>
          ) : (
            table
          )}
        </View>
      )}
    </Card>
  );
}

const TX_STEP = 20;
function TxCard({ r }: { r: Report }) {
  const [shown, setShown] = useState(TX_STEP);
  const txs = r.transactions!;
  return (
    <Card style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="subheading">Detail transaksi</Text>
        <Text variant="caption" color="textFaint">
          {txs.length.toLocaleString('id-ID')} transaksi
        </Text>
      </View>
      {txs.length === 0 ? <Text color="textMuted">Tidak ada transaksi pada periode ini.</Text> : null}
      <View style={{ gap: spacing.xs }}>
        {txs.slice(0, shown).map((t) => (
          <TxRow
            key={t.id}
            t={t}
            onPress={() =>
              router.push({
                pathname: '/transaction/[id]',
                params: { id: t.id },
              })
            }
          />
        ))}
      </View>
      {shown < txs.length ? <Button title={`Tampilkan ${Math.min(TX_STEP, txs.length - shown)} lagi`} variant="ghost" onPress={() => setShown((n) => n + TX_STEP)} /> : null}
      {r.transactionsTruncated ? (
        <Text variant="tiny" color="textFaint">
          Hanya 500 transaksi pertama yang ditampilkan. Untuk semua transaksi gunakan Export di menu Transaksi.
        </Text>
      ) : null}
    </Card>
  );
}

export function ReportTypeChip({ label, icon: Icon, active, onPress }: { label: string; icon: LucideIcon; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? colors.primary : colors.surface,
          borderColor: active ? colors.primary : colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Icon size={16} color={active ? colors.onPrimary : colors.primary} />
      <Text variant="label" style={{ color: active ? colors.onPrimary : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: { padding: spacing.lg, gap: spacing.xs },
  tileLabel: { minHeight: 18 },
  tileFoot: { marginTop: 'auto', gap: 4, paddingTop: spacing.xs },
  change: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  changePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  section: { gap: spacing.lg },
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  donutRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xxl,
  },
  tr: { flexDirection: 'row', alignItems: 'stretch' },
  thead: { borderRadius: radius.sm },
  th: { paddingVertical: 10 },
  tfoot: {
    borderTopWidth: 1.5,
    borderBottomLeftRadius: radius.sm,
    borderBottomRightRadius: radius.sm,
  },
  cell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
  },
  cellRight: { justifyContent: 'flex-end' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
