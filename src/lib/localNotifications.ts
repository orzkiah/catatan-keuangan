// Notifikasi di HP tanpa push server: jadwal (tagihan, cicilan, pengingat harian) diambil dari
// GET /notifications/schedule lalu dijadwalkan di perangkat. Dijalankan ulang setiap aplikasi aktif
// dan setelah preferensi notifikasi disimpan, sehingga jadwal selalu mengikuti data terbaru.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { useApi } from './auth';

type Scheduled = { id: string; at: string; title: string; body: string; link: string };
type Api = ReturnType<typeof useApi>;

const native = Platform.OS !== 'web';

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
}

/** Jadwalkan ulang semua notifikasi lokal. Diam-diam berhenti bila izin ditolak atau server tidak terjangkau. */
export async function syncLocalNotifications(api: Api) {
  if (!native) return;
  if (Platform.OS === 'android') {
    // Kanal harus ada sebelum Android 13+ menampilkan permintaan izin.
    await Notifications.setNotificationChannelAsync('default', { name: 'Pengingat', importance: AndroidImportance.HIGH });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;

  const { items } = await api<{ items: Scheduled[] }>('/notifications/schedule');
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const n of items) {
    const date = new Date(n.at);
    if (date.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content: { title: n.title, body: n.body, data: { link: n.link } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: 'default' },
    });
  }
}

/** Notifikasi uji 5 detik lagi, untuk memastikan HP mengizinkan dan menampilkan notifikasi Rupialog. */
export async function sendTestNotification(): Promise<'ok' | 'denied' | 'web'> {
  if (!native) return 'web';
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Pengingat', importance: AndroidImportance.HIGH });
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return 'denied';
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Notifikasi uji Rupialog', body: 'Notifikasi di HP ini sudah berfungsi.' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: 'default' },
  });
  return 'ok';
}

/** Pasang di layout aplikasi (setelah login, hanya Android/iOS): sinkron saat dibuka/kembali aktif, dan buka halaman saat notifikasi diketuk. */
export function LocalNotifications() {
  const api = useApi();
  const last = Notifications.useLastNotificationResponse();

  useEffect(() => {
    const sync = () => void syncLocalNotifications(api).catch(() => undefined);
    sync();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && sync());
    return () => sub.remove();
  }, [api]);

  useEffect(() => {
    const link = last?.notification.request.content.data?.link;
    if (typeof link === 'string' && last?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      router.push(link as Href);
      void Notifications.clearLastNotificationResponseAsync();
    }
  }, [last]);
  return null;
}
