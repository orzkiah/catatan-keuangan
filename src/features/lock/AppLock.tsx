import { Delete, Fingerprint, Lock } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Sheet, Text } from '@/components';
import { useAuth } from '@/lib/auth';
import { bioEnabled, bioUnlock, checkPin, clearPin, hasPin, PIN_LENGTH, setPin } from '@/lib/pin';
import { invalidate } from '@/lib/query';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

/** Terkunci lagi bila aplikasi ditinggal ke latar belakang lebih lama dari ini. */
const RELOCK_MS = 60_000;
const MAX_TRIES = 5;
const COOLDOWN_MS = 30_000;

/** Titik PIN + papan angka. Memanggil onComplete saat angka ke-4 diketik. */
export function PinPad({
  title,
  error,
  disabled,
  onComplete,
  onBio,
}: {
  title: string;
  error?: string;
  disabled?: boolean;
  onComplete: (pin: string) => void;
  /** Tampilkan tombol sidik jari di pojok kiri bawah papan angka. */
  onBio?: () => void;
}) {
  const { colors } = useTheme();
  const [pin, setPinValue] = useState('');

  const press = (d: string) => {
    if (disabled || pin.length >= PIN_LENGTH) return;
    const next = pin + d;
    setPinValue(next);
    // Setelah dicek, isian dikosongkan agar bisa langsung mengetik ulang bila salah.
    if (next.length === PIN_LENGTH)
      setTimeout(() => {
        setPinValue('');
        onComplete(next);
      }, 120);
  };

  return (
    <View style={styles.pad}>
      <Text variant="subheading" align="center">
        {title}
      </Text>
      <View style={styles.dots} accessible accessibilityLabel={`${pin.length} dari ${PIN_LENGTH} angka diisi`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View key={i} style={[styles.dot, { borderColor: error ? colors.expense : colors.primaryText }, i < pin.length && { backgroundColor: error ? colors.expense : colors.primaryText }]} />
        ))}
      </View>
      <Text variant="caption" color="expense" align="center" style={{ minHeight: 18 }}>
        {error ?? ''}
      </Text>
      <View style={styles.keys}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k) =>
          k === '' ? (
            onBio ? (
              <Pressable key="bio" onPress={onBio} accessibilityRole="button" accessibilityLabel="Buka dengan sidik jari atau wajah" style={styles.key}>
                <Fingerprint size={28} color={colors.primaryText} />
              </Pressable>
            ) : (
              <View key="blank" style={styles.key} />
            )
          ) : (
            <Pressable
              key={k}
              onPress={() => (k === 'del' ? setPinValue((p) => p.slice(0, -1)) : press(k))}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={k === 'del' ? 'Hapus angka' : k}
              style={({ pressed }) => [styles.key, k !== 'del' && { backgroundColor: pressed ? colors.primarySoft : colors.surfaceAlt }, disabled && { opacity: 0.4 }]}
            >
              {k === 'del' ? <Delete size={24} color={colors.textMuted} /> : <Text variant="title">{k}</Text>}
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

/** Layar kunci penuh. Muncul saat aplikasi dibuka dan setelah ditinggal ≥ 1 menit, bila PIN aktif. */
export function AppLockGate() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const [forgotOpen, setForgotOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string>();
  const [tries, setTries] = useState(0);
  const [waitUntil, setWaitUntil] = useState(0);
  const [bio, setBio] = useState(false);
  const leftAt = useRef(0);

  const unlock = () => {
    setLocked(false);
    setTries(0);
    setError(undefined);
  };
  const tryBio = async () => {
    if (await bioUnlock()) unlock();
  };

  // Setiap kali terkunci: langsung tawarkan sidik jari/wajah bila diaktifkan.
  useEffect(() => {
    if (!locked) return;
    let alive = true;
    bioEnabled().then((on) => {
      if (!alive) return;
      setBio(on);
      if (on) tryBio();
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

  useEffect(() => {
    hasPin().then(setLocked);
    const sub = AppState.addEventListener('change', async (s) => {
      if (s === 'background' || s === 'inactive') leftAt.current = leftAt.current || Date.now();
      else if (s === 'active') {
        if (leftAt.current && Date.now() - leftAt.current >= RELOCK_MS && (await hasPin())) setLocked(true);
        leftAt.current = 0;
      }
    });
    return () => sub.remove();
  }, []);

  // Selesai menunggu jeda → papan angka aktif lagi.
  useEffect(() => {
    if (!waitUntil) return;
    const t = setTimeout(() => {
      setWaitUntil(0);
      setError(undefined);
    }, waitUntil - Date.now());
    return () => clearTimeout(t);
  }, [waitUntil]);

  const submit = async (pin: string) => {
    if (await checkPin(pin)) return unlock();
    const n = tries + 1;
    setTries(n);
    if (n >= MAX_TRIES) {
      setTries(0);
      setWaitUntil(Date.now() + COOLDOWN_MS);
      setError('Terlalu banyak salah. Coba lagi dalam 30 detik.');
    } else setError(`PIN salah. Sisa ${MAX_TRIES - n} percobaan.`);
  };

  if (!locked) return null;
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
      <View style={[styles.lock, { backgroundColor: colors.background, paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
            <Lock size={26} color={colors.primaryText} />
          </View>
          <Text variant="caption" color="textMuted">
            {user?.name ? `Halo, ${user.name}` : 'Rupialog terkunci'}
          </Text>
        </View>
        <PinPad title="Masukkan PIN" error={error} disabled={!!waitUntil} onComplete={submit} onBio={bio && !waitUntil ? tryBio : undefined} />
        {forgotOpen ? (
          // Dialog konfirmasi biasa tertutup layar kunci (Modal), jadi pilihan keluar ditampilkan langsung di sini.
          <View style={{ alignItems: 'center', gap: spacing.sm, maxWidth: 320 }}>
            <Text variant="caption" color="textMuted" align="center">
              Keluar untuk menghapus PIN, lalu masuk lagi dengan email dan password.
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button title="Batal" variant="secondary" size="sm" onPress={() => setForgotOpen(false)} />
              <Button title="Keluar" size="sm" onPress={logout} />
            </View>
          </View>
        ) : (
          <Pressable onPress={() => setForgotOpen(true)} accessibilityRole="button" hitSlop={12}>
            <Text variant="label" color="primary">
              Lupa PIN?
            </Text>
          </Pressable>
        )}
      </View>
    </Modal>
  );
}

type Mode = 'set' | 'change' | 'disable';
type Step = 'current' | 'new' | 'confirm';
const TITLES: Record<Step, string> = { current: 'Masukkan PIN saat ini', new: 'Buat PIN 4 angka', confirm: 'Ketik ulang PIN baru' };

/** Atur, ubah, atau matikan PIN dari Pengaturan. */
export function PinSheet({ mode, onClose, onDone }: { mode: Mode | null; onClose: () => void; onDone: (on: boolean) => void }) {
  return (
    <Sheet visible={!!mode} onClose={onClose} title={mode === 'disable' ? 'Matikan kunci aplikasi' : mode === 'change' ? 'Ubah PIN' : 'Aktifkan kunci aplikasi'}>
      {mode ? <PinFlow key={mode} mode={mode} onDone={onDone} /> : null}
    </Sheet>
  );
}

function PinFlow({ mode, onDone }: { mode: Mode; onDone: (on: boolean) => void }) {
  const [step, setStep] = useState<Step>(mode === 'set' ? 'new' : 'current');
  const [first, setFirst] = useState('');
  const [error, setError] = useState<string>();

  const complete = async (pin: string) => {
    if (step === 'current') {
      if (!(await checkPin(pin))) return setError('PIN salah.');
      setError(undefined);
      if (mode === 'disable') {
        await clearPin();
        invalidate(['dashboard']); // widget digambar ulang tanpa samaran
        return onDone(false);
      }
      return setStep('new');
    }
    if (step === 'new') {
      setFirst(pin);
      setError(undefined);
      return setStep('confirm');
    }
    if (pin !== first) {
      setStep('new');
      return setError('PIN tidak sama. Ulangi dari awal.');
    }
    await setPin(pin);
    invalidate(['dashboard']); // saldo di widget langsung disamarkan
    onDone(true);
  };

  return <PinPad title={TITLES[step]} error={error} onComplete={complete} />;
}

const KEY = 72;
/** Jarak antar tombol angka: mendatar lebih lega agar tidak mepet. */
const GAP_X = 28;
const GAP_Y = 20;
const styles = StyleSheet.create({
  lock: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  pad: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  dots: { flexDirection: 'row', gap: spacing.xl, marginTop: spacing.sm },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', width: KEY * 3 + GAP_X * 2, columnGap: GAP_X, rowGap: GAP_Y, justifyContent: 'center', marginTop: spacing.md },
  key: { width: KEY, height: KEY, borderRadius: KEY / 2, alignItems: 'center', justifyContent: 'center' },
});
