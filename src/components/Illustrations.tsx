// Ilustrasi vektor orisinal bernuansa biru (mengikuti arah visual referensi), dibuat dengan react-native-svg.
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** Pembungkus ilustrasi dekoratif: disembunyikan dari pembaca layar (prop ini dikenali react-native-web pada View, tidak pada <svg>). */
function Decorative({ children }: { children: ReactNode }) {
  return (
    // aria-hidden: di web jadi atribut DOM; di Android/iOS dipetakan RN ke importantForAccessibility / accessibilityElementsHidden.
    <View aria-hidden>
      {children}
    </View>
  );
}

type Props = { size?: number };

function usePalette() {
  const { colors, scheme } = useTheme();
  return {
    blue: colors.primary,
    deep: colors.primaryDeep,
    light: colors.primaryTint,
    soft: colors.primarySoft,
    white: scheme === 'dark' ? '#E9ECFA' : '#FFFFFF',
    green: colors.income,
    red: colors.expense,
    amber: '#FFB020',
  };
}

export function LogoMark({ size = 40 }: Props) {
  const { colors, scheme, accent } = useTheme();
  // Biru merek #004aad di tema biru terang; tema lain / mode gelap mengikuti warna tema.
  const blue = scheme === 'light' && accent === 'blue' ? '#004aad' : colors.primary;
  return (
    <Svg width={size} height={size} viewBox="175 44 1240 1240" accessibilityLabel="Logo Rupialog">
      <Path fill={blue} d="M375.5 1232.7V451.7c3.9-1.3 5.6-2.3 7.3-2.3 159.4-.1 319-2.5 478.4.6 92.5 1.8 160.7 50.1 196.8 135.3 35.7 84.2 20.3 163.3-38.7 233.5-5.1 6.1-9.8 12.5-12.2 15.5 42.5 42 83.1 82.1 124.5 123-1.6.9.2.3 1.5-.9 3.4-3 6.8-6.2 9.8-9.6 112.4-125.8 143.9-270.3 80.3-426-64.5-157.7-189.6-244.1-360.2-248.3-214.3-5.3-428.9-1.4-643.3-1.5-4.5 0-9.1.4-14.1.8v960.9z" />
      <Path fill={blue} d="M631.1 1232.7V845.8c47.8 47.4 96 95.1 144 142.6 36.7 36.3 73.3 72.6 109.8 108.6h-2.3l134.3 135.7h278.2c-176-175.2-352-350.3-528.8-526.3h156V541.5H471.3v691.2z" />
      <Circle cx={1269.2} cy={212.6} r={116.4} fill="#ffbd59" />
    </Svg>
  );
}

/** Slide 1 — Catat pengeluaran: ponsel dengan daftar transaksi & koin */
export function IllustrationNotes({ size = 260 }: Props) {
  const p = usePalette();
  return (
    <Decorative>
    <Svg width={size} height={size} viewBox="0 0 260 260">
      <Circle cx="130" cy="135" r="110" fill={p.soft} />
      <Circle cx="130" cy="135" r="82" fill={p.light} />
      <G transform="rotate(-8 130 130)">
        <Rect x="82" y="44" width="96" height="176" rx="18" fill={p.deep} />
        <Rect x="89" y="54" width="82" height="156" rx="12" fill={p.white} />
        <Rect x="99" y="66" width="62" height="26" rx="8" fill={p.blue} />
        <Rect x="105" y="73" width="26" height="5" rx="2.5" fill="#fff" opacity={0.7} />
        <Rect x="105" y="82" width="40" height="6" rx="3" fill="#fff" />
        {[104, 128, 152, 176].map((y, i) => (
          <G key={y}>
            <Circle cx="106" cy={y + 6} r="7" fill={i % 2 ? p.light : p.soft} />
            <Rect x="118" y={y} width="28" height="5" rx="2.5" fill={p.light} />
            <Rect x="118" y={y + 9} width="18" height="4" rx="2" fill={p.soft} />
            <Rect x="150" y={y + 2} width="12" height="5" rx="2.5" fill={i === 1 ? p.green : p.red} />
          </G>
        ))}
      </G>
      <G>
        <Circle cx="200" cy="78" r="24" fill={p.amber} />
        <Circle cx="200" cy="78" r="17" fill="none" stroke="#fff" strokeWidth={3} opacity={0.7} />
        <Path d="M196 70h7a5 5 0 010 10h-7v-10zm0 10v8" stroke="#fff" strokeWidth={3} strokeLinecap="round" fill="none" />
      </G>
      <Circle cx="50" cy="96" r="10" fill={p.blue} opacity={0.85} />
      <Circle cx="58" cy="196" r="6" fill={p.amber} />
      <Rect x="186" y="178" width="34" height="34" rx="10" fill={p.blue} />
      <Path d="M196 195h14M203 188v14" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" />
    </Svg>
    </Decorative>
  );
}

/** Slide 2 — Kelola uang: dompet, kartu, diagram lingkaran */
export function IllustrationManage({ size = 260 }: Props) {
  const p = usePalette();
  return (
    <Decorative>
    <Svg width={size} height={size} viewBox="0 0 260 260">
      <Circle cx="130" cy="135" r="110" fill={p.soft} />
      <Circle cx="130" cy="135" r="82" fill={p.light} />
      <Rect x="70" y="78" width="110" height="70" rx="12" fill={p.blue} transform="rotate(-12 125 113)" />
      <Rect x="80" y="90" width="110" height="70" rx="12" fill="#5C74FF" transform="rotate(-4 135 125)" />
      <Rect x="58" y="112" width="148" height="96" rx="18" fill={p.deep} />
      <Rect x="58" y="112" width="148" height="22" rx="11" fill="#2A40E6" />
      <Rect x="160" y="146" width="56" height="34" rx="12" fill={p.blue} />
      <Circle cx="178" cy="163" r="7" fill={p.white} />
      <Rect x="74" y="178" width="46" height="6" rx="3" fill="#fff" opacity={0.5} />
      <Rect x="74" y="190" width="30" height="6" rx="3" fill="#fff" opacity={0.3} />
      <G transform="translate(196 62)">
        <Circle r="28" fill={p.white} />
        <Path d="M0 0V-22A22 22 0 0119 11z" fill={p.blue} />
        <Path d="M0 0L19 11A22 22 0 01-21 6z" fill={p.green} />
        <Path d="M0 0L-21 6A22 22 0 010-22z" fill={p.amber} />
        <Circle r="8" fill={p.white} />
      </G>
      <Circle cx="48" cy="80" r="9" fill={p.amber} />
      <Circle cx="40" cy="168" r="6" fill={p.blue} opacity={0.7} />
    </Svg>
    </Decorative>
  );
}

/** Slide 3 — Pantau & analisis: grafik naik + kaca pembesar */
export function IllustrationAnalyze({ size = 260 }: Props) {
  const p = usePalette();
  const bars = [44, 70, 56, 92, 120];
  return (
    <Decorative>
    <Svg width={size} height={size} viewBox="0 0 260 260">
      <Circle cx="130" cy="135" r="110" fill={p.soft} />
      <Circle cx="130" cy="135" r="82" fill={p.light} />
      <Rect x="56" y="64" width="150" height="150" rx="20" fill={p.white} />
      {bars.map((h, i) => (
        <Rect key={i} x={74 + i * 25} y={196 - h} width="16" height={h} rx="6" fill={i === bars.length - 1 ? p.blue : p.light} />
      ))}
      <Path d="M78 150L104 124 128 136 154 100 184 80" stroke={p.deep} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Circle cx="184" cy="80" r="6" fill={p.amber} />
      <G transform="translate(190 168)">
        <Circle r="26" fill="none" stroke={p.deep} strokeWidth={8} />
        <Circle r="21" fill={p.white} opacity={0.6} />
        <Path d="M18 18l22 22" stroke={p.deep} strokeWidth={10} strokeLinecap="round" />
      </G>
      <Circle cx="46" cy="110" r="8" fill={p.blue} />
      <Circle cx="222" cy="62" r="6" fill={p.green} />
    </Svg>
    </Decorative>
  );
}

/** Ilustrasi berhasil (password diperbarui / email terkirim) */
export function IllustrationSuccess({ size = 200, variant = 'check' }: Props & { variant?: 'check' | 'mail' }) {
  const p = usePalette();
  return (
    <Decorative>
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Circle cx="100" cy="100" r="88" fill={p.soft} />
      <Circle cx="100" cy="100" r="64" fill={p.light} />
      {variant === 'mail' ? (
        <G>
          <Rect x="50" y="66" width="100" height="70" rx="12" fill={p.white} />
          <Path d="M54 72l46 34 46-34" stroke={p.blue} strokeWidth={6} strokeLinejoin="round" fill="none" />
          <Circle cx="146" cy="68" r="16" fill={p.blue} />
          <Path d="M139 68l5 5 9-10" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </G>
      ) : (
        <G>
          <Rect x="58" y="58" width="84" height="84" rx="24" fill={p.blue} />
          <Path d="M80 100l14 14 28-30" stroke="#fff" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </G>
      )}
      <Circle cx="38" cy="58" r="7" fill={p.amber} />
      <Circle cx="166" cy="146" r="6" fill={p.blue} />
    </Svg>
    </Decorative>
  );
}
