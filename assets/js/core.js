// Alat bantu bersama: pembuat elemen, dialog, menu, dan pemberitahuan.
import icons from '../vendor/icons.js';
import { get, post, read, prefs } from './store.js';

export { get, post, read };

/** Pengaturan perangkat ini: name, app, theme, wall, saved (waktu cadangan terakhir). */
export const state = { prefs: {}, sponsor: {} };
export const loadPrefs = async () => { state.prefs = await prefs(); };
export const setPrefs = async (o) => { await post('prefs', o); await loadPrefs(); };
/** Nama pilihan pengguna, yang juga dipakai sistem untuk aplikasi terpasang. */
export const namaku = () => (state.prefs.app !== 'Meja' && state.prefs.app) || 'ekoffice';
/** Nama yang tampil. Selama disewa pengiklan, memakai nama sementara itu. */
export const appName = () => state.sponsor.nama?.judul || namaku();
export const isPhone = () => matchMedia('(max-width: 760px)').matches;
export const isTouch = () => matchMedia('(pointer: coarse)').matches;

/* ---------- elemen ---------- */
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.');
  const el = document.createElement(t || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'class') el.className += ' ' + v;
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return el;
}
export function icon(name, size = 18) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ''}</svg>`;
  return t.content.firstChild;
}
export const btn = (ic, title, onclick, cls = '') => h('button.ib', { type: 'button', title, 'aria-label': title, onclick, class: cls }, icon(ic));

/* ---------- format ---------- */
export function size(n) {
  if (n < 1024) return n + ' B';
  const u = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < 3);
  return n.toLocaleString('id-ID', { maximumFractionDigits: n < 10 ? 1 : 0 }) + ' ' + u[i];
}
export function when(ts) {
  const d = new Date(ts * 1000), s = Date.now() / 1000 - ts;
  if (s < 60) return 'Baru saja';
  if (s < 3600) return Math.floor(s / 60) + ' menit lalu';
  const hm = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return 'Hari ini ' + hm;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) + ' ' + hm;
}
export const splitExt = (n) => { const i = n.lastIndexOf('.'); return i > 0 ? [n.slice(0, i), n.slice(i + 1).toLowerCase()] : [n, '']; };
export { uid as rid } from './store.js';
export const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

export const toBlob = (d) => (d instanceof Blob ? d : new Blob([d]));
/** parent null: Beranda. undefined, atau folder kerja tersembunyi: ikut lokasi penyimpanan yang dipilih pengguna. */
export async function createFile(parent, name, data) {
  const bebas = parent === undefined || (!!parent && (await get('list', { view: 'folder', id: parent })).path[0]?.name === '.perangkat');
  let { node } = await post('create', { parent: bebas ? null : parent, name, data: toBlob(data) });
  if (bebas) node = await (await import('./folder.js')).taruh(node, name);
  changed();
  return node;
}
/** Diisi oleh alat-build/versi.mjs dari AndroidManifest.xml. */
export const VERSI = { code: 65, name: '4.20.1' };

/** Alamat web ekoffice: sumber pembaruan aplikasi HP dan donasi. Bila diganti, ganti juga connect-src di index.html. */
export const SITUS = 'https://office.andrieko.my.id/';

/* ---------- kabar perubahan file ---------- */
export const bus = new EventTarget();
const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('meja') : null;
export const changed = () => { bus.dispatchEvent(new Event('files')); tabs?.postMessage('files'); };
if (tabs) tabs.onmessage = () => bus.dispatchEvent(new Event('files')); // tab lain di browser yang sama

/* ---------- pemberitahuan ---------- */
let toasts;
export function toast(msg, opt = {}) {
  toasts ||= document.body.appendChild(h('div.toasts', { role: 'status', 'aria-live': 'polite' }));
  const el = h('div.toast', { class: opt.error ? 'err' : '' }, h('span', null, msg), opt.action && h('button', { onclick: () => { opt.run(); el.remove(); } }, opt.action), opt.lagi && h('button', { onclick: () => { opt.lagi[1](); el.remove(); } }, opt.lagi[0]));
  toasts.append(el); while (toasts.children.length > 3) toasts.firstChild.remove();
  if (!opt.sticky) setTimeout(() => el.remove(), opt.long ? 15000 : opt.action || opt.error ? 7000 : 3500);
  return { text: (s) => { el.firstChild.textContent = s; }, close: () => el.remove() };
}
export const oops = (e) => { if (!e?.cancelled) toast(e.message || String(e), { error: true }); };
export const guard = (f) => async (...a) => { try { return await f(...a); } catch (e) { console.error(e); oops(e); } };

/* ---------- lapisan (dialog dan menu), dipakai juga oleh tombol Kembali di HP ---------- */
export const layers = [];
function layer(el, close) {
  const o = { el, close };
  layers.push(o);
  document.body.append(el);
  bus.dispatchEvent(new Event('layers'));
  return () => { const i = layers.indexOf(o); if (i >= 0) layers.splice(i, 1); el.remove(); };
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && layers.length) { e.stopPropagation(); e.preventDefault(); layers.at(-1).close(); } }, true);

/** Dialog umum. body: elemen; buttons: [{label, value, primary, danger, run}]. Hasilnya nilai tombol atau undefined bila ditutup. */
export function dialog({ title, body, buttons = [], wide, locked }) {
  return new Promise((res) => {
    const prev = document.activeElement;
    const done = (v) => { drop(); prev?.focus?.(); res(v); };
    const err = h('p.derr', { role: 'alert' });
    const press = async (b, el) => {
      if (!b.run) return done(b.value);
      el.disabled = true; err.textContent = '';
      try { const v = await b.run(); if (v !== false) done(v ?? b.value ?? true); } catch (e) { if (!e.cancelled) err.textContent = e.message; } finally { el.disabled = false; }
    };
    const els = buttons.map((b) => h('button.b', { type: b.primary ? 'submit' : 'button', class: (b.primary ? 'pri ' : '') + (b.danger ? 'dan' : ''), onclick: (e) => { if (!b.primary) press(b, e.currentTarget); } }, b.label));
    const main = buttons.findIndex((b) => b.primary);
    const form = h('form.dlg', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, class: wide ? 'wide' : '', onsubmit: (e) => { e.preventDefault(); if (main >= 0) press(buttons[main], els[main]); } },
      h('header', null, h('h2', null, title), !locked && btn('x', 'Tutup', () => done())), h('div.dbody', null, body, err), els.length ? h('footer', null, els) : null);
    const back = h('div.back', { onpointerdown: (e) => { if (e.target === back && !locked) done(); } }, form);
    form.done = done;
    const drop = layer(back, () => { if (!locked) done(); });
    (form.querySelector('[autofocus]') || form.querySelector('input,textarea,select') || els[main] || form.querySelector('button'))?.focus({ preventScroll: true });
  });
}
export const confirmBox = (title, text, label = 'Ya', danger = false) => dialog({ title, body: h('p', null, text), buttons: [{ label: 'Batal' }, { label, value: true, primary: true, danger }] });
export async function promptBox(title, value = '', label = 'Simpan', selectTo) {
  const i = h('input.f', { value, autofocus: true, 'aria-label': title, maxLength: 180 });
  setTimeout(() => i.setSelectionRange(0, selectTo ?? value.length));
  const ok = await dialog({ title, body: i, buttons: [{ label: 'Batal' }, { label, value: true, primary: true }] });
  return ok && i.value.trim() ? i.value.trim() : null;
}
export const field = (label, input, hint) => h('label.fl', null, h('span', null, label), input, hint && h('small', null, hint));

/** Menu: items = [{label, icon, run, danger, off, on}] atau '-' sebagai pemisah. at = elemen atau {x,y}. */
export function menu(items, at) {
  layers.filter((l) => l.el.classList.contains('mback')).forEach((l) => l.close());
  const box = h('div.menu', { role: 'menu' });
  const back = h('div.mback', { onpointerdown: (e) => { if (e.target === back) { e.preventDefault(); close(); } }, oncontextmenu: (e) => { e.preventDefault(); } }, box);
  for (const it of items.filter(Boolean)) {
    if (it === '-') { if (box.lastChild && box.lastChild.tagName !== 'HR') box.append(h('hr')); continue; }
    if (it.title) { box.append(h('div.mt', null, it.title)); continue; }
    if (it.sub) {
      const l = it.sub.filter(Boolean); if (!l.length) continue;
      let t; const b = h('button', { role: 'menuitem', 'aria-haspopup': 'menu', onclick: (e) => { e.stopPropagation(); if (isPhone()) { close(); menu(l, at); } else openSub(b, l, true); }, onpointerenter: (e) => { if (e.pointerType === 'mouse' && !isPhone()) { clearTimeout(t); t = setTimeout(() => openSub(b, l), 120); } }, onpointerleave: () => clearTimeout(t), onkeydown: (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); openSub(b, l, true); } } }, icon(it.icon || '', 17), h('span', null, it.label), icon('chevron-right', 15));
      box.append(b); continue;
    }
    box.append(h('button', { role: 'menuitem', onpointerenter: () => closeSub(box), disabled: it.off, class: it.danger ? 'dan' : '', onclick: () => { close(); guard(it.run)(); } }, icon(it.on ? 'check' : it.icon || '', 17), h('span', null, it.label), it.key && h('kbd', null, it.key)));
  }
  const drop = layer(back, close);
  function close() { drop(); }
  function closeSub(from) { back.querySelectorAll('.menu').forEach((m) => { if (m !== box && m !== from) m.remove(); }); }
  function openSub(b, l, take) {
    closeSub();
    const m = h('div.menu', { role: 'menu' }, l.map((it) => (it === '-' ? h('hr') : h('button', { role: 'menuitem', disabled: it.off, class: it.danger ? 'dan' : '', onclick: () => { close(); guard(it.run)(); } }, icon(it.on ? 'check' : it.icon || '', 17), h('span', null, it.label), it.key && h('kbd', null, it.key)))));
    m.addEventListener('keydown', (e) => { const q = [...m.querySelectorAll('button:not(:disabled)')], i = q.indexOf(document.activeElement); if (e.key === 'ArrowLeft') { e.preventDefault(); m.remove(); b.focus(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); q[(i + (e.key === 'ArrowDown' ? 1 : -1) + q.length) % q.length]?.focus(); } });
    back.append(m); const r = b.getBoundingClientRect(), w = m.offsetWidth, hh = m.offsetHeight;
    m.style.left = (r.right + w + 4 > innerWidth ? Math.max(6, r.left - w - 2) : r.right + 2) + 'px'; m.style.top = Math.max(6, Math.min(r.top - 6, innerHeight - hh - 6)) + 'px';
    if (take) m.querySelector('button:not(:disabled)')?.focus();
  }
  if (!isPhone()) {
    const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, bottom: at.y, top: at.y };
    const w = box.offsetWidth, hh = box.offsetHeight;
    box.style.left = Math.max(6, Math.min(r.left, innerWidth - w - 6)) + 'px';
    box.style.top = (r.bottom + hh + 6 > innerHeight ? Math.max(6, r.top - hh - 4) : r.bottom + 4) + 'px';
  }
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const b = [...box.querySelectorAll('button:not(:disabled)')], i = b.indexOf(document.activeElement);
    b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length]?.focus();
  });
  box.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}

export async function copyText(s) {
  // navigator.clipboard tidak tersedia di http biasa (misalnya lewat IP di WiFi kantor)
  try { await navigator.clipboard.writeText(s); } catch {
    const t = document.body.appendChild(h('textarea', { value: s, style: 'position:fixed;opacity:0' }));
    t.select(); document.execCommand('copy'); t.remove();
  }
  toast('Tersalin');
}
export function download(blob, name) {
  if (window.EkoHP && blob instanceof Blob) return void import('./hp.js').then((m) => m.save(blob, name)).catch(oops);
  const a = h('a', { href: typeof blob === 'string' ? blob : URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  if (typeof blob !== 'string') setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function pickFiles(accept, multiple) {
  return new Promise((res) => {
    const i = h('input', { type: 'file', accept: accept || '', multiple, style: 'display:none' });
    i.onchange = () => { res([...i.files]); i.remove(); };
    i.oncancel = () => { res([]); i.remove(); };
    document.body.append(i); i.click();
  });
}
const loaded = {};
/** Muat pustaka lama (bukan modul) sekali saja. */
export const script = (src) => loaded[src] ||= new Promise((ok, no) => {
  const s = h('script', { src: 'assets/vendor/' + src });
  s.onload = ok; s.onerror = () => { delete loaded[src]; no(new Error('Komponen gagal dimuat. Periksa koneksi.')); };
  document.head.append(s);
});
/** Kecilkan gambar agar dokumen tidak membengkak. Hasilnya data URL. */
export async function shrinkImage(file, max = 1600) {
  const u = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = u;
    try { await im.decode(); } catch { throw new Error('Gambar ini tidak bisa dibaca.'); }
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = h('canvas', { width: Math.round(im.naturalWidth * k), height: Math.round(im.naturalHeight * k) });
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const png = /png|gif|webp|svg/.test(file.type);
    const s = c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.86);
    return { src: s, w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(u); }
}
/** Cetak HTML lewat bingkai tersembunyi; di browser bisa dipilih "Simpan sebagai PDF". */
export function printHTML(title, css, bodyNode) {
  const f = h('iframe', { style: 'position:fixed;left:-9999px;top:0;width:900px;height:700px;border:0', title: 'Cetak' });
  document.body.append(f);
  const d = f.contentDocument;
  d.title = title;
  d.head.append(Object.assign(d.createElement('style'), { textContent: css }));
  d.body.append(d.importNode(bodyNode, true));
  const old = document.title, fam = [...css.matchAll(/font-family:\s*([^;}]+)/g)].map((m) => m[1]).concat([...bodyNode.querySelectorAll('[style*=font]')].map((e) => e.style.fontFamily)).map((x) => x.split(',')[0].replace(/["']/g, '').trim());
  import('./fonts.js').then((m) => m.applyTo(d, fam)).catch(() => {}).then(() => new Promise((r) => setTimeout(r, 250))).then(() => { document.title = title; f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => { document.title = old; f.remove(); }, 60000); });
}
