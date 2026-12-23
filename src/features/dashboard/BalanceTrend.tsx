// Grafik tren saldo di Beranda: kartu gelap, kurva halus berwarna kartu saldo yang tergambar dari kiri,
// saldo akhir + perubahan sejak awal periode, dan gelembung nilai saat titik disentuh/digeser.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { currencySymbol, formatRupiah, formatRupiahShort } from '@shared/money';
import { Text } from '@/components';
import { CARD_THEMES } from '@/theme/cardThemes';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

const H = 150;

/** Kurva halus monoton (Fritsch–Carlson): tidak melewati nilai asli, jadi lonjakan saldo tidak tampak "turun dulu". */
function smooth(pts: [number, number][]) {
  const n = pts.length;
  if (n < 2) return n ? `M${pts[0]![0]},${pts[0]![1]}` : '';
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i]![0]);
  const m = pts.slice(1).map((p, i) => (p[1] - pts[i]![1]) / (dx[i] || 1));
  const t = pts.map((_, i) => (i === 0 ? m[0]! : i === n - 1 ? m[n - 2]! : m[i - 1]! * m[i]! <= 0 ? 0 : (m[i - 1]! + m[i]!) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i]! / m[i]!;
    const b = t[i + 1]! / m[i]!;
    const h = a * a + b * b;
    if (h > 9) {
      t[i] = (3 / Math.sqrt(h)) * a * m[i]!;
      t[i + 1] = (3 / Math.sqrt(h)) * b * m[i]!;
    }
  }
  let d = `M${pts[0]![0].toFixed(1)},${pts[0]![1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    const h = dx[i]! / 3;
    d += ` C${(x0 + h).toFixed(1)},${(y0 + t[i]! * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - t[i + 1]! * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

/** `start`: saldo sebelum hari pertama, supaya transaksi di hari pertama ikut terhitung sebagai perubahan. */
export function BalanceTrend({ points, start }: { points: { label: string; value: number }[]; start?: number }) {
  // Garis mengikuti warna kartu saldo yang dipilih di Pengaturan.
  const LINE = CARD_THEMES[useTheme().cardTheme].accent;
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const reduced = useReducedMotion();
  const reveal = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (width && !reduced) reveal.value = withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) });
  }, [width, reduced, reveal]);
  const clip = useAnimatedStyle(() => ({ width: width * reveal.value }));

  if (!points.length) return null;
  const last = points[points.length - 1]!.value;
  const change = last - (start ?? points[0]!.value);
  const values = points.map((p) => p.value);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const span = maxV - minV || Math.max(1, Math.abs(maxV) * 0.1);
  const lo = minV - span * 0.2;
  const hi = maxV + span * 0.2;
  // Sisakan ruang di kanan supaya titik terakhir tidak terpotong tepi grafik.
  const x = (i: number) => (points.length === 1 ? width / 2 : (i / (points.length - 1)) * (width - 9));
  const y = (v: number) => 10 + (1 - (v - lo) / (hi - lo)) * (H - 20);
  const pts = points.map((p, i) => [x(i), y(p.value)] as [number, number]);
  const line = smooth(pts);
  const a = active ?? points.length - 1;
  const ax = x(a);
  const bubbleLeft = Math.min(Math.max(ax - 70, 0), Math.max(0, width - 140));

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text variant="label" style={{ color: '#A4A9B5' }}>
            Tren saldo
          </Text>
          <Text variant="heading" style={{ color: '#fff' }} numberOfLines={1} fitChars={14}>
            {formatRupiah(last)}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: change >= 0 ? 'rgba(52,199,123,0.18)' : 'rgba(240,82,96,0.18)' }]}>
          <Text variant="tiny" weight="600" style={{ color: change >= 0 ? '#5FE09A' : '#FF8A95' }}>
            {formatRupiah(change, { sign: true })}
          </Text>
        </View>
      </View>
      <Text variant="tiny" style={{ color: '#7D8291', marginTop: -spacing.sm }}>
        Total saldo semua akun, perubahan sejak {points[0]!.label}
      </Text>

      <View style={{ height: H + 34 }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {width ? (
          <>
            <View style={[styles.bubble, { left: bubbleLeft, backgroundColor: LINE }]} pointerEvents="none">
              <Text variant="tiny" style={{ color: '#12141A' }}>
                {points[a]!.label}
              </Text>
              <Text variant="caption" weight="600" style={{ color: '#12141A' }} numberOfLines={1}>
                {formatRupiah(points[a]!.value)}
              </Text>
            </View>
            <View style={{ position: 'absolute', top: 34, left: 0, height: H, width }}>
              {[0, 0.5, 1].map((t) => (
                <View key={t} style={[styles.grid, { top: 10 + t * (H - 20) }]} />
              ))}
              <Animated.View style={[{ height: H, overflow: 'hidden' }, clip]}>
                <Svg width={width} height={H}>
                  <Defs>
                    <LinearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={LINE} stopOpacity={0.35} />
                      <Stop offset="1" stopColor={LINE} stopOpacity={0} />
                    </LinearGradient>
                  </Defs>
                  <Path d={`${line} L${x(points.length - 1)},${H} L${x(0)},${H} Z`} fill="url(#trendFill)" />
                  <Path d={line} stroke={LINE} strokeWidth={3} fill="none" strokeLinecap="round" />
                  <Line x1={ax} x2={ax} y1={0} y2={H} stroke="#fff" strokeOpacity={0.25} strokeDasharray="3 4" />
                  <Circle cx={ax} cy={y(points[a]!.value)} r={9} fill={LINE} fillOpacity={0.25} />
                  <Circle cx={ax} cy={y(points[a]!.value)} r={5} fill="#12141A" stroke={LINE} strokeWidth={3} />
                </Svg>
              </Animated.View>
              {/* Area sentuh: ketuk/geser untuk melihat saldo pada tanggal tertentu. */}
              <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
                {points.map((p, i) => (
                  <Pressable key={i} style={{ flex: 1 }} onPressIn={() => setActive(i)} onHoverIn={() => setActive(i)} accessibilityLabel={`${p.label}: ${formatRupiah(p.value)}`} />
                ))}
              </View>
            </View>
          </>
        ) : null}
      </View>
      <View style={styles.axis}>
        <Text variant="tiny" style={{ color: '#7D8291' }}>
          {points[0]!.label}
        </Text>
        <Text variant="tiny" style={{ color: '#7D8291' }}>
          {[minV, maxV].map((v) => currencySymbol() + formatRupiahShort(v)).join(' – ')}
        </Text>
        <Text variant="tiny" style={{ color: '#7D8291' }}>
          {points[points.length - 1]!.label}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#12141A', borderRadius: 20, padding: spacing.xl, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  bubble: { position: 'absolute', top: 0, width: 140, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, alignItems: 'center' },
  grid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.07)' },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
});
