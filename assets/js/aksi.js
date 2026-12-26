// Tindakan file yang dipakai bersama oleh desktop dan jendela File: urungkan, pintasan, arsip, latar, buka dengan.
import { h, get, post, read, changed, toast, dialog, guard, createFile, bus, state, setPrefs, pickFiles, shrinkImage, splitExt, promptBox, confirmBox } from './core.js';
import { kindOf, label } from './types.js';

/* ---------- urungkan ---------- */
const stack = [];
export const pushUndo = (name, run) => { stack.push({ name, run }); if (stack.length > 50) stack.shift(); };
export const undoLabel = () => stack.at(-1)?.name;
export const undo = guard(async () => { const x = stack.pop(); if (!x) return toast('Tidak ada yang bisa diurungkan'); await x.run(); changed(); toast('Diurungkan: ' + x.name); });
const trashAll = (ids) => () => post('trash', { ids });

/* ---------- membuat, menggandakan, pintasan ---------- */
export async function newFolder(parent, ask = true) {
  const v = ask ? await promptBox('Nama folder', 'Folder baru', 'Buat') : 'Folder baru'; if (!v) return;
  const { node } = await post('mkdir', { parent, name: v }); pushUndo('membuat folder', trashAll([node.id])); changed(); return node;
}
export async function duplicate(ns) {
  // file dari folder perangkat: salinannya tidak boleh masuk ke folder kerja yang tersembunyi
  if (ns.some((n) => n.luar)) { for (const n of ns) { const [b, x] = splitExt(n.name); await createFile(undefined, `${b} (salinan)${x ? '.' + x : ''}`, (await read(n.id)).blob); } return toast('Salinan dibuat'); }
  const r = await post('copy', { ids: ns.map((n) => n.id), parent: ns[0].parent }); pushUndo('menggandakan', trashAll(r.ids)); changed();
}
export async function shortcut(ns) { const l = []; for (const n of ns) l.push((await post('shortcut', { id: n.to || n.id, parent: n.parent })).node.id); pushUndo('membuat pintasan', trashAll(l)); changed(); }
export async function pasteInto(clip, parent) {
  if (!clip.ids.length) return;
  if (clip.cut) { await moveNodes(clip.ids, parent); clip.ids = []; } else { const r = await post('copy', { ids: clip.ids, parent }); pushUndo('menempel', trashAll(r.ids)); }
  changed();
}
export async function moveNodes(ids, parent) { const r = await post('move', { ids, parent }); if (r.from?.length) pushUndo('memindahkan', async () => { for (const [id, p] of r.from) await post('move', { ids: [id], parent: p }); }); }

/* ---------- arsip ---------- */
export const isArchive = (n) => n.kind === 'file' && /\.(zip|tar|tar\.gz|tgz|rar|7z)$/i.test(n.name);
export async function pack(ns, tar) {
  const { zip, tarball } = await import('./store.js'), ids = ns.map((n) => n.id), name = (ns.length === 1 ? (ns[0].kind === 'folder' ? ns[0].name : splitExt(ns[0].name)[0]) : 'Arsip') + (tar ? '.tar' : '.zip'), t = toast('Membuat arsip…', { sticky: true });
  try { const n = await createFile(ns[0].parent, name, await (tar ? tarball : zip)(ids)); pushUndo('membuat arsip', trashAll([n.id])); toast(`"${n.name}" dibuat`); } finally { t.close(); }
}
export async function unpack(n) {
  const t = toast('Mengekstrak…', { sticky: true });
  try {
    const files = await entries((await read(n.id)).blob, n.name); if (!files.length) throw new Error('Arsip ini kosong.');
    if (files.length > 5000) throw new Error('Arsip berisi lebih dari 5.000 file.');
    const { node: root } = await post('mkdir', { parent: n.parent, name: n.name.replace(/\.(zip|tar|tar\.gz|tgz|rar|7z)$/i, '') }), dirs = new Map([['', root.id]]);
    const dirOf = async (l) => { let k = ''; for (const x of l) { const p = k; k += '/' + x; if (!dirs.has(k)) dirs.set(k, (await post('mkdir', { parent: dirs.get(p), name: x })).node.id); } return dirs.get(k); };
    let done = 0;
    for (const f of files) {
      const l = f.name.split(/[\\/]+/).filter((x) => x && x !== '.' && x !== '..'); if (!l.length) continue;
      if (f.dir) { await dirOf(l); continue; }
      const name = l.pop(); await post('create', { parent: await dirOf(l), name, data: await f.data() }); if (++done % 20 === 0) t.text(`Mengekstrak… ${done}/${files.length}`);
    }
    pushUndo('mengekstrak', trashAll([root.id])); changed(); toast(`Diekstrak ke folder "${root.name}"`);
  } finally { t.close(); }
}
const through = (blob, kind) => new Response(blob.stream().pipeThrough(new DecompressionStream(kind))).blob();
/** RAR dan 7z dibuka dengan libarchive di latar belakang. */
async function lewatLibarchive(blob, name) {
  const { Archive } = await import('../vendor/libarchive.js'), w = new Worker(new URL('../vendor/libarchive.worker.js', import.meta.url), { type: 'module' });
  const gagal = new Promise((_, no) => { w.onerror = (e) => { e.preventDefault(); no(new Error('Pembaca arsip gagal dimuat. Periksa koneksi.')); }; });
  Archive.init({ getWorker: () => w });
  try {
    const main = async () => {
      const a = await Archive.open(new File([blob], name)); let kunci = false; try { kunci = await a.hasEncryptedData(); } catch { /* isinya tidak terbaca: pesan di bawah */ }
      if (kunci) throw new Error('Arsip ini dikunci kata sandi, belum bisa dibuka di sini.');
      const out = [], jalan = (o, p) => { for (const [k, v] of Object.entries(o)) if (v instanceof File) out.push({ name: p + k, data: async () => v }); else if (v) jalan(v, p + k + '/'); };
      let o; try { o = await a.extractFiles(); } catch (e) { console.error(e); throw new Error('Arsip ini rusak, dikunci kata sandi, atau memakai kompresi yang belum didukung.'); }
      jalan(o, ''); if (!out.length) throw new Error('Arsip ini kosong, rusak, atau dikunci kata sandi.');
      // RAR 5 selalu punya penutup. Bila tidak ada, filenya terpotong saat diunduh
      const u = new Uint8Array(await blob.arrayBuffer()), ekor = String.fromCharCode(...u.slice(-4096)); if (u[6] === 1 && u[0] === 0x52 && !ekor.includes('\x1d\x77\x56\x51')) out.kurang = true;
      return out;
    };
    return await Promise.race([main(), gagal]);
  } finally { w.terminate(); }
}
export async function entries(blob, name) {
  // jenis arsip dilihat dari isinya: banyak file .cbr yang sebenarnya ZIP, dan sebaliknya
  const awal = String.fromCharCode(...new Uint8Array(await blob.slice(0, 6).arrayBuffer())); if (awal.startsWith('Rar!') || awal.startsWith('7z\xbc\xaf')) return lewatLibarchive(blob, name);
  if (/\.(tar|tgz|tar\.gz|cbt)$/i.test(name) || String.fromCharCode(...new Uint8Array(await blob.slice(257, 262).arrayBuffer())) === 'ustar') {
    if (awal.startsWith('\x1f\x8b')) blob = await through(blob, 'gzip');
    const out = [], dec = new TextDecoder(); let at = 0, long = '';
    while (at + 512 <= blob.size) {
      const b = new Uint8Array(await blob.slice(at, at + 512).arrayBuffer()), str = (o, n) => dec.decode(b.subarray(o, o + n)).replace(/\0[\s\S]*$/, ''); if (!b[0]) break;
      const size = parseInt(str(124, 12).trim() || '0', 8), type = str(156, 1), pre = /^ustar/.test(str(257, 5)) ? str(345, 155) : '', from = at + 512, part = blob.slice(from, from + size);
      let nm = long || (pre ? pre + '/' : '') + str(0, 100); at = from + Math.ceil(size / 512) * 512;
      if (type === 'L') { long = dec.decode(await part.arrayBuffer()).replace(/\0[\s\S]*$/, ''); continue; }
      if (type === 'x') { long = /\d+ path=(.*)\n/.exec(dec.decode(await part.arrayBuffer()))?.[1] || ''; continue; }
      long = ''; if (type === '5' || nm.endsWith('/')) out.push({ name: nm, dir: true }); else if (type === '0' || type === '') out.push({ name: nm, data: async () => new Blob([part]) });
    }
    return out;
  }
  const bad = () => new Error('Arsip zip ini rusak atau tidak didukung.'), tail = new Uint8Array(await blob.slice(Math.max(0, blob.size - 66000)).arrayBuffer()), tv = new DataView(tail.buffer);
  let e = tail.length - 22; while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw bad();
  const count = tv.getUint16(e + 10, true), dirAt = tv.getUint32(e + 16, true), u = new Uint8Array(await blob.slice(dirAt, dirAt + tv.getUint32(e + 12, true)).arrayBuffer()), v = new DataView(u.buffer), out = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > u.length || v.getUint32(p, true) !== 0x02014b50) throw bad();
    const flag = v.getUint16(p + 8, true), how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), raw = u.slice(p + 46, p + 46 + nl);
    if (flag & 1) throw new Error('Arsip ini dikunci kata sandi, belum bisa diekstrak di sini.');
    let nm; try { nm = new TextDecoder('utf-8', { fatal: true }).decode(raw); } catch { nm = new TextDecoder('windows-1252').decode(raw); }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (nm.endsWith('/')) { out.push({ name: nm, dir: true }); continue; }
    out.push({ name: nm, data: async () => { const hd = new DataView(await blob.slice(at, at + 30).arrayBuffer()), from = at + 30 + hd.getUint16(26, true) + hd.getUint16(28, true), part = blob.slice(from, from + size); if (how === 0) return new Blob([part]); if (how === 8) return new Blob([await through(part, 'deflate-raw')]); throw bad(); } });
  }
  return out;
}

/* ---------- buka dengan ---------- */
const WITH = { documents: ['Dokumen', 'file-text'], spreadsheet: ['Spreadsheet', 'table-2'], presentation: ['Presentasi', 'presentation'], pdf: ['Editor PDF', 'file-pen'], pdflama: ['Editor PDF ringan', 'file-pen'], text: ['Editor teks', 'notebook-text'], view: ['Penampil', 'eye'], foto: ['Editor foto', 'camera'], video: ['Editor video', 'clapperboard'], ebook: ['Baca sebagai ebook', 'book-open'], halaman: ['Pembaca halaman', 'book-open'], doc: ['Editor ringan (lama)', 'file-text'], sheet: ['Editor ringan (lama)', 'table-2'], slide: ['Editor ringan (lama)', 'presentation'], board: ['Editor ringan (lama)', 'pen-tool'] };
export function openWith(n, run = async (a) => (await import('./apps.js')).openNode(n, a)) {
  const x = splitExt(n.name)[1], k = kindOf(n);
  const l = k === 'pdf' ? ['pdf', 'pdflama'] : k === 'docx' ? ['documents'] : k === 'xlsx' ? (/csv|tsv/.test(x) ? ['spreadsheet', 'text', 'ebook'] : ['spreadsheet']) : k === 'pptx' ? ['presentation'] : k === 'text' ? ['text', ...(/^(txt|md|html?)$/.test(x) ? ['documents', 'ebook'] : [])] : k === 'image' ? ['view', 'foto', 'video'] : k === 'foto' ? ['foto'] : k === 'proyekvideo' ? ['video'] : ['video', 'audio'].includes(k) ? ['view', 'video'] : k === 'ebook' ? ['ebook'] : k === 'komik' || k === 'djvu' ? ['halaman'] : k === 'other' ? ['text'] : OLD[k] ? [k] : [];
  return l.map((a) => ({ label: WITH[a][0], icon: WITH[a][1], run: () => run(a) }));
}
export const OLD = { doc: 'Word (.docx)', sheet: 'Excel (.xlsx)', slide: 'PowerPoint (.pptx)', board: 'papan tulis baru (.papan)' };
export async function convertOld(ns) {
  const { convertNode } = await import('./convert.js'), t = toast('Mengubah…', { sticky: true }), l = [];
  try { for (const n of ns) l.push(await convertNode(n, kindOf(n))); } finally { t.close(); }
  pushUndo('mengubah format', trashAll(l.map((n) => n.id))); toast(l.length === 1 ? `"${l[0].name}" dibuat. File lama tetap ada.` : `${l.length} file dibuat. File lama tetap ada.`); return l;
}

/** File format lama dibuka: salin ke format Office supaya memakai editor lengkap dan asistennya. File lama pindah ke Sampah, kecuali yang aslinya ada di folder perangkat. */
export async function lengkapi(n) {
  const k = kindOf(n), luar = await (await import('./folder.js')).diFolder(n), { convertNode } = await import('./convert.js');
  const baru = await convertNode(luar ? { ...n, parent: undefined } : n, k);
  if (!luar) { await post('trash', { ids: [n.id] }); pushUndo('mengubah format', async () => { await post('trash', { ids: [baru.id] }); await post('restore', { ids: [n.id] }); }); }
  changed(); toast(`"${n.name.replace(/\.[^.]+$/, '')}" dibuat dengan ekoffice versi awal. File diubah ke format ${OLD[k]} supaya bisa memakai editor lengkap dan asisten AI. ${luar ? 'File lama tetap di foldernya.' : 'File lama ada di Sampah.'}`, { long: true });
  return baru;
}

/* ---------- latar desktop ---------- */
export const WALLS = [['songket', 'Songket'], ['itik', 'Itik pulang petang'], ['fajar', 'Fajar'], ['polos', 'Polos']];
export const SOLID = ['#14432f', '#1c3a2c', '#5e1b1b', '#7a4a12', '#1f3a5f', '#3d2a5c', '#26323a', '#0f766e', '#c8921a', '#8a8f8c'];
let wallUrl;
export async function applyWall() {
  const p = state.prefs, el = document.documentElement; el.dataset.wall = ['itik', 'fajar', 'polos', 'warna', 'gambar'].includes(p.wall) ? p.wall : 'songket';
  if (wallUrl) { URL.revokeObjectURL(wallUrl); wallUrl = null; }
  if (p.wall === 'warna') el.style.setProperty('--wc', /^#[\da-f]{6}$/i.test(p.wallColor) ? p.wallColor : '#14432f');
  if (p.wall === 'gambar') { const b = await get('wall'); if (b) { wallUrl = URL.createObjectURL(b); el.style.setProperty('--wi', `url("${wallUrl}")`); el.style.setProperty('--ws', { isi: 'cover', muat: 'contain', ubin: 'auto', tengah: 'auto' }[p.wallFit] || 'cover'); el.style.setProperty('--wr', p.wallFit === 'ubin' ? 'repeat' : 'no-repeat'); } }
}
const setWall = async (o) => { await setPrefs(o); bus.dispatchEvent(new Event('prefs')); };
export async function wallFrom(blob) { const small = await shrinkImage(new File([blob], 'latar', { type: blob.type }), 2560).catch(() => blob); await post('wall', { data: small instanceof Blob ? small : await (await fetch(small)).blob() }); await setWall({ wall: 'gambar' }); }
export async function wallDialog() {
  const body = h('div'), draw = () => {
    const p = state.prefs, on = (k) => (p.wall || 'songket') === k;
    body.replaceChildren(h('h3', null, 'Motif'), h('div.walls', null, WALLS.map(([k, l]) => h('button', { type: 'button', class: on(k) ? 'on' : '', onclick: guard(async () => { await setWall({ wall: k }); draw(); }) }, h('i', { 'data-wall': k }), l))),
      h('h3', null, 'Warna'), h('div.wcols', null, SOLID.map((c) => h('button', { type: 'button', class: on('warna') && p.wallColor === c ? 'on' : '', style: `background:${c}`, title: c, 'aria-label': 'Warna ' + c, onclick: guard(async () => { await setWall({ wall: 'warna', wallColor: c }); draw(); }) })), h('input', { type: 'color', value: p.wallColor || '#14432f', title: 'Warna lain', 'aria-label': 'Warna lain', onchange: guard(async (e) => { await setWall({ wall: 'warna', wallColor: e.target.value }); draw(); }) })),
      h('h3', null, 'Gambar'), h('div.srow', null, h('button.b', { type: 'button', onclick: guard(async () => { const [f] = await pickFiles('image/*'); if (f) { await wallFrom(f); draw(); } }) }, 'Pilih gambar'),
        on('gambar') && h('select.f', { 'aria-label': 'Letak gambar', onchange: guard(async (e) => { await setWall({ wallFit: e.target.value }); }) }, [['isi', 'Isi layar'], ['muat', 'Muat seluruhnya'], ['tengah', 'Tengah'], ['ubin', 'Ubin']].map(([v, l]) => h('option', { value: v, selected: (p.wallFit || 'isi') === v }, l)))));
  };
  draw(); await dialog({ title: 'Ganti latar desktop', body, buttons: [{ label: 'Selesai', primary: true }] });
}

/* ---------- urutan ---------- */
export const SORTS = [['name', 'Nama'], ['updated', 'Tanggal diubah'], ['type', 'Jenis'], ['size', 'Ukuran']];
export const sorter = (key, asc) => (a, b) => (a.kind !== b.kind ? (a.kind === 'folder' ? -1 : 1) : (key === 'updated' ? a.updated - b.updated : key === 'size' ? a.size - b.size : key === 'type' ? kindOf(a).localeCompare(kindOf(b)) || label(a).localeCompare(label(b), 'id', { numeric: true }) : label(a).localeCompare(label(b), 'id', { numeric: true })) * (asc ? 1 : -1));
export const sortMenu = (get1, set) => { const [k, asc] = get1(); return [...SORTS.map(([v, l]) => ({ label: l, on: k === v, run: () => set(v, asc) })), '-', { label: 'Naik', on: asc, run: () => set(k, true) }, { label: 'Turun', on: !asc, run: () => set(k, false) }]; };
export const emptyTrash = async () => { const { items } = await get('list', { view: 'trash' }); if (!items.length) return toast('Sampah sudah kosong'); if (await confirmBox('Kosongkan Sampah?', `${items.length} item akan dihapus permanen dan tidak bisa dikembalikan.`, 'Kosongkan Sampah', true)) { await post('purge', { all: 1 }); changed(); } };
