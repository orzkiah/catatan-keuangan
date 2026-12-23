import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, MoneyField, Select, Sheet, Text, TextField, useToast } from '@/components';
import { BRANDS, BrandLogo, brandForAccount, brandIcon, type Brand } from '@/features/accounts/brands';
import { refreshFinance } from '@/features/data';
import { errorMessage, fieldErrors, useApi } from '@/lib/auth';
import { ACCOUNT_TYPE_ICON, iconByName } from '@/lib/icons';
import { ACCOUNT_TYPE_LABEL, type Account, type AccountType } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export function AccountForm({ visible, onClose, account }: { visible: boolean; onClose: () => void; account?: Account | null }) {
  const api = useApi();
  const toast = useToast();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('BANK');
  const [initial, setInitial] = useState<number | null>(0);
  const [negative, setNegative] = useState(false);
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#2D4BFF');
  const [brand, setBrand] = useState<Brand | undefined>();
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
    setBrand(account ? brandForAccount(account) : undefined);
    setErrors({});
    }
  }

  // Pilihan "Tagihan" hanya terlihat di kartu kredit: begitu jenisnya diganti, tandanya tidak boleh tertinggal diam-diam.
  const changeType = (t: AccountType) => {
    if (t === type) return;
    if (t === 'CREDIT_CARD') setNegative(true);
    else if (type === 'CREDIT_CARD') setNegative(!!account && account.type !== 'CREDIT_CARD' && account.initialBalance < 0);
    setType(t);
  };

  const save = async () => {
    if (!name.trim()) return setErrors({ name: 'Nama akun wajib diisi.' });
    setSaving(true);
    const body = {
      name: name.trim(),
      type,
      initialBalance: (initial ?? 0) * (negative ? -1 : 1),
      description: description.trim() || null,
      color,
      icon: brand ? brandIcon(brand.key) : ACCOUNT_TYPE_ICON[type],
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
      title={account ? 'Edit akun' : 'Tambah akun'}
      footer={<Button title="Simpan" style={{ flex: 1 }} loading={saving} onPress={save} testID="account-save" />}
    >
      <BrandPicker
        value={brand}
        onChange={(b) => {
          // Nama yang masih kosong atau sama dengan merek sebelumnya ikut diganti; nama buatan sendiri dibiarkan.
          if (b && (!name.trim() || name === brand?.name)) setName(b.name);
          if (b) {
            // Kartu kredit dari sebuah bank tetap kartu kredit.
            if (type !== 'CREDIT_CARD') changeType(b.type);
            setColor(b.color);
          }
          setBrand(b);
        }}
      />
      <TextField label="Nama akun" required value={name} onChangeText={setName} placeholder="mis. BCA, GoPay, Dompet" maxLength={60} error={errors.name} testID="account-name" />
      <Select
        label="Jenis akun"
        value={type}
        onChange={(v) => v && changeType(v)}
        options={(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((t) => ({ value: t, label: ACCOUNT_TYPE_LABEL[t], icon: iconByName(ACCOUNT_TYPE_ICON[t]) }))}
      />
      <MoneyField
        label="Saldo awal"
        value={initial}
        onChange={setInitial}
        error={errors.initialBalance}
        hint={account ? 'Mengubah saldo awal akan menghitung ulang saldo saat ini.' : 'Saldo saat akun mulai dicatat.'}
      />
      {type === 'CREDIT_CARD' ? <CardBalanceKind label="Saldo awal berupa" owed={negative} onChange={setNegative} /> : null}
      <TextField label="Deskripsi" value={description} onChangeText={setDescription} placeholder="Opsional, mis. nomor rekening akhir 1234" maxLength={255} />
    </Sheet>
  );
}

/** Saldo kartu kredit: kolom nominal tidak punya tanda minus, jadi arahnya dipilih di sini. */
export function CardBalanceKind({ label, owed, onChange }: { label: string; owed: boolean; onChange: (owed: boolean) => void }) {
  return (
    <Select
      label={label}
      value={owed ? 'debt' : 'credit'}
      onChange={(v) => onChange(v === 'debt')}
      options={[
        { value: 'debt', label: 'Tagihan (saldo negatif)' },
        { value: 'credit', label: 'Kelebihan bayar (saldo positif)' },
      ]}
    />
  );
}

/** Pilihan logo asli, dipisah per kategori. Ketuk lagi untuk membatalkan (kembali ke ikon biasa). */
const BRAND_GROUPS = [
  { title: 'Bank', items: BRANDS.filter((b) => b.type === 'BANK') },
  { title: 'E-wallet', items: BRANDS.filter((b) => b.type !== 'BANK') },
];

function BrandPicker({ value, onChange }: { value?: Brand; onChange: (b?: Brand) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.md, marginBottom: spacing.xl }}>
      {BRAND_GROUPS.map((g) => (
        <View key={g.title} style={{ gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            {g.title}
          </Text>
          <View style={styles.grid}>
            {g.items.map((b) => {
              const selected = value?.key === b.key;
              return (
                <Pressable
                  key={b.key}
                  accessibilityRole="radio"
                  accessibilityLabel={b.name}
                  aria-checked={selected}
                  onPress={() => onChange(selected ? undefined : b)}
                  style={({ pressed }) => [
                    styles.tile,
                    {
                      backgroundColor: selected ? colors.primarySoft : colors.surfaceAlt,
                      borderColor: selected ? colors.primary : 'transparent',
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <BrandLogo brand={b} size={22} />
                  <Text variant="tiny" color={selected ? 'primary' : 'textMuted'} numberOfLines={1}>
                    {b.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // 4 kolom di HP; tinggi ≥ 44 px agar mudah diketuk.
  tile: { width: '23%', minHeight: 64, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 0, paddingVertical: spacing.sm, borderWidth: 2 },
});
