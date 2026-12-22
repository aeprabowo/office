// Membaca ebook Kindle (MOBI, AZW, AZW3/KF8) menjadi susunan buku yang sama dengan EPUB. File aslinya tidak pernah ditulis.
import { MOBI } from '../vendor/mobi.js';
import * as E from './epub.js';

const huruf = (u, a, n) => String.fromCharCode(...u.subarray(a, a + n));
const unzlib = async (u) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
const RUSAK = 'Ebook Kindle ini tidak bisa dibaca. Filenya mungkin rusak atau belum selesai diunduh.';
const jenis = (u) => (u[0] === 0xff && u[1] === 0xd8 ? 'jpg' : huruf(u, 1, 3) === 'PNG' ? 'png' : huruf(u, 0, 3) === 'GIF' ? 'gif' : huruf(u, 0, 4) === 'RIFF' ? 'webp' : huruf(u, 0, 4) === 'OTTO' ? 'otf' : huruf(u, 0, 4) === 'wOFF' ? 'woff' : huruf(u, 0, 4) === 'wOF2' ? 'woff2' : (u[0] === 0 && u[1] === 1) || huruf(u, 0, 4) === 'true' ? 'ttf' : null);

/** Beri tahu dengan jelas bila bukunya dikunci atau formatnya lain. */
async function periksa(blob) {
  const u = new Uint8Array(await blob.slice(0, 90).arrayBuffer()), awal = huruf(u, 0, 4);
  if (awal === 'TPZ0' || awal === 'TPZ3') throw new Error('Buku ini memakai format Topaz lama milik Kindle, jadi hanya bisa dibuka di aplikasi Kindle.');
  if (huruf(u, 1, 5) === 'DRMIO') throw new Error('Ebook ini dikunci dengan DRM oleh penjualnya, jadi hanya bisa dibuka di aplikasi Kindle.');
  if (awal === 'CONT') throw new Error('Buku ini memakai format KFX, format terbaru Kindle, yang hanya bisa dibuka di aplikasi Kindle. Bila punya versi EPUB, MOBI, atau AZW3-nya, buka yang itu.');
  if (huruf(u, 60, 8) === 'TEXtREAd') throw new Error('File ini buku Palm lama (PalmDOC), bukan ebook Kindle.');
  if (huruf(u, 60, 8) !== 'BOOKMOBI') throw new Error('File ini bukan ebook Kindle, atau filenya rusak.');
  const at = new DataView(u.buffer).getUint32(78), v = new DataView(await blob.slice(at, at + 16).arrayBuffer()); if (v.byteLength < 16) throw new Error(RUSAK);
  if (v.getUint16(12)) throw new Error('Ebook ini dikunci dengan DRM oleh penjualnya, jadi hanya bisa dibuka di aplikasi Kindle dengan akun pembelinya.');
}

export async function open(blob) {
  if (huruf(new Uint8Array(await blob.slice(0, 2).arrayBuffer()), 0, 2) === 'PK') return E.open(blob); // EPUB yang hanya diganti namanya
  await periksa(blob);
  try { return await susun(await new MOBI({ unzlib }).open(blob)); } catch (e) { console.error(e); throw new Error(RUSAK); }
}

async function susun(m) {
  const kf8 = !!m.loadFlow, md = m.metadata, polos = (s) => (s ? new DOMParser().parseFromString(s, 'text/html').body.textContent.trim() : '');
  const b = E.blank({ title: (md.title || '').trim() || 'Tanpa judul', author: (md.author || []).join(', '), lang: [md.language].flat()[0] || 'id', publisher: md.publisher || '', about: polos(md.description) });
  const css = E.styleOf(b), sumber = new Map(), alir = new Map(), svg = new Map();
  /** Gambar, font, atau suara ke-id di dalam buku menjadi file. Hasil: nama file. */
  async function aset(id) {
    if (!sumber.has(id)) {
      let u = null; try { u = new Uint8Array(await m.mobi.loadResource(id - 1)); } catch { /* nomor yang tidak ada */ }
      const x = u && jenis(u), nama = x ? `aset-${String(id).padStart(4, '0')}.${x}` : null; if (nama) b.files.set('OEBPS/' + nama, new Blob([u], { type: E.TYPES[x] })); sumber.set(id, nama);
    }
    return sumber.get(id);
  }
  const RE = /kindle:(flow|embed):(\w+)(?:\?mime=([\w-]+\/[-+.\w]+))?/g;
  const ganti = async (t) => { const l = []; for (const x of t.matchAll(RE)) l.push(await (x[1] === 'embed' ? aset : aliran)(parseInt(x[2], 32), x[3])); return t.replace(RE, () => l.shift() || ''); };
  /** CSS dan SVG disimpan Kindle sebagai aliran terpisah. */
  async function aliran(id, mime = '') {
    if (!alir.has(id)) {
      const x = /svg/.test(mime) ? 'svg' : 'css', nama = `alir-${id}.${x}`; alir.set(id, nama);
      try { const t = await ganti(m.mobi.decode(await m.loadFlow(id))); b.files.set('OEBPS/' + nama, new Blob([t], { type: E.TYPES[x] })); if (x === 'svg') svg.set(nama, t); } catch { alir.set(id, null); }
    }
    return alir.get(id);
  }

  /* bab */
  const docs = [];
  for (const s of m.sections) {
    if (!s.text) { docs.push(null); continue; }
    const t = await s.text(); let d;
    if (kf8) d = E.parsePage(await ganti(t)); else { d = new DOMParser().parseFromString(t, 'text/html'); await lama(d, aset); }
    for (const i of kf8 ? d.querySelectorAll('img') : []) { const g = svg.get(i.getAttribute('src')); if (!g || !/<image[\s>]/i.test(g)) continue; const x = new DOMParser().parseFromString(g, 'image/svg+xml'); if (!x.querySelector('parsererror')) i.replaceWith(d.importNode(x.documentElement, true)); }
    docs.push(d);
  }
  /* tautan dan daftar isi: cari dulu elemen tujuannya, sebelum bab kosong digabung */
  let no = 0; const tuju = new Map();
  const cari = async (href) => {
    if (!tuju.has(href)) { let r = null; try { const x = await m.resolveHref(href); if (x && docs[x.index]) { let el = null; try { el = x.anchor(docs[x.index]); } catch { /* penanda tidak ada */ } if (el && !el.id) el.id = 'eko-' + ++no; r = { i: x.index, el: el && el !== docs[x.index].body ? el : null }; } } catch { /* tautan rusak */ } tuju.set(href, r); }
    return tuju.get(href);
  };
  const isi = []; const ratakan = async (l, lv) => { for (const t of l || []) { const r = await cari(t.href); if (r && t.label?.trim()) isi.push({ title: t.label.replace(/\s+/g, ' ').trim(), r, level: lv }); await ratakan(t.subitems, lv + 1); } }; await ratakan(m.toc, 0);
  const taut = []; for (const d of docs) for (const a of d ? d.querySelectorAll('a[href^="kindle:pos"],a[href^="filepos:"]') : []) taut.push([a, await cari(a.getAttribute('href'))]);
  // halaman kosong (hanya penanda) disatukan dengan halaman berikutnya
  const jadi = []; let titip = [], tunggu = []; const letak = new Array(docs.length);
  docs.forEach((d, i) => {
    if (!d) { tunggu.push(i); return; } const y = d.body;
    if (!y.textContent.trim() && !y.querySelector('img,svg,video,audio')) { titip.push(...y.childNodes); tunggu.push(i); return; }
    y.prepend(...titip.map((n) => d.adoptNode(n))); titip = []; const path = `OEBPS/bab-${String(jadi.length + 1).padStart(3, '0')}.xhtml`; for (const k of [...tunggu, i]) letak[k] = path; tunggu = []; jadi.push([path, d]);
  });
  if (!jadi.length) throw new Error('tidak ada bab'); for (const k of tunggu) letak[k] = jadi.at(-1)[0];
  const alamat = (dari, r) => (r ? (letak[r.i] === dari ? '' : letak[r.i].slice(6)) + (r.el ? '#' + encodeURIComponent(r.el.id) : letak[r.i] === dari ? '#' : '') : null);
  const milik = new Map(jadi.map(([p, d]) => [d, p])); for (const [a, r] of taut) { const t = alamat(milik.get(a.ownerDocument), r); if (t) a.setAttribute('href', t); else a.removeAttribute('href'); }
  b.toc = isi.map((t) => ({ title: t.title, path: letak[t.r.i], frag: t.r.el?.id || '', level: t.level }));
  for (const [path, d] of jadi) {
    d.querySelectorAll('[aid]').forEach((x) => x.removeAttribute('aid')); const lang = b.meta.lang, judul = b.toc.find((t) => t.path === path)?.title || b.meta.title;
    const x = E.parsePage(await E.page(judul, d.body, path, kf8 ? null : css, lang).text());
    if (kf8 && d.head) for (const l of d.head.querySelectorAll('link[rel~="stylesheet"][href],style')) x.head.append(x.importNode(l, true));
    for (const a of d.body.attributes) if (/^(class|dir|id|style)$/.test(a.name)) x.body.setAttribute(a.name, a.value);
    b.files.set(path, E.write(x)); b.spine.push({ path });
  }
  if (!b.toc.length) b.toc = await E.titles(b);
  const sampul = await m.getCover().catch(() => null), u = sampul && new Uint8Array(await sampul.arrayBuffer()), x = u && jenis(u);
  if (/^(jpg|png|gif)$/.test(x)) { if (jadi[0][1].querySelector('img,svg image')) { const p = E.place(b, 'sampul.' + x); b.files.set(p, new Blob([u], { type: E.TYPES[x] })); b.cover = p; } else E.setCover(b, new Blob([u], { type: E.TYPES[x] })); }
  return b;
}

const UKUR = { 1: 0.7, 2: 0.85, 4: 1.15, 5: 1.4, 6: 1.8, 7: 2.4 };
/** MOBI lama memakai HTML gaya 1990-an: ubah ke bentuk yang sah di ebook. */
async function lama(d, aset) {
  d.querySelectorAll('guide,reference,script').forEach((x) => (x.localName === 'script' ? x.remove() : x.replaceWith(...x.childNodes)));
  for (const x of [...d.body.querySelectorAll('*')]) if (!/^[a-z][\w-]*$/i.test(x.localName)) x.replaceWith(...x.childNodes);
  for (const i of d.querySelectorAll('img')) { const f = i.hasAttribute('recindex') && await aset(Number(i.getAttribute('recindex'))); if (f) { i.setAttribute('src', f); for (const a of ['recindex', 'hirecindex', 'lowrecindex', 'hspace', 'vspace', 'align']) i.removeAttribute(a); if (!i.hasAttribute('alt')) i.setAttribute('alt', ''); } else i.remove(); }
  for (const a of d.querySelectorAll('a[filepos]')) { a.setAttribute('href', 'filepos:' + a.getAttribute('filepos')); a.removeAttribute('filepos'); }
  for (const f of [...d.querySelectorAll('font')]) { const s = d.createElement('span'), z = f.getAttribute('size') || '', n = /^[+-]/.test(z) ? 3 + parseInt(z, 10) : parseInt(z, 10), k = UKUR[Math.max(1, Math.min(7, n))], c = f.getAttribute('color'); if (k) s.style.fontSize = k + 'em'; if (c) s.style.color = c; s.append(...f.childNodes); f.replaceWith(s); }
  for (const p of d.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,blockquote,li')) { const w = p.getAttribute('width'), t = p.getAttribute('height'), a = p.getAttribute('align'), ukur = (v) => (/^-?[\d.]+(em|pt|px|%)$/.test(v) ? v : /^-?\d+$/.test(v) ? v + 'px' : ''); if (w) p.style.textIndent = ukur(w); if (t) p.style.marginTop = ukur(t); if (a) p.style.textAlign = a; for (const y of ['width', 'height', 'align']) p.removeAttribute(y); }
}
