import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatRupiah } from '@shared/money';
import { describePeriod } from '@shared/periods';
import { Button, Card, Chip, Divider, ErrorState, IconButton, IconTile, Loading, ProgressBar, Screen, Segmented, Select, Sheet, Text, TextField, useConfirm, useToast } from '@/components';
import { refreshFinance, useCategories } from '@/features/data';
import { ColorPicker, IconPicker } from '@/features/shared/ColorPicker';
import { ApiError } from '@/lib/api';
import { errorMessage, useApi } from '@/lib/auth';
import { iconByName, ICONS } from '@/lib/icons';
import type { Category, CategoryType } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export default function CategoriesScreen() {
  const [type, setType] = useState<CategoryType>('EXPENSE');
  const { data, error, loading, refreshing, refetch } = useCategories();
  const [form, setForm] = useState<{ open: boolean; category?: Category }>({ open: false });
  const items = data?.items.filter((c) => c.type === type) ?? [];
  const total = items.reduce((s, c) => s + c.total, 0);

  return (
    <Screen
      title="Kategori"
      subtitle={data ? `Pemakaian ${describePeriod({ preset: 'month', ...data.period })}` : undefined}
      back
      refreshing={refreshing}
      onRefresh={refetch}
      maxWidth={820}
      right={<Button title="Tambah" icon={Plus} size="sm" onPress={() => setForm({ open: true })} testID="category-add" />}
    >
      <Segmented
        value={type}
        onChange={setType}
        options={[
          { value: 'EXPENSE', label: 'Pengeluaran' },
          { value: 'INCOME', label: 'Pemasukan' },
        ]}
      />
      {loading && !data ? <Loading /> : null}
      {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
      {data ? (
        <>
          <View style={styles.total}>
            <Text variant="caption" color="textMuted">
              Total {type === 'EXPENSE' ? 'pengeluaran' : 'pemasukan'}
            </Text>
            <Text variant="label" weight="600">
              {formatRupiah(total)}
            </Text>
          </View>
          <View style={{ gap: spacing.sm }}>
            {items.map((c) => (
              <CategoryCard key={c.id} c={c} all={data.items} onEdit={() => setForm({ open: true, category: c })} />
            ))}
          </View>
        </>
      ) : null}
      <CategoryForm visible={form.open} category={form.category} defaultType={type} onClose={() => setForm({ open: false })} />
    </Screen>
  );
}

function CategoryCard({ c, all, onEdit }: { c: Category; all: Category[]; onEdit: () => void }) {
  const { colors } = useTheme();
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  // Subkategori yang sedang diubah; tanpa id = menambah baru.
  const [sub, setSub] = useState<{ id?: string; name: string } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reassign, setReassign] = useState<string | null>(null);
  const used = c.count > 0;

  const saveSub = async () => {
    const name = sub?.name.trim();
    if (!sub || !name) return;
    try {
      if (sub.id) await api(`/subcategories/${sub.id}`, { method: 'PUT', body: { name } });
      else await api(`/categories/${c.id}/subcategories`, { method: 'POST', body: { name } });
      setSub(null);
      refreshFinance();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const removeSub = async (id: string, name: string) => {
    if (!(await confirm({ title: `Hapus subkategori "${name}"?`, message: 'Transaksi yang memakai subkategori ini tetap ada, hanya subkategorinya dikosongkan.', confirmLabel: 'Hapus', destructive: true }))) return;
    try {
      await api(`/subcategories/${id}`, { method: 'DELETE' });
      setSub(null);
      refreshFinance();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const remove = async () => {
    if (c.transactionCount > 0) {
      setReassign(null);
      setDeleteOpen(true);
      return;
    }
    if (!(await confirm({ title: `Hapus kategori "${c.name}"?`, message: 'Subkategorinya ikut terhapus.', confirmLabel: 'Hapus', destructive: true }))) return;
    try {
      await api(`/categories/${c.id}`, { method: 'DELETE' });
      refreshFinance();
      toast('Kategori dihapus');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setDeleteOpen(true);
      else toast(errorMessage(e), 'error');
    }
  };

  const removeWithReassign = async () => {
    if (!reassign) return;
    try {
      await api(`/categories/${c.id}?reassignTo=${reassign}`, { method: 'DELETE' });
      refreshFinance();
      toast('Kategori dihapus dan transaksinya dipindahkan');
      setDeleteOpen(false);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Card padded={false}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={`${c.name}, ${formatRupiah(c.total)}`}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.6 }]}
      >
        <IconTile icon={iconByName(c.icon)} color={c.color} />
        <View style={{ flex: 1, gap: used ? 6 : 0 }}>
          <View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Text weight="600" numberOfLines={1} style={{ flex: 1 }}>
                {c.name}
              </Text>
              {used ? <Text weight="600">{c.percentage.toLocaleString('id-ID')}%</Text> : null}
            </View>
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {used ? `${formatRupiah(c.total)} · ${c.count} transaksi` : c.subcategories.length ? `${c.subcategories.length} subkategori` : 'Belum ada subkategori'}
            </Text>
          </View>
          {used ? <ProgressBar value={c.percentage} color={c.color} height={6} /> : null}
        </View>
        {open ? <ChevronUp size={18} color={colors.textFaint} /> : <ChevronDown size={18} color={colors.textFaint} />}
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}>
          <Divider style={{ marginBottom: spacing.md }} />
          <View style={styles.subs}>
            {c.subcategories.map((s) => (
              <Chip key={s.id} label={s.name} active={sub?.id === s.id} accessibilityLabel={`Ubah ${s.name}`} onPress={() => setSub({ id: s.id, name: s.name })} />
            ))}
            <Chip label="Tambah" icon={Plus} accessibilityLabel="Tambah subkategori" onPress={() => setSub({ name: '' })} />
          </View>
          {sub ? (
            <View key={sub.id ?? 'baru'}>
              <TextField label={sub.id ? 'Ubah subkategori' : 'Subkategori baru'} value={sub.name} onChangeText={(name) => setSub({ ...sub, name })} onSubmitEditing={saveSub} autoFocus maxLength={60} />
              <View style={styles.subActions}>
                <Button title="Simpan" size="sm" style={{ flex: 1 }} disabled={!sub.name.trim()} onPress={saveSub} />
                <Button title="Batal" variant="outline" size="sm" style={{ flex: 1 }} onPress={() => setSub(null)} />
                {sub.id ? <IconButton icon={Trash2} accessibilityLabel={`Hapus ${sub.name}`} color={colors.expense} onPress={() => removeSub(sub.id!, c.subcategories.find((s) => s.id === sub.id)?.name ?? sub.name)} /> : null}
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <Button title="Edit kategori" icon={Pencil} variant="secondary" size="sm" style={{ flex: 1 }} onPress={onEdit} />
              <Button title="Hapus" icon={Trash2} variant="dangerSoft" size="sm" style={{ flex: 1 }} onPress={remove} />
            </View>
          )}
        </View>
      ) : null}
      <Sheet
        visible={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Hapus "${c.name}"`}
        subtitle={`Kategori ini dipakai ${c.transactionCount} transaksi. Pilih kategori pengganti untuk transaksi tersebut.`}
        footer={<Button title="Pindahkan & hapus" variant="danger" style={{ flex: 1 }} disabled={!reassign} onPress={removeWithReassign} />}
      >
        <Select
          label="Kategori pengganti"
          required
          value={reassign}
          onChange={setReassign}
          options={all.filter((x) => x.type === c.type && x.id !== c.id).map((x) => ({ value: x.id, label: x.name, icon: iconByName(x.icon), color: x.color }))}
        />
      </Sheet>
    </Card>
  );
}

function CategoryForm({ visible, category, defaultType, onClose }: { visible: boolean; category?: Category; defaultType: CategoryType; onClose: () => void }) {
  const api = useApi();
  const toast = useToast();
  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>(defaultType);
  const [color, setColor] = useState('#2D4BFF');
  const [icon, setIcon] = useState('tag');
  const [subs, setSubs] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);

  // Isi ulang form setiap kali dibuka
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) {
      setName(category?.name ?? '');
      setType(category?.type ?? defaultType);
      setColor(category?.color ?? '#2D4BFF');
      setIcon(category?.icon ?? 'tag');
      setSubs('');
      setError(null);
    }
  }

  const save = async () => {
    if (!name.trim()) return setError('Nama kategori wajib diisi.');
    setSaving(true);
    try {
      if (category) await api(`/categories/${category.id}`, { method: 'PUT', body: { name: name.trim(), color, icon } });
      else
        await api('/categories', {
          method: 'POST',
          body: { name: name.trim(), type, color, icon, subcategories: subs.split(',').map((s) => s.trim()).filter(Boolean) },
        });
      refreshFinance();
      toast(category ? 'Kategori diperbarui' : 'Kategori ditambahkan');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={category ? 'Edit kategori' : 'Kategori baru'} footer={<Button title="Simpan" style={{ flex: 1 }} loading={saving} onPress={save} testID="category-save" />}>
      {!category ? (
        <View style={{ marginBottom: spacing.lg }}>
          <Segmented
            value={type}
            onChange={setType}
            options={[
              { value: 'EXPENSE', label: 'Pengeluaran' },
              { value: 'INCOME', label: 'Pemasukan' },
            ]}
          />
        </View>
      ) : null}
      <TextField label="Nama kategori" required value={name} onChangeText={setName} maxLength={60} error={error} placeholder="mis. Hewan Peliharaan" testID="category-name" />
      {!category ? <TextField label="Subkategori" value={subs} onChangeText={setSubs} placeholder="mis. Makanan, Vaksin" hint="Opsional. Pisahkan dengan koma." /> : null}
      <ColorPicker value={color} onChange={setColor} />
      <IconPicker value={icon} onChange={setIcon} icons={ICONS} color={color} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  total: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: spacing.md, paddingHorizontal: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  subs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  subActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
