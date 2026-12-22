import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  addMonths,
  DAYS_SHORT_ID,
  displayDateFormat,
  formatDMY,
  formatMonthYear,
  monthGrid,
  todayJakarta,
  type ISODate,
} from '@shared/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { Button, IconButton } from './Button';
import { FieldError, FieldFrame, FieldLabel } from './Input';
import { Sheet } from './Sheet';
import { Text } from './Text';

// Urutan kolom Senin–Minggu
const WEEK_HEADER = [1, 2, 3, 4, 5, 6, 0].map((d) => DAYS_SHORT_ID[d]);

/** Kalender pemilih tanggal (dipakai oleh DateField dan tombol "Pilih tanggal" di kalender). */
type PickerProps = {
  visible: boolean;
  value: ISODate | null;
  onClose: () => void;
  onSelect: (d: ISODate) => void;
  title?: string;
  min?: ISODate;
  max?: ISODate;
};

export function DatePickerSheet(props: PickerProps) {
  // Isi dibuat ulang setiap kali dibuka, sehingga bulan & pilihan awal mengikuti nilai terbaru.
  return props.visible ? <DatePickerBody {...props} /> : null;
}

function DatePickerBody({ visible, value, onClose, onSelect, title = 'Pilih tanggal', min, max }: PickerProps) {
  const today = todayJakarta();
  const [cursor, setCursor] = useState<ISODate>(value ?? today);
  const [picked, setPicked] = useState<ISODate | null>(value);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      maxWidth={400}
      footer={
        <>
          <Button title="Hari ini" variant="outline" onPress={() => { setCursor(today); setPicked(today); }} style={{ flex: 1 }} />
          <Button
            title="Pilih"
            disabled={!picked}
            onPress={() => {
              if (picked) onSelect(picked);
              onClose();
            }}
            style={{ flex: 1 }}
          />
        </>
      }
    >
      <MonthCalendar cursor={cursor} onCursor={setCursor} from={picked} to={picked} onPick={setPicked} min={min} max={max} />
    </Sheet>
  );
}

/** Kalender satu bulan. from === to → satu tanggal; from < to → rentang dengan pita di antaranya. */
function MonthCalendar({
  cursor,
  onCursor,
  from,
  to,
  onPick,
  min,
  max,
}: {
  cursor: ISODate;
  onCursor: (d: ISODate) => void;
  from: ISODate | null;
  to: ISODate | null;
  onPick: (d: ISODate) => void;
  min?: ISODate;
  max?: ISODate;
}) {
  const { colors } = useTheme();
  const today = todayJakarta();
  const month = cursor.slice(0, 7);
  const days = monthGrid(cursor);
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const band = colors.primary + '30';

  return (
    <View>
      <View style={styles.nav}>
        <IconButton icon={ChevronLeft} accessibilityLabel="Bulan sebelumnya" onPress={() => onCursor(addMonths(cursor, -1))} variant="plain" />
        <Text variant="subheading" style={{ flex: 1 }} align="center">
          {formatMonthYear(cursor)}
        </Text>
        <IconButton icon={ChevronRight} accessibilityLabel="Bulan berikutnya" onPress={() => onCursor(addMonths(cursor, 1))} variant="plain" />
      </View>
      <View style={styles.week}>
        {WEEK_HEADER.map((d) => (
          <View key={d} style={styles.cell}>
            <Text variant="caption" color="textMuted">
              {d}
            </Text>
          </View>
        ))}
      </View>
      {weeks.map((w) => (
        <View key={w[0]} style={styles.week}>
          {w.map((d, col) => {
            const inMonth = d.slice(0, 7) === month;
            const end = d === from || d === to;
            const inBand = !!from && !!to && from < to && d >= from && d <= to;
            const disabled = (min && d < min) || (max && d > max);
            return (
              <View
                key={d}
                style={[
                  styles.cell,
                  inBand && {
                    backgroundColor: band,
                    borderTopLeftRadius: d === from || col === 0 ? 20 : 0,
                    borderBottomLeftRadius: d === from || col === 0 ? 20 : 0,
                    borderTopRightRadius: d === to || col === 6 ? 20 : 0,
                    borderBottomRightRadius: d === to || col === 6 ? 20 : 0,
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={formatDMY(d)}
                  aria-selected={end}
                  aria-disabled={!!disabled}
                  disabled={!!disabled}
                  onPress={() => onPick(d)}
                  style={({ pressed }) => [styles.day, (pressed || end) && { backgroundColor: end ? colors.primary : colors.surfaceAlt }]}
                >
                  <Text
                    variant="label"
                    weight={end || d === today ? '700' : '500'}
                    style={{
                      color: end ? colors.onPrimary : disabled ? colors.border : d === today ? colors.primaryText : inMonth ? colors.text : colors.textFaint,
                    }}
                  >
                    {Number(d.slice(8))}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Pemilih rentang: ketuk tanggal awal, lalu tanggal akhir. */
export function DateRangeCalendar({ from, to, onChange }: { from: ISODate | null; to: ISODate | null; onChange: (from: ISODate | null, to: ISODate | null) => void }) {
  const [cursor, setCursor] = useState<ISODate>(from ?? todayJakarta());
  const pick = (d: ISODate) => {
    if (!from || to) onChange(d, null);
    else if (d < from) onChange(d, from);
    else onChange(from, d);
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="label" color={from && to ? 'text' : 'textMuted'} align="center">
        {!from ? 'Ketuk tanggal awal' : !to ? `Mulai ${formatDMY(from)}, lalu ketuk tanggal akhir` : `${formatDMY(from)} – ${formatDMY(to)}`}
      </Text>
      <MonthCalendar cursor={cursor} onCursor={setCursor} from={from} to={to ?? from} onPick={pick} />
    </View>
  );
}

/** Kolom tanggal di form; menampilkan DD/MM/YYYY */
export function DateField({
  label,
  value,
  onChange,
  error,
  required,
  allowClear,
  testID,
  min,
  max,
}: {
  label?: string;
  value: ISODate | null;
  onChange: (d: ISODate | null) => void;
  error?: string | null;
  required?: boolean;
  allowClear?: boolean;
  testID?: string;
  min?: ISODate;
  max?: ISODate;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginBottom: spacing.lg }}>
      {label ? <FieldLabel label={label} required={required} /> : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label ?? 'Tanggal'}: ${value ? formatDMY(value) : 'belum dipilih'}`}
        onPress={() => setOpen(true)}
      >
        <FieldFrame error={error}>
          <Text style={{ flex: 1 }} color={value ? 'text' : 'textFaint'}>
            {value ? formatDMY(value) : displayDateFormat()}
          </Text>
          {allowClear && value ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Hapus tanggal" onPress={() => onChange(null)} hitSlop={8}>
              <Text variant="label" color="textMuted">
                Hapus
              </Text>
            </Pressable>
          ) : null}
          <Calendar size={18} color={colors.textMuted} />
        </FieldFrame>
      </Pressable>
      <FieldError message={error} />
      <DatePickerSheet visible={open} value={value} onClose={() => setOpen(false)} onSelect={onChange} title={label} min={min} max={max} />
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  week: { flexDirection: 'row', marginVertical: 2 },
  cell: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' },
  day: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
