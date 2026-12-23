// Lampiran transaksi (struk, nota, invoice): gambar atau PDF, maks. 5 MB per berkas.
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Camera, FileText, ImagePlus, Paperclip, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Button, Card, IconButton, Text, useConfirm, useToast } from '@/components';
import { API_URL } from '@/lib/api';
import { errorMessage, useApi, useFetchRaw } from '@/lib/auth';
import { uploadFile, type PickedFile } from '@/lib/files';
import { invalidate, useQuery } from '@/lib/query';
import type { Attachment } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

const MAX = 5 * 1024 * 1024;
const sizeLabel = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function Attachments({ transactionId, noteId, onChange }: { transactionId?: string; noteId?: string; onChange?: () => void }) {
  const base = noteId ? `/notes/${noteId}` : `/transactions/${transactionId}`;
  const api = useApi();
  const fetchRaw = useFetchRaw();
  const toast = useToast();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const key = `${base.slice(1)}/attachments`;
  const { data, error, loading, refetch } = useQuery(key, () => api<{ items: Attachment[] }>(`${base}/attachments`));
  const [busy, setBusy] = useState<string | null>(null);
  const items = data?.items ?? [];
  // Tautan berkas hanya berlaku 10 menit: ambil yang baru tiap layar dibuka dan tiap lampiran diketuk.
  useEffect(() => invalidate([key]), [key]);

  const upload = async (f: PickedFile & { size?: number | null }) => {
    if (f.size && f.size > MAX) throw new Error('Ukuran berkas maksimal 5 MB.');
    await uploadFile(fetchRaw, `${base}/attachments`, f);
    invalidate([key]);
    onChange?.();
    toast('Lampiran ditambahkan');
  };

  const pickWith = async (kind: 'photo' | 'camera' | 'file') => {
    setBusy(kind);
    try {
      if (kind === 'file') {
        const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
        if (r.canceled || !r.assets[0]) return;
        const a = r.assets[0];
        await upload({ uri: a.uri, name: a.name, mimeType: a.mimeType, file: a.file, size: a.size });
        return;
      }
      if (kind === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) throw new Error('Izin kamera ditolak. Aktifkan di pengaturan perangkat.');
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: false };
      const r = kind === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      const ext = a.mimeType?.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
      await upload({ uri: a.uri, name: a.fileName ?? `foto-struk.${ext}`, mimeType: a.mimeType ?? 'image/jpeg', file: a.file, size: a.fileSize });
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (a: Attachment) => {
    const ok = await confirm({ title: 'Hapus lampiran?', message: `"${a.fileName}" akan dihapus permanen dari server.`, confirmLabel: 'Hapus', destructive: true });
    if (!ok) return;
    try {
      await api(`/attachments/${a.id}`, { method: 'DELETE' });
      invalidate([key]);
      onChange?.();
      toast('Lampiran dihapus');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const open = async (a: Attachment) => {
    try {
      const fresh = await api<{ items: Attachment[] }>(`${base}/attachments`);
      await Linking.openURL(`${API_URL}${(fresh.items.find((x) => x.id === a.id) ?? a).url}`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Paperclip size={18} color={colors.primaryText} />
        <Text variant="subheading" style={{ flex: 1 }}>
          Lampiran {items.length ? `(${items.length})` : ''}
        </Text>
      </View>
      {loading && !data ? <Text color="textMuted">Memuat lampiran...</Text> : null}
      {error && !data ? (
        <Text color="expense" onPress={refetch}>
          {error.message} Ketuk untuk coba lagi.
        </Text>
      ) : null}
      {data && items.length === 0 ? (
        <Text variant="caption" color="textMuted">
          Foto struk atau nota, maksimal 5 MB.
        </Text>
      ) : null}

      {items.length ? (
        <View style={styles.grid}>
          {items.map((a) => (
            <View key={a.id} style={[styles.item, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
              <Pressable accessibilityRole="link" accessibilityLabel={`Buka ${a.fileName}`} onPress={() => void open(a)} style={styles.thumbWrap}>
                {a.isImage && a.mimeType !== 'image/heic' ? (
                  <Image source={{ uri: `${API_URL}${a.url}` }} style={styles.thumb} resizeMode="cover" accessibilityIgnoresInvertColors />
                ) : (
                  <View style={[styles.thumb, { alignItems: 'center', justifyContent: 'center' }]}>
                    <FileText size={30} color={colors.primaryText} />
                    <Text variant="tiny" color="textMuted">
                      {a.mimeType === 'application/pdf' ? 'PDF' : 'HEIC'}
                    </Text>
                  </View>
                )}
              </Pressable>
              <View style={styles.meta}>
                <View style={{ flex: 1 }}>
                  <Text variant="tiny" weight="600" numberOfLines={1}>
                    {a.fileName}
                  </Text>
                  <Text variant="tiny" color="textFaint">
                    {sizeLabel(a.size)}
                  </Text>
                </View>
                <IconButton icon={Trash2} size={32} variant="plain" accessibilityLabel={`Hapus lampiran ${a.fileName}`} onPress={() => remove(a)} />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Button title="Galeri" icon={ImagePlus} variant="secondary" size="sm" loading={busy === 'photo'} disabled={!!busy || items.length >= 10} onPress={() => pickWith('photo')} />
        {Platform.OS !== 'web' ? (
          <Button title="Kamera" icon={Camera} variant="secondary" size="sm" loading={busy === 'camera'} disabled={!!busy || items.length >= 10} onPress={() => pickWith('camera')} />
        ) : null}
        <Button title="Berkas / PDF" icon={FileText} variant="secondary" size="sm" loading={busy === 'file'} disabled={!!busy || items.length >= 10} onPress={() => pickWith('file')} testID="attach-file" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  item: { width: 150, borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  thumbWrap: { width: '100%' },
  thumb: { width: '100%', height: 110 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: spacing.sm, paddingVertical: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
