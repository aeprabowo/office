// Mengubah file (Word, Excel, PowerPoint, PDF, teks, CSV) menjadi teks per bagian untuk dibaca AI. Semuanya di perangkat ini.
import { script, splitExt } from './core.js';
import { entries } from './aksi.js';

export const TERIMA = ['.docx', '.xlsx', '.xlsm', '.pptx', '.pdf', '.txt', '.md', '.csv', '.tsv'];
const BAGIAN = 5000, MAKS = 30e6, HALAMAN_OCR = 15;
const rapat = (s) => String(s ?? '').replace(/[\u00a0\t ]+/g, ' ').trim(), local = (d, n) => [...d.getElementsByTagNameNS('*', n)];

/** Kumpulkan potongan [{n: nama tempat, t: teks}] menjadi bagian yang tidak terlalu panjang. */
function susun(l, gabung = (a, b) => (a === b ? a : `${a} – ${b}`)) {
  const out = []; let cur = null;
  const taruh = (n, t) => { if (cur && cur.t.length + t.length > BAGIAN) cur = null; if (!cur) { cur = { a: n, b: n, t: '' }; out.push(cur); } cur.b = n; cur.t += (cur.t ? '\n' : '') + t; };
  for (const { n, t, baru } of l) { if (baru) cur = null; for (let i = 0; i < Math.max(1, t.length); i += BAGIAN) taruh(n, t.slice(i, i + BAGIAN)); }
  return out.map((x) => ({ nama: gabung(x.a, x.b), teks: x.t }));
}
/** HTML hasil baca Word menjadi Markdown sederhana. */
function markdown(root) {
  const out = []; let judul = 'awal dokumen';
  const isi = (el) => rapat([...el.childNodes].map((n) => (n.nodeType === 3 ? n.data : n.nodeName === 'IMG' ? '[gambar]' : n.nodeName === 'BR' ? ' ' : isi(n))).join(''));
  const jalan = (el, d) => { for (const n of el.children) {
    if (/^H[1-6]$/.test(n.nodeName)) { const t = isi(n); if (t) { judul = t.slice(0, 80); out.push({ n: judul, t: '#'.repeat(+n.nodeName[1]) + ' ' + t }); } }
    else if (n.nodeName === 'TABLE') out.push({ n: judul, t: [...n.rows].map((r, i) => '| ' + [...r.cells].map((c) => isi(c).replace(/\|/g, '\\|')).join(' | ') + ' |' + (i ? '' : '\n|' + ' --- |'.repeat(r.cells.length))).join('\n') });
    else if (/^[UO]L$/.test(n.nodeName)) [...n.children].forEach((li, i) => { const sub = [...li.children].filter((x) => /^[UO]L$/.test(x.nodeName)); sub.forEach((x) => x.remove()); out.push({ n: judul, t: '  '.repeat(d) + (n.nodeName === 'OL' ? i + 1 + '. ' : '- ') + isi(li) }); sub.forEach((x) => { const w = document.createElement('div'); w.append(x); jalan(w, d + 1); }); });
    else if (n.nodeName === 'P') { const t = isi(n); if (t) out.push({ n: judul, t }); } else jalan(n, d);
  } };
  jalan(root, 0); return out;
}
async function word(b) {
  await script('mammoth.js'); const r = await window.mammoth.convertToHtml({ arrayBuffer: await b.arrayBuffer() }, { convertImage: window.mammoth.images.imgElement(async () => ({ src: '' })), styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Judul'] => h1:fresh"] });
  return susun(markdown(new DOMParser().parseFromString(r.value, 'text/html').body));
}
const kolom = (n) => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
function nilai(c) {
  let v = c.value; if (v && typeof v === 'object' && !(v instanceof Date)) v = v.richText ? v.richText.map((x) => x.text).join('') : 'result' in v || 'formula' in v || 'sharedFormula' in v ? v.result ?? '' : v.text?.richText ? v.text.richText.map((x) => x.text).join('') : v.text ?? v.error ?? '';
  if (v && v.error) v = v.error; if (v instanceof Date) { const s = v.toISOString(); return s.endsWith('T00:00:00.000Z') ? s.slice(0, 10) : s.slice(0, 16).replace('T', ' '); }
  if (typeof v === 'number' && /%/.test(c.numFmt || '')) return +(v * 100).toFixed(4) + '%'; return typeof v === 'number' ? String(+v.toPrecision(15)) : rapat(v);
}
async function excel(b) {
  await script('exceljs.js'); const w = new window.ExcelJS.Workbook(); await w.xlsx.load(await b.arrayBuffer()); const out = [];
  for (const s of w.worksheets) {
    let ada = 0, awal = null; const nama = `lembar "${s.name}"${s.state && s.state !== 'visible' ? ' (tersembunyi)' : ''}`;
    s.eachRow((r) => {
      const x = []; r.eachCell({ includeEmpty: false }, (c) => { if (c.isMerged && c.master !== c) return; const t = nilai(c); if (t !== '') x.push(`${kolom(c.col)}=${t}`); }); if (!x.length) return;
      ada++; awal ??= x.join(' | '); if (ada > 5000) return; out.push({ n: `${nama} baris ${r.number}`, t: `${r.number}: ${x.join(' | ')}`, baru: ada === 1 });
    });
    if (!ada) out.push({ n: nama, t: '(kosong)', baru: true });
  }
  return susun(out, (a, z) => (a === z ? a : `${a}–${/\d+$/.exec(z)?.[0] || z}`));
}
async function slide(b) {
  const f = new Map(); for (const x of await entries(b, 'a.zip')) if (!x.dir) f.set(x.name, x); const xml = async (n) => (f.has(n) ? new DOMParser().parseFromString(await (await f.get(n).data()).text(), 'application/xml') : null);
  const p = await xml('ppt/presentation.xml'), rel = await xml('ppt/_rels/presentation.xml.rels'); if (!p || !rel) throw new Error('File presentasi ini tidak bisa dibaca.');
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', to = new Map(local(rel, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')])), out = []; let no = 0;
  const para = (d) => local(d, 'p').map((q) => rapat(local(q, 't').map((t) => t.textContent).join(''))).filter(Boolean);
  for (const s of local(p, 'sldId')) {
    const t = to.get(s.getAttributeNS(R, 'id')) || '', path = t.startsWith('/') ? t.slice(1) : 'ppt/' + t, d = await xml(path); no++; if (!d) continue;
    const rr = await xml(path.replace(/([^/]+)$/, '_rels/$1.rels')), nt = rr && local(rr, 'Relationship').find((r) => /notesSlide$/.test(r.getAttribute('Type'))), nd = nt && await xml('ppt/' + nt.getAttribute('Target').replace(/^(\.\.\/|\/ppt\/)/, '')), cat = nd ? para(nd).filter((x) => !/^\d+$/.test(x)) : [];
    out.push({ n: `slide ${no}`, t: `## Slide ${no}\n${para(d).join('\n') || '(tanpa teks)'}${cat.length ? '\nCatatan pembicara: ' + cat.join(' ') : ''}` });
  }
  return susun(out, (a, z) => (a === z ? a : `${a}–${z.slice(6)}`));
}
async function pdf(b, maju, signal) {
  const J = await import('../vendor/pdf.mjs'); J.GlobalWorkerOptions.workerSrc ||= new URL('../vendor/pdf.worker.mjs', import.meta.url).href;
  const d = await J.getDocument({ data: await b.arrayBuffer(), isEvalSupported: false }).promise, out = []; let ocr = 0, lewat = 0;
  try {
    for (let i = 1; i <= Math.min(d.numPages, 400); i++) {
      if (signal?.aborted) throw Object.assign(new Error('Dibatalkan'), { cancelled: true });
      const p = await d.getPage(i); let t = '', y = null, akhir = 0;
      for (const it of (await p.getTextContent()).items) { if (it.str === undefined) continue; const f = Math.hypot(it.transform[2], it.transform[3]) || 10, x = it.transform[4]; if (y !== null && Math.abs(it.transform[5] - y) > f * 0.5) t += '\n'; else if (y !== null && x - akhir > f * 1.5) t += ' | '; else if (y !== null && x - akhir > f * 0.2) t += ' '; t += it.str; if (it.str) { y = it.transform[5]; akhir = x + it.width; } }
      t = t.split('\n').map(rapat).filter(Boolean).join('\n');
      if (t.length < 15) { // halaman hasil pindai
        if (ocr++ < HALAMAN_OCR) { maju?.(`Membaca tulisan di halaman ${i}…`); const v = p.getViewport({ scale: 1 }), k = Math.min(3, 2000 / Math.max(v.width, v.height)), vp = p.getViewport({ scale: k }), c = Object.assign(document.createElement('canvas'), { width: Math.round(vp.width), height: Math.round(vp.height) }); await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; const g = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)); t = (await (await import('./pindai-teks.js')).bacaGambar(g, { w: c.width, h: c.height, signal })).teks.trim() || '(halaman tanpa tulisan)'; } else { lewat++; t = '(halaman hasil pindai, belum dibaca)'; }
      } else maju?.(`Membaca halaman ${i} dari ${d.numPages}…`);
      out.push({ n: `halaman ${i}`, t: `[halaman ${i}]\n${t}` }); p.cleanup();
    }
  } finally { d.loadingTask.destroy(); }
  return Object.assign(susun(out, (a, z) => (a === z ? a : `${a}–${z.slice(8)}`)), { catatan: lewat ? `${lewat} halaman hasil pindai tidak dibaca` : '' });
}
async function teks(b) { const u = new Uint8Array(await b.arrayBuffer()); let t; try { t = new TextDecoder(u[0] === 255 && u[1] === 254 ? 'utf-16le' : 'utf-8', { fatal: true }).decode(u); } catch { t = new TextDecoder('windows-1252').decode(u); } return susun(t.replace(/\r\n?/g, '\n').split('\n').map((x, i) => ({ n: `baris ${i + 1}`, t: x })), (a, z) => (a === z ? a : `${a}–${z.slice(6)}`)); }

/** Hasil: {nama, jenis, bagian: [{nama, teks}], huruf, catatan}. maju(teks) dipanggil selama file dibaca. */
export async function baca(blob, nama, { maju, signal } = {}) {
  const ext = splitExt(nama)[1]; if (blob.size > MAKS) throw new Error(`"${nama}" terlalu besar untuk dibaca AI (paling besar 30 MB).`); if (!blob.size) throw new Error(`"${nama}" kosong.`);
  const [jenis, f] = { docx: ['Word', word], xlsx: ['Excel', excel], xlsm: ['Excel', excel], pptx: ['PowerPoint', slide], pdf: ['PDF', pdf], txt: ['teks', teks], md: ['teks', teks], csv: ['CSV', teks], tsv: ['CSV', teks] }[ext] || [];
  if (!f) throw new Error(/^(doc|xls|ppt)$/.test(ext) ? `"${nama}" memakai format lama. Simpan dulu sebagai .${ext}x.` : `"${nama}" tidak bisa dibaca AI. Yang didukung: Word, Excel, PowerPoint, PDF, teks, dan CSV.`);
  let bagian; try { bagian = await f(blob, maju, signal); } catch (e) { if (e.cancelled) throw e; console.error(e); throw new Error(/password|encrypt|sandi/i.test(e.message + e.name) ? `"${nama}" dikunci kata sandi.` : `"${nama}" tidak bisa dibaca. Filenya mungkin rusak.`); }
  if (!bagian.length) throw new Error(`Tidak ada teks di "${nama}".`);
  return { nama, jenis, bagian, huruf: bagian.reduce((a, x) => a + x.teks.length, 0), catatan: bagian.catatan || '' };
}
