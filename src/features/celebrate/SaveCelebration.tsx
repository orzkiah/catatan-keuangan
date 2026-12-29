// Adegan khas Rupialog sesudah transaksi tersimpan, digambar di selembar buku catatan:
//   uang masuk  = tangga koin tumbuh seperti grafik dan Rupi melompatinya sampai puncak
//   uang keluar = Rupi mencetak struk sementara uangnya terbang pergi
// Keduanya disahkan stempel TERCATAT, lalu lembarnya dibalik ke atas.
// Semua gerak dihitung dari satu jam `t` (ms), jadi urutannya terbaca di satu tempat dan cocok dengan ketukan di suara/.
// Bila HP memilih "kurangi gerakan", Reanimated langsung melompat ke keadaan akhir: gambar diam.
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, SlideOutUp, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming, type AnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect, SvgXml } from 'react-native-svg';
import { formatDMY, formatWithDay } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Text } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { RUPI } from './rupi';
import { playSound, prepareSound } from './sound';

export type SavedTx = { type: 'INCOME' | 'EXPENSE'; amount: number; name: string; date: string; account?: string };

let show: ((tx: SavedTx) => void) | null = null;
/** Tampilkan adegan. Dipanggil dari form; penampilnya `SaveCelebration` di layout aplikasi. */
export const celebrate = (tx: SavedTx) => show?.(tx);

// Waktu di bawah ini dipakai juga oleh pembuat suara (marketing/maskot/suara.mjs): ubah keduanya bersama.
const END = 4200;
const LANDS = [430, 670, 910, 1150]; // Rupi mendarat di tiap anak tangga
const HIT = 1150; // puncak tangga / uang mulai terbang
const PRINT = 760; // struk mulai keluar, delapan baris
const PRINT_STEP = 120;
const STAMP = 2110;

const RATIO = 490 / 520; // tinggi : lebar gambar Rupi
const FEET = 0.935; // letak telapak kaki dari atas gambar
const COINS = [3, 7, 11, 16];
const GOLD = '#FFBD59';
const GOLD_DEEP = '#B9741A';

type Clock = SharedValue<number>;
const at = (t: number, input: number[], output: number[]) => {
  'worklet';
  return interpolate(t, input, output, Extrapolation.CLAMP);
};

export function SaveCelebration() {
  const [item, setItem] = useState<{ tx: SavedTx; id: number } | null>(null);
  useEffect(() => {
    void prepareSound();
    show = (tx) => setItem((p) => ({ tx, id: (p?.id ?? 0) + 1 }));
    return () => {
      show = null;
    };
  }, []);
  return item ? <Scene key={item.id} tx={item.tx} onClose={() => setItem(null)} /> : null;
}

function Scene({ tx, onClose }: { tx: SavedTx; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors, scheme } = useTheme();
  const income = tx.type === 'INCOME';
  const title = income ? 'Uang masuk' : 'Uang keluar';
  const w = Math.min(width, 440);
  const top = insets.top + 40;
  const t = useSharedValue(0);

  useEffect(() => {
    t.value = withTiming(END, { duration: END, easing: Easing.linear });
    const stopSound = playSound(tx.type);
    const timer = setTimeout(onClose, END);
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => {
      stopSound();
      clearTimeout(timer);
      back.remove();
    };
    // Sekali per tampil; layar baru memakai key baru.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cover = useAnimatedStyle(() => ({ opacity: at(t.value, [0, 160], [0, 1]) }));
  // Lembar naik, mendarat sedikit lewat, lalu bergetar saat distempel.
  const page = useAnimatedStyle(() => ({
    transform: [
      { translateY: at(t.value, [40, 300, 400], [height, -8, 0]) + at(t.value, [STAMP, STAMP + 40, STAMP + 130], [0, 7, 0]) },
      { rotate: `${at(t.value, [40, 300, 400], [5, -0.6, 0])}deg` },
    ],
  }));

  return (
    <Animated.View exiting={SlideOutUp.duration(280)} style={styles.host} accessibilityViewIsModal>
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.primary }, cover]} />
      <Animated.View style={[styles.page, { top, backgroundColor: scheme === 'dark' ? colors.surface : '#FFFDF7' }, page]}>
        <Paper width={width} height={height} line={colors.border} ring={colors.primaryText} hole={colors.primary} />
        <View style={[styles.column, { width: w, paddingBottom: insets.bottom + spacing.xl + 80 }]}>
          <View style={styles.header}>
            <View>
              <Text variant="title">{title}</Text>
              <Svg width={136} height={9} viewBox="0 0 136 9">
                <Path d="M2 6Q24 1 46 5T92 4T134 3" stroke={income ? colors.income : colors.expense} strokeWidth={3} strokeLinecap="round" fill="none" />
              </Svg>
            </View>
            <Text variant="caption" color="textMuted">
              {formatWithDay(tx.date)}
            </Text>
          </View>
          <View style={styles.stage}>{income ? <Stairs t={t} tx={tx} w={w} h={Math.min(height * 0.5, 450)} /> : <Printer t={t} tx={tx} w={w} />}</View>
        </View>
      </Animated.View>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={`${title} tercatat: ${tx.name}, ${formatRupiah(tx.amount)}. Ketuk untuk lanjut.`} testID="celebration" style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[styles.hint, { bottom: insets.bottom + spacing.lg }]}>
        <Appear t={t} from={STAMP + 300}>
          <Text variant="caption" color="textMuted" align="center">
            Ketuk di mana saja untuk lanjut
          </Text>
        </Appear>
      </View>
    </Animated.View>
  );
}

/** Lembar bergaris dengan jilid spiral di tepi atas. */
function Paper({ width, height, line, ring, hole }: { width: number; height: number; line: string; ring: string; hole: string }) {
  const rings = Math.floor(width / 34);
  const gap = width / rings;
  return (
    <Svg width={width} height={height} style={styles.paper} pointerEvents="none">
      {Array.from({ length: Math.ceil(height / 34) }, (_, i) => (
        <Line key={i} x1={0} x2={width} y1={132 + i * 34} y2={132 + i * 34} stroke={line} strokeWidth={1} />
      ))}
      {Array.from({ length: rings }, (_, i) => (
        <Circle key={`l${i}`} cx={gap * (i + 0.5)} cy={34} r={5} fill={hole} />
      ))}
      {Array.from({ length: rings }, (_, i) => (
        <Rect key={`r${i}`} x={gap * (i + 0.5) - 3} y={4} width={6} height={32} rx={3} fill="#E8ECF5" stroke={ring} strokeWidth={1.2} />
      ))}
    </Svg>
  );
}

/** Uang masuk: empat tumpuk koin yang makin tinggi, dilompati satu per satu. */
function Stairs({ t, tx, w, h }: { t: Clock; tx: SavedTx; w: number; h: number }) {
  const { colors } = useTheme();
  const size = w * 0.34;
  const coin = h * 0.036;
  const col = (w - spacing.xl * 2) / 4;
  const xs = COINS.map((_, i) => spacing.xl + col * (i + 0.5));
  const ys = COINS.map((n) => -n * coin);
  const arc = h * 0.1;

  // Titik lompatan: dari luar kiri, lalu puncak tiap tumpukan. Jeda 40 ms di tiap pendaratan.
  const times = [220, ...LANDS.flatMap((l, i) => (i < 3 ? [l, l + 40] : [l]))];
  const px = [-size, ...xs.flatMap((x, i) => (i < 3 ? [x, x] : [x]))];
  const py = [0, ...ys.flatMap((y, i) => (i < 3 ? [y, y] : [y]))];
  const body = useAnimatedStyle(() => {
    const x = t.value;
    let lift = 0;
    let since = 999;
    for (let i = 0; i < 4; i++) {
      const from = i ? LANDS[i - 1] + 40 : 220;
      const p = at(x, [from, LANDS[i]], [0, 1]);
      lift += 4 * p * (1 - p) * arc;
      if (x >= LANDS[i]) since = x - LANDS[i];
    }
    // Di puncak: dua lompatan girang kecil, lalu bergoyang pelan.
    const cheer = x > HIT + 220 && x < STAMP ? Math.abs(Math.sin(((x - HIT - 220) / (STAMP - HIT - 220)) * Math.PI * 2)) * h * 0.045 : 0;
    const sway = x > STAMP ? Math.sin((x - STAMP) / 260) * 2.4 : 0;
    return {
      transform: [{ translateX: at(x, times, px) - size * 0.496 }, { translateY: at(x, times, py) - lift - cheer }, { rotate: `${sway}deg` }, { scaleX: at(since, [0, 40, 120, 200], [0.96, 1.15, 0.97, 1]) }, { scaleY: at(since, [0, 40, 120, 200], [1.06, 0.8, 1.06, 1]) }],
    };
  });
  const arms = useDerivedValue(() => at(t.value, [LANDS[0], LANDS[0] + 80, HIT, HIT + 180], [118, 35, 35, 0]) + (t.value > HIT + 180 ? Math.sin((t.value - HIT - 180) / 130) * 9 : 0));
  const ground = useAnimatedStyle(() => ({ transform: [{ scaleX: at(t.value, [240, 520], [0, 1]) }] }));

  return (
    <>
      <View style={{ width: w, height: h }}>
        <View style={styles.clip}>
          {COINS.map((n, i) => (
            <Stack key={n} t={t} land={LANDS[i]} n={n} coin={coin} width={col - 8} left={xs[i] - (col - 8) / 2} />
          ))}
        </View>
        {[1, 2, 3].map((i) => (
          <Trail key={i} t={t} from={LANDS[i]} w={w} h={h} color={colors.primaryText} d={`M${xs[i - 1]} ${h + ys[i - 1]}Q${(xs[i - 1] + xs[i]) / 2} ${h + (ys[i - 1] + ys[i]) / 2 - arc * 2} ${xs[i]} ${h + ys[i]}`} />
        ))}
        <Animated.View style={[styles.ground, { backgroundColor: colors.text }, ground]} />
        {[0, 1, 2, 3, 4].map((i) => (
          <Spark key={i} t={t} i={i} x={xs[3]} y={h + ys[3] - size * 0.5} r={size * 0.72} />
        ))}
        <Animated.View style={[{ position: 'absolute', left: 0, top: h - size * RATIO * FEET, width: size, height: size * RATIO, transformOrigin: '50% 93%' }, body]}>
          <Rupi t={t} size={size} left={arms} right={arms} happyAt={HIT} />
        </Animated.View>
        <Stamp t={t} date={tx.date} color={colors.income} style={{ left: spacing.xl, top: h * 0.1 }} />
      </View>
      <Appear t={t} from={LANDS[0]} style={{ marginTop: spacing.xl }}>
        <Amount value={tx.amount} sign="+" start={LANDS[0]} duration={HIT - LANDS[0]} color="income" />
      </Appear>
      <Appear t={t} from={HIT + 120} style={{ paddingHorizontal: spacing.xl }}>
        <Text align="center" numberOfLines={2}>
          {[tx.name, tx.account].filter(Boolean).join(' · ')}
        </Text>
      </Appear>
    </>
  );
}

function Stack({ t, land, n, coin, width, left }: { t: Clock; land: number; n: number; coin: number; width: number; left: number }) {
  const tall = n * coin;
  const ridges = Array.from({ length: n }, (_, i) => [0.3, 0.42, 0.54, 0.66].map((f) => `M${width * f} ${tall - (i + 1) * coin + coin * 0.32}v${coin * 0.36}`).join('')).join('');
  // Tumbuh dari garis buku tepat sebelum diinjak, lalu turun sedikit menahan berat Rupi.
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: at(t.value, [land - 230, land - 60], [tall + 4, 0]) + at(t.value, [land, land + 40, land + 130], [0, 4, 0]) }] }));
  return (
    <Animated.View style={[{ position: 'absolute', bottom: 0, left }, a]}>
      <Svg width={width} height={tall}>
        {Array.from({ length: n }, (_, i) => {
          const dx = i === n - 1 ? 2.5 : 2.5 + Math.sin(i * 2.4) * 1.8; // tumpukan tangan, tidak rata sempurna
          return (
            <Rect key={i} x={dx} y={tall - (i + 1) * coin + 0.8} width={width - 5} height={coin - 1.6} rx={coin * 0.34} fill={i % 2 ? GOLD : '#FFCB7A'} stroke={GOLD_DEEP} strokeWidth={1.3} />
          );
        })}
        <Path d={ridges} stroke={GOLD_DEEP} strokeWidth={1.2} strokeLinecap="round" opacity={0.55} />
      </Svg>
    </Animated.View>
  );
}

/** Jejak lompatan: garis putus-putus yang tertinggal di kertas. */
function Trail({ t, from, w, h, d, color }: { t: Clock; from: number; w: number; h: number; d: string; color: string }) {
  const a = useAnimatedStyle(() => ({ opacity: at(t.value, [from - 60, from + 60], [0, 0.75]) }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, a]} pointerEvents="none">
      <Svg width={w} height={h}>
        <Path d={d} stroke={color} strokeWidth={2.4} strokeDasharray="2 8" strokeLinecap="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

function Spark({ t, i, x, y, r }: { t: Clock; i: number; x: number; y: number; r: number }) {
  const angle = ((-160 + i * 35) * Math.PI) / 180;
  const a = useAnimatedStyle(() => {
    const p = at(t.value, [HIT + i * 30, HIT + 520 + i * 30], [0, 1]);
    return { opacity: p <= 0 || p >= 1 ? 0 : 1, transform: [{ translateX: x + Math.cos(angle) * r * (0.6 + p * 0.6) - 11 }, { translateY: y + Math.sin(angle) * r * (0.6 + p * 0.6) - 11 }, { scale: at(p, [0, 0.35, 1], [0, 1.2, 0]) }] };
  });
  return (
    <Animated.View style={[styles.origin, a]}>
      <Svg width={22} height={22} viewBox="-15 -15 30 30">
        <Path d="M0 -15Q2 -2 15 0Q2 2 0 15Q-2 2 -15 0Q-2 -2 0 -15Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth={1.4} />
      </Svg>
    </Animated.View>
  );
}

const SLIP_H = 212;

/** Uang keluar: Rupi berdiri di atas celah cetak, struk turun baris demi baris, uang terbang bersayap. */
function Printer({ t, tx, w }: { t: Clock; tx: SavedTx; w: number }) {
  const { colors } = useTheme();
  const size = w * 0.42;
  const tall = size * RATIO;
  const slip = Math.min(w * 0.74, 310);
  const done = PRINT + PRINT_STEP * 8;

  const body = useAnimatedStyle(() => {
    const x = t.value;
    // Melompat turun ke mesin, lalu terangguk tiap satu baris tercetak.
    const nod = x > PRINT && x < done ? Math.abs(Math.sin(((x - PRINT) / PRINT_STEP) * Math.PI)) * 0.05 : 0;
    const sway = x > STAMP ? Math.sin((x - STAMP) / 260) * 2.2 : 0;
    return {
      opacity: at(x, [330, 380], [0, 1]),
      transform: [{ translateY: at(x, [330, 600], [-tall * 0.7, 0]) }, { rotate: `${sway}deg` }, { scaleX: at(x, [600, 645, 720], [1, 1.16, 1]) + nod * 0.6 }, { scaleY: at(x, [600, 645, 720], [1, 0.8, 1]) - nod }],
    };
  });
  // Tangan kiri melambai pada uang yang pergi.
  const wave = useDerivedValue(() => at(t.value, [HIT, HIT + 200], [118, 12]) + (t.value > HIT + 200 ? Math.sin((t.value - HIT - 200) / 95) * 16 : 0));
  const still = useDerivedValue(() => 118);
  const slot = useAnimatedStyle(() => ({ transform: [{ scaleX: at(t.value, [380, 560], [0, 1]) }] }));
  const roll = useAnimatedStyle(() => {
    const p = at(t.value, [PRINT, done], [0, 8]);
    const line = Math.floor(p) + Math.min(1, (p % 1) * 2);
    return { transform: [{ translateY: (Math.min(8, line) / 8 - 1) * SLIP_H }] };
  });
  // Selesai tercetak: struk disobek, turun sedikit dan miring.
  const torn = useAnimatedStyle(() => ({ transform: [{ translateY: at(t.value, [done + 40, done + 160], [0, 8]) }, { rotate: `${at(t.value, [done + 40, done + 110, done + 200], [0, -3, -1.6])}deg` }] }));

  return (
    <View style={{ width: w, alignItems: 'center' }}>
      <Winged t={t} from={HIT} w={w} size={size * 0.42} top={tall * 0.05} lane={0} />
      <Winged t={t} from={HIT + 240} w={w} size={size * 0.32} top={tall * 0.12} lane={1} />
      <Animated.View style={[{ width: size, height: tall, transformOrigin: '50% 93%', zIndex: 1 }, body]}>
        <Rupi t={t} size={size} left={wave} right={still} happyAt={STAMP} />
      </Animated.View>
      <Animated.View style={[styles.slot, { width: slip + 36, marginTop: -tall * (1 - FEET) - 2, backgroundColor: colors.primary }, slot]}>
        <View style={styles.slit} />
      </Animated.View>
      <Animated.View style={[{ width: slip, marginTop: -9, transformOrigin: '50% 0%' }, torn]}>
        <View style={{ height: SLIP_H, overflow: 'hidden' }}>
          <Animated.View style={roll}>
            <Slip tx={tx} width={slip} />
          </Animated.View>
        </View>
        <Stamp t={t} date={tx.date} color="#DC3545" style={{ right: -14, bottom: -38 }} />
      </Animated.View>
    </View>
  );
}

/** Struk tetap kertas putih di tema gelap, jadi warnanya tidak mengikuti tema. */
function Slip({ tx, width }: { tx: SavedTx; width: number }) {
  const teeth = Math.round(width / 14);
  const step = width / teeth;
  const zigzag = `M0 0H${width}V${SLIP_H - 9}${Array.from({ length: teeth }, (_, i) => `L${width - step * (i + 0.5)} ${SLIP_H - 1}L${width - step * (i + 1)} ${SLIP_H - 9}`).join('')}Z`;
  return (
    <View style={{ width, height: SLIP_H, paddingHorizontal: spacing.lg, paddingTop: spacing.xl }}>
      <Svg width={width} height={SLIP_H} style={styles.origin}>
        <Path d={zigzag} fill="#FFFFFF" stroke="#C9D2E6" strokeWidth={1.4} />
      </Svg>
      <View style={styles.between}>
        <Text weight="700" style={styles.ink}>
          rupialog
        </Text>
        <Text variant="caption" style={styles.inkSoft}>
          {formatDMY(tx.date)}
        </Text>
      </View>
      <View style={styles.dashes} />
      <Text weight="600" numberOfLines={1} style={styles.ink}>
        {tx.name}
      </Text>
      <Text variant="caption" numberOfLines={1} style={styles.inkSoft}>
        {tx.account ? `Dibayar dari ${tx.account}` : 'Pengeluaran'}
      </Text>
      <View style={styles.dashes} />
      <Text variant="caption" style={styles.inkSoft}>
        Total
      </Text>
      <Text variant="title" numberOfLines={1} fitChars={15} style={[styles.ink, { fontSize: 28, lineHeight: 36 }]} testID="celebration-amount">
        {`-${formatRupiah(tx.amount)}`}
      </Text>
    </View>
  );
}

const WING = `<svg viewBox='0 0 60 46'><path d='M58 40Q50 6 20 4Q6 4 3 10Q12 12 14 17Q7 17 6 22Q16 24 19 28Q14 30 14 34Q34 44 58 40Z' fill='#FFFFFF' stroke='#002E70' stroke-width='2.4' stroke-linejoin='round'/></svg>`;

function Winged({ t, from, w, size, top, lane }: { t: Clock; from: number; w: number; size: number; top: number; lane: number }) {
  const h = size * (72 / 124);
  const wing = size * 0.62;
  const fly = useAnimatedStyle(() => {
    const p = at(t.value, [from, from + 1500], [0, 1]);
    return {
      opacity: p <= 0 || p >= 1 ? 0 : 1,
      transform: [
        { translateX: (p * p * 0.45 + p * 0.3) * w },
        { translateY: -p * (lane ? 80 : 130) + Math.sin(p * 11 + lane) * 12 },
        { rotate: `${Math.sin(p * 11 + lane) * 9 - 6}deg` },
        { scale: at(p, [0, 0.16], [0.5, 1]) },
      ],
    };
  });
  const left = useAnimatedStyle(() => ({ transform: [{ scaleY: 0.8 + Math.sin(t.value / 42) * 0.35 }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ scaleX: -1 }, { scaleY: 0.8 + Math.sin(t.value / 42) * 0.35 }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: w / 2 - size / 2, top, width: size, height: h, zIndex: lane ? 0 : 2 }, fly]}>
      <Animated.View style={[{ position: 'absolute', left: -wing * 0.78, top: -wing * 0.42, transformOrigin: '100% 87%' }, left]}>
        <SvgXml xml={WING} width={wing} height={wing * (46 / 60)} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', right: -wing * 0.78, top: -wing * 0.42, transformOrigin: '50% 87%' }, right]}>
        <SvgXml xml={WING} width={wing} height={wing * (46 / 60)} />
      </Animated.View>
      <SvgXml xml={RUPI.uangHijau} width={size} height={h} />
    </Animated.View>
  );
}

/** Tanda sah: jatuh dari atas kertas, menghantam, dan tertinggal miring. */
function Stamp({ t, date, color, style }: { t: Clock; date: string; color: string; style: StyleProp<ViewStyle> }) {
  const a = useAnimatedStyle(() => ({ opacity: at(t.value, [STAMP - 130, STAMP - 40], [0, 0.92]), transform: [{ rotate: '-11deg' }, { scale: at(t.value, [STAMP - 130, STAMP, STAMP + 50, STAMP + 120], [2.6, 0.94, 1.03, 1]) }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.stamp, { borderColor: color }, style, a]}>
      <View style={[styles.stampInner, { borderColor: color }]}>
        <Text weight="700" align="center" style={{ color, fontSize: 22, lineHeight: 27, letterSpacing: 1.6 }}>
          TERCATAT
        </Text>
        <Text variant="tiny" weight="600" align="center" style={{ color }}>
          {formatDMY(date)}
        </Text>
      </View>
    </Animated.View>
  );
}

/** Muncul sambil naik pelan pada waktu `from`. */
function Appear({ t, from, children, style }: { t: Clock; from: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const a = useAnimatedStyle(() => ({ opacity: at(t.value, [from, from + 200], [0, 1]), transform: [{ translateY: at(t.value, [from, from + 260], [12, 0]) }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** Nominal yang menghitung naik selagi Rupi mendaki. */
function Amount({ value, sign, start, duration, color }: { value: number; sign: string; start: number; duration: number; color: 'income' | 'expense' }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) return;
    const begin = Date.now() + start;
    let frame = 0;
    const tick = () => {
      const p = Math.min(1, Math.max(0, (Date.now() - begin) / duration));
      setShown(Math.round(value * p));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced, start, duration]);
  return (
    <Text variant="display" color={color} align="center" numberOfLines={1} fitChars={16} style={{ fontSize: 38, lineHeight: 48 }} testID="celebration-amount">
      {`${sign}${formatRupiah(shown)}`}
    </Text>
  );
}

const Layer = ({ xml, size }: { xml: string; size: number }) => <SvgXml xml={xml} width={size} height={size * RATIO} style={StyleSheet.absoluteFill} />;

/** Rupi berlapis: tangan berputar sendiri (0 = terangkat, 118 = turun) dan wajahnya berubah senang pada `happyAt`. */
function Rupi({ t, size, left, right, happyAt }: { t: Clock; size: number; left: Clock; right: Clock; happyAt: number }) {
  const l: AnimatedStyle<ViewStyle> = useAnimatedStyle(() => ({ transform: [{ rotate: `${-left.value}deg` }] }));
  const r: AnimatedStyle<ViewStyle> = useAnimatedStyle(() => ({ transform: [{ rotate: `${right.value}deg` }] }));
  const calm = useAnimatedStyle(() => ({ opacity: t.value < happyAt ? 1 : 0 }));
  const happy = useAnimatedStyle(() => ({ opacity: t.value < happyAt ? 0 : 1 }));
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '24% 61%' }, l]}>
        <Layer xml={RUPI.tanganKiri} size={size} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '75% 60%' }, r]}>
        <Layer xml={RUPI.tanganKanan} size={size} />
      </Animated.View>
      <Layer xml={RUPI.belakang} size={size} />
      <Layer xml={RUPI.isi} size={size} />
      <Layer xml={RUPI.depan} size={size} />
      <Animated.View style={[StyleSheet.absoluteFill, calm]}>
        <Layer xml={RUPI.wajahTenang} size={size} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, happy]}>
        <Layer xml={RUPI.wajahSenang} size={size} />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  host: { ...StyleSheet.absoluteFill, zIndex: 100, overflow: 'hidden' },
  // Melebihi tepi bawah supaya tidak ada celah saat lembar terpental atau bergetar.
  page: { position: 'absolute', left: 0, right: 0, bottom: -60, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  paper: { position: 'absolute', top: -20, left: 0 },
  column: { flex: 1, alignSelf: 'center' },
  stage: { flex: 1, justifyContent: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.xxxl },
  clip: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  origin: { position: 'absolute', left: 0, top: 0 },
  ground: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: -3, height: 3, borderRadius: 3, transformOrigin: '0% 50%' },
  slot: { height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  slit: { height: 4, borderRadius: 2, alignSelf: 'stretch', marginHorizontal: 14, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  dashes: { borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: '#C9D2E6', marginVertical: spacing.sm + 2 },
  ink: { color: '#12141A' },
  inkSoft: { color: '#5B6170' },
  stamp: { position: 'absolute', borderWidth: 3, borderRadius: 12, padding: 3 },
  stampInner: { borderWidth: 1.2, borderRadius: 7, paddingHorizontal: 12, paddingVertical: 4 },
  hint: { position: 'absolute', left: spacing.xl, right: spacing.xl },
});
