import { router, useLocalSearchParams } from 'expo-router';
import { KeyRound } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, PasswordField, Text, TextField } from '@/components';
import { IllustrationSuccess } from '@/components/Illustrations';
import { AuthShell } from '@/features/auth/AuthShell';
import { PasswordChecklist } from '@/features/auth/PasswordChecklist';
import { validatePassword } from '@/features/auth/validation';
import { request } from '@/lib/api';
import { errorMessage } from '@/lib/auth';
import { spacing } from '@/theme/tokens';

/** "Buat Password Baru" — dibuka dari tautan email (?token=...) atau dengan menempel kode reset. */
export default function ResetPassword() {
  const params = useLocalSearchParams<{ token?: string }>();
  const [token, setToken] = useState(params.token ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    const e = {
      token: token.trim().length < 10 ? 'Masukkan kode reset dari email.' : null,
      password: validatePassword(password),
      confirm: confirm !== password ? 'Konfirmasi password tidak sama.' : null,
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    try {
      await request('/auth/reset-password', { method: 'POST', body: { token: token.trim(), password } });
      setDone(true);
    } catch (err) {
      setErrors({ form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthShell title="Password Diperbarui!" subtitle="Password Anda berhasil diubah. Semua perangkat telah dikeluarkan demi keamanan.">
        <View style={{ alignItems: 'center', marginBottom: spacing.xxl }}>
          <IllustrationSuccess size={180} />
        </View>
        <Button title="Kembali ke halaman masuk" size="lg" fullWidth onPress={() => router.replace('/login')} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Buat Password Baru" subtitle="Password baru harus berbeda dari password sebelumnya." back>
      {!params.token ? (
        <TextField label="Kode reset" icon={KeyRound} value={token} onChangeText={setToken} placeholder="Tempel kode dari email" autoCapitalize="none" autoCorrect={false} error={errors.token} />
      ) : null}
      <PasswordField label="Password baru" value={password} onChangeText={setPassword} placeholder="Password baru" autoComplete="new-password" error={errors.password} />
      <PasswordChecklist value={password} />
      <PasswordField label="Konfirmasi password" value={confirm} onChangeText={setConfirm} placeholder="Ulangi password baru" autoComplete="new-password" error={errors.confirm} onSubmitEditing={submit} />
      {errors.form ? (
        <Text color="expense" variant="label" style={{ marginBottom: spacing.md }} accessibilityRole="alert">
          {errors.form}
        </Text>
      ) : null}
      <Button title="Simpan password" size="lg" fullWidth loading={busy} onPress={submit} />
    </AuthShell>
  );
}
