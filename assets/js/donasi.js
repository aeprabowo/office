// Halaman donasi milik pengelola, ditampilkan di jendela ekoffice. Pembayaran diurus halaman itu sendiri.
import { h, icon } from './core.js';
import { Win, find } from './wm.js';

// Bila alamat ini diganti, ganti juga frame-src di index.html
const URL_DONASI = 'https://duit.andrieko.my.id/donasi.php?p=ekoffice';
export function open() {
  // di aplikasi Android dibuka di layar terpisah yang tidak punya akses ke file pengguna
  if (window.EkoHP) return void EkoHP.laman(URL_DONASI, 'Donasi');
  const ex = find('donasi'); if (ex) return ex.focus();
  const win = new Win({ title: 'Donasi', icon: 'heart', color: '#b83a5b', w: 560, h: 760, key: 'donasi' });
  const wait = h('p.mut', null, 'Memuat halaman donasi…'), box = h('div.donasi', null, wait);
  win.extra.append(h('a.b', { href: URL_DONASI, target: '_blank', rel: 'noopener', title: 'Buka di tab baru' }, icon('external-link', 15), 'Tab baru'));
  win.body.append(box);
  const load = () => {
    if (!navigator.onLine) { box.replaceChildren(h('p', null, 'Halaman donasi memerlukan internet.'), h('button.b', { onclick: load }, 'Coba lagi')); return; }
    // tanpa izin mengganti halaman utama, supaya ekoffice dan file yang sedang dibuka tidak tertutup
    const f = h('iframe', { src: URL_DONASI, title: 'Donasi', sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals', allow: 'payment; clipboard-write', onload: () => wait.remove() });
    box.replaceChildren(wait, f);
  };
  load();
}
