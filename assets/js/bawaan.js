// Aplikasi default di komputer: memeriksa lewat file contoh, dan memandu mengaturnya.
// Halaman web tidak bisa membaca atau mengubah aplikasi default Windows. Yang bisa dibuktikan: file yang diklik dua kali benar-benar sampai ke ekoffice.
import { h, icon, namaku, state, guard, toast, dialog, download, when } from './core.js';
import { KINDS } from './types.js';
import { pasang, terbuka as jendelaAplikasi } from './pasang.js';

const KEY = 'eko-default', CONTOH = 'Cek aplikasi default', windows = /Windows/.test(navigator.userAgent);
const JENIS = [['docx', 'Word', 'docx'], ['xlsx', 'Excel', 'xlsx'], ['pptx', 'PowerPoint', 'pptx'], ['pdf', 'PDF', 'pdf'], ['epub', 'Ebook', 'ebook'], ['csv', 'Tabel CSV', 'xlsx'], ['txt', 'Teks', 'text'], ['png', 'Gambar PNG', 'image'], ['jpg', 'Gambar JPG', 'image']];
const baca = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const catat = (ext, ok) => { localStorage.setItem(KEY, JSON.stringify({ ...baca(), [ext]: { ok, at: Date.now() } })); dispatchEvent(new Event('bawaan')); };
const bisa = () => 'launchQueue' in window && 'LaunchParams' in window && 'files' in LaunchParams.prototype;
const li = (...x) => h('li', null, ...x), tebal = (t) => h('b', null, t);

async function contoh(ext) {
  if (/^(docx|xlsx|pptx)$/.test(ext)) { const r = await fetch(`editor/kosong/kosong.${ext}`); if (!r.ok) throw new Error('File contoh tidak bisa dimuat. Sambungkan ke internet, lalu coba lagi.'); return r.blob(); }
  if (ext === 'pdf') return new Blob(['%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n']);
  if (ext === 'png' || ext === 'jpg') { const c = h('canvas', { width: 320, height: 180 }), g = c.getContext('2d'); g.fillStyle = '#14432f'; g.fillRect(0, 0, 320, 180); return new Promise((ok) => c.toBlob(ok, ext === 'png' ? 'image/png' : 'image/jpeg')); }
  if (ext === 'epub') {
    const T = (t) => new Blob([t]), x = '<?xml version="1.0" encoding="UTF-8"?>';
    return (await import('./store.js')).zipFiles([['mimetype', T('application/epub+zip')], ['META-INF/container.xml', T(`${x}<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="buku.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`)],
      ['buku.opf', T(`${x}<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="i">cek</dc:identifier><dc:title>${CONTOH}</dc:title><dc:language>id</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="a" href="isi.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine><itemref idref="a"/></spine></package>`)],
      ['isi.xhtml', T(`${x}<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contoh</title></head><body><nav epub:type="toc"><ol><li><a href="isi.xhtml">File contoh</a></li></ol></nav></body></html>`)]]);
  }
  return new Blob([ext === 'csv' ? 'File,Guna\ncontoh,cek aplikasi default\n' : 'File contoh untuk mengecek aplikasi default. Boleh dihapus.\n']);
}
const nama = (ext) => JENIS.find((j) => j[0] === ext)?.[1] || ext;
const bukaPengaturan = () => h('a.b', { href: 'ms-settings:defaultapps' }, icon('external-link', 15), 'Buka pengaturan Windows');

/** Cara menjadikan default untuk satu jenis file. */
const pandu = (ext) => dialog({ title: `Jadikan default untuk .${ext}`, body: h('div', null, h('ol.langkah', null,
  li('Klik kanan file ', tebal(`${CONTOH}.${ext}`), ' di folder Unduhan.'), li('Pilih ', tebal('Buka dengan'), ', lalu ', tebal('Pilih aplikasi lain'), '.'), li('Pilih ', tebal(namaku()), ', lalu klik ', tebal('Selalu'), '.')),
h('p.mut', null, `${namaku()} tidak ada di daftar? Pastikan sudah terpasang di komputer ini, lalu tutup dan buka lagi ${namaku()} sekali.`), windows && h('p', null, bukaPengaturan()), windows && h('p.mut', null, `Di pengaturan itu, ketik .${ext} pada kotak pencarian jenis file, lalu pilih ${namaku()}.`)),
buttons: [{ label: 'Tutup' }, { label: 'Cek lagi', primary: true, value: true }] }).then((v) => v && cek(ext, true));

export const cek = guard(async (ext, ada) => {
  if (!ada) download(await contoh(ext), `${CONTOH}.${ext}`);
  const v = await dialog({ title: `Cek file .${ext}`, body: h('div.cekdef', null, h('ol.langkah', null, li(ada ? 'Buka folder Unduhan di File Explorer.' : 'File contoh sudah diunduh. Buka folder Unduhan di File Explorer.'), li(tebal('Klik dua kali'), ` file ${CONTOH}.${ext}.`)), h('p', null, `Bila ${namaku()} terbuka, artinya sudah menjadi default.`), h('p.mut', null, `Bila browser bertanya, izinkan ${namaku()} membuka file.`)),
    buttons: [ada && { label: 'Unduh lagi', value: 'unduh' }, { label: 'Terbuka di aplikasi lain', value: 'lain', primary: true }].filter(Boolean) });
  if (v === 'unduh') return cek(ext); if (v === 'lain') { catat(ext, false); await pandu(ext); }
});
/** File contoh sampai ke ekoffice. false: bukan file contoh, buka seperti biasa. */
export async function terbuka(file) {
  const ext = /^Cek aplikasi default(?: ?\(\d+\))?\.(\w+)$/i.exec(file)?.[1].toLowerCase(); if (!JENIS.some((j) => j[0] === ext)) return false;
  document.querySelector('.cekdef')?.closest('.dlg').done();
  dialog({ title: `File .${ext} sampai di ${namaku()}`, body: h('div', null, h('p', null, 'Bagaimana Anda membukanya tadi?'), h('p.mut', null, 'Windows tidak memberi tahu, jadi perlu ditanyakan.')),
    buttons: [{ label: 'Klik kanan, Hanya sekali', value: 'sekali' }, { label: 'Klik dua kali, atau Selalu', value: 'ya', primary: true }] }).then(guard(async (v) => {
    if (v === 'ya') { catat(ext, true); toast(`${namaku()} sudah menjadi default untuk ${nama(ext)} (.${ext})`, { long: true }); } else if (v) { catat(ext, false); await pandu(ext); }
  }));
  return true;
}
/** Isi Pengaturan > Aplikasi di komputer. */
export function panel(ulang) {
  if (!jendelaAplikasi() && !state.prefs.pwa) return [h('p', null, `Pasang dulu supaya ${namaku()} muncul di pilihan "Buka dengan" di File Explorer.`), h('button.b.pri', { onclick: async () => { await pasang(); ulang(); } }, icon('download', 16), `Pasang ${namaku()}`)];
  if (!bisa()) return [h('p', null, `Browser ini belum bisa menghubungkan file di komputer ke ${namaku()}. Pasang dan buka ${namaku()} dari Chrome atau Edge.`)];
  const isi = h('div.defl'), gambar = () => { const d = baca(); isi.replaceChildren(...JENIS.map(([ext, l, k]) => { const s = d[ext]; return h('div', null, h('span.defi', { style: `color:${KINDS[k].color}` }, icon(KINDS[k].icon, 18)), h('span', null, tebal(l), h('small', { class: s?.ok ? 'ya' : '' }, s ? `${s.ok ? 'Default' : 'Bukan default'}, dicek ${when(s.at).toLowerCase()}` : `.${ext}, belum dicek`)), h('button.b', { 'aria-label': `Cek ${l}`, onclick: () => cek(ext) }, s ? 'Cek lagi' : 'Cek')); })); };
  const segar = () => { if (isi.isConnected) return gambar(); removeEventListener('bawaan', segar); removeEventListener('storage', segar); };
  gambar(); addEventListener('bawaan', segar); addEventListener('storage', segar);
  return [h('p', null, `Klik Cek untuk memeriksa apakah file jenis itu terbuka di ${namaku()} saat diklik dua kali di File Explorer.`), isi, windows && h('p', null, bukaPengaturan()),
    h('p.mut', null, `Untuk sekali buka saja: klik kanan file, pilih Buka dengan, lalu ${namaku()}. Saat ${namaku()} meminta izin, klik Izinkan supaya perubahan tersimpan ke file aslinya.`), h('p.mut', null, 'Hasil di atas adalah hasil pengecekan terakhir. Windows tidak mengizinkan halaman web membaca atau mengganti aplikasi default secara langsung.')].filter(Boolean);
}
