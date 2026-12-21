// Form transaksi berulang / tagihan (buat & ubah).
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { todayJakarta } from '@shared/dates';
import { Button, DateField, MoneyField, Segmented, Select, Sheet, Text, TextField, useToast } from '@/components';
import { accountOptions, categoryOptions, refreshFinance, useAccounts, useCategories } from '@/features/data';
import { errorMessage, fieldErrors, useApi } from '@/lib/auth';
import { FREQUENCY_LABEL, FREQUENCY_UNIT, RECURRING_KIND_LABEL, type Frequency, type Recurring, type RecurringKind, type RecurringMode } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type TxType = Recurring['type'];

export function frequencyText(r: Pick<Recurring, 'frequency' | 'interval'>) {
  return r.interval === 1 ? FREQUENCY_LABEL[r.frequency] : `Setiap ${r.interval} ${FREQUENCY_UNIT[r.frequency]}`;
}

export function RecurringForm({
  visible,
  onClose,
  item,
  initialMode = 'AUTO',
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  item?: Recurring | null;
  initialMode?: RecurringMode;
  onSaved?: (id: string) => void;
}) {
  const api = useApi();
  const toast = useToast();
  const { colors } = useTheme();
  const accounts = useAccounts();
  const categories = useCategories();

  const [type, setType] = useState<TxType>('EXPENSE');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [frequency, setFrequency] = useState<Frequency>('MONTHLY');
  const [intervalText, setIntervalText] = useState('1');
  const [startDate, setStartDate] = useState<string | null>(todayJakarta());
  const [endDate, setEndDate] = useState<string | null>(null);
  const [mode, setMode] = useState<RecurringMode>('AUTO');
  const [kind, setKind] = useState<RecurringKind>('OTHER');
  const [isActive, setIsActive] = useState(true);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  // Isi ulang form setiap kali dibuka.
  const [lastOpen, setLastOpen] = useState(false);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) {
      setType(item?.type ?? 'EXPENSE');
      setName(item?.name ?? '');
      setAmount(item?.amount ?? null);
      setAccountId(item?.account.id ?? null);
      setToAccountId(item?.toAccount?.id ?? null);
      setCategoryId(item?.category?.id ?? null);
      setFrequency(item?.frequency ?? 'MONTHLY');
      setIntervalText(String(item?.interval ?? 1));
      setStartDate(item?.startDate ?? todayJakarta());
      setEndDate(item?.endDate ?? null);
      setMode(item?.mode ?? initialMode);
      setKind(item?.kind ?? (initialMode === 'REMINDER' ? 'BILL' : 'OTHER'));
      setIsActive(item?.isActive ?? true);
      setNote(item?.note ?? '');
      setErrors({});
    }
  }

  const acc = accountId ?? accounts.data?.items.find((a) => !a.isArchived)?.id ?? null;
  const every = Number(intervalText) || 0;

  const save = async () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Nama wajib diisi.';
    if (!amount) e.amount = 'Nominal harus lebih dari 0.';
    if (!acc) e.accountId = 'Pilih akun.';
    if (type === 'TRANSFER' && (!toAccountId || toAccountId === acc)) e.toAccountId = 'Pilih akun tujuan yang berbeda.';
    if (type !== 'TRANSFER' && !categoryId) e.categoryId = 'Pilih kategori.';
    if (every < 1 || every > 365) e.interval = 'Isi 1–365.';
    if (!startDate) e.startDate = 'Tanggal mulai wajib diisi.';
    if (endDate && startDate && endDate < startDate) e.endDate = 'Harus setelah tanggal mulai.';
    if (Object.keys(e).length) return setErrors(e);
    setSaving(true);
    try {
      const body = {
        name: name.trim(),
        type,
        amount,
        accountId: acc,
        toAccountId: type === 'TRANSFER' ? toAccountId : null,
        categoryId: type === 'TRANSFER' ? null : categoryId,
        subcategoryId: item && item.category?.id === categoryId ? (item.subcategory?.id ?? null) : null,
        paymentMethod: item?.paymentMethod ?? null,
        note: note.trim() || null,
        frequency,
        interval: every,
        startDate,
        endDate,
        mode,
        kind,
        // Arisan diatur dari layar Arisan; di sini nilainya hanya diteruskan.
        arisanMembers: item?.arisanMembers ?? null,
        arisanTurn: item?.arisanTurn ?? null,
        isActive,
      };
      const r = item
        ? await api<{ recurring: Recurring }>(`/recurring/${item.id}`, { method: 'PUT', body })
        : await api<{ recurring: Recurring }>('/recurring', { method: 'POST', body });
      toast(item ? 'Jadwal diperbarui' : 'Jadwal dibuat', 'success');
      refreshFinance();
      onSaved?.(r.recurring.id);
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={item ? 'Ubah jadwal' : 'Transaksi berulang baru'}
      subtitle={item ? 'Perubahan berlaku untuk jadwal mulai hari ini; transaksi yang sudah tercatat tidak berubah.' : undefined}
      footer={<Button title="Simpan" style={{ flex: 1 }} loading={saving} onPress={save} testID="rec-save" />}
    >
      <View style={{ marginBottom: spacing.lg, gap: spacing.sm }}>
        <Segmented
          value={mode}
          onChange={setMode}
          testID="rec-mode"
          options={[
            { value: 'AUTO', label: 'Otomatis dicatat' },
            { value: 'REMINDER', label: 'Tagihan (tandai bayar)' },
          ]}
        />
        <Text variant="tiny" color="textMuted">
          {mode === 'AUTO'
            ? 'Transaksi dibuat otomatis setiap jadwal tiba, mis. gaji atau langganan auto-debet.'
            : 'Jadwal muncul di kalender & notifikasi. Transaksi baru dicatat saat Anda menandai "Bayar".'}
        </Text>
      </View>
      <View style={{ marginBottom: spacing.lg }}>
        <Segmented
          value={type}
          onChange={(v) => {
            setType(v);
            setCategoryId(null);
          }}
          options={[
            { value: 'EXPENSE', label: 'Pengeluaran' },
            { value: 'INCOME', label: 'Pemasukan' },
            { value: 'TRANSFER', label: 'Transfer' },
          ]}
        />
      </View>
      <TextField label="Nama" required value={name} onChangeText={setName} placeholder="mis. Listrik PLN, Gaji bulanan" maxLength={120} error={errors.name} testID="rec-name" />
      <MoneyField label="Nominal" required value={amount} onChange={setAmount} error={errors.amount} testID="rec-amount" />
      <Select
        label="Jenis jadwal"
        value={kind}
        onChange={(v) => v && setKind(v)}
        options={(Object.keys(RECURRING_KIND_LABEL) as RecurringKind[]).filter((k) => k !== 'ARISAN' || item?.kind === 'ARISAN').map((k) => ({ value: k, label: RECURRING_KIND_LABEL[k] }))}
      />
      <Select label={type === 'TRANSFER' ? 'Dari akun' : 'Akun'} required value={acc} onChange={setAccountId} options={accountOptions(accounts.data?.items)} error={errors.accountId} />
      {type === 'TRANSFER' ? (
        <Select label="Ke akun" required value={toAccountId} onChange={setToAccountId} options={accountOptions(accounts.data?.items, acc ?? undefined)} error={errors.toAccountId} />
      ) : (
        <Select label="Kategori" required searchable value={categoryId} onChange={setCategoryId} options={categoryOptions(categories.data?.items, type)} error={errors.categoryId} testID="rec-category" />
      )}
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1.4 }}>
          <Select
            label="Ulangi"
            value={frequency}
            onChange={(v) => v && setFrequency(v)}
            options={(Object.keys(FREQUENCY_LABEL) as Frequency[]).map((f) => ({ value: f, label: FREQUENCY_LABEL[f] }))}
            testID="rec-frequency"
          />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={`Setiap … ${FREQUENCY_UNIT[frequency]}`} value={intervalText} onChangeText={(t) => setIntervalText(t.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" error={errors.interval} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <DateField label="Mulai" required value={startDate} onChange={setStartDate} error={errors.startDate} />
        </View>
        <View style={{ flex: 1 }}>
          <DateField label="Berakhir (opsional)" value={endDate} onChange={setEndDate} allowClear min={startDate ?? undefined} error={errors.endDate} />
        </View>
      </View>
      <TextField label="Catatan" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Opsional" />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Text weight="600">Aktif</Text>
          <Text variant="tiny" color="textMuted">
            Jadwal nonaktif tidak dibuat & tidak diingatkan.
          </Text>
        </View>
        <Switch value={isActive} onValueChange={setIsActive} trackColor={{ true: colors.primary, false: colors.surfaceAlt }} accessibilityLabel="Jadwal aktif" />
      </View>
    </Sheet>
  );
}
