// Tulis / ubah catatan keuangan. Lampiran bisa ditambahkan setelah catatan tersimpan.
import { router, useLocalSearchParams } from 'expo-router';
import { Save, Tag as TagIcon, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { todayJakarta } from '@shared/dates';
import { Button, Card, DateField, ErrorState, IconButton, Loading, Screen, Select, Text, TextField, useConfirm, useToast } from '@/components';
import { Attachments } from '@/features/transactions/Attachments';
import { errorMessage, fieldErrors, useApi } from '@/lib/auth';
import { invalidate } from '@/lib/query';
import { NOTE_KIND_LABEL, type Note, type NoteKind } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function NoteEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const { isDesktop } = useBreakpoint();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [kind, setKind] = useState<NoteKind>('DAILY');
  const [noteDate, setNoteDate] = useState<string | null>(todayJakarta());
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const [loadingNote, setLoadingNote] = useState(!isNew);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) return;
    api<{ note: Note }>(`/notes/${id}`)
      .then(({ note }) => {
        setTitle(note.title);
        setContent(note.content);
        setKind(note.kind);
        setNoteDate(note.noteDate);
        setTags(note.tags);
      })
      .catch((e) => setLoadError(errorMessage(e)))
      .finally(() => setLoadingNote(false));
  }, [id, isNew, api]);

  const addTag = (text = tagInput) => {
    const t = text.trim().toLowerCase().replace(/[,#]/g, '');
    if (t && !tags.includes(t) && tags.length < 10) setTags([...tags, t.slice(0, 40)]);
    setTagInput('');
  };

  const save = async () => {
    if (!title.trim()) return setErrors({ title: 'Judul wajib diisi.' });
    setSaving(true);
    try {
      const body = { title: title.trim(), content, kind, noteDate: noteDate ?? undefined, tags };
      const r = isNew ? await api<{ note: Note }>('/notes', { method: 'POST', body }) : await api<{ note: Note }>(`/notes/${id}`, { method: 'PUT', body });
      invalidate(['notes', 'tags']);
      toast(isNew ? 'Catatan disimpan — kini Anda bisa menambah lampiran' : 'Catatan diperbarui', 'success');
      if (isNew) router.replace({ pathname: '/note/[id]', params: { id: r.note.id } });
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({ title: 'Hapus catatan?', message: `"${title}" beserta lampirannya akan dihapus permanen.`, confirmLabel: 'Hapus', destructive: true });
    if (!ok) return;
    try {
      await api(`/notes/${id}`, { method: 'DELETE' });
      invalidate(['notes', 'tags']);
      toast('Catatan dihapus');
      if (router.canGoBack()) router.back();
      else router.replace('/notes');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Screen
      title={isNew ? 'Catatan baru' : 'Ubah catatan'}
      back
      maxWidth={820}
      bottomInset={false}
      right={!isNew && !loadingNote && !loadError ? <IconButton icon={Trash2} variant="surface" color={colors.expense} accessibilityLabel="Hapus catatan" onPress={remove} testID="note-delete" /> : undefined}
    >
      {loadingNote ? <Loading /> : null}
      {loadError ? <ErrorState message={loadError} onRetry={() => router.replace('/notes')} /> : null}
      {!loadingNote && !loadError ? (
        <View style={{ gap: spacing.lg }}>
          <Card>
            <TextField label="Judul" required value={title} onChangeText={(t) => {
                setTitle(t);
                setErrors({});
              }} maxLength={120} placeholder="mis. Rencana belanja Desember" error={errors.title} testID="note-title" />
            <View style={[{ gap: spacing.md }, isDesktop && { flexDirection: 'row' }]}>
              <View style={{ flex: 1 }}>
                <Select
                  label="Jenis catatan"
                  value={kind}
                  onChange={(v) => v && setKind(v)}
                  options={(Object.keys(NOTE_KIND_LABEL) as NoteKind[]).map((k) => ({ value: k, label: NOTE_KIND_LABEL[k] }))}
                  testID="note-kind"
                />
              </View>
              <View style={{ flex: 1 }}>
                <DateField label="Tanggal" value={noteDate} onChange={setNoteDate} />
              </View>
            </View>
            <TextField
              label="Isi catatan"
              value={content}
              onChangeText={setContent}
              multiline
              maxLength={10_000}
              placeholder="Tulis detail, daftar kebutuhan, atau rencana…"
              style={{ minHeight: 160, textAlignVertical: 'top' }}
              error={errors.content}
              testID="note-content"
            />
            <TextField
              label="Tag"
              icon={TagIcon}
              value={tagInput}
              onChangeText={(t) => (t.endsWith(',') ? addTag(t.slice(0, -1)) : setTagInput(t))}
              onSubmitEditing={() => addTag()}
              placeholder="Ketik lalu Enter, mis. liburan"
              hint={`${tags.length}/10 tag`}
              right={tagInput ? <Button title="Tambah" size="sm" variant="ghost" onPress={() => addTag()} /> : undefined}
              testID="note-tag-input"
            />
            {tags.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: -spacing.sm, marginBottom: spacing.md }}>
                {tags.map((t) => (
                  <Pressable
                    key={t}
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus tag ${t}`}
                    onPress={() => setTags(tags.filter((x) => x !== t))}
                    hitSlop={10}
                    style={[styles.tag, { backgroundColor: colors.primarySoft }]}
                  >
                    <Text variant="caption" color="primary" weight="600">
                      #{t}
                    </Text>
                    <X size={12} color={colors.primary} />
                  </Pressable>
                ))}
              </View>
            ) : null}
            <Button title={isNew ? 'Simpan catatan' : 'Simpan perubahan'} icon={Save} loading={saving} onPress={save} testID="note-save" />
          </Card>

          {isNew ? (
            <Text variant="caption" color="textMuted" align="center">
              Simpan catatan terlebih dahulu untuk menambahkan lampiran gambar atau dokumen.
            </Text>
          ) : (
            <Attachments noteId={id} onChange={() => invalidate(['notes'])} />
          )}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill },
});
