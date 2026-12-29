// Jendela Referensi: mencari sumber ilmiah, menyimpannya di pustaka pribadi, dan memilih sumber untuk dikutip di Dokumen.
import { h, icon, btn, menu, dialog, toast, guard, confirmBox, field, promptBox, pickFiles, download, copyText, createFile, get, state, setPrefs, bus, debounce, changed } from './core.js';
import { Win, find } from './wm.js';
import * as P from './pustaka-data.js';
import { INDEKS, muatIndeks, adaIndeks, daftarKu, statusJurnal, simpanDaftar, hapusDaftar } from './pustaka-indeks.js';
import { CITATION_STYLES, formatBibliography } from './gaya-sitasi.js';

const runs = (r) => r.map((x) => (x.italic ? h('i', null, x.text) : x.text.replace('\t', ' '))), angka = (n) => n.toLocaleString('id-ID');
const gaya = () => (CITATION_STYLES[state.prefs.gayaSitasi] ? state.prefs.gayaSitasi : 'apaid');
const pilihGaya = (ubah) => h('select.f', { 'aria-label': 'Gaya sitasi', onchange: async (e) => { await setPrefs({ gayaSitasi: e.target.value }); ubah?.(); } }, Object.entries(CITATION_STYLES).map(([k, v]) => h('option', { value: k, selected: k === gaya() }, v.name)));
const teksPustaka = (l) => formatBibliography(gaya(), l).map((x) => x.runs);
const aman = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** Salin daftar pustaka; judul yang miring tetap miring bila ditempel di Word. */
async function salin(l) {
  const r = teksPustaka(l), biasa = r.map((x) => x.map((y) => y.text).join('')).join('\n'), html = r.map((x) => `<p>${x.map((y) => (y.italic ? `<i>${aman(y.text)}</i>` : aman(y.text))).join('')}</p>`).join('');
  try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([biasa], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]); } catch { await copyText(biasa); }
  toast(`${l.length > 1 ? `${l.length} referensi` : 'Referensi'} disalin (${CITATION_STYLES[gaya()].name})`);
}
const simpanFile = (l, jenis) => { download(new Blob([jenis === 'bib' ? P.tulisBib(l) : P.tulisRis(l)], { type: jenis === 'bib' ? 'application/x-bibtex' : 'application/x-research-info-systems' }), `referensi.${jenis}`); toast(`${angka(l.length)} referensi diekspor`); };
export async function impor(koleksi = []) {
  const f = await pickFiles(/Android/.test(navigator.userAgent) ? '' : '.bib,.bibtex,.ris,.json,.txt,.enw', true); if (!f?.length) return null;
  const l = []; for (const x of f) { if (x.size > 40e6) throw new Error(`"${x.name}" terlalu besar.`); l.push(...P.bacaFile(await x.text())); }
  const r = await P.tambah(l.map((x) => ({ ...x, koleksi }))); toast(`${angka(r.baru.length)} referensi ditambahkan${r.sama.length ? `, ${angka(r.sama.length)} sudah ada` : ''}`); return r;
}

const tgl = (t) => new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }), NAMA_DAFTAR = { jurnal: 'Daftar jurnal sendiri', scopus: 'Daftar Scopus dari SCImago', wos: 'Daftar Web of Science dari SCImago' };
/** Tanggal daftar: tanggal filenya, atau tanggal dimasukkan bila tidak diketahui. */
const umur = (d) => { const t = d.tanggal || d.dibuat, b = Math.floor((Date.now() - t) / 2629800000); return `per ${tgl(t)}${b >= 6 ? `, sudah ${b} bulan` : ''}`; };
const isiDaftar = (d) => (d.jumlah ? `${angka(d.n)} jurnal: ${[1, 2, 3, 4].map((x) => `SINTA ${x} ${angka(d.jumlah[`sinta${x}`])}`).join(', ')}, Scopus aktif ${angka(d.jumlah.scopus)}, WoS ${angka(d.jumlah.wos)}.` : `${angka(d.n)} jurnal.`);
/** Isian API key sumber pencarian, dipakai di Referensi dan di Pengaturan. Hasilnya true bila ada yang berubah. */
export async function aturKunciCari() {
  const j = P.jatahOA(), baris = Object.entries(P.KUNCI).map(([n, x]) => {
    const lama = P.kunciCari(n), k = h('input.f', { type: 'password', value: lama, placeholder: `Tempel key ${x.nama}`, 'aria-label': `API key ${x.nama}`, autocomplete: 'off', spellcheck: false, maxLength: 300 });
    return { n, lama, k, el: h('section.rfkunci', null, h('b', null, x.nama, ' ', h('span.rfb', { class: lama ? 'kol' : 'abu' }, lama ? 'Key terpasang' : x.wajib ? 'Belum dipakai' : 'Dipakai tanpa key')), h('small.mut', null, x.ket, n === 'openalex' && j ? ` Sisa hari ini kira-kira ${angka(j.cari)} permintaan.` : ''),
      h('div.srow.wrap', null, k, btn('eye', `Tampilkan key ${x.nama}`, () => { k.type = k.type === 'password' ? 'text' : 'password'; }), h('a.b', { href: x.buat, target: '_blank', rel: 'noopener noreferrer' }, icon('external-link', 15), 'Buat key'))) };
  });
  const isi = h('div', null, h('p', null, 'Key gratis milik Anda sendiri menambah jatah dan sumber pencarian artikel. Isi satu saja juga boleh.'), baris.map((x) => x.el),
    h('p.mut.rfket', null, 'Key disimpan di perangkat ini saja dan hanya dipakai untuk situsnya masing-masing. Key CORE lewat server ekoffice tanpa disimpan, karena CORE menolak panggilan langsung dari browser. Key tidak ikut saat Pindah data, jadi isi juga di HP. Untuk menghapus, kosongkan lalu simpan.'));
  let ubah = false;
  await dialog({ title: 'API key pencarian artikel', body: isi, buttons: [{ label: 'Batal' }, { label: 'Simpan', primary: true, run: async () => { for (const x of baris) if (x.k.value.trim() !== x.lama) { await P.simpanKunciCari(x.n, x.k.value); x.lama = x.k.value.trim(); ubah = true; } if (ubah) toast('API key pencarian disimpan'); return true; } }] });
  return ubah;
}
/** Masukkan, ganti, atau hapus daftar jurnal. k: 'jurnal' (daftar sendiri), 'scopus', atau 'wos'. */
async function aturIndeks(k) {
  const d = INDEKS[k], ada = daftarKu(k); let file = null;
  const nama = h('span.mut', null, 'Belum ada file dipilih.'), pilihF = h('button.b', { type: 'button', onclick: guard(async () => { const [f] = await pickFiles(/Android/.test(navigator.userAgent) ? '' : '.csv,.txt,.tsv,.xls') || []; if (f) { file = f; nama.textContent = f.lastModified ? `${f.name}, ${tgl(f.lastModified)}` : f.name; } }) }, icon('upload', 15), ada ? 'Pilih file CSV baru' : 'Pilih file CSV');
  const isi = h('div', null, ada && h('div.rfdaftar', null, h('b', null, ada.file), h('small', null, `Daftar ${umur(ada)}. Dimasukkan ${tgl(ada.dibuat)}.`), h('small', null, isiDaftar(ada))),
    d ? [h('p', null, `Daftar jurnal ${d.nama} tidak boleh dibagikan lewat ekoffice, jadi unduh sendiri dari SCImago. Gratis dan tanpa akun. Perbarui kira-kira setahun sekali.`),
      h('ol.rflangkah', null, h('li', null, h('a.b', { href: d.unduh, target: '_blank', rel: 'noopener noreferrer' }, icon('download', 15), `Unduh daftar ${d.nama}`), h('small.mut', null, 'Bila tidak terunduh, ', h('a', { href: d.halaman, target: '_blank', rel: 'noopener noreferrer' }, 'buka halamannya'), k === 'wos' ? ', centang "Only WoS Journals", lalu klik "Download data".' : ' lalu klik "Download data".')), h('li', null, pilihF, nama)),
      h('p.mut.rfket', null, 'Punya daftar jurnal sendiri dengan kolom sinta, scopus_q, atau wos? Pilih saja filenya di langkah 2. SCImago memperbolehkan daftarnya untuk keperluan nonkomersial.')]
      : [h('p', null, ada ? 'Daftarnya sudah diperbarui? Pilih file barunya, daftar yang lama langsung diganti.' : 'Pilih file CSV berisi daftar jurnal. Setelah itu saringan SINTA, Scopus, dan WoS memakai daftar ini.'), h('div.srow.wrap', null, pilihF, nama), h('p.mut.rfket', null, 'Kolom yang dibaca: issn (wajib), sinta, scopus_q, scopus_status, wos, dan peringatan.')],
    h('p.mut.rfket', null, 'Daftar tersimpan di perangkat ini dan ikut terbawa saat Pindah data, tidak dikirim ke situs mana pun. Untuk syarat resmi, tetap periksa lewat Cek indeks.'));
  await dialog({ title: NAMA_DAFTAR[k], body: isi, buttons: [{ label: 'Batal' }, ...(ada ? [{ label: 'Hapus daftar', run: async () => { await hapusDaftar(k); toast('Daftar dihapus'); } }] : []), { label: ada ? 'Ganti daftar' : 'Simpan daftar', primary: true, run: async () => { if (!file) throw new Error('Pilih dulu file CSV-nya.'); nama.textContent = 'Membaca daftar…'; await new Promise((ok) => setTimeout(ok, 40)); try { const x = await simpanDaftar(k, file); toast(`${angka(x.n)} jurnal dimasukkan`); } finally { nama.textContent = file.name; } } }] });
}

/** Isi atau betulkan data satu referensi. e kosong berarti baru. */
export async function formulir(e) {
  const awal = e || { type: 'JournalArticle', names: {}, fields: {}, abstrak: '', koleksi: [], catatan: '' }, nilai = { ...awal.fields }, kotak = h('div.rfform'), I = new Map();
  const jenis = h('select.f', { onchange: () => { ambil(); gambar(); } }, Object.entries(P.JENIS).map(([k, v]) => h('option', { value: k, selected: k === awal.type }, v))); if (!P.JENIS[awal.type]) jenis.append(h('option', { value: awal.type, selected: true }, awal.type));
  const orang = (l) => (l || []).map((p) => (p.corporate ? `{${p.corporate}}` : P.namaBalik(p))).join('\n'), nama = h('textarea.f.ta', { rows: 2, placeholder: 'Hasanuddin, Ahmad\nSari, Dewi' }), ed = h('textarea.f.ta', { rows: 1 }); nama.value = orang(awal.names?.Author); ed.value = orang(awal.names?.Editor);
  const tautan = h('input.f', { value: nilai.URL || '', placeholder: 'https://doi.org/10.… atau alamat halaman', inputMode: 'url' }), abs = h('textarea.f.ta', { rows: 4 }), tag = h('input.f', { value: awal.tag || '', placeholder: 'dibuat otomatis', autocapitalize: 'off', spellcheck: false }); abs.value = awal.abstrak || '';
  const ambil = () => { for (const [k, i] of I) nilai[k] = i.value.trim(); };
  const gambar = () => { I.clear(); const b = P.BIDANG[jenis.value] || P.BIDANG.Misc; kotak.replaceChildren(...b.map((k) => { const i = h('input.f', { value: nilai[k] || '', ...(k === 'Year' && { inputMode: 'numeric' }) }); I.set(k, i); const f = field(P.NAMA_BIDANG[k], i); if (/Title|Name$/.test(k)) f.classList.add('lebar'); return f; })); edF.hidden = jenis.value !== 'BookSection' && jenis.value !== 'Book' && !ed.value; };
  const edF = field('Editor', ed); gambar();
  const baca = (t) => t.split(/\n|;/).map((s) => { s = s.trim(); return /^\{.*\}$/.test(s) ? { corporate: s.slice(1, -1).trim() } : P.orang(s); }).filter(Boolean);
  return dialog({ title: e ? 'Ubah referensi' : 'Isi referensi sendiri', wide: true, body: h('div', null, field('Jenis', jenis), field('Penulis', nama, 'Satu nama per baris: Nama belakang, Nama depan. Nama lembaga ditulis dalam {kurung kurawal}.'), edF, kotak, field('DOI atau tautan', tautan), field('Abstrak', abs, 'Dibaca asisten AI saat menulis dari sumber ini.'), field('Kunci sitasi', tag)),
    buttons: [{ label: 'Batal' }, { label: 'Simpan', primary: true, run: async () => {
      ambil(); if (!nilai.Title) throw new Error('Judul belum diisi.'); const t = tag.value.trim(); if (t && !/^[\p{L}\p{N}_:.+\/-]{2,60}$/u.test(t)) throw new Error('Kunci sitasi hanya boleh huruf, angka, dan tanda - _ . : / + tanpa spasi.');
      if (t && P.semua().some((x) => x.id !== e?.id && x.tag.toLowerCase() === t.toLowerCase())) throw new Error('Kunci sitasi itu sudah dipakai referensi lain.');
      const d = P.doi(tautan.value), boleh = new Set([...(P.BIDANG[jenis.value] || Object.keys(nilai)), 'ShortTitle', 'Comments']), fields = Object.fromEntries(Object.entries(nilai).filter(([k, v]) => v && boleh.has(k))); if (tautan.value.trim()) fields.URL = d && /doi|^10\./i.test(tautan.value) ? `https://doi.org/${d}` : tautan.value.trim();
      const s = { type: jenis.value, names: { ...awal.names, Author: baca(nama.value), Editor: baca(ed.value) }, fields }; for (const k of ['Author', 'Editor']) if (!s.names[k].length) delete s.names[k];
      if (e) return P.ubah(e.id, { ...s, abstrak: abs.value.trim(), ...(t && { tag: t }) }); const r = await P.tambah([{ s: { ...s, tag: t }, abstrak: abs.value }]); if (!r.baru.length) toast('Referensi ini sudah ada di pustaka.'); return r.baru[0] || r.sama[0];
    } }] });
}
/** Tautkan PDF atau Word supaya isinya bisa dibaca asisten AI. */
async function tautkan(e, at) {
  const pakai = async (id) => { await P.ubah(e.id, { berkas: id }); toast('File ditautkan. Asisten AI di Dokumen bisa membaca isinya.'); };
  menu([
    { label: 'Dari perangkat ini', icon: 'upload', run: guard(async () => {
      const [f] = await pickFiles('.pdf,.docx,.txt'); if (!f) return; const l = (await get('list', { view: 'folder' })).items.find((n) => n.kind === 'folder' && n.name === 'Referensi'), { post } = await import('./core.js'), map = l || (await post('mkdir', { parent: null, name: 'Referensi' })).node;
      const n = await createFile(map.id, f.name, f); changed(); await pakai(n.id); }) },
    { label: 'Dari ekoffice', icon: 'folder', run: guard(async () => { const id = await (await import('./office.js')).pickOpen({ accept: ['.pdf', '.docx', '.txt'], tanpaAmbil: true }); if (id) await pakai(id); }) },
    e.berkas && { label: 'Lepas tautan file', icon: 'unlink', run: () => P.ubah(e.id, { berkas: undefined }) },
  ], at);
}
const bukaBerkas = async (e) => { const { node } = await get('info', { id: e.berkas }).catch(() => ({})); if (!node || node.trashed) { await P.ubah(e.id, { berkas: undefined }); throw new Error('File itu sudah dihapus. Tautkan lagi filenya.'); } await (await import('./apps.js')).openNode(node); };

/**
 * Isi jendela. pilih: untuk memilih sumber yang dikutip. kata: langsung dicari. usul: kata pencarian lain.
 * Hasil: { el, dipilih(): entri[], lepas() }.
 */
function papan({ pilih = false, kata = '', usul = [], saatPilih = () => {} } = {}) {
  const tanda = new Set(), centang = new Set(); let tab = kata || !P.semua().length ? 'cari' : 'pustaka', koleksi = '', ac = null, hal = 0, hasil = [], buka = null;
  const dipilih = () => P.semua().filter((e) => tanda.has(e.id));
  const saring = h('input.f', { type: 'search', placeholder: 'Cari di pustaka saya', 'aria-label': 'Cari di pustaka saya', oninput: debounce(() => gambarPustaka(), 150) });
  const tanya = h('input.f', { type: 'search', value: kata, placeholder: 'Topik, judul, penulis, DOI, atau ISBN', 'aria-label': 'Cari referensi', maxLength: 300, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); telusuri(); } } });
  const ulang = () => tanya.value.trim() && telusuri(), th = new Date().getFullYear(), pilihan = (nama, l, ubah) => h('select.f', { 'aria-label': nama, onchange: ubah }, l.map(([v, t]) => h('option', { value: v }, t)));
  // jenis terbitan: beberapa bisa dicentang sekaligus, hasilnya gabungan
  const jenis = new Set((state.prefs.jenisRef || []).filter((k) => P.CAKUPAN[k] && (!INDEKS[k] || adaIndeks(k)))), ketJenis = h('p.mut.rfket', { hidden: true }), tJenis = h('span'), kJenis = h('div.rfjenis', { hidden: true, id: `rfj${Math.random().toString(36).slice(2, 8)}` });
  const bJenis = h('button.b.rfbj', { type: 'button', 'aria-expanded': 'false', 'aria-controls': kJenis.id, onclick: () => { if (kJenis.hidden) bukaJenis(true); else { bukaJenis(false); if (jenisLama !== [...jenis].join()) ulang(); } } }, tJenis, icon('chevron-down', 15)); let jenisLama = '';
  const bukaJenis = (ya) => { if (ya) jenisLama = [...jenis].join(); kJenis.hidden = !ya; bJenis.setAttribute('aria-expanded', String(ya)); };
  function gambarJenis() {
    const nama = Object.keys(P.CAKUPAN).filter((k) => jenis.has(k)).map((k) => P.CAKUPAN[k]); tJenis.textContent = nama.length ? nama.join(', ') : 'Semua terbitan'; bJenis.title = `Jenis terbitan: ${tJenis.textContent}`; bJenis.setAttribute('aria-label', bJenis.title);
    const pakai = [...new Set([...jenis].map((k) => adaIndeks(k.replace(/\d$/, ''))).filter(Boolean))]; ketJenis.textContent = [...[...jenis].map((k) => P.KETERANGAN[k]), ...pakai.map((d) => `Memakai daftar ${d.file} ${umur(d)}.`), jenis.has('wos') && !daftarKu('wos') && 'Kolom WoS di daftar Anda mungkin belum lengkap. Tambahkan daftar WoS dari SCImago supaya jurnal lama ikut tersaring.'].filter(Boolean).join(' '); ketJenis.hidden = !ketJenis.textContent;
    const c = (k, t) => { const i = h('input', { type: 'checkbox', checked: k ? jenis.has(k) : !jenis.size, onchange: guard(async () => { if (!k) jenis.clear(); else if (!i.checked) jenis.delete(k); else if (INDEKS[k] && !adaIndeks(k)) { await aturIndeks(k); if (adaIndeks(k)) jenis.add(k); } else jenis.add(k); setPrefs({ jenisRef: [...jenis] }).catch(console.error); gambarJenis(); kJenis.querySelector(`[data-k="${k}"] input`)?.focus({ preventScroll: true }); }) }); return h('label.rfcip', { 'data-k': k, class: i.checked ? 'on' : '' }, i, t); };
    kJenis.replaceChildren(h('div.rfcips', null, c('', 'Semua terbitan'), ...Object.entries(P.CAKUPAN).map(([k, t]) => c(k, t))), h('div.srow.wrap', null, h('button.b.pri', { type: 'button', onclick: () => { bukaJenis(false); ulang(); } }, 'Pakai'), h('button.b', { type: 'button', onclick: (e) => menu(Object.entries(NAMA_DAFTAR).map(([k, t]) => ({ label: daftarKu(k) ? `${t} (${tgl(daftarKu(k).tanggal || daftarKu(k).dibuat)})` : t, icon: daftarKu(k) ? 'check' : 'plus', run: guard(async () => { await aturIndeks(k); for (const x of Object.keys(INDEKS)) if (!adaIndeks(x)) jenis.delete(x); gambarJenis(); gambarHasil(); }) })), e.currentTarget) }, icon('list', 15), 'Daftar jurnal')), h('p.mut.rfket', null, 'Boleh mencentang beberapa. Hasilnya dari salah satu yang dicentang.'));
  }
  const bidang = pilihan('Bidang ilmu', [['', 'Semua bidang'], ...Object.entries(P.ILMU).map(([k, v]) => [k, v[0]]), ['*', 'Ketik bidang sendiri…']], () => { ketikB.hidden = bidang.value !== '*'; if (ketikB.hidden) ulang(); else ketikB.focus(); });
  const isian = (o) => h('input.f', { hidden: true, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); telusuri(); } }, ...o });
  const ketikB = isian({ type: 'text', class: 'rfbid', maxLength: 80, placeholder: 'mis. keperawatan anak', 'aria-label': 'Bidang yang diketik sendiri', onchange: ulang });
  const tahun = pilihan('Tahun terbit', [['', 'Semua tahun'], [th, 'Tahun ini'], [th - 2, '3 tahun terakhir'], [th - 4, '5 tahun terakhir'], [th - 9, '10 tahun terakhir'], ['*', 'Rentang tahun sendiri…']], () => { rentang.hidden = tahun.value !== '*'; if (rentang.hidden) ulang(); else thDari.focus(); });
  const angkaTh = (n) => isian({ hidden: false, type: 'number', min: 1500, max: th + 1, inputMode: 'numeric', placeholder: n, 'aria-label': `${n} tahun`, onchange: ulang }), thDari = angkaTh('Dari'), thSampai = angkaTh('Sampai'), rentang = h('span.rfth', { hidden: true }, thDari, h('span', null, 'sampai'), thSampai);
  /** Saringan yang sedang dipakai, atau pesan bila isian tahunnya salah. */
  const saringan = () => {
    const o = { jenis: [...jenis], bidang: bidang.value === '*' ? ketikB.value.trim() : bidang.value }; if (tahun.value !== '*') return { ...o, dari: +tahun.value || 0 };
    for (const x of [thDari, thSampai]) if (x.validity.badInput || (x.value && !(+x.value >= 1500 && +x.value <= th + 1))) { x.focus(); return { salah: `Isi tahun dengan empat angka, antara 1500 dan ${th + 1}.` }; }
    if (thDari.value && thSampai.value && +thDari.value > +thSampai.value) [thDari.value, thSampai.value] = [thSampai.value, thDari.value]; return { ...o, dari: +thDari.value || 0, sampai: +thSampai.value || 0 };
  };
  const say = h('p.mut.rfsay', { role: 'status' }), ajak = h('div.srow.wrap.rfajak', { hidden: true }, h('button.b.pri', { type: 'button', onclick: guard(async () => { if (await aturKunciCari()) { gambarKunci(); ulang(); } }) }, icon('plus', 15), h('span'))), tKunci = h('button', { type: 'button', onclick: guard(async () => { await aturKunciCari(); gambarKunci(); }) }), sebut = h('span'), gambarKunci = () => { const l = Object.keys(P.KUNCI).filter(P.kunciCari); tKunci.textContent = l.length ? `API key pencarian (${l.map((n) => P.KUNCI[n].nama).join(', ')})` : 'Tambah API key gratis untuk jatah dan sumber lebih banyak'; sebut.replaceChildren(...(l.includes('semantic') ? [h('a', { href: 'https://www.semanticscholar.org/?utm_source=api', target: '_blank', rel: 'noopener noreferrer' }, 'Data juga dari Semantic Scholar'), '. '] : [])); ajak.querySelector('span').textContent = P.kunciOA() ? 'Periksa API key OpenAlex' : 'Pakai API key gratis'; }, kotakHasil = h('div.rfl'), alatHasil = h('div.srow.wrap.rfalat', { hidden: true }), lagi = h('button.b', { type: 'button', hidden: true, onclick: () => telusuri(true) }, 'Tampilkan lagi'), kotakPustaka = h('div.rfl'), alatPilih = h('div.srow.wrap.rfalat'), pilihKoleksi = h('select.f', { 'aria-label': 'Koleksi', onchange: () => { koleksi = pilihKoleksi.value; gambarPustaka(); } });
  const tabB = (k, ic, t) => h('button', { type: 'button', role: 'tab', 'data-t': k, onclick: () => ganti(k) }, icon(ic, 16), h('span', null, t)), tabs = h('div.rftab', { role: 'tablist' }, tabB('cari', 'search', 'Cari referensi'), tabB('pustaka', 'book-marked', 'Pustaka saya'));

  const tekan = (e, ya = !tanda.has(e.id)) => { if (ya) tanda.add(e.id); else tanda.delete(e.id); segar(); };
  const segar = () => { gambarPustaka(); gambarHasil(); saatPilih(dipilih()); };
  const lencana = (e) => [e.ditarik && h('span.rfb.awas', { title: 'Penerbit menarik artikel ini. Sebaiknya tidak dikutip.' }, 'Ditarik'), e.abstrak && h('span.rfb', null, 'Abstrak'), e.berkas && h('span.rfb', null, 'Teks lengkap'), e.catatan && h('span.rfb', null, 'Catatan'), ...(e.koleksi || []).map((k) => h('span.rfb.kol', null, k))];
  const kepala = (s, ket) => [h('b', null, s.fields.Title), h('small', null, [P.penulisRingkas(s), s.fields.Year || 'tanpa tahun', P.wadah(s), ket].filter(Boolean).join(' · '))];

  const cekIndeks = (el, issn, nama) => menu(P.cekIndeks(issn, nama).map(([t, u]) => ({ label: t, icon: 'external-link', run: () => { const k = /sinta/i.test(t) ? nama : issn || nama; if (!/scimago/.test(u)) navigator.clipboard?.writeText(k).then(() => toast(`“${k}” disalin. Tempel di kolom pencarian situsnya bila jurnalnya belum tampil.`), () => {}); window.open(u, '_blank', 'noopener'); } })), el);

  /* ---- cari ---- */
  async function telusuri(tambah) {
    const q = tanya.value.trim(); if (!q) { say.textContent = 'Tulis dulu topik atau judul yang dicari.'; tanya.focus(); return; }
    bukaJenis(false); const f = saringan(); if (f.salah) { say.textContent = f.salah; return; }
    ac?.abort(); const a = ac = new AbortController(); if (!tambah) { hal = 0; hasil = []; centang.clear(); gambarHasil(); } lagi.hidden = ajak.hidden = true; say.textContent = 'Mencari di indeks jurnal dan buku…';
    try {
      const r = await P.telusuri(q, { ...f, hal, signal: a.signal }); if (a !== ac) return;
      const baru = r.l.filter((x) => !P.kembar(x.s, hasil.map((y) => y.s))); hasil.push(...baru); hal++; gambarHasil(); lagi.hidden = !r.lagi || !baru.length; ajak.hidden = !r.batas;
      say.textContent = (hasil.length ? `${angka(hasil.length)} hasil. ` : r.satu ? 'DOI atau ISBN itu tidak ditemukan. Periksa lagi nomornya. ' : `Tidak ada hasil. Coba kata yang lebih umum, ${f.bidang || f.dari || f.sampai || f.jenis.length ? 'longgarkan jenis, bidang, atau tahunnya, ' : ''}atau istilah bahasa Inggrisnya. `) + (hasil.length && f.bidang && bidang.value === '*' && !P.cariBidang(f.bidang) ? `Disaring dengan kata “${f.bidang}”. ` : '') + (r.gagal.length ? `Tidak semua sumber terbaca: ${r.gagal.join('; ')}.` : '');
    } catch (x) { if (a === ac && !x.cancelled) { say.textContent = x.message; ajak.hidden = !x.batas; } }
  }
  /** Kotak centang "Pilih semua" untuk hasil dan pustaka: isi sebagian ditampilkan sebagai setengah tercentang. */
  const kotakSemua = (n, dari, teks, ubah) => { const c = h('input', { type: 'checkbox', checked: n > 0 && n === dari, disabled: !dari, onchange: () => ubah(c.checked) }); c.indeterminate = n > 0 && n < dari; return h('label.rfsemua', null, c, teks); };
  const bilah = (el, ...isi) => { const f = el.contains(document.activeElement) && document.activeElement.type === 'checkbox'; el.replaceChildren(...isi.filter(Boolean)); if (f) el.querySelector('input')?.focus({ preventScroll: true }); };
  async function simpanBanyak(l, kol = []) {
    const { baru, sama } = await P.tambah((await P.lengkapi(l)).map((x) => ({ ...x, koleksi: kol }))); if (pilih) [...baru, ...sama].forEach((e) => tanda.add(e.id)); else toast(`${baru.length} referensi disimpan di pustaka saya${sama.length ? `, ${sama.length} sudah ada` : ''}`); l.forEach((x) => centang.delete(x)); segar();
  }
  function gambarAlatHasil() {
    alatHasil.hidden = !hasil.length; if (!hasil.length) return;
    // artikel yang ditarik penerbitnya atau dari jurnal yang diduga palsu hanya bisa dipilih satu per satu
    if (pilih) { const sah = hasil.filter((x) => !x.ditarik && !x.palsu), n = sah.filter((x) => { const e = P.kembar(x.s); return e && tanda.has(e.id); }).length; bilah(alatHasil, kotakSemua(n, sah.length, 'Pilih semua hasil', guard(async (ya) => { if (ya) return simpanBanyak(sah); for (const x of hasil) { const e = P.kembar(x.s); if (e) tanda.delete(e.id); } segar(); }))); return; }
    const bisa = hasil.filter((x) => !P.kembar(x.s)); for (const x of centang) if (!bisa.includes(x)) centang.delete(x); const l = [...centang], sah = bisa.filter((x) => !x.ditarik && !x.palsu);
    bilah(alatHasil, kotakSemua(l.filter((x) => !x.ditarik && !x.palsu).length, sah.length, bisa.length ? 'Pilih semua hasil' : 'Semua hasil sudah tersimpan', (ya) => { centang.clear(); if (ya) sah.forEach((x) => centang.add(x)); gambarHasil(); }), ...(l.length ? [h('b', null, `${l.length} dipilih`),
      h('button.b.pri', { type: 'button', onclick: guard(() => simpanBanyak(l, koleksi ? [koleksi] : [])) }, icon('plus', 15), 'Simpan yang dipilih'), h('button.b', { type: 'button', onclick: guard(async () => { const k = await promptBox('Simpan ke koleksi', koleksi); if (k) await simpanBanyak(l, [k.slice(0, 80)]); }) }, icon('tag', 15), 'Simpan ke koleksi'), h('button.b.batal', { type: 'button', onclick: () => { centang.clear(); gambarHasil(); } }, 'Batal pilih')] : []));
  }
  function gambarHasil() {
    gambarAlatHasil();
    kotakHasil.replaceChildren(...hasil.map((x) => {
      const st = statusJurnal(x.issns), ada = P.kembar(x.s), on = ada && tanda.has(ada.id), abs = x.abstrak && h('p.rfabs', null, x.abstrak);
      const simpan = guard(async () => { if (ada) return pilih ? tekan(ada) : undefined; const r = await P.tambah([{ ...(await P.lengkapi([x]))[0], koleksi: koleksi ? [koleksi] : [] }]), e = r.baru[0] || r.sama[0]; if (pilih) tanda.add(e.id); else toast('Disimpan di pustaka saya'); segar(); });
      const cek = !pilih && h('input', { type: 'checkbox', checked: !ada && centang.has(x), disabled: !!ada, 'aria-label': `Pilih ${x.s.fields.Title}`, onchange: () => { if (cek.checked) centang.add(x); else centang.delete(x); kartuH.classList.toggle('on', cek.checked); gambarAlatHasil(); } });
      const kartuH = h('article.rfi', { class: on || (!ada && centang.has(x)) ? 'on' : '' }, cek && h('label.rfc', null, cek), h('div.rfm', null, ...kepala(x.s, x.kutipan ? `dikutip ${angka(x.kutipan)}×` : ''), h('div.rfbs', null, x.ditarik && h('span.rfb.awas', null, 'Ditarik'), x.palsu && h('span.rfb.awas', { title: 'OpenAlex mencurigai jurnal ini dibajak: situs tiruan yang memakai nama jurnal lain.' }, 'Diduga jurnal palsu'), h('span.rfb', null, P.JENIS[x.s.type]), st.l.map((z) => h('span.rfb', { class: z.awas || 'kol', title: z.ket }, z.t)), x.indeks.filter((k) => !st.sinta || !/^SINTA/.test(k)).map((k) => h('span.rfb.kol', null, k)), h('span.rfb.abu', null, x.dari)), abs,
        h('div.rfa', null, x.s.fields.URL && h('a', { href: x.s.fields.URL, target: '_blank', rel: 'noopener noreferrer' }, 'Buka sumber'), x.pdf && h('a', { href: x.pdf, target: '_blank', rel: 'noopener noreferrer' }, 'PDF'), x.abstrak?.length > 220 && h('button', { type: 'button', onclick: (ev) => { ev.target.textContent = abs.classList.toggle('penuh') ? 'Ringkas' : 'Abstrak lengkap'; } }, 'Abstrak lengkap'), x.s.type === 'JournalArticle' && P.wadah(x.s) && h('button', { type: 'button', onclick: (ev) => cekIndeks(ev.currentTarget, x.issn, P.wadah(x.s)) }, 'Cek indeks'))),
        h('button.b', { type: 'button', class: on || (!pilih && ada) ? '' : 'pri', disabled: !pilih && !!ada, 'aria-pressed': pilih ? String(!!on) : undefined, onclick: simpan }, icon(on || (!pilih && ada) ? 'check' : 'plus', 15), pilih ? (on ? 'Dipilih' : 'Pilih') : ada ? 'Tersimpan' : 'Simpan')); return kartuH;
    }));
  }
  const luar = h('div.srow.wrap.rfluar', null, h('span.mut', null, 'Cari juga di:'), P.SITUS_LAIN.map(([n, u]) => h('button.b', { type: 'button', onclick: () => window.open(u(tanya.value.trim()), '_blank', 'noopener') }, icon('external-link', 14), n)));
  const usulan = usul.length ? h('div.srow.wrap', null, h('span.mut', null, 'Kata lain:'), usul.map((k) => h('button.b', { type: 'button', onclick: () => { tanya.value = k; telusuri(); } }, k))) : null;
  const panelCari = h('section.rfp', null, h('div.srow', null, tanya, h('button.b.pri', { type: 'button', onclick: () => telusuri() }, icon('search', 15), 'Cari')), h('div.srow.wrap', { class: 'rfsaring' }, bJenis, bidang, ketikB, tahun, rentang), kJenis, ketJenis, usulan, say, ajak, alatHasil, kotakHasil, lagi, luar,
    h('p.mut.rfket', null, 'Data dari OpenAlex, Crossref, DOAJ, Europe PMC, dan Open Library, gratis tanpa akun. Kata yang Anda cari dikirim ke situs-situs itu. Dari Google Scholar dan Garuda, salin DOI-nya ke kolom di atas, atau ekspor sebagai BibTeX lalu impor di Pustaka saya. ', sebut, tKunci));

  /* ---- pustaka ---- */
  function gambarPustaka() {
    const semua = P.semua(), kol = [...new Set(semua.flatMap((e) => e.koleksi || []))].sort((a, b) => a.localeCompare(b)); if (koleksi && !kol.includes(koleksi)) koleksi = '';
    tabs.children[1].lastChild.textContent = `Pustaka saya${semua.length ? ` (${angka(semua.length)})` : ''}`; for (const id of tanda) if (!semua.some((e) => e.id === id)) tanda.delete(id);
    pilihKoleksi.hidden = !kol.length; pilihKoleksi.replaceChildren(h('option', { value: '' }, 'Semua koleksi'), ...kol.map((k) => h('option', { value: k, selected: k === koleksi }, k)));
    const l = P.saring(saring.value, koleksi ? semua.filter((e) => e.koleksi?.includes(koleksi)) : semua), n = dipilih(), tampil = l.slice(0, 300);
    alatPilih.hidden = pilih || !semua.length; bilah(alatPilih, kotakSemua(l.filter((e) => tanda.has(e.id)).length, l.length, saring.value.trim() || koleksi ? 'Pilih semua yang tampil' : 'Pilih semua', (ya) => { l.forEach((e) => (ya ? tanda.add(e.id) : tanda.delete(e.id))); segar(); }), ...(n.length ? [h('b', null, `${n.length} dipilih`), h('button.b', { type: 'button', onclick: guard(() => salin(n)) }, icon('copy', 15), 'Salin daftar pustaka'), h('button.b', { type: 'button', onclick: (e) => menu([{ label: 'BibTeX (.bib)', icon: 'file', run: () => simpanFile(n, 'bib') }, { label: 'RIS (.ris)', icon: 'file', run: () => simpanFile(n, 'ris') }], e.currentTarget) }, icon('file-output', 15), 'Ekspor'),
      h('button.b', { type: 'button', onclick: guard(async () => { const k = await promptBox('Masukkan ke koleksi', koleksi); if (k) for (const e of n) await P.ubah(e.id, { koleksi: [...new Set([...(e.koleksi || []), k.slice(0, 80)])] }); }) }, icon('tag', 15), 'Koleksi'),
      h('button.b.dan', { type: 'button', onclick: guard(() => buang(n)) }, icon('trash-2', 15), 'Hapus'), h('button.b.batal', { type: 'button', onclick: () => { tanda.clear(); segar(); } }, 'Batal pilih')] : []));
    // yang sedang diketik di kolom catatan tidak digambar ulang
    if (kotakPustaka.contains(document.activeElement) && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox') return;
    if (!semua.length) { kotakPustaka.replaceChildren(h('div.rfkosong', null, icon('book-marked', 34), h('b', null, 'Pustaka masih kosong'), h('p.mut', null, 'Cari referensi lalu simpan, atau bawa pustaka Anda dari Zotero dan Mendeley.'), h('div.srow.wrap', null, h('button.b.pri', { type: 'button', onclick: () => ganti('cari') }, icon('search', 15), 'Cari referensi'), h('button.b', { type: 'button', onclick: guard(() => impor()) }, icon('upload', 15), 'Impor .bib atau .ris')))); return; }
    kotakPustaka.replaceChildren(...tampil.map(kartu), ...(l.length > tampil.length ? [h('p.mut', null, `${angka(l.length - tampil.length)} lagi. Pakai kolom pencarian untuk mempersempit.`)] : []), ...(l.length ? [] : [h('p.mut', null, 'Tidak ada yang cocok di pustaka.')]));
  }
  async function buang(l) { if (l.length > 1 && !await confirmBox('Hapus referensi?', `${l.length} referensi dihapus dari pustaka. Dokumen yang sudah mengutipnya tidak berubah.`, 'Hapus', true)) return; const b = await P.hapus(l.map((e) => e.id)); toast(l.length > 1 ? `${l.length} referensi dihapus` : 'Referensi dihapus', { action: 'Urungkan', run: guard(() => P.pulihkan(b)) }); }
  function kartu(e) {
    const on = tanda.has(e.id), luas = buka === e.id, cek = h('input', { type: 'checkbox', checked: on, 'aria-label': `Pilih ${e.fields.Title}`, onchange: () => tekan(e, cek.checked) });
    return h('article.rfi', { class: on ? 'on' : '' }, h('label.rfc', null, cek), h('button.rfm', { type: 'button', 'aria-expanded': pilih ? undefined : String(luas), onclick: () => { if (pilih) return tekan(e); buka = luas ? null : e.id; gambarPustaka(); } }, ...kepala(e), h('div.rfbs', null, lencana(e))), pilih ? null : h('div.rfaksi', null, btn('trash-2', `Hapus ${e.fields.Title}`, guard(() => buang([e]))), btn(luas ? 'chevron-up' : 'chevron-down', luas ? 'Tutup rincian' : 'Rincian', () => { buka = luas ? null : e.id; gambarPustaka(); })), luas && !pilih && rincian(e));
  }
  function rincian(e) {
    const cat = h('textarea.f.ta', { rows: 3, placeholder: 'Catatan Anda tentang sumber ini. Ikut dibaca asisten AI.', 'aria-label': 'Catatan', onchange: () => P.ubah(e.id, { catatan: cat.value.trim() }).catch(console.error) }); cat.value = e.catatan || '';
    const kol = h('input.f', { value: (e.koleksi || []).join(', '), placeholder: 'mis. Bab 2, Metode', 'aria-label': 'Koleksi', onchange: () => P.ubah(e.id, { koleksi: [...new Set(kol.value.split(',').map((x) => x.trim().slice(0, 80)).filter(Boolean))] }).catch(console.error) });
    const B = (ic, t, f, c = '') => h('button.b', { type: 'button', class: c, onclick: guard(f) }, icon(ic, 15), t), kutip = h('p.rfkutip', null, runs(teksPustaka([e])[0] || []));
    return h('div.rfd', null, h('div.srow.rfgaya', null, h('small.mut', null, 'Bentuk di daftar pustaka'), pilihGaya(() => kutip.replaceChildren(...runs(teksPustaka([e])[0] || [])))), kutip, e.abstrak && h('p.rfabs.penuh', null, e.abstrak), h('div.rfdua', null, field('Koleksi', kol, 'Pisahkan dengan koma.'), h('div.fl', null, h('span', null, 'Kunci sitasi'), h('code', null, e.tag))), field('Catatan', cat),
      h('div.srow.wrap', null, B('copy', 'Salin', () => salin([e])), B('pencil', 'Ubah', () => formulir(e)), e.berkas ? B('book-open', 'Buka file', () => bukaBerkas(e)) : null, B(e.berkas ? 'link-2' : 'file-plus', e.berkas ? 'Ganti file' : 'Tautkan PDF', (ev) => tautkan(e, ev.currentTarget || kutip)), e.fields.URL && /^https?:/.test(e.fields.URL) && h('a.b', { href: e.fields.URL, target: '_blank', rel: 'noopener noreferrer' }, icon('external-link', 15), 'Buka sumber'), e.pdf && !e.berkas && h('a.b', { href: e.pdf, target: '_blank', rel: 'noopener noreferrer' }, icon('download', 15), 'PDF di web'), e.type === 'JournalArticle' && P.wadah(e) && h('button.b', { type: 'button', onclick: (ev) => cekIndeks(ev.currentTarget, e.issn, P.wadah(e)) }, icon('search', 15), 'Cek indeks'), B('trash-2', 'Hapus', () => buang([e]), 'dan')),
      !e.berkas && h('p.mut.rfket', null, 'Tautkan PDF-nya supaya asisten AI membaca isinya, bukan hanya abstraknya.'));
  }
  const tambahB = h('button.b.pri', { type: 'button', onclick: () => menu([{ label: 'Cari di internet', icon: 'search', run: () => ganti('cari') }, { label: 'Isi sendiri', icon: 'pencil', run: guard(async () => { const e = await formulir(); if (e && pilih) tekan(e, true); }) }, { label: 'Impor dari Zotero atau Mendeley (.bib, .ris)', icon: 'upload', run: guard(async () => { await impor(koleksi ? [koleksi] : []); }) }], tambahB) }, icon('plus', 15), 'Tambah');
  const lain = pilih ? null : btn('ellipsis-vertical', 'Ekspor dan lainnya', (ev) => { const l = koleksi ? P.semua().filter((e) => e.koleksi?.includes(koleksi)) : P.semua(), off = !l.length, ket = koleksi ? 'koleksi ini' : 'semua'; menu([{ label: `Ekspor ${ket} ke BibTeX (.bib)`, icon: 'file-output', off, run: () => simpanFile(l, 'bib') }, { label: `Ekspor ${ket} ke RIS (.ris)`, icon: 'file-output', off, run: () => simpanFile(l, 'ris') }, { label: `Salin ${ket} sebagai daftar pustaka`, icon: 'copy', off, run: guard(() => salin(l)) }], ev.currentTarget); });
  const panelPustaka = h('section.rfp', null, h('div.srow.rfatas', null, saring, pilihKoleksi, tambahB, lain), alatPilih, kotakPustaka);
  function ganti(k) { tab = k; for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.t === k)); panelCari.hidden = k !== 'cari'; panelPustaka.hidden = k !== 'pustaka'; if (k === 'pustaka') gambarPustaka(); else tanya.focus({ preventScroll: true }); }
  const dengar = () => { gambarPustaka(); gambarHasil(); saatPilih(dipilih()); }; bus.addEventListener('pustaka', dengar);
  const el = h('div.rf', null, tabs, panelCari, panelPustaka); gambarJenis(); gambarKunci(); setTimeout(() => { ganti(tab); gambarPustaka(); if (kata) telusuri(); });
  return { el, dipilih, tekan, lepas: () => { ac?.abort(); bus.removeEventListener('pustaka', dengar); }, cari: (q) => { ganti('cari'); tanya.value = q; telusuri(); } };
}

/** Aplikasi Referensi. */
export async function buka({ kata } = {}) {
  const ada = find('pustaka'); if (ada) { ada.focus(); if (kata) ada.papan.cari(kata); return; }
  await Promise.all([P.muat(), muatIndeks()]); const win = new Win({ title: 'Referensi', icon: 'book-marked', color: '#3f6f4a', w: 940, h: 720, key: 'pustaka' }), p = win.papan = papan({ kata }); win.body.append(p.el); win.onclose = () => { p.lepas(); return true; };
}
/** Pilih sumber untuk dikutip. Hasil: { l: entri[], halaman } atau null. */
export async function pilih({ kata = '', usul = [], untuk = '', tombol = 'Sisipkan sitasi', halaman = true, awal = [] } = {}) {
  await Promise.all([P.muat(), muatIndeks()]); const info = h('p.rfpilihan', { role: 'status' }, 'Belum ada yang dipilih.'), hlm = h('input.f', { placeholder: 'Halaman (boleh kosong)', 'aria-label': 'Halaman yang dikutip', maxLength: 30 }); hlm.hidden = true;
  const p = papan({ pilih: true, kata, usul, saatPilih: (l) => { info.textContent = l.length ? `Dipilih: ${l.map((e) => `${P.penulisRingkas(e)} (${e.fields.Year || 't.t.'})`).join('; ')}` : 'Belum ada yang dipilih.'; hlm.hidden = !halaman || l.length !== 1; } });
  awal.forEach((e) => p.tekan(e, true));
  const r = dialog({ title: untuk || 'Pilih sumber', wide: true, body: h('div', null, p.el, h('div.srow.wrap.rfkaki', null, info, hlm)), buttons: [{ label: 'Batal' }, { label: tombol, primary: true, run: () => { const l = p.dipilih(); if (!l.length) throw new Error('Pilih dulu satu atau beberapa sumber.'); return { l, halaman: hlm.hidden ? '' : hlm.value.trim().replace(/^(hlm|hal|pp?)\.?\s*/i, '') }; } }] });
  try { return (await r) || null; } finally { p.lepas(); }
}
