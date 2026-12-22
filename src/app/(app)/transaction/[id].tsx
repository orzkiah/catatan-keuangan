import { router, useLocalSearchParams } from 'expo-router';
import { Copy, Pencil, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatWithDay } from '@shared/dates';
import { Badge, Button, Card, Divider, ErrorState, InfoList, Loading, Screen, Text, useConfirm, useToast } from '@/components';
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
    <Screen title="Detail transaksi" back maxWidth={640} bottomInset={false}>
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

  return (
    <View style={{ gap: spacing.lg }}>
      <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl }}>
        <View style={[styles.icon, { backgroundColor: v.iconColor + '1F' }]}>
          <v.Icon size={30} color={v.iconColor} />
        </View>
        <Text variant="subheading" align="center">
          {t.name}
        </Text>
        <Text variant="display" align="center" numberOfLines={1} fitChars={14} style={{ color: v.color }}>
          {formatTxAmount(t)}
        </Text>
        <Badge style={{ alignSelf: 'center' }} label={TX_TYPE_LABEL[t.type]} tone={t.type === 'INCOME' ? 'income' : t.type === 'EXPENSE' ? 'expense' : t.type === 'TRANSFER' ? 'transfer' : 'neutral'} />
      </Card>

      <InfoList
        items={[
          t.category && { label: 'Kategori', value: t.category.name, sub: t.subcategory?.name },
          { label: t.type === 'TRANSFER' ? 'Dari akun' : 'Akun', value: t.account.name },
          t.toAccount && { label: 'Ke akun', value: t.toAccount.name },
          // 00:00 = dicatat otomatis oleh jadwal; jamnya tidak diketahui.
          { label: 'Tanggal', value: formatWithDay(t.date), sub: t.time === '00:00' ? undefined : `Pukul ${t.time}` },
          t.paymentMethod && { label: 'Metode bayar', value: PAYMENT_METHOD_LABEL[t.paymentMethod] },
          t.status === 'PENDING' && { label: 'Status', value: 'Tertunda', sub: 'Belum memengaruhi saldo', tone: 'warning' },
          t.tags.length > 0 && {
            label: 'Tag',
            value: (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
                {t.tags.map((tag) => (
                  <Badge key={tag} label={`#${tag}`} tone="primary" />
                ))}
              </View>
            ),
          },
        ]}
      >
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
      </InfoList>

      <Attachments transactionId={t.id} />

      {t.type !== 'ADJUSTMENT' ? (
        <View style={{ gap: spacing.md }}>
          <Button title="Edit transaksi" icon={Pencil} onPress={() => router.push({ pathname: '/transaction/form', params: { id: t.id } })} testID="tx-edit" />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button title="Duplikasi" icon={Copy} variant="outline" style={{ flex: 1 }} loading={busy === 'dup'} onPress={duplicate} />
            <Button title="Hapus" icon={Trash2} variant="dangerSoft" style={{ flex: 1 }} loading={busy === 'del'} onPress={remove} testID="tx-delete" />
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" color="textMuted" align="center">
            Penyesuaian saldo dibuat saat mencocokkan saldo akun dan tidak dapat diedit.
          </Text>
          <Button title="Hapus penyesuaian" icon={Trash2} variant="dangerSoft" loading={busy === 'del'} onPress={remove} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
});
