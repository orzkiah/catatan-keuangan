import { router } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Text, TextField } from '@/components';
import { IllustrationSuccess } from '@/components/Illustrations';
import { AuthShell } from '@/features/auth/AuthShell';
import { validateEmail } from '@/features/auth/validation';
import { request } from '@/lib/api';
import { errorMessage } from '@/lib/auth';
import { spacing } from '@/theme/tokens';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    const e = validateEmail(email);
    setError(e);
    if (e) return;
    setBusy(true);
    try {
      await request('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthShell title="Cek Email Anda" subtitle={`Jika ${email.trim()} terdaftar, kami telah mengirim tautan dan kode untuk mengatur ulang password. Berlaku 60 menit.`} back>
        <View style={{ alignItems: 'center', marginBottom: spacing.xxl }}>
          <IllustrationSuccess variant="mail" size={180} />
        </View>
        <Button title="Masukkan kode reset" size="lg" fullWidth onPress={() => router.push('/reset-password')} />
        <Button title="Kembali ke halaman masuk" variant="ghost" fullWidth onPress={() => router.replace('/login')} style={{ marginTop: spacing.sm }} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Lupa Password?" subtitle="Masukkan email akun Anda. Kami akan mengirim tautan untuk membuat password baru." back>
      <TextField
        label="Email"
        icon={Mail}
        value={email}
        onChangeText={setEmail}
        placeholder="nama@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        error={error}
        onSubmitEditing={submit}
      />
      <Button title="Kirim tautan reset" size="lg" fullWidth loading={busy} onPress={submit} />
      <Text variant="caption" color="textMuted" align="center" style={{ marginTop: spacing.lg }}>
        Sudah punya kode reset?{' '}
        <Text variant="caption" color="primary" weight="700" onPress={() => router.push('/reset-password')}>
          Masukkan kode
        </Text>
      </Text>
    </AuthShell>
  );
}
