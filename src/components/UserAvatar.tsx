import { Image } from 'expo-image';
import { View } from 'react-native';
import { API_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';

/** Foto profil pengguna; bila belum ada, huruf pertama nama di lingkaran warna utama. */
export function UserAvatar({ size = 44 }: { size?: number }) {
  const { user } = useAuth();
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
      {user?.avatarUrl ? (
        <Image source={{ uri: `${API_URL}${user.avatarUrl}` }} style={{ width: size, height: size }} contentFit="cover" accessibilityLabel="Foto profil" />
      ) : (
        <Text weight="600" style={{ color: colors.onPrimary, fontSize: Math.round(size * 0.4) }}>
          {(user?.name ?? '?').slice(0, 1).toUpperCase()}
        </Text>
      )}
    </View>
  );
}
