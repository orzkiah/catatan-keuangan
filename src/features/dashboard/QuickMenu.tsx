import { router, type Href } from "expo-router";
import {
  BarChart3,
  LayoutGrid,
  PieChart,
  PiggyBank,
  Repeat,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Card, Text } from "@/components";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";

type Item = { icon: LucideIcon; label: string; href: Href };

// Empat menu yang paling sering dipakai; sisanya di "Semua menu" (halaman Profil & Lainnya).
const ITEMS: Item[] = [
  { icon: PieChart, label: "Anggaran", href: "/budget" },
  { icon: PiggyBank, label: "Tabungan", href: "/savings" },
  { icon: Repeat, label: "Tagihan", href: "/recurring" },
  { icon: BarChart3, label: "Laporan", href: "/reports" },
  { icon: LayoutGrid, label: "Semua menu", href: "/more" },
];

/** Satu baris menu ikon di bawah kartu saldo. */
export function QuickMenu() {
  const { colors } = useTheme();
  return (
    <Card padded={false}>
      <View style={styles.row}>
        {ITEMS.map(({ icon: Icon, label, href }) => (
          <Pressable
            key={label}
            onPress={() => router.navigate(href)}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [
              styles.item,
              href === "/more" && styles.wide,
              pressed && { opacity: 0.6 },
            ]}
            testID={`quick-${label}`}
          >
            <View
              style={[styles.icon, { backgroundColor: colors.primarySoft }]}
            >
              <Icon size={22} color={colors.primaryText} strokeWidth={2} />
            </View>
            <Text
              variant="tiny"
              align="center"
              numberOfLines={1}
              style={styles.label}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  item: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: spacing.xs,
    paddingHorizontal: 2,
  },
  // Kolom "Semua menu" sedikit lebih lebar agar labelnya muat di HP sempit (360 px).
  wide: { flex: 1.3 },
  label: { fontSize: 11, lineHeight: 14 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
