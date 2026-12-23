// Kartu ringkasan teratas di Beranda: Total saldo (kartu timbul, warnanya dipilih di Pengaturan) dengan
// Pemasukan & Pengeluaran di dalamnya (HP) atau di kartu perbandingan sendiri (layar lebar). Semua angka dari data dashboard asli.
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
import { CARD_THEMES, type CardTheme } from '@/theme/cardThemes';
import { fonts, radius, spacing } from '@/theme/tokens';

export function HeroCards({ d, isPhone }: { d: Dashboard; isPhone: boolean }) {
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, v) => s + v, 0) / xs.length) : 0);
  if (isPhone) return <BalanceCard d={d} style={styles.full} flows />;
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

/** `flows`: kotak Pemasukan & Pengeluaran di dalam kartu (di layar lebar angkanya sudah ada di kartu sebelah). */
function BalanceCard({ d, style, flows }: { d: Dashboard; style: object; flows?: boolean }) {
  const shown = useCountUp(d.totalBalance);
  const { hideAmounts, toggleHideAmounts } = useAuth();
  const t = CARD_THEMES[useTheme().cardTheme];
  const onDark = t.ink === '#FFFFFF';
  const trend = d.charts.balanceTrend;
  // Dibandingkan dengan saldo sebelum hari pertama, supaya transaksi di tanggal itu ikut terhitung.
  const start = d.charts.startBalance ?? (trend.length > 1 ? trend[0]!.balance : null);
  const delta = trend.length && start !== null ? trend[trend.length - 1]!.balance - start : null;
  return (
    // Lapisan luar membawa bayangan & tepi tebal (efek timbul); lapisan dalam memotong isi ke sudut bulat.
    <View style={[style, styles.goldOuter, { boxShadow: `0px 6px 0px ${t.edge}, ${styles.goldOuter.boxShadow}` }]} testID="card-balance">
      <View style={styles.goldClip}>
        <CardSurface t={t} />
        <View style={styles.inner}>
          <View style={styles.head}>
            <Text variant="label" weight="500" style={{ color: t.ink2, flex: 1 }}>
              Total saldo
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              testID="toggle-hide-amounts"
              onPress={toggleHideAmounts}
              style={({ pressed }) => [styles.eye, { opacity: pressed ? 0.7 : 1, backgroundColor: onDark ? 'rgba(255,255,255,0.16)' : 'rgba(42,29,5,0.1)' }]}
            >
              {hideAmounts ? <EyeOff size={17} color={t.ink} /> : <Eye size={17} color={t.ink} />}
            </Pressable>
          </View>
          <Text variant="title" style={{ color: t.ink, fontSize: 34, lineHeight: 40, fontFamily: fonts.bold }} numberOfLines={1} fitChars={11}>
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
              <Text variant="tiny" style={{ color: t.ink2 }}>
                {`sejak ${formatShort(trend[0]!.date)}`}
              </Text>
            </View>
          ) : null}
          {flows ? (
            <View style={styles.flows}>
              <FlowTile t={t} label="Pemasukan" value={d.income} icon={ArrowDownLeft} fg="#5FE09A" />
              <FlowTile t={t} label="Pengeluaran" value={d.expense} icon={ArrowUpRight} fg="#FF8A95" />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** Kotak timbul di atas kartu: ikon panah di kotak gelap, label, nominal. */
function FlowTile({ t, label, value, icon: Icon, fg }: { t: CardTheme; label: string; value: number; icon: LucideIcon; fg: string }) {
  return (
    <View style={[styles.flow, { backgroundColor: t.tileBg, boxShadow: t.tileShadow }]} accessibilityLabel={`${label} ${formatRupiah(value)}`}>
      <View style={styles.flowIcon}>
        <Icon size={16} color={fg} strokeWidth={2.4} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="tiny" style={{ color: t.ink2 }} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="caption" weight="600" style={{ color: t.ink }} numberOfLines={1} fitChars={12}>
          {formatRupiah(value)}
        </Text>
      </View>
    </View>
  );
}

/** Permukaan kartu (gradasi tema kartu) + dua garis kilau diagonal + cincin tipis. */
export function CardSurface({ t }: { t: CardTheme }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`${id}g`} x1="0" y1="0.2" x2="1" y2="0.8">
            {t.stops.map(([o, c]) => (
              <Stop key={o} offset={o} stopColor={c} />
            ))}
          </LinearGradient>
          <LinearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#fff" stopOpacity={0} />
            <Stop offset="0.5" stopColor="#fff" stopOpacity={0.16} />
            <Stop offset="1" stopColor="#fff" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100" height="100" fill={`url(#${id}g)`} />
        <Polygon points="4,0 26,0 10,100 -12,100" fill={`url(#${id}s)`} />
        <Polygon points="86,0 93,0 77,100 70,100" fill={`url(#${id}s)`} opacity={0.5} />
      </Svg>
      <View style={styles.ring} />
      <View style={[styles.rim, { borderColor: t.rim }]} />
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
    // Tepi tebal berwarna tema kartu ditambahkan di depan bayangan ini.
    boxShadow: '0px 10px 0px rgba(18,20,26,0.16), 0px 26px 40px -16px rgba(18,20,26,0.55)',
  },
  goldClip: {
    flexGrow: 1,
    borderRadius: 28,
    overflow: 'hidden',
    boxShadow: 'inset 0px 2px 0px rgba(255,255,255,0.8), inset 0px -4px 0px rgba(100,68,8,0.35)',
  },
  ring: { position: 'absolute', width: 180, height: 180, borderRadius: 90, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', right: -72, top: -84 },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 28, borderWidth: 1 },
  eye: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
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
