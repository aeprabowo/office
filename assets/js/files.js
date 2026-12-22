// Pengelola file, riwayat versi, dan menambahkan file dari perangkat.
import { h, icon, btn, menu, get, post, read, bus, changed, toast, oops, guard, dialog, confirmBox, promptBox, field, size, when, splitExt, isPhone, isTouch, pickFiles, createFile, download, debounce } from './core.js';
import { Win } from './wm.js';
import { KINDS, kindOf, meta, label, hiddenExt } from './types.js';
import { openNode, newFileMenu, newItems } from './apps.js';
import * as A from './aksi.js';
import { zip } from './store.js';
import { sendDialog, receiveFile } from './transfer.js';

export const clip = { ids: [], cut: false };
const VIEWS = [['folder', 'Beranda', 'house'], ['recent', 'Terbaru', 'clock'], ['starred', 'Berbintang', 'star'], ['trash', 'Sampah', 'trash-2']];
const EMPTY = {
  folder: ['Folder ini masih kosong', 'Tekan Baru untuk membuat dokumen, atau seret file ke sini.'],
  recent: ['Belum ada file yang dibuka', 'File yang Anda buka akan muncul di sini.'], starred: ['Belum ada file berbintang', 'Tandai file penting lewat menu file.'],
  trash: ['Sampah kosong', ''], search: ['Tidak ada yang cocok', 'Coba kata lain dari nama filenya.'],
};
export const fileIcon = (n, s = 22) => h('i.fi', { class: n.to ? 'lnk' : '', style: `--c:${meta(n).color}` }, icon(meta(n).icon, s), n.to && h('b', null, icon('corner-down-right', 11)));

export async function renameNode(n) {
  const x = hiddenExt(n), v = await promptBox('Ganti nama', label(n), 'Simpan', x || n.kind === 'folder' ? undefined : splitExt(n.name)[0].length);
  if (v && v !== label(n)) { await post('rename', { id: n.id, name: v + x }); A.pushUndo('ganti nama', () => post('rename', { id: n.id, name: n.name })); changed(); }
}
export async function trashNodes(ns) {
  const back = () => post('restore', { ids: ns.map((n) => n.id) });
  await post('trash', { ids: ns.map((n) => n.id) }); A.pushUndo('menghapus', back);
  changed();
  toast(ns.length > 1 ? ns.length + ' item dipindahkan ke Sampah' : `"${label(ns[0])}" dipindahkan ke Sampah`, { action: 'Urungkan', run: guard(async () => { await post('restore', { ids: ns.map((n) => n.id) }); changed(); }) });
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
const EPUB = (n) => n.kind === 'file' && !n.to && (['doc', 'docx', 'pptx', 'xlsx', 'pdf'].includes(kindOf(n)) || /\.(txt|md|html?)$/i.test(n.name));
/** Menu untuk satu atau beberapa file terpilih. */
export function nodeMenu(ns, view) {
  const n = ns[0], one = ns.length === 1;
  if (view === 'trash') return [
    { label: 'Pulihkan', icon: 'rotate-ccw', run: async () => { await post('restore', { ids: ns.map((x) => x.id) }); changed(); } },
    { label: 'Hapus permanen', icon: 'trash-2', danger: true, run: async () => { if (await confirmBox('Hapus permanen?', `${one ? `"${label(n)}"` : ns.length + ' item'} dan riwayat versinya akan hilang dan tidak bisa dikembalikan.`, 'Hapus permanen', true)) { await post('purge', { ids: ns.map((x) => x.id) }); changed(); } } },
  ];
  const w = one && n.kind === 'file' && !n.to ? A.openWith(n) : [], ids = ns.map((x) => x.id), old = ns.every((x) => A.OLD[kindOf(x)] && !x.to);
  return [
    { label: 'Buka', icon: n.kind === 'folder' ? 'folder' : 'external-link', run: async () => { for (const x of ns.slice(0, 8)) await openNode(x); } },
    w.length > 0 && { label: 'Buka dengan', icon: 'app-window', sub: w },
    one && EPUB(n) && { label: 'Jadikan ebook (EPUB)', icon: 'book-open', run: async () => { const x = await (await import('./ebook-ubah.js')).toEpub(n); if (x) await openNode(x); } },
    one && kindOf(n) === 'ebook' && !n.to && { label: 'Ubah ebook menjadi', icon: 'file-output', sub: [['docx', 'Dokumen Word'], ['pdf', 'Cetak atau simpan PDF'], ['html', 'Halaman web'], ['txt', 'Teks biasa']].map(([k, l]) => ({ label: l, icon: 'file-output', run: async () => { const [U, E] = await Promise.all([import('./ebook-ubah.js'), import('./epub.js')]); await U.fromEpub(await E.open((await read(n.id)).blob), n, k); } })) },
    old && { label: one ? 'Ubah ke ' + A.OLD[kindOf(n)] : 'Ubah ke format Office', icon: 'file-output', run: async () => { const l = await A.convertOld(ns); if (one) await openNode(l[0]); } },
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
    { label: 'Hapus', icon: 'trash-2', danger: true, key: 'Del', run: () => trashNodes(ns) },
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
    if (p === undefined) return toast('Buka sebuah folder dulu untuk menaruh file di sini.');
    const own = e.dataTransfer.getData('x-meja');
    if (own) { const ids = JSON.parse(own); if (ids.includes(p)) return; await A.moveNodes(ids, p); changed(); } else await upload(p, await entryFiles(e.dataTransfer.items));
  }));
}

/* ---------- jendela File ---------- */
export function openFiles(start = {}) {
  const win = new Win({ title: 'File', icon: 'folder', color: '#d99a2b', w: 940, h: 580 });
  let view = start.view || 'folder', folder = start.id || null, path = [], items = [], cur = null, q = '', sel = new Set(), anchor = 0, multi = false, seq = 0;
  let sort = localStorage.sortir || 'name', asc = localStorage.urut !== 'turun', grid = (localStorage.tampil || 'grid') === 'grid';

  const side = h('nav.fside', { 'aria-label': 'Lokasi' }, VIEWS.map(([v, l, i]) => { const b = h('button', { 'data-v': v, onclick: () => { q = search.value = ''; go(v, null); } }, icon(i), h('span', null, l)); if (v === 'folder') dropZone(b, () => null); return b; }), h('div.fuse'));
  const crumbs = h('div.crumbs');
  const search = h('input.f', { type: 'search', placeholder: 'Cari nama file', 'aria-label': 'Cari nama file', oninput: debounce(() => { q = search.value.trim(); load(); }, 250) });
  const newB = h('button.b.pri', { onclick: (e) => newFileMenu(e.currentTarget, folder) }, icon('plus', 16), 'Baru');
  const upB = btn('upload', 'Tambah file dari perangkat', guard(() => uploadPick(folder)));
  const viewB = btn('list', 'Ganti tampilan daftar atau kotak', () => { grid = !grid; localStorage.tampil = grid ? 'grid' : 'list'; draw(); });
  const sortB = btn('arrow-up', 'Urutkan', (e) => menu(A.sortMenu(() => [sort, asc], setSort), e.currentTarget));
  const setSort = (k, a) => { sort = k; asc = a; localStorage.sortir = k; localStorage.urut = a ? 'naik' : 'turun'; draw(); };
  const pasteB = h('button.b', { onclick: guard(() => paste(folder)) }, icon('sticky-note', 16), 'Tempel');
  const emptyB = h('button.b.dan', { onclick: guard(A.emptyTrash) }, 'Kosongkan Sampah');
  const selBar = h('div.selbar');
  const listEl = h('div.flist', { tabIndex: 0, role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': 'Daftar file' });
  win.body.append(h('div.files', null, side, h('div.fmain', null, h('div.fbar', null, crumbs, h('div.fact', null, search, pasteB, emptyB, sortB, viewB, upB, newB)), selBar, listEl)));

  const canWrite = () => view === 'folder' && !q;
  const picked = () => items.filter((n) => sel.has(n.id));
  const go = (v, id) => { view = v; folder = id; sel.clear(); multi = false; load(); };
  win.onback = () => { if (multi) { multi = false; sel.clear(); mark(); return true; } if (q) { q = search.value = ''; load(); return true; } if (folder) { go('folder', path.length > 1 ? path.at(-2).id : null); return true; } return false; };

  async function load() {
    const s = ++seq;
    try {
      const r = await get('list', q ? { view: 'search', q } : { view, id: folder || 0, dot: view === 'folder' && showDot() });
      if (s !== seq) return;
      items = r.items; cur = r.folder; path = r.path;
      sel = new Set([...sel].filter((i) => items.some((n) => n.id === i)));
      draw();
    } catch (e) { if (folder && e.status === 404) go('folder', null); else oops(e); }
  }
  function draw() {
    const v = VIEWS.find((x) => x[0] === view);
    side.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === view && !q));
    const c = [h('button', { onclick: () => { q = search.value = ''; go(view, null); } }, q ? 'Hasil pencarian' : v[1])];
    if (!q) path.forEach((p) => { const b = h('button', { onclick: () => go('folder', p.id) }, p.name); dropZone(b, () => p.id); c.push(icon('chevron-right', 14), b); });
    crumbs.replaceChildren(...c);
    win.setTitle(q ? 'Cari file' : cur ? cur.name : v[1]);
    newB.hidden = upB.hidden = !canWrite();
    pasteB.hidden = !canWrite() || !clip.ids.length;
    emptyB.hidden = view !== 'trash' || !items.length || !!q;
    viewB.replaceChildren(icon(grid ? 'list' : 'layout-grid')); sortB.replaceChildren(icon(asc ? 'arrow-up' : 'chevron-down'));
    if (q || (view !== 'recent' && view !== 'trash')) items.sort(A.sorter(sort, asc));
    listEl.className = 'flist ' + (grid ? 'grid' : 'rows');
    if (!items.length) { const [a, b] = EMPTY[q ? 'search' : view]; listEl.replaceChildren(h('div.empty', null, icon(q ? 'search' : v[2], 34), h('b', null, a), h('p', null, b))); mark(); return; }
    listEl.replaceChildren(...items.map(item));
    mark();
  }
  function item(n, i) {
    const img = grid && kindOf(n) === 'image' && n.size < 8e6;
    const el = h('div.fitem', { role: 'option', 'data-id': n.id, draggable: !isTouch() && view !== 'trash', title: label(n) },
      img ? h('i.fi.th', null, thumb(n)) : fileIcon(n, grid ? 26 : 19),
      h('span.fn', null, label(n)), n.star && h('span.fm', null, icon('star', 13)),
      h('span.fd', null, view === 'trash' ? 'Dihapus ' + when(n.trashed) : when(n.updated)),
      h('span.fs', null, n.kind === 'file' ? size(n.size) : ''),
      btn('ellipsis-vertical', 'Menu ' + label(n), (e) => { e.stopPropagation(); if (!sel.has(n.id)) { sel = new Set([n.id]); mark(); } menu(nodeMenu(picked(), view), e.currentTarget); }));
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
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); if (held || e.pointerType === 'touch') return; if (!sel.has(n.id)) { sel = new Set([n.id]); mark(); } menu(nodeMenu(picked(), view), { x: e.clientX, y: e.clientY }); });
    el.addEventListener('dragstart', (e) => { if (!sel.has(n.id)) { sel = new Set([n.id]); mark(); } e.dataTransfer.setData('x-meja', JSON.stringify([...sel])); });
    if (n.kind === 'folder' && view !== 'trash') dropZone(el, () => n.id);
    return el;
  }
  const open = guard(async (n) => {
    if (view === 'trash') return menu(nodeMenu([n], view), listEl.querySelector(`[data-id="${n.id}"]`));
    if (n.kind === 'folder') { q = search.value = ''; go('folder', n.id); } else await openNode(n);
  });
  function mark() {
    listEl.querySelectorAll('.fitem').forEach((el) => { const s = sel.has(el.dataset.id); el.classList.toggle('sel', s); el.setAttribute('aria-selected', s); });
    listEl.classList.toggle('multi', multi);
    const p = picked();
    selBar.hidden = !(multi || p.length > 1);
    selBar.replaceChildren(btn('x', 'Batalkan pilihan', () => { sel.clear(); multi = false; mark(); }), h('b', null, p.length + ' dipilih'), h('span.sp'), p.length ? h('button.b', { onclick: (e) => menu(nodeMenu(p, view), e.currentTarget) }, 'Tindakan', icon('chevron-down', 15)) : '');
  }
  listEl.addEventListener('click', (e) => { if (e.target === listEl) { sel.clear(); multi = false; mark(); } });
  listEl.addEventListener('contextmenu', (e) => { e.preventDefault(); if (canWrite()) spaceMenu({ x: e.clientX, y: e.clientY }, folder, { sort: () => [sort, asc], setSort, extra: [cur && { label: 'Properti', icon: 'info', run: () => infoDialog(cur) }] }); else if (view === 'trash') menu([{ label: 'Kosongkan Sampah', icon: 'trash-2', danger: true, off: !items.length, run: A.emptyTrash }], { x: e.clientX, y: e.clientY }); });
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
    else if (k === 'F2' && p.length === 1) await renameNode(p[0]);
    else if (k === 'Delete' && p.length) await trashNodes(p);
    else if (c && (k === 'c' || k === 'x') && p.length) take(p.map((n) => n.id), k === 'x'); else if (c && k === 'z') { e.preventDefault(); A.undo(); }
    else if (c && k === 'v' && canWrite()) await paste(folder);
  }));
  dropZone(listEl, () => (canWrite() ? folder : undefined));
  const usage = debounce(async () => { try { const u = await get('usage'); side.querySelector('.fuse').textContent = size(u.used) + ' terpakai'; } catch { /* tidak penting */ } }, 400);
  const fresh = debounce(() => { load(); usage(); }, 60);
  bus.addEventListener('files', fresh);
  win.onclose = () => { bus.removeEventListener('files', fresh); return true; };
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
