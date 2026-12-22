// Pengaturan preferensi notifikasi. Disimpan di server, sehingga penjadwal pengingat mengikutinya.
import { useState } from 'react';
import { View } from 'react-native';
import { isValidTime } from '@shared/dates';
import { Button, Sheet, SwitchRow, Text, TextField, useToast } from '@/components';
import { errorMessage, useApi } from '@/lib/auth';
import { sendTestNotification, syncLocalNotifications } from '@/lib/localNotifications';
import { invalidate, useQuery } from '@/lib/query';
import type { NotificationPrefs } from '@/lib/types';
import { spacing } from '@/theme/tokens';

const ROWS: { key: Exclude<keyof NotificationPrefs, 'dailyReminderTime'>; title: string; desc: string }[] = [
  { key: 'budget', title: 'Anggaran', desc: 'Saat terpakai 50%, 75%, 90%, dan 100%' },
  { key: 'bills', title: 'Tagihan', desc: 'Mulai 3 hari sebelum jatuh tempo' },
  { key: 'installments', title: 'Cicilan utang & piutang', desc: 'Saat mendekati atau lewat jatuh tempo' },
  { key: 'goals', title: 'Target tabungan', desc: 'Bila tertinggal dari tenggatnya' },
  { key: 'monthlySummary', title: 'Ringkasan bulanan', desc: 'Setiap tanggal 1' },
  { key: 'dailyReminder', title: 'Pengingat harian', desc: 'Bila hari ini belum ada catatan' },
];

export function PrefsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const api = useApi();
  const toast = useToast();
  const { data, loading } = useQuery('notifications/prefs', () => api<{ prefs: NotificationPrefs }>('/notifications/prefs'));
  const [draft, setDraft] = useState<NotificationPrefs | null>(null);
  const [saving, setSaving] = useState(false);
  const [timeError, setTimeError] = useState<string | null>(null);

  // Salinan kerja dibuat ulang setiap kali sheet dibuka.
  const [lastOpen, setLastOpen] = useState(false);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    setDraft(null);
    setTimeError(null);
  }
  const prefs = draft ?? data?.prefs ?? null;
  const set = <K extends keyof NotificationPrefs>(k: K, v: NotificationPrefs[K]) => {
    if (prefs) setDraft({ ...prefs, [k]: v });
  };

  const save = async () => {
    if (!prefs) return;
    if (!isValidTime(prefs.dailyReminderTime)) return setTimeError('Format jam HH:mm, mis. 20:00.');
    setSaving(true);
    try {
      await api('/notifications/prefs', { method: 'PUT', body: prefs });
      invalidate(['notifications']);
      void syncLocalNotifications(api).catch(() => undefined);
      toast('Preferensi notifikasi disimpan', 'success');
      onClose();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Atur notifikasi"
      footer={<Button title="Simpan" style={{ flex: 1 }} loading={saving} disabled={!prefs} onPress={save} testID="prefs-save" />}
    >
      {loading && !prefs ? <Text color="textMuted">Memuat…</Text> : null}
      {prefs ? (
        <View style={{ gap: spacing.lg }}>
          {ROWS.map((r) => (
            <SwitchRow key={r.key} title={r.title} hint={r.desc} value={prefs[r.key]} onChange={(v) => set(r.key, v)} testID={`prefs-${r.key}`} />
          ))}
          {prefs.dailyReminder ? (
            <TextField
              label="Jam pengingat harian (WIB)"
              value={prefs.dailyReminderTime}
              onChangeText={(t) => {
                setTimeError(null);
                set('dailyReminderTime', t.replace(/[^\d:]/g, '').slice(0, 5));
              }}
              placeholder="20:00"
              keyboardType="numbers-and-punctuation"
              error={timeError}
              testID="prefs-time"
            />
          ) : null}
          <Button
            title="Coba kirim notifikasi"
            variant="outline"
            onPress={async () => {
              const r = await sendTestNotification().catch(() => 'error' as const);
              if (r === 'ok') toast('Notifikasi uji muncul dalam 5 detik. Boleh tutup aplikasi.', 'success');
              else if (r === 'denied') toast('Izin notifikasi ditolak. Aktifkan di Pengaturan HP > Aplikasi > Rupialog > Notifikasi.', 'error');
              else if (r === 'web') toast('Notifikasi uji hanya tersedia di aplikasi HP.');
              else toast('Gagal menjadwalkan notifikasi uji.', 'error');
            }}
            testID="prefs-test"
          />
        </View>
      ) : null}
    </Sheet>
  );
}
