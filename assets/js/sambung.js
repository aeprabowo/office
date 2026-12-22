// Sambungan langsung antarperangkat (WebRTC). Server hanya jadi titik temu (temu.php): yang dititipkan di sana cuma data
// perkenalan terenkripsi. Isi dokumen selalu berpindah langsung dari perangkat ke perangkat.
import { state, setPrefs, SITUS, isTouch } from './core.js';
import { uid } from './store.js';

const enc = new TextEncoder(), dec = new TextDecoder(), hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const later = (ms) => new Promise((ok) => setTimeout(ok, ms)), within = (p, ms, msg) => Promise.race([p, later(ms).then(() => { throw new Error(msg); })]);
const lokal = /^(localhost|127\.|\[::1\])/.test(location.hostname);
/** Alamat ekoffice yang bisa dibuka perangkat lain, sekaligus tempat bertemu. */
export const alamat = () => (window.EkoHP || lokal ? SITUS : location.origin + location.pathname.replace(/[^/]*$/, ''));
export function bisa() {
  if (!window.isSecureContext || !crypto.subtle) throw new Error('Kerja bersama butuh alamat https. Buka ekoffice lewat alamat webnya.');
  if (!window.RTCPeerConnection) throw new Error('Browser ini belum mendukung sambungan langsung. Pakai Chrome, Edge, Firefox, atau Safari terbaru.');
}

/* ---------- identitas perangkat ---------- */
let me;
const idOf = async (bukti) => { const x = hex(await crypto.subtle.digest('SHA-256', enc.encode('eko:' + bukti))); return [x.slice(0, 8), x.slice(8, 12), x.slice(12, 16), x.slice(16, 20), x.slice(20, 32)].join('-'); };
export const namaku = () => `${(state.prefs.name || '').trim().slice(0, 30) || 'Pengguna'} (${isTouch() ? 'HP' : 'komputer'})`;
/** id perangkat diturunkan dari bukti rahasia, jadi perangkat lain tidak bisa mengaku sebagai perangkat ini. */
export async function aku() {
  return me ||= (async () => { let b = state.prefs.bukti; if (!b) { b = uid() + uid(); await setPrefs({ bukti: b }); } return { id: await idOf(b), bukti: b }; })();
}

/* ---------- pekerja latar: layanan ruang dan pewaktu ---------- */
let kerja, seq = 0; const tunggu = new Map();
async function pekerja() {
  if (kerja) return kerja;
  kerja = new Worker(new URL('ruang.js', import.meta.url));
  kerja.onmessage = ({ data }) => { const k = data.timer || data.id, f = tunggu.get(k); tunggu.delete(k); f?.(data); };
  kerja.postMessage({ me: { uuid: (await aku()).id, username: namaku() } });
  return kerja;
}
const jeda = async (ms) => { const w = await pekerja(); return new Promise((ok) => { const id = ++seq; tunggu.set(id, ok); w.postMessage({ timer: id, ms }); }); };
async function ruang(app, body, user) { const w = await pekerja(); return new Promise((ok) => { const id = ++seq; tunggu.set(id, ok); w.postMessage({ id, app, body, user }); }); }

/* ---------- titik temu ---------- */
/** rahasia: kode 12 huruf, atau kunci panjang (base64) milik perangkat yang sudah dipasangkan. */
async function brankas(rahasia) {
  let bahan = unb64OrCode(rahasia);
  if (bahan.kode) bahan = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('ekoffice-bersama-1'), iterations: 200000 }, await crypto.subtle.importKey('raw', enc.encode(bahan.kode), 'PBKDF2', false, ['deriveBits']), 256));
  const k = await crypto.subtle.importKey('raw', bahan, 'HKDF', false, ['deriveBits', 'deriveKey']), par = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) });
  const aes = await crypto.subtle.deriveKey(par('isi'), k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return {
    kotak: async (nama) => hex(await crypto.subtle.deriveBits(par('kotak:' + nama), k, 256)),
    async kunci(kotak, o) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(kotak) }, aes, enc.encode(JSON.stringify(o)))), u = new Uint8Array(12 + c.length); u.set(iv); u.set(c, 12); return b64(u); },
    async buka(kotak, s) { const u = unb64(s); return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12), additionalData: enc.encode(kotak) }, aes, u.slice(12)))); },
  };
}
const unb64OrCode = (s) => (/^[A-Z2-9]{12}$/.test(s) ? { kode: s } : unb64(s));
async function temu(at, kotak, isi) {
  let r; try { r = await fetch(at + 'temu.php?' + new URLSearchParams({ k: kotak }), isi === undefined ? { cache: 'no-store' } : { method: 'POST', body: isi, headers: { 'Content-Type': 'text/plain' } }); } catch { throw new Error('Titik temu tidak terjangkau. Periksa sambungan internet.'); }
  const j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error(j?.error || 'Titik temu belum terpasang di ' + new URL(at).host + '. Unggah ekoffice terbaru ke sana dulu.');
  return j;
}
/** Dengarkan satu kotak sampai dihentikan. jarak(): jeda berikutnya dalam milidetik. */
function dengar({ at, box, nama, jarak, terima, gagal }) {
  let jalan = true;
  (async () => {
    const kotak = await box.kotak(nama), sudah = new Set(); let gagalan = 0;
    while (jalan) {
      try {
        const { m } = await temu(at, kotak); gagalan = 0;
        for (const [id, isi] of m) { if (sudah.has(id) || !jalan) continue; sudah.add(id); let o; try { o = await box.buka(kotak, isi); } catch { continue; } Promise.resolve(terima(o)).catch(console.error); }
        gagal?.(null);
      } catch (e) { gagalan++; gagal?.(e); }
      await jeda(jarak() * Math.min(8, 1 + gagalan));
    }
  })().catch(console.error);
  return () => { jalan = false; };
}

/* ---------- jalur: pesan dan panggilan lewat satu sambungan ---------- */
const POTONG = 60000, layanan = {};
/** Daftarkan fungsi yang boleh dipanggil perangkat lain: (jalur, isi, blob) => { v, blob }. */
export const layani = (o) => Object.assign(layanan, o);
export const jalur = new Set();
class Jalur extends EventTarget {
  constructor(pc, ch, peer) {
    super(); Object.assign(this, { pc, ch, peer, ruang: new Set(), no: 0, wait: new Map(), masuk: new Map(), buka: true, tuan: false, batas: 45e6 });
    ch.binaryType = 'arraybuffer'; ch.bufferedAmountLowThreshold = 1e6;
    ch.onmessage = (e) => this.potongan(new Uint8Array(e.data)); ch.onclose = () => this.tutup();
    let t; pc.onconnectionstatechange = () => { clearTimeout(t); const s = pc.connectionState; if (s === 'failed' || s === 'closed') this.tutup(); else if (s === 'disconnected') t = setTimeout(() => this.tutup(), 10000); };
    jalur.add(this);
  }
  async kirim(head, blob) {
    const hd = enc.encode(JSON.stringify(head)), isi = blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array(), all = new Uint8Array(4 + hd.length + isi.length), id = ++this.no;
    new DataView(all.buffer).setUint32(0, hd.length); all.set(hd, 4); all.set(isi, 4 + hd.length);
    for (let o = 0; o === 0 || o < all.length; o += POTONG) {
      if (!this.buka) throw new Error('Sambungan terputus.');
      const p = all.subarray(o, o + POTONG), f = new Uint8Array(5 + p.length); new DataView(f.buffer).setUint32(0, id); f[4] = o + POTONG >= all.length ? 1 : 0; f.set(p, 5); this.ch.send(f);
      if (this.ch.bufferedAmount > 4e6) await new Promise((ok) => { const d = () => { this.ch.removeEventListener('bufferedamountlow', d); this.removeEventListener('tutup', d); ok(); }; this.ch.addEventListener('bufferedamountlow', d); this.addEventListener('tutup', d); });
    }
  }
  potongan(f) {
    if (f.length < 5) return; const id = new DataView(f.buffer).getUint32(0), m = this.masuk.get(id) || { l: [], n: 0 }; m.l.push(f.subarray(5)); m.n += f.length - 5; this.masuk.set(id, m);
    if (m.n > this.batas || this.masuk.size > 64) return this.tutup();
    if (!f[4]) return; this.masuk.delete(id);
    const all = new Uint8Array(m.n); let o = 0; for (const x of m.l) { all.set(x, o); o += x.length; }
    try { const n = new DataView(all.buffer).getUint32(0), head = JSON.parse(dec.decode(all.subarray(4, 4 + n))); this.pesan(head, all.length > 4 + n ? new Blob([all.subarray(4 + n)]) : null); } catch (e) { console.error(e); }
  }
  async pesan(p, blob) {
    if (p.r) { const w = this.wait.get(p.r); this.wait.delete(p.r); if (w) p.e ? w[1](Object.assign(new Error(p.e), { jauh: true })) : w[0]({ v: p.v, blob }); return; }
    if (p.sok) return sokMasuk(this, p.sok);
    if (!p.q) return;
    let out; try { const f = Object.hasOwn(layanan, p.m) && layanan[p.m]; if (!f) throw new Error('Perangkat itu memakai ekoffice versi lain. Perbarui dulu.'); out = await f(this, p.a || {}, blob) || {}; } catch (e) { out = { e: e.message || 'Gagal' }; }
    await this.kirim({ r: p.q, v: out.v, e: out.e }, out.blob).catch(() => {});
  }
  panggil(m, a, blob, ms = 60000) {
    const q = uid(); const p = new Promise((ok, no) => { this.wait.set(q, [ok, no]); this.kirim({ q, m, a }, blob).catch((e) => { this.wait.delete(q); no(e); }); });
    return within(p, ms, 'Perangkat itu tidak menjawab.').finally(() => this.wait.delete(q));
  }
  tutup() {
    if (!this.buka) return; this.buka = false; jalur.delete(this);
    for (const w of this.wait.values()) w[1](new Error('Sambungan terputus.')); this.wait.clear(); this.masuk.clear();
    try { this.ch.close(); this.pc.close(); } catch { /* sudah tertutup */ }
    for (const c of [...soket.values()]) if (c.lewat === this) c.putus();
    this.dispatchEvent(new Event('tutup')); kabar();
  }
}
const kabar = () => pendengar.dispatchEvent(new Event('jalur'));
/** Mengabari tampilan saat ada perangkat yang tersambung atau terputus. */
export const pendengar = new EventTarget();

/** Browser sering menyamarkan alamat WiFi-nya. Bila alamat itu diketahui dari aplikasi Android atau dari XAMPP, sertakan supaya perangkat lain pasti menemukannya. */
let ipku; const ip = () => (ipku ||= (async () => { try { return window.EkoHP ? window.EkoHP.ip?.() : lokal ? (await (await fetch('api.php?a=ip', { cache: 'no-store' })).json()).ip : null; } catch { return null; } })());
async function sdp(pc) { const s = pc.localDescription.sdp, a = await ip(); return a ? s.replace(/^(a=candidate:\S+ \d udp \d+ )(\S+)( \d+ typ host.*)$/gim, (all, x, h, y) => (h === a ? all : `${all}\r\n${x}${a}${y}`)) : s; }
const lengkap = (pc) => new Promise((ok) => { if (pc.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
const terbuka = (ch) => new Promise((ok, no) => { if (ch.readyState === 'open') return ok(); ch.onopen = () => ok(); ch.onclose = () => no(new Error('tutup')); });
const DEKAT = 'Kedua perangkat tidak bisa tersambung langsung. Sambungkan keduanya ke WiFi yang sama, lalu coba lagi. WiFi tamu di kantor atau hotel sering melarangnya.';

/** Hubungi perangkat yang mendengarkan kotak `tujuan`. */
export async function hubungi({ at = alamat(), rahasia, tujuan, tunggu: batas = 25000 }) {
  bisa(); const box = await brankas(rahasia), diri = await aku(), n = uid(), pc = new RTCPeerConnection({ iceServers: [] }), ch = pc.createDataChannel('eko');
  try {
    await pc.setLocalDescription(await pc.createOffer()); await lengkap(pc);
    const ke = await box.kotak(tujuan), balas = await box.kotak('balas:' + n), buka = terbuka(ch); buka.catch(() => {});
    await temu(at, ke, await box.kunci(ke, { n, bukti: diri.bukti, nama: namaku(), sdp: await sdp(pc) }));
    let r; for (const akhir = Date.now() + batas; !r && Date.now() < akhir;) { await later(600); const { m } = await temu(at, balas); if (m.length) r = await box.buka(balas, m[0][1]); }
    if (!r) throw Object.assign(new Error('Perangkat itu belum menjawab. Pastikan ekoffice sedang terbuka di sana dan kodenya masih berlaku.'), { sepi: true });
    await pc.setRemoteDescription({ type: 'answer', sdp: r.sdp });
    try { await within(buka, 15000, DEKAT); } catch { throw new Error(DEKAT); }
    const j = new Jalur(pc, ch, { id: r.id, nama: String(r.nama).slice(0, 60) }); kabar(); return j;
  } catch (e) { pc.close(); throw e; }
}
/** Terima perangkat lain di kotak `nama`. siap(jalur) dipanggil setelah tersambung. Hasilnya fungsi untuk berhenti. */
export async function terima({ at = alamat(), rahasia, nama, jarak, siap, gagal }) {
  bisa(); const box = await brankas(rahasia), diri = await aku(), sudah = new Set();
  return dengar({ at, box, nama, jarak, gagal, async terima(o) {
    if (!/^[0-9a-f]{24}$/.test(o.n) || typeof o.sdp !== 'string' || typeof o.bukti !== 'string' || sudah.has(o.n)) return; sudah.add(o.n);
    const id = await idOf(o.bukti); if (id === diri.id && !lokal) return;
    const pc = new RTCPeerConnection({ iceServers: [] }), kanal = new Promise((ok) => { pc.ondatachannel = (e) => ok(e.channel); });
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: o.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await lengkap(pc);
      const balas = await box.kotak('balas:' + o.n); await temu(at, balas, await box.kunci(balas, { id: diri.id, nama: namaku(), sdp: await sdp(pc) }));
      const ch = await within(kanal, 45000, DEKAT), j = new Jalur(pc, ch, { id, nama: String(o.nama || 'Tamu').slice(0, 60) }); siap(j); kabar();
    } catch (e) { pc.close(); console.warn('Perangkat tidak jadi tersambung', e.message); }
  } });
}

/* ---------- ruang editor: permintaan editor ke perangkat pemilik dokumen ---------- */
const HURUF = { documents: 'd', spreadsheet: 's', whiteboard: 'w' }, NAMA = { d: 'documents', s: 'spreadsheet', w: 'whiteboard' };
export const hidup = (app) => app in HURUF;
export const serverku = async (app) => `https://${HURUF[app]}-${(await aku()).id.replaceAll('-', '')}.puter.work`;
const pemilik = (url) => { const m = /^https:\/\/([dsw])-([0-9a-f]{32})\.puter\.work/.exec(url); if (!m) throw new Error('Alamat ruang salah.'); return { app: NAMA[m[1]], id: m[2] }; };
const rata = (id) => id.replaceAll('-', '');
/** Ruang di perangkat lain yang sedang diikuti: "aplikasi:ruang" -> { id pemilik, ulang(): menyambung lagi }. */
export const tamu = new Map();
const menyambung = new Map();
export async function exec(url, body) {
  const { app, id } = pemilik(url), diri = await aku();
  if (id === rata(diri.id)) return ruang(app, body, { uuid: diri.id, username: namaku() });
  const key = `${app}:${JSON.parse(body).room}`; let j = [...jalur].find((x) => rata(x.peer.id) === id && x.ruang.has(key));
  if (!j) {
    const t = tamu.get(key); if (!t) throw new Error('Sambungan terputus.');
    if (!menyambung.has(key)) menyambung.set(key, t.ulang().finally(() => menyambung.delete(key)));
    j = await menyambung.get(key);
  }
  return (await j.panggil('exec', { app, body })).v;
}
layani({
  async exec(j, { app, body }) {
    const o = JSON.parse(body); if (!hidup(app) || !j.ruang.has(`${app}:${o.room}`)) throw new Error('Tidak diizinkan.');
    const { status, text } = await ruang(app, body, { uuid: j.peer.id, username: j.peer.nama }); return { v: { status, text } };
  },
});

/* ---------- soket kecil antar editor: kursor dan ketikan langsung ---------- */
// Meniru puter.peer. Tamu yang tidak tersambung satu sama lain diteruskan oleh perangkat pemilik.
const soket = new Map(), pelayan = new Map();
class Soket extends EventTarget {
  constructor(id, ke, dial) { super(); this.id = id; this.ke = ke; this.dial = dial; this.connected = false; this.lunak = []; const s = (x) => ({ sdp: `a=fingerprint:sha-256 ${id}-${x}` }); this.peerconnection = { localDescription: s(dial ? 'a' : 'b'), remoteDescription: s(dial ? 'b' : 'a'), createDataChannel: () => this.kanal() }; }
  kanal() { const s = this, k = { readyState: 'open', bufferedAmount: 0, onmessage: null, send: (d) => s.kirim({ d, l: 1 }), close() { k.readyState = 'closed'; } }; this.lembut = k; return k; }
  kirim(x) { sokKirim({ ...x, s: this.id, a: this.dial ? 1 : 0, ke: this.ke }).catch(() => this.putus()); }
  send(d) { this.kirim({ d }); }
  siap() { this.connected = true; this.dispatchEvent(new Event('open')); }
  close() { if (this.mati) return; this.kirim({ k: 'tutup' }); this.putus(); }
  putus() { if (this.mati) return; this.mati = true; this.connected = false; soket.delete(this.id + (this.dial ? 'a' : 'b')); this.dispatchEvent(new Event('close')); }
}
async function sokKirim(p) {
  const diri = await aku(); p.dari ||= diri.id;
  if (p.ke === diri.id) return void setTimeout(() => sokTerima(p, null));
  const c = soket.get(p.s + (p.a ? 'a' : 'b')), langsung = [...jalur].find((x) => x.peer.id === p.ke), l = c?.lewat ? [c.lewat] : langsung ? [langsung] : [...jalur].filter((x) => x.tuan);
  if (!l.length) throw new Error('putus');
  if (c && l.length === 1) c.lewat = l[0];
  for (const j of l) await j.kirim({ sok: p });
}
async function sokMasuk(j, p) {
  const diri = await aku();
  if (p.ke === diri.id) { if (p.dari !== j.peer.id && !j.tuan) return; return sokTerima(p, j); }
  if (p.dari !== j.peer.id) return;
  const k = [...jalur].find((x) => x.peer.id === p.ke && [...x.ruang].some((r) => j.ruang.has(r))); if (k) await k.kirim({ sok: p }).catch(() => {});
}
function sokTerima(p, j) {
  if (p.k === 'buka') { const l = pelayan.get(p.kode); if (!l) return; const c = new Soket(p.s, p.dari, false); c.lewat = j; soket.set(p.s + 'b', c); l.dispatchEvent(Object.assign(new Event('connection'), { conn: c })); c.kirim({ k: 'siap' }); c.siap(); return; }
  const c = soket.get(p.s + (p.a ? 'b' : 'a')); if (!c || c.ke !== p.dari) return; c.lewat ||= j;
  if (p.k === 'siap') return c.siap(); if (p.k === 'tutup') return c.putus();
  const e = new MessageEvent('message', { data: p.d }); if (p.l) c.lembut?.onmessage?.(e); else c.dispatchEvent(e);
}
export const peer = {
  async serve() { const kode = `${(await aku()).id}.${uid()}`, l = new EventTarget(); l.inviteCode = kode; l.close = () => pelayan.delete(kode); pelayan.set(kode, l); return l; },
  async connect(kode) { const c = new Soket(uid(), String(kode).split('.')[0], true); soket.set(c.id + 'a', c); const buka = new Promise((ok, no) => { c.addEventListener('open', () => ok(c), { once: true }); c.addEventListener('close', () => no(new Error('tutup')), { once: true }); }); buka.catch(() => {}); c.kirim({ k: 'buka', kode }); try { return await within(buka, 8000, 'Tidak dijawab.'); } catch (e) { c.putus(); throw e; } },
};
