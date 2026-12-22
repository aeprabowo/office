// Pengolah dokumen.
import * as T from '../vendor/doc.js';
import { h, guard, pickFiles, shrinkImage, printHTML, script, download, isPhone, toast } from './core.js';
import { FileSession } from './session.js';
import { attach } from './ai-panel.js';
import { docTools } from './doc-tools.js';
import { check as checkFonts } from './fonts.js';
import { toHtml } from './ai-format.js';

export const PAPERS = { A4: [210, 297], F4: [215, 330], Letter: [216, 279], Legal: [216, 356], A5: [148, 210] };
export const PAGE = { size: 'A4', land: false, m: [25, 25, 25, 25], font: 'Arial', pt: 11 };
// Pilihan halaman lain: hf font judul, hc warna judul, bg warna kertas, bd garis tepi, hd kepala, ft kaki, num nomor halaman

const Break = T.Node.create({
  name: 'pageBreak', group: 'block', atom: true, selectable: true,
  parseHTML: () => [{ tag: 'div[data-pb]' }],
  renderHTML: () => ['div', { 'data-pb': '1', style: 'page-break-after: always' }],
});
const Tab = T.Extension.create({
  name: 'tabKey', priority: 10,
  addKeyboardShortcuts() { return { Tab: () => (this.editor.isActive('table') || this.editor.isActive('listItem') ? false : this.editor.commands.insertContent('\t')) }; },
});
const px = (v) => (parseFloat(v) > 0 ? parseFloat(v) * (/px/.test(v) ? 0.75 : /in$/.test(v) ? 72 : /cm$/.test(v) ? 28.35 : 1) : null);
const st = (css, prop, unit = 'pt') => ({ default: null, parseHTML: (e) => (unit ? px(e.style[prop]) : e.style[prop] || null), renderHTML: (a) => (a[css] == null ? {} : { style: `${prop.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}:${a[css]}${unit}` }) });
/** Jarak baris, jarak paragraf, indentasi, dan warna latar paragraf serta sel. */
const Para = T.Extension.create({
  name: 'paraStyle',
  addGlobalAttributes: () => [
    { types: ['paragraph', 'heading'], attributes: { lh: st('lh', 'lineHeight', ''), ind: st('ind', 'marginLeft'), fi: st('fi', 'textIndent'), sb: st('sb', 'marginTop'), sa: { ...st('sa', 'marginBottom'), parseHTML: (e) => (e.style.marginBottom ? parseFloat(px(e.style.marginBottom)) || 0 : null) }, pbg: st('pbg', 'backgroundColor', '') } },
    { types: ['tableCell', 'tableHeader'], attributes: { cbg: st('cbg', 'backgroundColor', '') } },
  ],
});
const Note = T.Node.create({
  name: 'note', group: 'inline', inline: true, atom: true,
  addAttributes: () => ({ text: { default: '', parseHTML: (e) => e.getAttribute('data-note'), renderHTML: (a) => ({ 'data-note': a.text, title: a.text }) } }),
  parseHTML: () => [{ tag: 'sup[data-note]' }], renderHTML: ({ HTMLAttributes }) => ['sup', HTMLAttributes],
});
const Toc = T.Node.create({
  name: 'toc', group: 'block', atom: true,
  addAttributes: () => ({ items: { default: [], parseHTML: (e) => { try { return JSON.parse(e.getAttribute('data-toc')); } catch { return []; } }, renderHTML: (a) => ({ 'data-toc': JSON.stringify(a.items) }) } }),
  parseHTML: () => [{ tag: 'div[data-toc]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', HTMLAttributes, ['p', ['strong', 'Daftar isi']], ...node.attrs.items.map(([l, t]) => ['p', { style: `margin-left:${(l - 1) * 18}pt;margin-bottom:2pt` }, t])],
});
const Comment = T.Mark.create({
  name: 'komentar', inclusive: false,
  addAttributes: () => Object.fromEntries(['id', 'text', 'at'].map((k) => [k, { default: '', parseHTML: (e) => e.getAttribute('data-k-' + k), renderHTML: (a) => ({ ['data-k-' + k]: a[k], ...(k === 'text' ? { title: a.text } : {}) }) }])),
  parseHTML: () => [{ tag: 'span[data-k-id]' }], renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
});
export const headings = (doc) => { const l = []; doc.descendants((n, pos) => { if (n.type.name === 'heading' && n.textContent.trim()) l.push([n.attrs.level, n.textContent.trim(), pos]); return !n.isTextblock; }); return l; };
/** Samakan daftar isi dengan judul terbaru. */
export function syncToc(ed) {
  const items = headings(ed.state.doc).map(([l, t]) => [l, t]), tr = ed.state.tr; let hit = false;
  ed.state.doc.descendants((n, pos) => { if (n.type.name === 'toc') { if (JSON.stringify(n.attrs.items) !== JSON.stringify(items)) { tr.setNodeMarkup(pos, null, { items }); hit = true; } } return !n.isTextblock; });
  if (hit) ed.view.dispatch(tr);
}
function make(el, contentData, editable, extra = {}) {
  return new T.Editor({
    element: el, editable, content: contentData || '<p></p>',
    extensions: [
      T.StarterKit.configure({ link: { openOnClick: !editable, autolink: true, defaultProtocol: 'https' } }), T.TableKit.configure({ table: { resizable: !!editable && !isPhone() } }),
      T.Image.extend({ addAttributes() { return { ...this.parent?.(), width: { default: null, parseHTML: (e) => e.getAttribute('width') || null, renderHTML: (a) => (a.width ? { width: a.width } : {}) } }; } }).configure({ allowBase64: true }),
      T.TextAlign.configure({ types: ['heading', 'paragraph'] }), T.TextStyleKit, T.Highlight.configure({ multicolor: true }), T.TaskList, T.TaskItem.configure({ nested: true }), T.Subscript, T.Superscript, T.CharacterCount, Break, Tab, Para, Note, Toc, Comment,
      ...(editable ? [T.Placeholder.configure({ placeholder: 'Mulai menulis…' })] : []),
    ],
    editorProps: { attributes: { 'aria-label': 'Isi dokumen', spellcheck: 'false' } },
    ...extra,
  });
}
const paperDims = (p) => { const [a, b] = PAPERS[p.size] || PAPERS.A4; return p.land ? [b, a] : [a, b]; };
function dress(paper, p) {
  const [w, hh] = paperDims(p);
  Object.entries({ '--pw': w + 'mm', '--ph': hh + 'mm', '--mt': p.m[0] + 'mm', '--mr': p.m[1] + 'mm', '--mb': p.m[2] + 'mm', '--ml': p.m[3] + 'mm', '--df': `"${p.font}"`, '--dz': p.pt + 'pt', '--hf': `"${p.hf || p.font}"`, '--hc': p.hc || 'inherit', '--pbg': p.bg || '#fff', '--pbd': p.bd ? '1.5px solid ' + p.bd : '0' }).forEach(([k, v]) => paper.style.setProperty(k, v));
}
export const parse = (t) => { const d = typeof t === 'string' ? JSON.parse(t || '{}') : t; return { page: { ...PAGE, ...d.page }, content: d.content }; };

const BASE_CSS = (p) => `body{font-family:"${p.font}",Arial,sans-serif;font-size:${p.pt}pt;line-height:1.5;color:#111}p{margin:0 0 6pt}h1,h2,h3{font-family:"${p.hf || p.font}",Arial,sans-serif;color:${p.hc || '#111'}}h1{font-size:20pt;margin:14pt 0 6pt}h2{font-size:16pt;margin:12pt 0 5pt}h3{font-size:13pt;margin:10pt 0 4pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #888;padding:3pt 5pt;vertical-align:top}th{background-color:#eef1f0;text-align:left}td p,th p{margin:0}blockquote{border-left:3px solid #bbb;margin-left:0;padding-left:10pt;color:#444}`;
/** HTML untuk cetak dan ekspor: catatan kaki diberi nomor dan daftarnya ditaruh di akhir. */
function finalHtml(html) {
  const b = new DOMParser().parseFromString(html, 'text/html').body, l = [...b.querySelectorAll('sup[data-note]')];
  l.forEach((s, i) => { s.textContent = String(i + 1); s.removeAttribute('title'); });
  if (l.length) { b.append(b.ownerDocument.createElement('hr')); l.forEach((s, i) => { const p = b.ownerDocument.createElement('p'); p.style.cssText = 'font-size:9pt;margin-bottom:2pt'; const n = b.ownerDocument.createElement('sup'); n.textContent = String(i + 1); p.append(n, ' ' + s.dataset.note); b.append(p); }); }
  return b;
}
const NUM = { bt: ['bottom', 'center'], br: ['bottom', 'right'], tr: ['top', 'right'], tc: ['top', 'center'] };
export async function exportDocx(data, name, blobOnly) {
  const d = parse(data), D = await import('../vendor/docx.js'), { Document, Packer, PageOrientation, htmlToContent } = D, pg = d.page;
  const ed = make(h('div'), d.content, false), html = finalHtml(ed.getHTML()).innerHTML.replace(/<div data-pb="1"[^>]*><\/div>/g, '<p style="page-break-after:always"></p>');
  ed.destroy();
  const [w, hh] = (PAPERS[d.page.size] || PAPERS.A4), tw = (mm) => Math.round(mm * 56.693), m = d.page.m;
  const innerPx = ((d.page.land ? hh : w) - m[1] - m[3]) * 3.78;
  const num = NUM[pg.num], al = (k) => ({ center: D.AlignmentType.CENTER, right: D.AlignmentType.RIGHT }[k] || D.AlignmentType.CENTER), run = (o) => new D.TextRun({ font: pg.font, size: 18, color: '555555', ...o });
  const band = (side, text) => { const l = []; if (text) l.push(new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [run({ text })] })); if (num?.[0] === side) l.push(new D.Paragraph({ alignment: al(num[1]), children: [run({ children: [D.PageNumber.CURRENT] })] })); return l; };
  const top = band('top', pg.hd), bot = band('bottom', pg.ft), hex = (x) => x.slice(1).toUpperCase(), line = pg.bd && { style: D.BorderStyle.SINGLE, size: 8, space: 24, color: hex(pg.bd) };
  const doc = new Document({
    ...(pg.bg ? { background: { color: hex(pg.bg) } } : {}),
    styles: { default: { document: { run: { font: d.page.font, size: d.page.pt * 2, language: { value: 'id-ID' } }, paragraph: { spacing: { line: 360, lineRule: 'auto', after: 120 } } }, ...Object.fromEntries([20, 16, 13].map((z, i) => ['heading' + (i + 1), { run: { size: z * 2, bold: true, color: hex(pg.hc || '#111111'), font: pg.hf || pg.font }, paragraph: { spacing: { before: 240 - i * 40, after: 100 } } }])) } },
    sections: [{ properties: { page: { size: { width: tw(w), height: tw(hh), orientation: d.page.land ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT }, margin: { top: tw(m[0]), right: tw(m[1]), bottom: tw(m[2]), left: tw(m[3]) }, ...(line ? { borders: { pageBorderTop: line, pageBorderBottom: line, pageBorderLeft: line, pageBorderRight: line } } : {}) } }, ...(top.length ? { headers: { default: new D.Header({ children: top }) } } : {}), ...(bot.length ? { footers: { default: new D.Footer({ children: bot }) } } : {}), children: [...htmlToContent(html, { stylesheet: BASE_CSS(d.page).replace(/^body\{.*?\}p\{.*?\}/, ''), maxImageWidth: Math.round(innerPx) })] }],
  });
  const b = await Packer.toBlob(doc);
  if (blobOnly) return b;
  download(b, name + '.docx');
}
export async function fromDocx(buf) {
  await script('mammoth.js');
  const M = window.mammoth, al = { center: 'MejaTengah', right: 'MejaKanan', both: 'MejaRata', justify: 'MejaRata' };
  const r = await M.convertToHtml({ arrayBuffer: buf }, {
    ignoreEmptyParagraphs: false,
    transformDocument: M.transforms.paragraph((p) => (al[p.alignment] && !/heading|title|list/i.test(p.styleId || '') && !p.numbering ? { ...p, styleId: al[p.alignment], styleName: al[p.alignment] } : p)),
    styleMap: ["p[style-name='MejaTengah'] => p.center:fresh", "p[style-name='MejaKanan'] => p.right:fresh", "p[style-name='MejaRata'] => p.justify:fresh", "p[style-name='Title'] => h1:fresh", 'u => u', "br[type='page'] => hr"],
  });
  const dom = new DOMParser().parseFromString(r.value, 'text/html');
  for (const a of ['center', 'right', 'justify']) dom.querySelectorAll('p.' + a).forEach((p) => { p.style.textAlign = a; });
  const ed = make(h('div'), dom.body.innerHTML, false), content = ed.getJSON();
  ed.destroy();
  return { data: { v: 1, page: PAGE, content }, notes: r.messages.filter((m) => m.type === 'warning') };
}
/** Halaman yang hanya dibaca, untuk pratinjau. */
export function preview(data) { const d = parse(data), el = h('div.paper'); dress(el, d.page); make(el, d.content, false); return el; }
/** HTML menjadi isi file dokumen. */
export function fromHtml(html) {
  const ed = make(h('div'), html, false), content = ed.getJSON();
  ed.destroy();
  return { v: 1, page: PAGE, content };
}
/** Isi dokumen sebagai Markdown ringkas untuk dibaca AI. */
function toText(n, pre = '') {
  const kids = n.content || [], all = (sep) => kids.map((k) => toText(k, pre)).join(sep);
  switch (n.type) {
    case 'text': return n.text;
    case 'hardBreak': return '\n';
    case 'image': return '[gambar]';
    case 'note': return `[catatan kaki: ${n.attrs.text}]`;
    case 'toc': return '[daftar isi]';
    case 'heading': return '#'.repeat(n.attrs.level) + ' ' + all('');
    case 'paragraph': case 'codeBlock': return all('');
    case 'bulletList': case 'taskList': return kids.map((k) => `${pre}- ${toText(k, pre + '  ')}`).join('\n');
    case 'orderedList': return kids.map((k, i) => `${pre}${i + 1}. ${toText(k, pre + '  ')}`).join('\n');
    case 'listItem': case 'taskItem': case 'tableCell': case 'tableHeader': return all(n.type.startsWith('table') ? ' ' : '\n');
    case 'tableRow': return `| ${all(' | ')} |`;
    case 'table': return kids.map((k, i) => toText(k) + (i ? '' : '\n|' + ' --- |'.repeat(k.content.length))).join('\n');
    default: return all('\n\n');
  }
}
const AI_ACTS = [['Lanjutkan tulisan', 'Lanjutkan tulisan ini dari bagian terakhir dengan gaya yang sama. Tulis lanjutannya saja.'], ['Perbaiki ejaan dan tata bahasa', 'Perbaiki ejaan, tanda baca, dan tata bahasa teks ini sesuai EYD. Jangan mengubah makna. Tulis hasil lengkapnya saja.'], ['Buat lebih formal', 'Tulis ulang teks ini dengan bahasa resmi yang sopan dan jelas. Tulis hasilnya saja.'], ['Persingkat', 'Persingkat teks ini kira-kira menjadi separuhnya tanpa membuang hal penting. Tulis hasilnya saja.'], ['Kembangkan', 'Kembangkan teks ini agar lebih lengkap dan runtut. Tulis hasilnya saja.'], ['Ringkas isi', 'Ringkas isi teks ini menjadi poin-poin penting.'], ['Terjemahkan ke Inggris', 'Terjemahkan teks ini ke bahasa Inggris. Pertahankan susunannya. Tulis hasilnya saja.'], ['Tulis draf tentang…', 'Tulis draf dokumen lengkap tentang:']];
/** Cetak atau simpan PDF. Kepala, kaki, dan nomor halaman memakai kotak margin CSS. */
function printDoc(ed, page, title) {
  const [w, hh] = paperDims(page), q = (t) => JSON.stringify(String(t)), num = NUM[page.num], box = { top: [], bottom: [] };
  if (page.hd) box.top.push(['center', q(page.hd)]); if (page.ft) box.bottom.push(['center', q(page.ft)]);
  if (num) { const same = box[num[0]].find((x) => x[0] === num[1]); if (same) same[1] += ' "  ·  " counter(page)'; else box[num[0]].push([num[1], 'counter(page)']); }
  const bands = Object.entries(box).flatMap(([s, l]) => l.map(([a, c]) => `@${s}-${a}{content:${c};font:9pt "${page.font}",Arial;color:#555}`)).join('');
  printHTML(title, `@page{size:${w}mm ${hh}mm;margin:${page.m.map((v) => v + 'mm').join(' ')};${bands}}${BASE_CSS(page)}body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}${page.bg ? `html{background:${page.bg}}` : ''}${page.bd ? `body::before{content:"";position:fixed;inset:-12mm;border:1.5px solid ${page.bd}}` : ''}p{min-height:1.5em;white-space:pre-wrap}tr,img{break-inside:avoid}h1,h2,h3{break-after:avoid}img{max-width:100%}ul[data-type=taskList]{list-style:none;padding-left:4pt}ul[data-type=taskList] li{display:flex;gap:6pt}hr{border:0;border-top:1px solid #888}`, finalHtml(ed.getHTML()));
}
export async function open(node) {
  const s = new FileSession(node, { icon: 'file-text', color: '#2f6bd0', w: 1180, h: 740 });
  let page = { ...PAGE };
  const paper = h('div.paper'), scroll = h('div.docscroll', null, paper), foot = h('div.dfoot'), body = h('div.docmain', null, scroll);
  const d = parse(await s.text());
  page = d.page; dress(paper, page);
  let paint = () => {}, count = () => {};
  const ed = make(paper, d.content, true, { onUpdate: () => { if (!s.loading) s.touch(); count(); }, onTransaction: () => paint() });
  const pack = () => JSON.stringify({ v: 1, page, content: ed.getJSON() });
  s.read = pack; s.last = pack();
  s.load = (t) => { const x = parse(t); page = x.page; tools.dress(); const at = ed.state.selection.from; ed.commands.setContent(x.content || '', { emitUpdate: false }); try { ed.commands.setTextSelection(Math.min(at, ed.state.doc.content.size)); } catch { /* posisi lama sudah tidak ada */ } };
  s.destroy = () => { tools.stop(); ed.destroy(); };
  const addImage = async (files) => { for (const f of files) { const i = await shrinkImage(f); ed.chain().focus().setImage({ src: i.src, width: Math.min(i.w, 560) }).run(); } };
  const print = () => { syncToc(ed); printDoc(ed, page, s.win.title); };
  s.more = () => [
    { label: 'Atur halaman', icon: 'file-cog', run: () => tools.setup() },
    { label: 'Cetak atau simpan PDF', icon: 'printer', key: 'Ctrl+P', run: print },
    { label: 'Unduh sebagai Word', icon: 'download', run: () => { syncToc(ed); return exportDocx(JSON.parse(pack()), s.win.title); } },
  ];
  const tools = docTools({ s, ed, paper, scroll, body, foot, print, T, headings: () => headings(ed.state.doc), syncToc: () => syncToc(ed), dims: () => paperDims(page), addImage: async () => addImage(await pickFiles('image/*', true)),
    page: () => page, setPage: (o) => { page = { ...page, ...o }; tools.dress(); s.touch(); }, redress: () => dress(paper, page), docWith: (content) => ({ v: 1, page, content }) });
  paint = tools.paint; count = tools.count;
  paper.addEventListener('paste', guard(async (e) => { const f = [...e.clipboardData.files].filter((x) => x.type.startsWith('image/')); if (f.length && !e.clipboardData.types.includes('text/html')) { e.preventDefault(); e.stopPropagation(); await addImage(f); } }), true);
  paper.addEventListener('drop', guard(async (e) => { const f = [...e.dataTransfer.files].filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); e.stopPropagation(); await addImage(f); } }), true);
  s.win.body.append(h('div.doc', null, tools.ribbon, body, foot));
  scroll.addEventListener('mousedown', (e) => { if (e.target === scroll) { e.preventDefault(); ed.commands.focus('end'); } });
  const used = new Set([page.font, page.hf || '']); ed.state.doc.descendants((n) => n.marks.forEach((m) => m.attrs.fontFamily && used.add(m.attrs.fontFamily))); checkFonts([...used]);
  const words = (t) => (t.match(/\S+/g) || []).length.toLocaleString('id-ID') + ' kata';
  const put = (html, at) => { // satu paragraf pendek disisipkan di dalam baris, bukan sebagai paragraf baru
    const one = /^<p>((?:(?!<\/?p>)[\s\S])*)<\/p>$/.exec(html);
    ed.chain().focus().insertContentAt(at, one && typeof at === 'object' ? one[1] : html, { updateSelection: true }).run();
  };
  attach(s.win, {
    rules: 'Tulis hasil dalam Markdown sederhana: judul #, daftar, tabel, tebal, miring. Jangan membungkus hasil dengan ```.',
    hint: 'Misalnya: buatkan pembuka surat ini…',
    actions: AI_ACTS,
    source: () => { const { from, to, empty } = ed.state.selection; if (!empty) { const t = ed.state.doc.textBetween(from, to, '\n', ' '); return { title: 'Teks yang dipilih pengguna', text: t, note: 'Membaca pilihan: ' + words(t) }; } const t = ed.isEmpty ? '' : toText(ed.getJSON()); return { title: 'Isi dokumen', text: t, note: t ? 'Membaca seluruh dokumen: ' + words(t) : 'Dokumen masih kosong' }; },
    apply: (t) => {
      const html = toHtml(t), { empty } = ed.state.selection, blank = ed.isEmpty;
      const all = { label: 'Ganti seluruh isi', icon: 'file-text', run: () => { ed.chain().focus().setContent(html, { emitUpdate: true }).run(); toast('Isi dokumen diganti', { action: 'Urungkan', run: () => ed.commands.undo() }); } };
      return blank ? [{ ...all, label: 'Masukkan ke dokumen' }] : [
        !empty && { label: 'Ganti pilihan', run: () => { const { from, to } = ed.state.selection; put(html, { from, to }); } },
        { label: 'Sisipkan di kursor', icon: 'plus', run: () => put(html, ed.state.selection.to) },
        { label: 'Tambah di akhir', icon: 'chevron-down', run: () => put(html, ed.state.doc.content.size) },
        empty && all].filter(Boolean);
    },
  });
  count(); paint();
  if (!isPhone()) ed.commands.focus('start');
  return ed;
}
