// Kalender keuangan interaktif: hari / minggu / bulan, terhubung langsung dengan data transaksi & jadwal di server.
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Filter, Hash, Receipt, Scale, Search, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  formatDMY,
  formatLong,
  formatMonthYear,
  formatShort,
  formatWithDay,
  isValidISODate,
  startOfMonth,
  startOfWeek,
  todayJakarta,
} from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Button, Card, DatePickerSheet, ErrorState, IconButton, Loading, Screen, Segmented, Select, Sheet, Text, TextField, useToast } from '@/components';
import { DayPanel } from '@/features/calendar/DayPanel';
import { DayTimeline, indexCalendar, MonthGrid, WeekView, type CalMode } from '@/features/calendar/views';
import { accountOptions, categoryOptions, useAccounts, useCategories } from '@/features/data';
import { errorMessage, useApi, useFetchRaw } from '@/lib/auth';
import { downloadFromApi } from '@/lib/files';
import { qs, useQuery } from '@/lib/query';
import type { CalendarData } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

type TypeFilter = 'ALL' | 'INCOME' | 'EXPENSE' | 'TRANSFER';

function rangeOf(mode: CalMode, d: string) {
  if (mode === 'day') return { from: d, to: d };
  if (mode === 'week') return { from: startOfWeek(d), to: endOfWeek(d) };
  return { from: startOfMonth(d), to: endOfMonth(d) };
}

function periodLabel(mode: CalMode, d: string) {
  if (mode === 'day') return formatWithDay(d);
  if (mode === 'month') return formatMonthYear(d);
  const { from, to } = rangeOf('week', d);
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}–${formatLong(to)}` : `${formatShort(from)} – ${formatLong(to)}`;
}

export default function CalendarScreen() {
  const params = useLocalSearchParams<{ date?: string; mode?: string }>();
  const api = useApi();
  const fetchRaw = useFetchRaw();
  const toast = useToast();
  const { colors } = useTheme();
  const { isDesktop, isPhone } = useBreakpoint();
  const today = todayJakarta();

  const [mode, setMode] = useState<CalMode>(params.mode === 'day' || params.mode === 'week' ? params.mode : 'month');
  const [selected, setSelected] = useState(params.date && isValidISODate(params.date) ? params.date : today);
  const [type, setType] = useState<TypeFilter>('ALL');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const accounts = useAccounts();
  const categories = useCategories();

  // Pencarian dikirim setelah pengguna berhenti mengetik sejenak.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const range = rangeOf(mode, selected);
  const filterParams = {
    type: type === 'ALL' ? undefined : type,
    categoryId: categoryId ?? undefined,
    accountId: accountId ?? undefined,
    search: search || undefined,
  };
  const query = qs({ ...range, ...filterParams });
  const { data, error, loading, refreshing, refetch } = useQuery(`calendar${query}`, () => api<CalendarData>(`/calendar${query}`));
  const maps = indexCalendar(data);
  const activeFilters = [type !== 'ALL', !!categoryId, !!accountId, !!search].filter(Boolean).length;

  const move = (dir: 1 | -1) => setSelected((d) => (mode === 'day' ? addDays(d, dir) : mode === 'week' ? addDays(d, dir * 7) : addMonths(d, dir)));
  const select = (d: string) => {
    setSelected(d);
    if (!isDesktop && mode !== 'day') setDetailOpen(true);
  };

  // Navigasi keyboard (desktop/web): panah = pindah tanggal, PageUp/PageDown = periode, T = hari ini, H/M/B = mode, Enter = detail.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (e.key in step) {
        e.preventDefault();
        const n = mode === 'day' && Math.abs(step[e.key]!) === 7 ? Math.sign(step[e.key]!) : step[e.key]!;
        setSelected((d) => addDays(d, n));
      } else if (e.key === 'PageUp' || e.key === 'PageDown') {
        e.preventDefault();
        const dir = e.key === 'PageUp' ? -1 : 1;
        setSelected((d) => (mode === 'day' ? addDays(d, dir) : mode === 'week' ? addDays(d, dir * 7) : addMonths(d, dir)));
      } else if (e.key === 't' || e.key === 'T') setSelected(todayJakarta());
      else if (e.key === 'h' || e.key === 'H') setMode('day');
      else if (e.key === 'm' || e.key === 'M') setMode('week');
      else if (e.key === 'b' || e.key === 'B') setMode('month');
      else if (e.key === 'Enter' && mode !== 'day') setMode('day');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mode]);

  const doExport = async (format: 'xlsx' | 'csv') => {
    setBusy(format);
    try {
      const saved = await downloadFromApi(fetchRaw, `/transactions/export${qs({ format, from: range.from, to: range.to, ...filterParams })}`, `transaksi-${range.from}_${range.to}.${format}`);
      toast(`${saved} dibuat.`, 'success');
      setExportOpen(false);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const dayTx = (data?.transactions ?? []).filter((t) => t.date === selected);
  const panel = data ? (
    <DayPanel date={selected} day={maps.days.get(selected)} schedules={maps.schedules.get(selected) ?? []} transactions={dayTx} showTransactions={mode !== 'day'} onLeave={() => setDetailOpen(false)} />
  ) : null;

  const s = data?.summary;
  const summaryLabel = mode === 'day' ? 'hari ini' : mode === 'week' ? 'minggu ini' : 'bulan ini';

  return (
    <Screen
      title="Kalender"
      subtitle="Aktivitas keuangan per tanggal"
      back
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={<IconButton icon={Download} variant="surface" accessibilityLabel="Export transaksi periode ini" onPress={() => setExportOpen(true)} testID="cal-export" />}
    >
      <View style={{ gap: spacing.lg }}>
        {/* Kontrol: mode, navigasi periode, hari ini, pilih tanggal */}
        <Card style={{ gap: spacing.md }}>
          <View style={[styles.controls, isPhone && { flexDirection: 'column', alignItems: 'stretch' }]}>
            <View style={{ minWidth: isPhone ? undefined : 280 }}>
              <Segmented
                value={mode}
                onChange={setMode}
                testID="cal-mode"
                options={[
                  { value: 'day', label: 'Hari' },
                  { value: 'week', label: 'Minggu' },
                  { value: 'month', label: 'Bulan' },
                ]}
              />
            </View>
            <View style={styles.nav}>
              <IconButton icon={ChevronLeft} variant="soft" accessibilityLabel={`${mode === 'day' ? 'Hari' : mode === 'week' ? 'Minggu' : 'Bulan'} sebelumnya`} onPress={() => move(-1)} testID="cal-prev" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Pilih tanggal, sekarang ${periodLabel(mode, selected)}`}
                onPress={() => setPickerOpen(true)}
                style={({ hovered }) => [styles.period, { backgroundColor: hovered ? colors.surfaceAlt : 'transparent' }]}
                testID="cal-period"
              >
                <CalendarDays size={16} color={colors.primary} />
                <Text weight="800" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {periodLabel(mode, selected)}
                </Text>
              </Pressable>
              <IconButton icon={ChevronRight} variant="soft" accessibilityLabel={`${mode === 'day' ? 'Hari' : mode === 'week' ? 'Minggu' : 'Bulan'} berikutnya`} onPress={() => move(1)} testID="cal-next" />
              <Button title="Hari ini" size="sm" variant="outline" onPress={() => setSelected(today)} disabled={selected === today} testID="cal-today" />
            </View>
          </View>

          {/* Filter */}
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <TextField
                icon={Search}
                placeholder="Cari transaksi, kategori, catatan…"
                value={searchInput}
                onChangeText={setSearchInput}
                accessibilityLabel="Cari transaksi"
                right={searchInput ? <IconButton icon={X} size={30} variant="plain" accessibilityLabel="Hapus pencarian" onPress={() => setSearchInput('')} /> : undefined}
                testID="cal-search"
              />
            </View>
            <Button
              title={activeFilters ? `Filter (${activeFilters})` : 'Filter'}
              icon={Filter}
              variant={filtersOpen || activeFilters ? 'secondary' : 'outline'}
              onPress={() => setFiltersOpen((o) => !o)}
              testID="cal-filter-toggle"
            />
          </View>
          {filtersOpen ? (
            <View style={{ gap: spacing.md }}>
              <Segmented
                value={type}
                onChange={setType}
                testID="cal-type"
                options={[
                  { value: 'ALL', label: 'Semua' },
                  { value: 'INCOME', label: 'Pemasukan' },
                  { value: 'EXPENSE', label: 'Pengeluaran' },
                  { value: 'TRANSFER', label: 'Transfer' },
                ]}
              />
              <View style={[{ gap: spacing.md }, !isPhone && { flexDirection: 'row' }]}>
                <View style={{ flex: 1 }}>
                  <Select
                    label="Kategori"
                    value={categoryId}
                    onChange={setCategoryId}
                    allowClear
                    clearLabel="Semua kategori"
                    placeholder="Semua kategori"
                    searchable
                    options={[...categoryOptions(categories.data?.items, 'EXPENSE').map((o) => ({ ...o, group: 'Pengeluaran' })), ...categoryOptions(categories.data?.items, 'INCOME').map((o) => ({ ...o, group: 'Pemasukan' }))]}
                    testID="cal-category"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Select label="Akun / dompet" value={accountId} onChange={setAccountId} allowClear clearLabel="Semua akun" placeholder="Semua akun" options={accountOptions(accounts.data?.items)} testID="cal-account" />
                </View>
              </View>
              {activeFilters ? (
                <Button
                  title="Reset filter"
                  variant="ghost"
                  size="sm"
                  icon={X}
                  style={{ alignSelf: 'flex-start' }}
                  onPress={() => {
                    setType('ALL');
                    setCategoryId(null);
                    setAccountId(null);
                    setSearchInput('');
                  }}
                />
              ) : null}
            </View>
          ) : null}
        </Card>

        {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
        {loading && !data ? <Loading /> : null}

        {s ? (
          <View style={styles.summary} testID="cal-summary">
            <SummaryCard icon={ArrowDownLeft} color={colors.income} label={`Pemasukan ${summaryLabel}`} value={formatRupiah(s.income)} />
            <SummaryCard icon={ArrowUpRight} color={colors.expense} label={`Pengeluaran ${summaryLabel}`} value={formatRupiah(s.expense)} />
            <SummaryCard icon={Scale} color={s.net >= 0 ? colors.income : colors.expense} label="Selisih" value={formatRupiah(s.net, { sign: true })} />
            <SummaryCard icon={Hash} color={colors.primary} label="Total transaksi" value={`${s.count}`} hint={s.transfer ? `Transfer ${formatRupiah(s.transfer)} (tidak dihitung)` : undefined} />
            <SummaryCard
              icon={Receipt}
              color={colors.warning}
              label="Pengeluaran terbesar"
              value={s.biggestExpense ? formatRupiah(s.biggestExpense.amount) : '–'}
              hint={s.biggestExpense ? `${s.biggestExpense.name} · ${formatDMY(s.biggestExpense.date)}` : 'Belum ada pengeluaran'}
              onPress={s.biggestExpense ? () => router.push({ pathname: '/transaction/[id]', params: { id: s.biggestExpense!.id } }) : undefined}
            />
          </View>
        ) : null}

        {data ? (
          <View style={[{ gap: spacing.lg }, isDesktop && { flexDirection: 'row', alignItems: 'flex-start' }]}>
            <Card style={[{ gap: spacing.md }, isDesktop && { flex: 1, minWidth: 0 }]} padded={!isPhone || mode !== 'month'}>
              <View style={isPhone && mode === 'month' ? { padding: spacing.sm } : undefined}>
                {mode === 'month' ? <MonthGrid anchor={selected} selected={selected} today={today} maps={maps} compact={!isDesktop} onSelect={select} /> : null}
                {mode === 'week' ? <WeekView data={data} maps={maps} selected={selected} today={today} wide={isDesktop} onSelect={select} /> : null}
                {mode === 'day' ? (
                  <View style={{ gap: spacing.md }}>
                    <Text variant="label" color="textMuted">
                      TIMELINE AKTIVITAS
                    </Text>
                    <DayTimeline transactions={data.transactions} onOpen={(t) => router.push({ pathname: '/transaction/[id]', params: { id: t.id } })} />
                  </View>
                ) : null}
              </View>
              <Legend />
              {data.transactionsTruncated ? (
                <Text variant="tiny" color="warning">
                  Transaksi pada periode ini sangat banyak; sebagian tidak ditampilkan. Persempit dengan filter.
                </Text>
              ) : null}
              {isDesktop ? (
                <Text variant="tiny" color="textFaint">
                  Keyboard: ← → ↑ ↓ pindah tanggal · PageUp/PageDown periode · T hari ini · H/M/B mode · Enter buka hari
                </Text>
              ) : null}
            </Card>

            {/* Desktop: panel samping selalu tampil. HP: panel tanggal muncul sebagai drawer bawah; tampilan hari menampilkannya di bawah timeline. */}
            {isDesktop ? <Card style={{ width: 380 }}>{panel}</Card> : mode === 'day' ? <Card>{panel}</Card> : null}
          </View>
        ) : null}
      </View>

      <Sheet visible={!isDesktop && detailOpen && mode !== 'day'} onClose={() => setDetailOpen(false)} title="Detail tanggal" testID="cal-detail">
        {panel}
      </Sheet>

      <DatePickerSheet
        visible={pickerOpen}
        value={selected}
        title="Pilih tanggal"
        onClose={() => setPickerOpen(false)}
        onSelect={(d) => {
          setSelected(d);
          setPickerOpen(false);
        }}
      />

      <Sheet visible={exportOpen} onClose={() => setExportOpen(false)} title="Export periode kalender" subtitle={`${formatDMY(range.from)} – ${formatDMY(range.to)}${activeFilters ? ' · sesuai filter' : ''}`}>
        <View style={{ gap: spacing.md }}>
          <Button title="Excel (.xlsx)" icon={FileSpreadsheet} variant="secondary" loading={busy === 'xlsx'} onPress={() => doExport('xlsx')} testID="cal-export-xlsx" />
          <Button title="CSV" icon={FileText} variant="outline" loading={busy === 'csv'} onPress={() => doExport('csv')} testID="cal-export-csv" />
          <Button
            title="Laporan lengkap (PDF/cetak)"
            variant="ghost"
            onPress={() => {
              setExportOpen(false);
              router.push('/reports');
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}

function SummaryCard({ icon: Icon, color, label, value, hint, onPress }: { icon: typeof Hash; color: string; label: string; value: string; hint?: string; onPress?: () => void }) {
  return (
    <Card style={styles.sumCard} onPress={onPress} accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ''}`}>
      <View style={[styles.sumIcon, { backgroundColor: color + '1F' }]}>
        <Icon size={16} color={color} />
      </View>
      <Text variant="tiny" color="textMuted" numberOfLines={1}>
        {label}
      </Text>
      <Text weight="800" numberOfLines={1} fitChars={14} style={{ color }}>
        {value}
      </Text>
      {hint ? (
        <Text variant="tiny" color="textFaint" numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </Card>
  );
}

function Legend() {
  const { colors } = useTheme();
  const items: [string, string][] = [
    ['Pemasukan', colors.income],
    ['Pengeluaran', colors.expense],
    ['Transfer', colors.transfer],
    ['Tagihan & cicilan', colors.warning],
    ['Tabungan', colors.saving],
  ];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }} accessibilityLabel="Keterangan warna">
      {items.map(([l, c]) => (
        <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} />
          <Text variant="tiny" color="textMuted">
            {l}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap' },
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  period: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, borderRadius: radius.md, minWidth: 0 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  sumCard: { flexGrow: 1, flexBasis: 150, minWidth: 140, gap: 4 },
  sumIcon: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
});
