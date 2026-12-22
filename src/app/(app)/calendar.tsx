// Kalender keuangan interaktif: hari / minggu / bulan, terhubung langsung dengan data transaksi & jadwal di server.
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronDown, ChevronLeft, ChevronRight, FileDown, FileSpreadsheet, FileText, Plus, SlidersHorizontal } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  addDays,
  addMonths,
  dayOfWeek,
  DAYS_ID,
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
import { Button, Card, DatePickerSheet, ErrorState, IconButton, InfoList, Loading, Screen, SearchField, SectionHeader, Segmented, Select, Sheet, Text, useToast } from '@/components';
import { DayPanel, leaveThen } from '@/features/calendar/DayPanel';
import { indexCalendar, MonthGrid, WeekView, type CalMode } from '@/features/calendar/views';
import { accountOptions, categoryOptions, useAccounts, useCategories } from '@/features/data';
import { shortDate } from '@/features/savings/GoalCard';
import { errorMessage, useApi, useFetchRaw } from '@/lib/auth';
import { downloadFromApi } from '@/lib/files';
import { qs, useQuery } from '@/lib/query';
import type { CalendarData } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type TypeFilter = 'ALL' | 'INCOME' | 'EXPENSE' | 'TRANSFER';

const MODE_NAME: Record<CalMode, string> = { day: 'Hari', week: 'Minggu', month: 'Bulan' };

function rangeOf(mode: CalMode, d: string) {
  if (mode === 'day') return { from: d, to: d };
  if (mode === 'week') return { from: startOfWeek(d), to: endOfWeek(d) };
  return { from: startOfMonth(d), to: endOfMonth(d) };
}

/** Judul periode, cukup pendek untuk satu baris di antara dua panah. */
function periodLabel(mode: CalMode, d: string) {
  if (mode === 'day') return `${DAYS_ID[dayOfWeek(d)]}, ${shortDate(d)}`;
  if (mode === 'month') return formatMonthYear(d);
  const { from, to } = rangeOf('week', d);
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}–${formatLong(to)}` : `${formatShort(from)} – ${shortDate(to)}`;
}

export default function CalendarScreen() {
  const params = useLocalSearchParams<{ date?: string; mode?: string }>();
  const api = useApi();
  const fetchRaw = useFetchRaw();
  const toast = useToast();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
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
  const resetFilters = () => {
    setType('ALL');
    setCategoryId(null);
    setAccountId(null);
    setSearchInput('');
    setSearch('');
  };

  const move = (dir: 1 | -1) => setSelected((d) => (mode === 'day' ? addDays(d, dir) : mode === 'week' ? addDays(d, dir * 7) : addMonths(d, dir)));
  const select = (d: string) => {
    setSelected(d);
    if (!isDesktop) setDetailOpen(true);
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

  const closeDetail = () => setDetailOpen(false);
  const panel = data ? (
    <DayPanel day={maps.days.get(selected)} schedules={maps.schedules.get(selected) ?? []} transactions={data.transactions.filter((t) => t.date === selected)} onLeave={detailOpen ? closeDetail : undefined} />
  ) : null;
  const addButton = (
    <Button
      title="Tambah transaksi"
      icon={Plus}
      style={{ flexGrow: 1 }}
      onPress={() => leaveThen(detailOpen ? closeDetail : undefined, () => router.push({ pathname: '/transaction/form', params: { date: selected } }))}
      testID="cal-add"
    />
  );

  const s = data?.summary;
  const biggest = s?.biggestExpense;
  // Panel samping hanya di layar lebar; tampilan Hari selalu satu kolom.
  const side = isDesktop && mode !== 'day';

  return (
    <Screen
      title="Kalender"
      back
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <IconButton
            icon={SlidersHorizontal}
            variant={activeFilters ? 'primary' : 'surface'}
            badge={activeFilters}
            accessibilityLabel={`Cari dan filter${activeFilters ? `, ${activeFilters} aktif` : ''}`}
            onPress={() => setFiltersOpen(true)}
            testID="cal-filter-toggle"
          />
          <IconButton icon={FileDown} variant="surface" accessibilityLabel="Export transaksi periode ini" onPress={() => setExportOpen(true)} testID="cal-export" />
        </View>
      }
    >
      <View style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1, maxWidth: 420 }}>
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
          <Button title="Hari ini" variant="outline" onPress={() => setSelected(today)} testID="cal-today" />
        </View>

        {activeFilters ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Text variant="caption" color="textMuted" numberOfLines={1} style={{ flex: 1 }}>
              {search ? `Hasil pencarian "${search}"` : `${activeFilters} filter aktif`}
            </Text>
            <Pressable accessibilityRole="button" onPress={resetFilters} hitSlop={12}>
              <Text variant="label" color="primary">
                Hapus filter
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={[{ gap: spacing.lg }, side && { flexDirection: 'row', alignItems: 'flex-start' }]}>
          <Card style={[styles.calendar, side && { flex: 1, minWidth: 0 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <IconButton icon={ChevronLeft} variant="plain" accessibilityLabel={`${MODE_NAME[mode]} sebelumnya`} onPress={() => move(-1)} testID="cal-prev" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Pilih tanggal, sekarang ${periodLabel(mode, selected)}`}
                onPress={() => setPickerOpen(true)}
                style={({ pressed }) => [styles.period, pressed && { opacity: 0.6 }]}
                testID="cal-period"
              >
                <Text variant="subheading" numberOfLines={1} fitChars={20} style={{ flexShrink: 1 }}>
                  {periodLabel(mode, selected)}
                </Text>
                <ChevronDown size={16} color={colors.textMuted} />
              </Pressable>
              <IconButton icon={ChevronRight} variant="plain" accessibilityLabel={`${MODE_NAME[mode]} berikutnya`} onPress={() => move(1)} testID="cal-next" />
            </View>

            {/* Kisi bulan tetap tampil saat data dimuat, supaya layar tidak melompat ketika pindah bulan. */}
            {mode === 'month' ? (
              <>
                <MonthGrid anchor={selected} selected={selected} today={today} maps={maps} compact={!isDesktop} onSelect={select} />
                <Legend />
              </>
            ) : null}
            {mode === 'week' && data ? <WeekView data={data} maps={maps} selected={selected} today={today} wide={isDesktop} onSelect={select} /> : null}
            {mode !== 'month' && loading && !data ? <Loading /> : null}

            {data?.transactionsTruncated ? (
              <Text variant="tiny" color="warning">
                Transaksi pada periode ini sangat banyak, sebagian tidak ditampilkan. Persempit dengan filter.
              </Text>
            ) : null}
            {isDesktop ? (
              <Text variant="tiny" color="textFaint">
                Keyboard: ← → ↑ ↓ pindah tanggal · PageUp/PageDown periode · T hari ini · H/M/B mode · Enter buka hari
              </Text>
            ) : null}
          </Card>

          <View style={[{ gap: spacing.lg }, side && { width: 380 }]}>
            {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
            {s && mode !== 'day' ? (
              <View testID="cal-summary">
                <SectionHeader tight title="Ringkasan" />
                <InfoList
                  items={[
                    { label: 'Pemasukan', value: formatRupiah(s.income), tone: 'income' },
                    { label: 'Pengeluaran', value: formatRupiah(s.expense), tone: 'expense' },
                    { label: 'Selisih', value: formatRupiah(s.net, { sign: true }), tone: s.net < 0 ? 'expense' : undefined },
                    s.transfer > 0 && { label: 'Transfer', value: formatRupiah(s.transfer), sub: 'Tidak dihitung dalam selisih' },
                    { label: 'Jumlah transaksi', value: `${s.count}` },
                    biggest && {
                      label: 'Pengeluaran terbesar',
                      value: formatRupiah(biggest.amount),
                      sub: `${biggest.name}, ${formatShort(biggest.date)}`,
                      onPress: () => router.push({ pathname: '/transaction/[id]', params: { id: biggest.id } }),
                    },
                  ]}
                />
              </View>
            ) : null}
            {side ? <Text variant="subheading">{formatWithDay(selected)}</Text> : null}
            {side || mode === 'day' ? (
              <>
                {panel}
                {addButton}
              </>
            ) : null}
          </View>
        </View>
      </View>

      <Sheet visible={!isDesktop && detailOpen && mode !== 'day'} onClose={closeDetail} title={formatWithDay(selected)} footer={addButton} testID="cal-detail">
        {panel ?? <Loading />}
      </Sheet>

      <Sheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Cari & filter"
        footer={
          <>
            <Button title="Reset" variant="outline" style={{ flex: 1 }} disabled={!activeFilters} onPress={resetFilters} />
            <Button title="Lihat hasil" style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} testID="cal-filter-apply" />
          </>
        }
      >
        <View style={{ gap: spacing.lg }}>
          <SearchField value={searchInput} onChange={setSearchInput} placeholder="Cari transaksi" testID="cal-search" />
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
          <View>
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
            <Select label="Akun" value={accountId} onChange={setAccountId} allowClear clearLabel="Semua akun" placeholder="Semua akun" options={accountOptions(accounts.data?.items)} testID="cal-account" />
          </View>
        </View>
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

      <Sheet visible={exportOpen} onClose={() => setExportOpen(false)} title="Export transaksi" subtitle={`${formatDMY(range.from)} – ${formatDMY(range.to)}${activeFilters ? ', sesuai filter' : ''}`}>
        <View style={{ gap: spacing.md }}>
          <Button title="Excel (.xlsx)" icon={FileSpreadsheet} variant="secondary" loading={busy === 'xlsx'} onPress={() => doExport('xlsx')} testID="cal-export-xlsx" />
          <Button title="CSV" icon={FileText} variant="outline" loading={busy === 'csv'} onPress={() => doExport('csv')} testID="cal-export-csv" />
          <Button title="Laporan lengkap (PDF/cetak)" variant="ghost" onPress={() => leaveThen(() => setExportOpen(false), () => router.push('/reports'))} />
        </View>
      </Sheet>
    </Screen>
  );
}

/** Titik penuh = sudah terjadi, lingkaran = jadwal. */
function Legend() {
  const { colors } = useTheme();
  const items: [label: string, color: string, planned?: boolean][] = [
    ['Pemasukan', colors.income],
    ['Pengeluaran', colors.expense],
    ['Transfer', colors.transfer],
    ['Tagihan', colors.warning, true],
    ['Tabungan', colors.saving, true],
  ];
  return (
    <View style={styles.legend} accessibilityLabel="Keterangan warna">
      {items.map(([l, c, planned]) => (
        <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={[styles.legendDot, planned ? { borderWidth: 1.5, borderColor: c } : { backgroundColor: c }]} />
          <Text variant="tiny" weight="400" color="textMuted">
            {l}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { gap: spacing.md, paddingVertical: spacing.md },
  period: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.lg, rowGap: spacing.xs },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
});
