import { Link, router, type Href } from 'expo-router';
import { Mail, User } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, PasswordField, Text, TextField } from '@/components';
import { AuthShell } from '@/features/auth/AuthShell';
import { PasswordChecklist } from '@/features/auth/PasswordChecklist';
import { validateEmail, validatePassword } from '@/features/auth/validation';
import { errorMessage, fieldErrors, useAuth } from '@/lib/auth';
import { spacing } from '@/theme/tokens';

const HOME = '/' as Href;

export default function Register() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null | undefined>>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const e = {
      name: name.trim().length < 2 ? 'Nama minimal 2 karakter.' : null,
      email: validateEmail(email),
      password: validatePassword(password),
      confirm: confirm !== password ? 'Konfirmasi password tidak sama.' : null,
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password);
      router.replace(HOME);
    } catch (err) {
      setErrors({ ...fieldErrors(err), form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Buat Akun Baru"
      subtitle="Data keuanganmu tersimpan aman dan hanya bisa diakses olehmu."
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
          <Text color="textMuted">Sudah punya akun?</Text>
          <Link href="/login" replace>
            <Text color="primary" weight="700">
              Masuk
            </Text>
          </Link>
        </View>
      }
    >
      <TextField label="Nama lengkap" icon={User} value={name} onChangeText={setName} placeholder="Nama Anda" autoComplete="name" error={errors.name} testID="register-name" />
      <TextField
        label="Email"
        icon={Mail}
        value={email}
        onChangeText={setEmail}
        placeholder="nama@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        error={errors.email}
        testID="register-email"
      />
      <PasswordField label="Password" value={password} onChangeText={setPassword} placeholder="Buat password" autoComplete="new-password" error={errors.password} testID="register-password" />
      <PasswordChecklist value={password} />
      <PasswordField label="Konfirmasi password" value={confirm} onChangeText={setConfirm} placeholder="Ulangi password" autoComplete="new-password" error={errors.confirm} onSubmitEditing={submit} testID="register-confirm" />
      {errors.form ? (
        <Text color="expense" variant="label" style={{ marginBottom: spacing.md }} accessibilityRole="alert">
          {errors.form}
        </Text>
      ) : null}
      <Button title="Daftar" size="lg" fullWidth loading={busy} onPress={submit} testID="register-submit" />
    </AuthShell>
  );
}
