// Konversi antara Excel (.xlsx), CSV, dan format lembar kerja aplikasi ini.
import { script, download, h, printHTML } from './core.js';

const EPOCH = 25569, DAY = 864e5;
const H = { left: 1, center: 2, right: 3 }, V = { top: 1, middle: 2, bottom: 3 };
const HB = ['', 'left', 'center', 'right'], VB = ['', 'top', 'middle', 'bottom'];
const LINE = { thin: 1, hair: 2, dotted: 3, dashed: 4, double: 7, medium: 8, thick: 13 };
const LINEB = Object.fromEntries(Object.entries(LINE).map(([a, b]) => [b, a]));
const THEME = ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47'];
function color(c) {
  if (!c) return null;
  if (c.argb) return '#' + c.argb.slice(-6);
  if (c.theme == null) return null;
  const n = parseInt(THEME[c.theme] || '000000', 16), t = c.tint || 0;
  return '#' + [16, 8, 0].map((s) => { const v = (n >> s) & 255; return Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t).toString(16).padStart(2, '0'); }).join('');
}
const argb = (c) => {
  if (!c) return undefined;
  if (c[0] === '#') return { argb: 'FF' + (c.length === 4 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1, 7)).toUpperCase() };
  const m = c.match(/\d+/g);
  return m ? { argb: 'FF' + m.slice(0, 3).map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase() } : undefined;
};
function toStyle(c) {
  const s = {}, f = c.font, a = c.alignment, b = c.border;
  if (f) { if (f.name) s.ff = f.name; if (f.size) s.fs = f.size; if (f.bold) s.bl = 1; if (f.italic) s.it = 1; if (f.underline) s.ul = { s: 1 }; if (f.strike) s.st = { s: 1 }; const k = color(f.color); if (k && k !== '#000000') s.cl = { rgb: k }; }
  if (c.fill?.type === 'pattern' && c.fill.pattern === 'solid') { const k = color(c.fill.fgColor); if (k) s.bg = { rgb: k }; }
  if (a) { if (H[a.horizontal]) s.ht = H[a.horizontal]; if (V[a.vertical]) s.vt = V[a.vertical]; if (a.wrapText) s.tb = 3; }
  if (c.numFmt && c.numFmt !== 'General') s.n = { pattern: c.numFmt };
  if (b) { const d = {}; for (const [k, n] of [['top', 't'], ['bottom', 'b'], ['left', 'l'], ['right', 'r']]) if (b[k]?.style) d[n] = { s: LINE[b[k].style] || 1, cl: { rgb: color(b[k].color) || '#000000' } }; if (Object.keys(d).length) s.bd = d; }
  return Object.keys(s).length ? s : null;
}
const serial = (d) => d.getTime() / DAY + EPOCH;
function scalar(v) {
  if (v == null) return {};
  if (v instanceof Date) return { v: serial(v), t: 2 };
  if (typeof v === 'number') return { v, t: 2 };
  if (typeof v === 'boolean') return { v: v ? 1 : 0, t: 3 };
  if (typeof v === 'object') return { v: v.richText ? v.richText.map((r) => r.text).join('') : v.text?.richText ? v.text.richText.map((r) => r.text).join('') : v.error || String(v.text ?? ''), t: 1 };
  return { v: String(v), t: 1 };
}
export function parseCsv(t) {
  t = t.replace(/^\uFEFF/, '');
  const line = t.split(/\r?\n/, 1)[0], sep = [';', '\t', ','].map((s) => [line.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
  const out = [[]]; let cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += c; i++; } else q = false; } else cur += c; } else if (c === '"' && !cur) q = true;
    else if (c === sep) { out.at(-1).push(cur); cur = ''; } else if (c === '\n') { out.at(-1).push(cur.replace(/\r$/, '')); cur = ''; out.push([]); } else cur += c;
  }
  out.at(-1).push(cur);
  if (out.at(-1).length === 1 && !out.at(-1)[0]) out.pop();
  return out;
}
const sheetBase = (id, name, extra) => ({ id, name, rowCount: 200, columnCount: 26, defaultColumnWidth: 88, defaultRowHeight: 24, cellData: {}, ...extra });
export async function toBook(buf, name) {
  if (/\.csv$/i.test(name)) {
    const rows = parseCsv(new TextDecoder().decode(buf)), cellData = {};
    // angka dengan nol di depan (NIK, telepon) tetap jadi teks
    rows.forEach((r, i) => r.forEach((v, j) => { if (v !== '') (cellData[i] ||= {})[j] = /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v) ? { v: +v, t: 2 } : { v, t: 1 }; }));
    return { id: 'buku', name: 'Buku', sheetOrder: ['s1'], sheets: { s1: sheetBase('s1', 'Lembar1', { cellData, rowCount: Math.max(200, rows.length + 50), columnCount: Math.max(26, ...rows.slice(0, 5000).map((r) => r.length + 3)) }) } };
  }
  await script('exceljs.js');
  const wb = new window.ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch { throw new Error('File Excel ini tidak bisa dibaca. Mungkin rusak atau memakai sandi.'); }
  const styles = {}, ids = new Map(), sheets = {}, order = [];
  const sid = (s) => { if (!s) return undefined; const k = JSON.stringify(s); if (!ids.has(k)) { const i = 'g' + ids.size; ids.set(k, i); styles[i] = s; } return ids.get(k); };
  wb.worksheets.forEach((ws, i) => {
    const id = 's' + (i + 1), cellData = {}, columnData = {}, rowData = {}, mergeData = [];
    ws.eachRow({ includeEmpty: true }, (row, r) => {
      if (row.height) rowData[r - 1] = { h: Math.round(row.height * 4 / 3), hd: row.hidden ? 1 : 0 };
      row.eachCell({ includeEmpty: true }, (c, k) => {
        const slave = c.isMerged && c.master !== c, f = !slave && c.formula, o = slave ? {} : scalar(f ? c.result : c.value);
        if (f) o.f = '=' + f;
        const st = sid(toStyle(c)); if (st) o.s = st;
        if (Object.keys(o).length) (cellData[r - 1] ||= {})[k - 1] = o;
      });
    });
    (ws.columns || []).forEach((c, k) => { if (c.width || c.hidden) columnData[k] = { w: Math.round((c.width || 9) * 7.5 + 5), hd: c.hidden ? 1 : 0 }; });
    for (const m of ws.model.merges || []) { const [a, b] = m.split(':').map((x) => ws.getCell(x)); mergeData.push({ startRow: a.row - 1, startColumn: a.col - 1, endRow: b.row - 1, endColumn: b.col - 1 }); }
    const vw = ws.views?.[0], fz = vw?.state === 'frozen' ? { xSplit: vw.xSplit || 0, ySplit: vw.ySplit || 0, startRow: vw.ySplit || -1, startColumn: vw.xSplit || -1 } : undefined;
    sheets[id] = sheetBase(id, ws.name, { cellData, columnData, rowData, mergeData, rowCount: Math.max(200, ws.rowCount + 50), columnCount: Math.max(26, ws.columnCount + 5), hidden: ws.state === 'visible' ? 0 : 1, ...(fz ? { freeze: fz } : {}) });
    order.push(id);
  });
  const resources = extrasIn(wb, order);
  return { id: 'buku', name: 'Buku', styles, sheets, sheetOrder: order, ...(resources.length ? { resources } : {}) };
}
/* Catatan, filter, gambar, dan validasi disimpan Univer sebagai "resources" per lembar. */
const resOf = (b, name) => { try { return JSON.parse(b.resources?.find((r) => r.name === name)?.data || '{}'); } catch { return {}; } };
const OPS = { greaterThan: 'greaterThan', lessThan: 'lessThan', equal: 'equal', between: 'between', greaterThanOrEqual: 'greaterThanOrEqual', lessThanOrEqual: 'lessThanOrEqual', notEqual: 'notEqual', notBetween: 'notBetween' };
async function extrasOut(b, wb) {
  const note = resOf(b, 'SHEET_NOTE_PLUGIN'), fil = resOf(b, 'SHEET_FILTER_PLUGIN'), dv = resOf(b, 'SHEET_DATA_VALIDATION_PLUGIN'), dr = resOf(b, 'SHEET_DRAWING_PLUGIN'), cf = resOf(b, 'SHEET_CONDITIONAL_FORMATTING_PLUGIN');
  for (const [i, id] of b.sheetOrder.entries()) {
    const ws = wb.worksheets[i], s = b.sheets[id], box = (r) => ({ top: r.startRow + 1, left: r.startColumn + 1, bottom: r.endRow + 1, right: r.endColumn + 1 }), ref = (r) => `${ws.getCell(r.startRow + 1, r.startColumn + 1).address}:${ws.getCell(r.endRow + 1, r.endColumn + 1).address}`;
    for (const row of Object.values(note[id] || {})) for (const n of Object.values(row)) if (n.note) ws.getCell(n.row + 1, n.col + 1).note = n.note;
    if (fil[id]?.ref) ws.autoFilter = ref(fil[id].ref);
    for (const v of dv[id] || []) {
      let list; if (v.type === 'checkbox') list = '"TRUE,FALSE"'; else if (v.type === 'list') { try { list = `"${JSON.parse(v.formula1).join(',')}"`; } catch { list = v.formula1?.[0] === '=' ? v.formula1.slice(1) : v.formula1?.includes(',') ? `"${v.formula1}"` : null; } }
      if (!list || list.length > 257) continue; // batas Excel: 255 huruf
      for (const r of v.ranges) { const q = box(r), last = Math.min(q.bottom, q.top + 2000); for (let y = q.top; y <= last; y++) for (let x = q.left; x <= q.right; x++) ws.getCell(y, x).dataValidation = { type: 'list', allowBlank: true, formulae: [list] }; }
    }
    for (const [k, c] of (cf[id] || []).entries()) { const r = c.rule, st = r?.style || {}; if (r?.type !== 'highlightCell' || r.subType !== 'number' || !OPS[r.operator]) continue; ws.addConditionalFormatting({ ref: c.ranges.map(ref).join(' '), rules: [{ type: 'cellIs', priority: k + 1, operator: OPS[r.operator], formulae: [r.value].flat(), style: { ...(st.bg?.rgb && { fill: { type: 'pattern', pattern: 'solid', bgColor: argb(st.bg.rgb) } }), ...(st.cl?.rgb && { font: { color: argb(st.cl.rgb) } }) } }] }); }
    const d = dr[id]; if (!d?.data) continue;
    for (const k of d.order || Object.keys(d.data)) {
      const g = d.data[k], m = /^data:image\/(png|jpe?g|gif);base64,/.exec(g?.source || ''), t = g?.transform, f = g?.axisAlignSheetTransform?.from || g?.sheetTransform?.from; if (!m || !t || !f) continue;
      const cw = s.columnData?.[f.column]?.w || s.defaultColumnWidth || 88, rh = s.rowData?.[f.row]?.h || s.defaultRowHeight || 24;
      ws.addImage(wb.addImage({ base64: g.source, extension: m[1] === 'jpg' ? 'jpeg' : m[1] }), { tl: { col: f.column + Math.min(0.99, f.columnOffset / cw), row: f.row + Math.min(0.99, f.rowOffset / rh) }, ext: { width: t.width, height: t.height } });
    }
  }
}
function extrasIn(wb, order) {
  const note = {}, fil = {}, dv = {}, out = [];
  wb.worksheets.forEach((ws, i) => {
    const id = order[i], at = (a) => { const [p, q = p] = a.replace(/\$/g, '').split(':').map((x) => ws.getCell(x)); return { startRow: p.row - 1, startColumn: p.col - 1, endRow: q.row - 1, endColumn: q.col - 1 }; };
    ws.eachRow((row) => row.eachCell((c) => { const n = c.note, t = typeof n === 'string' ? n : n?.texts?.map((x) => x.text).join(''); if (t) ((note[id] ||= {})[c.row - 1] ||= {})[c.col - 1] = { id: 'n' + c.address, row: c.row - 1, col: c.col - 1, width: 200, height: 90, note: t, show: false }; }));
    const f = ws.autoFilter; try { if (f) fil[id] = { ref: typeof f === 'string' ? at(f) : { startRow: f.from.row - 1, startColumn: f.from.column - 1, endRow: f.to.row - 1, endColumn: f.to.column - 1 }, filterColumns: [], cachedFilteredOut: [] }; } catch { /* filter dengan alamat yang tidak umum */ }
    for (const [a, v] of Object.entries(ws.dataValidations?.model || {})) { const l = v?.type === 'list' && /^"(.*)"$/.exec(v.formulae?.[0] || ''); if (l) try { (dv[id] ||= []).push({ uid: 'v' + a.replace(/\W/g, '_'), ranges: a.replace(/^range:/, '').split(' ').map(at), type: 'list', formula1: JSON.stringify(l[1].split(',')), showDropDown: true }); } catch { /* rentang tidak dikenal */ } }
  });
  for (const [name, d] of [['SHEET_NOTE_PLUGIN', note], ['SHEET_FILTER_PLUGIN', fil], ['SHEET_DATA_VALIDATION_PLUGIN', dv]]) if (Object.keys(d).length) out.push({ name, data: JSON.stringify(d) });
  return out;
}
const styleOf = (b, c) => (typeof c.s === 'string' ? b.styles?.[c.s] : c.s) || null;
export async function exportXlsx(b, name, blobOnly) {
  await script('exceljs.js');
  const wb = new window.ExcelJS.Workbook();
  for (const id of b.sheetOrder) {
    const s = b.sheets[id], fz = s.freeze;
    const ws = wb.addWorksheet((s.name || id).replace(/[\\/*?:[\]]/g, ' ').slice(0, 31), { state: s.hidden ? 'hidden' : 'visible', views: fz && (fz.xSplit > 0 || fz.ySplit > 0) ? [{ state: 'frozen', xSplit: fz.xSplit, ySplit: fz.ySplit }] : [] });
    for (const [k, c] of Object.entries(s.columnData || {})) if (c) { const x = ws.getColumn(+k + 1); if (c.w) x.width = (c.w - 5) / 7.5; if (c.hd) x.hidden = true; }
    for (const [k, r] of Object.entries(s.rowData || {})) if (r) { const x = ws.getRow(+k + 1); if (r.h && r.ia === 0) x.height = r.h * 0.75; else if (r.h && r.h !== 24) x.height = r.h * 0.75; if (r.hd) x.hidden = true; }
    const shared = {};
    for (const row of Object.values(s.cellData || {})) for (const c of Object.values(row || {})) if (c?.f && c.si) shared[c.si] = c.f;
    for (const [r, row] of Object.entries(s.cellData || {})) for (const [k, c] of Object.entries(row || {})) {
      if (!c) continue;
      const x = ws.getCell(+r + 1, +k + 1), v = c.t === 3 ? !!+c.v : c.t === 1 || c.t === 4 ? (c.v == null ? null : String(c.v)) : c.v ?? null;
      const rich = c.p?.body?.dataStream?.replace(/[\r\n]+$/, '').replace(/\r/g, '\n');
      if (c.f && !c.f.startsWith('={')) x.value = { formula: c.f.slice(1), result: v ?? undefined }; else if (v !== null && v !== '') x.value = v; else if (rich) { const u = c.p.body.customRanges?.find((q) => /^(https?|mailto):/i.test(q.properties?.url || ''))?.properties.url; x.value = u ? { text: rich, hyperlink: u } : rich; }
      const st = styleOf(b, c) || {}, fo = { name: st.ff || 'Arial', size: st.fs || 11 }; if (st.bl) fo.bold = true; if (st.it) fo.italic = true; if (st.ul?.s) fo.underline = true; if (st.st?.s) fo.strike = true; if (st.cl?.rgb) fo.color = argb(st.cl.rgb);
      x.font = fo;
      if (st.bg?.rgb) x.fill = { type: 'pattern', pattern: 'solid', fgColor: argb(st.bg.rgb) };
      if (st.ht || st.vt || st.tb === 3) x.alignment = { horizontal: HB[st.ht] || undefined, vertical: VB[st.vt] || undefined, wrapText: st.tb === 3 };
      if (st.n?.pattern) x.numFmt = st.n.pattern;
      if (st.bd) { const d = {}; for (const [n, l] of [['t', 'top'], ['b', 'bottom'], ['l', 'left'], ['r', 'right']]) if (st.bd[n]?.s) d[l] = { style: LINEB[st.bd[n].s] || 'thin', color: argb(st.bd[n].cl?.rgb) }; x.border = d; }
    }
    for (const m of s.mergeData || []) try { ws.mergeCells(m.startRow + 1, m.startColumn + 1, m.endRow + 1, m.endColumn + 1); } catch { /* rentang tumpang tindih */ }
  }
  await extrasOut(b, wb);
  // rumus turunan (hasil tarik) menyimpan rumus induknya saja; Excel menghitung ulang saat dibuka
  wb.calcProperties.fullCalcOnLoad = true;
  const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  if (blobOnly) return blob;
  download(blob, name + '.xlsx');
}
function used(s) { let R = -1, C = -1; for (const [r, row] of Object.entries(s.cellData || {})) for (const [c, x] of Object.entries(row || {})) if (x && (x.v != null && x.v !== '' || x.f || x.p)) { R = Math.max(R, +r); C = Math.max(C, +c); } return [R, C]; }
/** Angka menjadi teks mengikuti format sel yang umum. */
export function show(v, p) {
  if (v == null) return '';
  if (typeof v !== 'number' || !p || p === 'General') return typeof v === 'number' ? String(+v.toPrecision(12)).replace('.', ',') : String(v);
  if (/[dy]|m{3}/i.test(p.replace(/"[^"]*"|\[[^\]]*\]/g, '')) && !/[#0]/.test(p)) { const d = new Date(Math.round((v - EPOCH) * DAY)); return d.toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: /mmm/i.test(p) ? 'long' : '2-digit', year: 'numeric' }); }
  const dec = (/[.,](0+)/.exec(p.split(';')[0].replace(/#,##0|#\.##0/g, '')) || ['', ''])[1].length, pct = p.includes('%'), pre = (/"([^"]*)"/.exec(p) || ['', ''])[1];
  return (v < 0 ? '-' : '') + (/^\s*(_[-(])?["[]/.test(p) ? pre : '') + Math.abs(pct ? v * 100 : v).toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: /#[,.]##0/.test(p) }) + (pct ? '%' : '');
}
export function exportCsv(b, id, name) {
  const s = b.sheets[id], [R, C] = used(s), out = [];
  for (let r = 0; r <= R; r++) { const l = []; for (let c = 0; c <= C; c++) { const x = s.cellData[r]?.[c]; let v = x?.v ?? ''; if (typeof v === 'number') v = String(v).replace('.', ','); l.push(/[;"\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v); } out.push(l.join(';')); }
  download(new Blob(['\uFEFF' + out.join('\r\n')], { type: 'text/csv' }), name + '.csv'); // titik koma: pemisah bawaan Excel berbahasa Indonesia
}
export function printSheet(b, id, name) {
  const s = b.sheets[id]; let [R, C] = used(s);
  for (const m of s.mergeData || []) if (m.startRow <= R && m.startColumn <= C) { R = Math.max(R, m.endRow); C = Math.max(C, m.endColumn); }
  const skip = new Set(), span = {}, t = h('table'), w = (c) => s.columnData?.[c]?.w || s.defaultColumnWidth || 88;
  for (const m of s.mergeData || []) { span[m.startRow + ',' + m.startColumn] = m; for (let r = m.startRow; r <= m.endRow; r++) for (let c = m.startColumn; c <= m.endColumn; c++) if (r !== m.startRow || c !== m.startColumn) skip.add(r + ',' + c); }
  let W = 0; t.append(h('colgroup', null, Array.from({ length: C + 1 }, (_, c) => { W += w(c); return h('col', { style: `width:${w(c)}px` }); }))); t.style.width = W + 'px';
  for (let r = 0; r <= R; r++) {
    const tr = h('tr', { style: `height:${s.rowData?.[r]?.h || 24}px` });
    for (let c = 0; c <= C; c++) {
      if (skip.has(r + ',' + c)) continue;
      const x = s.cellData[r]?.[c] || {}, st = styleOf(b, x) || {}, m = span[r + ',' + c], css = [];
      if (st.ff) css.push(`font-family:"${st.ff.replace(/["\\;]/g, '')}"`); if (st.fs) css.push(`font-size:${+st.fs}pt`); if (st.bl) css.push('font-weight:700'); if (st.it) css.push('font-style:italic'); if (st.ul?.s) css.push('text-decoration:underline');
      if (st.cl?.rgb) css.push('color:' + st.cl.rgb); if (st.bg?.rgb) css.push('background:' + st.bg.rgb); css.push('text-align:' + (HB[st.ht] || (typeof x.v === 'number' ? 'right' : 'left'))); css.push('vertical-align:' + (VB[st.vt] || 'bottom')); if (st.tb !== 3) css.push('white-space:nowrap'); if (st.tb !== 3 && typeof x.v !== 'number' && s.cellData[r]?.[c + 1]?.v == null) css.push('overflow:visible');
      for (const [n, l] of [['t', 'top'], ['b', 'bottom'], ['l', 'left'], ['r', 'right']]) if (st.bd?.[n]?.s) css.push(`border-${l}:${st.bd[n].s >= 8 ? 2 : 1}px solid ${st.bd[n].cl?.rgb || '#000'}`);
      tr.append(h('td', { style: css.join(';'), colSpan: m ? m.endColumn - m.startColumn + 1 : 1, rowSpan: m ? m.endRow - m.startRow + 1 : 1 }, show(x.v, st.n?.pattern) || (x.p?.body?.dataStream || '').trim()));
    }
    t.append(tr);
  }
  if (R < 0) throw new Error('Lembar ini masih kosong.');
  const land = W > 720, fit = Math.min(1, (land ? 1040 : 700) / W);
  printHTML(name, `@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:12mm}body{margin:0;font:10pt Arial,sans-serif;zoom:${fit};-webkit-print-color-adjust:exact;print-color-adjust:exact}table{border-collapse:collapse;table-layout:fixed}td{padding:2px 4px;overflow:hidden}tr{break-inside:avoid}`, t);
}

const typed = (x) => (typeof x === 'number' ? { v: x, t: 2 } : typeof x === 'boolean' ? { v: x ? 1 : 0, t: 3 } : x[0] === '=' ? { f: x } : { v: x, t: 1 });
/** Baris dari AI menjadi isi sel. null berarti sel dibiarkan. */
export const cellData = (rows, start = { r: 0, c: 0 }) => Object.fromEntries(rows.map((r, i) => [start.r + i, Object.fromEntries(r.map((x, j) => [start.c + j, x]).filter(([, x]) => x != null).map(([j, x]) => [j, typed(x)]))]));
