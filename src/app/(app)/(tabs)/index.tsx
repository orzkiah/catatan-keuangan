import { router } from 'expo-router';
import {
  Bell,
  Hash,
  PiggyBank,
  Plus,
  Receipt,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { formatShort, formatWithDay, MONTHS_SHORT_ID, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { periodRange, type Period } from '@shared/periods';
import { Button, Card, EmptyState, ErrorState, Loading, ProgressBar, Screen, SectionHeader, Text } from '@/components';
import { AreaLineChart, DonutChart, GroupedBarChart, Legend } from '@/components/Charts';
import { budgetColor } from '@/features/budgets/colors';
import { BudgetChart } from '@/features/dashboard/BudgetChart';
import { HeroCards } from '@/features/dashboard/HeroCards';
import { Shortcuts } from '@/features/dashboard/Shortcuts';
import { useNotifications } from '@/features/data';
import { PeriodPicker } from '@/features/shared/PeriodPicker';
import { TxRow } from '@/features/transactions/TxRow';
import { useApi, useAuth } from '@/lib/auth';
import { iconByName } from '@/lib/icons';
import { qs, useQuery } from '@/lib/query';
import type { Dashboard } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

function greeting() {
  const h = Number(new Date(Date.now() + 7 * 3600_000).toISOString().slice(11, 13));
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
}

export default function DashboardScreen() {
  const api = useApi();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { isDesktop, isPhone } = useBreakpoint();
  const [period, setPeriod] = useState<Period>(() => periodRange('month', todayJakarta()));
  const key = `dashboard${qs({ from: period.from, to: period.to })}`;
  const { data, error, loading, refreshing, refetch } = useQuery(key, () => api<Dashboard>(`/dashboard${qs({ from: period.from, to: period.to })}`));

  const header = (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text variant="caption" color="textMuted">
          {greeting()},
        </Text>
        <Text variant={isDesktop ? 'title' : 'heading'} numberOfLines={1}>
          {user?.name}
        </Text>
        <Text variant="caption" color="textFaint">
          {formatWithDay(todayJakarta())}
        </Text>
      </View>
      <NotificationBell />
      {!isDesktop ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Profil" onPress={() => router.navigate('/more')} style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text weight="800" style={{ color: '#fff' }}>
            {(user?.name ?? '?').slice(0, 1).toUpperCase()}
          </Text>
        </Pressable>
      ) : (
        <Button title="Tambah Transaksi" icon={Plus} onPress={() => router.push('/transaction/form')} />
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

  // Di bawah lebar desktop kartu digeser horizontal agar tidak sempit.
  const heroScroll = !isDesktop;
  const heroCards = <HeroCards d={d} isPhone={heroScroll} />;

  return (
    <View>
      {heroScroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, paddingVertical: spacing.lg, paddingRight: spacing.lg }} style={{ marginRight: -spacing.lg }}>
          {heroCards}
        </ScrollView>
      ) : (
        <View style={[styles.row, { marginVertical: spacing.lg }]}>{heroCards}</View>
      )}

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

      <View style={[styles.grid, { gap: spacing.md }]}>
        <StatTile
          icon={Receipt}
          label="Sisa anggaran bulan ini"
          value={d.budget ? formatRupiah(d.budget.remaining) : 'Belum diatur'}
          tone={d.budget ? budgetColor(d.budget.percentage, colors) : colors.primary}
          sub={d.budget ? undefined : 'Ketuk untuk mengatur'}
          extra={d.budget ? <ProgressBar value={d.budget.percentage} color={budgetColor(d.budget.percentage, colors)} height={6} /> : null}
          onPress={() => router.push('/budget')}
          isDesktop={isDesktop}
        />
        <StatTile icon={PiggyBank} label="Total tabungan" value={formatRupiah(d.totalSavings)} tone={colors.saving} sub="Ketuk untuk lihat target" onPress={() => router.push('/savings')} isDesktop={isDesktop} />
        <StatTile
          icon={TrendingDown}
          label="Pengeluaran / pemasukan"
          value={d.expenseRatio === null ? '–' : `${d.expenseRatio.toLocaleString('id-ID')}%`}
          tone={d.expenseRatio !== null && d.expenseRatio > 100 ? colors.expense : colors.warning}
          isDesktop={isDesktop}
        />
        <StatTile icon={Hash} label="Jumlah transaksi" value={String(d.transactionCount)} tone={colors.transfer} sub={`Bulan ini: ${d.thisMonth.count}`} isDesktop={isDesktop} />
      </View>

      <View style={[styles.charts, isDesktop && styles.chartsDesktop]}>
        <Card style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <ChartTitle title="Pemasukan vs Pengeluaran" subtitle="6 bulan terakhir" />
          <Legend items={[{ label: 'Pemasukan', color: colors.income }, { label: 'Pengeluaran', color: colors.expense }]} />
          <View style={{ height: spacing.md }} />
          <GroupedBarChart
            series={[{ label: 'Pemasukan', color: colors.income }, { label: 'Pengeluaran', color: colors.expense }]}
            data={d.charts.monthly.map((m) => ({ label: MONTHS_SHORT_ID[Number(m.month.slice(5)) - 1]!, values: [m.income, m.expense] }))}
          />
        </Card>

        <Card style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <ChartTitle title="Pengeluaran per Kategori" subtitle="Dalam periode terpilih" />
          {d.charts.categoryBreakdown.length === 0 ? (
            <Text color="textMuted" style={{ paddingVertical: spacing.xl }}>
              Belum ada pengeluaran pada periode ini.
            </Text>
          ) : (
            <View style={[styles.donutWrap, isPhone && { flexDirection: 'column' }]}>
              <DonutChart
                data={d.charts.categoryBreakdown.map((c) => ({ label: c.category.name, value: c.total, color: c.category.color }))}
                centerLabel="Total"
                centerValue={formatRupiah(d.expense)}
              />
              <View style={{ flex: 1, gap: spacing.sm, alignSelf: 'stretch' }}>
                {d.charts.categoryBreakdown.slice(0, 6).map((c) => {
                  const Icon = iconByName(c.category.icon);
                  return (
                    <View key={c.category.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <View style={[styles.catDot, { backgroundColor: c.category.color + '22' }]}>
                        <Icon size={14} color={c.category.color} />
                      </View>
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
                  );
                })}
              </View>
            </View>
          )}
        </Card>

        <Card style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <ChartTitle title="Tren Saldo" subtitle="Total saldo semua akun" />
          <AreaLineChart points={d.charts.balanceTrend.map((p) => ({ label: formatShort(p.date), value: p.balance }))} />
        </Card>

        <Card style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <ChartTitle title="Anggaran vs Realisasi" subtitle="Bulan ini" action={d.budget ? <Button title="Detail" variant="ghost" size="sm" onPress={() => router.push('/budget')} /> : undefined} />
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
          <SectionHeader title="Transaksi Terbaru" action={<Button title="Lihat semua" variant="ghost" size="sm" onPress={() => router.navigate('/transactions')} />} />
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
  icon: Icon,
  label,
  value,
  tone,
  sub,
  extra,
  onPress,
  isDesktop,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  tone: string;
  sub?: string;
  extra?: React.ReactNode;
  onPress?: () => void;
  isDesktop: boolean;
}) {
  return (
    <Card style={[styles.tile, { flexBasis: isDesktop ? '23%' : '47%' }]} onPress={onPress} accessibilityLabel={onPress ? `${label}: ${value}` : undefined}>
      <View style={[styles.heroIcon, { backgroundColor: tone + '1F', marginBottom: spacing.sm }]}>
        <Icon size={18} color={tone} />
      </View>
      <Text variant="caption" color="textMuted" numberOfLines={2}>
        {label}
      </Text>
      <Text variant="subheading" numberOfLines={1} fitChars={12}>
        {value}
      </Text>
      {sub ? (
        <Text variant="tiny" color="textFaint">
          {sub}
        </Text>
      ) : null}
      {extra ? <View style={{ marginTop: spacing.sm }}>{extra}</View> : null}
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
          <Text variant="tiny" weight="700" style={{ color: '#fff' }}>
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
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: spacing.md },
  hero: { gap: spacing.sm, borderRadius: radius.xl, padding: spacing.xl },
  heroPhone: { width: 260 },
  heroWide: { flex: 1 },
  heroIconRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heroIcon: { width: 34, height: 34, borderRadius: radius.sm + 2, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flexGrow: 1, gap: 2 },
  charts: { gap: spacing.md, marginTop: spacing.md },
  chartsDesktop: { flexDirection: 'row', flexWrap: 'wrap' },
  chartCard: { minWidth: 0 },
  // flexBasis hanya untuk baris desktop; di HP (kolom) flexBasis akan menjadi tinggi minimum dan menyisakan ruang kosong.
  chartCardDesktop: { flexGrow: 1, flexBasis: 420 },
  donutWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  catDot: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
