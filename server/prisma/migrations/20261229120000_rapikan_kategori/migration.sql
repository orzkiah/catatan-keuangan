-- Data: tambah "Top up e-toll" dan rapikan kategori bawaan untuk pengguna lama.
-- Subkategori kembar hanya dihapus bila belum pernah dipakai; transaksi tidak ada yang berubah.

-- 1. Subkategori baru.
INSERT INTO "subcategories" ("id", "category_id", "name")
SELECT gen_random_uuid(), c."id", v.sub
FROM "categories" c JOIN (VALUES
  ('Transportasi', 'Top up e-toll'),
  ('Keuangan', 'Cicilan / paylater')
) AS v(cat, sub) ON c."type" = 'EXPENSE' AND c."name" = v.cat
ON CONFLICT ("category_id", "name") DO NOTHING;

-- 2. Nama yang lebih jelas (bila nama baru belum dipakai).
UPDATE "subcategories" s SET "name" = 'Donasi / sumbangan' FROM "categories" c
WHERE s."category_id" = c."id" AND c."type" = 'EXPENSE' AND c."name" = 'Sosial dan Ibadah' AND s."name" = 'Sumbangan'
  AND NOT EXISTS (SELECT 1 FROM "subcategories" x WHERE x."category_id" = c."id" AND x."name" = 'Donasi / sumbangan');

-- 3. Buang kembaran yang belum dipakai; padanannya ada di kategori lain.
DELETE FROM "subcategories" s USING "categories" c
WHERE s."category_id" = c."id" AND c."type" = 'EXPENSE' AND c."is_system"
  AND (c."name", s."name") IN (('Tempat Tinggal', 'Kebutuhan rumah'), ('Tagihan dan Utilitas', 'Cicilan'), ('Lainnya', 'Donasi'))
  AND NOT EXISTS (SELECT 1 FROM "transactions" t WHERE t."subcategory_id" = s."id")
  AND NOT EXISTS (SELECT 1 FROM "recurring_transactions" r WHERE r."subcategory_id" = s."id");

-- 4. Urutan seragam: yang paling sering dipakai di atas.
UPDATE "categories" c SET "sort_order" = v.ord
FROM (VALUES
  ('Makanan dan Minuman', 8), ('Kebutuhan Pokok', 9), ('Transportasi', 10), ('Tagihan dan Utilitas', 11),
  ('Tempat Tinggal', 12), ('Keluarga dan Anak', 13), ('Kesehatan', 14), ('Pendidikan', 15),
  ('Hiburan dan Lifestyle', 16), ('Sosial dan Ibadah', 17), ('Keuangan', 18), ('Usaha dan Karyawan', 19), ('Lainnya', 20)
) AS v(name, ord)
WHERE c."type" = 'EXPENSE' AND c."is_system" AND c."name" = v.name;
