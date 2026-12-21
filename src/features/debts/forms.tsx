import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { addMonths, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Button, DateField, FieldLabel, MoneyField, Segmented, Select, Sheet, Text, TextField, useToast } from '@/components';
import { accountOptions, refreshFinance, useAccounts } from '@/features/data';
import { shortDate } from '@/features/savings/GoalCard';
import { errorMessage, fieldErrors, useApi } from '@/lib/auth';
import type { Debt, DebtKind, DebtPayment } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { PROVIDERS } from './providers';
import { spacing } from '@/theme/tokens';

export function DebtForm({
  visible,
  onClose,
  debt,
  initialKind = 'PAYABLE',
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  debt?: Debt | null;
  initialKind?: DebtKind;
  onCreated?: (id: string) => void;
}) {
  const api = useApi();
  const toast = useToast();
  const { colors } = useTheme();
  const accounts = useAccounts();
  const [kind, setKind] = useState<DebtKind>('PAYABLE');
  const [counterparty, setCounterparty] = useState('');
  const [principal, setPrincipal] = useState<number | null>(null);
  const [startDate, setStartDate] = useState<string | null>(todayJakarta());
  const [installment, setInstallment] = useState(false);
  const [count, setCount] = useState('');
  const [firstDue, setFirstDue] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [monthly, setMonthly] = useState<number | null>(null);
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [recordCashflow, setRecordCashflow] = useState(false);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  const [lastOpen, setLastOpen] = useState(false);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) {
      setKind(debt?.kind ?? initialKind);
      setCounterparty(debt?.counterparty ?? '');
      setPrincipal(debt?.principal ?? null);
      setStartDate(debt?.startDate ?? todayJakarta());
      setInstallment(debt?.isInstallment ?? false);
      setCount(debt?.installmentCount ? String(debt.installmentCount) : '');
      setFirstDue(null);
      setProvider(null);
      setMonthly(null);
      setDueDate(debt?.dueDate ?? null);
      setAccountId(debt?.account?.id ?? null);
      setRecordCashflow(false);
      setNote(debt?.note ?? '');
      setErrors({});
    }
  }

  const n = Number(count) || 0;
  const perInstallment = installment && principal && n >= 2 ? Math.floor(principal / n) : null;
  const interest = monthly && principal && n >= 2 ? monthly * n - principal : null;
  const payable = kind === 'PAYABLE';

  const save = async () => {
    const e: Record<string, string> = {};
    if (!counterparty.trim()) e.counterparty = 'Nama pihak wajib diisi.';
    if (!principal) e.principal = 'Nominal harus lebih dari 0.';
    if (!debt && !startDate) e.startDate = 'Tanggal mulai wajib diisi.';
    if (!debt && installment && (n < 2 || n > 360)) e.installmentCount = 'Jumlah cicilan 2–360 kali.';
    if (!debt && installment && monthly && principal && n >= 2 && monthly * n < principal) e.installmentAmount = 'Total cicilan lebih kecil dari pokok.';
    if (recordCashflow && !accountId) e.accountId = 'Pilih akun untuk mencatat arus kas.';
    if (Object.keys(e).length) return setErrors(e);
    setSaving(true);
    try {
      if (debt) {
        await api(`/debts/${debt.id}`, {
          method: 'PUT',
          body: {
            counterparty: counterparty.trim(),
            ...(debt.isInstallment ? {} : { principal, dueDate }),
            accountId,
            note: note.trim() || null,
          },
        });
        toast('Data diperbarui');
      } else {
        const r = await api<{ debt: Debt }>('/debts', {
          method: 'POST',
          body: {
            kind,
            counterparty: counterparty.trim(),
            principal,
            startDate,
            isInstallment: installment,
            installmentCount: installment ? n : null,
            firstDueDate: installment ? firstDue : null,
            provider: installment && payable ? provider : null,
            installmentAmount: installment ? monthly : null,
            dueDate: installment ? null : dueDate,
            accountId,
            note: note.trim() || null,
            recordCashflow,
          },
        });
        toast(payable ? 'Utang dicatat' : 'Piutang dicatat');
        onCreated?.(r.debt.id);
      }
      refreshFinance();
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
      title={debt ? `Ubah ${payable ? 'Utang' : 'Piutang'}` : 'Catat Utang / Piutang'}
      footer={<Button title="Simpan" style={{ flex: 1 }} loading={saving} onPress={save} testID="debt-save" />}
    >
      {!debt ? (
        <View style={{ marginBottom: spacing.lg }}>
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'PAYABLE', label: 'Utang saya' },
              { value: 'RECEIVABLE', label: 'Piutang (dipinjam orang)' },
            ]}
          />
        </View>
      ) : null}
      <TextField
        label={payable ? 'Meminjam dari' : 'Dipinjam oleh'}
        required
        value={counterparty}
        onChangeText={setCounterparty}
        placeholder={payable ? 'mis. Bank, Koperasi, Andi' : 'mis. Budi'}
        maxLength={100}
        error={errors.counterparty}
        testID="debt-counterparty"
      />
      <MoneyField
        label="Nominal awal"
        required
        value={principal}
        onChange={setPrincipal}
        error={errors.principal}
        editable={!debt?.isInstallment}
        hint={debt?.isInstallment ? 'Nominal utang cicilan tidak dapat diubah karena jadwal sudah dibuat.' : undefined}
        testID="debt-principal"
      />
      {!debt ? <DateField label="Tanggal mulai" required value={startDate} onChange={setStartDate} error={errors.startDate} /> : null}

      {!debt ? (
        <View style={{ marginBottom: spacing.lg }}>
          <FieldLabel label="Cara pelunasan" />
          <Segmented
            value={installment ? 'inst' : 'once'}
            onChange={(v) => setInstallment(v === 'inst')}
            options={[
              { value: 'once', label: 'Bebas / sekali bayar' },
              { value: 'inst', label: 'Cicilan bulanan' },
            ]}
          />
        </View>
      ) : null}

      {!debt && installment ? (
        <>
          {payable ? (
            <Select
              label="Paylater / kartu kredit (opsional)"
              value={provider}
              onChange={(v) => {
                setProvider(v);
                const p = PROVIDERS.find((x) => x.id === v);
                if (p && !counterparty.trim()) setCounterparty(p.label);
              }}
              options={PROVIDERS.map((p) => ({ value: p.id, label: p.label }))}
              placeholder="Pilih bila dari paylater"
              allowClear
            />
          ) : null}
          <TextField
            label="Jumlah cicilan"
            required
            value={count}
            onChangeText={(t) => setCount(t.replace(/\D/g, '').slice(0, 3))}
            keyboardType="number-pad"
            inputMode="numeric"
            placeholder="mis. 12"
            error={errors.installmentCount}
            hint={perInstallment && !monthly ? `± ${formatRupiah(perInstallment)} per bulan` : undefined}
            testID="debt-count"
          />
          <MoneyField
            label="Cicilan per bulan (opsional)"
            value={monthly}
            onChange={setMonthly}
            error={errors.installmentAmount}
            hint={interest !== null && interest >= 0 ? `Sesuai tagihan, termasuk bunga. Total bunga ${formatRupiah(interest)}` : 'Isi sesuai tagihan bila ada bunga; kosongkan untuk membagi rata nominal'}
          />
          <DateField
            label="Cicilan pertama"
            value={firstDue ?? (startDate ? addMonths(startDate, 1) : null)}
            onChange={setFirstDue}
            min={startDate ?? undefined}
            error={errors.firstDueDate}
          />
        </>
      ) : null}

      {!(debt?.isInstallment ?? installment) ? (
        <DateField label="Jatuh tempo (opsional)" value={dueDate} onChange={setDueDate} allowClear min={debt?.startDate ?? startDate ?? undefined} error={errors.dueDate} />
      ) : null}

      <Select
        label="Akun terkait"
        value={accountId}
        onChange={setAccountId}
        options={accountOptions(accounts.data?.items)}
        allowClear
        clearLabel="Tidak ada"
        error={errors.accountId}
      />
      {!debt ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg }}>
          <View style={{ flex: 1 }}>
            <Text weight="600">{payable ? 'Catat uang pinjaman yang diterima' : 'Catat uang yang dipinjamkan'}</Text>
            <Text variant="caption" color="textMuted">
              {payable
                ? 'Menambah saldo akun terkait sebagai pemasukan "Pendapatan lainnya".'
                : 'Mengurangi saldo akun terkait sebagai pengeluaran "Keuangan".'}
            </Text>
          </View>
          <Switch
            value={recordCashflow}
            onValueChange={setRecordCashflow}
            trackColor={{ true: colors.primary, false: colors.surfaceAlt }}
            accessibilityLabel="Catat arus kas saat dibuat"
          />
        </View>
      ) : null}
      <TextField label="Catatan" value={note} onChangeText={setNote} placeholder="Opsional" multiline maxLength={1000} />
    </Sheet>
  );
}

/** Mencatat pembayaran: cicilan terjadwal, atau nominal bebas untuk utang tanpa cicilan. */
export function PaymentSheet({
  visible,
  onClose,
  debt,
  payments,
  paymentId,
}: {
  visible: boolean;
  onClose: () => void;
  debt: Debt;
  payments: DebtPayment[];
  paymentId?: string | null;
}) {
  const api = useApi();
  const toast = useToast();
  const accounts = useAccounts();
  const [selected, setSelected] = useState<string | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(todayJakarta());
  const [note, setNote] = useState('');
  const [requestId, setRequestId] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  const scheduled = payments.filter((p) => p.status === 'SCHEDULED');
  const [lastOpen, setLastOpen] = useState(false);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) {
      setSelected(paymentId ?? scheduled[0]?.id ?? null);
      setAmount(debt.isInstallment ? null : debt.remaining);
      setAccountId(debt.account?.id ?? null);
      setDate(todayJakarta());
      setNote('');
      setErrors({});
      setRequestId(Crypto.randomUUID());
    }
  }

  const options = accountOptions(accounts.data?.items);
  const chosenAccount = accountId ?? options[0]?.value ?? null;
  const inst = scheduled.find((p) => p.id === selected);
  const payable = debt.kind === 'PAYABLE';

  const save = async () => {
    const e: Record<string, string> = {};
    if (debt.isInstallment && !inst) e.paymentId = 'Pilih cicilan.';
    if (!debt.isInstallment && !amount) e.amount = 'Nominal harus lebih dari 0.';
    if (!debt.isInstallment && amount && amount > debt.remaining) e.amount = `Maksimal ${formatRupiah(debt.remaining)} (sisa).`;
    if (!chosenAccount) e.accountId = 'Pilih akun.';
    if (!date) e.date = 'Tanggal wajib diisi.';
    if (Object.keys(e).length) return setErrors(e);
    setSaving(true);
    try {
      await api(`/debts/${debt.id}/payments`, {
        method: 'POST',
        body: {
          paymentId: debt.isInstallment ? inst!.id : null,
          amount: debt.isInstallment ? null : amount,
          accountId: chosenAccount,
          date,
          note: note.trim() || null,
          clientRequestId: requestId,
        },
      });
      refreshFinance();
      toast(`${payable ? 'Pembayaran' : 'Penerimaan'} ${formatRupiah(debt.isInstallment ? inst!.amount : amount!)} dicatat`);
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
      title={payable ? 'Bayar Utang' : 'Terima Pembayaran'}
      subtitle={`${debt.counterparty} · sisa ${formatRupiah(debt.remaining)}`}
      footer={<Button title={payable ? 'Bayar' : 'Terima'} style={{ flex: 1 }} loading={saving} onPress={save} testID="payment-save" />}
    >
      {debt.isInstallment ? (
        <Select
          label="Cicilan"
          required
          value={selected}
          onChange={setSelected}
          options={scheduled.map((p) => ({
            value: p.id,
            label: `Cicilan ${payments.indexOf(p) + 1} · ${formatRupiah(p.amount)}`,
            description: `Jatuh tempo ${shortDate(p.dueDate)}`,
          }))}
          error={errors.paymentId}
        />
      ) : (
        <MoneyField label="Nominal" required value={amount} onChange={setAmount} error={errors.amount} hint={`Sisa ${formatRupiah(debt.remaining)}`} testID="payment-amount" />
      )}
      <Select label={payable ? 'Dibayar dari akun' : 'Diterima di akun'} required value={chosenAccount} onChange={setAccountId} options={options} error={errors.accountId} />
      <DateField label="Tanggal" required value={date} onChange={setDate} max={todayJakarta()} error={errors.date} />
      <TextField label="Catatan" value={note} onChangeText={setNote} placeholder="Opsional" maxLength={1000} />
      <Text variant="caption" color="textMuted">
        {payable
          ? 'Dicatat sebagai pengeluaran Keuangan › Pembayaran utang dan mengurangi saldo akun.'
          : 'Dicatat sebagai pemasukan "Pendapatan lainnya" dan menambah saldo akun.'}
      </Text>
    </Sheet>
  );
}
