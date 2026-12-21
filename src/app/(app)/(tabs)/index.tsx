import { router } from 'expo-router';
import { Bell, PieChart, PiggyBank, Plus, Receipt, Scale, type LucideIcon } from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatShort, formatWithDay, MONTHS_SHORT_ID, nowTimeJakarta, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { periodRange, type Period } from '@shared/periods';
import { Button, Card, EmptyState, ErrorState, Loading, Screen, SectionHeader, Text, UserAvatar } from '@/components';
import { GroupedBarChart, Legend } from '@/components/Charts';
import { BalanceTrend } from '@/features/dashboard/BalanceTrend';
import { budgetColor } from '@/features/budgets/colors';
import { BudgetChart } from '@/features/dashboard/BudgetChart';
import { HeroCards } from '@/features/dashboard/HeroCards';
import { QuickMenu } from '@/features/dashboard/QuickMenu';
import { DetectedBanner } from '@/features/autocapture/ui';
import { InsightCard } from '@/features/dashboard/InsightCard';
import { SafeToSpendCard } from '@/features/dashboard/SafeToSpendCard';
import { updateWidget } from '@/features/widget';
import { hasPin } from '@/lib/pin';
import { useNotifications } from '@/features/data';
import { PeriodPicker } from '@/features/shared/PeriodPicker';
import { TxRow } from '@/features/transactions/TxRow';
import { useApi, useAuth } from '@/lib/auth';
import { qs, useQuery } from '@/lib/query';
import type { Dashboard } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export default function DashboardScreen() {
  const api = useApi();
  const { isDesktop } = useBreakpoint();
  const [picked, setPeriod] = useState<Period>(() => periodRange('month', todayJakarta()));
  // Preset dihitung ulang tiap tampil: ikut tanggal gajian terbaru dan pergantian hari.
  const period = picked.preset === 'custom' ? picked : periodRange(picked.preset, todayJakarta());
  const key = `dashboard${qs({ from: period.from, to: period.to })}`;
  const { data, error, loading, refreshing, refetch } = useQuery(key, () => api<Dashboard>(`/dashboard${qs({ from: period.from, to: period.to })}`));
  // Widget layar utama ikut diperbarui tiap data Beranda dimuat. Nominal disamarkan bila mode sembunyikan / kunci PIN aktif.
  useEffect(() => {
    if (!data) return;
    hasPin().then((locked) =>
      updateWidget({
        balance: locked ? 'Rp ••••••' : formatRupiah(data.totalBalance),
        expense: locked ? 'Rp ••••' : formatRupiah(data.thisMonth.expense),
        updated: nowTimeJakarta(),
      }),
    );
  }, [data]);

  const { colors } = useTheme();
  const { user } = useAuth();

  // HP: avatar, nama, tanggal & lonceng di atas pita warna tema; kartu saldo emas menumpang di pita itu.
  const header = !isDesktop ? (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Profil" onPress={() => router.navigate('/more')} style={styles.avatarRing}>
        <UserAvatar size={42} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="label" weight="600" style={{ color: '#fff' }} numberOfLines={1} accessibilityRole="header">
          {user?.name ?? 'Beranda'}
        </Text>
        <Text variant="caption" style={{ color: 'rgba(255,255,255,0.8)' }} numberOfLines={1}>
          {formatWithDay(todayJakarta())}
        </Text>
      </View>
      <NotificationBell onColor />
    </View>
  ) : (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text variant="title" accessibilityRole="header" numberOfLines={1}>
          Beranda
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {formatWithDay(todayJakarta())}
        </Text>
      </View>
      <NotificationBell />
      <Button title="Tambah transaksi" icon={Plus} onPress={() => router.push('/transaction/form')} />
    </View>
  );

  const periodRow = (
    <View style={styles.periodRow}>
      <Text variant="subheading" style={{ flexShrink: 0 }}>
        Ringkasan
      </Text>
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <PeriodPicker value={period} onChange={setPeriod} variant="compact" />
      </View>
    </View>
  );

  return (
    <Screen refreshing={refreshing} onRefresh={refetch} maxWidth={1200} topColor={isDesktop ? undefined : colors.primary}>
      {!isDesktop ? <HeaderBand /> : null}
      {header}
      {data ? (
        <DashboardBody d={data} isDesktop={isDesktop} periodRow={periodRow} />
      ) : (
        <>
          {/* Saat memuat di HP: beri ruang setinggi pita supaya teks tidak menimpa warna tema. */}
          {!isDesktop ? <View style={{ height: 120 }} /> : null}
          {periodRow}
        </>
      )}
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
    </Screen>
  );
}

/** Pita warna tema di belakang header & separuh atas kartu saldo (HP). */
function HeaderBand() {
  const { colors } = useTheme();
  return (
    <View style={styles.band} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="band" x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={colors.primary} />
            <Stop offset="1" stopColor={colors.primaryDeep} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#band)" />
      </Svg>
      <View style={[styles.bandRing, { width: 260, height: 260, borderRadius: 130, right: -90, top: -110 }]} />
      <View style={[styles.bandRing, { width: 168, height: 168, borderRadius: 84, right: -40, top: -60 }]} />
    </View>
  );
}

function DashboardBody({ d, isDesktop, periodRow }: { d: Dashboard; isDesktop: boolean; periodRow: React.ReactNode }) {
  const { colors } = useTheme();
  const isEmpty = d.recent.length === 0;
  const ratio = d.expenseRatio;

  return (
    <View>
      <Animated.View entering={FadeInDown.duration(450)} style={[styles.row, { marginBottom: spacing.xxl }]}>
        <HeroCards d={d} isPhone={!isDesktop} />
      </Animated.View>
      <Animated.View entering={FadeInDown.duration(450).delay(80)} style={{ marginBottom: spacing.xxl }}>
        <QuickMenu />
      </Animated.View>
      {d.safeToSpend ? <SafeToSpendCard s={d.safeToSpend} /> : null}
      <DetectedBanner />
      {periodRow}
      <View style={{ height: spacing.md }} />
      <InsightCard items={d.insights ?? []} />

      {isEmpty ? (
        <Card style={{ marginBottom: spacing.lg }}>
          <EmptyState
            icon={Receipt}
            title="Belum ada transaksi"
            message="Mulai catat pemasukan atau pengeluaran pertamamu. Dashboard, grafik, dan laporan akan terisi otomatis."
            actionLabel="Tambah transaksi pertama"
            onAction={() => router.push('/transaction/form')}
          />
        </Card>
      ) : null}

      <Animated.View entering={FadeInDown.delay(120).duration(450)} style={[styles.grid, { gap: spacing.md }]}>
        <StatTile
          label="Sisa anggaran bulan ini"
          value={d.budget ? formatRupiah(d.budget.remaining) : 'Belum diatur'}
          pill={d.budget ? `${d.budget.percentage.toLocaleString('id-ID')}%` : undefined}
          bar={d.budget ? { pct: d.budget.percentage, color: budgetColor(d.budget.percentage, colors) } : undefined}
          sub={d.budget ? `Terpakai ${d.budget.percentage.toLocaleString('id-ID')}%` : 'Ketuk untuk mengatur'}
          onPress={() => router.push('/budget')}
          isDesktop={isDesktop}
          icon={PieChart}
        />
        <StatTile label="Total tabungan" value={formatRupiah(d.totalSavings)} sub="Lihat target tabungan" onPress={() => router.push('/savings')} isDesktop={isDesktop} icon={PiggyBank} />
        <StatTile
          label="Pengeluaran / pemasukan"
          value={ratio === null ? '–' : `${ratio.toLocaleString('id-ID')}%`}
          pill={ratio === null ? undefined : ratio <= 80 ? 'Sehat' : ratio <= 100 ? 'Waspada' : 'Defisit'}
          pillTone={ratio === null ? undefined : ratio <= 80 ? 'good' : 'bad'}
          bar={ratio === null ? undefined : { pct: ratio, color: ratio <= 80 ? colors.income : colors.expense }}
          sub={ratio === null ? 'Belum ada pemasukan' : ratio > 100 ? 'Pengeluaran melebihi pemasukan' : 'Di bawah 80% pemasukan itu sehat'}
          isDesktop={isDesktop}
          icon={Scale}
        />
        <StatTile label="Jumlah transaksi" value={String(d.transactionCount)} pill="Periode ini" sub={`Bulan ini ${d.thisMonth.count}`} isDesktop={isDesktop} icon={Receipt} />
      </Animated.View>

      <View style={[styles.charts, isDesktop && styles.chartsDesktop]}>
        <Card style={[styles.chartCard, isDesktop && styles.chartCardMain]}>
          <ChartTitle title="Pemasukan vs pengeluaran" subtitle="6 bulan terakhir" />
          <Legend items={[{ label: 'Pemasukan', color: colors.income }, { label: 'Pengeluaran', color: colors.expense }]} />
          <View style={{ height: spacing.md }} />
          <GroupedBarChart
            series={[{ label: 'Pemasukan', color: colors.income }, { label: 'Pengeluaran', color: colors.expense }]}
            data={d.charts.monthly.map((m) => ({ label: MONTHS_SHORT_ID[Number(m.month.slice(5)) - 1]!, values: [m.income, m.expense] }))}
          />
        </Card>

        <Card style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <ChartTitle title="Pengeluaran per kategori" subtitle={`Total ${formatRupiah(d.expense)} dalam periode terpilih`} />
          {d.charts.categoryBreakdown.length === 0 ? (
            <Text color="textMuted" style={{ paddingVertical: spacing.xl }}>
              Belum ada pengeluaran pada periode ini.
            </Text>
          ) : (
            <View style={{ gap: spacing.lg }}>
              {d.charts.categoryBreakdown.slice(0, 6).map((c, i) => (
                <View key={c.category.id} style={{ gap: spacing.sm }} accessibilityLabel={`${c.category.name}: ${formatRupiah(c.total)}, ${c.percentage}%`}>
                  <View style={styles.catRow}>
                    <View style={[styles.catDot, { backgroundColor: c.category.color }]} />
                    <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>
                      {c.category.name}
                    </Text>
                    <Text variant="caption" color="textMuted">
                      {c.percentage.toLocaleString('id-ID')}%
                    </Text>
                    <Text variant="label" style={{ minWidth: 92, textAlign: 'right' }}>
                      {formatRupiah(c.total)}
                    </Text>
                  </View>
                  <View style={[styles.catTrack, { backgroundColor: colors.surfaceAlt }]}>
                    <View style={[styles.catFill, { width: `${Math.min(100, c.percentage)}%`, backgroundColor: i === 0 ? colors.primary : colors.textFaint }]} />
                  </View>
                </View>
              ))}
            </View>
          )}
        </Card>

        <Animated.View entering={FadeInDown.delay(320).duration(450)} style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <BalanceTrend points={d.charts.balanceTrend.map((p) => ({ label: formatShort(p.date), value: p.balance }))} />
        </Animated.View>

        <Card style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <ChartTitle title="Anggaran vs realisasi" subtitle="Bulan ini" action={d.budget ? <Button title="Detail" variant="ghost" size="sm" onPress={() => router.push('/budget')} /> : undefined} />
          {d.budget ? (
            <BudgetChart budget={d.budget} />
          ) : (
            <View style={{ paddingVertical: spacing.lg, gap: spacing.md, alignItems: 'flex-start' }}>
              <Text color="textMuted">Belum ada anggaran untuk bulan ini.</Text>
              <Button title="Buat anggaran" variant="secondary" size="sm" onPress={() => router.push('/budget')} />
            </View>
          )}
        </Card>
      </View>

      {!isEmpty ? (
        <>
          <SectionHeader title="Transaksi terbaru" action={<Button title="Lihat semua" variant="ghost" size="sm" onPress={() => router.navigate('/transactions')} />} />
          <View style={{ gap: spacing.sm }}>
            {d.recent.map((t) => (
              <TxRow key={t.id} t={t} boxed />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/** Kartu ringkasan putih: ikon warna tema di lingkaran lembut, label kecil di kanan atas, angka, bar opsional. */
function StatTile({
  label,
  value,
  pill,
  pillTone,
  bar,
  sub,
  onPress,
  isDesktop,
  icon: Icon,
}: {
  label: string;
  value: string;
  pill?: string;
  /** good = hijau, bad = merah; tanpa nilai = netral. */
  pillTone?: 'good' | 'bad';
  bar?: { pct: number; color: string };
  sub?: string;
  onPress?: () => void;
  isDesktop: boolean;
  icon: LucideIcon;
}) {
  const { colors } = useTheme();
  const pillBg = pillTone === 'good' ? colors.income + '1F' : pillTone === 'bad' ? colors.expense + '1F' : colors.surfaceAlt;
  const pillFg = pillTone === 'good' ? colors.income : pillTone === 'bad' ? colors.expense : colors.textMuted;
  return (
    <Card style={[styles.tile, { flexBasis: isDesktop ? '23%' : '47%' }]} onPress={onPress} accessibilityLabel={onPress ? `${label}: ${value}` : undefined}>
      <View style={styles.tileTop}>
        <View style={[styles.tileIcon, { backgroundColor: colors.primarySoft }]}>
          <Icon size={18} color={colors.primary} strokeWidth={2.2} />
        </View>
        {pill ? (
          <View style={[styles.pill, { backgroundColor: pillBg }]}>
            <Text variant="tiny" weight="600" style={{ color: pillFg }} numberOfLines={1}>
              {pill}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={{ marginTop: 'auto', gap: 2 }}>
        <Text variant="caption" color="textMuted" numberOfLines={2}>
          {label}
        </Text>
        <Text variant="subheading" numberOfLines={1} fitChars={12}>
          {value}
        </Text>
      </View>
      {bar ? (
        <View style={[styles.catTrack, { height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt }]}>
          <View style={{ height: 6, borderRadius: 3, width: `${Math.min(100, Math.max(0, bar.pct))}%`, backgroundColor: bar.color }} />
        </View>
      ) : null}
      {sub ? (
        <Text variant="tiny" color="textMuted" numberOfLines={2}>
          {sub}
        </Text>
      ) : null}
    </Card>
  );
}

function ChartTitle({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return (
    <View style={{ marginBottom: spacing.md, flexDirection: 'row', alignItems: 'flex-start' }}>
      <View style={{ flex: 1 }}>
        <Text variant="subheading">{title}</Text>
        <Text variant="caption" color="textMuted">
          {subtitle}
        </Text>
      </View>
      {action}
    </View>
  );
}

function NotificationBell({ onColor }: { onColor?: boolean }) {
  const { colors } = useTheme();
  const { data } = useNotifications();
  const n = data?.unreadCount ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={n ? `Notifikasi, ${n} belum dibaca` : 'Notifikasi'}
      onPress={() => router.push('/notifications')}
      style={[styles.bell, onColor ? styles.bellOnColor : { backgroundColor: colors.surface, borderColor: colors.border }]}
      testID="bell"
    >
      <Bell size={20} color={onColor ? '#fff' : colors.text} />
      {n ? (
        <View style={[styles.badge, { backgroundColor: colors.expense }]}>
          <Text variant="tiny" weight="600" style={{ color: '#fff' }}>
            {n > 9 ? '9+' : n}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  periodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, marginBottom: spacing.lg },
  bell: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bellOnColor: { borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.22)' },
  avatarRing: { padding: 2, borderRadius: 24, backgroundColor: '#fff' },
  // Pita menembus padding samping layar dan berhenti di tengah kartu saldo.
  band: { position: 'absolute', top: 0, left: -spacing.lg, right: -spacing.lg, height: 200, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  bandRing: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, flexShrink: 1 },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flexGrow: 1, gap: spacing.md, minHeight: 168 },
  tileIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  charts: { gap: spacing.md, marginTop: spacing.md },
  chartsDesktop: { flexDirection: 'row', flexWrap: 'wrap' },
  chartCard: { minWidth: 0 },
  // flexBasis hanya untuk baris desktop; di HP (kolom) flexBasis akan menjadi tinggi minimum dan menyisakan ruang kosong.
  chartCardDesktop: { flexGrow: 1, flexBasis: 360 },
  // Grafik utama: dua kali lebih lebar dari kartu di sebelahnya.
  chartCardMain: { flexGrow: 2, flexBasis: 560 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  catDot: { width: 8, height: 8, borderRadius: 4 },
  catTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  catFill: { height: 4, borderRadius: 2 },
});
