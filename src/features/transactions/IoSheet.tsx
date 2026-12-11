// Export transaksi (Excel/CSV, mengikuti filter aktif) dan impor CSV dengan pratinjau sebelum disimpan.
import * as DocumentPicker from 'expo-document-picker';
import { AlertTriangle, CheckCircle2, Copy, Download, FileSpreadsheet, FileUp, Table2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatDMY } from '@shared/dates';
import { formatRupiah } from '@shared/money';
import { Button, Card, Divider, Sheet, Text, useToast } from '@/components';
import { refreshFinance } from '@/features/data';
import { errorMessage, useApi, useFetchRaw } from '@/lib/auth';
import { downloadFromApi, readPickedText } from '@/lib/files';
import type { ImportResult } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export function IoSheet({ visible, onClose, exportQuery, filtered }: { visible: boolean; onClose: () => void; exportQuery: string; filtered: boolean }) {
  const api = useApi();
  const fetchRaw = useFetchRaw();
  const toast = useToast();
  const { colors } = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [csv, setCsv] = useState<{ name: string; text: string } | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);

  const reset = () => {
    setCsv(null);
    setPreview(null);
    setDone(null);
  };
  const close = () => {
    reset();
    onClose();
  };

  const download = async (key: string, path: string, name: string) => {
    setBusy(key);
    try {
      const saved = await downloadFromApi(fetchRaw, path, name);
      toast(`${saved} dibuat.`, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const pick = async () => {
    setBusy('pick');
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'text/plain'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets[0]) return;
      const a = res.assets[0];
      if (a.size && a.size > 5 * 1024 * 1024) throw new Error('Ukuran berkas maksimal 5 MB.');
      const text = await readPickedText({ uri: a.uri, name: a.name, mimeType: a.mimeType, file: a.file });
      setDone(null);
      setCsv({ name: a.name, text });
      setPreview(await api<ImportResult>('/transactions/import', { method: 'POST', body: { csv: text, dryRun: true } }));
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const commit = async () => {
    if (!csv) return;
    setBusy('import');
    try {
      const r = await api<ImportResult>('/transactions/import', { method: 'POST', body: { csv: csv.text } });
      setDone(r);
      setPreview(null);
      setCsv(null);
      refreshFinance();
      toast(`${r.imported} transaksi diimpor.`, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const result = preview ?? done;

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="Export & impor"
      footer={
        preview ? (
          <>
            <Button title="Batal" variant="secondary" style={{ flex: 1 }} onPress={reset} disabled={busy === 'import'} />
            <Button
              title={preview.ready ? `Impor ${preview.ready} transaksi` : 'Tidak ada yang diimpor'}
              style={{ flex: 1.4 }}
              disabled={!preview.ready}
              loading={busy === 'import'}
              onPress={commit}
              testID="import-commit"
            />
          </>
        ) : undefined
      }
    >
      <Text variant="subheading">Export transaksi</Text>
      <Text variant="caption" color="textMuted">
        {filtered ? 'Mengikuti filter, pencarian, dan jenis yang sedang aktif.' : 'Semua transaksi Anda.'} Berkas Excel/CSV memakai kolom yang sama dengan format impor.
      </Text>
      <View style={styles.row}>
        <Button title="Excel (.xlsx)" icon={FileSpreadsheet} variant="secondary" style={{ flex: 1 }} loading={busy === 'xlsx'} disabled={!!busy} onPress={() => download('xlsx', `/transactions/export${exportQuery}${exportQuery ? '&' : '?'}format=xlsx`, 'transaksi.xlsx')} />
        <Button title="CSV" icon={Table2} variant="secondary" style={{ flex: 1 }} loading={busy === 'csv'} disabled={!!busy} onPress={() => download('csv', `/transactions/export${exportQuery}${exportQuery ? '&' : '?'}format=csv`, 'transaksi.csv')} />
      </View>

      <Divider />

      <Text variant="subheading">Impor dari CSV</Text>
      <Text variant="caption" color="textMuted">
        Kolom wajib: Tanggal (DD/MM/YYYY), Jenis (Pemasukan/Pengeluaran/Transfer), Nama, Nominal, Akun. Nama akun & kategori harus sudah ada di Rupialog. Baris yang sama persis dengan transaksi yang sudah ada (tanggal, jenis, nominal, nama, akun) dilewati agar tidak dobel.
      </Text>
      <View style={styles.row}>
        <Button title="Unduh template" icon={Download} variant="ghost" style={{ flex: 1 }} loading={busy === 'tpl'} disabled={!!busy} onPress={() => download('tpl', '/transactions/import/template', 'template-impor-rupialog.csv')} />
        <Button title="Pilih berkas CSV" icon={FileUp} style={{ flex: 1 }} loading={busy === 'pick'} disabled={!!busy} onPress={pick} testID="import-pick" />
      </View>

      {result ? (
        <Card style={{ gap: spacing.sm, backgroundColor: colors.surfaceAlt }}>
          <Text variant="label">{preview ? `Pratinjau · ${csv?.name ?? ''}` : 'Hasil impor'}</Text>
          <View style={styles.stats}>
            <Stat icon={CheckCircle2} color={colors.income} label={preview ? 'Siap diimpor' : 'Diimpor'} value={preview ? (preview.ready ?? 0) : result.imported} />
            <Stat icon={Copy} color={colors.warning} label="Duplikat dilewati" value={result.duplicates} />
            <Stat icon={AlertTriangle} color={colors.expense} label="Baris bermasalah" value={result.failed.length} />
          </View>
          {result.failed.length ? (
            <View style={{ gap: 4 }}>
              {result.failed.slice(0, 15).map((f) => (
                <Text key={`${f.row}-${f.message}`} variant="tiny" color="expense">
                  Baris {f.row}: {f.message}
                </Text>
              ))}
              {result.failed.length > 15 ? (
                <Text variant="tiny" color="textMuted">
                  …dan {result.failed.length - 15} baris lain.
                </Text>
              ) : null}
            </View>
          ) : null}
          {preview?.preview?.length ? (
            <View style={{ gap: 2 }}>
              <Text variant="tiny" color="textMuted" weight="700">
                CONTOH BARIS YANG AKAN DIIMPOR
              </Text>
              {preview.preview.slice(0, 8).map((p) => (
                <View key={p.row} style={styles.previewRow}>
                  <Text variant="tiny" color="textMuted" style={{ width: 70 }}>
                    {formatDMY(p.date)}
                  </Text>
                  <Text variant="tiny" numberOfLines={1} style={{ flex: 1 }}>
                    {p.name} · {p.account}
                  </Text>
                  <Text variant="tiny" weight="700">
                    {formatRupiah(p.amount)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}
    </Sheet>
  );
}

function Stat({ icon: Icon, color, label, value }: { icon: typeof Copy; color: string; label: string; value: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Icon size={16} color={color} />
      <Text variant="subheading">{value.toLocaleString('id-ID')}</Text>
      <Text variant="tiny" color="textMuted" numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  previewRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
});
