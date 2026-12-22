import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export function Card({
  children,
  style,
  onPress,
  padded = true,
  tone = 'surface',
  accessibilityLabel,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
  tone?: 'surface' | 'primary' | 'alt';
  accessibilityLabel?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const bg = tone === 'primary' ? colors.primary : tone === 'alt' ? colors.surfaceAlt : colors.surface;
  // Satu gaya kartu di seluruh aplikasi: bergaris tipis tanpa bayangan, sama dengan baris transaksi & menu.
  const base: StyleProp<ViewStyle> = [styles.card, padded && styles.padded, tone === 'surface' && styles.bordered, { backgroundColor: bg, borderColor: colors.border }];
  if (onPress) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [base, pressed && (tone === 'surface' ? { backgroundColor: colors.surfaceAlt } : { opacity: 0.85 }), style]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} style={[base, style]}>
      {children}
    </View>
  );
}

// Lewat StyleSheet (bukan objek inline): di web, `padding` inline mengalahkan `paddingBottom` yang dikirim pemakai.
const styles = StyleSheet.create({
  card: { borderRadius: radius.lg },
  padded: { padding: spacing.lg },
  bordered: { borderWidth: 1 },
});
