import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { formatShort } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Card, ProgressBar, Text } from '@/components';
import { iconByName } from '@/lib/icons';
import type { SavingsGoal } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** "5 Mar 2027" */
export const shortDate = (d: string) => `${formatShort(d)} ${d.slice(0, 4)}`;

export function GoalCard({ g, style }: { g: SavingsGoal; style?: object }) {
  const { colors } = useTheme();
  const ic = { Icon: iconByName(g.icon) };
  const behind = g.status === 'ACTIVE' && g.onTrack === false;
  return (
    <Card
      onPress={() => router.push({ pathname: '/goal/[id]', params: { id: g.id } })}
      style={[{ gap: spacing.sm, opacity: g.status === 'ARCHIVED' ? 0.7 : 1 }, style]}
      accessibilityLabel={`Target ${g.name}, ${g.percentage}% tercapai`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={[styles.icon, { backgroundColor: g.color + '1F' }]}>
          <ic.Icon size={20} color={g.color} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Text weight="600" numberOfLines={1} style={{ flex: 1 }}>
              {g.name}
            </Text>
            <Text weight="600" color={g.status === 'ACHIEVED' ? 'income' : 'text'}>
              {g.percentage.toLocaleString('id-ID')}%
            </Text>
          </View>
          <Text variant="caption" color="textMuted" numberOfLines={1} fitChars={36}>
            {`${formatRupiah(g.collected)} dari ${formatRupiah(g.targetAmount)}`}
          </Text>
        </View>
      </View>
      <ProgressBar value={g.percentage} color={g.status === 'ACHIEVED' ? colors.income : g.color} accessibilityLabel={`Progres ${g.name}`} />
      <Text variant="tiny" color={behind ? 'expense' : 'textFaint'} numberOfLines={2}>
        {goalHint(g)}
      </Text>
    </Card>
  );
}

/** Satu kalimat terpenting tentang target; rinciannya ada di halaman detail. */
function goalHint(g: SavingsGoal): string {
  if (g.status === 'ACHIEVED') return 'Target tercapai';
  if (g.status === 'ARCHIVED') return 'Diarsipkan';
  if (g.deadline && g.daysLeft !== null && g.daysLeft < 0) return `Tenggat ${shortDate(g.deadline)} terlewat`;
  if (g.deadline && g.onTrack === false && g.requiredPerMonth) return `Perlu ${formatRupiah(g.requiredPerMonth)}/bulan agar selesai ${shortDate(g.deadline)}`;
  if (g.estimatedDate) return `Perkiraan tercapai ${shortDate(g.estimatedDate)}`;
  if (g.deadline) return `Tenggat ${shortDate(g.deadline)}`;
  return 'Belum ada setoran 3 bulan terakhir';
}

const styles = StyleSheet.create({
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
