import { router } from 'expo-router';
import { ArrowLeftRight, ChevronRight, Plus, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, HideAmountsButton, Loading, Screen, SectionHeader, Text } from '@/components';
import { AccountForm } from '@/features/accounts/AccountForm';
import { useAccounts } from '@/features/data';
import { accountIcon, brandForAccount } from '@/features/accounts/brands';
import { ACCOUNT_TYPE_LABEL, type Account } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function AccountsScreen() {
  const { isDesktop } = useBreakpoint();
  const { data, error, loading, refreshing, refetch } = useAccounts(true);
  const [formOpen, setFormOpen] = useState(false);
  const active = data?.items.filter((a) => !a.isArchived) ?? [];
  const archived = data?.items.filter((a) => a.isArchived) ?? [];

  return (
    <Screen
      title="Akun & Dompet"
      subtitle={data ? `${active.length} akun aktif` : undefined}
      refreshing={refreshing}
      onRefresh={refetch}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <HideAmountsButton />
          <Button title="Akun" icon={Plus} size="sm" onPress={() => setFormOpen(true)} testID="account-add" />
        </View>
      }
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
      {data ? (
        <>
          <Card tone="primary" style={styles.total}>
            <View>
              <Text variant="label" style={{ color: 'rgba(255,255,255,0.85)' }}>
                Total saldo semua akun
              </Text>
              <Text variant="title" style={{ color: '#fff' }} numberOfLines={1} fitChars={15}>
                {formatRupiah(data.totalBalance)}
              </Text>
            </View>
            <Button title="Transfer" icon={ArrowLeftRight} variant="secondary" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => router.push({ pathname: '/transaction/form', params: { type: 'TRANSFER' } })} />
          </Card>

          {active.length === 0 ? (
            <Card>
              <EmptyState icon={Wallet} title="Belum ada akun" message="Tambahkan rekening bank, e-wallet, atau uang tunai." actionLabel="Tambah akun" onAction={() => setFormOpen(true)} />
            </Card>
          ) : (
            <View style={[styles.grid, isDesktop && { flexDirection: 'row', flexWrap: 'wrap' }]}>
              {active.map((a) => (
                <AccountCard key={a.id} a={a} isDesktop={isDesktop} />
              ))}
            </View>
          )}

          {archived.length ? (
            <>
              <SectionHeader title="Diarsipkan" />
              <View style={[styles.grid, isDesktop && { flexDirection: 'row', flexWrap: 'wrap' }]}>
                {archived.map((a) => (
                  <AccountCard key={a.id} a={a} isDesktop={isDesktop} />
                ))}
              </View>
            </>
          ) : null}
          <Text variant="caption" color="textFaint" align="center" style={{ marginTop: spacing.xl }}>
            Ketuk akun untuk melihat riwayat mutasi dan melakukan rekonsiliasi saldo.
          </Text>
        </>
      ) : null}
      <AccountForm visible={formOpen} onClose={() => setFormOpen(false)} />
    </Screen>
  );
}

function AccountCard({ a, isDesktop }: { a: Account; isDesktop: boolean }) {
  const { colors } = useTheme();
  const ic = { Icon: accountIcon(a) };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${a.name}, saldo ${formatRupiah(a.balance)}`}
      onPress={() => router.push({ pathname: '/account/[id]', params: { id: a.id } })}
      style={({ pressed, hovered }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: a.isArchived ? 0.6 : pressed ? 0.85 : 1,
          flexBasis: isDesktop ? '48%' : undefined,
          boxShadow: hovered ? '0px 6px 20px rgba(27,37,89,0.10)' : undefined,
        },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: brandForAccount(a) ? 'transparent' : a.color + '1F' }]}>
        <ic.Icon size={22} color={a.color} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="700" numberOfLines={1}>
          {a.name}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Text variant="caption" color="textMuted">
            {ACCOUNT_TYPE_LABEL[a.type]}
          </Text>
          {a.isArchived ? <Badge label="Arsip" /> : null}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text weight="800" style={{ color: a.balance < 0 ? colors.expense : colors.text }}>
          {formatRupiah(a.balance)}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  total: { gap: spacing.md, borderRadius: radius.xl, padding: spacing.xl, marginBottom: spacing.lg },
  grid: { gap: spacing.md },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, flexGrow: 1 },
  icon: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
