import { AlertCircle, Inbox, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, type ThemeColors } from '@/theme/tokens';
import { Button } from './Button';
import { Text } from './Text';

export function ProgressBar({
  value,
  color,
  height = 8,
  accessibilityLabel,
}: {
  /** 0–100; nilai di atas 100 ditampilkan penuh */
  value: number;
  color?: string;
  height?: number;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value) }}
      style={{ height, borderRadius: height, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: height, backgroundColor: color ?? colors.primary }} />
    </View>
  );
}

type Tone = 'income' | 'expense' | 'transfer' | 'warning' | 'saving' | 'primary' | 'neutral';

export function toneColors(colors: ThemeColors, tone: Tone) {
  switch (tone) {
    case 'income':
      return { fg: colors.income, bg: colors.incomeSoft };
    case 'expense':
      return { fg: colors.expense, bg: colors.expenseSoft };
    case 'transfer':
      return { fg: colors.transfer, bg: colors.transferSoft };
    case 'warning':
      return { fg: colors.warning, bg: colors.warningSoft };
    case 'saving':
      return { fg: colors.saving, bg: colors.savingSoft };
    case 'primary':
      return { fg: colors.primary, bg: colors.primarySoft };
    default:
      return { fg: colors.textMuted, bg: colors.surfaceAlt };
  }
}

export function Badge({ label, tone = 'neutral', icon: Icon, dot }: { label: string; tone?: Tone; icon?: LucideIcon; dot?: boolean }) {
  const { colors } = useTheme();
  const c = toneColors(colors, tone);
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.fg }} /> : null}
      {Icon ? <Icon size={12} color={c.fg} strokeWidth={2.5} /> : null}
      <Text variant="tiny" weight="700" style={{ color: c.fg }}>
        {label}
      </Text>
    </View>
  );
}

export function IconCircle({ icon: Icon, color, size = 42 }: { icon: LucideIcon; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color + '1F', alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={Math.round(size * 0.46)} color={color} strokeWidth={2.2} />
    </View>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: LucideIcon;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.primarySoft }]}>
        <Icon size={28} color={colors.primary} />
      </View>
      <Text variant="subheading" align="center">
        {title}
      </Text>
      {message ? (
        <Text color="textMuted" align="center" style={{ maxWidth: 320 }}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} size="sm" style={{ marginTop: spacing.sm }} /> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <EmptyState icon={AlertCircle} title="Gagal memuat data" message={message} actionLabel={onRetry ? 'Coba lagi' : undefined} onAction={onRetry} />
  );
}

export function Loading({ label = 'Memuat...' }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.loading} accessibilityLabel={label}>
      <ActivityIndicator color={colors.primary} />
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }, style]} />;
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </Text>
      {action}
    </View>
  );
}

export function Row({ children, gap = spacing.md, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  loading: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.xxxl },
  section: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.md },
});
