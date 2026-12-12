-- Urutan akun yang bisa diatur pengguna. Akun lama diurutkan sesuai waktu dibuat.
ALTER TABLE "accounts" ADD COLUMN "sort_order" INTEGER NOT NULL DEFAULT 0;

UPDATE "accounts" a SET "sort_order" = r.rn
FROM (SELECT "id", (row_number() OVER (PARTITION BY "user_id" ORDER BY "created_at") - 1)::int AS rn FROM "accounts") r
WHERE r."id" = a."id";
