// Catatan bacaan untuk ebook, komik, DjVu, dan PDF: menandai teks, menulis catatan, dan mengunduhnya.
// Catatan disimpan di perangkat ini, terpisah dari file bukunya, jadi file asli tidak pernah berubah.
import { h, icon, btn, dialog, toast, guard, download, copyText, printHTML, get, post, rid, splitExt, isTouch, isPhone, appName } from './core.js';

/** [nama, warna sorotan, warna garis] */
export const WARNA = { kuning: ['Kuning', '#fde68a', '#eab308'], hijau: ['Hijau', '#a7f3d0', '#10b981'], biru: ['Biru', '#bfdbfe', '#3b82f6'], merah: ['Merah muda', '#fbcfe8', '#ec4899'], ungu: ['Ungu', '#ddd6fe', '#8b5cf6'] };
export const warna = (x) => WARNA[x.warna] || WARNA.kuning;
/** Buku yang daftar catatannya langsung ditampilkan saat dibuka. */
export const nanti = new Set();
const urut = (l) => l.sort((a, b) => a.pos.i - b.pos.i || (a.pos.u || 0) - (b.pos.u || 0) || a.dibuat - b.dibuat);
const rapi = (s) => String(s || '').replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
const tanggal = (t) => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

const titik = (kini, f) => { const l = Object.entries(WARNA).map(([k, [n, c]]) => h('button.dot', { type: 'button', title: n, 'aria-label': 'Warna ' + n.toLowerCase(), class: k === kini ? 'on' : '', style: `background:${c}`, onclick: () => { l.forEach((x) => x.classList.toggle('on', x.dataset.w === k)); f(k); }, 'data-w': k })); return l; };

/**
 * judul(): judul buku. kini(): letak bacaan sekarang { pos, label }. ke(x): pergi ke catatan x.
 * lukis(): gambar ulang sorotan. tempat: wadah halaman, untuk bilah pilihan.
 */
export async function buat(node, { judul, kini, ke, lukis, tempat, susun }) {
  const rec = await get('catatan', { id: node.id }), item = urut(Object.values(rec?.item || {})); let akhir = 'kuning', mati = false;
  const simpan = async (x) => { await post('catat', { id: node.id, judul: judul(), x }); };
  const segar = () => { if (mati) return; urut(item); lukis(); gambar(); };
  async function tulis(x, baru) {
    const isi = h('textarea.f.ta', { rows: 5, value: x.isi || '', placeholder: 'Tulis catatan…', 'aria-label': 'Catatan', autofocus: true }); let w = x.warna || akhir;
    const v = await dialog({ title: baru ? 'Catatan baru' : 'Catatan', body: h('div', null, h('p.mut', null, x.label), x.kutip && h('blockquote.ctq', { style: `--c:${warna(x)[2]}` }, x.kutip), isi, h('div.srow.ctw', null, titik(w, (k) => { w = k; }))),
      buttons: [!baru && { label: 'Hapus', value: 'hapus', danger: true }, { label: 'Batal' }, { label: 'Simpan', primary: true, run: () => { if (!isi.value.trim() && !x.kutip) throw new Error('Tulis catatannya dulu.'); return 'ok'; } }].filter(Boolean) });
    if (v === 'hapus') return hapus(x); if (v !== 'ok') return null;
    Object.assign(x, { isi: isi.value.trim(), warna: w, diubah: Date.now() }); akhir = w; if (!item.includes(x)) item.push(x); await simpan(x); segar(); return x;
  }
  async function hapus(x) {
    const i = item.indexOf(x); if (i >= 0) item.splice(i, 1); await simpan({ id: x.id, hapus: true, diubah: Date.now() }); segar();
    toast('Catatan dihapus', { action: 'Urungkan', run: guard(async () => { x.diubah = Date.now(); if (!item.includes(x)) item.push(x); await simpan(x); segar(); }) }); return null;
  }
  const baru = (o) => ({ id: rid(), warna: akhir, isi: '', dibuat: Date.now(), diubah: Date.now(), ...o, kutip: rapi(o.kutip).slice(0, 5000) });
  /** Tandai kutipan dengan warna, tanpa membuka kotak catatan. */
  async function tandai(o, w) { let x = item.find((y) => y.kutip && y.pos.i === o.pos.i && y.pos.u === o.pos.u && y.kutip === rapi(o.kutip).slice(0, 5000)); if (x) Object.assign(x, { warna: w, diubah: Date.now() }); else { x = baru({ ...o, warna: w }); item.push(x); } akhir = w; await simpan(x); segar(); return x; }
  const catat = (o) => { const x = o.kutip && item.find((y) => y.pos.i === o.pos.i && y.pos.u === o.pos.u && y.kutip === rapi(o.kutip).slice(0, 5000)); return x ? tulis(x) : tulis(baru(o), true); };
  const halaman = guard(() => catat(kini()));

  /* ---------- daftar catatan ---------- */
  const panel = h('aside.ebside.ctp', { 'aria-label': 'Catatan bacaan', hidden: !nanti.delete(node.id) });
  const tombol = btn('notebook-pen', 'Catatan', () => buka()), angka = h('b.ctn'); tombol.classList.add('ctb'); tombol.append(angka);
  const buka = (y = panel.hidden) => { panel.hidden = !y; tombol.classList.toggle('on', y); susun?.(); };
  let alat = [];
  function gambar() {
    angka.textContent = item.length || ''; tombol.classList.toggle('on', !panel.hidden);
    panel.replaceChildren(h('div.cth', null, h('b', null, `Catatan${item.length ? ` (${item.length})` : ''}`), h('span.sp'), item.length > 0 && btn('download', 'Unduh catatan', guard(() => unduh(node.id))), btn('x', 'Tutup daftar catatan', () => buka(false))),
      h('button.b.ctt', { type: 'button', onclick: halaman }, icon('plus', 16), 'Catat halaman ini'), ...alat,
      ...(item.length ? item.map((x) => h('div.ctk', { style: `--c:${warna(x)[2]}`, 'data-id': x.id }, h('button.cti', { type: 'button', title: 'Buka letaknya di buku', onclick: guard(async () => { if (isPhone()) buka(false); await ke(x); }) }, h('small', null, x.label), x.kutip && h('q', null, x.kutip), x.isi && h('span', null, x.isi)),
        h('div.cta', null, btn('pencil', 'Ubah catatan', guard(() => tulis(x))), btn('trash-2', 'Hapus catatan', guard(() => hapus(x)))))) : [h('p.mut.ctx', null, 'Belum ada catatan. ', kosong)]));
  }
  let kosong = isTouch() ? 'Tekan lama pada teks untuk memilihnya, lalu pilih warna atau tulis catatan.' : 'Pilih teks di buku, lalu klik warna atau tulis catatan.';

  /* ---------- bilah untuk teks yang dipilih ---------- */
  const bilah = h('div.ctbar', { role: 'toolbar', 'aria-label': 'Teks yang dipilih', hidden: true }); tempat?.append(bilah); let pilihan = null;
  const tutup = () => { bilah.hidden = true; pilihan = null; };
  bilah.addEventListener('pointerdown', (e) => e.preventDefault()); bilah.addEventListener('mousedown', (e) => e.preventDefault());
  /** o: { pos, label, kutip }; kotak: letak pilihan di dalam wadah halaman; lepas(): hapus pilihan. */
  function tawarkan(o, kotak, lepas) {
    if (!o) return tutup(); pilihan = o; const pakai = (f) => guard(async () => { const p = pilihan; tutup(); if (p) { lepas(); await f(p); } });
    bilah.replaceChildren(...titik(null, (k) => pakai((p) => tandai(p, k))()), h('button.b.pri', { type: 'button', onclick: pakai(catat) }, icon('notebook-pen', 16), 'Catat'), btn('copy', 'Salin teks', pakai((p) => copyText(p.kutip)))); bilah.hidden = false;
    if (isTouch() || isPhone()) { bilah.style.cssText = ''; bilah.classList.add('bawah'); return; } bilah.classList.remove('bawah'); // di HP, menu pilihan bawaan ada di dekat teks
    const W = tempat.clientWidth, H = tempat.clientHeight, w = bilah.offsetWidth, t = bilah.offsetHeight, y = kotak.bottom + 10 + t < H ? kotak.bottom + 8 : Math.max(6, kotak.top - t - 8); bilah.style.cssText = `left:${Math.max(6, Math.min(W - w - 6, (kotak.left + kotak.right - w) / 2))}px;top:${Math.min(H - t - 6, y)}px`;
  }
  gambar();
  return { item, panel, tombol, buka, tulis, catat, halaman, tawarkan, tutup, segar, simpan, alat: (...x) => { alat = x; gambar(); }, ajakan: (t) => { kosong = t; gambar(); }, unduh: () => unduh(node.id), buang: () => { mati = true; } };
}

/* ---------- unduhan ---------- */
const semua = async () => (await get('catatanSemua')).map((r) => ({ ...r, item: urut(Object.values(r.item)) })).filter((r) => r.item.length).sort((a, b) => a.judul.localeCompare(b.judul, 'id', { numeric: true }));
const aman = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
const baris = (s) => s.split('\n').flatMap((t, i) => (i ? [h('br'), t] : [t]));
function isiHtml(l) {
  const satu = l.length === 1, n = l.reduce((a, r) => a + r.item.length, 0);
  return h('div', null, h('h1', null, satu ? 'Catatan: ' + l[0].judul : 'Catatan bacaan'), h('p', null, h('i', null, `${n} catatan${satu ? '' : ` dari ${l.length} buku`}, diunduh ${tanggal(Date.now())}`)),
    l.map((r) => [!satu && h('h2', null, r.judul), r.item.map((x) => h('div.note', { style: `border-color:${warna(x)[2]}` }, h('p', null, h('b', null, x.label), ` · ${tanggal(x.dibuat)}`), x.kutip && h('blockquote', { style: `background-color:${warna(x)[1]}` }, h('p', null, h('span', { style: `background-color:${warna(x)[1]}` }, '“', baris(x.kutip), '”'))), x.isi && h('p', null, baris(x.isi))))]));
}
function isiTeks(l) {
  const satu = l.length === 1; let s = (satu ? 'Catatan: ' + l[0].judul : 'Catatan bacaan') + `\r\nDiunduh ${tanggal(Date.now())}\r\n`;
  for (const r of l) { if (!satu) s += `\r\n\r\n=== ${r.judul} ===\r\n`; for (const x of r.item) s += `\r\n[${x.label}] ${tanggal(x.dibuat)}\r\n${x.kutip ? `"${x.kutip}"\r\n` : ''}${x.isi ? x.isi.replace(/\r?\n/g, '\r\n') + '\r\n' : ''}`; }
  return new Blob([s], { type: 'text/plain;charset=utf-8' });
}
/** Pilih bentuk unduhan. id kosong: catatan semua buku. */
export async function unduh(id) {
  const all = await semua(), punya = id ? all.filter((r) => r.id === id) : all; if (!punya.length) throw new Error('Belum ada catatan untuk diunduh.');
  let form, luas = !id; const cara = (i, t, k, v) => h('button', { type: 'button', onclick: () => form.closest('form').done(v) }, icon(i, 24), h('span', null, h('b', null, t), h('small', null, k)));
  form = h('div', null, h('p', null, id ? `${punya[0].item.length} catatan dari "${punya[0].judul}".` : `${all.reduce((a, r) => a + r.item.length, 0)} catatan dari ${all.length} buku.`), h('div.ways', null, cara('file-text', 'Word (.docx)', 'Bisa diedit lagi di Word atau ekoffice.', 'docx'), cara('printer', 'PDF atau cetak', 'Pilih "Simpan sebagai PDF" di jendela cetak.', 'pdf'), cara('sticky-note', 'Teks biasa (.txt)', 'Bisa dibuka di mana saja, termasuk WhatsApp.', 'txt')),
    id && all.length > 1 && h('label.ck', null, h('input', { type: 'checkbox', onchange: (e) => { luas = e.target.checked; } }), `Sertakan catatan dari semua buku (${all.length} buku)`));
  const v = await dialog({ title: 'Unduh catatan', body: form }); if (!v) return;
  const l = luas ? all : punya, nama = l.length === 1 ? `Catatan ${aman(l[0].judul)}` : `Catatan bacaan ${appName() === 'ekoffice' ? 'ekoffice' : aman(appName())}`;
  if (v === 'txt') return download(isiTeks(l), nama + '.txt');
  const el = isiHtml(l);
  if (v === 'pdf') return printHTML(nama, '@page{size:A4;margin:18mm}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}body{font:11pt/1.55 Georgia,serif;margin:0;color:#111}h1{font-size:18pt;margin:0 0 4pt}h2{font-size:14pt;margin:18pt 0 6pt}p{margin:0 0 5pt}.note{border-left:3pt solid;padding:1pt 0 1pt 10pt;margin:0 0 12pt;break-inside:avoid}.note>p:first-child{font-size:9pt;color:#444}blockquote{margin:0 0 5pt;padding:4pt 8pt;font-style:italic}', el);
  const t = toast('Membuat file Word…', { sticky: true }); try { const [{ fromHtml }, { toOffice }] = await Promise.all([import('./doc.js'), import('./convert.js')]); download((await toOffice('doc', fromHtml(el.innerHTML), nama)).blob, nama + '.docx'); } finally { t.close(); }
}
/** Daftar buku yang punya catatan. */
export async function daftar() {
  const l = await semua(), { openNode } = await import('./apps.js'); let form; if (!l.length) throw new Error('Belum ada catatan. Buka buku atau PDF, pilih teksnya, lalu klik Catat.');
  form = h('div.ways', null, l.map((r) => h('button', { type: 'button', onclick: guard(async () => { const { node } = await get('info', { id: r.id }); form.closest('form').done(); if (node.trashed) throw new Error('Buku ini ada di Sampah. Pulihkan dulu untuk membukanya.'); nanti.add(r.id); await openNode(node, /^(txt|md|html?|csv|tsv)$/.test(splitExt(node.name)[1]) ? 'ebook' : undefined); }) }, h('i', { style: '--c:#9a5b13' }, icon('notebook-pen', 20)), h('span', null, h('b', null, r.judul), h('small', null, `${r.item.length} catatan`)))));
  if (await dialog({ title: 'Catatan bacaan', body: form, buttons: [{ label: 'Unduh semua', value: 'unduh', primary: true }] }) === 'unduh') await unduh();
}
