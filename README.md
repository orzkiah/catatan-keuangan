# Rupialog — Catatan Keuangan Pribadi

Aplikasi pencatat keuangan untuk Android, iOS, dan web, dibangun dalam satu kode dengan Expo (React Native). Datanya disimpan di server sendiri (Node.js + Fastify + PostgreSQL/Prisma).

```
catatan-keuangan/
├─ src/        aplikasi (Expo Router; layar ada di src/app)
├─ server/     API REST (Fastify, Prisma, Vitest)
├─ shared/     helper tanggal & rupiah yang dipakai aplikasi dan server
└─ docs/       analisis, desain database, rencana & status pengerjaan
```

## Instalasi

### Yang dibutuhkan
- Node.js 22 atau lebih baru
- Docker Desktop (untuk PostgreSQL). Kalau sudah punya PostgreSQL sendiri, Docker tidak wajib; lihat catatan di langkah 2.
- Aplikasi **Expo Go** di HP (Play Store / App Store), versi yang mendukung Expo SDK 58

### 1. Pasang dependensi
```bash
npm install
npm --prefix server install
```

### 2. Jalankan database
```bash
docker compose up -d
```
Perintah ini membuat PostgreSQL di port 5432 dengan database `monex` dan `monex_test` (untuk pengujian).

> Port 5432 sudah dipakai PostgreSQL lain di komputer Anda? Jalankan container di port lain, misalnya 5433, lalu sesuaikan `DATABASE_URL` dan `TEST_DATABASE_URL` di `server/.env`.

### 3. Buat berkas `.env`
```bash
cp .env.example .env
cp server/.env.example server/.env
```
Di `server/.env`, ganti `JWT_SECRET` dengan string acak minimal 32 karakter:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### 4. Siapkan tabel dan akun demo
```bash
cd server
npx prisma migrate deploy        # tabel database utama
npx prisma generate
npm run db:seed                  # akun demo berisi data 3 bulan
```
Akun demo: `demo@monex.test` / `demo12345` (hanya untuk lokal; seed menolak berjalan di production).
`npm run db:seed -- --reset` membuat ulang akun demo. **Semua data di akun demo akan terhapus.**

### 5. Jalankan
Dua terminal:
```bash
npm --prefix server run dev      # API di http://localhost:4000
npx expo start                   # aplikasi; tekan w untuk versi web (http://localhost:8081)
```

### Membuka di HP dengan Expo Go
1. HP dan komputer harus tersambung ke **Wi-Fi yang sama**.
2. Di `.env` (folder utama), ganti `localhost` dengan IP komputer, misalnya `EXPO_PUBLIC_API_URL=http://192.168.1.30:4000`. IP bisa dilihat dengan `ipconfig` (Windows) atau `ifconfig` (macOS/Linux).
3. Jalankan ulang Metro dengan cache bersih: `npx expo start -c`.
4. Android: buka Expo Go → **Scan QR code**. iPhone: scan dengan aplikasi Kamera.

Kalau HP tidak bisa terhubung, pastikan firewall mengizinkan Node.js di port 4000 dan 8081.
Selama `.env` berisi IP, login di versi web dari komputer bisa gagal karena aturan CORS. Kembalikan ke `localhost` bila ingin memakai versi web.

## Pemeriksaan & pengujian
```bash
npx tsc --noEmit                 # typecheck aplikasi
npx expo lint                    # lint aplikasi
cd server
npx tsc --noEmit                 # typecheck server
DATABASE_URL=<url monex_test> npx prisma migrate deploy   # sekali, siapkan database uji
npm test                         # 67 uji otomatis API
```
Uji otomatis selalu memakai `TEST_DATABASE_URL` dan mengosongkan database itu setiap kali berjalan. Jangan arahkan ke database berisi data asli.

## Panduan penggunaan

| Menu | Untuk apa |
|---|---|
| **Beranda** | Ringkasan saldo, pemasukan, pengeluaran, anggaran, dan tabungan dengan 8 pilihan periode; grafik; transaksi terbaru |
| **Transaksi** | Catat pemasukan, pengeluaran, dan transfer antarakun. Ada pencarian, filter, tag, status (selesai/tertunda), lampiran foto struk, duplikasi, export Excel/CSV, dan impor CSV |
| **Akun & Dompet** | Tunai, bank, e-wallet, tabungan, kartu kredit. Lihat mutasi dan saldo berjalan, lalu lakukan rekonsiliasi bila saldo berbeda dengan bank |
| **Anggaran** | Batas belanja bulanan total dan per kategori. Notifikasi muncul saat terpakai 50/75/90/100% |
| **Tabungan** | Target tabungan dengan tenggat; setor/tarik dari akun; estimasi kapan tercapai |
| **Utang & Piutang** | Catat utang dan piutang, cicilan terjadwal, dan pembayarannya |
| **Transaksi Berulang** | Gaji, tagihan, dan langganan yang tercatat otomatis atau diingatkan untuk ditandai bayar |
| **Kalender** | Aktivitas per hari/minggu/bulan, jadwal tagihan & cicilan, dan tambah transaksi langsung di tanggal yang dipilih |
| **Laporan** | 10 jenis laporan dengan perbandingan periode sebelumnya; unduh Excel/CSV/PDF atau cetak |
| **Catatan** | Catatan keuangan bebas dengan tag dan lampiran |
| **Pengaturan** | Profil, password, mata uang tampilan, format tanggal, tema terang/gelap, notifikasi, backup/restore JSON, export semua data, perangkat yang sedang masuk, hapus akun |

Hal yang perlu diketahui:
- **Transfer** antarakun tidak dihitung sebagai pemasukan atau pengeluaran.
- Transaksi **Tertunda** tampil di daftar dan kalender, tetapi baru memengaruhi saldo dan laporan setelah ditandai selesai.
- **Backup JSON tidak menyertakan lampiran** (foto struk), dan restore menghapus lampiran yang ada.
- Notifikasi saat ini hanya muncul di dalam aplikasi; belum ada push notification ke HP.
- Mata uang di Pengaturan hanya mengganti simbol, tanpa konversi kurs.

Detail rancangan dan status tiap tahap ada di [docs/](docs/).
