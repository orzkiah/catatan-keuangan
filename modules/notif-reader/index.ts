// Modul native lokal (Android): baca notifikasi aplikasi bank/e-wallet. null di web/iOS dan di APK lama.
import { requireOptionalNativeModule } from 'expo-modules-core';

type NotifReader = {
  isEnabled(): boolean;
  openSettings(): void;
  setWatch(keywords: string[]): void;
  takePending(): string;
};

export default requireOptionalNativeModule<NotifReader>('NotifReader');
