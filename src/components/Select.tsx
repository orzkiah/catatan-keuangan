import { Check, ChevronDown, type LucideIcon } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { FieldError, FieldFrame, FieldLabel, SearchField } from './Input';
import { IconTile } from './Misc';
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
            <IconTile icon={RowIcon} color={colors.primaryText} />
            <Text weight="600" numberOfLines={1}>
              {label}
            </Text>
            <Text variant="caption" color="textMuted" numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>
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
          <View style={{ marginBottom: spacing.md }}>
            <SearchField value={query} onChange={setQuery} placeholder={`Cari ${(label ?? 'pilihan').toLowerCase()}`} />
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
                <Text variant="label" color="textMuted" style={styles.group}>
                  {o.group}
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
          // Subpilihan sejajar dengan teks induknya (setelah ikon).
          paddingLeft: indent ? spacing.md * 2 + 30 : spacing.md,
        },
      ]}
    >
      {Icon ? (
        <View style={[styles.optIcon, { backgroundColor: (color ?? colors.primary) + '22' }]}>
          <Icon size={16} color={color ?? colors.primaryText} />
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
  const { colors, scheme } = useTheme();
  // Jalur sedikit lebih gelap dari latar, pilihan aktif lebih terang dari jalur, di kedua mode.
  const [track, thumb] = scheme === 'dark' ? [colors.surfaceAlt, colors.fieldBorder] : [colors.border, colors.surface];
  return (
    <View testID={testID} accessibilityRole="tablist" style={[styles.seg, { backgroundColor: track }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            aria-selected={active}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [
              styles.segItem,
              active && { backgroundColor: thumb, boxShadow: '0px 1px 3px rgba(18,20,26,0.12)' },
              pressed && !active && { opacity: 0.6 },
            ]}
          >
            <Text variant="label" color={active ? (scheme === 'dark' ? 'text' : 'primary') : 'textMuted'} weight={active ? '600' : '500'} numberOfLines={1}>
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
  group: { marginTop: spacing.md, marginBottom: spacing.xs, marginLeft: spacing.md },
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
  // Lebar mengikuti panjang label supaya "Pengeluaran" tidak berhimpitan dengan tetangganya di HP sempit.
  segItem: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs, borderRadius: radius.sm, minHeight: 40 },
});
