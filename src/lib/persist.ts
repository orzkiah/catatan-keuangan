import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

// Penyimpanan JSON yang besar (cache data, antrean offline). SecureStore dibatasi ±2 KB per nilai,
// jadi di HP pakai berkas di folder dokumen aplikasi; di web pakai localStorage.
const web = Platform.OS === 'web';
const file = (name: string) => new File(Paths.document, `${name}.json`);

export async function readJSON<T>(name: string): Promise<T | null> {
  try {
    if (web) {
      const v = typeof localStorage === 'undefined' ? null : localStorage.getItem(`rupialog.${name}`);
      return v ? (JSON.parse(v) as T) : null;
    }
    const f = file(name);
    return f.exists ? (JSON.parse(await f.text()) as T) : null;
  } catch {
    return null;
  }
}

export async function writeJSON(name: string, value: unknown): Promise<void> {
  try {
    const text = JSON.stringify(value);
    if (web) localStorage.setItem(`rupialog.${name}`, text);
    else {
      const f = file(name);
      if (!f.exists) f.create();
      await f.write(text);
    }
  } catch {
    // Penuh/gagal tulis: data tetap ada di memori, hanya tidak tersimpan untuk sesi berikutnya.
  }
}

export async function removeJSON(name: string): Promise<void> {
  try {
    if (web) localStorage.removeItem(`rupialog.${name}`);
    else if (file(name).exists) file(name).delete();
  } catch {
    // abaikan
  }
}
