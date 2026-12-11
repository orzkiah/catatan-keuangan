import { useState } from 'react';
import { Button, MoneyField, Select, Sheet, TextField, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { ColorPicker } from '@/features/shared/ColorPicker';
import { errorMessage, fieldErrors, useApi } from '@/lib/auth';
import { ACCOUNT_TYPE_ICON, iconByName } from '@/lib/icons';
import { ACCOUNT_TYPE_LABEL, type Account, type AccountType } from '@/lib/types';

export function AccountForm({ visible, onClose, account }: { visible: boolean; onClose: () => void; account?: Account | null }) {
  const api = useApi();
  const toast = useToast();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('BANK');
  const [initial, setInitial] = useState<number | null>(0);
  const [negative, setNegative] = useState(false);
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#2D4BFF');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  const [lastOpen, setLastOpen] = useState(false);
  // Isi ulang form setiap kali dibuka
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) {
    setName(account?.name ?? '');
    setType(account?.type ?? 'BANK');
    setInitial(account ? Math.abs(account.initialBalance) : 0);
    setNegative((account?.initialBalance ?? 0) < 0);
    setDescription(account?.description ?? '');
    setColor(account?.color ?? '#2D4BFF');
    setErrors({});
    }
  }

  const save = async () => {
    if (!name.trim()) return setErrors({ name: 'Nama akun wajib diisi.' });
    setSaving(true);
    const body = {
      name: name.trim(),
      type,
      initialBalance: (initial ?? 0) * (negative ? -1 : 1),
      description: description.trim() || null,
      color,
      icon: ACCOUNT_TYPE_ICON[type],
    };
    try {
      if (account) await api(`/accounts/${account.id}`, { method: 'PUT', body });
      else await api('/accounts', { method: 'POST', body });
      refreshFinance();
      toast(account ? 'Akun diperbarui' : 'Akun ditambahkan');
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={account ? 'Edit Akun' : 'Tambah Akun'}
      footer={<Button title="Simpan" style={{ flex: 1 }} loading={saving} onPress={save} testID="account-save" />}
    >
      <TextField label="Nama akun" required value={name} onChangeText={setName} placeholder="mis. BCA, GoPay, Dompet" maxLength={60} error={errors.name} testID="account-name" />
      <Select
        label="Jenis akun"
        value={type}
        onChange={(v) => v && setType(v)}
        options={(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((t) => ({ value: t, label: ACCOUNT_TYPE_LABEL[t], icon: iconByName(ACCOUNT_TYPE_ICON[t]) }))}
      />
      <MoneyField
        label="Saldo awal"
        value={initial}
        onChange={setInitial}
        error={errors.initialBalance}
        hint={account ? 'Mengubah saldo awal akan menghitung ulang saldo saat ini.' : 'Saldo saat akun mulai dicatat.'}
      />
      {type === 'CREDIT_CARD' ? (
        <Select
          label="Saldo awal berupa"
          value={negative ? 'debt' : 'credit'}
          onChange={(v) => setNegative(v === 'debt')}
          options={[
            { value: 'debt', label: 'Tagihan (saldo negatif)' },
            { value: 'credit', label: 'Kelebihan bayar (saldo positif)' },
          ]}
        />
      ) : null}
      <TextField label="Deskripsi" value={description} onChangeText={setDescription} placeholder="Opsional, mis. nomor rekening akhir 1234" maxLength={255} />
      <ColorPicker value={color} onChange={setColor} />
    </Sheet>
  );
}
