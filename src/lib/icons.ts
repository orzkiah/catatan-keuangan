import type { LucideIcon } from 'lucide-react-native';
import { createElement } from 'react';
import { parse, SvgAst, type JsxAST } from 'react-native-svg';
import { CATEGORY_ART, categoryXml } from './categoryArt';
import type { AccountType } from './types';

// Satu gambar dipakai banyak baris (daftar transaksi), jadi hasil urainya disimpan.
const drawn = new Map<string, JsxAST | null>();

function character(name: string): LucideIcon {
  const Character = ({ size = 24, color = '' }: { size?: number | string; color?: string }) => {
    const key = name + color;
    if (!drawn.has(key)) drawn.set(key, parse(categoryXml(name, color)));
    // Ukuran dari pemakai dihitung untuk ikon garis; karakter butuh lebih besar agar wajahnya terbaca.
    const px = Number(size) * 1.7;
    return createElement(SvgAst, { ast: drawn.get(key)!, override: { width: px, height: px } });
  };
  // ponytail: menyamar sebagai LucideIcon seperti logo bank; pemakai hanya mengirim size/color.
  return Character as unknown as LucideIcon;
}

const { transfer, adjustment, over, ...choices } = Object.fromEntries(Object.keys(CATEGORY_ART).map((k) => [k, character(k)]));

/** Karakter yang bisa dipilih pengguna untuk kategori/akun/target. Kunci = nama ikon yang disimpan di DB. */
export const ICONS: Record<string, LucideIcon> = choices;

export function iconByName(name?: string | null): LucideIcon {
  return (name && ICONS[name]) || ICONS.tag!;
}

export const ACCOUNT_TYPE_ICON: Record<AccountType, string> = {
  CASH: 'banknote',
  BANK: 'building-2',
  EWALLET: 'smartphone',
  DIGITAL_WALLET: 'wallet',
  SAVINGS: 'piggy-bank',
  CREDIT_CARD: 'credit-card',
};

export const OVER_ICON = over!;
export const TRANSFER_ICON = transfer!;
export const ADJUSTMENT_ICON = adjustment!;

/** Palet warna yang bisa dipilih untuk kategori & akun */
export const SWATCHES = [
  '#2D4BFF', '#0F7BD8', '#0E9F8E', '#139A4B', '#7A9A01', '#C96A00',
  '#E8590C', '#D92D3A', '#D63A8A', '#7339D6', '#7A5AF8', '#5E6680',
];
