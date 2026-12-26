// Membuat gambar dari kalimat. AI penulis (misalnya Expert) biasanya tidak bisa menggambar, jadi ekoffice
// memakai AI lain yang sudah diisi pengguna di Pengaturan dan memang bisa, lalu menyebut siapa yang mengerjakan.
// Dengan `acuan` (gambar yang dikirim), AI mengubah gambar itu sesuai kalimatnya. Dipakai Editor foto dan Editor video.
import { config, chain, lengkap, send, kode64, detail, explain, nameOf, PROVIDERS, sleep, waitFor, biaya, boleh, minta as mintaIzin, utamakanGratis, DITOLAK, HABIS } from './ai.js';

/** Urutan pilihan model tiap penyedia, dari yang termurah. Daftar model diambil dari penyedianya. */
const MODEL = {
  gemini: [/nano-banana-3$/, /flash-lite-image$/, /nano-banana(?!.*pro)/, /flash-image$/, /flash-image/, /image/],
  openai: [/^gpt-image-[\d.]+-flare$/, /^gpt-image-.*mini$/, /^gpt-image/],
  openrouter: [/:free$/, /nano-banana-3|flash-lite-image/, /flash-image/, /flux/, /./],
  puter: [/gemini-3\.1-flash-lite-image$/, /flash-lite-image$/, /gemini.*flash-image$/, /gpt-image/],
  xai: [/^grok-imagine-image-[\d.]+$/, /^grok-imagine-image$/, /^grok-imagine-image/],
  bebas: [/flux|sdxl|stable-?diffusion|dall-?e|gpt-image|image/i],
};
const CADANGAN = { gemini: 'gemini-3.1-flash-lite-image', openai: 'gpt-image-2.6-flare', xai: 'grok-imagine-image-2.0', puter: 'gemini-3.1-flash-lite-image' };
/** Rasio yang dikenal hampir semua AI, untuk ukuran bebas dari Editor foto. */
const RASIO = [[1, 1], [4, 3], [3, 4], [3, 2], [2, 3], [16, 9], [9, 16], [21, 9]];
const terdekat = (w, h, l = RASIO) => l.reduce((a, b) => (Math.abs(Math.log(b[0] / b[1] / (w / h))) < Math.abs(Math.log(a[0] / a[1] / (w / h))) ? b : a));
/** Ukuran sekitar satu megapiksel, kelipatan 16. */
const satuMP = ({ w, h }) => { const k = Math.sqrt(1048576 / (w * h)); return [w, h].map((x) => Math.max(256, Math.min(1920, Math.round(x * k / 16) * 16))); };
const BENTUK = { square: ['1:1', '1024x1024'], wide: ['16:9', '1536x1024'], tall: ['9:16', '1024x1536'] };
export const bisaGambar = (p) => ['gemini', 'openai', 'openrouter', 'xai', 'cloudflare', 'puter', 'lokal', 'server', 'custom'].includes(p);
/** AI di Pengaturan yang bisa menggambar, sesuai pilihan pengguna. AI beralamat bebas belum tentu bisa, jadi dicoba paling akhir. */
export function pelukis() {
  const c = config(); if (c.gambar === '-') return [];
  const l = chain().filter((e) => bisaGambar(e.p)), bebas = (e) => !MODEL[e.p];
  return (c.gambar ? l.filter((e) => e.p === c.gambar) : l).sort((a, b) => bebas(a) - bebas(b));
}
/** Semua AI yang aktif di Pengaturan dan bisa menggambar, tanpa melihat pilihan otomatis. Dipakai saat pengguna memilih sendiri. */
export const siapGambar = () => config().list.filter((e) => e.on !== false && bisaGambar(e.p)).map(lengkap);
export const TANPA = 'Belum ada AI yang bisa menggambar di Pengaturan ekoffice, bagian AI. Tambahkan Cloudflare Workers AI atau Puter, yang punya jatah gratis, atau Google Gemini, OpenAI, OpenRouter, atau xAI yang berbayar.';

const ids = new Map(), versi = (s) => (s.match(/\d+(\.\d+)?/g) || ['0']).map(Number);
const baru = (a, b) => { const x = versi(a), y = versi(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return a.length - b.length; };
const FLUX = '@cf/black-forest-labs/flux-1-schnell', KLEIN = '@cf/black-forest-labs/flux-2-klein-4b';
async function model(e, signal, ubah, persegi = true) {
  if (e.p === 'cloudflare') return ubah || !persegi ? KLEIN : FLUX;
  if (e.p === 'puter') return CADANGAN.puter;
  const k = e.p + e.url + e.k + (ubah ? '+ubah' : ''); if (ids.has(k)) return ids.get(k);
  const r = await send(e, null, signal, e.p === 'openrouter' ? 'images/models' : ''), rows = r.data?.data || r.data?.models;
  if (r.http !== 200 || !Array.isArray(rows)) { if (CADANGAN[e.p] && ![0, 401, 403].includes(r.http)) return CADANGAN[e.p]; throw new Error(explain(e, r)); }
  const l = rows.filter((m) => !ubah || e.p !== 'openrouter' || !m?.supported_parameters || 'input_references' in m.supported_parameters || m.supported_parameters.includes?.('input_references')).map((m) => String(m?.id || m?.name || '').replace(/^models\//, '')).filter((m) => m && !/video|veo|embed|edit$/i.test(m)).sort(baru);
  for (const p of MODEL[e.p] || MODEL.bebas) { const m = l.find((x) => p.test(x)); if (m) { ids.set(k, m); return m; } }
  if (CADANGAN[e.p]) return CADANGAN[e.p]; throw new Error(`${nameOf(e)} tidak punya model gambar.`);
}
async function minta(e, prompt, { bentuk, rasio: bebas, acuan = [], mutu }, signal) {
  const ubah = acuan.length > 0;
  const [rasio, ukuran] = bebas ? [terdekat(bebas.w, bebas.h).join(':'), { '1,1': '1024x1024', '3,2': '1536x1024', '2,3': '1024x1536' }[terdekat(bebas.w, bebas.h, [[1, 1], [3, 2], [2, 3]])]] : BENTUK[bentuk] || BENTUK.square;
  const m = await model(e, signal, ubah, rasio === '1:1');
  if (e.p === 'puter') {
    const [w, h] = bebas ? [bebas.w, bebas.h] : rasio.split(':').map(Number), r = await send(e, { prompt, model: m, ratio: { w, h }, quality: '1K', ...(ubah && { input_images: acuan }) }, signal, 'gambar');
    const u = typeof r.data === 'string' ? r.data : r.data?.asset_url || r.data?.url || r.data?.href;
    return { r, m, url: r.blob || u, tolak: r.http === 200 && !r.blob && !u };
  }
  if (e.p === 'cloudflare' && m === KLEIN) { // gambar acuan harus di bawah 512 piksel
    const [w, h] = satuMP(bebas || { w: +rasio.split(':')[0], h: +rasio.split(':')[1] }), form = { prompt: prompt.slice(0, 6000), width: w, height: h };
    for (const [i, u] of acuan.slice(0, 4).entries()) form['input_image_' + i] = await kecil(u, 511);
    const r = await send(e, null, signal, 'run/' + KLEIN, { form }), t = r.data?.result?.image || r.data?.image;
    return { r, m, url: t && `data:${jenis64(t)};base64,${t}`, tolak: r.http === 200 && !t };
  }
  if (e.p === 'cloudflare') { // hanya bisa persegi, paling panjang 2.048 huruf
    const r = await send(e, { prompt: prompt.slice(0, 2048), steps: 6 }, signal, 'run/' + FLUX), t = r.data?.result?.image || r.data?.image;
    return { r, m, url: t && `data:${/^iVBOR/.test(t) ? 'image/png' : 'image/jpeg'};base64,${t}`, tolak: r.http === 200 && !t };
  }
  if (e.p === 'gemini') {
    const isi = (a) => ({ contents: [{ parts: [...acuan.map((u) => { const [, t, d] = /^data:(.*?);base64,(.*)$/s.exec(u); return { inlineData: { mimeType: t, data: d } }; }), { text: ubah ? prompt : `${prompt}\n\nMake one picture, aspect ratio ${rasio}.` }] }], generationConfig: { responseModalities: ['IMAGE'], ...a } }), jalur = `models/${m}:generateContent`;
    let r = await send(e, isi({ imageConfig: { aspectRatio: rasio } }), signal, jalur);
    // nama kolom rasio berbeda antar versi API; tanpa kolom itu pun rasionya sudah disebut di kalimat
    if (r.http === 400 && /unknown name|invalid json payload|image_?config|aspect/i.test(detail(r))) r = await send(e, isi({}), signal, jalur);
    const c = r.data?.candidates?.[0], g = c?.content?.parts?.map((x) => x.inlineData || x.inline_data).find((x) => x?.data);
    return { r, m, url: g && `data:${g.mimeType || g.mime_type || 'image/png'};base64,${g.data}`, tolak: r.http === 200 && !g };
  }
  if (ubah && e.p !== 'openrouter') {
    const bentukJson = e.p === 'xai' ? { model: m, prompt, response_format: 'b64_json', ...(acuan.length > 1 ? { images: acuan.map((url) => ({ url, type: 'image_url' })) } : { image: { url: acuan[0], type: 'image_url' } }) }
      : { model: m, prompt, images: acuan.map((image_url) => ({ image_url })), size: ukuran, quality: mutu || 'medium', output_format: 'jpeg' };
    const sendiri = !['xai', 'openai'].includes(e.p), blobs = sendiri && await Promise.all(acuan.map(async (u, i) => new File([await (await fetch(u)).blob()], `gambar${i}.png`, { type: 'image/png' })));
    const r = await send(e, sendiri ? null : bentukJson, signal, 'images/edits', sendiri ? { form: { model: m, prompt, size: ukuran, ...(blobs.length > 1 ? { 'image[]': blobs } : { image: blobs }) } } : {}), g = r.data?.data?.[0], t = g?.b64_json;
    return { r, m, url: t ? `data:${jenis64(t)};base64,${t}` : g?.url?.startsWith('data:') ? g.url : undefined, tolak: r.http === 200 && !t };
  }
  const b = { model: m, prompt, n: 1, ...(e.p === 'openai' ? { size: ukuran, quality: mutu || 'medium', output_format: 'jpeg' } : e.p === 'openrouter' ? { aspect_ratio: rasio, ...(ubah && { input_references: acuan.map((url) => ({ type: 'image_url', image_url: { url } })) }) } : { response_format: 'b64_json', ...(e.p === 'xai' ? { aspect_ratio: rasio } : { size: ukuran }) }) };
  const r = await send(e, b, signal, e.p === 'openrouter' ? 'images' : 'images/generations'), g = r.data?.data?.[0], t = g?.b64_json;
  return { r, m, url: t && `data:${g.media_type || g.mime_type || (/^\/9j/.test(t) ? 'image/jpeg' : /^UklG/.test(t) ? 'image/webp' : 'image/png')};base64,${t}`, tolak: r.http === 200 && !t };
}
const jenis64 = (t) => (/^\/9j/.test(t) ? 'image/jpeg' : /^UklG/.test(t) ? 'image/webp' : 'image/png');
/** Gambar dikecilkan sampai sisi terpanjangnya paling banyak n piksel. */
async function kecil(url, n) {
  const g = await createImageBitmap(await (await fetch(url)).blob()), k = Math.min(1, n / Math.max(g.width, g.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(g.width * k)); c.height = Math.max(1, Math.round(g.height * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(g, 0, 0, c.width, c.height); g.close(); return new Promise((ok) => c.toBlob(ok, 'image/png'));
}
function sebab(e, { r, tolak }) {
  const m = detail(r);
  if (tolak || r.http === 400 && /safety|policy|moderat|blocked|prohibited/i.test(m)) return `🚫 ${nameOf(e)} menolak membuat gambar itu. Coba ubah keterangannya.`;
  if (e.p === 'gemini' && r.http === 429 && /free.?tier|limit: 0|quota|billing/i.test(m)) return '💳 Membuat gambar tidak termasuk paket gratis Google Gemini. Aktifkan penagihan untuk key itu di Google AI Studio, atau pakai AI lain.';
  return explain(e, r);
}
const fetchGambar = async (u) => (u instanceof Blob ? u : (await fetch(u)).blob());
/** Gambar yang terlalu berat dikecilkan supaya file pengguna tetap ringan. */
export async function ringan(url) {
  const blob = url instanceof Blob ? url : await (await fetch(url)).blob(); if (blob.size < 9e5 && /png|jpeg/.test(blob.type)) return blob;
  const g = await createImageBitmap(blob), k = Math.min(1, 1600 / Math.max(g.width, g.height)), c = document.createElement('canvas'); c.width = Math.round(g.width * k); c.height = Math.round(g.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, 0, 0, c.width, c.height); g.close();
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
}
/** Buat satu gambar. Hasil: {blob, oleh, model}. bentuk: square, wide, atau tall; atau rasio {w, h}.
 * acuan: gambar (data URL) yang diubah. pakai: penyedia pilihan pengguna. asli: jangan dikecilkan. */
export async function buatGambar(prompt, { bentuk = 'square', rasio, acuan = [], mutu, pakai, asli, signal, status, izin = {} } = {}) {
  let l = pelukis(); if (pakai && config().gambar !== '-') l = siapGambar().filter((e) => e.p === pakai); if (typeof rasio === 'string') { const [w, h] = rasio.split(':').map(Number); rasio = w > 0 && h > 0 ? { w, h } : undefined; } const ubah = acuan.length > 0, minta1 = (e) => minta(e, prompt, { bentuk, rasio, acuan, mutu }, signal); const notes = [], coba = [];
  if (!l.length) throw new Error(config().gambar === '-' ? 'Membuat gambar dimatikan di Pengaturan ekoffice, bagian AI.' : TANPA);
  if (l.length > 1 && utamakanGratis()) { // OpenRouter bisa gratis atau berbayar, tergantung model yang tersedia hari itu
    const b = await Promise.all(l.map(async (e) => biaya(e, 'gambar', e.p === 'openrouter' ? await model(e, signal, ubah).catch(() => '') : undefined)));
    l = l.map((e, i) => [e, b[i]]).sort((x, y) => (x[1] === 2) - (y[1] === 2)).map((x) => x[0]);
  }
  for (const e of l) try {
    const m = await model(e, signal, ubah), harga = biaya(e, 'gambar', m);
    if (!boleh(e, 'gambar', izin, m)) status?.('Menunggu persetujuan Anda…');
    if (!await mintaIzin(e, { jenis: 'gambar', izin, model: m, signal, alasan: coba.length ? `${coba.join(', ')} sudah dicoba tetapi belum bisa.` : pakai ? '' : 'Tidak ada AI gratis di Pengaturan yang bisa menggambar.' })) { if (!notes.includes(DITOLAK)) notes.push(DITOLAK); continue; }
    coba.push(nameOf(e));
    status?.(`${nameOf(e)} sedang ${ubah ? 'mengubah gambar' : 'menggambar'}…`);
    let h = await minta1(e);
    if (!h.url && (h.r.http === 503 || h.r.http === 429 && !HABIS.test(detail(h.r)))) { const s = waitFor(detail(h.r), 2); if (s <= 30) { await sleep(s, signal); h = await minta1(e); } }
    if (!h.url) throw new Error(sebab(e, h));
    return { blob: asli ? await (await fetchGambar(h.url)) : await ringan(h.url), oleh: nameOf(e), model: h.m, bayar: harga === 2 };
  } catch (x) { if (x.cancelled) throw x; notes.push(x.message); }
  throw new Error(notes.length > 1 ? `Gambar belum jadi:\n${notes.map((n) => '• ' + n).join('\n')}` : notes[0]);
}
export const pilihanGambar = () => chain().filter((e) => bisaGambar(e.p)).map((e) => [e.p, PROVIDERS[e.p].label]);
