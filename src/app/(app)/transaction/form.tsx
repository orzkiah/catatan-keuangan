import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { Clock, StickyNote, Tag as TagIcon, Trash2, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { isValidISODate, isValidTime, nowTimeJakarta, todayJakarta, type ISODate } from '@shared/dates';
import { currencySymbol, formatRupiah, MAX_AMOUNT, parseRupiahInput, formatThousands } from '@shared/money';
import { Button, Card, DateField, ErrorState, Loading, Screen, Segmented, Select, Text, TextField, useConfirm, useToast } from '@/components';
import { accountOptions, categoryOptions, refreshFinance, useAccounts, useCategories } from '@/features/data';
import { errorMessage, fieldErrors, useApi } from '@/lib/auth';
import { PAYMENT_METHOD_LABEL, type PaymentMethod, type Transaction, type TxStatus } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, spacing } from '@/theme/tokens';

type FormType = 'EXPENSE' | 'INCOME' | 'TRANSFER';

type FormState = {
  type: FormType;
  name: string;
  amount: number | null;
  date: ISODate | null;
  time: string;
  accountId: string | null;
  toAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  paymentMethod: PaymentMethod | null;
  status: TxStatus;
  note: string;
  tags: string[];
};

export default function TransactionForm() {
  const params = useLocalSearchParams<{ id?: string; date?: string; type?: string }>();
  const editId = params.id;
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const accounts = useAccounts();
  const categories = useCategories();

  const [form, setForm] = useState<FormState>({
    type: params.type === 'INCOME' || params.type === 'TRANSFER' ? params.type : 'EXPENSE',
    name: '',
    amount: null,
    // Tanggal otomatis terisi dari kalender/daftar bila dikirim lewat parameter
    date: params.date && isValidISODate(params.date) ? params.date : todayJakarta(),
    time: nowTimeJakarta(),
    accountId: null,
    toAccountId: null,
    categoryId: null,
    subcategoryId: null,
    paymentMethod: null,
    status: 'COMPLETED',
    note: '',
    tags: [],
  });
  const [tagInput, setTagInput] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [loadingTx, setLoadingTx] = useState(!!editId);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Satu kunci idempotensi per form: tekan "Simpan" berkali-kali tetap hanya satu transaksi.
  const requestId = useRef(Crypto.randomUUID());

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: null }));
  };

  // Mode edit: muat transaksi
  useEffect(() => {
    if (!editId) return;
    api<{ transaction: Transaction }>(`/transactions/${editId}`)
      .then(({ transaction: t }) => {
        if (t.type === 'ADJUSTMENT') throw new Error('Transaksi penyesuaian saldo tidak dapat diedit.');
        setForm({
          type: t.type,
          name: t.name,
          amount: t.amount,
          date: t.date,
          time: t.time,
          accountId: t.account.id,
          toAccountId: t.toAccount?.id ?? null,
          categoryId: t.category?.id ?? null,
          subcategoryId: t.subcategory?.id ?? null,
          paymentMethod: t.paymentMethod,
          status: t.status,
          note: t.note ?? '',
          tags: t.tags,
        });
      })
      .catch((e) => setLoadError(errorMessage(e)))
      .finally(() => setLoadingTx(false));
  }, [editId, api]);


  // Akun default = akun pertama (biasanya "Uang Tunai") bila pengguna belum memilih
  const accountId = form.accountId ?? (editId ? null : (accounts.data?.items[0]?.id ?? null));
  const category = categories.data?.items.find((c) => c.id === form.categoryId);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/transactions'));

  const validate = () => {
    const e: Record<string, string | null> = {
      name: form.name.trim() ? null : 'Nama transaksi wajib diisi.',
      amount: !form.amount ? 'Nominal harus lebih dari 0.' : form.amount > MAX_AMOUNT ? 'Nominal terlalu besar.' : null,
      date: form.date ? null : 'Tanggal wajib diisi.',
      time: isValidTime(form.time) ? null : 'Jam harus format HH:mm, mis. 09:30.',
      accountId: accountId ? null : 'Pilih akun.',
      toAccountId:
        form.type === 'TRANSFER' ? (!form.toAccountId ? 'Pilih akun tujuan.' : form.toAccountId === accountId ? 'Akun tujuan harus berbeda.' : null) : null,
      categoryId: form.type !== 'TRANSFER' && !form.categoryId ? 'Pilih kategori.' : null,
    };
    setErrors(e);
    return !Object.values(e).some(Boolean);
  };

  const save = async (addAnother = false) => {
    if (saving || !validate()) return;
    setSaving(true);
    const body = {
      ...form,
      accountId,
      name: form.name.trim(),
      note: form.note.trim() || null,
      toAccountId: form.type === 'TRANSFER' ? form.toAccountId : null,
      categoryId: form.type === 'TRANSFER' ? null : form.categoryId,
      subcategoryId: form.type === 'TRANSFER' ? null : form.subcategoryId,
      clientRequestId: editId ? undefined : requestId.current,
    };
    try {
      if (editId) await api(`/transactions/${editId}`, { method: 'PUT', body });
      else await api('/transactions', { method: 'POST', body });
      refreshFinance();
      toast(editId ? 'Transaksi diperbarui' : 'Transaksi tersimpan');
      if (addAnother) {
        requestId.current = Crypto.randomUUID();
        setForm((f) => ({ ...f, name: '', amount: null, note: '', tags: [], time: nowTimeJakarta() }));
      } else close();
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editId) return;
    const ok = await confirm({ title: 'Hapus transaksi?', message: `"${form.name}" akan dihapus dan saldo akun dihitung ulang. Tindakan ini tidak dapat dibatalkan.`, confirmLabel: 'Hapus', destructive: true });
    if (!ok) return;
    try {
      await api(`/transactions/${editId}`, { method: 'DELETE' });
      refreshFinance();
      toast('Transaksi dihapus');
      router.dismissTo('/transactions');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const addTag = () => {
    const t = tagInput.trim().toLowerCase().replace(/,/g, '');
    if (t && !form.tags.includes(t) && form.tags.length < 10) set('tags', [...form.tags, t]);
    setTagInput('');
  };

  const onTimeChange = (v: string) => {
    const digits = v.replace(/[^0-9]/g, '').slice(0, 4);
    set('time', digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
  };

  const typeColor = form.type === 'INCOME' ? colors.income : form.type === 'EXPENSE' ? colors.expense : colors.transfer;

  if (loadingTx) return <Screen title="Edit Transaksi" back bottomInset={false}><Loading /></Screen>;
  if (loadError) return <Screen title="Edit Transaksi" back bottomInset={false}><ErrorState message={loadError} /></Screen>;

  return (
    <Screen
      title={editId ? 'Edit transaksi' : 'Tambah transaksi'}
      back={close}
      maxWidth={640}
      bottomInset={false}
      right={editId ? <Button title="Hapus" icon={Trash2} variant="ghost" size="sm" onPress={remove} /> : undefined}
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {!editId ? <Button title="Simpan & tambah lagi" variant="secondary" onPress={() => save(true)} disabled={saving} style={{ flex: 1 }} /> : null}
          <Button title={editId ? 'Simpan perubahan' : 'Simpan'} onPress={() => save(false)} loading={saving} style={{ flex: 1 }} size="lg" testID="tx-save" />
        </View>
      }
    >
      <Segmented
        value={form.type}
        onChange={(v) => {
          setForm((f) => ({ ...f, type: v, categoryId: null, subcategoryId: null, toAccountId: null }));
          setErrors({});
        }}
        options={[
          { value: 'EXPENSE', label: 'Pengeluaran' },
          { value: 'INCOME', label: 'Pemasukan' },
          { value: 'TRANSFER', label: 'Transfer' },
        ]}
      />

      <Card style={{ marginVertical: spacing.lg, alignItems: 'center', gap: spacing.xs }}>
        <Text variant="label" color="textMuted">
          Nominal
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Text variant="title" style={{ color: typeColor }}>
            {currencySymbol()}
          </Text>
          <TextInput
            value={formatThousands(form.amount)}
            onChangeText={(t) => set('amount', parseRupiahInput(t))}
            placeholder="0"
            placeholderTextColor={colors.textFaint}
            keyboardType="number-pad"
            inputMode="numeric"
            accessibilityLabel="Nominal"
            autoFocus={!editId}
            style={[styles.amount, { color: typeColor, fontFamily: fonts.extrabold, width: Math.max(70, (formatThousands(form.amount) || '0').length * 24) }, { outlineStyle: 'none' } as object]}
            testID="tx-amount"
          />
        </View>
        {errors.amount ? (
          <Text variant="caption" color="expense">
            {errors.amount}
          </Text>
        ) : form.type === 'TRANSFER' ? (
          <Text variant="caption" color="textMuted" align="center">
            Transfer memindahkan saldo antar-akun dan tidak dihitung sebagai pemasukan/pengeluaran.
          </Text>
        ) : null}
      </Card>

      <TextField
        label="Nama transaksi"
        required
        value={form.name}
        onChangeText={(v) => set('name', v)}
        placeholder={form.type === 'INCOME' ? 'mis. Gaji Desember' : form.type === 'TRANSFER' ? 'mis. Isi saldo e-wallet' : 'mis. Makan siang'}
        error={errors.name}
        maxLength={120}
        testID="tx-name"
      />

      {form.type !== 'TRANSFER' ? (
        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <Select
              label="Kategori"
              required
              searchable
              value={form.categoryId}
              onChange={(v) => {
                set('categoryId', v);
                set('subcategoryId', null);
              }}
              options={categoryOptions(categories.data?.items, form.type)}
              error={errors.categoryId}
              testID="tx-category"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Select
              label="Subkategori"
              value={form.subcategoryId}
              onChange={(v) => set('subcategoryId', v)}
              allowClear
              clearLabel="Tanpa subkategori"
              placeholder={category?.subcategories.length ? 'Opsional' : 'Tidak ada'}
              disabled={!category?.subcategories.length}
              options={(category?.subcategories ?? []).map((s) => ({ value: s.id, label: s.name }))}
            />
          </View>
        </View>
      ) : null}

      <View style={styles.two}>
        <View style={{ flex: 1 }}>
          <Select
            label={form.type === 'TRANSFER' ? 'Dari akun' : 'Akun / sumber dana'}
            required
            value={accountId}
            onChange={(v) => set('accountId', v)}
            options={accountOptions(accounts.data?.items)}
            error={errors.accountId}
            testID="tx-account"
          />
        </View>
        {form.type === 'TRANSFER' ? (
          <View style={{ flex: 1 }}>
            <Select label="Ke akun" required value={form.toAccountId} onChange={(v) => set('toAccountId', v)} options={accountOptions(accounts.data?.items, accountId ?? undefined)} error={errors.toAccountId} testID="tx-to-account" />
          </View>
        ) : null}
      </View>

      <View style={styles.two}>
        <View style={{ flex: 1.4 }}>
          <DateField label="Tanggal" required value={form.date} onChange={(v) => set('date', v)} error={errors.date} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Jam" icon={Clock} value={form.time} onChangeText={onTimeChange} placeholder="HH:mm" keyboardType="number-pad" maxLength={5} error={errors.time} />
        </View>
      </View>

      <View style={styles.two}>
        <View style={{ flex: 1 }}>
          <Select
            label="Metode pembayaran"
            value={form.paymentMethod}
            onChange={(v) => set('paymentMethod', v)}
            allowClear
            clearLabel="Tidak ditentukan"
            placeholder="Opsional"
            options={(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Select
            label="Status"
            value={form.status}
            onChange={(v) => set('status', v ?? 'COMPLETED')}
            options={[
              { value: 'COMPLETED', label: 'Selesai', description: 'Dihitung ke saldo & laporan' },
              { value: 'PENDING', label: 'Tertunda', description: 'Belum memengaruhi saldo' },
            ]}
          />
        </View>
      </View>

      <TextField label="Catatan" icon={StickyNote} value={form.note} onChangeText={(v) => set('note', v)} placeholder="Opsional" multiline maxLength={1000} />

      <TextField
        label="Tag"
        icon={TagIcon}
        value={tagInput}
        onChangeText={(v) => (v.endsWith(',') ? (setTagInput(v.slice(0, -1)), setTimeout(addTag, 0)) : setTagInput(v))}
        onSubmitEditing={addTag}
        onBlur={addTag}
        placeholder="Ketik lalu tekan Enter, mis. kantor"
        hint={form.tags.length ? undefined : 'Maksimal 10 tag.'}
        maxLength={40}
      />
      {form.tags.length ? (
        <View style={styles.tags}>
          {form.tags.map((t) => (
            <Pressable key={t} accessibilityRole="button" accessibilityLabel={`Hapus tag ${t}`} hitSlop={10} onPress={() => set('tags', form.tags.filter((x) => x !== t))} style={[styles.tag, { backgroundColor: colors.primarySoft }]}>
              <Text variant="label" color="primary">
                #{t}
              </Text>
              <X size={14} color={colors.primary} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {form.amount ? (
        <Text variant="caption" color="textMuted" align="center" style={{ marginTop: spacing.sm }}>
          {form.type === 'INCOME' ? 'Menambah' : form.type === 'EXPENSE' ? 'Mengurangi' : 'Memindahkan'} {formatRupiah(form.amount)}
          {form.status === 'PENDING' ? ' (setelah ditandai selesai)' : ''}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 36, maxWidth: 300, textAlign: 'left', paddingVertical: spacing.xs },
  two: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: -spacing.sm, marginBottom: spacing.lg },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
});
