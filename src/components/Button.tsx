import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon: Icon,
  loading = false,
  disabled = false,
  size = 'md',
  fullWidth = false,
  style,
  testID,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const inactive = disabled || loading;

  const palette: Record<Variant, { bg: string; bgPressed: string; fg: string; border?: string }> = {
    primary: { bg: colors.primary, bgPressed: colors.primaryPressed, fg: colors.onPrimary },
    secondary: { bg: colors.primarySoft, bgPressed: colors.border, fg: colors.primary },
    outline: { bg: 'transparent', bgPressed: colors.surfaceAlt, fg: colors.text, border: colors.border },
    ghost: { bg: 'transparent', bgPressed: colors.surfaceAlt, fg: colors.primary },
    danger: { bg: colors.expense, bgPressed: colors.expense, fg: '#FFFFFF' },
  };
  const p = palette[variant];
  const height = size === 'sm' ? 36 : size === 'lg' ? 54 : 46;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          paddingHorizontal: size === 'sm' ? spacing.md : spacing.xl,
          backgroundColor: pressed ? p.bgPressed : p.bg,
          borderColor: p.border ?? 'transparent',
          borderWidth: p.border ? 1 : 0,
          opacity: inactive ? 0.55 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <View style={styles.row}>
          {Icon ? <Icon size={size === 'sm' ? 16 : 18} color={p.fg} strokeWidth={2.2} /> : null}
          <Text variant={size === 'sm' ? 'label' : 'body'} weight="700" style={{ color: p.fg }}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon: Icon,
  onPress,
  accessibilityLabel,
  variant = 'soft',
  size = 40,
  color,
  disabled,
  testID,
}: {
  icon: LucideIcon;
  onPress?: () => void;
  accessibilityLabel: string;
  /** surface = lingkaran putih bergaris tepi + bayangan halus (mis. tombol kembali di atas latar abu) */
  variant?: 'soft' | 'plain' | 'primary' | 'surface';
  size?: number;
  color?: string;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors, scheme } = useTheme();
  const bg = variant === 'primary' ? colors.primary : variant === 'soft' ? colors.surfaceAlt : variant === 'surface' ? colors.surface : 'transparent';
  const surface = variant === 'surface' ? { borderWidth: 1, borderColor: colors.border, boxShadow: scheme === 'dark' ? undefined : '0px 2px 8px rgba(27, 37, 89, 0.08)' } : null;
  const fg = color ?? (variant === 'primary' ? colors.onPrimary : colors.text);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.icon, { width: size, height: size, backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, surface]}
    >
      <Icon size={Math.round(size * 0.48)} color={fg} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
