// Titik masuk: desktop, bilah tugas, dan beranda HP.
import { state, loadPrefs, setPrefs, appName, get, h, icon, btn, menu, bus, guard, isPhone, isTouch, when, size, toast, debounce, dialog, pickFiles, createFile } from './core.js';
import { setArea, windows, active, winMenu, arrange, showDesktop } from './wm.js';
import { KINDS, label, kindOf } from './types.js';
import { openFiles, fileIcon, nodeMenu, dropZone, renameNode, trashNodes, spaceMenu, showDot, take, paste } from './files.js';
import { applyWall, wallDialog, sorter, undo, emptyTrash } from './aksi.js';
import { openNode, create, templates, openTool } from './apps.js';
import { PERANGKAT, susulkan } from './folder.js';
import * as asal from './asal.js';
import * as pasang from './pasang.js';
import * as baru from './baru.js';
import * as kampanye from './kampanye.js';
import { logo, pasangGaya, kartu as kartuGaya } from './gaya.js';
import { moveDialog, awaitMove, receiveCode, remind, keep } from './transfer.js';

const root = document.getElementById('app');

export const APPS = [
  { id: 'files', name: 'File', icon: 'folder', color: '#d99a2b', run: () => openFiles() },
  { id: 'doc', name: 'Dokumen', icon: 'file-text', color: '#2f6bd0', run: () => create('doc') },
  { id: 'sheet', name: 'Spreadsheet', icon: 'table-2', color: '#1c8a57', run: () => create('sheet') },
  { id: 'slide', name: 'Presentasi', icon: 'presentation', color: '#d9622b', run: () => create('slide') },
  { id: 'pdf', name: 'Editor PDF', icon: 'file-pen', color: '#b3352f', run: async () => (await import('./office.js')).open('pdf') },
  { id: 'board', name: 'Papan tulis', icon: 'pen-tool', color: '#0f7c8a', run: () => create('board') },
  { id: 'foto', name: 'Editor foto', icon: 'camera', color: '#8a3fa0', run: async () => (await import('./office.js')).open('foto') },
  { id: 'video', name: 'Editor video', icon: 'clapperboard', color: '#c2571b', run: async () => (await import('./office.js')).open('video') },
  { id: 'ebook', name: 'Ebook', icon: 'book-open', color: '#9a5b13', run: () => ebooks() },
  { id: 'pindai', name: 'Pindai & OCR', icon: 'scan-text', color: '#2d6a8f', run: async () => (await import('./pindai.js')).buka() },
  { id: 'pustaka', name: 'Referensi', icon: 'book-marked', color: '#3f6f4a', run: async () => (await import('./pustaka.js')).buka() },
  { id: 'text', name: 'Editor teks', icon: 'notebook-text', color: '#8a7a2e', run: async () => (await import('./text.js')).buka() },
  { id: 'ai', name: 'Asisten AI', icon: 'sparkles', color: '#4a55b5', run: async () => (await import('./ai-panel.js')).open() },
  { id: 'tpl', name: 'Templat', icon: 'layers', color: '#7a4fc4', run: () => templates() },
  { id: 'cloud', name: 'Buka dari cloud', icon: 'cloud', color: '#2b7fb8', run: async () => (await import('./awan.js')).openDialog() },
  { id: 'bersama', name: 'Kerja bersama', icon: 'users', color: '#2f7d5b', run: async () => (await import('./bersama.js')).buka() },
  { id: 'move', name: 'Pindah data', icon: 'folder-input', color: '#a8436b', run: moveDialog },
  { id: 'donasi', name: 'Donasi', icon: 'heart', color: '#b83a5b', run: async () => (await import('./donasi.js')).open(APPS) },
  { id: 'phone', name: 'Buka di HP', icon: 'smartphone', color: '#0f766e', run: () => openTool('phone'), deskOnly: true },
  { id: 'gaya', name: 'Personalisasi', icon: 'palette', color: '#a4508b', run: () => openTool('gaya') },
  { id: 'set', name: 'Pengaturan', icon: 'settings', color: '#5c6664', run: () => openTool('settings') },
  { id: 'tentang', name: 'Tentang', icon: 'info', color: '#4b6b8a', run: () => openTool('tentang') },
];
/** Di Android, jenis file ebook sering tidak dikenal pemilih file, jadi semua file ditampilkan. */
const BUKU = /Android/.test(navigator.userAgent) ? '' : '.epub,.mobi,.azw,.azw3,.prc,.djvu,.djv,.cbz,.cbr,.cb7,.cbt,.txt,.md,.html,.htm,.csv';
/** Pilih ebook yang ada, buat baru, atau ambil dari perangkat. */
async function ebooks() {
  const l = (await get('list', { view: 'all' })).items.filter((n) => n.kind === 'file' && ['ebook', 'komik', 'djvu'].includes(kindOf(n)));
  const U = () => import('./ebook-ubah.js'), nc = (await get('catatanSemua')).reduce((a, c) => a + Object.keys(c.item).length, 0); let form;
  const row = (i, t, s, f) => h('button', { type: 'button', onclick: () => { form.closest('form').done(); guard(f)(); } }, h('i', { style: '--c:#9a5b13' }, icon(i, 20)), h('span', null, h('b', null, t), h('small', null, s)));
  form = h('div.ways', null, row('pencil', 'Tulis ebook baru', 'Mulai dari halaman kosong.', async () => (await U()).newBook()), row('file-output', 'Ubah file menjadi ebook', 'Word, PDF, PowerPoint, Excel, teks, atau halaman web.', convertPick), row('upload', 'Buka dari perangkat ini', 'EPUB, MOBI, AZW, AZW3, DJVU, komik CBR/CBZ, TXT, HTML, atau CSV.', async () => { const [f] = await pickFiles(BUKU); if (!f) return; const n = await createFile(undefined, f.name, f); await openNode(n, /\.(txt|md|html?|csv|tsv)$/i.test(n.name) ? 'ebook' : undefined); }), nc > 0 && row('notebook-pen', 'Catatan bacaan', `${nc} catatan. Lihat atau unduh.`, async () => (await import('./catatan.js')).daftar()), l.map((n) => row('book-open', label(n), when(n.opened || n.updated), () => openNode(n))));
  await dialog({ title: 'Ebook', body: form });
}
async function convertPick() { const [f] = await pickFiles('.docx,.pdf,.pptx,.xlsx,.csv,.txt,.md,.html,.htm'); if (!f) return; const n = await createFile(undefined, f.name, f), x = await (await import('./ebook-ubah.js')).toEpub(n); if (x) await openNode(x); }
const tile = (a, size = 26) => h('button.tile', { onclick: () => { closeStart(); guard(a.run)(); }, oncontextmenu: (e) => { if (isPhone()) return; e.preventDefault(); menu(shell.appMenu(a), { x: e.clientX, y: e.clientY }); } }, h('i', { style: `--c:${a.color}` }, icon(a.icon, size)), h('span', null, a.name));

export function applyPrefs() {
  const p = state.prefs;
  document.documentElement.dataset.theme = p.theme || 'auto';
  document.documentElement.dataset.bar = ['kiri', 'kanan'].includes(p.bar) ? p.bar : 'bawah';
  applyWall().catch(console.error);
  return pasangGaya().catch(console.error);
}

async function start() {
  await loadPrefs();
  await kampanye.muat();
  await applyPrefs();
  shell();
  keep();
  kampanye.mulai();
  asal.start();
  if (window.EkoHP) await guard((await import('./hp.js')).start)({ openOuter: asal.openOuter, receiveCode, gabung });
  if (window.EkoHP) import('./perbarui.js').then((m) => m.start()).catch(console.error); else baru.start().catch(console.error);
  setTimeout(() => import('./unduhan.js').then((m) => m.start()).catch(console.error), 10000);
  setTimeout(guard(susulkan), 3000); addEventListener('eko-izin', guard(susulkan));
  if (state.prefs.pasangan?.length) setTimeout(() => import('./bersama.js').then((m) => m.mulaiPerangkat()).catch(console.error), 2500);
  await incoming();
  const r = await get('list', { view: 'folder' });
  remind(r.items);
}
const gabung = async (kode) => (await import('./bersama.js')).gabung(kode);
/** Alamat #t/KODE (terima data) dan #b/KODE (kerja bersama) berasal dari pindaian QR. */
async function incoming() {
  if (location.hash === '#bagikan') { history.replaceState(null, '', location.pathname); return guard(asal.shared)(); }
  if (location.hash === '#pindah') { history.replaceState(null, '', location.pathname); return awaitMove(); }
  const m = /^#([tb])\/([A-Z2-9]{12})$/.exec(location.hash);
  if (!m) return; const bareng = m[1] === 'b';
  history.replaceState(null, '', location.pathname);
  // di Android, tawarkan aplikasi ekoffice yang mungkin sudah terpasang
  if (/Android/.test(navigator.userAgent) && await dialog({ title: bareng ? 'Buka di mana?' : 'Terima di mana?', body: h('p', null, bareng ? 'Kerja bersama bisa dibuka di aplikasi ekoffice atau di browser ini.' : 'Data bisa disimpan di aplikasi ekoffice atau di browser ini. Keduanya punya penyimpanan sendiri.'), buttons: [{ label: 'Browser ini', value: 'web', primary: true }, { label: 'Aplikasi ekoffice', value: 'app' }] }) === 'app') {
    location.href = `intent://terima?${bareng ? 'b' : 'k'}=${m[2]}&u=${encodeURIComponent(location.origin + location.pathname)}#Intent;scheme=ekoffice;package=id.ekoffice.app;S.browser_fallback_url=${encodeURIComponent(new URL('ekoffice.apk', location.href).href)};end`; return;
  }
  await guard(bareng ? gabung : receiveCode)(m[2]);
}

/* ---------- desktop dan beranda HP ---------- */
let startEl;
function closeStart() { if (startEl) { startEl.remove(); startEl = null; document.querySelector('.startb')?.classList.remove('on'); } }
function toggleStart() {
  if (startEl) return closeStart();
  const s = h('input.f', { type: 'search', placeholder: 'Cari aplikasi atau file', 'aria-label': 'Cari aplikasi atau file' });
  const grid = h('div.sgrid'), res = h('div.sres');
  const show = async () => {
    const q = s.value.trim().toLowerCase();
    grid.replaceChildren(...APPS.filter((a) => a.name.toLowerCase().includes(q)).map((a) => tile(a)));
    const r = await get('list', q ? { view: 'search', q } : { view: 'recent' });
    if (q !== s.value.trim().toLowerCase()) return;
    res.replaceChildren(h('h3', null, q ? 'File' : 'Terakhir dibuka'), ...(r.items.length ? r.items.slice(0, 7).map(recentRow) : [h('p.mut', null, q ? 'Tidak ada file yang cocok.' : 'Belum ada file yang dibuka.')]));
  };
  s.oninput = debounce(guard(show), 180);
  s.onkeydown = (e) => { if (e.key === 'Enter') (grid.querySelector('button') && s.value ? grid : res).querySelector('button')?.click(); };
  startEl = h('div.start', { role: 'dialog', 'aria-label': 'Menu mulai', onkeydown: (e) => { if (e.key === 'Escape') closeStart(); } }, s, pasang.perlu() ? pasang.kartu(closeStart) : h('div', { hidden: true }), grid, res, h('footer', null, h('span.mut', null, 'Tersimpan di perangkat ini'), h('span.sp'), btn('folder-input', 'Pindah data', () => { closeStart(); guard(moveDialog)(); }), btn('settings', 'Pengaturan', () => { closeStart(); openTool('settings'); })));
  document.querySelector('.desk').append(startEl);
  document.querySelector('.startb').classList.add('on');
  guard(show)();
  s.focus();
}
const recentRow = (n) => h('button.rr', { onclick: () => { closeStart(); guard(openNode)(n); } }, fileIcon(n, 18), h('span', null, h('b', null, label(n)), h('small', null, KINDS[kindOf(n)].label + (n.luar ? ' · di folder ' + PERANGKAT : '') + ' · diubah ' + when(n.updated).toLowerCase())));
function shell() {
  const desk = h('div.desk'), wins = h('div.wins'), icons = h('div.dicons'), tasks = h('div.tasks'), clock = h('div.clock'), home = h('main.home');
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  const top = h('header.top', null, h('div.brand', null, kampanye.merk(logo(), appName())), kampanye.slot('atas1', 'tulisan'), h('span.sp'), pasang.tombol(), baru.tombol(), h('button.find', { onclick: () => toggleStart() }, icon('search', 15), 'Cari aplikasi atau file'),
    btn('sparkles', 'Asisten AI', guard(APPS.find((a) => a.id === 'ai').run)), btn('folder-input', 'Pindah data', guard(moveDialog)), btn('smartphone', 'Buka di HP', () => openTool('phone')), btn('monitor', 'Tampilkan desktop', showDesktop), btn('expand', 'Layar penuh', guard(full)), btn('settings', 'Pengaturan', () => openTool('settings')), clock);
  const pins = h('div.pins'), PINS = ['files', 'doc', 'sheet', 'slide', 'pdf', 'board', 'text'];
  // Pintasan aplikasi disembunyikan secara bawaan: sering salah klik saat mencari file yang sedang dikerjakan.
  const pinned = () => { const l = state.prefs.pins; return !state.prefs.pinTampil ? [] : Array.isArray(l) && l.length ? l.filter((x) => APPS.some((a) => a.id === x)) : PINS; };
  const setPins = guard(async (l) => { await setPrefs({ pins: l, pinTampil: l.length > 0 }); bus.dispatchEvent(new Event('prefs')); });
  const appMenu = (a) => [
    { label: 'Buka ' + a.name, icon: a.icon, run: a.run },
    ['doc', 'sheet', 'slide'].includes(a.id) && { label: 'Baru dari templat', icon: 'layers', run: () => templates(undefined, a.id) },
    ['doc', 'sheet', 'slide', 'board'].includes(a.id) && { label: 'Layar awal editor', icon: 'house', run: async () => (await import('./office.js')).open({ doc: 'documents', sheet: 'spreadsheet', slide: 'presentation', board: 'whiteboard' }[a.id], null, null, true) }, '-',
    pinned().includes(a.id) ? { label: 'Lepas dari bilah tugas', icon: 'x', run: () => setPins(pinned().filter((x) => x !== a.id)) } : { label: 'Sematkan ke bilah tugas', icon: 'plus', run: () => setPins([...pinned(), a.id]) },
  ];
  shell.appMenu = appMenu;
  const drawPins = () => { pins.hidden = !pinned().length; pins.replaceChildren(...pinned().map((id) => APPS.find((a) => a.id === id)).map((a) => h('button.pin', { title: a.name, 'aria-label': a.name, draggable: true, ondragstart: (e) => e.dataTransfer.setData('x-pin', a.id), ondragover: (e) => { if (e.dataTransfer.types.includes('x-pin')) e.preventDefault(); }, ondrop: (e) => { const id = e.dataTransfer.getData('x-pin'); if (!id || id === a.id) return; e.preventDefault(); const l = pinned().filter((x) => x !== id); l.splice(l.indexOf(a.id), 0, id); setPins(l); }, onclick: guard(a.run), oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); menu(appMenu(a), e.currentTarget); } }, h('i', { style: `--c:${a.color}` }, icon(a.icon, 21))))); };
  const bar = h('footer.bar', { oncontextmenu: (e) => { e.preventDefault(); const n = windows.length; menu([
    { label: 'Tampilkan desktop', icon: 'monitor', off: !n, run: showDesktop },
    { label: 'Susun jendela', icon: 'layout-grid', sub: n ? [{ label: 'Petak', run: () => arrange('petak') }, { label: 'Berdampingan', run: () => arrange('sisi') }, { label: 'Bertumpuk', run: () => arrange('tumpuk') }] : [] },
    { label: 'Tutup semua jendela', icon: 'x', off: !n, run: async () => { for (const w of [...windows]) await w.close(); } }, '-',
    { label: 'Letak bilah tugas', icon: 'panel-bottom', sub: [['bawah', 'Bawah'], ['kiri', 'Kiri'], ['kanan', 'Kanan']].map(([k, label]) => ({ label, on: (state.prefs.bar || 'bawah') === k, run: async () => { await setPrefs({ bar: k }); bus.dispatchEvent(new Event('prefs')); } })) },
    { label: 'Tampilkan pintasan aplikasi', icon: 'layout-grid', on: !!state.prefs.pinTampil, run: async () => { await setPrefs({ pinTampil: !state.prefs.pinTampil }); bus.dispatchEvent(new Event('prefs')); } },
    state.prefs.pinTampil && { label: 'Kembalikan aplikasi bawaan', icon: 'rotate-ccw', run: () => setPins(PINS) },
    { label: 'Pengaturan', icon: 'settings', run: () => openTool('settings') },
  { id: 'tentang', name: 'Tentang', icon: 'info', color: '#4b6b8a', run: () => openTool('tentang') },
  ], { x: e.clientX, y: e.clientY }); } }, h('nav.dock', { 'aria-label': 'Aplikasi' }, h('button.startb', { 'aria-label': 'Semua aplikasi', title: 'Semua aplikasi', onclick: (e) => { e.stopPropagation(); toggleStart(); } }, logo(), h('span', null, 'Aplikasi')), pins, h('span.sepv'), tasks));
  drawPins(); bus.addEventListener('prefs', drawPins); bus.addEventListener('donasi', guard(async () => (await import('./donasi.js')).open(APPS)));
  root.replaceChildren(h('div.shell', null, top, desk, bar));
  desk.append(home, icons, wins);
  const kenal = kartuGaya(() => openTool('gaya')); if (kenal) kenal.classList.add('desk1');
  desk.append(h('div.pojok', null, kampanye.slot('desk1'), kenal));
  setArea(wins);

  const tick = () => { const d = new Date(); clock.replaceChildren(h('b', null, d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })), h('small', null, d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }))); };
  tick(); setInterval(tick, 10000);

  /* ikon di desktop: isi Beranda ditambah Sampah */
  let sel = new Set(), list = [];
  const order = () => [localStorage.dsortir || 'name', localStorage.durut !== 'turun'], TRASH = 'sampah';
  const mark = () => icons.querySelectorAll('.di').forEach((el) => el.classList.toggle('sel', sel.has(el.dataset.id)));
  const picked = () => list.filter((n) => sel.has(n.id));
  let jendelaSampah; // klik dua kali tidak membuka dua jendela
  const bukaSampah = () => { if (jendelaSampah?.el.isConnected && jendelaSampah.title === 'Sampah') jendelaSampah.focus(); else jendelaSampah = openFiles({ view: 'trash' }); };
  const drawIcons = guard(async () => {
    const [r, t] = await Promise.all([get('list', { view: 'folder', id: 0, dot: showDot() }), get('list', { view: 'trash' })]);
    list = r.items.sort(sorter(...order())).slice(0, 120); sel = new Set([...sel].filter((id) => list.some((n) => n.id === id)));
    const bin = h('button.di', { 'data-id': TRASH, title: t.items.length ? `Sampah, ${t.items.length} item` : 'Sampah kosong', onclick: () => { sel.clear(); mark(); bukaSampah(); }, oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); menu([{ label: 'Buka', icon: 'folder', run: () => openFiles({ view: 'trash' }) }, { label: 'Kosongkan Sampah', icon: 'trash-2', danger: true, off: !t.items.length, run: emptyTrash }], { x: e.clientX, y: e.clientY }); },
      ondragover: (e) => { if (e.dataTransfer.types.includes('x-meja')) { e.preventDefault(); bin.classList.add('drop'); } }, ondragleave: () => bin.classList.remove('drop'), ondrop: guard(async (e) => { bin.classList.remove('drop'); const d = e.dataTransfer.getData('x-meja'); if (!d) return; e.preventDefault(); e.stopPropagation(); const l = []; for (const id of JSON.parse(d)) l.push((await get('info', { id })).node); await trashNodes(l); }) },
      h('i.fi', { style: '--c:#5c6664' }, icon(t.items.length ? 'trash-2' : 'trash', 26), t.items.length > 0 && h('b.jml', null, t.items.length > 99 ? '99+' : t.items.length)), h('span', null, 'Sampah'));
    icons.replaceChildren(...list.map((n) => {
      const only = () => { if (!sel.has(n.id)) { sel = new Set([n.id]); mark(); } };
      const el = h('button.di', { 'data-id': n.id, title: label(n), draggable: !isTouch(), onclick: (e) => { if (isTouch()) return guard(openNode)(n); if (e.ctrlKey || e.metaKey) { if (!sel.delete(n.id)) sel.add(n.id); } else if (e.shiftKey && sel.size) { const a = list.findIndex((x) => sel.has(x.id)), b = list.indexOf(n); sel = new Set(list.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.id)); } else sel = new Set([n.id]); mark(); }, ondblclick: () => { if (!isTouch()) guard(openNode)(n); },
        oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); only(); menu(nodeMenu(picked()), { x: e.clientX, y: e.clientY }); },
        ondragstart: (e) => { only(); e.dataTransfer.setData('x-meja', JSON.stringify([...sel].filter((x) => x !== TRASH))); } }, fileIcon(n, 28), h('span', null, label(n)));
      if (n.kind === 'folder') dropZone(el, () => n.id);
      return el;
    }), bin);
    mark();
  });
  icons.tabIndex = -1;
  icons.addEventListener('keydown', guard(async (e) => {
    const p = picked(), k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (k === 'enter' && p.length) { e.preventDefault(); for (const n of p.slice(0, 8)) await openNode(n); }
    else if (k === 'f2' && p.length === 1) await renameNode(p[0]); else if (k === 'delete' && p.length) await trashNodes(p);
    else if (c && k === 'a') { e.preventDefault(); sel = new Set(list.map((n) => n.id)); mark(); } else if (c && (k === 'c' || k === 'x') && p.length) { e.preventDefault(); take(p.map((n) => n.id), k === 'x'); }
    else if (c && k === 'v') { e.preventDefault(); await paste(null); } else if (c && k === 'z') { e.preventDefault(); undo(); }
    else if (k.startsWith('arrow') && list.length) { e.preventDefault(); const rows = Math.max(1, Math.floor((icons.clientHeight - 28) / 106)), i = list.findIndex((n) => sel.has(n.id)), j = Math.max(0, Math.min(list.length - 1, i + { arrowdown: 1, arrowup: -1, arrowright: rows, arrowleft: -rows }[k])); sel = new Set([list[j].id]); mark(); icons.children[j].focus(); }
  }));
  icons.addEventListener('contextmenu', (e) => { e.preventDefault(); spaceMenu({ x: e.clientX, y: e.clientY }, null, { sort: order, setSort: (k, a) => { localStorage.dsortir = k; localStorage.durut = a ? 'naik' : 'turun'; drawIcons(); }, extra: [{ label: 'Ganti latar desktop…', icon: 'image', run: wallDialog }, { label: 'Personalisasi…', icon: 'palette', run: () => openTool('gaya') }, { label: 'Pengaturan', icon: 'settings', run: () => openTool('settings') }] }); });
  /* pilih beberapa ikon dengan menarik kotak */
  icons.addEventListener('pointerdown', (e) => {
    if (e.target !== icons || e.button || e.pointerType !== 'mouse') return;
    icons.focus({ preventScroll: true }); const A = icons.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, keep = e.ctrlKey ? new Set(sel) : new Set(), box = h('div.marq'); sel = new Set(keep); mark();
    const move = (v) => { const l = Math.min(x0, v.clientX), t = Math.min(y0, v.clientY), r = Math.max(x0, v.clientX), b = Math.max(y0, v.clientY); if (!box.isConnected) { if (r - l + b - t < 6) return; icons.append(box); } box.style.cssText = `left:${l - A.left}px;top:${t - A.top}px;width:${r - l}px;height:${b - t}px`; sel = new Set(keep); icons.querySelectorAll('.di').forEach((el) => { const q = el.getBoundingClientRect(); if (q.left < r && q.right > l && q.top < b && q.bottom > t && el.dataset.id !== TRASH) sel.add(el.dataset.id); }); mark(); };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); box.remove(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  dropZone(icons, () => null);
  document.addEventListener('pointerdown', (e) => { if (startEl && !startEl.contains(e.target) && !e.target.closest('.startb,.find')) closeStart(); });

  // Tawaran aplikasi Android, hanya di browser HP Android. Tidak ada di dalam aplikasinya sendiri.
  let apk; const tawaran = async () => {
    if (window.EkoHP || !/Android/i.test(navigator.userAgent) || state.prefs.noApk) return null;
    const v = await (apk ||= fetch('versi.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)); if (!v?.size) return apk = null;
    return h('div.apk', null, h('img', { src: 'assets/img/ikon-192.png', alt: '' }), h('span', null, h('b', null, 'Aplikasi Android'), h('small', null, `Versi ${v.name}, ${size(v.size)}`)),
      h('a.b.emas', { href: 'ekoffice.apk', download: 'ekoffice.apk', onclick: () => toast('Setelah selesai diunduh, buka ekoffice.apk lalu pilih Instal. Bila diminta, izinkan pemasangan dari browser ini.', { long: true }) }, icon('download', 17), 'Unduh'),
      btn('x', 'Sembunyikan', guard(async () => { await setPrefs({ noApk: true }); drawHome(); })));
  };
  const drawHome = guard(async () => {
    const r = (await get('list', { view: 'recent' })).items.slice(0, 8), hr = new Date().getHours(), grid = h('div.sgrid', null, APPS.filter((a) => !a.deskOnly).map((a) => tile(a)));
    home.replaceChildren(
      h('header', null, h('div', null, h('small.mhp', null, kampanye.merk(state.sponsor.logo && logo(), appName())), h('h1', null, `Selamat ${hr < 4 ? 'malam' : hr < 11 ? 'pagi' : hr < 15 ? 'siang' : hr < 19 ? 'sore' : 'malam'}${state.prefs.name ? ', ' + state.prefs.name.split(' ')[0] : ''}`))),
      kampanye.slot('atas2', 'tulisan'),
      h('button.hsearch', { onclick: () => openFiles({ search: true }) }, icon('search'), 'Cari file'),
      grid,
      h('section', null, h('h3', null, 'Terakhir dibuka'), r.length ? r.map(recentRow) : h('p.mut', null, 'Belum ada file. Tekan Dokumen atau Spreadsheet untuk membuat yang pertama.')));
    const g = kartuGaya(() => openTool('gaya')); if (g && isPhone() && !window.EkoHP) grid.after(g); else if (g && isPhone()) grid.before(g);
    grid.after(kampanye.slot('hp1'));
    const t = await tawaran(); if (t && grid.isConnected) grid.before(t);
  });
  const drawTasks = () => {
    const a = active();
    bar.querySelector('.sepv').hidden = !windows.length;
    tasks.replaceChildren(...windows.map((w) => h('button', { class: (w === a ? 'on ' : '') + (w.min ? 'min' : ''), title: w.title, onclick: () => (w === active() ? w.minimize() : w.focus()), oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); menu(winMenu(w), e.currentTarget); } }, h('i', { style: `--c:${w.color}` }, icon(w.icon, 15)), h('span', null, w.title))));
    document.body.classList.toggle('busywin', !!a);
    if (!a && isPhone()) drawHome();
  };
  bus.addEventListener('windows', drawTasks);
  bus.addEventListener('prefs', () => { top.querySelector('.brand').replaceChildren(...kampanye.merk(logo(), appName())); });
  const fresh = debounce(() => { drawIcons(); if (isPhone() && !active()) drawHome(); }, 80);
  bus.addEventListener('files', fresh);
  drawIcons(); drawHome(); drawTasks();
  matchMedia('(max-width: 760px)').addEventListener('change', drawHome);
  addEventListener('focus', debounce(() => fresh(), 1000));
}
bus.addEventListener('prefs', applyPrefs);
addEventListener('hashchange', incoming);
bus.addEventListener('prefs', () => { if (isPhone() && !active()) bus.dispatchEvent(new Event('files')); });
start().catch((e) => root.replaceChildren(h('main.gate', null, h('form', null, logo(), h('h1', null, 'Belum bisa dibuka'), h('p', null, e.message), h('button.b.pri', { type: 'button', onclick: () => location.reload() }, 'Coba lagi')))));
