// Jenis file dan aplikasi yang membukanya.
import { splitExt } from './core.js';
import { AKHIRAN, namaTeks } from './teks-jenis.js';

export const KINDS = {
  folder: { label: 'Folder', icon: 'folder', color: '#d99a2b' },
  doc: { label: 'Dokumen', icon: 'file-text', color: '#2f6bd0', app: 'doc' },
  sheet: { label: 'Spreadsheet', icon: 'table-2', color: '#1c8a57', app: 'sheet' },
  slide: { label: 'Presentasi', icon: 'presentation', color: '#d9622b', app: 'slide' },
  docx: { label: 'Dokumen Word', icon: 'file-text', color: '#2f6bd0', app: 'documents' },
  xlsx: { label: 'Excel', icon: 'table-2', color: '#1c8a57', app: 'spreadsheet' },
  pptx: { label: 'Presentasi PowerPoint', icon: 'presentation', color: '#d9622b', app: 'presentation' },
  papan: { label: 'Papan tulis', icon: 'pen-tool', color: '#0f7c8a', app: 'whiteboard' },
  text: { label: 'Teks', icon: 'notebook-text', color: '#8a7a2e', app: 'text' },
  pdf: { label: 'PDF', icon: 'file-type', color: '#c23b3b', app: 'pdf' },
  board: { label: 'Papan tulis', icon: 'pen-tool', color: '#0f7c8a', app: 'board' },
  ebook: { label: 'Ebook', icon: 'book-open', color: '#9a5b13', app: 'ebook' },
  komik: { label: 'Komik', icon: 'book-open', color: '#b5427e', app: 'halaman' },
  djvu: { label: 'DjVu', icon: 'scan', color: '#5b6b2f', app: 'halaman' },
  image: { label: 'Gambar', icon: 'image', color: '#7a4fc4', app: 'view' },
  foto: { label: 'Proyek foto', icon: 'camera', color: '#8a3fa0', app: 'foto' }, proyekvideo: { label: 'Proyek video', icon: 'clapperboard', color: '#c2571b', app: 'video' },
  video: { label: 'Video', icon: 'film', color: '#b5427e', app: 'view' },
  audio: { label: 'Audio', icon: 'music', color: '#b5427e', app: 'view' },
  zip: { label: 'Arsip', icon: 'file-archive', color: '#6b7472' },
  lnk: { label: 'Pintasan', icon: 'folder', color: '#d99a2b' },
  other: { label: 'File', icon: 'file', color: '#6b7472' },
};
const EXT = {
  doc: 'mdoc', sheet: 'msheet', slide: 'mslide', board: 'mboard', docx: 'docx docm dotx', xlsx: 'xlsx xlsm xltx csv tsv', pptx: 'pptx ppsx potx pptm', papan: 'papan', text: AKHIRAN.join(' '),
  pdf: 'pdf', ebook: 'epub mobi azw azw3 kf8 prc', komik: 'cbz cbr cb7 cbt', djvu: 'djvu djv', image: 'png jpg jpeg gif webp bmp avif', foto: 'photo psd psb tif tiff', proyekvideo: 'video', video: 'mp4 webm mov', audio: 'mp3 wav ogg m4a', zip: 'zip rar 7z tar gz tgz',
};
const map = {};
for (const [k, v] of Object.entries(EXT)) v.split(' ').forEach((e) => { map[e] = k; });
export const kindOf = (n) => (n.kind === 'folder' ? 'folder' : n.to && n.toKind === 'folder' ? 'lnk' : map[splitExt(n.name)[1]] || (namaTeks(n.name) ? 'text' : 'other'));
export const isPack = (n) => n.kind === 'file' && /\.(aep|meja)$/i.test(n.name);
export const meta = (n) => KINDS[kindOf(n)];
/** Nama yang ditampilkan: ekstensi milik ekoffice disembunyikan. */
export const label = (n) => (n.kind === 'file' ? n.name.replace(/\.(mdoc|msheet|mslide|mboard|papan)$/i, '') : n.name);
export const hiddenExt = (n) => (n.kind === 'file' && /\.(mdoc|msheet|mslide|mboard|papan)$/i.exec(n.name)?.[0]) || '';
