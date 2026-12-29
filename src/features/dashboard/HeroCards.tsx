// Kartu ringkasan teratas di Beranda: Total saldo (dompet Rupi, warnanya dipilih di Pengaturan) dengan
// Pemasukan & Pengeluaran di dalamnya (HP) atau di kartu perbandingan sendiri (layar lebar). Semua angka dari data dashboard asli.
import { ArrowDownLeft, ArrowUpRight, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { formatShort } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Card, Text } from '@/components';
import { useAuth } from '@/lib/auth';
import type { Dashboard } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { CARD_THEMES, type CardTheme } from '@/theme/cardThemes';
import { fonts, radius, spacing } from '@/theme/tokens';
import { WalletCard, WalletClasp, WalletFace } from './WalletCard';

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
  const { hideAmounts } = useAuth();
  const narrow = useWindowDimensions().width < 360;
  const t = CARD_THEMES[useTheme().cardTheme];
  // Teks putih di sudut kartu yang terang butuh bayangan tipis supaya terbaca.
  const lift = t.ink === '#FFFFFF' ? styles.lift : null;
  const trend = d.charts.balanceTrend;
  // Dibandingkan dengan saldo sebelum hari pertama, supaya transaksi di tanggal itu ikut terhitung.
  const start = d.charts.startBalance ?? (trend.length > 1 ? trend[0]!.balance : null);
  const delta = trend.length && start !== null ? trend[trend.length - 1]!.balance - start : null;
  return (
    <View style={style} testID="card-balance">
      <WalletCard t={t} rupi style={styles.wallet}>
        <View style={styles.balanceHead}>
          <Text variant="label" weight="600" style={[{ color: t.ink, flex: 1 }, lift]}>
            Total saldo
          </Text>
          <WalletFace t={t} closed={hideAmounts} happy={(delta ?? 0) > 0} />
        </View>
        <View style={styles.balanceRow}>
          <Text variant="title" style={[{ flex: 1, color: t.ink, fontSize: 34, lineHeight: 40, fontFamily: fonts.bold }, lift]} numberOfLines={1} fitChars={narrow ? 9 : 11}>
            {formatRupiah(shown)}
          </Text>
          <WalletClasp t={t} />
        </View>
        {delta !== null ? (
          <View style={styles.deltaRow}>
            <View style={styles.deltaPill}>
              {delta >= 0 ? <TrendingUp size={13} color="#7BE3A5" strokeWidth={2.4} /> : <TrendingDown size={13} color="#FF9AA3" strokeWidth={2.4} />}
              <Text variant="tiny" weight="600" style={{ color: delta >= 0 ? '#7BE3A5' : '#FF9AA3' }}>
                {`${delta >= 0 ? '+' : '−'}${formatRupiah(Math.abs(delta))}`}
              </Text>
            </View>
            <Text variant="tiny" style={[{ color: t.ink2 }, lift]}>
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
      </WalletCard>
    </View>
  );
}

/** Kotak timbul di atas kartu: ikon panah di kotak gelap, label, nominal. */
function FlowTile({ t, label, value, icon: Icon, fg }: { t: CardTheme; label: string; value: number; icon: LucideIcon; fg: string }) {
  return (
    <View style={[styles.flow, { backgroundColor: t.tileBg, boxShadow: t.tileShadow }]} accessibilityLabel={`${label} ${formatRupiah(value)}`}>
      {/* HP sangat sempit: nominal utuh lebih penting daripada ikon. */}
      {useWindowDimensions().width < 360 ? null : (
        <View style={styles.flowIcon}>
          <Icon size={16} color={fg} strokeWidth={2.4} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="tiny" style={{ color: t.ink2 }} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="caption" weight="600" style={{ color: t.ink }} numberOfLines={1} fitChars={11}>
          {formatRupiah(value)}
        </Text>
      </View>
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
  lift: { textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  wallet: { flexGrow: 1, gap: spacing.md },
  balanceHead: { flexDirection: 'row', alignItems: 'center', height: 40, paddingRight: spacing.xl },
  balanceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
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
