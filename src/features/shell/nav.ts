import { ArrowLeftRight, BarChart3, Bell, CalendarDays, HandCoins, LayoutGrid, NotebookPen, PieChart, PiggyBank, Repeat, Settings, Shapes, UserRound, Wallet, type LucideIcon } from 'lucide-react-native';

export type NavItem = { href: string; label: string; icon: LucideIcon; tab?: string };

/** Menu utama. Modul yang belum dibangun sengaja belum ditampilkan agar tidak ada menu kosong. */
export const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Beranda', icon: LayoutGrid, tab: 'index' },
  { href: '/transactions', label: 'Transaksi', icon: ArrowLeftRight, tab: 'transactions' },
  { href: '/accounts', label: 'Akun & Dompet', icon: Wallet, tab: 'accounts' },
  { href: '/calendar', label: 'Kalender', icon: CalendarDays },
  { href: '/reports', label: 'Laporan', icon: BarChart3 },
  { href: '/budget', label: 'Anggaran', icon: PieChart },
  { href: '/savings', label: 'Tabungan', icon: PiggyBank },
  { href: '/debts', label: 'Utang & Piutang', icon: HandCoins },
  { href: '/recurring', label: 'Transaksi Berulang', icon: Repeat },
  { href: '/notes', label: 'Catatan', icon: NotebookPen },
  { href: '/categories', label: 'Kategori', icon: Shapes },
  { href: '/notifications', label: 'Notifikasi', icon: Bell },
  { href: '/settings', label: 'Pengaturan', icon: Settings },
  { href: '/more', label: 'Profil & Lainnya', icon: UserRound, tab: 'more' },
];
