// Mengubah jawaban AI (Markdown atau blok JSON) menjadi isi dokumen, sel, atau slide.
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function inline(s) {
  const keep = [];
  s = esc(s).replace(/`([^`]+)`/g, (_, x) => `\u0001${keep.push(x) - 1}\u0001`);
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*(?=\S)([\s\S]+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^\w*])\*(?=[^\s*])([^*]+?)\*(?![\w*])/g, '$1<em>$2</em>').replace(/(^|\W)_(?=\S)([^_]+?)_(?!\w)/g, '$1<em>$2</em>').replace(/~~([^~]+)~~/g, '<s>$1</s>');
  return s.replace(/&lt;br\s*\/?&gt;/gi, '<br>').replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${keep[i]}</code>`);
}
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((x) => x.trim().replace(/\\\|/g, '|'));
const isRule = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l || '');
const ITEM = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/;
/** Markdown sederhana menjadi HTML. Semua teks dibersihkan dulu, jadi HTML dari AI tidak pernah dijalankan. */
export function toHtml(md) {
  const L = md.replace(/\r/g, '').split('\n'), out = [];
  let i = 0;
  const list = (ind) => {
    const kind = /\d/.test(ITEM.exec(L[i])[2]) ? 'ol' : 'ul', li = [];
    while (i < L.length) {
      const m = ITEM.exec(L[i]);
      if (!m) { if (!L[i].trim() && ITEM.test(L[i + 1] || '')) { i++; continue; } break; }
      const n = m[1].replace(/\t/g, '  ').length;
      if (n < ind) break;
      if (n > ind + 1 && li.length) { li[li.length - 1] += list(n); continue; }
      if ((/\d/.test(m[2]) ? 'ol' : 'ul') !== kind) break;
      li.push(`<p>${inline(m[3].replace(/^\[[ xX]\]\s+/, ''))}</p>`); i++;
    }
    return `<${kind}>${li.map((x) => `<li>${x}</li>`).join('')}</${kind}>`;
  };
  while (i < L.length) {
    const l = L[i];
    let m;
    if (!l.trim()) i++;
    else if (/^\s*```/.test(l)) { const a = []; while (++i < L.length && !/^\s*```/.test(L[i])) a.push(L[i]); i++; out.push(`<pre><code>${esc(a.join('\n'))}</code></pre>`); }
    else if ((m = /^\s*(#{1,6})\s+(.*?)\s*#*$/.exec(l))) { const n = Math.min(3, m[1].length); out.push(`<h${n}>${inline(m[2].replace(/\*\*/g, ''))}</h${n}>`); i++; }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push('<hr>'); i++; }
    else if (l.includes('|') && isRule(L[i + 1])) {
      const row = (a, t) => `<tr>${a.map((c) => `<${t}><p>${inline(c)}</p></${t}>`).join('')}</tr>`, h = cells(l), r = [row(h, 'th')];
      for (i += 2; i < L.length && L[i].includes('|'); i++) { const c = cells(L[i]); r.push(row(h.map((_, k) => c[k] || ''), 'td')); }
      out.push(`<table><tbody>${r.join('')}</tbody></table>`);
    } else if (ITEM.test(l)) out.push(list(ITEM.exec(l)[1].replace(/\t/g, '  ').length));
    else if (/^\s*>/.test(l)) { const a = []; while (i < L.length && /^\s*>/.test(L[i])) a.push(L[i++].replace(/^\s*>\s?/, '')); out.push(`<blockquote><p>${a.map(inline).join('<br>')}</p></blockquote>`); }
    else { const a = [l.trim()]; while (++i < L.length && L[i].trim() && !/^\s*(#{1,6}\s|```|>)/.test(L[i]) && !ITEM.test(L[i]) && !(L[i].includes('|') && isRule(L[i + 1]))) a.push(L[i].trim()); out.push(`<p>${a.map(inline).join('<br>')}</p>`); }
  }
  return out.join('');
}
export const toNodes = (md) => [...new DOMParser().parseFromString(toHtml(md), 'text/html').body.childNodes].map((n) => document.importNode(n, true));
export const plain = (md) => { const b = new DOMParser().parseFromString(toHtml(md).replace(/<br>/g, '\n').replace(/<\/t[dh]>(?=<t)/g, '\t</td>').replace(/<\/(p|h\d|tr|pre)>/g, '$&\n'), 'text/html').body; return b.textContent.replace(/\n\t/g, '\t').replace(/\n{3,}/g, '\n\n').trim(); };

/* ---------- blok JSON ---------- */
function blocks(text) {
  const out = [];
  for (const m of [...text.matchAll(/```[a-z]*\s*\n([\s\S]*?)(?:```|$)/gi), [0, text]]) { try { out.push([JSON.parse(m[1].trim()), m[0]]); } catch { /* bukan JSON */ } }
  return out;
}
const okCell = (x) => x == null || ['string', 'number', 'boolean'].includes(typeof x);
/** Isi sel: {start:{r,c}, rows, rest}. rest adalah penjelasan di luar blok. */
export function cellsOf(text) {
  for (const [d, src] of blocks(text)) {
    const m = /^\$?([A-Z]{1,3})\$?(\d{1,6})/i.exec(d?.mulai || ''), rows = d?.baris;
    if (m && +m[2] && Array.isArray(rows) && rows.length && rows.every((r) => Array.isArray(r) && r.every(okCell))) return { start: { r: m[2] - 1, c: colNo(m[1]) }, rows, rest: src ? text.replace(src, '').trim() : '' };
  }
  const L = text.split('\n'), i = L.findIndex((l, k) => l.includes('|') && isRule(L[k + 1]));
  if (i < 0) return null;
  const rows = [cells(L[i])];
  for (let k = i + 2; k < L.length && L[k].includes('|'); k++) rows.push(cells(L[k]).map((x) => { const y = x.replace(/\*\*/g, ''); return /^-?\d+(\.\d+)?$/.test(y) && !/^0\d/.test(y) ? +y : y; }));
  return { start: null, rows, rest: null };
}
export const colNo = (s) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const colName = (n) => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
export const a1 = (r, c) => colName(c) + (r + 1);
/** Slide: [{judul, poin, catatan, jenis}] */
export function slidesOf(text) {
  for (const [d, src] of blocks(text)) {
    const a = Array.isArray(d) ? d : Array.isArray(d?.slide) ? d.slide : null;
    if (a?.length && a.every((s) => s && typeof s.judul === 'string')) return { slides: a.map((s) => ({ judul: s.judul, jenis: s.jenis === 'judul' ? 'judul' : 'isi', poin: (Array.isArray(s.poin) ? s.poin : s.poin ? [s.poin] : []).map(String), catatan: String(s.catatan || '') })), rest: src ? text.replace(src, '').trim() : '' };
  }
  return null;
}
export const FORMAT_CELLS = 'Bila diminta mengisi atau mengubah sel, tulis tepat satu blok seperti ini, diawali penjelasan singkat:\n```json\n{"mulai":"B2","baris":[["Nama","Jumlah"],["Kertas",10],["Total","=SUM(C3:C3)"]]}\n```\n"mulai" adalah sel kiri atas. Pakai null untuk sel yang tidak diubah. Rumus diawali tanda =, memakai nama fungsi Inggris dan pemisah koma. Tulis angka tanpa titik ribuan.';
export const FORMAT_SLIDES = 'Bila diminta membuat atau mengubah slide, tulis tepat satu blok seperti ini, tanpa teks lain:\n```json\n[{"jenis":"judul","judul":"Judul presentasi","poin":["Subjudul"],"catatan":""},{"judul":"Judul slide","poin":["Poin singkat","Poin singkat"],"catatan":"Kalimat untuk pembicara"}]\n```\nSetiap slide paling banyak 6 poin, setiap poin paling banyak 14 kata, tanpa tanda Markdown.';
