import { PiggyBank, Plus, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, Screen, SectionHeader } from '@/components';
import { useSavings } from '@/features/data';
import { GoalCard } from '@/features/savings/GoalCard';
import { GoalForm } from '@/features/savings/forms';
import { RingStatCard } from '@/features/shared/RingStatCard';
import type { SavingsGoal } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export default function SavingsScreen() {
  const { data, error, loading, refreshing, refetch } = useSavings();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();
  const [formOpen, setFormOpen] = useState(false);

  const active = data?.items.filter((g) => g.status === 'ACTIVE') ?? [];
  const achieved = data?.items.filter((g) => g.status === 'ACHIEVED') ?? [];
  const archived = data?.items.filter((g) => g.status === 'ARCHIVED') ?? [];
  const pct = data && data.totalTarget > 0 ? Math.min(100, Math.round((data.totalCollected / data.totalTarget) * 1000) / 10) : 0;

  return (
    <Screen
      title="Tabungan"
      back
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={<Button title="Target" icon={Plus} size="sm" onPress={() => setFormOpen(true)} testID="goal-add" />}
    >
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}

      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={PiggyBank}
            title="Belum ada target tabungan"
            message="Buat target seperti dana darurat atau liburan. Setiap setoran dicatat sebagai transfer ke akun tabungan, sehingga saldo selalu cocok."
            actionLabel="Buat target"
            onAction={() => setFormOpen(true)}
          />
        </Card>
      ) : null}

      {data && data.items.length > 0 ? (
        <View style={{ gap: spacing.lg }}>
          <RingStatCard
            label="Total terkumpul"
            badge={<Badge dot label={`${data.activeCount} berjalan`} />}
            amount={formatRupiah(data.totalCollected)}
            sub={`dari total target ${formatRupiah(data.totalTarget)}`}
            pct={pct}
            ringColor={colors.primaryText}
            ringLabel="Tercapai"
            footLabel="Sisa target"
            footValue={formatRupiah(Math.max(0, data.totalTarget - data.totalCollected))}
            footRight={data.achievedCount ? <Badge label={`${data.achievedCount} tercapai`} tone="income" icon={Trophy} /> : undefined}
          />

          <GoalGroup title="Berjalan" goals={active} isDesktop={isDesktop} />
          <GoalGroup title="Tercapai" goals={achieved} isDesktop={isDesktop} />
          <GoalGroup title="Diarsipkan" goals={archived} isDesktop={isDesktop} />
        </View>
      ) : null}

      <GoalForm visible={formOpen} onClose={() => setFormOpen(false)} />
    </Screen>
  );
}

function GoalGroup({ title, goals, isDesktop }: { title: string; goals: SavingsGoal[]; isDesktop: boolean }) {
  if (goals.length === 0) return null;
  return (
    <View>
      <SectionHeader tight title={`${title} (${goals.length})`} />
      <View style={[{ gap: spacing.sm }, isDesktop && { flexDirection: 'row', flexWrap: 'wrap' }]}>
        {goals.map((g) => (
          <GoalCard key={g.id} g={g} style={isDesktop ? { flexBasis: '48%', flexGrow: 1 } : undefined} />
        ))}
      </View>
    </View>
  );
}

