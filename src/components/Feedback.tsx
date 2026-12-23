import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { ToastHost, ToastListContext, type Toast, type ToastKind } from './Toast';

// Alert.alert bawaan React Native tidak berfungsi di web, jadi konfirmasi & toast dibuat sendiri
// agar perilakunya sama di Android, iOS, dan web.

type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
};

const ConfirmContext = createContext<((o: ConfirmOptions) => Promise<boolean>) | null>(null);
const ToastContext = createContext<((message: string, kind?: ToastKind) => void) | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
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

  return (
    <ConfirmContext.Provider value={confirm}>
      <ToastContext.Provider value={toast}>
        <ToastListContext.Provider value={toasts}>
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
          <ToastHost />
        </ToastListContext.Provider>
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
