import { router } from 'expo-router';
import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, FileDown, Plus, SlidersHorizontal } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatDMY, formatWithDay, type ISODate } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Button, Card, DateRangeCalendar, EmptyState, ErrorState, FieldFrame, FieldLabel, HideAmountsButton, IconButton, Loading, Screen, SearchField, Segmented, Select, Sheet, Text } from '@/components';
import { accountOptions, categoryOptions, useAccounts, useCategories } from '@/features/data';
import { IoSheet } from '@/features/transactions/IoSheet';
import { TxRow } from '@/features/transactions/TxRow';
import { useApi } from '@/lib/auth';
import { qs, useQuery } from '@/lib/query';
import { DetectedBanner } from '@/features/autocapture/ui';
import type { Transaction, TransactionList, TxStatus } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

type TypeFilter = 'ALL' | 'INCOME' | 'EXPENSE' | 'TRANSFER';
type Sort = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
type Filters = { categoryId: string | null; accountId: string | null; status: TxStatus | null; from: ISODate | null; to: ISODate | null; sort: Sort };

const EMPTY: Filters = { categoryId: null, accountId: null, status: null, from: null, to: null, sort: 'date_desc' };
const SORT_LABEL: Record<Sort, string> = {
  date_desc: 'Tanggal terbaru',
  date_asc: 'Tanggal terlama',
  amount_desc: 'Nominal terbesar',
  amount_asc: 'Nominal terkecil',
};

export default function TransactionsScreen() {
  const api = useApi();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const [type, setType] = useState<TypeFilter>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [filterOpen, setFilterOpen] = useState(false);
  const [datesOpen, setDatesOpen] = useState(false);
  const [ioOpen, setIoOpen] = useState(false);
  const [page, setPage] = useState(1);
  const accounts = useAccounts(true);
  const categories = useCategories();

  // Pencarian ditunda 350 ms agar tidak memanggil server di setiap ketukan
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const params = {
    type: type === 'ALL' ? undefined : type,
    search: search || undefined,
    categoryId: filters.categoryId,
    accountId: filters.accountId,
    status: filters.status,
    from: filters.from,
    to: filters.to,
    sort: filters.sort,
    page,
    pageSize: 20,
  };
  const q = qs(params);
  const { page: _p, pageSize: _ps, sort: _s, ...exportParams } = params;
  const exportQuery = qs(exportParams);
  const { data, error, loading, refreshing, refetch } = useQuery(`transactions${q}`, () => api<TransactionList>(`/transactions${q}`));

  const groups = useMemo(() => {
    if (!data) return [];
    if (filters.sort.startsWith('amount')) return [{ date: null as string | null, items: data.items }];
    const map = new Map<string, Transaction[]>();
    for (const t of data.items) map.set(t.date, [...(map.get(t.date) ?? []), t]);
    return [...map.entries()].map(([date, items]) => ({ date, items }));
  }, [data, filters.sort]);

  // Transaksi terakhir di halaman terakhir dihapus: mundur ke halaman yang masih ada isinya.
  if (data && page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));

  const activeCount = [filters.categoryId, filters.accountId, filters.status, filters.from || filters.to, filters.sort !== 'date_desc' ? 1 : null].filter(Boolean).length;

  return (
    <Screen
      title="Transaksi"
      subtitle={data ? `${data.total} transaksi` : undefined}
      maxWidth={960}
      refreshing={refreshing}
      onRefresh={refetch}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <HideAmountsButton />
          <IconButton icon={FileDown} variant="surface" accessibilityLabel="Export & impor transaksi" onPress={() => setIoOpen(true)} testID="tx-io" />
          {isDesktop ? <Button title="Tambah" icon={Plus} onPress={() => router.push('/transaction/form')} /> : null}
        </View>
      }
    >
      <DetectedBanner />
      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <SearchField value={searchInput} onChange={setSearchInput} placeholder="Cari transaksi" testID="tx-search" />
        </View>
        <IconButton
          icon={SlidersHorizontal}
          accessibilityLabel={`Filter${activeCount ? `, ${activeCount} aktif` : ''}`}
          onPress={() => {
            setDraft(filters);
            setDatesOpen(false);
            setFilterOpen(true);
          }}
          size={48}
          variant={activeCount ? 'primary' : 'surface'}
          badge={activeCount}
          testID="tx-filter"
        />
      </View>

      <Segmented
        value={type}
        onChange={(v) => {
          setType(v);
          setPage(1);
        }}
        options={[
          { value: 'ALL', label: 'Semua' },
          { value: 'INCOME', label: 'Pemasukan' },
          { value: 'EXPENSE', label: 'Pengeluaran' },
          { value: 'TRANSFER', label: 'Transfer' },
        ]}
      />

      {data ? (
        <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <SummaryCell label="Pemasukan" value={data.summary.income} color={colors.income} />
          <SummaryCell label="Pengeluaran" value={data.summary.expense} color={colors.expense} />
          <SummaryCell label="Selisih" value={data.summary.net} color={data.summary.net >= 0 ? colors.text : colors.expense} />
        </View>
      ) : null}

      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}

      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState
            title={search || activeCount || type !== 'ALL' ? 'Tidak ada transaksi yang cocok' : 'Belum ada transaksi'}
            message={search || activeCount || type !== 'ALL' ? 'Coba ubah kata kunci atau filter.' : 'Tekan tombol + untuk mencatat transaksi pertama.'}
            actionLabel={search || activeCount || type !== 'ALL' ? 'Reset filter' : 'Tambah transaksi'}
            onAction={() => {
              if (search || activeCount || type !== 'ALL') {
                setSearchInput('');
                setFilters(EMPTY);
                setType('ALL');
              } else router.push('/transaction/form');
            }}
          />
        </Card>
      ) : null}

      {groups.map((g) => (
        <View key={g.date ?? 'all'} style={{ marginTop: spacing.lg }}>
          {g.date ? (
            <View style={styles.dayHead}>
              <Text variant="label" color="textMuted" style={{ flex: 1 }}>
                {formatWithDay(g.date)}
              </Text>
              <Text variant="caption" color="textMuted">
                {formatRupiah(dayNet(g, data), { sign: true })}
              </Text>
            </View>
          ) : null}
          <View style={{ gap: spacing.sm }}>
            {g.items.map((t) => (
              <TxRow key={t.id} t={t} showDate={!g.date} boxed />
            ))}
          </View>
        </View>
      ))}

      {data && data.totalPages > 1 ? (
        <View style={styles.pager}>
          <IconButton icon={ChevronLeft} accessibilityLabel="Halaman sebelumnya" disabled={page <= 1} onPress={() => setPage(page - 1)} />
          <Text variant="label" color="textMuted">
            Halaman {data.page} dari {data.totalPages}
          </Text>
          <IconButton icon={ChevronRight} accessibilityLabel="Halaman berikutnya" disabled={page >= data.totalPages} onPress={() => setPage(page + 1)} />
        </View>
      ) : null}

      <Sheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter & urutkan"
        footer={
          <>
            <Button title="Reset" variant="outline" style={{ flex: 1 }} onPress={() => setDraft(EMPTY)} />
            <Button
              title="Terapkan"
              style={{ flex: 1 }}
              disabled={!!(draft.from && draft.to && draft.from > draft.to)}
              onPress={() => {
                setFilters(draft);
                setPage(1);
                setFilterOpen(false);
              }}
              testID="filter-apply"
            />
          </>
        }
      >
        <Select
          label="Urutkan"
          value={draft.sort}
          onChange={(v) => setDraft({ ...draft, sort: v ?? 'date_desc' })}
          options={(Object.keys(SORT_LABEL) as Sort[]).map((s) => ({ value: s, label: SORT_LABEL[s] }))}
        />
        <Select
          label="Kategori"
          value={draft.categoryId}
          onChange={(v) => setDraft({ ...draft, categoryId: v })}
          allowClear
          clearLabel="Semua kategori"
          placeholder="Semua kategori"
          searchable
          options={[
            ...categoryOptions(categories.data?.items, 'EXPENSE').map((o) => ({ ...o, group: 'Pengeluaran' })),
            ...categoryOptions(categories.data?.items, 'INCOME').map((o) => ({ ...o, group: 'Pemasukan' })),
          ]}
        />
        <Select label="Akun" value={draft.accountId} onChange={(v) => setDraft({ ...draft, accountId: v })} allowClear clearLabel="Semua akun" placeholder="Semua akun" options={accountOptions(accounts.data?.items)} />
        <Select
          label="Status"
          value={draft.status}
          onChange={(v) => setDraft({ ...draft, status: v })}
          allowClear
          clearLabel="Semua status"
          placeholder="Semua status"
          options={[
            { value: 'COMPLETED', label: 'Selesai' },
            { value: 'PENDING', label: 'Tertunda' },
          ]}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <FieldLabel label="Rentang tanggal" />
          {draft.from || draft.to ? (
            <Pressable onPress={() => setDraft({ ...draft, from: null, to: null })} accessibilityRole="button" accessibilityLabel="Hapus rentang tanggal" hitSlop={12}>
              <Text variant="label" color="primary">
                Hapus
              </Text>
            </Pressable>
          ) : null}
        </View>
        {/* Kalender tertutup dulu: panelnya jadi pendek dan pilihan lain tidak terdorong ke bawah. */}
        <Pressable accessibilityRole="button" aria-expanded={datesOpen} onPress={() => setDatesOpen(!datesOpen)} testID="filter-dates">
          <FieldFrame focused={datesOpen}>
            <CalendarRange size={18} color={colors.textFaint} />
            <Text color={draft.from ? 'text' : 'textFaint'} numberOfLines={1} style={{ flex: 1 }}>
              {draft.from ? `${formatDMY(draft.from)} – ${draft.to ? formatDMY(draft.to) : '…'}` : 'Semua tanggal'}
            </Text>
            {datesOpen ? <ChevronUp size={18} color={colors.textMuted} /> : <ChevronDown size={18} color={colors.textMuted} />}
          </FieldFrame>
        </Pressable>
        {datesOpen ? (
          <View style={{ marginTop: spacing.md }}>
            <DateRangeCalendar from={draft.from} to={draft.to} onChange={(from, to) => setDraft({ ...draft, from, to })} />
          </View>
        ) : null}
      </Sheet>
      <IoSheet visible={ioOpen} onClose={() => setIoOpen(false)} exportQuery={exportQuery} filtered={exportQuery !== ''} />
    </Screen>
  );
}

/** Pemasukan − pengeluaran dalam satu hari (transfer & penyesuaian tidak dihitung). */
function dayNet({ date, items }: { date: string | null; items: { type: string; amount: number }[] }, data?: TransactionList) {
  const day = data?.days?.find((d) => d.date === date);
  if (day) return day.income - day.expense;
  return items.reduce((s, t) => s + (t.type === 'INCOME' ? t.amount : t.type === 'EXPENSE' ? -t.amount : 0), 0);
}

function SummaryCell({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: spacing.xs }}>
      <Text variant="tiny" color="textMuted">
        {label}
      </Text>
      <Text variant="label" weight="600" style={{ color }} numberOfLines={1} fitChars={11}>
        {formatRupiah(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  summary: { flexDirection: 'row', marginTop: spacing.md, paddingVertical: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  dayHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginBottom: spacing.sm, paddingHorizontal: spacing.sm },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.lg, marginTop: spacing.xl },
});
