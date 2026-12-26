// Video, suara, dan teks dari suara lewat AI di Pengaturan. Dipakai Editor video.
// Aturannya sama dengan gambar: yang gratis didahulukan, yang berbayar hanya setelah pengguna mengizinkan.
import { chain, biaya, boleh, minta as mintaIzin, send, nameOf, detail, explain, HABIS, waitFor, sleep, kode64, utamakanGratis, DITOLAK, PROVIDERS } from './ai.js';

const BISA = { video: /^(openrouter|gemini|xai|puter)$/, suara: /^(gemini|puter|openai|openrouter|lokal|server|custom)$/, dengar: /^(groq|cloudflare|gemini|puter|openai|openrouter|lokal|server|custom)$/ };
const TANPA = {
  video: 'Belum ada AI yang bisa membuat video di Pengaturan ekoffice, bagian AI. Yang bisa: OpenRouter, Google Gemini, xAI, dan Puter. Semuanya berbayar.',
  suara: 'Belum ada AI yang bisa membacakan teks di Pengaturan ekoffice, bagian AI. Tambahkan Google Gemini, yang punya paket gratis, atau Puter, OpenAI, atau OpenRouter.',
  dengar: 'Belum ada AI yang bisa mengubah suara menjadi teks di Pengaturan ekoffice, bagian AI. Tambahkan Groq, Cloudflare Workers AI, atau Google Gemini, yang punya paket gratis, atau Puter, OpenAI, atau OpenRouter.',
};
const NAMA = { video: 'membuat video', suara: 'membuat suara', dengar: 'mendengarkan suara' };
const rusak = (m) => Object.assign(new Error(m), { tolak: true });
const punya = (r, e) => { if (r.http !== 200 && r.http !== 201 && r.http !== 202) throw Object.assign(new Error(explain(e, r)), { r }); return r; };
const urai = (u) => { const [, t, d] = /^data:([^;,]*)[^,]*,(.*)$/s.exec(u) || []; return { t, d }; };

/** AI yang bisa mengerjakan jenis itu. Alamat bebas belum tentu bisa, jadi paling akhir. */
export const penyedia = (jenis) => { const bebas = (e) => /^(lokal|server|custom)$/.test(e.p); return chain().filter((e) => BISA[jenis].test(e.p)).sort((a, b) => bebas(a) - bebas(b) || (utamakanGratis() ? (biaya(a, jenis) === 2) - (biaya(b, jenis) === 2) : 0)); };
export const pilihanMedia = (jenis) => penyedia(jenis).map((e) => [e.p, PROVIDERS[e.p].label]);

/** Coba satu per satu sampai ada yang berhasil. kerja(e, m) mengembalikan hasilnya. */
async function coba(jenis, l, kerja, { model = () => undefined, pakai, signal, status, izin = {} }) {
  if (pakai) l = l.filter((e) => e.p === pakai);
  if (!l.length) throw new Error(TANPA[jenis]);
  const notes = [], sudah = [];
  for (const e of l) try {
    const m = await model(e, signal);
    if (!boleh(e, jenis, izin, m)) status?.('Menunggu persetujuan Anda…');
    if (!await mintaIzin(e, { jenis, izin, model: m, signal, alasan: sudah.length ? `${sudah.join(', ')} sudah dicoba tetapi belum bisa.` : `Tidak ada AI gratis di Pengaturan yang bisa ${NAMA[jenis]}.` })) { if (!notes.includes(DITOLAK)) notes.push(DITOLAK); continue; }
    sudah.push(nameOf(e)); status?.(`${nameOf(e)} sedang ${NAMA[jenis]}…`);
    let h;
    try { h = await kerja(e, m); } catch (x) { // penuh sebentar: tunggu sekali
      const t = x.r && detail(x.r), s = x.r && (x.r.http === 503 || x.r.http === 429 && !HABIS.test(t)) ? waitFor(t, 2) : 99;
      if (s > 35) throw x; status?.(`${nameOf(e)} sedang penuh, mencoba lagi dalam ${s} detik…`); await sleep(s, signal); h = await kerja(e, m);
    }
    return { ...h, oleh: nameOf(e), model: m };
  } catch (x) {
    if (x.cancelled || signal?.aborted) throw Object.assign(new Error('Dibatalkan'), { cancelled: true });
    notes.push(x.message); if (x.berhenti) break; // sudah dibayar: jangan membuat lagi di tempat lain
  }
  throw new Error(notes.length > 1 ? `Belum berhasil:\n${notes.map((n) => '• ' + n).join('\n')}` : notes[0]);
}

/* ---------- video ---------- */
const ambilModel = new Map();
async function modelVideo(e, { awal, akhir }, signal) {
  if (e.p === 'gemini') return 'gemini-omni-1.1-flash';
  if (e.p === 'xai') return 'grok-imagine-video-1.5';
  if (e.p === 'puter') return awal ? 'togetherai:wan-ai/wan2.7-i2v' : 'togetherai:wan-ai/wan2.7-t2v';
  let l = ambilModel.get(e.k); if (!l) { const r = await send(e, null, signal, 'videos/models'); l = r.data?.data || r.data?.models; if (!Array.isArray(l)) throw new Error(explain(e, r)); ambilModel.set(e.k, l); }
  const bisa = l.filter((m) => { const f = m.supported_frame_images; return !awal && !akhir || !Array.isArray(f) || (!awal || f.includes('first_frame')) && (!akhir || f.includes('last_frame')); });
  for (const p of [/seedance.*(mini|lite|fast)/i, /veo.*lite/i, /wan/i, /veo.*fast/i, /kling|seedance|hailuo|veo/i, /./]) { const m = bisa.find((x) => p.test(x.id)); if (m) return m.id; }
  throw new Error('OpenRouter tidak punya model video yang cocok.');
}
const dekat = (l, n) => (Array.isArray(l) && l.length ? l.map(Number).filter(Number.isFinite).reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)) : Math.round(n));
/** Tunggu pekerjaan selesai. cek() mengembalikan hasilnya, atau kosong selama belum jadi. */
async function tunggu(cek, signal, status, n) {
  const mulai = Date.now(); let gagal = 0;
  for (let s = 6; Date.now() - mulai < 15 * 6e4; s = Math.min(15, s + 1)) {
    await sleep(s, signal); let h;
    try { h = await cek(); gagal = 0; } catch (x) { if (x.cancelled || x.tolak || !x.r || ![0, 429].includes(x.r.http) && x.r.http < 500 || ++gagal > 5) throw x; } // sambungan putus sebentar tidak membuang video yang sudah dibayar
    if (h) return h; status?.(`${n} sedang membuat video, ${Math.round((Date.now() - mulai) / 1000)} detik…`);
  }
  throw new Error(`⏱️ ${n} belum selesai membuat video setelah 15 menit.`);
}
/** Buat video. awal/akhir: gambar (data URL) sebagai bingkai pertama/terakhir. Hasil: {blob, oleh, model}. */
export async function buatVideo(prompt, { detik = 5, rasio = '16:9', awal, akhir, suara, hindari, pakai, signal, status, izin } = {}) {
  const l = penyedia('video').filter((e) => !akhir || /^(openrouter|puter)$/.test(e.p)), teks = hindari ? `${prompt}\n\nAvoid: ${hindari}` : prompt;
  if (!l.length && penyedia('video').length) throw new Error('Video yang berakhir di gambar tertentu hanya bisa dibuat lewat OpenRouter atau Puter.');
  return coba('video', l, async (e, m) => {
    let bayar = false; const berkas = (r) => { if (!r.blob?.size) throw Object.assign(new Error(r.http === 200 ? `Video dari ${nameOf(e)} tidak bisa diunduh.` : explain(e, r)), { r }); return r.blob; };
    try {
      if (e.p === 'puter') return { blob: await (await import('./ai-puter.js')).video(e, { prompt: teks, model: m, seconds: Math.min(15, Math.max(2, Math.round(detik))), ...(awal ? { input_reference: awal, size: '720p', ...(akhir && { last_frame: akhir }) } : { size: { '16:9': '1280x720', '9:16': '720x1280', '1:1': '720x720', '4:3': '960x720', '3:4': '720x960' }[rasio] || '1280x720' }), ...(typeof suara === 'boolean' && { generate_audio: suara }) }, signal) };
      if (e.p === 'openrouter') {
        const x = ambilModel.get(e.k)?.find((y) => y.id === m) || {}, res = x.supported_resolutions, bingkai = [[awal, 'first_frame'], [akhir, 'last_frame']].filter((y) => y[0]).map(([url, frame_type]) => ({ type: 'image_url', image_url: { url }, frame_type }));
        const r = punya(await send(e, { model: m, prompt: teks, duration: dekat(x.supported_durations, detik), ...((!Array.isArray(res) || res.includes('720p')) && { resolution: '720p' }), ...((!Array.isArray(x.supported_aspect_ratios) || x.supported_aspect_ratios.includes(rasio)) && { aspect_ratio: rasio }), ...(bingkai.length && { frame_images: bingkai }), ...(typeof suara === 'boolean' && { generate_audio: suara }) }, signal, 'videos'), e), id = r.data?.id;
        if (!id) throw new Error(explain(e, r)); bayar = true;
        await tunggu(async () => { const s = punya(await send(e, null, signal, 'videos/' + id), e).data; if (/fail|cancel|expire/.test(s?.status)) { bayar = false; throw rusak(`${nameOf(e)} gagal membuat video itu. ${String(s.error?.message || s.error || '').slice(0, 200)}`); } return s?.status === 'completed'; }, signal, status, nameOf(e));
        return { blob: berkas(await send(e, null, signal, `videos/${id}/content?index=0`, { biner: true })) };
      }
      if (e.p === 'xai') {
        const r = punya(await send(e, { model: m, prompt: teks, duration: Math.min(15, Math.max(1, Math.round(detik))), resolution: '720p', ...(awal ? { image: { url: awal } } : { aspect_ratio: rasio }) }, signal, 'videos/generations'), e), id = r.data?.request_id || r.data?.id;
        if (!id) throw new Error(explain(e, r)); bayar = true;
        const url = await tunggu(async () => { const s = punya(await send(e, null, signal, 'videos/' + id), e).data; if (/fail|expire|error/.test(s?.status)) { bayar = false; throw rusak(`${nameOf(e)} gagal membuat video itu. Coba ubah keterangannya.`); } return s?.video?.url; }, signal, status, nameOf(e));
        return { blob: berkas(await send(e, null, signal, url, { biner: true })) };
      }
      const g = awal && urai(awal), r = punya(await send(e, { model: m, input: g ? [{ type: 'image', data: g.d, mime_type: g.t }, { type: 'text', text: teks }] : teks, response_format: { type: 'video', aspect_ratio: { '9:16': '9:16', '3:4': '9:16' }[rasio] || '16:9', resolution: '720p', delivery: 'uri' } }, signal, 'interactions'), e);
      let v; const cari = (o) => { if (!v && o && typeof o === 'object') { if (o.type === 'video' && (o.data || o.uri)) v = o; else Object.values(o).forEach(cari); } }; cari(r.data);
      if (!v) throw rusak(`🚫 ${nameOf(e)} tidak mengirim video. Coba ubah keterangannya.`);
      if (v.data) return { blob: await (await fetch(`data:${v.mime_type || 'video/mp4'};base64,${v.data}`)).blob() };
      bayar = true; const id = /files\/([\w-]+)/.exec(v.uri)?.[1]; if (!id) throw new Error(`Alamat video dari ${nameOf(e)} tidak dikenal.`);
      await tunggu(async () => { const s = punya(await send(e, null, signal, 'files/' + id), e).data, k = (s?.file || s)?.state; if (k === 'FAILED') throw rusak(`${nameOf(e)} gagal menyiapkan video itu.`); return k === 'ACTIVE'; }, signal, status, nameOf(e));
      return { blob: berkas(await send(e, null, signal, `files/${id}:download?alt=media`, { biner: true })) };
    } catch (x) { if (bayar) x.berhenti = true; throw x; }
  }, { model: (e, s) => modelVideo(e, { awal, akhir }, s), pakai, signal, status, izin });
}

/* ---------- suara ---------- */
/** Suara mentah 16 bit menjadi file WAV. */
function wav(pcm, laju) {
  const h = new DataView(new ArrayBuffer(44)), t = (o, s) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  t(0, 'RIFF'); h.setUint32(4, 36 + pcm.length, true); t(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, laju, true); h.setUint32(28, laju * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); t(36, 'data'); h.setUint32(40, pcm.length, true);
  return new Blob([h, pcm], { type: 'audio/wav' });
}
/** Suara pilihan. Nama yang sama dipakai semua penyedia; masing-masing memakai suaranya yang paling mirip. */
const SUARA = { sari: ['Kore', 'nova'], dewi: ['Aoede', 'coral'], putri: ['Leda', 'shimmer'], intan: ['Zephyr', 'sage'], budi: ['Charon', 'onyx'], bagas: ['Puck', 'echo'], arif: ['Orus', 'ash'], dimas: ['Fenrir', 'fable'] };
const gemini = (e) => e.p === 'gemini';
export function bacakan(teks, { suara = 'sari', pakai, signal, status, izin } = {}) {
  const [g, o] = SUARA[suara] || SUARA.sari;
  return coba('suara', penyedia('suara'), async (e, m) => {
    if (gemini(e)) {
      const r = punya(await send(e, { contents: [{ parts: [{ text: teks }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: g } } } } }, signal, `models/${m}:generateContent`), e);
      const d = r.data?.candidates?.[0]?.content?.parts?.map((p) => p.inlineData || p.inline_data).find((x) => x?.data); if (!d) throw new Error(`${nameOf(e)} tidak mengirim suara. Coba lagi.`);
      const b = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)), t = d.mimeType || d.mime_type || '';
      return { blob: /L16|pcm/i.test(t) || !t ? wav(b, +(/rate=(\d+)/.exec(t)?.[1] || 24000)) : new Blob([b], { type: t }) };
    }
    const r = e.p === 'puter' ? await send(e, { text: teks.slice(0, 3000), provider: 'openai', voice: o }, signal, 'suara') : await send(e, { model: m, input: teks, voice: /gemini/i.test(m) ? g : o, response_format: 'mp3' }, signal, 'audio/speech', { biner: true });
    if (r.blob?.size) return { blob: /^audio\//.test(r.blob.type) ? r.blob : new Blob([r.blob], { type: 'audio/mpeg' }) };
    const u = typeof r.data === 'string' ? r.data : r.data?.url; if (u?.startsWith('data:')) return { blob: await (await fetch(u)).blob() };
    punya(r, e); throw new Error(`${nameOf(e)} tidak mengirim suara. Coba lagi.`);
  }, { model: modelSuara, pakai, signal, status, izin });
}
async function modelSuara(e, signal) {
  if (gemini(e)) return 'gemini-3.8-flash-tts';
  if (e.p === 'puter') return undefined;
  if (e.p !== 'openrouter') return e.p === 'openai' ? 'gpt-4o-mini-tts' : 'tts-1';
  const r = await send(e, null, signal, 'models?output_modalities=speech'), l = (r.data?.data || []).map((m) => m.id); if (!l.length) throw new Error(explain(e, r));
  return l.find((m) => /:free$/.test(m)) || l.find((m) => /gpt.*mini-tts/.test(m)) || l.find((m) => /gemini.*flash.*tts/.test(m)) || l[0];
}

/* ---------- teks dari suara ---------- */
const detikan = (x) => parseFloat(x) || 0;
/** Teks dan waktu tiap kata dari satu file WAV. Hasil: {text, words: [{text, start, end}], segments}. bahasa: kode dua huruf, atau kosong. */
export function dengar(file, { bahasa, pakai, signal, status, izin } = {}) {
  let b64; const isi = async () => (b64 ||= (await kode64(file)).split(',')[1]);
  const rapi = (d) => ({ text: d.text || '', words: (d.words || (d.segments || []).flatMap((s) => s.words || [])).map((w) => ({ text: String(w.word ?? w.text ?? '').trim(), start: detikan(w.start), end: detikan(w.end) })).filter((w) => w.text), segments: d.segments || [] });
  return coba('dengar', penyedia('dengar'), async (e, m) => {
    if (gemini(e)) {
      const r = punya(await send(e, { contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: await isi() } }] }], generationConfig: { audioTranscriptionConfig: { wordTimestamp: true } } }, signal, `models/${m}:generateContent`), e), p = r.data?.candidates?.[0]?.content?.parts || [];
      const words = p.flatMap((x) => x.audioTranscription?.words || []).map((w) => ({ word: w.word, start: w.startOffset, end: w.endOffset })), text = p.map((x) => x.text || x.audioTranscription?.text || '').join('') || words.map((w) => w.word).join(' ');
      return rapi({ text, words });
    }
    if (e.p === 'cloudflare') { const d = punya(await send(e, { audio: await isi(), ...(bahasa && { language: bahasa }) }, signal, 'run/' + m), e).data; return rapi(d.result || d); }
    if (e.p === 'puter') { const d = punya(await send(e, { file: await kode64(file), provider: 'gemini', timestamp_granularities: ['word'], ...(bahasa && { language: bahasa }) }, signal, 'dengar'), e).data; return rapi(typeof d === 'string' ? { text: d } : d || {}); }
    if (e.p === 'openrouter') return rapi(punya(await send(e, { model: m, input_audio: { data: await isi(), format: 'wav' }, response_format: 'verbose_json', timestamp_granularities: ['word'], ...(bahasa && { language: bahasa }) }, signal, 'audio/transcriptions'), e).data);
    return rapi(punya(await send(e, null, signal, 'audio/transcriptions', { form: { file, model: m, response_format: 'verbose_json', 'timestamp_granularities[]': 'word', ...(bahasa && { language: bahasa }) } }), e).data);
  }, { model: async (e) => ({ gemini: 'gemini-3.5-transcribe', groq: 'whisper-large-v3-turbo', cloudflare: '@cf/openai/whisper-large-v3-turbo', puter: undefined, openai: 'whisper-1', openrouter: 'openai/whisper-large-v3-turbo' }[e.p] ?? (e.p === 'puter' ? undefined : 'whisper-1')), pakai, signal, status, izin });
}
export const NAMA_SUARA = Object.keys(SUARA);
