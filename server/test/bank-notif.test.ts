import { describe, expect, it } from 'vitest';
import { brandForPackage, guessCategory, isTransferPair, parseBankNotif } from '../../shared/bankNotif.ts';

const p = (pkg: string, title: string, text: string) => parseBankNotif({ pkg, title, text, at: 0 });

describe('Baca notifikasi bank/e-wallet', () => {
  it('mengenali aplikasi dari nama paket', () => {
    expect(brandForPackage('com.bca')).toBe('bca');
    expect(brandForPackage('com.bcadigital.blu')).toBe('blu');
    expect(brandForPackage('com.gojek.gopay')).toBe('gopay');
    expect(brandForPackage('id.dana')).toBe('dana');
    expect(brandForPackage('com.jago.digitalBanking')).toBe('jago');
    expect(brandForPackage('com.shopeepay.id')).toBe('shopeepay');
    expect(brandForPackage('id.bmri.livin')).toBe('mandiri');
    expect(brandForPackage('com.canada.app')).toBe(null);
    expect(brandForPackage('com.whatsapp')).toBe(null);
  });

  it('pembayaran = pengeluaran, dengan nama toko', () => {
    expect(p('com.gojek.gopay', 'Pembayaran berhasil', 'Kamu membayar Rp25.000 ke Kopi Kenangan.')).toEqual({ brand: 'gopay', type: 'EXPENSE', amount: 25000, counterpart: 'Kopi Kenangan', otherBrand: null, hint: null });
    expect(p('id.dana', 'DANA', 'Pembayaran Rp 48.500 di Indomaret berhasil')).toMatchObject({ type: 'EXPENSE', amount: 48500, counterpart: 'Indomaret' });
    expect(p('com.shopeepay.id', 'Transaksi QRIS Berhasil', 'Pembayaran QRIS sebesar Rp15.000 ke WARUNG SARI berhasil.')).toMatchObject({ type: 'EXPENSE', amount: 15000, counterpart: 'WARUNG SARI' });
  });

  it('uang masuk = pemasukan, nominal saldo diabaikan', () => {
    expect(p('com.jago.digitalBanking', 'Uang masuk', 'Kamu menerima Rp1.500.000 dari BUDI SANTOSO. Saldo Rp3.200.000'))
      .toMatchObject({ brand: 'jago', type: 'INCOME', amount: 1500000, counterpart: 'BUDI SANTOSO', otherBrand: null });
    expect(p('com.bca', 'Transaksi', 'Saldo Rp 5.000.000. Transfer masuk Rp 250.000 dari ANDI')).toMatchObject({ type: 'INCOME', amount: 250000 });
  });

  it('transfer keluar dari rekening = pengeluaran', () => {
    expect(p('com.bca', 'm-Transfer', 'Transfer ke SITI AMINAH sebesar Rp 300.000,00 berhasil dari rekening 123xxx')).toMatchObject({ type: 'EXPENSE', amount: 300000, counterpart: 'SITI AMINAH' });
  });

  it('myBCA "Catatan Finansial": Pengeluaran/Pemasukan sebesar IDR', () => {
    expect(p('com.bca.mybca.omni.android', 'Catatan Finansial', 'Pengeluaran sebesar IDR 5.000.00 di kategori Transfer'))
      .toEqual({ brand: 'bca', type: 'EXPENSE', amount: 5000, counterpart: null, otherBrand: null, hint: 'Transfer' });
    expect(p('com.bca.mybca.omni.android', 'Catatan Finansial', 'Pemasukan sebesar IDR 150.000.00 di kategori Transfer Masuk'))
      .toEqual({ brand: 'bca', type: 'INCOME', amount: 150000, counterpart: null, otherBrand: null, hint: 'Transfer Masuk' });
  });

  it('promo, OTP, dan transaksi gagal bukan transaksi', () => {
    expect(p('com.gojek.gopay', 'Promo!', 'Dapatkan cashback hingga Rp20.000 pakai GoPay')).toBe(null);
    expect(p('id.dana', 'DANA', 'Kode OTP kamu 123456. Jangan berikan ke siapapun. Rp')).toBe(null);
    expect(p('com.shopeepay.id', 'Pembayaran gagal', 'Pembayaran Rp10.000 gagal')).toBe(null);
    expect(p('com.bca', 'Info', 'Selamat pagi, cek fitur terbaru')).toBe(null);
  });

  it('kirim dari DANA ke BCA dikenali sebagai ke akun bank lain', () => {
    expect(p('id.dana', 'Kirim Uang Berhasil', 'Kamu berhasil mengirim Rp100.000 ke BCA - 1234567890')).toMatchObject({ brand: 'dana', type: 'EXPENSE', amount: 100000, otherBrand: 'bca' });
    expect(p('com.gojek.gopay', 'Top up berhasil', 'Saldo GoPay bertambah Rp50.000 dari BCA')).toMatchObject({ brand: 'gopay', otherBrand: 'bca' });
    expect(p('id.dana', 'DANA', 'Pembayaran Rp 48.500 di Indomaret berhasil')).toMatchObject({ otherBrand: null });
  });

  it('pasangan keluar-masuk antar aplikasi = transfer', () => {
    const out = { type: 'EXPENSE', amount: 100000, brand: 'dana', at: 1_000_000 };
    expect(isTransferPair(out, { type: 'INCOME', amount: 100000, brand: 'bca', at: 1_000_000 + 5 * 60_000 })).toBe(true);
    expect(isTransferPair(out, { type: 'INCOME', amount: 100000, brand: 'bca', at: 1_000_000 + 2 * 3600_000 })).toBe(false);
    expect(isTransferPair(out, { type: 'INCOME', amount: 99000, brand: 'bca', at: 1_000_000 })).toBe(false);
    expect(isTransferPair(out, { type: 'INCOME', amount: 100000, brand: 'dana', at: 1_000_000 })).toBe(false);
  });

  it('tebak kategori dari petunjuk bank dan nama toko', () => {
    const cats = [
      { id: 'mm', name: 'Makanan dan Minuman', type: 'EXPENSE', subcategories: [{ id: 'kopi', name: 'Kopi' }] },
      { id: 'kp', name: 'Kebutuhan Pokok', type: 'EXPENSE' },
      { id: 'tr', name: 'Transportasi', type: 'EXPENSE' },
      { id: 'gj', name: 'Gaji', type: 'INCOME' },
    ];
    expect(guessCategory({ type: 'EXPENSE', counterpart: 'Indomaret', hint: null }, cats)).toEqual({ categoryId: 'kp', subcategoryId: null });
    expect(guessCategory({ type: 'EXPENSE', counterpart: 'GRAB*RIDE', hint: null }, cats)).toEqual({ categoryId: 'tr', subcategoryId: null });
    expect(guessCategory({ type: 'EXPENSE', counterpart: null, hint: 'Makanan & Minuman' }, cats)).toEqual({ categoryId: 'mm', subcategoryId: null });
    expect(guessCategory({ type: 'EXPENSE', counterpart: null, hint: 'Kopi' }, cats)).toEqual({ categoryId: 'mm', subcategoryId: 'kopi' });
    expect(guessCategory({ type: 'INCOME', counterpart: 'PT MAJU payroll', hint: null }, cats)).toEqual({ categoryId: 'gj', subcategoryId: null });
    expect(guessCategory({ type: 'EXPENSE', counterpart: 'BUDI SANTOSO', hint: 'Transfer' }, cats)).toBe(null);
  });
});
