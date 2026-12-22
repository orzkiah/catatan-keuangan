import { CalendarRange, Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { todayJakarta, type ISODate } from '@shared/dates';
import { describePeriod, PERIOD_LABEL, periodRange, type Period, type PeriodPreset } from '@shared/periods';
import { Button, DateRangeCalendar, FieldFrame, FieldLabel, Sheet, Text } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

const PRESETS: PeriodPreset[] = ['today', 'week', 'month', 'lastMonth', 'last3', 'last6', 'year', 'custom'];

/**
 * Filter periode: Hari ini, Minggu ini, Bulan ini, Bulan lalu, 3/6 bulan, Tahun ini, rentang custom.
 * variant "chips" = deretan chip; "compact" = satu tombol yang membuka daftar pilihan;
 * "field" = sama seperti compact tetapi berbentuk kolom formulir (label + tinggi sama dengan Select).
 */
export function PeriodPicker({ value, onChange, variant = 'chips' }: { value: Period; onChange: (p: Period) => void; variant?: 'chips' | 'compact' | 'field' }) {
  const { colors } = useTheme();
  const [listOpen, setListOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [from, setFrom] = useState<ISODate | null>(value.from);
  const [to, setTo] = useState<ISODate | null>(value.to);
  const invalid = !from || !to || from > to;

  const choose = (p: PeriodPreset) => {
    setListOpen(false);
    if (p === 'custom') {
      setFrom(value.from);
      setTo(value.to);
      setCustomOpen(true);
    } else onChange(periodRange(p, todayJakarta()));
  };

  const customSheet = (
    <Sheet
      visible={customOpen}
      onClose={() => setCustomOpen(false)}
      title="Rentang tanggal"
      footer={
        <Button
          title="Terapkan"
          disabled={invalid}
          style={{ flex: 1 }}
          onPress={() => {
            if (from && to) onChange({ preset: 'custom', from, to });
            setCustomOpen(false);
          }}
        />
      }
    >
      <DateRangeCalendar
        from={from}
        to={to}
        onChange={(f, t) => {
          setFrom(f);
          setTo(t);
        }}
      />
    </Sheet>
  );

  if (variant !== 'chips') {
    const field = variant === 'field';
    return (
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Periode: ${PERIOD_LABEL[value.preset]}, ${describePeriod(value)}. Ketuk untuk mengganti.`}
          onPress={() => setListOpen(true)}
          style={
            field
              ? undefined
              : ({ pressed }) => [
                  styles.compact,
                  {
                    backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
                    borderColor: colors.border,
                  },
                ]
          }
          testID="period-compact"
        >
          {field ? <FieldLabel label="Periode" /> : null}
          <Wrap field={field}>
            <CalendarRange size={15} color={colors.primaryText} />
            <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
              {value.preset === 'custom' ? describePeriod(value) : PERIOD_LABEL[value.preset]}
            </Text>
            {value.preset !== 'custom' ? (
              <Text variant="caption" color="textFaint" numberOfLines={1} style={{ flexShrink: 1 }}>
                · {describePeriod(value)}
              </Text>
            ) : null}
            {field ? <View style={{ flex: 1 }} /> : null}
            <ChevronDown size={field ? 18 : 16} color={colors.textMuted} />
          </Wrap>
        </Pressable>

        <Sheet visible={listOpen} onClose={() => setListOpen(false)} title="Pilih periode">
          {PRESETS.map((p) => {
            const active = value.preset === p;
            const preview = p === 'custom' ? 'Tentukan tanggal awal & akhir' : describePeriod(periodRange(p, todayJakarta()));
            return (
              <Pressable
                key={p}
                accessibilityRole="radio"
                aria-selected={active}
                onPress={() => choose(p)}
                style={({ pressed }) => [
                  styles.option,
                  {
                    backgroundColor: active ? colors.primarySoft : pressed ? colors.surfaceAlt : 'transparent',
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text weight={active ? '700' : '600'} style={active ? { color: colors.primaryText } : undefined}>
                    {PERIOD_LABEL[p]}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {preview}
                  </Text>
                </View>
                {active ? <Check size={18} color={colors.primaryText} /> : null}
              </Pressable>
            );
          })}
        </Sheet>
        {customSheet}
      </View>
    );
  }

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}>
        {PRESETS.map((p) => {
          const active = value.preset === p;
          return (
            <Pressable
              key={p}
              accessibilityRole="button"
              aria-selected={active}
              onPress={() => choose(p)}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: active ? colors.primary : pressed ? colors.surfaceAlt : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              {p === 'custom' ? <CalendarRange size={14} color={active ? '#fff' : colors.textMuted} /> : null}
              <Text variant="label" style={{ color: active ? '#fff' : colors.textMuted }}>
                {PERIOD_LABEL[p]}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text variant="caption" color="textMuted" style={{ marginTop: spacing.sm }}>
        Periode: {describePeriod(value)}
      </Text>
      {customSheet}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md + 2,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
});

/** Variant field memakai bingkai kolom formulir; variant compact langsung (gaya pil diterapkan di Pressable). */
function Wrap({ field, children }: { field: boolean; children: React.ReactNode }) {
  return field ? <FieldFrame>{children}</FieldFrame> : <>{children}</>;
}
