// Logo asli bank & e-wallet (berkas dari Wikimedia Commons, lihat assets/images/banks/SUMBER.md).
// Akun bermerek menyimpan icon "brand:<kunci>"; akun lain tetap memakai ikon garis Lucide.
import type { LucideIcon } from 'lucide-react-native';
import { Image, View, type ImageSourcePropType } from 'react-native';
import { ACCOUNT_TYPE_ICON, iconByName } from '@/lib/icons';
import type { Account, AccountType } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';

/** logoDark: versi mode gelap (tulisan hitam dibuat putih), hanya untuk logo yang bertulisan hitam. */
export type Brand = { key: string; name: string; type: AccountType; color: string; logo: ImageSourcePropType; logoDark?: ImageSourcePropType };

export const BRANDS: Brand[] = [
  { key: 'bca', name: 'BCA', type: 'BANK', color: '#0060A0', logo: require('../../../assets/images/banks/bca.png'), logoDark: require('../../../assets/images/banks/bca-dark.png') },
  { key: 'mandiri', name: 'Mandiri', type: 'BANK', color: '#003070', logo: require('../../../assets/images/banks/mandiri.png'), logoDark: require('../../../assets/images/banks/mandiri-dark.png') },
  { key: 'bri', name: 'BRI', type: 'BANK', color: '#005090', logo: require('../../../assets/images/banks/bri.png'), logoDark: require('../../../assets/images/banks/bri-dark.png') },
  { key: 'bni', name: 'BNI', type: 'BANK', color: '#F05020', logo: require('../../../assets/images/banks/bni.png') },
  { key: 'bsi', name: 'BSI', type: 'BANK', color: '#00A090', logo: require('../../../assets/images/banks/bsi.png'), logoDark: require('../../../assets/images/banks/bsi-dark.png') },
  { key: 'cimb', name: 'CIMB Niaga', type: 'BANK', color: '#700000', logo: require('../../../assets/images/banks/cimb.png'), logoDark: require('../../../assets/images/banks/cimb-dark.png') },
  { key: 'permata', name: 'Permata', type: 'BANK', color: '#0060F0', logo: require('../../../assets/images/banks/permata.png'), logoDark: require('../../../assets/images/banks/permata-dark.png') },
  { key: 'btn', name: 'BTN', type: 'BANK', color: '#0060A0', logo: require('../../../assets/images/banks/btn.png'), logoDark: require('../../../assets/images/banks/btn-dark.png') },
  { key: 'jago', name: 'Bank Jago', type: 'BANK', color: '#F0A020', logo: require('../../../assets/images/banks/jago.png') },
  { key: 'seabank', name: 'SeaBank', type: 'BANK', color: '#E05000', logo: require('../../../assets/images/banks/seabank.png') },
  { key: 'blu', name: 'blu', type: 'BANK', color: '#00A0B0', logo: require('../../../assets/images/banks/blu.png'), logoDark: require('../../../assets/images/banks/blu-dark.png') },
  { key: 'allo', name: 'Allo Bank', type: 'BANK', color: '#F0B000', logo: require('../../../assets/images/banks/allo.png'), logoDark: require('../../../assets/images/banks/allo-dark.png') },
  { key: 'gopay', name: 'GoPay', type: 'EWALLET', color: '#00A0D0', logo: require('../../../assets/images/banks/gopay.png'), logoDark: require('../../../assets/images/banks/gopay-dark.png') },
  { key: 'ovo', name: 'OVO', type: 'EWALLET', color: '#402080', logo: require('../../../assets/images/banks/ovo.png'), logoDark: require('../../../assets/images/banks/ovo-dark.png') },
  { key: 'dana', name: 'DANA', type: 'EWALLET', color: '#0080E0', logo: require('../../../assets/images/banks/dana.png') },
  { key: 'shopeepay', name: 'ShopeePay', type: 'EWALLET', color: '#EE4D2D', logo: require('../../../assets/images/banks/shopeepay.png') },
  { key: 'linkaja', name: 'LinkAja', type: 'EWALLET', color: '#E02020', logo: require('../../../assets/images/banks/linkaja.png') },
];

export const brandIcon = (key: string) => `brand:${key}`;

export function brandOf(icon?: string | null): Brand | undefined {
  return icon?.startsWith('brand:') ? BRANDS.find((b) => b.key === icon.slice(6)) : undefined;
}

/** Logo PNG transparan tanpa latar, mengisi area ikon tanpa terpotong. */
export function BrandLogo({ brand, size = 20 }: { brand: Brand; size?: number }) {
  const { scheme } = useTheme();
  return (
    <View style={{ width: size * 2, height: size * 1.45, padding: size * 0.08, alignItems: 'center', justifyContent: 'center' }}>
      <Image source={scheme === 'dark' && brand.logoDark ? brand.logoDark : brand.logo} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessibilityLabel={`Logo ${brand.name}`} />
    </View>
  );
}

const BRAND_TYPES: AccountType[] = ['BANK', 'EWALLET', 'DIGITAL_WALLET'];
const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Merek akun: dari pilihan tersimpan, atau ditebak dari nama untuk akun bank/e-wallet lama (mis. "BCA", "GoPay"). */
export function brandForAccount(a: Pick<Account, 'icon' | 'type' | 'name'>): Brand | undefined {
  const chosen = brandOf(a.icon);
  if (chosen || !BRAND_TYPES.includes(a.type)) return chosen;
  const words = ` ${norm(a.name)} `;
  return BRANDS.find((b) => words.includes(` ${norm(b.name)} `) || words.includes(` ${b.key} `));
}

const logoIcons = new Map<string, LucideIcon>();

/** Ikon akun dengan bentuk yang sama seperti ikon Lucide (prop size/color), agar bisa dipakai di semua tempat yang sudah ada. */
export function accountIcon(a: Pick<Account, 'icon' | 'type' | 'name'>): LucideIcon {
  const brand = brandForAccount(a);
  if (!brand) return iconByName(a.icon || ACCOUNT_TYPE_ICON[a.type]);
  let Icon = logoIcons.get(brand.key);
  if (!Icon) {
    const Logo = ({ size = 20 }: { size?: number | string }) => <BrandLogo brand={brand} size={Number(size)} />;
    // ponytail: komponen logo menyamar sebagai LucideIcon; cukup karena pemakai hanya mengirim size/color.
    Icon = Logo as unknown as LucideIcon;
    logoIcons.set(brand.key, Icon);
  }
  return Icon;
}
