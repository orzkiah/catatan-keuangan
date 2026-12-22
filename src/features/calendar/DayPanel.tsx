// Detail tanggal terpilih: total, jadwal (dengan status bayar), dan daftar transaksi.
import { router } from 'expo-router';
import { CalendarClock, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { Button, Card, IconTile, InfoList, SectionHeader, Text, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { TxRow } from '@/features/transactions/TxRow';
import { errorMessage, useApi } from '@/lib/auth';
import { SCHEDULE_STATUS_LABEL, type CalendarDay, type CalendarSchedule, type Transaction } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { useScheduleColor } from './views';

/**
 * Layar kalender dibekukan begitu layar lain dibuka, sehingga drawer harus ditutup dulu
 * lalu navigasi dijalankan setelah animasi tutup selesai.
 */
export function leaveThen(onLeave: (() => void) | undefined, go: () => void) {
  if (!onLeave) return go();
  onLeave();
  setTimeout(go, 320);
}

export function DayPanel({
  day,
  schedules,
  transactions,
  onLeave,
}: {
  day?: CalendarDay;
  schedules: CalendarSchedule[];
  transactions: Transaction[];
  /** Dipanggil sebelum pindah layar, mis. untuk menutup drawer di HP. */
  onLeave?: () => void;
}) {
  return (
    <View style={{ gap: spacing.lg }}>
      {day ? (
        <InfoList
          items={[
            day.income > 0 && { label: 'Pemasukan', value: formatRupiah(day.income), tone: 'income' },
            day.expense > 0 && { label: 'Pengeluaran', value: formatRupiah(day.expense), tone: 'expense' },
            day.transfer > 0 && { label: 'Transfer', value: formatRupiah(day.transfer) },
            { label: 'Saldo akhir hari', value: formatRupiah(day.closingBalance) },
          ]}
        />
      ) : null}

      {schedules.length ? (
        <View>
          <SectionHeader tight title="Jadwal" />
          <Card padded={false}>
            {schedules.map((s, i) => (
              <ScheduleRow key={s.id} s={s} first={i === 0} onLeave={onLeave} />
            ))}
          </Card>
        </View>
      ) : null}

      <View>
        <SectionHeader tight title="Transaksi" />
        {transactions.length ? (
          <View style={{ gap: spacing.sm }}>
            {transactions.map((t) => (
              <TxRow key={t.id} t={t} showDate={false} boxed onPress={() => leaveThen(onLeave, () => router.push({ pathname: '/transaction/[id]', params: { id: t.id } }))} />
            ))}
          </View>
        ) : (
          <Text variant="caption" color="textMuted">
            Belum ada transaksi pada tanggal ini.
          </Text>
        )}
      </View>
    </View>
  );
}

function ScheduleRow({ s, first, onLeave }: { s: CalendarSchedule; first: boolean; onLeave?: () => void }) {
  const api = useApi();
  const toast = useToast();
  const { colors } = useTheme();
  const color = useScheduleColor()(s);
  const [busy, setBusy] = useState(false);
  const canPay = s.source === 'RECURRING' && s.mode === 'REMINDER' && s.status !== 'PAID';

  const pay = async () => {
    setBusy(true);
    try {
      await api(`/recurring/${s.recurringId}/pay`, { method: 'POST', body: { date: s.date } });
      refreshFinance();
      toast(`${s.title} ditandai dibayar`, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const open = () =>
    leaveThen(onLeave, () => {
      if (s.transactionId) router.push({ pathname: '/transaction/[id]', params: { id: s.transactionId } });
      else if (s.recurringId) router.push({ pathname: '/recurring/[id]', params: { id: s.recurringId } });
      else if (s.debtId) router.push({ pathname: '/debt/[id]', params: { id: s.debtId } });
      else if (s.goalId) router.push({ pathname: '/goal/[id]', params: { id: s.goalId } });
    });

  const status =
    s.source === 'GOAL' && s.status !== 'PAID'
      ? s.status === 'OVERDUE'
        ? 'Lewat tenggat'
        : 'Tenggat'
      : s.mode === 'AUTO' && s.status === 'PAID'
        ? 'Tercatat otomatis'
        : SCHEDULE_STATUS_LABEL[s.status];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Buka ${s.title}, ${status}`}
      onPress={open}
      style={({ pressed }) => [styles.schedule, !first && { borderTopWidth: 1, borderColor: colors.border }, pressed && { opacity: 0.6 }]}
    >
      <IconTile icon={CalendarClock} color={color} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="600" numberOfLines={1}>
          {s.title}
        </Text>
        <Text variant="tiny" weight="400" color="textMuted" numberOfLines={1}>
          {s.amount !== null ? `${formatRupiah(s.amount)} · ` : ''}
          <Text variant="tiny" color={s.status === 'PAID' ? 'income' : s.status === 'OVERDUE' ? 'expense' : s.status === 'DUE_TODAY' ? 'warning' : 'textMuted'}>
            {status}
          </Text>
        </Text>
      </View>
      {canPay ? <Button title="Bayar" size="sm" variant="secondary" loading={busy} onPress={pay} accessibilityLabel={`Tandai ${s.title} dibayar`} /> : <ChevronRight size={18} color={colors.textFaint} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  schedule: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
});
