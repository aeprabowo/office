// Menyimpan hasil Pindai: PDF (bisa dicari), Word, dan gambar.
import { pdfLib } from './pdf-bake.js';
const MM = 72 / 25.4;
export const KERTAS = { auto: ['Sesuai kertas aslinya'], a4: ['A4', 210 * MM, 297 * MM], f4: ['F4 / Folio', 215 * MM, 330 * MM], letter: ['Letter', 215.9 * MM, 279.4 * MM], kartu: ['KTP atau kartu, ukuran asli di tengah A4'] };

/** Ukuran lembar dan letak gambar di dalamnya, dalam satuan PDF. */
function lembar(p, pilih) {
  const tidur = p.hasil.w > p.hasil.h, r = p.hasil.h / p.hasil.w; let W, H;
  if (pilih === 'kartu' || (pilih === 'auto' && p.hasil.kertas === 'kartu')) { // ukuran kartu yang sebenarnya, seperti hasil fotokopi
    const [, a, b] = KERTAS.a4, panjang = 85.6 * MM, w = tidur ? panjang : panjang / r, h = w * r; return { W: a, H: b, s: w / p.hasil.w, x: (a - w) / 2, y: (b - h) / 2, w, h };
  }
  const k = pilih === 'auto' ? KERTAS[p.hasil.kertas] : KERTAS[pilih];
  if (k) [W, H] = tidur ? [k[2], k[1]] : [k[1], k[2]];
  else if (p.pt) [W, H] = p.pt; else if (tidur) { W = 297 * MM; H = W * r; } else { W = 210 * MM; H = W * r; }
  const s = Math.min(W / p.hasil.w, H / p.hasil.h), w = p.hasil.w * s, h = p.hasil.h * s; return { W, H, s, x: (W - w) / 2, y: (H - h) / 2, w, h };
}
/** Halaman hitam putih disimpan satu bit per titik: jauh lebih kecil dan lebih tajam daripada JPEG. */
async function satuBit(blob, w, h) {
  const b = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close();
  const px = x.getImageData(0, 0, w, h).data, n = (w + 7) >> 3, o = new Uint8Array(n * h); for (let y = 0, i = 0; y < h; y++) for (let z = 0; z < w; z++, i += 4) if (px[i] > 127) o[y * n + (z >> 3)] |= 128 >> (z & 7);
  c.width = 0; return o;
}
/** Tulisan tak terlihat di atas gambar, supaya isi PDF bisa dicari dan disalin. */
function tulisan(L, page, font, kata, keX, keY, s) {
  const op = (n, ...a) => L.PDFOperator.of(n, a.map((v) => (typeof v === 'number' ? L.PDFNumber.of(Math.round(v * 1000) / 1000) : v))), nama = page.node.newFontDictionary(font.name, font.ref), o = [op('q'), op('BT'), op('Tr', 3)];
  const bersih = (t) => [...t.replace(/[‐‑]/g, '-')].map((c) => { try { font.encodeText(c); return c; } catch { return '?'; } }).join('');
  for (const k of kata) {
    const t = bersih(k.t), fs = Math.max(2, Math.min(k.f, (k.k[3] - k.k[1]) * 1.6) * s * 0.92), l = font.widthOfTextAtSize(t, fs), w = (k.k[2] - k.k[0]) * s; if (!l || w <= 0) continue;
    o.push(op('Tf', nama, fs), op('Tz', Math.min(400, Math.max(20, w / l * 100))), op('Tm', 1, 0, 0, 1, keX(k.k[0]), keY(k.b)), op('Tj', font.encodeText(t + ' ')));
  }
  o.push(op('ET'), op('Q')); page.pushOperators(...o);
}
/** Satu PDF dari semua halaman. Halaman dari PDF yang tidak diubah disalin apa adanya, jadi mutunya tidak turun. */
export async function keBentukPdf(pages, { kertas = 'auto', judul = '', maju } = {}) {
  const L = await pdfLib(), d = await L.PDFDocument.create(), font = await d.embedFont(L.StandardFonts.Helvetica), asal = new Map();
  d.setTitle(judul); d.setProducer('ekoffice'); d.setCreator('ekoffice'); d.setCreationDate(new Date());
  for (const [i, p] of pages.entries()) {
    maju?.(i / pages.length);
    if (p.pdf && p.utuh && kertas === 'auto') {
      if (!asal.has(p.pdf)) asal.set(p.pdf, await p.pdf.arrayBuffer().then((b) => L.PDFDocument.load(b)).catch(() => null));
      const sumber = asal.get(p.pdf), hal = sumber?.getPage(p.no);
      if (hal && !hal.getRotation().angle) {
        const [q] = await d.copyPages(sumber, [p.no]), c = q.getCropBox(), s = c.width / p.hasil.w; d.addPage(q);
        if (p.kata?.length && !p.adaTeks) tulisan(L, q, font, p.kata, (x) => c.x + x * s, (y) => c.y + c.height - y * s, s);
        continue;
      }
    }
    const t = lembar(p, kertas), page = d.addPage([t.W, t.H]);
    if (p.hasil.hp) {
      const g = d.context.flateStream(await satuBit(p.hasil.blob, p.hasil.w, p.hasil.h), { Type: 'XObject', Subtype: 'Image', Width: p.hasil.w, Height: p.hasil.h, ColorSpace: 'DeviceGray', BitsPerComponent: 1 }), nm = page.node.newXObject('Gambar', d.context.register(g));
      page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(t.w, 0, 0, t.h, t.x, t.y), L.PDFOperator.of('Do', [nm]), L.popGraphicsState());
    } else page.drawImage(await d.embedJpg(await p.hasil.blob.arrayBuffer()), { x: t.x, y: t.y, width: t.w, height: t.h });
    if (p.kata?.length) tulisan(L, page, font, p.kata, (x) => t.x + x * t.s, (y) => t.H - t.y - y * t.s, t.s);
  }
  return new Blob([await d.save()], { type: 'application/pdf' });
}
/** Dokumen Word dari teks tiap halaman. Satu baris menjadi satu paragraf. */
export async function keWord(teks, judul) {
  const D = await import('../vendor/docx.js'), isi = [];
  teks.forEach((t, i) => t.split('\n').forEach((b, j) => {
    if (!b.trim() && j) return;
    isi.push(new D.Paragraph({ pageBreakBefore: i > 0 && j === 0, spacing: { after: 120, line: 276 }, children: b.split('\t').map((s, n) => new D.TextRun({ children: n ? [new D.Tab(), s] : [s] })) }));
  }));
  return D.Packer.toBlob(new D.Document({ title: judul, creator: 'ekoffice', styles: { default: { document: { run: { font: 'Times New Roman', size: 24 } } } }, sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } }, children: isi }] }));
}
