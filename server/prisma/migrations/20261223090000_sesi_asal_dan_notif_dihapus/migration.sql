-- Sesi asal saat refresh token dirotasi: membedakan jawaban yang hilang di jalan dari token curian.
ALTER TABLE "sessions" ADD COLUMN "parent_id" UUID;

-- Notifikasi yang dihapus pengguna disimpan sebagai "ditutup" agar pengingat yang sama tidak muncul lagi.
ALTER TABLE "notifications" ADD COLUMN "dismissed_at" TIMESTAMPTZ(6);
