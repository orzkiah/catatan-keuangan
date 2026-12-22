import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { addMonths, endOfMonth, formatMonthYear, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Button, Card, ErrorState, IconButton, Loading, MoneyField, Screen, SectionHeader, Select, Text, useToast } from '@/components';
import { categoryOptions, refreshFinance, useCategories } from '@/features/data';
import { errorMessage, fieldErrors, useApi } from '@/lib/auth';
import { useQuery } from '@/lib/query';
import type { BudgetStatus } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type Line = { key: number; categoryId: string | null; limit: number | null };

export default function BudgetFormScreen() {
  const params = useLocalSearchParams<{ month?: string }>();
  const month = params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : todayJakarta().slice(0, 7);
  const api = useApi();
  const { data, error, loading, refetch } = useQuery(`budgets/${month}`, () => api<BudgetStatus>(`/budgets/${month}`));

  // Form dipasang setelah data ada, sehingga nilai awal langsung terisi tanpa efek.
  if (data) return <BudgetForm month={month} initial={data} />;
  return (
    <Screen title="Anggaran" subtitle={formatMonthYear(`${month}-01`)} back maxWidth={720} bottomInset={false}>
      {loading ? <Loading /> : null}
      {error ? <ErrorState message={error.message} onRetry={refetch} /> : null}
    </Screen>
  );
}

function BudgetForm({ month, initial }: { month: string; initial: BudgetStatus }) {
  const api = useApi();
  const toast = useToast();
  const { colors } = useTheme();
  const b = initial.budget;
  const [total, setTotal] = useState<number | null>(b?.limit ?? null);
  const [max, setMax] = useState<number | null>(b?.maxSpending ?? null);
  const [saving, setSaving] = useState<number | null>(b?.savingTarget ?? null);
  const [lines, setLines] = useState<Line[]>(() => (b?.categories ?? []).map((c, i) => ({ key: i, categoryId: c.category.id, limit: c.limit })));
  const [nextKey, setNextKey] = useState(1000);
  const [errors, setErrors] = useState<Record<string, string | null | undefined>>({});
  const [busy, setBusy] = useState(false);

  const categories = useCategories({ type: 'EXPENSE' });
  // Pemakaian bulan lalu sebagai acuan saat menentukan batas
  const prevFrom = addMonths(`${month}-01`, -1);
  const prev = useCategories({ type: 'EXPENSE', from: prevFrom, to: endOfMonth(prevFrom) });
  const prevTotal = (prev.data?.items ?? []).reduce((s, c) => s + c.total, 0);

  const allocated = lines.reduce((s, l) => s + (l.limit ?? 0), 0);
  const overAllocated = total !== null && allocated > total;

  const save = async () => {
    const e: Record<string, string | null> = {
      total: total ? null : 'Anggaran total wajib diisi.',
      max: max !== null && total !== null && max < total ? 'Tidak boleh lebih kecil dari anggaran total.' : null,
      lines: lines.some((l) => !l.categoryId || !l.limit) ? 'Lengkapi kategori dan batas, atau hapus baris yang kosong.' : overAllocated ? 'Jumlah batas kategori melebihi anggaran total.' : null,
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    try {
      await api(`/budgets/${month}`, {
        method: 'PUT',
        body: { totalLimit: total, maxSpending: max || null, savingTarget: saving || null, categories: lines.map((l) => ({ categoryId: l.categoryId, limit: l.limit })) },
      });
      refreshFinance();
      toast('Anggaran tersimpan');
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/budget', params: { month } });
    } catch (err) {
      const f = fieldErrors(err);
      setErrors({ total: f.totalLimit, max: f.maxSpending, saving: f.savingTarget, lines: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const used = new Set(lines.map((l) => l.categoryId));

  return (
    <Screen
      title={b ? 'Ubah anggaran' : 'Buat anggaran'}
      subtitle={formatMonthYear(`${month}-01`)}
      back
      maxWidth={720}
      bottomInset={false}
      footer={<Button title="Simpan" loading={busy} onPress={save} testID="budget-save" />}
    >
      <Card style={{ paddingBottom: 0 }}>
        <MoneyField label="Anggaran total bulan ini" required value={total} onChange={setTotal} error={errors.total} hint={prevTotal ? `Pengeluaran bulan lalu: ${formatRupiah(prevTotal)}` : undefined} testID="budget-total" />
        <MoneyField
          label="Pengeluaran maksimal"
          value={max}
          onChange={setMax}
          error={errors.max}
          hint="Opsional. Anda diberi tahu bila batas ini terlewati."
        />
        <MoneyField label="Target tabungan" value={saving} onChange={setSaving} error={errors.saving} hint="Opsional. Pemasukan dikurangi pengeluaran bulan ini." />
      </Card>

      <SectionHeader title="Batas per kategori" />
      <Card style={{ gap: spacing.sm }}>
        {lines.length === 0 ? (
          <Text color="textMuted" style={{ marginBottom: spacing.sm }}>
            Opsional. Tambahkan kategori yang ingin dibatasi.
          </Text>
        ) : null}
        {lines.map((l) => {
          const last = prev.data?.items.find((c) => c.id === l.categoryId)?.total;
          return (
            <View key={l.key} style={[styles.line, { borderColor: colors.border }]}>
              <View style={{ width: '100%' }}>
                <Select
                  label="Kategori"
                  searchable
                  value={l.categoryId}
                  onChange={(v) => setLines(lines.map((x) => (x.key === l.key ? { ...x, categoryId: v } : x)))}
                  options={categoryOptions(categories.data?.items, 'EXPENSE').filter((o) => o.value === l.categoryId || !used.has(o.value))}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <MoneyField
                  label="Batas"
                  value={l.limit}
                  onChange={(v) => setLines(lines.map((x) => (x.key === l.key ? { ...x, limit: v } : x)))}
                  hint={last !== undefined ? `Bulan lalu ${formatRupiah(last)}` : undefined}
                />
              </View>
              <View style={{ marginTop: 26 }}>
                <IconButton icon={Trash2} accessibilityLabel="Hapus baris" variant="plain" color={colors.textMuted} onPress={() => setLines(lines.filter((x) => x.key !== l.key))} />
              </View>
            </View>
          );
        })}
        <Button
          title="Tambah kategori"
          icon={Plus}
          variant="secondary"
          onPress={() => {
            setLines([...lines, { key: nextKey, categoryId: null, limit: null }]);
            setNextKey(nextKey + 1);
          }}
          testID="budget-add-line"
        />
        <View style={styles.alloc}>
          <Text variant="caption" color="textMuted">
            Sudah dibagi
          </Text>
          <Text variant="label" style={{ color: overAllocated ? colors.expense : colors.text }}>
            {formatRupiah(allocated)} {total ? `dari ${formatRupiah(total)}` : ''}
          </Text>
        </View>
        {errors.lines ? (
          <Text variant="caption" color="expense">
            {errors.lines}
          </Text>
        ) : null}
      </Card>

      <Text variant="caption" color="textMuted" align="center" style={{ marginTop: spacing.lg }}>
        Anda diberi tahu saat pemakaian mencapai 50%, 75%, 90%, dan 100%.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, alignItems: 'flex-start', paddingBottom: spacing.sm, marginBottom: spacing.sm, borderBottomWidth: 1 },
  alloc: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
});
