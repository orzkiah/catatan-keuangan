// Modul native lokal (Android): baca notifikasi aplikasi bank/e-wallet. null di web/iOS dan di APK lama.
import { requireOptionalNativeModule } from 'expo-modules-core';

type NotifReader = {
  isEnabled(): boolean;
  openSettings(): void;
  setWatch(keywords: string[]): void;
  takePending(): string;
  /** Layanannya sedang tersambung ke Android? Tidak ada di APK lama. */
  isConnected?(): boolean;
  /** Minta Android menyambungkan layanannya lagi. Tidak ada di APK lama. */
  reconnect?(): void;
};

export default requireOptionalNativeModule<NotifReader>('NotifReader');
