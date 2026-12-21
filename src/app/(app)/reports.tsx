import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Landmark,
  LineChart,
  PieChart,
  PiggyBank,
  Printer,
  Shapes,
  Table2,
  Waves,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { todayJakarta } from '@shared/dates';
import { periodRange, type Period } from '@shared/periods';
import { Button, Card, ErrorState, Loading, Screen, Select, Text, useToast } from '@/components';
import { accountOptions, categoryOptions, useAccounts, useCategories } from '@/features/data';
import { ReportTypeChip, ReportView } from '@/features/reports/ReportView';
import { reportHtml } from '@/features/reports/html';
import { PeriodPicker } from '@/features/shared/PeriodPicker';
import { errorMessage, useApi, useAuth, useFetchRaw } from '@/lib/auth';
import { downloadFromApi, exportPdf, printHtml } from '@/lib/files';
import { qs, useQuery } from '@/lib/query';
import type { Report, ReportType } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

type Icon = LucideIcon;
const TYPES: {
  value: ReportType;
  label: string;
  icon: Icon;
  category: boolean;
  account: boolean;
}[] = [
  {
    value: 'summary',
    label: 'Bulanan & tahunan',
    icon: CalendarDays,
    category: false,
    account: true,
  },
  {
    value: 'income',
    label: 'Pemasukan',
    icon: ArrowDownLeft,
    category: true,
    account: true,
  },
  {
    value: 'expense',
    label: 'Pengeluaran',
    icon: ArrowUpRight,
    category: true,
    account: true,
  },
  {
    value: 'cashflow',
    label: 'Arus kas',
    icon: Waves,
    category: true,
    account: true,
  },
  {
    value: 'balance',
    label: 'Saldo',
    icon: LineChart,
    category: false,
    account: true,
  },
  {
    value: 'category',
    label: 'Per kategori',
    icon: Shapes,
    category: true,
    account: true,
  },
  {
    value: 'budget',
    label: 'Anggaran',
    icon: PieChart,
    category: false,
    account: false,
  },
  {
    value: 'savings',
    label: 'Tabungan',
    icon: PiggyBank,
    category: false,
    account: false,
  },
  {
    value: 'debts',
    label: 'Utang & piutang',
    icon: HandCoins,
    category: false,
    account: false,
  },
  {
    value: 'account',
    label: 'Per akun',
    icon: Landmark,
    category: false,
    account: true,
  },
];

export default function ReportsScreen() {
  const api = useApi();
  const fetchRaw = useFetchRaw();
  const { user } = useAuth();
  const toast = useToast();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const [type, setType] = useState<ReportType>('summary');
  const [picked, setPeriod] = useState<Period>(() => periodRange('month', todayJakarta()));
  // Preset dihitung ulang tiap tampil: ikut tanggal gajian terbaru dan pergantian hari.
  const period = picked.preset === 'custom' ? picked : periodRange(picked.preset, todayJakarta());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const accounts = useAccounts(true);
  const categories = useCategories();

  const meta = TYPES.find((t) => t.value === type)!;
  const params = {
    from: period.from,
    to: period.to,
    accountId: meta.account ? accountId : null,
    categoryId: meta.category ? categoryId : null,
  };
  const q = qs(params);
  const { data, error, loading, refreshing, refetch } = useQuery(`reports/${type}${q}`, () => api<{ report: Report }>(`/reports/${type}${q}`));
  const report = data?.report;

  const filterLabel = [
    params.accountId ? `Akun: ${accounts.data?.items.find((a) => a.id === params.accountId)?.name ?? '-'}` : null,
    params.categoryId ? `Kategori: ${categories.data?.items.find((c) => c.id === params.categoryId)?.name ?? '-'}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      if (done) toast(done, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };
  const fileBase = `${type}-${period.from}_${period.to}`;
  const btnStyle = isDesktop ? undefined : styles.actionBtn;
  const chips = TYPES.map((t) => <ReportTypeChip key={t.value} label={t.label} icon={t.icon} active={t.value === type} onPress={() => setType(t.value)} />);
  const catOpts = [...categoryOptions(categories.data?.items, 'EXPENSE'), ...categoryOptions(categories.data?.items, 'INCOME')];

  return (
    <Screen title="Laporan" back bottomInset={false} refreshing={refreshing} onRefresh={refetch}>
      <View style={styles.body}>
        {isDesktop ? (
          <View style={[styles.types, { flexWrap: 'wrap' }]} accessibilityRole="tablist">
            {chips}
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={[styles.types, { paddingHorizontal: spacing.lg }]} accessibilityRole="tablist">
            {chips}
          </ScrollView>
        )}

        <Card style={[styles.filterCard, isDesktop && { padding: spacing.xl }]}>
          <View style={styles.filters}>
            <View style={styles.filter}>
              <PeriodPicker value={period} onChange={setPeriod} variant="field" />
            </View>
            {meta.account ? (
              <View style={styles.filter}>
                <Select
                  label="Akun"
                  value={accountId}
                  options={accountOptions(
                    accounts.data?.items.map((a) => ({
                      ...a,
                      isArchived: false,
                    })),
                  )}
                  onChange={setAccountId}
                  placeholder="Semua akun"
                  allowClear
                  clearLabel="Semua akun"
                />
              </View>
            ) : null}
            {meta.category ? (
              <View style={styles.filter}>
                <Select label="Kategori" value={categoryId} options={catOpts} onChange={setCategoryId} placeholder="Semua kategori" allowClear clearLabel="Semua kategori" searchable />
              </View>
            ) : null}
          </View>
          <View style={[styles.actionsRow, { borderTopColor: colors.border }]}>
            <Text variant="label" color="textMuted" style={styles.actionsLabel}>
              Unduh & cetak
            </Text>
            <View style={[styles.actions, !isDesktop && styles.actionsFill]}>
              <Button
                title="Excel"
                icon={FileSpreadsheet}
                variant="secondary"
                size="sm"
                style={btnStyle}
                loading={busy === 'xlsx'}
                disabled={!report || !!busy}
                onPress={() => run('xlsx', () => downloadFromApi(fetchRaw, `/reports/${type}/export${qs({ ...params, format: 'xlsx' })}`, `${fileBase}.xlsx`), 'File Excel dibuat.')}
              />
              <Button
                title="CSV"
                icon={Table2}
                variant="secondary"
                size="sm"
                style={btnStyle}
                loading={busy === 'csv'}
                disabled={!report || !!busy}
                onPress={() => run('csv', () => downloadFromApi(fetchRaw, `/reports/${type}/export${qs({ ...params, format: 'csv' })}`, `${fileBase}.csv`), 'File CSV dibuat.')}
              />
              <Button
                title="PDF"
                icon={FileText}
                variant="secondary"
                size="sm"
                style={btnStyle}
                loading={busy === 'pdf'}
                disabled={!report || !!busy}
                onPress={() => run('pdf', () => exportPdf(reportHtml(report!, filterLabel, user?.name), `${fileBase}.pdf`))}
              />
              <Button
                title="Cetak"
                icon={Printer}
                variant="secondary"
                size="sm"
                style={btnStyle}
                loading={busy === 'print'}
                disabled={!report || !!busy}
                onPress={() => run('print', () => printHtml(reportHtml(report!, filterLabel, user?.name)))}
              />
            </View>
          </View>
        </Card>

        {report ? (
          <View style={styles.reportHead}>
            <View style={[styles.reportIcon, { backgroundColor: colors.primarySoft }]}>
              <BarChart3 size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="heading">{report.title}</Text>
              <Text variant="caption" color="textMuted">
                {report.period.label}
                {report.previousPeriod ? ` · dibandingkan dengan ${report.previousPeriod.label}` : ''}
                {filterLabel ? ` · ${filterLabel}` : ''}
              </Text>
            </View>
          </View>
        ) : null}

        {loading && !report ? <Loading label="Menyusun laporan..." /> : null}
        {error && !report ? <ErrorState message={error.message} onRetry={refetch} /> : null}
        {error && report ? <Text color="expense">{error.message}</Text> : null}
        {report ? <ReportView r={report} /> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  bleed: { marginHorizontal: -spacing.lg },
  types: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 2 },
  filterCard: { gap: spacing.lg },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.lg,
    alignItems: 'flex-start',
  },
  filter: { flexGrow: 1, flexBasis: 240 },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.lg,
  },
  actionsLabel: { flexShrink: 0 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // HP/tablet: tombol mengisi lebar kartu dan berbagi ruang rata, tidak keluar dari kartu
  actionsFill: { flexGrow: 1, flexShrink: 1, flexBasis: 260 },
  actionBtn: { flexGrow: 1, flexBasis: 70 },
  reportHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  reportIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
