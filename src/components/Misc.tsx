import { AlertCircle, ChevronRight, Inbox, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, type ThemeColors } from '@/theme/tokens';
import { Button } from './Button';
import { Card } from './Card';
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
      style={{ height, borderRadius: height, backgroundColor: colors.border, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: height, backgroundColor: color ?? colors.primaryText }} />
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
      return { fg: colors.primaryText, bg: colors.primarySoft };
    default:
      return { fg: colors.textMuted, bg: colors.surfaceAlt };
  }
}

export function Badge({ label, tone = 'neutral', icon: Icon, dot, style }: { label: string; tone?: Tone; icon?: LucideIcon; dot?: boolean; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const c = toneColors(colors, tone);
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }, style]}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.fg }} /> : null}
      {Icon ? <Icon size={12} color={c.fg} strokeWidth={2.5} /> : null}
      <Text variant="tiny" weight="700" style={{ color: c.fg }}>
        {label}
      </Text>
    </View>
  );
}

/** Kotak ikon di awal baris/kartu: ukuran & sudut sama di semua layar. */
export function IconTile({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <View style={[styles.tile, { backgroundColor: color + '1F' }]}>
      <Icon size={18} color={color} strokeWidth={2} />
    </View>
  );
}

/** Pilihan kecil yang mengalir ke baris berikutnya (subkategori). */
export function Chip({ label, icon: Icon, active, role = 'button', accessibilityLabel, onPress }: { label: string; icon?: LucideIcon; active?: boolean; role?: 'button' | 'menuitem'; accessibilityLabel?: string; onPress: () => void }) {
  const { colors } = useTheme();
  const fg = active ? colors.onPrimary : Icon ? colors.primaryText : colors.text;
  return (
    <Pressable
      accessibilityRole={role}
      aria-selected={active}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.chip, { backgroundColor: active ? colors.primary : pressed ? colors.border : colors.surfaceAlt }]}
    >
      {Icon ? <Icon size={14} color={fg} strokeWidth={2.4} /> : null}
      <Text variant="label" weight={active ? '600' : '500'} style={{ color: fg, flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Baris hidup/mati: judul, keterangan singkat, dan saklar di kanan. */
export function SwitchRow({ title, hint, value, onChange, testID }: { title: string; hint?: string; value: boolean; onChange: (v: boolean) => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text weight="600">{title}</Text>
        {hint ? (
          <Text variant="caption" color="textMuted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.fieldBorder }}
        thumbColor="#FFFFFF"
        // Di web, warna tombol saat hidup diatur terpisah (bawaannya hijau toska).
        {...(Platform.OS === 'web' ? ({ activeThumbColor: '#FFFFFF' } as object) : null)}
        accessibilityLabel={title}
        testID={testID}
      />
    </View>
  );
}

export type InfoItem = { label: string; value: ReactNode; sub?: string; tone?: Tone; subTone?: Tone; onPress?: () => void };

/** Rincian "label · nilai" dalam satu kartu ringkas (detail transaksi, utang, tabungan, jadwal). Baris kosong dilewati. */
export function InfoList({ items, children }: { items: (InfoItem | null | false | undefined | '')[]; children?: ReactNode }) {
  const { colors } = useTheme();
  const rows = items.filter((i): i is InfoItem => !!i);
  if (!rows.length && !children) return null;
  return (
    <Card style={{ paddingVertical: spacing.xs }}>
      {rows.map((i, k) => (
        <Pressable key={i.label} disabled={!i.onPress} onPress={i.onPress} accessibilityRole={i.onPress ? 'button' : undefined} style={({ pressed }) => [styles.info, k > 0 && { borderTopWidth: 1, borderColor: colors.border }, pressed && { opacity: 0.6 }]}>
          <Text variant="caption" color="textMuted" style={{ lineHeight: 22, maxWidth: '45%' }}>
            {i.label}
          </Text>
          <View style={{ flex: 1, gap: 2 }}>
            {typeof i.value === 'string' ? (
              <Text weight="600" align="right" style={i.tone ? { color: toneColors(colors, i.tone).fg } : undefined}>
                {i.value}
              </Text>
            ) : (
              i.value
            )}
            {i.sub ? (
              <Text variant="tiny" color="textMuted" align="right" style={i.subTone ? { color: toneColors(colors, i.subTone).fg } : undefined}>
                {i.sub}
              </Text>
            ) : null}
          </View>
          {i.onPress ? <ChevronRight size={18} color={colors.textFaint} style={{ marginTop: 2 }} /> : null}
        </Pressable>
      ))}
      {children}
    </Card>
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
        <Icon size={28} color={colors.primaryText} />
      </View>
      <Text variant="subheading" align="center">
        {title}
      </Text>
      {message ? (
        <Text color="textMuted" align="center" style={{ maxWidth: 320 }}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} style={{ marginTop: spacing.sm }} /> : null}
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
      <ActivityIndicator color={colors.primaryText} />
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

/** Judul bagian. `tight` = di dalam wadah ber-gap: jarak atasnya sudah dari gap itu. */
export function SectionHeader({ title, action, tight }: { title: string; action?: ReactNode; tight?: boolean }) {
  return (
    <View style={[styles.section, tight && { marginTop: spacing.xs }]}>
      <Text variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </Text>
      {/* Tombol teks punya padding sendiri: digeser supaya tulisannya rata dengan tepi kartu. */}
      {action ? <View style={{ marginRight: -spacing.md }}>{action}</View> : null}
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
  section: { flexDirection: 'row', alignItems: 'center', minHeight: 32, marginTop: spacing.xxl, marginBottom: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.md, maxWidth: '100%' },
  tile: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: 48 },
  info: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.md },
});
