// Membuat gambar dari kalimat. AI penulis (misalnya Expert) biasanya tidak bisa menggambar, jadi ekoffice
// memakai AI lain yang sudah diisi pengguna di Pengaturan dan memang bisa, lalu menyebut siapa yang mengerjakan.
import { config, chain, send, detail, explain, nameOf, PROVIDERS, sleep, waitFor, biaya, boleh, minta as mintaIzin, utamakanGratis, DITOLAK, HABIS } from './ai.js';

/** Urutan pilihan model tiap penyedia, dari yang termurah. Daftar model diambil dari penyedianya. */
const MODEL = {
  gemini: [/nano-banana-3$/, /flash-lite-image$/, /nano-banana(?!.*pro)/, /flash-image$/, /flash-image/, /image/],
  openai: [/^gpt-image-[\d.]+-flare$/, /^gpt-image-.*mini$/, /^gpt-image/],
  openrouter: [/:free$/, /nano-banana-3|flash-lite-image/, /flash-image/, /flux/, /./],
  xai: [/^grok-imagine-image-[\d.]+$/, /^grok-imagine-image$/, /^grok-imagine-image/],
  bebas: [/flux|sdxl|stable-?diffusion|dall-?e|gpt-image|image/i],
};
const CADANGAN = { gemini: 'gemini-3.1-flash-lite-image', openai: 'gpt-image-2.6-flare', xai: 'grok-imagine-image-2.0' };
const BENTUK = { square: ['1:1', '1024x1024'], wide: ['16:9', '1536x1024'], tall: ['9:16', '1024x1536'] };
export const bisaGambar = (p) => ['gemini', 'openai', 'openrouter', 'xai', 'cloudflare', 'lokal', 'server', 'custom'].includes(p);
/** AI di Pengaturan yang bisa menggambar, sesuai pilihan pengguna. AI beralamat bebas belum tentu bisa, jadi dicoba paling akhir. */
export function pelukis() {
  const c = config(); if (c.gambar === '-') return [];
  const l = chain().filter((e) => bisaGambar(e.p)), bebas = (e) => !MODEL[e.p];
  return (c.gambar ? l.filter((e) => e.p === c.gambar) : l).sort((a, b) => bebas(a) - bebas(b));
}
export const TANPA = 'Belum ada AI yang bisa menggambar di Pengaturan ekoffice, bagian AI. Tambahkan Cloudflare Workers AI, yang punya jatah gambar gratis setiap hari, atau Google Gemini, OpenAI, OpenRouter, atau xAI yang berbayar.';

const ids = new Map(), versi = (s) => (s.match(/\d+(\.\d+)?/g) || ['0']).map(Number);
const baru = (a, b) => { const x = versi(a), y = versi(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return a.length - b.length; };
const FLUX = '@cf/black-forest-labs/flux-1-schnell';
async function model(e, signal) {
  if (e.p === 'cloudflare') return FLUX;
  const k = e.p + e.url + e.k; if (ids.has(k)) return ids.get(k);
  const r = await send(e, null, signal, e.p === 'openrouter' ? 'images/models' : ''), rows = r.data?.data || r.data?.models;
  if (r.http !== 200 || !Array.isArray(rows)) { if (CADANGAN[e.p] && ![0, 401, 403].includes(r.http)) return CADANGAN[e.p]; throw new Error(explain(e, r)); }
  const l = rows.map((m) => String(m?.id || m?.name || '').replace(/^models\//, '')).filter((m) => m && !/video|veo|embed|edit$/i.test(m)).sort(baru);
  for (const p of MODEL[e.p] || MODEL.bebas) { const m = l.find((x) => p.test(x)); if (m) { ids.set(k, m); return m; } }
  if (CADANGAN[e.p]) return CADANGAN[e.p]; throw new Error(`${nameOf(e)} tidak punya model gambar.`);
}
async function minta(e, prompt, bentuk, signal) {
  const [rasio, ukuran] = BENTUK[bentuk] || BENTUK.square, m = await model(e, signal);
  if (e.p === 'cloudflare') { // hanya bisa persegi, paling panjang 2.048 huruf
    const r = await send(e, { prompt: prompt.slice(0, 2048), steps: 6 }, signal, 'run/' + FLUX), t = r.data?.result?.image || r.data?.image;
    return { r, m, url: t && `data:${/^iVBOR/.test(t) ? 'image/png' : 'image/jpeg'};base64,${t}`, tolak: r.http === 200 && !t };
  }
  if (e.p === 'gemini') {
    const isi = (a) => ({ contents: [{ parts: [{ text: `${prompt}\n\nMake one picture, aspect ratio ${rasio}.` }] }], generationConfig: { responseModalities: ['IMAGE'], ...a } }), jalur = `models/${m}:generateContent`;
    let r = await send(e, isi({ imageConfig: { aspectRatio: rasio } }), signal, jalur);
    // nama kolom rasio berbeda antar versi API; tanpa kolom itu pun rasionya sudah disebut di kalimat
    if (r.http === 400 && /unknown name|invalid json payload|image_?config|aspect/i.test(detail(r))) r = await send(e, isi({}), signal, jalur);
    const c = r.data?.candidates?.[0], g = c?.content?.parts?.map((x) => x.inlineData || x.inline_data).find((x) => x?.data);
    return { r, m, url: g && `data:${g.mimeType || g.mime_type || 'image/png'};base64,${g.data}`, tolak: r.http === 200 && !g };
  }
  const b = { model: m, prompt, n: 1, ...(e.p === 'openai' ? { size: ukuran, quality: 'medium', output_format: 'jpeg' } : e.p === 'openrouter' ? { aspect_ratio: rasio } : { response_format: 'b64_json', ...(e.p === 'xai' ? { aspect_ratio: rasio } : { size: ukuran }) }) };
  const r = await send(e, b, signal, e.p === 'openrouter' ? 'images' : 'images/generations'), g = r.data?.data?.[0], t = g?.b64_json;
  return { r, m, url: t && `data:${g.media_type || g.mime_type || (/^\/9j/.test(t) ? 'image/jpeg' : /^UklG/.test(t) ? 'image/webp' : 'image/png')};base64,${t}`, tolak: r.http === 200 && !t };
}
function sebab(e, { r, tolak }) {
  const m = detail(r);
  if (tolak || r.http === 400 && /safety|policy|moderat|blocked|prohibited/i.test(m)) return `🚫 ${nameOf(e)} menolak membuat gambar itu. Coba ubah keterangannya.`;
  if (e.p === 'gemini' && r.http === 429 && /free.?tier|limit: 0|quota|billing/i.test(m)) return '💳 Membuat gambar tidak termasuk paket gratis Google Gemini. Aktifkan penagihan untuk key itu di Google AI Studio, atau pakai AI lain.';
  return explain(e, r);
}
/** Gambar yang terlalu berat dikecilkan supaya file pengguna tetap ringan. */
export async function ringan(url) {
  const blob = url instanceof Blob ? url : await (await fetch(url)).blob(); if (blob.size < 9e5 && /png|jpeg/.test(blob.type)) return blob;
  const g = await createImageBitmap(blob), k = Math.min(1, 1600 / Math.max(g.width, g.height)), c = document.createElement('canvas'); c.width = Math.round(g.width * k); c.height = Math.round(g.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, 0, 0, c.width, c.height); g.close();
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
}
/** Buat satu gambar. Hasil: {blob, oleh, model}. bentuk: square, wide, atau tall. */
export async function buatGambar(prompt, { bentuk = 'square', signal, status, izin = {} } = {}) {
  let l = pelukis(); const notes = [], coba = [];
  if (!l.length) throw new Error(config().gambar === '-' ? 'Membuat gambar dimatikan di Pengaturan ekoffice, bagian AI.' : TANPA);
  if (l.length > 1 && utamakanGratis()) { // OpenRouter bisa gratis atau berbayar, tergantung model yang tersedia hari itu
    const b = await Promise.all(l.map(async (e) => biaya(e, 'gambar', e.p === 'openrouter' ? await model(e, signal).catch(() => '') : undefined)));
    l = l.map((e, i) => [e, b[i]]).sort((x, y) => (x[1] === 2) - (y[1] === 2)).map((x) => x[0]);
  }
  for (const e of l) try {
    const m = await model(e, signal), harga = biaya(e, 'gambar', m);
    if (!boleh(e, 'gambar', izin, m)) status?.('Menunggu persetujuan Anda…');
    if (!await mintaIzin(e, { jenis: 'gambar', izin, model: m, signal, alasan: coba.length ? `${coba.join(', ')} sudah dicoba tetapi belum bisa.` : 'Tidak ada AI gratis di Pengaturan yang bisa menggambar.' })) { if (!notes.includes(DITOLAK)) notes.push(DITOLAK); continue; }
    coba.push(nameOf(e));
    status?.(`${nameOf(e)} sedang menggambar…`);
    let h = await minta(e, prompt, bentuk, signal);
    if (!h.url && (h.r.http === 503 || h.r.http === 429 && !HABIS.test(detail(h.r)))) { const s = waitFor(detail(h.r), 2); if (s <= 30) { await sleep(s, signal); h = await minta(e, prompt, bentuk, signal); } }
    if (!h.url) throw new Error(sebab(e, h));
    return { blob: await ringan(h.url), oleh: nameOf(e), model: h.m, bayar: harga === 2 };
  } catch (x) { if (x.cancelled) throw x; notes.push(x.message); }
  throw new Error(notes.length > 1 ? `Gambar belum jadi:\n${notes.map((n) => '• ' + n).join('\n')}` : notes[0]);
}
export const pilihanGambar = () => chain().filter((e) => bisaGambar(e.p)).map((e) => [e.p, PROVIDERS[e.p].label]);
