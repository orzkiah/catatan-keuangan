import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { Camera, ChevronDown, ChevronUp, Clock, ImagePlus, ScanLine, Star, StickyNote, Tag as TagIcon, Trash2, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { isValidISODate, isValidTime, nowTimeJakarta, todayJakarta, type ISODate } from '@shared/dates';
import { currencySymbol, MAX_AMOUNT, parseRupiahInput, formatThousands } from '@shared/money';
import { Button, Card, DateField, ErrorState, IconButton, Loading, Screen, Segmented, Select, Text, TextField, useConfirm, useToast } from '@/components';
import { accountOptions, categoryPick, categoryPickerOptions, refreshFinance, splitCategoryPick, useAccounts, useCategories } from '@/features/data';
import { errorMessage, fieldErrors, useApi, useAuth, useFetchRaw } from '@/lib/auth';
import { uploadFile } from '@/lib/files';
import { ocrSupported, scanReceipt, type ScanResult } from '@/lib/ocr';
import { enqueue, isNetworkError } from '@/lib/offline';
import { resolveDetected, saveRule } from '@/features/autocapture/store';
import { celebrate } from '@/features/celebrate/SaveCelebration';
import { FavoriteChips, readLastPick, saveLastPick, useFavorites } from '@/features/transactions/quickEntry';
import { PAYMENT_METHOD_LABEL, type Account, type Category, type PaymentMethod, type Transaction, type TxStatus } from '@/lib/types';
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

/** Pilihan yang diingat HP (terakhir, favorit, hasil deteksi) bisa menunjuk akun atau kategori yang sudah diarsipkan atau dihapus. */
function dropGone(f: FormState, accounts?: Account[], categories?: Category[]): FormState {
  const account = (id: string | null) => (accounts && !accounts.some((a) => a.id === id && !a.isArchived) ? null : id);
  const cat = categories?.find((c) => c.id === f.categoryId);
  return {
    ...f,
    accountId: account(f.accountId),
    toAccountId: account(f.toAccountId),
    categoryId: categories && !cat ? null : f.categoryId,
    subcategoryId: categories && !cat?.subcategories.some((s) => s.id === f.subcategoryId) ? null : f.subcategoryId,
  };
}

export default function TransactionForm() {
  // amount/name/time/accountId/detected: dikirim dari layar Transaksi terdeteksi (notifikasi bank/e-wallet).
  const params = useLocalSearchParams<{
    id?: string;
    date?: string;
    type?: string;
    amount?: string;
    name?: string;
    time?: string;
    accountId?: string;
    toAccountId?: string;
    categoryId?: string;
    subcategoryId?: string;
    ruleKey?: string;
    detected?: string;
  }>();
  const editId = params.id;
  const api = useApi();
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const accounts = useAccounts();
  const categories = useCategories();

  const [draft, setForm] = useState<FormState>({
    type: params.type === 'INCOME' || params.type === 'TRANSFER' ? params.type : 'EXPENSE',
    name: params.name ?? '',
    amount: Number(params.amount) > 0 ? Number(params.amount) : null,
    // Tanggal otomatis terisi dari kalender/daftar bila dikirim lewat parameter
    date: params.date && isValidISODate(params.date) ? params.date : todayJakarta(),
    time: params.time && isValidTime(params.time) ? params.time : nowTimeJakarta(),
    accountId: params.accountId || null,
    toAccountId: params.toAccountId || null,
    categoryId: params.categoryId || null,
    subcategoryId: params.subcategoryId || null,
    paymentMethod: null,
    status: 'COMPLETED',
    note: '',
    tags: [],
  });
  const form = editId ? draft : dropGone(draft, accounts.data?.items, categories.data?.items);
  const [tagInput, setTagInput] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [loadingTx, setLoadingTx] = useState(!!editId);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Satu kunci idempotensi per form: tekan "Simpan" berkali-kali tetap hanya satu transaksi.
  const requestId = useRef(Crypto.randomUUID());
  // Notifikasi bank asal isian ini; hanya berlaku untuk transaksi pertama yang disimpan dari form ini.
  const source = useRef({ detected: params.detected, ruleKey: params.ruleKey });

  const favorites = useFavorites();
  const fetchRaw = useFetchRaw();
  const [receipt, setReceipt] = useState<ScanResult | null>(null);
  const [scanning, setScanning] = useState(false);

  // Foto struk → isi nominal, tanggal, dan nama toko otomatis; fotonya dilampirkan setelah transaksi tersimpan.
  const scan = async (source: 'camera' | 'library') => {
    setScanning(true);
    try {
      const r = await scanReceipt(source);
      if (!r) return;
      setReceipt(r);
      setForm((f) => ({
        ...f,
        type: f.type === 'TRANSFER' ? 'EXPENSE' : f.type,
        amount: r.amount ?? f.amount,
        date: r.date ?? f.date,
        name: f.name.trim() ? f.name : (r.merchant ?? f.name),
      }));
      const got = [r.amount && 'nominal', r.date && 'tanggal', r.merchant && 'nama toko'].filter(Boolean);
      toast(got.length ? `Terbaca: ${got.join(', ')}. Periksa lagi sebelum menyimpan.` : 'Struk kurang jelas, isi manual ya. Foto tetap dilampirkan.', got.length ? 'success' : 'info');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setScanning(false);
    }
  };

  // Catat lebih cepat: transaksi baru otomatis memakai akun/kategori terakhir untuk jenis yang sama.
  useEffect(() => {
    if (editId) return;
    const type = form.type;
    readLastPick(type).then((p) => {
      if (!p) return;
      setForm((f) =>
        f.type !== type
          ? f
          : {
              ...f,
              accountId: f.accountId ?? p.accountId,
              toAccountId: f.toAccountId ?? (type === 'TRANSFER' ? p.toAccountId : null),
              categoryId: f.categoryId ?? (type === 'TRANSFER' ? null : p.categoryId),
              subcategoryId: f.categoryId ? f.subcategoryId : type === 'TRANSFER' ? null : p.subcategoryId,
              paymentMethod: f.paymentMethod ?? p.paymentMethod,
            },
      );
    });
  }, [form.type, editId]);

  const pickOf = () => ({ accountId, toAccountId: form.toAccountId, categoryId: form.categoryId, subcategoryId: form.subcategoryId, paymentMethod: form.paymentMethod });

  const addFavorite = () => {
    if (!form.name.trim() || !form.amount || (form.type === 'TRANSFER' ? !form.toAccountId : !form.categoryId)) {
      toast('Isi nominal, nama, dan kategori dulu, lalu simpan sebagai favorit.', 'info');
      return;
    }
    favorites.add({ id: Crypto.randomUUID(), type: form.type, name: form.name.trim(), amount: form.amount, ...pickOf() });
    toast(`"${form.name.trim()}" disimpan ke favorit.`, 'success');
  };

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
        setMoreOpen(!!t.note || t.tags.length > 0 || t.status === 'PENDING');
      })
      .catch((e) => setLoadError(errorMessage(e)))
      .finally(() => setLoadingTx(false));
  }, [editId, api]);


  // Akun default = akun pertama (biasanya "Uang Tunai") bila pengguna belum memilih
  const accountId = form.accountId ?? (editId ? null : (accounts.data?.items[0]?.id ?? null));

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

  const finish = (addAnother: boolean) => {
    const { detected, ruleKey } = source.current;
    if (detected) void resolveDetected(detected);
    // Ingat nama & kategori pilihan pengguna untuk penerima yang sama berikutnya.
    if (ruleKey && form.type !== 'TRANSFER') void saveRule(ruleKey, { name: form.name.trim(), categoryId: form.categoryId, subcategoryId: form.subcategoryId });
    if (!addAnother) return close();
    source.current = { detected: undefined, ruleKey: undefined };
    requestId.current = Crypto.randomUUID();
    setReceipt(null);
    setForm((f) => ({ ...f, name: '', amount: null, note: '', tags: [], time: nowTimeJakarta() }));
  };

  const save = async (addAnother = false) => {
    if (saving || !validate()) return;
    setSaving(true);
    const body = {
      ...form,
      tags: addTag(),
      accountId,
      name: form.name.trim(),
      note: form.note.trim() || null,
      toAccountId: form.type === 'TRANSFER' ? form.toAccountId : null,
      categoryId: form.type === 'TRANSFER' ? null : form.categoryId,
      subcategoryId: form.type === 'TRANSFER' ? null : form.subcategoryId,
      clientRequestId: editId ? undefined : requestId.current,
    };
    if (!editId) void saveLastPick(form.type, pickOf());
    try {
      if (editId) await api(`/transactions/${editId}`, { method: 'PUT', body });
      else {
        const res = await api<{ transaction: Transaction }>('/transactions', { method: 'POST', body });
        if (receipt) await uploadFile(fetchRaw, `/transactions/${res.transaction.id}/attachments`, receipt).catch(() => toast('Transaksi tersimpan, tapi foto struk gagal dilampirkan.', 'error'));
      }
      refreshFinance();
      finish(addAnother);
      // Mengisi beruntun, mengubah, transfer, dan yang masih tertunda cukup pesan singkat.
      if (editId || addAnother || body.type === 'TRANSFER' || body.status !== 'COMPLETED') toast(editId ? 'Transaksi diperbarui' : 'Transaksi tersimpan');
      else celebrate({ type: body.type, amount: body.amount ?? 0, name: body.name, date: body.date ?? todayJakarta(), account: accounts.data?.items.find((a) => a.id === accountId)?.name });
    } catch (e) {
      // Tanpa sinyal: transaksi baru disimpan di HP dan dikirim otomatis saat online (edit tetap butuh koneksi).
      if (!editId && isNetworkError(e)) {
        await enqueue({ id: requestId.current, path: '/transactions', body, label: body.name, owner: user?.id ?? '' });
        toast(`Tanpa sinyal — transaksi disimpan di HP dan dikirim otomatis saat online.${receipt ? ' Foto struknya tidak ikut; lampirkan lagi nanti.' : ''}`, receipt ? 'warning' : 'info');
        finish(addAnother);
        return;
      }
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
    const t = tagInput.trim().toLowerCase().replace(/,/g, '').slice(0, 40);
    const next = t && !form.tags.includes(t) && form.tags.length < 10 ? [...form.tags, t] : form.tags;
    set('tags', next);
    setTagInput('');
    return next;
  };

  const onTimeChange = (v: string) => {
    const digits = v.replace(/[^0-9]/g, '').slice(0, 4);
    set('time', digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
  };

  const typeColor = form.type === 'INCOME' ? colors.income : form.type === 'EXPENSE' ? colors.expense : colors.transfer;
  // Isian yang tersembunyi tetap terlihat ringkasannya, supaya metode bayar yang terisi otomatis tidak luput.
  const extras = [
    form.paymentMethod && PAYMENT_METHOD_LABEL[form.paymentMethod],
    form.status === 'PENDING' && 'Tertunda',
    form.note.trim() && 'Ada catatan',
    form.tags.length > 0 && `${form.tags.length} tag`,
  ].filter(Boolean);

  if (loadingTx) return <Screen title="Edit transaksi" back bottomInset={false}><Loading /></Screen>;
  if (loadError) return <Screen title="Edit transaksi" back bottomInset={false}><ErrorState message={loadError} /></Screen>;

  return (
    <Screen
      title={editId ? 'Edit transaksi' : 'Tambah transaksi'}
      back={close}
      maxWidth={640}
      bottomInset={false}
      right={
        editId ? (
          <IconButton icon={Trash2} variant="surface" color={colors.expense} accessibilityLabel="Hapus transaksi" onPress={remove} />
        ) : (
          <Button title="Favorit" icon={Star} variant="ghost" size="sm" onPress={addFavorite} accessibilityLabel="Simpan isian ini sebagai favorit" />
        )
      }
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {!editId ? <Button title="Simpan & baru" accessibilityLabel="Simpan lalu tambah transaksi lagi" variant="secondary" onPress={() => save(true)} disabled={saving} style={{ flex: 1 }} /> : null}
          <Button title={editId ? 'Simpan perubahan' : 'Simpan'} onPress={() => save(false)} loading={saving} style={{ flex: 1 }} testID="tx-save" />
        </View>
      }
    >
      {!editId && ocrSupported ? (
        <View style={styles.scanRow}>
          <ScanLine size={18} color={colors.primaryText} />
          <Text variant="label" style={{ flex: 1 }}>
            {scanning ? 'Membaca struk…' : receipt ? 'Struk terlampir' : 'Isi otomatis dari foto struk'}
          </Text>
          <IconButton icon={Camera} variant="surface" onPress={() => scan('camera')} disabled={scanning} accessibilityLabel="Foto struk dengan kamera" />
          <IconButton icon={ImagePlus} variant="surface" onPress={() => scan('library')} disabled={scanning} accessibilityLabel="Pilih foto struk dari galeri" />
        </View>
      ) : null}
      {!editId ? (
        <FavoriteChips
          items={favorites.items}
          onPick={(f) => {
            setForm((x) => ({ ...x, type: f.type, name: f.name, amount: f.amount, accountId: f.accountId, toAccountId: f.toAccountId, categoryId: f.categoryId, subcategoryId: f.subcategoryId, paymentMethod: f.paymentMethod }));
            setErrors({});
          }}
          onRemove={(f) => favorites.remove(f.id)}
        />
      ) : null}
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
        <Select
          label="Kategori"
          required
          searchable
          placeholder="Pilih kategori"
          value={categoryPick(form.categoryId, form.subcategoryId)}
          onChange={(v) => setForm((f) => ({ ...f, ...splitCategoryPick(v) }))}
          options={categoryPickerOptions(categories.data?.items, form.type)}
          error={errors.categoryId}
          testID="tx-category"
        />
      ) : null}

      <View style={styles.two}>
        <View style={{ flex: 1 }}>
          <Select
            label={form.type === 'TRANSFER' ? 'Dari akun' : form.type === 'INCOME' ? 'Masuk ke akun' : 'Dibayar dari akun'}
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

      <Pressable
        accessibilityRole="button"
        aria-expanded={moreOpen}
        onPress={() => setMoreOpen(!moreOpen)}
        style={({ pressed }) => [styles.more, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border }]}
        testID="tx-more"
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text weight="600">Detail lainnya</Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {extras.length ? extras.join(', ') : 'Metode bayar, status, catatan, tag'}
          </Text>
        </View>
        {moreOpen ? <ChevronUp size={20} color={colors.textMuted} /> : <ChevronDown size={20} color={colors.textMuted} />}
      </Pressable>

      {moreOpen ? (
        <>
          <View style={styles.two}>
            <View style={{ flex: 1 }}>
              <Select
                label="Metode bayar"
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
                <Pressable key={t} accessibilityRole="button" accessibilityLabel={`Hapus tag ${t}`} hitSlop={4} onPress={() => set('tags', form.tags.filter((x) => x !== t))} style={({ pressed }) => [styles.tag, { backgroundColor: pressed ? colors.primaryTint : colors.primarySoft }]}>
                  <Text variant="label" color="primary">
                    #{t}
                  </Text>
                  <X size={14} color={colors.primaryText} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 36, maxWidth: 300, textAlign: 'left', paddingVertical: spacing.xs },
  two: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  scanRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  more: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, marginBottom: spacing.lg },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: -spacing.sm, marginBottom: spacing.lg },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.md, minHeight: 40, borderRadius: radius.pill },
});
