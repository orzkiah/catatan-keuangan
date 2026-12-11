import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fontForWeight, fontSize, type ThemeColors } from '@/theme/tokens';

type Variant = 'display' | 'title' | 'heading' | 'subheading' | 'body' | 'label' | 'caption' | 'tiny';

const variants: Record<Variant, TextStyle> = {
  display: { fontSize: fontSize.display, fontWeight: '800', letterSpacing: -0.8, lineHeight: 40 },
  title: { fontSize: fontSize.xxl, fontWeight: '800', letterSpacing: -0.5, lineHeight: 32 },
  heading: { fontSize: fontSize.xl, fontWeight: '700', letterSpacing: -0.3, lineHeight: 26 },
  subheading: { fontSize: fontSize.lg, fontWeight: '700', letterSpacing: -0.2, lineHeight: 23 },
  body: { fontSize: fontSize.md, fontWeight: '400', lineHeight: 22 },
  label: { fontSize: fontSize.sm, fontWeight: '600', lineHeight: 18 },
  caption: { fontSize: fontSize.sm, fontWeight: '400', lineHeight: 18 },
  tiny: { fontSize: fontSize.xs, fontWeight: '500', lineHeight: 15 },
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
        { color: colors[color] },
        align ? { textAlign: align } : null,
        style,
        scale < 1 ? { fontSize: (flat.fontSize ?? base.fontSize!) * scale, lineHeight: (flat.lineHeight ?? base.lineHeight!) * scale } : null,
        // Font sesuai ketebalan; fontWeight dinormalkan agar tidak ada "faux bold".
        { fontFamily: fontForWeight(resolvedWeight), fontWeight: 'normal' },
      ]}
    />
  );
}
