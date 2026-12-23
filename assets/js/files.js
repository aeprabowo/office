// Pengelola file, riwayat versi, dan menambahkan file dari perangkat.
import { appName, h, icon, btn, menu, get, post, read, bus, changed, toast, oops, guard, dialog, confirmBox, promptBox, field, size, when, splitExt, isPhone, isTouch, pickFiles, createFile, download, debounce } from './core.js';
import { Win } from './wm.js';
import { KINDS, kindOf, meta, label, hiddenExt } from './types.js';
import { openNode, newFileMenu, newItems } from './apps.js';
import * as A from './aksi.js';
import { zip } from './store.js';
import { sendDialog, receiveFile } from './transfer.js';
import * as F from './folder.js';
import { jadiEbook, pilihan, ubah } from './buku.js';

export const clip = { ids: [], cut: false };
const VIEWS = [['folder', 'Beranda', 'house'], ['recent', 'Terbaru', 'clock'], ['starred', 'Berbintang', 'star'], ['trash', 'Sampah', 'trash-2']];
const EMPTY = {
  folder: ['Folder ini masih kosong', 'Tekan Baru untuk membuat dokumen, atau seret file ke sini.'],
  recent: ['Belum ada file yang dibuka', 'File yang Anda buka akan muncul di sini.'], starred: ['Belum ada file berbintang', 'Tandai file penting lewat menu file.'],
  trash: ['Sampah kosong', 'File yang Anda hapus akan muncul di sini dan bisa dipulihkan.'], search: ['Tidak ada yang cocok', 'Coba kata lain dari nama filenya.'],
};
export const fileIcon = (n, s = 22) => h('i.fi', { class: n.to ? 'lnk' : '', style: `--c:${meta(n).color}` }, icon(meta(n).icon, s), n.to && h('b', null, icon('corner-down-right', 11)));

export async function renameNode(n) {
  const x = hiddenExt(n), v = await promptBox('Ganti nama', label(n), 'Simpan', x || n.kind === 'folder' ? undefined : splitExt(n.name)[0].length);
  if (v && v !== label(n)) { await post('rename', { id: n.id, name: v + x }); A.pushUndo('ganti nama', () => post('rename', { id: n.id, name: n.name })); changed(); }
}
export async function trashNodes(ns) {
  if (ns.length === 1 && ns[0].kind === 'file' && await F.hapusTerhubung(ns[0])) return;
  const back = () => post('restore', { ids: ns.map((n) => n.id) });
  await post('trash', { ids: ns.map((n) => n.id) }); A.pushUndo('menghapus', back);
  changed();
  toast(`${ns.length > 1 ? ns.length + ' item' : `"${label(ns[0])}"`} dipindahkan ke Sampah ${appName()}.${ns.some((n) => n.luar) ? ` File aslinya di folder ${F.PERANGKAT} tidak ikut dihapus.` : ''}`, { long: true, action: 'Kembalikan', run: guard(() => F.pulihkan(ns)), lagi: ['Buka Sampah', () => openFiles({ view: 'trash' })] });
}
export async function downloadNodes(ns) {
  if (ns.length === 1 && ns[0].kind === 'file') return download((await read(ns[0].id)).blob, ns[0].name);
  download(await zip(ns.map((n) => n.id)), (ns.length === 1 ? ns[0].name : 'unduhan') + '.zip');
}
export const paste = (parent) => A.pasteInto(clip, parent);

const thumbs = new Map();
function thumb(n) {
  const img = h('img', { alt: '' }), k = n.id + ':' + n.rev;
  if (!thumbs.has(k)) thumbs.set(k, read(n.id).then((r) => URL.createObjectURL(r.blob)));
  thumbs.get(k).then((u) => { img.src = u; }, () => thumbs.delete(k));
  return img;
}
/** Menu untuk satu atau beberapa file terpilih. */
export function nodeMenu(ns, view) {
  const n = ns[0], one = ns.length === 1;
  if (view === 'trash') return [
    { label: 'Pulihkan', icon: 'rotate-ccw', run: () => F.pulihkan(ns) },
    { label: 'Hapus permanen', icon: 'trash-2', danger: true, run: async () => { if (await confirmBox('Hapus permanen?', `${one ? `"${label(n)}"` : ns.length + ' item'} dan riwayat versinya akan hilang dari ${appName()} dan tidak bisa dikembalikan. File di folder ${F.PERANGKAT} tidak ikut dihapus.`, 'Hapus permanen', true)) { await post('purge', { ids: ns.map((x) => x.id) }); changed(); } } },
  ];
  const w = one && n.kind === 'file' && !n.to ? A.openWith(n) : [], ids = ns.map((x) => x.id), old = ns.every((x) => A.OLD[kindOf(x)] && !x.to);
  return [
    { label: 'Buka', icon: n.kind === 'folder' ? 'folder' : 'external-link', run: async () => { for (const x of ns.slice(0, 8)) await openNode(x); } },
    w.length > 0 && { label: 'Buka dengan', icon: 'app-window', sub: w },
    one && jadiEbook(n) && { label: 'Jadikan ebook (EPUB)', icon: 'book-open', run: async () => { const x = await (await import('./ebook-ubah.js')).toEpub(n); if (x) await openNode(x); } },
    one && ['ebook', 'komik', 'djvu'].includes(kindOf(n)) && !n.to && { label: 'Ubah ebook menjadi', icon: 'file-output', sub: pilihan(n).map(([k, l]) => ({ label: l, icon: 'file-output', run: () => ubah(n, k) })) },
    old && { label: one ? 'Ubah ke ' + A.OLD[kindOf(n)] : 'Ubah ke format Office', icon: 'file-output', run: async () => { const l = await A.convertOld(ns); if (one) await openNode(l[0]); } },
    ns.every((x) => !x.to && ['image', 'pdf'].includes(kindOf(x))) && { label: one ? 'Pindai / ambil teks' : 'Satukan di Pindai & OCR', icon: 'scan-text', run: async () => (await import('./pindai.js')).dariNode(ns, one) },
    one && !n.to && kindOf(n) === 'image' && { label: 'Jadikan latar desktop', icon: 'monitor', run: async () => { await A.wallFrom((await read(n.id)).blob); toast('Latar desktop diganti'); } },
    '-',
    !(one && n.to) && { label: 'Unduh', icon: 'download', run: () => downloadNodes(ns) },
    one && n.kind === 'file' && !n.to && { label: 'Simpan ke cloud', icon: 'cloud', run: async () => (await import('./awan.js')).saveDialog(n) },
    !(one && n.to) && { label: 'Kirim ke perangkat lain', icon: 'share-2', run: () => sendDialog(ns) },
    one && A.isArchive(n) ? { label: 'Ekstrak di sini', icon: 'file-archive', run: () => A.unpack(n) } : { label: 'Arsipkan', icon: 'file-archive', sub: [{ label: 'Jadikan ZIP', icon: 'file-archive', run: () => A.pack(ns) }, { label: 'Jadikan TAR', icon: 'file-archive', run: () => A.pack(ns, true) }] },
    '-',
    { label: 'Potong', icon: 'scissors', key: 'Ctrl+X', run: () => take(ids, true) },
    { label: 'Salin', icon: 'copy', key: 'Ctrl+C', run: () => take(ids, false) },
    one && n.kind === 'folder' && clip.ids.length > 0 && { label: 'Tempel ke folder ini', icon: 'clipboard-paste', run: () => paste(n.id) },
    { label: 'Gandakan', icon: 'copy-plus', run: () => A.duplicate(ns) },
    { label: 'Pindahkan ke…', icon: 'folder-input', run: async () => { const t = await pickFolder('Pindahkan ke'); if (t !== undefined) { await A.moveNodes(ids, t); changed(); } } },
    { label: 'Buat pintasan', icon: 'corner-down-right', run: () => A.shortcut(ns) },
    '-',
    { label: one && n.luar ? 'Hapus…' : `Hapus dari ${appName()}`, icon: 'trash-2', danger: true, key: 'Del', run: () => trashNodes(ns) },
    one && { label: 'Ganti nama', icon: 'pencil', key: 'F2', run: () => renameNode(n) },
    '-',
    { label: ns.every((x) => x.star) ? 'Hapus bintang' : 'Beri bintang', icon: 'star', run: async () => { const on = !ns.every((x) => x.star); for (const x of ns) await post('star', { id: x.id, on }); changed(); } },
    one && n.kind === 'file' && !n.to && { label: 'Riwayat versi', icon: 'history', run: () => versionsDialog(n) },
    one && { label: 'Properti', icon: 'info', run: () => infoDialog(n) },
  ];
}
export function take(ids, cut) { clip.ids = ids; clip.cut = cut; toast(cut ? 'Siap dipindahkan. Buka folder tujuan lalu pilih Tempel.' : 'Disalin. Buka folder tujuan lalu pilih Tempel.'); changed(); }
/** Menu klik kanan di tempat kosong, di desktop dan di dalam folder. */
export function spaceMenu(at, parent, { sort, setSort, extra = [] }) {
  const u = A.undoLabel();
  menu([
    { label: 'Baru', icon: 'plus', sub: newItems(parent) }, '-',
    { label: 'Tempel', icon: 'clipboard-paste', key: 'Ctrl+V', off: !clip.ids.length, run: () => paste(parent) },
    { label: u ? 'Urungkan ' + u : 'Urungkan', icon: 'undo-2', key: 'Ctrl+Z', off: !u, run: A.undo },
    { label: 'Unggah ke sini', icon: 'upload', run: () => uploadPick(parent) },
    { label: 'Buka dari cloud', icon: 'cloud', run: async () => (await import('./awan.js')).openDialog() }, '-',
    { label: 'Urutkan', icon: 'arrow-down-wide-narrow', sub: A.sortMenu(sort, setSort) },
    { label: 'Segarkan', icon: 'rotate-cw', run: changed },
    { label: 'Tampilkan file tersembunyi', icon: 'eye', on: showDot(), run: () => { localStorage.titik = showDot() ? '' : '1'; changed(); } }, '-',
    ...extra,
  ], at);
}
export const showDot = () => localStorage.titik === '1';

/* ---------- menambahkan file ---------- */
async function entryFiles(items) {
  const out = [];
  const walk = async (e, dir) => {
    if (e.isFile) { const f = await new Promise((ok, no) => e.file(ok, no)); out.push({ f, dir }); return; }
    const rd = e.createReader(); let got;
    out.push({ dir: [...dir, e.name] });
    do { got = await new Promise((ok, no) => rd.readEntries(ok, no)); for (const c of got) await walk(c, [...dir, e.name]); } while (got.length);
  };
  for (const e of [...items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean)) await walk(e, []);
  return out;
}
export async function upload(parent, list) {
  if (!list.length) return;
  const pack = list.find((x) => x.f && /\.(aep|meja)$/i.test(x.f.name));
  if (pack) return receiveFile(pack.f);
  const t = toast('Menambahkan…', { sticky: true }), dirs = { '': parent };
  let n = 0;
  const total = list.filter((x) => x.f).length;
  try {
    for (const { f, dir } of list) {
      for (let i = 1; i <= dir.length; i++) { const k = dir.slice(0, i).join('/'); if (!(k in dirs)) dirs[k] = (await post('mkdir', { parent: dirs[dir.slice(0, i - 1).join('/')], name: dir[i - 1] })).node.id; }
      if (!f) continue;
      n++;
      await createFile(dirs[dir.join('/')], f.name, f);
      t.text(`Menambahkan ${n}/${total}: ${f.name}`);
    }
    t.close(); toast(total > 1 ? total + ' file ditambahkan' : 'File ditambahkan');
  } catch (e) { t.close(); throw e; } finally { changed(); }
}
export const uploadPick = async (parent) => upload(parent, (await pickFiles('', true)).map((f) => ({ f, dir: [] })));
export function dropZone(el, target) {
  const has = (e) => [...e.dataTransfer.types].some((t) => t === 'Files' || t === 'x-meja');
  el.addEventListener('dragover', (e) => { if (!has(e)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = e.dataTransfer.types.includes('Files') ? 'copy' : 'move'; el.classList.add('drop'); });
  el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('drop'); });
  el.addEventListener('drop', guard(async (e) => {
    if (!has(e)) return;
    e.preventDefault(); e.stopPropagation(); el.classList.remove('drop');
    const p = target();
    if (p === undefined) return toast(e.dataTransfer.types.includes('Files') ? `File ini bisa langsung dibuka dari foldernya. Untuk menyalinnya ke ${appName()}, buka Beranda dulu.` : 'Buka sebuah folder dulu untuk menaruh file di sini.');
    const own = e.dataTransfer.getData('x-meja');
    if (own) { const ids = JSON.parse(own); if (ids.includes(p)) return; await A.moveNodes(ids, p); changed(); } else await upload(p, await entryFiles(e.dataTransfer.items));
  }));
}

/* ---------- jendela File ---------- */
export function openFiles(start = {}) {
  const win = new Win({ title: 'File', icon: 'folder', color: '#d99a2b', w: 940, h: 580 });
  let dir = null, semua = false, lain = 0, roots = []; // folder asli yang sedang dibuka, null = daftar folder
  let view = start.view || (F.ada() && !start.id && !start.search && localStorage.tempat !== 'ekoffice' ? 'dev' : 'folder'), folder = start.id || null, path = [], items = [], cur = null, q = '', sel = new Set(), anchor = 0, multi = false, seq = 0;
  let sort = localStorage.sortir || 'name', asc = localStorage.urut !== 'turun', grid = (localStorage.tampil || 'grid') === 'grid';

  const devs = h('div.fdev'), side = h('nav.fside', { 'aria-label': 'Lokasi' }, [h('h4', null, `Di ${F.PERANGKAT} ini`), devs, h('h4', null, `Di ${appName()}`)], VIEWS.map(([v, l, i]) => { const b = h('button', { 'data-v': v, onclick: () => { q = search.value = ''; go(v, null); } }, icon(i), h('span', null, l)); if (v === 'folder') dropZone(b, () => null); return b; }), h('div.fuse'));
  const crumbs = h('div.crumbs');
  const search = h('input.f', { type: 'search', placeholder: 'Cari nama file', 'aria-label': 'Cari nama file', oninput: debounce(() => { q = search.value.trim(); load(); }, 250) });
  const newB = h('button.b.pri', { onclick: (e) => (view === 'dev' ? menu(newItems(dir), e.currentTarget) : newFileMenu(e.currentTarget, folder)) }, icon('plus', 16), 'Baru');
  const addB = h('button.b.pri', { onclick: guard(async () => { const d = await F.tambah(); if (d) masuk(d); }) }, icon('folder-plus', 16), 'Tambah folder');
  const upB = btn('upload', 'Tambah file dari perangkat', guard(() => uploadPick(folder)));
  const viewB = btn('list', 'Ganti tampilan daftar atau kotak', () => { grid = !grid; localStorage.tampil = grid ? 'grid' : 'list'; draw(); });
  const sortB = btn('arrow-up', 'Urutkan', (e) => menu(A.sortMenu(() => [sort, asc], setSort), e.currentTarget));
  const setSort = (k, a) => { sort = k; asc = a; localStorage.sortir = k; localStorage.urut = a ? 'naik' : 'turun'; draw(); };
  const pasteB = h('button.b', { onclick: guard(() => (view === 'dev' ? F.tempel(dir) : paste(folder))) }, icon('sticky-note', 16), 'Tempel');
  const emptyB = h('button.b.dan', { onclick: guard(A.emptyTrash) }, 'Kosongkan Sampah');
  const selBar = h('div.selbar');
  const listEl = h('div.flist', { tabIndex: 0, role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': 'Daftar file' });
  win.body.append(h('div.files', null, side, h('div.fmain', null, h('div.fbar', null, crumbs, h('div.fact', null, search, pasteB, emptyB, sortB, viewB, upB, addB, newB)), selBar, listEl)));

  const canWrite = () => view === 'folder' && !q;
  const picked = () => items.filter((n) => sel.has(n.id));
  const go = (v, id) => { view = v; folder = id; dir = null; sel.clear(); multi = false; localStorage.tempat = v === 'dev' ? '' : 'ekoffice'; load(); };
  const masuk = guard(async (d) => { if (d && !await F.izin(d.akar ? d : akarnya(d))) throw new Error(`Izin belum diberikan, jadi folder "${d.name}" tidak bisa dibuka.`); view = 'dev'; localStorage.tempat = ''; dir = d; q = search.value = ''; sel.clear(); multi = false; items = []; lain = 0; listEl.scrollTop = 0; await load(); });
  const akarnya = (d) => { while (d.induk) d = d.induk; return d; };
  const menuDari = (l) => (view === 'dev' ? F.menuItem(l) : nodeMenu(l, view));
  win.onback = () => { if (multi) { multi = false; sel.clear(); mark(); return true; } if (q) { q = search.value = ''; load(); return true; } if (dir) { if (dir.induk) masuk(dir.induk); else { dir = null; load(); } return true; } if (folder) { go('folder', path.length > 1 ? path.at(-2).id : null); return true; } return false; };

  async function load() {
    const s = ++seq;
    if (view === 'dev') return loadDev(s);
    try {
      const r = await get('list', q ? { view: 'search', q } : { view, id: folder || 0, dot: view === 'folder' && showDot() });
      if (s !== seq) return;
      items = r.items; cur = r.folder; path = r.path; if (view === 'trash') await asalSampah(items); if (s !== seq) return;
      sel = new Set([...sel].filter((i) => items.some((n) => n.id === i)));
      draw();
    } catch (e) { if (folder && e.status === 404) go('folder', null); else oops(e); }
  }
  /** Tempat setiap file sebelum dihapus, ditampilkan di Sampah. */
  async function asalSampah(l) {
    const [dulu, luar] = await Promise.all([get('dulu'), get('asal')]);
    for (const n of l) { const p = n.parent && !luar[n.id] && (await get('info', { id: n.parent }).catch(() => null))?.node; n.dari = dulu[n.id]?.tempat ? `folder ${dulu[n.id].tempat} di ${F.PERANGKAT}` : luar[n.id] ? 'daftar Terbaru' : p ? `folder ${p.name}` : 'Beranda'; }
  }
  async function loadDev(s) {
    try {
      roots = F.ada() ? await F.akar() : []; if (s !== seq) return;
      if (dir && !dir.induk && !roots.some((r) => r.id === dir.id)) dir = null;
      const r = dir && q ? { items: await F.cari(dir, q, () => s !== seq), lain: 0 } : dir ? await F.isi(dir, semua) : { items: roots.filter((x) => x.name.toLowerCase().includes(q.toLowerCase())), lain: 0 };
      if (s !== seq) return;
      items = r.items; lain = r.lain; for (const n of items) n.masuk = () => masuk(n); cur = null; path = []; for (let c = dir; c; c = c.induk) path.unshift(c);
      sel = new Set([...sel].filter((i) => items.some((n) => n.id === i))); drawDevs(); draw();
    } catch (e) { if (s !== seq) return; oops(e); if (dir) { dir = dir.induk || null; if (!dir) return loadDev(++seq); } items = []; draw(); }
  }
  const drawDevs = () => devs.replaceChildren(h('button', { class: view === 'dev' && !dir ? 'on' : '', onclick: () => { q = search.value = ''; go('dev', null); } }, icon(F.PERANGKAT === 'HP' ? 'smartphone' : 'laptop'), h('span', null, F.PERANGKAT === 'HP' ? 'Folder HP' : 'Folder komputer')), ...roots.map((r) => h('button.anak', { class: dir && akarnya(dir).id === r.id && view === 'dev' ? 'on' : '', onclick: () => masuk(r), title: r.name }, icon(r.icon || 'folder'), h('span', null, r.name))));
  /** Layar sebelum ada folder yang dihubungkan. */
  const ajakan = () => (!F.ada()
    ? h('div.empty', null, icon('folder', 34), h('b', null, `Folder ${F.PERANGKAT} belum bisa dibuka dari sini`), h('p', null, F.PERANGKAT === 'komputer' ? `Browser ini tidak bisa membuka folder komputer. Buka ${appName()} lewat Google Chrome atau Microsoft Edge.` : window.EkoHP ? `Perbarui aplikasi ${appName()} di HP ini lewat Pengaturan › Aplikasi.` : /Android/.test(navigator.userAgent) ? 'Browser HP tidak bisa membuka folder HP. Pasang aplikasi Android ekoffice, lalu buka File di sana.' : 'Browser di perangkat ini tidak bisa membuka folder. File tetap bisa ditambahkan satu per satu di Beranda.'), /Android/.test(navigator.userAgent) && !window.EkoHP && h('a.b.pri', { href: 'ekoffice.apk', download: 'ekoffice.apk' }, icon('download', 16), 'Unduh aplikasi'))
    : window.EkoHP
    ? h('div.empty', null, icon('folder', 34), h('b', null, 'Buka file langsung dari folder HP'), h('p', null, 'Izinkan sekali saja. Setelah itu folder di HP ini tampil di sini, dan file dibuka serta disimpan di tempat aslinya.'), h('button.b.pri', { onclick: guard(async () => { await F.izin(null); load(); }) }, icon('folder', 16), 'Izinkan akses folder'))
    : h('div.empty', null, icon('folder', 34), h('b', null, `Buka file langsung dari folder ${F.PERANGKAT}`), h('p', null, 'Pilih folder sekali saja, lalu klik Izinkan. File di dalamnya langsung tampil, dibuka, dan disimpan di tempat aslinya tanpa ditambahkan ke ' + appName() + '.'), h('button.b.pri', { onclick: () => addB.click() }, icon('folder-plus', 16), 'Pilih folder'), F.PERANGKAT === 'HP' ? h('p.mut', null, 'Lewat aplikasi Android ekoffice, semua folder HP tampil tanpa dipilih satu per satu.') : h('p.mut', null, F.ATURAN)));
  const kotak = () => grid && view !== 'trash';
  function draw() {
    const v = view === 'dev' ? ['dev', F.PERANGKAT === 'HP' ? 'Folder HP' : 'Folder komputer', 'folder'] : VIEWS.find((x) => x[0] === view);
    side.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === view && !q));
    const c = [h('button', { onclick: () => { q = search.value = ''; go(view, null); } }, q ? 'Hasil pencarian' : v[1])];
    if (!q) path.forEach((p) => { const b = h('button', { onclick: () => (p.dev ? masuk(p) : go('folder', p.id)) }, p.name); if (!p.dev) dropZone(b, () => p.id); c.push(icon('chevron-right', 14), b); });
    crumbs.replaceChildren(...c);
    win.setTitle(q ? 'Cari file' : dir ? dir.name : cur ? cur.name : v[1]); drawDevs();
    upB.hidden = !canWrite(); newB.hidden = !canWrite() && !(dir && !q); addB.hidden = view !== 'dev' || !!dir || !!window.EkoHP || !roots.length;
    pasteB.hidden = view === 'dev' ? !dir || !!q || !F.papan.l.length : !canWrite() || !clip.ids.length;
    emptyB.hidden = view !== 'trash' || !items.length || !!q;
    viewB.hidden = sortB.hidden = view === 'trash'; viewB.replaceChildren(icon(grid ? 'list' : 'layout-grid')); sortB.replaceChildren(icon(asc ? 'arrow-up' : 'chevron-down'));
    if (q || (view !== 'recent' && view !== 'trash')) items.sort(A.sorter(sort, asc));
    listEl.className = 'flist ' + (kotak() ? 'grid' : 'rows');
    if (view === 'dev' && !dir && !roots.length) { listEl.replaceChildren(ajakan()); mark(); return; }
    const catatan = view === 'dev' && dir && !q && (lain || semua) ? h('p.mut.lain', null, semua ? 'Semua file ditampilkan. ' : `${lain} file lain tidak ditampilkan karena tidak bisa dibuka di ${appName()}. `, h('button', { type: 'button', onclick: () => { semua = !semua; load(); } }, semua ? 'Tampilkan yang didukung saja' : 'Tampilkan')) : '';
    if (!items.length) { const [a, b] = q ? EMPTY.search : view === 'dev' ? [`Tidak ada file yang bisa dibuka ${appName()} di sini`, 'Tekan Baru untuk membuat file di folder ini.'] : EMPTY[view]; listEl.replaceChildren(h('div.empty', null, icon(q ? 'search' : v[2], 34), h('b', null, a), h('p', null, b), catatan)); mark(); return; }
    listEl.replaceChildren(view === 'trash' && !q ? h('p.mut.lain', null, `File di sini masih tersimpan sampai Anda menghapusnya permanen. Tekan Pulihkan untuk mengembalikannya ke tempat semula.`) : '', ...items.map(item), catatan);
    mark();
  }
  function item(n, i) {
    const img = kotak() && !n.dev && kindOf(n) === 'image' && n.size < 8e6;
    const el = h('div.fitem', { role: 'option', 'data-id': n.id, draggable: !isTouch() && view !== 'trash' && !n.dev, title: n.dev && q ? n.id.split('/').slice(1).join('/') : label(n) },
      img ? h('i.fi.th', null, thumb(n)) : n.icon ? h('i.fi', { style: '--c:#d99a2b' }, icon(n.icon, kotak() ? 26 : 19)) : fileIcon(n, kotak() ? 26 : 19),
      h('span.fn', null, label(n)), n.star && h('span.fm', null, icon('star', 13)),
      h('span.fd', null, view === 'trash' ? `Dihapus ${when(n.trashed).toLowerCase()} dari ${n.dari || 'Beranda'}` : n.dev && !n.updated ? '' : when(n.updated)),
      h('span.fs', null, n.kind === 'file' ? size(n.size) : ''),
      view === 'trash' && h('button.b.pulih', { type: 'button', 'aria-label': 'Pulihkan ' + label(n), onclick: (e) => { e.stopPropagation(); guard(F.pulihkan)([n]); } }, icon('rotate-ccw', 15), h('span', null, 'Pulihkan')),
      btn('ellipsis-vertical', 'Menu ' + label(n), (e) => { e.stopPropagation(); if (!sel.has(n.id)) { sel = new Set([n.id]); mark(); } menu(menuDari(picked()), e.currentTarget); }));
    let hold, held = false;
    el.addEventListener('pointerdown', (e) => { held = false; if (e.pointerType === 'mouse') return; hold = setTimeout(() => { held = true; multi = true; sel.add(n.id); navigator.vibrate?.(15); mark(); }, 450); });
    for (const t of ['pointerup', 'pointercancel', 'pointermove']) el.addEventListener(t, (e) => { if (t !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 4) clearTimeout(hold); });
    el.addEventListener('click', (e) => {
      if (held) return;
      if (e.pointerType !== 'mouse' && e.pointerType && !multi) return open(n);
      if (multi || e.ctrlKey || e.metaKey) { if (!sel.delete(n.id)) sel.add(n.id); if (!sel.size) multi = false; anchor = i; } else if (e.shiftKey) { const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)]; sel = new Set(items.slice(a, b + 1).map((x) => x.id)); } else { sel = new Set([n.id]); anchor = i; }
      mark();
    });
    el.addEventListener('dblclick', () => { if (!multi && !isTouch()) open(n); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); if (held || e.pointerType === 'touch') return; if (!sel.has(n.id)) { sel = new Set([n.id]); mark(); } menu(menuDari(picked()), { x: e.clientX, y: e.clientY }); });
    el.addEventListener('dragstart', (e) => { if (!sel.has(n.id)) { sel = new Set([n.id]); mark(); } e.dataTransfer.setData('x-meja', JSON.stringify([...sel])); });
    if (n.kind === 'folder' && view !== 'trash' && !n.dev) dropZone(el, () => n.id);
    return el;
  }
  const open = guard(async (n) => {
    if (n.dev) return n.kind === 'folder' ? masuk(n) : F.buka(n);
    if (view === 'trash') return menu(nodeMenu([n], view), listEl.querySelector(`[data-id="${n.id}"]`));
    if (n.kind === 'folder') { q = search.value = ''; go('folder', n.id); } else await openNode(n);
  });
  function mark() {
    listEl.querySelectorAll('.fitem').forEach((el) => { const s = sel.has(el.dataset.id); el.classList.toggle('sel', s); el.setAttribute('aria-selected', s); });
    listEl.classList.toggle('multi', multi);
    const p = picked();
    selBar.hidden = !(multi || p.length > 1);
    selBar.replaceChildren(btn('x', 'Batalkan pilihan', () => { sel.clear(); multi = false; mark(); }), h('b', null, p.length + ' dipilih'), h('span.sp'), p.length ? h('button.b', { onclick: (e) => menu(menuDari(p), e.currentTarget) }, 'Tindakan', icon('chevron-down', 15)) : '');
  }
  listEl.addEventListener('click', (e) => { if (e.target === listEl) { sel.clear(); multi = false; mark(); } });
  listEl.addEventListener('contextmenu', (e) => { e.preventDefault(); if (view === 'dev') { if (dir) menu([{ label: 'Baru', icon: 'plus', sub: newItems(dir) }, { label: 'Tempel', icon: 'clipboard-paste', off: !F.papan.l.length, run: () => F.tempel(dir) }, '-', { label: 'Urutkan', icon: 'arrow-down-wide-narrow', sub: A.sortMenu(() => [sort, asc], setSort) }, { label: 'Segarkan', icon: 'rotate-cw', run: load }], { x: e.clientX, y: e.clientY }); } else if (canWrite()) spaceMenu({ x: e.clientX, y: e.clientY }, folder, { sort: () => [sort, asc], setSort, extra: [cur && { label: 'Properti', icon: 'info', run: () => infoDialog(cur) }] }); else if (view === 'trash') menu([{ label: 'Kosongkan Sampah', icon: 'trash-2', danger: true, off: !items.length, run: A.emptyTrash }], { x: e.clientX, y: e.clientY }); });
  listEl.addEventListener('keydown', guard(async (e) => {
    const p = picked(), k = e.key, c = e.ctrlKey || e.metaKey;
    if (e.target.closest('button')) return;
    if (k.startsWith('Arrow') && items.length) {
      e.preventDefault();
      const cols = grid ? Math.max(1, Math.floor(listEl.clientWidth / (listEl.querySelector('.fitem')?.offsetWidth + 6 || 120))) : 1;
      const d = { ArrowDown: cols, ArrowUp: -cols, ArrowRight: 1, ArrowLeft: -1 }[k];
      anchor = p.length ? Math.max(0, Math.min(items.length - 1, anchor + d)) : 0; sel = new Set([items[anchor].id]); mark();
      listEl.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
    } else if (k === 'Enter' && p.length === 1) open(p[0]);
    else if (k === 'Backspace') win.onback();
    else if (c && k === 'a') { e.preventDefault(); sel = new Set(items.map((n) => n.id)); mark(); } else if (view === 'trash') return;
    else if (view === 'dev') { if (p.some((n) => n.akar)) return; if (k === 'F2' && p.length === 1) await F.gantiNama(p[0]); else if (k === 'Delete' && p.length) await F.hapus(p); else if (c && 'cx'.includes(k) && p.length && p.every((n) => n.kind === 'file')) { F.papan.l = p; F.papan.cut = k === 'x'; draw(); } else if (c && k === 'v' && dir && F.papan.l.length) await F.tempel(dir); }
    else if (k === 'F2' && p.length === 1) await renameNode(p[0]);
    else if (k === 'Delete' && p.length) await trashNodes(p);
    else if (c && (k === 'c' || k === 'x') && p.length) take(p.map((n) => n.id), k === 'x'); else if (c && k === 'z') { e.preventDefault(); A.undo(); }
    else if (c && k === 'v' && canWrite()) await paste(folder);
  }));
  dropZone(listEl, () => (canWrite() ? folder : undefined));
  const usage = debounce(async () => { try { const u = await get('usage'); side.querySelector('.fuse').textContent = size(u.used) + ' terpakai'; } catch { /* tidak penting */ } }, 400);
  const fresh = debounce(() => { load(); usage(); }, 60);
  const kembali = debounce(() => { if (view === 'dev') load(); }, 300); // isi folder bisa berubah lewat aplikasi lain
  bus.addEventListener('files', fresh); addEventListener('focus', kembali); addEventListener('eko-izin', kembali);
  win.onclose = () => { bus.removeEventListener('files', fresh); removeEventListener('focus', kembali); removeEventListener('eko-izin', kembali); return true; };
  if (start.search) { search.focus(); }
  load(); usage();
  return win;
}

/* ---------- pemilih folder ---------- */
export async function pickFolder(title) {
  let at = null, name = 'Beranda';
  const path = h('div.crumbs'), box = h('div.pick');
  const load = guard(async () => {
    const r = await get('list', { view: 'folder', id: at || 0 });
    const c = [h('button', { type: 'button', onclick: () => { at = null; name = 'Beranda'; load(); } }, 'Beranda')];
    r.path.forEach((p) => c.push(icon('chevron-right', 14), h('button', { type: 'button', onclick: () => { at = p.id; load(); } }, p.name)));
    path.replaceChildren(...c);
    const f = r.items.filter((n) => n.kind === 'folder').sort((a, b) => a.name.localeCompare(b.name, 'id'));
    box.replaceChildren(...(f.length ? f.map((n) => h('button', { type: 'button', onclick: () => { at = n.id; name = n.name; load(); } }, fileIcon(n, 18), n.name, icon('chevron-right', 15))) : [h('p.mut', null, 'Tidak ada folder di dalamnya.')]));
  });
  load();
  const ok = await dialog({ title, body: h('div', null, path, box, h('button.b', { type: 'button', onclick: guard(async () => { const v = await promptBox('Nama folder baru', 'Folder baru', 'Buat'); if (v) { const r = await post('mkdir', { parent: at, name: v }); at = r.node.id; changed(); load(); } }) }, icon('folder-plus', 16), 'Folder baru')), buttons: [{ label: 'Batal' }, { label: 'Pilih folder ini', value: true, primary: true }] });
  return ok ? at : undefined;
}

/* ---------- rincian dan versi ---------- */
export async function infoDialog(n) {
  const r = await get('info', { id: n.id });
  const rows = [['Jenis', meta(n).label], ['Ukuran', size(r.total)], n.kind === 'folder' && ['Isi', r.count + ' item'], ['Letak', '/' + (await get('list', { view: 'folder', id: n.parent || 0, dot: true })).path.map((p) => p.name).join('/')], n.kind === 'file' && !n.to && ['Nama lengkap', n.name], ['Dibuat', when(n.created)], ['Diubah', when(n.updated)]].filter(Boolean);
  await dialog({ title: label(n), body: h('dl.info', null, rows.map(([a, b]) => [h('dt', null, a), h('dd', null, b)])), buttons: [{ label: 'Tutup', primary: true }] });
}
export async function versionsDialog(n, after) {
  const r = await get('versions', { id: n.id });
  let dlg;
  const body = h('div', null, h('p.mut', null, 'Isi lama disimpan otomatis setiap ada perubahan. Versi sekarang ikut disimpan saat Anda memulihkan versi lama.'),
    h('div.vlist', null, r.items.length ? r.items.map((v) => h('div', null, h('span', null, h('b', null, when(v.updated)), h('small', null, ' ' + size(v.size))), h('span.sp'),
      btn('download', 'Unduh versi ini', guard(async () => download((await read(n.id, { version: v.id })).blob, n.name))),
      h('button.b', { type: 'button', onclick: guard(async () => { await post('version_restore', { id: n.id, version: v.id }); changed(); await after?.(); toast('Versi dipulihkan'); dlg?.closest('form')?.done(true); }) }, 'Pulihkan'))) : h('p', null, 'Belum ada versi lama.')));
  dlg = body;
  await dialog({ title: 'Riwayat versi', body, buttons: [{ label: 'Tutup' }] });
}
