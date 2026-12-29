// Ikon bawaan tanpa karakter akan diam-diam jatuh ke label harga; uji ini mencegahnya.
import { expect, it } from 'vitest';
import { CATEGORY_ART, categoryXml } from '../../src/lib/categoryArt.ts';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '../src/modules/categories/defaults.ts';

it('tiap kategori bawaan punya karakter sendiri', () => {
  const icons = [...DEFAULT_INCOME_CATEGORIES, ...DEFAULT_EXPENSE_CATEGORIES].map((c) => c.icon);
  expect(icons.filter((i) => !CATEGORY_ART[i])).toEqual([]);
  expect(new Set(icons).size).toBe(icons.length);
});

it('gambar semua karakter lengkap, juga untuk warna yang bukan #rrggbb', () => {
  for (const name of Object.keys(CATEGORY_ART)) for (const color of ['#0F7BD8', '#fff', '']) expect(categoryXml(name, color)).not.toMatch(/NaN|undefined/);
});
