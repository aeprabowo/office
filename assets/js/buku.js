// Membuka semua jenis file yang bisa dibaca sebagai buku. Hasilnya susunan buku yang sama dengan EPUB.
import { read, splitExt } from './core.js';
import { kindOf } from './types.js';
import * as E from './epub.js';

export const asliEpub = (n) => splitExt(n.name)[1] === 'epub';
const KINDLE = /^(mobi|azw|azw3|kf8|prc)$/;
export async function buka(n, blob) {
  const x = splitExt(n.name)[1];
  if (x === 'epub') return E.open(blob);
  if (KINDLE.test(x)) return (await import('./kindle.js')).open(blob);
  return (await import('./ebook-ubah.js')).susun(n, blob);
}

/** File yang bisa dijadikan EPUB. */
export const jadiEbook = (n) => n.kind === 'file' && !n.to && (['doc', 'docx', 'pptx', 'xlsx', 'pdf'].includes(kindOf(n)) || /\.(txt|md|html?)$/i.test(n.name));
/** File di folder asli perangkat (dev) dibaca langsung dari tempatnya. */
export const isiFile = async (n) => (n.dev ? (await import('./folder.js')).ambil(n) : (await read(n.id)).blob);
export const bukaHasil = async (x) => (x.dev ? (await import('./folder.js')).buka(x) : (await import('./apps.js')).openNode(x));
/** Pilihan "Ubah ebook menjadi" untuk satu file, tanpa membukanya dulu. */
export const pilihan = (n) => {
  const k = kindOf(n), x = splitExt(n.name)[1];
  const l = k === 'komik' ? [['cbz', 'Komik CBZ'], ['pdf', 'PDF'], ['epub', 'Ebook EPUB']] : k === 'djvu' ? [['pdf', 'PDF'], ['epub', 'Ebook EPUB (teksnya)'], ['docx', 'Dokumen Word (teksnya)'], ['txt', 'Teks biasa']]
    : [['epub', 'Ebook EPUB'], ['docx', 'Dokumen Word'], ['pdf', 'Cetak atau simpan PDF'], ['html', 'Halaman web'], ['txt', 'Teks biasa']];
  return l.filter(([t]) => t !== x);
};
export async function ubah(n, to) {
  const blob = await isiFile(n);
  if (/^(komik|djvu)$/.test(kindOf(n))) { const H = await import('./halaman-isi.js'), s = await H.buka(n, blob); try { return await H.ubah(s, n, to); } finally { s.tutup(); } }
  return (await import('./ebook-ubah.js')).fromEpub(await buka(n, blob), n, to);
}
