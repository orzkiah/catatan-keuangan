import { router } from 'expo-router';
import { BellRing, ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { Badge, Button, Card, Text } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { autoCaptureEnabled, autoCaptureSupported, openAutoCaptureSettings, syncDetected, useDetected } from './store';

/** Pita di Beranda: "N transaksi terdeteksi" → layar konfirmasi. */
export function DetectedBanner() {
  const items = useDetected();
  const { colors } = useTheme();
  if (!items.length) return null;
  return (
    <Pressable
      onPress={() => router.push('/detected')}
      accessibilityRole="button"
      accessibilityLabel={`${items.length} transaksi terdeteksi dari notifikasi, ketuk untuk mencatat`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        borderRadius: radius.lg,
        backgroundColor: pressed ? colors.primaryTint : colors.primarySoft,
      })}
    >
      <BellRing size={20} color={colors.primaryText} />
      <View style={{ flex: 1 }}>
        <Text weight="600">{items.length} transaksi terdeteksi</Text>
        <Text variant="caption" color="textMuted">
          Dari notifikasi bank & e-wallet. Ketuk untuk mencatat.
        </Text>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** Pengaturan: izin "Akses notifikasi" Android. Hanya tampil di APK yang punya modulnya. */
export function AutoCaptureSetting({ title }: { title: React.ReactNode }) {
  const [on, setOn] = useState(autoCaptureEnabled);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setOn(autoCaptureEnabled());
      void syncDetected();
    });
    return () => sub.remove();
  }, []);
  if (!autoCaptureSupported) return null;
  return (
    <>
      {title}
      <Card style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text weight="600" style={{ flex: 1 }}>
              Dari notifikasi bank & e-wallet
            </Text>
            <Badge label={on ? 'Aktif' : 'Belum diizinkan'} tone={on ? 'income' : 'neutral'} />
          </View>
          <Text variant="caption" color="textMuted">
            Transaksi muncul sebagai draf untuk Anda konfirmasi. Notifikasi hanya dibaca di HP ini.
          </Text>
        </View>
        <Button title={on ? 'Atur izin notifikasi' : 'Izinkan baca notifikasi'} variant={on ? 'secondary' : 'primary'} onPress={openAutoCaptureSettings} />
        {on ? <Button title="Lihat transaksi terdeteksi" variant="ghost" onPress={() => router.push('/detected')} /> : null}
      </Card>
    </>
  );
}
