import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Card, Text } from "@/components";
import { MenuCharacter, type MenuCharacterName } from "@/features/menu/MenuCharacter";
import { spacing } from "@/theme/tokens";

type Item = { character: MenuCharacterName; label: string; href: Href };

// Empat menu yang paling sering dipakai; sisanya di "Semua menu" (halaman Profil & Lainnya).
const ITEMS: Item[] = [
  { character: "budget", label: "Anggaran", href: "/budget" },
  { character: "savings", label: "Tabungan", href: "/savings" },
  { character: "recurring", label: "Tagihan", href: "/recurring" },
  { character: "reports", label: "Laporan", href: "/reports" },
  { character: "more", label: "Semua menu", href: "/more" },
];

/** Satu baris menu berkarakter di bawah kartu saldo. */
export function QuickMenu() {
  return (
    <Card padded={false}>
      <View style={styles.row}>
        {ITEMS.map(({ character, label, href }) => (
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
            <MenuCharacter name={character} />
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
});
