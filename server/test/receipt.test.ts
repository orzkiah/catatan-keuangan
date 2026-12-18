import { describe, expect, it } from 'vitest';
import { parseMoney, parseReceipt } from '../../shared/receipt.ts';

describe('Baca struk (OCR)', () => {
  it('format nominal Indonesia', () => {
    expect(parseMoney('Rp 25.000')).toBe(25000);
    expect(parseMoney('1.250.000,00')).toBe(1250000);
    expect(parseMoney('25,000')).toBe(25000);
    expect(parseMoney('48500')).toBe(48500);
    expect(parseMoney('12')).toBe(null);
  });

  it('mengambil total, bukan subtotal atau uang tunai', () => {
    const lines = [
      'INDOMARET',
      'Jl. Merdeka No. 10',
      '18/12/2026 19:42',
      'AQUA 600ML      2 x 4.000   8.000',
      'ROTI TAWAR             15.500',
      'SUBTOTAL               23.500',
      'TOTAL                  23.500',
      'TUNAI                  50.000',
      'KEMBALI                26.500',
    ];
    expect(parseReceipt(lines, '2026-12-18')).toEqual({ amount: 23500, date: '2026-12-18', merchant: 'INDOMARET' });
  });

  it('total di baris berikutnya, tanggal nama bulan, abaikan tanggal masa depan', () => {
    const lines = ['Kopi Kenangan', '12 Des 2026', 'Total Bayar', 'Rp 38.000', 'Berlaku s/d 31-12-2027'];
    expect(parseReceipt(lines, '2026-12-18')).toEqual({ amount: 38000, date: '2026-12-12', merchant: 'Kopi Kenangan' });
  });

  it('tanpa kata total: nominal terbesar selain tunai', () => {
    expect(parseReceipt(['Warung Bu Sri', 'Nasi ayam 25.000', 'Es teh 5.000', 'Cash 100.000'], '2026-12-18').amount).toBe(25000);
  });
});
