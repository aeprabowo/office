// Memasang ekoffice sebagai aplikasi di komputer, lewat browser.
import { logo } from './gaya.js';
import { h, icon, btn, namaku, state, setPrefs, bus, guard, toast, dialog, copyText } from './core.js';

const UA = navigator.userAgent, android = /Android/i.test(UA), sentuh = navigator.maxTouchPoints > 1;
export const terbuka = () => ['standalone', 'window-controls-overlay', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
/** true bila pemasangan perlu ditawarkan. Di HP Android yang ditawarkan adalah APK. */
export const perlu = () => !window.EkoHP && !android && !terbuka() && !state.prefs.pwa;
const kabar = () => bus.dispatchEvent(new Event('install'));

addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.install = e; if (state.prefs?.pwa) setPrefs({ pwa: false }).then(kabar); else kabar(); }); // muncul lagi berarti aplikasinya sudah dicopot
addEventListener('appinstalled', () => { state.install = null; toast(`${namaku()} sudah terpasang. Cari ikonnya di desktop atau di daftar aplikasi komputer ini.`, { long: true, action: 'Jadikan default', run: () => import('./settings.js').then((m) => m.open('app')) }); setPrefs({ pwa: true }).then(kabar); });

function langkah() {
  if (!window.isSecureContext) return [`Alamat ini memakai http biasa, jadi browser tidak mengizinkan pemasangan. Buka ${namaku()} lewat alamat https.`];
  if (/Edg\//.test(UA)) return ['Klik tombol tiga titik (…) di kanan atas Edge.', 'Pilih Aplikasi. Bila tidak ada, buka Alat lainnya dulu.', 'Pilih Instal situs ini sebagai aplikasi, lalu klik Instal.'];
  if (/Firefox\//.test(UA)) return [`Salin alamat ${namaku()} dengan tombol di bawah.`, 'Buka Chrome atau Edge, lalu tempel alamatnya.', 'Klik tombol Pasang di sana.'];
  if (/Chrome\//.test(UA)) return ['Klik tombol tiga titik (⋮) di kanan atas browser.', 'Pilih Transmisikan, simpan, dan bagikan.', 'Pilih Instal halaman sebagai aplikasi, lalu klik Instal.'];
  if (/Macintosh/.test(UA) && !sentuh) return ['Di Safari, buka menu File di bagian atas layar.', 'Pilih Tambahkan ke Dock, lalu klik Tambah.'];
  return ['Ketuk tombol Bagikan di browser.', 'Pilih Tambah ke Layar Utama, lalu ketuk Tambah.'];
}
export const pasang = guard(async () => {
  const e = state.install;
  if (e) { state.install = null; await e.prompt(); await e.userChoice; return; }
  const l = langkah();
  const v = await dialog({ title: `Pasang ${namaku()} di komputer ini`, body: h('div', null, h('p', null, l.length > 1 ? 'Browser ini perlu beberapa langkah:' : l[0]), l.length > 1 && h('ol.langkah', null, l.map((x) => h('li', null, x))), h('p.mut', null, `Bila ${namaku()} sudah pernah dipasang, buka dari ikonnya di desktop atau daftar aplikasi.`)),
    buttons: [{ label: 'Sudah terpasang', value: 'sudah' }, /Firefox\//.test(UA) ? { label: 'Salin alamat', value: 'salin', primary: true } : { label: 'Mengerti', value: true, primary: true }] });
  if (v === 'salin') await copyText(location.href.replace(/#.*$/, '')); else if (v === 'sudah') { await setPrefs({ pwa: true }); kabar(); }
});
/** Kartu di menu utama. */
export const kartu = (tutup) => h('div.apk', null, logo('ikonku', true), h('span', null, h('b', null, `Pasang ${namaku()} di komputer ini`), h('small', null, 'Gratis. Dibuka dari ikon di desktop, bisa tanpa internet.')), h('button.b.emas', { onclick: () => { tutup(); pasang(); } }, icon('download', 17), 'Pasang'));
/** Tombol di bilah atas. */
export const tombol = () => { const t = h('button.pasang', { title: `Pasang ${namaku()} di komputer ini`, onclick: pasang }, icon('download', 15), 'Pasang di komputer'), atur = () => { t.hidden = !perlu(); }; bus.addEventListener('install', atur); atur(); return t; };
