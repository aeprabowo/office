// Editor teks sederhana untuk catatan, .txt, .md, .csv, dan sejenisnya.
import { h, btn, guard, printHTML } from './core.js';
import { FileSession, original } from './session.js';
import { attach } from './ai-panel.js';
import { plain } from './ai-format.js';

export async function open(node) {
  const s = new FileSession(node, { icon: 'sticky-note', color: '#8a7a2e', w: 720, h: 560 });
  const t = h('textarea.plain', { spellcheck: false, 'aria-label': 'Isi teks', placeholder: 'Tulis di sini…', oninput: () => s.touch() });
  s.read = () => t.value;
  s.load = (x) => { t.value = x; };
  const buku = /\.(txt|md|html?|csv|tsv)$/i.test(node.name), baca = guard(async () => { await s.save(); await s.win.close(); await (await import('./apps.js')).openNode(s.node, 'ebook'); });
  if (buku) s.win.extra.prepend(btn('book-open', 'Baca sebagai ebook', baca));
  s.more = () => [buku && { label: 'Baca sebagai ebook', icon: 'book-open', run: baca }, original(node), { label: 'Cetak atau simpan PDF', icon: 'printer', run: () => printHTML(node.name, 'pre{font:11pt/1.5 Consolas,monospace;white-space:pre-wrap}', h('pre', null, t.value)) }];
  t.value = await s.text(); s.last = t.value;
  s.win.body.append(t);
  const put = (x, a, b) => { t.focus(); t.setSelectionRange(a, b); if (!document.execCommand('insertText', false, x)) { t.setRangeText(x, a, b, 'end'); s.touch(); } };
  const md = /\.md$/i.test(node.name);
  attach(s.win, {
    rules: md ? 'Tulis hasil dalam Markdown.' : 'Tulis hasil sebagai teks biasa tanpa tanda Markdown.',
    actions: [['Rapikan catatan', 'Rapikan catatan ini: perbaiki ejaan dan susun menurut topik. Tulis hasilnya saja.'], ['Ringkas', 'Ringkas isi ini menjadi poin-poin penting.'], ['Ambil daftar tugas', 'Ambil daftar tugas dari isi ini, lengkap dengan penanggung jawab dan tenggat bila disebut.'], ['Ubah jadi notulen', 'Ubah catatan ini menjadi notulen rapat yang rapi.'], ['Terjemahkan ke Inggris', 'Terjemahkan isi ini ke bahasa Inggris. Tulis hasilnya saja.'], ['Tulis tentang…', 'Tulis catatan tentang:']],
    source: () => { const x = t.value.slice(t.selectionStart, t.selectionEnd); return x ? { title: 'Teks yang dipilih pengguna', text: x, note: `Membaca pilihan: ${x.length.toLocaleString('id-ID')} huruf` } : { text: t.value, note: t.value ? 'Membaca seluruh catatan' : 'Catatan masih kosong' }; },
    apply: (r) => { const x = md ? r : plain(r), sel = t.selectionStart !== t.selectionEnd; return [
      sel && { label: 'Ganti pilihan', run: () => put(x, t.selectionStart, t.selectionEnd) },
      { label: 'Sisipkan di kursor', icon: 'plus', run: () => put(x, t.selectionEnd, t.selectionEnd) },
      !sel && t.value && { label: 'Ganti seluruh isi', icon: 'file-text', run: () => put(x, 0, t.value.length) }].filter(Boolean); },
  });
  t.focus();
}
