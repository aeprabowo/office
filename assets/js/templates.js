// Isi awal file baru dan templat surat, lembar kerja, dan presentasi.
import { state } from './core.js';
import { newSlide } from './slide.js';

const today = () => new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
/* dokumen */
const t = (text, ...m) => (text ? [{ type: 'text', text, ...(m.length ? { marks: m.map((x) => ({ type: x })) } : {}) }] : []);
const p = (text, al, ...m) => ({ type: 'paragraph', attrs: { textAlign: al || null }, content: Array.isArray(text) ? text : t(text, ...m) });
const hd = (level, text, al) => ({ type: 'heading', attrs: { level, textAlign: al || null }, content: t(text) });
const cell = (x, head, w) => ({ type: head ? 'tableHeader' : 'tableCell', attrs: { colspan: 1, rowspan: 1, colwidth: w ? [w] : null }, content: [p(x)] });
const table = (rows, ws = []) => ({ type: 'table', content: rows.map((r, i) => ({ type: 'tableRow', content: r.map((c, j) => cell(c, !i, ws[j])) })) });
const list = (type, items) => ({ type, content: items.map((x) => ({ type: 'listItem', content: [p(x)] })) });
const doc = (content, page = {}) => ({ v: 1, page: { size: 'A4', land: false, m: [25, 25, 25, 25], font: 'Arial', pt: 11, ...page }, content: { type: 'doc', content } });
const hr = { type: 'horizontalRule' };
const kop = [p('NAMA PERUSAHAAN', 'center', 'bold'), p('Alamat lengkap · Telepon · Email', 'center'), hr];

/* spreadsheet */
const RP = '"Rp"#,##0', G = '#0e6b5c';
const line = { s: 1, cl: { rgb: '#b9c4c1' } }, bd = { t: line, b: line, l: line, r: line };
const ST = { judul: { fs: 16, bl: 1 }, kepala: { bl: 1, bg: { rgb: G }, cl: { rgb: '#ffffff' }, ht: 2, vt: 2, bd }, isi: { bd }, tengah: { bd, ht: 2 }, rp: { bd, n: { pattern: RP } }, tot: { bl: 1, bd, n: { pattern: RP }, bg: { rgb: '#e3efec' } }, ket: { cl: { rgb: '#5f6b69' } }, tebal: { bl: 1 }, pct: { bd, ht: 2, n: { pattern: '0%' } } };
const v = (x, s) => (typeof x === 'string' && x[0] === '=' ? { f: x, s } : x == null ? { s } : { v: x, t: typeof x === 'number' ? 2 : 1, s });
const book = (name, cells, widths, extra = {}) => ({ id: 'buku', name: 'Buku', styles: ST, sheetOrder: ['s1'], sheets: { s1: { id: 's1', name, rowCount: 200, columnCount: 26, defaultColumnWidth: 88, defaultRowHeight: 24, cellData: cells, columnData: Object.fromEntries(widths.map((w, i) => [i, { w }])), ...extra } } });
const freeze = (y, x = 0) => ({ xSplit: x, ySplit: y, startRow: y, startColumn: x || -1 });
const rowOf = (a) => Object.fromEntries(a.map((x, i) => [i, x]).filter((x) => x[1]));

function invoice() {
  const c = { 0: rowOf([v('INVOICE', 'judul')]), 1: rowOf([v('Nama Perusahaan', 'tebal')]), 2: rowOf([v('Alamat · Telepon · Email', 'ket')]), 4: rowOf([v('Nomor', 'ket'), v('INV-001'), null, v('Kepada', 'ket'), v('Nama pelanggan')]), 5: rowOf([v('Tanggal', 'ket'), v(today()), null, v('Alamat', 'ket'), v('')]), 7: rowOf(['No', 'Uraian', 'Jumlah', 'Harga satuan', 'Total'].map((x) => v(x, 'kepala'))) };
  for (let i = 0; i < 10; i++) c[8 + i] = rowOf([v(i + 1, 'tengah'), v(i ? null : 'Contoh barang atau jasa', 'isi'), v(i ? null : 2, 'tengah'), v(i ? null : 150000, 'rp'), v(`=C${9 + i}*D${9 + i}`, 'rp')]);
  c[18] = { 3: v('Subtotal', 'tot'), 4: v('=SUM(E9:E18)', 'tot') }; c[19] = { 1: v('Isi persentase PPN di kolom C bila dikenakan', 'ket'), 2: v(0, 'pct'), 3: v('PPN', 'tot'), 4: v('=E19*C20', 'tot') }; c[20] = { 3: v('Total', 'tot'), 4: v('=E19+E20', 'tot') };
  c[22] = rowOf([v('Pembayaran ke: nama bank, nomor rekening, atas nama', 'ket')]);
  return book('Invoice', c, [70, 290, 80, 130, 140]);
}
function budget() {
  const B = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'], L = (i) => String.fromCharCode(65 + i);
  const c = { 0: rowOf([v('Anggaran ' + new Date().getFullYear(), 'judul')]), 2: rowOf(['Pos', ...B, 'Total'].map((x) => v(x, 'kepala'))) };
  const put = (r, name) => { c[r] = rowOf([v(name, 'isi'), ...B.map(() => v(null, 'rp')), v(`=SUM(B${r + 1}:M${r + 1})`, 'tot')]); };
  ['Penjualan', 'Pendapatan lain'].forEach((x, i) => put(3 + i, x));
  c[5] = rowOf([v('Total pendapatan', 'tot'), ...Array.from({ length: 13 }, (_, i) => v(`=SUM(${L(i + 1)}4:${L(i + 1)}5)`, 'tot'))]);
  ['Gaji', 'Sewa', 'Listrik, air, internet', 'Transportasi', 'Pemasaran', 'Lain-lain'].forEach((x, i) => put(6 + i, x));
  c[12] = rowOf([v('Total pengeluaran', 'tot'), ...Array.from({ length: 13 }, (_, i) => v(`=SUM(${L(i + 1)}7:${L(i + 1)}12)`, 'tot'))]);
  c[13] = rowOf([v('Sisa', 'tot'), ...Array.from({ length: 13 }, (_, i) => v(`=${L(i + 1)}6-${L(i + 1)}13`, 'tot'))]);
  return book('Anggaran', c, [190, ...B.map(() => 105), 125], { freeze: freeze(3, 1) });
}
function attendance() {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), days = new Date(y, m + 1, 0).getDate(), col = (i) => (i > 25 ? 'A' + String.fromCharCode(39 + i) : String.fromCharCode(65 + i));
  const off = { bd, ht: 2, bg: { rgb: '#f3dcd8' } }, c = { 0: rowOf([v('Daftar hadir ' + n.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }), 'judul')]), 1: rowOf([v('Isi H hadir, I izin, S sakit, A alpa. Kolom merah muda adalah Sabtu dan Minggu.', 'ket')]) };
  const D = Array.from({ length: days }, (_, i) => i + 1), we = (d) => [0, 6].includes(new Date(y, m, d).getDay()), a = col(2), b = col(1 + days);
  c[3] = rowOf([v('No', 'kepala'), v('Nama', 'kepala'), ...D.map((d) => v(d, 'kepala')), ...['H', 'I', 'S', 'A'].map((x) => v(x, 'kepala'))]);
  for (let r = 0; r < 20; r++) c[4 + r] = rowOf([v(r + 1, 'tengah'), v(null, 'isi'), ...D.map((d) => (we(d) ? { s: 'libur' } : v(null, 'tengah'))), ...['H', 'I', 'S', 'A'].map((x) => v(`=COUNTIF(${a}${5 + r}:${b}${5 + r},"${x}")`, 'tengah'))]);
  const k = book('Absensi', c, [44, 180, ...D.map(() => 32), 40, 40, 40, 40], { freeze: freeze(4, 2), columnCount: days + 10 });
  k.styles = { ...ST, libur: off };
  return k;
}
export const blank = (kind) => (kind === 'doc' ? doc([p('')]) : kind === 'sheet' ? book('Lembar1', {}, []) : { v: 1, theme: 'kertas', slides: [newSlide('judul')] });

export const TEMPLATES = [
  { kind: 'doc', name: 'Surat resmi', desc: 'Kop, nomor, perihal, dan tanda tangan', make: () => doc([...kop, p('Kota, ' + today(), 'right'), p('Nomor: 001/…/…/' + new Date().getFullYear()), p('Lampiran: -'), p([...t('Perihal: '), ...t('…', 'bold')]), p(''), p('Kepada Yth.'), p('Nama penerima', '', 'bold'), p('di tempat'), p(''), p('Dengan hormat,'), p('Sehubungan dengan …, bersama surat ini kami menyampaikan bahwa …', 'justify'), p('Demikian surat ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.', 'justify'), p(''), p('Hormat kami,'), p(''), p(''), p(state.prefs.name || 'Nama', '', 'bold'), p('Jabatan')], { size: 'F4', font: 'Times New Roman', pt: 12 }) },
  { kind: 'doc', name: 'Surat penawaran', desc: 'Penawaran harga dengan tabel barang', make: () => doc([...kop, p('Kota, ' + today(), 'right'), p('Kepada Yth. Nama pelanggan'), p([...t('Perihal: '), ...t('Penawaran harga', 'bold')]), p(''), p('Dengan hormat, berikut penawaran yang dapat kami berikan:'), table([['No', 'Uraian', 'Jumlah', 'Harga satuan', 'Total'], ['1', '', '', '', ''], ['2', '', '', '', ''], ['3', '', '', '', '']], [45, 230, 70, 120, 120]), hd(3, 'Ketentuan'), list('orderedList', ['Harga belum termasuk pajak.', 'Penawaran berlaku 14 hari sejak tanggal surat.', 'Pembayaran …']), p('Hormat kami,'), p(''), p(state.prefs.name || 'Nama', '', 'bold')]) },
  { kind: 'doc', name: 'Notulen rapat', desc: 'Peserta, pembahasan, dan tindak lanjut', make: () => doc([hd(1, 'Notulen rapat'), p([...t('Tanggal: ', 'bold'), ...t(today())]), p([...t('Tempat: ', 'bold')]), p([...t('Peserta: ', 'bold')]), hd(2, 'Agenda'), list('orderedList', ['', '']), hd(2, 'Pembahasan dan keputusan'), list('bulletList', ['', '']), hd(2, 'Tindak lanjut'), table([['Tugas', 'Penanggung jawab', 'Tenggat'], ['', '', ''], ['', '', ''], ['', '', '']])]) },
  { kind: 'sheet', name: 'Invoice', desc: 'Total dihitung otomatis, PPN bisa diisi', make: invoice },
  { kind: 'sheet', name: 'Anggaran tahunan', desc: 'Pendapatan dan pengeluaran 12 bulan', make: budget },
  { kind: 'sheet', name: 'Daftar hadir', desc: 'Absensi bulan ini dengan rekap H, I, S, A', make: attendance },
  { kind: 'slide', name: 'Proposal', desc: 'Enam slide: masalah, usulan, jadwal, biaya', make: () => { const s = (l, a, b, c) => { const x = newSlide(l), q = x.els.filter((e) => e.t === 'text'); [a, b, c].forEach((y, i) => { if (y != null && q[i]) q[i].text = y; }); return x; }; return { v: 1, theme: 'malam', slides: [s('judul', 'Judul proposal', `${state.prefs.name || ''} · ${today()}`), s('isi', 'Masalah', 'Apa yang terjadi sekarang\nSiapa yang terdampak\nBerapa kerugiannya'), s('isi', 'Usulan', 'Apa yang akan dilakukan\nMengapa cara ini dipilih\nHasil yang diharapkan'), s('dua', 'Jadwal', 'Tahap 1\nTahap 2', 'Tahap 3\nSelesai'), s('isi', 'Biaya', 'Rincian biaya\nTotal\nCara pembayaran'), s('bagian', 'Terima kasih')] }; } },
];
