// Tampilan kalender: grid bulan dan daftar minggu. Data selalu dari /calendar (database),
// komponen ini hanya menyusun tampilannya.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DAYS_ID, DAYS_SHORT_ID, dayOfWeek, formatShort, monthGrid } from '@shared/dates';
import { formatRupiah, formatRupiahShort } from '@shared/money';
import { Text } from '@/components';
import type { CalendarData, CalendarDay, CalendarSchedule } from '@/lib/types';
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
        {WEEK_HEAD.map((h) => (
          <Text key={h} variant="tiny" color="textMuted" align="center" style={{ flex: 1 }}>
            {h}
          </Text>
        ))}
      </View>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={compact ? { flexDirection: 'row' } : styles.weekRow}>
          {cells.slice(r * 7, r * 7 + 7).map((d) => {
            const inMonth = d.slice(0, 7) === month;
            const day = inMonth ? maps.days.get(d) : undefined;
            const sch = inMonth ? (maps.schedules.get(d) ?? []) : [];
            const isSel = d === selected;
            const isToday = d === today;
            const showTip = !compact && hover === d && (day?.count || sch.length);
            // HP: angka saja, tanpa kotak. Pilihan = bulatan penuh, hari ini = lingkaran (lebar: hari ini = bulatan penuh, pilihan = kotaknya).
            const filled = compact ? isSel : isToday;
            const ring = compact && isToday && !isSel;
            return (
              <Pressable
                key={d}
                testID={`cal-day-${d}`}
                accessibilityRole="button"
                aria-selected={isSel}
                accessibilityLabel={cellLabel(d, day, sch)}
                disabled={!inMonth}
                onPress={() => onSelect(d)}
                onHoverIn={() => setHover(d)}
                onHoverOut={() => setHover((h) => (h === d ? null : h))}
                style={({ hovered, pressed }) => [
                  { opacity: !inMonth ? 0.35 : pressed ? 0.6 : 1 },
                  compact
                    ? styles.cellCompact
                    : [
                        styles.cellWide,
                        {
                          borderColor: isSel ? colors.primaryText : colors.border,
                          backgroundColor: isSel ? colors.primarySoft : hovered && inMonth ? colors.surfaceAlt : colors.surface,
                          zIndex: showTip ? 5 : 0,
                        },
                      ],
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: compact ? 'center' : 'space-between' }}>
                  <View style={[styles.dayNum, compact && styles.dayNumCompact, filled && { backgroundColor: colors.primary }, ring && { borderWidth: 1.5, borderColor: colors.primaryText }]}>
                    <Text variant={compact ? 'body' : 'caption'} weight={isToday || isSel ? '600' : compact ? '400' : '600'} style={{ color: filled ? colors.onPrimary : isToday || isSel ? colors.primaryText : colors.text }}>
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
  return (
    <View style={wide ? { flexDirection: 'row', gap: spacing.sm } : undefined}>
      {data.days.map((d) => {
        const sch = maps.schedules.get(d.date) ?? [];
        const isSel = d.date === selected;
        const isToday = d.date === today;
        return (
          <Pressable
            key={d.date}
            testID={`cal-day-${d.date}`}
            accessibilityRole="button"
            aria-selected={isSel}
            accessibilityLabel={cellLabel(d.date, d, sch)}
            onPress={() => onSelect(d.date)}
            style={({ hovered, pressed }) => [
              wide ? styles.weekCard : styles.weekLine,
              { borderColor: wide && isSel ? colors.primaryText : colors.border, backgroundColor: isSel ? colors.primarySoft : hovered || pressed ? colors.surfaceAlt : 'transparent' },
            ]}
          >
            <View style={{ width: 40, alignItems: 'center' }}>
              <Text variant="tiny" color={isToday ? 'primary' : 'textMuted'}>
                {DAYS_SHORT_ID[dayOfWeek(d.date)]}
              </Text>
              <View style={[styles.dayNum, styles.dayNumCompact, isToday && { backgroundColor: colors.primary }]}>
                <Text weight="600" style={{ color: isToday ? colors.onPrimary : colors.text }}>
                  {Number(d.date.slice(8))}
                </Text>
              </View>
            </View>
            <View style={{ flex: wide ? undefined : 1, minWidth: 0, gap: 2 }}>
              <Text variant="caption" color={d.count ? 'text' : 'textMuted'} numberOfLines={1}>
                {d.count ? `${d.count} transaksi${d.pendingCount ? `, ${d.pendingCount} tertunda` : ''}` : 'Tidak ada transaksi'}
              </Text>
              {sch.slice(0, 2).map((s) => (
                <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.dot, styles.dotRing, { borderColor: schColor(s) }]} />
                  <Text variant="tiny" weight="400" color="textMuted" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {s.title}
                  </Text>
                </View>
              ))}
            </View>
            <View style={{ alignItems: wide ? 'flex-start' : 'flex-end' }}>
              {d.income ? (
                <Text variant="label" weight="600" color="income" numberOfLines={1}>
                  +{formatRupiahShort(d.income)}
                </Text>
              ) : null}
              {d.expense ? (
                <Text variant="label" weight="600" color="expense" numberOfLines={1}>
                  -{formatRupiahShort(d.expense)}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', marginBottom: spacing.xs },
  weekRow: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  cellCompact: { flex: 1, minWidth: 0, height: 52, alignItems: 'center', paddingTop: 2 },
  cellWide: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: radius.sm, minHeight: 96, padding: 6 },
  dayNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  dayNumCompact: { width: 34, height: 34, borderRadius: 17 },
  dots: { flexDirection: 'row', gap: 3, marginTop: 4, justifyContent: 'center' },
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
  weekCard: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, gap: spacing.sm },
  weekLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderTopWidth: 1 },
});
