import { router, useLocalSearchParams } from 'expo-router';
import { Archive, ArchiveRestore, ArrowDownToLine, ArrowUpFromLine, CalendarClock, Gauge, Pencil, Target, Trash2, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, Loading, ProgressBar, Screen, SectionHeader, Text, useConfirm, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { goalHint, shortDate } from '@/features/savings/GoalCard';
import { EntrySheet, GoalForm } from '@/features/savings/forms';
import { errorMessage, useApi } from '@/lib/auth';
import { iconByName } from '@/lib/icons';
import { useQuery } from '@/lib/query';
import type { SavingsEntry, SavingsGoal } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function GoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const { data, error, loading, refreshing, refetch } = useQuery(`savings/${id}`, () =>
    api<{ goal: SavingsGoal; savingsAccountBalance: number; entries: SavingsEntry[] }>(`/savings/${id}`),
  );
  const [editOpen, setEditOpen] = useState(false);
  const [entryKind, setEntryKind] = useState<'DEPOSIT' | 'WITHDRAW' | null>(null);

  const g = data?.goal;

  const toggleArchive = async () => {
    if (!g) return;
    try {
      await api(`/savings/${g.id}`, { method: 'PUT', body: { archived: g.status !== 'ARCHIVED' } });
      refreshFinance();
      toast(g.status === 'ARCHIVED' ? 'Target diaktifkan kembali' : 'Target diarsipkan');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const remove = async () => {
    if (!g) return;
    const ok = await confirm({
      title: `Hapus target ${g.name}?`,
      message: `Riwayat setoran target ini dihapus. Saldo ${formatRupiah(g.collected)} tetap berada di akun ${g.savingsAccount.name}, dan transfernya tetap tercatat di riwayat transaksi.`,
      confirmLabel: 'Hapus',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/savings/${g.id}`, { method: 'DELETE' });
      refreshFinance();
      toast('Target dihapus');
      router.back();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const undo = async (e: SavingsEntry) => {
    const ok = await confirm({
      title: e.kind === 'DEPOSIT' ? 'Batalkan setoran?' : 'Batalkan penarikan?',
      message: `Transfer ${formatRupiah(e.amount)} tanggal ${shortDate(e.date)} akan dihapus dan saldo akun dikembalikan.`,
      confirmLabel: 'Batalkan',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/savings/${id}/entries/${e.id}`, { method: 'DELETE' });
      refreshFinance();
      toast('Dibatalkan');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const archived = g?.status === 'ARCHIVED';
  const tone = g?.status === 'ACHIEVED' ? colors.income : (g?.color ?? colors.saving);
  const ic = { Icon: iconByName(g?.icon) };

  return (
    <Screen
      title={g?.name ?? 'Target Tabungan'}
      back
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={g ? <IconButton icon={Pencil} accessibilityLabel="Ubah target" onPress={() => setEditOpen(true)} /> : undefined}
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}

      {g && data ? (
        <View style={{ gap: spacing.lg }}>
          <View style={[{ gap: spacing.lg }, isDesktop && { flexDirection: 'row' }]}>
            <Card style={[styles.hero, isDesktop && { flex: 1.3 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View style={[styles.icon, { backgroundColor: g.color + '1F' }]}>
                  <ic.Icon size={22} color={g.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="caption" color="textMuted">
                    Terkumpul
                  </Text>
                  <Text variant="title" numberOfLines={1} fitChars={13}>
                    {formatRupiah(g.collected)}
                  </Text>
                </View>
                <Badge
                  label={g.status === 'ACHIEVED' ? 'Tercapai' : archived ? 'Diarsipkan' : g.onTrack === false ? 'Tertinggal' : 'Berjalan'}
                  tone={g.status === 'ACHIEVED' ? 'income' : archived ? 'neutral' : g.onTrack === false ? 'expense' : 'primary'}
                />
              </View>
              <ProgressBar value={g.percentage} color={tone} height={10} accessibilityLabel="Progres target" />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="caption" color="textMuted">
                  {g.percentage.toLocaleString('id-ID')}% dari {formatRupiah(g.targetAmount)}
                </Text>
                <Text variant="caption" weight="700">
                  {g.remaining > 0 ? `Kurang ${formatRupiah(g.remaining)}` : 'Lunas'}
                </Text>
              </View>
              <Text variant="tiny" color="textFaint">
                {goalHint(g)}
              </Text>
              {!archived ? (
                <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm }}>
                  <Button title="Setor" icon={ArrowDownToLine} style={{ flex: 1 }} onPress={() => setEntryKind('DEPOSIT')} testID="goal-deposit" />
                  <Button
                    title="Tarik"
                    icon={ArrowUpFromLine}
                    variant="secondary"
                    style={{ flex: 1 }}
                    disabled={g.collected <= 0}
                    onPress={() => setEntryKind('WITHDRAW')}
                    testID="goal-withdraw"
                  />
                </View>
              ) : null}
            </Card>

            <View style={[{ gap: spacing.md }, isDesktop && { flex: 1 }]}>
              <Info icon={CalendarClock} tone={colors.transfer} label="Tenggat" value={g.deadline ? shortDate(g.deadline) : 'Tidak diatur'} sub={g.daysLeft !== null ? (g.daysLeft >= 0 ? `${g.daysLeft} hari lagi` : `Lewat ${-g.daysLeft} hari`) : undefined} />
              <Info
                icon={Gauge}
                tone={colors.saving}
                label="Rata-rata setoran (3 bulan)"
                value={`${formatRupiah(g.monthlyAverage)} / bulan`}
                sub={g.remaining === 0 ? 'Target sudah tercapai' : g.estimatedDate ? `Perkiraan tercapai ${shortDate(g.estimatedDate)} (${g.monthsToGo} bulan)` : 'Belum bisa diperkirakan: belum ada setoran 3 bulan terakhir'}
              />
              {g.requiredPerMonth !== null ? (
                <Info
                  icon={Target}
                  tone={g.onTrack === false ? colors.expense : colors.income}
                  label="Agar tepat waktu"
                  value={`${formatRupiah(g.requiredPerMonth)} / bulan`}
                  sub={g.onTrack === false ? 'Setoran saat ini belum cukup untuk mengejar tenggat' : 'Sesuai jalur'}
                />
              ) : null}
              <Info
                icon={Wallet}
                tone={colors.primary}
                label="Akun tabungan"
                value={g.savingsAccount.name}
                sub={`Saldo akun ${formatRupiah(data.savingsAccountBalance)}`}
                onPress={() => router.push({ pathname: '/account/[id]', params: { id: g.savingsAccount.id } })}
              />
            </View>
          </View>

          <SectionHeader title="Riwayat Setoran & Penarikan" />
          {data.entries.length === 0 ? (
            <Card>
              <EmptyState icon={ArrowDownToLine} title="Belum ada setoran" message="Tekan Setor untuk memindahkan dana ke tabungan ini." />
            </Card>
          ) : (
            <Card padded={false}>
              {data.entries.map((e, i) => {
                const dep = e.kind === 'DEPOSIT';
                return (
                  <View key={e.id} style={[styles.entry, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
                    <View style={[styles.entryIcon, { backgroundColor: (dep ? colors.income : colors.warning) + '1F' }]}>
                      {dep ? <ArrowDownToLine size={18} color={colors.income} /> : <ArrowUpFromLine size={18} color={colors.warning} />}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text weight="600">{dep ? 'Setor' : 'Tarik'}</Text>
                      <Text variant="caption" color="textMuted" numberOfLines={1}>
                        {shortDate(e.date)} · {dep ? 'dari' : 'ke'} {e.account}
                        {e.note ? ` · ${e.note}` : ''}
                      </Text>
                    </View>
                    <Text weight="700" style={{ color: dep ? colors.income : colors.warning }}>
                      {dep ? '+' : '−'}
                      {formatRupiah(e.amount)}
                    </Text>
                    <IconButton icon={Trash2} variant="plain" size={36} accessibilityLabel={`Batalkan ${dep ? 'setoran' : 'penarikan'} ${formatRupiah(e.amount)}`} onPress={() => undo(e)} />
                  </View>
                );
              })}
            </Card>
          )}

          <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.md }}>
            <Button title={archived ? 'Aktifkan' : 'Arsipkan'} icon={archived ? ArchiveRestore : Archive} variant="secondary" style={{ flex: 1 }} onPress={toggleArchive} />
            <Button title="Hapus" icon={Trash2} variant="outline" style={{ flex: 1 }} onPress={remove} testID="goal-delete" />
          </View>

          <GoalForm visible={editOpen} onClose={() => setEditOpen(false)} goal={g} />
          {entryKind ? <EntrySheet visible onClose={() => setEntryKind(null)} goal={g} kind={entryKind} /> : null}
        </View>
      ) : null}
    </Screen>
  );
}

function Info({
  icon: Icon,
  tone,
  label,
  value,
  sub,
  onPress,
}: {
  icon: typeof Target;
  tone: string;
  label: string;
  value: string;
  sub?: string;
  onPress?: () => void;
}) {
  return (
    <Card onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={[styles.entryIcon, { backgroundColor: tone + '1F' }]}>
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
  icon: { width: 48, height: 48, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  entryIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
