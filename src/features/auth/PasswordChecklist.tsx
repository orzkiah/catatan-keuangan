import { CheckCircle2, Circle } from 'lucide-react-native';
import { View } from 'react-native';
import { Text } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { passwordChecks } from './validation';

/** Daftar syarat password seperti pada desain referensi (centang hijau saat terpenuhi). */
export function PasswordChecklist({ value }: { value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.xs + 2, marginTop: -spacing.sm, marginBottom: spacing.lg }}>
      {passwordChecks(value).map((c) => {
        const Icon = c.ok ? CheckCircle2 : Circle;
        return (
          <View key={c.label} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon size={16} color={c.ok ? colors.income : colors.textFaint} />
            <Text variant="caption" color={c.ok ? 'income' : 'textMuted'}>
              {c.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
