import { CloudOff, RefreshCw } from 'lucide-react-native';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, useToast } from '@/components';
import { useAccounts, useCategories } from '@/features/data';
import { useApi } from '@/lib/auth';
import { OfflineSync, usePending, type Pending } from '@/lib/offline';
import { useOnline } from '@/lib/query';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Pita kecil di atas menu bawah saat offline / ada transaksi yang menunggu dikirim, plus penyinkron antrean. */
export function OfflineBanner() {
  const api = useApi();
  const toast = useToast();
  const online = useOnline();
  const pending = usePending();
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

  const show = !online || pending.length > 0;
  const text = !online
    ? `Offline · menampilkan data terakhir${pending.length ? ` · ${pending.length} transaksi menunggu dikirim` : ''}`
    : `Mengirim ${pending.length} transaksi offline…`;

  return (
    <>
      <OfflineSync api={api} onResult={onResult} />
      {show ? (
        // 84 = tinggi menu bawah / tombol Simpan di kaki layar, supaya judul dan tombol tidak tertutup.
        <View style={[styles.wrap, { bottom: isDesktop ? spacing.xl : Math.max(insets.bottom, spacing.md) + 84 }]} pointerEvents="none">
          <View accessibilityRole="alert" style={[styles.bar, { backgroundColor: online ? colors.primarySoft : colors.surfaceAlt, borderColor: colors.border }]}>
            {online ? <RefreshCw size={14} color={colors.primaryText} /> : <CloudOff size={14} color={colors.textMuted} />}
            <Text variant="tiny" color={online ? 'primary' : 'textMuted'} numberOfLines={2} style={{ flexShrink: 1 }}>
              {text}
            </Text>
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center', zIndex: 50 },
  bar: { maxWidth: 420, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1 },
});
