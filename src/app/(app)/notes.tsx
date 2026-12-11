// Catatan keuangan: cari, saring per jenis & tag.
import { router } from 'expo-router';
import { NotebookPen, Paperclip, Plus, Search, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { formatDMY } from '@shared/dates';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, Loading, Screen, Text, TextField } from '@/components';
import { useNotes } from '@/features/data';
import { NOTE_KIND_LABEL, type Note, type NoteKind } from '@/lib/types';
import { useBreakpoint, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { maskAmountsInText } from '@shared/money';

const KINDS = Object.keys(NOTE_KIND_LABEL) as NoteKind[];

export default function NotesScreen() {
  const { isDesktop } = useBreakpoint();
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<NoteKind | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);
  const { data, error, loading, refreshing, refetch } = useNotes({ search: search || undefined, kind: kind ?? undefined, tag: tag ?? undefined });
  const filtered = !!(search || kind || tag);

  return (
    <Screen
      title="Catatan"
      subtitle="Catatan & rencana keuangan"
      back
      bottomInset={false}
      refreshing={refreshing}
      onRefresh={refetch}
      right={<Button title="Tulis" icon={Plus} size="sm" onPress={() => router.push({ pathname: '/note/[id]', params: { id: 'new' } })} testID="note-add" />}
    >
      <View style={{ gap: spacing.lg }}>
        <View>
        <TextField
          icon={Search}
          placeholder="Cari judul, isi, atau tag…"
          value={input}
          onChangeText={setInput}
          accessibilityLabel="Cari catatan"
          right={input ? <IconButton icon={X} size={30} variant="plain" accessibilityLabel="Hapus pencarian" onPress={() => setInput('')} /> : undefined}
          testID="note-search"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <Chip label="Semua" active={!kind} onPress={() => setKind(null)} />
          {KINDS.map((k) => (
            <Chip key={k} label={NOTE_KIND_LABEL[k]} active={kind === k} onPress={() => setKind(kind === k ? null : k)} />
          ))}
        </ScrollView>
        </View>
        {data?.tags.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {data.tags.map((t) => (
              <Chip key={t} label={`#${t}`} small active={tag === t} onPress={() => setTag(tag === t ? null : t)} />
            ))}
          </View>
        ) : null}

        {loading && !data ? <Loading /> : null}
        {error && !data ? <ErrorState message={error.message} onRetry={refetch} /> : null}
        {data && !data.items.length ? (
          <Card>
            <EmptyState
              icon={NotebookPen}
              title={filtered ? 'Tidak ada catatan yang cocok' : 'Belum ada catatan'}
              message={filtered ? 'Ubah kata kunci atau filter.' : 'Simpan catatan harian, rencana keuangan, atau daftar kebutuhan bulanan — lengkap dengan tag dan lampiran.'}
              actionLabel={filtered ? undefined : 'Tulis catatan'}
              onAction={filtered ? undefined : () => router.push({ pathname: '/note/[id]', params: { id: 'new' } })}
            />
          </Card>
        ) : null}
        {data?.items.length ? (
          <View style={[{ gap: spacing.md }, isDesktop && { flexDirection: 'row', flexWrap: 'wrap' }]}>
            {data.items.map((n) => (
              <NoteCard key={n.id} n={n} style={isDesktop ? { flexBasis: '31%', flexGrow: 1, maxWidth: '33%' } : undefined} />
            ))}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

function Chip({ label, active, onPress, small }: { label: string; active: boolean; onPress: () => void; small?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Filter ${label}`}
      aria-selected={active}
      onPress={onPress}
      hitSlop={small ? 10 : 6}
      style={({ hovered }) => [
        styles.chip,
        small && { paddingVertical: 4, paddingHorizontal: spacing.sm, minHeight: 28 },
        { backgroundColor: active ? colors.primary : hovered ? colors.surfaceAlt : colors.surface, borderColor: active ? colors.primary : colors.border },
      ]}
    >
      <Text variant={small ? 'tiny' : 'caption'} weight="600" style={{ color: active ? colors.onPrimary : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

function NoteCard({ n, style }: { n: Note; style?: object }) {
  const { colors } = useTheme();
  return (
    <Card onPress={() => router.push({ pathname: '/note/[id]', params: { id: n.id } })} style={[{ gap: spacing.sm }, style]} accessibilityLabel={`Catatan ${maskAmountsInText(n.title)}`} testID={`note-${n.id}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <Badge label={NOTE_KIND_LABEL[n.kind]} tone={n.kind === 'INCOME' ? 'income' : n.kind === 'EXPENSE' ? 'expense' : n.kind === 'PLAN' ? 'saving' : n.kind === 'MONTHLY_NEEDS' ? 'warning' : 'primary'} />
        <Text variant="tiny" color="textFaint">
          {formatDMY(n.noteDate)}
        </Text>
      </View>
      <Text weight="700" numberOfLines={2}>
        {maskAmountsInText(n.title)}
      </Text>
      {n.content ? (
        <Text variant="caption" color="textMuted" numberOfLines={3}>
          {maskAmountsInText(n.content)}
        </Text>
      ) : null}
      {n.tags.length || n.attachmentCount ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
          {n.tags.map((t) => (
            <Text key={t} variant="tiny" color="primary">
              #{t}
            </Text>
          ))}
          {n.attachmentCount ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Paperclip size={12} color={colors.textFaint} />
              <Text variant="tiny" color="textFaint">
                {n.attachmentCount}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: spacing.md, minHeight: 36, justifyContent: 'center' },
});
