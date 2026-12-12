import {
  ArrowLeftRight,
  Award,
  Baby,
  HandHeart,
  Banknote,
  Briefcase,
  Building2,
  Car,
  CreditCard,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  MoreHorizontal,
  PawPrint,
  Percent,
  PiggyBank,
  Plane,
  ShieldCheck,
  PlusCircle,
  Receipt,
  Scale,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import type { AccountType } from './types';

/** Ikon yang bisa dipilih pengguna untuk kategori/akun. Nama = nama ikon Lucide (disimpan di DB). */
export const ICONS: Record<string, LucideIcon> = {
  briefcase: Briefcase,
  laptop: Laptop,
  award: Award,
  percent: Percent,
  store: Store,
  'trending-up': TrendingUp,
  gift: Gift,
  'plus-circle': PlusCircle,
  'shopping-basket': ShoppingBasket,
  car: Car,
  utensils: Utensils,
  receipt: Receipt,
  home: Home,
  'heart-pulse': HeartPulse,
  'graduation-cap': GraduationCap,
  sparkles: Sparkles,
  landmark: Landmark,
  'more-horizontal': MoreHorizontal,
  'shopping-bag': ShoppingBag,
  zap: Zap,
  wifi: Wifi,
  'paw-print': PawPrint,
  tag: Tag,
  wallet: Wallet,
  banknote: Banknote,
  'building-2': Building2,
  smartphone: Smartphone,
  'credit-card': CreditCard,
  'piggy-bank': PiggyBank,
  plane: Plane,
  'shield-check': ShieldCheck,
  baby: Baby,
  'hand-heart': HandHeart,
};

export function iconByName(name?: string | null): LucideIcon {
  return (name && ICONS[name]) || Tag;
}

export const ACCOUNT_TYPE_ICON: Record<AccountType, string> = {
  CASH: 'banknote',
  BANK: 'building-2',
  EWALLET: 'smartphone',
  DIGITAL_WALLET: 'wallet',
  SAVINGS: 'piggy-bank',
  CREDIT_CARD: 'credit-card',
};

export const TRANSFER_ICON = ArrowLeftRight;
export const ADJUSTMENT_ICON = Scale;

/** Palet warna yang bisa dipilih untuk kategori & akun */
export const SWATCHES = [
  '#2D4BFF', '#0F7BD8', '#0E9F8E', '#139A4B', '#7A9A01', '#C96A00',
  '#E8590C', '#D92D3A', '#D63A8A', '#7339D6', '#7A5AF8', '#5E6680',
];
