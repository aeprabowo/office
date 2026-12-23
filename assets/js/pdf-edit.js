// Editor PDF: baca, sunting teks, coret, tanda tangan, atur halaman, dan isi formulir.
import { appName, h, icon, btn, menu, guard, dialog, field, promptBox, confirmBox, get, post, read, createFile, changed, toast, download, pickFiles, shrinkImage, isPhone, splitExt, rid } from './core.js';
import { Win } from './wm.js';
import { ribbon, pickColor, COLORS, shortcuts } from './ribbon.js';
import { picker, check, info, WIN } from './fonts.js';
import { drawDialog } from './draw.js';
import { attach } from './ai-panel.js';
import { bake, layout, baseline, textStyle, pathOf, numText, formFields, fillForm, pdfLib } from './pdf-bake.js';

let pdfjs;
async function engine() { if (!pdfjs) { pdfjs = await import('../vendor/pdf.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.mjs', import.meta.url).href; } return pdfjs; }
/** Buka data PDF. Bila dikunci, kata sandinya ditanyakan. */
async function openPdf(data) {
  const E = await engine(); let password, enc = false;
  for (;;) {
    try { return { bytes: data, enc, doc: await E.getDocument({ data: data.slice(0), password, isEvalSupported: false, fontExtraProperties: true }).promise }; } catch (e) {
      if (e.name !== 'PasswordException') throw new Error('PDF ini rusak atau tidak bisa dibaca.');
      const i = h('input.f', { type: 'password', autofocus: true, 'aria-label': 'Kata sandi' }); if (!await dialog({ title: 'PDF ini memakai kata sandi', body: h('div', null, h('p', null, enc ? 'Kata sandi salah. Coba lagi.' : 'Ketik kata sandinya untuk membuka.'), i), buttons: [{ label: 'Batal' }, { label: 'Buka', value: true, primary: true }] })) throw Object.assign(new Error('Dibatalkan'), { cancelled: true });
      password = i.value; enc = true;
    }
  }
}
async function blankPdf(w = 595.28, hh = 841.89) { const L = await pdfLib(), d = await L.PDFDocument.create(); d.addPage([w, hh]); return d.save(); }
async function imagesPdf(files) {
  const L = await pdfLib(), d = await L.PDFDocument.create();
  for (const f of files) { const i = await shrinkImage(f, 2400), b = await (await fetch(i.src)).arrayBuffer(), im = i.src.startsWith('data:image/png') ? await d.embedPng(b) : await d.embedJpg(b), land = i.w > i.h, [W, H] = land ? [841.89, 595.28] : [595.28, 841.89], k = Math.min((W - 40) / i.w, (H - 40) / i.h); d.addPage([W, H]).drawImage(im, { x: (W - i.w * k) / 2, y: (H - i.h * k) / 2, width: i.w * k, height: i.h * k }); }
  return d.save();
}
/** Halaman awal aplikasi Editor PDF. */
export async function start() {
  const { openNode } = await import('./apps.js'), l = (await get('list', { view: 'search', q: '.pdf' })).items.filter((n) => /\.pdf$/i.test(n.name)); let box;
  const go = (f) => guard(async () => { const n = await f(); if (n) { box.closest('form')?.done(); changed(); await openNode(n); } });
  const row = (i, t, sub, f) => h('button.rr', { type: 'button', onclick: go(f) }, h('i.fi', { style: '--c:#b3352f' }, icon(i, 20)), h('span', null, h('b', null, t), h('small', null, sub)));
  box = h('div', null, row('upload', 'Buka PDF dari perangkat ini', `Salinannya yang dibuka, file asli tetap utuh`, async () => { const [f] = await pickFiles('.pdf,application/pdf'); return f && createFile(undefined, f.name, f); }), row('file-plus', 'PDF kosong', 'Satu halaman A4', async () => createFile(undefined, 'PDF baru.pdf', await blankPdf())), row('image', 'PDF dari gambar atau foto', 'Satu gambar menjadi satu halaman', async () => { const f = await pickFiles('image/*', true); return f.length ? createFile(undefined, 'PDF dari gambar.pdf', await imagesPdf(f)) : null; }),
    l.length > 0 && h('h3', null, `PDF di ${appName()}`), l.slice(0, 12).map((n) => row('file-type', splitExt(n.name)[0], n.name, async () => n)));
  await dialog({ title: 'Editor PDF', body: box });
}

const FAM = { timesnewroman: 'Times New Roman', times: 'Times New Roman', arial: 'Arial', helvetica: 'Arial', couriernew: 'Courier New', courier: 'Courier New' };
const NAMES = Object.fromEntries(Object.keys(WIN).map((n) => [n.replace(/\s/g, '').toLowerCase(), n]));
/** Nama font di dalam PDF, misalnya ABCDEF+TimesNewRomanPS-BoldMT, menjadi nama biasa. */
export function fontName(raw, fallback) {
  const s = String(raw || '').replace(/^[A-Z]{6}\+/, ''), bold = /bold|black|heavy|semibold|demi/i.test(s), italic = /italic|oblique/i.test(s), b = s.split(/[-,]/)[0].replace(/(PS)?MT$|PS$/g, '').replace(/(Bold|Italic|Oblique|Regular|Roman(?=$))+$/, (m) => (m === 'Roman' ? m : '')), key = b.replace(/[\s_]/g, '').toLowerCase();
  const name = FAM[key] || NAMES[key] || (/^(g_d|f\d|t\d|cid|\w{1,3}$)/i.test(b) || !b ? { serif: 'Times New Roman', monospace: 'Courier New' }[fallback] || 'Arial' : b.replace(/([a-z])([A-Z])/g, '$1 $2'));
  return { font: name, bold, italic };
}
const hex = (r, g, b) => '#' + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');

export async function open(n) {
  const got = await read(n.id, { open: true }), src = [], assets = {};
  let node = got.node, rev = got.node.rev;
  src.push(await openPdf(new Uint8Array(await got.blob.arrayBuffer())));
  const win = new Win({ title: splitExt(n.name)[0], icon: 'file-pen', color: '#b3352f', w: 1160, h: 740, key: 'f' + n.id });
  const pageOf = async (k, i) => { const v = (await src[k].doc.getPage(i)).getViewport({ scale: 1 }); return { id: rid(), src: k, n: i, rot: 0, w: v.width, h: v.height, items: [] }; };
  const allOf = (k) => Promise.all(Array.from({ length: src[k].doc.numPages }, (_, i) => pageOf(k, i + 1)));
  let d = { pages: await allOf(0) }, undo = [], redo = [], snap = JSON.stringify(d), saved = snap, tool = 'sel', sel = null, cur = 0, k = 1, fit = true, editing = null;
  const st = { font: 'Arial', fs: 14, color: '#1b1b1b', bold: false, italic: false, ink: '#1d4ed8', lw: 2, fill: null, hl: '#ffe24d' };

  const thumbs = h('div.thumbs', { role: 'listbox', 'aria-label': 'Halaman' }), pages = h('div.pdf.pedit', { tabIndex: 0, 'aria-label': 'Isi PDF' }), stat = h('span.stat', { role: 'status' }), foot = h('div.dfoot'), main = h('div.slm', null, thumbs, pages);
  const E = () => { for (const p of d.pages) { const e = p.items.find((x) => x.id === sel); if (e) return e; } return null; }, pageWith = () => d.pages.find((p) => p.items.some((x) => x.id === sel)), dirty = () => snap !== saved;
  const mark = () => { stat.replaceChildren(icon(dirty() ? 'pencil' : 'check', 15), h('span', null, dirty() ? 'Belum disimpan' : 'Tersimpan')); };
  const commit = () => { const s = JSON.stringify(d); if (s !== snap) { undo.push(snap); if (undo.length > 80) undo.shift(); redo = []; snap = s; } mark(); };
  const step = (a, b) => { editing?.(); if (!a.length) return; b.push(snap); snap = a.pop(); d = JSON.parse(snap); sel = null; cur = Math.min(cur, d.pages.length - 1); mark(); all(); };

  /* ---------- gambar halaman ---------- */
  const cache = new Map(); // elemen halaman menurut id
  const size = (p) => (p.rot % 180 ? [p.h, p.w] : [p.w, p.h]);
  async function paintPage(p, box, scale, cv) {
    const c = cv || h('canvas'); if (p.src == null) { c.width = c.height = 1; return c; }
    const pj = await src[p.src].doc.getPage(p.n), vp = pj.getViewport({ scale }); c.width = vp.width; c.height = vp.height;
    await pj.render({ canvas: c, canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: vp }).promise; return c;
  }
  const io = new IntersectionObserver((es) => es.forEach((x) => { const c = cache.get(x.target.dataset.id); if (!c) return; c.vis = x.isIntersecting; if (c.vis) draw(c); }), { root: pages, rootMargin: '500px' });
  async function draw(c) {
    const p = c.p, sc = Math.min(k * Math.min(devicePixelRatio || 1, 2), 6000 / Math.max(p.w, p.h)); if (c.at === sc || c.busy) return; c.busy = true;
    try { const n = await paintPage(p, c.box, sc); c.canvas?.remove(); n.className = 'pgv'; c.box.prepend(n); c.canvas = n; c.at = sc; } catch (e) { console.error(e); } finally { c.busy = false; }
    if (c.vis && Math.abs(Math.min(k * Math.min(devicePixelRatio || 1, 2), 6000 / Math.max(p.w, p.h)) - sc) > 0.01) draw(c);
  }
  function itemEl(e) {
    const pos = (x) => `left:${x.x}px;top:${x.y}px;`, S = (vb, ...kids) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'pit psvg'); s.dataset.id = e.id; s.append(...kids); return s; };
    if (e.t === 'text') return h('div', { style: 'display:contents' }, e.cover && h('i.pcov', { style: `${pos(e.cover)}width:${e.cover.w}px;height:${e.cover.h}px;background:${e.cover.c}` }), h('div.pit.ptx', { 'data-id': e.id, style: `${pos(e)}${textStyle(e)};${e.bg ? `background:${e.bg};box-shadow:0 0 0 2px ${e.bg}` : ''}` }, e.text));
    if (e.t === 'image') return h('img.pit', { 'data-id': e.id, src: assets[e.k], alt: '', draggable: false, style: `${pos(e)}width:${e.w}px;height:${e.h}px;opacity:${e.op ?? 1}` });
    if (e.t === 'mark') return h('div', { style: 'display:contents' }, e.r.map((r) => h('i.pit.pm-' + e.s, { 'data-id': e.id, style: `left:${r[0]}px;top:${r[1]}px;width:${r[2]}px;height:${r[3]}px;--k:${e.color};--t:${Math.max(0.8, r[3] * 0.07)}px` })));
    if (e.t === 'note') return h('button.pit.pnote', { type: 'button', 'data-id': e.id, title: e.text, style: pos(e) }, icon('message-square-text', 14));
    if (e.t === 'white' || e.t === 'redact') return h('i.pit', { 'data-id': e.id, style: `${pos(e)}width:${e.w}px;height:${e.h}px;background:${e.t === 'white' ? e.color : '#000'}` });
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'path'); Object.entries({ d: pathOf(e), fill: e.fill || 'none', stroke: e.color, 'stroke-width': e.lw || 0, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: e.op ?? 1 }).forEach(([a, b]) => g.setAttribute(a, b)); g.dataset.id = e.id; 
    return S(0, g);
  }
  const boxOf = (e) => { if (e.t === 'text') { const l = layout(e); return { x: e.x, y: e.y, w: e.w || l.w, h: l.h }; } if (e.t === 'ink') { const q = e.p.flat(), x = Math.min(...q.map((v) => v[0])), y = Math.min(...q.map((v) => v[1])); return { x, y, w: Math.max(...q.map((v) => v[0])) - x, h: Math.max(...q.map((v) => v[1])) - y }; } if (e.t === 'mark') { const x = Math.min(...e.r.map((r) => r[0])), y = Math.min(...e.r.map((r) => r[1])); return { x, y, w: Math.max(...e.r.map((r) => r[0] + r[2])) - x, h: Math.max(...e.r.map((r) => r[1] + r[3])) - y }; } if (e.t === 'note') return { x: e.x, y: e.y, w: 20, h: 20 }; return e; };
  function over(p) {
    const c = cache.get(p.id); if (!c) return; const i = d.pages.indexOf(p), o = c.over; o.replaceChildren(...p.items.map(itemEl));
    if (d.wm?.text) o.append(h('b.pwm', { style: `font-size:${d.wm.fs}px;color:${d.wm.color};transform:translate(-50%,-50%) rotate(${-Math.atan2(p.h, p.w)}rad)` }, d.wm.text));
    if (d.num && i >= (d.num.skip || 0)) { const [v, a] = d.num.pos.split('-'); o.append(h('span.pno', { style: `${v === 't' ? 'top:20px' : 'bottom:18px'};${a === 'l' ? 'left:36px' : a === 'r' ? 'right:36px' : 'left:0;right:0;text-align:center'}` }, numText(d.num, i + 1 - (d.num.skip || 0), d.pages.length - (d.num.skip || 0)))); }
    const e = p.items.find((x) => x.id === sel); if (e && !editing) { const b = boxOf(e); o.append(h('div.selbox', { style: `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px` }, (e.t === 'text' ? ['e'] : ['image', 'shape', 'white', 'redact'].includes(e.t) ? ['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w'] : []).map((x) => h('i.hd.' + x, { 'data-h': x })))); }
    if (tool === 'edit') lines(p).then((l) => { if (tool === 'edit') l.forEach((q) => { if (!p.items.some((x) => x.from === q.key)) o.append(h('button.pline', { type: 'button', title: 'Sunting teks ini', style: `left:${q.x}px;top:${q.y}px;width:${q.w}px;height:${q.h}px`, onpointerdown: (ev) => ev.stopPropagation(), onclick: guard(() => editLine(p, q)) })); }); }).catch(() => {});
  }
  function build() {
    const W = pages.clientWidth - (isPhone() ? 28 : 48); if (fit && d.pages.length) k = Math.max(0.2, Math.min(2, W / size(d.pages[Math.min(cur, d.pages.length - 1)])[0]));
    const live = new Set(d.pages.map((p) => p.id)); for (const [id, c] of cache) if (!live.has(id)) { io.unobserve(c.wrap); cache.delete(id); }
    pages.replaceChildren(...d.pages.map((p) => {
      let c = cache.get(p.id); if (!c) { c = { over: h('div.pover') }; c.box = h('div.pgc', null, c.over); c.wrap = h('div.pg', { 'data-id': p.id }, c.box); cache.set(p.id, c); io.observe(c.wrap); }
      c.p = p; const [w, hh] = size(p); c.wrap.style.cssText = `width:${w * k}px;height:${hh * k}px`; c.box.style.cssText = `width:${p.w * k}px;height:${p.h * k}px;transform:translate(-50%,-50%) rotate(${p.rot}deg)`; c.over.style.cssText = `width:${p.w}px;height:${p.h}px;transform:scale(${k});--k:${1 / k}`; if (c.vis) draw(c); return c.wrap;
    }));
    d.pages.forEach(over); zl.textContent = Math.round(k * 100) + '%';
  }
  const tcache = new Map();
  function drawThumbs() {
    thumbs.replaceChildren(...d.pages.map((p, i) => {
      const key = `${p.src}:${p.n}`, [w, hh] = size(p), TW = isPhone() ? 62 : 104, kk = TW / Math.max(w, 1), box = h('div.ptb', { style: `width:${TW}px;height:${hh * kk}px` });
      if (p.src != null) { const put = (c) => { const x = h('canvas', { width: c.width, height: c.height, style: `width:${p.w * kk}px;height:${p.h * kk}px;transform:translate(-50%,-50%) rotate(${p.rot}deg)` }); x.getContext('2d').drawImage(c, 0, 0); box.replaceChildren(x); }; if (tcache.has(key)) tcache.get(key).then(put); else { const t = new IntersectionObserver((es) => { if (!es[0].isIntersecting) return; t.disconnect(); if (!tcache.has(key)) tcache.set(key, paintPage(p, null, 170 / p.w)); tcache.get(key).then(put).catch(() => {}); }, { root: thumbs, rootMargin: '300px' }); t.observe(box); } }
      return h('button.th', { role: 'option', class: i === cur ? 'on' : '', 'aria-selected': i === cur, 'aria-label': 'Halaman ' + (i + 1), draggable: true, onclick: () => goPage(i), oncontextmenu: (e) => { e.preventDefault(); cur = i; all(); menu(pageMenu(), { x: e.clientX, y: e.clientY }); }, ondragstart: (e) => e.dataTransfer.setData('x-hal', i), ondragover: (e) => { if (e.dataTransfer.types.includes('x-hal')) e.preventDefault(); }, ondrop: (e) => { const f = e.dataTransfer.getData('x-hal'); if (f === '') return; e.preventDefault(); const [m] = d.pages.splice(+f, 1); d.pages.splice(i, 0, m); cur = i; commit(); all(); } }, h('small', null, i + 1), box);
    }));
  }
  const setCur = (i) => { if (i === cur) return; cur = i; [...thumbs.children].forEach((t, j) => t.classList.toggle('on', j === i)); thumbs.children[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); where(); };
  const goPage = (i) => { cur = Math.max(0, Math.min(d.pages.length - 1, i)); const w = cache.get(d.pages[cur].id)?.wrap; if (w) pages.scrollTop = w.offsetTop - pages.offsetTop - 8; drawThumbs(); where(); };
  pages.addEventListener('scroll', () => { const y = pages.scrollTop + pages.clientHeight * 0.35 + pages.offsetTop; let i = [...pages.children].findIndex((w) => w.offsetTop + w.offsetHeight > y); if (i >= 0) setCur(i); });
  const zl = h('span'), pn = h('span'), where = () => { pn.textContent = `Halaman ${cur + 1} dari ${d.pages.length}`; rib?.paint(); };
  const all = () => { build(); drawThumbs(); where(); paint(); };
  const zoom = (z) => { fit = false; const f = pages.scrollTop / Math.max(1, pages.scrollHeight); k = Math.min(5, Math.max(0.2, z)); build(); pages.scrollTop = f * pages.scrollHeight; };

  /* ---------- teks asli PDF ---------- */
  const lcache = new Map();
  async function lines(p) {
    if (p.src == null || src[p.src].enc) return []; const key = `${p.src}:${p.n}`; if (lcache.has(key)) return lcache.get(key);
    const pj = await src[p.src].doc.getPage(p.n), vp = pj.getViewport({ scale: 1 }), tc = await pj.getTextContent(), out = []; let last = null;
    for (const it of tc.items) {
      if (!it.str) { if (it.hasEOL) last = null; continue; }
      const m = pdfjs.Util.transform(vp.transform, it.transform), fs = Math.hypot(m[2], m[3]); if (!fs || Math.abs(m[1]) > 0.02 * fs) { last = null; continue; } // teks miring atau tegak tidak bisa disunting per baris
      const x = m[4], base = m[5], gap = last ? x - (last.x + last.w) : 0;
      if (last && Math.abs(base - last.base) < fs * 0.2 && gap > -fs && gap < fs * 1.6 && Math.abs(fs - last.fs) < fs * 0.25) { last.text += (gap > fs * 0.18 && !/\s$/.test(last.text) && !/^\s/.test(it.str) ? ' ' : '') + it.str; last.w = x + it.width - last.x; } else if (it.str.trim()) { last = { key: `${key}:${out.length}`, x, base, w: it.width, fs, text: it.str, fn: it.fontName, fam: tc.styles[it.fontName]?.fontFamily }; out.push(last); }
      if (it.hasEOL) last = null;
    }
    out.forEach((l) => { l.y = l.base - l.fs * 0.95; l.h = l.fs * 1.25; l.text = l.text.trimEnd(); }); lcache.set(key, out); return out;
  }
  /** Ganti sebaris teks: teks lama ditutup warna latarnya, teks baru ditulis di posisi yang sama. */
  async function editLine(p, l) {
    const c = cache.get(p.id); if (!c.canvas) await draw(c); const g = c.canvas.getContext('2d'), q = c.canvas.width / p.w, bx = Math.max(0, Math.floor((l.x - 1.5) * q)), by = Math.max(0, Math.floor(l.y * q)), W = Math.min(c.canvas.width - bx, Math.ceil((l.w + 3) * q)), H = Math.min(c.canvas.height - by, Math.ceil(l.h * q)), px = g.getImageData(bx, by, Math.max(1, W), Math.max(1, H)).data;
    const cnt = new Map(); for (let i = 0; i < px.length; i += 4) { const key = (px[i] >> 3) << 10 | (px[i + 1] >> 3) << 5 | px[i + 2] >> 3, o = cnt.get(key) || [0, 0, 0, 0]; o[0]++; o[1] += px[i]; o[2] += px[i + 1]; o[3] += px[i + 2]; cnt.set(key, o); }
    const avg = (o) => [o[1] / o[0], o[2] / o[0], o[3] / o[0]], bg = avg([...cnt.values()].sort((a, b) => b[0] - a[0])[0]), dist = (a) => Math.hypot(a[0] - bg[0], a[1] - bg[1], a[2] - bg[2]), far = Math.max(...[...cnt.values()].map((o) => dist(avg(o)))), ink = [...cnt.values()].filter((o) => dist(avg(o)) > far * 0.8).sort((a, b) => b[0] - a[0])[0];
    const pj = await src[p.src].doc.getPage(p.n); let raw = '', o = null;
    try { o = pj.commonObjs.get(l.fn); raw = o.name || (o.missingFile ? o.loadedName : info(new Uint8Array(o.data).buffer).name); } catch { /* namanya tidak tercatat di PDF */ }
    const f0 = fontName(raw, l.fam), f = { ...f0, bold: f0.bold || !!o?.bold, italic: f0.italic || !!o?.italic }, e = { id: rid(), t: 'text', from: l.key, x: l.x, y: 0, text: l.text, fs: +l.fs.toFixed(2), color: ink && far > 24 ? hex(...avg(ink)) : '#111111', ...f, cover: { x: l.x - 1, y: l.y, w: l.w + 2, h: l.h, c: hex(...bg) } };
    e.y = l.base - baseline(e); p.items.push(e); sel = e.id; check([f.font]); setTool('sel', true); over(p); edit(p, e);
  }
  function edit(p, e) {
    if (editing) editing(); const o = cache.get(p.id).over, n = o.querySelector(`.ptx[data-id="${e.id}"]`); if (!n) return; sel = e.id; o.querySelector('.selbox')?.remove(); n.classList.add('edit'); n.contentEditable = 'plaintext-only'; if (n.contentEditable !== 'plaintext-only') n.contentEditable = 'true';
    n.focus(); getSelection().selectAllChildren(n);
    editing = () => { editing = null; const t = n.innerText.replace(/\u00a0/g, ' ').replace(/\n$/, ''); e.text = t; if (!t.trim() && !e.cover) { p.items = p.items.filter((x) => x !== e); sel = null; } commit(); over(p); paint(); };
    n.onblur = () => editing?.(); n.onkeydown = (x) => { x.stopPropagation(); if (x.key === 'Escape') { x.preventDefault(); n.blur(); } }; paint();
  }

  /* ---------- alat gambar ---------- */
  const DRAG = { hl: 1, ul: 1, st: 1, white: 1, redact: 1, line: 1, arrow: 1, rect: 1, oval: 1 };
  const setTool = (t, quiet) => { editing?.(); tool = t; if (!quiet) sel = null; pages.dataset.tool = t; d.pages.forEach(over); paint(); };
  const local = (p, ev) => { const r = cache.get(p.id).wrap.getBoundingClientRect(), a = -p.rot * Math.PI / 180, x = ev.clientX - r.left - r.width / 2, y = ev.clientY - r.top - r.height / 2; return [(x * Math.cos(a) - y * Math.sin(a)) / k + p.w / 2, (x * Math.sin(a) + y * Math.cos(a)) / k + p.h / 2]; };
  const put = (p, e) => { p.items.push({ id: rid(), ...e }); sel = p.items.at(-1).id; commit(); setTool('sel', true); over(p); };
  const shift = (e, dx, dy) => { if (e.t === 'ink') e.p = e.p.map((l) => l.map((q) => [q[0] + dx, q[1] + dy])); else if (e.t === 'mark') e.r = e.r.map((r) => [r[0] + dx, r[1] + dy, r[2], r[3]]); else { e.x += dx; e.y += dy; } };
  let tap = 0;
  pages.addEventListener('pointerdown', guard(async (ev) => {
    if (ev.button || ev.target.closest('.edit,.pline')) return; if (editing) editing();
    const w = ev.target.closest('.pg'); if (!w) { if (sel) { sel = null; d.pages.forEach(over); paint(); } return; } const p = d.pages.find((x) => x.id === w.dataset.id), [x0, y0] = local(p, ev), id = ev.target.closest('[data-id].pit,path[data-id]')?.dataset.id, hd = ev.target.dataset.h;
    const track = (mv, up) => { ev.preventDefault(); const e2 = (e) => { removeEventListener('pointermove', mv); removeEventListener('pointerup', e2); removeEventListener('pointercancel', e2); up(e); }; addEventListener('pointermove', mv); addEventListener('pointerup', e2); addEventListener('pointercancel', e2); };
    if (tool === 'erase') { if (id) { p.items = p.items.filter((e) => e.id !== id); commit(); over(p); } return; }
    if (tool === 'text') { ev.preventDefault(); const e = { id: rid(), t: 'text', x: x0, y: y0 - st.fs * 0.6, text: '', font: st.font, fs: st.fs, color: st.color, bold: st.bold, italic: st.italic }; p.items.push(e); setTool('sel', true); over(p); return edit(p, e); }
    if (tool === 'note') { ev.preventDefault(); const v = await promptBox('Catatan', '', 'Tempel'); if (v) put(p, { t: 'note', x: x0, y: y0 - 10, text: v }); return; }
    if (tool === 'check' || tool === 'cross') { ev.preventDefault(); return put(p, { t: 'shape', s: tool, x: x0 - 6, y: y0 - 6, w: 12, h: 12, color: st.color, lw: 1.8 }); }
    if (tool === 'pen' || tool === 'mark') { const m = tool === 'mark', e = { id: rid(), t: 'ink', p: [[[x0, y0]]], color: m ? st.hl : st.ink, lw: m ? 14 : st.lw, op: m ? 0.45 : 1 }; p.items.push(e); return track((q) => { for (const z of q.getCoalescedEvents?.() || [q]) e.p[0].push(local(p, z)); over(p); }, () => { commit(); }); }
    if (DRAG[tool]) { const t = tool, e = { id: 'baru', ...(t === 'white' ? { t: 'white', color: '#ffffff' } : t === 'redact' ? { t: 'redact' } : ['hl', 'ul', 'st'].includes(t) ? { t: 'mark', s: t, r: [], color: t === 'hl' ? st.hl : '#c23b3b' } : { t: 'shape', s: t, color: st.ink, lw: st.lw, fill: st.fill }) }, L = e.t === 'mark' ? await lines(p) : null; p.items.push(e);
      return track((q) => { const [x, y] = local(p, q), b = { x: Math.min(x, x0), y: Math.min(y, y0), w: Math.abs(x - x0), h: Math.abs(y - y0) }; if (L) { const hit = L.filter((l) => l.y < b.y + b.h && l.y + l.h > b.y && l.x < b.x + b.w && l.x + l.w > b.x); const first = hit[0], end = hit.at(-1), dn = y >= y0; e.r = hit.length ? hit.map((l) => { let a = l.x, z = l.x + l.w; if (hit.length === 1) { a = Math.max(a, b.x); z = Math.min(z, b.x + b.w); } else { if (l === first) a = Math.max(a, Math.min(dn ? x0 : x, z)); if (l === end) z = Math.min(z, Math.max(dn ? x : x0, a)); } return [a, l.y, Math.max(1, z - a), l.h]; }) : [[b.x, b.y, b.w, b.h]]; } else Object.assign(e, b, { fx: x < x0, fy: y < y0 }); over(p); }, () => { const b = boxOf(e); if (e.t === 'mark' ? !e.r.length || b.w < 3 : b.w < 3 && b.h < 3) p.items = p.items.filter((q) => q !== e); else { e.id = rid(); commit(); } over(p); }); }
    // pilih, geser, dan ubah ukuran
    const e = hd ? E() : p.items.find((q) => q.id === id) || (() => { const q = E(); if (!q || pageWith() !== p) return null; const b = boxOf(q); return x0 >= b.x && x0 <= b.x + b.w && y0 >= b.y && y0 <= b.y + b.h ? q : null; })();
    if (!e) { if (sel) { sel = null; d.pages.forEach(over); paint(); } return; }
    const was = sel; sel = e.id; const now = Date.now(); if (was === sel && now - tap < 400) { tap = 0; ev.preventDefault(); if (e.t === 'text') return edit(p, e); if (e.t === 'note') { const v = await promptBox('Ubah catatan', e.text); if (v) { e.text = v; commit(); over(p); } return; } } tap = now;
    d.pages.forEach(over); paint(); pages.focus({ preventScroll: true }); const o = JSON.parse(JSON.stringify(e)), b0 = boxOf(o); let moved = false;
    track((q) => { const [x, y] = local(p, q), dx = x - x0, dy = y - y0; if (!moved && Math.hypot(dx, dy) * k < 4) return; moved = true; Object.assign(e, JSON.parse(JSON.stringify(o)));
      if (!hd) shift(e, dx, dy); else if (e.t === 'text') e.w = Math.max(e.fs * 1.5, b0.w + dx); else { const L = hd.includes('w'), R = hd.includes('e'), T = hd.includes('n'), B = hd.includes('s'); let W = Math.max(6, b0.w + (R ? dx : L ? -dx : 0)), H = Math.max(4, b0.h + (B ? dy : T ? -dy : 0)); if (e.t === 'image' && hd.length === 2) H = W * b0.h / b0.w; e.w = W; e.h = H; if (L) e.x = b0.x + b0.w - W; if (T) e.y = b0.y + b0.h - H; }
      over(p); }, () => { if (moved) { tap = 0; commit(); } });
  }));
  const del = () => { const p = pageWith(); if (!p) return; p.items = p.items.filter((e) => e.id !== sel); sel = null; commit(); over(p); paint(); };
  pages.addEventListener('keydown', (ev) => { const e = E(), y = ev.key.toLowerCase(), c = ev.ctrlKey || ev.metaKey; if (e && (ev.key === 'Delete' || ev.key === 'Backspace')) del(); else if (e && ev.key.startsWith('Arrow')) { const n = ev.shiftKey ? 10 : 1; shift(e, { ArrowLeft: -n, ArrowRight: n }[ev.key] || 0, { ArrowUp: -n, ArrowDown: n }[ev.key] || 0); commit(); over(pageWith()); } else if (e && ev.key === 'Enter' && e.t === 'text') edit(pageWith(), e); else if (ev.key === 'Escape') setTool('sel'); else if (c && y === 'd' && e) { const p = pageWith(), n = JSON.parse(JSON.stringify(e)); delete n.cover; delete n.from; shift(n, 12, 12); put(p, n); } else return; ev.preventDefault(); });
  win.el.addEventListener('keydown', (ev) => { if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return; const y = ev.key.toLowerCase(), f = { s: save, p: print, f: find, z: () => (ev.shiftKey ? step(redo, undo) : step(undo, redo)), y: () => step(redo, undo) }[y]; if (!f || (editing && (y === 'z' || y === 'y'))) return; ev.preventDefault(); guard(f)(); });

  /* ---------- sisipan dan halaman ---------- */
  const cp = () => d.pages[cur], image = (srcUrl, w, hh, max = 240, o = {}) => { const key = rid(), p = cp(), q = Math.min(1, max / w, p.h * 0.6 / hh); assets[key] = srcUrl; put(p, { t: 'image', k: key, w: w * q, h: hh * q, x: (p.w - w * q) / 2, y: (p.h - hh * q) / 2, ...o }); };
  const addImg = async () => { for (const f of await pickFiles('image/*', true)) { const i = await shrinkImage(f, 1800); image(i.src, i.w, i.h, 320); } };
  const sign = async () => { const r = await drawDialog('Tanda tangan'); if (r) image(r.src, r.w, r.h, 170); };
  const stamp = (t, c) => () => { const g = h('canvas', { width: 900, height: 240 }), x = g.getContext('2d'); x.font = '800 118px "Eko Serif",Georgia,serif'; const w = Math.min(860, x.measureText(t).width + 90); g.width = w + 20; x.strokeStyle = x.fillStyle = c; x.lineWidth = 10; x.beginPath(); x.roundRect(12, 30, w - 4, 180, 24); x.stroke(); x.font = '800 118px "Eko Serif",Georgia,serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, g.width / 2, 124); image(g.toDataURL('image/png'), g.width, 240, 170, { op: 0.85 }); };
  const rotate = (a) => () => { cp().rot = (cp().rot + a + 360) % 360; commit(); all(); }, rotAll = () => { d.pages.forEach((p) => { p.rot = (p.rot + 90) % 360; }); commit(); all(); };
  const remove = async () => { const v = await promptBox('Hapus halaman (misalnya 2, 5-7)', String(cur + 1), 'Hapus'); if (!v) return; const l = range(v); if (l.length >= d.pages.length) throw new Error('PDF harus menyisakan paling sedikit satu halaman.'); d.pages = d.pages.filter((_, i) => !l.includes(i)); cur = Math.min(cur, d.pages.length - 1); sel = null; commit(); all(); toast(`${l.length} halaman dihapus`, { action: 'Urungkan', run: () => step(undo, redo) }); };
  const range = (v) => { const out = new Set(); for (const x of v.split(/[,;\s]+/).filter(Boolean)) { const m = /^(\d+)(?:-(\d+))?$/.exec(x); if (!m) throw new Error('Tulis nomor halaman seperti 2, 5-7.'); const a = +m[1], b = +(m[2] || a); if (a < 1 || b > d.pages.length || a > b) throw new Error(`Halaman harus antara 1 dan ${d.pages.length}.`); for (let i = a; i <= b; i++) out.add(i - 1); } return [...out]; };
  const insert = async (data) => { src.push(await openPdf(data)); const l = await allOf(src.length - 1); d.pages.splice(cur + 1, 0, ...l); cur++; commit(); all(); goPage(cur); toast(`${l.length} halaman disisipkan`); };
  const merge = async () => { for (const f of await pickFiles('.pdf,application/pdf', true)) { await insert(new Uint8Array(await f.arrayBuffer())); cur += 0; } }, blank = () => { const p = cp(); d.pages.splice(cur + 1, 0, { id: rid(), src: null, rot: 0, w: size(p)[0], h: size(p)[1], items: [] }); cur++; commit(); all(); goPage(cur); };
  const move = (n) => () => { const to = cur + n; if (to < 0 || to >= d.pages.length) return; const [m] = d.pages.splice(cur, 1); d.pages.splice(to, 0, m); cur = to; commit(); all(); goPage(cur); };
  const extract = async () => { const v = await promptBox('Ambil halaman menjadi PDF baru (misalnya 1-3)', String(cur + 1), 'Ambil'); if (!v) return; const l = range(v), r = await run({ ...d, pages: l.sort((a, b) => a - b).map((i) => d.pages[i]) }); const x = await createFile(node.parent, `${splitExt(node.name)[0]} (hal ${v.replace(/[^\d,-]/g, ' ').trim()}).pdf`, new Blob([r.data])); await (await import('./apps.js')).openNode(x); };
  const pageMenu = () => [{ label: 'Putar ke kanan', icon: 'rotate-cw', run: rotate(90) }, { label: 'Putar ke kiri', icon: 'rotate-ccw', run: rotate(-90) }, { label: 'Naikkan', icon: 'arrow-up', off: !cur, run: move(-1) }, { label: 'Turunkan', icon: 'chevron-down', off: cur === d.pages.length - 1, run: move(1) }, { label: 'Gandakan', icon: 'copy-plus', run: () => { const c = JSON.parse(JSON.stringify(cp())); c.id = rid(); c.items.forEach((e) => { e.id = rid(); }); d.pages.splice(cur + 1, 0, c); cur++; commit(); all(); } }, '-', { label: 'Sisipkan halaman kosong', icon: 'file-plus', run: blank }, { label: 'Sisipkan dari PDF lain', icon: 'merge', run: merge }, { label: 'Ambil menjadi PDF baru', icon: 'split', run: extract }, '-', { label: 'Hapus halaman', icon: 'trash-2', danger: true, off: d.pages.length < 2, run: remove }];
  const watermark = async () => { const w = d.wm || {}, t = h('input.f', { value: w.text || '', placeholder: 'Misalnya RAHASIA', maxLength: 40 }), z = h('input.f', { type: 'number', min: 12, max: 160, value: w.fs || 72 }); let c = w.color || '#c23b3b'; const sw = ['#c23b3b', '#3b4248', '#14432f', '#1d4ed8'].map((x) => h('button.dot', { type: 'button', class: x === c ? 'on' : '', style: `background:${x}`, 'aria-label': 'Warna ' + x, onclick: (e) => { c = x; sw.forEach((q) => q.classList.toggle('on', q === e.currentTarget)); } })); if (await dialog({ title: 'Tanda air', body: h('div', null, field('Teks', t, 'Kosongkan untuk menghapus tanda air.'), field('Ukuran huruf', z), h('div.srow', null, sw)), buttons: [{ label: 'Batal' }, { label: 'Terapkan', value: true, primary: true }] })) { d.wm = t.value.trim() ? { text: t.value.trim(), fs: Math.min(160, Math.max(12, +z.value || 72)), color: c } : undefined; commit(); d.pages.forEach(over); } };
  const numbers = async () => { const n = d.num || { pos: 'b-c', f: 'n', skip: 0 }, S = (v, l) => h('select.f', null, l.map(([a, b]) => h('option', { value: a, selected: a === v }, b))), p = S(d.num ? n.pos : 'b-c', [['', 'Tanpa nomor'], ['b-c', 'Bawah, tengah'], ['b-r', 'Bawah, kanan'], ['b-l', 'Bawah, kiri'], ['t-r', 'Atas, kanan'], ['t-c', 'Atas, tengah']]), f = S(n.f, [['n', '1'], ['nt', '1 / 10'], ['hal', 'Halaman 1 dari 10']]), s = h('input.f', { type: 'number', min: 0, max: d.pages.length, value: n.skip || 0 }); if (await dialog({ title: 'Nomor halaman', body: h('div', null, field('Letak', p), field('Bentuk', f), field('Lewati halaman awal', s, 'Misalnya 1 bila halaman pertama adalah sampul.')), buttons: [{ label: 'Batal' }, { label: 'Terapkan', value: true, primary: true }] })) { d.num = p.value ? { pos: p.value, f: f.value, skip: Math.max(0, +s.value || 0) } : undefined; commit(); d.pages.forEach(over); } };
  const form = async () => {
    if (src[0].enc) throw new Error('Formulir di PDF berkata sandi tidak bisa diisi di sini.'); let l = []; try { l = await formFields(src[0].bytes); } catch { /* tanpa formulir */ } if (!l.length) throw new Error('PDF ini tidak punya kolom isian. Pakai alat Teks dan Centang untuk mengisinya.');
    const ins = l.map((f) => [f, f.kind === 'check' ? h('input', { type: 'checkbox', checked: f.value }) : f.options ? h('select.f', null, h('option', { value: '' }, ''), f.options.map((o) => h('option', { value: o, selected: o === f.value }, o))) : f.multi ? h('textarea.f.ta', { rows: 3, value: f.value }) : h('input.f', { value: f.value })]);
    if (!await dialog({ title: 'Isi formulir', wide: true, body: h('div', null, ins.map(([f, i]) => (f.kind === 'check' ? h('label.ck', null, i, f.name) : field(f.name, i)))), buttons: [{ label: 'Batal' }, { label: 'Isi', value: true, primary: true }] })) return;
    const nx = await openPdf(await fillForm(src[0].bytes, ins.map(([f, i]) => [f.name, f.kind === 'check' ? i.checked : i.value]))); src.push(nx); const was = src.length - 1; [src[0], src[was]] = [src[was], src[0]]; // PDF berisi isian baru menjadi sumber utama
    tcache.clear(); lcache.clear(); cache.forEach((c) => { c.at = 0; }); d.formv = (d.formv || 0) + 1; undo = []; redo = []; snap = JSON.stringify(d); mark(); all(); toast('Formulir terisi. Simpan untuk menuliskannya ke file.');
  };
  const find = async () => { const q = h('input.f', { type: 'search', 'aria-label': 'Cari di PDF' }), l = h('div.rfind'); let t; const go = async () => { const s = q.value.trim().toLowerCase(), out = []; if (s) for (let i = 0; i < d.pages.length && out.length < 60; i++) for (const x of await lines(d.pages[i])) if (x.text.toLowerCase().includes(s)) out.push([i, x]); if (s !== q.value.trim().toLowerCase()) return; l.replaceChildren(...out.map(([i, x]) => h('button', { type: 'button', onclick: () => { l.closest('form').done(); goPage(i); const p = d.pages[i], o = cache.get(p.id).over, m = h('i.pfound', { style: `left:${x.x - 2}px;top:${x.y}px;width:${x.w + 4}px;height:${x.h}px` }); o.append(m); m.scrollIntoView({ block: 'center' }); setTimeout(() => m.remove(), 2500); } }, h('span', null, x.text.slice(0, 90)), h('small', null, 'Hal. ' + (i + 1))))); if (s && !out.length) l.append(h('p.mut', null, 'Tidak ditemukan. PDF hasil pindai tidak berisi teks.')); }; q.oninput = () => { clearTimeout(t); t = setTimeout(guard(go), 200); }; await dialog({ title: 'Cari di PDF', body: h('div', null, q, l) }); };

  /* ---------- simpan dan ekspor ---------- */
  const run = async (x = d) => { editing?.(); const w = toast('Menyusun PDF…', { sticky: true }); try { const r = await bake(x, src, assets, (a, b) => w.text(`Menyusun halaman ${a} dari ${b}…`)); r.notes.forEach((n) => toast(n)); return r; } finally { w.close(); } };
  async function save() { editing?.(); if (!dirty()) return toast('Tersimpan'); const at = snap, r = await run(); try { rev = (await post('save', { id: node.id, rev, data: new Blob([r.data]) })).rev; } catch (e) { if (!e.conflict) throw e; if (!await confirmBox('PDF ini sudah diubah di jendela lain', 'Timpa dengan isi jendela ini? Versi sebelumnya tetap ada di Riwayat versi.', 'Timpa')) return; rev = (await post('save', { id: node.id, rev, force: true, data: new Blob([r.data]) })).rev; } saved = at; mark(); changed(); toast('Tersimpan. Versi sebelumnya ada di Riwayat versi.'); }
  const saveAs = async () => { const v = await promptBox('Simpan sebagai PDF baru', `${splitExt(node.name)[0]} (suntingan)`); if (!v) return; const r = await run(); await createFile(node.parent, v.replace(/\.pdf$/i, '') + '.pdf', new Blob([r.data])); changed(); toast('Disimpan sebagai file baru'); };
  const dl = async () => { const b = dirty() ? (await run()).data : (await read(node.id)).blob; download(new Blob([b], { type: 'application/pdf' }), node.name); };
  const print = async () => { const b = dirty() ? (await run()).data : src[0].bytes, w = window.open(URL.createObjectURL(new Blob([b], { type: 'application/pdf' })), '_blank'); if (!w) throw new Error('Browser memblokir tab baru. Izinkan pop-up, lalu coba lagi.'); };
  const png = async () => { const c = await paintPage(cp(), null, 2); if (cp().items.length) toast('Gambar berisi halaman asli tanpa suntingan yang belum disimpan.'); c.toBlob((b) => download(b, `${splitExt(node.name)[0]} hal ${cur + 1}.png`)); };
  const allText = async () => { let t = ''; for (let i = 0; i < d.pages.length && t.length < 60000; i++) t += `[halaman ${i + 1}]\n${(await lines(d.pages[i])).map((l) => l.text).join('\n')}\n\n`; return t; };
  const toDoc = async () => { const out = []; for (const p of d.pages) { const l = await lines(p); let para = '', prev = null; for (const x of l) { if (prev && (x.base - prev.base > x.fs * 1.9 || x.base < prev.base || Math.abs(x.fs - prev.fs) > 1.5)) { out.push(para); para = ''; } para += (para ? ' ' : '') + x.text; prev = x; } if (para) out.push(para); } if (!out.join('').trim()) throw new Error('PDF ini berisi gambar hasil pindai, jadi tidak ada teks yang bisa diambil.'); const { fromHtml } = await import('./doc.js'), nm = splitExt(node.name)[0], x = await createFile(node.parent, nm + '.docx', (await (await import('./convert.js')).toOffice('doc', fromHtml(out.map((t) => h('p', null, t).outerHTML).join('')), nm)).blob); await (await import('./apps.js')).openNode(x); toast('Teksnya diambil menjadi dokumen. Gambar dan tata letak tidak ikut.'); };
  const versions = async () => { const { versionsDialog } = await import('./files.js'); if (dirty()) await save(); await versionsDialog(node, async () => { const r = await read(node.id); rev = r.node.rev; src.length = 0; src.push(await openPdf(new Uint8Array(await r.blob.arrayBuffer()))); tcache.clear(); lcache.clear(); cache.clear(); d = { pages: await allOf(0) }; undo = []; redo = []; saved = snap = JSON.stringify(d); mark(); all(); }); };

  /* ---------- pita alat ---------- */
  const B = (i, l, r, o = {}) => ({ i, l, r, big: true, ...o }), Mn = (i, l, m, o = {}) => ({ i, l, m, big: true, ...o }), tl = (t, i, l, o) => B(i, l, () => setTool(tool === t ? 'sel' : t), { on: () => tool === t, ...o });
  const upd = (o) => { const e = E(); Object.assign(st, o); if (e?.t === 'text') { const b0 = baseline(e); Object.assign(e, o); if (e.cover) e.y += b0 - baseline(e); commit(); over(pageWith()); } paint(); };
  const fp = picker(() => (E()?.t === 'text' ? E().font : st.font), (f) => upd({ font: f }), 138), SZ = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72], fs = h('select', { 'aria-label': 'Ukuran huruf', onchange: () => upd({ fs: +fs.value }) }, SZ.map((x) => h('option', { value: x }, x)));
  const cv = () => { const e = E(); return e?.t === 'text' ? e : st }, color = () => pickColor(COLORS, (x) => { const e = E(); if (e && e.t !== 'text' && 'color' in e) { e.color = x; if (e.t !== 'mark' && e.t !== 'white') st.ink = x; commit(); over(pageWith()); } else if (e?.t === 'text' || ['sel', 'edit', 'text', 'check', 'cross'].includes(tool)) upd({ color: x }); else if (['hl', 'mark'].includes(tool)) st.hl = x; else st.ink = x; });
  const sizeM = () => [1, 2, 3, 5, 8].map((v) => ({ label: `Tebal ${v}`, icon: 'minus', on: st.lw === v, run: () => { st.lw = v; const e = E(); if (e?.lw) { e.lw = v; commit(); over(pageWith()); } } }));
  const A = {
    undo: { i: 'undo-2', l: 'Urungkan', key: 'Ctrl+Z', r: () => step(undo, redo), off: () => !undo.length }, redo: { i: 'redo-2', l: 'Ulangi', key: 'Ctrl+Y', r: () => step(redo, undo), off: () => !redo.length }, save: B('save', 'Simpan', save, { key: 'Ctrl+S' }),
    sel: tl('sel', 'mouse-pointer-2', 'Pilih'), edit: tl('edit', 'text-cursor-input', 'Sunting teks'), text: tl('text', 'type', 'Tambah teks'), hl: tl('hl', 'highlighter', 'Sorot teks'), ul: tl('ul', 'underline', 'Garis bawah'), st: tl('st', 'strikethrough', 'Coret teks'), pen: tl('pen', 'pen', 'Pena'), mark: tl('mark', 'paintbrush-vertical', 'Stabilo bebas'), erase: tl('erase', 'eraser', 'Penghapus'), white: tl('white', 'square-dashed', 'Tutup putih'), redact: B('scan', 'Sensor permanen', async () => { setTool('redact'); toast('Seret di bagian yang disensor. Saat disimpan, halaman itu menjadi gambar sehingga teks aslinya benar-benar hilang.', { long: true }); }, { on: () => tool === 'redact' }), note: tl('note', 'message-square-text', 'Catatan'),
    shape: Mn('shapes', 'Bentuk', () => [['rect', 'square', 'Kotak'], ['oval', 'circle', 'Lingkaran'], ['line', 'minus', 'Garis'], ['arrow', 'move-up-right', 'Panah']].map(([t, i, l]) => ({ label: l, icon: i, run: () => setTool(t) })).concat('-', { label: 'Isi warna', icon: 'paint-bucket', run: () => pickColor(COLORS, (x) => { st.fill = x; const e = E(); if (e?.t === 'shape') { e.fill = x; commit(); over(pageWith()); } }, 'Tanpa isi') }), { on: () => ['rect', 'oval', 'line', 'arrow'].includes(tool) }), lw: { i: 'minus', l: 'Tebal garis', txt: true, m: sizeM }, col: { i: 'palette', l: 'Warna', txt: true, r: color }, del: { i: 'trash-2', l: 'Hapus objek', txt: true, s: 'Hapus', r: del, off: () => !E() },
    img: B('image-plus', 'Gambar', addImg), sign: B('signature', 'Tanda tangan', sign), stamp: Mn('stamp', 'Stempel', () => [['DISETUJUI', '#1c8a57'], ['LUNAS', '#1c8a57'], ['DITERIMA', '#1d4ed8'], ['DRAF', '#8a7a2e'], ['RAHASIA', '#b3261e'], ['SALINAN', '#5f6b69'], ['DITOLAK', '#b3261e']].map(([t, c]) => ({ label: t, icon: 'stamp', run: stamp(t, c) })).concat('-', { label: 'Teks lain', icon: 'type', run: async () => { const v = await promptBox('Teks stempel', '', 'Buat'); if (v) stamp(v.slice(0, 24), '#b3261e')(); } })), chk: tl('check', 'check', 'Centang'), crs: tl('cross', 'x', 'Silang'), form: B('list-checks', 'Isi formulir', form),
    wm: B('droplets', 'Tanda air', watermark), num: B('hash', 'Nomor halaman', numbers), rr: B('rotate-cw', 'Putar kanan', rotate(90)), rl: B('rotate-ccw', 'Putar kiri', rotate(-90)), ra: B('rotate-cw', 'Putar semua', rotAll), up: B('arrow-up', 'Naikkan', move(-1), { off: () => !cur }), dn: B('chevron-down', 'Turunkan', move(1), { off: () => cur >= d.pages.length - 1 }), blank: B('file-plus', 'Halaman kosong', blank), merge: B('merge', 'Gabung PDF', merge), imgp: B('file-image', 'Halaman gambar', async () => { const f = await pickFiles('image/*', true); if (f.length) await insert(await imagesPdf(f)); }), ext: B('split', 'Ambil halaman', extract), rem: B('trash-2', 'Hapus halaman', remove, { off: () => d.pages.length < 2 }),
    find: B('search', 'Cari', find, { key: 'Ctrl+F' }), zin: B('zoom-in', 'Perbesar', () => zoom(k * 1.2)), zout: B('zoom-out', 'Perkecil', () => zoom(k / 1.2)), zw: B('maximize-2', 'Selebar layar', () => { fit = true; build(); }), z1: B('circle', '100%', () => zoom(1)), thumbs: B('panel-left', 'Daftar halaman', () => { thumbs.hidden = !thumbs.hidden; build(); paint(); }, { on: () => !thumbs.hidden }), full: B('expand', 'Layar penuh', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())),
    saveas: B('copy-plus', 'Simpan salinan', saveAs), dl: B('download', 'Unduh', dl), print: B('printer', 'Cetak', print, { key: 'Ctrl+P' }), png: B('file-image', 'Halaman jadi PNG', png), doc: B('file-text', 'Jadikan dokumen', toDoc), hist: B('history', 'Riwayat versi', versions), send: B('share-2', 'Kirim', async () => { await save(); await (await import('./transfer.js')).sendDialog([node]); }), nu: B('file-plus-2', 'PDF lain', start),
  };
  const tx = { n: 'Huruf', c: [[[{ el: fp }, { el: fs }], [{ i: 'bold', l: 'Tebal', r: () => upd({ bold: !cv().bold }), on: () => cv().bold }, { i: 'italic', l: 'Miring', r: () => upd({ italic: !cv().italic }), on: () => cv().italic }, { i: 'align-left', l: 'Rata kiri', r: () => upd({ al: 'left' }) }, { i: 'align-center', l: 'Rata tengah', r: () => upd({ al: 'center' }) }, { i: 'align-right', l: 'Rata kanan', r: () => upd({ al: 'right' }) }]]] };
  const I = (l) => l.map((x) => (x === 0 ? '-' : { label: x.l, icon: x.i, key: x.key, off: x.off?.(), on: x.on?.(), run: x.m ? () => menu(x.m(), { x: innerWidth / 2 - 120, y: 140 }) : x.r }));
  const fileL = [A.nu, A.save, A.saveas, A.dl, A.print, A.doc, A.png, A.hist, A.send];
  const rib = ribbon(win, { quick: [A.undo, A.redo, { ...A.save, big: false }], menus: [['Berkas', () => I(fileL)], ['Edit', () => I([A.undo, A.redo, 0, A.edit, A.find, A.del])], ['Tampilan', () => I([A.thumbs, 0, A.zin, A.zout, A.zw, A.z1, A.full])], ['Sisipkan', () => I([A.text, A.img, A.sign, A.stamp, A.shape, A.note, 0, A.wm, A.num])], ['Halaman', pageMenu], ['Bantuan', () => [{ label: 'Pintasan papan tik', icon: 'keyboard', run: () => shortcuts([['Ctrl+S', 'Simpan'], ['Ctrl+F', 'Cari'], ['Ctrl+Z', 'Urungkan'], ['Klik dua kali', 'Ubah teks'], ['Del', 'Hapus objek'], ['Panah', 'Geser objek'], ['Esc', 'Kembali ke Pilih']]) }]]],
    tabs: [{ n: 'Berkas', g: [{ n: 'Berkas', c: fileL }] }, { n: 'Beranda', g: [{ n: 'Alat', c: [A.sel, A.edit, A.text] }, tx, { n: 'Tandai', c: [A.hl, A.pen, A.erase] }, { n: 'Isi', c: [A.sign, A.chk, A.form] }, { n: 'Objek', c: [[[A.col, A.lw], [A.del]]] }, { n: 'Simpan', c: [A.save] }] },
      { n: 'Sisipkan', g: [{ n: 'Objek', c: [A.text, A.img, A.shape, A.sign, A.stamp] }, { n: 'Isian', c: [A.chk, A.crs, A.form] }, { n: 'Semua halaman', c: [A.wm, A.num] }] }, { n: 'Komentar', g: [{ n: 'Teks', c: [A.hl, A.ul, A.st] }, { n: 'Gambar tangan', c: [A.pen, A.mark, A.erase, [[A.col], [A.lw]]] }, { n: 'Catatan', c: [A.note] }] }, { n: 'Halaman', g: [{ n: 'Putar', c: [A.rr, A.rl, A.ra] }, { n: 'Urutan', c: [A.up, A.dn] }, { n: 'Tambah', c: [A.blank, A.imgp, A.merge] }, { n: 'Kurangi', c: [A.ext, A.rem] }] }, { n: 'Lindungi', g: [{ n: 'Sembunyikan isi', c: [A.redact, A.white] }] }, { n: 'Tampilan', g: [{ n: 'Tampilan', c: [A.thumbs, A.full] }, { n: 'Zoom', c: [A.zout, A.z1, A.zin, A.zw] }, { n: 'Cari', c: [A.find] }] }] });
  win.el.style.setProperty('--c', '#b3352f'); rib.show('Beranda');
  function paint() { rib.paint(); fp.paint(); const v = +(+cv().fs).toFixed(1); if (![...fs.options].some((o) => +o.value === v)) fs.add(new Option(v, v)); fs.value = v; }
  foot.append(pn, h('span.sp'), btn('zoom-out', 'Perkecil', () => zoom(k / 1.2)), zl, btn('zoom-in', 'Perbesar', () => zoom(k * 1.2)));
  win.extra.append(stat, btn('download', 'Unduh', guard(dl)));
  win.body.append(h('div.sl', null, rib.el, main, foot));
  if (isPhone()) thumbs.hidden = true;
  mark(); all();
  let W = pages.clientWidth, rt; const ro = new ResizeObserver(() => { if (Math.abs(pages.clientWidth - W) < 6 || !pages.clientWidth) return; W = pages.clientWidth; clearTimeout(rt); rt = setTimeout(() => { if (!editing) build(); }, 150); }); ro.observe(pages);
  const warn = (e) => { if (dirty()) e.preventDefault(); }; addEventListener('beforeunload', warn);
  win.onclose = async () => {
    editing?.(); if (dirty()) { const v = await dialog({ title: 'Simpan perubahan di PDF ini?', body: h('p', null, 'Suntingan belum ditulis ke file.'), buttons: [{ label: 'Jangan simpan', value: 'x', danger: true }, { label: 'Simpan', value: 's', primary: true }] }); if (!v) return false; if (v === 's') { try { await save(); } catch (e) { toast(e.message, { error: true }); return false; } if (dirty()) return false; } }
    removeEventListener('beforeunload', warn); ro.disconnect(); io.disconnect(); src.forEach((s) => s.doc.loadingTask.destroy()); return true;
  };
  if (src[0].enc) toast('PDF ini berkata sandi. Bila disimpan, halamannya menjadi gambar tanpa kata sandi.', { long: true });
  attach(win, { rules: 'Jawab hanya berdasarkan isi PDF dan sebutkan nomor halamannya. Bila tidak ada di PDF, katakan tidak ada.', hint: 'Tanyakan isi PDF ini…',
    source: async () => { const t = await allText(); if (t.replace(/\[halaman \d+\]|\s/g, '').length < 20) throw new Error('PDF ini berisi gambar hasil pindai, jadi teksnya tidak bisa dibaca AI.'); return { title: 'Isi PDF', text: t }; },
    actions: [['Ringkas PDF ini', 'Ringkas isi PDF ini menjadi poin-poin penting dengan nomor halaman.'], ['Ambil data penting', 'Ambil tanggal, nama, nomor, dan angka penting dari PDF ini dalam bentuk tabel.'], ['Tindak lanjut', 'Apa saja yang perlu ditindaklanjuti dari PDF ini?'], ['Terjemahkan', 'Terjemahkan isi PDF ini ke bahasa Indonesia. Bila sudah berbahasa Indonesia, terjemahkan ke bahasa Inggris.']],
    apply: (t) => [{ label: 'Jadikan dokumen', icon: 'file-text', run: async () => { const [{ fromHtml }, { toHtml }, { openNode }] = await Promise.all([import('./doc.js'), import('./ai-format.js'), import('./apps.js')]); await openNode(await createFile(node.parent, `Hasil AI ${splitExt(node.name)[0]}.mdoc`, JSON.stringify(fromHtml(toHtml(t))))); } }] });
}
