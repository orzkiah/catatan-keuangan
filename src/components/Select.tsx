import { Check, ChevronDown, Search, type LucideIcon } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing } from '@/theme/tokens';
import { FieldError, FieldFrame, FieldLabel } from './Input';
import { Sheet } from './Sheet';
import { Text } from './Text';

export type SelectOption<V extends string | number> = {
  value: V;
  label: string;
  description?: string;
  icon?: LucideIcon;
  color?: string;
  /** Opsi bertingkat (mis. subkategori) ditampilkan menjorok */
  indent?: boolean;
  group?: string;
  /** Teks di kolom setelah dipilih & ikut dicari, mis. "Tagihan › Listrik" */
  fullLabel?: string;
};

export function Select<V extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Pilih...',
  error,
  required,
  searchable,
  allowClear,
  clearLabel = 'Tidak ada',
  disabled,
  testID,
  rowIcon: RowIcon,
}: {
  label?: string;
  value: V | null | undefined;
  options: SelectOption<V>[];
  onChange: (value: V | null) => void;
  placeholder?: string;
  error?: string | null;
  required?: boolean;
  searchable?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  disabled?: boolean;
  testID?: string;
  /** Tampil sebagai baris menu (ikon · label · nilai) — dipakai di Pengaturan. */
  rowIcon?: LucideIcon;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => (o.fullLabel ?? o.label).toLowerCase().includes(q) || o.group?.toLowerCase().includes(q));
  }, [options, query]);

  const choose = (v: V | null) => {
    onChange(v);
    setOpen(false);
    setQuery('');
  };

  const shown = selected ? (selected.fullLabel ?? selected.label) : placeholder;
  return (
    <View style={RowIcon ? undefined : { marginBottom: spacing.lg }}>
      {label && !RowIcon ? <FieldLabel label={label} required={required} /> : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label ?? 'Pilihan'}: ${selected?.label ?? placeholder}`}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [{ opacity: disabled ? 0.5 : 1 }, RowIcon && [styles.row, pressed && { backgroundColor: colors.surfaceAlt }]]}
      >
        {RowIcon ? (
          <>
            <View style={[styles.rowIcon, { backgroundColor: colors.surfaceAlt }]}>
              <RowIcon size={18} color={colors.textMuted} />
            </View>
            <Text weight="600" numberOfLines={1}>
              {label}
            </Text>
            <Text weight="600" color="textMuted" numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>
              {shown}
            </Text>
            <ChevronDown size={16} color={colors.textMuted} />
          </>
        ) : (
          <FieldFrame error={error}>
            {selected?.icon ? <selected.icon size={18} color={selected.color ?? colors.textMuted} /> : null}
            <Text style={{ flex: 1 }} color={selected ? 'text' : 'textFaint'} numberOfLines={1}>
              {shown}
            </Text>
            <ChevronDown size={18} color={colors.textMuted} />
          </FieldFrame>
        )}
      </Pressable>
      {RowIcon ? null : <FieldError message={error} />}

      <Sheet visible={open} onClose={() => setOpen(false)} title={label ?? 'Pilih'}>
        {searchable ? (
          <View style={[styles.search, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Search size={16} color={colors.textFaint} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Cari..."
              placeholderTextColor={colors.textFaint}
              accessibilityLabel="Cari pilihan"
              style={[{ flex: 1, color: colors.text, fontSize: fontSize.md, minHeight: 42, fontFamily: fonts.regular }, { outlineStyle: 'none' } as object]}
            />
          </View>
        ) : null}
        {allowClear ? (
          <OptionRow label={clearLabel} active={value === null || value === undefined} onPress={() => choose(null)} />
        ) : null}
        {filtered.map((o, i) => {
          const showGroup = o.group && o.group !== filtered[i - 1]?.group;
          return (
            <View key={String(o.value)}>
              {showGroup ? (
                <Text variant="tiny" color="textFaint" style={styles.group}>
                  {o.group!.toUpperCase()}
                </Text>
              ) : null}
              <OptionRow
                label={o.label}
                description={o.description}
                icon={o.indent ? undefined : o.icon}
                color={o.color}
                indent={o.indent}
                active={o.value === value}
                onPress={() => choose(o.value)}
              />
            </View>
          );
        })}
        {filtered.length === 0 ? (
          <Text color="textMuted" align="center" style={{ paddingVertical: spacing.xl }}>
            Tidak ada pilihan yang cocok.
          </Text>
        ) : null}
      </Sheet>
    </View>
  );
}

function OptionRow({
  label,
  description,
  icon: Icon,
  color,
  indent,
  active,
  onPress,
}: {
  label: string;
  description?: string;
  icon?: LucideIcon;
  color?: string;
  indent?: boolean;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="menuitem"
      aria-selected={active}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: active ? colors.primarySoft : pressed ? colors.surfaceAlt : 'transparent',
          paddingLeft: indent ? spacing.xxxl : spacing.md,
        },
      ]}
    >
      {Icon ? (
        <View style={[styles.optIcon, { backgroundColor: (color ?? colors.primary) + '22' }]}>
          <Icon size={16} color={color ?? colors.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text weight={active ? '700' : '500'} color={active ? 'primary' : 'text'}>
          {label}
        </Text>
        {description ? (
          <Text variant="caption" color="textMuted">
            {description}
          </Text>
        ) : null}
      </View>
      {active ? (
        <View style={[styles.check, { backgroundColor: colors.primary }]}>
          <Check size={14} color={colors.onPrimary} strokeWidth={3} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** Kontrol segmen, mis. Hari | Minggu | Bulan */
export function Segmented<V extends string>({
  value,
  options,
  onChange,
  testID,
}: {
  value: V;
  options: { value: V; label: string }[];
  onChange: (v: V) => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View testID={testID} accessibilityRole="tablist" style={[styles.seg, { backgroundColor: colors.surfaceAlt }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            aria-selected={active}
            onPress={() => onChange(o.value)}
            style={[
              styles.segItem,
              active && { backgroundColor: colors.surface, boxShadow: '0px 2px 6px rgba(27,37,89,0.12)' },
            ]}
          >
            <Text variant="label" color={active ? 'primary' : 'textMuted'} weight={active ? '700' : '600'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 60 },
  rowIcon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  group: { marginTop: spacing.md, marginBottom: spacing.xs, marginLeft: spacing.md, letterSpacing: 0.6 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingRight: spacing.md,
    borderRadius: radius.md,
    minHeight: 48,
  },
  optIcon: { width: 30, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderRadius: radius.md, padding: 4, gap: 4 },
  segItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sm, borderRadius: radius.sm, minHeight: 36 },
});
