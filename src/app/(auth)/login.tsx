import { Link, router, type Href } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, PasswordField, Text, TextField } from '@/components';
import { AuthShell } from '@/features/auth/AuthShell';
import { validateEmail } from '@/features/auth/validation';
import { errorMessage, useAuth } from '@/lib/auth';
import { spacing } from '@/theme/tokens';

const HOME = '/' as Href;

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const e = { email: validateEmail(email), password: password ? null : 'Password wajib diisi.' };
    setErrors(e);
    if (e.email || e.password) return;
    setBusy(true);
    try {
      await login(email, password);
      router.replace(HOME);
    } catch (err) {
      setErrors({ form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Selamat Datang Kembali"
      subtitle="Masuk untuk melanjutkan pencatatan keuanganmu."
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
          <Text color="textMuted">Belum punya akun?</Text>
          <Link href="/register" replace>
            <Text color="primary" weight="700">
              Daftar
            </Text>
          </Link>
        </View>
      }
    >
      <TextField
        label="Email"
        icon={Mail}
        value={email}
        onChangeText={setEmail}
        placeholder="nama@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        error={errors.email}
        testID="login-email"
      />
      <PasswordField
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        autoComplete="current-password"
        textContentType="password"
        error={errors.password}
        onSubmitEditing={submit}
        testID="login-password"
      />
      <View style={{ alignItems: 'flex-end', marginTop: -spacing.sm, marginBottom: spacing.xl }}>
        <Link href="/forgot-password">
          <Text variant="label" color="primary">
            Lupa password?
          </Text>
        </Link>
      </View>
      {errors.form ? (
        <Text color="expense" variant="label" style={{ marginBottom: spacing.md }} accessibilityRole="alert">
          {errors.form}
        </Text>
      ) : null}
      <Button title="Masuk" size="lg" fullWidth loading={busy} onPress={submit} testID="login-submit" />
    </AuthShell>
  );
}
