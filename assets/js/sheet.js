// Spreadsheet. Mesinnya Univer, berjalan di bingkai lembar.html.
import { h, bus, guard, toast, dialog, promptBox, pickFiles, shrinkImage } from './core.js';
import { ribbon, fileMenu, fileTab, pickColor, COLORS, readClip, shortcuts } from './ribbon.js';
import { FileSession } from './session.js';
import { picker, applyTo, check } from './fonts.js';
import { attach, previewCells } from './ai-panel.js';
import { cellsOf, a1, FORMAT_CELLS } from './ai-format.js';

const typed = (x) => (typeof x === 'number' ? { v: x, t: 2 } : typeof x === 'boolean' ? { v: x ? 1 : 0, t: 3 } : x[0] === '=' ? { f: x } : { v: x, t: 1 });
/** Baris dari AI menjadi isi sel. null berarti sel dibiarkan. */
export const cellData = (rows, start = { r: 0, c: 0 }) => Object.fromEntries(rows.map((r, i) => [start.r + i, Object.fromEntries(r.map((x, j) => [start.c + j, x]).filter(([, x]) => x != null).map(([j, x]) => [j, typed(x)]))]));
/** Isi lembar sebagai teks untuk dibaca AI: "3: A=Kertas | C=20000 (=A3*B3)". */
function sheetText(book, id) {
  const sh = book.sheets[id], st = (c) => (typeof c.s === 'string' ? book.styles?.[c.s] : c.s) || {}, out = [];
  for (const [r, row] of Object.entries(sh.cellData || {})) {
    const p = Object.entries(row || {}).filter(([, c]) => c && ((c.v != null && c.v !== '') || c.f || c.p)).map(([c, x]) => {
      const v = x.p?.body?.dataStream?.replace(/\r\n$/, '') ?? x.v ?? '', date = typeof v === 'number' && /[dy]/i.test((st(x).n?.pattern || '').replace(/"[^"]*"|\[[^\]]*\]/g, ''));
      return `${a1(+r, +c).replace(/\d+$/, '')}=${date ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : v}${x.f ? ` (${x.f})` : ''}`;
    });
    if (p.length) out.push(`${+r + 1}: ${p.join(' | ')}`);
  }
  return out;
}

const dark = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); };
function frame(box) {
  return new Promise((ok, no) => {
    const f = h('iframe.sheet', { title: 'Lembar kerja', src: 'lembar.html' }), w = h('p.boot', null, 'Menyiapkan spreadsheet…');
    f.onload = () => { w.remove(); const m = f.contentWindow.meja; if (m) { m.doc = f.contentDocument; ok(m); } else no(new Error('Spreadsheet gagal dimuat. Muat ulang halaman.')); };
    box.append(w, f);
  });
}

export async function open(node) {
  const s = new FileSession(node, { icon: 'table-2', color: '#1c8a57', w: 1120, h: 700 });
  const wrap = h('div.edwrap'); s.win.body.append(wrap); // bingkai tidak boleh dipindah setelah dimuat
  const [m, t] = await Promise.all([frame(wrap), s.text()]);
  const opt = { dark: dark() };
  m.init(JSON.parse(t), opt);
  s.read = () => JSON.stringify(m.get());
  s.last = s.read();
  s.load = (x) => { m.init(JSON.parse(x), opt); };
  s.beforeClose = async () => { await m.commit(); if (s.read() !== s.last) s.touch(); };
  m.onchange = () => { if (!s.loading) s.touch(); };
  m.onsave = guard(async () => { await s.beforeClose(); await s.save(); toast('Tersimpan'); });
  s.more = () => [
    { label: 'Unduh sebagai Excel', icon: 'download', run: async () => { await m.commit(); await (await import('./xlsx.js')).exportXlsx(m.get(), s.win.title); } },
    { label: 'Unduh lembar aktif sebagai CSV', icon: 'download', run: async () => { await m.commit(); (await import('./xlsx.js')).exportCsv(m.get(), m.book().getActiveSheet().getSheetId(), s.win.title); } },
    { label: 'Cetak atau simpan PDF', icon: 'printer', run: async () => { await m.commit(); (await import('./xlsx.js')).printSheet(m.get(), m.book().getActiveSheet().getSheetId(), s.win.title); } },
  ];
  tools(s, m);
  attach(s.win, {
    rules: 'File ini adalah spreadsheet. Setiap baris ditulis "nomor baris: kolom=nilai (rumus)".\n' + FORMAT_CELLS + '\nUntuk pertanyaan biasa, jawab dengan teks saja.',
    hint: 'Misalnya: hitung total per bulan…',
    actions: [['Jelaskan isi lembar', 'Jelaskan isi dan maksud lembar ini secara singkat, termasuk cara kerja rumusnya.'], ['Analisis data', 'Analisis data ini: angka penting, pola, dan hal yang perlu diperhatikan. Sebutkan sel yang menjadi dasar.'], ['Periksa kesalahan', 'Periksa lembar ini: rumus yang salah, data ganda, data kosong, atau angka yang janggal. Sebutkan selnya dan cara memperbaikinya.'], ['Tambah baris total', 'Tambahkan baris total di bawah data dengan rumus SUM untuk kolom angka.'], ['Buat rumus untuk…', 'Buatkan rumus di sel yang sedang dipilih untuk:'], ['Isi tabel tentang…', 'Isi mulai dari sel yang sedang dipilih dengan tabel tentang:']],
    source: async () => {
      await m.commit();
      const ws = m.book().getActiveSheet(), t = sheetText(m.get(), ws.getSheetId()), sel = ws.getActiveRange()?.getA1Notation() || 'A1';
      return { title: `Lembar "${ws.getSheetName()}", sel yang sedang dipilih: ${sel}`, text: t.join('\n') || '(lembar masih kosong)', note: `Membaca lembar ${ws.getSheetName()} · sel ${sel}` };
    },
    preview: previewCells,
    apply: (t) => {
      const d = cellsOf(t); if (!d) return [];
      const at = () => { const r = d.start ? null : m.book().getActiveSheet().getActiveRange(); return d.start || { r: r?.getRow() || 0, c: r?.getColumn() || 0 }; };
      const p = at(), w = Math.max(...d.rows.map((r) => r.length));
      return [{ label: d.start ? `Tulis ke ${a1(p.r, p.c)}:${a1(p.r + d.rows.length - 1, p.c + w - 1)}` : 'Tulis di sel terpilih', icon: 'table-2', run: async () => { await m.commit(); m.write(d.rows.map((r) => r.map((x) => (x == null ? null : typed(x)))), at()); toast('Sel sudah diisi. Tekan Ctrl+Z di lembar untuk mengurungkan.'); } }];
    },
  });
  return m;
}

const NUMS = [['Umum', 'General'], ['Angka 1.234,50', '#,##0.00'], ['Angka bulat 1.234', '#,##0'], ['Rupiah Rp1.234', '"Rp"#,##0'], ['Akuntansi (minus dalam kurung)', '#,##0_);(#,##0)'], ['Persen 12,5%', '0.0%'], ['Tanggal 31/12/2026', 'dd/mm/yyyy'], ['Tanggal panjang', 'd mmmm yyyy'], ['Jam 14:30', 'hh:mm'], ['Teks (NIK, telepon)', '@']];
const LINES = [['Semua garis', 'all'], ['Garis luar', 'outside'], ['Garis dalam', 'inside'], ['Atas', 'top'], ['Bawah', 'bottom'], ['Kiri', 'left'], ['Kanan', 'right'], ['Tanpa garis', 'none']];

/** Pita alat dan menu spreadsheet. */
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36];
function tools(s, m) {
  const cmd = (id, p) => async () => { await m.cmd(id, p); }, rg = () => { const r = m.range(); if (!r) throw new Error('Pilih sel dulu.'); return r; }, ws = () => m.sheet();
  const st = () => { try { return m.range()?.getCellStyleData() || {}; } catch { return {}; } };
  const c = (id) => 'sheet.command.' + id;
  // Pilihan yang sampai ke baris atau kolom terakhir dipersempit ke sel berisi
  const data = () => { let r = rg(); if (r.getWidth() * r.getHeight() === 1) r = r.getDataRegion(); return r; };
  const values = () => data().getRawValues();
  const auto = (fn) => async () => {
    await m.commit(); const r = rg(), r0 = r.getRow(), c0 = r.getColumn(), H = r.getHeight(), W = r.getWidth(), g = ws(), isN = (a, b) => a >= 0 && b >= 0 && typeof g.getRange(a, b).getRawValue() === 'number';
    if (H * W > 1) { for (let j = 0; j < W; j++) g.getRange(r0 + H, c0 + j).setFormula(`=${fn}(${a1(r0, c0 + j)}:${a1(r0 + H - 1, c0 + j)})`); g.getRange(r0 + H, c0, 1, W).activate(); return; }
    let a = r0; while (isN(a - 1, c0)) a--; let b = c0; if (a === r0) while (isN(r0, b - 1)) b--;
    if (a === r0 && b === c0) throw new Error('Tidak ada angka di atas atau di kiri sel ini. Pilih dulu sel yang mau dihitung.');
    r.setFormula(`=${fn}(${a < r0 ? a1(a, c0) + ':' + a1(r0 - 1, c0) : a1(r0, b) + ':' + a1(r0, c0 - 1)})`);
  };
  // Baris judul (semua teks, sementara baris di bawahnya berisi angka atau tanggal) tidak ikut diurutkan
  const sort = (asc) => async () => {
    await m.commit(); const act = rg(), col = act.getColumn(); let r = data(); const v = r.getRawValues(), text = (x) => typeof x === 'string' && x !== '';
    const head = v.length > 1 && v[0].every((x) => x == null || x === '' || text(x)) && v[0].some((x, i) => text(x) && v.slice(1).some((y) => typeof y[i] === 'number'));
    if (head) { r = ws().getRange(r.getRow() + 1, r.getColumn(), r.getHeight() - 1, r.getWidth()); r.activate(); }
    r.sort({ column: Math.max(0, col - r.getColumn()), ascending: asc });
  };
  const chart = (type) => async () => { await m.commit(); const r = data(), vals = values(), row = r.getRow(), col = r.getColumn() + r.getWidth(); await (await import('./chart.js')).chartDialog(vals, type, async (src, w, h2) => { const g = ws(), im = await g.newOverGridImage().setSource(src).setColumn(col + 1).setRow(row).setWidth(Math.round(w * 0.7)).setHeight(Math.round(h2 * 0.7)).buildAsync(); g.insertImages([im]); }); };
  const image = async () => { const [f] = await pickFiles('image/*'); if (!f) return; const i = await shrinkImage(f, 1200), k = Math.min(1, 420 / i.w), r = rg(), g = ws(); g.insertImages([await g.newOverGridImage().setSource(i.src).setColumn(r.getColumn()).setRow(r.getRow()).setWidth(Math.round(i.w * k)).setHeight(Math.round(i.h * k)).buildAsync()]); };
  const size = (what) => async () => { const r = rg(), row = what === 'baris', v = await promptBox(`${row ? 'Tinggi baris' : 'Lebar kolom'} (piksel)`, String(row ? ws().getRowHeight(r.getRow()) : ws().getColumnWidth(r.getColumn()))); const n = parseInt(v, 10); if (n > 0 && n < 2000) { if (row) ws().setRowHeights(r.getRow(), r.getHeight(), n); else ws().setColumnWidths(r.getColumn(), r.getWidth(), n); } };
  const table = (i) => () => { const r = data(), [hd, a, ln] = [['#0e6b5c', '#e3efec', '#b9c4c1'], ['#2f6bd0', '#e4edfb', '#b9c6de'], ['#c2571f', '#fdeee3', '#e2c7b4'], ['#3b4248', '#eef0f1', '#c3c8cb']][i], g = ws(), y = r.getRow(), x = r.getColumn(), H = r.getHeight(), W = r.getWidth();
    if (H < 2) throw new Error('Pilih tabel yang punya baris judul dan isi.'); r.setBorder('all', 1, ln); g.getRange(y, x, 1, W).setBackgroundColor(hd).setFontColor('#ffffff').setFontWeight('bold'); for (let k = 1; k < H; k++) g.getRange(y + k, x, 1, W).setBackgroundColor(k % 2 ? '#ffffff' : a); };
  const paste = async () => { const it = await readClip(); if (!it) return; let t = '', html = ''; for (const i of it) { if (i.types.includes('text/plain')) t = await (await i.getType('text/plain')).text(); if (i.types.includes('text/html')) html = await (await i.getType('text/html')).text(); } if (!t && !html) throw new Error('Tidak ada teks di papan klip.'); if (html) await m.cmd(c('paste-by-short-key'), { htmlContent: html, textContent: t }); else { const r = rg(); m.write(t.replace(/\r?\n$/, '').split(/\r?\n/).map((l) => l.split('\t').map((v) => typed(v !== '' && Number.isFinite(+v) && !/^0\d/.test(v) ? +v : v))), { r: r.getRow(), c: r.getColumn() }); } };
  const val = (kind) => async () => {
    const r = rg(), F = m.api();
    if (kind === 'list') { const t = h('textarea.f.ta', { rows: 6, placeholder: 'Lunas\nBelum lunas\nDibatalkan', 'aria-label': 'Pilihan' }); if (!await dialog({ title: 'Daftar pilihan di sel', body: h('div', null, h('p', null, 'Tulis satu pilihan per baris. Sel yang dipilih akan punya menu berisi pilihan ini.'), t), buttons: [{ label: 'Batal' }, { label: 'Pasang', value: true, primary: true }] })) return; const l = t.value.split('\n').map((x) => x.trim()).filter(Boolean); if (!l.length) return; r.setDataValidation(F.newDataValidation().requireValueInList(l).build()); }
    else if (kind === 'check') r.setDataValidation(F.newDataValidation().requireCheckbox().build()); else r.setDataValidation(null);
  };
  const find = cmd('ui.operation.open-find-dialog'), rep = cmd('ui.operation.open-replace-dialog');
  const fill = (key) => () => pickColor(COLORS, (x) => { const r = rg(); if (key === 'bg') { if (x) r.setBackgroundColor(x); else m.cmd(c('reset-background-color')); } else if (x) r.setFontColor(x); else m.cmd(c('reset-text-color')); }, key === 'bg' ? 'Tanpa warna' : 'Warna bawaan');
  const font = picker(() => st().ff || 'Arial', guard(async (f) => { rg().setFontFamily(f); await fonts([f]); font.paint(); }), 138);
  const fonts = async (l) => { await applyTo(m.doc, l); try { ws().refreshCanvas(); } catch { /* lembar sedang dimuat */ } };
  const onFont = guard((e) => fonts([e.detail])); bus.addEventListener('fonts', onFont); s.destroy = () => bus.removeEventListener('fonts', onFont);
  const used = [...new Set([...Object.values(m.get().styles || {}).map((x) => x?.ff), ...Object.values(m.get().sheets).flatMap((x) => Object.values(x.cellData || {}).flatMap((y) => Object.values(y || {}).map((z) => z?.s?.ff)))].filter(Boolean))]; fonts(used); check(used);
  const fsz = h('select', { 'aria-label': 'Ukuran huruf', onchange: guard(() => { rg().setFontSize(+fsz.value); }) }, SIZES.map((x) => h('option', { value: x }, x)));
  const nf = h('select', { 'aria-label': 'Format angka', style: 'width:150px', onchange: guard(() => { rg().setNumberFormat(nf.value); }) }, NUMS.map(([l, v]) => h('option', { value: v }, l)));
  const A = {
    undo: { i: 'undo-2', l: 'Urungkan', key: 'Ctrl+Z', r: () => m.api().undo() }, redo: { i: 'redo-2', l: 'Ulangi', key: 'Ctrl+Y', r: () => m.api().redo() },
    cut: { i: 'scissors', l: 'Potong', key: 'Ctrl+X', r: cmd('univer.command.cut') }, copy: { i: 'copy', l: 'Salin', key: 'Ctrl+C', r: cmd('univer.command.copy') }, paste: { i: 'clipboard-paste', l: 'Tempel', key: 'Ctrl+V', r: paste, big: true }, painter: { i: 'paintbrush', l: 'Salin format', r: cmd(c('set-once-format-painter')) },
    bold: { i: 'bold', l: 'Tebal', key: 'Ctrl+B', r: cmd(c('set-range-bold')), on: () => st().bl }, italic: { i: 'italic', l: 'Miring', key: 'Ctrl+I', r: cmd(c('set-range-italic')), on: () => st().it }, under: { i: 'underline', l: 'Garis bawah', key: 'Ctrl+U', r: cmd(c('set-range-underline')), on: () => st().ul?.s }, strike: { i: 'strikethrough', l: 'Coret', r: cmd(c('set-range-stroke')), on: () => st().st?.s },
    grow: { i: 'a-arrow-up', l: 'Perbesar huruf', r: cmd(c('set-range-font-increase')) }, shrink: { i: 'a-arrow-down', l: 'Perkecil huruf', r: cmd(c('set-range-font-decrease')) },
    fill: { i: 'paint-bucket', l: 'Warna sel', r: fill('bg') }, color: { i: 'baseline', l: 'Warna huruf', r: fill('fg') }, lines: { i: 'grid-2x2', l: 'Garis tepi', m: () => LINES.map(([l, v]) => ({ label: l, icon: 'grid-2x2', run: () => rg().setBorder(v, v === 'none' ? 0 : 1, '#444444') })) },
    top: { i: 'align-vertical-justify-start', l: 'Rata atas', r: () => rg().setVerticalAlignment('top'), on: () => st().vt === 1 }, mid: { i: 'align-vertical-justify-center', l: 'Tengah tegak', r: () => rg().setVerticalAlignment('middle'), on: () => st().vt === 2 }, bot: { i: 'align-vertical-justify-end', l: 'Rata bawah', r: () => rg().setVerticalAlignment('bottom'), on: () => st().vt === 3 },
    left: { i: 'align-left', l: 'Rata kiri', r: () => rg().setHorizontalAlignment('left'), on: () => st().ht === 1 }, center: { i: 'align-center', l: 'Rata tengah', r: () => rg().setHorizontalAlignment('center'), on: () => st().ht === 2 }, right: { i: 'align-right', l: 'Rata kanan', r: () => rg().setHorizontalAlignment('right'), on: () => st().ht === 3 },
    wrap: { i: 'wrap-text', l: 'Bungkus teks', txt: true, r: () => rg().setWrap(st().tb !== 3), on: () => st().tb === 3 }, merge: { i: 'table-cells-merge', l: 'Gabung sel', txt: true, m: () => [{ label: 'Gabung dan ketengahkan', icon: 'table-cells-merge', run: () => { rg().merge(); rg().setHorizontalAlignment('center'); } }, { label: 'Gabung per baris', icon: 'table-cells-merge', run: () => { rg().mergeAcross(); } }, { label: 'Gabung per kolom', icon: 'table-cells-merge', run: () => { rg().mergeVertically(); } }, { label: 'Pisahkan sel', icon: 'table-cells-split', run: () => { rg().breakApart(); } }] },
    rotate: { i: 'rotate-ccw', l: 'Putar teks', m: () => [[0, 'Mendatar'], [-45, 'Miring ke atas'], [45, 'Miring ke bawah'], [-90, 'Tegak ke atas'], [90, 'Tegak ke bawah']].map(([d, l]) => ({ label: l, icon: 'rotate-ccw', run: () => { rg().setTextRotation(d); } })) },
    rp: { i: 'banknote', l: 'Format Rupiah', r: () => rg().setNumberFormat('"Rp"#,##0') }, pct: { i: 'percent', l: 'Format persen', r: cmd(c('numfmt.set.percent')) }, more: { i: 'decimals-arrow-right', l: 'Tambah desimal', r: cmd(c('numfmt.add.decimal.command')) }, less: { i: 'decimals-arrow-left', l: 'Kurangi desimal', r: cmd(c('numfmt.subtract.decimal.command')) },
    cond: { i: 'palette', l: 'Format bersyarat', big: true, r: cmd('sheet.operation.open.conditional.formatting.panel', { value: 2 }) }, table: { i: 'table-properties', l: 'Gaya tabel', big: true, m: () => ['Hijau', 'Biru', 'Oranye', 'Abu-abu'].map((l, i) => ({ label: l, icon: 'table-properties', run: table(i) })) },
    ins: { i: 'between-horizontal-start', l: 'Sisipkan', txt: true, m: () => [['Baris di atas', 'insert-row-before'], ['Baris di bawah', 'insert-row-after'], ['Kolom di kiri', 'insert-col-before'], ['Kolom di kanan', 'insert-col-after']].map(([l, x]) => ({ label: l, icon: 'plus', run: cmd(c(x)) })).concat({ label: 'Lembar baru', icon: 'file-plus', run: cmd(c('insert-sheet')) }) },
    del: { i: 'trash', l: 'Hapus', txt: true, m: () => [['Baris terpilih', 'remove-row'], ['Kolom terpilih', 'remove-col'], ['Sel, geser ke atas', 'delete-range-move-up'], ['Sel, geser ke kiri', 'delete-range-move-left']].map(([l, x]) => ({ label: l, icon: 'minus', run: cmd(c(x)) })).concat('-', { label: 'Lembar ini', icon: 'trash-2', danger: true, off: m.book().getSheets().length < 2, run: cmd(c('remove-sheet-confirm')) }) },
    fmt: { i: 'move-horizontal', l: 'Ukuran', txt: true, m: () => [{ label: 'Tinggi baris', icon: 'move-vertical', run: size('baris') }, { label: 'Lebar kolom', icon: 'move-horizontal', run: size('kolom') }, { label: 'Lebar kolom otomatis', icon: 'move-horizontal', run: () => { const r = rg(); ws().autoResizeColumns(r.getColumn(), r.getWidth()); } }, { label: 'Tinggi baris otomatis', icon: 'move-vertical', run: () => { const r = rg(); ws().autoResizeRows(r.getRow(), r.getHeight()); } }, '-', { label: 'Sembunyikan baris', icon: 'eye', run: cmd(c('hide-row-confirm')) }, { label: 'Sembunyikan kolom', icon: 'eye', run: cmd(c('hide-col-confirm')) }, { label: 'Tampilkan yang tersembunyi', icon: 'eye', run: async () => { await m.cmd(c('set-selected-rows-visible')); await m.cmd(c('set-selected-cols-visible')); } }] },
    sum: { i: 'sigma', l: 'Jumlah otomatis', s: 'Jumlah', big: true, m: () => [['Jumlah (SUM)', 'SUM'], ['Rata-rata (AVERAGE)', 'AVERAGE'], ['Banyak angka (COUNT)', 'COUNT'], ['Terbesar (MAX)', 'MAX'], ['Terkecil (MIN)', 'MIN']].map(([l, f]) => ({ label: l, icon: 'sigma', run: auto(f) })).concat('-', { label: 'Fungsi lain', icon: 'square-function', run: cmd('formula-ui.operation.more-functions') }) },
    sort: { i: 'arrow-down-a-z', l: 'Urutkan', txt: true, m: () => [{ label: 'A ke Z, kecil ke besar', icon: 'arrow-down-a-z', run: sort(true) }, { label: 'Z ke A, besar ke kecil', icon: 'arrow-up-a-z', run: sort(false) }, { label: 'Urutan khusus', icon: 'list-filter', run: cmd(c('sort-range-custom')) }] },
    filter: { i: 'funnel', l: 'Filter', txt: true, r: async () => { const r = rg(); if (!r.getFilter() && !ws().getFilter() && r.getWidth() * r.getHeight() === 1) data().activate(); await m.cmd(c('smart-toggle-filter')); }, on: () => { try { return !!ws().getFilter(); } catch { return false; } } },
    find: { i: 'search', l: 'Cari', key: 'Ctrl+F', txt: true, r: find }, rep: { i: 'replace', l: 'Ganti', txt: true, r: rep }, clear: { i: 'eraser', l: 'Bersihkan', txt: true, m: () => [['Isi saja', 'clear-selection-content'], ['Format saja', 'clear-selection-format'], ['Semuanya', 'clear-selection-all']].map(([l, x]) => ({ label: l, icon: 'eraser', run: cmd(c(x)) })) },
    img: { i: 'image-plus', l: 'Gambar', big: true, r: image }, link: { i: 'link', l: 'Tautan', big: true, r: cmd('sheet.operation.insert-hyper-link') }, note: { i: 'message-square-text', l: 'Catatan sel', big: true, r: cmd('sheet.operation.add-note-popup') },
    chart: [['col', 'chart-column', 'Kolom'], ['line', 'chart-line', 'Garis'], ['bar', 'chart-column', 'Batang'], ['part', 'chart-pie', 'Bagian']].map(([k, i, l]) => ({ i, l: 'Bagan ' + l.toLowerCase(), s: l, big: true, r: chart(k) })),
    freeze: { i: 'snowflake', l: 'Bekukan', big: true, m: () => [['Baris pertama', 'set-first-row-frozen'], ['Kolom pertama', 'set-first-column-frozen'], ['Sampai sel terpilih', 'set-selection-frozen'], ['Lepaskan', 'cancel-frozen']].map(([l, x]) => ({ label: l, icon: 'snowflake', run: cmd(c(x)) })) },
    grid: { i: 'grid-3x3', l: 'Garis kisi', big: true, r: cmd(c('toggle-gridlines')) }, full: { i: 'expand', l: 'Layar penuh', big: true, r: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) },
    fx: { i: 'square-function', l: 'Semua fungsi', big: true, r: cmd('formula-ui.operation.more-functions') }, names: { i: 'tag', l: 'Nama rentang', big: true, r: cmd('sidebar.operation.defined-name', { value: 'open' }) },
    list: { i: 'list-checks', l: 'Daftar pilihan', big: true, r: val('list') }, check: { i: 'circle-check', l: 'Kotak centang', big: true, r: val('check') }, rule: { i: 'clipboard-check', l: 'Aturan validasi', big: true, r: cmd('data-validation.operation.open-validation-panel') }, noval: { i: 'eraser', l: 'Hapus validasi', big: true, r: val('') },
    split: { i: 'columns-2', l: 'Pecah teks ke kolom', big: true, r: () => rg().splitTextToColumns() }, lock: { i: 'lock', l: 'Kunci lembar', big: true, r: cmd(c('change-sheet-protection-from-sheet-bar')) },
  };
  const fxs = (n, i, l) => ({ i, l: n, big: true, m: () => l.map(([f, t]) => ({ label: `${f}: ${t}`, icon: 'square-function', run: () => m.cmd('formula-ui.operation.insert-function', { value: f }) })) });
  const zoom = (z) => () => ws().zoom(z), big = (x) => ({ ...x, big: true, txt: false }), more = s.more();
  const rib = ribbon(s.win, {
    quick: [A.undo, A.redo, { i: 'printer', l: 'Cetak atau simpan PDF', r: more[2].run }],
    menus: [['Berkas', () => fileMenu(s, 'sheet')],
      ['Edit', () => M([A.undo, A.redo, 0, A.cut, A.copy, A.paste, 0, A.find, A.rep, 0, ...X(A.clear)])],
      ['Tampilan', () => M([A.grid, A.full, 0, ...X(A.freeze)]).concat('-', [0.75, 1, 1.25, 1.5].map((z) => ({ label: `Zoom ${z * 100}%`, icon: 'zoom-in', run: zoom(z) })))],
      ['Sisipkan', () => M([...X(A.ins), 0, A.img, A.link, A.note, 0, ...A.chart])],
      ['Format', () => M([A.bold, A.italic, A.under, 0, A.wrap, ...X(A.merge), 0, A.cond]).concat('-', NUMS.map(([l, v]) => ({ label: l, icon: 'hash', run: () => rg().setNumberFormat(v) })))],
      ['Data', () => M([...X(A.sort), A.filter, 0, A.list, A.check, A.rule, A.noval, A.split])],
      ['Rumus', () => M([...X(A.sum), 0, A.names])],
      ['Bantuan', () => [{ label: 'Pintasan papan tik', icon: 'keyboard', run: () => shortcuts([['Ctrl+Z / Y', 'Urungkan / ulangi'], ['Ctrl+B / I / U', 'Tebal / miring / garis bawah'], ['Ctrl+F', 'Cari'], ['F2', 'Ubah isi sel'], ['Ctrl+Panah', 'Lompat ke ujung data'], ['Alt+Enter', 'Baris baru di dalam sel'], ['Ctrl+S', 'Simpan sekarang']]) }]]],
    tabs: [fileTab(s, 'sheet'),
      { n: 'Beranda', g: [{ n: 'Papan klip', c: [A.paste, [[A.cut], [A.copy]], [[A.painter]]] }, { n: 'Huruf', c: [[[{ el: font }, { el: fsz }, A.grow, A.shrink], [A.bold, A.italic, A.under, A.strike, A.lines, A.fill, A.color]]] }, { n: 'Perataan', c: [[[A.top, A.mid, A.bot, A.rotate], [A.left, A.center, A.right]], [[A.wrap], [A.merge]]] }, { n: 'Angka', c: [[[{ el: nf }], [A.rp, A.pct, A.more, A.less]]] }, { n: 'Gaya', c: [A.cond, A.table] }, { n: 'Sel', c: [[[A.ins, A.fmt], [A.del]]] }, { n: 'Mengedit', c: [A.sum, [[A.sort, A.find], [A.filter, A.rep]], [[A.clear]]] }] },
      { n: 'Sisipkan', g: [{ n: 'Bagan', c: A.chart }, { n: 'Objek', c: [A.img, A.link, A.note] }, { n: 'Isian', c: [A.check, A.list] }, { n: 'Sel', c: [big(A.ins)] }] },
      { n: 'Tata letak', g: [{ n: 'Cetak', c: [{ i: 'printer', l: 'Cetak atau PDF', big: true, r: more[2].run }, { i: 'file-down', l: 'Unduh Excel', big: true, r: more[0].run }, { i: 'file-down', l: 'Unduh CSV', big: true, r: more[1].run }] }, { n: 'Ukuran', c: [big(A.fmt)] }, { n: 'Lembar', c: [A.grid, { i: 'palette', l: 'Warna tab', big: true, r: () => pickColor(COLORS, (x) => ws().setTabColor(x || ''), 'Tanpa warna') }] }] },
      { n: 'Rumus', g: [{ n: 'Fungsi', c: [A.sum, A.fx] }, { n: 'Pustaka', c: [
        fxs('Logika', 'circle-help', [['IF', 'bila benar, bila salah'], ['IFERROR', 'ganti nilai galat'], ['AND', 'semua benar'], ['OR', 'salah satu benar'], ['IFS', 'beberapa syarat']]),
        fxs('Pencarian', 'search', [['XLOOKUP', 'cari nilai di tabel'], ['VLOOKUP', 'cari ke bawah'], ['HLOOKUP', 'cari ke samping'], ['INDEX', 'nilai di posisi tertentu'], ['MATCH', 'posisi sebuah nilai']]),
        fxs('Hitung bersyarat', 'calculator', [['SUMIF', 'jumlah dengan syarat'], ['SUMIFS', 'jumlah, banyak syarat'], ['COUNTIF', 'banyak sel dengan syarat'], ['COUNTIFS', 'banyak sel, banyak syarat'], ['AVERAGEIF', 'rata-rata dengan syarat'], ['ROUND', 'pembulatan']]),
        fxs('Tanggal', 'calendar', [['TODAY', 'tanggal hari ini'], ['DATE', 'susun tanggal'], ['DATEDIF', 'selisih tanggal'], ['EDATE', 'tambah bulan'], ['NETWORKDAYS', 'jumlah hari kerja'], ['WEEKDAY', 'hari ke berapa']]),
        fxs('Teks', 'type', [['CONCAT', 'gabungkan teks'], ['TEXT', 'angka menjadi teks'], ['LEFT', 'huruf dari kiri'], ['MID', 'huruf di tengah'], ['PROPER', 'huruf besar tiap kata'], ['TRIM', 'buang spasi berlebih']]),
        fxs('Keuangan', 'banknote', [['PMT', 'cicilan per periode'], ['PV', 'nilai sekarang'], ['FV', 'nilai masa depan'], ['NPV', 'nilai bersih sekarang'], ['IRR', 'tingkat pengembalian'], ['SLN', 'penyusutan garis lurus']])] }, { n: 'Nama', c: [A.names] }] },
      { n: 'Data', g: [{ n: 'Urut dan filter', c: [big(A.sort), big(A.filter)] }, { n: 'Validasi', c: [A.list, A.check, A.rule, A.noval] }, { n: 'Alat', c: [A.split, { i: 'replace', l: 'Cari dan ganti', big: true, r: rep }] }] },
      { n: 'Tinjau', g: [{ n: 'Catatan', c: [A.note] }, { n: 'Perlindungan', c: [A.lock] }, { n: 'Versi', c: [{ i: 'history', l: 'Riwayat versi', big: true, r: s.menu().find((x) => x.label === 'Riwayat versi').run }] }] },
      { n: 'Tampilan', g: [{ n: 'Jendela', c: [A.freeze, A.grid, A.full] }, { n: 'Zoom', c: [0.75, 1, 1.25, 1.5].map((z) => ({ i: 'zoom-in', l: `${z * 100}%`, big: true, r: zoom(z) })) }] }],
  });
  s.win.el.style.setProperty('--c', '#1c8a57');
  s.win.body.firstChild.prepend(rib.el);
  rib.show('Beranda');
  m.onselect = () => { rib.paint(); const x = st(), z = x.fs || 11; font.paint(); if (![...fsz.options].some((o) => +o.value === z)) fsz.add(new Option(z, z)); fsz.value = z; const p = x.n?.pattern || 'General'; if (![...nf.options].some((o) => o.value === p)) nf.add(new Option(p, p)); nf.value = p; };
}
/** Alat pita menjadi isi menu; 0 menjadi pemisah. */
const M = (l) => l.map((x) => (x === 0 ? '-' : x.label ? x : { label: x.l, icon: x.i, key: x.key, run: x.r, on: x.on?.() }));
const X = (x) => x.m();
