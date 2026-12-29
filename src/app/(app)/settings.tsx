import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { Banknote, Bell, Briefcase, CalendarDays, Check, CreditCard, DatabaseBackup, FileSpreadsheet, LogOut, MonitorSmartphone, RotateCcw, Shapes, Smartphone, Trash2, Upload } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AutoCaptureSetting } from '@/features/autocapture/ui';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { DATE_FORMATS, formatDMY, todayJakarta } from '@shared/dates';
import { CURRENCIES } from '@shared/money';
import { Badge, Button, Card, Divider, ErrorState, IconTile, Loading, Screen, Segmented, Select, SwitchRow, Text, useConfirm, useToast } from '@/components';
import { isSoundOn, setSoundOn, soundAvailable } from '@/features/celebrate/sound';
import { PinSheet } from '@/features/lock/AppLock';
import { PrefsSheet } from '@/features/notifications/PrefsSheet';
import { walletPath } from '@/features/dashboard/WalletCard';
import { ConfirmPasswordSheet, MenuRow } from '@/features/settings/parts';
import { errorMessage, useAuth } from '@/lib/auth';
import { downloadFromApi, readPickedText } from '@/lib/files';
import { bioAvailable, bioEnabled, hasPin, setBioEnabled } from '@/lib/pin';
import { clearCache, invalidateAll, useQuery } from '@/lib/query';
import type { User } from '@/lib/types';
import { CARD_THEME_IDS, CARD_THEMES } from '@/theme/cardThemes';
import { accentForCard, useTheme, type AccentChoice, type ThemeMode } from '@/theme/ThemeProvider';
import { ACCENT_IDS, ACCENT_LABELS, spacing, themeColors } from '@/theme/tokens';

type SessionItem = { id: string; device: string; lastActiveAt: string; expiresAt: string; current: boolean };
type BackupSummary = { exportedAt?: string; counts?: Record<string, number> };
type Pending = { name: string; backup: unknown; summary: BackupSummary };

export default function SettingsScreen() {
  const { user, api, fetchRaw, setUser, logout, hideAmounts, toggleHideAmounts } = useAuth();
  const { mode, setMode, colors, accentChoice, setAccent, cardTheme, setCardTheme } = useTheme();
  const confirm = useConfirm();
  const toast = useToast();
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [pinOn, setPinOn] = useState(false);
  const [pinMode, setPinMode] = useState<'set' | 'change' | 'disable' | null>(null);
  const [bioOk, setBioOk] = useState(false);
  const [bioOn, setBioOn] = useState(false);
  const [sound, setSound] = useState(true);
  useEffect(() => {
    hasPin().then(setPinOn);
    isSoundOn().then(setSound);
    bioAvailable().then(setBioOk);
    bioEnabled().then(setBioOn);
  }, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [restore, setRestore] = useState<Pending | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const sessions = useQuery('sessions', () => api<{ items: SessionItem[] }>('/me/sessions'));
  // Perangkat ini di atas; sisanya dilipat supaya halaman tidak memanjang.
  const [allDevices, setAllDevices] = useState(false);
  const devices = [...(sessions.data?.items ?? [])].sort((a, b) => Number(b.current) - Number(a.current));

  const savePref = async (body: Partial<Pick<User, 'currency' | 'dateFormat' | 'theme' | 'paydayDay'>>) => {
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

  const currencyOptions = CURRENCIES.map((c) => ({ value: c.code, label: c.label, description: `${c.symbol} · ${c.code}` }));
  const dateOptions = DATE_FORMATS.map((f) => ({ value: f, label: f }));
  const paydayOptions = Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: i ? `Tanggal ${i + 1}` : 'Tanggal 1 (bulan kalender)' }));
  const today = todayJakarta();
  const counts = restore?.summary.counts;

  return (
    <Screen title="Pengaturan" back maxWidth={760} refreshing={sessions.loading} onRefresh={sessions.refetch}>
      <Group title="Format & regional" first />
      <Card padded={false}>
        <Select
          label="Mata uang"
          rowIcon={Banknote}
          value={user?.currency ?? 'IDR'}
          options={currencyOptions}
          onChange={(v) => v && v !== user?.currency && savePref({ currency: v })}
          testID="settings-currency"
        />
        <Divider />
        <Select
          label="Format tanggal"
          rowIcon={CalendarDays}
          value={user?.dateFormat ?? 'DD/MM/YYYY'}
          options={dateOptions}
          onChange={(v) => v && v !== user?.dateFormat && savePref({ dateFormat: v })}
          testID="settings-date-format"
        />
        <Divider />
        {/* "Bulan ini" di Beranda & Laporan dihitung dari tanggal gajian sampai sehari sebelum gajian berikutnya. */}
        <Select
          label="Tanggal gajian"
          rowIcon={Briefcase}
          value={String(user?.paydayDay ?? 1)}
          options={paydayOptions}
          onChange={(v) => v && Number(v) !== (user?.paydayDay ?? 1) && savePref({ paydayDay: Number(v) })}
          testID="settings-payday"
        />
      </Card>

      <Group title="Tampilan & personalisasi" />
      <Card style={{ gap: spacing.sm }}>
        <Text weight="600">Tema aplikasi</Text>
        <Segmented
          value={mode}
          onChange={changeTheme}
          options={[
            { value: 'system', label: 'Ikuti sistem' },
            { value: 'light', label: 'Terang' },
            { value: 'dark', label: 'Gelap' },
          ]}
        />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginTop: spacing.md }}>
          <Text weight="600">Warna kartu saldo</Text>
          <Text variant="caption" color="textMuted">
            {CARD_THEMES[cardTheme].label}
          </Text>
        </View>
        <View style={styles.cards} accessibilityRole="radiogroup">
          {CARD_THEME_IDS.map((id) => {
            const t = CARD_THEMES[id];
            const on = id === cardTheme;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityLabel={`Kartu ${t.label}`}
                onPress={() => setCardTheme(id)}
                style={styles.cardOpt}
                testID={`card-theme-${id}`}
              >
                <View style={[styles.swatch, { borderColor: on ? colors.primary : colors.border }]}>
                  <Svg width="100%" height="100%" viewBox="0 0 40 40">
                    <Defs>
                      <LinearGradient id={`sw${id}`} x1="0" y1="0" x2="1" y2="1">
                        {t.stops.map(([o, c]) => (
                          <Stop key={o} offset={o} stopColor={c} />
                        ))}
                      </LinearGradient>
                    </Defs>
                    <Path d={walletPath(40, 38, 1, 10, 4)} fill={`url(#sw${id})`} />
                    <Circle cx="32" cy="22" r="4" fill="#FFBD59" stroke={t.ink} strokeOpacity={0.35} />
                  </Svg>
                  {on ? (
                    <View style={styles.check}>
                      <Check size={14} color={t.ink} strokeWidth={3} />
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginTop: spacing.md }}>
          <Text weight="600">Warna tema</Text>
          <Text variant="caption" color="textMuted">
            {accentChoice === 'card' ? 'Ikuti kartu saldo' : ACCENT_LABELS[accentChoice]}
          </Text>
        </View>
        <View style={styles.cards} accessibilityRole="radiogroup" testID="settings-accent">
          {(['card', ...ACCENT_IDS] as AccentChoice[]).map((id) => {
            const on = id === accentChoice;
            const fill = themeColors('light', id === 'card' ? accentForCard(cardTheme) : id).primary;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityLabel={id === 'card' ? 'Warna tema ikuti kartu saldo' : `Warna tema ${ACCENT_LABELS[id]}`}
                onPress={() => setAccent(id)}
                style={styles.cardOpt}
                testID={`accent-${id}`}
              >
                <View style={[styles.swatch, styles.dot, { borderColor: on ? colors.text : 'transparent' }]}>
                  <View style={[styles.dotFill, { backgroundColor: fill }]}>
                    {on ? (
                      <Check size={16} color="#FFFFFF" strokeWidth={3} />
                    ) : id === 'card' ? (
                      <CreditCard size={16} color="#FFFFFF" />
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
        {soundAvailable ? (
          <SwitchRow
            title="Suara saat menyimpan"
            hint="Ikut diam saat HP dalam mode senyap"
            value={sound}
            onChange={(v) => {
              setSound(v);
              void setSoundOn(v);
            }}
            testID="settings-sound"
          />
        ) : null}
      </Card>

      <AutoCaptureSetting title={<Group title="Catat otomatis" />} />

      <Group title="Privasi" />
      <Card style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text weight="600">Nominal di layar</Text>
          <Segmented
            value={hideAmounts ? 'hide' : 'show'}
            onChange={(v) => (v === 'hide') !== hideAmounts && toggleHideAmounts()}
            options={[
              { value: 'show', label: 'Tampilkan' },
              { value: 'hide', label: 'Sembunyikan' },
            ]}
            testID="settings-hide-amounts"
          />
        </View>
        <SwitchRow title="Kunci dengan PIN" hint="Diminta setiap kali aplikasi dibuka" value={pinOn} onChange={(v) => setPinMode(v ? 'set' : 'disable')} testID="settings-pin" />
        {pinOn && bioOk ? (
          <SwitchRow
            title="Sidik jari atau wajah"
            hint="Buka kunci tanpa mengetik PIN"
            value={bioOn}
            onChange={async (v) => {
              await setBioEnabled(v);
              setBioOn(v);
            }}
            testID="settings-bio"
          />
        ) : null}
        {pinOn ? <Button title="Ubah PIN" variant="secondary" size="sm" onPress={() => setPinMode('change')} style={{ alignSelf: 'flex-start' }} /> : null}
      </Card>
      <PinSheet
        mode={pinMode}
        onClose={() => setPinMode(null)}
        onDone={(on) => {
          setPinOn(on);
          if (!on) setBioOn(false);
          setPinMode(null);
          toast(on ? 'Kunci PIN aktif.' : 'Kunci PIN dimatikan.', 'success');
        }}
      />

      <Group title="Notifikasi & kategori" />
      <Card padded={false}>
        <MenuRow icon={Bell} label="Pengaturan notifikasi" onPress={() => setPrefsOpen(true)} />
        <Divider />
        <MenuRow icon={Shapes} label="Pengaturan kategori" onPress={() => router.push('/categories')} />
      </Card>

      <Group title="Data" />
      <Card padded={false}>
        <MenuRow
          icon={DatabaseBackup}
          label={busy === 'backup' ? 'Menyiapkan backup…' : 'Backup data'}
          onPress={() => busy || download('backup', '/me/backup', `rupialog-backup-${today}.json`, 'Backup diunduh. Simpan berkas ini di tempat aman.')}
          testID="settings-backup"
        />
        <Divider />
        <MenuRow icon={Upload} label={busy === 'pick' ? 'Membaca berkas…' : 'Pulihkan dari backup'} onPress={() => busy || pickBackup()} testID="settings-restore" />
        <Divider />
        <MenuRow
          icon={FileSpreadsheet}
          label={busy === 'export' ? 'Menyiapkan Excel…' : 'Export semua ke Excel'}
          onPress={() => busy || download('export', '/me/export', `rupialog-semua-data-${today}.xlsx`, 'Export Excel diunduh.')}
          testID="settings-export"
        />
        <Divider />
        <MenuRow icon={RotateCcw} label="Reset data" danger onPress={() => setResetting(true)} testID="settings-reset" />
      </Card>

      <Group title="Keamanan" />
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
          (allDevices ? devices : devices.slice(0, 3)).map((s) => (
            <View key={s.id} style={styles.session} testID="session-row">
              <IconTile icon={/^(Aplikasi|.*(Android|iOS))/.test(s.device) ? Smartphone : MonitorSmartphone} color={colors.primaryText} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text weight="600" numberOfLines={1}>
                  {s.device}
                </Text>
                <Text variant="tiny" weight="400" color="textMuted">
                  Masuk {formatDMY(s.lastActiveAt.slice(0, 10))}
                </Text>
              </View>
              {s.current ? <Badge label="Perangkat ini" tone="primary" /> : <Button title="Keluarkan" size="sm" variant="outline" onPress={() => revoke(s)} accessibilityLabel={`Keluarkan ${s.device}`} />}
            </View>
          ))
        )}
        {devices.length > 3 ? <Button title={allDevices ? 'Tampilkan lebih sedikit' : `Lihat semua (${devices.length})`} variant="ghost" size="sm" onPress={() => setAllDevices(!allDevices)} style={{ marginBottom: spacing.sm }} /> : null}
        <Divider />
        <MenuRow icon={MonitorSmartphone} label="Keluar dari semua perangkat" onPress={logoutAll} />
        <Divider />
        <MenuRow icon={LogOut} label="Keluar" onPress={async () => (await confirm({ title: 'Keluar dari akun?', message: 'Anda perlu masuk kembali untuk melihat data.', confirmLabel: 'Keluar' })) && logout()} />
        <Divider />
        <MenuRow icon={Trash2} label="Hapus akun" danger onPress={() => setDeleting(true)} testID="settings-delete" />
      </Card>

      <Text variant="tiny" color="textFaint" align="center" style={{ marginTop: spacing.xl }}>
        Data tersimpan di server dan hanya dapat diakses akun Anda.
      </Text>

      <PrefsSheet visible={prefsOpen} onClose={() => setPrefsOpen(false)} />
      <ConfirmPasswordSheet
        visible={!!restore}
        onClose={() => setRestore(null)}
        title="Pulihkan data dari backup?"
        message={`Berkas: ${restore?.name ?? ''}${restore?.summary.exportedAt ? ` (dibuat ${formatDMY(restore.summary.exportedAt.slice(0, 10))})` : ''}${
          counts ? `. Isinya ${counts.accounts ?? 0} akun, ${counts.transactions ?? 0} transaksi, dan ${counts.notes ?? 0} catatan.` : '.'
        }\n\nSeluruh data Anda saat ini akan diganti dengan isi backup. Lampiran yang ada ikut terhapus karena tidak termasuk dalam backup.`}
        confirmLabel="Pulihkan data"
        danger
        onConfirm={doRestore}
      />
      <ConfirmPasswordSheet
        visible={resetting}
        onClose={() => setResetting(false)}
        title="Reset semua data?"
        message={`Semua transaksi, akun, kategori buatan sendiri, anggaran, tabungan, utang, tagihan, catatan, dan lampiran akan dihapus. Profil, password, dan pengaturan tetap.

Tindakan ini tidak dapat dibatalkan. Unduh backup terlebih dahulu bila perlu.`}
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
  cards: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm },
  cardOpt: { width: `${100 / 7}%`, alignItems: 'center' },
  swatch: { width: 40, height: 40, borderRadius: 12, borderWidth: 2, padding: 2 },
  dot: { borderRadius: 20 },
  dotFill: { flex: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  check: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  group: { marginTop: spacing.xl, marginBottom: spacing.sm, marginLeft: spacing.xs, letterSpacing: 0.6, textTransform: 'uppercase' },
  groupLabel: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs },
  session: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, minHeight: 56 },
});

function Group({ title, first }: { title: string; first?: boolean }) {
  return (
    <Text variant="caption" weight="700" color="textMuted" accessibilityRole="header" style={[styles.group, first && { marginTop: 0 }]}>
      {title}
    </Text>
  );
}
