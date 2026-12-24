// Presentasi: penyunting slide, mode tayang, dan ekspor PowerPoint.
import { h, icon, menu, guard, dialog, pickFiles, shrinkImage, printHTML, script, download, isPhone, layers, bus, rid, toast } from './core.js';
import { slideTools, SHAPES } from './slide-tools.js';
import { check as checkFonts } from './fonts.js';
import { FileSession } from './session.js';
import { attach, previewSlides } from './ai-panel.js';
import { slidesOf, plain, FORMAT_SLIDES } from './ai-format.js';

const W = 960, H = 540;
export const THEMES = {
  kertas: { name: 'Kertas', bg: '#fbfaf5', fg: '#1d2b29', accent: '#0e6b5c', font: 'Georgia' },
  putih: { name: 'Putih', bg: '#ffffff', fg: '#1b1f24', accent: '#2f6bd0', font: 'Arial' },
  malam: { name: 'Malam', bg: '#123f39', fg: '#f6f3ea', accent: '#e9b44c', font: 'Verdana' },
  bata: { name: 'Bata', bg: '#7d2f23', fg: '#fff5ec', accent: '#f4b183', font: 'Georgia' },
  arang: { name: 'Arang', bg: '#22262b', fg: '#f1f3f5', accent: '#6cc4ff', font: 'Arial' },
  melayu: { name: 'Melayu', bg: '#14432f', fg: '#f4ecd2', accent: '#e5b53e', font: 'Georgia', edge: true },
  telukbelanga: { name: 'Teluk belanga', bg: '#f2f4ec', fg: '#16271f', accent: '#c8921a', font: 'Georgia', edge: true },
  manggis: { name: 'Manggis', bg: '#5e1b1b', fg: '#f3e3b5', accent: '#e5b53e', font: 'Georgia' },
  laut: { name: 'Laut', bg: '#eaf4f8', fg: '#0f3245', accent: '#0f7c8a', font: 'Verdana' },
  langit: { name: 'Langit', bg: '#1d3557', fg: '#f1f6fb', accent: '#a8dadc', font: 'Arial' },
  jingga: { name: 'Jingga', bg: '#fff8f0', fg: '#3a2417', accent: '#d9622b', font: 'Tahoma' },
};
const T = (x, y, w, hh, text, o = {}) => ({ id: rid(), t: 'text', x, y, w, h: hh, text, fs: 24, color: 'fg', ...o });
export const LAYOUTS = {
  judul: ['Judul', () => [{ id: rid(), t: 'rect', x: 80, y: 176, w: 72, h: 6, bg: 'accent' }, T(80, 196, 800, 110, 'Judul presentasi', { fs: 52, bold: true, va: 'top' }), T(80, 316, 800, 60, 'Nama Anda · tanggal', { fs: 22 })]],
  isi: ['Judul dan isi', () => [T(60, 36, 840, 70, 'Judul slide', { fs: 34, bold: true, va: 'middle' }), T(60, 124, 840, 366, 'Poin pertama\nPoin kedua\nPoin ketiga', { fs: 24, bullet: true })]],
  dua: ['Dua kolom', () => [T(60, 36, 840, 70, 'Judul slide', { fs: 34, bold: true, va: 'middle' }), T(60, 124, 400, 366, 'Kolom kiri', { bullet: true }), T(500, 124, 400, 366, 'Kolom kanan', { bullet: true })]],
  bagian: ['Pembatas bagian', () => [{ id: rid(), t: 'rect', x: 0, y: 0, w: 24, h: 540, bg: 'accent' }, T(80, 200, 800, 130, 'Nama bagian', { fs: 46, bold: true, va: 'middle' })]],
  gambar: ['Gambar dan teks', () => [T(60, 36, 840, 70, 'Judul slide', { fs: 34, bold: true, va: 'middle' }), { id: rid(), t: 'shape', sh: 'bulat', x: 60, y: 130, w: 400, h: 350, bg: '#dfe5dc', text: 'Ganti dengan gambar', color: '#4d5e55', fs: 18, al: 'center', va: 'middle' }, T(490, 130, 410, 350, 'Keterangan gambar', { bullet: true })]],
  banding: ['Perbandingan', () => [T(60, 30, 840, 66, 'Judul slide', { fs: 34, bold: true, va: 'middle' }), T(60, 110, 400, 48, 'Pilihan A', { fs: 24, bold: true, bg: 'accent', color: 'bg', al: 'center', va: 'middle' }), T(60, 170, 400, 320, 'Isi pilihan A', { bullet: true, fs: 22 }), T(500, 110, 400, 48, 'Pilihan B', { fs: 24, bold: true, bg: 'accent', color: 'bg', al: 'center', va: 'middle' }), T(500, 170, 400, 320, 'Isi pilihan B', { bullet: true, fs: 22 })]],
  kutip: ['Kutipan', () => [T(120, 130, 720, 220, '“Kutipan yang ingin ditonjolkan.”', { fs: 38, italic: true, al: 'center', va: 'middle' }), T(120, 370, 720, 50, 'Nama sumber', { fs: 20, al: 'center', color: 'accent' })]],
  kosong: ['Kosong', () => []],
};
export const newSlide = (l) => ({ id: rid(), els: LAYOUTS[l][1](), notes: '' });
/** Slide dari jawaban AI: {judul, poin, catatan, jenis}. */
export function fromAI(s) {
  const n = newSlide(s.jenis === 'judul' ? 'judul' : 'isi'), t = n.els.filter((e) => e.t === 'text'), size = s.poin.join(' ').length + s.poin.length * 30;
  t[0].text = s.judul; if (s.jenis === 'judul') { t[1].text = s.poin.join('\n'); if (s.judul.length > 60) t[0].fs = 40; } else { t[1].text = s.poin.join('\n'); t[1].fs = size > 900 ? 16 : size > 620 ? 18 : size > 440 ? 20 : 24; if (s.judul.length > 48) t[0].fs = 26; }
  n.notes = s.catatan;
  return n;
}
export const theme = (d) => THEMES[d.theme] || THEMES.kertas;
const col = (c, t) => (c === 'fg' || c === 'bg' || c === 'accent' ? t[c] : /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : 'transparent');
const okImg = (s) => /^data:image\/(png|jpeg|gif|webp);base64,/.test(s || '');

function textInto(box, e, t) {
  Object.assign(box.style, { fontSize: +e.fs + 'px', color: col(e.color, t), fontWeight: e.bold ? 700 : 400, fontStyle: e.italic ? 'italic' : '', textDecoration: [e.under && 'underline', e.strike && 'line-through'].filter(Boolean).join(' '), textAlign: e.al || 'left', lineHeight: +e.lh || '', justifyContent: { middle: 'center', bottom: 'flex-end' }[e.va] || 'flex-start', fontFamily: `"${String(e.font || t.font).replace(/["\\;{}]/g, '')}",Arial,sans-serif` });
  let n = 0;
  for (const l of String(e.text ?? '').split('\n')) { const has = l.trim(); if (has) n++; box.append(h('p', { class: e.bullet && has ? (e.bullet === 'n' ? 'nl' : 'bl') : '', 'data-n': e.bullet === 'n' ? n + '.' : null, 'data-p': '' }, l || '\u200b')); }
}
const NS = 'http://www.w3.org/2000/svg';
function shape(e, t) {
  const v = document.createElementNS(NS, 'svg'), w = Math.max(1, +e.w), hh = Math.max(1, +e.h), f = SHAPES[e.sh] || SHAPES.kotak;
  v.setAttribute('viewBox', `0 0 ${w} ${hh}`); v.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;overflow:visible');
  const g = document.createElementNS(NS, 'path'), line = f.line, a = { d: f.d(w, hh), fill: line ? 'none' : col(e.bg, t), stroke: col(line ? e.lc || e.bg || 'accent' : e.lc, t), 'stroke-width': line ? +e.lw || 4 : e.lc ? +e.lw || 2 : 0, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...(e.dash ? { 'stroke-dasharray': '10 8' } : {}) };
  Object.entries(a).forEach(([k, x]) => g.setAttribute(k, x)); v.append(g); return v;
}
function drawEl(e, t) {
  const n = h('div.el.e-' + e.t, { 'data-id': e.id, style: `left:${+e.x}px;top:${+e.y}px;width:${+e.w}px;height:${+e.h}px${e.rot ? `;transform:rotate(${+e.rot}deg)` : ''}${e.op < 1 ? `;opacity:${+e.op}` : ''}` });
  if (e.t === 'image') { if (okImg(e.src)) n.append(h('img', { src: e.src, alt: '', draggable: false, style: e.round ? 'border-radius:18px' : '' })); return n; }
  if (e.t === 'table') { const b = `1px solid ${col('fg', t)}55`; Object.assign(n.style, { fontSize: +e.fs + 'px', color: col(e.color, t), fontFamily: `"${t.font}",Arial,sans-serif`, padding: 0 }); n.append(h('table', { style: 'width:100%;height:100%;border-collapse:collapse;table-layout:fixed' }, e.rows.map((r, i) => h('tr', null, r.map((x) => h('td', { style: `border:${b};padding:4px 8px;${i || !e.head ? '' : `background:${t.accent};color:${t.bg};font-weight:700`}` }, x)))))); return n; }
  if (e.t === 'shape') n.append(shape(e, t)); else { if (e.bg) n.style.background = col(e.bg, t); if (e.t === 'ellipse') n.style.borderRadius = '50%'; if (e.lc) n.style.outline = `${+e.lw || 2}px ${e.dash ? 'dashed' : 'solid'} ${col(e.lc, t)}`; }
  if (e.text != null && (e.text !== '' || e.t === 'text')) textInto(n, e, t);
  if (e.t === 'shape') n.querySelectorAll('p').forEach((p) => { p.style.position = 'relative'; });
  return n;
}
const EDGE = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28'><path d='M0 28L14 2L28 28Z' fill='#C8921A'/><path d='M6 28L14 12L22 28Z' fill='#14432F'/><path d='M14 16V28' stroke='#C8921A' stroke-width='1.5'/></svg>";
export function drawSlide(s, d) {
  const t = theme(d), i = d.slides?.indexOf(s) ?? -1, foot = (x, w, al, text) => h('div', { style: `position:absolute;bottom:${t.edge ? 30 : 12}px;left:${x}px;width:${w}px;text-align:${al};font:14px "${t.font}",Arial;color:${t.fg};opacity:.75` }, text);
  return h('div.slide', { style: `background:${s.bg ? col(s.bg, t) : t.bg}` }, t.edge && h('div', { style: `position:absolute;left:0;right:0;bottom:0;height:24px;background:url("data:image/svg+xml,${encodeURIComponent(EDGE).replace(/'/g, '%27')}") repeat-x center/24px 24px` }), s.els.map((e) => drawEl(e, t)), d.ft && foot(60, 640, 'left', d.ft), d.num && i >= 0 && foot(800, 100, 'right', String(i + 1)));
}
function scaled(s, d, w) { return h('div.sc', { style: `width:${w}px;height:${w * H / W}px` }, h('div', { style: `transform:scale(${w / W});transform-origin:0 0;width:${W}px;height:${H}px` }, drawSlide(s, d))); }

const TR = { pudar: [{ opacity: 0 }, { opacity: 1 }], dorong: [{ transform: 'translateX(100%)' }, { transform: 'none' }], naik: [{ transform: 'translateY(100%)' }, { transform: 'none' }], sapu: [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], zoom: [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], belah: [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }] };
const AN = { muncul: [{ opacity: 0 }, { opacity: 1 }], terbang: [{ opacity: 0, translate: '0 60px' }, { opacity: 1, translate: '0 0' }], kiri: [{ opacity: 0, translate: '-90px 0' }, { opacity: 1, translate: '0 0' }], besar: [{ opacity: 0, scale: '.5' }, { opacity: 1, scale: '1' }] };
/** Tayangkan. Slide yang disembunyikan dilewati. opt.speaker membuka jendela pembicara. */
export function present(d, from = 0, opt = {}) {
  const list = d.slides.map((_, i) => i).filter((i) => !d.slides[i].hide || i === from); let at = Math.max(0, list.indexOf(from)), steps = [], done = 0, pen = null, auto = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = Date.now(), stage = h('div.stage'), num = h('span.pn'), ink = h('canvas.pink'), cx = ink.getContext('2d'), tl = h('div.ptools');
  const el = h('div.present', { tabIndex: 0, role: 'dialog', 'aria-label': 'Presentasi' }, stage, ink, num, tl);
  const show = (anim, back) => {
    const s = d.slides[list[at]], k = Math.min(innerWidth / W, innerHeight / H), sc = scaled(s, d, W * k); stage.replaceChildren(sc); num.textContent = `${at + 1} / ${list.length}`;
    steps = []; done = 0;
    for (const e of s.els) { const n = sc.querySelector(`[data-id="${CSS.escape(e.id)}"]`); if (!n || !AN[e.an]) continue; const l = e.byp ? [...n.querySelectorAll('p')].filter((p) => p.textContent.trim() && p.textContent !== '\u200b') : [n]; l.forEach((x) => steps.push([x, e.an])); }
    if (back) done = steps.length; else steps.forEach(([x]) => { x.style.visibility = 'hidden'; });
    if (anim === true && TR[s.tr] && !still) sc.animate(TR[s.tr], { duration: 450, easing: 'ease-out' });
    ink.width = innerWidth; ink.height = innerHeight; talk();
    clearTimeout(auto); if (d.auto) auto = setTimeout(() => go(1), d.auto * 1000);
  };
  const redraw = () => { const n = done; show(false); steps.slice(0, n).forEach(([x]) => { x.style.visibility = ''; }); done = n; };
  const go = (n) => {
    if (n > 0 && done < steps.length) { const [x, a] = steps[done++]; x.style.visibility = ''; if (!still) x.animate(AN[a], { duration: 380, easing: 'ease-out' }); clearTimeout(auto); if (d.auto) auto = setTimeout(() => go(1), d.auto * 1000); return; }
    if (n < 0 && done > 0 && steps.length) { steps[--done][0].style.visibility = 'hidden'; return; }
    const j = at + n; if (j < 0) return; if (j >= list.length) { if (d.loop) { at = 0; return show(true); } return end(); } at = j; show(n > 0, n < 0);
  };
  // jendela pembicara: catatan, slide berikutnya, dan waktu
  let sp = null, clock;
  const talk = () => { if (!sp || sp.closed) return; const b = sp.document.body, nx = d.slides[list[at + 1]]; b.replaceChildren(h('div.spk', null, h('div', null, h('b.spt'), h('small', null, `Slide ${at + 1} dari ${list.length}`)), h('div.spn', null, d.slides[list[at]].notes || 'Slide ini tidak punya catatan.'), h('div', null, h('small', null, 'Berikutnya'), nx ? scaled(nx, d, 300) : h('p', null, 'Selesai')), h('div.srow', null, h('button.b', { onclick: () => go(-1) }, 'Sebelumnya'), h('button.b.pri', { onclick: () => go(1) }, 'Berikutnya')))); tick(); };
  const tick = () => { if (sp?.closed) sp = null; const x = sp?.document.querySelector('.spt'); if (x) { const s = Math.floor((Date.now() - t0) / 1000); x.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; } };
  const speaker = () => { sp = window.open('', 'pembicara', 'width=760,height=620'); if (!sp) { toast('Izinkan jendela pop-up untuk membuka tampilan pembicara.'); return; } sp.document.title = 'Catatan pembicara'; sp.document.head.replaceChildren(h('link', { rel: 'stylesheet', href: new URL('assets/css/meja.css', location.href).href })); sp.document.onkeydown = (e) => el.onkeydown(e); talk(); };
  const setPen = (c) => { pen = pen === c ? null : c; el.classList.toggle('pen', !!pen); tools(); };
  const T2 = (i, l, f, on) => h('button', { type: 'button', title: l, 'aria-label': l, class: on ? 'on' : '', onclick: (e) => { e.stopPropagation(); f(); el.focus(); } }, icon(i, 19));
  const tools = () => tl.replaceChildren(T2('arrow-left', 'Sebelumnya', () => go(-1)), T2('arrow-right', 'Berikutnya', () => go(1)), T2('pen', 'Pena merah (P)', () => setPen('#e0352b'), pen === '#e0352b'), T2('highlighter', 'Stabilo', () => setPen('#ffe24d88'), pen === '#ffe24d88'), T2('eraser', 'Hapus coretan (E)', () => cx.clearRect(0, 0, ink.width, ink.height)), !isPhone() && T2('monitor', 'Tampilan pembicara', speaker), T2('x', 'Akhiri', () => end()));
  const o = { el, close: () => end() };
  function end() { const k = layers.indexOf(o); if (k < 0) return; layers.splice(k, 1); clearTimeout(auto); clearInterval(clock); sp?.close(); removeEventListener('resize', redraw); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); el.remove(); }
  el.onkeydown = (e) => { const k = e.key.toLowerCase(); if (['arrowright', 'arrowdown', 'pagedown', ' ', 'enter'].includes(k)) go(1); else if (['arrowleft', 'arrowup', 'pageup', 'backspace'].includes(k)) go(-1); else if (k === 'home') { at = 0; show(); } else if (k === 'end') { at = list.length - 1; show(); } else if (k === 'p') setPen('#e0352b'); else if (k === 'e') cx.clearRect(0, 0, ink.width, ink.height); else if (k === 'b') stage.hidden = !stage.hidden; else return; e.preventDefault(); e.stopPropagation(); };
  let sx = null;
  el.onpointerdown = (e) => { if (e.target.closest('.ptools')) return; if (pen) { el.setPointerCapture(e.pointerId); cx.strokeStyle = pen; cx.lineWidth = pen.length > 7 ? 26 : 5; cx.lineCap = cx.lineJoin = 'round'; let x = e.clientX, y = e.clientY; el.onpointermove = (m) => { cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x = m.clientX, y = m.clientY); cx.stroke(); }; return; } sx = e.clientX; };
  el.onpointerup = (e) => { el.onpointermove = null; if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); else go(e.clientX < innerWidth * 0.3 ? -1 : 1); };
  layers.push(o); document.body.append(el); bus.dispatchEvent(new Event('layers'));
  addEventListener('resize', redraw); clock = setInterval(tick, 1000);
  const fs = !opt.speaker && el.requestFullscreen; if (fs) { document.addEventListener('fullscreenchange', function f() { if (!document.fullscreenElement) { document.removeEventListener('fullscreenchange', f); end(); } }); el.requestFullscreen().catch(() => {}); }
  tools(); show(true); el.focus(); if (opt.speaker) speaker();
}
export async function exportPptx(d, name, blobOnly) {
  await script('pptxgen.js');
  const P = new window.PptxGenJS(), t = theme(d), I = (v) => v / 96, C = (c) => col(c, t).slice(1, 7).toUpperCase();
  P.defineLayout({ name: 'M', width: W / 96, height: H / 96 }); P.layout = 'M'; P.title = name;
  for (const s of d.slides) {
    const p = P.addSlide(), n = d.slides.indexOf(s) + 1; p.background = { color: C(s.bg || 'bg') }; if (s.hide) p.hidden = true;
    if (d.ft) p.addText(d.ft, { x: I(60), y: I(500), w: I(640), h: I(28), fontSize: 10.5, color: C('fg'), fontFace: t.font, margin: 0 });
    if (d.num) p.addText(String(n), { x: I(800), y: I(500), w: I(100), h: I(28), fontSize: 10.5, color: C('fg'), fontFace: t.font, align: 'right', margin: 0 });
    for (const e of s.els) {
      const pos = { x: I(e.x), y: I(e.y), w: I(e.w), h: I(e.h), ...(e.rot ? { rotate: ((e.rot % 360) + 360) % 360 } : {}) }, sh = SHAPES[e.sh];
      if (e.t === 'image') { if (okImg(e.src)) p.addImage({ ...pos, data: e.src }); continue; }
      if (e.t === 'table') { p.addTable(e.rows.map((r, i) => r.map((x) => ({ text: x, options: i || !e.head ? {} : { bold: true, fill: { color: C('accent') }, color: C('bg') } }))), { x: pos.x, y: pos.y, w: pos.w, rowH: e.rows.map(() => pos.h / e.rows.length), fontSize: e.fs * 0.75, color: C(e.color || 'fg'), fontFace: t.font, border: { pt: 0.75, color: C('fg') }, valign: 'middle' }); continue; }
      const line = e.lc || sh?.line ? { color: C(sh?.line ? e.lc || e.bg || 'accent' : e.lc), width: (+e.lw || (sh?.line ? 4 : 2)) * 0.75, dashType: e.dash ? 'dash' : 'solid', ...(e.sh === 'panahgaris' ? { endArrowType: 'triangle' } : {}) } : undefined;
      if (sh?.line) { p.addShape(P.ShapeType.line, { ...pos, y: I(e.y + e.h / 2), h: 0, line }); continue; }
      const shape = e.t === 'shape' ? P.ShapeType[sh?.pptx || 'rect'] : e.t === 'ellipse' ? P.ShapeType.ellipse : P.ShapeType.rect, fill = e.bg ? { color: C(e.bg), ...(e.op < 1 ? { transparency: Math.round((1 - e.op) * 100) } : {}) } : undefined;
      if (e.text == null || e.text === '') { if (fill || line) p.addShape(shape, { ...pos, fill, line }); continue; }
      const ls = String(e.text).split('\n');
      p.addText(ls.map((l, i) => ({ text: l, options: { bullet: e.bullet && l.trim() ? (e.bullet === 'n' ? { type: 'number' } : true) : undefined, breakLine: i < ls.length - 1 } })), { ...pos, shape, fill, line, lang: 'id-ID', margin: 4, strike: e.strike ? 'sngStrike' : undefined, lineSpacingMultiple: +e.lh || undefined, fontSize: e.fs * 0.75, color: C(e.color || 'fg'), bold: !!e.bold, italic: !!e.italic, underline: e.under ? { style: 'sng' } : undefined, align: e.al || 'left', valign: e.va || 'top', fontFace: e.font || t.font });
    }
    if (s.notes) p.addNotes(s.notes);
  }
  const b = await P.write({ outputType: 'blob' });
  if (blobOnly) return b;
  download(b, name + '.pptx');
}

export async function open(node) {
  const s = new FileSession(node, { icon: 'presentation', color: '#d9622b', w: 1120, h: 700 });
  let d = JSON.parse(await s.text()), cur = 0, sel = null, k = 1, editing = null, undo = [], redo = [], snap, zoom = 1, sorter = false, brush = null;
  const thumbs = h('div.thumbs', { role: 'listbox', 'aria-label': 'Daftar slide' }), stage = h('div.estage', { tabIndex: 0, 'aria-label': 'Slide' }), side = h('div.slm');
  const notes = h('textarea.notes', { placeholder: 'Catatan pembicara', 'aria-label': 'Catatan pembicara', oninput: () => { S().notes = notes.value; push(true); } });
  side.append(thumbs, h('div.slc', null, stage, notes));
  const S = () => d.slides[cur], E = () => S().els.find((e) => e.id === sel);
  const pack = () => JSON.stringify(d);
  s.read = pack; s.last = snap = pack();
  s.load = (t) => { d = JSON.parse(t); snap = pack(); undo = []; redo = []; cur = Math.min(cur, d.slides.length - 1); sel = null; all(); };
  s.beforeClose = () => editing?.();
  // riwayat urungkan berupa potret isi; perubahan catatan digabung supaya tidak satu langkah per huruf
  let notesT = 0;
  function push(merge) { const n = pack(); if (n === snap) return; if (!(merge && Date.now() - notesT < 1500)) { undo.push(snap); if (undo.length > 60) undo.shift(); } if (merge) notesT = Date.now(); redo = []; snap = n; s.touch(); }
  const commit = () => { push(); all(); };
  const step = (a, b) => { editing?.(); if (!a.length) return; b.push(snap); snap = a.pop(); d = JSON.parse(snap); cur = Math.min(cur, d.slides.length - 1); if (!E()) sel = null; s.touch(); all(); };

  function drawThumbs() {
    thumbs.replaceChildren(...d.slides.map((x, i) => { const b = h('button.th', { role: 'option', class: i === cur ? 'on' : '', 'aria-selected': i === cur, 'aria-label': 'Slide ' + (i + 1) + (x.hide ? ', disembunyikan' : ''), 'data-hide': x.hide ? '' : null, draggable: true, onclick: () => { editing?.(); cur = i; sel = null; all(); }, ondblclick: () => { if (sorter) { sorter = false; view(); } }, oncontextmenu: (e) => { e.preventDefault(); { cur = i; all(); menu(slideMenu(), { x: e.clientX, y: e.clientY }); } }, ondragstart: (e) => { e.dataTransfer.setData('x-slide', i); }, ondragover: (e) => { if (e.dataTransfer.types.includes('x-slide')) e.preventDefault(); }, ondrop: (e) => { const f = e.dataTransfer.getData('x-slide'); if (f === '') return; e.preventDefault(); const [m] = d.slides.splice(+f, 1); d.slides.splice(i, 0, m); cur = i; commit(); } }, h('small', null, i + 1, x.tr || x.els.some((e) => e.an) ? icon('sparkles', 11) : null, x.hide && icon('eye', 11)), scaled(x, d, sorter ? 230 : isPhone() ? 104 : 132)); return b; }),
      ...([h('button.th.add', { 'aria-label': 'Tambah slide', title: 'Tambah slide', onclick: addMenu }, icon('plus'))]));
    thumbs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function drawStage() {
    const w = Math.max(200, Math.min(stage.clientWidth - (isPhone() ? 16 : 48), (stage.clientHeight - (isPhone() ? 16 : 40)) * W / H)) * zoom; k = w / W;
    const c = scaled(S(), d, w); stage.replaceChildren(c);
    const e = E();
    if (e) { const b = h('div.selbox', { style: `left:${e.x * k}px;top:${e.y * k}px;width:${e.w * k}px;height:${e.h * k}px${e.rot ? `;transform:rotate(${e.rot}deg)` : ''}` }, h('i.hd.rot', { 'data-h': 'rot', title: 'Putar' }), ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((x) => h('i.hd.' + x, { 'data-h': x }))); c.append(b); }
    if (document.activeElement !== notes) notes.value = S().notes || '';
  }
  function all() { drawThumbs(); drawStage(); T1.paint(); }
  const view = () => { side.classList.toggle('sorter', sorter); all(); };
  const light = () => { drawStage(); };

  const set = (o) => { const e = E(); if (!e) return; Object.assign(e, o); commit(); };
  const add = (e) => { S().els.push(e); sel = e.id; commit(); };
  const layouts = () => Object.entries(LAYOUTS).map(([key, [l]]) => ({ label: l, icon: 'plus', run: () => { editing?.(); d.slides.splice(cur + 1, 0, newSlide(key)); cur++; sel = null; commit(); } }));
  const addMenu = (e) => menu(layouts(), e.currentTarget);
  const slideMenu = () => [
    { label: 'Gandakan slide', icon: 'copy', run: () => { const c = JSON.parse(JSON.stringify(S())); c.id = rid(); c.els.forEach((x) => { x.id = rid(); }); d.slides.splice(cur + 1, 0, c); cur++; commit(); } },
    { label: 'Naikkan', icon: 'arrow-up', off: !cur, run: () => { const [m] = d.slides.splice(cur, 1); d.slides.splice(--cur, 0, m); commit(); } },
    { label: 'Turunkan', icon: 'chevron-down', off: cur === d.slides.length - 1, run: () => { const [m] = d.slides.splice(cur, 1); d.slides.splice(++cur, 0, m); commit(); } },
    { label: 'Hapus slide', icon: 'trash-2', danger: true, off: d.slides.length < 2, run: () => { d.slides.splice(cur, 1); cur = Math.max(0, cur - 1); sel = null; commit(); } },
  ];
  const addImg = async (files) => { for (const f of files) { const i = await shrinkImage(f, 1400), r = Math.min(1, 480 / i.w, 360 / i.h), w = Math.round(i.w * r), hh = Math.round(i.h * r); add({ id: rid(), t: 'image', x: Math.round((W - w) / 2), y: Math.round((H - hh) / 2), w, h: hh, src: i.src }); } };
  const order = (n) => { const a = S().els, i = a.findIndex((e) => e.id === sel), [e] = a.splice(i, 1); if (n > 0) a.push(e); else a.unshift(e); commit(); };
  const del = () => { S().els = S().els.filter((e) => e.id !== sel); sel = null; commit(); };
  function edit() {
    const e = E(); if (!e || e.t === 'image' || SHAPES[e.sh]?.line || editing) return;
    if (e.t === 'table') return T1.table(e);
    if (e.text == null) e.text = '';
    const t = theme(d), ta = h('textarea.ted', { value: e.text, 'aria-label': 'Teks' });
    Object.assign(ta.style, { left: e.x * k + 'px', top: e.y * k + 'px', width: e.w * k + 'px', height: e.h * k + 'px', fontSize: Math.max(e.fs * k, 1) + 'px', color: col(e.color, t), background: e.bg ? col(e.bg, t) : S().bg ? col(S().bg, t) : t.bg, textAlign: e.al || 'left', fontWeight: e.bold ? 700 : 400, fontFamily: `"${e.font || t.font}",Arial`, transform: e.rot ? `rotate(${e.rot}deg)` : '' });
    stage.querySelector('.sc').append(ta); ta.focus(); ta.select();
    editing = () => { editing = null; const v = ta.value; ta.remove(); if (v !== e.text) { e.text = v; } commit(); };
    ta.addEventListener('blur', () => editing?.());
    ta.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); stage.focus(); } });
    ta.addEventListener('input', () => { e.text = ta.value; s.touch(); });
  }
  let lastTap = 0;
  stage.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('.ted') || ev.button) return;
    if (editing) editing();
    const hd = ev.target.dataset.h, r = stage.querySelector('.sc').getBoundingClientRect(), px = (ev.clientX - r.left) / k, py = (ev.clientY - r.top) / k;
    const inside = (e) => { const a = -(e.rot || 0) * Math.PI / 180, cx = e.x + e.w / 2, cy = e.y + e.h / 2, dx = px - cx, dy = py - cy, x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a); return Math.abs(x) <= Math.max(e.w / 2, 8) && Math.abs(y) <= Math.max(e.h / 2, 8); };
    if (!hd) {
      const was = sel, inSel = E() && inside(E()), hit = [...S().els].reverse().find(inside);
      const now = Date.now(); if (inSel && now - lastTap < 400) { ev.preventDefault(); lastTap = 0; return edit(); } lastTap = now;
      sel = inSel ? was : hit?.id || null; if (sel !== was) { drawStage(); T1.paint(); }
      if (!sel) { brush = null; stage.focus(); return; }
      if (brush) { const b = brush; brush = null; set(b); return; }
    }
    ev.preventDefault(); stage.focus();
    const e = E(), o = { ...e }, ar = o.w / o.h, rad = (o.rot || 0) * Math.PI / 180, c0 = [o.x + o.w / 2, o.y + o.h / 2]; let moved = false;
    const mv = (m) => {
      const dx = (m.clientX - ev.clientX) / k, dy = (m.clientY - ev.clientY) / k;
      if (!moved && Math.hypot(dx, dy) * k < 4) return; moved = true;
      if (hd === 'rot') { let a = Math.atan2((m.clientY - r.top) / k - c0[1], (m.clientX - r.left) / k - c0[0]) * 180 / Math.PI + 90; for (const x of [0, 45, 90, 135, 180, 225, 270, -45, -90, 360]) if (Math.abs(a - x) < 4) a = x; e.rot = Math.round((a + 360) % 360); } else if (!hd) { e.x = Math.round(o.x + dx); e.y = Math.round(o.y + dy); const cx = e.x + e.w / 2, cy = e.y + e.h / 2; if (Math.abs(cx - W / 2) < 7) e.x = W / 2 - e.w / 2; if (Math.abs(cy - H / 2) < 7) e.y = H / 2 - e.h / 2; } else {
        // geser di arah objek, lalu sudut seberangnya dijaga tetap di tempat
        const lx = dx * Math.cos(rad) + dy * Math.sin(rad), ly = -dx * Math.sin(rad) + dy * Math.cos(rad), sx = hd.includes('e') ? 1 : hd.includes('w') ? -1 : 0, sy = hd.includes('s') ? 1 : hd.includes('n') ? -1 : 0;
        e.w = Math.max(20, Math.round(o.w + lx * sx)); e.h = Math.max(4, Math.round(o.h + ly * sy)); if ((e.t === 'image' || m.shiftKey) && sx && sy) e.h = Math.round(e.w / ar);
        const ox = (e.w - o.w) / 2 * sx, oy = (e.h - o.h) / 2 * sy; e.x = Math.round(c0[0] + ox * Math.cos(rad) - oy * Math.sin(rad) - e.w / 2); e.y = Math.round(c0[1] + ox * Math.sin(rad) + oy * Math.cos(rad) - e.h / 2);
      }
      light();
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (moved) { lastTap = 0; commit(); } };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  stage.addEventListener('keydown', (e) => {
    const c = e.ctrlKey || e.metaKey, x = E(), y = e.key.toLowerCase();
    if (e.key === 'PageDown' || (!x && (e.key === 'ArrowDown' || e.key === 'ArrowRight'))) { cur = Math.min(d.slides.length - 1, cur + 1); all(); } else if (e.key === 'PageUp' || (!x && (e.key === 'ArrowUp' || e.key === 'ArrowLeft'))) { cur = Math.max(0, cur - 1); all(); } else if (e.key === 'F5') present(d, e.shiftKey ? cur : 0);
    else if (c && y === 'z') step(e.shiftKey ? redo : undo, e.shiftKey ? undo : redo); else if (c && y === 'y') step(redo, undo);
    else if (c && y === 'v') T1.paste(); else if (c && y === 'h') T1.find();
    else if (x && c && (y === 'c' || y === 'x')) { T1.copy(); if (y === 'x') del(); } else if (x && c && 'biu'.includes(y)) { const f = { b: 'bold', i: 'italic', u: 'under' }[y]; set({ [f]: !x[f] }); } else if (x && c && y === 'd') add({ ...x, id: rid(), x: x.x + 20, y: x.y + 20 });
    else if (x && (e.key === 'Delete' || e.key === 'Backspace')) del(); else if (x && e.key === 'Enter') edit();
    else if (x && e.key.startsWith('Arrow')) { const n = e.shiftKey ? 20 : 4; x.x += { ArrowLeft: -n, ArrowRight: n }[e.key] || 0; x.y += { ArrowUp: -n, ArrowDown: n }[e.key] || 0; push(); light(); } else return;
    e.preventDefault();
  });
  stage.addEventListener('contextmenu', (e) => { e.preventDefault(); const r = stage.querySelector('.sc').getBoundingClientRect(), x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k, q = E(); menu(q && x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h ? T1.elMenu() : slideMenu(), { x: e.clientX, y: e.clientY }); });
  const rs = new ResizeObserver(() => { if (!editing) drawStage(); }); rs.observe(stage);
  s.destroy = () => rs.disconnect();
  s.more = () => [
    { label: 'Tayangkan', icon: 'play', key: 'F5', run: () => present(d, 0) },
    { label: 'Unduh sebagai PowerPoint', icon: 'download', run: async () => { editing?.(); await exportPptx(d, s.win.title); if (d.slides.some((x) => x.tr || x.els.some((e) => e.an))) toast('Transisi dan animasi tidak ikut ke PowerPoint.'); } },
    { label: 'Cetak atau simpan PDF', icon: 'printer', run: () => printHTML(s.win.title, `@page{size:${W}px ${H}px;margin:0}body{margin:0}.slide{position:relative;width:${W}px;height:${H}px;overflow:hidden;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}.el{position:absolute;display:flex;flex-direction:column;box-sizing:border-box;padding:4px;line-height:1.3}.e-image{padding:0}.el p{margin:0;white-space:pre-wrap}.el svg{display:block}.el p.nl{padding-left:1.5em;text-indent:-1.5em}.el p.nl:before{content:attr(data-n);display:inline-block;width:1.5em;text-indent:0}.el p.bl{padding-left:1em;text-indent:-.8em}.el p.bl:before{content:"•";display:inline-block;width:.8em;text-indent:0}.el img{width:100%;height:100%}`, h('div', null, d.slides.map((x) => drawSlide(x, d)))) },
  ];
  const T1 = slideTools({ s, side, stage, d: () => d, cur: () => cur, S, E, set, add, del, edit, order, commit, addImg, layouts, slideMenu, present: (i, o) => { editing?.(); present(d, i, o); }, stop: () => editing?.(), undo: () => step(undo, redo), redo: () => step(redo, undo), can: () => [undo.length, redo.length], go: (i) => { editing?.(); cur = i; sel = null; all(); }, zoom: (z) => { if (z) { zoom = Math.min(3, Math.max(0.5, z)); stage.classList.toggle('big', zoom > 1); drawStage(); } return zoom; }, sorter: (v) => { if (v != null) { sorter = v; view(); } return sorter; }, brush: (b) => { brush = b; }, text: T });
  s.win.body.append(h('div.sl', null, T1.ribbon, side));
  const textOf = (x) => { const t = x.els.map((e) => (e.rows ? e.rows.map((r) => r.join(' | ')).join('\n') : e.text)).filter(Boolean); return t.join('\n') + (x.notes ? `\n[catatan pembicara] ${x.notes}` : ''); };
  attach(s.win, {
    rules: 'File ini adalah presentasi.\n' + FORMAT_SLIDES + '\nUntuk pertanyaan biasa atau catatan pembicara, jawab dengan teks saja.',
    hint: 'Misalnya: tambah slide tentang anggaran…',
    actions: [['Buat presentasi tentang…', 'Buatkan presentasi 8 slide, diawali slide judul, tentang:'], ['Tambah slide lanjutan', 'Tambahkan 3 slide yang melanjutkan presentasi ini.'], ['Rapikan slide ini', 'Tulis ulang slide yang sedang dibuka agar lebih ringkas dan jelas. Hasilnya satu slide.'], ['Catatan pembicara', 'Tulis catatan pembicara untuk slide yang sedang dibuka, sebagai kalimat yang bisa langsung diucapkan. Jawab dengan teks saja.'], ['Periksa alur', 'Periksa alur presentasi ini dan sarankan perbaikan. Jawab dengan teks saja.'], ['Terjemahkan slide ini', 'Terjemahkan slide yang sedang dibuka ke bahasa Inggris. Hasilnya satu slide.']],
    source: () => { editing?.(); return { title: `Presentasi berisi ${d.slides.length} slide, yang sedang dibuka slide ${cur + 1}`, text: d.slides.map((x, i) => `## Slide ${i + 1}${i === cur ? ' (sedang dibuka)' : ''}\n${textOf(x)}`).join('\n\n'), note: `Membaca ${d.slides.length} slide · slide ${cur + 1} terbuka` }; },
    preview: previewSlides,
    apply: (t) => {
      const r = slidesOf(t);
      if (!r) return [{ label: `Jadikan catatan slide ${cur + 1}`, icon: 'notebook-pen', run: () => { editing?.(); S().notes = plain(t); notes.value = S().notes; commit(); } }];
      const mk = () => r.slides.map(fromAI), here = cur, n = r.slides.length;
      return [
        n === 1 && { label: `Ganti isi slide ${here + 1}`, run: () => { // hanya teksnya yang diganti; gambar dan bentuk tetap
          editing?.(); const x = d.slides[here]; if (!x) return;
          const tx = x.els.filter((e) => e.t === 'text').sort((a, b) => b.fs - a.fs || a.y - b.y), f = mk()[0], ft = f.els.filter((e) => e.t === 'text');
          if (tx.length === 2) { tx[0].text = ft[0].text; tx[1].text = ft[1].text; tx[1].fs = Math.min(tx[1].fs, ft[1].fs); } else x.els = [...x.els.filter((e) => e.t !== 'text'), ...ft];
          if (f.notes) x.notes = f.notes; cur = here; sel = null; commit(); } },
        { label: n === 1 ? 'Tambah sebagai slide baru' : `Tambahkan ${n} slide`, icon: 'plus', run: () => { editing?.(); d.slides.splice(cur + 1, 0, ...mk()); cur++; sel = null; commit(); } },
        n > 1 && { label: 'Ganti semua slide', icon: 'presentation', run: () => { editing?.(); d.slides = mk(); cur = 0; sel = null; commit(); toast('Semua slide diganti', { action: 'Urungkan', run: () => step(undo, redo) }); } }].filter(Boolean);
    },
  });
  all();
  checkFonts([theme(d).font, ...d.slides.flatMap((x) => x.els.map((e) => e.font))].filter(Boolean));
}
