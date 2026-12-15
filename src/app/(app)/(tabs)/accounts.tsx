import { router } from 'expo-router';
import { ArrowLeftRight, ArrowUpDown, ChevronRight, GripVertical, Plus, TriangleAlert, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { SortableList, type Positions } from '@/components/SortableList';
import { Badge, Button, Card, EmptyState, ErrorState, HideAmountsButton, Loading, Screen, SectionHeader, Text, useToast } from '@/components';
import { AccountForm } from '@/features/accounts/AccountForm';
import { CardSurface } from '@/features/dashboard/HeroCards';
import { CARD_THEMES } from '@/theme/cardThemes';
import { refreshFinance, useAccounts } from '@/features/data';
import { errorMessage, useApi } from '@/lib/auth';
import { accountIcon, brandForAccount } from '@/features/accounts/brands';
import { ACCOUNT_TYPE_LABEL, type Account, type AccountType } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function AccountsScreen() {
  const { isDesktop } = useBreakpoint();
  const { data, error, loading, refreshing, refetch } = useAccounts(true);
  const [formOpen, setFormOpen] = useState(false);
  const active = data?.items.filter((a) => !a.isArchived) ?? [];
  const archived = data?.items.filter((a) => a.isArchived) ?? [];
  const [sorting, setSorting] = useState(false);

  return (
    <Screen
      title="Akun & dompet"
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
          <TotalPanel accounts={active} total={data.totalBalance} onSort={active.length > 1 && !sorting ? () => setSorting(true) : undefined} />

          {sorting ? (
            <SortAccounts accounts={active} archived={archived} onDone={() => setSorting(false)} />
          ) : active.length === 0 ? (
            <Card>
              <EmptyState icon={Wallet} title="Belum ada akun" message="Tambahkan rekening bank, e-wallet, atau uang tunai." actionLabel="Tambah akun" onAction={() => setFormOpen(true)} />
            </Card>
          ) : (
            GROUPS.map((g) => {
              const items = active.filter((a) => g.types.includes(a.type));
              return items.length ? (
                <View key={g.label} style={{ marginBottom: spacing.lg }}>
                  <Text variant="label" color="textMuted" style={{ marginBottom: spacing.sm, paddingHorizontal: 2 }}>
                    {g.label}
                  </Text>
                  <View style={[styles.grid, isDesktop && { flexDirection: 'row', flexWrap: 'wrap' }]}>
                    {items.map((a) => (
                      <AccountCard key={a.id} a={a} isDesktop={isDesktop} />
                    ))}
                  </View>
                </View>
              ) : null;
            })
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

const SORT_ROW = 64;

/** Urutan & warna kelompok di Akun; warna juga dipakai bar komposisi di panel total. */
const GROUPS: { label: string; types: AccountType[]; color: string }[] = [
  { label: 'Bank', types: ['BANK'], color: '#5B74FF' },
  { label: 'Tabungan', types: ['SAVINGS'], color: '#B9A3FF' },
  { label: 'E-wallet & tunai', types: ['EWALLET', 'DIGITAL_WALLET', 'CASH'], color: '#6FD3E8' },
  { label: 'Kartu kredit', types: ['CREDIT_CARD'], color: '#F2B66D' },
];

/** Panel gelap: total saldo + komposisi per kelompok (hanya saldo positif yang dihitung). */
function TotalPanel({ accounts, total, onSort }: { accounts: Account[]; total: number; onSort?: () => void }) {
  const parts = GROUPS.map((g) => ({ ...g, sum: accounts.filter((a) => g.types.includes(a.type) && a.balance > 0).reduce((s, a) => s + a.balance, 0) })).filter((g) => g.sum > 0);
  const all = parts.reduce((s, g) => s + g.sum, 0);
  const pct = (v: number) => Math.round((v / all) * 100);
  // Warna panel mengikuti kartu saldo yang dipilih di Pengaturan.
  const t = CARD_THEMES[useTheme().cardTheme];
  const onDark = t.ink === '#FFFFFF';
  return (
    <View style={styles.panel}>
      <CardSurface t={t} />
      <View style={{ gap: 6 }}>
        <Text variant="label" style={{ color: t.ink2 }}>
          Total saldo semua akun
        </Text>
        <Text variant="title" style={{ color: t.ink, fontSize: 32, lineHeight: 40 }} numberOfLines={1} fitChars={13}>
          {formatRupiah(total)}
        </Text>
      </View>
      {parts.length ? (
        <>
          <View style={styles.bar} accessibilityRole="image" accessibilityLabel={parts.map((g) => `${g.label} ${pct(g.sum)} persen`).join(', ')}>
            {parts.map((g) => (
              <View key={g.label} style={{ flex: g.sum, borderRadius: 3, backgroundColor: g.color }} />
            ))}
          </View>
          <View style={{ gap: spacing.sm }}>
            {parts.map((g) => (
              <View key={g.label} style={styles.legendRow}>
                <View style={[styles.legendDot, { backgroundColor: g.color }]} />
                <Text variant="caption" style={{ color: t.ink2 }}>
                  {g.label}
                </Text>
                <View style={[styles.leader, { borderColor: onDark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.2)' }]} />
                <Text variant="caption" weight="500" style={{ color: t.ink }}>
                  {pct(g.sum)}%
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/transaction/form', params: { type: 'TRANSFER' } })}
          style={({ pressed }) => [styles.panelBtn, { backgroundColor: t.ink, opacity: pressed ? 0.85 : 1 }]}
        >
          <ArrowLeftRight size={16} color={onDark ? '#12141A' : '#fff'} strokeWidth={2} />
          <Text variant="label" weight="600" style={{ color: onDark ? '#12141A' : '#fff' }}>
            Transfer
          </Text>
        </Pressable>
        {onSort ? (
          <Pressable accessibilityRole="button" onPress={onSort} testID="account-sort" style={({ pressed }) => [styles.panelBtn, { backgroundColor: onDark ? (pressed ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.16)') : pressed ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.08)' }]}>
            <ArrowUpDown size={16} color={t.ink} strokeWidth={2} />
            <Text variant="label" weight="500" style={{ color: t.ink }}>
              Atur urutan
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Mode atur urutan: tekan lama lalu geser; Simpan mengirim urutan baru ke server. */
function SortAccounts({ accounts, archived, onDone }: { accounts: Account[]; archived: Account[]; onDone: () => void }) {
  const { colors } = useTheme();
  const api = useApi();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const positions = useSharedValue<Positions>(Object.fromEntries(accounts.map((a, i) => [a.id, i])));
  const byId = new Map(accounts.map((a) => [a.id, a]));

  const save = async () => {
    const pos = positions.get();
    const ids = [...accounts.map((a) => a.id)].sort((x, y) => pos[x]! - pos[y]!);
    setSaving(true);
    try {
      await api('/accounts/order', { method: 'PUT', body: { ids: [...ids, ...archived.map((a) => a.id)] } });
      refreshFinance();
      toast('Urutan akun disimpan');
      onDone();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="caption" color="textMuted">
        Tekan lama sebuah akun, lalu geser ke atas atau ke bawah.
      </Text>
      <SortableList
        ids={accounts.map((a) => a.id)}
        positions={positions}
        rowHeight={SORT_ROW}
        renderRow={(id) => {
          const a = byId.get(id)!;
          const Icon = accountIcon(a);
          return (
            <View style={[styles.sortRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.sortIcon, { backgroundColor: brandForAccount(a) ? 'transparent' : a.color + '1F' }]}>
                <Icon size={18} color={a.color} />
              </View>
              <Text weight="600" numberOfLines={1} style={{ flex: 1 }}>
                {a.name}
              </Text>
              <GripVertical size={20} color={colors.textFaint} />
            </View>
          );
        }}
      />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Button title="Batal" variant="outline" style={{ flex: 1 }} onPress={onDone} />
        <Button title="Simpan urutan" style={{ flex: 1 }} loading={saving} onPress={save} testID="account-sort-save" />
      </View>
    </View>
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
        <Text weight="500" numberOfLines={1}>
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
        <Text weight="600" style={{ color: a.balance < 0 ? colors.expense : colors.text }}>
          {formatRupiah(a.balance)}
        </Text>
        {a.balance < 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <TriangleAlert size={12} color={colors.expense} />
            <Text variant="tiny" color="expense">
              Saldo minus
            </Text>
          </View>
        ) : null}
      </View>
      <ChevronRight size={18} color={colors.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 28, overflow: 'hidden', padding: 22, gap: 18, marginBottom: spacing.xl },
  bar: { flexDirection: 'row', height: 10, gap: 3 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  legendDot: { width: 8, height: 8, borderRadius: 2 },
  leader: { flex: 1, borderBottomWidth: 1.5, borderStyle: 'dotted', borderColor: 'rgba(255,255,255,0.18)', marginTop: 6 },
  panelBtn: { flex: 1, height: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  grid: { gap: spacing.md },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, flexGrow: 1 },
  icon: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  sortRow: { height: SORT_ROW, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  sortIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
