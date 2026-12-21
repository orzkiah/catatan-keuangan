import { router } from 'expo-router';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CreditCard, HandCoins, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { cycleEnd } from '@shared/periods';
import { todayJakarta } from '@shared/dates';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, ProgressBar, Screen, Segmented, Text } from '@/components';
import { useDebts } from '@/features/data';
import { DebtForm } from '@/features/debts/forms';
import { providerLabel } from '@/features/debts/providers';
import { shortDate } from '@/features/savings/GoalCard';
import { DEBT_STATUS_LABEL, type Debt, type DebtKind } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

type Filter = 'ALL' | DebtKind | 'DONE';

export default function DebtsScreen() {
  const { data, error, loading, refreshing, refetch } = useDebts();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [formOpen, setFormOpen] = useState(false);

  const items = (data?.items ?? []).filter((d) =>
    filter === 'DONE' ? d.status === 'PAID' : d.status !== 'PAID' && (filter === 'ALL' || d.kind === filter),
  );

  return (
    <Screen
      title="Utang & Piutang"
      back
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={<Button title="Catat" icon={Plus} size="sm" onPress={() => setFormOpen(true)} testID="debt-add" />}
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}

      {data ? (
        <View style={{ gap: spacing.lg }}>
          <View style={[{ gap: spacing.md }, isDesktop ? { flexDirection: 'row' } : { flexDirection: 'row', flexWrap: 'wrap' }]}>
            <Summary icon={ArrowUpRight} tone={colors.expense} label="Sisa utang saya" value={formatRupiah(data.summary.payableRemaining)} />
            <Summary icon={ArrowDownLeft} tone={colors.income} label="Piutang belum kembali" value={formatRupiah(data.summary.receivableRemaining)} />
            {data.summary.overdueCount > 0 ? (
              <Summary icon={AlertTriangle} tone={colors.warning} label="Terlambat" value={`${data.summary.overdueCount} catatan`} />
            ) : null}
          </View>

          <InstallmentSummary items={data.items} />

          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ALL', label: 'Berjalan' },
              { value: 'PAYABLE', label: 'Utang' },
              { value: 'RECEIVABLE', label: 'Piutang' },
              { value: 'DONE', label: 'Lunas' },
            ]}
          />

          {items.length === 0 ? (
            <Card>
              <EmptyState
                icon={HandCoins}
                title={data.items.length === 0 ? 'Belum ada catatan utang/piutang' : 'Tidak ada data di tab ini'}
                message={
                  data.items.length === 0
                    ? 'Catat pinjaman yang Anda terima atau berikan, lengkap dengan jadwal cicilan dan jatuh tempo.'
                    : 'Pilih tab lain untuk melihat catatan lainnya.'
                }
                actionLabel={data.items.length === 0 ? 'Catat sekarang' : undefined}
                onAction={data.items.length === 0 ? () => setFormOpen(true) : undefined}
              />
            </Card>
          ) : (
            <View style={[{ gap: spacing.md }, isDesktop && { flexDirection: 'row', flexWrap: 'wrap' }]}>
              {items.map((d) => (
                <DebtCard key={d.id} d={d} style={isDesktop ? { flexBasis: '48%', flexGrow: 1 } : undefined} />
              ))}
            </View>
          )}
        </View>
      ) : null}

      <DebtForm
        visible={formOpen}
        onClose={() => setFormOpen(false)}
        initialKind={filter === 'RECEIVABLE' ? 'RECEIVABLE' : 'PAYABLE'}
        onCreated={(id) => router.push({ pathname: '/debt/[id]', params: { id } })}
      />
    </Screen>
  );
}

/** Ringkasan cicilan & paylater: tagihan periode ini, sisa, dan total bunga yang dibayar. */
function InstallmentSummary({ items }: { items: Debt[] }) {
  const { colors } = useTheme();
  const active = items.filter((d) => d.kind === 'PAYABLE' && d.isInstallment && d.status !== 'PAID');
  if (!active.length) return null;
  const end = cycleEnd(todayJakarta());
  const dueNow = active.reduce((s, d) => s + (d.nextPayment && d.nextPayment.dueDate <= end ? d.nextPayment.amount : 0), 0);
  const remaining = active.reduce((s, d) => s + d.remaining, 0);
  const interest = active.reduce((s, d) => s + (d.interest ?? 0), 0);
  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
          <CreditCard size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text weight="600">Cicilan & paylater</Text>
          <Text variant="caption" color="textMuted">
            {active.length} cicilan berjalan
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        {[
          ['Tagihan s.d. ' + shortDate(end), dueNow],
          ['Sisa semua', remaining],
          ['Total bunga', interest],
        ].map(([label, v]) => (
          <View key={label as string} style={{ flex: 1, gap: 2 }}>
            <Text variant="tiny" color="textMuted" numberOfLines={1}>
              {label}
            </Text>
            <Text weight="600" numberOfLines={1} fitChars={12}>
              {formatRupiah(v as number)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function Summary({ icon: Icon, tone, label, value }: { icon: typeof Plus; tone: string; label: string; value: string }) {
  return (
    <Card style={{ flex: 1, minWidth: 150, gap: spacing.sm }}>
      <View style={[styles.icon, { backgroundColor: tone + '1F' }]}>
        <Icon size={18} color={tone} />
      </View>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text weight="800" variant="subheading" numberOfLines={1} fitChars={14}>
        {value}
      </Text>
    </Card>
  );
}

function DebtCard({ d, style }: { d: Debt; style?: object }) {
  const { colors } = useTheme();
  const payable = d.kind === 'PAYABLE';
  const tone = d.status === 'PAID' ? colors.income : d.status === 'OVERDUE' ? colors.expense : payable ? colors.expense : colors.income;
  const Icon = payable ? ArrowUpRight : ArrowDownLeft;
  const detail = d.status === 'PAID'
    ? 'Lunas'
    : d.nextPayment
      ? `Cicilan berikutnya ${formatRupiah(d.nextPayment.amount)} · ${shortDate(d.nextPayment.dueDate)}`
      : d.dueDate
        ? `Jatuh tempo ${shortDate(d.dueDate)}`
        : 'Tanpa jatuh tempo';
  return (
    <Card onPress={() => router.push({ pathname: '/debt/[id]', params: { id: d.id } })} style={[{ gap: spacing.sm }, style]} accessibilityLabel={`${payable ? 'Utang ke' : 'Piutang dari'} ${d.counterparty}, sisa ${formatRupiah(d.remaining)}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={[styles.icon, { backgroundColor: (payable ? colors.expense : colors.income) + '1F' }]}>
          <Icon size={18} color={payable ? colors.expense : colors.income} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="700" numberOfLines={1}>
            {d.counterparty}
          </Text>
          <Text variant="caption" color="textMuted">
            {providerLabel(d.provider ?? null) ?? (payable ? 'Utang' : 'Piutang')}
            {d.isInstallment ? ` · ${d.installmentsPaid}/${d.installmentCount} cicilan` : ''}
          </Text>
        </View>
        <Badge label={DEBT_STATUS_LABEL[d.status]} tone={d.status === 'PAID' ? 'income' : d.status === 'OVERDUE' ? 'expense' : 'primary'} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <Text variant="tiny" color="textFaint">
            Sisa
          </Text>
          <Text weight="800" numberOfLines={1}>
            {formatRupiah(d.remaining)}
          </Text>
        </View>
        <Text variant="caption" color="textMuted">
          dari {formatRupiah(d.total ?? d.principal)}
        </Text>
      </View>
      <ProgressBar value={d.percentage} color={tone} accessibilityLabel={`Pelunasan ${d.counterparty}`} />
      <Text variant="tiny" color={d.status === 'OVERDUE' ? 'expense' : 'textFaint'}>
        {d.status === 'OVERDUE' && d.overdueCount > 0 ? `${d.overdueCount} cicilan terlambat · ` : ''}
        {detail}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
