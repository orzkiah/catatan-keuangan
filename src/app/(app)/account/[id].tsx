import { router, useLocalSearchParams } from 'expo-router';
import { Archive, ArchiveRestore, ArrowLeftRight, Pencil, Scale, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatShort, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Button, Card, DateField, Divider, EmptyState, ErrorState, Loading, MoneyField, Screen, SectionHeader, Sheet, Text, useConfirm, useToast } from '@/components';
import { AccountForm } from '@/features/accounts/AccountForm';
import { refreshFinance } from '@/features/data';
import { ApiError } from '@/lib/api';
import { errorMessage, useApi } from '@/lib/auth';
import { accountIcon, brandForAccount } from '@/features/accounts/brands';
import { ADJUSTMENT_ICON, iconByName, TRANSFER_ICON } from '@/lib/icons';
import { useQuery } from '@/lib/query';
import { ACCOUNT_TYPE_LABEL, type Account, type Mutation } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function AccountDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const { data, error, loading, refreshing, refetch } = useQuery(`accounts/${id}/mutations`, () =>
    api<{ account: Account; items: Mutation[] }>(`/accounts/${id}/mutations?limit=200`),
  );
  const [editOpen, setEditOpen] = useState(false);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [actual, setActual] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(todayJakarta());
  const [busy, setBusy] = useState(false);

  const a = data?.account;
  const branded = a ? !!brandForAccount(a) : false;

  const toggleArchive = async () => {
    if (!a) return;
    try {
      await api(`/accounts/${a.id}`, { method: 'PUT', body: { isArchived: !a.isArchived } });
      refreshFinance();
      toast(a.isArchived ? 'Akun diaktifkan kembali' : 'Akun diarsipkan');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const remove = async () => {
    if (!a) return;
    if (!(await confirm({ title: `Hapus akun ${a.name}?`, message: 'Akun yang sudah memiliki transaksi tidak dapat dihapus; arsipkan saja.', confirmLabel: 'Hapus', destructive: true }))) return;
    try {
      await api(`/accounts/${a.id}`, { method: 'DELETE' });
      refreshFinance();
      toast('Akun dihapus');
      router.back();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && !a.isArchived) {
        if (await confirm({ title: 'Akun tidak dapat dihapus', message: `${e.message}`, confirmLabel: 'Arsipkan akun' })) await toggleArchive();
      } else toast(errorMessage(e), 'error');
    }
  };

  const reconcile = async () => {
    if (!a || actual === null || !date) return;
    setBusy(true);
    try {
      const r = await api<{ adjusted: boolean; difference: number }>(`/accounts/${a.id}/reconcile`, { method: 'POST', body: { actualBalance: actual, date } });
      refreshFinance();
      toast(r.adjusted ? `Saldo disesuaikan ${formatRupiah(r.difference, { sign: true })}` : 'Saldo sudah sesuai, tidak ada penyesuaian', r.adjusted ? 'success' : 'info');
      setReconcileOpen(false);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={a?.name ?? 'Akun'} subtitle={a ? ACCOUNT_TYPE_LABEL[a.type] : undefined} back refreshing={refreshing} onRefresh={refetch} maxWidth={760} bottomInset={false}>
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
      {a && data ? (
        <>
          {/* Akun bermerek: kartu netral agar logo asli tampil tanpa latar; akun lain: kartu berwarna akun. */}
          <Card style={[styles.hero, branded ? null : { backgroundColor: a.color }]}>
            {(() => {
              const Icon = accountIcon(a);
              return <Icon size={branded ? 32 : 26} color="#fff" />;
            })()}
            <Text variant="label" style={{ color: branded ? colors.textMuted : 'rgba(255,255,255,0.85)', marginTop: spacing.md }}>
              Saldo saat ini
            </Text>
            <Text variant="display" style={{ color: branded ? colors.text : '#fff' }} numberOfLines={1} fitChars={13}>
              {formatRupiah(a.balance)}
            </Text>
            <Text variant="caption" style={{ color: branded ? colors.textMuted : 'rgba(255,255,255,0.8)' }}>
              Saldo awal {formatRupiah(a.initialBalance)}
              {a.description ? ` · ${a.description}` : ''}
            </Text>
          </Card>

          <View style={styles.actions}>
            <ActionBtn icon={Scale} label="Rekonsiliasi" onPress={() => { setActual(a.balance); setDate(todayJakarta()); setReconcileOpen(true); }} />
            <ActionBtn icon={ArrowLeftRight} label="Transfer" onPress={() => router.push({ pathname: '/transaction/form', params: { type: 'TRANSFER' } })} />
            <ActionBtn icon={Pencil} label="Edit" onPress={() => setEditOpen(true)} />
            <ActionBtn icon={a.isArchived ? ArchiveRestore : Archive} label={a.isArchived ? 'Aktifkan' : 'Arsipkan'} onPress={toggleArchive} />
            <ActionBtn icon={Trash2} label="Hapus" onPress={remove} danger />
          </View>

          <SectionHeader title="Riwayat Mutasi" />
          {data.items.length === 0 ? (
            <Card>
              <EmptyState title="Belum ada mutasi" message="Transaksi yang memakai akun ini akan muncul di sini beserta saldo berjalannya." />
            </Card>
          ) : (
            <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
              {data.items.map((m, i) => {
                const Icon = m.type === 'TRANSFER' ? TRANSFER_ICON : m.type === 'ADJUSTMENT' ? ADJUSTMENT_ICON : iconByName(m.category?.icon);
                const color = m.type === 'TRANSFER' ? colors.transfer : m.type === 'ADJUSTMENT' ? colors.textMuted : (m.category?.color ?? colors.primary);
                return (
                  <View key={m.id}>
                    {i ? <Divider /> : null}
                    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: m.id } })} style={styles.mut}>
                      <View style={[styles.mutIcon, { backgroundColor: color + '1F' }]}>
                        <Icon size={18} color={color} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text weight="600" numberOfLines={1}>
                          {m.name}
                        </Text>
                        <Text variant="caption" color="textMuted" numberOfLines={1}>
                          {formatShort(m.date)} · {m.time}
                          {m.counterpart ? ` · ${m.delta > 0 ? 'dari' : 'ke'} ${m.counterpart}` : ''}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text weight="700" style={{ color: m.delta >= 0 ? colors.income : colors.expense }}>
                          {formatRupiah(m.delta, { sign: true })}
                        </Text>
                        <Text variant="tiny" color="textFaint">
                          Saldo {formatRupiah(m.balanceAfter)}
                        </Text>
                      </View>
                    </Pressable>
                  </View>
                );
              })}
            </Card>
          )}

          <AccountForm visible={editOpen} onClose={() => setEditOpen(false)} account={a} />
          <Sheet
            visible={reconcileOpen}
            onClose={() => setReconcileOpen(false)}
            title="Rekonsiliasi Saldo"
            subtitle="Samakan saldo di aplikasi dengan saldo sebenarnya (mis. dari mutasi bank)."
            footer={<Button title="Sesuaikan saldo" style={{ flex: 1 }} loading={busy} disabled={actual === null || !date} onPress={reconcile} />}
          >
            <MoneyField label="Saldo sebenarnya" value={actual} onChange={setActual} required />
            <DateField label="Per tanggal" value={date} onChange={setDate} max={todayJakarta()} />
            {actual !== null ? (
              <Text variant="caption" color="textMuted">
                Selisih terhadap saldo tercatat hari ini: {formatRupiah(actual - a.balance, { sign: true })}. Selisih dicatat sebagai penyesuaian saldo,
                bukan pemasukan/pengeluaran.
              </Text>
            ) : null}
          </Sheet>
        </>
      ) : null}
    </Screen>
  );
}

function ActionBtn({ icon: Icon, label, onPress, danger }: { icon: typeof Scale; label: string; onPress: () => void; danger?: boolean }) {
  const { colors } = useTheme();
  const c = danger ? colors.expense : colors.primary;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.actionIcon, { backgroundColor: danger ? colors.expenseSoft : colors.primarySoft }]}>
        <Icon size={20} color={c} />
      </View>
      <Text variant="tiny" color={danger ? 'expense' : 'textMuted'} weight="600">
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, padding: spacing.xxl },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.lg },
  action: { alignItems: 'center', gap: 6, flex: 1, minHeight: 48 },
  actionIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  mut: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  mutIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
