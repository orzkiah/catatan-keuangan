// Suara animasi simpan. Pemutar suara baru ada di APK yang dibuat setelah expo-audio dipasang; aplikasi lama yang
// menerima pembaruan OTA harus tetap jalan tanpa suara, jadi expo-audio hanya dimuat bila modulnya benar-benar ada.
import { requireOptionalNativeModule } from 'expo';
import type { AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import { storage } from '@/lib/storage';

type Kind = 'INCOME' | 'EXPENSE';
const KEY = 'save_sound';
// Di luar try di bawah: berkas yang hilang harus menggagalkan build, bukan diam-diam tanpa suara.
/* eslint-disable @typescript-eslint/no-require-imports */
const FILES: Record<Kind, number> = { INCOME: require('./suara/masuk.m4a'), EXPENSE: require('./suara/keluar.m4a') };

export const soundAvailable = Platform.OS === 'web' || !!requireOptionalNativeModule('ExpoAudio');
export const isSoundOn = async () => (await storage.get(KEY)) !== 'off';

let on = true;
let players: Record<Kind, AudioPlayer> | null = null;

export async function setSoundOn(value: boolean) {
  on = value;
  await storage.set(KEY, value ? 'on' : 'off');
}

/** Siapkan sebelum dipakai supaya bunyi koin pas dengan gambarnya. Suara gagal tidak boleh mengganggu pencatatan. */
export async function prepareSound() {
  if (!soundAvailable || players) return;
  try {
    on = await isSoundOn();
    const audio = require('expo-audio') as typeof import('expo-audio');
    // Diam saat HP senyap/getar, dan tidak menghentikan musik yang sedang diputar.
    await audio.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
    players ??= { INCOME: audio.createAudioPlayer(FILES.INCOME), EXPENSE: audio.createAudioPlayer(FILES.EXPENSE) };
  } catch (e) {
    console.warn('Suara tidak tersedia', e);
  }
}

/** Putar dari awal; hasilnya fungsi untuk menghentikan dan menggulung ulang. */
export function playSound(kind: Kind): () => void {
  const player = on ? players?.[kind] : undefined;
  if (!player) return () => {};
  player.play();
  return () => {
    player.pause();
    player.seekTo(0).catch(() => {});
  };
}
