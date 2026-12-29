// Bagian bersama layar Profil & Pengaturan: baris menu, ubah profil, ubah password.
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, IconTile, PasswordField, Sheet, Text, TextField, useToast } from '@/components';
import { MenuCharacter, type MenuCharacterName } from '@/features/menu/MenuCharacter';
import { PasswordChecklist } from '@/features/auth/PasswordChecklist';
import { validateEmail, validatePassword } from '@/features/auth/validation';
import { errorMessage, useAuth } from '@/lib/auth';
import type { User } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export function MenuRow({
  icon: Icon,
  character,
  label,
  value,
  hint,
  onPress,
  danger,
  testID,
  boxed,
}: {
  label: string;
  value?: string;
  hint?: string;
  onPress: () => void;
  danger?: boolean;
  testID?: string;
  /** Tiap menu jadi kartu sendiri dengan jarak antar-baris. */
  boxed?: boolean;
} & ({ icon: LucideIcon; character?: undefined } | { character: MenuCharacterName; icon?: undefined })) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, value].filter(Boolean).join(': ')}
      testID={testID}
      onPress={onPress}
      style={({ pressed, hovered }) => [
        styles.row,
        boxed && [styles.boxed, { borderColor: colors.border }],
        { backgroundColor: pressed || hovered ? colors.surfaceAlt : boxed ? colors.surface : 'transparent' },
      ]}
    >
      {character ? <MenuCharacter name={character} size={40} /> : <IconTile icon={Icon} color={danger ? colors.expense : colors.primaryText} />}
      <View style={{ flex: 1, minWidth: 0, paddingVertical: spacing.sm }}>
        <Text weight="600" color={danger ? 'expense' : 'text'}>
          {label}
        </Text>
        {hint ? (
          <Text variant="tiny" color="textMuted">
            {hint}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="caption" color="textMuted" align="right" numberOfLines={1} style={{ maxWidth: '45%' }}>
          {value}
        </Text>
      ) : null}
      {!danger ? <ChevronRight size={18} color={colors.textFaint} /> : null}
    </Pressable>
  );
}

export function ProfileSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { user, api, setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) {
      setName(user?.name ?? '');
      setEmail(user?.email ?? '');
      setErrors({});
    }
  }
  const save = async () => {
    const e = { name: name.trim().length < 2 ? 'Nama minimal 2 karakter.' : null, email: validateEmail(email) };
    setErrors(e);
    if (e.name || e.email) return;
    setSaving(true);
    try {
      const r = await api<{ user: User }>('/me', { method: 'PATCH', body: { name: name.trim(), email: email.trim() } });
      setUser(r.user);
      toast('Profil diperbarui');
      onClose();
    } catch (err) {
      setErrors({ email: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Ubah profil" footer={<Button title="Simpan" style={{ flex: 1 }} loading={saving} onPress={save} testID="profile-save" />}>
      <TextField label="Nama pengguna" value={name} onChangeText={setName} error={errors.name} maxLength={100} testID="profile-name" />
      <TextField label="Email" value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" testID="profile-email" />
    </Sheet>
  );
}

export function PasswordSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { api } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const e = { current: current ? null : 'Password saat ini wajib diisi.', next: validatePassword(next) };
    setErrors(e);
    if (e.current || e.next) return;
    setSaving(true);
    try {
      await api('/me/password', { method: 'POST', body: { currentPassword: current, newPassword: next } });
      toast('Password diubah. Perangkat lain telah dikeluarkan.', 'success');
      setCurrent('');
      setNext('');
      onClose();
    } catch (err) {
      setErrors({ current: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Ubah password"
      subtitle="Setelah diubah, semua perangkat lain akan dikeluarkan."
      footer={<Button title="Simpan password" style={{ flex: 1 }} loading={saving} onPress={save} />}
    >
      <PasswordField label="Password saat ini" value={current} onChangeText={setCurrent} error={errors.current} autoComplete="current-password" />
      <PasswordField label="Password baru" value={next} onChangeText={setNext} error={errors.next} autoComplete="new-password" />
      <PasswordChecklist value={next} />
    </Sheet>
  );
}

/** Minta password sebelum tindakan berisiko (restore, hapus akun). */
export function ConfirmPasswordSheet({
  visible,
  onClose,
  title,
  message,
  confirmLabel,
  danger,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    setPassword('');
    setError(null);
  }
  const go = async () => {
    if (!password) return setError('Masukkan password Anda.');
    setBusy(true);
    try {
      await onConfirm(password);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      footer={<Button title={confirmLabel} variant={danger ? 'danger' : 'primary'} style={{ flex: 1 }} loading={busy} onPress={go} testID="confirm-password-go" />}
    >
      <Text color="textMuted" style={{ marginBottom: spacing.lg }}>
        {message}
      </Text>
      <PasswordField
        label="Password akun"
        value={password}
        onChangeText={(t) => {
          setPassword(t);
          setError(null);
        }}
        error={error}
        autoComplete="current-password"
        onSubmitEditing={go}
        testID="confirm-password"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 56 },
  boxed: { borderWidth: 1, borderRadius: radius.lg, paddingVertical: spacing.sm, minHeight: 64 },
});
