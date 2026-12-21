import { Eye, EyeOff, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { currencySymbol, formatThousands, parseRupiahInput } from '@shared/money';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing } from '@/theme/tokens';
import { Text } from './Text';

export function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <Text variant="label" color="textMuted" style={{ marginBottom: spacing.xs + 2 }}>
      {label}
      {required ? <Text variant="label" color="expense"> *</Text> : null}
    </Text>
  );
}

export function FieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <Text variant="caption" color="expense" style={{ marginTop: spacing.xs }} accessibilityLiveRegion="polite">
      {message}
    </Text>
  );
}

/** Bingkai kolom input yang dipakai bersama oleh TextField, Select, DateField. */
export function FieldFrame({
  children,
  error,
  focused,
  multiline,
}: {
  children: ReactNode;
  error?: string | null;
  focused?: boolean;
  multiline?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.frame,
        {
          backgroundColor: colors.surfaceAlt,
          borderColor: error ? colors.expense : focused ? colors.primary : colors.border,
          minHeight: multiline ? 96 : 50,
          alignItems: multiline ? 'flex-start' : 'center',
        },
      ]}
    >
      {children}
    </View>
  );
}

export type TextFieldProps = TextInputProps & {
  label?: string;
  error?: string | null;
  required?: boolean;
  icon?: LucideIcon;
  prefix?: string;
  right?: ReactNode;
  hint?: string;
};

export function TextField({ label, error, required, icon: Icon, prefix, right, hint, multiline, style, ...rest }: TextFieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {label ? <FieldLabel label={label} required={required} /> : null}
      <FieldFrame error={error} focused={focused} multiline={multiline}>
        {Icon ? <Icon size={18} color={colors.textFaint} style={{ marginTop: multiline ? 14 : 0 }} /> : null}
        {prefix ? (
          <Text variant="body" color="textMuted" weight="600">
            {prefix}
          </Text>
        ) : null}
        <TextInput
          placeholderTextColor={colors.textFaint}
          accessibilityLabel={label}
          {...rest}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[
            styles.input,
            { color: colors.text, fontFamily: fonts.regular, // Android memberi jarak atas/bawah bawaan yang membuat teks tidak di tengah.
              paddingTop: multiline ? 14 : 0, paddingBottom: 0, includeFontPadding: false, textAlignVertical: multiline ? 'top' : 'center' },
            // Hilangkan outline biru bawaan browser; fokus sudah ditandai oleh bingkai.
            { outlineStyle: 'none' } as object,
            style,
          ]}
        />
        {right}
      </FieldFrame>
      {hint && !error ? (
        <Text variant="caption" color="textFaint" style={{ marginTop: spacing.xs }}>
          {hint}
        </Text>
      ) : null}
      <FieldError message={error} />
    </View>
  );
}

export function PasswordField(props: Omit<TextFieldProps, 'secureTextEntry' | 'right'>) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <TextField
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      secureTextEntry={!visible}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Sembunyikan password' : 'Tampilkan password'}
          onPress={() => setVisible((v) => !v)}
          hitSlop={8}
        >
          <Icon size={18} color={colors.textMuted} />
        </Pressable>
      }
    />
  );
}

/** Input nominal Rupiah: menampilkan pemisah ribuan, mengembalikan bilangan bulat. */
export function MoneyField({
  value,
  onChange,
  ...rest
}: Omit<TextFieldProps, 'value' | 'onChangeText' | 'onChange'> & {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <TextField
      {...rest}
      prefix={currencySymbol()}
      keyboardType="number-pad"
      inputMode="numeric"
      value={formatThousands(value)}
      onChangeText={(t) => onChange(parseRupiahInput(t))}
      placeholder={rest.placeholder ?? '0'}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.lg },
  frame: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md + 2,
    gap: spacing.sm,
  },
  input: { flex: 1, fontSize: fontSize.md, minHeight: 48 },
});
