import { CloudOff, Download, RefreshCw } from 'lucide-react-native';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, useToast } from '@/components';
import { useAccounts, useCategories } from '@/features/data';
import { applyAppUpdate, useAppUpdateReady } from '@/lib/appUpdate';
import { useApi } from '@/lib/auth';
import { OfflineSync, usePending, type Pending } from '@/lib/offline';
import { useOnline } from '@/lib/query';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Pita kecil di atas menu bawah saat offline, ada transaksi yang menunggu dikirim, atau versi baru siap; plus penyinkron antrean. */
export function OfflineBanner() {
  const api = useApi();
  const toast = useToast();
  const online = useOnline();
  const pending = usePending();
  const updateReady = useAppUpdateReady();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const insets = useSafeAreaInsets();
  // Muat akun & kategori sejak awal agar tersimpan di HP: form transaksi tetap bisa dipakai saat offline.
  useAccounts();
  useCategories();

  const onResult = useCallback(
    (r: { sent: number; rejected: Pending[] }) => {
      if (r.sent) toast(`${r.sent} transaksi offline sudah terkirim.`, 'success');
      if (r.rejected.length) toast(`${r.rejected.length} transaksi offline ditolak server: ${r.rejected.map((p) => p.label).join(', ')}. Catat ulang.`, 'error');
    },
    [toast],
  );

  // 84 = tinggi menu bawah / tombol Simpan di kaki layar, supaya judul dan tombol tidak tertutup.
  const bottom = isDesktop ? spacing.xl : Math.max(insets.bottom, spacing.md) + 84;
  const show = !online || pending.length > 0;
  const text = !online
    ? `Offline · menampilkan data terakhir${pending.length ? ` · ${pending.length} transaksi menunggu dikirim` : ''}`
    : `Mengirim ${pending.length} transaksi offline…`;

  return (
    <>
      <OfflineSync api={api} onResult={onResult} />
      {show ? (
        <View style={[styles.wrap, { bottom }]} pointerEvents="none">
          <View accessibilityRole="alert" style={[styles.bar, { backgroundColor: online ? colors.primarySoft : colors.surfaceAlt, borderColor: colors.border }]}>
            {online ? <RefreshCw size={14} color={colors.primaryText} /> : <CloudOff size={14} color={colors.textMuted} />}
            <Text variant="tiny" color={online ? 'primary' : 'textMuted'} numberOfLines={2} style={{ flexShrink: 1 }}>
              {text}
            </Text>
          </View>
        </View>
      ) : updateReady ? (
        <View style={[styles.wrap, { bottom }]} pointerEvents="box-none">
          <Pressable accessibilityRole="button" onPress={applyAppUpdate} hitSlop={8} style={[styles.bar, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
            <Download size={14} color={colors.primaryText} />
            <Text variant="tiny" color="primary">
              Versi baru siap · Ketuk untuk memuat ulang
            </Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center', zIndex: 50 },
  bar: { maxWidth: 420, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1 },
});
