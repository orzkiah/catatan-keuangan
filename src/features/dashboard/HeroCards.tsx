// Kartu ringkasan teratas di Beranda: Total saldo (satu-satunya permukaan berwarna tema),
// lalu Pemasukan & Pengeluaran sebagai angka + perubahan vs periode lalu. Semua angka dari data dashboard asli.
import { Eye, EyeOff } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { Card, Text } from '@/components';
import { useAuth } from '@/lib/auth';
import type { Dashboard } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

const W = 'rgba(255,255,255,';

export function HeroCards({ d, isPhone }: { d: Dashboard; isPhone: boolean }) {
  const size = isPhone ? styles.phone : styles.wide;
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, v) => s + v, 0) / xs.length) : 0);
  return (
    <>
      <BalanceCard d={d} style={size} />
      <FlowCard
        title="Pemasukan"
        value={d.income}
        previous={d.comparison.income.previous}
        change={d.comparison.income.changePct}
        good="up"
        average={avg(d.charts.monthly.map((m) => m.income))}
        style={size}
      />
      <FlowCard
        title="Pengeluaran"
        value={d.expense}
        previous={d.comparison.expense.previous}
        change={d.comparison.expense.changePct}
        good="down"
        average={avg(d.charts.monthly.map((m) => m.expense))}
        style={size}
      />
    </>
  );
}

function BalanceCard({ d, style }: { d: Dashboard; style: object }) {
  const { hideAmounts, toggleHideAmounts } = useAuth();
  const EyeIcon = hideAmounts ? EyeOff : Eye;
  return (
    <Card tone="primary" padded={false} style={style} testID="card-balance">
      <View style={styles.inner}>
        <View style={styles.head}>
          <Text variant="label" style={{ color: W + '0.86)', flex: 1 }}>
            Total saldo
          </Text>
          <Text variant="tiny" style={{ color: W + '0.72)' }}>
            Hari ini
          </Text>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Sembunyikan nominal"
            aria-checked={hideAmounts}
            onPress={toggleHideAmounts}
            hitSlop={10}
            style={({ pressed }) => [styles.eye, { backgroundColor: W + (pressed ? '0.24)' : '0.14)') }]}
            testID="toggle-hide-amounts"
          >
            <EyeIcon size={16} color="#fff" />
          </Pressable>
        </View>
        <Text variant="title" style={{ color: '#fff' }} numberOfLines={1} fitChars={11}>
          {formatRupiah(d.totalBalance)}
        </Text>
        <View style={[styles.table, { borderColor: W + '0.24)' }]}>
          <TableRow label="Arus bersih" value={formatRupiah(d.net, { sign: true })} light />
          <TableRow label="Tabungan" value={formatRupiah(d.totalSavings)} light />
        </View>
      </View>
    </Card>
  );
}

function FlowCard({
  title,
  value,
  previous,
  change,
  good,
  average,
  style,
}: {
  title: string;
  value: number;
  previous: number;
  change: number | null;
  good: 'up' | 'down';
  average: number;
  style: object;
}) {
  const { colors } = useTheme();
  const positive = change !== null && change >= 0;
  const isGood = change === null ? null : good === 'up' ? positive : !positive;
  const tone = isGood === null ? colors.textMuted : isGood ? colors.income : colors.expense;
  return (
    <Card padded={false} style={style}>
      <View style={styles.inner}>
        <View style={styles.head}>
          <Text variant="label" color="textMuted" style={{ flex: 1 }}>
            {title}
          </Text>
          {change !== null ? (
            <Text variant="tiny" style={{ color: tone }}>
              {`${positive ? '+' : ''}${change.toLocaleString('id-ID')}% vs periode lalu`}
            </Text>
          ) : null}
        </View>
        <Text variant="title" numberOfLines={1} fitChars={11}>
          {formatRupiah(value)}
        </Text>
        <View style={[styles.table, { borderColor: colors.border }]}>
          <TableRow label="Periode lalu" value={change === null && previous === 0 ? 'Belum ada data' : formatRupiah(previous)} />
          <TableRow label="Rata-rata 6 bulan" value={formatRupiah(average)} />
        </View>
      </View>
    </Card>
  );
}

function TableRow({ label, value, light }: { label: string; value: string; light?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.tr}>
      <Text variant="tiny" style={{ flex: 1, color: light ? W + '0.78)' : colors.textMuted }} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="caption" weight="500" style={{ color: light ? '#fff' : colors.text }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  phone: { width: 280 },
  wide: { flex: 1, minWidth: 0 },
  inner: { padding: spacing.xl, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  eye: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  // Garis total ala buku kas: hairline di atas baris rincian.
  table: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md, gap: spacing.sm },
  tr: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
