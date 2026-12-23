// Personalisasi: warna tema, nama aplikasi, dan ikon. Tanpa pilihan apa pun, tampilan memakai bawaan (tema Melayu, nama ekoffice).
import icons from '../vendor/icons.js';
import { h, icon, btn, state, setPrefs, appName, namaku, bus, guard, toast, field, pickFiles, confirmBox } from './core.js';

const ROOT = document.documentElement, BAWAAN = 'assets/img/ikon.svg', HEX = /^#[\da-f]{6}$/i;
/** Warna utama dan warna hiasan. Yang pertama adalah bawaan. */
export const TEMA = [['melayu', 'Melayu', '#14432f', '#e5b53e'], ['laut', 'Biru laut', '#143d66', '#f0b640'], ['toska', 'Toska', '#0c4f55', '#f2c14e'], ['ungu', 'Ungu', '#40296b', '#eabb4d'], ['merah', 'Merah marun', '#6b1b2b', '#e8b84a'], ['bunga', 'Merah muda', '#7c2350', '#f3b3cb'], ['bata', 'Bata', '#76371a', '#f2c069'], ['abu', 'Abu-abu', '#2f3a44', '#8dbbe0']];
const IKON = [['bunga', 'Bunga Melayu'], ['huruf', 'Huruf depan nama'], ['briefcase', 'Tas kerja'], ['building-2', 'Gedung'], ['landmark', 'Lembaga'], ['graduation-cap', 'Pendidikan'], ['book-open', 'Buku'], ['store', 'Toko'], ['leaf', 'Daun'], ['feather', 'Pena bulu'], ['rocket', 'Roket'], ['coffee', 'Kopi'], ['star', 'Bintang'], ['heart', 'Hati']];

/* ---------- hitungan warna ---------- */
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const beda = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Geser warna c ke arah tertentu sampai cukup kontras terhadap semua latar. */
const cukup = (c, latar, min, arah) => { for (let t = 0; t <= 1; t += 0.04) { const x = mix(c, arah, t); if (latar.every((l) => beda(x, l) >= min)) return x; } return arah; };
const alfa = (c, a) => `rgba(${rgb(c).join(',')},${a})`;

/** Warna yang sedang dipilih, atau null bila memakai bawaan. */
export function pilihan() {
  const p = state.prefs; if (p.warna === 'sendiri' && HEX.test(p.warnaUtama)) return [p.warnaUtama, HEX.test(p.warnaHias) ? p.warnaHias : '#e5b53e'];
  const t = TEMA.slice(1).find((x) => x[0] === p.warna); return t ? [t[2], t[3]] : null;
}
let motif; // motif bawaan, dibaca sekali dari meja.css
const motifBawaan = () => {
  if (motif) return motif; motif = {};
  const cari = (r) => { for (const x of r) if (x.selectorText === ':root') for (const k of ['--rebung', '--songket', '--itik']) { const v = x.style.getPropertyValue(k); if (v) motif[k] ||= v; } };
  for (const s of document.styleSheets) if (s.href?.endsWith('/meja.css')) cari(s.cssRules); return motif;
};
export function palet([P, E]) {
  const dasar = cukup(P, ['#ffffff'], 7, '#000000'), krem = mix(E, '#ffffff', 0.8), sfL = '#ffffff', softL = mix(E, '#ffffff', 0.74), bgL = mix(P, '#ffffff', 0.93), pri = cukup(P, [sfL, softL, krem], 5, '#000000');
  const L = { bg: bgL, sf: sfL, sf2: mix(P, '#ffffff', 0.96), ink: cukup(mix(dasar, '#101614', 0.72), [bgL], 11, '#000000'), mut: cukup(mix(dasar, '#5a6461', 0.7), [bgL, softL], 4.8, '#000000'), ln: mix(dasar, '#ffffff', 0.77), pri, prit: krem, soft: softL, acc: cukup(E, [sfL], 2.6, '#000000'), bar: 'rgba(255,255,255,.94)' };
  const sf = mix(dasar, '#15191a', 0.74), sf2 = mix(dasar, '#20272a', 0.72), bg = mix(dasar, '#0a0d0d', 0.8), soft = mix(E, sf, 0.8);
  const D = { bg, sf, sf2, ink: '#e9ece8', mut: cukup('#a9b3b0', [sf2, soft], 4.8, '#ffffff'), ln: mix(dasar, '#4b5557', 0.68), pri: cukup(P, [sf2, soft], 5, '#ffffff'), prit: bg, soft, acc: cukup(E, [sf], 4.5, '#ffffff'), bar: alfa(sf, 0.95) };
  return { L, D, tetap: { dasar, emas: E, emast: beda(E, '#16211f') >= beda(E, '#ffffff') ? '#16211f' : '#ffffff', emash: mix(E, '#ffffff', 0.2), krem, polos: mix(dasar, '#ffffff', 0.08), atas: alfa(mix(dasar, '#000000', 0.45), 0.62), tepi: alfa(E, 0.35) } };
}
const isi = (o) => Object.entries(o).map(([k, v]) => `--${k}:${v}`).join(';');
function cssTema(w) {
  if (!w) return '';
  const { L, D, tetap } = palet(w), m = Object.entries(motifBawaan()).map(([k, v]) => `${k}:${v.replace(/%23(E5B53E|F4ECD2|C8921A|14432F)/gi, (_, c) => '%23' + { E5B53E: tetap.emas, F4ECD2: tetap.krem, C8921A: L.acc, '14432F': tetap.dasar }[c.toUpperCase()].slice(1))}`).join(';');
  return `:root{${isi(L)};${isi(tetap)};${m}}\n@media (prefers-color-scheme:dark){:root[data-theme=auto]{${isi(D)}}}\n:root[data-theme=dark]{${isi(D)}}`;
}
/** Warna untuk bingkai editor. Kosong bila editor memakai warna aslinya. */
export function cssEditor() {
  const w = pilihan(); if (!w || state.prefs.warnaEditor === false || !CSS.supports('color', 'light-dark(#000,#fff)')) return '';
  const { L, D } = palet(w), ld = (a, b) => `light-dark(${a},${b})!important`, a = ld(L.pri, D.pri), basuh = ld(alfa(L.pri, 0.13), alfa(D.pri, 0.2)), kuat = ld(mix(L.pri, '#000000', 0.2), mix(D.pri, '#ffffff', 0.25));
  return `:root:root,:root:root[data-theme]{--accent:${a};--brand:${a};--ed-accent:${a};--ribbon-accent:${a};--ribbon-accent-ink:${a};--thumb-accent:${a};--accent-wash:${basuh};--ed-accent-wash:${ld(mix(L.pri, '#ffffff', 0.86), mix(D.pri, '#202020', 0.75))};--accent-strong:${kuat};--accent-hover:${kuat};--accent-ink:${ld('#ffffff', D.bg)}}\n.editor .workspace,.editor .organize-view{--brand:var(--select)}`;
}
/** Pasang atau perbarui warna di dokumen editor. */
export function hiasEditor(doc) { if (!doc?.documentElement) return; let s = doc.getElementById('eko-gaya'); const css = cssEditor(); if (!s) { if (!css) return; s = doc.createElement('style'); s.id = 'eko-gaya'; (doc.head || doc.documentElement).append(s); } s.textContent = css; }

/* ---------- ikon ---------- */
const url = (svg) => 'data:image/svg+xml,' + encodeURIComponent(svg), warnaIkon = () => { const w = pilihan(); if (!w) return { dasar: '#14432f', emas: '#e5b53e', krem: '#f3e3b5' }; return palet(w).tetap; };
let bungaSvg;
const bunga = async () => (bungaSvg ||= await (await fetch(BAWAAN)).text());
const gambar = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Gambar ini tidak bisa dibaca.')); i.src = src; });
async function huruf() {
  const w = warnaIkon(), a = namaku().split(/\s+/).filter(Boolean), t = (a.length > 1 ? [...a[0]][0] + [...a[1]][0] : [...a[0]][0]).toLocaleUpperCase('id'), c = h('canvas', { width: 512, height: 512 }), x = c.getContext('2d');
  await document.fonts.load('800 300px "Eko Serif"', t).catch(() => {});
  x.fillStyle = w.dasar; x.beginPath(); x.roundRect(0, 0, 512, 512, 112); x.fill(); x.fillStyle = w.emas; x.textAlign = 'center'; x.font = `800 ${t.length > 1 ? 250 : 350}px "Eko Serif",Georgia,serif`;
  const m = x.measureText(t); x.fillText(t, 256, 256 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, 440); return c.toDataURL();
}
/** Alamat gambar untuk satu pilihan ikon. */
async function sumber(k) {
  if (k === 'gambar' && state.prefs.ikonGambar) return state.prefs.ikonGambar;
  if (k === 'huruf') return huruf();
  const w = warnaIkon();
  if (icons[k] && IKON.some((x) => x[0] === k)) return url(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${w.dasar}"/><g transform="translate(14 14) scale(1.5)" fill="none" stroke="${w.emas}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${icons[k]}</g></svg>`);
  return pilihan() ? url((await bunga()).replace('<svg ', '<svg width="512" height="512" ').replace(/#14432f/g, w.dasar).replace(/#e5b53e/g, w.emas).replace(/#f3e3b5/g, w.krem)) : BAWAAN;
}
const jenisIkon = () => { const k = state.prefs.ikon; return k === 'gambar' ? (state.prefs.ikonGambar ? k : 'bunga') : IKON.some((x) => x[0] === k) ? k : 'bunga'; };
/** PNG persegi. penuh: beri tepi warna dasar supaya aman dipotong bulat oleh sistem. */
async function png(src, n, penuh) {
  const i = await gambar(src), c = h('canvas', { width: n, height: n }), x = c.getContext('2d'); if (penuh) { x.fillStyle = warnaIkon().dasar; x.fillRect(0, 0, n, n); }
  const s = penuh ? n * 0.667 : n; x.drawImage(i, (n - s) / 2, (n - s) / 2, s, s); return c.toDataURL('image/png');
}
/** Potong gambar pengguna menjadi persegi 512 piksel. */
async function dariFile(f) {
  const u = URL.createObjectURL(f);
  try {
    const i = await gambar(u), a = i.naturalWidth || 512, b = i.naturalHeight || 512, s = Math.min(a, b), c = h('canvas', { width: 512, height: 512 }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, (a - s) / 2, (b - s) / 2, s, s, 0, 0, 512, 512);
    const p = c.toDataURL('image/png'); return p.length > 400000 ? c.toDataURL('image/webp', 0.9) : p;
  } finally { URL.revokeObjectURL(u); }
}
let kini = BAWAAN, asli = BAWAAN;
/** Elemen gambar ikon aplikasi. Ikut berubah saat pengguna mengganti ikon dan saat disewa pengiklan. tetap: selalu ikon pilihan pengguna. */
export const logo = (cls = 'logo', tetap) => h('img.' + cls, { src: tetap ? asli : kini, alt: '', 'data-ikon': tetap ? 'tetap' : '' });

/* ---------- pemasangan ---------- */
let manifes, urut = 0;
/** true bila nama, ikon, atau warna sudah diubah. */
export const diubah = () => !!pilihan() || jenisIkon() !== 'bunga' || namaku() !== 'ekoffice';
export async function pasangGaya() {
  const p = state.prefs, w = pilihan(), css = cssTema(w), n = ++urut; let s = document.getElementById('gaya');
  if (!s) document.head.append(s = h('style', { id: 'gaya' })); s.textContent = css;
  document.title = appName(); document.querySelector('meta[name=theme-color]').content = w ? palet(w).tetap.dasar : '#14432f';
  try { if (diubah() || state.sponsor.nama) localStorage.setItem('eko-gaya', JSON.stringify({ css, nama: namaku(), mode: p.theme, ...(state.sponsor.nama && { sementara: state.sponsor.nama.judul, habis: state.sponsor.nama.selesai * 1000 }) })); else localStorage.removeItem('eko-gaya'); } catch { /* penyimpanan lokal dimatikan */ }
  document.querySelectorAll('iframe.oframe').forEach((f) => { try { hiasEditor(f.contentDocument); } catch { /* bingkai belum siap */ } });
  const src = await sumber(jenisIkon()).catch(() => BAWAAN); if (n !== urut) return;
  asli = src; kini = state.sponsor.logo?.gambar || src;
  document.querySelectorAll('img[data-ikon]').forEach((i) => { i.src = i.dataset.ikon ? asli : kini; }); document.querySelector('link[rel=icon]').href = kini;
  await sistem(src, n).catch(console.error);
}
/** Nama dan ikon yang dipakai sistem: saat dipasang di komputer atau ditaruh di layar utama. Logo dan nama sementara tidak ikut ke manifest: browser
 * meminta persetujuan pengguna untuk mengganti nama atau ikon aplikasi terpasang, jadi nama sementara bisa tertinggal di sana. */
async function sistem(src, n) {
  const l = document.querySelector('link[rel=manifest]'), apel = document.querySelector('link[rel=apple-touch-icon]'), A = window.EkoHP, ubah = diubah(), dasar = warnaIkon().dasar;
  if (A) { if (A.tanda) A.tanda(appName(), ubah || state.sponsor.logo ? await png(kini, 192) : '', dasar); return; }
  const lama = manifes; manifes = null;
  if (!ubah) { if (lama) { l.href = 'manifest.webmanifest'; apel.href = 'assets/img/ikon-192.png'; URL.revokeObjectURL(lama); } return; }
  const m = await (await fetch('manifest.webmanifest')).json(), a = (x) => new URL(x, new URL('./', location.href)).href, [k, b, t] = await Promise.all([png(src, 192), png(src, 512), png(src, 512, true)]); if (n !== urut) return;
  Object.assign(m, { name: namaku(), short_name: namaku(), start_url: a(m.start_url), scope: a(m.scope), background_color: dasar, theme_color: dasar, icons: [{ src: k, sizes: '192x192', type: 'image/png' }, { src: b, sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: t, sizes: '512x512', type: 'image/png', purpose: 'maskable' }] });
  for (const f of m.file_handlers || []) f.action = a(f.action); if (m.share_target) m.share_target.action = a(m.share_target.action);
  l.href = manifes = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/manifest+json' })); apel.href = t; if (lama) setTimeout(() => URL.revokeObjectURL(lama), 5000);
}

/* ---------- pengaturan ---------- */
const simpan = async (o) => { await setPrefs({ kenalGaya: true, ...o }); bus.dispatchEvent(new Event('prefs')); };
/** Isi bagian atas tab Personalisasi. ulang: menggambar ulang tab. */
export async function panel(ulang) {
  const p = state.prefs, w = pilihan(), aktif = p.warna === 'sendiri' && w ? 'sendiri' : w ? p.warna : 'melayu', set = guard(async (o) => { await simpan(o); await ulang(); });
  if (!p.kenalGaya) await setPrefs({ kenalGaya: true }), bus.dispatchEvent(new Event('kenal'));
  const contoh = (d, e) => h('i', { style: `background:linear-gradient(135deg,${d} 0 62%,${e} 62%)` }), warna = [w?.[0] || '#14432f', w?.[1] || '#e5b53e'];
  const sendiri = (i, l) => h('label', null, h('input', { type: 'color', value: warna[i], 'aria-label': l, onchange: (e) => { warna[i] = e.target.value; set({ warna: 'sendiri', warnaUtama: warna[0], warnaHias: warna[1] }); } }), l);
  const nama = h('input.f', { value: namaku(), maxLength: 30, placeholder: 'ekoffice', onchange: guard(async (e) => { await simpan({ app: e.target.value.trim() }); await ulang(); toast(`Nama aplikasi menjadi ${namaku()}`); }), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
  const j = jenisIkon(), semua = [...IKON, ...(p.ikonGambar ? [['gambar', 'Gambar sendiri']] : [])], tombol = await Promise.all(semua.map(async ([k, l]) => h('button', { type: 'button', class: j === k ? 'on' : '', title: l, 'aria-label': l, 'aria-pressed': j === k ? 'true' : 'false', onclick: () => set({ ikon: k }) }, h('img', { src: await sumber(k), alt: '' }))));
  const HP = window.EkoHP, ket = HP ? 'Nama dan ikon di daftar aplikasi HP dikunci oleh Android, jadi tetap ekoffice. Untuk memakai nama dan ikon pilihan Anda, taruh pintasannya di layar utama.' : 'Nama dan ikon ini dipakai juga saat aplikasi dipasang di komputer atau ditaruh di layar utama. Bila sudah terpasang, copot lalu pasang lagi supaya ikonnya berganti.';
  const sewa = [['Logo', state.sponsor.logo], ['Nama', state.sponsor.nama]].filter((x) => x[1]).map(([n, x]) => `${n} aplikasi sedang diganti sementara oleh pengelola ekoffice sampai ${new Date(x.selesai * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.`);
  return [h('p.mut', null, 'Pilihan ini hanya berlaku di perangkat ini.'), sewa.length > 0 && h('p', null, sewa.join(' ') + ' Setelah itu pilihan Anda dipakai lagi.'),
    h('h3', null, 'Warna tema'), h('div.temas', null, TEMA.map(([k, l, d, e]) => h('button', { type: 'button', class: aktif === k ? 'on' : '', 'aria-pressed': aktif === k ? 'true' : 'false', onclick: () => set({ warna: k === 'melayu' ? null : k }) }, contoh(d, e), l + (k === 'melayu' ? ' (bawaan)' : '')))),
    h('div.wsendiri', null, h('b', null, aktif === 'sendiri' ? 'Warna sendiri (dipakai)' : 'Warna sendiri'), sendiri(0, 'Utama'), sendiri(1, 'Hiasan')),
    w && h('label.ck', null, h('input', { type: 'checkbox', checked: p.warnaEditor !== false, onchange: (e) => set({ warnaEditor: e.target.checked }) }), 'Pakai warna ini juga di dalam editor'),
    h('h3', null, 'Nama dan ikon aplikasi'), field('Nama aplikasi', nama), h('div.ikons', null, tombol), h('div.srow', null, h('button.b', { type: 'button', onclick: guard(async () => { const [f] = await pickFiles('image/*'); if (f) await set({ ikonGambar: await dariFile(f), ikon: 'gambar' }); }) }, icon('image', 16), 'Pakai gambar sendiri'),
      HP?.pintasan && h('button.b.pri', { type: 'button', onclick: guard(async () => { const r = HP.pintasan(namaku(), await png(await sumber(jenisIkon()), 432, true)); if (r) toast(r, { error: true, long: true }); }) }, icon('smartphone', 16), 'Taruh di layar utama')),
    h('p.mut', null, ket),
    diubah() && h('button.b', { type: 'button', onclick: guard(async () => { if (await confirmBox('Kembalikan ke bawaan?', 'Warna tema, nama, dan ikon kembali seperti semula. File Anda tidak berubah.', 'Kembalikan')) await set({ warna: null, app: '', ikon: null, ikonGambar: null, warnaEditor: null }); }) }, icon('rotate-ccw', 16), 'Kembalikan ke bawaan')].filter(Boolean);
}
/** Kartu pemberitahuan, tampil sampai ditutup atau dicoba. null bila tidak perlu. */
export function kartu(buka) {
  if (state.prefs.kenalGaya || pilihan() || state.prefs.ikon) return null;
  const k = h('div.apk.kenal', { role: 'note' }, h('i', null, icon('palette', 22)), h('span', null, h('b', null, 'Atur tampilan sesuka Anda'), h('small', null, 'Ganti warna tema, nama aplikasi, dan ikonnya.')), h('button.b.emas', { type: 'button', onclick: () => buka() }, 'Atur'),
    btn('x', 'Tutup pemberitahuan', guard(async () => { await setPrefs({ kenalGaya: true }); bus.dispatchEvent(new Event('kenal')); })));
  bus.addEventListener('kenal', () => k.remove()); return k;
}
