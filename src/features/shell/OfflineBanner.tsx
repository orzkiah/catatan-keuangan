import { CloudOff, RefreshCw } from 'lucide-react-native';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, useToast } from '@/components';
import { useAccounts, useCategories } from '@/features/data';
import { useApi } from '@/lib/auth';
import { OfflineSync, usePending, type Pending } from '@/lib/offline';
import { useOnline } from '@/lib/query';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

/** Pita kecil di atas layar saat offline / ada transaksi yang menunggu dikirim, plus penyinkron antrean. */
export function OfflineBanner() {
  const api = useApi();
  const toast = useToast();
  const online = useOnline();
  const pending = usePending();
  const { colors } = useTheme();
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
        <View
          accessibilityRole="alert"
          style={[styles.bar, { backgroundColor: online ? colors.primarySoft : colors.surfaceAlt, borderColor: colors.border, top: insets.top + spacing.xs }]}
          pointerEvents="none"
        >
          {online ? <RefreshCw size={14} color={colors.primary} /> : <CloudOff size={14} color={colors.textMuted} />}
          <Text variant="tiny" color={online ? 'primary' : 'textMuted'} numberOfLines={2} style={{ flexShrink: 1 }}>
            {text}
          </Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: 420,
    marginHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    zIndex: 50,
  },
});
