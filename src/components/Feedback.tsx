import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react-native';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

// Alert.alert bawaan React Native tidak berfungsi di web, jadi konfirmasi & toast dibuat sendiri
// agar perilakunya sama di Android, iOS, dan web.

type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
};
type ToastKind = 'success' | 'error' | 'info' | 'warning';
type Toast = { id: number; kind: ToastKind; message: string };

const ConfirmContext = createContext<((o: ConfirmOptions) => Promise<boolean>) | null>(null);
const ToastContext = createContext<((message: string, kind?: ToastKind) => void) | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const confirm = useCallback((o: ConfirmOptions) => {
    setConfirmState(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (result: boolean) => {
    resolver.current?.(result);
    resolver.current = null;
    setConfirmState(null);
  };

  const toast = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-2), { id, kind, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 5000 : 3000);
  }, []);

  const toastStyle: Record<ToastKind, { icon: typeof Info; color: string }> = {
    success: { icon: CheckCircle2, color: colors.income },
    error: { icon: XCircle, color: colors.expense },
    info: { icon: Info, color: colors.primaryText },
    warning: { icon: AlertTriangle, color: colors.warning },
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      <ToastContext.Provider value={toast}>
        {children}
        <Sheet
          visible={!!confirmState}
          onClose={() => close(false)}
          title={confirmState?.title}
          maxWidth={420}
          footer={
            <>
              <Button title={confirmState?.cancelLabel ?? 'Batal'} variant="outline" onPress={() => close(false)} style={{ flex: 1 }} />
              <Button
                testID="confirm-ok"
                title={confirmState?.confirmLabel ?? 'Ya, lanjutkan'}
                variant={confirmState?.destructive ? 'danger' : 'primary'}
                onPress={() => close(true)}
                style={{ flex: 1 }}
              />
            </>
          }
        >
          {confirmState?.message ? <Text color="textMuted">{confirmState.message}</Text> : null}
        </Sheet>
        <View pointerEvents="box-none" style={[styles.toastWrap, { top: insets.top + spacing.md }]}>
          {toasts.map((t) => {
            const s = toastStyle[t.kind];
            return (
              <View
                key={t.id}
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={[styles.toast, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <s.icon size={18} color={s.color} />
                <Text variant="label" style={{ flex: 1 }}>
                  {t.message}
                </Text>
              </View>
            );
          })}
        </View>
      </ToastContext.Provider>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm harus di dalam FeedbackProvider');
  return ctx;
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast harus di dalam FeedbackProvider');
  return ctx;
}

const styles = StyleSheet.create({
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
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
