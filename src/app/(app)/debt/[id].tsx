import { router, useLocalSearchParams } from 'expo-router';
import { CheckCircle2, ChevronRight, Circle, HandCoins, Pencil, Trash2, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, InfoList, Loading, ProgressBar, Screen, SectionHeader, Text, useConfirm, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { DebtForm, PaymentSheet } from '@/features/debts/forms';
import { shortDate } from '@/features/savings/GoalCard';
import { errorMessage, useApi } from '@/lib/auth';
import { useQuery } from '@/lib/query';
import { DEBT_STATUS_LABEL, type Debt, type DebtPayment } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export default function DebtDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const { data, error, loading, refreshing, refetch } = useQuery(`debts/${id}`, () => api<{ debt: Debt; payments: DebtPayment[] }>(`/debts/${id}`));
  const [editOpen, setEditOpen] = useState(false);
  const [payFor, setPayFor] = useState<string | null | false>(false);

  const d = data?.debt;
  const payable = d?.kind === 'PAYABLE';
  const today = todayJakarta();

  const remove = async () => {
    if (!d) return;
    const ok = await confirm({
      title: `Hapus ${payable ? 'utang ke' : 'piutang dari'} ${d.counterparty}?`,
      message: 'Catatan dan jadwal cicilannya dihapus. Transaksi pembayaran yang sudah tercatat tetap ada di riwayat transaksi dan saldo akun tidak berubah.',
      confirmLabel: 'Hapus',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/debts/${d.id}`, { method: 'DELETE' });
      refreshFinance();
      toast('Catatan dihapus');
      router.back();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const undo = async (p: DebtPayment) => {
    const ok = await confirm({
      title: 'Batalkan pembayaran?',
      message: `Transaksi ${formatRupiah(p.amount)} tanggal ${shortDate(p.paidAt ?? p.dueDate)} dihapus dan saldo akun dikembalikan.${d?.isInstallment ? ' Cicilan kembali berstatus belum dibayar.' : ''}`,
      confirmLabel: 'Batalkan',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/debts/${id}/payments/${p.id}`, { method: 'DELETE' });
      refreshFinance();
      toast('Pembayaran dibatalkan');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const tone = d ? (d.status === 'PAID' ? colors.income : d.status === 'OVERDUE' ? colors.expense : colors.primaryText) : colors.primaryText;

  return (
    <Screen
      title={d ? d.counterparty : 'Utang & piutang'}
      subtitle={d ? (payable ? 'Utang saya' : 'Piutang') : undefined}
      back
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={d ? <IconButton icon={Pencil} variant="surface" accessibilityLabel="Ubah data" onPress={() => setEditOpen(true)} /> : undefined}
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}

      {d && data ? (
        <View style={{ gap: spacing.lg }}>
          <View style={[{ gap: spacing.lg }, isDesktop && { flexDirection: 'row' }]}>
            <Card style={[{ gap: spacing.md }, isDesktop && { flex: 1.3 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
                <View style={{ flex: 1 }}>
                  <Text variant="caption" color="textMuted">
                    {payable ? 'Sisa yang harus dibayar' : 'Sisa yang belum diterima'}
                  </Text>
                  <Text variant="title" numberOfLines={1} fitChars={13}>
                    {formatRupiah(d.remaining)}
                  </Text>
                </View>
                <Badge label={DEBT_STATUS_LABEL[d.status]} tone={d.status === 'PAID' ? 'income' : d.status === 'OVERDUE' ? 'expense' : 'primary'} />
              </View>
              <ProgressBar value={d.percentage} color={tone} height={10} accessibilityLabel="Progres pelunasan" />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="caption" color="textMuted">
                  {payable ? 'Dibayar' : 'Diterima'} {formatRupiah(d.paid)}
                </Text>
                <Text variant="caption" color="textMuted">
                  Pokok {formatRupiah(d.principal)}
                </Text>
              </View>
              {d.status !== 'PAID' ? (
                <Button
                  title={payable ? 'Bayar' : 'Terima pembayaran'}
                  icon={HandCoins}
                  style={{ marginTop: spacing.sm }}
                  onPress={() => setPayFor(d.nextPayment?.id ?? null)}
                  testID="debt-pay"
                />
              ) : null}
            </Card>

            <View style={isDesktop && { flex: 1 }}>
              <InfoList
                items={[
                  { label: 'Jatuh tempo', value: d.dueDate ? shortDate(d.dueDate) : 'Tidak diatur', tone: d.status === 'OVERDUE' ? 'expense' : undefined },
                  { label: 'Mulai', value: shortDate(d.startDate) },
                  d.isInstallment && { label: 'Cicilan', value: `${d.installmentsPaid} dari ${d.installmentCount} lunas` },
                  { label: 'Akun pembayaran', value: d.account?.name ?? 'Tidak ada' },
                  d.note && { label: 'Catatan', value: d.note },
                ]}
              />
            </View>
          </View>

          <View>
            <SectionHeader tight title={d.isInstallment ? 'Jadwal cicilan' : 'Riwayat pembayaran'} />
            {data.payments.length === 0 ? (
              <Card>
                <EmptyState icon={HandCoins} title="Belum ada pembayaran" message={payable ? 'Tekan Bayar untuk mencatat pembayaran sebagian atau pelunasan.' : 'Tekan Terima pembayaran saat uang dikembalikan.'} />
              </Card>
            ) : (
              <Card padded={false}>
                {data.payments.map((p, i) => {
                  const paid = p.status === 'PAID';
                  const late = !paid && p.dueDate < today;
                  // Tombol hanya di cicilan yang perlu dibayar sekarang; sisanya tetap bisa dibayar lebih awal dengan mengetuk barisnya.
                  const due = late || p.id === d.nextPayment?.id;
                  return (
                    <Pressable
                      key={p.id}
                      disabled={paid || due}
                      accessibilityRole={paid || due ? undefined : 'button'}
                      accessibilityLabel={paid || due ? undefined : `${payable ? 'Bayar' : 'Terima'} cicilan ${i + 1} lebih awal, ${formatRupiah(p.amount)}`}
                      onPress={() => setPayFor(p.id)}
                      style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: 1, borderColor: colors.border }, pressed && { opacity: 0.6 }]}
                    >
                      {paid ? <CheckCircle2 size={22} color={colors.income} /> : <Circle size={22} color={late ? colors.expense : colors.textFaint} />}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text weight="600">{d.isInstallment ? `Cicilan ${i + 1}` : `Pembayaran ${i + 1}`}</Text>
                        <Text variant="caption" color={late ? 'expense' : 'textMuted'}>
                          {late ? 'Terlambat, ' : ''}
                          {shortDate(paid ? (p.paidAt ?? p.dueDate) : p.dueDate)}
                        </Text>
                      </View>
                      <Text weight="600">{formatRupiah(p.amount)}</Text>
                      {paid ? (
                        <IconButton icon={Undo2} variant="plain" size={36} color={colors.textMuted} accessibilityLabel={`Batalkan pembayaran ${formatRupiah(p.amount)}`} onPress={() => undo(p)} />
                      ) : due ? (
                        <Button title={payable ? 'Bayar' : 'Terima'} size="sm" variant="secondary" onPress={() => setPayFor(p.id)} />
                      ) : (
                        <ChevronRight size={18} color={colors.textFaint} />
                      )}
                    </Pressable>
                  );
                })}
              </Card>
            )}
          </View>

          <Button title="Hapus catatan" icon={Trash2} variant="dangerSoft" onPress={remove} testID="debt-delete" />

          <DebtForm visible={editOpen} onClose={() => setEditOpen(false)} debt={d} />
          {payFor !== false ? <PaymentSheet visible onClose={() => setPayFor(false)} debt={d} payments={data.payments} paymentId={payFor} /> : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
});
