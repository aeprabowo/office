// Pembaruan otomatis ekoffice di komputer (browser atau aplikasi yang dipasang dari browser). HP memakai perbarui.js.
// sw.js mengunduh versi baru di belakang. Versi itu dipakai saat tidak ada yang terbuka, atau saat pengguna menekan Perbarui.
import { VERSI, h, icon, state, setPrefs, get, toast, guard, bus, layers } from './core.js';
import { windows, tutupSemua, kunciFile } from './wm.js';
import { openNode } from './apps.js';

const SW = !window.EkoHP && navigator.serviceWorker, JEDA = 30 * 6e4, KUNCI = 'eko-lanjut';
let reg, baru = null, punya = false, diam = false, jalan = false, last = 0, gerak = Date.now(), lepas = null;
const kabar = () => bus.dispatchEvent(new Event('baru'));
/** Versi yang dibawa sebuah service worker, atau null untuk ekoffice 4.10 ke bawah. */
const tanya = (w) => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = (e) => ok(e.data); setTimeout(ok, 2500, null); w.postMessage('versi', [c.port2]); });

async function siap(w) {
  const v = await tanya(w), kini = SW.controller ? await tanya(SW.controller) : null; if (!v || w.state === 'redundant' || kini?.tanda === v.tanda) return;
  if (!kini && v.code === VERSI.code) { diam = true; w.postMessage('pakai'); return; } // halaman ini sudah versi baru, tinggal pengurusnya yang diganti
  baru = { ...v, w }; kabar();
  if (windows.length) toast(`ekoffice ${v.name} siap dipakai. Dokumen yang terbuka disimpan dulu, lalu dibuka lagi.`, { long: true, action: 'Perbarui', run: terapkan });
  else if (performance.now() < 45000) otomatis(true); // baru dimuat ulang: pengguna mengharapkan versi terbaru
}
const pantau = (w) => { if (!w) return; if (w.state === 'installed') siap(w); else w.addEventListener('statechange', () => { if (w.state === 'installed' && SW.controller) siap(w); }); };

/** Simpan dan tutup semua jendela, catat file yang terbuka, lalu muat ulang dengan versi baru. */
async function rapikan() {
  const l = kunciFile().map((k) => k.slice(1)); if (!await tutupSemua()) return false;
  sessionStorage.setItem(KUNCI, JSON.stringify({ l, code: VERSI.code })); return true;
}
export const terapkan = guard(async () => {
  if (!baru || jalan) return; jalan = true;
  try {
    if (!await rapikan()) return toast('Pembaruan ditunda karena masih ada file yang belum bisa ditutup.', { error: true });
    baru.w.postMessage('pakai'); await new Promise((ok) => setTimeout(ok, 10000)); location.reload(); // biasanya sudah dimuat ulang oleh controllerchange
  } finally { jalan = false; }
});
/** Dipakai sendiri bila tidak ada jendela, dialog, atau tab lain yang sedang bekerja. */
function otomatis(segera) {
  if (!baru || jalan || windows.length || layers.length || (!segera && !document.hidden && Date.now() - gerak < 20000)) return;
  if (navigator.locks) navigator.locks.request('eko-kerja', { ifAvailable: true }, (l) => (l && !windows.length ? void terapkan() : null)); else terapkan();
}
/** Tandai tab yang sedang membuka jendela, supaya tab lain tidak memuat ulang semuanya. */
function tandai() {
  if (!navigator.locks) return; if (windows.length && !lepas) { let f; const p = new Promise((ok) => { f = ok; }); lepas = f; navigator.locks.request('eko-kerja', { mode: 'shared' }, () => p); } else if (!windows.length && lepas) { lepas(); lepas = null; }
}
async function periksa(paksa) {
  if (!reg || (!paksa && (!navigator.onLine || Date.now() - last < 3e5))) return; last = Date.now(); await reg.update();
}
const diamkan = () => periksa().catch((e) => console.info('pembaruan', e.message));

export async function start() {
  const lihat = state.prefs.versi; if (lihat !== VERSI.code) { await setPrefs({ versi: VERSI.code }); if (lihat && lihat < VERSI.code) toast(`ekoffice sudah diperbarui ke versi ${VERSI.name}.`, { long: true }); }
  try { const o = JSON.parse(sessionStorage.getItem(KUNCI)); sessionStorage.removeItem(KUNCI); for (const id of o?.l || []) { const n = (await get('info', { id }).catch(() => null))?.node; if (n && !n.trashed) await guard(openNode)(n); } } catch (e) { console.error(e); }
  if (!SW) return; // hanya ada di https atau localhost
  punya = !!SW.controller; bus.addEventListener('windows', tandai); tandai();
  SW.addEventListener('controllerchange', async () => { if (!punya) { punya = true; return; } if (diam) { diam = false; return; } if (jalan || await rapikan()) location.reload(); else toast('Versi baru ekoffice sudah aktif. Simpan pekerjaan Anda, lalu muat ulang halaman ini.', { sticky: true, action: 'Muat ulang', run: () => location.reload() }); });
  for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, () => { gerak = Date.now(); }, { capture: true, passive: true });
  try { reg = await SW.register('sw.js', { updateViaCache: 'none' }); } catch (e) { return console.info('pembaruan', e.message); }
  if (!reg) return; reg.addEventListener('updatefound', () => pantau(reg.installing)); if (reg.waiting && SW.controller) siap(reg.waiting); else pantau(reg.installing);
  last = Date.now(); setInterval(diamkan, JEDA); setInterval(() => otomatis(), 5000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) otomatis(); else diamkan(); }); addEventListener('online', diamkan);
}
/** Tombol di bilah atas, tampil hanya bila versi baru sudah siap. */
export const tombol = () => { const t = h('button.pasang', { onclick: terapkan }), atur = () => { t.hidden = !baru; if (baru) { t.title = `ekoffice ${baru.name} siap dipakai. Dokumen yang terbuka disimpan dulu, lalu dibuka lagi.`; t.replaceChildren(icon('rotate-cw', 15), `Perbarui ke ${baru.name}`); } }; bus.addEventListener('baru', atur); atur(); return t; };
/** Isi Pengaturan > Aplikasi di komputer. */
export function panel(segarkan) {
  const out = h('p.mut', { role: 'status' }), b = h('button.b' + (baru ? '.pri' : ''), { onclick: guard(async () => {
    if (baru) return terapkan(); b.disabled = true; out.textContent = 'Memeriksa…';
    try {
      await periksa(true); const w = reg.installing; if (w) { out.textContent = 'Versi baru ditemukan. Sedang diunduh…'; await new Promise((ok) => { w.addEventListener('statechange', () => { if (w.state !== 'installing') ok(); }); }); }
      for (let i = 0; i < 20 && reg.waiting && !baru; i++) await new Promise((ok) => setTimeout(ok, 250));
      if (baru) return segarkan(); out.textContent = w?.state === 'redundant' ? 'Versi baru belum bisa diunduh lengkap. Akan dicoba lagi otomatis.' : `Ini sudah versi terbaru (${VERSI.name}).`;
    } catch (e) { console.info('pembaruan', e.message); out.textContent = navigator.onLine ? 'Pembaruan belum bisa diperiksa. Coba lagi nanti.' : 'Pemeriksaan memerlukan internet.'; } finally { b.disabled = false; }
  }) }, icon('rotate-cw', 16), baru ? `Perbarui ke ${baru.name}` : 'Periksa pembaruan');
  return [h('h3', null, 'Pembaruan'), h('p', null, `Versi yang dipakai: ${VERSI.name}`), h('p.mut', null, !reg ? 'Di browser atau alamat ini, versi terbaru dipakai setiap kali halaman dimuat ulang.' : 'ekoffice memperbarui diri sendiri, jadi tidak perlu dicopot dan dipasang lagi. Versi baru dipakai saat tidak ada dokumen yang terbuka.'),
    baru && h('p', null, `Versi ${baru.name} siap dipakai. Dokumen yang terbuka disimpan dulu, lalu dibuka lagi.`), reg && h('div.srow', null, b), out];
}
