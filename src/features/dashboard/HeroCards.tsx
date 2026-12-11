// Kartu ringkasan teratas di Beranda: saldo (biru bergradasi + tren), pemasukan & pengeluaran
// (grafik batang mini 6 bulan + tabel ringkas). Semua angka dari data dashboard asli.
import { ArrowDownLeft, ArrowUpRight, PiggyBank, TrendingDown, TrendingUp, Wallet, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { MONTHS_SHORT_ID } from '@shared/dates';
import { formatRupiah, formatRupiahShort } from '@shared/money';
import { Card, Text } from '@/components';
import type { Dashboard } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

const W = 'rgba(255,255,255,';

export function HeroCards({ d, isPhone }: { d: Dashboard; isPhone: boolean }) {
  const { colors } = useTheme();
  const size = isPhone ? styles.phone : styles.wide;
  return (
    <>
      <BalanceCard d={d} style={size} />
      <FlowCard
        title="Pemasukan"
        icon={ArrowDownLeft}
        color={colors.income}
        value={d.income}
        previous={d.comparison.income.previous}
        change={d.comparison.income.changePct}
        good="up"
        series={d.charts.monthly.map((m) => ({ month: m.month, value: m.income }))}
        style={size}
      />
      <FlowCard
        title="Pengeluaran"
        icon={ArrowUpRight}
        color={colors.expense}
        value={d.expense}
        previous={d.comparison.expense.previous}
        change={d.comparison.expense.changePct}
        good="down"
        series={d.charts.monthly.map((m) => ({ month: m.month, value: m.expense }))}
        style={size}
      />
    </>
  );
}

function BalanceCard({ d, style }: { d: Dashboard; style: object }) {
  const { colors } = useTheme();
  const points = d.charts.balanceTrend.map((p) => p.balance);
  return (
    <Card tone="primary" padded={false} style={[styles.card, style, { overflow: 'hidden' }]} testID="card-balance">
      {/* Latar: gradasi biru + lingkaran dekoratif */}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="heroBg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#4A63FF" />
            <Stop offset="1" stopColor={colors.primary === '#2D4BFF' ? '#1A2FC9' : colors.primary} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#heroBg)" />
      </Svg>
      <View style={styles.blobA} />
      <View style={styles.blobB} />

      <View style={styles.inner}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: W + '0.18)' }]}>
            <Wallet size={18} color="#fff" />
          </View>
          <Text variant="label" style={{ color: W + '0.9)', flex: 1 }}>
            Total Saldo
          </Text>
          <View style={[styles.pill, { backgroundColor: W + '0.16)' }]}>
            <Text variant="tiny" weight="700" style={{ color: '#fff' }}>
              Hari ini
            </Text>
          </View>
        </View>
        <Text variant="title" style={{ color: '#fff' }} numberOfLines={1} fitChars={11}>
          {formatRupiah(d.totalBalance)}
        </Text>
        <Sparkline values={points} />
        <View style={[styles.table, { borderColor: W + '0.22)' }]}>
          <TableRow label="Arus bersih" value={formatRupiah(d.net, { sign: true })} light />
          <TableRow label="Tabungan" value={formatRupiah(d.totalSavings)} light icon={PiggyBank} />
        </View>
      </View>
    </Card>
  );
}

function FlowCard({
  title,
  icon: Icon,
  color,
  value,
  previous,
  change,
  good,
  series,
  style,
}: {
  title: string;
  icon: LucideIcon;
  color: string;
  value: number;
  previous: number;
  change: number | null;
  good: 'up' | 'down';
  series: { month: string; value: number }[];
  style: object;
}) {
  const { colors } = useTheme();
  const positive = change !== null && change >= 0;
  const isGood = change === null ? null : good === 'up' ? positive : !positive;
  const tone = isGood === null ? colors.textMuted : isGood ? colors.income : colors.expense;
  const Trend = positive ? TrendingUp : TrendingDown;
  const avg = series.length ? Math.round(series.reduce((s, m) => s + m.value, 0) / series.length) : 0;
  return (
    <Card padded={false} style={[styles.card, style, { overflow: 'hidden' }]}>
      <View style={[styles.accent, { backgroundColor: color }]} />
      <View style={styles.inner}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: color + '1F' }]}>
            <Icon size={18} color={color} />
          </View>
          <Text variant="label" color="textMuted" style={{ flex: 1 }}>
            {title}
          </Text>
          <View style={[styles.pill, { backgroundColor: tone + '1A' }]}>
            {change !== null ? <Trend size={12} color={tone} /> : null}
            <Text variant="tiny" weight="700" style={{ color: tone }}>
              {change === null ? 'Baru' : `${positive ? '+' : ''}${change.toLocaleString('id-ID')}%`}
            </Text>
          </View>
        </View>
        <Text variant="title" numberOfLines={1} fitChars={11} style={{ color }}>
          {formatRupiah(value)}
        </Text>
        <MiniBars series={series} color={color} />
        <View style={[styles.table, { borderColor: colors.border }]}>
          <TableRow label="Periode lalu" value={change === null && previous === 0 ? 'Belum ada data' : formatRupiah(previous)} />
          <TableRow label="Rata-rata 6 bln" value={formatRupiah(avg)} />
        </View>
      </View>
    </Card>
  );
}

function TableRow({ label, value, light, icon: Icon }: { label: string; value: string; light?: boolean; icon?: LucideIcon }) {
  const { colors } = useTheme();
  return (
    <View style={styles.tr}>
      {Icon ? <Icon size={12} color={light ? W + '0.75)' : colors.textMuted} /> : null}
      <Text variant="tiny" style={{ flex: 1, color: light ? W + '0.78)' : colors.textMuted }} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="caption" weight="700" style={{ color: light ? '#fff' : colors.text }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** Garis tren saldo (putih) dengan area transparan. */
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <View style={{ height: 44 }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 36 - ((v - min) / span) * 30] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const last = pts[pts.length - 1]!;
  return (
    <View style={{ height: 44 }} accessibilityLabel={`Tren saldo: dari ${formatRupiah(values[0]!)} ke ${formatRupiah(values[values.length - 1]!)}`}>
      <Svg width="100%" height="44" viewBox="0 0 100 40" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity="0.35" />
            <Stop offset="1" stopColor="#fff" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Path d={`${line} L100,40 L0,40 Z`} fill="url(#sparkFill)" />
        <Path d={line} stroke="#fff" strokeWidth={1.6} fill="none" vectorEffect="non-scaling-stroke" />
        <Circle cx={last[0]} cy={last[1]} r={1.6} fill="#fff" />
      </Svg>
    </View>
  );
}

/** Batang mini 6 bulan; bulan terakhir disorot. */
function MiniBars({ series, color }: { series: { month: string; value: number }[]; color: string }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...series.map((s) => s.value));
  return (
    <View style={{ gap: 4 }} accessibilityLabel={`6 bulan terakhir: ${series.map((s) => formatRupiahShort(s.value)).join(', ')}`}>
      <View style={styles.bars}>
        {series.map((s, i) => {
          const last = i === series.length - 1;
          const h = s.value > 0 ? Math.max(4, (s.value / max) * 34) : 3;
          return <View key={s.month} style={[styles.bar, { height: h, backgroundColor: last ? color : color + (s.value > 0 ? '40' : '1A') }]} />;
        })}
      </View>
      <View style={styles.barLabels}>
        {series.map((s, i) => (
          <Text key={s.month} variant="tiny" style={{ flex: 1, textAlign: 'center', fontSize: 9, color: i === series.length - 1 ? colors.text : colors.textFaint }}>
            {MONTHS_SHORT_ID[Number(s.month.slice(5, 7)) - 1]}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl },
  phone: { width: 290 },
  wide: { flex: 1, minWidth: 0 },
  inner: { padding: spacing.lg + 2, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { width: 34, height: 34, borderRadius: radius.sm + 2, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  accent: { position: 'absolute', left: 0, right: 0, top: 0, height: 4 },
  table: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, gap: 6 },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 36 },
  bar: { flex: 1, borderRadius: 4 },
  barLabels: { flexDirection: 'row', gap: 6 },
  blobA: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -60, top: -70, backgroundColor: W + '0.10)' },
  blobB: { position: 'absolute', width: 120, height: 120, borderRadius: 60, right: 40, bottom: -70, backgroundColor: W + '0.07)' },
});
