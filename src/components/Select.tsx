import { Check, ChevronDown, type LucideIcon } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { FieldError, FieldFrame, FieldLabel, SearchField } from './Input';
import { Chip, IconTile } from './Misc';
import { Sheet } from './Sheet';
import { Text } from './Text';

export type SelectOption<V extends string | number> = {
  value: V;
  label: string;
  description?: string;
  icon?: LucideIcon;
  color?: string;
  /** Opsi bertingkat (mis. subkategori): tampil sebagai pilihan kecil di dalam kotak induknya. */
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

  // Tiap opsi beserta subpilihannya. Induk tetap tampil walau yang cocok hanya subpilihannya.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (o: SelectOption<V>) => !q || (o.fullLabel ?? o.label).toLowerCase().includes(q) || o.group?.toLowerCase().includes(q);
    const blocks: { o: SelectOption<V>; subs: SelectOption<V>[] }[] = [];
    for (const o of options) {
      if (o.indent) blocks.at(-1)?.subs.push(o);
      else blocks.push({ o, subs: [] });
    }
    return blocks.map((b) => ({ ...b, subs: b.subs.filter(match) })).filter((b) => b.subs.length || match(b.o));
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
        {filtered.map(({ o, subs }, i) => {
          const showGroup = o.group && o.group !== filtered[i - 1]?.o.group;
          return (
            <View key={String(o.value)} style={subs.length ? [styles.block, { borderColor: colors.border }] : undefined}>
              {showGroup ? (
                <Text variant="label" color="textMuted" style={styles.group}>
                  {o.group}
                </Text>
              ) : null}
              <OptionRow
                label={o.label}
                description={o.description}
                icon={o.icon}
                color={o.color}
                active={o.value === value}
                onPress={() => choose(o.value)}
              />
              {subs.length ? (
                <View style={styles.subs}>
                  {subs.map((x) => (
                    <Chip key={String(x.value)} role="menuitem" label={x.label} active={x.value === value} onPress={() => choose(x.value)} />
                  ))}
                </View>
              ) : null}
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
  active,
  onPress,
}: {
  label: string;
  description?: string;
  icon?: LucideIcon;
  color?: string;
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
    padding: spacing.md,
    borderRadius: radius.md,
    minHeight: 48,
  },
  block: { borderWidth: 1, borderRadius: radius.lg, marginBottom: spacing.sm },
  subs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  optIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderRadius: radius.md, padding: 4, gap: 4 },
  // Lebar mengikuti panjang label supaya "Pengeluaran" tidak berhimpitan dengan tetangganya di HP sempit.
  segItem: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs, borderRadius: radius.sm, minHeight: 40 },
});
