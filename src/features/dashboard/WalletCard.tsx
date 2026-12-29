// Kartu berbentuk dompet, saudara Rupi: mulut melengkung, isi menyembul, tepi berjahit.
// `rupi` menambah wajah, sepatu, dan tali berkancing koin yang menjadi tombol sembunyikan nominal:
// saat nominal disembunyikan, isi dompet masuk dan matanya terpejam.
import { Eye, EyeOff } from 'lucide-react-native';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, Polygon, Rect, Stop, SvgXml } from 'react-native-svg';
import { RUPI } from '@/features/celebrate/rupi';
import { useAuth } from '@/lib/auth';
import type { CardTheme } from '@/theme/cardThemes';

/** Ruang kosong di atas kartu untuk isi dompet yang menyembul. */
export const PEEK = 36;
const PAD = 20;
const EDGE = 7; // tebal tepi bawah
const NAVY = '#0B1B3F';
const CONTENTS = RUPI.isi.replace("viewBox='-30 0 520 490'", "viewBox='100 30 290 200'");

// Menyembunyikan nominal memasang ulang seluruh layar (lihat _layout), jadi letak isi dompet
// dan ukuran kartu terakhir diingat di sini: gerakannya menyambung dan kartu tidak berkedip.
const TUCKED = PEEK + 26;
let lastY = TUCKED;
const lastSize = { beranda: { w: 0, h: 0 }, akun: { w: 0, h: 0 } };

/** Siluet dompet; `i` = jarak ke dalam (untuk jahitan). */
export function walletPath(w: number, h: number, i = 0, r = 32, dip = 18) {
  const [a, b, top, end, c] = [i, w - i, i, h - i, r - i / 2];
  return `M${a} ${top + c}Q${a} ${top} ${a + c} ${top + 2}Q${w / 2} ${top + dip * 2} ${b - c} ${top + 2}Q${b} ${top} ${b} ${top + c}V${end - c}Q${b} ${end - 3} ${b - c} ${end - 3}Q${w / 2} ${end + 3} ${a + c} ${end - 3}Q${a} ${end - 3} ${a} ${end - c}Z`;
}

export function WalletCard({ t, style, rupi, children }: { t: CardTheme; style?: StyleProp<ViewStyle>; rupi?: boolean; children: ReactNode }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const place = rupi ? 'beranda' : 'akun';
  const [{ w, h }, setSize] = useState(lastSize[place]);
  const { hideAmounts } = useAuth();
  const y = useSharedValue(lastY);
  useEffect(() => {
    lastY = hideAmounts ? TUCKED : 0;
    y.set(withDelay(150, withTiming(lastY, { duration: 420, easing: hideAmounts ? Easing.in(Easing.cubic) : Easing.out(Easing.back(1.4)) })));
  }, [hideAmounts, y]);
  const contents = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <View
      style={[styles.card, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        lastSize[place] = { w: width, h: height };
        setSize(lastSize[place]);
      }}
    >
      <View style={styles.shadow} />
      {w ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width={w} height={h + 32} style={styles.art}>
            {rupi
              ? [-1, 1].map((s) => (
                  <G key={s}>
                    <Path d={`M${w / 2 + s * 42} ${h - 4}v20`} stroke="#002E70" strokeWidth={9} />
                    <Path d={`M${w / 2 + s * 42 - 15} ${h + 27}q0 -15 15 -15q18 0 20 15z`} fill="#FFBD59" stroke="#002E70" strokeWidth={2.5} strokeLinejoin="round" />
                  </G>
                ))
              : null}
            <Rect x={12} y={5} width={w - 24} height={70} rx={20} fill={t.edge} />
            <Rect x={12} y={5} width={w - 24} height={70} rx={20} fill="#000" opacity={0.35} />
          </Svg>
          <Animated.View style={[styles.contents, { left: w / 2 - 87 }, contents]}>
            <SvgXml xml={CONTENTS} width={174} height={120} />
          </Animated.View>
          <Svg width={w} height={h + EDGE} style={styles.art}>
            <Defs>
              <LinearGradient id={`${id}g`} x1="0" y1="0.2" x2="1" y2="0.8">
                {t.stops.map(([o, c]) => (
                  <Stop key={o} offset={o} stopColor={c} />
                ))}
              </LinearGradient>
              <LinearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#fff" stopOpacity={0} />
                <Stop offset="0.5" stopColor="#fff" stopOpacity={0.16} />
                <Stop offset="1" stopColor="#fff" stopOpacity={0} />
              </LinearGradient>
              <ClipPath id={`${id}c`}>
                <Path d={walletPath(w, h)} />
              </ClipPath>
            </Defs>
            <Path d={`M0 ${h - 60}V${h - 32 + EDGE}Q0 ${h - 3 + EDGE} 32 ${h - 3 + EDGE}Q${w / 2} ${h + 3 + EDGE} ${w - 32} ${h - 3 + EDGE}Q${w} ${h - 3 + EDGE} ${w} ${h - 32 + EDGE}V${h - 60}Z`} fill={t.edge} />
            <Path d={walletPath(w, h)} fill={`url(#${id}g)`} />
            <G clipPath={`url(#${id}c)`}>
              <Polygon points={`${w * 0.04},0 ${w * 0.26},0 ${w * 0.1},${h} ${w * -0.12},${h}`} fill={`url(#${id}s)`} />
              <Polygon points={`${w * 0.86},0 ${w * 0.93},0 ${w * 0.77},${h} ${w * 0.7},${h}`} fill={`url(#${id}s)`} opacity={0.5} />
            </G>
            <Path d={walletPath(w, h, 0.75)} fill="none" stroke={t.rim} strokeWidth={1.5} />
            <Path d={walletPath(w, h, 8)} fill="none" stroke={t.ink} strokeWidth={1.6} strokeDasharray="6 5" strokeLinecap="round" opacity={0.38} />
          </Svg>
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Wajah Rupi: mata terpejam saat nominal disembunyikan, tertawa saat saldo naik. */
export function WalletFace({ t, closed, happy }: { t: CardTheme; closed: boolean; happy: boolean }) {
  return (
    <Svg width={82} height={50} viewBox="118 224 202 123">
      {[178, 260].map((x) =>
        closed ? (
          <Path key={x} d={`M${x - 21} 262q21 22 42 0`} fill="none" stroke={t.ink} strokeWidth={9} strokeLinecap="round" />
        ) : (
          <G key={x}>
            <Ellipse cx={x} cy={260} rx={26} ry={31} fill="#fff" stroke={NAVY} strokeWidth={4} />
            <Ellipse cx={x - 5} cy={266} rx={16} ry={20} fill={NAVY} />
            <Circle cx={x + 1} cy={257} r={6} fill="#fff" />
          </G>
        ),
      )}
      <Ellipse cx={138} cy={308} rx={17} ry={11} fill="#FF8F7A" opacity={0.9} />
      <Ellipse cx={300} cy={308} rx={17} ry={11} fill="#FF8F7A" opacity={0.9} />
      {happy && !closed ? (
        <>
          <Path d="M192 304q27 8 54 0q-2 36 -27 36q-25 0 -27 -36z" fill="#8E2238" stroke={NAVY} strokeWidth={4} strokeLinejoin="round" />
          <Path d="M203 328q16 -12 32 0q-6 10 -16 10q-10 0 -16 -10z" fill="#FF8F7A" />
        </>
      ) : (
        <Path d="M197 310q22 20 44 0" fill="none" stroke={t.ink} strokeWidth={8} strokeLinecap="round" />
      )}
    </Svg>
  );
}

/** Tali dompet yang menjulur melewati tepi kanan kartu; kancing koinnya menyembunyikan nominal. */
export function WalletClasp({ t }: { t: CardTheme }) {
  const { hideAmounts, toggleHideAmounts } = useAuth();
  const Icon = hideAmounts ? EyeOff : Eye;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
      testID="toggle-hide-amounts"
      onPress={toggleHideAmounts}
      style={({ pressed }) => [styles.clasp, { backgroundColor: t.edge, borderColor: t.rim, opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={styles.coin}>
        <Icon size={17} color="#5A3606" strokeWidth={2.4} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: PAD, paddingTop: PAD + 12, paddingBottom: PAD + 4 },
  shadow: { position: 'absolute', top: 60, left: 10, right: 10, bottom: 0, borderRadius: 32, boxShadow: '0px 24px 36px -14px rgba(18,20,26,0.5)' },
  art: { position: 'absolute', top: 0, left: 0 },
  contents: { position: 'absolute', top: -PEEK },
  clasp: {
    width: 64,
    height: 48,
    marginRight: -PAD - 8,
    paddingLeft: 5,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
    borderTopRightRadius: 9,
    borderBottomRightRadius: 9,
    boxShadow: '0px 3px 6px rgba(0,0,0,0.28)',
  },
  coin: { width: 35, height: 35, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFBD59', borderWidth: 2, borderColor: '#FFE3B0', boxShadow: '0px 2px 0px #B9741A' },
});
