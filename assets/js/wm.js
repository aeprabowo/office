// Pengelola jendela. Di HP setiap jendela tampil penuh.
import { h, icon, btn, bus, layers, isPhone, guard, menu } from './core.js';

export const windows = [];
let z = 10, seq = 0, area;
export const setArea = (el) => { area = el; };
/** Simpan dan tutup semua jendela. Editor Office menyimpan dulu, lalu menutup dirinya. false bila ada yang tetap terbuka. */
export async function tutupSemua(ms = 15000) {
  for (const w of [...windows]) await w.close();
  for (const t = Date.now(); windows.length && Date.now() - t < ms;) await new Promise((ok) => setTimeout(ok, 100));
  return !windows.length;
}
const notify = () => bus.dispatchEvent(new Event('windows'));

export class Win {
  constructor({ title, icon: ic = 'file', color = '', w = 900, h: hh = 600, key }) {
    this.key = key; this.id = ++seq; this.icon = ic; this.color = color; this.title = title;
    this.onclose = null; this.onback = null;
    this.titleEl = h('span.wt', null, title);
    this.extra = h('div.wx');
    this.bar = h('header.wbar', null,
      h('button.ib.onlyphone', { type: 'button', 'aria-label': 'Kembali', onclick: () => this.back() }, icon('arrow-left', 21)),
      h('i.wi', { style: `--c:${color}` }, icon(ic, 15)), this.titleEl, this.extra,
      h('div.wb', null, btn('minus', 'Kecilkan', () => this.minimize()), btn('maximize-2', 'Besarkan atau kembalikan', () => this.toggleMax()), btn('x', 'Tutup', () => this.close(), 'cl')));
    this.body = h('div.wbody');
    this.el = h('section.win', { role: 'dialog', 'aria-label': title, tabIndex: -1 }, this.bar, this.body, ...['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((d) => h('div.rz.' + d, { 'data-d': d })));
    const W = area.clientWidth, H = area.clientHeight;
    this.rect = { w: Math.min(w, W - 24), h: Math.min(hh, H - 24) };
    const n = windows.length % 6;
    this.rect.x = Math.max(8, Math.round((W - this.rect.w) / 2 + n * 26 - 40));
    this.rect.y = Math.max(8, Math.round((H - this.rect.h) / 2.4 + n * 24 - 24));
    this.rect.y = Math.max(0, Math.min(this.rect.y, H - this.rect.h - 4));
    if (W < 1100) this.max = true;
    this.place();
    this.el.addEventListener('pointerdown', () => this.focus(false), true);
    this.bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button,input')) this.toggleMax(); });
    this.bar.addEventListener('contextmenu', (e) => { if (e.target.closest('input')) return; e.preventDefault(); menu(winMenu(this), { x: e.clientX, y: e.clientY }); });
    this.bar.addEventListener('pointerdown', (e) => this.drag(e));
    this.el.querySelectorAll('.rz').forEach((r) => r.addEventListener('pointerdown', (e) => this.resize(e, r.dataset.d)));
    area.append(this.el);
    windows.push(this);
    this.focus();
  }
  place() {
    this.el.classList.toggle('max', !!this.max);
    const r = this.rect;
    Object.assign(this.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  }
  setTitle(t) { this.title = t; this.titleEl.textContent = t; this.el.setAttribute('aria-label', t); notify(); }
  focus(take = true) {
    if (this.min) { this.min = false; this.el.classList.remove('min'); }
    if (active() !== this || !this.el.classList.contains('act')) {
      this.el.style.zIndex = ++z;
      windows.forEach((w) => w.el.classList.toggle('act', w === this));
      notify();
    }
    if (take && !this.el.contains(document.activeElement)) this.el.focus({ preventScroll: true });
  }
  minimize() { this.min = true; this.el.classList.add('min'); this.el.classList.remove('act'); const n = active(); if (n) n.focus(); else notify(); }
  toggleMax() { if (isPhone()) return; this.max = !this.max; this.place(); }
  /** Tempatkan di bagian layar: x, y, w, h dalam pecahan 0 sampai 1. */
  snapTo(x, y, w, hh) { if (isPhone()) return; const W = area.clientWidth, H = area.clientHeight; if (!this.snapped) this.snapped = { w: this.rect.w, h: this.rect.h }; this.max = false; Object.assign(this.rect, { x: W * x, y: H * y, w: W * w, h: H * hh }); this.place(); this.focus(); }
  async back() { if (this.onback && await this.onback()) return; this.close(); }
  async close() {
    if (this.closing) return;
    this.closing = true;
    const ok = await guard(async () => (this.onclose ? await this.onclose() : true))();
    this.closing = false;
    if (ok === false || ok === undefined) return;
    this.el.remove();
    windows.splice(windows.indexOf(this), 1);
    const n = active(); if (n) n.focus(); else notify();
  }
  track(e, move, up) {
    e.preventDefault();
    document.body.classList.add('dragging');
    const m = (ev) => move(ev), u = (ev) => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); document.body.classList.remove('dragging'); up?.(ev); this.place(); };
    addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('pointercancel', u);
  }
  drag(e) {
    if (isPhone() || e.button || e.target.closest('button,input,select,.wx')) return;
    const sx = e.clientX, sy = e.clientY, r = this.rect;
    let ox = r.x, oy = r.y, moved = false, snap = null;
    const A = area.getBoundingClientRect(), ghost = h('div.snap');
    this.track(e, (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) {
        moved = true;
        if (this.max || this.snapped) { const f = (sx - A.left) / A.width; if (this.snapped) { r.w = this.snapped.w; r.h = this.snapped.h; } this.max = false; this.snapped = null; ox = sx - A.left - r.w * f; oy = Math.max(0, sy - A.top - 18); }
      }
      r.x = Math.min(A.width - 80, Math.max(80 - r.w, ox + dx)); r.y = Math.min(A.height - 40, Math.max(0, oy + dy));
      snap = ev.clientY <= A.top + 3 ? 'max' : ev.clientX <= A.left + 6 ? 'l' : ev.clientX >= A.right - 6 ? 'r' : null;
      if (snap) { ghost.style.cssText = snap === 'max' ? 'inset:6px' : `top:6px;bottom:6px;width:calc(50% - 9px);${snap === 'l' ? 'left' : 'right'}:6px`; area.append(ghost); } else ghost.remove();
      this.place();
    }, () => {
      ghost.remove();
      if (!moved || !snap) return;
      if (snap === 'max') { r.x = ox; r.y = Math.max(8, oy); this.max = true; } else { this.snapped = { w: r.w, h: r.h }; Object.assign(r, { x: snap === 'l' ? 0 : A.width / 2, y: 0, w: A.width / 2, h: A.height }); }
    });
  }
  resize(e, d) {
    if (this.max || isPhone()) return;
    const sx = e.clientX, sy = e.clientY, o = { ...this.rect }, r = this.rect;
    this.snapped = null;
    this.track(e, (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (d.includes('e')) r.w = Math.max(340, o.w + dx);
      if (d.includes('s')) r.h = Math.max(240, o.h + dy);
      if (d.includes('w')) { r.w = Math.max(340, o.w - dx); r.x = o.x + o.w - r.w; }
      if (d.includes('n')) { r.h = Math.max(240, o.h - dy); r.y = Math.max(0, o.y + o.h - r.h); }
      this.place();
    });
  }
}
export const winMenu = (w) => [
  { label: w.min ? 'Tampilkan' : 'Kecilkan', icon: w.min ? 'app-window' : 'minus', run: () => (w.min ? w.focus() : w.minimize()) },
  { label: w.max ? 'Kembalikan ukuran' : 'Besarkan', icon: w.max ? 'minimize-2' : 'maximize-2', run: () => { w.focus(); w.toggleMax(); } },
  { label: 'Tempatkan', icon: 'layout-grid', sub: [['Setengah kiri', 0, 0, 0.5, 1], ['Setengah kanan', 0.5, 0, 0.5, 1], ['Setengah atas', 0, 0, 1, 0.5], ['Setengah bawah', 0, 0.5, 1, 0.5], ['Kiri atas', 0, 0, 0.5, 0.5], ['Kanan atas', 0.5, 0, 0.5, 0.5], ['Kiri bawah', 0, 0.5, 0.5, 0.5], ['Kanan bawah', 0.5, 0.5, 0.5, 0.5], ['Tengah', 0.15, 0.08, 0.7, 0.84]].map(([label, ...r]) => ({ label, run: () => w.snapTo(...r) })) },
  '-', { label: 'Tutup', icon: 'x', danger: true, run: () => w.close() },
];
/** Susun semua jendela yang terbuka: petak, sisi (berdampingan), atau tumpuk. */
export function arrange(how) {
  const l = windows.filter((w) => !w.min), n = l.length; if (!n || isPhone()) return;
  const c = how === 'sisi' ? n : Math.ceil(Math.sqrt(n)), r = how === 'sisi' ? 1 : Math.ceil(n / c);
  l.forEach((w, i) => (how === 'tumpuk' ? w.snapTo(0.05 + (i % 8) * 0.03, 0.03 + (i % 8) * 0.04, 0.6, 0.65) : w.snapTo((i % c) / c, Math.floor(i / c) / r, i === n - 1 ? 1 - (i % c) / c : 1 / c, 1 / r)));
}
let shown = null;
/** Tampilkan desktop, lalu kembalikan jendela yang tadi terbuka. */
export function showDesktop() { const l = windows.filter((w) => !w.min); if (l.length) { shown = l; l.forEach((w) => w.minimize()); } else (shown || windows).filter((w) => windows.includes(w)).forEach((w) => w.focus()); }
export const active = () => windows.filter((w) => !w.min).sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)[0];
/** Jendela dengan kunci itu, atau tab di dalam jendela bertab. */
export const find = (key) => windows.find((w) => w.key === key) || windows.flatMap((w) => w.tabs || []).find((t) => t.key === key);
/** Kunci semua file yang terbuka, termasuk di dalam tab. */
export const kunciFile = () => windows.flatMap((w) => [w, ...(w.tabs || [])]).map((w) => w.key || '').filter((k) => /^f/.test(k));

/* Tombol Kembali di HP: tutup menu, dialog, atau jendela teratas, bukan keluar dari aplikasi. */
let armed = false;
function arm() { if (!armed && isPhone() && (layers.length || active())) { history.pushState({ meja: 1 }, ''); armed = true; } }
bus.addEventListener('windows', arm);
bus.addEventListener('layers', arm);
addEventListener('popstate', () => {
  if (!armed) return;
  armed = false;
  if (layers.length) layers.at(-1).close(); else active()?.back();
  setTimeout(arm, 50);
});
