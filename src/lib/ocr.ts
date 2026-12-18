// Baca foto struk di HP (Google ML Kit lewat expo-text-extractor), tanpa internet.
import * as ImagePicker from 'expo-image-picker';
import { parseReceipt, type ReceiptGuess } from '@shared/receipt';
import { todayJakarta } from '@shared/dates';

// Modul native hanya ada di APK yang dibuild setelah modul ini ditambahkan; APK lama (via OTA) → tombol disembunyikan.
let ocr: typeof import('expo-text-extractor') | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- impor bersyarat, harus bisa gagal
  ocr = require('expo-text-extractor');
} catch {
  ocr = null;
}

export const ocrSupported = (() => {
  try {
    return !!ocr?.isSupported;
  } catch {
    return false;
  }
})();

export type ScanResult = ReceiptGuess & { uri: string; mimeType: string; name: string };

/** Ambil foto struk (kamera/galeri), baca teksnya, lalu tebak total, tanggal, dan nama toko. null = dibatalkan. */
export async function scanReceipt(source: 'camera' | 'library'): Promise<ScanResult | null> {
  if (!ocr) throw new Error('Baca struk butuh versi aplikasi terbaru (APK baru).');
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Izin kamera ditolak. Aktifkan di pengaturan HP.');
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  const lines = await ocr.extractTextFromImage(a.uri);
  return { ...parseReceipt(lines, todayJakarta()), uri: a.uri, mimeType: a.mimeType ?? 'image/jpeg', name: a.fileName ?? 'foto-struk.jpg' };
}
