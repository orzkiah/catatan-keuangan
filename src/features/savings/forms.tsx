import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Button, DateField, MoneyField, Select, Sheet, Text, TextField, useToast } from '@/components';
import { accountOptions, refreshFinance, useAccounts } from '@/features/data';
import { ColorPicker, IconPicker } from '@/features/shared/ColorPicker';
import { errorMessage, fieldErrors, useApi } from '@/lib/auth';
import { ICONS, iconByName } from '@/lib/icons';
import type { SavingsGoal } from '@/lib/types';

export const GOAL_ICONS = Object.fromEntries(
  ['piggy-bank', 'shield-check', 'home', 'car', 'plane', 'laptop', 'smartphone', 'graduation-cap', 'heart-pulse', 'gift', 'sparkles', 'landmark'].map(
    (k) => [k, ICONS[k]!],
  ),
);

const NEW_ACCOUNT = '__new__';

export function GoalForm({ visible, onClose, goal, initial }: { visible: boolean; onClose: () => void; goal?: SavingsGoal | null; initial?: { name: string; target?: number | null } }) {
  const api = useApi();
  const toast = useToast();
  const accounts = useAccounts();
  const [name, setName] = useState('');
  const [target, setTarget] = useState<number | null>(null);
  const [deadline, setDeadline] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string>(NEW_ACCOUNT);
  const [color, setColor] = useState('#7339D6');
  const [icon, setIcon] = useState('piggy-bank');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  const [lastOpen, setLastOpen] = useState(false);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) {
      setName(goal?.name ?? initial?.name ?? '');
      setTarget(goal?.targetAmount ?? initial?.target ?? null);
      setDeadline(goal?.deadline ?? null);
      setAccountId(goal?.savingsAccount.id ?? NEW_ACCOUNT);
      setColor(goal?.color ?? '#7339D6');
      setIcon(goal?.icon ?? 'piggy-bank');
      setErrors({});
    }
  }

  const savingsAccounts = (accounts.data?.items ?? []).filter((a) => a.type === 'SAVINGS' && !a.isArchived);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Nama target wajib diisi.';
    if (!target) e.targetAmount = 'Nominal target harus lebih dari 0.';
    if (Object.keys(e).length) return setErrors(e);
    setSaving(true);
    const body = {
      name: name.trim(),
      targetAmount: target,
      deadline,
      savingsAccountId: accountId === NEW_ACCOUNT ? null : accountId,
      color,
      icon,
    };
    try {
      if (goal) await api(`/savings/${goal.id}`, { method: 'PUT', body: { ...body, savingsAccountId: body.savingsAccountId ?? undefined } });
      else await api('/savings', { method: 'POST', body });
      refreshFinance();
      toast(goal ? 'Target diperbarui' : 'Target tabungan dibuat');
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
      title={goal ? 'Ubah Target' : 'Target Tabungan Baru'}
      footer={<Button title="Simpan" style={{ flex: 1 }} loading={saving} onPress={save} testID="goal-save" />}
    >
      <TextField label="Nama target" required value={name} onChangeText={setName} placeholder="mis. Dana darurat, Liburan" maxLength={80} error={errors.name} testID="goal-name" />
      <MoneyField label="Nominal target" required value={target} onChange={setTarget} error={errors.targetAmount} testID="goal-target" />
      <DateField label="Tenggat (opsional)" value={deadline} onChange={setDeadline} allowClear min={todayJakarta()} error={errors.deadline} />
      <Select
        label="Disimpan di akun"
        value={accountId}
        onChange={(v) => v && setAccountId(v)}
        options={[
          { value: NEW_ACCOUNT, label: goal ? `Tetap: ${goal.savingsAccount.name}` : 'Buat akun tabungan baru', icon: iconByName('piggy-bank') },
          ...savingsAccounts
            .filter((a) => a.id !== goal?.savingsAccount.id)
            .map((a) => ({ value: a.id, label: a.name, description: formatRupiah(a.balance), icon: iconByName('piggy-bank'), color: a.color })),
        ]}
        error={errors.savingsAccountId}
      />
      <Text variant="caption" color="textMuted" style={{ marginTop: -8, marginBottom: 16 }}>
        Setoran dicatat sebagai transfer ke akun ini, jadi saldo akun dan target selalu sama. Transfer tidak dihitung sebagai pengeluaran.
      </Text>
      <ColorPicker value={color} onChange={setColor} />
      <IconPicker value={icon} onChange={setIcon} icons={GOAL_ICONS} color={color} />
    </Sheet>
  );
}

/** Setor ke / tarik dari target. */
export function EntrySheet({
  visible,
  onClose,
  goal,
  kind,
}: {
  visible: boolean;
  onClose: () => void;
  goal: SavingsGoal;
  kind: 'DEPOSIT' | 'WITHDRAW';
}) {
  const api = useApi();
  const toast = useToast();
  const accounts = useAccounts();
  const [amount, setAmount] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(todayJakarta());
  const [note, setNote] = useState('');
  const [requestId, setRequestId] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  const [lastOpen, setLastOpen] = useState(false);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) {
      setAmount(kind === 'DEPOSIT' && goal.requiredPerMonth ? Math.min(goal.requiredPerMonth, goal.remaining) || null : null);
      setAccountId(null);
      setDate(todayJakarta());
      setNote('');
      setErrors({});
      setRequestId(Crypto.randomUUID());
    }
  }

  const options = accountOptions(accounts.data?.items, goal.savingsAccount.id);
  const chosen = accountId ?? options[0]?.value ?? null;
  const deposit = kind === 'DEPOSIT';

  const save = async () => {
    const e: Record<string, string> = {};
    if (!amount) e.amount = 'Nominal harus lebih dari 0.';
    if (!deposit && amount && amount > goal.collected) e.amount = `Maksimal ${formatRupiah(goal.collected)} (saldo terkumpul).`;
    if (!chosen) e.accountId = 'Pilih akun.';
    if (!date) e.date = 'Tanggal wajib diisi.';
    if (Object.keys(e).length) return setErrors(e);
    setSaving(true);
    try {
      await api(`/savings/${goal.id}/entries`, {
        method: 'POST',
        body: { kind, amount, accountId: chosen, date, note: note.trim() || null, clientRequestId: requestId },
      });
      refreshFinance();
      toast(deposit ? `Setoran ${formatRupiah(amount!)} dicatat` : `Penarikan ${formatRupiah(amount!)} dicatat`);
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
      title={deposit ? 'Setor ke Tabungan' : 'Tarik dari Tabungan'}
      subtitle={`${goal.name} · terkumpul ${formatRupiah(goal.collected)}`}
      footer={<Button title={deposit ? 'Setor' : 'Tarik'} style={{ flex: 1 }} loading={saving} onPress={save} testID="entry-save" />}
    >
      <MoneyField
        label="Nominal"
        required
        value={amount}
        onChange={setAmount}
        error={errors.amount}
        hint={deposit ? (goal.remaining > 0 ? `Kurang ${formatRupiah(goal.remaining)} lagi menuju target.` : 'Target sudah tercapai.') : undefined}
        testID="entry-amount"
      />
      <Select
        label={deposit ? 'Dari akun' : 'Ke akun'}
        required
        value={chosen}
        onChange={setAccountId}
        options={options}
        error={errors.accountId}
      />
      <DateField label="Tanggal" required value={date} onChange={setDate} max={todayJakarta()} error={errors.date} />
      <TextField label="Catatan" value={note} onChangeText={setNote} placeholder="Opsional" maxLength={1000} />
      <Text variant="caption" color="textMuted">
        {deposit
          ? `Dicatat sebagai transfer ke ${goal.savingsAccount.name}.`
          : `Dicatat sebagai transfer dari ${goal.savingsAccount.name}.`}{' '}
        Tidak dihitung sebagai pemasukan atau pengeluaran.
      </Text>
    </Sheet>
  );
}
