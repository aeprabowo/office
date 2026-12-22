// Mengenali jenis file dari isinya, untuk file yang namanya tidak punya akhiran atau akhirannya salah.
import { splitExt } from './core.js';
import { kindOf } from './types.js';
import { entries } from './aksi.js';

const GAMBAR = /\.(jpe?g|png|gif|webp|avif|bmp)$/i;
/** Akhiran yang cocok dengan isi file, atau null bila tidak dikenal. */
export async function jenisIsi(blob) {
  const u = new Uint8Array(await blob.slice(0, 4096).arrayBuffer()), s = String.fromCharCode(...u), di = (o, t) => s.startsWith(t, o);
  if (s.slice(0, 1024).includes('%PDF-')) return 'pdf';
  if (di(0, 'AT&TFORM')) return 'djvu';
  if (di(60, 'BOOKMOBI')) return 'mobi';
  if (di(0, '\x89PNG')) return 'png'; if (di(0, '\xff\xd8\xff')) return 'jpg'; if (di(0, 'GIF8')) return 'gif'; if (di(0, 'RIFF') && di(8, 'WEBP')) return 'webp';
  if (di(0, 'PK\x03\x04') || di(0, 'Rar!')) {
    if (s.slice(30, 120).includes('mimetypeapplication/epub+zip')) return 'epub';
    let l; try { l = (await entries(blob, 'x')).filter((f) => !f.dir).map((f) => f.name); } catch { return null; }
    const ada = (n) => l.includes(n); if (ada('META-INF/container.xml') && l.some((n) => /\.opf$/i.test(n))) return 'epub';
    if (ada('word/document.xml')) return 'docx'; if (ada('xl/workbook.xml')) return 'xlsx'; if (ada('ppt/presentation.xml')) return 'pptx';
    const isi = l.filter((n) => !/(^|\/)(__MACOSX\/|\.|thumbs\.db$)/i.test(n)); return isi.length && isi.every((n) => GAMBAR.test(n) || /\.(xml|txt|nfo)$/i.test(n)) && isi.some((n) => GAMBAR.test(n)) ? (di(0, 'PK') ? 'cbz' : 'cbr') : null;
  }
  if (!u.length || /[\0-\x08\x0e-\x1a\x1c-\x1f]/.test(s)) return null;
  try { new TextDecoder('utf-8', { fatal: true }).decode(u, { stream: true }); } catch { return null; }
  return /^\s*(<!doctype html|<html[\s>])/i.test(s.replace(/^\xef\xbb\xbf/, '')) ? 'html' : 'txt';
}
/** Nama dengan akhiran yang benar bila akhiran sekarang tidak dikenal. Akhiran asing yang wajar tidak dikira teks. */
export async function namaBenar(name, blob) {
  if (kindOf({ kind: 'file', name }) !== 'other' || /\.(aep|meja)$/i.test(name)) return name;
  const x = await jenisIsi(blob), wajar = /^[a-z][a-z0-9]{0,7}$/.test(splitExt(name)[1]);
  return !x || (wajar && /^(txt|html)$/.test(x)) ? name : `${name}.${x}`;
}
