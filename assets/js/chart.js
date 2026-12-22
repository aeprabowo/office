// Bagan sederhana dari rentang spreadsheet, digambar sebagai SVG lalu dijadikan gambar PNG.
import { h, dialog, field, download, toast } from './core.js';

const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const INK = '#191919', MUT = '#666666', GRID = '#e4e4e4', W = 760, H = 420, F = 'Arial,sans-serif';
export const TYPES = [['col', 'Kolom'], ['bar', 'Batang'], ['line', 'Garis'], ['part', 'Bagian dari keseluruhan']];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (v, big) => (big && Math.abs(v) >= 1e4 ? v.toLocaleString('id-ID', { notation: 'compact', maximumFractionDigits: 1 }) : v.toLocaleString('id-ID', { maximumFractionDigits: 2 }));
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${F}" font-size="${o.z || 12}" fill="${o.f || MUT}" text-anchor="${o.a || 'start'}"${o.b ? ' font-weight="700"' : ''}>${esc(s)}</text>`;

/** Baca rentang: baris pertama judul seri bila berisi teks, kolom pertama label bila berisi teks. */
export function readData(vals) {
  const rows = vals.filter((r) => r.some((v) => v !== '' && v != null)), num = (v) => typeof v === 'number', filled = (v) => v !== '' && v != null;
  if (!rows.length) throw new Error('Pilih dulu sel yang berisi data, termasuk judul kolomnya.');
  const head = rows.length > 1 && !rows[0].slice(1).some(num) && (rows[0].length > 1 || !num(rows[0][0])), body = head ? rows.slice(1) : rows;
  const lab = rows[0].length > 1 && !body.every((r) => num(r[0])) || (head && rows[0].length > 1 && !filled(rows[0][0]));
  const cols = rows[0].map((_, i) => i).slice(lab ? 1 : 0).filter((i) => body.some((r) => num(r[i])));
  if (!cols.length) throw new Error('Tidak ada angka di sel yang dipilih.');
  return { labels: body.map((r, i) => (lab ? String(r[0] ?? '') : String(i + 1))), series: cols.map((c, i) => ({ name: head && filled(rows[0][c]) ? String(rows[0][c]) : 'Seri ' + (i + 1), v: body.map((r) => (num(r[c]) ? r[c] : null)) })) };
}
function scale(min, max) {
  min = Math.min(0, min); max = Math.max(0, max); if (min === max) max = 1;
  const raw = (max - min) / 5, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw) * p, lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, t = [];
  for (let v = lo; v <= hi + step / 2; v += step) t.push(+v.toPrecision(12));
  return { lo, hi, t };
}
/** Kolom atau batang: ujung data membulat, pangkal rata di garis nol. */
function bar(x, y, w, hh, dir, c) {
  const r = Math.min(4, w / 2, hh / 2);
  if (w <= 0 || hh <= 0) return '';
  const d = { up: `M${x},${y + hh}V${y + r}q0,${-r} ${r},${-r}H${x + w - r}q${r},0 ${r},${r}V${y + hh}Z`, down: `M${x},${y}V${y + hh - r}q0,${r} ${r},${r}H${x + w - r}q${r},0 ${r},${-r}V${y}Z`, right: `M${x},${y}H${x + w - r}q${r},0 ${r},${r}V${y + hh - r}q0,${r} ${-r},${r}H${x}Z`, left: `M${x + w},${y}H${x + r}q${-r},0 ${-r},${r}V${y + hh - r}q0,${r} ${r},${r}H${x + w}Z` }[dir];
  return `<path d="${d}" fill="${c}"/>`;
}
export function chartSvg(d, type, title) {
  const S = d.series.slice(0, 8), L = d.labels, n = L.length, out = [];
  let top = 20;
  if (title) { out.push(text(24, 32, cut(title, 70), { z: 17, f: INK, b: 1 })); top = 50; }
  const legend = (names) => { let x = 24; for (const [i, s] of names.entries()) { const w = 26 + s.length * 6.6 + 14; if (x + w > W - 20 && x > 24) { x = 24; top += 20; } out.push(`<rect x="${x}" y="${top}" width="11" height="11" rx="3" fill="${HUES[i]}"/>`, text(x + 17, top + 10, s)); x += w; } top += 26; };
  if (type === 'part') {
    let a = L.map((l, i) => [l, S[0].v[i] || 0]).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]);
    if (!a.length) throw new Error('Bagan ini butuh angka lebih dari nol.');
    if (a.length > 6) a = [...a.slice(0, 5), ['Lainnya', a.slice(5).reduce((t, x) => t + x[1], 0)]];
    const sum = a.reduce((t, x) => t + x[1], 0), full = W - 48 - 2 * (a.length - 1), hh = 28; let x = 24; top += 14;
    a.forEach(([, v], i) => { const w = full * v / sum, p = Math.round(v / sum * 100) + '%'; out.push(`<rect x="${x}" y="${top}" width="${w}" height="${hh}" rx="${Math.min(4, w / 2)}" fill="${HUES[i]}"/>`); if (w > 44) out.push(text(x + 8, top + 19, p, { z: 13, b: 1, f: [1, 2, 3, 4].includes(i) ? INK : '#fff' })); x += w + 2; });
    top += hh + 30;
    a.forEach(([l, v], i) => { const y = top + i * 30; out.push(`<rect x="24" y="${y - 10}" width="12" height="12" rx="3" fill="${HUES[i]}"/>`, text(46, y, cut(l, 48), { z: 14, f: INK }), text(W - 110, y, fmt(v), { z: 14, a: 'end', f: INK }), text(W - 24, y, (v / sum * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%', { z: 14, a: 'end' })); });
    return wrap(out, Math.max(200, top + a.length * 30));
  }
  if (S.length > 1) legend(S.map((s) => cut(s.name, 24)));
  const all = S.flatMap((s) => s.v).filter((v) => v != null), { lo, hi, t } = scale(Math.min(...all), Math.max(...all));
  if (type === 'bar') {
    const lw = Math.min(200, 14 + Math.max(...L.map((l) => cut(l, 26).length)) * 6.6), x0 = 24 + lw, x1 = W - 70, slot = Math.max(S.length * 14 + 10, Math.min(42, (H - top - 40) / n)), px = (v) => x0 + (v - lo) / (hi - lo) * (x1 - x0), hh = top + slot * n;
    t.forEach((v) => out.push(`<line x1="${px(v)}" x2="${px(v)}" y1="${top}" y2="${hh}" stroke="${GRID}"/>`, text(px(v), hh + 18, fmt(v, 1), { a: 'middle' })));
    const bw = Math.min(24, (slot - 10) / S.length - 2);
    L.forEach((l, i) => { const y = top + slot * i + (slot - (bw + 2) * S.length + 2) / 2; out.push(text(x0 - 9, top + slot * (i + 0.5) + 4, cut(l, 26), { a: 'end', f: INK })); S.forEach((s, k) => { const v = s.v[i]; if (v == null) return; out.push(bar(Math.min(px(0), px(v)), y + k * (bw + 2), Math.abs(px(v) - px(0)), bw, v < 0 ? 'left' : 'right', HUES[k])); if (S.length === 1) out.push(text(px(Math.max(v, 0)) + 6, y + bw / 2 + 4, fmt(v, 1), { f: INK })); }); });
    out.push(`<line x1="${px(0)}" x2="${px(0)}" y1="${top}" y2="${hh}" stroke="#a5a5a5"/>`);
    return wrap(out, hh + 34);
  }
  const x0 = 24 + Math.max(...t.map((v) => fmt(v, 1).length)) * 7 + 8, x1 = W - 24, y1 = H - 44, y0 = top + 14, py = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0), slot = (x1 - x0) / n, mid = (i) => x0 + slot * (i + 0.5);
  t.forEach((v) => out.push(`<line x1="${x0}" x2="${x1}" y1="${py(v)}" y2="${py(v)}" stroke="${v ? GRID : '#a5a5a5'}"/>`, text(x0 - 8, py(v) + 4, fmt(v, 1), { a: 'end' })));
  const room = Math.max(3, Math.floor(slot / 6.6)), every = Math.ceil(Math.min(14, Math.max(...L.map((l) => l.length))) * 6.6 / slot) || 1;
  L.forEach((l, i) => { if (i % every === 0) out.push(text(mid(i), y1 + 20, cut(l, Math.max(room, every > 1 ? 14 : room)), { a: 'middle' })); });
  if (type === 'col') {
    const bw = Math.max(2, Math.min(24, (slot * 0.8) / S.length - 2)), few = S.length === 1 && n <= 14;
    for (let i = 0; i < n; i++) S.forEach((s, k) => { const v = s.v[i]; if (v == null) return; const x = mid(i) - ((bw + 2) * S.length - 2) / 2 + k * (bw + 2); out.push(bar(x, Math.min(py(0), py(v)), bw, Math.abs(py(v) - py(0)), v < 0 ? 'down' : 'up', HUES[k])); if (few) out.push(text(x + bw / 2, v < 0 ? py(v) + 14 : py(v) - 6, fmt(v, 1), { a: 'middle', f: INK })); });
  } else S.forEach((s, k) => {
    let p = '', on = false; s.v.forEach((v, i) => { if (v == null) { on = false; return; } p += `${on ? 'L' : 'M'}${mid(i)},${py(v)}`; on = true; });
    out.push(`<path d="${p}" fill="none" stroke="${HUES[k]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
    const e = s.v.findLastIndex((v) => v != null); if (e >= 0) out.push(`<circle cx="${mid(e)}" cy="${py(s.v[e])}" r="4.5" fill="${HUES[k]}" stroke="#fff" stroke-width="2"/>`, S.length === 1 ? text(mid(e), py(s.v[e]) - 11, fmt(s.v[e], 1), { a: 'middle', f: INK }) : '');
  });
  return wrap(out, H);
}
const wrap = (out, hh) => ({ w: W, h: Math.round(hh), svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Math.round(hh)}" width="${W}" height="${Math.round(hh)}"><rect width="100%" height="100%" fill="#fff"/>${out.join('')}</svg>` });
async function png(c) {
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c.svg); await im.decode();
  const k = h('canvas', { width: c.w * 2, height: c.h * 2 }); k.getContext('2d').drawImage(im, 0, 0, k.width, k.height);
  return k.toDataURL('image/png');
}
/** Dialog membuat bagan. insert(src, w, h) dipanggil saat disisipkan. */
export async function chartDialog(vals, type, insert) {
  const d = readData(vals), t = h('input.f', { value: d.series.length === 1 ? d.series[0].name : '', placeholder: 'Judul bagan' }), kind = h('select.f', null, TYPES.map(([k, l]) => h('option', { value: k, selected: k === type }, l))), box = h('div.chartbox');
  let c;
  const draw = () => { try { c = chartSvg(d, kind.value, t.value.trim()); box.replaceChildren(h('img', { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c.svg), alt: 'Pratinjau bagan' })); } catch (e) { c = null; box.replaceChildren(h('p.derr', null, e.message)); } };
  t.oninput = draw; kind.onchange = draw; draw();
  const need = () => { if (!c) throw new Error('Pilih data lain dulu.'); return png(c); };
  await dialog({ title: 'Buat bagan', wide: true, body: h('div', null, h('div.two', null, field('Jenis', kind), field('Judul', t)), box, h('p.mut', null, (d.series.length > 8 ? 'Hanya 8 seri pertama yang digambar. ' : '') + 'Bagan disisipkan sebagai gambar. Bila angkanya berubah, buat ulang bagannya.')),
    buttons: [{ label: 'Unduh PNG', run: async () => { download(await (await fetch(await need())).blob(), 'bagan.png'); return false; } }, { label: 'Sisipkan', primary: true, run: async () => { await insert(await need(), c.w, c.h); toast('Bagan disisipkan'); } }] });
}
