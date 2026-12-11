// Detail transaksi berulang / tagihan: jadwal belum dibayar, riwayat, ubah, hapus.
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarClock, CheckCircle2, Pencil, Trash2, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatDMY, formatWithDay, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, Loading, Screen, SectionHeader, Text, useConfirm, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { frequencyText, RecurringForm } from '@/features/recurring/RecurringForm';
import { TxRow } from '@/features/transactions/TxRow';
import { errorMessage, useApi } from '@/lib/auth';
import { useQuery } from '@/lib/query';
import { RECURRING_KIND_LABEL, type Recurring, type Transaction } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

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
          <Card style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap' }}>
              <View style={{ gap: 2 }}>
                <Text variant="caption" color="textMuted">
                  {RECURRING_KIND_LABEL[r.kind]} · {frequencyText(r)}
                </Text>
                <Text variant="title" style={{ color }}>
                  {formatRupiah(r.amount)}
                </Text>
              </View>
              <Badge label={!r.isActive ? 'Nonaktif' : r.mode === 'AUTO' ? 'Dicatat otomatis' : 'Tagihan (tandai bayar)'} tone={r.isActive ? 'primary' : 'neutral'} />
            </View>
            <View style={[styles.grid, isDesktop && { flexDirection: 'row' }]}>
              <Info label="Akun" value={r.type === 'TRANSFER' ? `${r.account.name} → ${r.toAccount?.name ?? ''}` : r.account.name} />
              <Info label="Kategori" value={r.category ? [r.category.name, r.subcategory?.name].filter(Boolean).join(' › ') : 'Transfer'} />
              <Info label="Periode" value={`${formatDMY(r.startDate)} – ${r.endDate ? formatDMY(r.endDate) : 'tanpa akhir'}`} />
              <Info label="Berikutnya" value={r.isActive && r.nextDate ? formatDMY(r.nextDate) : '–'} />
            </View>
            {r.note ? (
              <Text variant="caption" color="textMuted">
                {r.note}
              </Text>
            ) : null}
            <Button
              title="Lihat di kalender"
              icon={CalendarClock}
              variant="ghost"
              size="sm"
              style={{ alignSelf: 'flex-start' }}
              onPress={() => router.push({ pathname: '/calendar', params: { date: r.nextDate ?? today } })}
            />
          </Card>

          {r.mode === 'REMINDER' && r.isActive ? (
            <View>
              <SectionHeader title="Belum dibayar" />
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
                  <Text color="textMuted">Tidak ada tagihan yang tertunggak. {r.nextDate ? `Jadwal berikutnya ${formatDMY(r.nextDate)}.` : ''}</Text>
                </Card>
              )}
            </View>
          ) : null}

          <View>
            <SectionHeader title={`Riwayat (${r.paidCount})`} />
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

          <Button title="Hapus jadwal" icon={Trash2} variant="danger" onPress={remove} style={{ alignSelf: isDesktop ? 'flex-start' : 'stretch' }} />
        </View>
      ) : null}
      <RecurringForm visible={editOpen} onClose={() => setEditOpen(false)} item={r} />
    </Screen>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.info, { backgroundColor: colors.surfaceAlt }]}>
      <Text variant="tiny" color="textMuted">
        {label}
      </Text>
      <Text weight="700" numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: spacing.sm, flexWrap: 'wrap' },
  info: { flexGrow: 1, flexBasis: 160, padding: spacing.md, borderRadius: radius.md, gap: 2 },
  unpaid: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
});
