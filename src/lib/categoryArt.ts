// Karakter tiap ikon kategori: benda sehari-hari bermata, saudara Rupi (bukan hewan).
// Kunci = nama ikon yang tersimpan di database; `c` = warna kategori yang sudah dilembutkan.
import { box, coin, CORAL, disc, face, GOLD, GOLD_DEEP, GREEN, line, NAVY, PALE, RED, shape, WHITE } from './characterArt.ts';

const badge = (fill: string, mark: string) => disc(50, 50, 11, fill) + line(mark, WHITE, 3.4);
const mirror = (art: string) => art + `<g transform="matrix(-1 0 0 1 64 0)">${art}</g>`;

export const CATEGORY_ART: Record<string, (c: string) => string> = {
  // Tas kerja dengan upah di dalamnya.
  briefcase: (c) => line('M22 18V13Q22 7 28 7H36Q42 7 42 13V18', NAVY, 5) + box(5, 16, 54, 42, 10, c) + line('M6.500 26H57.500', NAVY, 2) + face(30, 38, [0.5, 0], 'laugh') + coin(53, 53, 8),
  // Laptop pekerja lepas.
  laptop: (c) => box(9, 7, 46, 38, 7, c) + face(32, 23, [0, 1.5]) + shape('M3 46H61L58 54Q57 57 53 57H11Q7 57 6 54Z', PALE) + line('M27 50.500h10', NAVY, 2.4),
  // Medali bonus.
  award: (c) => mirror(shape('M22 36L12 58L21 56L26 62L34 42Z', CORAL)) + disc(32, 26, 23, c) + `<circle cx="32" cy="26" r="18.500" fill="none" stroke="${WHITE}" stroke-width="1.800" opacity=".7"/>` + face(32, 24, [0, 0], 'laugh'),
  // Segel komisi berlabel persen.
  percent: (c) =>
    box(9, 9, 46, 46, 10, c) + box(9, 9, 46, 46, 10, c, 'transform="rotate(45 32 32)"') + `<circle cx="32" cy="32" r="22" fill="${c}"/>` + face(29, 28, [1.5, 1]) + disc(50, 50, 12, GOLD) + line('M54 45.500L46 54.500', NAVY, 2.6) + `<circle cx="46" cy="46.500" r="2.300" fill="${NAVY}"/><circle cx="54" cy="53.500" r="2.300" fill="${NAVY}"/>`,
  // Warung beratap garis.
  store: (c) => box(9, 20, 46, 39, 5, WHITE) + shape('M10 5H54L60 21a7 7 0 0 1 -14 0a7 7 0 0 1 -14 0a7 7 0 0 1 -14 0a7 7 0 0 1 -14 0Z', c) + line('M21 6L18 21M32 6V21M43 6L46 21', NAVY, 2) + face(32, 40, [0, 0], 'laugh'),
  // Tanaman yang berbuah koin.
  'trending-up': (c) => line('M32 32V14', GREEN, 4) + shape('M32 28Q20 28 17 17Q30 16 32 28Z', GREEN) + shape('M32 25Q44 25 47 14Q34 13 32 25Z', GREEN) + coin(32, 9, 7) + shape('M12 36H52L48 56Q47 60 43 60H21Q17 60 16 56Z', c) + box(8, 30, 48, 9, 4, c) + face(32, 47, [0, -2]),
  // Kado berpita.
  gift: (c) => box(8, 26, 48, 33, 6, c) + mirror(shape('M32 16Q18 17 17 9Q18 1 25 4Q31 7 32 16Z', GOLD)) + box(4, 15, 56, 13, 5, c) + box(27, 15, 10, 13, 1, GOLD) + face(32, 41, [0, -1.5], 'laugh'),
  // Koin dengan tanda tambah.
  'plus-circle': (c) => disc(29, 30, 25, c) + `<circle cx="29" cy="30" r="20.500" fill="none" stroke="${WHITE}" stroke-width="1.800" opacity=".7"/>` + face(29, 27, [1.500, 1]) + badge(GREEN, 'M50 44.500v11M44.500 50h11'),
  // Keranjang belanja dapur.
  'shopping-basket': (c) => box(13, 4, 11, 26, 4, GREEN) + disc(32, 18, 9, RED) + line('M32 9q1 -4 5 -4', GREEN, 3) + box(40, 8, 12, 24, 5, GOLD, 'transform="rotate(12 46 20)"') + box(3, 24, 58, 9, 4, c) + shape('M7 33H57L53 54Q52 59 47 59H17Q12 59 11 54Z', c) + face(32, 42, [0, -2]),
  // Mangkuk mi dan sumpit.
  utensils: (c) => line('M37 24L49 3M44 25L59 7', NAVY, 5) + line('M37 24L49 3M44 25L59 7', GOLD_DEEP, 2.4) + shape('M9 32Q10 16 32 16T55 32Z', GOLD) + line('M18 29Q19 21 26 21M28 29Q29 22 36 22', GOLD_DEEP, 2.4) + shape('M4 30H60Q60 59 40 59H24Q4 59 4 30Z', c) + face(32, 41, [0, -1.500], 'laugh'),
  // Mobil dari depan.
  car: (c) => box(9, 46, 12, 13, 4, '#33415C') + box(43, 46, 12, 13, 4, '#33415C') + shape('M12 28L18 11Q20 6 25 6H39Q44 6 46 11L52 28Z', PALE) + box(4, 24, 56, 28, 10, c) + face(32, 35, [0, 0]) + disc(12, 38, 3.500, GOLD) + disc(52, 38, 3.500, GOLD),
  // Struk tagihan dengan petir listrik.
  receipt: (c) => shape('M10 5H50V58l-6.700 -4 -6.700 4 -6.600 -4 -6.700 4 -6.600 -4 -6.700 4z', c) + line('M18 13.500h24', WHITE, 3.400) + face(30, 27, [1.500, 1]) + disc(50, 48, 11.500, GOLD) + shape('M51.500 40L45 49.500H49.500L48.500 56L55 46.500H50.500Z', WHITE),
  // Rumah beratap warna kategori.
  home: (c) => box(43, 6, 9, 18, 2, CORAL) + box(10, 25, 44, 34, 6, PALE) + shape('M29 5Q32 2 35 5L61 27Q63 32 58 32H6Q1 32 3 27Z', c) + face(32, 43, [0, 0]),
  // Kantor berjendela.
  'building-2': (c) => box(10, 4, 44, 56, 6, c) + [16.500, 28, 39.500].map((x) => box(x, 9.500, 8, 8, 2, GOLD)).join('') + face(32, 29) + shape('M24 60V52Q24 47 29 47H35Q40 47 40 52V60Z', PALE),
  // Botol susu.
  baby: (c) => shape('M25 13Q25 2 32 2T39 13Z', GOLD) + box(18, 11, 28, 10, 4, CORAL) + box(12, 20, 40, 40, 13, c) + line('M45 27h5M47 33h3', WHITE, 2.600) + face(31, 38, [0, 0], 'laugh'),
  // Jantung sehat dengan tanda medis.
  'heart-pulse': (c) => shape('M32 58C10 43 3 32 3 21A15 15 0 0 1 32 14A15 15 0 0 1 61 21C61 32 54 43 32 58Z', c) + face(32, 25, [0, 0]) + disc(51, 49, 11, WHITE) + line('M51 43.500v11M45.500 49h11', RED, 4),
  // Koin memakai toga.
  'graduation-cap': (c) => disc(32, 39, 21, GOLD) + face(32, 41, [0, 0]) + shape('M32 3L62 17L32 31L2 17Z', c) + line('M55 20V35', NAVY, 2.600) + disc(55, 37, 3.800, CORAL),
  // Popcorn akhir pekan.
  sparkles: (c) => disc(16, 20, 8, '#FFF0C9') + disc(48, 20, 8, '#FFF0C9') + disc(26, 12, 8.500, '#FFF0C9') + disc(39, 12, 8.500, '#FFE3A1') + disc(32, 21, 8, '#FFE3A1') + shape('M7 25H57L51 56Q50 60 46 60H18Q14 60 13 56Z', c) + line('M15 27L20 58M49 27L44 58', WHITE, 4) + face(32, 39, [0, 0], 'laugh'),
  // Kotak sedekah berisi hati.
  'hand-heart': (c) => shape('M32 25C21 18 18 13 18 9A7.500 7.500 0 0 1 32 7A7.500 7.500 0 0 1 46 9C46 13 43 18 32 25Z', CORAL) + box(7, 26, 50, 33, 8, c) + box(4, 21, 56, 10, 4, c) + line('M23 26h18', NAVY, 4) + face(32, 43, [0, 0], 'happy'),
  // Gedung bank berpilar.
  landmark: (c) => box(9, 22, 46, 32, 2, PALE) + box(10, 24, 7, 28, 2, WHITE) + box(47, 24, 7, 28, 2, WHITE) + shape('M30 4Q32 3 34 4L59 17Q61 19 61 21V25H3V21Q3 19 5 17Z', c) + coin(32, 15, 5.500) + box(3, 51, 58, 9, 3, c) + face(32, 35, [0, 0]),
  // Kardus serbaguna.
  'more-horizontal': (c) => box(17, 6, 12, 24, 3, GREEN, 'transform="rotate(-8 23 18)"') + coin(39, 15, 8) + mirror(shape('M9 28L2 19L19 14L32 26Z', c)) + box(7, 26, 50, 33, 5, c) + face(32, 40, [0, -1.500]),
  // Tas belanja.
  'shopping-bag': (c) => shape('M11 18H53L58 54Q58 60 52 60H12Q6 60 6 54Z', c) + line('M22 25V14A10 10 0 0 1 42 14V25', NAVY, 4.500) + face(32, 38, [0, 0], 'laugh'),
  // Petir listrik.
  zap: (c) => shape('M41 2L6 37H24L20 62L58 25H38Z', c) + face(31, 29, [1, 0]),
  // Router berantena.
  wifi: (c) => line('M13 34V14M51 34V14', NAVY, 5) + line('M21 17a16 16 0 0 1 22 0M26.500 23.500a8 8 0 0 1 11 0', c, 4) + box(4, 30, 56, 29, 10, c) + face(32, 41, [0, -1.500]),
  // Mangkuk makan peliharaan dengan tulang.
  'paw-print': (c) => `<g transform="translate(9 6) rotate(-20 32 13) scale(.72)">${disc(20, 9, 5, WHITE)}${disc(20, 17, 5, WHITE)}${disc(48, 9, 5, WHITE)}${disc(48, 17, 5, WHITE)}<path d="M20 9H48V17H20Z" fill="${WHITE}"/>${line('M24 8.500H44M24 17.500H44')}</g>` + shape('M10 34Q14 21 32 21T54 34Z', '#C58A5A') + shape('M11 31H53L61 53Q62 59 56 59H8Q2 59 3 53Z', c) + face(32, 42, [0, -1.500]),
  // Label harga.
  tag: (c) => shape('M59 11V32a6 6 0 0 1 -2 4L36 57a6 6 0 0 1 -8.500 0L8 37.500a6 6 0 0 1 0 -8.500L29 8a6 6 0 0 1 4 -2H54a5 5 0 0 1 5 5z', c) + disc(50, 15, 4, WHITE) + face(31, 31, [1.500, -1.500]),
  // Dompet, adik Rupi.
  wallet: (c) => box(16, 5, 15, 26, 3, GREEN, 'transform="rotate(-7 23 18)"') + box(32, 6, 15, 26, 3, CORAL, 'transform="rotate(8 40 19)"') + box(4, 20, 52, 39, 11, c) + face(25, 36, [0.5, 0], 'laugh') + shape('M62 32v14H50a7 7 0 0 1 0 -14z', c) + `<circle cx="51" cy="39" r="3.200" fill="${GOLD}"/>`,
  // Uang kertas.
  banknote: (c) => box(3, 12, 58, 40, 7, c) + `<rect x="8" y="17" width="48" height="30" rx="4" fill="none" stroke="${WHITE}" stroke-width="1.800" opacity=".7"/>` + face(30, 29, [0.5, 0]) + coin(53, 51, 8.500),
  // Ponsel.
  smartphone: (c) => box(11, 3, 42, 58, 10, c) + `<rect x="16" y="10" width="32" height="42" rx="4" fill="${WHITE}"/>` + face(32, 27, [0, 0], 'laugh') + line('M28 56.500h8', NAVY, 2.600),
  // Kartu kredit.
  'credit-card': (c) => box(3, 10, 58, 44, 9, c) + `<path d="M4.300 17.500H59.700v7.500H4.300z" fill="${NAVY}"/>` + face(25, 35.500, [1.500, 0]) + box(43, 38, 12, 9, 2.500, GOLD),
  // Celengan kaleng.
  'piggy-bank': (c) => coin(32, 9, 7) + box(9, 17, 46, 43, 12, c) + box(6, 13, 52, 12, 5, c) + line('M23 19h18', NAVY, 4) + face(32, 38, [0, -2]),
  // Pesawat liburan.
  plane: (c) => shape('M45 27L51 8Q52 5 55 5H59Q62 5 61 9L58 34Z', c) + shape('M2 36Q4 21 24 21H52Q61 24 59 34Q56 46 42 46H16Q2 46 2 36Z', c) + face(20, 32, [-1.500, 0]) + shape('M34 36H49L43 57Q42 60 39 60H35Q32 60 33 57Z', PALE) + line('M36 28h1M43 28h1M50 28h1', WHITE, 4),
  // Perisai dana darurat.
  'shield-check': (c) => shape('M30 4Q32 3 34 4L56 11V30C56 45 46 55 32 61C18 55 8 45 8 30V11Z', c) + face(31, 27, [0.5, 0]) + badge(GREEN, 'M44.500 50.500l4 4 7 -8'),
  // Perisai yang khawatir: jatah hari ini terlewati.
  over: (c) => shape('M30 4Q32 3 34 4L56 11V30C56 45 46 55 32 61C18 55 8 45 8 30V11Z', c) + face(31, 27, [0, 1.500], 'worried') + badge(GOLD_DEEP, 'M50 44v7M50 56v.2'),
  // Koin yang berpindah.
  transfer: (c) => disc(32, 32, 19, GOLD) + face(32, 30, [2, 0]) + line('M7 27A26 26 0 0 1 49 12M49 3.500V13H39.500', NAVY, 8) + line('M57 37A26 26 0 0 1 15 52M15 60.500V51H24.500', NAVY, 8) + line('M7 27A26 26 0 0 1 49 12M49 3.500V13H39.500', c, 3.800) + line('M57 37A26 26 0 0 1 15 52M15 60.500V51H24.500', c, 3.800),
  // Kalkulator untuk mencocokkan saldo.
  adjustment: (c) => box(9, 3, 46, 58, 9, c) + box(14, 8, 36, 28, 5, WHITE) + face(32, 19, [0, 1.500]) + [[19, GOLD], [32, GOLD], [45, CORAL]].map(([x, f]) => disc(x as number, 43, 3.600, f as string) + disc(x as number, 53, 3.600, f as string)).join(''),
};

/** Warna kategori dilembutkan 30% ke putih supaya garis navy dan mulutnya tetap terbaca. */
export function soften(hex: string) {
  if (!/^#[0-9a-f]{6}/i.test(hex)) return WHITE;
  const n = parseInt(hex.slice(1, 7), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * 0.3).toString(16).padStart(2, '0')).join('');
}

export const categoryXml = (name: string, color: string) => `<svg viewBox="-1 -1 66 66">${CATEGORY_ART[name]!(soften(color))}</svg>`;
