import * as Crypto from 'expo-crypto';
import type * as LocalAuth from 'expo-local-authentication';
import { storage } from './storage';

// PIN kunci aplikasi: hanya hash ber-salt yang disimpan (SecureStore di HP), PIN aslinya tidak pernah disimpan.
const KEY = 'rupialog.pin';
const BIO_KEY = 'rupialog.pin.bio';
export const PIN_LENGTH = 4;

const hash = (salt: string, pin: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);

export async function hasPin(): Promise<boolean> {
  return !!(await storage.get(KEY));
}

export async function setPin(pin: string): Promise<void> {
  const salt = Crypto.randomUUID();
  await storage.set(KEY, `${salt}:${await hash(salt, pin)}`);
}

export async function checkPin(pin: string): Promise<boolean> {
  const saved = await storage.get(KEY);
  if (!saved) return false;
  const [salt, h] = saved.split(':');
  return (await hash(salt, pin)) === h;
}

export async function clearPin(): Promise<void> {
  await storage.remove(KEY);
  await storage.remove(BIO_KEY);
}

// Modul sidik jari hanya ada di APK yang dibuild setelah modul ini ditambahkan. APK lama (via OTA) tidak
// punya modul native-nya → impor gagal → opsi sidik jari disembunyikan, PIN tetap jalan.
let bio: typeof LocalAuth | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- impor bersyarat, harus bisa gagal
  bio = require('expo-local-authentication');
} catch {
  bio = null;
}

/** HP punya sidik jari/wajah yang sudah didaftarkan. */
export async function bioAvailable(): Promise<boolean> {
  if (!bio) return false;
  try {
    return (await bio.hasHardwareAsync()) && (await bio.isEnrolledAsync());
  } catch {
    return false;
  }
}

export const bioEnabled = async () => (await storage.get(BIO_KEY)) === '1' && (await bioAvailable());
export const setBioEnabled = (on: boolean) => (on ? storage.set(BIO_KEY, '1') : storage.remove(BIO_KEY));

/** Minta sidik jari/wajah. Tanpa cadangan pola/PIN HP: cadangannya PIN Rupialog sendiri. */
export async function bioUnlock(): Promise<boolean> {
  if (!bio) return false;
  try {
    const r = await bio.authenticateAsync({ promptMessage: 'Buka Rupialog', cancelLabel: 'Pakai PIN', disableDeviceFallback: true });
    return r.success;
  } catch {
    return false;
  }
}
