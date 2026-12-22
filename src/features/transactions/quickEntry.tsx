// Catat lebih cepat: (1) form mengingat kategori/akun terakhir per jenis transaksi,
// (2) transaksi favorit yang bisa diisi sekali ketuk. Disimpan di HP saja.
import { Star, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { Text } from '@/components';
import { readJSON, writeJSON } from '@/lib/persist';
import type { PaymentMethod } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

type TxType = 'EXPENSE' | 'INCOME' | 'TRANSFER';
export type Pick = { accountId: string | null; toAccountId: string | null; categoryId: string | null; subcategoryId: string | null; paymentMethod: PaymentMethod | null };
export type Favorite = Pick & { id: string; type: TxType; name: string; amount: number };

const LAST = 'last-pick';
const FAVS = 'favorites';
const MAX_FAVS = 12;

export const readLastPick = async (type: TxType) => (await readJSON<Partial<Record<TxType, Pick>>>(LAST))?.[type] ?? null;
export async function saveLastPick(type: TxType, pick: Pick) {
  const all = (await readJSON<Partial<Record<TxType, Pick>>>(LAST)) ?? {};
  await writeJSON(LAST, { ...all, [type]: pick });
}

export function useFavorites() {
  const [items, setItems] = useState<Favorite[]>([]);
  useEffect(() => {
    readJSON<Favorite[]>(FAVS).then((v) => setItems(v ?? []));
  }, []);
  const update = (next: Favorite[]) => {
    setItems(next);
    void writeJSON(FAVS, next);
  };
  return {
    items,
    add: (f: Favorite) => update([f, ...items.filter((x) => x.name.toLowerCase() !== f.name.toLowerCase() || x.type !== f.type)].slice(0, MAX_FAVS)),
    remove: (id: string) => update(items.filter((x) => x.id !== id)),
  };
}

/** Deretan chip favorit di atas form. Ketuk = isi form, tombol × = hapus dari favorit. */
export function FavoriteChips({ items, onPick, onRemove }: { items: Favorite[]; onPick: (f: Favorite) => void; onRemove: (f: Favorite) => void }) {
  const { colors } = useTheme();
  const [editing, setEditing] = useState(false);
  if (!items.length) return null;
  return (
    <View style={{ marginBottom: spacing.md }}>
      <View style={styles.head}>
        <Star size={14} color={colors.textMuted} />
        <Text variant="label" color="textMuted" style={{ flex: 1 }}>
          Favorit
        </Text>
        <Pressable onPress={() => setEditing((e) => !e)} accessibilityRole="button" hitSlop={14}>
          <Text variant="label" color="primary">
            {editing ? 'Selesai' : 'Atur'}
          </Text>
        </Pressable>
      </View>
      {/* Digeser sampai tepi layar, jadi chip tidak terpotong di batas padding. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.lg }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
        {items.map((f) => (
          <Pressable
            key={f.id}
            onPress={() => (editing ? onRemove(f) : onPick(f))}
            accessibilityRole="button"
            accessibilityLabel={editing ? `Hapus favorit ${f.name}` : `Isi dari favorit ${f.name}, ${formatRupiah(f.amount)}`}
            style={({ pressed }) => [styles.chip, { borderColor: colors.border, backgroundColor: pressed ? colors.surfaceAlt : colors.surface }]}
          >
            <View>
              <Text variant="label" numberOfLines={1}>
                {f.name}
              </Text>
              <Text variant="tiny" color={f.type === 'INCOME' ? 'income' : f.type === 'EXPENSE' ? 'expense' : 'textMuted'}>
                {formatRupiah(f.amount)}
              </Text>
            </View>
            {editing ? <X size={14} color={colors.expense} /> : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, maxWidth: 180 },
});
