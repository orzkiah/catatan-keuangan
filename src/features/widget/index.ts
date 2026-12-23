// Pintu masuk widget yang aman untuk semua versi: web/iOS dan APK lama (tanpa modul native widget) → tidak melakukan apa-apa.
import { Platform } from 'react-native';
import { writeJSON } from '@/lib/persist';
import type { WidgetData } from './native';

let lib: typeof import('./native') | null = null;
if (Platform.OS === 'android') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- impor bersyarat, harus bisa gagal
    lib = require('./native');
  } catch {
    lib = null;
  }
}

export function registerWidget() {
  try {
    lib?.register();
  } catch {
    // modul native belum ada di APK ini
  }
}

/** Simpan data terbaru (dibaca widget saat aplikasi tertutup) lalu gambar ulang widget yang terpasang. null = kosongkan. */
export async function updateWidget(d: WidgetData | null) {
  if (!lib) return;
  await writeJSON('widget', d);
  try {
    lib.update(d);
  } catch {
    // abaikan: widget belum dipasang / modul tidak tersedia
  }
}
