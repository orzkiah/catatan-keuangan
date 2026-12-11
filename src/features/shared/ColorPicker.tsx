import { Check, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { FieldLabel } from '@/components';
import { SWATCHES } from '@/lib/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export function ColorPicker({ value, onChange, label = 'Warna' }: { value: string; onChange: (c: string) => void; label?: string }) {
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <FieldLabel label={label} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {SWATCHES.map((c) => (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ selected: c === value }}
            accessibilityLabel={`Warna ${c}`}
            onPress={() => onChange(c)}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}
          >
            {c === value ? <Check size={18} color="#fff" strokeWidth={3} /> : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function IconPicker({
  value,
  onChange,
  icons,
  color,
}: {
  value: string;
  onChange: (name: string) => void;
  icons: Record<string, LucideIcon>;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <FieldLabel label="Ikon" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {Object.entries(icons).map(([name, Icon]) => {
          const active = name === value;
          return (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Ikon ${name}`}
              onPress={() => onChange(name)}
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.md,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? color + '26' : colors.surfaceAlt,
                borderWidth: active ? 2 : 0,
                borderColor: color,
              }}
            >
              <Icon size={20} color={active ? color : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
