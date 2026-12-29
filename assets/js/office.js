// Editor Office dari Puter (folder editor/) di dalam jendela ekoffice. Penyimpanan dan AI dilayani editor/sdk.js.
import { VERSI, h, icon, btn, menu, dialog, toast, changed, post, get, read, state, guard, createFile, confirmBox, appName, pickFiles } from './core.js';
import { Win, windows } from './wm.js';
import { pickFolder, fileIcon, versionsDialog } from './files.js';
import { sendDialog } from './transfer.js';
import { KINDS, kindOf, label } from './types.js';
import { chain } from './ai.js';

export const APPS = {
  documents: { kind: 'docx', name: 'Dokumen', ext: '.docx' }, spreadsheet: { kind: 'xlsx', name: 'Spreadsheet', ext: '.xlsx' },
  presentation: { kind: 'pptx', name: 'Presentasi', ext: '.pptx' }, whiteboard: { kind: 'papan', name: 'Papan tulis', ext: '.papan' }, pdf: { kind: 'pdf', name: 'PDF', ext: '.pdf' },
  foto: { kind: 'foto', name: 'Editor foto', ext: '.photo' }, video: { kind: 'proyekvideo', name: 'Editor video', ext: '.video' },
};
const strip = (s) => String(s || '').replace(/^(● ?)?Untitled\b/, '$1Tanpa judul').replace(/\s+[—–-]\s+(Documents|Spreadsheet|Presentation|Whiteboard|PDF Editor)$/i, '').replace(/\.(docx|xlsx|pptx|pdf|papan)$/i, '');

/** Buka satu file, atau halaman kosong bila node tidak ada. */
export async function open(app, node, parent = null, start = false, tamu = null) {
  const a = APPS[app], k = KINDS[a.kind];
  await (await import('./unduhan.js')).siap(app);
  const win = new Win({ title: node ? label(node) : a.name, icon: k.icon, color: k.color, w: 1240, h: 780, key: tamu ? tamu.key : node ? 'f' + node.id : 'app-' + app });
  if (tamu) win.setTitle(tamu.nama);
  let real = false, cur = node?.id;
  const load = h('div.eload', null, h('span.spin'), h('p', null, 'Membuka ' + a.name + '…')), frame = h('iframe.oframe', { title: a.name, allow: 'clipboard-read; clipboard-write; fullscreen; microphone; camera; local-fonts; display-capture' });
  const antri = { n: 0, izin: {} };
  /** Beberapa gambar yang diminta bersamaan memakai satu persetujuan. */
  const gambar = async (t, o) => { if (!antri.n++) antri.izin = {}; try { return await (await import('./ai-gambar.js')).buatGambar(t, { status: host.status, izin: antri.izin, ...o }); } finally { antri.n--; } };
  /** Suara dan teks dari suara diminta potongan demi potongan, jadi satu persetujuan berlaku selama permintaannya beruntun. Video selalu ditanya satu per satu. */
  const setuju = {}, media = (fn, jenis) => async (x, o) => {
    const s = setuju[jenis] ||= { n: 0, t: 0, izin: {} }; if (!s.n && Date.now() - s.t > 2e4) s.izin = {}; s.n++;
    try { return await (await import('./ai-media.js'))[fn](x, { status: host.status, izin: s.izin, ...o }); } finally { s.n--; s.t = jenis === 'video' ? 0 : Date.now(); }
  };
  const host = { app,
    user: state.prefs.name || 'Pengguna', tamu: !!tamu, net: () => import('./sambung.js'), changed, items: null, theme: { light: 'light', dark: 'dark' }[state.prefs.theme] || 'system', parent: node?.parent ?? parent, error: (e) => toast(e.message || 'Gagal menyimpan', { kind: 'err' }),
    title(t) { t = strip(t); if (t && !/^(Documents|Spreadsheet|Presentation|Whiteboard|PDF Editor)$/i.test(t)) win.setTitle(t); },
    focus: () => win.focus(false), exit() { real = true; setTimeout(() => win.close()); } /* setTimeout: penutupan sebelumnya harus selesai dulu */,
    pickDir: () => pickFolder('Pilih folder'), pickOpen, pickSave: (name) => pickSave(name, host.parent),
    ai: async (m, o) => (await import('./ai-alat.js')).chat(m, o, host), gambar, pilihGambar: async (o) => (await import('./ai-cari.js')).pilihGambar({ app, ...o }), video: media('buatVideo', 'video'), bacakan: media('bacakan', 'suara'), dengar: media('dengar', 'dengar'), hemat: () => { const e = chain()[0]; return !e || /^(expert|groq|cerebras|lokal|server|chat)$/.test(e.p); }, about,
  };
  const items = async (n) => { host.items = [{ path: await pathOf(n), name: n.name, size: n.size, uid: n.id, is_dir: false }]; };
  if (node) await items(node);
  if (['documents', 'spreadsheet', 'whiteboard'].includes(app)) {
    win.bersama = { app, frame, tamu, tombol: h('button.b.bsmb', { type: 'button', title: 'Kerjakan bersama orang atau perangkat lain', onclick: guard(async () => (await import('./bersama.js')).bagikan(win)) }, icon('users', 17), h('span', null, 'Bersama')) };
    win.extra.append(win.bersama.tombol);
    host.bagikan = () => win.bersama.tombol.click();
  }
  if (app === 'documents') host.pustaka = await (await import('./pustaka-editor.js')).untuk(host);
  if (!tamu && app !== 'pdf') host.sisipGambar = guard(async () => (await import('./gambar-editor.js')).sisipkan(host, frame));
  // nomor versi di alamat: browser tidak bisa memakai halaman editor lama yang masih tersimpan
  const url = `editor/${app}/index.html?v=${VERSI.code}${tamu ? tamu.hash : start ? '#/home' : ''}`;
  /** Muat ulang isi jendela, misalnya setelah filenya diubah dari perangkat lain. */
  win.muat = async () => { if (!node) return; await items((await get('info', { id: node.id })).node); host.onclose = null; await new Promise((ok) => { frame.addEventListener('load', ok, { once: true }); frame.src = 'about:blank'; }); frame.src = url; };
  let CT = null; // catatan bacaan, hanya untuk PDF
  if (node) win.extra.append(btn('ellipsis-vertical', 'Menu file', (e) => menu([
    { label: 'Riwayat versi', icon: 'history', run: () => versionsDialog(node) },
    { label: 'Kirim ke perangkat lain', icon: 'share-2', run: () => sendDialog([node]) },
    CT && { label: 'Unduh catatan', icon: 'notebook-pen', off: !CT.item.length, run: CT.unduh },
    ['docx', 'xlsx', 'pptx', 'pdf'].includes(a.kind) && { label: 'Jadikan ebook (EPUB)', icon: 'book-open', run: async () => { const x = await (await import('./ebook-ubah.js')).toEpub(node); if (x) await (await import('./apps.js')).openNode(x); } },
    { label: 'Tentang editor ini', icon: 'info', run: about },
  ], e.currentTarget)));
  const { hiasEditor } = await import('./gaya.js'); host.hias = hiasEditor;
  if (app === 'video') { const { pilihanMedia } = await import('./ai-media.js'); Object.defineProperty(host, 'videoAda', { get: () => pilihanMedia('video') }); }
  if (app === 'foto' || app === 'video') { const { pilihanGambar } = await import('./ai-gambar.js'); Object.defineProperty(host, 'pelukisAda', { get: pilihanGambar }); }
  if (window.EkoHP) host.equip = (await import('./hp.js')).equip;
  frame.eko = host;
  win.onclose = async () => {
    if (win.bersama && !real && !tamu && !await (await import('./bersama.js')).menutup(win)) return false;
    if (real || !host.onclose) { tamu?.tutup(); return true; }
    host.onclose(); // editor menyimpan dulu, lalu memanggil exit() sendiri
    return false;
  };
  const t0 = Date.now(), tick = setInterval(() => { if (Date.now() - t0 > 15000 || frame.contentDocument?.querySelector('[role=toolbar], [role=tablist], [role=menubar], main, nav')) { clearInterval(tick); load.remove(); } }, 150);
  win.el.classList.add('owin');
  if (['documents', 'spreadsheet', 'presentation', 'whiteboard', 'video'].includes(app)) frame.addEventListener('load', guard(async () => { if (/\/editor\//.test(frame.contentWindow?.location.pathname || '')) (await import('./ai-berkas.js')).pasang(host, frame, (accept) => pickOpen({ accept, tanpaAmbil: true })); }));
  frame.src = url;
  win.body.append(frame, load);
  if (app === 'pdf' && node && !tamu) CT = await (await import('./catatan-pdf.js')).pasang(win, node, frame).catch((e) => { console.error(e); return null; });
  if (app === 'pdf' && node && !tamu) {
    host.frame = frame; frame.addEventListener('load', () => { const d = frame.contentDocument; if (d?.head && /\/editor\//.test(d.location.pathname)) d.head.append(Object.assign(d.createElement('link'), { rel: 'stylesheet', href: '../asisten.css' })); });
    (await import('./ai-pdf.js')).pasang(win, node, host);
  }
  if (tamu?.papan) (async () => { for (let i = 0; i < 200 && !frame.contentWindow?.ekoBersama; i++) await new Promise((ok) => setTimeout(ok, 150)); await frame.contentWindow.ekoBersama.gabung(tamu.papan); })().catch((e) => toast(e.message, { error: true }));
  return win;
}
async function pathOf(n) { const { path } = await get('list', { view: 'folder', id: n.parent || 0 }); return '/' + [...path.map((p) => p.name), n.name].join('/'); }

/** Pilih file yang ada, atau ambil dari perangkat. accept: '.docx' atau ['.png', 'image/*']. */
export async function pickOpen({ accept, tanpaAmbil } = {}) {
  const want = [accept].flat(2).filter(Boolean).flatMap((x) => String(x).split(',')).map((x) => x.trim().toLowerCase()), fits = (n) => !want.length || want.some((x) => (x.startsWith('.') ? n.name.toLowerCase().endsWith(x) : x.startsWith('image') ? kindOf(n) === 'image' : true));
  let at = null, form;
  const path = h('div.crumbs'), box = h('div.pick');
  const load = guard(async () => {
    const r = await get('list', { view: 'folder', id: at || 0 });
    path.replaceChildren(h('button', { type: 'button', onclick: () => { at = null; load(); } }, 'Beranda'), ...r.path.flatMap((p) => [icon('chevron-right', 14), h('button', { type: 'button', onclick: () => { at = p.id; load(); } }, p.name)]));
    const l = r.items.filter((n) => n.kind === 'folder' || fits(n)).sort((a, b) => (a.kind !== b.kind ? (a.kind === 'folder' ? -1 : 1) : a.name.localeCompare(b.name, 'id', { numeric: true })));
    box.replaceChildren(...(l.length ? l.map((n) => h('button', { type: 'button', onclick: () => { if (n.kind === 'folder') { at = n.id; load(); } else form.closest('form').done(n.id); } }, fileIcon(n, 18), n.name)) : [h('p.mut', null, 'Tidak ada file yang cocok di folder ini.')]));
  });
  const dev = h('button.b', { type: 'button', onclick: guard(async () => { const [f] = await pickFiles(want.join(',')); if (f) { const n = await createFile(at, f.name, f); form.closest('form').done(n.id); } }) }, icon('upload', 16), 'Ambil dari perangkat');
  form = h('div', null, path, box, !tanpaAmbil && dev); load();
  return (await dialog({ title: tanpaAmbil ? 'Pilih file' : 'Buka file', body: form, buttons: [{ label: 'Batal' }] })) || null;
}
async function pickSave(name, parent) {
  let at = parent; if (at && (await get('list', { view: 'folder', id: at })).path[0]?.name === '.perangkat') at = null;
  const ext = /\.[^.]+$/.exec(name)?.[0] || '', f = h('input.f', { value: name.slice(0, name.length - ext.length), 'aria-label': 'Nama file', maxLength: 170 }), where = h('b', null, 'Beranda');
  const show = async () => { where.textContent = at ? (await get('list', { view: 'folder', id: at })).folder.name : 'Beranda'; }; await show();
  const ok = await dialog({ title: 'Simpan file', body: h('div', null, f, h('div.srow', null, h('span', null, 'Folder: ', where), h('button.b', { type: 'button', onclick: guard(async () => { const v = await pickFolder('Simpan di folder'); if (v !== undefined) { at = v; await show(); } }) }, icon('folder', 15), 'Ganti'))), buttons: [{ label: 'Batal' }, { label: 'Simpan', value: true, primary: true }] });
  const v = f.value.trim(); if (!ok || !v) return null;
  const full = v.toLowerCase().endsWith(ext.toLowerCase()) ? v : v + ext, old = (await get('list', { view: 'folder', id: at || 0 })).items.find((n) => n.kind === 'file' && n.name.toLowerCase() === full.toLowerCase());
  if (old && !await confirmBox('Timpa file?', `"${full}" sudah ada di folder ini. Isi lamanya tetap ada di Riwayat versi.`, 'Timpa')) return null;
  return { name: full, parent: at, over: old?.id };
}
export const about = () => dialog({ title: 'Tentang editor', body: h('div', null, h('p', null, 'Editor dokumen, spreadsheet, presentasi, papan tulis, PDF, foto, dan video di ', appName(), ' diadaptasi dari proyek sumber terbuka Everything buatan Puter Technologies Inc., dengan perubahan agar berjalan tanpa akun dan menyimpan file di perangkat ini.'), h('p', null, 'Lisensi: MIT untuk Documents, AGPL-3.0 untuk Spreadsheet, Presentation, Whiteboard, PDF, Photo Studio, dan Video Studio.'), h('p', null, h('a', { href: 'editor/SUMBER.html', target: '_blank', rel: 'noopener' }, 'Kode sumber dan daftar perubahan'))), buttons: [{ label: 'Tutup', primary: true }] });
