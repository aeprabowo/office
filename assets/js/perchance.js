// Generator gambar milik ekoffice di Perchance. Halamannya dibuka di jendela samping, karena AI-nya tidak jalan di dalam situs lain.
// Gambar dikirim balik lewat pesan antarjendela. Bila sambungan itu tidak ada (misalnya di aplikasi HP), pengguna menyalin atau mengunduhnya.
import { toast, isPhone } from './core.js';

export const GENERATOR = 'https://perchance.org/klwdgd9j6f';
const ASAL = /^https:\/\/([a-z0-9-]+\.)*perchance\.org$/, MAKS = 4e7;
let jendela = null, alamat = '', penerima = null, dengar = false;
/** Gambar yang datang saat jendela Pilih gambar sudah tertutup; ditawarkan lagi saat dibuka berikutnya. */
export const titipan = [];

const BENTUK = [[/\bkop\b|kepala surat|letterhead/i, 'kop'], [/sertifikat|piagam|bingkai|certificate/i, 'bingkai'], [/spanduk|banner/i, 'spanduk'], [/\b(ikon|icon|logo)\b/i, 'persegi']];
const RASIO = { persegi: 1, mendatar: 1.5, slide: 16 / 9, slide43: 4 / 3, potret: 2 / 3, cerita: 9 / 16, b5: 0.704, spanduk: 3 };
/** Bentuk awal di generator: dari kata pengguna, lalu dari ukuran yang diminta, lalu dari editornya. Pengguna masih bisa mengubahnya di sana. */
export function bentukUntuk({ app, teks = '', bentuk, rasio } = {}) {
  if (/\b(sampul|cover|kover)\b|kulit buku/i.test(teks) && app !== 'presentation' && app !== 'video') return /\ba4\b/i.test(teks) ? 'a4' : /\ba5\b/i.test(teks) ? 'a5' : 'b5';
  const k = BENTUK.find(([r]) => r.test(teks)); if (k) return k[1];
  if (/\b(latar|background)\b/i.test(teks) && (app === 'presentation' || app === 'video')) return 'latar';
  const [l, t] = typeof rasio === 'string' ? rasio.split(':').map(Number) : [rasio?.w, rasio?.h], r = l / (t || 1); if (r > 0) return Object.keys(RASIO).sort((a, b) => Math.abs(Math.log(RASIO[a] / r)) - Math.abs(Math.log(RASIO[b] / r)))[0];
  if (bentuk === 'tall') return 'potret';
  if (bentuk === 'square' && app !== 'presentation') return 'persegi';
  return { documents: 'ilustrasi', presentation: 'slide', spreadsheet: 'ilustrasi', video: 'slide' }[app] || 'mendatar';
}
const GAYA = [[/songket|melayu/i, 'melayu'], [/\bbatik\b/i, 'batik'], [/\b(ikon|icon|logo)\b/i, 'ikon'], [/kartun|cartoon/i, 'kartun'], [/ilustrasi|illustration/i, 'datar']];
export const alamatUntuk = (o) => { const teks = (o.teks || '').trim().slice(0, 1200), g = GAYA.find(([r]) => r.test(teks)); return `${GENERATOR}?${new URLSearchParams({ ...(teks && { perintah: teks }), ...(g && { gaya: g[1] }), bentuk: bentukUntuk(o) })}`; };

function terima(e) {
  // yang mengirim adalah bingkai di dalam jendela generator, jadi asal dan jendela puncaknya diperiksa
  if (!jendela || !ASAL.test(e.origin) || e.source?.top !== jendela) return; const d = e.data;
  if (d?.jenis === 'ekoffice-gambar-siap') return e.source.postMessage({ jenis: 'ekoffice-halo' }, e.origin);
  if (d?.jenis !== 'ekoffice-gambar') return;
  const m = typeof d.dataUrl === 'string' && d.dataUrl.length < MAKS && /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(d.dataUrl); if (!m) return;
  let blob; try { blob = new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] }); } catch { return; }
  if (penerima) penerima(blob); else { titipan.unshift({ blob }); titipan.splice(4); toast('Gambar dari Perchance disimpan sementara. Buka lagi Pilih gambar untuk memakainya.'); }
  e.source.postMessage({ jenis: 'ekoffice-gambar-diterima', id: d.id }, e.origin);
}
/** Selama jendela Pilih gambar terbuka, gambar langsung diserahkan ke sana. Hasilnya fungsi untuk berhenti. */
export const terimaKe = (f) => { penerima = f; return () => { if (penerima === f) penerima = null; }; };

export function bukaGenerator(o) {
  const u = alamatUntuk(o); if (window.EkoHP) { window.open(u, '_blank', 'noopener'); return true; }
  if (!dengar) { dengar = true; addEventListener('message', terima); }
  // perintah yang sama: jendela tadi ditampilkan lagi, supaya gambar yang sudah jadi di sana tidak hilang
  if (jendela && !jendela.closed && u === alamat) { jendela.focus(); return true; }
  const w = Math.min(760, Math.round(screen.availWidth * 0.5));
  jendela = window.open(u, 'eko-perchance', isPhone() ? '' : `popup,width=${w},height=${screen.availHeight},left=${(screen.availLeft || 0) + screen.availWidth - w},top=0`); alamat = u;
  return !!jendela;
}
