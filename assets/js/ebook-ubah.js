// Mengubah dokumen menjadi ebook EPUB, dan ebook menjadi dokumen, HTML, atau teks.
import { h, get, appName, dialog, field, read, createFile, splitExt, toast, state, script, pickFiles, shrinkImage, download, changed, printHTML } from './core.js';
import { kindOf } from './types.js';
import * as E from './epub.js';
import { isiFile, bukaHasil } from './buku.js';

const NS = (d, n) => [...d.getElementsByTagNameNS('*', n)], P = (t, tag = 'p') => h(tag, null, t);

/* ---------- isi file menjadi HTML ---------- */
/** Teks lama sering bukan UTF-8. */
export async function teks(blob) {
  const u = new Uint8Array(await blob.arrayBuffer()), D = (k, o) => new TextDecoder(k, o).decode(u);
  if (u[0] === 0xff && u[1] === 0xfe) return D('utf-16le'); if (u[0] === 0xfe && u[1] === 0xff) return D('utf-16be');
  try { return D('utf-8', { fatal: true }); } catch { const m = /charset=["']?([\w-]+)/i.exec(D('windows-1252').slice(0, 2000)); try { return D(m?.[1] || 'windows-1252'); } catch { return D('windows-1252'); } }
}
const BAB = /^((bab|bagian|chapter|part|buku|book)\s+([\divxlc]+|(ke)?(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas)|one|two|three|four|five|six|seven|eight|nine|ten)\b.{0,80}|prolog(ue)?|epilog(ue)?|pendahuluan|kata pengantar|daftar pustaka|penutup|preface|introduction)[.:]?$/i;
async function bodyOf(n, b0) {
  const blob = b0 || (await read(n.id)).blob, k = kindOf(n), box = h('div'), ext = splitExt(n.name)[1];
  const html = (t) => { box.append(...new DOMParser().parseFromString(t, 'text/html').body.childNodes); return box; };
  if (k === 'docx') {
    await script('mammoth.js');
    const r = await window.mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() }, { styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Judul'] => h1:fresh", "p[style-name='Subtitle'] => p.subjudul:fresh", 'u => u'] });
    return html(r.value);
  }
  if (k === 'doc') { const { preview } = await import('./doc.js'), el = preview(await blob.text()); box.append(...(el.querySelector('.ProseMirror') || el).childNodes); return box; }
  if (k === 'pdf') return pdf(blob, box);
  if (k === 'pptx') return pptx(blob, box);
  if (k === 'xlsx') return xlsx(blob, box, ext);
  const t = await teks(blob);
  if (/^html?$/.test(ext)) return html(t);
  if (ext === 'md') return html((await import('./ai-format.js')).toHtml(t));
  for (const p of t.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const s = p.trim(), l = s.split('\n').map((x) => x.trim()); if (!s) continue;
    // baris yang dipotong di lebar tetap (banyak buku .txt) disambung lagi menjadi satu paragraf
    box.append(BAB.test(s) ? P(s, 'h1') : l.length > 1 && l.slice(0, -1).every((x) => x.length > 44) ? P(l.join(' ')) : h('p', null, ...l.flatMap((x, i) => (i ? [h('br'), x] : [x]))));
  }
  return box;
}
async function pdf(blob, box) {
  const J = await import('../vendor/pdf.mjs'); J.GlobalWorkerOptions.workerSrc ||= new URL('../vendor/pdf.worker.mjs', import.meta.url).href;
  const d = await J.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false }).promise, all = [];
  try {
    for (let i = 1; i <= d.numPages; i++) {
      const p = await d.getPage(i), l = []; let cur;
      for (const it of (await p.getTextContent()).items) {
        if (!it.str) continue; const y = it.transform[5], fs = Math.hypot(it.transform[2], it.transform[3]) || it.height, x = it.transform[4];
        if (cur && Math.abs(cur.y - y) < fs * 0.5) { cur.t += (x - cur.end > fs * 0.2 && !/\s$/.test(cur.t) && !/^\s/.test(it.str) ? ' ' : '') + it.str; cur.end = x + it.width; if (it.str.trim()) cur.fs = Math.max(cur.fs, fs); } else { cur = { t: it.str, y, fs, x, end: x + it.width, page: i }; l.push(cur); }
      }
      // nomor halaman di tepi atas atau bawah tidak ikut
      all.push(...l.filter((q, j) => q.t.trim() && !((j === 0 || j === l.length - 1) && /^[\s\-–—]*(halaman\s*)?\d+[\s\-–—]*$/i.test(q.t)))); p.cleanup();
    }
  } finally { d.loadingTask.destroy(); }
  if (all.reduce((a, l) => a + l.t.trim().length, 0) < 20) throw new Error('PDF ini berisi gambar hasil pindai, jadi tidak ada teks yang bisa diambil. Buka dulu lewat Pindai & OCR untuk mengambil teksnya.');
  const count = new Map(); for (const l of all) { const f = Math.round(l.fs * 2) / 2; count.set(f, (count.get(f) || 0) + l.t.length); }
  const base = [...count].sort((a, b) => b[1] - a[1])[0][0], big = [...count.keys()].filter((f) => f > base * 1.15).sort((a, b) => b - a), right = Math.max(...all.map((l) => l.end));
  let para = '', prev = null; const flush = () => { if (para.trim()) box.append(P(para.trim())); para = ''; };
  for (const l of all) {
    const f = Math.round(l.fs * 2) / 2, t = l.t.trim();
    if (f > base * 1.15 && t.length < 160) { flush(); const lv = Math.min(3, big.indexOf(f) + 1), last = box.lastElementChild; if (prev?.head === lv && prev.page === l.page && Math.abs(prev.y - l.y) < l.fs * 1.8) last.textContent += ' ' + t; else box.append(P(t, 'h' + lv)); prev = { ...l, head: lv }; continue; }
    if (prev && !prev.head && ((l.page === prev.page && prev.y - l.y > l.fs * 1.9) || (prev.end < right - l.fs * 6 && /[.!?:"”)]$/.test(prev.t.trim())) || l.x - prev.x > l.fs * 1.2)) flush();
    para = /[a-z]-$/i.test(para) ? para.slice(0, -1) + t : para + (para ? ' ' : '') + t; prev = l;
  }
  flush(); return box;
}
async function pptx(blob, box) {
  const { entries } = await import('./aksi.js'), z = new Map((await entries(blob, 'a.zip')).map((e) => [e.name, e])), dom = async (p) => (z.has(p) ? new DOMParser().parseFromString(await (await z.get(p).data()).text(), 'application/xml') : null);
  const rels = new Map(NS(await dom('ppt/_rels/presentation.xml.rels'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')])), R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  let i = 0;
  for (const s of NS(await dom('ppt/presentation.xml'), 'sldId')) {
    const path = 'ppt/' + rels.get(s.getAttributeNS(R, 'id'))?.replace(/^(\/ppt\/|\.\/)/, ''), d = await dom(path); if (!d) continue; i++;
    const pics = new Map(NS(await dom(path.replace('slides/', 'slides/_rels/') + '.rels') || d, 'Relationship').map((r) => [r.getAttribute('Id'), 'ppt/' + r.getAttribute('Target').replace(/^\.\.\//, '')]));
    let title = '', rest = [];
    for (const sp of NS(d, 'sp')) { const ph = NS(sp, 'ph')[0]?.getAttribute('type') || '', lines = NS(sp, 'p').map((p) => NS(p, 't').map((t) => t.textContent).join('')).filter((t) => t.trim()); if (/^(sldNum|dt|ftr)$/.test(ph)) continue; if (/title/i.test(ph) && !title) title = lines.join(' '); else rest.push(...lines); }
    if (!title) title = rest.shift() || `Slide ${i}`;
    box.append(P(title, 'h1')); if (rest.length) box.append(h('ul', null, rest.map((t) => P(t, 'li'))));
    for (const b of NS(d, 'blip')) { const f = z.get(pics.get(b.getAttributeNS(R, 'embed'))), ty = E.TYPES[f?.name.split('.').pop().toLowerCase()]; if (!f || !/^image\/(png|jpeg|gif|svg)/.test(ty || '')) continue; box.append(h('p', null, h('img', { src: await dataUrl(new Blob([await f.data()], { type: ty })), alt: '' }))); }
  }
  if (!i) throw new Error('Presentasi ini kosong.');
  return box;
}
async function xlsx(blob, box, ext) {
  let sheets;
  if (/^[ct]sv$/.test(ext)) { const t = await teks(blob), sep = ext === 'tsv' ? '\t' : (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',', rows = [[]]; let q = false, c = ''; for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"' && t[i + 1] === '"') { c += '"'; i++; } else if (x === '"') q = false; else c += x; } else if (x === '"') q = true; else if (x === sep) { rows.at(-1).push(c); c = ''; } else if (x === '\n') { rows.at(-1).push(c.replace(/\r$/, '')); c = ''; rows.push([]); } else c += x; } if (c) rows.at(-1).push(c); sheets = potong(rows.filter((r) => r.some((c) => c.trim()))); } else {
    await script('exceljs.js'); const w = new window.ExcelJS.Workbook(); await w.xlsx.load(await blob.arrayBuffer()); sheets = [];
    w.eachSheet((s) => { const rows = []; s.eachRow((r) => { const l = []; r.eachCell({ includeEmpty: true }, (c) => { let v; try { v = c.value instanceof Date ? c.value.toLocaleDateString('id-ID') : typeof (c.value?.result ?? c.value) === 'number' ? (c.value.result ?? c.value).toLocaleString('id-ID') : c.text; } catch { v = ''; } l.push(v ?? ''); }); rows.push(l); }); if (rows.length) sheets.push([s.name, rows]); });
  }
  if (!sheets.length) throw new Error('Spreadsheet ini kosong.');
  for (const [name, rows] of sheets) { box.append(P(name, 'h1'), h('table', null, h('tbody', null, rows.filter((r) => r.some((c) => String(c).trim())).map((r) => h('tr', null, r.map((c) => P(String(c), r === rows.judul ? 'th' : 'td'))))))); }
  return box;
}
/** CSV panjang dibagi per 300 baris supaya ringan dibaca. Baris judul diulang di tiap bagian. */
function potong(rows) {
  if (!rows.length) return []; const [judul, ...isi] = rows, out = []; let i = 0;
  do { const l = isi.slice(i, i + 300), x = [judul, ...l]; x.judul = judul; out.push([isi.length > 300 ? `Baris ${i + 1} sampai ${i + l.length}` : 'Data', x]); i += 300; } while (i < isi.length);
  return out;
}
export const dataUrl = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });

/* ---------- sampul ---------- */
export async function drawCover(title, author) {
  const c = h('canvas', { width: 1200, height: 1800 }), g = c.getContext('2d'); try { await document.fonts.load('800 90px Alegreya', 'A'); } catch { /* pakai huruf bawaan */ }
  g.fillStyle = '#14432f'; g.fillRect(0, 0, 1200, 1800); g.strokeStyle = '#c8921a'; g.lineWidth = 6; g.strokeRect(60, 60, 1080, 1680); g.lineWidth = 2; g.strokeRect(78, 78, 1044, 1644);
  for (const [y, s] of [[1720, 1], [80, -1]]) for (let x = 80; x < 1120; x += 80) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40, y - 110 * s); g.lineTo(x + 80, y); g.closePath(); g.fillStyle = '#c8921a'; g.fill(); g.beginPath(); g.moveTo(x + 18, y); g.lineTo(x + 40, y - 66 * s); g.lineTo(x + 62, y); g.closePath(); g.fillStyle = '#14432f'; g.fill(); }
  g.textAlign = 'center'; g.fillStyle = '#f6efd9';
  const wrap = (t, w) => { const l = []; let s = ''; for (const x of t.split(/\s+/)) { if (s && g.measureText(s + ' ' + x).width > w) { l.push(s); s = x; } else s += (s ? ' ' : '') + x; } l.push(s); return l; };
  let fs = 120, l; do { fs -= 8; g.font = `800 ${fs}px Alegreya, Georgia, serif`; l = wrap(title, 900); } while (fs > 44 && (l.length > 6 || l.some((x) => g.measureText(x).width > 900)));
  let y = 800 - (l.length * fs * 1.15) / 2; for (const x of l) { g.fillText(x, 600, y += fs * 1.15); }
  g.fillStyle = '#c8921a'; g.fillRect(500, y + 60, 200, 5); g.fillStyle = '#f6efd9'; g.font = '54px Alegreya, Georgia, serif'; if (author) g.fillText(author, 600, 1480, 900);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));
}
export async function pickCover() { const [f] = await pickFiles('image/*'); if (!f) return null; return (await fetch((await shrinkImage(f, 1600)).src)).blob(); }

/** Tanya judul, penulis, dan sampul. Hasil null bila dibatalkan. */
export async function askMeta(title, m = {}, ok = 'Buat ebook') {
  const t = h('input.f', { value: title, maxLength: 200, autofocus: true }), a = h('input.f', { value: m.author ?? (state.prefs.name || ''), maxLength: 200, placeholder: 'Pisahkan dengan koma bila lebih dari satu' }), p = h('input.f', { value: m.publisher || '', maxLength: 200 }), d = h('textarea.f', { value: m.about || '', rows: 3, maxLength: 4000 });
  const l = h('select.f', null, [['id', 'Indonesia'], ['ms', 'Melayu'], ['en', 'Inggris'], ['ar', 'Arab'], ['jv', 'Jawa'], ['su', 'Sunda']].map(([v, n]) => h('option', { value: v }, n))), lang = m.lang || 'id'; if (![...l.options].some((o) => o.value === lang)) l.add(new Option(lang, lang)); l.value = lang;
  let own = null; const s = h('select.f', { onchange: async () => { if (s.value !== 'own') return; own = await pickCover().catch((e) => { toast(e.message, { error: true }); return null; }); if (!own) s.value = m.cover ? 'keep' : 'auto'; } }, m.cover && h('option', { value: 'keep' }, 'Tetap seperti sekarang'), h('option', { value: 'auto' }, 'Buatkan sampul bermotif Melayu'), h('option', { value: 'own' }, 'Pilih gambar sendiri…'), !m.cover && h('option', { value: 'no' }, 'Tanpa sampul'));
  const r = await dialog({ title: ok, body: h('div', null, field('Judul', t), field('Penulis', a), field('Penerbit', p), field('Bahasa', l), field('Keterangan', d), field('Sampul', s)), buttons: [{ label: 'Batal' }, { label: m.cover !== undefined ? 'Simpan' : 'Buat', primary: true, run: () => { if (!t.value.trim()) throw new Error('Judul harus diisi.'); return true; } }] });
  if (!r) return null;
  const meta = { title: t.value.trim(), author: a.value.trim(), publisher: p.value.trim(), lang: l.value, about: d.value.trim() };
  return { meta, cover: s.value === 'auto' ? await drawCover(meta.title, meta.author) : s.value === 'own' ? own : null };
}

/** Bagi isi per judul besar menjadi bab. */
function split(box, title) {
  const tops = (t) => [...box.children].filter((x) => x.localName === t).length, tag = tops('h1') > 1 ? 'h1' : tops('h2') > 1 ? 'h2' : tops('h1') ? 'h1' : tops('h3') > 1 ? 'h3' : null, out = []; let cur = null, len = 0, k = 1;
  for (const n of [...box.childNodes]) {
    if (n.nodeType !== 1 && !n.textContent.trim()) continue;
    if (!cur || (n.localName === tag && !(cur.only && n.localName !== 'h1'))) { cur = { title: n.localName === tag ? n.textContent.trim().slice(0, 200) : title, box: h('div') }; out.push(cur); len = 0; k = 1; }
    else if (len > 150000) { cur = { title: `${cur.title.replace(/ \(lanjutan \d+\)$/, '')} (lanjutan ${k++})`, box: h('div') }; out.push(cur); len = 0; } // bab yang sangat panjang berat dibuka di HP
    len += n.textContent.length; cur.box.append(n);
  }
  return out.filter((c) => c.box.textContent.trim() || c.box.querySelector('img'));
}
/** Susun file teks, HTML, CSV, dan sejenisnya menjadi buku untuk dibaca, tanpa membuat file baru. */
export async function susun(n, blob) {
  const box = await bodyOf(n, blob); E.tidy(box); if (!box.textContent.trim() && !box.querySelector('img')) throw new Error('File ini kosong, jadi belum ada yang bisa dibaca.');
  const b = E.blank({ title: splitExt(n.name)[0] }); for (const c of split(box, b.meta.title)) { await E.images(b, c.box); E.addChapter(b, c.title || 'Tanpa judul', c.box); }
  return b;
}
/** Simpan hasil ubahan di folder yang sama. File dari folder asli perangkat hasilnya di Beranda, karena salinan kerjanya tersembunyi. */
export async function taruh(n, name, blob) {
  if (n.dev) { const x = await (await import('./folder.js')).tulis(n.induk, name, blob); changed(); return { ...x, letak: ` di folder ${n.induk.name}` }; }
  const l = (await get('asal'))[n.id], luar = !!(l && (l.handle || l.uri)), x = await createFile(luar ? undefined : n.parent, name, blob); changed();
  return { ...x, letak: !luar ? '' : (await get('asal'))[x.id] ? ' di folder penyimpanan Anda' : ` di Beranda ${appName()}` };
}
export async function toEpub(n) {
  const name = splitExt(n.name)[0], a = await askMeta(name); if (!a) return null;
  const t = toast('Membuat ebook…', { sticky: true });
  try {
    const box = await bodyOf(n, n.dev && await isiFile(n)); E.tidy(box); if (!box.textContent.trim() && !box.querySelector('img')) throw new Error('File ini kosong, jadi belum ada yang bisa dijadikan ebook.');
    const b = E.blank(a.meta), parts = split(box, a.meta.title);
    for (const c of parts) { await E.images(b, c.box); E.addChapter(b, c.title || 'Tanpa judul', c.box); }
    if (a.cover) E.setCover(b, a.cover);
    const x = await taruh(n, name + '.epub', await E.save(b));
    toast(`Ebook "${x.name}" dibuat${x.letak}, ${parts.length} bab`); return x;
  } finally { t.close(); }
}
export async function newBook(parent) {
  const a = await askMeta('', {}, 'Ebook baru'); if (!a) return;
  const b = E.blank(a.meta), box = h('div', null, P('Bab 1', 'h1'), h('p', null, h('br'))); E.addChapter(b, 'Bab 1', box); if (a.cover) E.setCover(b, a.cover);
  const n = await createFile(parent ?? undefined, a.meta.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.epub', await E.save(b)); changed();
  await (await import('./ebook.js')).open(n, true);
}

/* ---------- ebook menjadi format lain ---------- */
async function whole(b, pics = true) {
  const D = document.implementation.createHTMLDocument(''), out = D.createElement('div'); // dokumen pasif: gambarnya tidak ikut dimuat
  for (const [i, s] of b.spine.entries()) {
    const d = E.parsePage(await b.files.get(s.path).text()), sec = D.createElement('section'); if (i) sec.style.breakBefore = 'page';
    for (const n of [...d.body.childNodes]) sec.append(D.importNode(n, true)); E.tidy(sec);
    for (const g of sec.querySelectorAll('img')) { const p = E.join(s.path, g.getAttribute('src') || ''), f = b.files.get(p); if (f && pics) g.setAttribute('src', await dataUrl(new Blob([f], { type: E.TYPES[p.split('.').pop().toLowerCase()] || '' }))); else g.remove(); }
    for (const g of sec.querySelectorAll('svg')) { const q = g.querySelector('image'), p = q && E.join(s.path, q.getAttribute('href') || q.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || ''), f = p && b.files.get(p); if (f && pics) g.replaceWith(h('img', { src: await dataUrl(new Blob([f], { type: E.TYPES[p.split('.').pop().toLowerCase()] || '' })), alt: '' })); }
    for (const x of sec.querySelectorAll('a[href]')) if (!/^(https?|mailto):/i.test(x.getAttribute('href'))) x.replaceWith(...x.childNodes);
    out.append(sec);
  }
  return out;
}
export const FORMATS = [['epub', 'Ebook EPUB (.epub)', 'book-open'], ['docx', 'Dokumen Word (.docx)', 'file-text'], ['pdf', 'Cetak atau simpan PDF', 'printer'], ['html', 'Halaman web (.html)', 'file'], ['txt', 'Teks biasa (.txt)', 'sticky-note']];
export async function fromEpub(b, node, to) {
  const name = splitExt(node.name)[0], t = toast('Mengubah ebook…', { sticky: true });
  try {
    if (to === 'epub') { const x = await taruh(node, name + '.epub', await E.save(b)); toast(`"${x.name}" dibuat${x.letak}`, { action: 'Buka', run: () => bukaHasil(x) }); return x; }
    const w = await whole(b, to !== 'txt');
    if (to === 'pdf') return printHTML(b.meta.title, E.CSS + '@page{size:A5;margin:16mm}body{font:11pt/1.55 Georgia,serif;margin:0}', w);
    let blob;
    if (to === 'docx') { w.querySelectorAll('section').forEach((s, i) => s.replaceWith(...(i ? [h('div', { 'data-pb': '1' })] : []), ...s.childNodes)); const [{ fromHtml }, { toOffice }] = await Promise.all([import('./doc.js'), import('./convert.js')]); blob = (await toOffice('doc', fromHtml(w.innerHTML), name)).blob; }
    if (to === 'html') blob = new Blob([`<!doctype html><html lang="${b.meta.lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${b.meta.title.replace(/[<&]/g, ' ')}</title><style>${E.CSS}body{max-width:42em;margin:2em auto;padding:0 1em}</style>${w.innerHTML}</html>`], { type: 'text/html' });
    if (to === 'txt') { w.querySelectorAll('br').forEach((x) => x.replaceWith('\n')); w.querySelectorAll('p,h1,h2,h3,h4,li,tr,blockquote,div,section').forEach((x) => x.append('\n')); w.querySelectorAll('td').forEach((x) => x.append('\t')); blob = new Blob([w.textContent.replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n']); }
    const x = await taruh(node, name + '.' + to, blob); toast(`"${x.name}" dibuat${x.letak}`, { action: 'Unduh', run: () => download(blob, x.name) }); return x;
  } finally { t.close(); }
}
