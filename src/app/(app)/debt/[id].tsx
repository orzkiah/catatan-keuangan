import { router, useLocalSearchParams } from 'expo-router';
import { CalendarClock, CheckCircle2, Circle, HandCoins, Pencil, Trash2, Undo2, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, Loading, ProgressBar, Screen, SectionHeader, Text, useConfirm, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { DebtForm, PaymentSheet } from '@/features/debts/forms';
import { shortDate } from '@/features/savings/GoalCard';
import { errorMessage, useApi } from '@/lib/auth';
import { useQuery } from '@/lib/query';
import { DEBT_STATUS_LABEL, type Debt, type DebtPayment } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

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

  const tone = d ? (d.status === 'PAID' ? colors.income : d.status === 'OVERDUE' ? colors.expense : colors.primary) : colors.primary;

  return (
    <Screen
      title={d ? d.counterparty : 'Utang & Piutang'}
      subtitle={d ? (payable ? 'Utang saya' : 'Piutang') : undefined}
      back
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={d ? <IconButton icon={Pencil} accessibilityLabel="Ubah data" onPress={() => setEditOpen(true)} /> : undefined}
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}

      {d && data ? (
        <View style={{ gap: spacing.lg }}>
          <View style={[{ gap: spacing.lg }, isDesktop && { flexDirection: 'row' }]}>
            <Card style={[styles.hero, isDesktop && { flex: 1.3 }]}>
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

            <View style={[{ gap: spacing.md }, isDesktop && { flex: 1 }]}>
              <Info icon={CalendarClock} tone={d.status === 'OVERDUE' ? colors.expense : colors.transfer} label="Jatuh tempo" value={d.dueDate ? shortDate(d.dueDate) : 'Tidak diatur'} sub={`Mulai ${shortDate(d.startDate)}${d.isInstallment ? ` · ${d.installmentCount} kali cicilan` : ''}`} />
              <Info icon={Wallet} tone={colors.primary} label="Akun terkait" value={d.account?.name ?? 'Tidak ada'} sub="Dipakai sebagai akun bawaan saat membayar." />
              {d.note ? (
                <Card>
                  <Text variant="caption" color="textMuted">
                    Catatan
                  </Text>
                  <Text>{d.note}</Text>
                </Card>
              ) : null}
            </View>
          </View>

          <SectionHeader title={d.isInstallment ? 'Jadwal Cicilan' : 'Riwayat Pembayaran'} />
          {data.payments.length === 0 ? (
            <Card>
              <EmptyState icon={HandCoins} title="Belum ada pembayaran" message={payable ? 'Tekan Bayar untuk mencatat pembayaran sebagian atau pelunasan.' : 'Tekan Terima pembayaran saat uang dikembalikan.'} />
            </Card>
          ) : (
            <Card padded={false}>
              {data.payments.map((p, i) => {
                const paid = p.status === 'PAID';
                const late = !paid && p.dueDate < today;
                return (
                  <View key={p.id} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
                    {paid ? <CheckCircle2 size={22} color={colors.income} /> : <Circle size={22} color={late ? colors.expense : colors.textFaint} />}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text weight="600">{d.isInstallment ? `Cicilan ${i + 1}` : `Pembayaran ${i + 1}`}</Text>
                      <Text variant="caption" color={late ? 'expense' : 'textMuted'}>
                        {paid ? `Dibayar ${shortDate(p.paidAt ?? p.dueDate)}` : `${late ? 'Terlambat · ' : ''}Jatuh tempo ${shortDate(p.dueDate)}`}
                      </Text>
                    </View>
                    <Text weight="700">{formatRupiah(p.amount)}</Text>
                    {paid ? (
                      <IconButton icon={Undo2} variant="plain" size={36} accessibilityLabel={`Batalkan pembayaran ${formatRupiah(p.amount)}`} onPress={() => undo(p)} />
                    ) : (
                      <Button title={payable ? 'Bayar' : 'Terima'} size="sm" variant="secondary" onPress={() => setPayFor(p.id)} />
                    )}
                  </View>
                );
              })}
            </Card>
          )}

          <Button title="Hapus catatan" icon={Trash2} variant="outline" onPress={remove} style={{ marginTop: spacing.md }} testID="debt-delete" />

          <DebtForm visible={editOpen} onClose={() => setEditOpen(false)} debt={d} />
          {payFor !== false ? <PaymentSheet visible onClose={() => setPayFor(false)} debt={d} payments={data.payments} paymentId={payFor} /> : null}
        </View>
      ) : null}
    </Screen>
  );
}

function Info({ icon: Icon, tone, label, value, sub }: { icon: typeof Wallet; tone: string; label: string; value: string; sub?: string }) {
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={[styles.icon, { backgroundColor: tone + '1F' }]}>
        <Icon size={18} color={tone} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="caption" color="textMuted">
          {label}
        </Text>
        <Text weight="700" numberOfLines={1}>
          {value}
        </Text>
        {sub ? (
          <Text variant="tiny" color="textFaint">
            {sub}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing.md, borderRadius: radius.xl, padding: spacing.xl },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
});
