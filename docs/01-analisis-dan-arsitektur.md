# Rupialog — Analisis Kebutuhan & Arsitektur

Dokumen Tahap 1. Status: **draf, menunggu persetujuan** sebelum implementasi.

## 1. Analisis kebutuhan

### 1.1 Sumber kebutuhan
1. Spesifikasi utama *Aplikasi Manajemen Keuangan Pribadi* (21 bagian).
2. Spesifikasi tambahan *Kalender Keuangan Interaktif* (mode hari/minggu/bulan, panel detail, jadwal & status bayar).
3. Permintaan audit QA/UI-UX setelah aplikasi jadi.
4. Referensi desain "monex" (onboarding 3 slide, buat/reset password, Overview dengan kartu saldo, Entries, Savings, Your Goals, Add Goal, pemilih tanggal & dropdown modal, tab bar bawah dengan tombol **+** di tengah).
5. Target platform: **Android dan iOS** (permintaan langsung), dengan versi web/desktop dari spesifikasi utama.

### 1.2 Konflik yang perlu diselesaikan
| Spesifikasi | Kenyataan | Keputusan yang diusulkan |
|---|---|---|
| Web: Next.js + Tailwind + shadcn + Recharts | Aplikasi harus jalan di Android & iOS | **Expo (React Native)** satu kode untuk Android, iOS **dan** web. Di desktop web tampil dengan sidebar. |
| Auth.js | Auth.js dibuat untuk Next.js berbasis cookie, tidak cocok untuk klien mobile | Autentikasi sendiri di backend: password di-hash dengan **scrypt**, **JWT access token** (15 menit) + **refresh token** berotasi yang disimpan ter-hash di DB, token di perangkat disimpan di **SecureStore**. |
| Recharts / shadcn / Tailwind | Hanya untuk DOM web | Grafik dibuat dengan **react-native-svg** (bar, donut, garis), ikon **lucide-react-native** (set ikon Lucide yang sama), design token sendiri (light/dark). |
| Node.js + REST + PostgreSQL + Prisma | Sesuai | **Dipertahankan** apa adanya. |

### 1.3 Kebutuhan fungsional (ringkas per modul)
| Modul | Inti | Catatan penting |
|---|---|---|
| Autentikasi | Register, login, logout, lupa & reset password, sesi | Semua query difilter `userId` dari token, bukan dari input klien. |
| Dashboard | 8 angka ringkasan, 4 grafik, transaksi terbaru, 8 filter periode | Semua dari agregasi DB. |
| Transaksi | CRUD, duplikasi, cari, filter, urut, paginasi, lampiran, tag, status, export CSV/Excel, import CSV | Pencegahan duplikat lewat *idempotency key* per pengiriman form. |
| Kategori | Kategori + subkategori bawaan (sesuai daftar), CRUD, warna & ikon, total & persentase | Hapus kategori yang sudah dipakai harus dipindahkan dulu (reassign). |
| Anggaran | Total bulanan, per kategori, batas maksimal, target hemat | Notifikasi 50/75/90/100% tepat sekali per ambang per bulan. |
| Akun/Dompet | Tunai, bank, e-wallet, dompet digital, tabungan, kartu kredit; transfer; mutasi; rekonsiliasi | Transfer tidak masuk pemasukan/pengeluaran. |
| Tabungan | Target, terkumpul, deadline, %, riwayat setor/tarik, estimasi | Setoran = transfer ke akun tabungan, jadi saldo selalu konsisten. |
| Utang/Piutang | Pihak, nominal awal, sisa, jatuh tempo, status, cicilan terjadwal | Daftar cicilan sudah/belum dibayar. |
| Berulang | Harian/mingguan/bulanan/tahunan, mulai/berakhir, aktif | Idempoten: unik `(recurringId, tanggalKejadian)`. |
| Laporan | 10 jenis laporan, filter, grafik, perbandingan, export PDF/Excel/CSV, print | PDF & print lewat `expo-print`. |
| Kalender | Mode hari/minggu/bulan, ringkasan periode, panel detail, jadwal & status | Lihat spesifikasi kalender. |
| Catatan | Jenis catatan, lampiran, tag, pencarian | |
| Notifikasi | Anggaran, tagihan, cicilan, target tabungan, pengingat harian; halaman & preferensi | Notifikasi in-app dari server + notifikasi lokal di HP. |
| Pengaturan | Profil, email, password, mata uang, format tanggal, tema, notifikasi, kategori, backup/restore, export, keamanan | |

### 1.4 Kebutuhan non-fungsional
- **Akurasi:** nominal disimpan sebagai **BIGINT rupiah** (tanpa floating point). Semua perhitungan saldo di satu modul layanan yang diuji otomatis.
- **Zona waktu:** Asia/Jakarta; tanggal transaksi disimpan sebagai `DATE` (tanggal lokal Jakarta) + jam `HH:mm`; tampilan `DD/MM/YYYY`.
- **Keamanan:** isolasi data per pengguna di setiap query, validasi Zod di server, rate limit login, CORS, helmet, lampiran hanya bisa diunduh pemiliknya.
- **Responsif:** HP (tab bar bawah + tombol +), tablet, desktop web (sidebar, kalender lebar dengan panel samping).
- **Tema:** light & dark.

### 1.5 Aturan perhitungan (acuan tunggal)
```
saldo_akun(t) = saldo_awal
              + Σ pemasukan(akun, tanggal ≤ t)
              − Σ pengeluaran(akun, tanggal ≤ t)
              + Σ transfer_masuk(akun, tanggal ≤ t)
              − Σ transfer_keluar(akun, tanggal ≤ t)
              + Σ penyesuaian_rekonsiliasi(akun, tanggal ≤ t)
total_pemasukan(periode)   = Σ INCOME   (status SELESAI)    — transfer tidak ikut
total_pengeluaran(periode) = Σ EXPENSE  (status SELESAI)    — transfer tidak ikut
terpakai_anggaran(kategori, bulan) = Σ EXPENSE kategori itu dalam bulan itu
saldo_target_tabungan = Σ setoran − Σ penarikan (masing-masing = transfer ke/dari akun tabungan)
```
- Transaksi berstatus **Tertunda** tampil di daftar dan kalender tetapi tidak mengubah saldo dan laporan sampai ditandai selesai.
- **Penyesuaian rekonsiliasi** adalah jenis internal: mengubah saldo akun, tidak masuk pemasukan/pengeluaran.
- **Utang/piutang:** pembayaran utang dicatat sebagai pengeluaran kategori *Keuangan › Pembayaran utang* (sesuai daftar kategori spesifikasi). Penerimaan pinjaman dan pelunasan piutang dicatat sebagai pemasukan *Pendapatan lainnya*. Pencatatan arus kas saat utang dibuat bersifat opsional (centang).

## 2. Rekomendasi arsitektur

```
┌──────────────────────────────┐        HTTPS / JSON        ┌───────────────────────────┐
│  Aplikasi Expo (TypeScript)  │ ─────────────────────────▶ │  API REST Node.js (TS)    │
│  Android · iOS · Web/desktop │   Authorization: Bearer    │  Fastify + Zod            │
│  Expo Router, SecureStore,   │ ◀───────────────────────── │  Layanan keuangan         │
│  react-native-svg, expo-print│                            │  Job berulang & notifikasi│
└──────────────────────────────┘                            └─────────────┬─────────────┘
                                                                          │ Prisma ORM
                                                            ┌─────────────▼─────────────┐
                                                            │ PostgreSQL 16 (Docker)    │
                                                            └───────────────────────────┘
                                                            Lampiran: disk server (dev),
                                                            antarmuka storage siap S3.
```

| Lapisan | Teknologi | Alasan |
|---|---|---|
| Klien | Expo SDK 58, Expo Router, TypeScript | Satu kode untuk Android, iOS, web; sudah terpasang. |
| Grafik | react-native-svg (komponen sendiri) | Jalan di semua platform, tanpa engine native tambahan. |
| Ikon | lucide-react-native | Set ikon Lucide sesuai spesifikasi. |
| Data klien | Hook query kecil + cache yang di-*invalidate* setelah mutasi | Kalender, dashboard, dan laporan otomatis terbarui setelah tambah/edit/hapus. |
| API | Node.js + Fastify + Zod | Ringan, cepat, validasi skema. |
| ORM/DB | Prisma + PostgreSQL 16 | Sesuai spesifikasi; `prisma.$transaction` untuk operasi berkaitan. |
| Auth | scrypt + JWT + refresh token berotasi | Cocok untuk mobile; tanpa dependensi native. |
| Email reset password | Nodemailer (SMTP lewat `.env`) | Di mode pengembangan tautan reset ditulis ke log server. |
| Export | CSV (server), Excel (exceljs, server), PDF & print (expo-print, klien) | |
| Import | CSV diunggah, divalidasi per baris, laporan baris gagal | |
| Uji | Vitest + Supertest pada DB uji; uji UI lewat versi web di browser | |

**Batasan yang harus Anda ketahui:**
- HP tidak bisa menjangkau `localhost` komputer. Saat pengembangan, HP harus di Wi-Fi yang sama dan aplikasi memakai IP komputer. Untuk dipakai sehari-hari, API perlu di-hosting (VPS/Railway/Render, dsb.).
- Build Android/iOS untuk dipasang dibuat lewat **EAS Build** (cloud). Build iOS memerlukan akun Apple Developer.
- Docker Desktop terpasang di komputer ini tapi belum berjalan; PostgreSQL akan dijalankan di Docker.

## 3. Struktur folder proyek

```
catatan-keuangan/
├─ src/                         # Aplikasi Expo (Android, iOS, web)
│  ├─ app/                      # Rute Expo Router
│  │  ├─ (auth)/                # onboarding, login, register, lupa & reset password
│  │  ├─ (app)/                 # area terproteksi
│  │  │  ├─ (tabs)/             # beranda, kalender, [+], tabungan, lainnya
│  │  │  ├─ transactions/       # daftar, detail, form
│  │  │  ├─ accounts/ categories/ budgets/ goals/ debts/ recurring/
│  │  │  ├─ reports/ notes/ notifications/ settings/
│  │  └─ _layout.tsx            # provider tema, auth, query
│  ├─ components/               # UI dasar: Card, Button, Input, Select, DatePicker, Modal, Sheet...
│  ├─ features/                 # komponen per modul (calendar, dashboard, charts...)
│  ├─ lib/                      # api client, auth storage, format Rupiah/tanggal, tema
│  └─ hooks/
├─ server/                      # API REST
│  ├─ prisma/schema.prisma, migrations/, seed.ts
│  ├─ src/
│  │  ├─ app.ts, server.ts
│  │  ├─ plugins/               # auth, error handler, rate limit
│  │  ├─ modules/<modul>/       # routes.ts, service.ts, schema.ts per modul
│  │  ├─ services/              # ledger (saldo), reports, recurring, notifications, storage
│  │  └─ lib/                   # tanggal Jakarta, uang, csv, excel
│  └─ test/                     # uji API & perhitungan
├─ shared/                      # tipe & konstanta yang dipakai klien dan server
├─ docs/                        # dokumen ini, desain DB, panduan instalasi
└─ docker-compose.yml           # PostgreSQL
```

Desain database: [02-desain-database.md](02-desain-database.md). Rencana implementasi: [03-rencana-implementasi.md](03-rencana-implementasi.md).
