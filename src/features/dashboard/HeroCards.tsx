// Kartu ringkasan teratas di Beranda: Total saldo (kartu emas timbul, sama di semua tema) dengan
// Pemasukan & Pengeluaran di dalamnya. Desktop menambah kartu perbandingan. Semua angka dari data dashboard asli.
import { ArrowDownLeft, ArrowUpRight, Eye, EyeOff, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react-native';
import { useEffect, useId, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { formatShort } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Card, Text } from '@/components';
import { useAuth } from '@/lib/auth';
import type { Dashboard } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Emas metalik: gelap → terang → gelap, sama di semua tema. */
const GOLD = [
  ['0', '#7A5A12'],
  ['0.16', '#C9A23F'],
  ['0.3', '#F3D77E'],
  ['0.38', '#FFF4C9'],
  ['0.5', '#E8C35C'],
  ['0.68', '#B98A2B'],
  ['0.84', '#EDCF72'],
  ['1', '#8C6519'],
] as const;
const INK = '#2A1D05';
const INK2 = '#4D3709';

export function HeroCards({ d, isPhone }: { d: Dashboard; isPhone: boolean }) {
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, v) => s + v, 0) / xs.length) : 0);
  if (isPhone) return <BalanceCard d={d} style={styles.full} />;
  return (
    <>
      <BalanceCard d={d} style={styles.wide} />
      <FlowCard
        title="Pemasukan"
        value={d.income}
        previous={d.comparison.income.previous}
        change={d.comparison.income.changePct}
        good="up"
        average={avg(d.charts.monthly.map((m) => m.income))}
        style={styles.wide}
      />
      <FlowCard
        title="Pengeluaran"
        value={d.expense}
        previous={d.comparison.expense.previous}
        change={d.comparison.expense.changePct}
        good="down"
        average={avg(d.charts.monthly.map((m) => m.expense))}
        style={styles.wide}
      />
    </>
  );
}

/** Angka menghitung naik dari 0 (atau dari nilai sebelumnya) ke `value` dalam ±0,9 detik. */
function useCountUp(value: number, ms = 900) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const from = n;
    const start = Date.now();
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / ms);
      setN(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, ms]);
  return n;
}

function BalanceCard({ d, style }: { d: Dashboard; style: object }) {
  const shown = useCountUp(d.totalBalance);
  const { hideAmounts, toggleHideAmounts } = useAuth();
  const trend = d.charts.balanceTrend;
  const delta = trend.length > 1 ? trend[trend.length - 1]!.balance - trend[0]!.balance : null;
  return (
    // Lapisan luar membawa bayangan & tepi tebal (efek timbul); lapisan dalam memotong isi ke sudut bulat.
    <View style={[style, styles.goldOuter]} testID="card-balance">
      <View style={styles.goldClip}>
        <GoldSurface />
        <View style={styles.inner}>
          <View style={styles.head}>
            <Text variant="label" weight="500" style={{ color: INK2, flex: 1 }}>
              Total saldo
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              testID="toggle-hide-amounts"
              onPress={toggleHideAmounts}
              style={({ pressed }) => [styles.eye, { opacity: pressed ? 0.7 : 1 }]}
            >
              {hideAmounts ? <EyeOff size={17} color={INK} /> : <Eye size={17} color={INK} />}
            </Pressable>
          </View>
          <Text variant="title" style={{ color: INK, fontSize: 34, lineHeight: 40 }} numberOfLines={1} fitChars={11}>
            {formatRupiah(shown)}
          </Text>
          {delta !== null ? (
            <View style={styles.deltaRow}>
              <View style={styles.deltaPill}>
                {delta >= 0 ? <TrendingUp size={13} color="#7BE3A5" strokeWidth={2.4} /> : <TrendingDown size={13} color="#FF9AA3" strokeWidth={2.4} />}
                <Text variant="tiny" weight="600" style={{ color: delta >= 0 ? '#7BE3A5' : '#FF9AA3' }}>
                  {`${delta >= 0 ? '+' : '−'}${formatRupiah(Math.abs(delta))}`}
                </Text>
              </View>
              <Text variant="tiny" style={{ color: INK2 }}>
                {`sejak ${formatShort(trend[0]!.date)}`}
              </Text>
            </View>
          ) : null}
          <View style={styles.flows}>
            <FlowTile label="Pemasukan" value={d.income} icon={ArrowDownLeft} fg="#5FE09A" />
            <FlowTile label="Pengeluaran" value={d.expense} icon={ArrowUpRight} fg="#FF8A95" />
          </View>
        </View>
      </View>
    </View>
  );
}

/** Kotak timbul krem di atas emas: ikon panah di kotak gelap, label, nominal. */
function FlowTile({ label, value, icon: Icon, fg }: { label: string; value: number; icon: LucideIcon; fg: string }) {
  return (
    <View style={styles.flow} accessibilityLabel={`${label} ${formatRupiah(value)}`}>
      <View style={styles.flowIcon}>
        <Icon size={16} color={fg} strokeWidth={2.4} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="tiny" style={{ color: INK2 }} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="caption" weight="600" style={{ color: INK }} numberOfLines={1} fitChars={12}>
          {formatRupiah(value)}
        </Text>
      </View>
    </View>
  );
}

/** Permukaan emas + dua garis kilau diagonal + cincin tipis. */
function GoldSurface() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`${id}g`} x1="0" y1="0.2" x2="1" y2="0.8">
            {GOLD.map(([o, c]) => (
              <Stop key={o} offset={o} stopColor={c} />
            ))}
          </LinearGradient>
          <LinearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#fff" stopOpacity={0} />
            <Stop offset="0.5" stopColor="#fff" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#fff" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100" height="100" fill={`url(#${id}g)`} />
        <Polygon points="4,0 26,0 10,100 -12,100" fill={`url(#${id}s)`} />
        <Polygon points="86,0 93,0 77,100 70,100" fill={`url(#${id}s)`} opacity={0.7} />
      </Svg>
      <View style={styles.ring} />
      <View style={styles.rim} />
    </View>
  );
}

function FlowCard({
  title,
  value,
  previous,
  change,
  good,
  average,
  style,
}: {
  title: string;
  value: number;
  previous: number;
  change: number | null;
  good: 'up' | 'down';
  average: number;
  style: object;
}) {
  const { colors } = useTheme();
  const positive = change !== null && change >= 0;
  const isGood = change === null ? null : good === 'up' ? positive : !positive;
  const tone = isGood === null ? colors.textMuted : isGood ? colors.income : colors.expense;
  return (
    <Card padded={false} style={style}>
      <View style={styles.inner}>
        <View style={styles.head}>
          <Text variant="label" color="textMuted" style={{ flex: 1 }}>
            {title}
          </Text>
          {change !== null ? (
            <Text variant="tiny" style={{ color: tone }}>
              {`${positive ? '+' : ''}${change.toLocaleString('id-ID')}% vs periode lalu`}
            </Text>
          ) : null}
        </View>
        <Text variant="title" numberOfLines={1} fitChars={11}>
          {formatRupiah(value)}
        </Text>
        <View style={[styles.table, { borderColor: colors.border }]}>
          <TableRow label="Periode lalu" value={change === null && previous === 0 ? 'Belum ada data' : formatRupiah(previous)} />
          <TableRow label="Rata-rata 6 bulan" value={formatRupiah(average)} />
        </View>
      </View>
    </Card>
  );
}

function TableRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.tr}>
      <Text variant="tiny" style={{ flex: 1, color: colors.textMuted }} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="caption" weight="500" style={{ color: colors.text }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  full: { width: '100%' },
  goldOuter: {
    borderRadius: 28,
    boxShadow: '0px 6px 0px #8A6416, 0px 10px 0px rgba(18,20,26,0.16), 0px 26px 40px -16px rgba(18,20,26,0.55)',
  },
  goldClip: {
    borderRadius: 28,
    overflow: 'hidden',
    boxShadow: 'inset 0px 2px 0px rgba(255,255,255,0.8), inset 0px -4px 0px rgba(100,68,8,0.35)',
  },
  ring: { position: 'absolute', width: 180, height: 180, borderRadius: 90, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', right: -72, top: -84 },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(255,246,210,0.95)' },
  eye: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(42,29,5,0.1)', alignItems: 'center', justifyContent: 'center' },
  deltaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: -spacing.xs },
  deltaPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: '#12141A' },
  flows: { flexDirection: 'row', gap: spacing.sm },
  flow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    backgroundColor: 'rgba(255,248,222,0.86)',
    boxShadow: 'inset 0px 1px 0px #ffffff, 0px 3px 0px rgba(120,84,16,0.45), 0px 8px 14px -6px rgba(90,60,8,0.45)',
  },
  flowIcon: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: '#16181E',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.18), 0px 2px 0px #000000',
  },
  wide: { flex: 1, minWidth: 0 },
  inner: { padding: spacing.xl, gap: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  // Garis total ala buku kas: hairline di atas baris rincian.
  table: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md, gap: spacing.sm },
  tr: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
