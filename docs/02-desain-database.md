# Rupialog — Desain Database (PostgreSQL + Prisma)

Status: **draf, menunggu persetujuan**. Setelah disetujui, skema ini menjadi `server/prisma/schema.prisma`.

## Prinsip
- Setiap tabel data keuangan punya `user_id` (FK → `users`, `ON DELETE CASCADE`), dan setiap query server selalu memfilter `user_id` dari token.
- Nominal: `BIGINT` dalam rupiah utuh, selalu `> 0`. Tanda (masuk/keluar) ditentukan oleh `type`, bukan angka negatif.
- Tanggal transaksi: `DATE` (tanggal lokal Asia/Jakarta) + `time` `HH:mm`. Stempel sistem (`created_at`, dsb.): `timestamptz`.
- Operasi yang menyentuh beberapa tabel (transfer + setoran tabungan, pembayaran cicilan, import, restore) dijalankan dalam `prisma.$transaction`.
- Kunci unik dipakai untuk mencegah duplikat (lihat bagian *Pencegahan duplikat*).

## Relasi (ringkas)
```
users 1─* accounts, categories, transactions, budgets, savings_goals, debts,
          recurring_transactions, notes, tags, notifications, sessions
categories 1─* subcategories
transactions *─1 accounts (account_id), *─1 accounts (to_account_id, khusus TRANSFER)
transactions *─1 categories, *─1 subcategories, *─* tags (transaction_tags), 1─* attachments
budgets 1─* budget_categories *─1 categories
savings_goals 1─* savings_transactions 1─1 transactions (transfer yang terkait)
debts 1─* debt_payments 0..1─1 transactions
recurring_transactions 1─* transactions (kejadian yang sudah dibuat)
notes 1─* attachments, *─* tags (note_tags)
```

## Tabel

### users
| kolom | tipe | aturan |
|---|---|---|
| id | uuid PK | |
| name | varchar(100) | wajib |
| email | varchar(255) | **unik**, disimpan huruf kecil |
| password_hash | text | scrypt + salt |
| currency | char(3) | default `IDR` |
| date_format | varchar(20) | default `DD/MM/YYYY` |
| theme | enum `SYSTEM/LIGHT/DARK` | default `SYSTEM` |
| notification_prefs | jsonb | anggaran, tagihan, cicilan, tabungan, pengingat harian + jam |
| created_at, updated_at | timestamptz | |

### sessions (refresh token) & password_resets
- `sessions`: id, user_id, token_hash (**unik**), user_agent, expires_at, revoked_at. Refresh token dirotasi setiap dipakai; token lama yang dipakai ulang mencabut semua sesi pengguna.
- `password_resets`: id, user_id, token_hash (**unik**), expires_at (1 jam), used_at.

### accounts
id, user_id, name, type enum `CASH/BANK/EWALLET/DIGITAL_WALLET/SAVINGS/CREDIT_CARD`, initial_balance bigint (boleh negatif untuk kartu kredit), description, color, icon, is_archived, created_at, updated_at.
Unik `(user_id, name)`. **Hapus:** ditolak jika sudah ada transaksi (pilihan: arsipkan).

### categories & subcategories
- `categories`: id, user_id, name, type enum `INCOME/EXPENSE`, color, icon, group, sort_order, is_system. Unik `(user_id, type, name)`.
- `subcategories`: id, category_id (FK `ON DELETE CASCADE`), name. Unik `(category_id, name)`.
- **Hapus kategori yang dipakai:** API meminta kategori pengganti, memindahkan transaksi & anggaran, lalu menghapus (satu transaksi DB). Subkategori yang dihapus → `transactions.subcategory_id` menjadi NULL.
- Data bawaan dibuat saat register: 8 kategori pemasukan dan 10 grup pengeluaran beserta subkategorinya, persis sesuai spesifikasi.

### transactions
| kolom | tipe | aturan |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK | |
| type | enum `INCOME/EXPENSE/TRANSFER/ADJUSTMENT` | ADJUSTMENT hanya dari rekonsiliasi |
| name | varchar(120) | wajib |
| amount | bigint | `> 0` (CHECK) |
| date | date | |
| time | char(5) | `HH:mm` |
| account_id | FK accounts | wajib, `RESTRICT` |
| to_account_id | FK accounts | wajib jika TRANSFER, harus ≠ account_id |
| category_id | FK categories | wajib untuk INCOME/EXPENSE, jenis harus cocok |
| subcategory_id | FK subcategories | harus milik category_id, `SET NULL` |
| payment_method | enum `CASH/DEBIT/CREDIT/TRANSFER/EWALLET/QRIS/OTHER` | |
| note | text | |
| status | enum `COMPLETED/PENDING` | hanya COMPLETED yang dihitung |
| adjustment_sign | smallint | +1/−1, khusus ADJUSTMENT |
| recurring_id | FK recurring_transactions `SET NULL` | |
| occurrence_date | date | tanggal jadwal yang dipenuhi |
| client_request_id | uuid | idempotency key dari form |
| created_at, updated_at | timestamptz | |

Indeks: `(user_id, date)`, `(user_id, account_id, date)`, `(user_id, to_account_id)`, `(user_id, category_id, date)`, `(user_id, type, date)`.
Unik: `(user_id, client_request_id)`, `(recurring_id, occurrence_date)`.

### tags & transaction_tags & note_tags
`tags`: id, user_id, name — unik `(user_id, name)`. Tabel penghubung dengan PK gabungan, `ON DELETE CASCADE` di kedua sisi.

### attachments
id, user_id, transaction_id **atau** note_id (CHECK tepat salah satu), file_name, mime_type (gambar/PDF), size (≤ 5 MB), storage_key, created_at. Hapus transaksi/catatan → lampiran & berkasnya ikut dihapus.

### budgets & budget_categories
- `budgets`: id, user_id, month (`date`, selalu tanggal 1), total_limit bigint, max_spending bigint NULL, saving_target bigint NULL. Unik `(user_id, month)`.
- `budget_categories`: id, budget_id (`CASCADE`), category_id (`CASCADE`), limit bigint `> 0`. Unik `(budget_id, category_id)`.
- Terpakai dihitung langsung dari `transactions` (EXPENSE, COMPLETED, bulan itu) — tidak disimpan, jadi selalu akurat setelah edit/hapus.

### savings_goals & savings_transactions
- `savings_goals`: id, user_id, name, target_amount, deadline NULL, savings_account_id (FK accounts tipe SAVINGS), color, icon, status `ACTIVE/ACHIEVED/ARCHIVED`.
- `savings_transactions`: id, goal_id (`CASCADE`), transaction_id (FK transactions, unik, `CASCADE`), kind `DEPOSIT/WITHDRAW`, amount, date.
- Setor = TRANSFER akun sumber → akun tabungan target; tarik = sebaliknya. Saldo terkumpul = Σ setor − Σ tarik (tidak boleh negatif). Estimasi tercapai = sisa ÷ rata-rata setoran per bulan 3 bulan terakhir.

### debts & debt_payments
- `debts`: id, user_id, kind `PAYABLE` (utang) / `RECEIVABLE` (piutang), counterparty, principal bigint, start_date, due_date NULL, is_installment, installment_count NULL, account_id NULL, note, status `ACTIVE/PAID/OVERDUE` (dihitung ulang setiap perubahan).
- `debt_payments`: id, debt_id (`CASCADE`), due_date, amount, status `SCHEDULED/PAID`, paid_at NULL, transaction_id NULL (unik, `SET NULL`). Untuk cicilan, jadwal dibuat otomatis saat utang dibuat.
- Sisa = principal − Σ pembayaran PAID.

### recurring_transactions
id, user_id, name, type `INCOME/EXPENSE/TRANSFER`, amount, account_id, to_account_id, category_id, subcategory_id, payment_method, note, frequency `DAILY/WEEKLY/MONTHLY/YEARLY`, interval (default 1), start_date, end_date NULL, next_run_date, mode `AUTO` (dibuat otomatis) / `REMINDER` (tagihan yang ditandai dibayar manual), kind `SALARY/BILL/INSTALLMENT/SUBSCRIPTION/RENT/OTHER`, is_active.
Indeks `(user_id, is_active, next_run_date)`. Tanggal 29–31 pada bulan pendek digeser ke hari terakhir bulan itu.

### notes
id, user_id, title, content, kind `DAILY/EXPENSE/INCOME/PLAN/MONTHLY_NEEDS`, note_date, created_at, updated_at. Indeks `(user_id, note_date)` + pencarian `ILIKE` pada judul/isi.

### notifications
id, user_id, type `BUDGET_THRESHOLD/BUDGET_EXCEEDED/BILL_DUE/INSTALLMENT_UNPAID/GOAL_BEHIND/DAILY_REMINDER`, title, body, link, dedupe_key, read_at NULL, created_at.
Unik `(user_id, dedupe_key)` — contoh `budget:2026-12:cat_x:75` sehingga notifikasi 75% bulan Desember hanya muncul sekali.

## Pencegahan duplikat
| Sumber duplikat | Penanganan |
|---|---|
| Tombol simpan ditekan dua kali / jaringan mengulang | `client_request_id` unik per pengguna; request kedua mengembalikan transaksi yang sama. Tombol juga dinonaktifkan saat menyimpan. |
| Job berulang dijalankan berkali-kali | Unik `(recurring_id, occurrence_date)` + `INSERT ... ON CONFLICT DO NOTHING`. |
| Tagihan ditandai bayar dua kali | Unik yang sama. |
| Import CSV yang sama dua kali | Sidik baris (tanggal+nominal+nama+akun) dicek; baris yang sudah ada dilewati dan dilaporkan. |
| Notifikasi ambang anggaran | Unik `dedupe_key`. |
