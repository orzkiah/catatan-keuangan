// Tampilan kalender: grid bulan, daftar minggu, dan timeline hari. Data selalu dari /calendar (database),
// komponen ini hanya menyusun tampilannya.
import { Clock, StickyNote } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DAYS_ID, DAYS_SHORT_ID, dayOfWeek, formatShort, monthGrid } from '@shared/dates';
import { formatRupiah, formatRupiahShort } from '@shared/money';
import { Text } from '@/components';
import { formatTxAmount, useTxVisual } from '@/features/transactions/TxRow';
import type { CalendarData, CalendarDay, CalendarSchedule, Transaction } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export type CalMode = 'day' | 'week' | 'month';
const WEEK_HEAD = [1, 2, 3, 4, 5, 6, 0].map((i) => DAYS_SHORT_ID[i]);

/** Warna jadwal: oranye tagihan & cicilan, ungu tabungan, hijau pemasukan, biru transfer. */
export function useScheduleColor() {
  const { colors } = useTheme();
  return (s: Pick<CalendarSchedule, 'tone' | 'status'>) =>
    s.status === 'PAID' ? colors.textFaint : s.tone === 'bill' ? colors.warning : s.tone === 'saving' ? colors.saving : s.tone === 'income' ? colors.income : colors.transfer;
}

type DayMaps = { days: Map<string, CalendarDay>; schedules: Map<string, CalendarSchedule[]> };
export function indexCalendar(data: CalendarData | undefined): DayMaps {
  const days = new Map((data?.days ?? []).map((d) => [d.date, d]));
  const schedules = new Map<string, CalendarSchedule[]>();
  for (const s of data?.schedules ?? []) schedules.set(s.date, [...(schedules.get(s.date) ?? []), s]);
  return { days, schedules };
}

function cellLabel(d: string, day: CalendarDay | undefined, sch: CalendarSchedule[]) {
  const parts = [`${DAYS_ID[dayOfWeek(d)]} ${formatShort(d)}`];
  if (day?.income) parts.push(`pemasukan ${formatRupiah(day.income)}`);
  if (day?.expense) parts.push(`pengeluaran ${formatRupiah(day.expense)}`);
  if (day?.count) parts.push(`${day.count} transaksi`);
  if (sch.length) parts.push(`${sch.length} jadwal`);
  return parts.join(', ');
}

// ---------- Bulan ----------
export function MonthGrid({
  anchor,
  selected,
  today,
  maps,
  compact,
  onSelect,
}: {
  anchor: string;
  selected: string;
  today: string;
  maps: DayMaps;
  compact: boolean;
  onSelect: (d: string) => void;
}) {
  const { colors } = useTheme();
  const schColor = useScheduleColor();
  const [hover, setHover] = useState<string | null>(null);
  const month = anchor.slice(0, 7);
  const cells = monthGrid(anchor);
  // Baris ke-6 disembunyikan bila seluruhnya bulan berikutnya.
  const rows = cells.slice(35).every((d) => d.slice(0, 7) !== month) ? 5 : 6;

  return (
    <View accessibilityRole="grid" accessibilityLabel="Kalender bulanan">
      <View style={styles.headRow}>
        {WEEK_HEAD.map((h, i) => (
          <Text key={h} variant="tiny" color={i >= 5 ? 'expense' : 'textFaint'} align="center" style={{ flex: 1 }} weight="700">
            {h}
          </Text>
        ))}
      </View>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={styles.weekRow}>
          {cells.slice(r * 7, r * 7 + 7).map((d) => {
            const inMonth = d.slice(0, 7) === month;
            const day = inMonth ? maps.days.get(d) : undefined;
            const sch = inMonth ? (maps.schedules.get(d) ?? []) : [];
            const isSel = d === selected;
            const isToday = d === today;
            const showTip = !compact && hover === d && (day?.count || sch.length);
            return (
              <Pressable
                key={d}
                testID={`cal-day-${d}`}
                accessibilityRole="button"
                accessibilityState={{ selected: isSel }}
                accessibilityLabel={cellLabel(d, day, sch)}
                disabled={!inMonth}
                onPress={() => onSelect(d)}
                onHoverIn={() => setHover(d)}
                onHoverOut={() => setHover((h) => (h === d ? null : h))}
                style={({ hovered }) => [
                  styles.cell,
                  compact ? styles.cellCompact : styles.cellWide,
                  {
                    borderColor: isSel ? colors.primary : colors.border,
                    backgroundColor: isSel ? colors.primarySoft : hovered && inMonth ? colors.surfaceAlt : colors.surface,
                    opacity: inMonth ? 1 : 0.35,
                    zIndex: showTip ? 5 : 0,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: compact ? 'center' : 'space-between' }}>
                  <View style={[styles.dayNum, isToday && { backgroundColor: colors.primary }]}>
                    <Text variant="caption" weight={isToday || isSel ? '800' : '600'} style={{ color: isToday ? colors.onPrimary : isSel ? colors.primary : colors.text }}>
                      {Number(d.slice(8))}
                    </Text>
                  </View>
                  {!compact && day?.count ? (
                    <Text variant="tiny" color="textFaint">
                      {day.count} trx
                    </Text>
                  ) : null}
                </View>
                {compact ? (
                  <View style={styles.dots}>
                    {day?.income ? <View style={[styles.dot, { backgroundColor: colors.income }]} /> : null}
                    {day?.expense ? <View style={[styles.dot, { backgroundColor: colors.expense }]} /> : null}
                    {day?.transfer ? <View style={[styles.dot, { backgroundColor: colors.transfer }]} /> : null}
                    {sch.slice(0, 2).map((s) => (
                      <View key={s.id} style={[styles.dot, styles.dotRing, { borderColor: schColor(s) }]} />
                    ))}
                  </View>
                ) : (
                  <View style={{ gap: 1, marginTop: 2 }}>
                    {day?.income ? (
                      <Text variant="tiny" numberOfLines={1} style={{ color: colors.income }} weight="700">
                        +{formatRupiahShort(day.income)}
                      </Text>
                    ) : null}
                    {day?.expense ? (
                      <Text variant="tiny" numberOfLines={1} style={{ color: colors.expense }} weight="700">
                        -{formatRupiahShort(day.expense)}
                      </Text>
                    ) : null}
                    {sch.slice(0, 1).map((s) => (
                      <View key={s.id} style={[styles.chip, { backgroundColor: schColor(s) + '1F' }]}>
                        <View style={[styles.chipDot, { backgroundColor: schColor(s) }]} />
                        <Text variant="tiny" numberOfLines={1} style={{ color: schColor(s), flexShrink: 1 }}>
                          {s.title}
                        </Text>
                      </View>
                    ))}
                    {sch.length > 1 ? (
                      <Text variant="tiny" color="textFaint">
                        +{sch.length - 1} jadwal
                      </Text>
                    ) : null}
                  </View>
                )}
                {showTip ? <Popover day={day} schedules={sch} /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Popover saat kursor di atas tanggal (desktop): rincian tambahan tanpa membuat sel penuh. */
function Popover({ day, schedules }: { day?: CalendarDay; schedules: CalendarSchedule[] }) {
  const { colors } = useTheme();
  const schColor = useScheduleColor();
  return (
    <View pointerEvents="none" style={[styles.popover, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {day?.count ? (
        <>
          <Line label="Pemasukan" value={formatRupiah(day.income)} color={colors.income} />
          <Line label="Pengeluaran" value={formatRupiah(day.expense)} color={colors.expense} />
          {day.transfer ? <Line label="Transfer" value={formatRupiah(day.transfer)} color={colors.transfer} /> : null}
          <Line label="Saldo akhir" value={formatRupiah(day.closingBalance)} color={colors.text} />
        </>
      ) : null}
      {schedules.map((s) => (
        <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={[styles.chipDot, { backgroundColor: schColor(s) }]} />
          <Text variant="tiny" numberOfLines={1} style={{ flex: 1 }}>
            {s.title}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Line({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
      <Text variant="tiny" color="textMuted">
        {label}
      </Text>
      <Text variant="tiny" weight="700" style={{ color }}>
        {value}
      </Text>
    </View>
  );
}

// ---------- Minggu ----------
export function WeekView({
  data,
  maps,
  selected,
  today,
  wide,
  onSelect,
}: {
  data: CalendarData;
  maps: DayMaps;
  selected: string;
  today: string;
  wide: boolean;
  onSelect: (d: string) => void;
}) {
  const { colors } = useTheme();
  const schColor = useScheduleColor();
  const max = Math.max(1, ...data.days.map((d) => Math.max(d.income, d.expense)));
  return (
    <View style={wide ? { flexDirection: 'row', gap: spacing.sm } : { gap: spacing.sm }}>
      {data.days.map((d) => {
        const sch = maps.schedules.get(d.date) ?? [];
        const isSel = d.date === selected;
        const isToday = d.date === today;
        return (
          <Pressable
            key={d.date}
            testID={`cal-day-${d.date}`}
            accessibilityRole="button"
            accessibilityState={{ selected: isSel }}
            accessibilityLabel={cellLabel(d.date, d, sch)}
            onPress={() => onSelect(d.date)}
            style={({ hovered }) => [
              styles.weekCard,
              wide ? { flex: 1, minWidth: 0 } : { flexDirection: 'row', alignItems: 'center' },
              { borderColor: isSel ? colors.primary : colors.border, backgroundColor: isSel ? colors.primarySoft : hovered ? colors.surfaceAlt : colors.surface },
            ]}
          >
            <View style={wide ? { gap: 2 } : { width: 58, gap: 2 }}>
              <Text variant="tiny" color={isToday ? 'primary' : 'textFaint'} weight="700">
                {DAYS_SHORT_ID[dayOfWeek(d.date)].toUpperCase()}
              </Text>
              <View style={[styles.dayNum, { width: 34, height: 34 }, isToday && { backgroundColor: colors.primary }]}>
                <Text weight="800" style={{ color: isToday ? colors.onPrimary : colors.text }}>
                  {Number(d.date.slice(8))}
                </Text>
              </View>
            </View>
            <View style={{ flex: wide ? undefined : 1, gap: 4, minWidth: 0, marginTop: wide ? spacing.sm : 0 }}>
              <Bar value={d.income} max={max} color={colors.income} label={`+${formatRupiahShort(d.income)}`} />
              <Bar value={d.expense} max={max} color={colors.expense} label={`-${formatRupiahShort(d.expense)}`} />
              <Text variant="tiny" color="textMuted" numberOfLines={1}>
                {d.count} transaksi{d.pendingCount ? ` · ${d.pendingCount} tertunda` : ''}
              </Text>
              <Text variant="tiny" color="textFaint" numberOfLines={1}>
                Saldo {formatRupiahShort(d.closingBalance)}
              </Text>
              {sch.length ? (
                <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                  {sch.slice(0, 3).map((s) => (
                    <View key={s.id} style={[styles.chip, { backgroundColor: schColor(s) + '1F', maxWidth: '100%' }]}>
                      <View style={[styles.chipDot, { backgroundColor: schColor(s) }]} />
                      <Text variant="tiny" numberOfLines={1} style={{ color: schColor(s), flexShrink: 1 }}>
                        {s.title}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function Bar({ value, max, color, label }: { value: number; max: number; color: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
        <View style={{ width: `${(value / max) * 100}%`, height: '100%', backgroundColor: color, borderRadius: 3 }} />
      </View>
      <Text variant="tiny" weight="700" numberOfLines={1} style={{ color: value ? color : colors.textFaint, minWidth: 48, textAlign: 'right' }}>
        {value ? label : '–'}
      </Text>
    </View>
  );
}

// ---------- Hari: timeline per jam ----------
export function DayTimeline({ transactions, onOpen }: { transactions: Transaction[]; onOpen: (t: Transaction) => void }) {
  const { colors } = useTheme();
  if (!transactions.length)
    return (
      <Text color="textMuted" align="center" style={{ paddingVertical: spacing.xl }}>
        Tidak ada transaksi pada hari ini.
      </Text>
    );
  return (
    <View>
      {transactions.map((t, i) => (
        <View key={t.id} style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ width: 46, alignItems: 'flex-end', paddingTop: spacing.md }}>
            <Text variant="caption" weight="700" color="textMuted">
              {t.time}
            </Text>
          </View>
          <View style={{ alignItems: 'center', width: 14 }}>
            <View style={[styles.rail, { backgroundColor: i === 0 ? 'transparent' : colors.border, height: spacing.md + 4 }]} />
            <TimelineDot t={t} />
            <View style={[styles.rail, { flex: 1, backgroundColor: i === transactions.length - 1 ? 'transparent' : colors.border }]} />
          </View>
          <TimelineCard t={t} onPress={() => onOpen(t)} />
        </View>
      ))}
    </View>
  );
}

function TimelineDot({ t }: { t: Transaction }) {
  const v = useTxVisual(t);
  return <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: v.color }} />;
}

function TimelineCard({ t, onPress }: { t: Transaction; onPress: () => void }) {
  const { colors } = useTheme();
  const v = useTxVisual(t);
  const cat = t.type === 'TRANSFER' ? `${t.account.name} → ${t.toAccount?.name ?? ''}` : [t.category?.name, t.subcategory?.name].filter(Boolean).join(' › ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.time} ${t.name}, ${formatTxAmount(t)}`}
      onPress={onPress}
      style={({ hovered, pressed }) => [styles.tlCard, { borderColor: colors.border, backgroundColor: hovered || pressed ? colors.surfaceAlt : colors.surface }]}
    >
      <View style={[styles.tlIcon, { backgroundColor: v.iconColor + '1F' }]}>
        <v.Icon size={18} color={v.iconColor} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text weight="700" numberOfLines={1}>
          {t.name}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {cat || 'Penyesuaian saldo'} · {t.type === 'TRANSFER' ? 'Transfer' : t.account.name}
        </Text>
        {t.note ? (
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            <StickyNote size={12} color={colors.textFaint} />
            <Text variant="tiny" color="textFaint" numberOfLines={2} style={{ flex: 1 }}>
              {t.note}
            </Text>
          </View>
        ) : null}
        {t.status === 'PENDING' ? (
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            <Clock size={12} color={colors.warning} />
            <Text variant="tiny" style={{ color: colors.warning }}>
              Tertunda — belum dihitung
            </Text>
          </View>
        ) : null}
      </View>
      <Text weight="800" style={{ color: v.color }} numberOfLines={1}>
        {formatTxAmount(t)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', marginBottom: spacing.xs },
  weekRow: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  cell: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: radius.sm, padding: 4 },
  cellCompact: { height: 54, alignItems: 'center' },
  cellWide: { minHeight: 96, padding: 6 },
  dayNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 3, marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotRing: { backgroundColor: 'transparent', borderWidth: 1.5 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4 },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  popover: {
    position: 'absolute',
    top: '100%',
    left: 0,
    width: 210,
    marginTop: 4,
    padding: spacing.sm,
    gap: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    boxShadow: '0px 8px 24px rgba(27,37,89,0.16)',
  },
  weekCard: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
  rail: { width: 2 },
  tlCard: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, minWidth: 0 },
  tlIcon: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
