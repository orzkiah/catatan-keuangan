import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

async function fetchNewest() {
  try {
    if ((await Updates.checkForUpdateAsync()).isAvailable) await Updates.fetchUpdateAsync();
  } catch {
    // Offline atau mode pengembangan: dicoba lagi saat aplikasi dibuka berikutnya.
  }
}

/**
 * Cari versi baru tiap kali aplikasi dibuka; true bila sudah terunduh dan tinggal dimuat ulang.
 * Bawaan Expo hanya memeriksa saat prosesnya mulai dari nol, padahal pembaca notifikasi membuat proses Rupialog
 * tetap hidup walau aplikasinya ditutup: tanpa ini HP bisa terus memakai versi lama.
 */
export function useAppUpdateReady(): boolean {
  const { isUpdatePending } = Updates.useUpdates();
  useEffect(() => {
    if (Platform.OS === 'web' || __DEV__) return;
    void fetchNewest();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void fetchNewest();
    });
    return () => sub.remove();
  }, []);
  return isUpdatePending;
}

export const applyAppUpdate = () => void Updates.reloadAsync().catch(() => {});

/** Waktu terbit versi yang sedang berjalan; null di web dan mode pengembangan. */
export const appVersionDate = Updates.createdAt;
