import { router, useLocalSearchParams } from 'expo-router';
import { Copy, Pencil, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatWithDay } from '@shared/dates';
import { Badge, Button, Card, Divider, ErrorState, Loading, Screen, Text, useConfirm, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { Attachments } from '@/features/transactions/Attachments';
import { formatTxAmount, useTxVisual } from '@/features/transactions/TxRow';
import { errorMessage, useApi } from '@/lib/auth';
import { useQuery } from '@/lib/query';
import { PAYMENT_METHOD_LABEL, TX_TYPE_LABEL, type Transaction } from '@/lib/types';
import { spacing } from '@/theme/tokens';

export default function TransactionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const { data, error, loading, refetch } = useQuery(`transactions/${id}`, () => api<{ transaction: Transaction }>(`/transactions/${id}`));

  return (
    <Screen title="Detail Transaksi" back maxWidth={640} bottomInset={false}>
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
      {data ? <Detail t={data.transaction} /> : null}
    </Screen>
  );
}

function Detail({ t }: { t: Transaction }) {
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const v = useTxVisual(t);
  const [busy, setBusy] = useState<'dup' | 'del' | null>(null);

  const duplicate = async () => {
    setBusy('dup');
    try {
      const r = await api<{ transaction: Transaction }>(`/transactions/${t.id}/duplicate`, { method: 'POST', body: {} });
      refreshFinance();
      toast('Transaksi diduplikasi dengan tanggal hari ini');
      router.replace({ pathname: '/transaction/[id]', params: { id: r.transaction.id } });
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const ok = await confirm({ title: 'Hapus transaksi?', message: `"${t.name}" akan dihapus dan saldo akun dihitung ulang. Tindakan ini tidak dapat dibatalkan.`, confirmLabel: 'Hapus', destructive: true });
    if (!ok) return;
    setBusy('del');
    try {
      await api(`/transactions/${t.id}`, { method: 'DELETE' });
      refreshFinance();
      toast('Transaksi dihapus');
      if (router.canGoBack()) router.back();
      else router.replace('/transactions');
    } catch (e) {
      toast(errorMessage(e), 'error');
      setBusy(null);
    }
  };

  const rows: [string, string | null | undefined][] = [
    ['Jenis', TX_TYPE_LABEL[t.type]],
    ['Kategori', t.category ? `${t.category.name}${t.subcategory ? ` › ${t.subcategory.name}` : ''}` : null],
    [t.type === 'TRANSFER' ? 'Dari akun' : 'Akun', t.account.name],
    ['Ke akun', t.toAccount?.name],
    ['Tanggal', formatWithDay(t.date)],
    ['Jam', t.time],
    ['Metode pembayaran', t.paymentMethod ? PAYMENT_METHOD_LABEL[t.paymentMethod] : null],
    ['Status', t.status === 'COMPLETED' ? 'Selesai' : 'Tertunda (belum memengaruhi saldo)'],
  ];

  return (
    <View style={{ gap: spacing.lg }}>
      <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl }}>
        <View style={[styles.icon, { backgroundColor: v.iconColor + '1F' }]}>
          <v.Icon size={30} color={v.iconColor} />
        </View>
        <Text variant="subheading" align="center">
          {t.name}
        </Text>
        <Text variant="display" style={{ color: v.color }}>
          {formatTxAmount(t)}
        </Text>
        <Badge label={TX_TYPE_LABEL[t.type]} tone={t.type === 'INCOME' ? 'income' : t.type === 'EXPENSE' ? 'expense' : t.type === 'TRANSFER' ? 'transfer' : 'neutral'} />
      </Card>

      <Card>
        {rows
          .filter(([, val]) => val)
          .map(([label, val], i) => (
            <View key={label}>
              {i ? <Divider /> : null}
              <View style={styles.row}>
                <Text color="textMuted" variant="caption" style={{ width: 140 }}>
                  {label}
                </Text>
                <Text weight="600" style={{ flex: 1, textAlign: 'right' }}>
                  {val}
                </Text>
              </View>
            </View>
          ))}
        {t.tags.length ? (
          <>
            <Divider />
            <View style={[styles.row, { alignItems: 'flex-start' }]}>
              <Text color="textMuted" variant="caption" style={{ width: 140 }}>
                Tag
              </Text>
              <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
                {t.tags.map((tag) => (
                  <Badge key={tag} label={`#${tag}`} tone="primary" />
                ))}
              </View>
            </View>
          </>
        ) : null}
        {t.note ? (
          <>
            <Divider />
            <View style={{ paddingVertical: spacing.md, gap: 4 }}>
              <Text color="textMuted" variant="caption">
                Catatan
              </Text>
              <Text>{t.note}</Text>
            </View>
          </>
        ) : null}
      </Card>

      <Attachments transactionId={t.id} />

      {t.type !== 'ADJUSTMENT' ? (
        <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}>
          <Button title="Edit" icon={Pencil} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/transaction/form', params: { id: t.id } })} testID="tx-edit" />
          <Button title="Duplikasi" icon={Copy} variant="secondary" style={{ flex: 1 }} loading={busy === 'dup'} onPress={duplicate} />
          <Button title="Hapus" icon={Trash2} variant="outline" style={{ flex: 1 }} loading={busy === 'del'} onPress={remove} testID="tx-delete" />
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" color="textMuted" align="center">
            Penyesuaian saldo dibuat dari rekonsiliasi akun dan tidak dapat diedit.
          </Text>
          <Button title="Hapus penyesuaian" icon={Trash2} variant="outline" loading={busy === 'del'} onPress={remove} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md },
});
