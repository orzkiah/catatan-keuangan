// Grafik ringan berbasis SVG (jalan di Android, iOS, web). Setiap grafik punya legenda & label teks,
// dan titik/batang bisa disentuh untuk melihat nilai (tooltip sederhana).
import { useId, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { formatRupiah, formatRupiahShort } from '@shared/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { Text } from './Text';

function useWidth(initial = 300) {
  const [w, setW] = useState(initial);
  return { width: w, onLayout: (e: LayoutChangeEvent) => setW(Math.max(160, Math.round(e.nativeEvent.layout.width))) };
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: i.color }} />
          <Text variant="caption" color="textMuted">
            {i.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Tooltip({ title, lines }: { title: string; lines: { label: string; value: string; color?: string }[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, padding: spacing.sm, marginTop: spacing.sm, gap: 2 }} accessibilityLiveRegion="polite">
      <Text variant="label">{title}</Text>
      {lines.map((l) => (
        <View key={l.label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
          <Text variant="caption" color="textMuted">
            {l.label}
          </Text>
          <Text variant="caption" weight="700" style={l.color ? { color: l.color } : undefined}>
            {l.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Batang berkelompok (mis. pemasukan vs pengeluaran per bulan). */
export function GroupedBarChart({
  data,
  series,
  height = 190,
}: {
  data: { label: string; values: number[] }[];
  series: { label: string; color: string }[];
  height?: number;
}) {
  const { colors } = useTheme();
  const { width, onLayout } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const peak = Math.max(0, ...data.flatMap((d) => d.values));
  const max = niceMax(peak);
  const padL = 44;
  const padB = 24;
  const chartW = width - padL;
  const chartH = height - padB;
  const group = chartW / Math.max(1, data.length);
  const barW = Math.min(16, (group * 0.6) / series.length);
  const ticks = [0, 0.5, 1];
  // Batang rapat (mis. 31 hari): tulis label sebagian saja agar tanggal tidak bertumpuk. ±6,5 px per huruf.
  const every = Math.ceil((Math.max(0, ...data.map((d) => d.label.length)) * 6.5 + 2) / group);
  // id unik per grafik: di web, id gradien SVG berlaku untuk seluruh halaman.
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');

  return (
    <View onLayout={onLayout}>
      <Svg width={width} height={height}>
        <Defs>
          {/* Batang memudar sedikit ke bawah: memberi kedalaman tanpa mengubah warna seri. */}
          {series.map((s, k) => (
            <LinearGradient key={k} id={`${gid}b${k}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={s.color} stopOpacity={1} />
              <Stop offset="1" stopColor={s.color} stopOpacity={0.55} />
            </LinearGradient>
          ))}
        </Defs>
        {ticks.map((t) => {
          const y = chartH - t * chartH + 4;
          return (
            <G key={t}>
              <Line x1={padL} x2={width} y1={y} y2={y} stroke={colors.border} strokeDasharray="4 4" />
            </G>
          );
        })}
        {data.map((d, i) => {
          const x0 = padL + i * group + (group - barW * series.length - 4 * (series.length - 1)) / 2;
          return (
            <G key={d.label}>
              {d.values.map((v, s) => {
                const h = Math.max(v > 0 ? 3 : 0, (v / max) * (chartH - 8));
                return (
                  <Rect
                    key={s}
                    x={x0 + s * (barW + 4)}
                    y={chartH - h + 4}
                    width={barW}
                    height={h}
                    rx={Math.min(5, barW / 2)}
                    fill={`url(#${gid}b${s})`}
                    opacity={active === null || active === i ? 1 : 0.35}
                  />
                );
              })}
            </G>
          );
        })}
      </Svg>
      {/* Label sumbu sebagai Text agar memakai font aplikasi */}
      <View style={{ position: 'absolute', left: 0, top: 0, height: chartH, width: padL - 6, justifyContent: 'space-between', alignItems: 'flex-end' }} pointerEvents="none">
        {[...ticks].reverse().map((t) => (
          <Text key={t} variant="tiny" color="textFaint">
            {peak || !t ? formatRupiahShort(max * t) : ''}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', marginLeft: padL, marginTop: -padB + 6 }}>
        {data.map((d, i) => (
          <Pressable
            key={d.label}
            accessibilityRole="button"
            accessibilityLabel={`${d.label}: ${series.map((s, k) => `${s.label} ${formatRupiah(d.values[k] ?? 0)}`).join(', ')}`}
            onPress={() => setActive(active === i ? null : i)}
            style={{ width: group, alignItems: 'center', paddingTop: 2, marginTop: -chartH, height: chartH + padB - 6, justifyContent: 'flex-end' }}
          >
            {i % every === 0 ? (
              // Pembungkus lebih lebar dari batangnya, jadi label tidak ikut terpotong selebar batang.
              <View style={{ width: group * every, alignItems: 'center' }}>
                <Text variant="tiny" color={active === i ? 'primary' : 'textMuted'} weight={active === i ? '700' : '500'} numberOfLines={1}>
                  {d.label}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>
      {active !== null && data[active] ? (
        <Tooltip
          title={data[active].label}
          lines={series.map((s, k) => ({ label: s.label, value: formatRupiah(data[active]!.values[k] ?? 0), color: s.color }))}
        />
      ) : null}
    </View>
  );
}

/** Donat untuk komposisi (mis. pengeluaran per kategori). */
export function DonutChart({
  data,
  size = 168,
  centerLabel,
  centerValue,
}: {
  data: { label: string; value: number; color: string }[];
  size?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const { colors } = useTheme();
  const total = data.reduce((s, d) => s + d.value, 0);
  const stroke = 22;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <G transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceAlt} strokeWidth={stroke} fill="none" />
          {total > 0
            ? data.map((d) => {
                const len = (d.value / total) * c;
                const el = (
                  <Circle
                    key={d.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    stroke={d.color}
                    strokeWidth={stroke}
                    fill="none"
                    strokeDasharray={`${Math.max(0, len - 2)} ${c}`}
                    strokeDashoffset={-offset}
                  />
                );
                offset += len;
                return el;
              })
            : null}
        </G>
      </Svg>
      {centerLabel ? (
        <Text variant="tiny" color="textMuted">
          {centerLabel}
        </Text>
      ) : null}
      {centerValue ? (
        <Text variant="label" weight="800" numberOfLines={1} style={{ maxWidth: size - stroke * 2 - 8 }}>
          {centerValue}
        </Text>
      ) : null}
    </View>
  );
}

/** Garis area (mis. tren saldo). */
export function AreaLineChart({ points, height = 170, color }: { points: { label: string; value: number }[]; height?: number; color?: string }) {
  const { colors } = useTheme();
  const { width, onLayout } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const line = color ?? colors.primaryText;
  if (points.length === 0) return <View onLayout={onLayout} style={{ height }} />;
  const values = points.map((p) => p.value);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const span = maxV - minV || Math.max(1, Math.abs(maxV) * 0.1);
  const lo = minV - span * 0.15;
  const hi = maxV + span * 0.15;
  const padL = 48;
  const w = width - padL;
  const x = (i: number) => padL + (points.length === 1 ? w / 2 : (i / (points.length - 1)) * w);
  const y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (height - 16);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${path} L${x(points.length - 1)},${height} L${x(0)},${height} Z`;
  const a = active ?? points.length - 1;

  return (
    <View onLayout={onLayout}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={line} stopOpacity={0.28} />
            <Stop offset="1" stopColor={line} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {[0, 0.5, 1].map((t) => (
          <Line key={t} x1={padL} x2={width} y1={8 + t * (height - 16)} y2={8 + t * (height - 16)} stroke={colors.border} strokeDasharray="4 4" />
        ))}
        <Path d={area} fill="url(#area)" />
        <Path d={path} stroke={line} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Line x1={x(a)} x2={x(a)} y1={8} y2={height} stroke={line} strokeOpacity={0.3} />
        <Circle cx={x(a)} cy={y(points[a]!.value)} r={5} fill={colors.surface} stroke={line} strokeWidth={3} />
      </Svg>
      {/* Label di ketinggian nilai tertinggi & terendah yang sebenarnya, bukan batas gambar yang diberi ruang. */}
      <View style={{ position: 'absolute', left: 0, top: 0, height, width: padL - 6 }} pointerEvents="none">
        {[...new Set([maxV, minV])].map((v) => (
          <Text key={v} variant="tiny" color="textFaint" style={{ position: 'absolute', right: 0, top: y(v) - 8 }}>
            {formatRupiahShort(v)}
          </Text>
        ))}
      </View>
      {/* Area sentuh: geser/tekan untuk melihat nilai di titik tertentu */}
      <View style={{ position: 'absolute', left: padL, top: 0, right: 0, height, flexDirection: 'row' }}>
        {points.map((p, i) => (
          <Pressable key={i} style={{ flex: 1 }} onPressIn={() => setActive(i)} onHoverIn={() => setActive(i)} accessibilityLabel={`${p.label}: ${formatRupiah(p.value)}`} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginLeft: padL, marginTop: spacing.xs }}>
        <Text variant="tiny" color="textFaint">
          {points[0]!.label}
        </Text>
        <Text variant="label" style={{ color: line }}>
          {points[a]!.label}: {formatRupiah(points[a]!.value)}
        </Text>
        <Text variant="tiny" color="textFaint">
          {points[points.length - 1]!.label}
        </Text>
      </View>
    </View>
  );
}
