import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fontForWeight, fontSize, type ThemeColors } from '@/theme/tokens';

type Variant = 'display' | 'title' | 'heading' | 'subheading' | 'body' | 'label' | 'caption' | 'tiny';

const variants: Record<Variant, TextStyle> = {
  display: { fontSize: fontSize.display, fontWeight: '600', letterSpacing: -0.6, lineHeight: 40 },
  title: { fontSize: fontSize.xxl, fontWeight: '600', letterSpacing: -0.4, lineHeight: 32 },
  heading: { fontSize: fontSize.xl, fontWeight: '600', lineHeight: 26 },
  subheading: { fontSize: fontSize.lg, fontWeight: '600', lineHeight: 24 },
  body: { fontSize: fontSize.md, fontWeight: '400', lineHeight: 22 },
  label: { fontSize: fontSize.sm, fontWeight: '500', lineHeight: 18 },
  caption: { fontSize: fontSize.sm, fontWeight: '400', lineHeight: 18 },
  tiny: { fontSize: fontSize.xs, fontWeight: '500', lineHeight: 16 },
};

export type TextColor = keyof ThemeColors;

export function Text({
  variant = 'body',
  color = 'text',
  weight,
  align,
  fitChars,
  style,
  ...rest
}: TextProps & {
  /** Kecilkan huruf otomatis bila teks lebih panjang dari jumlah karakter ini (adjustsFontSizeToFit tidak jalan di web). */
  fitChars?: number;
  variant?: Variant;
  color?: TextColor;
  weight?: TextStyle['fontWeight'];
  align?: TextStyle['textAlign'];
}) {
  const { colors } = useTheme();
  const flat = StyleSheet.flatten(style) ?? {};
  const text = typeof rest.children === 'string' ? rest.children : Array.isArray(rest.children) ? rest.children.join('') : '';
  const base = variants[variant];
  const scale = fitChars && text.length > fitChars ? Math.max(0.55, fitChars / text.length) : 1;
  const resolvedWeight = flat.fontWeight ?? weight ?? variants[variant].fontWeight;
  return (
    <RNText
      {...rest}
      style={[
        variants[variant],
        { color: colors[color === 'primary' ? 'primaryText' : color], fontVariant: ['tabular-nums'] },
        align ? { textAlign: align } : null,
        style,
        scale < 1 ? { fontSize: (flat.fontSize ?? base.fontSize!) * scale, lineHeight: (flat.lineHeight ?? base.lineHeight!) * scale } : null,
        // Font sesuai ketebalan (kecuali fontFamily diberikan langsung); fontWeight dinormalkan agar tidak ada "faux bold".
        { fontFamily: flat.fontFamily ?? fontForWeight(resolvedWeight), fontWeight: 'normal' },
      ]}
    />
  );
}
