import { describe, expect, it } from 'vitest';
import {
  addMonths,
  endOfMonth,
  formatDMY,
  formatWithDay,
  isValidISODate,
  monthGrid,
  nowTimeJakarta,
  parseDMY,
  startOfWeek,
  todayJakarta,
} from '../../shared/dates.ts';
import { changeTone, formatRupiah, formatRupiahShort, formatThousands, maskAmountsInText, parseRupiahInput, percent, percentParts, setAmountsHidden, withAmountsShown } from '../../shared/money.ts';
import { monthSlices, previousRange } from '../../shared/periods.ts';

describe('persentase komposisi', () => {
  it('bagian yang dibulatkan selalu berjumlah 100', () => {
    // Pembulatan biasa memberi 56 + 32 + 13 = 101.
    expect(percentParts([555, 320, 125])).toEqual([56, 32, 12]);
    expect(percentParts([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percentParts([0, 0])).toEqual([0, 0]);
  });
});

describe('warna naik/turun di laporan', () => {
  it('pengeluaran naik = buruk, pemasukan naik = baik, transfer netral', () => {
    expect(changeTone('expense', 10)).toBe('expense');
    expect(changeTone('Pengeluaran', 10)).toBe('expense');
    expect(changeTone('Pengeluaran', -10)).toBe('income');
    expect(changeTone('Pemasukan', 10)).toBe('income');
    expect(changeTone('Transfer', 189)).toBe('neutral');
    expect(changeTone('income', 0)).toBe('neutral');
  });
});

describe('tanggal Asia/Jakarta', () => {
  it('pukul 18:30 UTC sudah berganti hari di Jakarta (01:30 WIB)', () => {
    const now = new Date('2026-12-10T18:30:00Z');
    expect(todayJakarta(now)).toBe('2026-12-11');
    expect(nowTimeJakarta(now)).toBe('01:30');
  });
  it('format Indonesia DD/MM/YYYY dan nama hari', () => {
    expect(formatDMY('2026-12-11')).toBe('11/12/2026');
    expect(formatWithDay('2026-12-11')).toBe('Jumat, 11 Desember 2026');
    expect(parseDMY('5/1/2026')).toBe('2026-01-05');
    expect(parseDMY('31/02/2026')).toBeNull();
  });
  it('validasi tanggal ISO menolak tanggal mustahil', () => {
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('2028-02-29')).toBe(true);
  });
  it('tanggal 31 + 1 bulan digeser ke akhir bulan pendek', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29');
  });
  it('minggu dimulai Senin dan grid bulan 42 hari', () => {
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07'); // Minggu → Senin sebelumnya
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07');
    const grid = monthGrid('2026-12-15');
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2026-11-30');
  });
});

describe('periode', () => {
  it.each([
    ['2026-02-05', '2026-03-04', '2026-01-05', '2026-02-04'], // satu periode gajian, panjangnya berbeda
    ['2026-10-25', '2027-01-24', '2026-07-25', '2026-10-24'], // tiga periode gajian
    ['2026-02-01', '2026-02-28', '2026-01-01', '2026-01-31'], // bulan kalender
    ['2026-01-01', '2026-12-31', '2025-01-01', '2025-12-31'], // setahun
    ['2026-03-11', '2026-03-20', '2026-03-01', '2026-03-10'], // rentang bebas: sama panjang
  ])('%s s.d. %s dibandingkan dengan %s s.d. %s', (from, to, prevFrom, prevTo) => {
    expect(previousRange(from, to)).toEqual({ from: prevFrom, to: prevTo });
  });

  it('rentang bebas tetap dipotong per bulan kalender', () => {
    expect(monthSlices('2026-01-10', '2026-03-20')).toEqual([
      { start: '2026-01-01', from: '2026-01-10', to: '2026-01-31' },
      { start: '2026-02-01', from: '2026-02-01', to: '2026-02-28' },
      { start: '2026-03-01', from: '2026-03-01', to: '2026-03-20' },
    ]);
  });
});

describe('Rupiah', () => {
  it('format tanpa desimal dengan pemisah titik', () => {
    expect(formatRupiah(1500000)).toBe('Rp1.500.000');
    expect(formatRupiah(-25000)).toBe('-Rp25.000');
    expect(formatRupiah(5000, { sign: true })).toBe('+Rp5.000');
    expect(formatRupiahShort(1500000)).toBe('1,5 jt');
  });
  it('mengurai input pengguna menjadi bilangan bulat', () => {
    expect(parseRupiahInput('Rp 1.500.000')).toBe(1500000);
    expect(parseRupiahInput('abc')).toBeNull();
  });
  it('persentase aman terhadap pembagian nol', () => {
    expect(percent(900000, 1500000)).toBe(60);
    expect(percent(10, 0)).toBe(0);
  });
  it('mode sembunyikan nominal menyamarkan tampilan, tidak untuk input & export', () => {
    setAmountsHidden(true);
    try {
      expect(formatRupiah(1500000)).toBe('Rp••••••');
      expect(formatRupiah(-25000, { sign: true })).toBe('Rp••••••'); // tanda +/- juga disembunyikan
      expect(formatRupiahShort(1500000)).toBe('•••');
      expect(formatThousands(1500000)).toBe('1.500.000'); // kolom input tetap angka asli
      expect(withAmountsShown(() => formatRupiah(1500000))).toBe('Rp1.500.000');
      expect(formatRupiah(1)).toBe('Rp••••••'); // kembali tersamar setelah export
      expect(maskAmountsInText('Setoran Rp1.181.819 dan Rp 500.000 tercatat')).toBe('Setoran Rp•••••• dan Rp•••••• tercatat');
    } finally {
      setAmountsHidden(false);
    }
    expect(formatRupiah(1500000)).toBe('Rp1.500.000');
    expect(maskAmountsInText('Rp500.000')).toBe('Rp500.000');
  });
});
