// Iklan dari pemilik ekoffice: logo sementara, nama sementara, tulisan berjalan, dan kartu. Jadwalnya diambil dari kampanye.php dan disimpan di perangkat,
// jadi tetap mulai dan selesai tepat waktu walaupun sedang tanpa internet.
// Yang dikirim hanya angka: tayang dan klik tiap iklan, dan bahwa satu perangkat aktif hari ini. Tidak ada identitas pengguna atau
// nomor perangkat, dan pengguna bisa mematikannya di Pengaturan > Tentang (prefs.hitung).
// Isinya hanya teks, gambar, dan tautan https: ekoffice memegang file pengguna, jadi kode dari luar tidak pernah dijalankan.
import { h, icon, btn, size, isPhone, state, bus, guard, SITUS, setPrefs } from './core.js';
import { titipan, titip, titipUbah } from './store.js';

const HP = window.EkoHP, KUNCI = 'kampanye', JEDA = 30 * 6e4, GANTI = 15000, JENIS = ['logo', 'nama', 'tulisan', 'kartu'];
const lokal = /^(localhost|127\.|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
const alamat = () => (HP ? state.prefs.upd || SITUS : lokal ? SITUS : new URL('./', location.href).href);
const POLA = /^[\da-f]{32}\.(mp4|webm|gif|webp)$/;
let data = { item: [], v: '', geser: 0, jumpa: 0 }, terakhir = 0;

/** Waktu sekarang menurut server. Jam perangkat yang dimundurkan tidak memperpanjang jadwal. */
const kini = () => Math.max(Date.now() / 1000 + data.geser, data.jumpa);
const tayang = (x) => x.mulai <= kini() && kini() < x.selesai;
const teks = (s, n) => (typeof s === 'string' ? s.slice(0, n) : ''), gambar = (s) => (typeof s === 'string' && s.length < 1.2e6 && /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(s) ? s : '');
const tautan = (s) => { try { const u = new URL(s); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
const saring = (l, f) => (Array.isArray(l) ? l : []).filter((x) => x && Number.isInteger(x.mulai) && Number.isInteger(x.selesai) && /^[\da-f]{12}$/.test(x.id)).slice(0, 40).map((x) => ({ id: x.id, mulai: x.mulai, selesai: x.selesai, gambar: gambar(x.gambar), ...f(x) }));
const ada = (j) => data.item.filter((x) => x.jenis === j && tayang(x));

/** Pasang iklan sesuai waktu sekarang. Layar hanya digambar ulang bila ada yang berganti. */
let dulu = '', catat = '';
function terapkan(diam) {
  const logo = ada('logo')[0], nama = ada('nama')[0], tanda = [data.v, logo?.id, nama?.id].join('|');
  state.sponsor = { logo, nama };
  if (!diam && tanda !== dulu) bus.dispatchEvent(new Event('prefs')); dulu = tanda;
  const kabar = tanda + data.item.filter(tayang).map((x) => x.id); if (!diam && kabar !== catat) { data.jumpa = kini(); simpan().catch(console.error); } catat = kabar; // yang sudah selesai tidak kembali bila jam dimundurkan
  if (!diam) for (const s of [...slots]) s();
}
const simpan = () => titip(KUNCI, data);
async function ambil() {
  if (!navigator.onLine || Date.now() - terakhir < 6e4) return; terakhir = Date.now();
  try {
    const u = `${alamat()}kampanye.php?v=${data.v}`; let j;
    if (HP) j = await (await import('./hp.js')).getJson(u); else { const r = await fetch(u, { cache: 'no-store', credentials: 'omit' }); if (!r.ok) return; j = await r.json(); }
    if (!Number.isInteger(j.waktu)) return;
    data.geser = j.waktu - Date.now() / 1000; data.jumpa = j.waktu;
    if (!j.sama) Object.assign(data, { v: teks(j.v, 16), item: saring(j.item, (x) => ({ jenis: JENIS.includes(x.jenis) ? x.jenis : '', pengiklan: teks(x.pengiklan, 40), judul: teks(x.judul, 60), teks: teks(x.teks, 140), tautan: tautan(x.tautan), media: x.jenis === 'kartu' && POLA.test(x.media?.f) ? { f: x.media.f, b: Number(x.media.b) || 0 } : null })) });
    await simpan(); terapkan();
    aktif().catch(console.error); kirim(); setTimeout(() => siapkan().catch((e) => console.info('media', e.message)), 4000);
  } catch (e) { console.info('kampanye', e.message); } // tanpa internet atau server belum punya kampanye.php: jadwal tersimpan tetap dipakai
}
/** Baca jadwal tersimpan sebelum layar pertama digambar. */
export async function muat() { try { const x = await titipan(KUNCI); if (x) data = { ...data, geser: x.geser, jumpa: x.jumpa, ...(Array.isArray(x.item) && { item: x.item, v: x.v }) }; } catch (e) { console.error(e); } terapkan(true); }
export function mulai() {
  aktif().catch(console.error); ambil(); let n = 0;
  setInterval(() => { data.jumpa &&= Math.max(data.jumpa, kini()); terapkan(); aktif().catch(console.error); if (++n % 20 === 0 && data.v) simpan().catch(console.error); if (Date.now() - terakhir > JEDA) ambil(); }, 15000);
  setInterval(() => { if (!document.hidden) { dengar(document); for (const s of [...slots]) s.lihat(); } }, 1000);
  const lihat = () => { if (document.hidden) for (const s of slots) s.sembunyi?.(); else { terapkan(); if (Date.now() - terakhir > 6e5) ambil(); } }; document.addEventListener('visibilitychange', lihat); addEventListener('online', ambil);
}

/* ---------- hitungan tayang, klik, dan pemakaian ---------- */
const STAT = 'statistik', JARAK = { t: 30 * 6e4, k: 6e4 }, barusan = {}; let nanti;
const tanggal = () => new Date((kini() + 7 * 3600) * 1000).toISOString().slice(0, 10); // tanggal WIB
const boleh = () => state.prefs.hitung !== false && !navigator.webdriver;
/** Nyalakan atau matikan penghitungan. Hitungan yang belum terkirim ikut dibuang. Yang masih dikirim hanya satu angka terakhir: ada
 *  satu perangkat yang mematikan. x.mati = pilihan sekarang, x.lapor = yang sudah diketahui server; dikirim hanya bila keduanya berbeda,
 *  jadi mematikan berulang kali tidak terhitung ganda, dan menyalakannya lagi mengurangi angkanya. */
export async function aturHitung(ya) {
  await setPrefs({ hitung: ya ? null : false });
  await titipUbah(STAT, (x) => { x.mati = !ya; if (ya) return; x.hitung = {}; x.pakai = []; if (x.kirim?.m) { x.kirim.isi = []; x.kirim.pakai = []; } else delete x.kirim; });
  segera();
}
const jenis = () => (HP ? 'android' : /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'hp' : ['standalone', 'window-controls-overlay', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches) ? 'pasang' : 'web');
let hariIni = '';
/** Catat bahwa perangkat ini aktif, sekali sehari. Perangkat sendiri yang ingat apakah ini yang pertama di bulan ini. */
async function aktif() {
  const tgl = tanggal(); if (document.hidden || !data.jumpa || tgl === hariIni || !boleh()) return; hariIni = tgl;
  if (await titipUbah(STAT, (x) => {
    const a = (x.aktif ||= {}); if (a.tgl >= tgl) return false;
    (x.pakai ||= []).push({ tgl, j: jenis(), b: a.tgl?.slice(0, 7) === tgl.slice(0, 7) ? 0 : 1, n: a.tgl ? 0 : 1 }); x.pakai = x.pakai.slice(-8); a.tgl = tgl; return true;
  })) segera();
}
const segera = () => { nanti ||= setTimeout(() => { nanti = 0; kirim(); }, 5000); };
/** Catat satu tayang (t) atau klik (k) di perangkat ini. Yang berulang dalam waktu dekat tidak dihitung. */
async function hitung(id, k) {
  if (!boleh()) return;
  const kunci = id + k, skrg = Date.now(); if (Math.abs(skrg - (barusan[kunci] || 0)) < JARAK[k]) return; barusan[kunci] = skrg;
  const tgl = tanggal(), ada = await titipUbah(STAT, (x) => {
    x.akhir ||= {}; x.hari ||= {}; x.hitung ||= {}; if (Math.abs(skrg - (x.akhir[kunci] || 0)) < JARAK[k]) return false;
    x.akhir[kunci] = skrg; const b = (x.hitung[id + ' ' + tgl] ||= { t: 0, k: 0, p: 0 }); b[k]++; if (k === 't' && x.hari[id] !== tgl) { x.hari[id] = tgl; b.p = 1; } return true;
  });
  if (ada) segera();
}
const klik = (id) => hitung(id, 't').then(() => hitung(id, 'k')).catch(console.error); // yang diklik pasti terlihat
/** Kirim hitungan yang terkumpul. Kiriman yang belum dijawab diulang dengan nomor yang sama, jadi tidak terhitung dua kali. */
async function kirim() {
  if (!navigator.onLine || navigator.webdriver) return;
  try {
    const x = await titipUbah(STAT, (s) => {
      const m = !!s.mati === !!s.lapor ? 0 : s.mati ? 1 : -1;
      if (!s.kirim && (m || Object.keys(s.hitung || {}).length || s.pakai?.length)) {
        s.kirim = { n: Array.from(crypto.getRandomValues(new Uint8Array(8)), (v) => v.toString(16).padStart(2, '0')).join(''), isi: Object.entries(s.hitung || {}).slice(-60).map(([k, b]) => ({ id: k.slice(0, 12), tgl: k.slice(13), ...b })), pakai: s.pakai || [], ...(m && { m, j: jenis() }) }; s.hitung = {}; s.pakai = [];
        const hidup = new Set(data.item.map((i) => i.id)); for (const o of [s.akhir || {}, s.hari || {}]) for (const k of Object.keys(o)) if (!hidup.has(k.slice(0, 12))) delete o[k];
      }
      return s.kirim;
    });
    if (!x) return;
    const u = alamat() + 'kampanye.php?a=catat'; let beres;
    if (HP) beres = (await (await import('./hp.js')).http(u, x)).ok; else { const r = await fetch(u, { method: 'POST', body: JSON.stringify(x), credentials: 'omit' }); beres = r.ok || r.status === 400; }
    if (beres && await titipUbah(STAT, (s) => { if (s.kirim?.n === x.n) delete s.kirim; if (x.m) s.lapor = x.m === 1; return !!s.mati !== !!s.lapor; })) segera();
  } catch (e) { console.info('statistik', e.message); }
}

/* ---------- tempat iklan ---------- */
const slots = new Set(), putar = {}, tanda = (x) => 'Iklan' + (x.pengiklan ? ' · ' + x.pengiklan : '');
/** Elemen iklan: tautan bila ada tujuannya, dan kliknya dihitung. */
const pembuka = (x, cls, ...isi) => (x.tautan ? h('a.' + cls, { href: x.tautan, target: '_blank', rel: 'noopener noreferrer nofollow sponsored', title: `${x.pengiklan ? tanda(x) + ', ' : ''}${new URL(x.tautan).hostname}`, onclick: (e) => { if (e.isTrusted) klik(x.id); }, onauxclick: (e) => { if (e.isTrusted && e.button === 1) klik(x.id); } }, isi) : h('div.' + cls, null, isi));
const tutup = (x) => btn('x', 'Tutup iklan ini sampai besok', guard(async () => { const s = Object.fromEntries(Object.entries(state.prefs.iklanTutup || {}).filter(([, t]) => t > Date.now())); await setPrefs({ iklanTutup: { ...s, [x.id]: Date.now() + 864e5 } }); terapkan(); }));
/** Tayang: paling sedikit separuh iklan terlihat di layar dan tidak tertutup jendela selama satu detik lebih (tulisan berjalan: tiga detik). */
function pengamat(el, ini) {
  let detik = 0, id;
  return () => {
    const x = ini(); if (!x || !el.isConnected) return false; if (x.id !== id) { id = x.id; detik = 0; }
    const r = el.getBoundingClientRect(), t = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0), y = Math.max(r.top, 0) + t / 2;
    const tampak = r.height > 0 && (x.jenis !== 'tulisan' || r.width > 120) && t >= r.height / 2 && [0.15, 0.5, 0.85].filter((f) => el.contains(document.elementFromPoint(r.left + r.width * f, y))).length >= 2;
    if (!tampak) { detik = 0; return false; } if (++detik === (x.jenis === 'tulisan' ? 4 : 2)) hitung(id, 't').catch(console.error); else if (detik > 60) detik = 0; return true;
  };
}
/** Logo dan nama aplikasi untuk bilah atas dan beranda HP. Selama disewa, masing-masing dihitung sebagai iklan sendiri. */
export function merk(gbr, nama) {
  const { logo, nama: n } = state.sponsor, lahir = Date.now();
  const satu = (isi, x) => { if (!isi || !x) return isi; const el = pembuka(x, 'mk', isi), s = () => { if (!el.isConnected && Date.now() - lahir > 5000) slots.delete(s); }; s.lihat = pengamat(el, () => x); slots.add(s); return el; };
  const sewa = [logo, n].filter((x) => x?.pengiklan);
  return [satu(gbr, logo), satu(h('span.mn', null, nama), n), sewa.length > 0 && h('small.tg', { title: [...new Set(sewa.map(tanda))].join(', ') }, 'Iklan')].filter(Boolean);
}
/* ---------- video dan gambar bergerak ---------- */
const GUDANG = 'eko-iklan', TIPE = { mp4: 'video/mp4', webm: 'video/webm', gif: 'image/gif', webp: 'image/webp' }, alamatMedia = (f) => `${alamat()}kampanye.php?a=media&f=${f}`;
const gudang = () => (window.caches ? caches.open(GUDANG).catch(() => null) : null), diamSaja = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** true bila perangkat memakai data seluler atau mode hemat data. Browser HP yang tidak memberi tahu dianggap memakai data seluler. */
async function hemat() { if (HP) return !(await import('./hp.js')).unmetered(); const c = navigator.connection; return !!c?.saveData || c?.type === 'cellular' || (isPhone() && (!c?.type || c.type === 'unknown')); }
/** Isi media sebagai Blob, dari simpanan perangkat bila ada. jaring: boleh mengunduh. */
async function ambilMedia(f, jaring) {
  const u = alamatMedia(f), c = await gudang(); let r = await c?.match(u);
  if (!r) { if (!jaring) return null; r = await fetch(u, { credentials: 'omit' }); if (!r.ok) throw new Error('media ' + r.status); if (c) await c.put(u, r.clone()).catch(() => {}); }
  return new Blob([await r.arrayBuffer()], { type: TIPE[f.split('.')[1]] });
}
/** Unduh media iklan lebih dulu lewat WiFi supaya bisa tampil tanpa internet, dan buang yang sudah tidak dipakai. */
async function siapkan() {
  const c = await gudang(); if (!c) return; const pakai = new Map(data.item.filter((x) => x.media && x.selesai > kini()).map((x) => [alamatMedia(x.media.f), x.media.f]));
  for (const q of await c.keys()) if (!pakai.has(q.url)) await c.delete(q);
  if (navigator.onLine && !diamSaja() && !await hemat()) for (const f of pakai.values()) await ambilMedia(f, true);
}
/** Pemutar di dalam kartu: gambar diam dulu, lalu bergerak tanpa suara. Video berhenti setelah tiga putaran, gambar bergerak setelah 30 detik. */
function pemutar(x, P) {
  const video = /\.(mp4|webm)$/.test(x.media.f), foto = h('img', { src: x.gambar, alt: '' }), wadah = h('span.med', null, foto);
  let v, url, jalan = false, lanjut = false, dicoba = false, tampak = false, kali = 0, jam, sibuk = false, tamat = false;
  const ganti = (b, i, t) => { b.replaceChildren(icon(i, 15)); b.title = t; b.setAttribute('aria-label', t); };
  const T = h('button.pil', { type: 'button', onclick: () => { if (jalan) padam(); else { kali = 0; nyala(true).catch(() => { T.replaceChildren('Belum bisa diputar'); }); } } }), S = h('button.pil', { type: 'button', hidden: true, onclick: () => { v.muted = !v.muted; kali = 0; suara(); if (!jalan) nyala(true).catch(console.error); } });
  const suara = () => ganti(S, v.muted ? 'volume-x' : 'volume-2', v.muted ? 'Nyalakan suara' : 'Matikan suara'), tanda = () => ganti(T, jalan ? 'pause' : 'play', jalan ? 'Jeda' : 'Putar');
  async function nyala(jaring) {
    if (sibuk || tamat) return; sibuk = true;
    try {
      if (!url) { const b = await ambilMedia(x.media.f, jaring); if (!b || tamat) return; url = URL.createObjectURL(b); }
      if (video) {
        if (!v) { v = h('video', { muted: true, playsInline: true, src: url, poster: x.gambar, disablePictureInPicture: true }); v.onended = () => { if (!v.muted || ++kali < 3) v.play().catch(() => padam()); else padam(); }; v.onloadedmetadata = () => { if (v.duration < 60) P.lama = Math.max(GANTI, v.duration * 1000); }; }
        if (!v.isConnected) foto.replaceWith(v); await v.play(); if (tamat) return v.pause(); S.hidden = false; suara();
      } else { foto.src = url; clearTimeout(jam); jam = setTimeout(() => padam(), 30000); }
      jalan = true; lanjut = false; tanda(); if (!tampak || document.hidden) istirahat();
    } catch (e) { if (v?.isConnected) v.replaceWith(foto); v = null; S.hidden = true; throw e; } finally { sibuk = false; }
  }
  function padam() { jalan = lanjut = false; clearTimeout(jam); if (v) v.pause(); else foto.src = x.gambar; tanda(); }
  function istirahat() { if (!jalan) return; padam(); lanjut = true; }
  async function mulai() { if (dicoba) return; dicoba = true; if (diamSaja()) return; await nyala(!await hemat()); }
  tanda(); if (x.media.b) T.append(' ' + size(x.media.b));
  return { wadah, tombol: h('div.pils', null, T, S), bersuara: () => jalan && !!v && !v.muted, istirahat, lihat: (y) => { tampak = y; if (!y) istirahat(); else if (lanjut) nyala(false).catch(() => {}); else mulai().catch((e) => console.info('media', e.message)); }, buang: () => { tamat = true; clearTimeout(jam); v?.pause(); if (url) URL.revokeObjectURL(url); } };
}
const ISI = {
  kartu: (x, m) => [h('div.ikh', null, h('small', null, x.pengiklan ? tanda(x) : 'Info'), tutup(x)), h('div.ikw', null, pembuka(x, 'iki', m ? m.wadah : x.gambar && h('img', { src: x.gambar, alt: '' }), h('span', null, h('b', null, x.judul), x.teks && h('small', null, x.teks))), m?.tombol)],
  tulisan: (x) => [x.pengiklan && h('small.tg', { title: tanda(x) }, 'Iklan'), pembuka(x, 'jalur', h('span.jl', null, x.gambar && h('img', { src: x.gambar, alt: '' }), x.teks)), tutup(x)].filter(Boolean),
};
/** Tempat kartu atau tulisan berjalan. Tidak terlihat selama tidak ada iklan. Beberapa iklan ditampilkan bergantian. */
export function slot(cls, jenis = 'kartu') {
  const el = h('aside.iklan.' + cls, { 'aria-label': 'Iklan', hidden: true }), lahir = Date.now(), P = (putar[jenis] ||= { n: 0, at: 0, lama: GANTI }); let kini_ = '', ini = null, main = null;
  // Kecepatan tulisan tetap, berapa pun panjangnya dan selebar apa pun tempatnya
  const ukur = () => { const a = el.querySelector('.jalur'), b = a?.firstChild; if (!a?.clientWidth) return; const t = (a.clientWidth + b.offsetWidth) / 45; b.style.setProperty('--w', a.clientWidth + 'px'); b.style.setProperty('--t', t + 's'); P.lama = Math.max(GANTI, t * 1000); };
  if (jenis === 'tulisan') new ResizeObserver(ukur).observe(el);
  const gambarUlang = () => {
    if (!el.isConnected && Date.now() - lahir > 5000) { slots.delete(gambarUlang); main?.buang(); return; }
    const t = state.prefs.iklanTutup || {}, l = ada(jenis).filter((x) => !(t[x.id] > Date.now()));
    if (!l.length) { el.hidden = true; el.replaceChildren(); kini_ = ''; ini = null; main?.buang(); main = null; return; }
    if (Date.now() - P.at >= P.lama - 500 && !main?.bersuara() && !el.matches(':hover,:focus-within')) { if (P.at) P.n++; P.at = Date.now(); }
    const x = l[P.n % l.length], k = data.v + x.id; if (k === kini_) return; kini_ = k; ini = x; el.hidden = false; main?.buang(); P.lama = GANTI; main = x.media && x.gambar ? pemutar(x, P) : null; el.replaceChildren(...ISI[jenis](x, main)); if (jenis === 'tulisan') ukur();
  };
  const amati = pengamat(el, () => ini); 
  if (jenis === 'tulisan') gambarUlang.tenang = () => el.classList.toggle('diam', Date.now() - ketik < 30000);
  gambarUlang.lihat = () => { gambarUlang.tenang?.(); const y = amati(); main?.lihat(y); };
  gambarUlang.sembunyi = () => main?.istirahat();
  slots.add(gambarUlang); gambarUlang(); return el;
}
/* Tulisan berhenti bergerak selama pengguna mengetik, juga di dalam bingkai editor, dan jalan lagi 30 detik setelah ketikan terakhir. */
let ketik = 0; const didengar = new WeakSet();
function dengar(d) {
  if (!didengar.has(d)) { didengar.add(d); d.addEventListener('keydown', () => { ketik = Date.now(); for (const s of slots) s.tenang?.(); }, true); }
  for (const f of d.querySelectorAll('iframe')) try { if (f.contentDocument) dengar(f.contentDocument); } catch { /* bingkai dari alamat lain */ }
}
