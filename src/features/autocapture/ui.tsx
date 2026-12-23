import { router } from 'expo-router';
import { BellRing, ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Badge, Button, Card, Text } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { autoCaptureSupported, openAutoCaptureSettings, useAutoCaptureStatus, useDetected, type CaptureStatus } from './store';

export const CAPTURE_LABEL: Record<CaptureStatus, { label: string; tone: 'income' | 'warning' | 'neutral' }> = {
  on: { label: 'Aktif', tone: 'income' },
  stuck: { label: 'Terputus', tone: 'warning' },
  off: { label: 'Belum diizinkan', tone: 'neutral' },
};

/** Pita di Beranda: "N transaksi terdeteksi" → layar konfirmasi. */
export function DetectedBanner() {
  const n = useDetected().length;
  const stuck = useAutoCaptureStatus() === 'stuck';
  const { colors } = useTheme();
  if (!n && !stuck) return null;
  return (
    <Pressable
      onPress={() => router.push('/detected')}
      accessibilityRole="button"
      accessibilityLabel={stuck ? 'Catat otomatis terputus, ketuk untuk memeriksa' : `${n} transaksi terdeteksi dari notifikasi, ketuk untuk mencatat`}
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
        <Text weight="600">{stuck ? 'Catat otomatis terputus' : `${n} transaksi terdeteksi`}</Text>
        <Text variant="caption" color="textMuted">
          {stuck ? 'Notifikasi bank & e-wallet tidak terbaca. Ketuk untuk memeriksa.' : 'Dari notifikasi bank & e-wallet. Ketuk untuk mencatat.'}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** Pengaturan: izin "Akses notifikasi" Android. Hanya tampil di APK yang punya modulnya. */
export function AutoCaptureSetting({ title }: { title: React.ReactNode }) {
  const status = useAutoCaptureStatus();
  if (!autoCaptureSupported) return null;
  const on = status !== 'off';
  return (
    <>
      {title}
      <Card style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text weight="600" style={{ flex: 1 }}>
              Dari notifikasi bank & e-wallet
            </Text>
            <Badge {...CAPTURE_LABEL[status]} />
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
