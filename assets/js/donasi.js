// Halaman Donasi: tentang ekoffice, pengembang, dukungan, dan daftar aplikasi. Pembayaran diurus halaman donasi pengelola.
import { h, icon, btn, guard, isPhone } from './core.js';
import { Win, find } from './wm.js';

// Bila alamat ini diganti, ganti juga frame-src di index.html
const URL_DONASI = 'https://duit.andrieko.my.id/donasi.php?p=ekoffice';
export const SITUS = 'https://andrieko.my.id/', KODE = 'https://github.com/aeprabowo/office';
const GRUP = [
  ['Membuat dan mengedit', { doc: 'Surat, laporan, dan naskah Word', sheet: 'Tabel, rumus, dan grafik Excel', slide: 'Slide PowerPoint', pdf: 'Isi, tanda tangani, dan baca teks hasil pindaian', board: 'Gambar dan coretan bebas', ebook: 'Baca EPUB, Kindle, DJVU, dan komik; tulis dan ubah file menjadi EPUB', pindai: 'Potret dokumen menjadi PDF dan ambil tulisannya', text: 'Catatan, TXT, dan file kode, dengan tab dan warna' }],
  ['Bantuan menulis', { ai: 'Menulis dan merapikan isi dengan token Anda sendiri', tpl: 'Surat, laporan, dan tabel siap isi' }],
  ['File dan perangkat', { files: 'Folder, pencarian, dan riwayat versi', cloud: 'Google Drive, OneDrive, dan Dropbox milik Anda', move: 'Pindahkan semua file ke komputer atau HP lain', phone: 'Pindai kode untuk membuka di HP' }],
];
const luar = (href, ...x) => h('a.b.emas', { href, target: '_blank', rel: 'noopener' }, ...x);

export function open(apps = []) {
  const ex = find('donasi'); if (ex) return ex.focus();
  const win = new Win({ title: 'Donasi', icon: 'heart', color: '#b83a5b', w: 940, h: 740, key: 'donasi' });
  const back = btn('arrow-left', 'Kembali ke halaman donasi', () => tentang(), 'balik'), tab = h('a.b', { href: URL_DONASI, target: '_blank', rel: 'noopener', title: 'Buka pembayaran di tab baru' }, icon('external-link', 15), 'Tab baru');
  const tampil = apps.filter((a) => !(a.deskOnly && isPhone()) && GRUP.some(([, l]) => l[a.id]));

  function tentang() {
    win.onback = null; win.extra.replaceChildren();
    win.body.replaceChildren(h('div.tentang', { tabIndex: 0, role: 'region', 'aria-label': 'Tentang dan donasi' },
      h('div.tentk', null, h('h1', null, 'Tentang ekoffice'),
        h('p', null, 'ekoffice adalah aplikasi perkantoran untuk komputer dan HP: menulis dokumen, mengolah tabel, membuat presentasi, mengedit PDF, dan membuat ebook. Semuanya berjalan di perangkat Anda, tanpa perlu login. Fitur AI memakai token milik Anda sendiri.'),
        h('div.keping', null, h('span', null, h('b', null, String(tampil.length)), ' aplikasi'), h('span', null, h('b', null, 'Tanpa'), ' login'), h('span', null, h('b', null, 'Bisa'), ' tanpa internet'))),
      h('section.dev', null, h('small', null, 'Pengembang'), h('h2', null, 'Dr. Andri Eko Prabowo, S.Pd., M.Pd.'), h('p', null, 'Dosen Pendidikan Akuntansi, FKIP Universitas Islam Riau'),
        h('p', null, 'Pendidik, penulis, dan pengembang sistem pembelajaran dan riset. ekoffice dibangun sebagai salah satu upaya mencerdaskan kehidupan bangsa dan membangun peradaban manusia.'), luar(SITUS, 'Kunjungi andrieko.my.id', icon('external-link', 15))),
      h('section.kt.pr', null, h('h2', null, 'Prinsip'), h('ul', null, ['Gratis dipakai; token AI dibawa pengguna sendiri.', 'File tersimpan di perangkat Anda, bukan di server.', 'Jumlah pengguna dihitung tanpa identitas, dan bisa dimatikan di Pengaturan > Tentang.', 'Hasil siap pakai: Word, Excel, PowerPoint, PDF, dan EPUB.', 'Data bisa dipindahkan ke komputer atau HP lain kapan saja.'].map((t) => h('li', null, t)))),
      h('section.kt.duk', null, h('div', null, h('h2', null, icon('heart', 21), 'Dukung ekoffice'), h('p', null, 'Semua aplikasi di sini gratis dipakai. Donasi membantu biaya server, domain, dan pengembangan fitur baru. Pembayaran lewat QRIS atau transfer bank.')), h('button.b.emas', { onclick: bayar }, icon('heart', 17), 'Donasi sekarang')),
      GRUP.map(([judul, l]) => { const a = Object.keys(l).map((id) => tampil.find((x) => x.id === id)).filter(Boolean); return h('section.gr', null, h('h2', null, judul, h('small', null, `${a.length} aplikasi`)), h('div', null, a.map((x) => h('button', { onclick: guard(x.run) }, h('i', { style: `--c:${x.color}` }, icon(x.icon, 19)), h('span', null, h('b', null, x.name), h('small', null, l[x.id])))))); }),
      h('p.kaki', null, 'Editor dokumen, spreadsheet, presentasi, papan tulis, PDF, foto, dan video diadaptasi dari proyek Puter (MIT dan AGPL-3.0). Editor teks memakai CodeMirror (MIT). ', h('a', { href: KODE, target: '_blank', rel: 'noopener' }, 'Kode sumber ekoffice'), '.')));
  }
  async function bayar() {
    win.onback = () => { tentang(); return true; }; win.extra.replaceChildren(back);
    const wait = h('p.mut', null, 'Menyiapkan pembayaran…'), box = h('div.donasi', null, wait); win.body.replaceChildren(box);
    if (!navigator.onLine) { box.replaceChildren(h('p', null, 'Donasi memerlukan internet.'), h('button.b', { onclick: bayar }, 'Coba lagi')); return; }
    const m = await import('./bayar.js'), ada = await m.siap(); if (!box.isConnected) return;
    if (ada) { box.className = 'donasi isi'; m.tampil(box, { selesai: tentang, luar: laman }); } else if (window.EkoHP) { tentang(); laman(URL_DONASI); } else bingkai(box, wait);
  }
  // di aplikasi Android dibuka di layar terpisah yang tidak punya akses ke file pengguna
  const laman = (u) => { if (window.EkoHP) window.EkoHP.laman(u, 'Donasi'); else window.open(u, '_blank', 'noopener'); };
  /** Cadangan bila payhub.php belum diatur di server: halaman donasi PayHub di dalam jendela. */
  function bingkai(box, wait) {
    win.extra.replaceChildren(back, tab);
    // tanpa izin mengganti halaman utama, supaya ekoffice dan file yang sedang dibuka tidak tertutup
    box.append(h('iframe', { src: URL_DONASI, title: 'Donasi', sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals', allow: 'payment; clipboard-write', onload: () => wait.remove() }));
  }
  import('./bayar.js').then((m) => m.siap()); // disiapkan lebih dulu supaya tombol donasi langsung menjawab
  tentang();
}
