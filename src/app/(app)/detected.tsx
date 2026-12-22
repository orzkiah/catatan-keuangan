import { router } from 'expo-router';
import { BellRing, Check, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { brandForPackage, guessCategory } from '@shared/bankNotif';
import { formatRupiah } from '@shared/money';
import { Button, Card, EmptyState, Screen, Text } from '@/components';
import { brandForAccount, BRANDS, BrandLogo } from '@/features/accounts/brands';
import { autoCaptureEnabled, autoCaptureSupported, openAutoCaptureSettings, resolveDetected, ruleFor, ruleKeyOf, useDetected, useDetectedLog, type Detected } from '@/features/autocapture/store';
import { useAccounts, useCategories } from '@/features/data';
import type { Account, Category } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function DetectedScreen() {
  const items = useDetected();
  const log = useDetectedLog();
  const enabled = autoCaptureEnabled();
  const accounts = useAccounts();
  const categories = useCategories();
  const { colors } = useTheme();

  const record = (d: Detected) => {
    const x = draftOf(d, accounts.data?.items ?? [], categories.data?.items ?? []);
    router.push({
      pathname: '/transaction/form',
      params: {
        type: x.type,
        amount: String(d.amount),
        name: x.name,
        date: d.date,
        time: d.time,
        accountId: x.accountId ?? '',
        toAccountId: x.toAccountId ?? '',
        categoryId: x.categoryId ?? '',
        subcategoryId: x.subcategoryId ?? '',
        ruleKey: x.type === 'TRANSFER' ? '' : ruleKeyOf(d),
        detected: d.id,
      },
    });
  };

  return (
    <Screen title="Transaksi terdeteksi" subtitle={items.length ? `${items.length} menunggu dicatat` : undefined} back maxWidth={720} bottomInset={false}>
      {!items.length ? (
        <EmptyState
          icon={BellRing}
          title="Belum ada transaksi terdeteksi"
          message={
            enabled
              ? 'Transaksi dari notifikasi aplikasi bank & e-wallet akan muncul di sini untuk dicatat sekali ketuk.'
              : 'Izinkan Rupialog membaca notifikasi agar transaksi dari aplikasi bank & e-wallet muncul di sini.'
          }
          actionLabel={enabled ? undefined : 'Buka izin notifikasi'}
          onAction={enabled ? undefined : openAutoCaptureSettings}
        />
      ) : null}
      <View style={{ gap: spacing.sm }}>
        {items.map((d) => {
          const brand = BRANDS.find((b) => b.key === d.brand);
          const x = draftOf(d, accounts.data?.items ?? [], categories.data?.items ?? []);
          const income = x.type === 'INCOME';
          const transfer = x.type === 'TRANSFER';
          const catName = categories.data?.items.find((c) => c.id === x.categoryId)?.name;
          return (
            <Card key={d.id} style={{ gap: spacing.md }}>
              <View style={styles.top}>
                <View style={[styles.logo, { backgroundColor: colors.surfaceAlt }]}>{brand ? <BrandLogo brand={brand} size={16} /> : <BellRing size={18} color={colors.textMuted} />}</View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="600" numberOfLines={1}>
                    {x.name}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {d.time} · {transfer ? 'Transfer antar-akun' : (catName ?? 'Pilih kategori')}
                  </Text>
                </View>
                {/* Warna & tanda sama dengan daftar transaksi. */}
                <Text weight="600" color={transfer ? 'textMuted' : income ? 'income' : 'text'} style={{ fontVariant: ['tabular-nums'] }}>
                  {transfer ? formatRupiah(d.amount) : formatRupiah(income ? d.amount : -d.amount, { sign: true })}
                </Text>
              </View>
              <Text variant="caption" color="textMuted" numberOfLines={2}>
                {d.raw}
              </Text>
              <View style={styles.actions}>
                <Button title="Abaikan" icon={X} variant="ghost" size="sm" onPress={() => void resolveDetected(d.id)} />
                <Button title="Catat" icon={Check} size="sm" onPress={() => record(d)} />
              </View>
            </Card>
          );
        })}
      </View>

      {autoCaptureSupported ? (
        <Card style={{ gap: spacing.sm, marginTop: spacing.xl }}>
          <Text weight="600">Diagnosa</Text>
          <Text variant="caption" color={enabled ? 'income' : 'expense'} weight="600">
            Izin baca notifikasi: {enabled ? 'Aktif' : 'Belum diizinkan'}
          </Text>
          {!enabled ? <Button title="Buka izin notifikasi" size="sm" onPress={openAutoCaptureSettings} /> : null}
          <Text variant="caption" color="textMuted">
            {log.length
              ? 'Notifikasi bank & e-wallet terakhir yang diterima Rupialog:'
              : 'Belum ada notifikasi bank & e-wallet yang diterima. Pastikan aplikasi bank Anda memunculkan notifikasi di HP untuk transaksi tersebut (BCA mobile biasanya tidak; myBCA bisa bila notifikasinya aktif).'}
          </Text>
          {log.map((l, i) => (
            <View key={`${l.at}-${i}`} style={[styles.log, { borderColor: colors.border }]}>
              <Text variant="caption" weight="600">
                {BRANDS.find((b) => b.key === brandForPackage(l.pkg))?.name ?? l.pkg} · {l.result === 'saved' ? 'terdeteksi' : l.result === 'dupe' ? 'sudah ada' : 'dilewati (bukan transaksi)'}
              </Text>
              <Text variant="caption" color="textMuted" numberOfLines={3}>
                {l.title}: {l.text}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

type Draft = { type: 'INCOME' | 'EXPENSE' | 'TRANSFER'; name: string; accountId?: string; toAccountId?: string; categoryId?: string; subcategoryId?: string | null };

/**
 * Draf dari notifikasi: transfer bila kedua sisi adalah akun milik pengguna (mis. DANA → BCA),
 * nama & kategori dari pilihan sebelumnya untuk penerima yang sama, lalu tebakan kata kunci.
 */
function draftOf(d: Detected, accounts: Account[], cats: Category[]): Draft {
  const acc = (key: string | null) => (key ? accounts.find((a) => brandForAccount(a)?.key === key) : undefined);
  const nameOf = (key: string | null) => BRANDS.find((b) => b.key === key)?.name ?? 'akun lain';
  const main = acc(d.brand);
  const other = acc(d.otherBrand);
  if (d.otherBrand && main && other) {
    const out = d.type === 'EXPENSE';
    return { type: 'TRANSFER', name: `Transfer ${nameOf(out ? d.brand : d.otherBrand)} ke ${nameOf(out ? d.otherBrand : d.brand)}`, accountId: (out ? main : other).id, toAccountId: (out ? other : main).id };
  }
  const rule = ruleFor(ruleKeyOf(d));
  const guess = rule?.categoryId ? { categoryId: rule.categoryId, subcategoryId: rule.subcategoryId } : guessCategory(d, cats);
  const hint = d.hint && !/^transfer/i.test(d.hint) ? d.hint : null;
  const fallback = d.type === 'INCOME' ? `Uang masuk ${nameOf(d.brand)}` : `Pengeluaran ${nameOf(d.brand)}`;
  return { type: d.type, name: rule?.name || d.counterpart || hint || fallback, accountId: main?.id, categoryId: guess?.categoryId, subcategoryId: guess?.subcategoryId };
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  log: { borderTopWidth: 1, paddingTop: spacing.sm, gap: 2 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
