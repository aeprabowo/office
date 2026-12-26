// Editor teks bertab untuk catatan, TXT, dan file kode. Fiturnya mengikuti kebiasaan Notepad++, kodenya ditulis sendiri di atas CodeMirror 6.
import { h, btn, icon, menu, guard, toast, dialog, promptBox, copyText, createFile, printHTML, isPhone, isTouch, state, setPrefs, get, bus, splitExt } from './core.js';
import { Win, find } from './wm.js';
import { FileSession, original } from './session.js';
import { attach } from './ai-panel.js';
import { plain } from './ai-format.js';
import { bahasaDari, KELOMPOK, ENCODING, BARIS, baca, tulis, barisDari } from './teks-jenis.js';
import * as K from '../vendor/kode.js';

const FRASA = {
  Find: 'Cari', Replace: 'Ganti dengan', next: 'berikutnya', previous: 'sebelumnya', all: 'semua', 'match case': 'huruf besar/kecil', regexp: 'regex', 'by word': 'kata utuh', replace: 'ganti', 'replace all': 'ganti semua', close: 'tutup',
  'current match': 'hasil saat ini', 'replaced $ matches': '$ hasil diganti', 'replaced match on line $': 'hasil di baris $ diganti', 'on line': 'di baris', 'Go to line': 'Ke baris', go: 'pergi',
  'Folded lines': 'Baris dilipat', 'Unfolded lines': 'Baris dibuka', to: 'sampai', 'folded code': 'kode dilipat', unfold: 'buka lipatan', 'Fold line': 'Lipat baris', 'Unfold line': 'Buka lipatan', 'Selection deleted': 'Pilihan dihapus', 'Control character': 'Karakter kendali', Completions: 'Saran',
};
const T = K.tags, v = (n) => `var(--kd-${n})`;
const WARNA = K.HighlightStyle.define([
  { tag: [T.keyword, T.modifier, T.operatorKeyword, T.controlKeyword, T.definitionKeyword, T.moduleKeyword], color: v('kunci'), fontWeight: '700' }, { tag: [T.string, T.special(T.string), T.regexp, T.attributeValue], color: v('teks') },
  { tag: [T.number, T.bool, T.null, T.atom, T.unit], color: v('angka') }, { tag: [T.comment, T.lineComment, T.blockComment, T.meta, T.processingInstruction], color: v('komentar'), fontStyle: 'italic' },
  { tag: [T.function(T.variableName), T.function(T.propertyName), T.macroName, T.labelName], color: v('fungsi') }, { tag: [T.typeName, T.className, T.namespace, T.tagName], color: v('jenis') }, { tag: [T.attributeName, T.propertyName, T.definition(T.propertyName)], color: v('sifat') }, { tag: [T.special(T.variableName), T.self], color: v('ubah') },
  { tag: T.heading, color: v('jenis'), fontWeight: '700' }, { tag: T.strong, fontWeight: '700' }, { tag: T.emphasis, fontStyle: 'italic' }, { tag: T.strikethrough, textDecoration: 'line-through' }, { tag: [T.link, T.url], color: v('fungsi'), textDecoration: 'underline' }, { tag: T.monospace, color: v('teks') },
  { tag: T.inserted, color: v('teks') }, { tag: T.deleted, color: v('salah') }, { tag: T.invalid, color: v('salah'), fontWeight: '700' },
]);

/* ---------- penanda baris ---------- */
const tandaFx = K.StateEffect.define({ map: (p, m) => m.mapPos(p) });
const Tanda = new (class extends K.GutterMarker { toDOM() { return h('i.tktanda'); } })();
const tanda = K.StateField.define({
  create: () => K.RangeSet.empty,
  update(s, tr) {
    s = s.map(tr.changes);
    for (const e of tr.effects) if (e.is(tandaFx)) { if (e.value < 0) { s = K.RangeSet.empty; continue; } let ada = false; s.between(e.value, e.value, (a) => { if (a === e.value) ada = true; }); s = ada ? s.update({ filter: (a) => a !== e.value }) : s.update({ add: [Tanda.range(e.value)], sort: true }); }
    return s;
  },
});
const pasangTanda = (view, pos = view.state.selection.main.head) => { view.dispatch({ effects: tandaFx.of(view.state.doc.lineAt(pos).from) }); return true; };
function keTanda(view, arah) {
  const l = [], at = view.state.doc.lineAt(view.state.selection.main.head).from; view.state.field(tanda).between(0, view.state.doc.length, (a) => { l.push(a); }); if (!l.length) { toast('Belum ada penanda. Klik nomor baris atau tekan Ctrl+F2 untuk memasangnya.'); return true; }
  const p = arah > 0 ? l.find((a) => a > at) ?? l[0] : l.findLast((a) => a < at) ?? l.at(-1); view.dispatch({ selection: { anchor: p }, effects: K.EditorView.scrollIntoView(p, { y: 'center' }) }); view.focus(); return true;
}

/* ---------- pekerjaan pada baris dan pilihan ---------- */
/** Ubah baris yang dipilih, atau seluruh isi bila tidak ada pilihan. */
function ubahBaris(view, f) {
  const d = view.state.doc, r = view.state.selection.main, semua = r.empty, a = semua ? 0 : d.lineAt(r.from).from;
  const akhir = !semua && r.to > r.from && d.lineAt(r.to).from === r.to ? r.to - 1 : r.to, b = semua ? d.length : d.lineAt(akhir).to, s = d.sliceString(a, b);
  const ekor = semua && s.endsWith('\n'), l = (ekor ? s.slice(0, -1) : s).split('\n'), x = f(l).join('\n') + (ekor ? '\n' : ''); if (x !== s) view.dispatch({ changes: { from: a, to: b, insert: x }, ...(semua ? {} : { selection: { anchor: a, head: a + x.length } }), userEvent: 'input' }); view.focus(); return true;
}
/** Ubah setiap teks yang dipilih. */
function ubahPilihan(view, f, semua) {
  const S = view.state; if (S.selection.ranges.every((r) => r.empty)) { if (!semua) { toast('Pilih teksnya dulu.'); return true; } const s = S.doc.toString(), x = f(s); if (x !== s) view.dispatch({ changes: { from: 0, to: s.length, insert: x }, userEvent: 'input' }); return true; }
  view.dispatch(S.changeByRange((r) => { const x = f(S.sliceDoc(r.from, r.to)); return { changes: { from: r.from, to: r.to, insert: x }, range: K.EditorSelection.range(r.from, r.from + x.length) }; }), { userEvent: 'input' }); view.focus(); return true;
}
const urut = new Intl.Collator('id', { sensitivity: 'variant' }).compare, angka = (s) => { const m = /-?\d+([.,]\d+)?/.exec(s); return m ? parseFloat(m[0].replace(',', '.')) : -Infinity; };
const b64 = (s) => { let x = ''; for (const c of new TextEncoder().encode(s)) x += String.fromCharCode(c); return btoa(x); };
const isiB64 = (s) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.trim()), (c) => c.charCodeAt(0))); } catch { throw new Error('Teks yang dipilih bukan Base64 yang benar.'); } };
const json = (n) => (s) => { try { return JSON.stringify(JSON.parse(s), null, n); } catch (e) { throw new Error('JSON belum benar: ' + e.message); } };

/* ---------- pengaturan tampilan, sama untuk semua tab ---------- */
const atur = () => ({ besar: 14, nomor: true, simbol: false, ...state.prefs.teks });
const simpanAtur = async (o) => { await setPrefs({ teks: { ...state.prefs.teks, ...o } }); W?.tabs.forEach((t) => t.tampil()); W?.lukis(); };

/* ---------- jendela dan tab ---------- */
let W = null; // satu jendela untuk semua tab
class Tab {
  constructor(node) { this.key = 'f' + node.id; this.title = node.name; this.extra = h('div.tkx'); this.body = h('div.tkbody.wbody'); this.el = h('div.tktab', { role: 'tabpanel' }, this.body); this.onclose = null; this.onback = null; }
  setTitle(t) { const lama = this.title; this.title = t; if (splitExt(lama)[1] !== splitExt(t)[1]) this.bahasaBaru?.(); W?.lukis(); }
  focus() { W?.pilih(this); }
  async close() {
    if (this.closing) return false; this.closing = true; const ok = await guard(async () => (this.onclose ? await this.onclose() : true))(); this.closing = false; if (!ok) { this.focus(); return false; }
    this.view?.destroy(); W?.lepas(this); return true;
  }
}
function jendela() {
  if (W) return W;
  const win = new Win({ title: 'Editor teks', icon: 'notebook-text', color: '#8a7a2e', w: 1040, h: 680, key: 'teks' }); W = win; win.tabs = []; win.aktif = null;
  const bar = h('div.tktabs', { role: 'tablist', 'aria-label': 'File yang terbuka' }), stage = h('div.tkstage'), stat = h('div.tkstat', { role: 'status' }), hasil = h('div.tkhasil', { hidden: true });
  const A = () => win.aktif, V = () => win.aktif?.view, perlu = (f) => async () => { const x = V(); if (x) await f(x); };
  const c = (f) => perlu((x) => { f(x); x.focus(); });
  const M = () => {
    const t = A(), o = atur(), z = (n) => () => simpanAtur({ besar: Math.min(40, Math.max(8, n ? o.besar + n : 14)) });
    return [
      ['Berkas', () => [{ label: 'File baru', icon: 'file-plus', run: baru }, { label: 'Buka dari ekoffice…', icon: 'folder', run: async () => (await import('./files.js')).openFiles() }, { label: 'Buka dari perangkat atau cloud…', icon: 'upload', run: async () => (await import('./awan.js')).pick() }, '-', ...(t ? t.s.menu() : []), '-',
        { label: 'Tutup tab', icon: 'x', off: !t, run: () => t.close() }, { label: 'Tutup tab lainnya', icon: 'x', off: win.tabs.length < 2, run: async () => { for (const x of win.tabs.filter((y) => y !== t)) await x.close(); } }, { label: 'Tutup semua', icon: 'x', run: () => win.close() }]],
      ['Edit', () => [{ label: 'Urungkan', icon: 'undo-2', key: 'Ctrl+Z', run: c(K.undo) }, { label: 'Ulangi', icon: 'redo-2', key: 'Ctrl+Y', run: c(K.redo) }, '-', { label: 'Pilih semua', icon: 'text-select', key: 'Ctrl+A', run: c(K.selectAll) }, { label: 'Pilih kata yang sama', icon: 'text-cursor-input', key: 'Ctrl+Alt+D', run: c(K.selectNextOccurrence) }, '-',
        { label: 'Baris', icon: 'rows-3', sub: [['Gandakan baris', c(K.copyLineDown), 'Ctrl+D'], ['Hapus baris', c(K.deleteLine), 'Ctrl+L'], ['Naikkan baris', c(K.moveLineUp), 'Ctrl+Shift+↑'], ['Turunkan baris', c(K.moveLineDown), 'Ctrl+Shift+↓'], ['Gabungkan baris', perlu((x) => ubahBaris(x, (l) => [l.map((y) => y.trim()).join(' ')])), 'Ctrl+J'], '-',
          ['Urutkan A ke Z', perlu((x) => ubahBaris(x, (l) => [...l].sort(urut)))], ['Urutkan Z ke A', perlu((x) => ubahBaris(x, (l) => [...l].sort((a, b) => urut(b, a))))], ['Urutkan menurut angka', perlu((x) => ubahBaris(x, (l) => [...l].sort((a, b) => angka(a) - angka(b))))], ['Balik urutan', perlu((x) => ubahBaris(x, (l) => [...l].reverse()))], '-',
          ['Hapus baris kembar', perlu((x) => ubahBaris(x, (l) => [...new Set(l)]))], ['Hapus baris kosong', perlu((x) => ubahBaris(x, (l) => l.filter((y) => y.trim())))], ['Hapus spasi di akhir baris', perlu((x) => ubahBaris(x, (l) => l.map((y) => y.trimEnd())))], ['Tab menjadi spasi', perlu((x) => ubahBaris(x, (l) => l.map((y) => y.replaceAll('\t', '    '))))], ['Spasi awal menjadi tab', perlu((x) => ubahBaris(x, (l) => l.map((y) => y.replace(/^( {4})+/, (m) => '\t'.repeat(m.length / 4)))))], ['Tambahkan nomor urut', perlu((x) => ubahBaris(x, (l) => l.map((y, i) => `${i + 1}. ${y}`)))]].map((y) => (y === '-' ? y : { label: y[0], run: y[1], key: y[2] })) },
        { label: 'Huruf', icon: 'case-sensitive', sub: [['HURUF BESAR', (s) => s.toUpperCase(), 'Ctrl+Shift+U'], ['huruf kecil', (s) => s.toLowerCase(), 'Ctrl+U'], ['Awal Kata Besar', (s) => s.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())], ['Awal kalimat besar', (s) => s.toLowerCase().replace(/(^|[.!?]\s+|\n\s*)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())]].map(([label, f, key]) => ({ label, key, run: perlu((x) => ubahPilihan(x, f)) })) },
        { label: 'Komentar', icon: 'message-square-text', key: 'Ctrl+Q', run: c(K.toggleComment) }, { label: 'Tambah inden', icon: 'indent-increase', key: 'Tab', run: c(K.indentMore) }, { label: 'Kurangi inden', icon: 'indent-decrease', key: 'Shift+Tab', run: c(K.indentLess) }]],
      ['Cari', () => [{ label: 'Cari dan ganti', icon: 'search', key: 'Ctrl+F', run: perlu(K.openSearchPanel) }, { label: 'Cari berikutnya', icon: 'arrow-right', key: 'F3', run: perlu(K.findNext) }, { label: 'Cari sebelumnya', icon: 'arrow-left', key: 'Shift+F3', run: perlu(K.findPrevious) }, { label: 'Cari di semua tab…', icon: 'files', key: 'Ctrl+Shift+F', run: cariSemua }, '-', { label: 'Ke baris…', icon: 'hash', key: 'Ctrl+G', run: perlu(keBaris) }, { label: 'Ke pasangan kurung', icon: 'braces', key: 'Ctrl+B', run: c(K.cursorMatchingBracket) }, '-',
        { label: 'Pasang atau lepas penanda', icon: 'bookmark', key: 'Ctrl+F2', run: c((x) => pasangTanda(x)) }, { label: 'Penanda berikutnya', icon: 'chevron-down', key: 'F2', run: perlu((x) => keTanda(x, 1)) }, { label: 'Penanda sebelumnya', icon: 'chevron-up', key: 'Shift+F2', run: perlu((x) => keTanda(x, -1)) }, { label: 'Hapus semua penanda', icon: 'trash-2', run: c((x) => x.dispatch({ effects: tandaFx.of(-1) })) }]],
      ['Tampilan', () => [{ label: 'Bungkus baris panjang', icon: 'wrap-text', on: t?.bungkus(), run: () => simpanAtur({ bungkus: !t?.bungkus() }) }, { label: 'Nomor baris', icon: 'hash', on: o.nomor, run: () => simpanAtur({ nomor: !o.nomor }) }, { label: 'Tampilkan spasi dan tab', icon: 'pilcrow', on: o.simbol, run: () => simpanAtur({ simbol: !o.simbol }) }, '-', { label: 'Lipat semua', icon: 'chevron-right', key: 'Alt+0', run: c(K.foldAll) }, { label: 'Buka semua lipatan', icon: 'chevron-down', key: 'Alt+Shift+0', run: c(K.unfoldAll) }, '-', { label: 'Perbesar huruf', icon: 'zoom-in', key: 'Ctrl+roda', run: z(1) }, { label: 'Perkecil huruf', icon: 'zoom-out', run: z(-1) }, { label: 'Ukuran huruf semula', icon: 'rotate-ccw', run: z(0) }]],
      ['Encoding', () => [...ENCODING.map(([k, l]) => ({ label: l, on: t?.enc === k, run: () => t.ubahEnc(k) })), '-', { label: 'Baca ulang sebagai', icon: 'rotate-ccw', sub: ENCODING.filter(([k]) => k !== 'utf8bom').map(([k, l]) => ({ label: l, run: () => t.bacaUlang(k) })) }, '-', ...BARIS.map(([k, l]) => ({ label: 'Akhir baris ' + l, on: t?.eol === k, run: () => t.ubahEol(k) }))]],
      ['Bahasa', () => [{ label: 'Otomatis dari nama file', on: !t?.bahasaPilih, run: () => t.setBahasa(null) }, { label: 'Teks biasa', on: t?.bahasaPilih === '-', run: () => t.setBahasa('-') }, '-', ...KELOMPOK.map(([label, l]) => ({ label, icon: 'code', sub: l.map((b) => ({ label: b, on: t?.bahasa === b, run: () => t.setBahasa(b) })) }))]],
      ['Alat', () => [{ label: 'Rapikan JSON', icon: 'braces', run: perlu((x) => ubahPilihan(x, json(2), true)) }, { label: 'Padatkan JSON', icon: 'braces', run: perlu((x) => ubahPilihan(x, json(0), true)) }, { label: 'Rapikan inden kode', icon: 'indent-increase', run: c((x) => { const r = x.state.selection.main, a = r.empty ? 0 : r.from, b = r.empty ? x.state.doc.length : r.to; x.dispatch({ changes: K.indentRange(x.state, a, b), userEvent: 'input' }); }) }, '-',
        ...[['Ubah ke Base64', b64], ['Baca dari Base64', isiB64], ['Ubah ke format alamat web', encodeURIComponent], ['Baca dari format alamat web', (s) => { try { return decodeURIComponent(s); } catch { throw new Error('Teks yang dipilih bukan format alamat web yang benar.'); } }]].map(([label, f]) => ({ label, icon: 'binary', run: perlu((x) => ubahPilihan(x, f)) })), '-', { label: 'Ringkasan jumlah kata', icon: 'calculator', run: perlu(hitung) }]],
    ].map(([n, f]) => [n, () => (t || n === 'Berkas' ? f() : f().map((x) => (x === '-' ? x : { ...x, off: true }))).map(kembali)]);
  };
  // Setelah menu dipakai, kursor kembali ke teks supaya pintasan papan ketik tetap jalan.
  const kembali = (x) => (x === '-' || !x ? x : x.sub ? { ...x, sub: Array.isArray(x.sub) ? x.sub.map(kembali) : x.sub } : { ...x, run: async (...a) => { await x.run?.(...a); if (!isPhone() && document.activeElement === document.body) V()?.focus(); } });
  const IB = [['file-plus', 'File baru', baru], ['folder', 'Buka file dari perangkat', async () => (await import('./awan.js')).pick()], 0, ['undo-2', 'Urungkan', c(K.undo)], ['redo-2', 'Ulangi', c(K.redo)], 0, ['search', 'Cari dan ganti', perlu(K.openSearchPanel)], ['bookmark', 'Pasang atau lepas penanda', c((x) => pasangTanda(x))], ['wrap-text', 'Bungkus baris panjang', () => simpanAtur({ bungkus: !A()?.bungkus() }), 'bungkus'], ['pilcrow', 'Tampilkan spasi dan tab', () => simpanAtur({ simbol: !atur().simbol }), 'simbol'], 0, ['zoom-out', 'Perkecil huruf', () => simpanAtur({ besar: Math.max(8, atur().besar - 1) })], ['zoom-in', 'Perbesar huruf', () => simpanAtur({ besar: Math.min(40, atur().besar + 1) })]];
  const tahan = (e) => { if (!e.target.closest('select,input')) e.preventDefault(); }; // papan ketik HP tetap terbuka
  const alat = {}, tool = h('div.tktool', { onpointerdown: tahan }, h('div.tkmenu', { role: 'menubar', 'aria-label': 'Menu editor' }, M().map(([n], i) => h('button', { type: 'button', role: 'menuitem', 'aria-haspopup': 'menu', onclick: (e) => menu(M()[i][1](), e.currentTarget) }, n))),
    h('button.ib.tkham', { type: 'button', title: 'Semua menu', 'aria-label': 'Semua menu', onclick: (e) => menu(M().map(([label, f]) => ({ label, icon: { Berkas: 'file', Edit: 'pencil', Cari: 'search', Tampilan: 'eye', Encoding: 'binary', Bahasa: 'code', Alat: 'blocks' }[label], sub: f() })), e.currentTarget) }, icon('menu')),
    h('div.tkikon', null, IB.map((x) => { if (!x) return h('i.sep'); const b = btn(x[0], x[1], guard(x[2])); if (x[3]) alat[x[3]] = b; return b; })));
  const SIMBOL = ['{', '}', '(', ')', '[', ']', '<', '>', '/', '=', '"', "'", ';', ':', '$', '#', '&', '|', '_', '-', '*'];
  const simbol = h('div.tksimbol', { 'aria-label': 'Tombol simbol', onpointerdown: tahan }, h('button', { type: 'button', onclick: c(K.insertTab) }, 'Tab'), SIMBOL.map((s) => h('button', { type: 'button', onclick: c((x) => x.dispatch(x.state.replaceSelection(s), { userEvent: 'input.type' })) }, s)));
  win.body.append(h('div.tk', null, tool, bar, stage, hasil, simbol, stat)); win.body.classList.add('tkwin');

  async function baru() { const { create } = await import('./apps.js'); await create('text'); }
  async function keBaris(x) { const n = x.state.doc.lines, s = await promptBox(`Ke baris (1 sampai ${n.toLocaleString('id-ID')})`, String(x.state.doc.lineAt(x.state.selection.main.head).number), 'Pergi'), i = parseInt(s, 10); if (!i) return; lompat(x, x.state.doc.line(Math.min(n, Math.max(1, i))).from); }
  const lompat = (x, a, b = a) => { x.dispatch({ selection: { anchor: a, head: b }, effects: K.EditorView.scrollIntoView(a, { y: 'center' }) }); x.focus(); };
  async function hitung(x) {
    const r = x.state.selection.main, s = r.empty ? x.state.doc.toString() : x.state.sliceDoc(r.from, r.to), f = (n) => n.toLocaleString('id-ID'), kata = s.match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu)?.length || 0;
    await dialog({ title: r.empty ? 'Ringkasan isi file' : 'Ringkasan pilihan', body: h('table.tkhit', null, [['Kata', f(kata)], ['Huruf dan tanda', f([...s].length)], ['Tanpa spasi', f([...s.replace(/\s/g, '')].length)], ['Baris', f(s.split('\n').length)], ['Baris berisi', f(s.split('\n').filter((y) => y.trim()).length)]].map(([a, b]) => h('tr', null, h('th', null, a), h('td', null, b)))), buttons: [{ label: 'Tutup', primary: true }] });
  }
  async function cariSemua() {
    const pil = V() ? V().state.sliceDoc(V().state.selection.main.from, V().state.selection.main.to) : '', q = h('input.f', { value: pil.includes('\n') ? '' : pil, autofocus: true, 'aria-label': 'Yang dicari' }), rx = h('input', { type: 'checkbox' }), cs = h('input', { type: 'checkbox' });
    if (!await dialog({ title: 'Cari di semua tab', body: h('div', null, q, h('label.tkcek', null, rx, ' Pakai regex'), h('label.tkcek', null, cs, ' Bedakan huruf besar dan kecil')), buttons: [{ label: 'Batal' }, { label: 'Cari', value: true, primary: true }] }) || !q.value) return;
    let re; try { re = new RegExp(rx.checked ? q.value : q.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs.checked ? 'gu' : 'giu'); } catch { throw new Error('Pola regex belum benar.'); }
    let n = 0; const isi = win.tabs.map((t) => {
      const l = [], d = t.view.state.doc; for (let i = 1; i <= d.lines && l.length < 500; i++) { const b = d.line(i); re.lastIndex = 0; const m = re.exec(b.text); if (m) l.push([b.from + m.index, m[0].length, i, b.text]); } n += l.length;
      return l.length ? [h('b', null, `${t.title} (${l.length} baris)`), l.map(([p, w, i, s]) => h('button', { type: 'button', onclick: () => { win.pilih(t); const z = t.view.state.doc.length; lompat(t.view, Math.min(p, z), Math.min(p + w, z)); } }, h('small', null, i), h('span', null, s.trim().slice(0, 300))))] : null;
    });
    hasil.replaceChildren(h('header', null, h('span', null, n ? `"${q.value}" ditemukan di ${n} baris` : `"${q.value}" tidak ditemukan`), btn('x', 'Tutup hasil pencarian', () => { hasil.hidden = true; })), h('div', null, isi)); hasil.hidden = false;
  }
  win.pintas = { cariSemua: () => { guard(cariSemua)(); return true; }, keBaris: (x) => { guard(keBaris)(x); return true; }, baru: () => { guard(baru)(); return true; } };
  let akhir = [];
  win.lukis = () => {
    const t = win.aktif, o = atur(); win.setTitle(t ? t.title : 'Editor teks');
    bar.replaceChildren(...win.tabs.map((x) => h('div', { class: 'tkt' + (x === t ? ' on' : '') + (x.s?.ro ? ' ro' : ''), draggable: true, title: x.title, ondragstart: (e) => { e.dataTransfer.setData('text/x-tab', String(win.tabs.indexOf(x))); }, ondragover: (e) => { if (e.dataTransfer.types.includes('text/x-tab')) e.preventDefault(); }, ondrop: (e) => { const i = parseInt(e.dataTransfer.getData('text/x-tab'), 10); if (Number.isNaN(i)) return; e.preventDefault(); e.stopPropagation(); const [y] = win.tabs.splice(i, 1); win.tabs.splice(win.tabs.indexOf(x) + (win.tabs.indexOf(x) >= i ? 1 : 0), 0, y); win.lukis(); },
      onauxclick: (e) => { if (e.button === 1) { e.preventDefault(); x.close(); } }, oncontextmenu: (e) => { e.preventDefault(); win.pilih(x); menu([{ label: 'Tutup', icon: 'x', run: () => x.close() }, { label: 'Tutup tab lainnya', icon: 'x', off: win.tabs.length < 2, run: async () => { for (const y of win.tabs.filter((q) => q !== x)) await y.close(); } }, { label: 'Ganti nama', icon: 'pencil', run: () => x.s.rename() }, { label: 'Salin nama file', icon: 'copy', run: () => copyText(x.title) }], { x: e.clientX, y: e.clientY }); } },
      h('button', { type: 'button', role: 'tab', 'aria-selected': x === t, onclick: () => win.pilih(x) }, x.s && x.s.dirty !== x.s.saved && h('i.tkubah', { title: 'Belum disimpan' }), h('span', null, x.title)), btn('x', `Tutup ${x.title}`, () => x.close()))), btn('plus', 'File baru', guard(baru)));
    bar.querySelector('.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    alat.bungkus.classList.toggle('on', !!t?.bungkus()); alat.simbol.classList.toggle('on', o.simbol); win.lukisStat();
    const id = win.tabs.map((x) => x.key.slice(1)); if (id.length && !win.tutup && !win.memulihkan && id.join() !== akhir.join()) { akhir = id; setPrefs({ tabTeks: id }).catch(() => {}); }
  };
  win.lukisStat = () => {
    const t = win.aktif; if (!t?.view) return stat.replaceChildren(); const S = t.view.state, r = S.selection.main, b = S.doc.lineAt(r.head), f = (n) => n.toLocaleString('id-ID'), pil = S.selection.ranges.reduce((a, q) => a + q.to - q.from, 0);
    const tb = (l, i, j) => h('button', { type: 'button', title: j, onclick: (e) => menu(M()[i][1](), e.currentTarget) }, l);
    stat.replaceChildren(tb(t.bahasa || 'Teks biasa', 5, 'Bahasa'), h('span.tkjml', null, `${f(S.doc.length)} huruf, ${f(S.doc.lines)} baris`), h('span', null, `Baris ${f(b.number)}, Kolom ${f(r.head - b.from + 1)}${pil ? `, Pilih ${f(pil)}` : ''}${S.selection.ranges.length > 1 ? ` (${S.selection.ranges.length} kursor)` : ''}`), tb(BARIS.find(([k]) => k === t.eol)[1] + (t.campur ? ' campuran' : ''), 4, 'Akhir baris'), tb(ENCODING.find(([k]) => k === t.enc)[1], 4, 'Encoding'));
  };
  win.pilih = (t) => {
    if (win.min || !win.el.classList.contains('act')) win.focus(false); if (win.aktif !== t) { win.aktif = t; stage.replaceChildren(t.el); win.extra.replaceChildren(t.extra); }
    win.lukis(); if (!isPhone()) t.view?.focus();
  };
  win.lepas = (t) => { const i = win.tabs.indexOf(t); win.tabs.splice(i, 1); if (win.aktif === t) { win.aktif = null; t.el.remove(); t.extra.remove(); const n = win.tabs[Math.min(i, win.tabs.length - 1)]; if (n && !win.tutup) return win.pilih(n); } if (!win.tabs.length && !win.tutup) return win.close(); win.lukis(); };
  win.onback = async () => (await win.aktif?.onback?.()) || (win.aktif?.view && K.closeSearchPanel(win.aktif.view)) || (!hasil.hidden && (hasil.hidden = true));
  win.onclose = async () => { win.tutup = true; for (const t of [...win.tabs]) if (!await t.close()) { win.tutup = false; win.lukis(); return false; } W = null; bus.removeEventListener('prefs', win.lukis); return true; };
  win.body.addEventListener('wheel', (e) => { if (!e.ctrlKey || !e.target.closest('.cm-editor')) return; e.preventDefault(); clearTimeout(win.rt); const n = Math.min(40, Math.max(8, atur().besar + (e.deltaY < 0 ? 1 : -1))); win.rt = setTimeout(() => simpanAtur({ besar: n }), 30); }, { passive: false });
  bus.addEventListener('prefs', win.lukis);
  return win;
}

/** Buka Editor teks: lanjutkan tab terakhir, atau mulai dengan file baru. */
export async function buka() {
  if (W) return W.focus(); const { openNode, create } = await import('./apps.js'); let n = 0;
  const lama = state.prefs.tabTeks || []; if (lama.length) jendela().memulihkan = true;
  for (const id of lama) { const x = (await get('info', { id }).catch(() => null))?.node; if (x && !x.trashed) { await guard(openNode)(x, 'text'); n++; } }
  if (W) W.memulihkan = false; if (n) W?.lukis(); else await create('text');
}

export async function open(node) {
  const ada = find('f' + node.id); if (ada) return ada.focus();
  const win = jendela(), t = new Tab(node), s = t.s = new FileSession(node, { win: t, penuh: true }), C = { bahasa: new K.Compartment(), tampil: new K.Compartment(), baca: new K.Compartment() };
  const eks = () => splitExt(s.node.name)[1], ketik = () => /^(|txt|md|markdown|log|nfo)$/.test(eks());
  t.enc = 'utf8'; t.eol = 'lf';
  t.bungkus = () => atur().bungkus ?? (ketik() || isPhone());
  const tampilan = () => { const o = atur(); return [K.EditorView.theme({ '&': { fontSize: o.besar + 'px' } }), t.bungkus() ? K.EditorView.lineWrapping : [], o.simbol ? [K.highlightWhitespace(), K.highlightTrailingWhitespace()] : [], o.nomor ? [K.gutter({ class: 'tkgut', markers: (x) => x.state.field(tanda), initialSpacer: () => Tanda, domEventHandlers: { mousedown: (x, b) => pasangTanda(x, b.from) } }), K.lineNumbers({ domEventHandlers: { mousedown: (x, b) => pasangTanda(x, b.from) } }), K.foldGutter(), K.highlightActiveLineGutter()] : []]; };
  t.tampil = () => t.view.dispatch({ effects: C.tampil.reconfigure(tampilan()) });
  s.decode = async (blob) => { const r = await baca(blob, t.paksa); t.enc = r.enc; const b = barisDari(r.teks); t.eol = b.eol; t.campur = b.campur; t.biner = r.biner; return r.teks; };
  s.encode = (x) => { try { return tulis(x, t.enc); } catch (e) { if (!e.ansi) throw e; t.enc = 'utf8'; toast(`Huruf "${e.ansi}" tidak ada di ANSI, jadi file ini disimpan sebagai UTF-8.`, { long: true }); W?.lukisStat(); return tulis(x, 'utf8'); } };
  s.read = () => { const x = t.view.state.doc.toString(); return t.eol === 'lf' ? x : x.replaceAll('\n', t.eol === 'crlf' ? '\r\n' : '\r'); };
  s.load = (x) => { const d = t.view.state.toText(x); t.view.dispatch({ changes: { from: 0, to: t.view.state.doc.length, insert: d }, selection: { anchor: Math.min(t.view.state.selection.main.head, d.length) } }); W?.lukisStat(); };
  let isi;
  try { isi = await s.text(); } catch (e) { s.gone = true; if (!win.tabs.length) await win.close(); throw e; }
  const besar = isi.length > 3e6; // file sangat besar dibuka tanpa warna supaya tetap lancar
  t.setBahasa = (b) => { t.bahasaPilih = b; const n = b === '-' ? null : b || bahasaDari(s.node.name, isi.slice(0, 200)); t.bahasa = K.BAHASA[n] ? n : null; t.view?.dispatch({ effects: C.bahasa.reconfigure(t.bahasa ? K.BAHASA[t.bahasa]() : []) }); W?.lukis(); };
  t.bahasaBaru = () => { if (!t.bahasaPilih) t.setBahasa(null); }; if (!besar) t.setBahasa(null);
  t.ubahEnc = (k) => { if (t.enc === k) return; t.enc = k; t.paksa = null; s.last = null; s.touch(); W?.lukisStat(); };
  t.ubahEol = (k) => { if (t.eol === k && !t.campur) return; t.eol = k; t.campur = false; s.last = null; s.touch(); W?.lukisStat(); };
  t.bacaUlang = async (k) => { await s.save(); t.paksa = k; await s.reload(); };
  const lagi = (f) => (x) => { ubahPilihan(x, f); return true; };
  const tombol = [
    { key: 'Mod-d', run: K.copyLineDown, preventDefault: true }, { key: 'Mod-Alt-d', run: K.selectNextOccurrence }, { key: 'Mod-l', run: K.deleteLine, preventDefault: true }, { key: 'Mod-Shift-ArrowUp', run: K.moveLineUp }, { key: 'Mod-Shift-ArrowDown', run: K.moveLineDown }, { key: 'Mod-j', run: (x) => ubahBaris(x, (l) => [l.map((y) => y.trim()).join(' ')]), preventDefault: true },
    { key: 'Mod-u', run: lagi((q) => q.toLowerCase()), preventDefault: true }, { key: 'Mod-Shift-u', run: lagi((q) => q.toUpperCase()), preventDefault: true }, { key: 'Mod-q', run: K.toggleComment, preventDefault: true }, { key: 'Mod-g', run: (x) => W.pintas.keBaris(x), preventDefault: true }, { key: 'Mod-b', run: K.cursorMatchingBracket, preventDefault: true },
    { key: 'Mod-h', run: (x) => { K.openSearchPanel(x); requestAnimationFrame(() => x.dom.querySelector('.cm-search [name=replace]')?.focus()); return true; }, preventDefault: true }, { key: 'Mod-Shift-f', run: () => W.pintas.cariSemua(), preventDefault: true }, { key: 'Mod-F2', run: (x) => pasangTanda(x) }, { key: 'F2', run: (x) => keTanda(x, 1) }, { key: 'Shift-F2', run: (x) => keTanda(x, -1) },
    { key: 'Alt-0', run: K.foldAll }, { key: 'Alt-Shift-0', run: K.unfoldAll }, { key: 'Mod-Alt-n', run: () => W.pintas.baru() },
  ];
  t.view = new K.EditorView({
    parent: t.body,
    state: K.EditorState.create({
      doc: isi,
      extensions: [
        K.EditorState.phrases.of(FRASA), tanda, C.tampil.of(tampilan()), C.bahasa.of(t.bahasa ? K.BAHASA[t.bahasa]() : []), C.baca.of([]),
        K.highlightSpecialChars(), K.history(), K.drawSelection(), K.dropCursor(), K.EditorState.allowMultipleSelections.of(true), K.indentOnInput(), K.indentUnit.of('    '), K.EditorState.tabSize.of(4), K.syntaxHighlighting(WARNA), K.bracketMatching(), K.closeBrackets(), K.rectangularSelection(), K.crosshairCursor(), K.highlightActiveLine(),
        K.search({ top: true }), besar ? [] : K.highlightSelectionMatches(), besar || ketik() ? [] : [K.autocompletion(), K.EditorState.languageData.of(() => [{ autocomplete: K.completeAnyWord }])],
        K.placeholder('Tulis di sini…'), K.EditorView.contentAttributes.of({ 'aria-label': 'Isi teks', spellcheck: 'false', ...(ketik() ? {} : { autocapitalize: 'off', autocorrect: 'off' }) }),
        K.keymap.of([...tombol, ...K.closeBracketsKeymap, ...K.searchKeymap, ...K.defaultKeymap, ...K.historyKeymap, ...K.foldKeymap, ...K.completionKeymap, K.indentWithTab]),
        K.EditorView.updateListener.of((u) => { if (u.docChanged && !s.loading) { const d = s.dirty !== s.saved; s.touch(); if (!d) W?.lukis(); } if ((u.docChanged || u.selectionSet) && W?.aktif === t) { cancelAnimationFrame(t.rf); t.rf = requestAnimationFrame(() => W?.lukisStat()); } }),
      ],
    }),
  });
  s.last = s.read();
  const asli = s.status.bind(s); s.status = (...a) => { asli(...a); if (W && a[1] !== 'pencil') queueMicrotask(() => W?.lukis()); };
  if (t.biner) { s.readOnly(); t.view.dispatch({ effects: C.baca.reconfigure(K.EditorState.readOnly.of(true)) }); if (!W.memulihkan) toast('File ini bukan teks biasa, jadi hanya bisa dilihat supaya isinya tidak rusak.', { long: true }); }
  const buku = /\.(txt|md|html?|csv|tsv)$/i.test(node.name), md = /\.md$/i.test(node.name), T1 = () => t.view.state, pilihan = () => T1().sliceDoc(T1().selection.main.from, T1().selection.main.to), semua = () => T1().doc.toString();
  const bacaBuku = guard(async () => { await s.save(); await t.close(); await (await import('./apps.js')).openNode(s.node, 'ebook'); });
  if (buku) t.extra.prepend(btn('book-open', 'Baca sebagai ebook', bacaBuku));
  s.more = () => [buku && { label: 'Baca sebagai ebook', icon: 'book-open', run: bacaBuku }, original(s.node), { label: 'Cetak atau simpan PDF', icon: 'printer', run: () => printHTML(s.node.name, 'pre{font:11pt/1.5 Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}', h('pre', null, semua())) }];
  const put = (x, a, b) => { t.view.dispatch({ changes: { from: a, to: b, insert: x }, selection: { anchor: a + t.view.state.toText(x).length }, scrollIntoView: true, userEvent: 'input' }); t.view.focus(); };
  /** Baris pertama jawaban AI menyebut ke mana hasilnya ditulis. */
  const TANDA = /^\s*(?:```\w*\s*\n)?\s*\[(GANTI|SISIP|TAMBAH)\][ \t]*\r?\n?/i;
  const langsung = (r, { utuh }) => {
    const m = TANDA.exec(r); if (!m) return null; let x = r.slice(m[0].length); if (/^\s*```/.test(m[0])) x = x.replace(/\n?```\s*$/, '');
    const pagar = /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(x); if (pagar) x = pagar[1]; if (!md && !t.bahasa) x = plain(x); x = x.replace(/\s+$/, '');
    const S = T1(), q = S.selection.main, n = S.doc.length, cara = m[1].toUpperCase();
    // jawaban terpotong atau file yang tidak terbaca utuh tidak pernah menimpa isi
    if (S.readOnly || !x || cara === 'GANTI' && !utuh) return { teks: x };
    let [a, b, y] = cara === 'GANTI' ? q.empty ? [0, n, x] : [q.from, q.to, x] : cara === 'SISIP' ? [q.to, q.to, x] : [n, n, (n && !/\n$/.test(S.sliceDoc(Math.max(0, n - 1))) ? '\n' : '') + x];
    const lama = S.sliceDoc(a, b), isiBaru = S.toText(y); if (lama === isiBaru.toString()) return { teks: x };
    t.view.dispatch({ changes: { from: a, to: b, insert: isiBaru }, selection: { anchor: a + isiBaru.length }, scrollIntoView: true, userEvent: 'input.ai' });
    const hasil = T1().doc.toString();
    return { teks: x, selesai: cara === 'GANTI' ? lama ? q.empty ? 'Isi file sudah diganti dengan hasil AI.' : 'Teks yang dipilih sudah diganti.' : 'Hasil AI sudah ditulis ke file.' : cara === 'SISIP' ? 'Hasil AI sudah disisipkan di kursor.' : 'Hasil AI sudah ditambahkan di akhir file.', urung: () => { if (T1().doc.toString() !== hasil) return false; t.view.dispatch({ changes: { from: a, to: a + isiBaru.length, insert: lama }, selection: { anchor: a, head: a + t.view.state.toText(lama).length }, userEvent: 'undo.ai' }); return true; } };
  };
  attach(t, {
    langsung,
    rules: `Aplikasi ini bisa menulis langsung ke file. Bila pengguna meminta mengubah, memperbaiki, menerjemahkan, menulis, atau menambah isi file, baris pertama jawaban harus tepat salah satu tanda ini: [GANTI] bila hasil Anda menggantikan teks yang dipilih, atau seluruh isi file bila tidak ada pilihan (tulis isi lengkapnya, jangan dipotong); [SISIP] bila ditulis di kursor; [TAMBAH] bila ditambahkan di akhir file. Setelah tanda itu tulis hanya isinya, tanpa penjelasan. Bila pengguna hanya bertanya, minta penjelasan, atau minta ringkasan untuk dibaca, jawab biasa tanpa tanda.\n` + (md ? 'Tulis hasil dalam Markdown.' : t.bahasa ? `Isi file ini kode ${t.bahasa}. Bila diminta mengubahnya, tulis kodenya saja tanpa penjelasan dan tanpa pagar kode.` : 'Tulis hasil sebagai teks biasa tanpa tanda Markdown.'),
    actions: t.bahasa && !md ? [['Jelaskan kode', 'Jelaskan kode ini dalam bahasa Indonesia yang sederhana.'], ['Cari kesalahan', 'Cari kesalahan pada kode ini, lalu jelaskan cara memperbaikinya.'], ['Tambahkan komentar', 'Tambahkan komentar singkat berbahasa Indonesia pada kode ini. Tulis kodenya saja.'], ['Rapikan kode', 'Rapikan kode ini tanpa mengubah cara kerjanya. Tulis kodenya saja.'], ['Tulis kode untuk…', `Tulis kode ${t.bahasa} untuk:`]] : [['Rapikan catatan', 'Rapikan catatan ini: perbaiki ejaan dan susun menurut topik. Tulis hasilnya saja.'], ['Ringkas', 'Ringkas isi ini menjadi poin-poin penting.'], ['Ambil daftar tugas', 'Ambil daftar tugas dari isi ini, lengkap dengan penanggung jawab dan tenggat bila disebut.'], ['Ubah jadi notulen', 'Ubah catatan ini menjadi notulen rapat yang rapi.'], ['Terjemahkan ke Inggris', 'Terjemahkan isi ini ke bahasa Inggris. Tulis hasilnya saja.'], ['Tulis tentang…', 'Tulis catatan tentang:']],
    source: () => { const x = pilihan(), y = semua(); return x ? { title: 'Teks yang dipilih pengguna', text: x, note: `Membaca pilihan: ${x.length.toLocaleString('id-ID')} huruf` } : { text: y, note: y ? 'Membaca seluruh isi file' : 'File masih kosong' }; },
    apply: (r) => { const pagar = /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(r), x = md ? r : t.bahasa ? (pagar ? pagar[1] : r) : plain(r), m = T1().selection.main, sel = !m.empty; return [
      sel && { label: 'Ganti pilihan', run: () => { const q = T1().selection.main; put(x, q.from, q.to); } },
      { label: 'Sisipkan di kursor', icon: 'plus', run: () => { const q = T1().selection.main; put(x, q.to, q.to); } },
      !sel && T1().doc.length > 0 && { label: 'Ganti seluruh isi', icon: 'file-text', run: () => put(x, 0, T1().doc.length) }].filter(Boolean); },
  });
  win.tabs.push(t); win.pilih(t);
}
