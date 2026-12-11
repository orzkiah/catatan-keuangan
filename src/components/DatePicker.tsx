import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  addMonths,
  addYears,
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
  const { colors } = useTheme();
  const today = todayJakarta();
  const [cursor, setCursor] = useState<ISODate>(value ?? today);
  const [picked, setPicked] = useState<ISODate | null>(value);

  const month = cursor.slice(0, 7);
  const days = monthGrid(cursor);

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
      <View style={styles.nav}>
        <IconButton icon={ChevronLeft} accessibilityLabel="Tahun sebelumnya" onPress={() => setCursor(addYears(cursor, -1))} size={32} variant="plain" />
        <IconButton icon={ChevronLeft} accessibilityLabel="Bulan sebelumnya" onPress={() => setCursor(addMonths(cursor, -1))} size={36} />
        <Text variant="subheading" style={{ flex: 1 }} align="center">
          {formatMonthYear(cursor)}
        </Text>
        <IconButton icon={ChevronRight} accessibilityLabel="Bulan berikutnya" onPress={() => setCursor(addMonths(cursor, 1))} size={36} />
        <IconButton icon={ChevronRight} accessibilityLabel="Tahun berikutnya" onPress={() => setCursor(addYears(cursor, 1))} size={32} variant="plain" />
      </View>
      <View style={styles.grid}>
        {WEEK_HEADER.map((d) => (
          <View key={d} style={styles.cell}>
            <Text variant="tiny" color="textFaint">
              {d}
            </Text>
          </View>
        ))}
        {days.map((d) => {
          const inMonth = d.slice(0, 7) === month;
          const isPicked = d === picked;
          const isToday = d === today;
          const disabled = (min && d < min) || (max && d > max);
          return (
            <View key={d} style={styles.cell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={formatDMY(d)}
                accessibilityState={{ selected: isPicked, disabled: !!disabled }}
                disabled={!!disabled}
                onPress={() => setPicked(d)}
                style={[
                  styles.day,
                  isPicked && { backgroundColor: colors.primary },
                  !isPicked && isToday && { borderWidth: 1.5, borderColor: colors.primary },
                ]}
              >
                <Text
                  variant="label"
                  weight={isPicked || isToday ? '700' : '500'}
                  style={{
                    color: isPicked ? colors.onPrimary : disabled ? colors.border : inMonth ? colors.text : colors.textFaint,
                  }}
                >
                  {Number(d.slice(8))}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </Sheet>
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
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', maxHeight: 48 },
  day: { width: 38, height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
