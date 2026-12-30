// Jembatan ke aplikasi Android ekoffice. Hanya dipakai bila halaman berjalan di dalam aplikasi itu (window.EkoHP ada).
import { layers, toast, guard, state, promptBox, setPrefs } from './core.js';
import { active } from './wm.js';

const A = window.EkoHP, PART = 384 * 1024; // kelipatan 3, supaya potongan base64 bisa disambung
const b64 = async (b) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
let seq = 0; const wait = new Map();
/** Dipanggil aplikasi Android bila sebuah pekerjaan selesai: id, berhasil, isi (JSON atau pesan). */
window.__eko = (id, ok, text) => { const w = wait.get(id); if (!w) return; wait.delete(id); if (ok) w[0](text); else w[1](new Error(text || 'Gagal')); };
const call = (f) => new Promise((ok, no) => { const id = ++seq; wait.set(id, [ok, no]); f(id); });

/** Kirim isi file sepotong-sepotong ke aplikasi. Hasilnya nama titipan. */
async function lodge(blob) {
  const t = A.mulai(); try { for (let o = 0; o < blob.size; o += PART) if (!A.isi(t, await b64(blob.slice(o, o + PART)))) throw new Error('Ruang di HP tidak cukup.'); } catch (e) { A.batal(t); throw e; }
  return t;
}
async function send(blob, end) { const t = await lodge(blob); return call((id) => end(id, t)); }
/** Isi file asli saat ini, atau null bila tidak bisa dibaca. */
export async function current(uri) { const k = A.kunci(uri); if (!k) return null; const r = await fetch('hp-baca/' + k).catch(() => null); return r?.ok ? r.blob() : null; }
export const writeBack = (uri, blob) => send(blob, (id, t) => A.timpa(id, t, uri));
/** Pemilih file Android: Google Drive, OneDrive, dan lainnya ikut tampil. File terpilih masuk lewat eko-masuk. */
export const pickDoc = () => A.pilih();
/** Buat file baru di tempat yang dipilih pengguna. Hasilnya { uri, name }, atau null bila dibatalkan. */
export async function createDoc(blob, name) { const r = await send(blob, (id, t) => A.buat(id, t, name)); return r ? JSON.parse(r) : null; }
export async function save(blob, name) { const where = await send(blob, (id, t) => A.unduh(id, t, name, blob.type || '')); toast(`Disimpan di ${where}`, { long: true, action: 'Buka', run: () => A.lihat(where) }); }

/** WebView tidak bisa mengunduh blob dan tidak punya window.print, jadi keduanya diganti. Dipasang juga di dalam bingkai editor. */
export function equip(w) {
  const take = guard(async (a) => { const r = await w.fetch(a.href), b = await r.blob(); await save(b, a.download || 'file'); }), real = w.HTMLAnchorElement.prototype.click;
  w.HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) take(this); else real.call(this); };
  w.document.addEventListener('click', (e) => { const a = e.target.closest?.('a[download]'); if (a) { e.preventDefault(); take(a); } }, true);
  const print = (x) => guard(async () => { const d = x.document.documentElement.cloneNode(true); d.querySelectorAll('script,link').forEach((s) => s.remove());
    const css = [...x.document.styleSheets].map((s) => { try { return [...s.cssRules].map((r) => r.cssText).join('\n'); } catch { return ''; } }).join('\n'), src = [...x.document.images], out = [...d.querySelectorAll('img')];
    for (const [i, m] of out.entries()) if (/^blob:/.test(src[i]?.src || '')) { const b = await (await w.fetch(src[i].src)).blob(); m.src = `data:${b.type};base64,${await b64(b)}`; }
    const cv = [...x.document.querySelectorAll('canvas')]; [...d.querySelectorAll('canvas')].forEach((c, i) => { const m = x.document.createElement('img'); try { m.src = cv[i].toDataURL(); m.style.cssText = cv[i].style.cssText; c.replaceWith(m); } catch { /* kanvas terkunci */ } });
    const st = x.document.createElement('style'); st.textContent = css; d.querySelector('head').append(st);
    await send(new Blob(['<!doctype html>' + d.outerHTML], { type: 'text/html' }), (id, t) => A.cetak(id, t, x.document.title || document.title)); })();
  w.print = () => print(w);
  // bingkai cetak yang dibuat editor
  new w.MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) for (const f of n.localName === 'iframe' ? [n] : n.querySelectorAll?.('iframe') || []) { const put = () => { try { if (f.contentWindow?.document && !f.eko) f.contentWindow.print = () => print(f.contentWindow); } catch { /* asal lain */ } }; put(); f.addEventListener('load', put); } }).observe(w.document, { childList: true, subtree: true });
}
/** AI langsung dari HP, tanpa ai.php. Hasilnya berbentuk sama dengan ai.php. */
export async function ai(e, body, signal, jalur = '', { form, biner } = {}) {
  const unduh = e.p === 'xai' && biner && /^https:\/\/([a-z0-9-]+\.)*(x\.ai|grok\.com)\//.test(jalur); if (unduh) e = { ...e, k: '' };
  const asli = e.p === 'gemini' && !!jalur, dasar = asli ? e.url.replace(/\/openai\/*$/, '') : jalur.startsWith('run/@cf/') ? e.url.replace(/\/v1\/*$/, '') : e.url.replace(/\/+$/, '');
  const head = { 'Content-Type': 'application/json', Accept: 'application/json', ...(asli ? { 'x-goog-api-key': e.k } : e.k ? { Authorization: 'Bearer ' + e.k } : {}), ...(e.p === 'claude' ? { 'x-api-key': e.k, 'anthropic-version': '2023-06-01' } : {}) };
  let id, titip = '', hasil = ''; const stop = () => A.stop(id);
  if (form || biner) try {
    if (!A.kirimAI) return { http: 0, own: 'Fitur ini butuh aplikasi ekoffice versi terbaru di HP. Perbarui dulu lewat Pengaturan, bagian Aplikasi.' };
    if (biner) head.Accept = '*/*';
    if (form) { const x = new Response((await import('./ai.js')).formulir(form)); head['Content-Type'] = x.headers.get('Content-Type'); titip = await lodge(await x.blob()); } else if (body) titip = await lodge(new Blob([JSON.stringify(body)]));
    const r = JSON.parse(await new Promise((ok, no) => { id = ++seq; wait.set(id, [ok, no]); signal?.addEventListener('abort', () => { stop(); no(new Error('batal')); }, { once: true }); A.kirimAI(id, unduh ? jalur : dasar + '/' + jalur, JSON.stringify(head), titip); }));
    hasil = r.key; const b = await (await fetch('hp-baca/t-' + r.key)).blob();
    if (r.http === 200 && biner && !/json|text/.test(r.type)) return { http: 200, blob: new Blob([b], { type: r.type }) };
    const t = await b.text(); let data = null; try { data = JSON.parse(t); } catch { /* bukan JSON */ }
    return { http: r.http, data, raw: data ? '' : t.slice(0, 500), net: '' };
  } catch (x) { if (signal?.aborted) throw x; return { http: 0, net: x.message === 'timeout' || x.message === 'ssl' ? x.message : 'gagal' }; } finally { if (hasil) A.batal(hasil); }
  try {
    const t = await new Promise((ok, no) => { id = ++seq; wait.set(id, [ok, no]); signal?.addEventListener('abort', () => { stop(); no(new Error('batal')); }, { once: true }); A.http(id, dasar + '/' + (jalur || (body ? 'chat/completions' : 'models')), JSON.stringify(head), body ? JSON.stringify(body) : ''); });
    const r = JSON.parse(t); let data = null; try { data = JSON.parse(r.body); } catch { /* bukan JSON */ }
    return { http: r.http, data, raw: data ? '' : r.body.replace(/<[^>]*>/g, ' ').trim().slice(0, 500), net: '' };
  } catch (x) { if (signal?.aborted) throw x; return { http: 0, net: x.message === 'timeout' || x.message === 'ssl' ? x.message : 'gagal' }; }
}
/** Permintaan ke api.php di alamat lain. WebView melarangnya karena beda asal, jadi lewat Android. */
export async function request(url, body) {
  const t = body && (body.size ?? body.length) ? await lodge(body instanceof Blob ? body : new Blob([body])) : '';
  const r = JSON.parse(await call((id) => A.server(id, url, body !== undefined, t)));
  try { return new Response(await (await fetch('hp-baca/t-' + r.key)).blob(), { status: r.http, headers: { 'Content-Type': r.type } }); } finally { A.batal(r.key); }
}
/** Alamat ekoffice di komputer atau hosting, untuk Kirim langsung. */
export async function server(ask) {
  if (state.prefs.srv && !ask) return state.prefs.srv;
  const v = await promptBox('Alamat ekoffice di komputer atau web', state.prefs.srv || 'http://', 'Pakai'); if (!v) throw Object.assign(new Error('Dibatalkan'), { cancelled: true });
  if (!/^https?:\/\/[^/\s]+/i.test(v)) throw new Error('Alamat harus diawali http:// atau https://');
  const u = v.replace(/#.*$/, '').replace(/index\.html$/, '').replace(/\/*$/, '/'); await setPrefs({ srv: u }); return u;
}
/** Tombol kembali Android: tutup lapisan teratas, lalu jendela. true bila ada yang ditutup. */
window.__kembali = () => { const l = layers.at(-1), w = active(); if (l) l.close(); else if (w) w.back(); return !!(l || w); };
/** Ambil file dan tautan yang dikirim Android ke aplikasi ini. */
export async function start({ openOuter, receiveCode, gabung }) {
  equip(window);
  const pull = guard(async () => {
    for (const f of JSON.parse(A.masuk())) {
      if (f.bersama) { await gabung(f.bersama); continue; }
      if (f.code) { await setPrefs({ srv: f.srv }); await receiveCode(f.code); continue; }
      const r = await fetch('hp-baca/' + f.key); if (!r.ok) throw new Error(`"${f.name}" tidak bisa dibaca. Coba buka lagi dari aplikasi asalnya.`);
      await openOuter({ name: f.name, blob: await r.blob(), uri: f.uri, write: f.write, keep: f.keep });
    }
  });
  addEventListener('eko-masuk', pull); await pull();
}
/* ---------- pembaruan aplikasi, dipakai perbarui.js ---------- */
export const version = () => JSON.parse(A.versi());
export const unmetered = () => A.hemat();
/* ---------- editor yang diunduh, dipakai unduhan.js ---------- */
const majuEditor = new Map(); window.__editor = (id, n, t) => majuEditor.get(id)?.(t ? n / t : 1);
export const situsEditor = (u) => A.situsEditor(u);
export const hapusEditor = (app) => call((id) => A.hapusEditor(id, app));
export async function ambilEditor(app, tingkat, maju, signal) {
  let id; const stop = () => A.stopEditor(app); signal?.addEventListener('abort', stop, { once: true });
  try { await call((x) => { id = x; if (maju) majuEditor.set(x, maju); A.ambilEditor(x, app, tingkat); }); } finally { majuEditor.delete(id); signal?.removeEventListener('abort', stop); }
}
/* ---------- folder asli di HP, dipakai folder.js ---------- */
export const folder = async (apa, path = '', nama = '') => { const r = await call((id) => A.folder(id, apa, path, nama)); return r ? JSON.parse(r) : null; };
export const tulisBaru = (path, nama, blob) => send(blob, (id, t) => A.tulisBaru(id, t, path, nama));
export function izinFolder(tanya) { if (A.izinFolder(false)) return true; if (tanya) A.izinFolder(true); return false; }
/** Panggil alamat web lewat Android; body dikirim sebagai JSON. */
export async function http(url, body) { const r = JSON.parse(await call((id) => A.http(id, url, JSON.stringify(body ? { 'Content-Type': 'application/json' } : {}), body ? JSON.stringify(body) : ''))); return { ok: r.http === 200, data: JSON.parse(r.body) }; }
export async function getJson(url) { const r = JSON.parse(await call((id) => A.http(id, url, '{"Cache-Control":"no-cache"}', ''))); if (r.http !== 200) throw new Error('Keterangan versi tidak ditemukan di server.'); return JSON.parse(r.body); }
export async function fetchUpdate(url, v, step) { window.__maju = step; try { await call((id) => A.ambil(id, url, v.code, v.size, v.sha256)); } finally { delete window.__maju; } }
/** true bila terpasang, false bila dibatalkan pengguna. Biasanya Android menutup aplikasi sebelum ini selesai. */
export const install = async (v) => (await call((id) => A.perbarui(id, v.code, v.sha256))) === 'ok';
export const setDefault = () => A.bawaan();
