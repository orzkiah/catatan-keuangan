// Panel detail tanggal terpilih: total, jadwal (dengan status bayar), dan daftar transaksi beserta aksinya.
import { router } from 'expo-router';
import { CheckCircle2, Eye, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatWithDay } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Badge, Button, IconButton, Text, useConfirm, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { formatTxAmount, useTxVisual } from '@/features/transactions/TxRow';
import { errorMessage, useApi } from '@/lib/auth';
import { SCHEDULE_STATUS_LABEL, type CalendarDay, type CalendarSchedule, type Transaction } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { useScheduleColor } from './views';

/**
 * Layar kalender dibekukan begitu layar lain dibuka, sehingga drawer harus ditutup dulu
 * lalu navigasi dijalankan setelah animasi tutup selesai.
 */
function leaveThen(onLeave: (() => void) | undefined, go: () => void) {
  if (!onLeave) return go();
  onLeave();
  setTimeout(go, 320);
}

export function DayPanel({
  date,
  day,
  schedules,
  transactions,
  showTransactions = true,
  onLeave,
}: {
  date: string;
  day?: CalendarDay;
  schedules: CalendarSchedule[];
  transactions: Transaction[];
  showTransactions?: boolean;
  /** Dipanggil sebelum pindah layar, mis. untuk menutup drawer di HP. */
  onLeave?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.xs }}>
        <Text variant="subheading">{formatWithDay(date)}</Text>
        <Text variant="caption" color="textMuted">
          {day ? `${day.count} transaksi · saldo akhir hari ${formatRupiah(day.closingBalance)}` : 'Tidak ada data'}
        </Text>
      </View>

      <View style={styles.totals}>
        <Total label="Pemasukan" value={day?.income ?? 0} color={colors.income} />
        <Total label="Pengeluaran" value={day?.expense ?? 0} color={colors.expense} />
        <Total label="Transfer" value={day?.transfer ?? 0} color={colors.transfer} />
      </View>

      <Button title="Tambah transaksi di tanggal ini" icon={Plus} variant="secondary" onPress={() => {
          leaveThen(onLeave, () => router.push({ pathname: '/transaction/form', params: { date } }));
        }}
        testID="cal-add" />

      {schedules.length ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            JADWAL ({schedules.length})
          </Text>
          {schedules.map((s) => (
            <ScheduleRow key={s.id} s={s} onLeave={onLeave} />
          ))}
        </View>
      ) : null}

      {showTransactions ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            TRANSAKSI ({transactions.length})
          </Text>
          {transactions.length ? (
            transactions.map((t) => <PanelTx key={t.id} t={t} onLeave={onLeave} />)
          ) : (
            <Text variant="caption" color="textFaint">
              Belum ada transaksi pada tanggal ini.
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

function Total({ label, value, color }: { label: string; value: number; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.total, { backgroundColor: colors.surfaceAlt }]}>
      <Text variant="tiny" color="textMuted">
        {label}
      </Text>
      <Text weight="800" numberOfLines={1} fitChars={12} style={{ color }}>
        {formatRupiah(value)}
      </Text>
    </View>
  );
}

function ScheduleRow({ s, onLeave }: { s: CalendarSchedule; onLeave?: () => void }) {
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

  return (
    <View style={[styles.sch, { borderColor: colors.border, borderLeftColor: color }]}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text weight="700" numberOfLines={2}>
          {s.title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
          {s.amount !== null ? (
            <Text variant="caption" weight="700" style={{ color }}>
              {formatRupiah(s.amount)}
            </Text>
          ) : null}
          <Badge
            label={s.source === 'GOAL' && s.status !== 'PAID' ? (s.status === 'OVERDUE' ? 'Lewat tenggat' : 'Tenggat') : s.mode === 'AUTO' && s.status === 'PAID' ? 'Tercatat otomatis' : SCHEDULE_STATUS_LABEL[s.status]}
            tone={s.status === 'PAID' ? 'income' : s.status === 'OVERDUE' ? 'expense' : s.status === 'DUE_TODAY' ? 'warning' : 'neutral'}
          />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.xs }}>
        {canPay ? <Button title="Bayar" icon={CheckCircle2} size="sm" loading={busy} onPress={pay} accessibilityLabel={`Tandai ${s.title} dibayar`} /> : null}
        <IconButton icon={Eye} variant="soft" accessibilityLabel={`Buka ${s.title}`} onPress={open} />
      </View>
    </View>
  );
}

function PanelTx({ t, onLeave }: { t: Transaction; onLeave?: () => void }) {
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const v = useTxVisual(t);
  const cat = t.type === 'TRANSFER' ? `${t.account.name} → ${t.toAccount?.name ?? ''}` : [t.category?.name, t.subcategory?.name].filter(Boolean).join(' › ') || 'Penyesuaian saldo';

  const remove = async () => {
    const ok = await confirm({ title: 'Hapus transaksi?', message: `"${t.name}" akan dihapus dan saldo akun dihitung ulang. Tindakan ini tidak dapat dibatalkan.`, confirmLabel: 'Hapus', destructive: true });
    if (!ok) return;
    try {
      await api(`/transactions/${t.id}`, { method: 'DELETE' });
      refreshFinance();
      toast('Transaksi dihapus');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <View style={[styles.tx, { borderColor: colors.border }]} testID={`cal-tx-${t.id}`}>
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
        <View style={[styles.txIcon, { backgroundColor: v.iconColor + '1F' }]}>
          <v.Icon size={18} color={v.iconColor} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text weight="700" numberOfLines={1}>
            {t.name}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {cat}
          </Text>
          <Text variant="tiny" color="textFaint" numberOfLines={1}>
            {t.time} · {t.account.name}
            {t.status === 'PENDING' ? ' · Tertunda' : ''}
          </Text>
          {t.note ? (
            <Text variant="tiny" color="textMuted" numberOfLines={2}>
              “{t.note}”
            </Text>
          ) : null}
        </View>
        <Text weight="800" style={{ color: v.color }} numberOfLines={1}>
          {formatTxAmount(t)}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.xs }}>
        <IconButton icon={Eye} size={34} variant="soft" accessibilityLabel={`Lihat detail ${t.name}`} onPress={() => {
            leaveThen(onLeave, () => router.push({ pathname: '/transaction/[id]', params: { id: t.id } }));
          }}
        />
        {t.type !== 'ADJUSTMENT' ? (
          <IconButton icon={Pencil} size={34} variant="soft" accessibilityLabel={`Edit ${t.name}`} onPress={() => {
              leaveThen(onLeave, () => router.push({ pathname: '/transaction/form', params: { id: t.id } }));
            }}
          />
        ) : null}
        <IconButton icon={Trash2} size={34} variant="soft" color={colors.expense} accessibilityLabel={`Hapus ${t.name}`} onPress={remove} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  totals: { flexDirection: 'row', gap: spacing.sm },
  total: { flex: 1, minWidth: 0, padding: spacing.sm, borderRadius: radius.md, gap: 2 },
  sch: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderLeftWidth: 4, borderRadius: radius.md, padding: spacing.md },
  tx: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  txIcon: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
