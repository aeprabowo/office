// AI lewat akun Puter milik pengguna. Halaman ini bicara langsung ke api.puter.com, tanpa lewat server ekoffice
// dan tanpa memuat skrip Puter. Akun Puter hanya dipakai untuk AI dan boleh tidak diisi.
import { h, dialog } from './core.js';

const API = 'https://api.puter.com', GUI = 'https://puter.com';
const batal = () => Object.assign(new Error('Dibatalkan'), { cancelled: true });
const LAYANAN = { chat: ['puter-chat-completion', 'ai-chat', 'complete'], gambar: ['puter-image-generation', 'ai-image', 'generate'], video: ['puter-video-generation', 'ai-video', 'generate'], suara: ['puter-tts', 'ai-tts', 'synthesize'], dengar: ['puter-speech2txt', 'ai-speech2txt', 'transcribe'] };

/** jalur: kosong untuk percakapan, atau nama layanan. Hasilnya berbentuk sama dengan send() di ai.js. */
export async function kirim(e, body, signal, jalur) {
  const chat = !jalur, [iface, driver, method] = LAYANAN[jalur || 'chat'];
  try {
    const r = await fetch(API + '/drivers/call', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + e.k }, signal, credentials: 'omit',
      body: JSON.stringify({ interface: iface, driver, method, args: chat ? { ...rapi(body), normalize: true, stream: false } : body }) });
    const tipe = r.headers.get('Content-Type') || '';
    if (r.ok && !/json|text/.test(tipe)) return { http: 200, blob: await r.blob() };
    const raw = await r.text(); let j = null; try { j = JSON.parse(raw); } catch { /* bukan JSON */ }
    if (r.ok && j?.success !== false) {
      const x = j && 'result' in j ? j.result : j ?? raw;
      return chat ? { http: 200, data: { choices: [{ message: x?.message || { content: String(x ?? '') }, finish_reason: x?.finish_reason }] } } : { http: 200, data: x };
    }
    const g = j?.error, kode = j?.code || g?.code, m = String(g?.message || j?.message || (typeof g === 'string' ? g : '') || raw.slice(0, 300));
    const http = r.status >= 400 ? r.status : { insufficient_funds: 402, token_auth_failed: 401, unauthorized: 401, too_many_requests: 429 }[kode] || 400;
    return { http, data: { error: { message: http === 402 ? `credit: ${m}` : m, code: kode } } };
  } catch (x) { if (signal?.aborted) throw batal(); return { http: 0, net: 'gagal', detail: x.message }; }
}
// Puter menerima max_tokens saja, dan isian kosong ditolak
const rapi = (b) => { const { max_completion_tokens: m, ...s } = b; return m ? { ...s, max_tokens: m } : s; };

/** Buat video. Puter menyalin hasilnya ke folder ekoffice di akun itu; salinannya diambil lalu dihapus. */
export async function video(e, args, signal) {
  const kepala = { Authorization: 'Bearer ' + e.k, 'Content-Type': 'application/json' }, pos = (p, b) => fetch(API + p, { method: 'POST', headers: kepala, credentials: 'omit', signal, body: JSON.stringify(b) });
  const uid = await pos('/auth/app-uid-from-origin', { origin: location.origin }).then((r) => r.json()).then((j) => j.uid, () => { if (signal?.aborted) throw batal(); });
  const jalan = uid && `~/AppData/${uid}/video/${Date.now()}.mp4`;
  let r = await kirim(e, { ...args, ...(jalan && { puter_output_path: jalan }) }, signal, 'video'), salin = jalan;
  if (r.http === 403 || r.data?.error?.code === 'access_denied') { salin = ''; r = await kirim(e, args, signal, 'video'); } // ditolak sebelum dibuat, jadi belum dihitung
  if (r.http !== 200) throw Object.assign(new Error((await import('./ai.js')).explain(e, r)), { r });
  if (r.blob) return r.blob;
  if (salin) {
    const f = await fetch(`${API}/read?file=${encodeURIComponent(salin)}`, { headers: { Authorization: kepala.Authorization }, credentials: 'omit', cache: 'no-store', signal }).catch(() => { if (signal?.aborted) throw batal(); });
    const b = f?.ok && await f.blob(); if (b?.size) { pos('/delete', { paths: [salin], recursive: false }).catch(() => {}); return b.type.startsWith('video/') ? b : new Blob([b], { type: 'video/mp4' }); }
  }
  const u = typeof r.data === 'string' ? r.data : r.data?.asset_url || r.data?.url || r.data?.href || '';
  if (u.startsWith('data:')) return (await fetch(u)).blob();
  if (/^https:/.test(u)) await dialog({ title: 'Video sudah jadi', body: h('div', null, h('p', null, 'Browser tidak bisa mengambilnya langsung dari Puter. Unduh lewat tautan ini, lalu impor ke Editor video.'), h('p', null, h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, 'Unduh video'))), buttons: [{ label: 'Tutup', primary: true }] });
  throw Object.assign(new Error('Video dari Puter tidak bisa diambil.'), { berhenti: true });
}

/** Nama model. jenis: chat, image, atau video. Daftar ini terbuka tanpa akun. */
export async function daftar(jenis, signal) {
  const r = await fetch(`${API}/puterai/${jenis}/models`, { signal, credentials: 'omit' }).catch(() => { if (signal?.aborted) throw batal(); }), j = r?.ok && await r.json().catch(() => null);
  if (!Array.isArray(j?.models)) throw new Error('🔌 Daftar model Puter tidak bisa diambil. Periksa sambungan internet.');
  return [...new Set(j.models.map((m) => (typeof m === 'string' ? m : m?.id)).filter(Boolean))];
}

/** Masuk ke Puter di jendela puter.com. Kata sandi hanya diketik di sana; ekoffice hanya menerima token khusus ekoffice. */
export function masuk() {
  if (window.EkoHP) return Promise.reject(new Error('Di aplikasi Android, jendela masuk Puter belum bisa dipakai. Ketuk "Buat token" untuk membuka puter.com, lalu tempel tokennya di sini.'));
  const id = crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now(), w = 600, t = 640;
  const jendela = open(`${GUI}/action/sign-in?embedded_in_popup=true&msg_id=${id}`, 'puter-masuk', `width=${w},height=${t},left=${Math.max(0, (screen.width - w) / 2)},top=${Math.max(0, (screen.height - t) / 2)}`);
  if (!jendela) return Promise.reject(new Error('Jendela Puter diblokir browser. Izinkan pop-up untuk halaman ini, lalu coba lagi.'));
  return new Promise((ok, no) => {
    const selesai = (f, x) => { clearInterval(cek); removeEventListener('message', dengar); f(x); };
    const dengar = (ev) => {
      if (ev.origin !== GUI || ev.source !== jendela || ev.data?.msg !== 'puter.token' || ev.data.msg_id !== id) return;
      if (ev.data.success && ev.data.token) selesai(ok, ev.data.token); else selesai(no, new Error('Puter tidak memberikan izin. Coba lagi.'));
    };
    addEventListener('message', dengar);
    const cek = setInterval(() => { if (jendela.closed) setTimeout(() => selesai(no, new Error('Jendela Puter ditutup sebelum selesai.')), 400); }, 600);
  });
}
/** Penjelasan sebelum jendela Puter dibuka. true bila pengguna setuju. */
export const jelaskan = () => dialog({ title: 'Masuk ke Puter?', body: h('div', null, h('p', null, 'Jendela puter.com akan terbuka. Masuk atau buat akun di sana, lalu izinkan ekoffice memakai AI Puter.'), h('p.mut', null, 'Kata sandi Anda tidak pernah dilihat ekoffice. Tokennya disimpan di browser ini saja, dan file Anda tetap di perangkat ini.')), buttons: [{ label: 'Batal' }, { label: 'Buka Puter', value: true, primary: true }] });
