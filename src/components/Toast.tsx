import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react-native';
import { createContext, useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { Text } from './Text';

export type ToastKind = 'success' | 'error' | 'info' | 'warning';
export type Toast = { id: number; kind: ToastKind; message: string };

export const ToastListContext = createContext<Toast[]>([]);

/** Dipasang di akar aplikasi dan di setiap Sheet: Modal selalu menutupi apa pun yang digambar di luarnya. */
export function ToastHost() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toasts = useContext(ToastListContext);
  const look: Record<ToastKind, { icon: typeof Info; color: string }> = {
    success: { icon: CheckCircle2, color: colors.income },
    error: { icon: XCircle, color: colors.expense },
    info: { icon: Info, color: colors.primaryText },
    warning: { icon: AlertTriangle, color: colors.warning },
  };
  return (
    // pointerEvents none: tombol di bawah pesan tetap bisa diketuk.
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + spacing.md }]}>
      {toasts.map((t) => {
        const s = look[t.kind];
        return (
          <View key={t.id} accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <s.icon size={18} color={s.color} />
            <Text variant="label" style={{ flex: 1 }}>
              {t.message}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    maxWidth: 480,
    width: '100%',
    boxShadow: '0px 8px 24px rgba(0,0,0,0.15)',
  },
});
