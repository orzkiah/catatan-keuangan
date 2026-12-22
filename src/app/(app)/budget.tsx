import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, ChevronRight, Copy, Pencil, Target, Trash2, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { addMonths, formatMonthYear, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, IconTile, InfoList, Loading, ProgressBar, Screen, SectionHeader, Text, useConfirm, useToast } from '@/components';
import { budgetColor, budgetLabel } from '@/features/budgets/colors';
import { refreshFinance } from '@/features/data';
import { RingStatCard } from '@/features/shared/RingStatCard';
import { ApiError } from '@/lib/api';
import { errorMessage, useApi } from '@/lib/auth';
import { iconByName } from '@/lib/icons';
import { useQuery } from '@/lib/query';
import type { BudgetStatus } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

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
      <IconButton icon={ChevronLeft} variant="surface" accessibilityLabel="Bulan sebelumnya" onPress={onPrev} />
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text variant="subheading">{formatMonthYear(`${month}-01`)}</Text>
        {onToday ? (
          <Pressable accessibilityRole="button" onPress={onToday} hitSlop={8}>
            <Text variant="label" color="primary">
              Kembali ke bulan ini
            </Text>
          </Pressable>
        ) : null}
      </View>
      <IconButton icon={ChevronRight} variant="surface" accessibilityLabel="Bulan berikutnya" onPress={onNext} />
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
        <View style={isDesktop ? { flex: 1.3 } : undefined}>
          <RingStatCard
            label={b.remaining >= 0 ? 'Sisa anggaran' : 'Melebihi anggaran'}
            badge={<Badge dot label={budgetLabel(b.percentage)} tone={b.percentage >= 100 ? 'expense' : b.percentage >= 75 ? 'warning' : 'income'} />}
            amount={formatRupiah(Math.abs(b.remaining))}
            amountColor={b.remaining < 0 ? colors.expense : undefined}
            sub={`dari total ${formatRupiah(b.limit)}`}
            pct={b.percentage}
            ringColor={color}
            ringLabel="Terpakai"
            footLabel="Sudah terpakai"
            footValue={formatRupiah(b.spent)}
          />
        </View>

        <View style={isDesktop && { flex: 1 }}>
          <InfoList
            items={[
              b.daysLeft > 0 && { label: 'Jatah per hari', value: formatRupiah(b.dailyAllowance), sub: `${b.daysLeft} hari lagi` },
              b.maxSpending !== null && {
                label: 'Pengeluaran maksimal',
                value: formatRupiah(b.maxSpending),
                sub: b.maxSpendingExceeded ? 'Sudah terlewati' : `Sisa ${formatRupiah(b.maxSpending - b.spent)}`,
                subTone: b.maxSpendingExceeded ? 'expense' : undefined,
              },
              b.savingTarget !== null && { label: 'Target tabungan', value: formatRupiah(b.savingTarget), sub: `Saat ini ${formatRupiah(Math.max(0, b.saved))}` },
            ]}
          />
        </View>
      </View>

      <View>
        <SectionHeader tight title="Per kategori" />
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
          <View style={[{ gap: spacing.sm }, isDesktop && { flexDirection: 'row', flexWrap: 'wrap' }]}>
            {b.categories.map((c) => {
              const cc = budgetColor(c.percentage, colors);
              return (
                <Card key={c.category.id} style={[{ gap: spacing.sm }, isDesktop && { flexBasis: '48%', flexGrow: 1 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <IconTile icon={iconByName(c.category.icon)} color={c.category.color} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text weight="600" numberOfLines={1}>
                        {c.category.name}
                      </Text>
                      <Text variant="caption" color="textMuted" numberOfLines={1}>
                        {formatRupiah(c.spent)} dari {formatRupiah(c.limit)}
                      </Text>
                    </View>
                    <Text weight="600" style={{ color: c.percentage >= 75 ? cc : colors.text }}>
                      {c.percentage.toLocaleString('id-ID')}%
                    </Text>
                  </View>
                  <ProgressBar value={c.percentage} color={cc} accessibilityLabel={`Pemakaian ${c.category.name}`} />
                  <Text variant="tiny" weight="400" color={c.remaining < 0 ? 'expense' : 'textMuted'}>
                    {c.remaining < 0 ? `Lebih ${formatRupiah(-c.remaining)}` : `Sisa ${formatRupiah(c.remaining)}`}
                  </Text>
                </Card>
              );
            })}
          </View>
        )}
        {b.categories.length > 0 && unallocated > 0 ? (
          <Text variant="caption" color="textMuted" align="center" style={{ marginTop: spacing.md }}>
            {formatRupiah(unallocated)} belum dibagi ke kategori.
          </Text>
        ) : null}
      </View>

      <Button title="Hapus anggaran" icon={Trash2} variant="dangerSoft" onPress={onDelete} testID="budget-delete" />
    </View>
  );
}

const styles = StyleSheet.create({
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg },
});
