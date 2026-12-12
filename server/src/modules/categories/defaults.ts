// Kategori bawaan sesuai spesifikasi. Dibuat untuk setiap pengguna baru saat mendaftar;
// pengguna lama mendapat tambahan lewat migrasi 20261212090000_more_categories.
// Nama ikon memakai nama ikon Lucide (dipetakan ke komponen di aplikasi).

type DefaultCategory = { name: string; icon: string; color: string; subcategories?: string[] };

export const DEFAULT_INCOME_CATEGORIES: DefaultCategory[] = [
  { name: 'Gaji', icon: 'briefcase', color: '#139A4B', subcategories: ['Gaji bulanan', 'Lembur', 'THR', 'Tunjangan'] },
  { name: 'Freelance', icon: 'laptop', color: '#0E9F8E', subcategories: ['Proyek', 'Jasa', 'Honor'] },
  { name: 'Bonus', icon: 'award', color: '#2D4BFF', subcategories: ['Bonus kinerja', 'Insentif'] },
  { name: 'Komisi', icon: 'percent', color: '#7339D6', subcategories: ['Komisi penjualan', 'Affiliate'] },
  { name: 'Bisnis', icon: 'store', color: '#C96A00', subcategories: ['Penjualan produk', 'Pendapatan jasa', 'Sewa properti'] },
  { name: 'Investasi', icon: 'trending-up', color: '#0F7BD8', subcategories: ['Dividen', 'Bunga tabungan / deposito', 'Keuntungan investasi'] },
  { name: 'Hadiah', icon: 'gift', color: '#D63A8A', subcategories: ['Angpao', 'Kiriman keluarga', 'Hadiah'] },
  { name: 'Pendapatan lainnya', icon: 'plus-circle', color: '#5E6680', subcategories: ['Cashback / refund', 'Jual barang bekas', 'Lainnya'] },
];

export const DEFAULT_EXPENSE_CATEGORIES: DefaultCategory[] = [
  {
    name: 'Kebutuhan Pokok',
    icon: 'shopping-basket',
    color: '#0E9F8E',
    subcategories: ['Belanja bulanan', 'Sembako', 'Air minum', 'Kebutuhan rumah', 'Gas LPG', 'Laundry', 'Perlengkapan mandi'],
  },
  {
    name: 'Makanan dan Minuman',
    icon: 'utensils',
    color: '#E8590C',
    subcategories: ['Makan sehari-hari', 'Kopi', 'Restoran', 'Delivery makanan', 'Jajan / camilan'],
  },
  {
    name: 'Transportasi',
    icon: 'car',
    color: '#0F7BD8',
    subcategories: ['Bensin', 'Transportasi umum', 'Ojek online', 'Parkir', 'Tol', 'Servis kendaraan', 'Cuci kendaraan', 'Pajak kendaraan', 'Tiket perjalanan'],
  },
  {
    name: 'Tagihan dan Utilitas',
    icon: 'receipt',
    color: '#C96A00',
    subcategories: ['Listrik', 'Air PDAM', 'Internet / WiFi', 'Pulsa', 'Paket data', 'TV kabel', 'BPJS', 'Iuran lingkungan', 'Cicilan'],
  },
  {
    name: 'Tempat Tinggal',
    icon: 'home',
    color: '#7A5AF8',
    subcategories: ['Sewa atau kontrakan', 'Cicilan KPR', 'Kebutuhan rumah', 'Perawatan rumah', 'Perabot dan elektronik', 'Pajak PBB'],
  },
  {
    name: 'Usaha dan Karyawan',
    icon: 'building-2',
    color: '#5B6B8C',
    subcategories: ['Gaji karyawan', 'Bahan baku / stok', 'Sewa tempat usaha', 'Operasional usaha', 'Iklan dan promosi', 'Ongkos kirim'],
  },
  {
    name: 'Keluarga dan Anak',
    icon: 'baby',
    color: '#E0679A',
    subcategories: ['Kebutuhan anak', 'Uang jajan anak', 'Kiriman orang tua', 'Asisten rumah tangga', 'Hewan peliharaan'],
  },
  {
    name: 'Kesehatan',
    icon: 'heart-pulse',
    color: '#D92D3A',
    subcategories: ['Obat-obatan', 'Dokter', 'Rumah sakit', 'Vitamin', 'Asuransi kesehatan', 'Perawatan gigi'],
  },
  {
    name: 'Pendidikan',
    icon: 'graduation-cap',
    color: '#2D4BFF',
    subcategories: ['SPP sekolah', 'Uang kuliah', 'Kursus', 'Buku', 'Pelatihan', 'Perlengkapan sekolah'],
  },
  {
    name: 'Hiburan dan Lifestyle',
    icon: 'sparkles',
    color: '#D63A8A',
    subcategories: ['Nongkrong', 'Traveling', 'Streaming', 'Belanja pribadi', 'Pakaian', 'Perawatan diri', 'Olahraga / gym', 'Hobi'],
  },
  {
    name: 'Sosial dan Ibadah',
    icon: 'hand-heart',
    color: '#139A4B',
    subcategories: ['Zakat', 'Infak / sedekah', 'Kondangan', 'Arisan', 'Sumbangan'],
  },
  {
    name: 'Keuangan',
    icon: 'landmark',
    color: '#7339D6',
    subcategories: ['Tabungan', 'Dana darurat', 'Investasi', 'Pembayaran utang', 'Asuransi', 'Pajak', 'Biaya admin bank'],
  },
  { name: 'Lainnya', icon: 'more-horizontal', color: '#5E6680', subcategories: ['Donasi', 'Hadiah', 'Pengeluaran tidak terduga'] },
];

/** Subkategori lama yang diganti namanya (kategori, nama lama, nama baru). */
export const RENAMED_SUBCATEGORIES: [string, string, string][] = [
  ['Tagihan dan Utilitas', 'Internet', 'Internet / WiFi'],
  ['Tagihan dan Utilitas', 'Air', 'Air PDAM'],
];
