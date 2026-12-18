import { router, type Href } from 'expo-router';
import { AlertTriangle, BarChart3, BellOff, CalendarClock, CheckCheck, PencilLine, PiggyBank, Receipt, Settings2, Trash2, TrendingUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { maskAmountsInText } from '@shared/money';
import { Button, Card, EmptyState, ErrorState, IconButton, Loading, Screen, Text, useToast } from '@/components';
import { errorMessage, useApi } from '@/lib/auth';
import { useNotifications } from '@/features/data';
import { PrefsSheet } from '@/features/notifications/PrefsSheet';
import { invalidate } from '@/lib/query';
import type { AppNotification } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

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
        return { tone: colors.primary, Icon: BarChart3 };
      default:
        return { tone: colors.primary, Icon: PencilLine };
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
      subtitle={data ? (data.unreadCount ? `${data.unreadCount} belum dibaca` : 'Semua sudah dibaca') : undefined}
      back
      maxWidth={720}
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {data?.unreadCount ? <Button title="Tandai dibaca" icon={CheckCheck} variant="ghost" size="sm" onPress={() => act('/notifications/read-all')} /> : null}
          <IconButton icon={Settings2} variant="surface" accessibilityLabel="Preferensi notifikasi" onPress={() => setPrefsOpen(true)} testID="notif-prefs" />
        </View>
      }
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={BellOff} title="Belum ada notifikasi" message="Peringatan anggaran, tagihan & cicilan jatuh tempo, target tabungan tertinggal, dan pengingat harian akan muncul di sini." />
        </Card>
      ) : null}
      {data && data.items.length ? (
        <Card padded={false} style={{ padding: spacing.xs }}>
          {data.items.map((n) => {
            const { tone, Icon } = look(n);
            return (
              <View key={n.id} style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${n.read ? '' : 'Belum dibaca. '}${maskAmountsInText(n.title)}`}
                  onPress={() => open(n)}
                  style={({ pressed, hovered }) => [styles.main, { backgroundColor: pressed || hovered ? colors.surfaceAlt : 'transparent' }]}
                >
                  <View style={[styles.icon, { backgroundColor: tone + '1F' }]}>
                    <Icon size={18} color={tone} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {!n.read ? <View style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
                      <Text weight={n.read ? '500' : '700'} style={{ flex: 1 }}>
                        {maskAmountsInText(n.title)}
                      </Text>
                    </View>
                    <Text variant="caption" color="textMuted">
                      {maskAmountsInText(n.body)}
                    </Text>
                    <Text variant="tiny" color="textFaint">
                      {timeAgo(n.createdAt)}
                    </Text>
                  </View>
                </Pressable>
                <IconButton icon={Trash2} accessibilityLabel={`Hapus notifikasi ${n.title}`} variant="plain" color={colors.textFaint} onPress={() => act(`/notifications/${n.id}`, 'DELETE')} />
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
  row: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 1, flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radius.md },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
