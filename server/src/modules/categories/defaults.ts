// Kategori bawaan sesuai spesifikasi. Dibuat untuk setiap pengguna baru saat mendaftar.
// Nama ikon memakai nama ikon Lucide (dipetakan ke komponen di aplikasi).

type DefaultCategory = { name: string; icon: string; color: string; subcategories?: string[] };

export const DEFAULT_INCOME_CATEGORIES: DefaultCategory[] = [
  { name: 'Gaji', icon: 'briefcase', color: '#139A4B' },
  { name: 'Freelance', icon: 'laptop', color: '#0E9F8E' },
  { name: 'Bonus', icon: 'award', color: '#2D4BFF' },
  { name: 'Komisi', icon: 'percent', color: '#7339D6' },
  { name: 'Bisnis', icon: 'store', color: '#C96A00' },
  { name: 'Investasi', icon: 'trending-up', color: '#0F7BD8' },
  { name: 'Hadiah', icon: 'gift', color: '#D63A8A' },
  { name: 'Pendapatan lainnya', icon: 'plus-circle', color: '#5E6680' },
];

export const DEFAULT_EXPENSE_CATEGORIES: DefaultCategory[] = [
  { name: 'Kebutuhan Pokok', icon: 'shopping-basket', color: '#0E9F8E', subcategories: ['Belanja bulanan', 'Sembako', 'Air minum', 'Kebutuhan rumah'] },
  {
    name: 'Transportasi',
    icon: 'car',
    color: '#0F7BD8',
    subcategories: ['Bensin', 'Transportasi umum', 'Ojek online', 'Parkir', 'Tol', 'Servis kendaraan'],
  },
  { name: 'Makanan dan Minuman', icon: 'utensils', color: '#E8590C', subcategories: ['Makan sehari-hari', 'Kopi', 'Restoran', 'Delivery makanan'] },
  {
    name: 'Tagihan dan Utilitas',
    icon: 'receipt',
    color: '#C96A00',
    subcategories: ['Listrik', 'Air', 'Internet', 'Pulsa', 'Paket data', 'BPJS', 'Cicilan'],
  },
  { name: 'Tempat Tinggal', icon: 'home', color: '#7A5AF8', subcategories: ['Sewa atau kontrakan', 'Kebutuhan rumah', 'Perawatan rumah'] },
  { name: 'Kesehatan', icon: 'heart-pulse', color: '#D92D3A', subcategories: ['Obat-obatan', 'Dokter', 'Rumah sakit', 'Vitamin'] },
  { name: 'Pendidikan', icon: 'graduation-cap', color: '#2D4BFF', subcategories: ['Kursus', 'Buku', 'Pelatihan'] },
  {
    name: 'Hiburan dan Lifestyle',
    icon: 'sparkles',
    color: '#D63A8A',
    subcategories: ['Nongkrong', 'Traveling', 'Streaming', 'Belanja pribadi', 'Hobi'],
  },
  { name: 'Keuangan', icon: 'landmark', color: '#7339D6', subcategories: ['Tabungan', 'Dana darurat', 'Investasi', 'Pembayaran utang'] },
  { name: 'Lainnya', icon: 'more-horizontal', color: '#5E6680', subcategories: ['Donasi', 'Hadiah', 'Pengeluaran tidak terduga'] },
];
