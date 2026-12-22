// Menulis hasil suntingan ke file PDF. Koordinat objek memakai titik (pt) dengan asal di kiri atas halaman.
import { h } from './core.js';
import { bytes, clean } from './fonts.js';

let lib;
export const pdfLib = async () => (lib ||= await import('../vendor/pdflib.js'));
export const rgbOf = (c) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(c || '') || [0, '00', '00', '00']; return [1, 2, 3].map((i) => parseInt(m[i], 16) / 255); };
export const LH = 1.25;
export const fontCss = (e) => `${e.italic ? 'italic ' : ''}${e.bold ? 700 : 400} ${e.fs}px "${clean(e.font)}",Arial,sans-serif`;
let mc;
/** Jarak dari atas kotak baris ke garis dasar huruf. */
export function baseline(e) { mc ||= document.createElement('canvas').getContext('2d'); mc.font = fontCss(e); const m = mc.measureText('Hg'), a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent; return (e.fs * LH - a - d) / 2 + a; }
export const textStyle = (e) => `font:${fontCss(e)};line-height:${LH};color:${e.color};text-align:${e.al || 'left'};white-space:pre-wrap;overflow-wrap:break-word;${e.w ? `width:${e.w}px` : 'width:max-content'}`;
/** Pecah teks sesuai baris yang terlihat di layar. Hasil: {w, h, lines: [{t, x, y}]}. */
export function layout(e) {
  const box = h('div', { style: `position:fixed;left:-9999px;top:0;${textStyle(e)}` }, e.text || ' '); document.body.append(box);
  const n = box.firstChild, r = document.createRange(), o = box.getBoundingClientRect(), lines = []; let cur = null;
  for (let i = 0; i < n.length;) {
    const ch = String.fromCodePoint(n.data.codePointAt(i)); if (ch === '\n') { cur = null; i++; lines.push(null); continue; }
    r.setStart(n, i); r.setEnd(n, i + ch.length); const q = r.getClientRects()[0]; i += ch.length; if (!q) continue;
    if (!cur || q.top - cur.top > e.fs * 0.5) { cur = { t: '', x: q.left - o.left, top: q.top }; lines.push(cur); }
    cur.t += ch;
  }
  const out = { w: o.width, h: o.height, lines: lines.filter(Boolean).map((l) => ({ t: l.t.trimEnd(), x: l.x, y: Math.round((l.top - o.top) / (e.fs * LH)) * e.fs * LH })) };
  box.remove(); return out;
}
/** Jalur SVG untuk bentuk dan coretan, dalam koordinat halaman. */
export function pathOf(e) {
  const { x, y, w, h: hh } = e;
  if (e.t === 'ink') return e.p.map((l) => 'M' + l.map((q) => q.map((v) => +v.toFixed(2)).join(' ')).join('L') + (l.length < 2 ? `L${l[0][0] + 0.1} ${l[0][1]}` : '')).join('');
  if (e.s === 'oval') return `M${x} ${y + hh / 2}A${w / 2} ${hh / 2} 0 1 1 ${x + w} ${y + hh / 2}A${w / 2} ${hh / 2} 0 1 1 ${x} ${y + hh / 2}Z`;
  if (e.s === 'line' || e.s === 'arrow') {
    const a = [e.fx ? x + w : x, e.fy ? y + hh : y], b = [e.fx ? x : x + w, e.fy ? y : y + hh]; let d = `M${a.join(' ')}L${b.join(' ')}`;
    if (e.s === 'arrow') { const t = Math.atan2(b[1] - a[1], b[0] - a[0]), n = 6 + e.lw * 3; d += [2.65, -2.65].map((k) => `M${b.join(' ')}L${(b[0] + Math.cos(t + k) * n).toFixed(2)} ${(b[1] + Math.sin(t + k) * n).toFixed(2)}`).join(''); }
    return d;
  }
  if (e.s === 'check') return `M${x} ${y + hh * 0.55}L${x + w * 0.38} ${y + hh * 0.95}L${x + w} ${y}`;
  if (e.s === 'cross') return `M${x} ${y}L${x + w} ${y + hh}M${x + w} ${y}L${x} ${y + hh}`;
  return `M${x} ${y}H${x + w}V${y + hh}H${x}Z`;
}
export const numText = (n, i, total) => ({ n: `${i}`, nt: `${i} / ${total}`, hal: `Halaman ${i} dari ${total}` }[n.f] || `${i}`);

/** Bangun PDF. src: [{bytes, doc, enc}], assets: {kunci: dataURL}. Hasil: {data, notes}. */
export async function bake(d, src, assets, onstep) {
  const L = await pdfLib(), P = L.PDFDocument, notes = new Set(), raster = (p) => p.src != null && (src[p.src].enc || p.items.some((e) => e.t === 'redact'));
  const base0 = src[0], used = new Set(d.pages.filter((p) => p.src === 0).map((p) => p.n)), keep = base0 && !base0.enc && used.size === base0.doc.numPages && !d.pages.some(raster);
  // Bila ada halaman yang dihapus atau disensor, dokumen disusun dari kosong supaya isi lamanya tidak tertinggal di file
  const out = keep ? await P.load(base0.bytes, { updateMetadata: false }) : await P.create(), orig = keep ? out.getPages() : [], loaded = new Map();
  out.registerFontkit(L.fontkit);
  if (keep) for (let i = orig.length; i--;) out.removePage(i);
  const from = async (k) => { if (!loaded.has(k)) { const x = await P.load(src[k].bytes, { updateMetadata: false }); try { const f = x.getForm(); if (f.getFields().length) { f.flatten(); notes.add('Isian formulir dijadikan teks biasa.'); } } catch { /* tanpa formulir */ } loaded.set(k, x); } return loaded.get(k); };
  const seen = new Set(), fonts = new Map(), pics = new Map();
  const font = async (e) => {
    const key = [clean(e.font), !!e.bold, !!e.italic].join('|'); if (fonts.has(key)) return fonts.get(key);
    let f = null; const b = await bytes(e.font, e.bold ? 700 : 400, !!e.italic);
    if (b) for (const subset of [true, false]) try { f = await out.embedFont(b.slice(0), { subset }); f.widthOfTextAtSize('Aa', 10); break; } catch { f = null; }
    if (!f) { const s = /times|georgia|garamond|cambria|roman|serif|antiqua|schoolbook|baskerville/i.test(e.font) && !/sans/i.test(e.font) ? 'TimesRoman' : /courier|consolas|mono/i.test(e.font) ? 'Courier' : 'Helvetica'; const v = (e.bold ? 'Bold' : '') + (e.italic ? (s === 'TimesRoman' ? 'Italic' : 'Oblique') : ''); f = await out.embedFont(L.StandardFonts[s === 'TimesRoman' && v ? 'TimesRoman' + v : s + v]); f.std = true; if (!/^(arial|helvetica|times new roman|courier new)$/i.test(clean(e.font))) notes.add(`Font ${clean(e.font)} tidak bisa ditanam, jadi diganti ${s === 'TimesRoman' ? 'Times' : s}.`); }
    fonts.set(key, f); return f;
  };
  const safe = (f, t) => { try { f.encodeText(t); return t; } catch { return [...t].map((c) => { try { f.encodeText(c); return c; } catch { notes.add('Sebagian huruf tidak ada di font dan diganti tanda tanya.'); return '?'; } }).join(''); } };
  const pic = async (k) => { if (!pics.has(k)) { const s = assets[k], b = await (await fetch(s)).arrayBuffer(); pics.set(k, /^data:image\/jpe?g/.test(s) ? await out.embedJpg(b) : await out.embedPng(b)); } return pics.get(k); };
  const total = d.pages.length;
  for (let i = 0; i < total; i++) {
    const p = d.pages[i]; onstep?.(i + 1, total); let pg, m = null;
    if (p.src == null) pg = out.addPage([p.w, p.h]);
    else {
      const pj = await src[p.src].doc.getPage(p.n), vp = pj.getViewport({ scale: 1 });
      if (raster(p)) { // sensor: halaman dijadikan gambar sehingga teks aslinya benar-benar hilang
        const k = 200 / 72, v2 = pj.getViewport({ scale: k }), c = h('canvas', { width: v2.width, height: v2.height }), x = c.getContext('2d'); await pj.render({ canvas: c, canvasContext: x, viewport: v2 }).promise;
        x.fillStyle = '#000'; for (const e of p.items) if (e.t === 'redact') x.fillRect(e.x * k, e.y * k, e.w * k, e.h * k);
        pg = out.addPage([vp.width, vp.height]); pg.drawImage(await out.embedJpg(await (await fetch(c.toDataURL('image/jpeg', 0.88))).arrayBuffer()), { x: 0, y: 0, width: vp.width, height: vp.height });
      } else {
        const id = p.src + ':' + p.n;
        if (keep && p.src === 0 && !seen.has(id)) pg = out.addPage(orig[p.n - 1]); else { const [q] = keep && p.src === 0 ? await out.copyPages(await from(0), [p.n - 1]) : await out.copyPages(await from(p.src), [p.n - 1]); pg = out.addPage(q); }
        seen.add(id); const o = vp.convertToPdfPoint(0, p.h), u = vp.convertToPdfPoint(1, p.h), v = vp.convertToPdfPoint(0, p.h - 1); m = [u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]];
      }
    }
    const H = p.h, items = p.items.filter((e) => e.t !== 'redact');
    pg.pushOperators(L.pushGraphicsState(), ...(m ? [L.concatTransformationMatrix(...m)] : []));
    const col = (c) => L.rgb(...rgbOf(c));
    for (const e of items) {
      if (e.t === 'text') {
        if (e.cover) pg.drawRectangle({ x: e.cover.x, y: H - e.cover.y - e.cover.h, width: e.cover.w, height: e.cover.h, color: col(e.cover.c) });
        const f = await font(e), l = layout(e), b = baseline(e); if (e.bg) pg.drawRectangle({ x: e.x - 2, y: H - e.y - l.h, width: l.w + 4, height: l.h, color: col(e.bg) });
        for (const q of l.lines) if (q.t.trim()) pg.drawText(safe(f, q.t), { x: e.x + q.x, y: H - e.y - q.y - b, size: e.fs, font: f, color: col(e.color) });
      } else if (e.t === 'image') pg.drawImage(await pic(e.k), { x: e.x, y: H - e.y - e.h, width: e.w, height: e.h, opacity: e.op ?? 1 });
      else if (e.t === 'mark') for (const r of e.r) { if (e.s === 'hl') pg.drawRectangle({ x: r[0], y: H - r[1] - r[3], width: r[2], height: r[3], color: col(e.color), blendMode: L.BlendMode.Multiply }); else { const y = H - r[1] - r[3] * (e.s === 'ul' ? 0.96 : 0.56); pg.drawLine({ start: { x: r[0], y }, end: { x: r[0] + r[2], y }, thickness: Math.max(0.8, r[3] * 0.07), color: col(e.color) }); } }
      else if (e.t === 'white') pg.drawRectangle({ x: e.x, y: H - e.y - e.h, width: e.w, height: e.h, color: col(e.color) });
      else if (e.t === 'ink' || e.t === 'shape') pg.drawSvgPath(pathOf(e), { x: 0, y: H, ...(e.lw ? { borderColor: col(e.color), borderWidth: e.lw, borderOpacity: e.op ?? 1, borderLineCap: L.LineCapStyle.Round } : {}), ...(e.fill ? { color: col(e.fill), opacity: e.op ?? 1 } : {}), ...(e.t === 'ink' && e.op < 1 ? { blendMode: L.BlendMode.Multiply } : {}) });
    }
    if (d.wm?.text) { const e = { font: 'Arial', bold: true, fs: d.wm.fs, color: d.wm.color }, f = await font(e), t = safe(f, d.wm.text), w = f.widthOfTextAtSize(t, e.fs), a = Math.atan2(H, p.w) * 180 / Math.PI, r = a * Math.PI / 180; pg.drawText(t, { x: p.w / 2 - Math.cos(r) * w / 2 + Math.sin(r) * e.fs * 0.35, y: H / 2 - Math.sin(r) * w / 2 - Math.cos(r) * e.fs * 0.35, size: e.fs, font: f, color: col(e.color), opacity: 0.18, rotate: L.degrees(a) }); }
    if (d.num && i >= (d.num.skip || 0)) { const f = await font({ font: 'Arial' }), t = numText(d.num, i + 1 - (d.num.skip || 0), total - (d.num.skip || 0)), w = f.widthOfTextAtSize(t, 10), [v, a] = d.num.pos.split('-'); pg.drawText(t, { x: a === 'l' ? 36 : a === 'r' ? p.w - 36 - w : (p.w - w) / 2, y: v === 't' ? H - 30 : 22, size: 10, font: f, color: L.rgb(0.2, 0.2, 0.2) }); }
    pg.pushOperators(L.popGraphicsState());
    if (p.rot) pg.setRotation(L.degrees((pg.getRotation().angle + p.rot) % 360));
    for (const e of p.items) if (e.t === 'note') {
      const at = (x, y) => (m ? [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] : [x, y]), a = at(e.x, H - e.y - 20), b = at(e.x + 20, H - e.y);
      const ref = out.context.register(out.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], Contents: L.PDFHexString.fromText(e.text), T: L.PDFHexString.fromText('ekoffice'), Name: 'Comment', C: [0.9, 0.71, 0.24], F: 4 })), an = pg.node.lookupMaybe(L.PDFName.of('Annots'), L.PDFArray);
      if (an) an.push(ref); else pg.node.set(L.PDFName.of('Annots'), out.context.obj([ref]));
    }
  }
  return { data: await out.save(), notes: [...notes] };
}
/** Isian formulir PDF: [{name, kind, value, options}]. */
export async function formFields(b) {
  const L = await pdfLib(), doc = await L.PDFDocument.load(b, { updateMetadata: false }), kinds = [[L.PDFTextField, 'text'], [L.PDFCheckBox, 'check'], [L.PDFDropdown, 'list'], [L.PDFOptionList, 'list'], [L.PDFRadioGroup, 'radio']];
  return doc.getForm().getFields().map((f) => { const kind = kinds.find(([k]) => f instanceof k)?.[1]; if (!kind || f.isReadOnly()) return null; return { name: f.getName(), kind, multi: kind === 'text' && f.isMultiline(), value: kind === 'text' ? f.getText() || '' : kind === 'check' ? f.isChecked() : [].concat(f.getSelected() || [])[0] || '', options: kind === 'list' || kind === 'radio' ? f.getOptions() : null }; }).filter(Boolean);
}
export async function fillForm(b, vals) {
  const L = await pdfLib(), doc = await L.PDFDocument.load(b, { updateMetadata: false }), form = doc.getForm();
  for (const [name, v] of vals) { const f = form.getField(name); if (f instanceof L.PDFTextField) f.setText(v); else if (f instanceof L.PDFCheckBox) { if (v) f.check(); else f.uncheck(); } else if (v) f.select(v); else f.clear?.(); }
  try { return await doc.save(); } catch { doc.registerFontkit(L.fontkit); const x = await bytes('Arial'); if (!x) throw new Error('Isian memuat huruf yang tidak didukung font formulir. Pasang font Arial atau penggantinya dulu.'); form.updateFieldAppearances(await doc.embedFont(x.slice(0))); return doc.save({ updateFieldAppearances: false }); }
}
