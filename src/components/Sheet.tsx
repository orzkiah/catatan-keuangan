import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { IconButton } from './Button';
import { Text } from './Text';
import { ToastHost } from './Toast';

/**
 * Panel modal: bottom sheet di HP, dialog di tengah layar pada tablet/desktop.
 * Dipakai untuk form, detail transaksi, pemilih, dan konfirmasi.
 */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 520,
  scroll = true,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: number;
  scroll?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const { isPhone } = useBreakpoint();
  const insets = useSafeAreaInsets();

  const Body = scroll ? ScrollView : View;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isPhone ? 'slide' : 'fade'}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        style={[styles.root, { justifyContent: isPhone ? 'flex-end' : 'center' }]}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup"
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          style={[
            styles.panel,
            {
              backgroundColor: colors.surface,
              maxWidth: isPhone ? undefined : maxWidth,
              width: isPhone ? '100%' : '92%',
              borderRadius: isPhone ? 0 : radius.xl,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              maxHeight: isPhone ? '92%' : '88%',
              paddingBottom: isPhone ? Math.max(insets.bottom, spacing.lg) : spacing.lg,
            },
          ]}
        >
          {isPhone ? <View style={[styles.handle, { backgroundColor: colors.border }]} /> : null}
          {title ? (
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text variant="subheading" accessibilityRole="header">
                  {title}
                </Text>
                {subtitle ? (
                  <Text variant="caption" color="textMuted">
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <IconButton icon={X} onPress={onClose} accessibilityLabel="Tutup" size={40} />
            </View>
          ) : null}
          <Body
            style={scroll ? { flexGrow: 0 } : undefined}
            contentContainerStyle={scroll ? styles.body : undefined}
            keyboardShouldPersistTaps="handled"
          >
            {scroll ? children : <View style={styles.body}>{children}</View>}
          </Body>
          {footer ? <View style={[styles.footer, { borderTopColor: colors.border }]}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
      <ToastHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center' },
  panel: { overflow: 'hidden', boxShadow: '0px 12px 40px rgba(0,0,0,0.25)' },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: spacing.sm },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  body: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
