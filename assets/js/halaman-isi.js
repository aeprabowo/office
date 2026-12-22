// Isi buku yang berupa gambar halaman: komik (CBZ, CBR, CB7, CBT) dan DjVu. Juga mengubahnya ke PDF, EPUB, Word, dan lainnya.
import { h, splitExt, toast, download } from './core.js';
import { kindOf } from './types.js';
import { entries } from './aksi.js';
import { zipFiles } from './store.js';
import * as E from './epub.js';
import { bukaHasil } from './buku.js';
import { taruh, fromEpub } from './ebook-ubah.js';

const GAMBAR = /\.(jpe?g|png|gif|webp|avif|bmp)$/i, MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp' };
export const urut = (a, b) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' });

/** Hasil: { n, gambar(i) -> Blob, ukuran(i) -> {w, h} | null, isi: [{judul, n, lv}], teks?(i), judul, kanan, tutup() } dengan i mulai dari 0. */
export const buka = (node, blob) => (kindOf(node) === 'djvu' ? djvu(node, blob) : komik(node, blob));

/* ---------- komik ---------- */
async function komik(node, blob) {
  const l = await entries(blob, node.name), semua = l.filter((f) => !f.dir), rapi = (f) => !/(^|[\\/])(__MACOSX[\\/]|\.)/.test(f.name), hal = semua.filter((f) => rapi(f) && GAMBAR.test(f.name)).sort((a, b) => urut(a.name, b.name));
  if (!hal.length) throw new Error('Tidak ada gambar halaman di dalam komik ini.');
  if (l.kurang) toast('File ini tampaknya terpotong, jadi sebagian halaman mungkin tidak ada. Coba unduh ulang.', { error: true });
  const lain = semua.filter((f) => rapi(f) && !GAMBAR.test(f.name)), info = lain.find((f) => /(^|[\\/])ComicInfo\.xml$/i.test(f.name)); let judul = '', kanan = false;
  if (info) try { const d = new DOMParser().parseFromString(await (await info.data()).text(), 'application/xml'), t = (k) => d.querySelector(k)?.textContent.trim() || ''; judul = [t('Series'), t('Number') && '#' + t('Number'), t('Title')].filter(Boolean).join(' '); kanan = t('Manga') === 'YesAndRightToLeft'; } catch { /* keterangan rusak: pakai nama file */ }
  const isi = []; let akhir = null; hal.forEach((f, i) => { const d = f.name.split(/[\\/]/).slice(0, -1).pop(); if (d && d !== akhir) { isi.push({ judul: d, n: i, lv: 0 }); akhir = d; } });
  const s = {
    jenis: 'komik', hal, lain, judul, kanan, isi: isi.length > 1 ? isi : [], get n() { return hal.length; }, ukuran: (i) => hal[i].ukuran || null,
    gambar: async (i) => { const f = hal[i]; return new Blob([await f.data()], { type: MIME[splitExt(f.name)[1]] || '' }); }, tutup() {},
  };
  return s;
}
/** Susun CBZ. ubahan: urutan atau jumlah halaman berubah, jadi nama halaman diberi nomor ulang. */
export async function cbz(s, ubahan) {
  const files = [], w = String(s.n).length + 1;
  for (const [i, f] of s.hal.entries()) files.push([ubahan ? `${String(i + 1).padStart(w, '0')}.${splitExt(f.name)[1]}` : f.name, await f.data()]);
  for (const f of s.lain) { let d = await f.data(); if (ubahan && /ComicInfo\.xml$/i.test(f.name)) d = new Blob([(await d.text()).replace(/<Pages>[\s\S]*?<\/Pages>|<Pages\s*\/>/i, '').replace(/<PageCount>\d*<\/PageCount>/i, `<PageCount>${s.n}</PageCount>`)]); files.push([f.name, d]); }
  return new Blob([await zipFiles(files)], { type: 'application/vnd.comicbook+zip' });
}

/* ---------- DjVu ---------- */
async function djvu(node, blob) {
  const w = new Worker(new URL('../vendor/djvu.worker.js', import.meta.url)), tunggu = new Map(); let id = 0, mati = false;
  const pesan = (m) => new Error(/TERPISAH/.test(m) ? 'DjVu ini hanya daftar isinya. Halamannya ada di file-file lain di folder asalnya, jadi belum bisa dibuka di sini.' : /only .*djvu|not a \.djvu/i.test(m) ? 'File ini bukan DjVu, atau filenya rusak.' : 'DjVu ini tidak bisa dibaca. Filenya mungkin rusak.');
  w.onmessage = ({ data: d }) => { const t = tunggu.get(d.id); tunggu.delete(d.id); if (t) d.salah ? t[1](pesan(d.salah)) : t[0](d.hasil); };
  w.onerror = (e) => { e.preventDefault(); for (const t of tunggu.values()) t[1](new Error('Pembaca DjVu gagal. Tutup file ini, lalu coba lagi.')); tunggu.clear(); };
  const minta = (apa, isi, alih) => new Promise((ok, no) => { if (mati) return no(Object.assign(new Error('ditutup'), { cancelled: true })); tunggu.set(++id, [ok, no]); w.postMessage({ id, apa, isi }, alih || []); });
  const tutup = () => { mati = true; w.terminate(); for (const t of tunggu.values()) t[1](Object.assign(new Error('ditutup'), { cancelled: true })); tunggu.clear(); };
  let r; try { const buf = await new Response(blob).arrayBuffer(); r = await minta('buka', buf, [buf]); } catch (e) { tutup(); throw e; }
  const teks = new Map(), ukuran = r.ukuran.map((u) => ({ w: u.width, h: u.height, dpi: u.dpi || 300 }));
  return {
    jenis: 'djvu', judul: '', kanan: false, isi: r.isi.filter((x) => x.n && x.judul.trim()).map((x) => ({ judul: x.judul.trim(), n: x.n - 1, lv: x.lv })), n: ukuran.length, ukuran: (i) => ukuran[i], tutup,
    async gambar(i) { const g = await minta('gambar', i + 1); Object.assign(ukuran[i], { w: g.lebar, h: g.tinggi }); if (g.blob) return g.blob; const c = h('canvas', { width: g.lebar, height: g.tinggi }); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(g.data), g.lebar, g.tinggi), 0, 0); return new Promise((ok) => c.toBlob(ok, 'image/png')); },
    /** { teks, kotak: [[x, y, w, h, kata]], putar } (y dari tepi atas; di file DjVu dihitung dari bawah) dari lapisan teks hasil OCR di dalam DjVu, bila ada. */
    teks(i) { if (!teks.has(i)) teks.set(i, minta('teks', i + 1).then((t) => { for (const k of t.kotak) k[1] = ukuran[i].h - k[1] - k[3]; return t; }).catch((e) => { if (e.cancelled) throw e; return { teks: '', kotak: [], putar: 0 }; })); return teks.get(i); },
  };
}

/* ---------- mengubah ke format lain ---------- */
const kanvas = async (blob, max = 4000) => { let b; try { b = await createImageBitmap(blob); } catch { throw new Error('Ada halaman yang gambarnya rusak.'); } const k = Math.min(1, max / Math.max(b.width, b.height)), c = h('canvas', { width: Math.max(1, Math.round(b.width * k)), height: Math.max(1, Math.round(b.height * k)) }), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); b.close(); return [c, g]; };
const jpeg = (c, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Halaman ini terlalu besar.'))), 'image/jpeg', q));
/** Halaman hitam putih murni menjadi 1 bit per titik: jauh lebih kecil dan tetap tajam. null bila ada warna. */
async function satuBit(c, g) {
  const { width: w, height: t } = c, d = new Uint32Array(g.getImageData(0, 0, w, t).data.buffer), row = (w + 7) >> 3, out = new Uint8Array(row * t);
  for (let y = 0, p = 0; y < t; y++) for (let x = 0; x < w; x++, p++) { const v = d[p]; if (v === 0xffffffff) out[y * row + (x >> 3)] |= 128 >> (x & 7); else if (v !== 0xff000000) return null; }
  return new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}
async function pdf(s, judul, lapor) {
  const { pdfLib } = await import('./pdf-bake.js'), L = await pdfLib(), d = await L.PDFDocument.create(), op = (n, ...a) => L.PDFOperator.of(n, a), N = (x) => L.PDFNumber.of(x); d.setTitle(judul); let font;
  for (let i = 0; i < s.n; i++) {
    lapor(i); const b = await s.gambar(i), byte = async (x) => new Uint8Array(await x.arrayBuffer()); let im = null, ref = null, iw, ih;
    if (s.jenis === 'djvu') { const [c, g] = await kanvas(b, 6000), bit = await satuBit(c, g); iw = c.width; ih = c.height; if (bit) ref = d.context.register(d.context.stream(bit, { Type: 'XObject', Subtype: 'Image', Width: iw, Height: ih, ColorSpace: 'DeviceGray', BitsPerComponent: 1, Filter: 'FlateDecode' })); else im = await d.embedJpg(await byte(await jpeg((iw > 2400 || ih > 2400) ? (await kanvas(b, 2400))[0] : c, 0.8))); c.width = 0; } else {
      if (b.type === 'image/jpeg') im = await d.embedJpg(await byte(b)).catch(() => null); if (!im) im = await d.embedJpg(await byte(await jpeg((await kanvas(b))[0], 0.88))); iw = im.width; ih = im.height;
    }
    const u = s.jenis === 'djvu' ? s.ukuran(i) : null, k = u ? 72 / u.dpi : 595 / iw, W = iw * k, H = ih * k, p = d.addPage([W, H]);
    if (im) p.drawImage(im, { x: 0, y: 0, width: W, height: H }); else { const nm = p.node.newXObject('Hal', ref); p.pushOperators(op('q'), op('cm', N(W), N(0), N(0), N(H), N(0), N(0)), op('Do', nm), op('Q')); }
    // teks tak terlihat di atas gambar, supaya PDF-nya bisa dicari dan disalin
    const t = s.teks && await s.teks(i); if (!t?.kotak.length || t.putar) continue; font ||= await d.embedFont(L.StandardFonts.Helvetica); p.pushOperators(op('q'), op('Tr', N(3)));
    for (const [x, y, w, tg, kata] of t.kotak) {
      let z = kata.replace(/[\0-\x1f]+/g, ' ').trim(); if (!z || !(tg > 0) || !(w > 0)) continue; const fs = Math.max(1, tg * k * 0.9); let lb; try { lb = font.widthOfTextAtSize(z, fs); } catch { z = z.normalize('NFKD').replace(/[^\x20-\x7e]/g, ''); if (!z) continue; lb = font.widthOfTextAtSize(z, fs); } if (!lb) continue;
      p.pushOperators(op('Tz', N(Math.max(10, Math.min(500, (w * k / lb) * 100))))); p.drawText(z, { x: x * k, y: H - (y + tg) * k + fs * 0.2, size: fs, font });
    }
    p.pushOperators(op('Q'));
  }
  return new Blob([await d.save()], { type: 'application/pdf' });
}
/** Satu gambar per halaman ebook. */
async function epubGambar(s, judul, lapor) {
  const b = E.blank({ title: judul }), css = E.styleOf(b);
  for (let i = 0; i < s.n; i++) {
    lapor(i); let g = await s.gambar(i), x = splitExt(s.hal[i].name)[1]; if (/avif|bmp/.test(x)) { g = await jpeg((await kanvas(g))[0], 0.9); x = 'jpg'; }
    const no = String(i + 1).padStart(4, '0'), gb = `OEBPS/hal-${no}.${x}`, p = `OEBPS/hal-${no}.xhtml`, box = document.implementation.createHTMLDocument('').createElement('div'); // dokumen pasif: gambarnya tidak ikut dimuat
    box.innerHTML = '<div class="sampul"><img alt=""></div>'; box.querySelector('img').setAttribute('src', E.relative(p, gb)); box.querySelector('img').setAttribute('alt', `Halaman ${i + 1}`);
    b.files.set(gb, g); b.files.set(p, E.page(`Halaman ${i + 1}`, box, p, css)); b.spine.push({ path: p }); if (!i) b.cover = gb;
  }
  b.toc = (s.isi.length ? s.isi : [...Array(s.n).keys()].map((n) => ({ judul: `Halaman ${n + 1}`, n, lv: 0 }))).map((t) => ({ title: t.judul, path: b.spine[t.n].path, frag: '', level: t.lv })); return b;
}
/** Susun buku dari lapisan teks DjVu. */
async function epubTeks(s, judul, lapor) {
  const b = E.blank({ title: judul }), atas = s.isi.filter((t) => t.lv === 0), batas = new Map(atas.length > 1 ? atas.map((t) => [t.n, t.judul]) : [...Array(Math.ceil(s.n / 20)).keys()].map((k) => [k * 20, `Halaman ${k * 20 + 1} sampai ${Math.min(s.n, k * 20 + 20)}`]));
  let box = null, nama = judul, ada = 0; const selesai = () => { if (box?.childNodes.length > 1) E.addChapter(b, nama, box); };
  for (let i = 0; i < s.n; i++) {
    lapor(i); if (!box || batas.has(i)) { selesai(); nama = batas.get(i) || judul; box = h('div', null, h('h1', null, nama)); }
    const l = (await s.teks(i)).teks.replace(/[\0-\x08\x0b\x0c\x0e-\x1f]+/g, '\n').split(/\n+/).map((x) => x.trim()).filter(Boolean), lebar = Math.max(0, ...l.map((x) => x.length)); let p = '';
    for (const x of l) { ada += x.length; p = /[a-zà-ÿ]-$/i.test(p) ? p.slice(0, -1) + x : p + (p ? ' ' : '') + x; if (x.length < lebar * 0.75) { box.append(h('p', null, p)); p = ''; } } if (p) box.append(h('p', null, p));
  }
  if (ada < 20) throw new Error('DjVu ini hanya berisi gambar, tanpa teks yang bisa diambil. Ubah dulu menjadi PDF, lalu jalankan Pindai & OCR di Editor PDF.');
  selesai(); return b;
}
export async function ubah(s, node, to) {
  const name = splitExt(node.name)[0], judul = s.judul || name, t = toast('Mengubah…', { sticky: true }), lapor = (i) => t.text(`Mengubah… halaman ${i + 1} dari ${s.n}`);
  try {
    if (to !== 'cbz' && to !== 'pdf' && s.jenis === 'djvu') { const b = await epubTeks(s, judul, lapor); return await fromEpub(b, node, to); }
    const blob = to === 'cbz' ? await cbz(s) : to === 'pdf' ? await pdf(s, judul, lapor) : await E.save(await epubGambar(s, judul, lapor)), x = await taruh(node, name + '.' + to, blob);
    toast(`"${x.name}" dibuat${x.letak}`, { action: 'Buka', run: () => bukaHasil(x) }); return x;
  } finally { t.close(); }
}
export const simpanGambar = async (s, node, i) => { const b = await s.gambar(i); download(b, `${splitExt(node.name)[0]} hal ${i + 1}.${({ 'image/jpeg': 'jpg' })[b.type] || b.type.slice(6) || 'png'}`); };
