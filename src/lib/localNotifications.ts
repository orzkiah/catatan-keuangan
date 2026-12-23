// Notifikasi di HP tanpa push server: jadwal (tagihan, cicilan, pengingat harian) diambil dari
// GET /notifications/schedule lalu dijadwalkan di perangkat. Dimuat ulang setiap aplikasi aktif dan setiap
// data keuangan atau preferensi berubah, sehingga tagihan yang sudah dibayar tidak diingatkan lagi.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { useApi } from './auth';
import { useQuery } from './query';

type Scheduled = { id: string; at: string; title: string; body: string; link: string };

const native = Platform.OS !== 'web';

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
}

// Satu antrean: jadwal lama yang masih dipasang tidak boleh menimpa jadwal yang lebih baru.
let jobs: Promise<unknown> = Promise.resolve();
const inOrder = (job: () => Promise<unknown>) => {
  jobs = jobs.then(job).catch(() => undefined);
};

async function askPermission(): Promise<boolean> {
  // Kanal harus ada sebelum Android 13+ menampilkan permintaan izin.
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Pengingat', importance: AndroidImportance.HIGH });
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  return status === 'granted';
}

/** Batalkan semua pengingat terjadwal di HP ini (saat keluar dari akun). */
export function clearLocalNotifications() {
  if (native) inOrder(() => Notifications.cancelAllScheduledNotificationsAsync());
}

async function reschedule(items: Scheduled[]) {
  if ((await Notifications.getPermissionsAsync()).status !== 'granted') return;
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
  if (!(await askPermission())) return 'denied';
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
  const { data, refetch } = useQuery('notifications/schedule', () => api<{ items: Scheduled[] }>('/notifications/schedule'));

  // Izin diminta sekali saat aplikasi dibuka, bukan setiap kali kembali aktif.
  useEffect(() => inOrder(askPermission), []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void refetch());
    return () => sub.remove();
  }, [refetch]);
  useEffect(() => {
    if (data) inOrder(() => reschedule(data.items));
  }, [data]);

  useEffect(() => {
    const link = last?.notification.request.content.data?.link;
    if (typeof link === 'string' && last?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      router.push(link as Href);
      void Notifications.clearLastNotificationResponseAsync();
    }
  }, [last]);
  return null;
}
