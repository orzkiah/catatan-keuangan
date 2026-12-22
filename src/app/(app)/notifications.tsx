import { router, type Href } from 'expo-router';
import { AlertTriangle, BarChart3, BellOff, CalendarClock, PencilLine, PiggyBank, Receipt, Settings2, TrendingUp, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { maskAmountsInText } from '@shared/money';
import { Card, EmptyState, ErrorState, IconButton, IconTile, Loading, Screen, Text, useToast } from '@/components';
import { errorMessage, useApi } from '@/lib/auth';
import { useNotifications } from '@/features/data';
import { PrefsSheet } from '@/features/notifications/PrefsSheet';
import { invalidate } from '@/lib/query';
import type { AppNotification } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'baru saja';
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
}

export default function NotificationsScreen() {
  const api = useApi();
  const toast = useToast();
  const { colors } = useTheme();
  const { data, error, loading, refreshing, refetch } = useNotifications();
  const [prefsOpen, setPrefsOpen] = useState(false);
  const look = (n: AppNotification) => {
    switch (n.type) {
      case 'BUDGET_EXCEEDED':
        return { tone: colors.expense, Icon: AlertTriangle };
      case 'BUDGET_THRESHOLD':
        return { tone: colors.warning, Icon: TrendingUp };
      case 'BILL_DUE':
        return { tone: colors.warning, Icon: Receipt };
      case 'INSTALLMENT_UNPAID':
        return { tone: colors.expense, Icon: CalendarClock };
      case 'GOAL_BEHIND':
        return { tone: colors.saving, Icon: PiggyBank };
      case 'MONTHLY_SUMMARY':
        return { tone: colors.primaryText, Icon: BarChart3 };
      default:
        return { tone: colors.primaryText, Icon: PencilLine };
    }
  };

  const act = async (path: string, method: 'POST' | 'DELETE' = 'POST') => {
    try {
      await api(path, { method, body: method === 'POST' ? {} : undefined });
      invalidate(['notifications']);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const open = async (n: AppNotification) => {
    if (!n.read) await act(`/notifications/${n.id}/read`);
    if (n.link) router.push(n.link as Href);
  };

  return (
    <Screen
      title="Notifikasi"
      back
      maxWidth={720}
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={<IconButton icon={Settings2} variant="surface" accessibilityLabel="Atur notifikasi" onPress={() => setPrefsOpen(true)} testID="notif-prefs" />}
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={BellOff} title="Belum ada notifikasi" message="Peringatan anggaran, tagihan jatuh tempo, dan pengingat harian akan muncul di sini." />
        </Card>
      ) : null}
      {data?.unreadCount ? (
        <View style={styles.unread}>
          <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
            {data.unreadCount} belum dibaca
          </Text>
          <Pressable accessibilityRole="button" onPress={() => act('/notifications/read-all')} hitSlop={12}>
            <Text variant="label" color="primary">
              Tandai semua dibaca
            </Text>
          </Pressable>
        </View>
      ) : null}
      {data && data.items.length ? (
        <Card padded={false}>
          {data.items.map((n, i) => {
            const { tone, Icon } = look(n);
            return (
              <View key={n.id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderColor: colors.border }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${n.read ? '' : 'Belum dibaca. '}${maskAmountsInText(n.title)}`}
                  onPress={() => open(n)}
                  style={({ pressed }) => [styles.main, pressed && { opacity: 0.6 }]}
                >
                  <View>
                    <IconTile icon={Icon} color={tone} />
                    {!n.read ? <View style={[styles.dot, { backgroundColor: colors.danger, borderColor: colors.surface }]} /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text weight={n.read ? '500' : '600'}>{maskAmountsInText(n.title)}</Text>
                    <Text variant="caption" color="textMuted">
                      {maskAmountsInText(n.body)}
                    </Text>
                    <Text variant="tiny" weight="400" color="textFaint">
                      {timeAgo(n.createdAt)}
                    </Text>
                  </View>
                </Pressable>
                <IconButton icon={X} size={36} accessibilityLabel={`Hapus notifikasi ${n.title}`} variant="plain" color={colors.textFaint} onPress={() => act(`/notifications/${n.id}`, 'DELETE')} />
              </View>
            );
          })}
        </Card>
      ) : null}
      <PrefsSheet visible={prefsOpen} onClose={() => setPrefsOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  unread: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.sm },
  main: { flex: 1, flexDirection: 'row', gap: spacing.md },
  dot: { position: 'absolute', top: -2, right: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
