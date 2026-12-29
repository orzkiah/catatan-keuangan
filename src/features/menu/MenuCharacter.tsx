// Karakter tiap menu: benda keuangan bermata (saudara Rupi, bukan hewan) yang menggambarkan guna menunya.
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

const NAVY = '#002E70';
const BLUE = '#2F72EE';
const LIGHT = '#8DB5FF';
const PALE = '#D6E4FF';
const GOLD = '#FFBD59';
const GOLD_DEEP = '#E0912A';
const CORAL = '#FF8F7A';
const RED = '#E4573D';
const GREEN = '#35B37E';
const PURPLE = '#8F7BEA';
const WHITE = '#FFFFFF';

const line = (d: string, color = NAVY, w = 2.6) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="${NAVY}" stroke-width="2.6" stroke-linejoin="round"/>`;
const box = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${NAVY}" stroke-width="2.6" ${extra}/>`;
const disc = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${NAVY}" stroke-width="2.6"/>`;
const coin = (x: number, y: number, r = 7) => disc(x, y, r, GOLD) + line(`M${x} ${y - r * 0.4}v${r * 0.8}`, GOLD_DEEP, 2.4);

/** Mata dan mulut; `look` = arah lirikan. */
function face(x: number, y: number, look: [number, number] = [0, 0], mood: 'smile' | 'laugh' | 'happy' = 'smile') {
  const eye = (cx: number) =>
    mood === 'happy'
      ? line(`M${cx - 4.5} ${y + 1.5}q4.500 -7 9 0`)
      : `<ellipse cx="${cx}" cy="${y}" rx="5.400" ry="6.200" fill="${WHITE}" stroke="${NAVY}" stroke-width="1.200"/><ellipse cx="${cx + look[0]}" cy="${y + look[1]}" rx="3.200" ry="3.900" fill="#0B1B3F"/><circle cx="${cx + look[0] + 1.1}" cy="${y + look[1] - 1.5}" r="1.200" fill="${WHITE}"/>`;
  const mouth = mood === 'smile' ? line(`M${x - 3.5} ${y + 9.500}q3.500 3 7 0`, NAVY, 2.2) : `<path d="M${x - 4.500} ${y + 8.500}h9.600q.4 6.500 -5 6.500t-4.600 -6.500z" fill="#7A1F30"/>`;
  return eye(x - 7) + eye(x + 7) + mouth;
}

const ART = {
  // Kue anggaran: satu potong sudah punya jatah.
  budget: disc(30, 35, 23, LIGHT) + shape('M30 35V12A23 23 0 0 0 7 35Z', BLUE) + shape('M36 28V5A23 23 0 0 1 59 28Z', GOLD) + face(30, 40, [1.5, -2]),
  // Toples tabungan: koin masuk dari atas.
  savings:
    box(11, 20, 42, 39, 12, PALE) + `<path d="M12.300 42Q22 37 32 42T51.700 42V47Q51.700 57.700 41 57.700H23Q12.300 57.700 12.300 47Z" fill="${GOLD}"/>` + box(15, 15, 34, 8, 4, BLUE) + line('M27 19h10', WHITE, 2.4) + coin(32, 7, 5.8) + face(32, 35, [0, -2]),
  // Struk tagihan yang datang lagi tiap bulan.
  recurring:
    shape('M12 6H48V54l-6 -4 -6 4 -6 -4 -6 4 -6 -4 -6 4z', WHITE) + line('M20 14h20', LIGHT, 3) + face(30, 26, [1.5, 1.5]) + disc(49, 47, 11.5, CORAL) + line('M43.800 45.500a5.600 5.600 0 0 1 10 -1.200M54.200 48.500a5.600 5.600 0 0 1 -10 1.200M54.200 40.600v3.900h-3.900M43.800 53.400v-3.900h3.900', WHITE, 2.2),
  // Lembar laporan berambut grafik batang.
  reports: box(11, 19, 11, 26, 3, CORAL) + box(26.5, 11, 11, 34, 3, GOLD) + box(42, 4, 11, 40, 3, GREEN) + box(7, 29, 50, 30, 9, BLUE) + face(32, 41, [1.500, -2]),
  // Empat kotak menu; dua yang atas mengintip.
  more: [
    [6, 6, BLUE],
    [34, 6, GOLD],
    [6, 34, CORAL],
    [34, 34, GREEN],
  ]
    .map(([x, y, c]) => box(x as number, y as number, 24, 24, 8, c as string))
    .join('') + [18, 46].map((x) => `<ellipse cx="${x}" cy="18" rx="6.500" ry="7.300" fill="${WHITE}"/><ellipse cx="${x + 1}" cy="20" rx="3.800" ry="4.500" fill="#0B1B3F"/><circle cx="${x + 2.300}" cy="18.200" r="1.400" fill="${WHITE}"/>`).join('') + line('M14 45q4 4 8 0M42 45q4 4 8 0', NAVY, 2.4),
  // Kalender dengan satu tanggal dilingkari.
  calendar: box(7, 11, 50, 47, 10, WHITE) + shape('M7 25V21Q7 11 17 11H47Q57 11 57 21V25Z', CORAL) + line('M20 6v9M44 6v9', NAVY, 4) + face(29, 37, [2, 1.5]) + disc(48, 49, 4.200, GOLD),
  // Buku catatan memegang pensil.
  notes: box(9, 7, 41, 51, 8, PURPLE) + `<path d="M19 8.300h23q6.700 0 6.700 6.700v35q0 6.700 -6.700 6.700H19z" fill="${WHITE}"/>` + line('M5.500 18h7M5.500 32h7M5.500 46h7', NAVY, 3) + line('M26 17h16', LIGHT, 3) + face(34, 31, [1.5, 2]) + shape('M55 22l6 3 -11 24 -6.500 5 .5 -8z', GOLD) + line('M52.500 27.500l6 3', NAVY, 2),
  // Amplop THR: uang menyembul, bulan sabit Lebaran.
  holiday: box(17, 6, 30, 30, 4, CORAL) + `<circle cx="32" cy="15" r="5" fill="${RED}" opacity=".75"/>` + box(6, 23, 52, 35, 8, GREEN) + shape('M7.500 27Q9 23 14 23H50Q55 23 56.500 27Q32 41 7.500 27Z', '#5CCB9B') + face(32, 41, [0, -1.5], 'laugh') + shape('M56 4a9 9 0 1 0 6 13a7.500 7.500 0 0 1 -6 -13z', GOLD),
  // Kartu paylater dengan jam jatuh tempo.
  debts: `<g transform="rotate(-6 30 34)">${box(5, 15, 50, 37, 8, PURPLE)}<path d="M6.300 21h47.400v6H6.300z" fill="${NAVY}"/>${face(26, 36, [2, 1.500])}</g>` + disc(49, 47, 11.500, GOLD) + line('M49 40.500V47l4.500 3', NAVY, 2.6),
  // Rupi, si dompet.
  accounts: box(17, 5, 15, 26, 3, GREEN, 'transform="rotate(-7 24 18)"') + box(32, 6, 15, 26, 3, CORAL, 'transform="rotate(8 40 19)"') + box(6, 20, 50, 38, 11, BLUE) + `<rect x="10" y="24" width="42" height="30" rx="8" fill="none" stroke="${PALE}" stroke-width="1.400" stroke-dasharray="3 2.600" opacity=".8"/>` + face(26, 36, [0.5, 0], 'laugh') + shape('M61 32v14H50a7 7 0 0 1 0 -14z', '#1558CC') + `<circle cx="51" cy="39" r="3.200" fill="${GOLD}"/>`,
  // Label harga: tiap transaksi diberi golongan.
  categories: shape('M58 12V32a6 6 0 0 1 -2 4L36 56a6 6 0 0 1 -8.500 0L9 37.500a6 6 0 0 1 0 -8.500L29 9a6 6 0 0 1 4 -2H53a5 5 0 0 1 5 5z', GREEN) + disc(49, 16, 4, WHITE) + face(31, 31, [1.5, -1.5]),
  // Lonceng dengan kabar baru.
  notifications: disc(32, 53, 6, GOLD_DEEP) + line('M32 5v5', NAVY, 4) + shape('M32 9C19 9 13 18 13 29V40L7 48Q6 51 9 51H55Q58 51 57 48L51 40V29C51 18 45 9 32 9Z', GOLD) + face(32, 30, [1.500, -1.500], 'laugh') + disc(51, 14, 7, RED),
  // Roda gigi.
  settings: Array.from({ length: 8 }, (_, i) => box(26, 3, 12, 14, 4, LIGHT, `transform="rotate(${i * 45} 32 32)"`)).join('') + disc(32, 32, 21, LIGHT) + face(32, 30, [0, 0], 'happy'),
};

export type MenuCharacterName = keyof typeof ART;

const XML = Object.fromEntries(Object.entries(ART).map(([k, art]) => [k, `<svg viewBox="0 0 64 64">${art}</svg>`])) as Record<MenuCharacterName, string>;

/** Petak berwarna tema berisi karakter. Hiasan saja: nama menu dibacakan oleh tombolnya. */
export function MenuCharacter({ name, size = 48 }: { name: MenuCharacterName; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size / 3, backgroundColor: colors.primarySoft }]} importantForAccessibility="no-hide-descendants" aria-hidden>
      <SvgXml xml={XML[name]} width={size * 0.8} height={size * 0.8} />
    </View>
  );
}

const styles = StyleSheet.create({ tile: { alignItems: 'center', justifyContent: 'center' } });
