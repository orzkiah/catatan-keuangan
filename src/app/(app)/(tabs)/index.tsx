import { router } from 'expo-router';
import { Bell, PieChart, PiggyBank, Plus, Receipt, Scale, type LucideIcon } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatShort, formatWithDay, MONTHS_SHORT_ID, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { periodRange, type Period } from '@shared/periods';
import { Button, Card, HideAmountsButton, EmptyState, ErrorState, Loading, Screen, SectionHeader, Text, UserAvatar } from '@/components';
import { GroupedBarChart, Legend } from '@/components/Charts';
import { BalanceTrend } from '@/features/dashboard/BalanceTrend';
import { budgetColor } from '@/features/budgets/colors';
import { BudgetChart } from '@/features/dashboard/BudgetChart';
import { HeroCards } from '@/features/dashboard/HeroCards';
import { Shortcuts } from '@/features/dashboard/Shortcuts';
import { useNotifications } from '@/features/data';
import { PeriodPicker } from '@/features/shared/PeriodPicker';
import { TxRow } from '@/features/transactions/TxRow';
import { useApi } from '@/lib/auth';
import { qs, useQuery } from '@/lib/query';
import type { Dashboard } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

/** Aksen kuning dari titik logo Rupialog. */
const YELLOW = '#ffbd59';

export default function DashboardScreen() {
  const api = useApi();
  const { isDesktop, isPhone } = useBreakpoint();
  const [period, setPeriod] = useState<Period>(() => periodRange('month', todayJakarta()));
  const key = `dashboard${qs({ from: period.from, to: period.to })}`;
  const { data, error, loading, refreshing, refetch } = useQuery(key, () => api<Dashboard>(`/dashboard${qs({ from: period.from, to: period.to })}`));

  const header = (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text variant={isDesktop ? 'title' : 'heading'} accessibilityRole="header" numberOfLines={1}>
          Beranda
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {formatWithDay(todayJakarta())}
        </Text>
      </View>
      <HideAmountsButton />
      <NotificationBell />
      {!isDesktop ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Profil" onPress={() => router.navigate('/more')}>
          <UserAvatar size={46} />
        </Pressable>
      ) : (
        <Button title="Tambah transaksi" icon={Plus} onPress={() => router.push('/transaction/form')} />
      )}
    </View>
  );

  return (
    <Screen refreshing={refreshing} onRefresh={refetch} maxWidth={1200}>
      {header}
      <Shortcuts d={data} />
      <View style={styles.periodRow}>
        <Text variant="subheading" style={{ flexShrink: 0 }}>
          Ringkasan
        </Text>
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <PeriodPicker value={period} onChange={setPeriod} variant="compact" />
        </View>
      </View>

      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
      {data ? <DashboardBody d={data} isDesktop={isDesktop} isPhone={isPhone} /> : null}
    </Screen>
  );
}

function DashboardBody({ d, isDesktop, isPhone }: { d: Dashboard; isDesktop: boolean; isPhone: boolean }) {
  const { colors } = useTheme();
  const isEmpty = d.recent.length === 0;

  return (
    <View>
      <Animated.View entering={FadeInDown.duration(450)} style={[styles.row, { marginVertical: spacing.lg }]}>
        <HeroCards d={d} isPhone={!isDesktop} />
      </Animated.View>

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
          sub={d.budget ? `Terpakai ${d.budget.percentage.toLocaleString('id-ID')}%` : 'Ketuk untuk mengatur'}
          subColor={d.budget ? budgetColor(d.budget.percentage, colors) : undefined}
          onPress={() => router.push('/budget')}
          isDesktop={isDesktop}
          tone={YELLOW}
          icon={PieChart}
        />
        <StatTile label="Total tabungan" value={formatRupiah(d.totalSavings)} onPress={() => router.push('/savings')} isDesktop={isDesktop} tone={colors.income} icon={PiggyBank} />
        <StatTile
          label="Pengeluaran / pemasukan"
          value={d.expenseRatio === null ? '–' : `${d.expenseRatio.toLocaleString('id-ID')}%`}
          subColor={d.expenseRatio !== null && d.expenseRatio > 100 ? colors.expense : undefined}
          sub={d.expenseRatio !== null && d.expenseRatio > 100 ? 'Pengeluaran melebihi pemasukan' : undefined}
          isDesktop={isDesktop}
          tone={colors.expense}
          icon={Scale}
        />
        <StatTile label="Jumlah transaksi" value={String(d.transactionCount)} sub={`Bulan ini ${d.thisMonth.count}`} isDesktop={isDesktop} tone={colors.primary} icon={Receipt} />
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
          <Card padded={false} style={{ padding: spacing.sm }}>
            {d.recent.map((t) => (
              <TxRow key={t.id} t={t} />
            ))}
          </Card>
        </>
      ) : null}
    </View>
  );
}

function StatTile({
  label,
  value,
  sub,
  subColor,
  onPress,
  isDesktop,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  sub?: string;
  subColor?: string;
  onPress?: () => void;
  isDesktop: boolean;
  /** Warna kartu (hex 6 digit): latar diberi rona tipis, ikon di lingkaran warna penuh. */
  tone: string;
  icon: LucideIcon;
}) {
  const { colors } = useTheme();
  return (
    <Card style={[styles.tile, { flexBasis: isDesktop ? '23%' : '47%', backgroundColor: tone + '1F', boxShadow: undefined }]} onPress={onPress} accessibilityLabel={onPress ? `${label}: ${value}` : undefined}>
      <View style={[styles.tileIcon, { backgroundColor: tone }]}>
        <Icon size={16} color="#fff" strokeWidth={2.25} />
      </View>
      <Text variant="caption" color="textMuted" numberOfLines={2}>
        {label}
      </Text>
      <Text variant="subheading" numberOfLines={1} fitChars={12}>
        {value}
      </Text>
      {sub ? (
        <Text variant="tiny" style={{ color: subColor ?? colors.textMuted }}>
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

function NotificationBell() {
  const { colors } = useTheme();
  const { data } = useNotifications();
  const n = data?.unreadCount ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={n ? `Notifikasi, ${n} belum dibaca` : 'Notifikasi'}
      onPress={() => router.push('/notifications')}
      style={[styles.bell, { backgroundColor: colors.surface, borderColor: colors.border }]}
      testID="bell"
    >
      <Bell size={20} color={colors.text} />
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
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flexGrow: 1, gap: spacing.xs },
  tileIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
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
