import { router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Copy, Pencil, PiggyBank, Plus, Target, Trash2, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { addMonths, formatMonthYear, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, Loading, ProgressBar, Screen, SectionHeader, Text, useConfirm, useToast } from '@/components';
import { DonutChart } from '@/components/Charts';
import { budgetColor, budgetLabel } from '@/features/budgets/colors';
import { refreshFinance } from '@/features/data';
import { ApiError } from '@/lib/api';
import { errorMessage, useApi } from '@/lib/auth';
import { iconByName } from '@/lib/icons';
import { useQuery } from '@/lib/query';
import type { BudgetStatus } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

const isMonth = (m?: string) => !!m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

export default function BudgetScreen() {
  const params = useLocalSearchParams<{ month?: string }>();
  const current = todayJakarta().slice(0, 7);
  const month = isMonth(params.month) ? params.month! : current;
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const { isDesktop } = useBreakpoint();
  const { data, error, loading, refreshing, refetch } = useQuery(`budgets/${month}`, () => api<BudgetStatus>(`/budgets/${month}`));
  const [busy, setBusy] = useState(false);

  const go = (delta: number) => router.setParams({ month: addMonths(`${month}-01`, delta).slice(0, 7) });
  const edit = () => router.push({ pathname: '/budget-form', params: { month } });

  const copyPrev = async () => {
    setBusy(true);
    try {
      await api(`/budgets/${month}/copy-previous`, { method: 'POST', body: {} });
      refreshFinance();
      toast('Anggaran bulan lalu disalin');
    } catch (e) {
      toast(e instanceof ApiError && e.status === 404 ? 'Bulan lalu belum memiliki anggaran.' : errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await confirm({ title: `Hapus anggaran ${formatMonthYear(`${month}-01`)}?`, message: 'Batas total, per kategori, dan target tabungan bulan ini akan dihapus. Transaksi tidak terpengaruh.', confirmLabel: 'Hapus', destructive: true })))
      return;
    try {
      await api(`/budgets/${month}`, { method: 'DELETE' });
      refreshFinance();
      toast('Anggaran dihapus');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Screen
      title="Anggaran"
      back
      maxWidth={960}
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={data?.budget ? <Button title="Ubah" icon={Pencil} size="sm" onPress={edit} testID="budget-edit" /> : undefined}
    >
      <MonthNav month={month} onPrev={() => go(-1)} onNext={() => go(1)} onToday={month !== current ? () => router.setParams({ month: current }) : undefined} />

      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}

      {data && !data.budget ? (
        <Card>
          <EmptyState
            icon={Wallet}
            title={`Belum ada anggaran untuk ${formatMonthYear(`${month}-01`)}`}
            message={`Pengeluaran bulan ini sejauh ini ${formatRupiah(data.expense)}. Atur batas total dan per kategori agar Anda diingatkan saat pemakaian mencapai 50%, 75%, 90%, dan 100%.`}
            actionLabel="Buat anggaran"
            onAction={edit}
          />
          <Button title="Salin dari bulan lalu" icon={Copy} variant="ghost" loading={busy} onPress={copyPrev} />
        </Card>
      ) : null}

      {data?.budget ? <BudgetBody s={data} isDesktop={isDesktop} onDelete={remove} onEdit={edit} /> : null}
    </Screen>
  );
}

function MonthNav({ month, onPrev, onNext, onToday }: { month: string; onPrev: () => void; onNext: () => void; onToday?: () => void }) {
  return (
    <View style={styles.monthNav}>
      <IconButton icon={ChevronLeft} accessibilityLabel="Bulan sebelumnya" onPress={onPrev} />
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text variant="subheading">{formatMonthYear(`${month}-01`)}</Text>
        {onToday ? (
          <Pressable accessibilityRole="button" onPress={onToday} hitSlop={8}>
            <Text variant="caption" color="primary" weight="600">
              Kembali ke bulan ini
            </Text>
          </Pressable>
        ) : null}
      </View>
      <IconButton icon={ChevronRight} accessibilityLabel="Bulan berikutnya" onPress={onNext} />
    </View>
  );
}

function BudgetBody({ s, isDesktop, onDelete, onEdit }: { s: BudgetStatus; isDesktop: boolean; onDelete: () => void; onEdit: () => void }) {
  const { colors } = useTheme();
  const b = s.budget!;
  const color = budgetColor(b.percentage, colors);
  const unallocated = b.limit - b.allocated;

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={[{ gap: spacing.lg }, isDesktop && { flexDirection: 'row' }]}>
        <Card style={[styles.summary, isDesktop && { flex: 1.3 }]}>
          <DonutChart
            size={150}
            data={[
              { label: 'Terpakai', value: Math.min(b.spent, b.limit), color },
              { label: 'Sisa', value: Math.max(0, b.remaining), color: colors.surfaceAlt },
            ]}
            centerLabel="Terpakai"
            centerValue={`${b.percentage.toLocaleString('id-ID')}%`}
          />
          <View style={{ flex: 1, gap: spacing.sm, minWidth: 180 }}>
            <Badge label={budgetLabel(b.percentage)} tone={b.percentage >= 100 ? 'expense' : b.percentage >= 75 ? 'warning' : 'primary'} />
            <View>
              <Text variant="caption" color="textMuted">
                {b.remaining >= 0 ? 'Sisa anggaran' : 'Melebihi anggaran'}
              </Text>
              <Text variant="title" style={{ color: b.remaining >= 0 ? colors.text : colors.expense }} numberOfLines={1} fitChars={13}>
                {formatRupiah(Math.abs(b.remaining))}
              </Text>
            </View>
            <Text variant="caption" color="textMuted">
              {formatRupiah(b.spent)} terpakai dari {formatRupiah(b.limit)}
            </Text>
            <ProgressBar value={b.percentage} color={color} accessibilityLabel="Pemakaian anggaran total" />
          </View>
        </Card>

        <View style={[{ gap: spacing.md }, isDesktop && { flex: 1 }]}>
          <InfoTile
            icon={CalendarDays}
            tone={colors.transfer}
            label={b.daysLeft > 0 ? `Jatah per hari · ${b.daysLeft} hari lagi` : 'Bulan sudah berakhir'}
            value={b.daysLeft > 0 ? formatRupiah(b.dailyAllowance) : '–'}
          />
          <InfoTile
            icon={AlertTriangle}
            tone={b.maxSpendingExceeded ? colors.expense : colors.warning}
            label="Pengeluaran maksimal"
            value={b.maxSpending === null ? 'Tidak diatur' : formatRupiah(b.maxSpending)}
            sub={b.maxSpendingExceeded ? 'Sudah terlewati' : b.maxSpending !== null ? `Sisa ${formatRupiah(b.maxSpending - b.spent)}` : undefined}
            subColor={b.maxSpendingExceeded ? colors.expense : undefined}
          />
          <InfoTile
            icon={PiggyBank}
            tone={colors.saving}
            label="Target tabungan (pemasukan − pengeluaran)"
            value={b.savingTarget === null ? 'Tidak diatur' : `${formatRupiah(Math.max(0, b.saved))} / ${formatRupiah(b.savingTarget)}`}
            extra={b.savingPercentage !== null ? <ProgressBar value={b.savingPercentage} color={colors.saving} height={6} /> : null}
          />
        </View>
      </View>

      <SectionHeader title="Per Kategori" action={<Button title="Atur" icon={Target} variant="ghost" size="sm" onPress={onEdit} />} />
      {b.categories.length === 0 ? (
        <Card>
          <EmptyState
            icon={Target}
            title="Belum ada batas per kategori"
            message="Batasi kategori yang sering membengkak, misalnya Makanan atau Belanja."
            actionLabel="Tambah batas kategori"
            onAction={onEdit}
          />
        </Card>
      ) : (
        <View style={[{ gap: spacing.md }, isDesktop && { flexDirection: 'row', flexWrap: 'wrap' }]}>
          {b.categories.map((c) => {
            const Icon = iconByName(c.category.icon);
            const cc = budgetColor(c.percentage, colors);
            return (
              <Card key={c.category.id} style={[{ gap: spacing.sm }, isDesktop && { flexBasis: '48%', flexGrow: 1 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <View style={[styles.catIcon, { backgroundColor: c.category.color + '1F' }]}>
                    <Icon size={18} color={c.category.color} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text weight="700" numberOfLines={1}>
                      {c.category.name}
                    </Text>
                    <Text variant="caption" color="textMuted">
                      {formatRupiah(c.spent)} / {formatRupiah(c.limit)}
                    </Text>
                  </View>
                  <Text weight="800" style={{ color: cc }}>
                    {c.percentage.toLocaleString('id-ID')}%
                  </Text>
                </View>
                <ProgressBar value={c.percentage} color={cc} accessibilityLabel={`Pemakaian ${c.category.name}`} />
                <Text variant="tiny" color={c.remaining < 0 ? 'expense' : 'textFaint'}>
                  {c.remaining < 0 ? `Lebih ${formatRupiah(-c.remaining)}` : `Sisa ${formatRupiah(c.remaining)}`}
                </Text>
              </Card>
            );
          })}
        </View>
      )}
      {b.categories.length > 0 && unallocated > 0 ? (
        <Text variant="caption" color="textMuted" align="center">
          {formatRupiah(unallocated)} dari anggaran total belum dialokasikan ke kategori.
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.md }}>
        <Button title="Ubah anggaran" icon={Pencil} variant="secondary" style={{ flex: 1 }} onPress={onEdit} />
        <Button title="Hapus" icon={Trash2} variant="outline" style={{ flex: 1 }} onPress={onDelete} testID="budget-delete" />
      </View>
    </View>
  );
}

function InfoTile({
  icon: Icon,
  tone,
  label,
  value,
  sub,
  subColor,
  extra,
}: {
  icon: typeof Plus;
  tone: string;
  label: string;
  value: string;
  sub?: string;
  subColor?: string;
  extra?: React.ReactNode;
}) {
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={[styles.catIcon, { backgroundColor: tone + '1F' }]}>
        <Icon size={18} color={tone} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="caption" color="textMuted">
          {label}
        </Text>
        <Text weight="700" numberOfLines={1} fitChars={26}>
          {value}
        </Text>
        {sub ? (
          <Text variant="tiny" style={subColor ? { color: subColor } : undefined} color="textFaint">
            {sub}
          </Text>
        ) : null}
        {extra ? <View style={{ marginTop: 4 }}>{extra}</View> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg },
  summary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xl, borderRadius: radius.xl, padding: spacing.xl },
  catIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
