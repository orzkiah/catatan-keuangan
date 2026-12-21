-- Periode gajian: tanggal mulai "bulan" milik pengguna (1 = bulan kalender biasa).
ALTER TABLE "users" ADD COLUMN "payday_day" SMALLINT NOT NULL DEFAULT 1;

-- Paylater & cicilan: penyedia (Shopee PayLater, Kredivo, ...) dan cicilan tetap per bulan termasuk bunga.
ALTER TABLE "debts" ADD COLUMN "provider" VARCHAR(40);
ALTER TABLE "debts" ADD COLUMN "installment_amount" BIGINT;

-- Arisan: setoran berulang dengan jumlah anggota dan giliran pengguna.
ALTER TYPE "RecurringKind" ADD VALUE 'ARISAN';
ALTER TABLE "recurring_transactions" ADD COLUMN "arisan_members" INTEGER;
ALTER TABLE "recurring_transactions" ADD COLUMN "arisan_turn" INTEGER;
