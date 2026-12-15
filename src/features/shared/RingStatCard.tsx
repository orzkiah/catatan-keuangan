// Kartu ringkasan: angka besar + cincin persentase + baris bawah (Anggaran, Tabungan).
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Card, Text } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

const SIZE = 104;
const STROKE = 10;

export function RingStatCard({
  label,
  badge,
  amount,
  amountColor,
  sub,
  pct,
  ringColor,
  ringLabel,
  footLabel,
  footValue,
  footRight,
}: {
  label: string;
  badge?: ReactNode;
  amount: string;
  amountColor?: string;
  sub: string;
  pct: number;
  ringColor: string;
  ringLabel: string;
  footLabel: string;
  footValue: string;
  footRight?: ReactNode;
}) {
  const { colors } = useTheme();
  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const fill = Math.max(0, Math.min(100, pct)) / 100;
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Text variant="caption" color="textMuted">
          {label}
        </Text>
        {badge}
      </View>
      <View style={[styles.row, { gap: spacing.lg }]}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="title" numberOfLines={1} fitChars={12} style={amountColor ? { color: amountColor } : undefined}>
            {amount}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={2}>
            {sub}
          </Text>
        </View>
        <View style={styles.ring} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} accessibilityLabel={ringLabel}>
          <Svg width={SIZE} height={SIZE} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} stroke={colors.surfaceAlt} strokeWidth={STROKE} fill="none" />
            {fill > 0 ? (
              <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} stroke={ringColor} strokeWidth={STROKE} fill="none" strokeLinecap="round" strokeDasharray={`${fill * c} ${c}`} />
            ) : null}
          </Svg>
          <Text variant="label" weight="700" numberOfLines={1}>
            {`${pct.toLocaleString('id-ID')}%`}
          </Text>
          <Text variant="tiny" color="textMuted">
            {ringLabel}
          </Text>
        </View>
      </View>
      <View style={[styles.row, styles.foot, { borderTopColor: colors.border }]}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Text variant="caption" color="textMuted">
            {footLabel}
          </Text>
          <Text weight="600" numberOfLines={1}>
            {footValue}
          </Text>
        </View>
        {footRight}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg, borderRadius: radius.xl, padding: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  ring: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.lg },
});
