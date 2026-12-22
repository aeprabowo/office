// Pita alat, penggaris, garis besar, pencarian, dan surat massal untuk pengolah dokumen.
import { h, icon, btn, menu, guard, dialog, promptBox, field, get, read, createFile, toast, isPhone, splitExt, bus } from './core.js';
import { ribbon, fileMenu, fileTab, pickColor, COLORS, readClip, shortcuts } from './ribbon.js';
import { picker, clean } from './fonts.js';
import { drawDialog, symbolDialog, canDictate, dictate } from './draw.js';

const STYLES = [['Normal', 0], ['Judul 1', 1], ['Judul 2', 2], ['Judul 3', 3], ['Kutipan', 'q'], ['Kode', 'c']];
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];
export const DOC_THEMES = [
  ['Bawaan', {}], ['Resmi', { font: 'Times New Roman', pt: 12, hf: 'Times New Roman', hc: '#111111' }], ['Melayu', { font: 'Alegreya', pt: 12, hf: 'Alegreya', hc: '#14432f' }],
  ['Modern', { font: 'Calibri', pt: 11, hf: 'Calibri', hc: '#2f6bd0' }], ['Klasik', { font: 'Garamond', pt: 12, hf: 'Garamond', hc: '#8a2323' }], ['Ringkas', { font: 'Arial', pt: 10, hf: 'Arial', hc: '#3b4248' }],
];
const MARGINS = [['Normal', [25, 25, 25, 25]], ['Sempit', [13, 13, 13, 13]], ['Lebar', [25, 50, 25, 50]], ['Skripsi (4-3-3-4)', [40, 30, 30, 40]], ['Surat dinas', [20, 20, 25, 30]]];
const day = (o) => new Date().toLocaleDateString('id-ID', o);

export function docTools(c) {
  const { s, ed, paper, scroll, body, foot, T } = c, ch = () => ed.chain().focus(), is = (n, a) => ed.isActive(n, a);
  const attrs = () => ({ ...ed.getAttributes('paragraph'), ...ed.getAttributes('heading') });
  const para = (o) => ch().updateAttributes('paragraph', o).updateAttributes('heading', o).run();
  const step = (k, d, max = 400) => () => { const v = Math.max(0, Math.min(max, (attrs()[k] || 0) + d)); para({ [k]: v || null }); };
  const curSize = () => parseFloat(ed.getAttributes('textStyle').fontSize) || (is('heading') ? [20, 16, 13][ed.getAttributes('heading').level - 1] : c.page().pt);
  const curFont = () => clean(ed.getAttributes('textStyle').fontFamily) || (is('heading') && c.page().hf) || c.page().font;
  const bump = (d) => () => { const v = curSize(), l = d > 0 ? SIZES.find((x) => x > v) : [...SIZES].reverse().find((x) => x < v); if (l) ch().setFontSize(l + 'pt').run(); };
  const sel = () => { const { from, to } = ed.state.selection; return ed.state.doc.textBetween(from, to, '\n', ' '); };
  const need = (m = 'Pilih teksnya dulu.') => { if (ed.state.selection.empty) throw new Error(m); };

  /* papan klip dan format */
  const paste = async () => {
    const it = await readClip(); if (!it) return;
    for (const i of it) {
      const im = i.types.find((x) => x.startsWith('image/'));
      if (i.types.includes('text/html')) ed.view.pasteHTML(await (await i.getType('text/html')).text());
      else if (im) { const { shrinkImage } = await import('./core.js'), p = await shrinkImage(await i.getType(im)); ch().setImage({ src: p.src, width: Math.min(p.w, 560) }).run(); } else if (i.types.includes('text/plain')) ed.view.pasteText(await (await i.getType('text/plain')).text());
    }
  };
  const pastePlain = async () => { try { ed.view.pasteText(await navigator.clipboard.readText()); } catch { toast('Tekan Ctrl+Shift+V untuk menempel tanpa format.'); } };
  let brush = null;
  const paintFmt = () => {
    if (brush) { brush = null; paper.classList.remove('brush'); return paint(); }
    const { $from } = ed.state.selection, m = ed.state.storedMarks || (ed.state.selection.empty ? $from.marks() : ed.state.doc.nodeAt(ed.state.selection.from)?.marks || $from.marks());
    brush = { marks: m.filter((x) => !['link', 'komentar'].includes(x.type.name)), type: $from.parent.type.name, attrs: { ...$from.parent.attrs } }; paper.classList.add('brush'); paint();
    toast('Format disalin. Blok teks yang mau diubah.');
  };
  const applyBrush = () => {
    if (!brush || ed.state.selection.empty) return;
    const { from, to } = ed.state.selection, tr = ed.state.tr, b = brush; brush = null; paper.classList.remove('brush');
    for (const t of Object.values(ed.schema.marks)) if (!['link', 'komentar'].includes(t.name)) tr.removeMark(from, to, t);
    b.marks.forEach((m) => tr.addMark(from, to, m)); ed.view.dispatch(tr);
    if (ed.state.selection.$from.parent.type.name === b.type) para(b.attrs); else if (b.type === 'heading') ch().setHeading(b.attrs).run(); else if (b.type === 'paragraph') ch().setParagraph().updateAttributes('paragraph', b.attrs).run();
  };
  paper.addEventListener('pointerup', () => setTimeout(applyBrush));
  const recase = (f) => () => { need(); const { from, to } = ed.state.selection, tr = ed.state.tr, l = []; ed.state.doc.nodesBetween(from, to, (n, p) => { if (n.isText) { const a = Math.max(from, p), z = Math.min(to, p + n.nodeSize); l.push([a, z, n.text.slice(a - p, z - p), n.marks]); } }); let prev = ''; for (const [a, z, t, m] of l) { const x = f(t, prev); prev = t; if (x !== t && x.length === t.length) tr.replaceWith(a, z, ed.schema.text(x, m)); } tr.setSelection(T.TextSelection.create(tr.doc, from, to)); ed.view.dispatch(tr); ed.view.focus(); };
  const sortParas = (asc) => () => {
    const { $from, to } = ed.state.selection, d = Math.max(0, $from.sharedDepth(to)), par = $from.node(d), start = $from.start(d); let a = null, z = null; const kids = [];
    par.forEach((n, off) => { const p = start + off; if (p < to && p + n.nodeSize > ed.state.selection.from) { a ??= p; z = p + n.nodeSize; kids.push(n); } });
    if (kids.length < 2) throw new Error('Pilih beberapa baris atau butir daftar dulu.');
    kids.sort((x, y) => (asc ? 1 : -1) * x.textContent.localeCompare(y.textContent, 'id', { numeric: true })); ed.view.dispatch(ed.state.tr.replaceWith(a, z, kids)); ed.view.focus();
  };
  const color = (what) => () => pickColor(COLORS, (x) => (what === 'fg' ? (x ? ch().setColor(x) : ch().unsetColor()) : what === 'hl' ? (x ? ch().setHighlight({ color: x }) : ch().unsetHighlight()) : what === 'p' ? null : ch().setCellAttribute('cbg', x))?.run() ?? para({ pbg: x }), { fg: 'Warna bawaan', hl: 'Tanpa stabilo', p: 'Tanpa warna', cell: 'Tanpa warna' }[what]);

  /* sisipan */
  const link = async () => {
    const cur = ed.getAttributes('link').href || '', { empty } = ed.state.selection, u = h('input.f', { value: cur, placeholder: 'https://…', autofocus: true }), t = h('input.f', { value: '', placeholder: 'Teks tautan' });
    const r = await dialog({ title: 'Tautan', body: h('div', null, field('Alamat', u), empty && !cur && field('Teks yang ditampilkan', t)), buttons: [cur && { label: 'Lepas tautan', value: 'off' }, { label: 'Simpan', value: 'ok', primary: true }].filter(Boolean) });
    if (r === 'off') return ch().extendMarkRange('link').unsetLink().run();
    if (r !== 'ok' || !u.value.trim()) return;
    let v = u.value.trim(); if (/^[^\s@/:]+@[^\s@]+\.\w+$/.test(v)) v = 'mailto:' + v; else if (!/^(https?:|mailto:|tel:)/i.test(v)) v = 'https://' + v;
    if (empty && !cur) ch().insertContent({ type: 'text', text: t.value.trim() || u.value.trim(), marks: [{ type: 'link', attrs: { href: v } }] }).run(); else ch().extendMarkRange('link').setLink({ href: v }).run();
  };
  const tableDialog = async () => {
    const lab = h('p.tpl', null, 'Pilih ukuran'), g = h('div.tgrid'); let R = 0, C = 0;
    const paintG = () => { [...g.children].forEach((b, i) => b.classList.toggle('on', Math.floor(i / 10) < R && i % 10 < C)); lab.textContent = R ? `${R} baris, ${C} kolom` : 'Pilih ukuran'; };
    for (let i = 0; i < 80; i++) { const r = Math.floor(i / 10) + 1, k = i % 10 + 1, on = () => { R = r; C = k; paintG(); }; g.append(h('button', { type: 'button', 'aria-label': `${r} baris, ${k} kolom`, onpointerenter: on, onfocus: on, onclick: () => { g.closest('form').done(); setTimeout(() => ch().insertTable({ rows: r, cols: k, withHeaderRow: true }).run()); } })); }
    await dialog({ title: 'Sisipkan tabel', body: h('div', null, lab, g) });
  };
  const draw = (t) => async () => { const r = await drawDialog(t); if (r) ch().setImage({ src: r.src, width: Math.min(Math.round(r.w / 2.4), 560) }).run(); };
  const caption = (k) => async () => { let n = 0; ed.state.doc.descendants((x) => { if (x.type.name === 'paragraph' && new RegExp('^' + k + ' \\d+[.:]').test(x.textContent)) n++; }); const v = await promptBox(`Keterangan ${k.toLowerCase()}`, '', 'Sisipkan'); if (v) ch().insertContentAt(ed.state.selection.$to.end(Math.min(1, ed.state.selection.$to.depth)) + (ed.state.selection.$to.depth ? 1 : 0), { type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: `${k} ${n + 1}. ${v}`, marks: [{ type: 'italic' }] }] }).run(); };
  const footnote = async (e) => { const v = await promptBox('Catatan kaki', '', 'Sisipkan'); if (v) ch().insertContent({ type: 'note', attrs: { text: v } }).run(); };
  paper.addEventListener('dblclick', guard(async (e) => { const n = e.target.closest?.('sup[data-note]'); if (!n) return; const pos = ed.view.posAtDOM(n, 0), at = [pos, pos - 1].find((p) => ed.state.doc.nodeAt(p)?.type.name === 'note'); if (at == null) return; const v = await promptBox('Ubah catatan kaki', n.dataset.note); if (v) ed.view.dispatch(ed.state.tr.setNodeMarkup(at, null, { text: v })); }));
  const toc = () => { if (!c.headings().length) throw new Error('Belum ada judul. Pakai gaya Judul 1, 2, atau 3 dulu.'); let has = false; ed.state.doc.descendants((n) => { if (n.type.name === 'toc') has = true; }); if (!has) ch().insertContent({ type: 'toc', attrs: { items: [] } }).run(); c.syncToc(); toast(has ? 'Daftar isi diperbarui' : 'Daftar isi disisipkan. Isinya ikut diperbarui saat dicetak.'); };
  const P = (text, o = {}, m = []) => ({ type: 'paragraph', attrs: o, content: text ? [{ type: 'text', text, marks: m }] : [] });
  const cover = (k) => () => {
    const big = [{ type: 'bold' }, { type: 'textStyle', attrs: { fontSize: '30pt', color: k === 'melayu' ? '#14432f' : k === 'warna' ? '#ffffff' : '#111111' } }], b = Array.from({ length: k === 'warna' ? 5 : 8 }, () => P('')), al = { textAlign: k === 'kiri' ? 'left' : 'center' };
    const title = P('JUDUL DOKUMEN', { ...al, ...(k === 'warna' ? { pbg: '#14432f' } : {}) }, big), sub = P('Anak judul atau keterangan singkat', al, [{ type: 'textStyle', attrs: { fontSize: '14pt' } }]);
    ed.chain().focus().insertContentAt(0, [...b, ...(k === 'melayu' ? [{ type: 'horizontalRule' }] : []), title, sub, ...(k === 'melayu' ? [{ type: 'horizontalRule' }] : []), ...b, P('Nama penulis', al, [{ type: 'bold' }]), P('Nama instansi', al), P(day({ year: 'numeric' }), al), { type: 'pageBreak' }]).run(); scroll.scrollTop = 0;
  };
  const textbox = () => ch().insertContent({ type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', attrs: { cbg: '#f3e3b5' }, content: [P('Tulis di kotak ini')] }] }] }).run();
  const tableText = () => { const { $from } = ed.state.selection; for (let i = $from.depth; i > 0; i--) if ($from.node(i).type.name === 'table') { const r = []; $from.node(i).forEach((row) => { const l = []; row.forEach((x) => l.push(x.textContent)); r.push(l); }); return r; } throw new Error('Letakkan kursor di dalam tabel berisi angka dulu.'); };
  const chart = async () => { const v = tableText().map((r) => r.map((x) => { const t = x.replace(/^Rp\s?/i, '').replace(/%$/, '').trim(), n = /^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(t) ? +t.replace(/\./g, '').replace(',', '.') : NaN; return t && Number.isFinite(n) ? n : x; })); const { $from } = ed.state.selection; let end = 0; for (let i = $from.depth; i > 0; i--) if ($from.node(i).type.name === 'table') end = $from.after(i); await (await import('./chart.js')).chartDialog(v, 'col', (src) => { ch().insertContentAt(end, { type: 'image', attrs: { src, width: 560 } }).run(); }); };

  /* halaman */
  const hfDialog = async () => {
    const p = c.page(), a = h('input.f', { value: p.hd || '', maxLength: 120 }), b = h('input.f', { value: p.ft || '', maxLength: 120 }), n = h('select.f', null, [['', 'Tanpa nomor'], ['bt', 'Bawah, tengah'], ['br', 'Bawah, kanan'], ['tr', 'Atas, kanan'], ['tc', 'Atas, tengah']].map(([v, l]) => h('option', { value: v, selected: (p.num || '') === v }, l)));
    if (await dialog({ title: 'Kepala, kaki, dan nomor halaman', body: h('div', null, field('Kepala halaman', a), field('Kaki halaman', b), field('Nomor halaman', n), h('p.mut', null, 'Terlihat saat dicetak, disimpan sebagai PDF, dan diunduh sebagai Word.')), buttons: [{ label: 'Batal' }, { label: 'Simpan', value: true, primary: true }] })) c.setPage({ hd: a.value.trim(), ft: b.value.trim(), num: n.value });
  };
  const setup = async () => {
    const p = c.page(), { PAPERS } = await import('./doc.js'), sz = h('select.f', null, Object.entries(PAPERS).map(([k, [a, b]]) => h('option', { value: k, selected: k === p.size }, `${k} (${a} × ${b} mm)`))), la = h('select.f', null, h('option', { value: '' }, 'Tegak'), h('option', { value: '1', selected: p.land }, 'Mendatar'));
    const m = ['Atas', 'Kanan', 'Bawah', 'Kiri'].map((l, i) => [l, h('input.f', { type: 'number', min: 0, max: 100, value: p.m[i] })]), pt = h('input.f', { type: 'number', min: 6, max: 72, value: p.pt }); let font = p.font; const fp = picker(() => font, (f) => { font = f; fp.paint(); }, 220); fp.paint();
    if (await dialog({ title: 'Atur halaman', body: h('div', null, h('div.two', null, field('Ukuran kertas', sz), field('Arah', la)), h('b', null, 'Margin (mm)'), h('div.two', null, m.map(([l, i]) => field(l, i))), h('div.two', null, h('div.fl', null, h('span', null, 'Font dasar'), fp), field('Ukuran huruf dasar', pt))), buttons: [{ label: 'Batal' }, { label: 'Terapkan', value: true, primary: true }] }))
      c.setPage({ size: sz.value, land: !!la.value, m: m.map(([, i]) => Math.min(100, Math.max(0, +i.value || 0))), pt: Math.min(72, Math.max(6, +pt.value || 11)), font });
  };
  const spacing = async () => {
    const a = attrs(), f = (l, k, hint) => { const i = h('input.f', { type: 'number', step: 'any', value: a[k] ?? '' }); return [k, i, field(l, i, hint)]; }, l = [f('Jarak baris', 'lh', 'Misalnya 1; 1,5; atau 2'), f('Sebelum paragraf (pt)', 'sb'), f('Sesudah paragraf (pt)', 'sa'), f('Indentasi kiri (pt)', 'ind'), f('Baris pertama (pt)', 'fi')];
    if (await dialog({ title: 'Jarak dan indentasi', body: h('div.two', null, l.map((x) => x[2])), buttons: [{ label: 'Batal' }, { label: 'Terapkan', value: true, primary: true }] })) para(Object.fromEntries(l.map(([k, i]) => [k, i.value === '' ? null : k === 'lh' ? String(+i.value) : +i.value])));
  };

  /* cari dan ganti */
  const FK = new T.PluginKey('cari'), F = { q: '', cs: false, i: 0, l: [] };
  const scan = (doc) => { const l = []; if (F.q) { const q = F.cs ? F.q : F.q.toLowerCase(); doc.descendants((n, pos) => { if (!n.isTextblock) return true; let t = n.textBetween(0, n.content.size, '\ufffc', '\ufffc'); if (!F.cs) t = t.toLowerCase(); for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + q.length)) l.push([pos + 1 + i, pos + 1 + i + q.length]); return false; }); } F.l = l; if (F.i >= l.length) F.i = 0; return T.DecorationSet.create(doc, l.map(([a, z], i) => T.Decoration.inline(a, z, { class: i === F.i ? 'hit now' : 'hit' }))); };
  ed.registerPlugin(new T.Plugin({ key: FK, state: { init: () => T.DecorationSet.empty, apply: (tr, v) => (tr.docChanged || tr.getMeta(FK) ? scan(tr.doc) : v) }, props: { decorations: (st) => FK.getState(st) } }));
  let fbar;
  const find = (rep) => {
    if (fbar) { fbar.classList.toggle('rep', !!rep || fbar.classList.contains('rep')); fbar.querySelector('input').focus(); return; }
    const q = h('input.f', { placeholder: 'Cari', 'aria-label': 'Cari' }), r = h('input.f', { placeholder: 'Ganti dengan', 'aria-label': 'Ganti dengan' }), n = h('small');
    const redraw = (jump = true) => { ed.view.dispatch(ed.state.tr.setMeta(FK, 1)); n.textContent = F.q ? (F.l.length ? `${F.i + 1} dari ${F.l.length}` : 'Tidak ada') : ''; if (jump) paper.querySelector('.hit.now')?.scrollIntoView({ block: 'center' }); };
    const go = (d) => { if (F.l.length) F.i = (F.i + d + F.l.length) % F.l.length; redraw(); };
    const one = () => { const m = F.l[F.i]; if (m) { ed.view.dispatch(ed.state.tr.insertText(r.value, ...m)); redraw(); } };
    const every = () => { const k = F.l.length, tr = ed.state.tr; [...F.l].reverse().forEach((m) => tr.insertText(r.value, ...m)); ed.view.dispatch(tr); redraw(false); toast(k ? `${k} teks diganti` : 'Tidak ada yang diganti'); };
    const close = () => { fbar.remove(); fbar = null; F.q = ''; redraw(false); ed.commands.focus(); };
    q.oninput = () => { F.q = q.value; F.i = 0; redraw(); }; q.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey ? -1 : 1); } };
    r.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); one(); } };
    fbar = h('div.fbox', { role: 'search', class: rep ? 'rep' : '', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } } }, h('div', null, q, n, btn('chevron-up', 'Sebelumnya', () => go(-1)), btn('chevron-down', 'Berikutnya', () => go(1)), btn('case-sensitive', 'Bedakan huruf besar', (e) => { F.cs = !F.cs; e.currentTarget.classList.toggle('on', F.cs); redraw(); }), btn('replace', 'Ganti', () => { fbar.classList.toggle('rep'); }), btn('x', 'Tutup pencarian', close)), h('div.frep', null, r, h('button.b', { type: 'button', onclick: one }, 'Ganti'), h('button.b', { type: 'button', onclick: every }, 'Ganti semua')));
    body.append(fbar); const t = sel(); if (t && t.length < 60 && !t.includes('\n')) { q.value = F.q = t; redraw(); } q.focus(); q.select();
  };

  /* komentar */
  const comments = () => { const m = new Map(); ed.state.doc.descendants((n, p) => { const k = n.marks.find((x) => x.type.name === 'komentar'); if (k) { const id = k.attrs.id, o = m.get(id) || { id, text: k.attrs.text, at: k.attrs.at, from: p, quote: '' }; o.quote += n.text || ''; o.to = p + n.nodeSize; m.set(id, o); } }); return [...m.values()]; };
  const addComment = async () => { need('Pilih teks yang mau dikomentari dulu.'); const v = await promptBox('Komentar', '', 'Tambah'); if (v) ch().setMark('komentar', { id: Math.random().toString(36).slice(2), text: v, at: day({ day: 'numeric', month: 'short' }) }).run(); };
  const listComments = async () => {
    const box = h('div.ailist'), go = () => { const l = comments(); box.replaceChildren(...(l.length ? l.map((x) => h('div.cmt', null, h('button', { type: 'button', onclick: () => { box.closest('form').done(); setTimeout(() => ch().setTextSelection({ from: x.from, to: x.to }).scrollIntoView().run()); } }, h('q', null, x.quote.slice(0, 80)), h('span', null, x.text), h('small', null, x.at)), btn('check', 'Selesai, hapus komentar', () => { ed.view.dispatch(ed.state.tr.removeMark(x.from, x.to, ed.schema.marks.komentar)); go(); }))) : [h('p.mut', null, 'Belum ada komentar.')])); };
    go(); await dialog({ title: 'Komentar', body: box, buttons: [{ label: 'Tutup' }] });
  };

  /* surat massal */
  const sheetRows = async (id) => {
    const [{ show }, { blob }] = await Promise.all([import('./xlsx.js'), read(id)]), b = JSON.parse(await blob.text()), sh = b.sheets[b.sheetOrder[0]], rows = [];
    for (const [r, row] of Object.entries(sh.cellData || {})) for (const [k, x] of Object.entries(row || {})) { const st = (typeof x?.s === 'string' ? b.styles?.[x.s] : x?.s) || {}, v = x?.p?.body?.dataStream?.replace(/\r\n$/, '') ?? show(x?.v, st.n?.pattern); if (v !== '') (rows[r] ||= [])[k] = v; }
    // Baris kepala adalah baris pertama yang berisi paling sedikit dua kolom
    const l = rows.filter(Boolean), i = Math.max(0, l.findIndex((r) => r.filter((x) => x).length > 1)), head = l[i] || [];
    return { fields: head.map((x) => String(x || '').trim()), rows: l.slice(i + 1).filter((r) => r.some((x) => x)) };
  };
  const source = async () => {
    const l = (await get('list', { view: 'search', q: '.msheet' })).items.filter((n) => /\.msheet$/i.test(n.name)); if (!l.length) throw new Error('Belum ada spreadsheet. Buat daftar penerima dulu: baris pertama berisi nama kolom, misalnya Nama dan Alamat.');
    let id; const box = h('div.rfind', null, l.map((n) => h('button', { type: 'button', onclick: () => { id = n.id; box.closest('form').done(n); } }, icon('table-2', 17), h('span', null, splitExt(n.name)[0])))), n = await dialog({ title: 'Pilih daftar penerima', body: h('div', null, h('p.mut', null, 'Baris pertama lembar dipakai sebagai nama kolom.'), box) });
    if (!n) return; const d = await sheetRows(n.id); if (!d.rows.length) throw new Error('Lembar pertama spreadsheet itu tidak berisi data.'); c.setPage({ mg: { id: n.id, name: splitExt(n.name)[0] } }); toast(`${d.rows.length} penerima dari ${splitExt(n.name)[0]}`); return d;
  };
  const data = async () => { const g = c.page().mg; if (g) try { return await sheetRows(g.id); } catch { toast('Daftar penerima tidak ditemukan. Pilih ulang.'); } return source(); };
  const addField = async () => { const d = await data(); if (!d) return; const f = d.fields.filter(Boolean), box = h('div.rfind', null, f.map((x) => h('button', { type: 'button', onclick: () => { box.closest('form').done(); setTimeout(() => ch().insertContent(`{{${x}}}`).run()); } }, icon('variable', 17), h('span', null, x)))); await dialog({ title: 'Sisipkan kolom', body: box }); };
  const merged = (d, r) => { const at = (k) => { const i = d.fields.findIndex((f) => f.toLowerCase() === k.trim().toLowerCase()); return i < 0 ? null : String(d.rows[r][i] ?? ''); }, go = (n) => { if (n.type === 'text') { const text = n.text.replace(/\{\{([^{}]+)\}\}/g, (m, k) => at(k) ?? m); return text ? { ...n, text } : null; } return n.content ? { ...n, content: n.content.map(go).filter(Boolean) } : n; }; return go(ed.getJSON()).content; };
  const hasField = () => { if (!/\{\{[^{}]+\}\}/.test(ed.getText())) throw new Error('Sisipkan kolom dulu, misalnya {{Nama}}.'); };
  const preview = async () => { hasField(); const d = await data(); if (!d) return; const { preview: draw } = await import('./doc.js'); let i = 0; const box = h('div.mprev'), n = h('b'), show = () => { n.textContent = `${i + 1} dari ${d.rows.length}`; box.replaceChildren(draw({ page: c.page(), content: { type: 'doc', content: merged(d, i) } })); }; const mv = (k) => () => { i = (i + k + d.rows.length) % d.rows.length; show(); }; show(); await dialog({ title: 'Pratinjau hasil', wide: true, body: h('div', null, h('div.srow', null, btn('chevron-left', 'Sebelumnya', mv(-1)), n, btn('chevron-right', 'Berikutnya', mv(1))), box), buttons: [{ label: 'Tutup' }] }); };
  const finish = async () => { hasField(); const d = await data(); if (!d) return; if (d.rows.length > 500) throw new Error('Paling banyak 500 penerima sekali jalan.'); const out = d.rows.flatMap((_, i) => [...(i ? [{ type: 'pageBreak' }] : []), ...merged(d, i)]); await s.save(); const n = await createFile(s.node.parent, `${s.win.title} (${d.rows.length} surat).mdoc`, JSON.stringify(c.docWith({ type: 'doc', content: out }))); await (await import('./apps.js')).openNode(n); toast(`${d.rows.length} surat dibuat dalam satu dokumen baru`); };

  /* suara */
  let talk = null, stopMic = null;
  const speak = () => { if (!('speechSynthesis' in window)) throw new Error('Browser ini tidak bisa membacakan teks.'); if (talk) { speechSynthesis.cancel(); talk = null; return paint(); } const t = sel() || ed.getText(); if (!t.trim()) throw new Error('Dokumen masih kosong.'); const parts = t.match(/[^.!?\n]+[.!?\n]*/g) || [t]; talk = {}; const me = talk; parts.forEach((x, i) => { const u = new SpeechSynthesisUtterance(x); u.lang = 'id-ID'; const v = speechSynthesis.getVoices().find((y) => /^id/i.test(y.lang)); if (v) u.voice = v; if (i === parts.length - 1) u.onend = () => { if (talk === me) { talk = null; paint(); } }; speechSynthesis.speak(u); }); paint(); };
  const mic = () => { if (stopMic) return stopMic(); if (!canDictate()) throw new Error('Dikte hanya bisa di Chrome atau Edge lewat HTTPS atau localhost.'); stopMic = dictate((t) => { const { $from } = ed.state.selection, b = $from.parent.textBetween(0, $from.parentOffset, ' ', ' '), start = !b || /[.!?]\s*$/.test(b); ed.commands.insertContent((b && !/\s$/.test(b) ? ' ' : '') + (start ? t[0].toUpperCase() + t.slice(1) : t)); }, (err) => { stopMic = null; paint(); if (err) toast(err, { error: true }); }); toast('Silakan bicara. Tekan Dikte lagi untuk berhenti.'); paint(); };
  const stats = () => { const t = ed.getText(), st = ed.storage.characterCount; const secs = Math.ceil(st.words() / 200); dialog({ title: 'Jumlah kata', body: h('dl.info', null, [['Kata', st.words()], ['Huruf dengan spasi', t.length], ['Huruf tanpa spasi', t.replace(/\s/g, '').length], ['Paragraf', (t.match(/[^\n]+/g) || []).length], ['Perkiraan halaman', pages()], ['Lama membaca', secs + ' menit']].flatMap(([a, b]) => [h('dt', null, a), h('dd', null, typeof b === 'number' ? b.toLocaleString('id-ID') : b)])), buttons: [{ label: 'Tutup', primary: true }] }); };
  const ai = (l) => () => s.win.ai(l);

  /* tampilan: zoom, penggaris, garis besar */
  let zoom = 1; const zl = h('span'), zr = h('input', { type: 'range', min: 50, max: 200, step: 10, value: 100, 'aria-label': 'Perbesaran', oninput: () => setZoom(zr.value / 100) });
  const setZoom = (z) => { zoom = Math.min(2, Math.max(0.5, z)); paper.style.zoom = ruler.style.zoom = zoom; zl.textContent = Math.round(zoom * 100) + '%'; zr.value = zoom * 100; };
  const ruler = h('div.ruler', { 'aria-hidden': 'true' }), side = h('nav.outline', { 'aria-label': 'Garis besar', hidden: true });
  scroll.prepend(ruler); body.prepend(side);
  const KR = 'meja-penggaris'; ruler.hidden = localStorage.getItem(KR) === '0';
  const drawRuler = () => { const [w] = c.dims(), m = c.page().m; ruler.style.width = w + 'mm'; ruler.replaceChildren(h('i.out', { style: `left:0;width:${m[3]}mm` }), h('i.out', { style: `right:0;width:${m[1]}mm` }), ...Array.from({ length: Math.floor((w - m[3]) / 10) }, (_, i) => h('u', { style: `left:${m[3] + (i + 1) * 10}mm` }, i + 1)), ...[[3, 'left'], [1, 'right']].map(([k, sd]) => h('b', { title: `Margin ${k === 3 ? 'kiri' : 'kanan'}`, style: `${sd}:${m[k]}mm`, onpointerdown: (e) => { e.preventDefault(); const x0 = e.clientX, v0 = m[k], px = ruler.getBoundingClientRect().width / w; let v = v0; const mv = (q) => { v = Math.round(Math.max(0, Math.min(w / 2 - 15, v0 + (sd === 'left' ? 1 : -1) * (q.clientX - x0) / px))); paper.style.setProperty(sd === 'left' ? '--ml' : '--mr', v + 'mm'); }; const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (v !== v0) { const mm = [...m]; mm[k] = v; c.setPage({ m: mm }); } }; addEventListener('pointermove', mv); addEventListener('pointerup', up); } }))); };
  const drawSide = () => { if (side.hidden) return; const l = c.headings(); side.replaceChildren(h('b', null, 'Garis besar'), ...(l.length ? l.map(([lv, t, pos]) => h('button', { type: 'button', style: `padding-left:${lv * 12}px`, onclick: () => { ch().setTextSelection(pos + 1).run(); ed.view.nodeDOM(pos)?.scrollIntoView({ block: 'start' }); } }, t)) : [h('p.mut', null, 'Beri gaya Judul pada teks supaya muncul di sini.')])); };
  const pages = () => { const [, hh] = c.dims(), m = c.page().m, b = ed.state.doc.content.content.filter((n) => n.type.name === 'pageBreak').length; return Math.max(1 + b, Math.ceil(ed.view.dom.offsetHeight / ((hh - m[0] - m[2]) * 3.78))); };
  const read2 = () => { const on = s.win.el.classList.toggle('reading'); ed.setEditable(!on && !locked); paint(); if (on) toast('Mode baca. Tekan lagi untuk kembali menyunting.', { action: 'Sunting', run: read2 }); };
  let locked = !!c.page().lock;
  const lock = () => { locked = !locked; c.setPage({ lock: locked }); ed.setEditable(!locked); paint(); toast(locked ? 'Dokumen dikunci dari perubahan' : 'Dokumen bisa diubah lagi'); };
  if (locked) ed.setEditable(false);
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());

  /* daftar alat */
  const mk = (n, i, l, key, f = `toggle${n[0].toUpperCase() + n.slice(1)}`) => ({ i, l, key, r: () => ch()[f]().run(), on: () => is(n) });
  const al = (v, l, key) => ({ i: 'align-' + v, l, key, r: () => ch().setTextAlign(v).run(), on: () => ed.isActive({ textAlign: v }) || (v === 'left' && !['center', 'right', 'justify'].some((x) => ed.isActive({ textAlign: x }))) });
  const B = (i, l, r, o = {}) => ({ i, l, r, big: true, ...o }), Mn = (i, l, m, o = {}) => ({ i, l, m, big: true, ...o }), it = (l, i, run, o = {}) => ({ label: l, icon: i, run, ...o });
  const fp = picker(curFont, (f) => ch().setFontFamily(`"${f}"`).run(), 138), fs = h('select', { 'aria-label': 'Ukuran huruf', onchange: () => ch().setFontSize(fs.value + 'pt').run() }, SIZES.map((x) => h('option', { value: x }, x)));
  const inT = () => is('table'), inI = () => is('image'), width = (p) => () => { const W = (c.dims()[0] - c.page().m[1] - c.page().m[3]) * 3.78; ch().updateAttributes('image', { width: Math.round(W * p) }).run(); };
  const setStyle = (k) => () => (k === 'q' ? ch().toggleBlockquote() : k === 'c' ? ch().toggleCodeBlock() : k ? ch().setHeading({ level: k }) : is('blockquote') ? ch().lift('blockquote').setParagraph() : ch().setParagraph()).run();
  const A = {
    undo: { i: 'undo-2', l: 'Urungkan', key: 'Ctrl+Z', r: () => ch().undo().run(), off: () => !ed.can().undo() }, redo: { i: 'redo-2', l: 'Ulangi', key: 'Ctrl+Y', r: () => ch().redo().run(), off: () => !ed.can().redo() },
    paste: { i: 'clipboard-paste', l: 'Tempel', key: 'Ctrl+V', big: true, m: () => [it('Tempel', 'clipboard-paste', paste, { key: 'Ctrl+V' }), it('Tempel teks saja', 'text-select', pastePlain, { key: 'Ctrl+Shift+V' })] },
    cut: { i: 'scissors', l: 'Potong', key: 'Ctrl+X', r: () => { need(); ed.view.focus(); document.execCommand('cut'); } }, copy: { i: 'copy', l: 'Salin', key: 'Ctrl+C', r: () => { need(); ed.view.focus(); document.execCommand('copy'); } }, brush: { i: 'paintbrush', l: 'Salin format', r: paintFmt, on: () => !!brush },
    bold: mk('bold', 'bold', 'Tebal', 'Ctrl+B'), italic: mk('italic', 'italic', 'Miring', 'Ctrl+I'), under: mk('underline', 'underline', 'Garis bawah', 'Ctrl+U'), strike: mk('strike', 'strikethrough', 'Coret'), sub: mk('subscript', 'subscript', 'Huruf bawah'), sup: mk('superscript', 'superscript', 'Huruf atas'),
    fg: { i: 'baseline', l: 'Warna huruf', c: '#c23b3b', r: color('fg') }, hl: { i: 'highlighter', l: 'Stabilo', c: '#f2cf4a', r: color('hl') }, clear: { i: 'remove-formatting', l: 'Hapus format', r: () => ch().unsetAllMarks().updateAttributes('paragraph', { lh: null, ind: null, fi: null, sb: null, sa: null, pbg: null }).run() },
    kase: { i: 'case-sensitive', l: 'Ubah huruf besar kecil', m: () => [it('HURUF BESAR', 'a-large-small', recase((t) => t.toUpperCase())), it('huruf kecil', 'a-large-small', recase((t) => t.toLowerCase())), it('Huruf Besar Tiap Kata', 'a-large-small', recase((t, p) => t.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (m, a, b, i) => (i === 0 && !a && /[\p{L}\p{N}]$/u.test(p) ? m : a + b.toUpperCase())))), it('Huruf besar di awal kalimat', 'a-large-small', recase((t, p) => t.toLowerCase().replace(/(^|[.!?]\s+)(\p{L})/gu, (m, a, b, i) => (i === 0 && !a && p && !/[.!?]\s*$/.test(p) ? m : a + b.toUpperCase()))))] },
    ul: mk('bulletList', 'list', 'Daftar poin'), ol: mk('orderedList', 'list-ordered', 'Daftar nomor'), tl: mk('taskList', 'list-checks', 'Daftar centang'),
    ind: { i: 'indent-increase', l: 'Tambah indentasi', r: () => { if (!ed.can().sinkListItem('listItem') || !ch().sinkListItem('listItem').run()) step('ind', 18)(); } }, out: { i: 'indent-decrease', l: 'Kurangi indentasi', r: () => { if (is('listItem')) ch().liftListItem('listItem').run(); else step('ind', -18)(); } },
    sort: { i: 'arrow-down-a-z', l: 'Urutkan baris', m: () => [it('A ke Z', 'arrow-down-a-z', sortParas(true)), it('Z ke A', 'arrow-up-a-z', sortParas(false))] }, marks: { i: 'pilcrow', l: 'Tanda paragraf', r: () => { paper.classList.toggle('marks'); paint(); }, on: () => paper.classList.contains('marks') },
    lh: { i: 'list-chevrons-up-down', l: 'Jarak baris', m: () => ['1', '1.15', '1.5', '2', '2.5', '3'].map((x) => it(x.replace('.', ','), 'list-chevrons-up-down', () => para({ lh: x }), { on: attrs().lh === x })).concat('-', it('Atur jarak dan indentasi', 'settings', spacing)) }, pbg: { i: 'paint-bucket', l: 'Latar paragraf', r: color('p') },
    find: { i: 'search', l: 'Cari', key: 'Ctrl+F', txt: true, r: () => find() }, rep: { i: 'replace', l: 'Ganti', key: 'Ctrl+H', txt: true, r: () => find(true) }, all: { i: 'text-select', l: 'Pilih semua', key: 'Ctrl+A', txt: true, r: () => ch().selectAll().run() },
    mic: B('mic', 'Dikte', mic, { on: () => !!stopMic }), img: B('image-plus', 'Gambar', c.addImage), table: B('table', 'Tabel', tableDialog), link: B('link', 'Tautan', link, { key: 'Ctrl+K', on: () => is('link') }), brk: B('separator-horizontal', 'Ganti halaman', () => ch().insertContent({ type: 'pageBreak' }).run(), { key: 'Ctrl+Enter' }), hr: B('minus', 'Garis', () => ch().setHorizontalRule().run()),
    cover: Mn('book-marked', 'Halaman sampul', () => [it('Tengah', 'book-marked', cover('tengah')), it('Rata kiri', 'book-marked', cover('kiri')), it('Bernuansa Melayu', 'book-marked', cover('melayu')), it('Judul berwarna', 'book-marked', cover('warna'))], { s: 'Sampul' }), chart: B('chart-column', 'Bagan dari tabel', chart, { s: 'Bagan' }), pen: B('pencil', 'Coretan', draw('Coretan')), sign: B('signature', 'Tanda tangan', draw('Tanda tangan')), box: B('rectangle-horizontal', 'Kotak teks', textbox),
    hf: B('panel-top', 'Kepala dan kaki', hfDialog), num: Mn('hash', 'Nomor halaman', () => [['bt', 'Bawah, tengah'], ['br', 'Bawah, kanan'], ['tr', 'Atas, kanan'], ['tc', 'Atas, tengah'], ['', 'Tanpa nomor']].map(([v, l]) => it(l, 'hash', () => { c.setPage({ num: v }); toast(v ? 'Nomor halaman muncul saat dicetak atau diunduh' : 'Nomor halaman dihapus'); }, { on: (c.page().num || '') === v }))),
    date: Mn('calendar-days', 'Tanggal', () => [{ day: 'numeric', month: 'long', year: 'numeric' }, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, { day: '2-digit', month: '2-digit', year: 'numeric' }].map((o) => it(day(o), 'calendar-days', () => ch().insertContent(day(o)).run())).concat(it(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }), 'clock', () => ch().insertContent(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })).run()))), sym: B('omega', 'Simbol', () => symbolDialog((x) => ch().insertContent(x).run())),
    themes: Mn('palette', 'Tema dokumen', () => DOC_THEMES.map(([l, o]) => it(l, 'palette', () => c.setPage({ font: 'Arial', pt: 11, hf: '', hc: '', ...o })))), hfont: B('type', 'Font judul', async () => (await import('./fonts.js')).choose(c.page().hf || c.page().font, (f) => c.setPage({ hf: f }))), hcol: B('baseline', 'Warna judul', () => pickColor(COLORS, (x) => c.setPage({ hc: x || '' }), 'Warna bawaan')), pcol: B('paint-bucket', 'Warna halaman', () => pickColor([...COLORS, '#fbfaf5', '#f2f4ec'], (x) => c.setPage({ bg: x || '' }), 'Putih')), bord: B('square', 'Garis tepi', () => pickColor(COLORS, (x) => c.setPage({ bd: x || '' }), 'Tanpa garis tepi')),
    mar: Mn('frame', 'Margin', () => MARGINS.map(([l, m]) => it(l, 'frame', () => c.setPage({ m }), { on: String(m) === String(c.page().m) })).concat('-', it('Atur sendiri', 'settings', setup))), ori: Mn('file', 'Arah kertas', () => [it('Tegak', 'file', () => c.setPage({ land: false }), { on: !c.page().land }), it('Mendatar', 'file', () => c.setPage({ land: true }), { on: c.page().land })]), size: Mn('file-text', 'Ukuran kertas', () => [['A4', 'A4'], ['F4', 'F4 / Folio'], ['Letter', 'Letter'], ['Legal', 'Legal'], ['A5', 'A5']].map(([v, l]) => it(l, 'file-text', () => c.setPage({ size: v }), { on: c.page().size === v }))), setup: B('file-cog', 'Atur halaman', setup), space: B('move-vertical', 'Jarak dan indentasi', spacing, { s: 'Jarak' }),
    toc: B('list-tree', 'Daftar isi', toc), note: B('superscript', 'Catatan kaki', footnote), cgam: B('captions', 'Keterangan gambar', caption('Gambar')), ctab: B('captions', 'Keterangan tabel', caption('Tabel')),
    src: B('users', 'Pilih penerima', source), fld: B('variable', 'Sisipkan kolom', addField), prev: B('eye', 'Pratinjau hasil', preview), fin: B('mail-check', 'Buat semua surat', finish), env: B('mail', 'Amplop', () => { c.setPage({ size: 'A5', land: true, m: [15, 15, 15, 15] }); ch().insertContent([P('Pengirim:'), P('Nama dan alamat pengirim'), P(''), P(''), P('Kepada Yth.', { ind: 230 }), P('Nama penerima', { ind: 230 }, [{ type: 'bold' }]), P('Alamat penerima', { ind: 230 })]).run(); }),
    spell: B('spell-check', 'Periksa ejaan', ai('Perbaiki ejaan')), trans: B('languages', 'Terjemahkan', ai('Terjemahkan')), formal: B('wand-sparkles', 'Perhalus bahasa', ai('Buat lebih formal')), aiopen: B('sparkles', 'Asisten AI', () => s.win.ai()), stats: B('whole-word', 'Jumlah kata', stats), speak: B('volume-2', 'Bacakan', speak, { on: () => !!talk }), cadd: B('message-square-text', 'Komentar baru', addComment, { s: 'Komentar' }), clist: B('list', 'Daftar komentar', listComments), hist: B('history', 'Riwayat versi', () => s.menu().find((x) => x.label === 'Riwayat versi').run()), lock: B('lock', 'Kunci', lock, { on: () => locked }),
    rul: B('ruler', 'Penggaris', () => { ruler.hidden = !ruler.hidden; localStorage.setItem(KR, ruler.hidden ? '0' : '1'); paint(); }, { on: () => !ruler.hidden }), outl: B('panel-left', 'Garis besar', () => { side.hidden = !side.hidden; drawSide(); paint(); }, { on: () => !side.hidden }), rd: B('book-open', 'Mode baca', read2), full: B('expand', 'Layar penuh', full), zin: B('zoom-in', 'Perbesar', () => setZoom(zoom + 0.1)), zout: B('zoom-out', 'Perkecil', () => setZoom(zoom - 0.1)), z1: B('circle', '100%', () => setZoom(1)), zw: B('maximize-2', 'Selebar layar', () => setZoom((scroll.clientWidth - 40) / (c.dims()[0] * 3.78))),
  };
  const T1 = (i, l, f, o) => B(i, l, () => ch()[f]().run(), o), I = (l) => l.map((x) => (x === 0 ? '-' : x.label ? x : { label: x.l, icon: x.i, key: x.key, run: x.m ? () => menu(x.m(), { x: innerWidth / 2 - 120, y: 140 }) : x.r, on: x.on?.() }));
  const gal = STYLES.map(([l, k]) => h('button', { type: 'button', title: l, onmousedown: (e) => e.preventDefault(), onclick: setStyle(k), style: `--sty:${{ 1: '700 17px', 2: '700 15px', 3: '700 13px', q: 'italic 14px', c: '13px' }[k] || '14px'} ${k === 'c' ? 'monospace' : 'Arial,sans-serif'}` }, h('b', null, 'AaBb'), h('span', null, l)));
  const gpaint = () => STYLES.forEach(([, k], i) => gal[i].classList.toggle('on', k === 'q' ? is('blockquote') : k === 'c' ? is('codeBlock') : k ? is('heading', { level: k }) : is('paragraph') && !is('blockquote')));
  const rib = ribbon(s.win, {
    quick: [A.undo, A.redo, { i: 'printer', l: 'Cetak', key: 'Ctrl+P', r: c.print }],
    menus: [['Berkas', () => fileMenu(s, 'doc')], ['Edit', () => I([A.undo, A.redo, 0, A.cut, A.copy, ...A.paste.m(), 0, A.find, A.rep, A.all])], ['Tampilan', () => I([A.rul, A.outl, A.marks, 0, A.zin, A.zout, A.z1, 0, A.rd, A.full])], ['Sisipkan', () => I([A.img, A.table, A.chart, A.link, 0, A.pen, A.sign, A.sym, A.date, 0, A.brk, A.hr, A.cover, 0, A.note, A.toc, A.hf])],
      ['Format', () => I([A.bold, A.italic, A.under, A.strike, 0, A.fg, A.hl, A.kase, 0, A.lh, A.space, A.pbg, 0, A.clear])], ['Alat', () => I([A.stats, A.spell, A.trans, A.speak, A.mic, 0, A.cadd, A.clist, 0, A.src, A.fld, A.prev, A.fin])], ['Bantuan', () => [it('Pintasan papan tik', 'keyboard', () => shortcuts([['Ctrl+F', 'Cari'], ['Ctrl+H', 'Ganti'], ['Ctrl+K', 'Tautan'], ['Ctrl+Enter', 'Ganti halaman'], ['Ctrl+Alt+1 sampai 3', 'Judul 1 sampai 3'], ['Ctrl+Shift+7', 'Daftar nomor'], ['Ctrl+Shift+8', 'Daftar poin'], ['Ctrl+S', 'Simpan sekarang'], ['Ctrl+P', 'Cetak'], ['# lalu spasi', 'Judul 1'], ['- lalu spasi', 'Daftar poin']]))]]],
    tabs: [fileTab(s, 'doc'),
      { n: 'Beranda', g: [{ n: 'Papan klip', c: [A.paste, [[A.cut], [A.copy]], [[A.brush]]] }, { n: 'Huruf', c: [[[{ el: fp }, { el: fs }, { i: 'a-arrow-up', l: 'Perbesar huruf', r: bump(1) }, { i: 'a-arrow-down', l: 'Perkecil huruf', r: bump(-1) }, A.kase, A.clear], [A.bold, A.italic, A.under, A.strike, A.sub, A.sup, A.fg, A.hl]]] }, { n: 'Paragraf', c: [[[A.ul, A.ol, A.tl, A.out, A.ind, A.sort, A.marks], [al('left', 'Rata kiri', 'Ctrl+Shift+L'), al('center', 'Rata tengah', 'Ctrl+Shift+E'), al('right', 'Rata kanan', 'Ctrl+Shift+R'), al('justify', 'Rata kiri kanan', 'Ctrl+Shift+J'), A.lh, A.pbg]]] }, { n: 'Gaya', c: [{ el: h('div.rstyles', null, gal) }] }, { n: 'Penyuntingan', c: [[[A.find], [A.rep]]] }, { n: 'Suara', c: [A.mic] }] },
      { n: 'Sisipkan', g: [{ n: 'Halaman', c: [A.cover, A.brk] }, { n: 'Objek', c: [A.table, A.img, A.chart, A.box] }, { n: 'Tautan', c: [A.link, A.cadd] }, { n: 'Kepala dan kaki', c: [A.hf, A.num] }, { n: 'Teks', c: [A.date, A.sym, A.hr] }] },
      { n: 'Coret', g: [{ n: 'Gambar tangan', c: [A.pen, A.sign] }] },
      { n: 'Desain', g: [{ n: 'Tema', c: [A.themes, A.hfont, A.hcol] }, { n: 'Latar halaman', c: [A.pcol, A.bord] }] },
      { n: 'Tata letak', g: [{ n: 'Halaman', c: [A.mar, A.ori, A.size, A.setup] }, { n: 'Pemisah', c: [A.brk] }, { n: 'Paragraf', c: [A.space, { ...A.ind, big: true }, { ...A.out, big: true }] }] },
      { n: 'Referensi', g: [{ n: 'Daftar isi', c: [A.toc] }, { n: 'Catatan', c: [A.note] }, { n: 'Keterangan', c: [A.cgam, A.ctab] }] },
      { n: 'Surat', g: [{ n: 'Penerima', c: [A.src] }, { n: 'Kolom', c: [A.fld] }, { n: 'Hasil', c: [A.prev, A.fin] }, { n: 'Buat', c: [A.env] }] },
      { n: 'Tinjau', g: [{ n: 'Pemeriksaan', c: [A.spell, A.formal, A.trans, A.stats] }, { n: 'Suara', c: [A.speak] }, { n: 'Komentar', c: [A.cadd, A.clist] }, { n: 'Perlindungan', c: [A.lock, A.hist] }] },
      { n: 'Tampilan', g: [{ n: 'Mode', c: [A.rd, A.full] }, { n: 'Tampilkan', c: [A.rul, A.outl, { ...A.marks, big: true }] }, { n: 'Zoom', c: [A.zout, A.z1, A.zin, A.zw] }] },
      { n: 'Tabel', when: inT, g: [{ n: 'Sisipkan', c: [T1('between-horizontal-start', 'Baris di atas', 'addRowBefore'), T1('between-horizontal-start', 'Baris di bawah', 'addRowAfter'), T1('between-vertical-start', 'Kolom di kiri', 'addColumnBefore'), T1('between-vertical-start', 'Kolom di kanan', 'addColumnAfter')] }, { n: 'Hapus', c: [Mn('trash-2', 'Hapus', () => [it('Baris', 'minus', () => ch().deleteRow().run()), it('Kolom', 'minus', () => ch().deleteColumn().run()), it('Tabel', 'trash-2', () => ch().deleteTable().run(), { danger: true })])] }, { n: 'Sel', c: [T1('table-cells-merge', 'Gabung sel', 'mergeCells'), T1('table-cells-split', 'Pisah sel', 'splitCell'), B('paint-bucket', 'Warna sel', color('cell')), T1('panel-top', 'Baris judul', 'toggleHeaderRow'), T1('panel-left', 'Kolom judul', 'toggleHeaderColumn')] }, { n: 'Data', c: [A.chart] }] },
      { n: 'Gambar', when: inI, g: [{ n: 'Lebar', c: [['25%', 0.25], ['50%', 0.5], ['75%', 0.75], ['Penuh', 1]].map(([l, p]) => B('image', l, width(p))) }, { n: 'Susunan', c: [A.cgam, B('image-down', 'Unduh gambar', async () => (await import('./core.js')).download(ed.getAttributes('image').src, 'gambar.png')), B('trash-2', 'Hapus', () => ch().deleteSelection().run())] }] }],
  });
  s.win.el.style.setProperty('--c', '#2f6bd0'); rib.show('Beranda');
  const cnt = h('span'); foot.append(cnt, h('span.sp'), btn('zoom-out', 'Perkecil', () => setZoom(zoom - 0.1)), zr, btn('zoom-in', 'Perbesar', () => setZoom(zoom + 0.1)), zl);
  s.win.el.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.defaultPrevented) return; const k = e.key.toLowerCase(), f = { f: () => find(), h: () => find(true), k: link, p: c.print, Enter: A.brk.r, enter: A.brk.r }[k];
    if (f && !e.altKey && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); guard(f)(); }
  }, true);
  let queued = false;
  function paint() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (ed.isDestroyed) return; rib.paint(); fp.paint(); gpaint(); const z = curSize(); if (![...fs.options].some((o) => +o.value === z)) fs.add(new Option(z, z)); fs.value = z; }); }
  let ct; const count = () => { clearTimeout(ct); ct = setTimeout(() => { if (ed.isDestroyed) return; const n = pages(); cnt.textContent = `${n} halaman · ${ed.storage.characterCount.words().toLocaleString('id-ID')} kata`; drawSide(); }, 250); };
  const dress = () => { c.redress(); drawRuler(); count(); paint(); };
  const onFont = () => paint(); bus.addEventListener('fonts', onFont);
  setZoom(isPhone() ? 1 : 1); drawRuler();
  return { ribbon: rib.el, paint, count, dress, setup, stop: () => { bus.removeEventListener('fonts', onFont); if (talk) speechSynthesis.cancel(); stopMic?.(); } };
}
