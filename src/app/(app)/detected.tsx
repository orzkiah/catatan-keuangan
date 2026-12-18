import { router } from 'expo-router';
import { BellRing, Check, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { brandForPackage } from '@shared/bankNotif';
import { formatRupiah } from '@shared/money';
import { Button, Card, EmptyState, Screen, Text } from '@/components';
import { brandForAccount, BRANDS, BrandLogo } from '@/features/accounts/brands';
import { autoCaptureEnabled, autoCaptureSupported, openAutoCaptureSettings, resolveDetected, useDetected, useDetectedLog, type Detected } from '@/features/autocapture/store';
import { useAccounts } from '@/features/data';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function DetectedScreen() {
  const items = useDetected();
  const log = useDetectedLog();
  const enabled = autoCaptureEnabled();
  const accounts = useAccounts();
  const { colors } = useTheme();

  const record = (d: Detected) => {
    const account = d.brand ? accounts.data?.items.find((a) => brandForAccount(a)?.key === d.brand) : undefined;
    router.push({
      pathname: '/transaction/form',
      params: { type: d.type, amount: String(d.amount), name: d.counterpart ?? '', date: d.date, time: d.time, accountId: account?.id ?? '', detected: d.id },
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
          const income = d.type === 'INCOME';
          return (
            <Card key={d.id} style={{ gap: spacing.md }}>
              <View style={styles.top}>
                <View style={[styles.logo, { backgroundColor: colors.surfaceAlt }]}>{brand ? <BrandLogo brand={brand} size={16} /> : <BellRing size={18} color={colors.textMuted} />}</View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="600" numberOfLines={1}>
                    {d.counterpart ?? (income ? 'Uang masuk' : 'Pengeluaran')}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {brand?.name ?? 'Notifikasi'} · {d.time}
                  </Text>
                </View>
                <Text weight="600" style={{ color: income ? colors.income : colors.expense, fontVariant: ['tabular-nums'] }}>
                  {income ? '+' : '−'}
                  {formatRupiah(d.amount)}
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
                {l.title} — {l.text}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  log: { borderTopWidth: 1, paddingTop: spacing.sm, gap: 2 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
