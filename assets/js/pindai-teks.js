// Membaca teks dari gambar (OCR) dengan Tesseract yang ikut di dalam aplikasi. Gambar tidak dikirim ke mana pun.
import { createWorker } from '../vendor/tesseract.js';

export const BAHASA = [['ind+eng', 'Indonesia + Inggris'], ['ind', 'Indonesia'], ['eng', 'Inggris']];
const url = (p) => new URL('editor/pdf/ocr/' + p, document.baseURI).href;
let mesin = null, bhs = '', kabar = null, tidur;

async function siapkan(lang) {
  clearTimeout(tidur);
  if (mesin && bhs === lang) return mesin;
  await tutup(); bhs = lang;
  let gagal; const g = new Promise((_, no) => { gagal = no; }); g.catch(() => {});
  const janji = mesin = createWorker(lang, 1, { workerPath: url('worker.min.js'), corePath: url('core/'), langPath: url('lang'), workerBlobURL: false, cacheMethod: 'none', gzip: false, logger: (m) => kabar?.(m), errorHandler: (e) => gagal(e) });
  janji.catch(() => {});
  try { await Promise.race([janji, g]); } catch (e) { if (mesin === janji) { mesin = null; bhs = ''; } throw new Error('Pembaca teks belum bisa dimuat. Periksa koneksi, lalu coba lagi.', { cause: e }); }
  return janji;
}
export async function tutup() { const m = mesin; mesin = null; bhs = ''; clearTimeout(tidur); if (m) await Promise.resolve(m).then((w) => w.terminate(), () => {}); }

/**
 * Baca satu gambar. Hasilnya { teks, kata: [{ t, k: [x0, y0, x1, y1], b: garis dasar, f: tinggi baris }], w, h, yakin }, ukuran dalam titik gambar.
 * maju menerima angka 0 sampai 1. signal menghentikan pembacaan.
 */
export async function bacaGambar(blob, { lang = 'ind+eng', w, h, maju, signal } = {}) {
  const batal = () => Object.assign(new Error('Dibatalkan'), { cancelled: true });
  if (signal?.aborted) throw batal();
  let stop; const berhenti = new Promise((_, no) => { stop = () => { tutup(); no(batal()); }; }); berhenti.catch(() => {}); signal?.addEventListener('abort', stop, { once: true });
  try {
    kabar = (m) => { if (m.status === 'recognizing text') maju?.(m.progress || 0); };
    // tulisan pada gambar kecil dibesarkan dulu, karena mesin butuh huruf setinggi 20 titik atau lebih
    let k = 1, src = blob; if (Math.max(w, h) < 1500) { k = Math.min(3, 2000 / Math.max(w, h)); const b = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) }), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close(); src = c; }
    const m = await Promise.race([siapkan(lang), berhenti]), { data } = await Promise.race([m.recognize(src, {}, { text: true, blocks: true }).catch((e) => { throw e instanceof Error ? e : new Error('Teks tidak bisa dibaca: ' + e); }), berhenti]);
    return { ...susun(data, k), w, h, yakin: data.confidence };
  } finally { kabar = null; signal?.removeEventListener('abort', stop); clearTimeout(tidur); tidur = setTimeout(tutup, 90000); /* mesin memakai banyak memori, jadi ditutup bila lama tidak dipakai */ }
}
const NODA = /^[|!\[\]{}()\\/_~'`‘’“”".,:;\-—–=]{1,3}$/;
function susun(data, k) {
  const kata = [], baris = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    let ws = (l.words || []).filter((w) => w.text.trim() && w.confidence > 12); const f = (l.rowAttributes?.rowHeight || l.bbox.y1 - l.bbox.y0) / k;
    // garis tepi atau bayangan sering terbaca sebagai tanda baca yang jauh dari tulisan
    const jauh = (a, z) => (z.bbox.x0 - a.bbox.x1) / k > f * 0.9;
    while (ws.length && NODA.test(ws.at(-1).text.trim()) && (ws.length < 2 || jauh(ws.at(-2), ws.at(-1)))) ws = ws.slice(0, -1);
    while (ws.length > 1 && NODA.test(ws[0].text.trim()) && ws[0].text.trim() !== '-' && jauh(ws[0], ws[1])) ws = ws.slice(1);
    if (!ws.length) continue;
    const dasar = (x) => (l.baseline?.has_baseline === false || !l.baseline ? l.bbox.y1 : l.baseline.y0 + (l.baseline.y1 - l.baseline.y0) * (x - l.baseline.x0) / Math.max(1, l.baseline.x1 - l.baseline.x0)); let t = '';
    ws.forEach((w, i) => {
      const x = w.bbox, s = w.text.trim(); t += (i ? ((x.x0 - ws[i - 1].bbox.x1) / k > f * 2.4 ? '\t' : ' ') : '') + s; // jarak lebar berarti kolom
      kata.push({ t: s, k: [x.x0 / k, x.y0 / k, x.x1 / k, x.y1 / k], b: dasar(x.x0) / k, f });
    });
    baris.push({ t, x0: ws[0].bbox.x0 / k, x1: ws.at(-1).bbox.x1 / k, y: dasar(ws[0].bbox.x0) / k, f });
  }
  return { teks: gabung(baris), kata };
}
const BUTIR = /^\s*(\(?\d{1,3}[.)]|\(?[a-zA-Z][.)]|[-•*–▪●◦])(\s|$)/;
/** Menyusun baris menjadi paragraf: baris yang hanya terpotong oleh lebar kertas disatukan, jarak besar menjadi baris kosong. */
export function gabung(l) {
  if (!l.length) return '';
  const jarak = l.slice(1).map((b, i) => (b.y - l[i].y) / b.f).filter((d) => d > 0.6 && d < 4).sort((a, b) => a - b), biasa = jarak[Math.floor(jarak.length * 0.35)] || 1.5;
  const kolom = (a) => { const s = l.filter((x) => Math.min(x.x1, a.x1) - Math.max(x.x0, a.x0) > 0.5 * Math.min(x.x1 - x.x0, a.x1 - a.x0) && x.x1 - x.x0 < (a.x1 - a.x0) * 4); return [Math.min(...s.map((x) => x.x0)), Math.max(...s.map((x) => x.x1))]; };
  let o = l[0].t;
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i], d = (b.y - a.y) / b.f, [kiri, kanan] = kolom(a), penuh = kanan - a.x1 < (kanan - kiri) * 0.17 && kanan - kiri > a.f * 9;
    if (d < 0 || d > biasa * 1.38 || Math.abs(a.f - b.f) > 0.4 * a.f) { o += '\n\n' + b.t; continue; }
    // judul di tengah: mulai jauh dari tepi kiri
    if (!penuh || BUTIR.test(b.t) || /\t/.test(a.t + b.t) || b.x0 - a.x0 > b.f * 1.6 || (a.x0 - kiri > a.f * 3 && b.x0 - kiri > a.f * 3)) { o += '\n' + b.t; continue; }
    const m = /([\p{L}]+)-$/u.exec(o), n = /^[\p{Ll}]+/u.exec(b.t);
    if (m && n) o = (n[0].startsWith(m[1].toLowerCase()) ? o : o.slice(0, -1)) + b.t; // "masing-masing" tetap, "ke-giatan" disatukan
    else o += ' ' + b.t;
  }
  return o;
}
