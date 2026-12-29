// Mengurai notifikasi aplikasi bank/e-wallet menjadi draf transaksi.
// Format tiap aplikasi berbeda dan bisa berubah: heuristiknya umum, hasilnya selalu dikonfirmasi pengguna dulu.
import { nowTimeJakarta, todayJakarta } from './dates';
import { parseMoney } from './receipt';

/**
 * Kunci merek (sama dengan katalog logo akun) → awalan bagian nama paket aplikasinya.
 * Urutan penting: yang lebih spesifik dulu (blu = "bcadigital" sebelum BCA).
 */
export const BANK_APPS: { key: string; prefixes: string[] }[] = [
  { key: 'blu', prefixes: ['bcadigital'] },
  { key: 'bca', prefixes: ['bca', 'klikbca'] },
  { key: 'mandiri', prefixes: ['bmri', 'mandiri', 'livin'] },
  { key: 'bri', prefixes: ['bri', 'brimo'] },
  { key: 'bni', prefixes: ['bni', 'wondr'] },
  { key: 'bsi', prefixes: ['bankbsi', 'bsm', 'bsi'] },
  { key: 'cimb', prefixes: ['cimb', 'octo'] },
  { key: 'permata', prefixes: ['permata'] },
  { key: 'btn', prefixes: ['btn'] },
  { key: 'jago', prefixes: ['jago'] },
  { key: 'seabank', prefixes: ['seabank', 'bankbkemobile'] },
  { key: 'allo', prefixes: ['allo'] },
  { key: 'gopay', prefixes: ['gojek', 'gopay'] },
  { key: 'ovo', prefixes: ['ovo'] },
  { key: 'dana', prefixes: ['dana'] },
  { key: 'shopeepay', prefixes: ['shopeepay', 'shopee'] },
  { key: 'linkaja', prefixes: ['linkaja', 'mwallet'] },
];

/** Semua awalan, dikirim ke layanan native sebagai daftar aplikasi yang dibaca. */
export const WATCH_PREFIXES = [...new Set(BANK_APPS.flatMap((b) => b.prefixes))];

export function brandForPackage(pkg: string): string | null {
  // "danamon" berawalan "dana", tapi bukan e-wallet DANA.
  const parts = pkg.toLowerCase().split('.').filter((p) => !p.startsWith('danamon'));
  return BANK_APPS.find((b) => parts.some((p) => b.prefixes.some((w) => p.startsWith(w))))?.key ?? null;
}

export type RawNotif = { pkg: string; title: string; text: string; at: number };
/**
 * otherBrand: bank/e-wallet di sisi lain (mis. DANA "Kirim ke BCA") — bila pengguna punya akun itu, ini transfer antar-akun sendiri.
 * hint: kategori bawaan aplikasi bank (myBCA "di kategori Belanja").
 */
export type NotifGuess = { brand: string | null; type: 'INCOME' | 'EXPENSE'; amount: number; counterpart: string | null; otherBrand: string | null; hint: string | null };

// Nama bank/e-wallet seperti tertulis di notifikasi aplikasi lain. Dicocokkan di awal nama tujuan/asal saja,
// supaya kata umum seperti "dana" di "Dana darurat" tidak salah dikira e-wallet.
const BRAND_NAMES: [string, RegExp][] = [
  ['blu', /^blu\b/i],
  ['bca', /^(bca|bank central asia|bank bca)\b/i],
  ['mandiri', /^(bank )?mandiri\b|^livin/i],
  ['bri', /^(bank )?bri\b|^bank rakyat/i],
  ['bni', /^(bank )?bni\b|^bank negara/i],
  ['bsi', /^(bank )?bsi\b|^bank syariah indonesia/i],
  ['cimb', /^(bank )?cimb/i],
  ['permata', /^(bank )?permata/i],
  ['btn', /^(bank )?btn\b/i],
  ['jago', /^(bank )?jago\b/i],
  ['seabank', /^seabank\b|^sea bank/i],
  ['allo', /^allo( bank)?\b/i],
  ['gopay', /^(gopay|gojek)\b/i],
  ['ovo', /^ovo\b/i],
  ['dana', /^dana\b(?!\s+(darurat|pensiun|pendidikan))/i],
  ['shopeepay', /^shopee ?pay\b/i],
  ['linkaja', /^link ?aja\b/i],
];

function brandOfName(name: string | null | undefined): string | null {
  return name ? (BRAND_NAMES.find(([, re]) => re.test(name.trim()))?.[0] ?? null) : null;
}

const words = (w: string) => new RegExp(`\\b(?:${w})\\b`, 'i');

/**
 * Satu notifikasi sering berisi transaksi, promo, dan peringatan OTP sekaligus, jadi tiap kalimat dinilai sendiri.
 * Titik di singkatan ("Rp.", "PT.", "a.n.", "s.d.") bukan akhir kalimat; buntut "hubungi … jika bukan Anda" dibuang.
 */
function sentencesOf(text: string): string[] {
  return text
    .replace(/\b(rp|pt|cv|tn|ny|no|rek|bpk|sdr|jl|min|maks)\.\s*/gi, '$1 ')
    .replace(/\ba\.n\.?\s*|\ba\/n\s+/gi, 'atas nama ')
    .replace(/\bs\.?\s?d\.\s*/gi, 's/d ')
    .split(/[.!?]+(?:\s+|$)|[\r\n]+/)
    .map((x) => x.replace(/[,;]?\s*\b(?:jika|bila|apabila|kalau|hubungi)\b.*$/i, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

// Kode rahasia atau transaksi yang tidak jadi. Dana yang dikembalikan tetap uang masuk.
const SECRET = /\b(?:otp|kode verifikasi|verification code)\b[^\d.!?]{0,20}\d{4,8}\b/i;
const FAILED = words('gagal|ditolak|dibatalkan|k[ae]dalu\\w*|expired|failed|declined|cancell?ed|unsuccessful|(?:tidak|belum) berhasil|(?:sedang|dalam) (?:di)?proses|menunggu (?:pembayaran|konfirmasi)');
const REFUND = words('dikembalikan|pengembalian|refund(?:ed)?');
// Belum terjadi: pengingat, permintaan uang; juga kabar pengiriman barang.
// Rekap harian penjual memuat transaksi yang sudah dikabarkan satu per satu.
const NOT_YET = /^cek\b|\b(?:rekap|ringkasan)\b|\btotal (?:transaksi|pemasukan|pengeluaran)\b.*\b(?:hari|minggu|bulan)\b|\b(?:segera|sebelum|jatuh tempo|akan|belum|besok|siapkan|meminta|minta|permintaan|otp|kode verifikasi)\b|\b(?:pesanan|paket|barang)\w*\b.*\b(?:dikirim|dikemas|diantar|tiba|sampai)\b/i;
// Tawaran, batas, tagihan, dan rekap juga memuat nominal: dilewati kecuali kalimatnya menyebut transaksinya sudah jadi.
const OFFER = /\b(?:promo|diskon|voucher|kupon|dapatkan|nikmati|raih|menangkan|undian|yuk|ayo|hingga|s\/d|up to|gratis|hemat|bisa|minimal|maksimal|mulai|limit|batas|tagihan|cicilan|total (?:pengeluaran|pemasukan|transaksi)|rekap|ringkasan|(?:bulan|minggu) (?:ini|lalu)|mencapai|melebihi|klaim|undang|ajak|(?:beli|jual|nabung|investasi) (?:lagi|sekarang|(?=rp|idr)))\b|^(?:bayar|selesaikan|lunasi|lakukan)\b/i;
const DONE = words('berhasil|sukses|membayar|dibayar\\w*|menerima|diterima|masuk|mengirim|terkirim|dikembalikan|ditambahkan|dikredit\\w*|dideb[ie]t|ditarik|berkurang|bertambah|terpotong|dipotong|received|paid|sent|successful\\w*|completed');
// Iklan emas/investasi berbunyi seperti transaksi ("Beli emas Rp10.000", "Pembelian emas Rp500.000 dapat cashback"),
// jadi hanya dipercaya bila judul atau kalimatnya menyebut transaksinya sudah terjadi. Toko/orang bernama "Emas" tidak ikut.
const INVEST =
  /\b(?:(?:mem)?beli|(?:men)?jual|pembelian|penjualan|transaksi|(?:me)?nabung|tabungan|setor(?:an)?|investasi|cicil(?:an)?|gadai|harga|nilai|saldo|bonus|dapat|punya|(?:me)?miliki|dana|gopay|livin'?|bsi) (?:emas|logam mulia|perak|reksa ?dana|saham|obligasi|sbn|kripto|bitcoin)(?:-?mu)?\b|^(?:emas|logam mulia)\b|\bemas(?:-?mu\b| (?:kamu|anda|antam|pegadaian|batangan|digital|gratis)\b)/i;
const SETTLED = words(
  '(?:berhasil|sukses)(?! (?:naik|turun|tembus|menembus|mencapai|cetak|mencetak))|(?:telah|sudah|udah) (?:(?:mem|men|di)\\w+|masuk|terjual|terkirim|terbayar)|(?:kamu|anda) (?:membeli|menjual|(?:telah|sudah|udah) (?:beli|jual))|(?:membayar|menerima|mengirim) (?=rp|idr|uang|dana|transfer|pembayaran)|diterima|dideb[ie]t|terpotong|dipotong|terjual|successful\\w*|completed',
);

// Arah uang ditentukan kata yang muncul lebih dulu: "Dana masuk … untuk pembayaran invoice" = masuk.
const IN = /\b(?:pemasukan|income|dikembalikan|pengembalian|refund(?:ed)?|masuk|setor(?:an)?|ngirim (?:ke )?(?:kamu|anda)|transfer in|diterima|menerima|nerima|terima(?! ?kasih)|mendapat(?:kan)?|dap[ae]t (?=rp|idr|uang|dana|transfer|kiriman|saldo|cashback|bunga)|received|bertambah|ditambahkan|dikredit\w*|kredit|cr|dikirimi|credited|(?:mengirim\w*|kirim|(?:men)?transfer)(?: \S+){0,5}? (?:ke|kepada|untuk) (?:kamu|anda))\b/i;
const OUT = /\b(?:pengeluaran|expense|spent|pembayaran(?:mu)?|membayar\w*|dibayar\w*|bayar|payment|paid|pembelian|membeli|beli|belanja|purchase\w*|mengirim\w*|ngirim|kirim|dikirim\w*|terkirim|sent|deb[ie]t|dideb[ie]t|db|berkurang|terpotong|dipotong|ditarik|tarik|penarikan|withdraw\w*|keluar|kartukredit|qris|ditransfer|mentransfer|debited|transfer out|transfer(?: (?!masuk|diterima|in\b)\S+){0,8}? (?:ke|kepada|to))\b/i;
/** Notifikasi untuk penerima: "Pembayaran Masuk", "Pembayaran QRIS Rp25.000 telah diterima". Kata "pembayaran" di sini bukan uang keluar. */
const PAID_IN = /\b(?:pembayaran|payment|qris|transaksi)\b(?:(?! (?:ke|kepada|to|untuk|for|anda|kamu|your|kantong|cashback)\b).)*? (?:masuk|diterima|received)\b/i;
/** Penjual/penagih mengabari pembeli bahwa pembayarannya sudah diterima: tetap uang keluar. */
const BUYER = words('pesanan\\w*|order|tagihan|cicilan|angsuran|premi|invoice|pembayaranmu|your payment');
// Kantong/rekening pengguna sendiri. Dari orang lain ke sini = masuk; dari sini ke sini = hanya pindah kantong.
const OWN = '(?:kantong|pocket|(?:rekening|akun|saldo|tabungan)(?:-?mu| (?:kamu|anda)))';
const TO_OWN = new RegExp(`\\b(?:ke|to) ${OWN}\\b`, 'i');
const FROM_OWN = new RegExp(`\\b(?:dari|from) ${OWN}\\b`, 'i');
const TOP_UP = /\b(?:top[ -]?up|isi (?:saldo|ulang)) (?:saldo |ke )*(\S+)/i;
const TX = words('transaksi|trx|trf|(?:men)?transfer|top[ -]?up|isi (?:saldo|ulang)|berhasil|sukses');
const WALLETS = ['gopay', 'ovo', 'dana', 'shopeepay', 'linkaja'];

function directionOf(sentence: string, brand: string | null): 'INCOME' | 'EXPENSE' | null {
  const x = sentence.replace(/kartu kredit/gi, 'kartukredit');
  const at = (re: RegExp) => (re.test(x) ? x.search(re) : Infinity);
  const [i, o, u] = [at(IN), at(OUT), at(TOP_UP)];
  if (u < Infinity && u <= i && u <= o) {
    // "Top up GoPay" dari aplikasi bank = uang keluar ke GoPay; di aplikasi e-wallet itu sendiri = saldo masuk.
    const next = TOP_UP.exec(x)![1]!;
    const target = brandOfName(next);
    if (target) return target === brand ? 'INCOME' : 'EXPENSE';
    if (WALLETS.includes(brand ?? '') && /^(?:rp|idr|berhasil|sukses|saldo|dari|sebesar|senilai)/i.test(next)) return 'INCOME';
  }
  return i === o ? (i === Infinity ? null : 'INCOME') : i < o ? 'INCOME' : 'EXPENSE';
}

const AMOUNT = /(?:rp|idr)\s*[-–]?\s*(\d[\d.,]*)(?![\d.,]|\s*(?:rb|ribu|jt|juta|k)\b)/gi;
// Kata tepat sebelum nominal: saldo dan potongan/batas bukan nominal transaksinya; biaya admin & cashback dipakai bila tidak ada nominal lain.
const BALANCE = /(isi |pengisian |penarikan |tarik |pencairan |top[ -]?up |ke |dari |terima |menerima |kirim |mengirim |transfer )?\b(?:saldo|balance)(?: (?!berkurang|bertambah|terpotong|dipotong|ditambah|sebesar|senilai|masuk)\S+){0,4}[ :]*$/i;
const CUT = /\b(?:hemat|diskon|potongan|voucher|kupon|poin|points?|promo|hingga|s\/d|up to|raih|menangkan|dapatkan|minimal|min|maksimal|maks|mulai|limit|batas)(?: \S+)?[ :]*$/i;
// 'Saldo DANA Rp100.000 berhasil ditambahkan' justru transaksinya.
const ADDED = /^\s*(?:(?:telah|sudah|udah|berhasil|sukses) )*(?:ditambahkan|masuk|diterima|terkirim)\b/i;
// Harga barang ("Harga emas hari ini Rp2.400.000", "Rp2.350.000/gram") bukan uang yang berpindah.
const PRICE = /\bharga(?: \S+){0,3}[ :]*$/i;
const PER_UNIT = /^\s*(?:\/|per )\s*(?:gr|gram|unit|lot|lembar)\b/i;
const SIDE = /\b(?:biaya (?:admin\w*|layanan|transaksi|transfer)|admin|cashback)(?: \S+)?[ :]*$/i;

function amountIn(x: string): { main?: number; side?: number } {
  let side: number | undefined;
  for (const m of x.matchAll(AMOUNT)) {
    const n = parseMoney(m[1]!.replace(/[.,]+$/, ''));
    const before = x.slice(0, m.index);
    const after = x.slice(m.index + m[0].length);
    const balance = BALANCE.exec(before);
    if (!n || PRICE.test(before) || PER_UNIT.test(after) || (balance && !balance[1] && !ADDED.test(after)) || CUT.test(before)) continue;
    if (!SIDE.test(before)) return { main: n };
    side ??= n;
  }
  return { side };
}

const NAME_END = 'berhasil|sebesar|senilai|sejumlah|pada|tgl|tanggal|telah|sudah|udah|masuk|sukses|via|dengan|pakai|menggunakan|melalui|lewat|saat|jam|pukul|untuk|dari|successful\\w*|on|using|for|from|dibayar\\w*|di kategori|diterima|was|is|has';
const NOT_NAME = 'kategori|category|aplikasi|sini|mana|kamu|anda|kami|siapa\\w*|rekening|akun|saldo|pembayaran|pembelian|tagihan|transaksi|qris|berhasil|sukses|telah|sudah|sebesar|senilai|your|the';

/** Nama toko/orang sesudah kata tertentu ("ke", "dari", …), tanpa nomor rekening di depannya. */
function nameAfter(after: string, x: string): string | null {
  const end = after.startsWith('dari') ? `${NAME_END}|ke|di|to|at` : NAME_END;
  const skip = 'rekening|rek|akun|saldo|nomor|no|va|atas nama|pembayaran|pembelian|tagihan|\\d[\\dx*-]{3,}';
  const re = new RegExp(`\\b(?:${after}) (?:(?:${skip}) )*(?!(?:${NOT_NAME})\\b|(?:rp|idr) ?\\d)([a-z0-9&'*][^,]{1,80}?)(?= (?:(?:${end})\\b|(?:rp|idr) ?\\d)|\\s*,|$)`, 'i');
  const name = re.exec(x)?.[1]?.trim();
  return name && !/^[\dx*\s-]+$/i.test(name) ? name : null;
}

/** null bila notifikasi bukan transaksi (promo, OTP, gagal, tanpa nominal). */
export function parseBankNotif(n: RawNotif): NotifGuess | null {
  const brand = brandForPackage(n.pkg);
  const title = sentencesOf(n.title);
  const parts = [...title, ...sentencesOf(n.text)];
  const all = parts.join('. ');
  if (SECRET.test(all) || (FAILED.test(all) && !REFUND.test(all))) return null;
  const isTx = (x: string) => TX.test(x) || IN.test(x) || OUT.test(x);
  if (!isTx(all)) return null;

  const isOffer = (x: string) => OFFER.test(x) && !DONE.test(x);
  const offers = parts.some(isOffer);
  const investTitle = title.some((x) => INVEST.test(x));
  // Status bisa jadi judul atau kalimat pendek sendiri: "Transaksi Berhasil. Beli emas Rp20.000".
  const settled = [...title, ...parts.filter((x) => x.split(' ').length <= 3)].some((x) => SETTLED.test(x));
  let main: { amount: number; x: string } | undefined;
  let side: typeof main;
  for (const x of parts) {
    if (NOT_YET.test(x) || isOffer(x) || (FAILED.test(x) && !REFUND.test(x))) continue;
    // "Rp50.000 untuk kamu" di tengah iklan: tanpa kata transaksi di kalimatnya sendiri, jangan dipercaya.
    if (offers && !isTx(x)) continue;
    if ((investTitle || INVEST.test(x)) && !settled && !SETTLED.test(x)) continue;
    const a = amountIn(x);
    if (a.main) {
      main = { amount: a.main, x };
      break;
    }
    if (a.side && DONE.test(x)) side ??= { amount: a.side, x };
  }
  const hit = main ?? side;
  if (!hit) return null;

  const weak = /\b(?:dari|from)\b/i.test(hit.x) && !/\b(?:ke|di|untuk|kepada|to|at)\b/i.test(hit.x) ? 'INCOME' : 'EXPENSE';
  if (TO_OWN.test(hit.x) && FROM_OWN.test(hit.x)) return null;
  const sold = !BUYER.test(all) && parts.some((x) => PAID_IN.test(x));
  let type = sold ? 'INCOME' : (directionOf([...title, hit.x].join('. '), brand) ?? directionOf(all, brand) ?? weak);
  if (type === 'EXPENSE') {
    // "Transfer Rp25.000 dari Rina ke Kantong Utama", "Pembayaran Rp25.000 dari Andi berhasil": orang lain yang membayar.
    const from = nameAfter('dari|from', hit.x);
    const paidBy = weak === 'INCOME' && !BUYER.test(all) && !/^(?:kartu|tabungan|kantong|limit|paylater|card)\b/i.test(from ?? '');
    if (from && !brandOfName(from) && (TO_OWN.test(hit.x) || paidBy)) type = 'INCOME';
  }
  // "Transfer dari BCA ke GoPay" di aplikasi GoPay: uangnya masuk.
  if (type === 'EXPENSE' && brand && brandOfName(nameAfter('ke|kepada|to', hit.x)) === brand) {
    const from = brandOfName(nameAfter('dari|from', hit.x));
    if (from && from !== brand) type = 'INCOME';
  }

  const rest = parts.filter((x) => x !== hit.x && !isOffer(x));
  const find = (after: string, from: string[]) => from.map((x) => nameAfter(after, x)).find(Boolean) ?? null;
  const who =
    type === 'INCOME'
      ? (find('dari|from', [hit.x, ...rest]) ?? (sold ? nameAfter('di|at', hit.x) : null))
      : (find('ke|kepada|di|to|at|untuk', [hit.x, ...title]) ?? find('ke|kepada', rest) ?? nameAfter('pembayaran|pembelian|tagihan|top[ -]?up|isi (?:saldo|ulang)', hit.x));
  const other = brandOfName(who);
  const counterpart = who?.split(/\batas nama /i).pop()?.slice(0, 40).trim() || null;
  const hint = /\b(?:kategori|category)\s+([^.,\n]{2,40}?)(?:\s+(?:pada|tgl|tanggal|on)\b|[.,\n]|$)/i.exec(all)?.[1]?.trim() ?? null;
  return { brand, type, amount: hit.amount, counterpart, otherBrand: other && other !== brand ? other : null, hint };
}

type Side = Pick<NotifGuess, 'amount' | 'brand'> & { type: string; at: number } & Partial<Pick<NotifGuess, 'counterpart' | 'otherBrand'>>;

/** Pasangan notifikasi dua aplikasi untuk satu transfer antar-akun sendiri: keluar dari A dan masuk ke B, nominal sama. */
export function isTransferPair(a: Side, b: Side) {
  if (a.type === b.type || a.amount !== b.amount || !a.brand || !b.brand || a.brand === b.brand) return false;
  const gap = Math.abs(a.at - b.at);
  if (a.otherBrand || b.otherBrand) return (a.otherBrand ?? b.brand) === b.brand && (b.otherBrand ?? a.brand) === a.brand && gap <= 30 * 60_000;
  // Tanpa nama bank di kedua sisi, nominal yang sama bisa kebetulan: waktunya harus berdekatan dan namanya, bila ada, sama.
  const [x, y] = [a, b].map((s) => s.counterpart?.toLowerCase().match(/[a-z]{3,}/)?.[0]);
  return gap <= 10 * 60_000 && (!x || !y || x === y);
}

export type Detected = NotifGuess & { id: string; pkg: string; at: number; date: string; time: string; raw: string };
/** Riwayat untuk diagnosa: notifikasi bank/e-wallet yang sampai ke Rupialog dan hasil bacanya. */
export type NotifLog = { pkg: string; title: string; text: string; at: number; result: 'saved' | 'skipped' | 'dupe' | 'paired' };

/** Masukkan notifikasi baru (urut waktu) ke daftar transaksi terdeteksi. Daftar yang lama tidak diubah di tempat. */
export function addNotifs(raw: RawNotif[], items: Detected[], log: NotifLog[]): { items: Detected[]; log: NotifLog[] } {
  for (const n of raw) {
    const g = parseBankNotif(n);
    const text = n.text.slice(0, 300);
    const id = `${n.pkg}:${n.at}:${g?.amount}`;
    // Aplikasi bank sering mengirim ulang notifikasi yang sama; dua pembayaran kembar yang asli berselang lebih lama.
    const dupe = items.some((i) => i.id === id) || log.some((l) => l.pkg === n.pkg && l.title === n.title && l.text === text && Math.abs(l.at - n.at) < 2 * 60_000);
    const mate = g && !dupe ? items.find((i) => isTransferPair(i, { ...g, at: n.at })) : undefined;
    log = [{ pkg: n.pkg, title: n.title, text, at: n.at, result: !g ? ('skipped' as const) : dupe ? ('dupe' as const) : mate ? ('paired' as const) : ('saved' as const) }, ...log].slice(0, 20);
    if (!g || dupe) continue;
    const line = `${n.title} — ${n.text}`;
    if (mate) {
      const out = mate.type === 'EXPENSE' ? { otherBrand: g.brand } : { type: g.type, brand: g.brand, otherBrand: mate.brand, counterpart: g.counterpart ?? mate.counterpart };
      items = items.map((i) => (i === mate ? { ...mate, ...out, raw: `${mate.raw}\n${line}`.slice(0, 400) } : i));
      continue;
    }
    const d = new Date(n.at || Date.now());
    items = [{ ...g, id, pkg: n.pkg, at: n.at, date: todayJakarta(d), time: nowTimeJakarta(d), raw: line.slice(0, 300) }, ...items].slice(0, 50);
  }
  return { items, log };
}

// Tebakan kategori dari nama toko/tujuan. Nilainya nama kategori bawaan; dipakai hanya bila pengguna punya kategori itu.
const EXPENSE_WORDS: [RegExp, string][] = [
  [/kopi|coffee|cafe|kafe|resto|warung|makan|bakso|mie|ayam|sate|food|mcd|kfc|starbucks|janji jiwa|kenangan|chatime|pizza|burger|roti|bakery|martabak/i, 'Makanan dan Minuman'],
  [/indomaret|alfamart|alfamidi|superindo|hypermart|transmart|lotte ?mart|giant|hero|sayur|pasar|minimarket|grocer|sembako/i, 'Kebutuhan Pokok'],
  [/gojek|go-?ride|go-?car|grab|maxim|bluebird|\bkai\b|krl|commuter|\bmrt\b|transjakarta|\btol\b|parkir|pertamina|shell|spbu|bensin|\bbbm\b|traveloka|tiket\.com/i, 'Transportasi'],
  [/\bpln\b|listrik|pdam|indihome|biznet|first ?media|myrepublic|telkomsel|indosat|\bim3\b|\bxl\b|axis|smartfren|pulsa|paket data|token|bpjs/i, 'Tagihan dan Utilitas'],
  [/apotek|kimia farma|klinik|rumah sakit|\brs\b|dokter|halodoc|\bk24\b|guardian|century/i, 'Kesehatan'],
  [/netflix|spotify|youtube|disney|vidio|bioskop|\bcgv\b|\bxxi\b|steam|playstation|game|tokopedia|shopee|lazada|blibli|tiktok/i, 'Hiburan dan Lifestyle'],
  [/zakat|infaq|infak|sedekah|donasi|kitabisa|masjid|gereja/i, 'Sosial dan Ibadah'],
  [/sekolah|kuliah|kampus|kursus|\bspp\b|ruangguru|gramedia/i, 'Pendidikan'],
  [/\bkos\b|\bkost\b|sewa|kontrakan|apartemen|\bipl\b/i, 'Tempat Tinggal'],
  [/asuransi|cicilan|angsuran|pinjaman|paylater|reksadana|bibit|ajaib|biaya admin/i, 'Keuangan'],
];
const INCOME_WORDS: [RegExp, string][] = [
  [/gaji|payroll|salary/i, 'Gaji'],
  [/bonus|\bthr\b|insentif/i, 'Bonus'],
  [/komisi|fee/i, 'Komisi'],
  [/bunga|dividen|reksadana|imbal hasil/i, 'Investasi'],
  [/cashback|refund|pengembalian|hadiah/i, 'Pendapatan lainnya'],
];

const CARD = '(?:e-?toll?|kartu tol|e-?money|flazz|brizzi|tap ?cash)';
const FILL = '(?:top[ -]?up|isi (?:saldo|ulang)|pengisian)';
/** Mengisi kartu tol (bukan belanja memakai kartunya). */
const ETOLL = new RegExp(`\\b${FILL}\\b.*\\b${CARD}\\b|\\b${CARD}\\b.*\\b${FILL}\\b|\\b(?:untuk|pembelian) (?:e-?toll?|kartu tol)\\b`, 'i');
export const ETOLL_NAME = 'Top up e-toll';
export const isEtollTopUp = (d: { type: string; raw?: string }) => d.type === 'EXPENSE' && ETOLL.test(d.raw ?? '');

type Cat = { id: string; name: string; type: string; subcategories?: { id: string; name: string }[] };
const norm = (x: string) => x.toLowerCase().replace(/&/g, 'dan').replace(/[^a-z0-9]+/g, ' ').trim();

/** Kategori (dan subkategori) dari petunjuk aplikasi bank atau kata kunci nama toko. null bila tidak yakin. */
export function guessCategory(g: Pick<NotifGuess, 'type' | 'counterpart' | 'hint'> & { raw?: string }, cats: Cat[]): { categoryId: string; subcategoryId: string | null } | null {
  const own = cats.filter((c) => c.type === g.type);
  const byName = (name: string) => {
    const n = norm(name);
    if (!n) return null;
    for (const c of own) {
      const sub = c.subcategories?.find((x) => norm(x.name) === n);
      if (sub) return { categoryId: c.id, subcategoryId: sub.id };
    }
    const c = own.find((x) => norm(x.name) === n) ?? own.find((x) => norm(x.name).includes(n) || n.includes(norm(x.name)));
    return c ? { categoryId: c.id, subcategoryId: null } : null;
  };
  if (isEtollTopUp(g)) return byName(ETOLL_NAME) ?? byName('Transportasi');
  if (g.hint && !/^transfer/i.test(g.hint)) {
    const hit = byName(g.hint);
    if (hit) return hit;
  }
  const text = `${g.counterpart ?? ''} ${g.hint ?? ''}`;
  const rule = (g.type === 'INCOME' ? INCOME_WORDS : EXPENSE_WORDS).find(([re]) => re.test(text));
  return rule ? byName(rule[1]) : null;
}

/**
 * Draf yang belum dicatat dibaca ulang dari teksnya, supaya perbaikan pembaca juga berlaku untuk yang sudah terlanjur masuk.
 * Yang sudah digabung (dua baris) atau kini tidak dikenali dibiarkan apa adanya.
 */
export function rereadDetected(items: Detected[]): Detected[] {
  let out: Detected[] = [];
  for (const i of [...items].sort((a, b) => a.at - b.at)) {
    const cut = i.raw.indexOf(' — ');
    const next = cut < 0 || i.raw.includes('\n') ? out : addNotifs([{ pkg: i.pkg, title: i.raw.slice(0, cut), text: i.raw.slice(cut + 3), at: i.at }], out, []).items;
    out = next === out ? [i, ...out] : next;
  }
  return out;
}
