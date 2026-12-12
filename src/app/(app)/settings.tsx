import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Bell, Camera, DatabaseBackup, FileSpreadsheet, KeyRound, LogOut, MonitorSmartphone, RotateCcw, Shapes, Smartphone, Trash2, Upload, UserPen } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DATE_FORMATS, formatDMY, formatLong, todayJakarta } from '@shared/dates';
import { CURRENCIES, currencySymbol, formatRupiah } from '@shared/money';
import { Badge, Button, Card, Divider, ErrorState, Loading, Screen, SectionHeader, Segmented, Select, Text, useConfirm, UserAvatar, useToast } from '@/components';
import { PrefsSheet } from '@/features/notifications/PrefsSheet';
import { ConfirmPasswordSheet, MenuRow, PasswordSheet, ProfileSheet } from '@/features/settings/parts';
import { errorMessage, useAuth } from '@/lib/auth';
import { downloadFromApi, readPickedText, uploadFile } from '@/lib/files';
import { clearCache, invalidateAll, useQuery } from '@/lib/query';
import type { User } from '@/lib/types';
import { useTheme, type ThemeMode } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type SessionItem = { id: string; device: string; lastActiveAt: string; expiresAt: string; current: boolean };
type BackupSummary = { exportedAt?: string; counts?: Record<string, number> };
type Pending = { name: string; backup: unknown; summary: BackupSummary };

export default function SettingsScreen() {
  const { user, api, fetchRaw, setUser, logout, hideAmounts, toggleHideAmounts } = useAuth();
  const { mode, setMode, colors, accent, setAccent } = useTheme();
  const confirm = useConfirm();
  const toast = useToast();
  const [profileOpen, setProfileOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [restore, setRestore] = useState<Pending | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const sessions = useQuery('sessions', () => api<{ items: SessionItem[] }>('/me/sessions'));

  const savePref = async (body: Partial<Pick<User, 'currency' | 'dateFormat' | 'theme'>>) => {
    try {
      const r = await api<{ user: User }>('/me', { method: 'PATCH', body });
      setUser(r.user);
      invalidateAll(); // semua layar digambar ulang dengan mata uang / format tanggal baru
      toast('Pengaturan disimpan', 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const changeTheme = async (m: ThemeMode) => {
    setMode(m);
    try {
      const r = await api<{ user: User }>('/me', { method: 'PATCH', body: { theme: m.toUpperCase() } });
      setUser(r.user);
    } catch {
      // Tema tetap tersimpan di perangkat meski server tidak terjangkau.
    }
  };

  const download = async (key: string, path: string, name: string, done: string) => {
    setBusy(key);
    try {
      await downloadFromApi(fetchRaw, path, name);
      toast(done, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const pickBackup = async () => {
    setBusy('pick');
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets[0]) return;
      const a = res.assets[0];
      if (a.size && a.size > 30 * 1024 * 1024) throw new Error('Ukuran berkas backup maksimal 30 MB.');
      const text = await readPickedText({ uri: a.uri, name: a.name, mimeType: a.mimeType, file: a.file });
      let backup: { format?: string } & BackupSummary;
      try {
        backup = JSON.parse(text);
      } catch {
        throw new Error('Berkas bukan backup Rupialog (format JSON tidak valid).');
      }
      if (backup?.format !== 'rupialog-backup' && backup?.format !== 'monex-backup') throw new Error('Berkas ini bukan backup Rupialog.');
      setRestore({ name: a.name, backup, summary: { exportedAt: backup.exportedAt, counts: backup.counts } });
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const doRestore = async (password: string) => {
    if (!restore) return;
    const r = await api<{ restored: Record<string, number> }>('/me/restore', { method: 'POST', body: { password, backup: restore.backup } });
    const me = await api<{ user: User }>('/me');
    setUser(me.user);
    setRestore(null);
    clearCache();
    toast(`Data dipulihkan: ${r.restored.transactions} transaksi, ${r.restored.accounts} akun.`, 'success');
  };

  const revoke = async (s: SessionItem) => {
    if (!(await confirm({ title: 'Keluarkan perangkat ini?', message: `${s.device} harus masuk kembali untuk membuka data.`, confirmLabel: 'Keluarkan', destructive: true }))) return;
    try {
      await api(`/me/sessions/${s.id}`, { method: 'DELETE' });
      sessions.refetch();
      toast('Perangkat dikeluarkan', 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const logoutAll = async () => {
    if (!(await confirm({ title: 'Keluar dari semua perangkat?', message: 'Semua sesi di HP dan komputer lain akan diakhiri, termasuk perangkat ini.', confirmLabel: 'Keluar semua', destructive: true }))) return;
    try {
      await api('/auth/logout-all', { method: 'POST' });
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
    await logout();
  };

  // Foto profil: pilih dari galeri, dipotong persegi, lalu diunggah.
  const changePhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    const a = r.canceled ? null : r.assets[0];
    if (!a || !user) return;
    setBusy('photo');
    try {
      const res = await uploadFile(fetchRaw, '/me/avatar', { uri: a.uri, name: a.fileName ?? 'foto.jpg', mimeType: a.mimeType ?? 'image/jpeg', file: a.file });
      setUser({ ...user, avatarUrl: res.avatarUrl });
      toast('Foto profil diperbarui', 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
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

  const resetData = async (password: string) => {
    await api('/me/reset', { method: 'POST', body: { password } });
    setResetting(false);
    clearCache();
    invalidateAll();
    toast('Data direset seperti akun baru', 'success');
  };

  const deleteAccount = async (password: string) => {
    await api('/me', { method: 'DELETE', body: { password } });
    setDeleting(false);
    await logout();
  };

  const currencyOptions = CURRENCIES.map((c) => ({ value: c.code, label: `${c.symbol} · ${c.label}`, description: c.code }));
  const dateOptions = DATE_FORMATS.map((f) => ({ value: f, label: f }));
  const today = todayJakarta();
  const counts = restore?.summary.counts;

  return (
    <Screen title="Pengaturan" back maxWidth={760} refreshing={sessions.loading} onRefresh={sessions.refetch}>
      <SectionHeader title="Profil pengguna" />
      <Card padded={false}>
        <View style={styles.profile}>
          <UserAvatar size={56} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text weight="700" numberOfLines={1}>
              {user?.name}
            </Text>
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {user?.email}
            </Text>
          </View>
        </View>
        <Divider />
        <MenuRow icon={Camera} label={busy === 'photo' ? 'Mengunggah foto…' : user?.avatarUrl ? 'Ganti foto profil' : 'Pasang foto profil'} hint="JPG, PNG, atau WEBP, maks. 2 MB" onPress={() => busy || changePhoto()} testID="settings-photo" />
        {user?.avatarUrl ? (
          <>
            <Divider />
            <MenuRow icon={Trash2} label="Hapus foto profil" onPress={removePhoto} />
          </>
        ) : null}
        <Divider />
        <MenuRow icon={UserPen} label="Nama pengguna & email" onPress={() => setProfileOpen(true)} testID="settings-profile" />
        <Divider />
        <MenuRow icon={KeyRound} label="Ubah password" hint="Perangkat lain akan dikeluarkan" onPress={() => setPwOpen(true)} />
      </Card>

      <SectionHeader title="Preferensi" />
      <Card>
        <Select
          label="Mata uang"
          value={user?.currency ?? 'IDR'}
          options={currencyOptions}
          onChange={(v) => v && v !== user?.currency && savePref({ currency: v })}
          testID="settings-currency"
        />
        <Text variant="tiny" color="textFaint" style={{ marginTop: -spacing.md, marginBottom: spacing.lg }}>
          Hanya mengganti simbol tampilan, tanpa konversi kurs. Contoh: {formatRupiah(1500000)}
        </Text>
        <Select label="Format tanggal" value={user?.dateFormat ?? 'DD/MM/YYYY'} options={dateOptions} onChange={(v) => v && v !== user?.dateFormat && savePref({ dateFormat: v })} testID="settings-date-format" />
        <Text variant="tiny" color="textFaint" style={{ marginTop: -spacing.md, marginBottom: spacing.lg }}>
          Hari ini: {formatDMY(today)} · {formatLong(today)}
        </Text>
        <Text variant="label" color="textMuted" style={{ marginBottom: spacing.sm }}>
          Tema aplikasi
        </Text>
        <Segmented
          value={mode}
          onChange={changeTheme}
          options={[
            { value: 'system', label: 'Ikuti sistem' },
            { value: 'light', label: 'Terang' },
            { value: 'dark', label: 'Gelap' },
          ]}
        />
        <Text variant="label" color="textMuted" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
          Warna tema
        </Text>
        <Segmented
          value={accent}
          onChange={setAccent}
          options={[
            { value: 'blue', label: 'Biru' },
            { value: 'pink', label: 'Pink' },
            { value: 'green', label: 'Hijau' },
          ]}
          testID="settings-accent"
        />
        <Text variant="label" color="textMuted" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
          Nominal di layar
        </Text>
        <Segmented
          value={hideAmounts ? 'hide' : 'show'}
          onChange={(v) => (v === 'hide') !== hideAmounts && toggleHideAmounts()}
          options={[
            { value: 'show', label: 'Tampilkan' },
            { value: 'hide', label: 'Sembunyikan' },
          ]}
          testID="settings-hide-amounts"
        />
        <Text variant="tiny" color="textFaint" style={{ marginTop: spacing.sm }}>
          Saldo dan semua nominal tampil sebagai {currencySymbol()}•••••• di perangkat ini. Bisa juga lewat ikon mata di kartu Total saldo. Berkas export & cetak tetap berisi angka asli.
        </Text>
      </Card>

      <SectionHeader title="Notifikasi & kategori" />
      <Card padded={false}>
        <MenuRow icon={Bell} label="Pengaturan notifikasi" hint="Anggaran, tagihan, cicilan, target, pengingat harian" onPress={() => setPrefsOpen(true)} />
        <Divider />
        <MenuRow icon={Shapes} label="Pengaturan kategori" hint="Tambah, ubah, urutkan kategori & subkategori" onPress={() => router.push('/categories')} />
      </Card>

      <SectionHeader title="Data" />
      <Card padded={false}>
        <MenuRow
          icon={DatabaseBackup}
          label={busy === 'backup' ? 'Menyiapkan backup…' : 'Backup data'}
          hint="Unduh berkas .json berisi seluruh data (tanpa berkas lampiran)"
          onPress={() => busy || download('backup', '/me/backup', `rupialog-backup-${today}.json`, 'Backup diunduh. Simpan berkas ini di tempat aman.')}
          testID="settings-backup"
        />
        <Divider />
        <MenuRow icon={Upload} label={busy === 'pick' ? 'Membaca berkas…' : 'Restore data'} hint="Pulihkan dari berkas backup — mengganti data saat ini" onPress={() => busy || pickBackup()} testID="settings-restore" />
        <Divider />
        <MenuRow
          icon={FileSpreadsheet}
          label={busy === 'export' ? 'Menyiapkan Excel…' : 'Export seluruh data'}
          hint="Excel: akun, kategori, transaksi, anggaran, tabungan, utang, tagihan, catatan"
          onPress={() => busy || download('export', '/me/export', `rupialog-semua-data-${today}.xlsx`, 'Export Excel diunduh.')}
          testID="settings-export"
        />
        <Divider />
        <MenuRow icon={RotateCcw} label="Reset data" hint="Hapus semua transaksi & akun, kembali seperti akun baru" danger onPress={() => setResetting(true)} testID="settings-reset" />
      </Card>

      <SectionHeader title="Keamanan" />
      <Card padded={false}>
        <Text variant="label" color="textMuted" style={styles.groupLabel}>
          Perangkat yang sedang masuk
        </Text>
        {sessions.error ? (
          <View style={{ padding: spacing.lg }}>
            <ErrorState message={errorMessage(sessions.error)} onRetry={sessions.refetch} />
          </View>
        ) : !sessions.data ? (
          <Loading />
        ) : (
          sessions.data.items.map((s) => (
            <View key={s.id} style={styles.session} testID="session-row">
              <View style={[styles.sessionIcon, { backgroundColor: colors.primarySoft }]}>
                {/^(Aplikasi|.*(Android|iOS))/.test(s.device) ? <Smartphone size={18} color={colors.primary} /> : <MonitorSmartphone size={18} color={colors.primary} />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text weight="600" numberOfLines={1}>
                  {s.device}
                </Text>
                <Text variant="tiny" color="textMuted">
                  Masuk {formatDMY(s.lastActiveAt.slice(0, 10))} · berlaku s.d. {formatDMY(s.expiresAt.slice(0, 10))}
                </Text>
              </View>
              {s.current ? <Badge label="Perangkat ini" tone="primary" /> : <Button title="Keluarkan" size="sm" variant="outline" onPress={() => revoke(s)} accessibilityLabel={`Keluarkan ${s.device}`} />}
            </View>
          ))
        )}
        <Divider />
        <MenuRow icon={MonitorSmartphone} label="Keluar dari semua perangkat" onPress={logoutAll} />
        <Divider />
        <MenuRow icon={LogOut} label="Keluar" onPress={async () => (await confirm({ title: 'Keluar dari akun?', message: 'Anda perlu masuk kembali untuk melihat data.', confirmLabel: 'Keluar' })) && logout()} />
        <Divider />
        <MenuRow icon={Trash2} label="Hapus akun" hint="Menghapus akun dan seluruh data secara permanen" danger onPress={() => setDeleting(true)} testID="settings-delete" />
      </Card>

      <Text variant="tiny" color="textFaint" align="center" style={{ marginTop: spacing.xl }}>
        Data tersimpan di server dan hanya dapat diakses akun Anda.
      </Text>

      <ProfileSheet visible={profileOpen} onClose={() => setProfileOpen(false)} />
      <PasswordSheet
        visible={pwOpen}
        onClose={() => {
          setPwOpen(false);
          sessions.refetch();
        }}
      />
      <PrefsSheet visible={prefsOpen} onClose={() => setPrefsOpen(false)} />
      <ConfirmPasswordSheet
        visible={!!restore}
        onClose={() => setRestore(null)}
        title="Pulihkan data dari backup?"
        message={`Berkas: ${restore?.name ?? ''}${restore?.summary.exportedAt ? ` (dibuat ${formatDMY(restore.summary.exportedAt.slice(0, 10))})` : ''}${
          counts ? ` — ${counts.accounts ?? 0} akun, ${counts.transactions ?? 0} transaksi, ${counts.notes ?? 0} catatan.` : '.'
        }\n\nSeluruh data Anda saat ini akan DIGANTI dengan isi backup, termasuk lampiran yang ada (lampiran tidak ikut dalam backup). Jika berkas tidak valid, data Anda tidak berubah.`}
        confirmLabel="Pulihkan data"
        danger
        onConfirm={doRestore}
      />
      <ConfirmPasswordSheet
        visible={resetting}
        onClose={() => setResetting(false)}
        title="Reset semua data?"
        message={`Semua transaksi, akun dompet, kategori buatan sendiri, anggaran, tabungan, utang, tagihan, catatan, dan lampiran akan dihapus. Setelah itu data kembali seperti akun baru: akun Uang Tunai dan kategori bawaan.

Profil, email, password, dan pengaturan tetap. Tindakan ini tidak dapat dibatalkan, jadi unduh backup terlebih dahulu bila perlu.`}
        confirmLabel="Reset data"
        danger
        onConfirm={resetData}
      />
      <ConfirmPasswordSheet
        visible={deleting}
        onClose={() => setDeleting(false)}
        title="Hapus akun permanen?"
        message="Akun, seluruh transaksi, akun dompet, anggaran, tabungan, utang, catatan, dan lampiran akan dihapus dan tidak dapat dikembalikan. Unduh backup terlebih dahulu bila perlu."
        confirmLabel="Hapus akun"
        danger
        onConfirm={deleteAccount}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  groupLabel: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs },
  session: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, minHeight: 56 },
  sessionIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
