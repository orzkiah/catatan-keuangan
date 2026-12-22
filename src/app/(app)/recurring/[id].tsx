// Detail transaksi berulang / tagihan: jadwal belum dibayar, riwayat, ubah, hapus.
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarClock, CheckCircle2, Pencil, Trash2, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatDMY, formatWithDay, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, InfoList, Loading, Screen, SectionHeader, Text, useConfirm, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { frequencyText, RecurringForm } from '@/features/recurring/RecurringForm';
import { shortDate } from '@/features/savings/GoalCard';
import { TxRow } from '@/features/transactions/TxRow';
import { errorMessage, useApi } from '@/lib/auth';
import { useQuery } from '@/lib/query';
import { RECURRING_KIND_LABEL, type Recurring, type Transaction } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export default function RecurringDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const { data, error, loading, refreshing, refetch } = useQuery(`recurring/${id}`, () => api<{ recurring: Recurring; history: Transaction[] }>(`/recurring/${id}`));
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const r = data?.recurring;
  const today = todayJakarta();

  const pay = async (date: string) => {
    setBusy(date);
    try {
      await api(`/recurring/${id}/pay`, { method: 'POST', body: { date } });
      refreshFinance();
      toast('Ditandai dibayar — transaksi dicatat', 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const unpay = async (t: Transaction) => {
    if (!t.occurrenceDate) return;
    const ok = await confirm({
      title: 'Batalkan pembayaran?',
      message: `Transaksi ${formatRupiah(t.amount)} untuk jadwal ${formatDMY(t.occurrenceDate)} dihapus dan jadwal kembali berstatus belum dibayar.`,
      confirmLabel: 'Batalkan',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/recurring/${id}/pay/${t.occurrenceDate}`, { method: 'DELETE' });
      refreshFinance();
      toast('Pembayaran dibatalkan');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const remove = async () => {
    if (!r) return;
    const ok = await confirm({
      title: `Hapus jadwal "${r.name}"?`,
      message: 'Jadwal berhenti dan tidak muncul lagi di kalender. Transaksi yang sudah tercatat tetap ada di riwayat dan saldo tidak berubah.',
      confirmLabel: 'Hapus',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/recurring/${r.id}`, { method: 'DELETE' });
      refreshFinance();
      toast('Jadwal dihapus');
      if (router.canGoBack()) router.back();
      else router.replace('/recurring');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const color = r?.type === 'INCOME' ? colors.income : r?.type === 'TRANSFER' ? colors.transfer : colors.expense;

  return (
    <Screen
      title={r?.name ?? 'Transaksi berulang'}
      back
      maxWidth={880}
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={r ? <IconButton icon={Pencil} variant="surface" accessibilityLabel="Ubah jadwal" onPress={() => setEditOpen(true)} testID="rec-edit" /> : undefined}
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
      {r && data ? (
        <View style={{ gap: spacing.lg }}>
          <Card style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
              <Text variant="caption" color="textMuted" numberOfLines={1} style={{ flexShrink: 1 }}>
                {RECURRING_KIND_LABEL[r.kind]} · {frequencyText(r)}
              </Text>
              <Badge label={!r.isActive ? 'Nonaktif' : r.mode === 'AUTO' ? 'Dicatat otomatis' : 'Bayar manual'} tone={r.isActive ? 'primary' : 'neutral'} />
            </View>
            <Text variant="title" style={{ color }}>
              {formatRupiah(r.amount)}
            </Text>
          </Card>

          <InfoList
            items={[
              { label: 'Berikutnya', value: r.isActive && r.nextDate ? shortDate(r.nextDate) : '–' },
              { label: r.type === 'TRANSFER' ? 'Dari akun' : 'Akun', value: r.account.name },
              r.toAccount && { label: 'Ke akun', value: r.toAccount.name },
              r.category && { label: 'Kategori', value: r.category.name, sub: r.subcategory?.name },
              { label: 'Mulai', value: shortDate(r.startDate) },
              { label: 'Berakhir', value: r.endDate ? shortDate(r.endDate) : 'Tanpa akhir' },
              r.note && { label: 'Catatan', value: r.note },
            ]}
          />

          <Button title="Lihat di kalender" icon={CalendarClock} variant="outline" onPress={() => router.push({ pathname: '/calendar', params: { date: r.nextDate ?? today } })} />

          {r.mode === 'REMINDER' && r.isActive ? (
            <View>
              <SectionHeader tight title="Belum dibayar" />
              {r.unpaidDates.length ? (
                <Card padded={false} style={{ padding: spacing.xs }}>
                  {r.unpaidDates.map((d) => (
                    <View key={d} style={styles.unpaid}>
                      <View style={{ flex: 1 }}>
                        <Text weight="700">{formatWithDay(d)}</Text>
                        <Text variant="caption" style={{ color: d < today ? colors.expense : colors.warning }}>
                          {d < today ? 'Terlambat' : 'Jatuh tempo hari ini'}
                        </Text>
                      </View>
                      <Button title="Bayar" icon={CheckCircle2} size="sm" loading={busy === d} onPress={() => pay(d)} testID={`rec-pay-${d}`} />
                    </View>
                  ))}
                </Card>
              ) : (
                <Card>
                  <Text color="textMuted">Tidak ada tagihan yang tertunggak.</Text>
                </Card>
              )}
            </View>
          ) : null}

          <View>
            <SectionHeader tight title={`Riwayat (${r.paidCount})`} />
            {data.history.length ? (
              <Card padded={false} style={{ padding: spacing.xs }}>
                {data.history.map((t) => (
                  <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <TxRow t={t} />
                    </View>
                    {r.mode === 'REMINDER' && t.occurrenceDate ? (
                      <IconButton icon={Undo2} variant="plain" color={colors.textFaint} accessibilityLabel={`Batalkan pembayaran ${formatDMY(t.occurrenceDate)}`} onPress={() => unpay(t)} />
                    ) : null}
                  </View>
                ))}
              </Card>
            ) : (
              <Card>
                <EmptyState icon={CalendarClock} title="Belum ada transaksi tercatat" message={r.mode === 'AUTO' ? 'Transaksi dibuat otomatis saat jadwal tiba.' : 'Transaksi dicatat saat Anda menandai tagihan dibayar.'} />
              </Card>
            )}
          </View>

          <Button title="Hapus jadwal" icon={Trash2} variant="dangerSoft" onPress={remove} style={{ alignSelf: isDesktop ? 'flex-start' : 'stretch' }} />
        </View>
      ) : null}
      <RecurringForm visible={editOpen} onClose={() => setEditOpen(false)} item={r} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  unpaid: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
});
