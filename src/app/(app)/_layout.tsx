import { Redirect, Stack } from 'expo-router';
import { Platform, View } from 'react-native';
import { AutoCaptureSync } from '@/features/autocapture/store';
import { SaveCelebration } from '@/features/celebrate/SaveCelebration';
import { AppLockGate } from '@/features/lock/AppLock';
import { OfflineBanner } from '@/features/shell/OfflineBanner';
import { Sidebar } from '@/features/shell/Sidebar';
import { useAuth } from '@/lib/auth';
import { LocalNotifications } from '@/lib/localNotifications';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';

export default function AppLayout() {
  const { status, user, hideAmounts } = useAuth();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();

  // Pengaman ganda selain Stack.Protected di root: tanpa sesi, semua halaman keuangan dialihkan ke login.
  if (status !== 'signedIn') return <Redirect href="/login" />;

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.background }}>
      {Platform.OS !== 'web' ? <LocalNotifications /> : null}
      {isDesktop ? <Sidebar /> : null}
      {/* Sembunyikan nominal, mata uang, atau format tanggal diganti → layar dipasang ulang agar semua angka ikut berubah (posisi navigasi tetap). */}
      <View key={`${hideAmounts} ${user?.currency} ${user?.dateFormat}`} style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="transaction/form"
            options={isDesktop ? { presentation: 'transparentModal', animation: 'fade' } : { presentation: 'modal' }}
          />
          <Stack.Screen name="transaction/[id]" />
          <Stack.Screen name="account/[id]" />
          <Stack.Screen name="categories" />
          <Stack.Screen name="budget" />
          <Stack.Screen name="budget-form" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="savings" />
          <Stack.Screen name="reports" />
          <Stack.Screen name="goal/[id]" />
          <Stack.Screen name="debts" />
          <Stack.Screen name="debt/[id]" />
          <Stack.Screen name="calendar" />
          <Stack.Screen name="recurring" />
          <Stack.Screen name="recurring/[id]" />
          <Stack.Screen name="notes" />
          <Stack.Screen name="note/[id]" />
        </Stack>
      </View>
      <AutoCaptureSync />
      <OfflineBanner />
      <SaveCelebration />
      <AppLockGate />
    </View>
  );
}
