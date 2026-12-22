// Pembaca DjVu di latar belakang (Web Worker). Memakai pustaka DjVu.js di folder djvu/ (GPL-2.0 atau lebih baru), tanpa diubah.
import DjVuDocument from './djvu/src/DjVuDocument.js';

let doc;
const daftar = (l, lv = 0) => (l || []).flatMap((x) => [{ judul: x.description, n: doc.getPageNumberByUrl(x.url || ''), lv }, ...daftar(x.children, lv + 1)]);
const kerja = {
  buka(buf) { doc = new DjVuDocument(buf); if (!doc.isBundled()) throw new Error('TERPISAH'); return { ukuran: doc.getPagesSizes(), isi: doc.dirm ? daftar(doc.getContents()) : [] }; },
  async gambar(n) {
    const d = (await doc.getPage(n)).getImageData();
    if (!self.OffscreenCanvas) return { lebar: d.width, tinggi: d.height, data: d.data.buffer };
    const c = new OffscreenCanvas(d.width, d.height); c.getContext('2d').putImageData(d, 0, 0);
    return { lebar: d.width, tinggi: d.height, blob: await c.convertToBlob({ type: 'image/png' }) };
  },
  async teks(n) { const p = await doc.getPage(n); return { teks: p.getText() || '', putar: p.getRotation(), kotak: p.getNormalizedTextZones()?.map((z) => [z.x, z.y, z.width, z.height, z.text]) || [] }; },
};
// satu per satu: halaman yang sedang dibuka tidak boleh diganti di tengah jalan
let antre = Promise.resolve();
self.onmessage = ({ data: { id, apa, isi } }) => {
  antre = antre.then(async () => {
    try { const hasil = await kerja[apa](isi); self.postMessage({ id, hasil }, hasil?.data ? [hasil.data] : []); }
    catch (e) { console.error(e); self.postMessage({ id, salah: String(e?.message || e) }); }
  });
};
