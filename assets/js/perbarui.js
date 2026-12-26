// Pembaruan aplikasi Android: periksa versi.json di alamat web ekoffice, unduh, lalu pasang.
import { SITUS, h, icon, state, setPrefs, toast, guard, confirmBox, field, size } from './core.js';
import { tutupSemua } from './wm.js';
import { version, unmetered, getJson, fetchUpdate, install } from './hp.js';

const JEDA = 6 * 36e5, HARI = 864e5;
const alamat = () => state.prefs.upd || SITUS;
const rapi = (s) => { const u = new URL(String(s).trim().replace(/^(?!\w+:\/\/)/, 'https://')); if (u.protocol !== 'https:') throw new Error('Alamat pembaruan harus https.'); return (u.origin + u.pathname).replace(/index\.html$/, '').replace(/\/*$/, '/'); };
let note, busy = false, last = 0;

/** Versi baru yang tersedia, atau null. Alamat web yang pindah diikuti satu kali. */
async function cek() {
  let base = alamat(), v = await getJson(`${base}versi.json?t=${Date.now()}`);
  if (v.pindah) { const b = rapi(v.pindah); v = await getJson(`${b}versi.json?t=${Date.now()}`); base = b; if (Number.isInteger(v.code)) await setPrefs({ upd: b }); }
  if (!Number.isInteger(v.code) || !Number.isInteger(v.size) || v.size <= 0 || !/^[0-9a-f]{64}$/i.test(v.sha256)) throw new Error('Keterangan versi di server tidak lengkap.');
  return v.code > version().code ? { ...v, name: String(v.name).slice(0, 20), url: base + 'ekoffice.apk' } : null;
}
const unduh = (v, step = () => {}) => fetchUpdate(v.url, v, step);

/** Unduh bila perlu, simpan dan tutup semua jendela, lalu serahkan ke Android. */
const jalankan = guard(async (v) => {
  if (busy) return toast('Pembaruan sedang diunduh. Tunggu sebentar.'); busy = true; note?.close(); const t = toast('Menyiapkan pembaruan…', { sticky: true });
  try {
    await unduh(v, (n) => t.text(`Mengunduh ekoffice ${v.name}: ${n}%`)); t.close();
    if (!await confirmBox('Pasang sekarang?', `File yang terbuka disimpan dan ditutup dulu. ekoffice ${v.name} lalu dipasang dan aplikasi tertutup sendiri. Buka lagi dari ikonnya. File Anda tetap ada.`, 'Pasang')) return;
    if (!await tutupSemua()) return toast('Pembaruan ditunda karena masih ada file yang belum bisa ditutup.', { error: true });
    await install(v);
  } finally { busy = false; t.close(); }
});
async function periksa() {
  if (busy || !navigator.onLine || Date.now() - last < JEDA) return; last = Date.now();
  let v, siap = false; try { v = await cek(); } catch (e) { last = Date.now() - JEDA + 6e5; return console.info('pembaruan', e.message); } // tanpa internet atau server mati: diam, coba lagi 10 menit kemudian
  if (!v) return;
  if (state.prefs.updWifi !== false && unmetered()) { busy = true; try { await unduh(v); siap = true; } catch (e) { console.info('pembaruan', e.message); } finally { busy = false; } }
  const s = state.prefs.updAsk; if (s?.code === v.code && s.siap === siap && Date.now() - s.at < HARI) return; // cukup sekali sehari
  await setPrefs({ updAsk: { code: v.code, siap, at: Date.now() } }); note?.close();
  note = toast(siap ? `ekoffice ${v.name} siap dipasang.` : `ekoffice ${v.name} tersedia (${size(v.size)}).`, { long: true, action: siap ? 'Pasang' : 'Perbarui', run: () => jalankan(v) });
}
/** Dipanggil bila berkas di server bukan pasangan versi ini. */
export async function tawarkan() { const v = await cek(); if (v) return jalankan(v); throw new Error('Server belum menyediakan versi baru. Coba lagi beberapa menit lagi.'); }
export async function start() {
  const v = version(), old = state.prefs.updSeen; if (old !== v.code) { await setPrefs({ updSeen: v.code }); if (old) toast(`ekoffice sudah diperbarui ke versi ${v.name}.`); }
  setTimeout(periksa, 4000); setInterval(periksa, 6e5);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) periksa(); }); addEventListener('online', periksa);
}
/** Isi Pengaturan > Aplikasi di HP. */
export function panel() {
  const out = h('p.mut', { role: 'status' }), a = h('input.f', { value: alamat(), type: 'url', inputMode: 'url', autocapitalize: 'off' });
  const cekBtn = h('button.b.pri', { onclick: async () => {
    cekBtn.disabled = true; out.textContent = 'Memeriksa…';
    try { const v = await cek(); if (v) { out.textContent = `Versi ${v.name} tersedia (${size(v.size)}).`; jalankan(v); } else out.textContent = 'Ini sudah versi terbaru.'; }
    catch (e) { console.info('pembaruan', e.message); out.textContent = navigator.onLine ? 'Pembaruan belum bisa diperiksa. Pastikan alamat web ekoffice benar dan bisa dibuka.' : 'Pemeriksaan memerlukan internet.'; } finally { cekBtn.disabled = false; }
  } }, icon('rotate-cw', 16), 'Periksa pembaruan');
  return [h('h3', null, 'Pembaruan'), h('p', null, `Versi terpasang: ${version().name}`), h('div.srow', null, cekBtn), out,
    h('label.ck', null, h('input', { type: 'checkbox', checked: state.prefs.updWifi !== false, onchange: guard((e) => setPrefs({ updWifi: e.target.checked })) }), 'Unduh otomatis lewat WiFi'),
    field('Alamat web ekoffice', a), h('button.b', { onclick: guard(async () => { const u = a.value.trim() ? rapi(a.value) : SITUS; a.value = u; await setPrefs({ upd: u === SITUS ? '' : u }); toast('Alamat pembaruan disimpan'); }) }, 'Simpan alamat')];
}
