import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { Text } from './Text';

/** danger = konfirmasi hapus; dangerSoft = tombol hapus di halaman (tidak menyaingi tombol utama). */
type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'dangerSoft';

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
    secondary: { bg: colors.primarySoft, bgPressed: colors.primaryTint, fg: colors.primaryText },
    outline: { bg: colors.surface, bgPressed: colors.surfaceAlt, fg: colors.text, border: colors.fieldBorder },
    ghost: { bg: 'transparent', bgPressed: colors.surfaceAlt, fg: colors.primaryText },
    danger: { bg: colors.danger, bgPressed: '#B3202C', fg: '#FFFFFF' },
    dangerSoft: { bg: colors.expenseSoft, bgPressed: colors.expense + '33', fg: colors.expense },
  };
  const p = palette[variant];
  const height = size === 'sm' ? 40 : size === 'lg' ? 52 : 48;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      aria-disabled={inactive} aria-busy={loading}
      disabled={inactive}
      onPress={onPress}
      hitSlop={size === 'sm' ? 4 : undefined}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          paddingHorizontal: size === 'sm' ? spacing.md : spacing.lg,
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
          <Text variant={size === 'sm' ? 'label' : 'body'} weight="700" align="center" numberOfLines={1} style={{ color: p.fg, flexShrink: 1 }}>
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
  size = 44,
  color,
  badge,
  disabled,
  testID,
}: {
  icon: LucideIcon;
  onPress?: () => void;
  accessibilityLabel: string;
  /** soft = di dalam kartu/panel; surface = di atas latar halaman (bergaris tepi, mis. tombol kembali) */
  variant?: 'soft' | 'plain' | 'primary' | 'surface';
  size?: number;
  color?: string;
  /** Angka kecil di pojok, mis. jumlah filter aktif (0 = tidak tampil). */
  badge?: number;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const bg = variant === 'primary' ? colors.primary : variant === 'soft' ? colors.surfaceAlt : variant === 'surface' ? colors.surface : 'transparent';
  const surface = variant === 'surface' ? { borderWidth: 1, borderColor: colors.border } : null;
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
      <Icon size={Math.min(20, Math.round(size * 0.48))} color={fg} strokeWidth={2.2} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: colors.danger }]}>
          <Text variant="tiny" style={{ color: '#FFFFFF' }}>
            {badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, maxWidth: '100%' },
  icon: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  // Di dalam batas tombol: kalau menonjol keluar, terpotong oleh kepala halaman di atasnya.
  badge: { position: 'absolute', top: 2, right: 2, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
});
