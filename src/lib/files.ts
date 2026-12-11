// Unduh & bagikan berkas dari API ber-token, cetak/PDF lewat expo-print, dan unggah lampiran.
// Web: berkas diunduh lewat tautan objek. Android/iOS: disimpan di cache lalu dibuka lewat lembar Bagikan.
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { FetchRaw } from './auth';

function filenameFrom(res: Response, fallback: string) {
  const cd = res.headers.get('Content-Disposition') ?? '';
  const m = /filename="?([^";]+)"?/i.exec(cd);
  return m?.[1] ?? fallback;
}

async function saveAndShare(bytes: ArrayBuffer, name: string, mime: string) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(new Uint8Array(bytes));
  if (!(await Sharing.isAvailableAsync())) throw new Error('Fitur bagikan tidak tersedia di perangkat ini.');
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: name });
}

/** Unduh berkas dari endpoint API (CSV/Excel) lalu simpan (web) atau bagikan (HP). */
export async function downloadFromApi(fetchRaw: FetchRaw, path: string, fallbackName: string) {
  const res = await fetchRaw(path);
  const name = filenameFrom(res, fallbackName);
  const mime = res.headers.get('Content-Type')?.split(';')[0] ?? 'application/octet-stream';
  await saveAndShare(await res.arrayBuffer(), name, mime);
  return name;
}

/** Cetak HTML (dialog cetak sistem; di web membuka dialog cetak browser — bisa "Simpan sebagai PDF"). */
export async function printHtml(html: string) {
  if (Platform.OS === 'web') {
    // expo-print di web mencetak seluruh halaman aplikasi; pakai iframe tersembunyi agar hanya laporan yang dicetak.
    const frame = document.createElement('iframe');
    Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
    document.body.appendChild(frame);
    const doc = frame.contentWindow!.document;
    doc.open();
    doc.write(html);
    doc.close();
    await new Promise((r) => setTimeout(r, 250));
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 60_000);
    return;
  }
  await Print.printAsync({ html });
}

/** Buat PDF dari HTML. Di HP: berkas PDF dibagikan. Di web: dialog cetak dengan tujuan "Simpan sebagai PDF". */
export async function exportPdf(html: string, name: string) {
  if (Platform.OS === 'web') return printHtml(html);
  const { uri } = await Print.printToFileAsync({ html });
  const target = new File(Paths.cache, name);
  if (target.exists) target.delete();
  new File(uri).move(target);
  await Sharing.shareAsync(target.uri, { mimeType: 'application/pdf', dialogTitle: name, UTI: 'com.adobe.pdf' });
}

export type PickedFile = { uri: string; name: string; mimeType?: string | null; file?: Blob | null };

/** Unggah satu berkas sebagai multipart "file". */
export async function uploadFile(fetchRaw: FetchRaw, path: string, f: PickedFile) {
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = f.file ?? (await (await fetch(f.uri)).blob());
    form.append('file', blob, f.name);
  } else {
    // React Native mengenali objek {uri, name, type} sebagai berkas di FormData.
    form.append('file', { uri: f.uri, name: f.name, type: f.mimeType ?? 'application/octet-stream' } as unknown as Blob);
  }
  const res = await fetchRaw(path, { method: 'POST', body: form });
  return res.json();
}

/** Baca berkas teks hasil pemilih dokumen (untuk impor CSV). */
export async function readPickedText(f: PickedFile) {
  if (Platform.OS === 'web') {
    if (f.file) return f.file.text();
    return (await fetch(f.uri)).text();
  }
  return new File(f.uri).text();
}
