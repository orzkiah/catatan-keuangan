// Kartu ringkasan teratas di Beranda: Total saldo (satu-satunya permukaan berwarna tema),
// lalu Pemasukan & Pengeluaran sebagai angka + perubahan vs periode lalu. Semua angka dari data dashboard asli.
import { router } from 'expo-router';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Plus, type LucideIcon } from 'lucide-react-native';
import { useEffect, useId, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { formatRupiah } from '@shared/money';
import { Card, Text } from '@/components';
import { Loop } from '@/components/Motion';
import type { Dashboard } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

const W = 'rgba(255,255,255,';

export function HeroCards({ d, isPhone }: { d: Dashboard; isPhone: boolean }) {
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, v) => s + v, 0) / xs.length) : 0);
  // HP/tablet: cukup kartu saldo (pemasukan & pengeluaran ada di dalamnya). Desktop: ditambah kartu perbandingan.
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
  return (
    <Card tone="primary" padded={false} style={[style, styles.clip]} testID="card-balance">
      <BalanceSurface />
      <View style={styles.inner}>
        <View style={styles.head}>
          <Text variant="label" style={{ color: W + '0.86)', flex: 1 }}>
            Total saldo
          </Text>
          <Text variant="tiny" style={{ color: W + '0.72)' }}>
            Hari ini
          </Text>
        </View>
        <Text variant="title" style={{ color: '#fff', fontSize: 32, lineHeight: 40 }} numberOfLines={1} fitChars={11}>
          {formatRupiah(shown)}
        </Text>
        <View style={styles.flows}>
          <FlowTile label="Pemasukan" value={d.income} icon={ArrowDownLeft} bg="#E3F6EB" fg="#13804A" />
          <FlowTile label="Pengeluaran" value={d.expense} icon={ArrowUpRight} bg="#FDE7E9" fg="#C8323E" />
        </View>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/transaction/form')} style={({ pressed }) => [styles.action, { backgroundColor: '#fff', opacity: pressed ? 0.85 : 1 }]}>
            <Plus size={16} color="#1A2FC9" strokeWidth={2.4} />
            <Text variant="label" weight="600" style={{ color: '#1A2FC9' }}>
              Catat
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/transaction/form', params: { type: 'TRANSFER' } })}
            style={({ pressed }) => [styles.action, { backgroundColor: W + (pressed ? '0.22)' : '0.14)') }]}
          >
            <ArrowLeftRight size={16} color="#fff" strokeWidth={2} />
            <Text variant="label" weight="500" style={{ color: '#fff' }}>
              Transfer
            </Text>
          </Pressable>
        </View>
      </View>
    </Card>
  );
}

/** Pemasukan / pengeluaran periode terpilih: ikon panah masuk (hijau) atau keluar (merah). */
function FlowTile({ label, value, icon: Icon, bg, fg }: { label: string; value: number; icon: LucideIcon; bg: string; fg: string }) {
  return (
    <View style={[styles.flow, { backgroundColor: W + '0.12)' }]} accessibilityLabel={`${label} ${formatRupiah(value)}`}>
      <View style={[styles.flowIcon, { backgroundColor: bg }]}>
        <Icon size={18} color={fg} strokeWidth={2.4} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="tiny" style={{ color: W + '0.82)' }} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="caption" weight="600" style={{ color: '#fff' }} numberOfLines={1} fitChars={13}>
          {formatRupiah(value)}
        </Text>
      </View>
    </View>
  );
}

/** Permukaan kartu saldo: gradasi satu warna tema (terang → gelap) dengan pantulan cahaya di sudut,
 *  seperti kartu bank fisik. Mengikuti tema aktif (biru/pink/hijau), tanpa campuran warna lain. */
function BalanceSurface() {
  const { colors } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={`${id}base`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.primary} />
            <Stop offset="1" stopColor={colors.primaryDeep} />
          </LinearGradient>
          <RadialGradient id={`${id}light`} cx="0.92" cy="0" r="0.75">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.3} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}shade`} cx="0" cy="1" r="0.8">
            <Stop offset="0" stopColor="#000000" stopOpacity={0.28} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id}base)`} />
        <Rect width="100%" height="100%" fill={`url(#${id}light)`} />
        <Rect width="100%" height="100%" fill={`url(#${id}shade)`} />
      </Svg>
      {/* Lingkaran tipis & koin kuning bergerak pelan di belakang isi kartu. */}
      <Loop kind="float" duration={6000} distance={12} style={[styles.deco, { width: 220, height: 220, borderRadius: 110, right: -80, top: -90 }]} />
      <Loop kind="float" duration={5000} delay={700} distance={10} style={[styles.deco, { width: 150, height: 150, borderRadius: 75, right: -40, top: -50 }]} />
      <Loop kind="float" duration={3800} delay={300} distance={8} style={styles.coin} />
      {/* Garis tepi tipis memantulkan cahaya, memisahkan kartu dari latar. */}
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

function TableRow({ label, value, light }: { label: string; value: string; light?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.tr}>
      <Text variant="tiny" style={{ flex: 1, color: light ? W + '0.78)' : colors.textMuted }} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="caption" weight="500" style={{ color: light ? '#fff' : colors.text }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  full: { width: '100%' },
  deco: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  coin: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: '#ffbd59', right: 34, top: 64 },
  flows: { flexDirection: 'row', gap: spacing.sm },
  flow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: 14, padding: spacing.md },
  flowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1, height: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  clip: { overflow: 'hidden' },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.lg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  wide: { flex: 1, minWidth: 0 },
  inner: { padding: spacing.xl, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  // Garis total ala buku kas: hairline di atas baris rincian.
  table: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md, gap: spacing.sm },
  tr: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
