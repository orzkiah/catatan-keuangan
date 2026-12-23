import { describe, expect, it } from 'vitest';
import { addNotifs, brandForPackage, guessCategory, isTransferPair, parseBankNotif, rereadDetected, type Detected, type NotifLog } from '../../shared/bankNotif.ts';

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

  it('toko menerima pembayaran QRIS = pemasukan atas nama tokonya', () => {
    // Notifikasi asli DANA dari HP pengguna, 23 Des 2026.
    expect(p('id.dana', 'Pembayaran Masuk', 'Rp50.000 diterima di Orzkiah Fish It, Sembako.')).toEqual({ brand: 'dana', type: 'INCOME', amount: 50000, counterpart: 'Orzkiah Fish It', otherBrand: null, hint: null });
    expect(p('com.gojek.gopay', 'GoPay', 'Pembayaran QRIS masuk Rp20.000 dari BUDI')).toMatchObject({ type: 'INCOME', amount: 20000, counterpart: 'BUDI' });
    expect(p('id.dana', 'Pembayaran diterima', 'Rp15.000 dari SITI')).toMatchObject({ type: 'INCOME', amount: 15000, counterpart: 'SITI' });
    expect(p('id.dana', 'Payment received', 'Rp15.000 received at Warung Sari')).toMatchObject({ type: 'INCOME', amount: 15000 });
    // Yang membayar tetap pengeluaran.
    expect(p('id.dana', 'Pembayaran Berhasil', 'Rp50.000 dibayarkan ke Orzkiah Fish It, Sembako.')).toMatchObject({ type: 'EXPENSE', counterpart: 'Orzkiah Fish It' });
    expect(p('com.shopee.id', 'Pembayaran diterima', 'Pembayaran Rp75.000 untuk pesanan 2412ABC telah diterima.')).toMatchObject({ type: 'EXPENSE', amount: 75000 });
  });

  it('bayar dari BCA ke toko sendiri di DANA = satu transfer', () => {
    const r = addNotifs([
      { pkg: 'com.bca.mybca.omni.android', title: 'Catatan Finansial', text: 'Pengeluaran sebesar IDR 50,000.00 di kategori Belanja Bulanan.', at: 1e12 },
      { pkg: 'id.dana', title: 'Pembayaran Masuk', text: 'Rp50.000 diterima di Orzkiah Fish It, Sembako.', at: 1e12 + 5000 },
    ], [], []);
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ type: 'EXPENSE', brand: 'bca', otherBrand: 'dana', amount: 50000 });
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

// Contoh kalimat. Hanya format myBCA yang diambil dari notifikasi asli; sisanya ragam kalimat yang wajar dikirim aplikasi bank/e-wallet.
type Want = null | ['INCOME' | 'EXPENSE', number, (string | null)?];
const SAMPLES: Record<string, [string, string, string, Want][]> = {
  'pembayaran berhasil yang ikut menyebut promo, diskon, voucher, atau peringatan OTP': [
    ['com.gojek.gopay', 'Pembayaran berhasil', 'Kamu membayar Rp45.000 ke Kopi Kenangan. Kamu hemat Rp5.000 dari promo GoPay.', ['EXPENSE', 45000, 'Kopi Kenangan']],
    ['com.gojek.gopay', 'Pembayaran berhasil', 'Kamu hemat Rp5.000! Pembayaran Rp45.000 ke Kopi Kenangan berhasil', ['EXPENSE', 45000, 'Kopi Kenangan']],
    ['com.shopeepay.id', 'Pembayaran Berhasil', 'Pembayaran Rp32.000 ke Ayam Geprek berhasil. Dapatkan voucher untuk transaksi berikutnya!', ['EXPENSE', 32000, 'Ayam Geprek']],
    ['id.dana', 'Transaksi Berhasil', 'Kamu berhasil bayar Rp18.000 di Alfamart pakai diskon Rp2.000', ['EXPENSE', 18000, 'Alfamart']],
    ['ovo.id', 'OVO', 'Pembayaran sebesar Rp27.500 di HokBen berhasil. Yuk cek OVO Points kamu', ['EXPENSE', 27500, 'HokBen']],
    ['com.bca', 'm-BCA', 'Transfer Rp 500.000 ke DEWI berhasil. Jangan berikan kode OTP dan PIN Anda kepada siapa pun.', ['EXPENSE', 500000, 'DEWI']],
    ['id.dana', 'DANA', 'Cashback Rp2.500 sudah diterima di saldo kamu', ['INCOME', 2500]],
  ],
  'kata yang mirip tanda promo atau tanda saldo': [
    ['id.co.bri.brimo', 'Transaksi Berhasil', 'Pembayaran Rp350.000 ke SD Negeri 1 berhasil', ['EXPENSE', 350000, 'SD Negeri 1']],
    ['id.dana', 'DANA', 'Isi saldo Rp100.000 dari BCA berhasil', ['INCOME', 100000]],
    ['com.gojek.gopay', 'GoPay', 'Kamu membayar Rp20.000 ke Toko Jaya. Saldo GoPay kamu Rp80.000', ['EXPENSE', 20000, 'Toko Jaya']],
    ['id.bmri.livin', "Livin' by Mandiri", 'Transfer Rp1.000.000 ke PT. SUMBER REJEKI berhasil. Biaya admin Rp6.500', ['EXPENSE', 1000000, 'PT SUMBER REJEKI']],
  ],
  'kata kerja lain': [
    ['src.com.bni', 'BNI', 'Rekening Anda didebet Rp100.000 untuk pembayaran PLN', ['EXPENSE', 100000, 'PLN']],
    ['id.bmri.livin', "Livin' by Mandiri", 'Dana sebesar Rp 1.250.000 telah masuk ke rekening Anda dari PT MAJU JAYA', ['INCOME', 1250000, 'PT MAJU JAYA']],
    ['id.bmri.livin', "Livin' by Mandiri", 'Dana masuk Rp 750.000 dari CV KARYA untuk pembayaran invoice', ['INCOME', 750000, 'CV KARYA']],
    ['id.bmri.livin', "Livin' by Mandiri", 'Transfer sebesar Rp 75.000 ke RINA berhasil dilakukan', ['EXPENSE', 75000, 'RINA']],
    ['id.co.bankbkemobile.digitalbank', 'Transfer Masuk', 'Kamu mendapat transfer Rp200.000 dari DEWI LESTARI', ['INCOME', 200000, 'DEWI LESTARI']],
    ['id.co.bankbkemobile.digitalbank', 'Bunga Harian', 'Bunga Rp1.250 telah ditambahkan ke saldo kamu', ['INCOME', 1250]],
    ['com.gojek.gopay', 'GoPay', 'Saldo GoPay kamu berkurang Rp12.000 untuk GoRide', ['EXPENSE', 12000, 'GoRide']],
    ['com.gojek.gopay', 'GoPay', 'Saldo GoPay kamu bertambah Rp50.000', ['INCOME', 50000]],
    ['com.bcadigital.blu', 'blu', 'Uang Rp500.000 sudah ditarik tunai di ATM BCA', ['EXPENSE', 500000]],
    ['id.co.cimbniaga.mobile.android', 'OCTO', 'Transaksi Kartu Kredit Rp250.000 di TOKOPEDIA berhasil', ['EXPENSE', 250000, 'TOKOPEDIA']],
    ['com.shopeepay.id', 'Dana dikembalikan', 'Pesanan dibatalkan. Dana Rp120.000 telah dikembalikan ke ShopeePay', ['INCOME', 120000]],
    ['com.bca', 'BCA mobile', 'Top up GoPay Rp50.000 berhasil', ['EXPENSE', 50000]],
    ['com.bca', 'BCA mobile', 'Biaya admin bulanan Rp6.500 telah didebet dari rekening Anda', ['EXPENSE', 6500]],
    ['com.bca', 'BCA mobile', 'Pembayaran tagihan PLN Rp150.000 berhasil', ['EXPENSE', 150000, 'PLN']],
    ['com.bca', 'BCA mobile', 'Pembelian Pulsa Telkomsel Rp50.000 berhasil', ['EXPENSE', 50000, 'Pulsa Telkomsel']],
    ['id.dana', 'DANA', 'Terima kasih, pembayaran Rp50.000 berhasil', ['EXPENSE', 50000]],
    ['id.dana', 'DANA', 'BUDI mengirim Rp50.000 ke kamu', ['INCOME', 50000]],
    ['id.co.bri.brimo', 'BRImo', 'Transfer gagal. Dana Rp100.000 telah dikembalikan ke rekening Anda', ['INCOME', 100000]],
  ],
  'susunan kalimat lain': [
    ['com.jago.digitalBanking', 'Transfer Berhasil', 'Rp100.000\nKe SITI AMINAH\n23 Des 2026', ['EXPENSE', 100000, 'SITI AMINAH']],
    ['com.jago.digitalBanking', 'Uang masuk Rp100.000', 'dari BUDI SANTOSO ke Kantong Utama', ['INCOME', 100000, 'BUDI SANTOSO']],
    ['com.bca', 'BCA mobile', 'Transfer masuk Rp250.000 dari ANDI ke rekening 1234567890', ['INCOME', 250000, 'ANDI']],
    ['com.bca', 'BCA mobile', 'Transfer Rp. 75.000,00 ke 1234567890 a.n. SITI AMINAH berhasil', ['EXPENSE', 75000, 'SITI AMINAH']],
    ['com.bca', 'BCA mobile', 'Transaksi Rp100.000 di KOPI TUKU berhasil, hubungi 14000 jika bukan Anda.', ['EXPENSE', 100000, 'KOPI TUKU']],
    ['com.bca', 'BCA mobile', 'Setoran tunai Rp500.000 berhasil', ['INCOME', 500000]],
    ['src.com.bni', 'wondr by BNI', 'Kamu udah bayar Rp99.000 ke Netflix.com', ['EXPENSE', 99000, 'Netflix.com']],
    ['com.jago.digitalBanking', 'Uang masuk!', 'Hore, ada Rp300.000 dari ANDI masuk ke Kantong Utama', ['INCOME', 300000, 'ANDI']],
    ['com.jago.digitalBanking', 'Kamu belanja di Tokopedia', 'Rp150.000 dibayar pakai Kantong Belanja', ['EXPENSE', 150000, 'Tokopedia']],
    ['id.dana', 'DANA', 'Saldo DANA Rp100.000 berhasil ditambahkan dari Mandiri', ['INCOME', 100000, 'Mandiri']],
    ['com.telkom.mwallet', 'LinkAja', 'Kamu telah menerima saldo Rp20.000 dari 081234567890', ['INCOME', 20000]],
    ['id.co.btn.mobilebanking.android', 'BTN', 'Rek 00012 DEBET Rp 50.000 TRF ke BUDI', ['EXPENSE', 50000, 'BUDI']],
  ],
  'HP berbahasa Inggris': [
    ['com.jago.digitalBanking', 'Money received', 'You received Rp100.000 from BUDI SANTOSO', ['INCOME', 100000, 'BUDI SANTOSO']],
    ['com.jago.digitalBanking', 'Payment successful', 'You paid Rp25.000 to Kopi Tuku', ['EXPENSE', 25000, 'Kopi Tuku']],
    ['com.jago.digitalBanking', 'Transfer successful', 'You sent Rp300.000 to SITI AMINAH', ['EXPENSE', 300000, 'SITI AMINAH']],
    ['com.bca.mybca.omni.android', 'Financial Diary', 'Expense of IDR 50,000.00 in category Food', ['EXPENSE', 50000]],
    ['com.bca.mybca.omni.android', 'Financial Diary', 'Income of IDR 1,500,000.00 in category Transfer In', ['INCOME', 1500000]],
  ],
  'iklan, tagihan, kode, dan yang belum/tidak jadi: bukan transaksi': [
    ['com.shopee.id', 'Gratis ongkir!', 'Yuk belanja, voucher Rp50.000 menunggu kamu', null],
    ['com.shopee.id', 'Pembayaran ShopeePay lebih hemat', 'Bayar pakai ShopeePay, dapatkan diskon s.d. Rp10.000', null],
    ['com.gojek.app', 'Top up sekarang', 'Top up GoPay minimal Rp50.000, bisa dapat cashback', null],
    ['com.bca.mybca.omni.android', 'myBCA', 'Raih hadiah Rp1.000.000 dengan transaksi QRIS', null],
    ['id.dana', 'Selamat!', 'Kamu menerima voucher Rp25.000. Pakai untuk bayar tagihan', null],
    ['id.dana', 'DANA', 'Kode verifikasi 998877 untuk transaksi Rp50.000. Jangan berikan ke siapa pun.', null],
    ['com.shopee.id', 'Pesanan', 'Segera bayar Rp120.000 sebelum pesanan dibatalkan', null],
    ['com.gojek.gopay', 'GoPay Later', 'Tagihan kamu sebesar Rp250.000 jatuh tempo besok', null],
    ['id.co.bri.brimo', 'BRImo', 'Transfer Rp100.000 ke BUDI sedang diproses', null],
    ['com.gojek.gopay', 'GoPay', 'Saldo GoPay kamu Rp80.000. Transfer ke mana saja gratis', null],
    ['id.co.cimbniaga.mobile.android', 'OCTO', 'Transaksi Rp50.000 di Tokopedia. Kode OTP: 123456', null],
    ['com.bca.mybca.omni.android', 'Catatan Finansial', 'Total pengeluaran kamu bulan November sebesar IDR 2.500.000.00', null],
    ['id.dana', 'DANA', 'Tagihan PLN kamu Rp150.000 sudah tersedia. Bayar sekarang', null],
    ['com.shopee.id', 'Pesanan Dikirim', 'Pesanan 2412ABC senilai Rp120.000 telah dikirim', null],
    ['id.bmri.livin', "Livin' by Mandiri", 'Dana Rp100.000 akan masuk ke rekening kamu besok', null],
    ['com.gojek.gopay', 'GoPay', 'Limit transfer kamu sekarang Rp50.000.000', null],
    ['id.dana', 'DANA', 'BUDI meminta Rp50.000 dari kamu. Bayar sekarang', null],
    ['com.shopee.id', 'Paket dalam perjalanan', 'Paketmu senilai Rp89.900 sedang dikirim', null],
    ['id.bmri.livin', 'Livin', 'Cashback 50% maks. Rp30.000 di Starbucks, bayar pakai QRIS', null],
  ],
};

describe('Ragam kalimat notifikasi', () => {
  for (const [group, rows] of Object.entries(SAMPLES))
    it.each(rows)(`${group}: %s | %s | %s`, (pkg, title, text, want) => {
      const g = p(pkg, title, text);
      if (!want) return expect(g).toBe(null);
      expect(g).toMatchObject({ type: want[0], amount: want[1] });
      if (want[2] !== undefined) expect(g!.counterpart).toBe(want[2]);
    });

  it('isi saldo e-wallet dari aplikasi bank mengarah ke e-wallet itu', () => {
    expect(p('com.bca', 'BCA mobile', 'Top up GoPay Rp50.000 berhasil')).toMatchObject({ brand: 'bca', otherBrand: 'gopay' });
    expect(p('id.dana', 'DANA', 'Isi saldo Rp100.000 dari BCA berhasil')).toMatchObject({ brand: 'dana', otherBrand: 'bca' });
    expect(p('com.jago.digitalBanking', 'Transfer berhasil', 'Transfer Rp100.000 ke rekening BCA 1234567890 berhasil')).toMatchObject({ brand: 'jago', otherBrand: 'bca' });
    expect(p('com.gojek.gopay', 'GoPay', 'Transfer dari BCA ke GoPay Rp50.000 berhasil')).toMatchObject({ type: 'INCOME', brand: 'gopay', otherBrand: 'bca' });
  });

  it('Danamon bukan DANA', () => {
    expect(brandForPackage('com.danamon.dbankpro')).toBe(null);
    expect(brandForPackage('id.co.bankdanamon.mobile')).toBe(null);
  });

  it('nominal sama yang kebetulan berdekatan bukan transfer antar-akun', () => {
    const paid = { type: 'EXPENSE', amount: 50000, brand: 'gopay', at: 0, counterpart: 'Kopi Kenangan', otherBrand: null };
    const got = { type: 'INCOME', amount: 50000, brand: 'bca', counterpart: null, otherBrand: null };
    expect(isTransferPair(paid, { ...got, at: 20 * 60_000 })).toBe(false);
    expect(isTransferPair(paid, { ...got, at: 60_000, counterpart: 'BUDI' })).toBe(false);
    // Salah satu notifikasi menyebut aplikasi lawannya, atau nama di kedua sisi sama (nama pemilik): transfer.
    expect(isTransferPair({ ...paid, counterpart: 'BCA', otherBrand: 'bca' }, { ...got, at: 20 * 60_000 })).toBe(true);
    expect(isTransferPair({ ...paid, counterpart: 'FAJAR R' }, { ...got, at: 60_000, counterpart: 'Fajar Rizki' })).toBe(true);
  });
});

describe('Memasukkan notifikasi ke daftar terdeteksi', () => {
  const T = Date.parse('2026-12-23T03:00:00Z');
  const gopay = (at: number, text = 'Kamu membayar Rp25.000 ke Kopi Kenangan.') => ({ pkg: 'com.gojek.gopay', title: 'Pembayaran berhasil', text, at });
  const add = (raw: Parameters<typeof addNotifs>[0], from: { items: Detected[]; log: NotifLog[] } = { items: [], log: [] }) => addNotifs(raw, from.items, from.log);

  it('transaksi terbaru di atas, dengan tanggal dan jam WIB', () => {
    const r = add([gopay(T), gopay(T + 5 * 60_000, 'Kamu membayar Rp9.000 ke Mixue.')]);
    expect(r.items.map((i) => [i.counterpart, i.date, i.time])).toEqual([['Mixue', '2026-12-23', '10:05'], ['Kopi Kenangan', '2026-12-23', '10:00']]);
  });

  it('notifikasi yang dikirim ulang tidak dicatat dua kali, walau yang pertama sudah dicatat', () => {
    const first = add([gopay(T)]);
    const again = add([gopay(T + 20_000)], { items: [], log: first.log });
    expect(again.items).toEqual([]);
    expect(again.log[0]!.result).toBe('dupe');
  });

  it('dua pembayaran kembar yang berselang beberapa menit tetap dua transaksi', () => {
    expect(add([gopay(T), gopay(T + 5 * 60_000)]).items).toHaveLength(2);
  });

  it('masuk ke BCA lalu keluar dari DANA = satu transfer DANA ke BCA', () => {
    const r = add([
      { pkg: 'com.bca.mybca.omni.android', title: 'Catatan Finansial', text: 'Pemasukan sebesar IDR 100.000.00 di kategori Transfer Masuk', at: T },
      { pkg: 'id.dana', title: 'DANA', text: 'Kamu berhasil mengirim Rp100.000 ke BCA - 1234567890', at: T + 30_000 },
    ]);
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ type: 'EXPENSE', brand: 'dana', otherBrand: 'bca', amount: 100000 });
    expect(r.log.map((l) => l.result)).toEqual(['paired', 'saved']);
  });

  it('yang bukan transaksi hanya masuk riwayat', () => {
    const r = add([{ pkg: 'id.dana', title: 'Promo', text: 'Diskon hingga Rp20.000', at: T }]);
    expect(r.items).toEqual([]);
    expect(r.log[0]!.result).toBe('skipped');
  });
});

describe('draf lama dibaca ulang sesudah pembaca diperbarui', () => {
  const at = new Date('2026-12-23T07:29:00Z').getTime();
  const old = (over: Partial<Detected>): Detected => ({ brand: 'dana', type: 'EXPENSE', amount: 100, counterpart: null, otherBrand: null, hint: null, id: 'x', pkg: 'id.dana', at, date: '2026-12-23', time: '14:29', raw: '', ...over });
  const dana = old({ id: `id.dana:${at}:100`, counterpart: 'Orzkiah Fish It', raw: 'Pembayaran Masuk — Rp100 diterima di Orzkiah Fish It, Sembako.' });
  const bca = old({ id: `com.bca.mybca.omni.android:${at + 1000}:100`, brand: 'bca', pkg: 'com.bca.mybca.omni.android', at: at + 1000, hint: 'Belanja Bulanan', raw: 'Catatan Finansial — Pengeluaran sebesar IDR 100.00 di kategori Belanja Bulanan.' });

  it('arah yang salah dibetulkan', () => {
    expect(rereadDetected([dana])).toMatchObject([{ id: dana.id, type: 'INCOME', amount: 100, counterpart: 'Orzkiah Fish It', time: '14:29' }]);
  });
  it('BCA keluar dan DANA masuk yang tadinya terpisah menjadi satu transfer', () => {
    const r = rereadDetected([bca, dana]);
    expect(r).toHaveLength(1);
    expect(new Set([r[0]!.brand, r[0]!.otherBrand])).toEqual(new Set(['bca', 'dana']));
  });
  it('yang sudah digabung atau kini tidak dikenali tetap disimpan, urutan tetap', () => {
    const paired = old({ id: 'p', at: at - 5000, otherBrand: 'bca', raw: 'Kirim — Rp100 ke BCA\nTransfer masuk — Rp100 dari DANA' });
    const odd = old({ id: 'o', at: at + 9000, amount: 777, raw: 'Info — kalimat yang tidak dikenali' });
    const same = [odd, paired];
    expect(rereadDetected(same)).toEqual(same);
    expect(rereadDetected(rereadDetected([bca, dana]))).toEqual(rereadDetected([bca, dana]));
  });
});
