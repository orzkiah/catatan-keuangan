// Daftar transaksi berulang & tagihan.
import { router } from 'expo-router';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CheckCircle2, Plus, Repeat } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatDMY, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, IconCircle, Loading, Screen, Segmented, Text, useToast } from '@/components';
import { refreshFinance, useRecurring } from '@/features/data';
import { frequencyText, RecurringForm } from '@/features/recurring/RecurringForm';
import { errorMessage, useApi } from '@/lib/auth';
import { iconByName, TRANSFER_ICON } from '@/lib/icons';
import { RECURRING_KIND_LABEL, type Recurring } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

type Filter = 'ALL' | 'REMINDER' | 'AUTO' | 'OFF';

export default function RecurringScreen() {
  const { data, error, loading, refreshing, refetch } = useRecurring();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [formOpen, setFormOpen] = useState(false);

  const items = (data?.items ?? []).filter((r) => (filter === 'OFF' ? !r.isActive : r.isActive && (filter === 'ALL' || r.mode === filter)));

  return (
    <Screen
      title="Transaksi Berulang"
      subtitle="Gaji, tagihan, cicilan, langganan"
      back
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={<Button title="Tambah" icon={Plus} size="sm" onPress={() => setFormOpen(true)} testID="rec-add" />}
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
      {data ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Summary icon={ArrowDownLeft} tone={colors.income} label="Pemasukan rutin / bulan" value={formatRupiah(data.summary.monthlyIncome)} />
            <Summary icon={ArrowUpRight} tone={colors.expense} label="Pengeluaran rutin / bulan" value={formatRupiah(data.summary.monthlyExpense)} />
          </View>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <IconCircle icon={data.summary.unpaidCount ? AlertTriangle : CheckCircle2} color={data.summary.unpaidCount ? colors.warning : colors.income} size={40} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text variant="caption" color="textMuted">
                Tagihan belum dibayar
              </Text>
              <Text weight="700" numberOfLines={1}>
                {data.summary.unpaidCount ? `${data.summary.unpaidCount} jadwal` : 'Semua lunas'}
              </Text>
            </View>
            <Badge label={`${data.summary.unpaidCount} tertunda`} tone={data.summary.unpaidCount ? 'warning' : 'income'} />
          </Card>

          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ALL', label: 'Aktif' },
              { value: 'REMINDER', label: 'Tagihan' },
              { value: 'AUTO', label: 'Otomatis' },
              { value: 'OFF', label: 'Nonaktif' },
            ]}
          />

          {items.length === 0 ? (
            <Card>
              <EmptyState
                icon={Repeat}
                title={data.items.length ? 'Tidak ada jadwal di tab ini' : 'Belum ada transaksi berulang'}
                message={data.items.length ? 'Pilih tab lain.' : 'Catat gaji, tagihan listrik/air/internet, sewa, atau langganan agar tercatat & diingatkan tepat waktu.'}
                actionLabel={data.items.length ? undefined : 'Buat jadwal'}
                onAction={data.items.length ? undefined : () => setFormOpen(true)}
              />
            </Card>
          ) : (
            <View style={[{ gap: spacing.md }, isDesktop && { flexDirection: 'row', flexWrap: 'wrap' }]}>
              {items.map((r) => (
                <RecurringCard key={r.id} r={r} style={isDesktop ? { flexBasis: '48%', flexGrow: 1 } : undefined} />
              ))}
            </View>
          )}
        </View>
      ) : null}
      <RecurringForm
        visible={formOpen}
        onClose={() => setFormOpen(false)}
        initialMode={filter === 'REMINDER' ? 'REMINDER' : 'AUTO'}
        onSaved={(id) => router.push({ pathname: '/recurring/[id]', params: { id } })}
      />
    </Screen>
  );
}

function Summary({ icon: Icon, tone, label, value }: { icon: typeof Plus; tone: string; label: string; value: string }) {
  return (
    <Card style={{ flex: 1, minWidth: 0, gap: spacing.sm }}>
      <IconCircle icon={Icon} color={tone} size={40} />
      <Text variant="caption" color="textMuted" numberOfLines={2}>
        {label}
      </Text>
      <Text weight="800" variant="subheading" numberOfLines={1} fitChars={14}>
        {value}
      </Text>
    </Card>
  );
}

function RecurringCard({ r, style }: { r: Recurring; style?: object }) {
  const api = useApi();
  const toast = useToast();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const today = todayJakarta();
  const color = r.type === 'INCOME' ? colors.income : r.type === 'TRANSFER' ? colors.transfer : colors.expense;
  const v = { Icon: r.type === 'TRANSFER' ? TRANSFER_ICON : iconByName(r.category?.icon) };
  const firstUnpaid = r.unpaidDates[0];
  const late = firstUnpaid && firstUnpaid < today;

  const pay = async () => {
    setBusy(true);
    try {
      await api(`/recurring/${r.id}/pay`, { method: 'POST', body: { date: firstUnpaid } });
      refreshFinance();
      toast(`${r.name} ditandai dibayar`, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card onPress={() => router.push({ pathname: '/recurring/[id]', params: { id: r.id } })} style={[{ gap: spacing.sm }, style]} accessibilityLabel={`${r.name}, ${formatRupiah(r.amount)}, ${frequencyText(r)}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={[styles.icon, { backgroundColor: (r.category?.color ?? color) + '1F' }]}>
          <v.Icon size={18} color={r.category?.color ?? color} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="700" numberOfLines={1}>
            {r.name}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={2}>
            {RECURRING_KIND_LABEL[r.kind]} · {frequencyText(r)} · {r.mode === 'AUTO' ? 'otomatis' : 'tandai bayar'}
          </Text>
        </View>
        <Text weight="800" style={{ color }} numberOfLines={1}>
          {formatRupiah(r.amount)}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' }}>
        {!r.isActive ? (
          <Badge label="Nonaktif" />
        ) : firstUnpaid ? (
          <Badge label={late ? `Terlambat sejak ${formatDMY(firstUnpaid)}` : `Jatuh tempo ${firstUnpaid === today ? 'hari ini' : formatDMY(firstUnpaid)}`} tone={late ? 'expense' : 'warning'} />
        ) : r.nextDate ? (
          <Text variant="caption" color="textMuted">
            Berikutnya {formatDMY(r.nextDate)}
          </Text>
        ) : (
          <Badge label="Berakhir" />
        )}
        {r.isActive && firstUnpaid ? <Button title="Bayar" icon={CheckCircle2} size="sm" loading={busy} onPress={pay} accessibilityLabel={`Bayar ${r.name} jadwal ${formatDMY(firstUnpaid)}`} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
