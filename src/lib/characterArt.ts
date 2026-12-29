// Goresan dasar semua karakter Rupialog (menu dan kategori): garis tepi navy, warna datar, mata besar.
export const NAVY = '#002E70';
export const BLUE = '#2F72EE';
export const LIGHT = '#8DB5FF';
export const PALE = '#D6E4FF';
export const GOLD = '#FFBD59';
export const GOLD_DEEP = '#E0912A';
export const CORAL = '#FF8F7A';
export const RED = '#E4573D';
export const GREEN = '#35B37E';
export const PURPLE = '#8F7BEA';
export const WHITE = '#FFFFFF';

export const line = (d: string, color = NAVY, w = 2.6) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="${NAVY}" stroke-width="2.6" stroke-linejoin="round"/>`;
export const box = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${NAVY}" stroke-width="2.6" ${extra}/>`;
export const disc = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${NAVY}" stroke-width="2.6"/>`;
export const coin = (x: number, y: number, r = 7) => disc(x, y, r, GOLD) + line(`M${x} ${y - r * 0.4}v${r * 0.8}`, GOLD_DEEP, 2.4);

/** Mata dan mulut; `look` = arah lirikan. */
export function face(x: number, y: number, look: [number, number] = [0, 0], mood: 'smile' | 'laugh' | 'happy' | 'worried' = 'smile') {
  const eye = (cx: number) =>
    mood === 'happy'
      ? line(`M${cx - 4.5} ${y + 1.5}q4.500 -7 9 0`)
      : `<ellipse cx="${cx}" cy="${y}" rx="5.400" ry="6.200" fill="${WHITE}" stroke="${NAVY}" stroke-width="1.200"/><ellipse cx="${cx + look[0]}" cy="${y + look[1]}" rx="3.200" ry="3.900" fill="#0B1B3F"/><circle cx="${cx + look[0] + 1.1}" cy="${y + look[1] - 1.5}" r="1.200" fill="${WHITE}"/>`;
  const mouth = mood === 'smile' || mood === 'worried' ? line(`M${x - 3.5} ${y + (mood === 'smile' ? 9.5 : 12)}q3.500 ${mood === 'smile' ? 3 : -3} 7 0`, NAVY, 2.2) : `<path d="M${x - 4.500} ${y + 8.500}h9.600q.4 6.500 -5 6.500t-4.600 -6.500z" fill="#7A1F30"/>`;
  return eye(x - 7) + eye(x + 7) + mouth;
}
