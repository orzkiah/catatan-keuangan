import * as ImagePicker from 'expo-image-picker';
import { Camera, KeyRound, Trash2, UserPen } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Divider, Screen, Text, useConfirm, UserAvatar, useToast } from '@/components';
import { MenuRow, PasswordSheet, ProfileSheet } from '@/features/settings/parts';
import { errorMessage, useAuth } from '@/lib/auth';
import { uploadFile } from '@/lib/files';
import { spacing } from '@/theme/tokens';

/** Edit profil: foto, nama & email, password. Terpisah dari Pengaturan aplikasi. */
export default function ProfileScreen() {
  const { user, api, fetchRaw, setUser } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const [profileOpen, setProfileOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Foto profil: pilih dari galeri, dipotong persegi, lalu diunggah.
  const changePhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    const a = r.canceled ? null : r.assets[0];
    if (!a || !user) return;
    setUploading(true);
    try {
      const res = await uploadFile(fetchRaw, '/me/avatar', { uri: a.uri, name: a.fileName ?? 'foto.jpg', mimeType: a.mimeType ?? 'image/jpeg', file: a.file });
      setUser({ ...user, avatarUrl: res.avatarUrl });
      toast('Foto profil diperbarui', 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    if (!user || !(await confirm({ title: 'Hapus foto profil?', message: 'Foto diganti dengan huruf awal nama Anda.', confirmLabel: 'Hapus foto', destructive: true }))) return;
    try {
      await api('/me/avatar', { method: 'DELETE' });
      setUser({ ...user, avatarUrl: null });
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Screen title="Edit profil" back maxWidth={720}>
      <View style={styles.head}>
        <UserAvatar size={88} />
        <Text variant="subheading" numberOfLines={1}>
          {user?.name}
        </Text>
        <Text color="textMuted" numberOfLines={1}>
          {user?.email}
        </Text>
      </View>
      <Card padded={false}>
        <MenuRow icon={Camera} label={uploading ? 'Mengunggah foto…' : user?.avatarUrl ? 'Ganti foto profil' : 'Pasang foto profil'} onPress={() => uploading || changePhoto()} testID="settings-photo" />
        {user?.avatarUrl ? (
          <>
            <Divider />
            <MenuRow icon={Trash2} label="Hapus foto profil" onPress={removePhoto} />
          </>
        ) : null}
        <Divider />
        <MenuRow icon={UserPen} label="Nama & email" onPress={() => setProfileOpen(true)} testID="settings-profile" />
        <Divider />
        <MenuRow icon={KeyRound} label="Ubah password" onPress={() => setPwOpen(true)} />
      </Card>

      <ProfileSheet visible={profileOpen} onClose={() => setProfileOpen(false)} />
      <PasswordSheet visible={pwOpen} onClose={() => setPwOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl },
});
