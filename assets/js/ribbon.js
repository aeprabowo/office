// Pita alat (ribbon) dan menu bersama untuk dokumen, spreadsheet, dan presentasi.
import { h, icon, menu, guard, dialog, isPhone, toast } from './core.js';

/**
 * Alat: {i ikon, l label, r jalankan, on(), off(), m(): isi menu, big, txt, key, el}. el: elemen siap pakai.
 * tabs: [{n nama, when(), g: [{n nama kelompok, c: [alat besar | [baris, baris]]}]}]; menus: [[nama, () => isi menu]].
 */
export function ribbon(win, { tabs, menus, quick = [] }) {
  const paints = [], all = [];
  const make = (t) => {
    if (t.el) return t.el;
    const go = (e) => { if (t.m) { const items = t.m(); if (items?.length) menu(items, b); } else guard(t.r)(e); };
    const b = h('button', { type: 'button', class: t.big ? 'rbig' : t.txt ? 'rtxt' : 'rib', title: t.l + (t.key ? ` (${t.key})` : ''), 'aria-label': t.l, onmousedown: (e) => e.preventDefault(), onclick: go },
      t.c ? h('i.rsw', null, icon(t.i, 17), h('u', { style: `background:${t.c}` })) : icon(t.i, t.big ? 24 : 17), (t.big || t.txt) && h('span', null, t.s || t.l), t.m && icon('chevron-down', 12));
    if (t.on || t.off) paints.push(() => { if (t.on) { const v = !!t.on(); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); } if (t.off) b.disabled = !!t.off(); });
    return b;
  };
  const pane = h('div.rpane'), nav = h('div.rtabs', { role: 'tablist' });
  const views = tabs.map((t) => {
    const el = h('div.rview', { role: 'tabpanel', 'aria-label': t.n }, t.g.filter(Boolean).map((g) => h('div.rgrp', { role: 'group', 'aria-label': g.n }, g.c.filter(Boolean).map((c) => {
      const reg = (x) => { if (!x.el || x.l) all.push({ ...x, tab: t.n }); return make(x); };
      return Array.isArray(c) ? h('div.rrows', null, c.map((r) => h('div', null, r.filter(Boolean).map(reg)))) : reg(c);
    }))));
    const b = h('button', { type: 'button', role: 'tab', onmousedown: (e) => e.preventDefault(), onclick: () => show(t.n), ondblclick: () => { if (!isPhone()) fold(true); }, class: t.when ? 'ctx' : '' }, t.n);
    if (t.when) paints.push(() => { const v = !!t.when(); b.hidden = !v; if (!v && cur === t.n) show(tabs[0].n); });
    return { t, el, b };
  });
  let cur = '';
  const KEY = 'meja-pita';
  const fold = (v = !el.classList.contains('fold')) => { el.classList.toggle('fold', v); localStorage.setItem(KEY, v ? '1' : ''); foldB.setAttribute('aria-expanded', !v); };
  function show(n) {
    cur = n; el.classList.remove('fold');
    views.forEach((v) => { const on = v.t.n === n; v.b.classList.toggle('on', on); v.b.setAttribute('aria-selected', on); if (on) pane.replaceChildren(v.el); });
    pane.scrollLeft = 0; paint(); edge();
  }
  const find = async () => {
    const q = h('input.f', { type: 'search', placeholder: 'Misalnya: tabel, margin, rata tengah', 'aria-label': 'Cari perintah' }), list = h('div.rfind');
    const fill = () => { const s = q.value.trim().toLowerCase(); list.replaceChildren(...all.filter((x) => (x.r || x.m) && (x.l + ' ' + x.tab).toLowerCase().includes(s)).slice(0, 40).map((x) => h('button', { type: 'button', onclick: (e) => { const at = nav.getBoundingClientRect(); e.currentTarget.closest('form').done(); setTimeout(() => (x.m ? menu(x.m(), { x: at.left + 40, y: at.bottom }) : guard(x.r)(e))); } }, icon(x.i, 17), h('span', null, x.l), h('small', null, x.tab)))); if (!list.children.length) list.append(h('p.mut', null, 'Tidak ada perintah yang cocok.')); };
    q.oninput = fill; q.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('button')?.click(); } };
    fill(); await dialog({ title: 'Cari perintah', body: h('div', null, q, list) });
  };
  const foldB = h('button.rib', { type: 'button', title: 'Ciutkan atau tampilkan pita', 'aria-label': 'Ciutkan atau tampilkan pita', onclick: () => fold() }, icon('chevron-up', 16));
  nav.append(...views.map((v) => v.b), h('span.sp'), h('button.rsearch', { type: 'button', title: 'Cari perintah', 'aria-label': 'Cari perintah', onclick: guard(find) }, icon('search', 15), h('span', null, 'Cari perintah')), foldB);
  // Pita lebih lebar dari jendela: geser dengan roda mouse atau tombol panah di tepinya
  const arrow = (d) => h('button.rgo', { type: 'button', tabindex: -1, hidden: true, class: d < 0 ? 'l' : 'r', 'aria-label': d < 0 ? 'Geser pita ke kiri' : 'Geser pita ke kanan', onmousedown: (e) => e.preventDefault(), onclick: () => pane.scrollBy({ left: d * pane.clientWidth * 0.7, behavior: 'smooth' }) }, icon(d < 0 ? 'chevron-left' : 'chevron-right', 16));
  const goL = arrow(-1), goR = arrow(1), edge = () => { goL.hidden = pane.scrollLeft < 4; goR.hidden = pane.scrollLeft + pane.clientWidth > pane.scrollWidth - 4; };
  pane.addEventListener('scroll', edge, { passive: true }); new ResizeObserver(edge).observe(pane);
  pane.addEventListener('wheel', (e) => { if (pane.scrollWidth <= pane.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); pane.scrollLeft += e.deltaY; }, { passive: false });
  const el = h('div.ribbon', null, nav, h('div.rwrap', null, pane, goL, goR));
  const paint = () => paints.forEach((f) => { try { f(); } catch { /* editor sedang ditutup */ } });
  win.el.classList.add('hasrib');
  win.titleEl.before(h('div.wquick', null, quick.map((t) => make({ ...t, off: t.off }))), h('nav.wmenu', { 'aria-label': 'Menu' }, menus.map(([n, f]) => h('button', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: (e) => menu(f(), e.currentTarget) }, n))));
  show(tabs[0].n);
  if (localStorage.getItem(KEY) && !isPhone()) fold(true);
  return { el, paint, show };
}

/** Pilihan warna sebagai isi dialog. pick(null) berarti tanpa warna. */
export function pickColor(list, pick, none) {
  let g;
  const custom = h('input', { type: 'color', 'aria-label': 'Warna lain', value: '#0e6b5c' });
  const go = (x) => { g.closest('form').done(); guard(pick)(x); };
  g = h('div', null, h('div.sw', null, list.map((x) => h('button', { type: 'button', style: `background:${x}`, 'aria-label': 'Warna ' + x, title: x, onclick: () => go(x) })), none && h('button.no', { type: 'button', title: none, 'aria-label': none, onclick: () => go(null) }, icon('eraser', 15))), h('div.srow', null, 'Warna lain', custom, h('button.b', { type: 'button', onclick: () => go(custom.value) }, 'Pakai')));
  dialog({ title: 'Pilih warna', body: g });
}
export const COLORS = ['#1b1b1b', '#5f6b69', '#a7b1ae', '#ffffff', '#c23b3b', '#d9622b', '#b8860b', '#e9b44c', '#1c8a57', '#0f766e', '#2f6bd0', '#7a4fc4', '#ffd9d6', '#ffe6cc', '#fff3a3', '#d6f2dd', '#cfe6ff', '#e4dbff'];

/** Menu Berkas yang sama di semua editor. */
export const fileMenu = (s, kind) => {
  const apps = () => import('./apps.js');
  return [
    { label: { doc: 'Dokumen baru', sheet: 'Spreadsheet baru', slide: 'Presentasi baru', board: 'Papan tulis baru' }[kind], icon: 'file-plus', run: async () => (await apps()).create(kind, s.node.parent) },
    kind !== 'board' && { label: 'Baru dari templat', icon: 'layers', run: async () => (await apps()).templates(s.node.parent, kind) },
    { label: 'Buka file', icon: 'folder', run: async () => (await import('./files.js')).openFiles() }, '-',
    ...s.menu(), '-', { label: 'Tutup', icon: 'x', run: () => s.win.close() },
  ].filter(Boolean);
};
export const fileTab = (s, kind) => ({ n: 'Berkas', g: [{ n: 'Berkas', c: fileMenu(s, kind).filter((x) => x !== '-').slice(0, 14).map((x) => ({ i: x.icon, l: x.label, r: x.run, big: true })) }] });
/** Tempel lewat tombol hanya bisa di HTTPS atau localhost, dan bila pengguna mengizinkan. */
export async function readClip() {
  try { return await navigator.clipboard.read(); } catch { toast('Browser tidak mengizinkan tempel lewat tombol. Tekan Ctrl+V, atau tekan lama lalu pilih Tempel di HP.'); return null; }
}
export const shortcuts = (rows) => dialog({ title: 'Pintasan papan tik', body: h('dl.info', null, rows.flatMap(([k, t]) => [h('dt', null, k), h('dd', null, t)])), buttons: [{ label: 'Tutup' }] });
