import { router } from 'expo-router';
import { Bell, ChevronRight, Plus, Receipt } from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatMonthYear, formatShort, formatWithDay, MONTHS_SHORT_ID, nowTimeJakarta, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { periodRange, type Period } from '@shared/periods';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, Screen, SectionHeader, Text, UserAvatar } from '@/components';
import { GroupedBarChart, Legend } from '@/components/Charts';
import { BalanceTrend } from '@/features/dashboard/BalanceTrend';
import { BudgetChart } from '@/features/dashboard/BudgetChart';
import { HeroCards } from '@/features/dashboard/HeroCards';
import { PEEK } from '@/features/dashboard/WalletCard';
import { QuickMenu } from '@/features/dashboard/QuickMenu';
import { MenuCharacter, type MenuCharacterName } from '@/features/menu/MenuCharacter';
import { DetectedBanner } from '@/features/autocapture/ui';
import { InsightCard } from '@/features/dashboard/InsightCard';
import { SafeToSpendCard } from '@/features/dashboard/SafeToSpendCard';
import { updateWidget } from '@/features/widget';
import { hasPin } from '@/lib/pin';
import { useNotifications } from '@/features/data';
import { PeriodPicker } from '@/features/shared/PeriodPicker';
import { TxRow } from '@/features/transactions/TxRow';
import { useApi, useAuth } from '@/lib/auth';
import { iconByName } from '@/lib/icons';
import { qs, useQuery } from '@/lib/query';
import type { Dashboard } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export default function DashboardScreen() {
  'use no memo'; // todayJakarta() dan tanggal gajian berubah tanpa props/state baru: jangan dibekukan React Compiler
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

  // HP: avatar, nama, tanggal & lonceng di atas pita warna tema; kartu dompet menumpang di pita itu.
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

// Kartu saldo dan menu hanya meluncur masuk sekali; sesudah itu tetap diam saat nominal disembunyikan.
let greeted = false;

function DashboardBody({ d, isDesktop, periodRow }: { d: Dashboard; isDesktop: boolean; periodRow: React.ReactNode }) {
  const { colors } = useTheme();
  const isEmpty = d.recent.length === 0;
  const ratio = d.expenseRatio;
  const [first] = useState(() => !greeted);
  useEffect(() => {
    greeted = true;
  }, []);

  return (
    <View>
      <Animated.View entering={first ? FadeInDown.duration(450) : undefined} style={[styles.row, { marginTop: PEEK - spacing.sm, marginBottom: spacing.xxl + spacing.lg }]}>
        <HeroCards d={d} isPhone={!isDesktop} />
      </Animated.View>
      <Animated.View entering={first ? FadeInDown.duration(450).delay(80) : undefined} style={{ marginBottom: spacing.xxl }}>
        <QuickMenu />
      </Animated.View>
      {d.safeToSpend ? <SafeToSpendCard s={d.safeToSpend} /> : null}
      <DetectedBanner />
      {/* Transaksi terbaru tidak bergantung pada periode, jadi tampil sebelum Ringkasan. */}
      <View style={{ marginBottom: spacing.xxl }}>
        {isEmpty ? (
          <Card>
            <EmptyState
              icon={Receipt}
              title="Belum ada transaksi"
              message="Catat pemasukan atau pengeluaran pertama Anda. Grafik dan laporan akan terisi otomatis."
              actionLabel="Catat transaksi"
              onAction={() => router.push('/transaction/form')}
            />
          </Card>
        ) : (
          <>
            <SectionHeader tight title="Transaksi terbaru" action={<Button title="Lihat semua" variant="ghost" size="sm" onPress={() => router.navigate('/transactions')} />} />
            <View style={{ gap: spacing.sm }}>
              {d.recent.slice(0, isDesktop ? 6 : 4).map((t) => (
                <TxRow key={t.id} t={t} boxed />
              ))}
            </View>
          </>
        )}
      </View>
      {periodRow}
      <View style={{ height: spacing.md }} />
      <InsightCard items={d.insights ?? []} running={d.period.to > todayJakarta()} />

      <Animated.View entering={FadeInDown.delay(120).duration(450)} style={[styles.grid, { gap: spacing.md }]}>
        <StatTile
          label="Sisa anggaran"
          value={d.budget ? formatRupiah(d.budget.remaining) : 'Belum diatur'}
          // Anggaran selalu per bulan kalender, bukan periode terpilih: sebut nama bulannya.
          sub={d.budget ? `${d.budget.percentage.toLocaleString('id-ID')}% terpakai, ${MONTHS_SHORT_ID[Number(d.budget.month.slice(5)) - 1]}` : 'Ketuk untuk mengatur'}
          onPress={() => router.push('/budget')}
          isDesktop={isDesktop}
          character="budget"
        />
        <StatTile label="Total tabungan" value={formatRupiah(d.totalSavings)} sub="Dari semua target" onPress={() => router.push('/savings')} isDesktop={isDesktop} character="savings" />
        <StatTile
          label="Rasio pengeluaran"
          value={ratio === null ? '–' : `${ratio.toLocaleString('id-ID')}%`}
          badge={ratio === null ? undefined : ratio <= 80 ? <Badge label="Sehat" tone="income" /> : ratio <= 100 ? <Badge label="Waspada" tone="warning" /> : <Badge label="Defisit" tone="expense" />}
          sub={ratio === null ? 'Belum ada pemasukan' : 'Dari total pemasukan'}
          isDesktop={isDesktop}
          character="ratio"
        />
        <StatTile label="Jumlah transaksi" value={String(d.transactionCount)} sub="Pada periode ini" isDesktop={isDesktop} character="notes" />
      </Animated.View>

      <View style={[styles.charts, isDesktop && styles.chartsDesktop]}>
        <Card style={[styles.chartCard, isDesktop && styles.chartCardMain]}>
          <ChartTitle title="Pemasukan vs pengeluaran" subtitle="6 bulan terakhir" />
          <Legend items={[{ label: 'Pemasukan', color: colors.income }, { label: 'Pengeluaran', color: colors.expense }]} />
          <View style={{ height: spacing.md }} />
          <GroupedBarChart
            series={[{ label: 'Pemasukan', color: colors.income }, { label: 'Pengeluaran', color: colors.expense }]}
            data={d.charts.monthly.map((m) => ({
              label: m.from && !m.from.endsWith('-01') ? formatShort(m.from) : MONTHS_SHORT_ID[Number(m.month.slice(5)) - 1]!,
              values: [m.income, m.expense],
            }))}
          />
        </Card>

        <Card style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <ChartTitle title="Pengeluaran per kategori" subtitle={`Total ${formatRupiah(d.expense)} pada periode ini`} />
          {d.charts.categoryBreakdown.length === 0 ? (
            <Text color="textMuted" style={{ paddingVertical: spacing.xl }}>
              Belum ada pengeluaran pada periode ini.
            </Text>
          ) : (
            <View style={{ gap: spacing.lg }}>
              {d.charts.categoryBreakdown.slice(0, 6).map((c, i) => {
                const v = { Icon: iconByName(c.category.icon) };
                return (
                <View key={c.category.id} style={{ gap: spacing.sm }} accessibilityLabel={`${c.category.name}: ${formatRupiah(c.total)}, ${c.percentage}%`}>
                  <View style={styles.catRow}>
                    <v.Icon size={15} color={c.category.color} />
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
                  <View style={[styles.catTrack, { backgroundColor: colors.border }]}>
                    <View style={[styles.catFill, { width: `${Math.min(100, c.percentage)}%`, backgroundColor: i === 0 ? colors.primaryText : colors.textFaint }]} />
                  </View>
                </View>
                );
              })}
            </View>
          )}
        </Card>

        <Animated.View entering={FadeInDown.delay(320).duration(450)} style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <BalanceTrend points={d.charts.balanceTrend.map((p) => ({ label: formatShort(p.date), value: p.balance }))} start={d.charts.startBalance} />
        </Animated.View>

        <Card style={[styles.chartCard, isDesktop && styles.chartCardDesktop]}>
          <ChartTitle title="Anggaran terpakai" subtitle={d.budget ? formatMonthYear(`${d.budget.month}-01`) : 'Bulan ini'} action={d.budget ? <Button title="Detail" variant="ghost" size="sm" onPress={() => router.push('/budget')} /> : undefined} />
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
    </View>
  );
}

/** Kartu ringkasan: karakter, label, angka, keterangan. Susunannya sama di semua kartu supaya label & angka sebaris. */
function StatTile({ label, value, badge, sub, onPress, isDesktop, character }: { label: string; value: string; badge?: React.ReactNode; sub: string; onPress?: () => void; isDesktop: boolean; character: MenuCharacterName }) {
  const { colors } = useTheme();
  return (
    <Card style={[styles.tile, { flexBasis: isDesktop ? '23%' : '47%' }]} onPress={onPress} accessibilityLabel={onPress ? `${label}: ${value}, ${sub}` : undefined}>
      <View style={styles.tileTop}>
        <MenuCharacter name={character} size={40} />
        {badge ?? (onPress ? <ChevronRight size={18} color={colors.textFaint} /> : null)}
      </View>
      <View style={{ gap: 2 }}>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {label}
        </Text>
        <Text variant="subheading" numberOfLines={1} fitChars={12}>
          {value}
        </Text>
        <Text variant="tiny" color="textMuted" numberOfLines={2}>
          {sub}
        </Text>
      </View>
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
      {action ? <View style={{ marginRight: -spacing.md }}>{action}</View> : null}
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
      style={({ pressed }) => [styles.bell, onColor ? styles.bellOnColor : { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.7 }]}
      testID="bell"
    >
      <Bell size={20} color={onColor ? '#fff' : colors.text} />
      {n ? (
        <View style={[styles.badge, { backgroundColor: colors.danger }]}>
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
  band: { position: 'absolute', top: 0, left: -spacing.lg, right: -spacing.lg, height: 226, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  bandRing: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  tileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flexGrow: 1, gap: spacing.md },
  charts: { gap: spacing.md, marginTop: spacing.md },
  chartsDesktop: { flexDirection: 'row', flexWrap: 'wrap' },
  chartCard: { minWidth: 0 },
  // flexBasis hanya untuk baris desktop; di HP (kolom) flexBasis akan menjadi tinggi minimum dan menyisakan ruang kosong.
  chartCardDesktop: { flexGrow: 1, flexBasis: 360 },
  // Grafik utama: dua kali lebih lebar dari kartu di sebelahnya.
  chartCardMain: { flexGrow: 2, flexBasis: 560 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  catTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  catFill: { height: 4, borderRadius: 2 },
});
