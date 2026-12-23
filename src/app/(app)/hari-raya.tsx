import { router } from 'expo-router';
import { Gift, HandCoins, Moon, Plus, Users } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { addDays, addMonths, todayJakarta } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Button, Card, DateField, Divider, IconTile, MoneyField, Screen, Segmented, Select, Sheet, Text, TextField, useToast } from '@/components';
import { accountOptions, refreshFinance, useAccounts, useCategories, useRecurring } from '@/features/data';
import { shortDate } from '@/features/savings/GoalCard';
import { GoalForm } from '@/features/savings/forms';
import { errorMessage, fieldErrors, useApi, useAuth } from '@/lib/auth';
import { readJSON, writeJSON } from '@/lib/persist';
import type { Category, Recurring } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Nisab zakat = 85 gram emas; tarif zakat 2,5%. */
const NISAB_GRAM = 85;
const RATE = 0.025;
/** Usulan pembagian THR. Hanya saran; nominal bisa diatur sendiri lewat target tabungan. */
const THR_SPLIT = [
  { label: 'Zakat (2,5%)', pct: 2.5 },
  { label: 'Mudik & Lebaran', pct: 40 },
  { label: 'Tabungan / dana darurat', pct: 30 },
  { label: 'Baju, kue & angpao', pct: 27.5 },
];

/** Tanggal putaran ke-n (0 = putaran pertama). */
function roundDate(r: Pick<Recurring, 'startDate' | 'frequency' | 'interval'>, n: number) {
  return r.frequency === 'WEEKLY' ? addDays(r.startDate, n * 7 * r.interval) : addMonths(r.startDate, n * r.interval);
}

/** Buka formulir transaksi yang sudah terisi (kategori dicari dari nama bawaan). */
function openTx(p: { type: 'INCOME' | 'EXPENSE'; name: string; amount: number; cats?: Category[]; category?: string; sub?: string }) {
  const c = p.cats?.find((x) => x.name === p.category);
  const s = c?.subcategories.find((x) => x.name === p.sub);
  router.push({
    pathname: '/transaction/form',
    params: { type: p.type, name: p.name, amount: String(Math.round(p.amount)), ...(c ? { categoryId: c.id } : {}), ...(s ? { subcategoryId: s.id } : {}) },
  });
}

export default function HariRaya() {
  const rec = useRecurring();
  const accounts = useAccounts();
  const expenseCats = useCategories({ type: 'EXPENSE' });
  const incomeCats = useCategories({ type: 'INCOME' });
  const [arisanOpen, setArisanOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [thr, setThr] = useState<number | null>(null);
  const arisan = (rec.data?.items ?? []).filter((r) => r.kind === 'ARISAN' && r.isActive);

  return (
    <Screen title="Arisan, THR & zakat" back bottomInset={false} refreshing={rec.refreshing} onRefresh={rec.refetch}>
      <View style={{ gap: spacing.lg }}>
        <Section icon={Users} title="Arisan" action={<Button title="Tambah" icon={Plus} size="sm" variant="secondary" onPress={() => setArisanOpen(true)} />}>
          {arisan.length ? (
            arisan.map((r) => <ArisanCard key={r.id} r={r} incomeCats={incomeCats.data?.items} />)
          ) : (
            <Text variant="caption" color="textMuted">
              Setoran diingatkan seperti tagihan, dan giliran Anda menerima terlihat di sini.
            </Text>
          )}
        </Section>

        <ZakatCard cats={expenseCats.data?.items} income={rec.data?.summary.monthlyIncome ?? 0} wealth={accounts.data?.totalBalance ?? 0} />

        <Section icon={Gift} title="Rencana THR">
          <View style={styles.fields}>
            <MoneyField label="THR yang diterima" value={thr} onChange={setThr} />
          </View>
          {thr ? (
            <View style={{ gap: spacing.sm }}>
              {THR_SPLIT.map((s) => (
                <View key={s.label} style={styles.line}>
                  <Text color="textMuted">{s.label}</Text>
                  <Text weight="600">{formatRupiah(Math.round((thr * s.pct) / 100))}</Text>
                </View>
              ))}
              <Text variant="caption" color="textMuted">
                Hanya saran, sesuaikan dengan kebutuhan Anda.
              </Text>
            </View>
          ) : null}
        </Section>

        <Section icon={Moon} title="Dana mudik & Lebaran">
          <Text variant="caption" color="textMuted">
            Sisihkan sedikit tiap bulan agar gaji bulan Lebaran tidak terkuras.
          </Text>
          <Button title="Buat target tabungan" variant="secondary" onPress={() => setGoalOpen(true)} />
        </Section>
      </View>

      <ArisanForm visible={arisanOpen} onClose={() => setArisanOpen(false)} accounts={accounts.data?.items} cats={expenseCats.data?.items} />
      <GoalForm visible={goalOpen} onClose={() => setGoalOpen(false)} initial={{ name: 'Dana Lebaran & mudik', target: thr ? Math.round((thr * 40) / 100) : null }} />
    </Screen>
  );
}

function Section({ icon: Icon, title, action, children }: { icon: typeof Plus; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Card style={{ gap: spacing.md }}>
      <View style={styles.head}>
        <IconTile icon={Icon} color={colors.primaryText} />
        <Text weight="600" style={{ flex: 1 }}>
          {title}
        </Text>
        {action}
      </View>
      {children}
    </Card>
  );
}

function ArisanCard({ r, incomeCats }: { r: Recurring; incomeCats?: Category[] }) {
  const { colors } = useTheme();
  const today = todayJakarta();
  const members = r.arisanMembers ?? 1;
  const turn = r.arisanTurn ?? 1;
  const pot = r.amount * members;
  const myDate = roundDate(r, turn - 1);
  let round = 0;
  while (round < members && roundDate(r, round) <= today) round++;
  const mine = round >= turn;
  return (
    <View style={[styles.item, { borderColor: colors.border }]}>
      <View style={styles.line}>
        <Text weight="600" numberOfLines={1} style={{ flex: 1 }}>
          {r.name}
        </Text>
        <Text variant="caption" color="textMuted">
          Putaran {Math.max(round, 1)}/{members}
        </Text>
      </View>
      <Text variant="caption" color="textMuted">
        Setor {formatRupiah(r.amount)} {r.frequency === 'WEEKLY' ? 'per minggu' : 'per bulan'} · terima {formatRupiah(pot)}
      </Text>
      <Text variant="caption" color={mine ? 'income' : 'text'}>
        {mine ? `Giliran Anda sudah tiba (${shortDate(myDate)})` : `Giliran Anda ke-${turn}, ${shortDate(myDate)}`}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button title="Lihat setoran" size="sm" variant="secondary" onPress={() => router.push({ pathname: '/recurring/[id]', params: { id: r.id } })} />
        {mine ? (
          <Button title="Catat terima" size="sm" onPress={() => openTx({ type: 'INCOME', name: `Terima arisan ${r.name}`, amount: pot, cats: incomeCats, category: 'Pendapatan lainnya' })} />
        ) : null}
      </View>
    </View>
  );
}

function ArisanForm({ visible, onClose, accounts, cats }: { visible: boolean; onClose: () => void; accounts?: Parameters<typeof accountOptions>[0]; cats?: Category[] }) {
  const api = useApi();
  const toast = useToast();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [frequency, setFrequency] = useState<'MONTHLY' | 'WEEKLY'>('MONTHLY');
  const [members, setMembers] = useState('');
  const [turn, setTurn] = useState('');
  const [startDate, setStartDate] = useState<string | null>(todayJakarta());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const m = Number(members);
    const t = Number(turn);
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Nama arisan wajib diisi.';
    if (!amount) e.amount = 'Setoran harus lebih dari 0.';
    if (!(m >= 2)) e.arisanMembers = 'Anggota minimal 2.';
    if (!(t >= 1 && t <= m)) e.arisanTurn = 'Giliran antara 1 dan jumlah anggota.';
    if (!accountId) e.accountId = 'Pilih akun untuk setoran.';
    if (!startDate) e.startDate = 'Tanggal putaran pertama wajib diisi.';
    if (Object.keys(e).length) return setErrors(e);
    const c = cats?.find((x) => x.name === 'Sosial dan Ibadah') ?? cats?.[0];
    if (!c) return toast('Kategori pengeluaran belum ada.', 'error');
    setSaving(true);
    try {
      await api('/recurring', {
        method: 'POST',
        body: {
          name: name.trim(),
          type: 'EXPENSE',
          amount,
          accountId,
          categoryId: c.id,
          subcategoryId: c.subcategories.find((s) => s.name === 'Arisan')?.id ?? null,
          frequency,
          interval: 1,
          startDate,
          // Berakhir di putaran terakhir (satu putaran per anggota).
          endDate: roundDate({ startDate: startDate!, frequency, interval: 1 }, m - 1),
          mode: 'REMINDER',
          kind: 'ARISAN',
          arisanMembers: m,
          arisanTurn: t,
        },
      });
      toast('Arisan dicatat');
      refreshFinance();
      setName('');
      setAmount(null);
      setMembers('');
      setTurn('');
      setErrors({});
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const digits = (t: string) => t.replace(/\D/g, '').slice(0, 3);
  return (
    <Sheet visible={visible} onClose={onClose} title="Ikut arisan" footer={<Button title="Simpan" style={{ flex: 1 }} loading={saving} onPress={save} />}>
      <TextField label="Nama arisan" required value={name} onChangeText={setName} placeholder="mis. Arisan RT 05" maxLength={120} error={errors.name} />
      <MoneyField label="Setoran per putaran" required value={amount} onChange={setAmount} error={errors.amount} />
      <View style={{ marginBottom: spacing.lg }}>
        <Segmented
          value={frequency}
          onChange={setFrequency}
          options={[
            { value: 'MONTHLY', label: 'Bulanan' },
            { value: 'WEEKLY', label: 'Mingguan' },
          ]}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <TextField label="Jumlah anggota" required value={members} onChangeText={(t) => setMembers(digits(t))} keyboardType="number-pad" inputMode="numeric" error={errors.arisanMembers} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Giliran saya" required value={turn} onChangeText={(t) => setTurn(digits(t))} keyboardType="number-pad" inputMode="numeric" placeholder="mis. 3" error={errors.arisanTurn} />
        </View>
      </View>
      <DateField label="Putaran pertama" required value={startDate} onChange={setStartDate} error={errors.startDate} />
      <Select label="Setor dari akun" value={accountId} onChange={setAccountId} options={accountOptions(accounts)} error={errors.accountId} />
      {amount && Number(members) >= 2 ? (
        <Text variant="caption" color="textMuted">
          Total yang Anda terima saat giliran: {formatRupiah(amount * Number(members))}
        </Text>
      ) : null}
    </Sheet>
  );
}

const PRICE_FILE = 'zakat-gold-price';

function ZakatCard({ cats, income: defaultIncome, wealth: defaultWealth }: { cats?: Category[]; income: number; wealth: number }) {
  const [gold, setGold] = useState<number | null>(null);
  // undefined = belum disentuh (pakai angka otomatis); null = sengaja dikosongkan.
  const [income, setIncome] = useState<number | null>();
  const [wealth, setWealth] = useState<number | null>();
  const { hideAmounts } = useAuth();
  // Harga emas terakhir diingat di perangkat; harga berubah tiap hari, jadi pengguna yang mengisinya.
  useEffect(() => {
    readJSON<number>(PRICE_FILE).then((v) => v && setGold(v));
  }, []);
  const inc = income === undefined ? defaultIncome : (income ?? 0);
  const wl = wealth === undefined ? defaultWealth : (wealth ?? 0);
  const shown = (typed: number | null | undefined, auto: number) => (typed === undefined ? (hideAmounts ? null : auto || null) : typed);
  const nisab = gold ? gold * NISAB_GRAM : 0;
  const zIncome = nisab && inc >= nisab / 12 ? inc * RATE : 0;
  const zWealth = nisab && wl >= nisab ? wl * RATE : 0;

  const row = (label: string, due: number, note: string, name: string) => (
    <View style={{ gap: 2 }}>
      <View style={styles.line}>
        <Text color="textMuted">{label}</Text>
        <Text weight="600">{formatRupiah(Math.round(due))}</Text>
      </View>
      <View style={styles.line}>
        <Text variant="tiny" color="textMuted" style={{ flex: 1 }}>
          {note}
        </Text>
        {due > 0 ? <Button title="Catat bayar" size="sm" variant="ghost" onPress={() => openTx({ type: 'EXPENSE', name, amount: due, cats, category: 'Sosial dan Ibadah', sub: 'Zakat' })} /> : null}
      </View>
    </View>
  );

  return (
    <Section icon={HandCoins} title="Kalkulator zakat">
      <View style={styles.fields}>
        <MoneyField
          label="Harga emas per gram"
          value={gold}
          onChange={(v) => {
            setGold(v);
            if (v) void writeJSON(PRICE_FILE, v);
          }}
          hint={gold ? `Nisab ${NISAB_GRAM} gram = ${formatRupiah(nisab)} per tahun` : 'Isi harga emas hari ini'}
        />
        {gold ? (
          <>
            <MoneyField label="Penghasilan bulan ini" value={shown(income, defaultIncome)} onChange={setIncome} hint={defaultIncome && income === undefined ? 'Memakai jadwal gaji & pemasukan rutin' : undefined} />
            <MoneyField label="Total harta (saldo & tabungan)" value={shown(wealth, defaultWealth)} onChange={setWealth} hint={wealth === undefined ? 'Memakai total saldo semua akun' : undefined} />
          </>
        ) : null}
      </View>
      {gold ? (
        <>
          <Divider />
          {row('Zakat penghasilan', zIncome, zIncome ? '2,5% dari penghasilan bulan ini' : `Belum wajib: di bawah ${formatRupiah(Math.round(nisab / 12))} per bulan`, 'Zakat penghasilan')}
          {row('Zakat harta (maal)', zWealth, zWealth ? '2,5% bila harta ini sudah tersimpan 1 tahun' : `Belum wajib: di bawah nisab ${formatRupiah(nisab)}`, 'Zakat maal')}
        </>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // Kolom isian membawa jarak bawah sendiri; ditarik supaya kartu tidak berongga di bawah.
  fields: { marginBottom: -spacing.lg },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  item: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
});
