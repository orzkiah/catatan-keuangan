import { Eye, EyeOff } from 'lucide-react-native';
import { useAuth } from '@/lib/auth';
import { IconButton } from './Button';

/** Tombol mata di kepala halaman (Beranda, Transaksi, Akun): sembunyikan/tampilkan semua nominal. */
export function HideAmountsButton() {
  const { hideAmounts, toggleHideAmounts } = useAuth();
  return (
    <IconButton
      icon={hideAmounts ? EyeOff : Eye}
      variant="surface"
      size={46}
      onPress={toggleHideAmounts}
      accessibilityLabel={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
      testID="toggle-hide-amounts"
    />
  );
}
