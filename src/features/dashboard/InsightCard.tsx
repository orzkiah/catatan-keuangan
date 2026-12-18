import { Lightbulb, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { Card, Text } from '@/components';
import type { Insight } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type Line = { text: string; tone: 'good' | 'bad' | 'info' };

/** Kalimat ringkasan dari angka mentah server (nominal ikut disamarkan bila mode sembunyikan aktif). */
function lineOf(i: Insight): Line {
  switch (i.kind) {
    case 'expense_total':
      return { text: `Pengeluaran ${i.pct > 0 ? 'naik' : 'turun'} ${Math.abs(i.pct)}% dibanding periode lalu (${formatRupiah(i.previous)} → ${formatRupiah(i.current)}).`, tone: i.pct > 0 ? 'bad' : 'good' };
    case 'category_up':
      return { text: `${i.category} naik ${i.pct}%: ${formatRupiah(i.current)} dari ${formatRupiah(i.previous)}.`, tone: 'bad' };
    case 'category_new':
      return { text: `Pengeluaran baru di ${i.category}: ${formatRupiah(i.current)} (periode lalu belum ada).`, tone: 'bad' };
    case 'category_down':
      if (!i.current) return { text: `Belum ada pengeluaran ${i.category} periode ini (periode lalu ${formatRupiah(i.previous)}).`, tone: 'good' };
      return { text: `${i.category} turun ${Math.abs(i.pct)}%: ${formatRupiah(i.current)} dari ${formatRupiah(i.previous)}.`, tone: 'good' };
    case 'top_category':
      return { text: `Terbesar: ${i.category}, ${i.share}% dari pengeluaran (${formatRupiah(i.current)}).`, tone: 'info' };
    case 'projection':
      return {
        text: `Dengan pola sekarang, pengeluaran bulan ini diperkirakan ${formatRupiah(i.projected)}${i.income ? (i.projected > i.income ? ' — melebihi pemasukan.' : ' — masih di bawah pemasukan.') : '.'}`,
        tone: i.income && i.projected > i.income ? 'bad' : 'info',
      };
  }
}

export function InsightCard({ items }: { items: Insight[] }) {
  const { colors } = useTheme();
  if (!items.length) return null;
  const look: Record<Line['tone'], { Icon: LucideIcon; color: string }> = {
    good: { Icon: TrendingDown, color: colors.income },
    bad: { Icon: TrendingUp, color: colors.expense },
    info: { Icon: Lightbulb, color: colors.primary },
  };
  return (
    <Card style={{ gap: spacing.md, marginBottom: spacing.lg }}>
      <Text weight="600">Ringkasan otomatis</Text>
      {items.map((i, idx) => {
        const l = lineOf(i);
        const { Icon, color } = look[l.tone];
        return (
          <View key={idx} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
            <Icon size={16} color={color} style={{ marginTop: 3 }} />
            <Text variant="caption" style={{ flex: 1 }}>
              {l.text}
            </Text>
          </View>
        );
      })}
    </Card>
  );
}
