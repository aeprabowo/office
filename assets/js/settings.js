// Pengaturan tampilan, data, dan bantuan membuka di HP.
import { VERSI, h, icon, btn, get, post, state, setPrefs, appName, namaku, bus, guard, toast, dialog, field, size, when, copyText, changed, confirmBox } from './core.js';
import { Win, find } from './wm.js';
import { aiTab } from './ai-settings.js';
import { fontTab } from './fonts.js';
import { clearConfig } from './ai.js';
import { wallDialog, WALLS } from './aksi.js';
import { panel } from './gaya.js';
import { panelLokasi } from './folder.js';
import { baseUrl, qr, sendDialog, moveDialog } from './transfer.js';

/** Latar lama (kawung, parang) diganti songket. */
export const wall = () => ([...WALLS, ['warna'], ['gambar']].some(([k]) => k === state.prefs.wall) ? state.prefs.wall : 'songket');

export function open(name) {
  if (name === 'phone') return phone();
  const ex = find('settings'); if (ex) { ex.focus(); if (name === 'gaya') ex.show(0); if (name === 'ai') ex.show(1); if (name === 'app') ex.show(4); if (name === 'cloud') ex.show(5); if (name === 'lokasi') ex.show(3); if (name === 'tentang') ex.show(6); return; }
  const win = new Win({ title: 'Pengaturan', icon: 'settings', color: '#5c6664', w: 760, h: 560, key: 'settings' });
  const pane = h('div.span');
  const TABS = [['Personalisasi', 'palette', look], ['AI', 'sparkles', () => aiTab(() => show(1))], ['Font', 'type', () => fontTab(() => show(2))], ['Penyimpanan', 'hard-drive', data], ['Aplikasi', 'app-window', app], ['Cloud', 'cloud', async () => (await import('./awan.js')).tab()], ['Tentang', 'info', tentang]];
  const nav = h('nav.fside', null, TABS.map(([l, i, f], k) => h('button', { onclick: () => show(k) }, icon(i), h('span', null, l))));
  const show = guard(async (k) => { [...nav.children].forEach((b, i) => b.classList.toggle('on', i === k)); nav.children[k].scrollIntoView({ block: 'nearest', inline: 'nearest' }); pane.replaceChildren(...(await TABS[k][2]()).filter(Boolean)); });
  win.body.append(h('div.files', null, nav, pane));
  win.show = show;
  show(name === 'ai' ? 1 : name === 'app' ? 4 : name === 'cloud' ? 5 : name === 'lokasi' ? 3 : name === 'tentang' ? 6 : 0);

  async function app() {
    const types = 'Word, Excel, PowerPoint, PDF, EPUB, MOBI, AZW3, DJVU, CBR, CBZ, CSV, HTML, teks, dan .aep', out = [];
    if (window.EkoHP) return [...(await import('./perbarui.js')).panel(), ...await (await import('./unduhan.js')).panel(() => show(4)), h('h3', null, 'Aplikasi default'), h('p', null, `Ketuk file ${types} di HP, pilih ekoffice, lalu pilih "Selalu".`), h('p.mut', null, 'Bila file selalu terbuka di aplikasi lain, buka pengaturan aplikasi itu lalu hapus setelan bawaannya.'), h('button.b.pri', { onclick: guard(async () => (await import('./hp.js')).setDefault()) }, icon('settings', 16), 'Buka pengaturan Android')];
    out.push(...(await import('./baru.js')).panel(() => show(4)), h('h3', null, 'Aplikasi default di komputer ini'), ...(await import('./bawaan.js')).panel(() => show(4)), ...await (await import('./unduhan.js')).panel(() => show(4)));
    const apk = await fetch('ekoffice.apk', { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok && /android|octet/.test(r.headers.get('Content-Type') || '')).catch(() => false);
    if (apk) { const b = await baseUrl(), u = b && new URL('ekoffice.apk', b).href; out.push(h('h3', null, 'Di HP Android'), h('p', null, 'Pasang aplikasinya. Pindai kode ini dengan kamera HP yang tersambung ke WiFi yang sama, atau unduh lalu kirim ke HP.'), u && await qr(u), h('p', null, h('a.b', { href: 'ekoffice.apk', download: 'ekoffice.apk' }, icon('download', 16), 'Unduh ekoffice.apk')), h('p.mut', null, 'Android akan meminta izin memasang aplikasi dari luar Play Store. Data di aplikasi terpisah dari data di browser HP.')); }
    return out;
  }
  async function look() {
    const nm = h('input.f', { value: state.prefs.name || '', placeholder: 'Dipakai di sapaan dan templat', maxLength: 80 });
    const p = state.prefs;
    const set = guard(async (o) => { await setPrefs(o); bus.dispatchEvent(new Event('prefs')); show(0); });
    return [...await panel(() => show(0)), h('h3', null, 'Terang atau gelap'), h('div.seg', null, [['auto', 'Ikut perangkat'], ['light', 'Terang'], ['dark', 'Gelap']].map(([k, l]) => h('button', { class: (p.theme || 'auto') === k ? 'on' : '', onclick: () => set({ theme: k }) }, l))),
      h('h3', null, 'Latar desktop'), h('div.walls', null, WALLS.map(([k, l]) => h('button', { class: wall() === k ? 'on' : '', onclick: () => set({ wall: k }) }, h('i', { 'data-wall': k }), l))), h('button.b', { onclick: guard(async () => { await wallDialog(); show(0); }) }, icon('image', 16), 'Warna atau gambar sendiri'),
      h('h3', null, 'Letak bilah tugas'), h('div.seg', null, [['bawah', 'Bawah'], ['kiri', 'Kiri'], ['kanan', 'Kanan']].map(([k, l]) => h('button', { class: (p.bar || 'bawah') === k ? 'on' : '', onclick: () => set({ bar: k }) }, l))),
      h('label.ck', null, h('input', { type: 'checkbox', checked: !!p.pinTampil, onchange: (e) => set({ pinTampil: e.target.checked }) }), 'Tampilkan pintasan aplikasi di bilah tugas'),
      h('h3', null, 'Bahasa menu editor'), h('div.seg', null, [['id', 'Indonesia'], ['en', 'Inggris']].map(([k, l]) => h('button', { class: (localStorage.getItem('eko-bahasa') === 'en' ? 'en' : 'id') === k ? 'on' : '', onclick: () => { localStorage.setItem('eko-bahasa', k); show(0); toast('Berlaku saat editor dibuka lagi'); } }, l))),
      h('h3', null, 'Nama Anda'), field('Nama', nm), h('button.b', { onclick: guard(async () => { await setPrefs({ name: nm.value.trim() }); changed(); toast('Nama disimpan'); }) }, 'Simpan nama')];
  }
  /** Tentang ekoffice: versi, pembuat, sumber, dan di paling bawah pilihan hitungan pemakaian. */
  async function tentang() {
    const { SITUS, KODE } = await import('./donasi.js');
    const luar = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
    return [h('h3', null, 'Tentang ekoffice'), h('p', null, `Versi ${VERSI.name}`),
      h('p', null, 'Aplikasi perkantoran untuk komputer dan HP: dokumen, spreadsheet, presentasi, PDF, ebook, foto, dan video. Gratis, tanpa login, dan bisa dipakai tanpa internet.'),
      h('h3', null, 'Pengembang'), h('p', null, 'Dr. Andri Eko Prabowo, S.Pd., M.Pd.', h('br'), 'Dosen Pendidikan Akuntansi, FKIP Universitas Islam Riau', h('br'), luar(SITUS, 'andrieko.my.id')),
      h('button.b', { onclick: () => bus.dispatchEvent(new Event('donasi')) }, icon('heart', 16), 'Donasi dan daftar aplikasi'),
      h('h3', null, 'Sumber dan lisensi'), h('p', null, 'Editor dokumen, spreadsheet, presentasi, papan tulis, PDF, foto, dan video diadaptasi dari proyek Puter (MIT dan AGPL-3.0). Editor teks memakai CodeMirror (MIT). ', luar(KODE, 'Kode sumber ekoffice'), '.'),
      h('h3', null, 'Privasi'), h('p', null, 'File dan isi dokumen tersimpan di perangkat ini, bukan di server ekoffice.'),
      h('label.ck', null, h('input', { type: 'checkbox', checked: state.prefs.hitung !== false, onchange: guard(async (e) => { await (await import('./kampanye.js')).aturHitung(e.target.checked); toast(e.target.checked ? 'Hitungan pemakaian dinyalakan' : 'Hitungan pemakaian dimatikan'); }) }), 'Bantu menghitung jumlah pengguna ekoffice'),
      h('p.mut', null, 'Perangkat ini hanya mengirim angka: bahwa ekoffice dibuka hari ini, dan jumlah iklan yang tampil atau diklik. Nama, file, dan isi dokumen tidak pernah dikirim.'),
      h('p.mut', null, 'Bila dimatikan, ekoffice mengirim satu angka terakhir: ada satu perangkat yang mematikan penghitungan, tanpa keterangan siapa. Setelah itu tidak ada hitungan apa pun yang dikirim dari perangkat ini.')];
  }
  async function data() {
    const u = await get('usage'), saved = state.prefs.saved;
    return [...await panelLokasi(() => show(3)), h('h3', null, 'Ruang'), h('p', null, 'Semua file ada di perangkat ini, tanpa akun dan tanpa salinan di server.'),
      h('p', null, `${size(u.used)} terpakai${u.free ? `, sisa ruang sekitar ${size(u.free)}` : ''}.`),
      h('p.mut', null, 'Menghapus data situs di browser akan menghapus file di Beranda. Tiap browser dan tiap alamat (misalnya localhost dan alamat IP) punya data sendiri.'),
      h('h3', null, 'Cadangan dan pindah data'), h('p.mut', null, 'Cadangan berisi file di Beranda. File di folder komputer atau HP tidak ikut, jadi salin foldernya bila perlu. ', saved ? 'Terakhir dicadangkan ' + when(saved).toLowerCase() + '.' : 'Belum pernah dicadangkan.'),
      h('div.srow', null, h('button.b.pri', { onclick: guard(async () => { await sendDialog(); show(3); }) }, icon('upload', 16), 'Kirim atau cadangkan'), h('button.b', { onclick: guard(moveDialog) }, icon('download', 16), 'Terima data')),
      h('h3', null, 'Mulai dari kosong'), h('p.mut', null, 'Hapus seluruh file dan key AI di perangkat ini, misalnya sebelum perangkat dipakai orang lain.'),
      h('button.b.dan', { onclick: guard(async () => {
        if (!await confirmBox('Hapus semua data?', `Semua file di dalam ${appName()}, Sampah, riwayat versi, pengaturan AI, dan perangkat yang terhubung akan hilang dan tidak bisa dikembalikan. File asli di folder komputer atau HP tidak ikut terhapus. Buat cadangan dulu bila masih diperlukan.`, 'Hapus semua', true)) return;
        const all = [...(await get('list', { view: 'folder', dot: true })).items, ...(await get('list', { view: 'trash' })).items].map((n) => n.id);
        await post('trash', { ids: all }); await post('purge', { all: true }); for (const id of Object.keys(await get('folder'))) await post('folder', { id, x: null }); await setPrefs({ pasangan: null, bukti: null, utama: null, tunggu: [] }); clearConfig(); indexedDB.deleteDatabase('eko-unggahan'); localStorage.removeItem('eko-lembaga'); changed(); toast('Semua data di perangkat ini dihapus'); show(3);
      }) }, icon('trash-2', 16), 'Hapus semua data')];
  }
}

async function phone() {
  const u = await baseUrl();
  await dialog({ title: 'Buka di HP', body: h('div.phone', null,
    !u ? h('p.derr', null, 'Alamat jaringan komputer ini tidak ditemukan. Sambungkan komputer ke WiFi atau LAN dulu.') : await qr(u),
    u && h('div.srow', null, h('input.f', { value: u, readOnly: true, 'aria-label': 'Alamat' }), btn('copy', 'Salin alamat', () => copyText(u))),
    h('ol', null, h('li', null, 'Sambungkan HP ke WiFi yang sama dengan komputer ini.'), h('li', null, 'Arahkan kamera HP ke kode di atas. HP mulai dengan ruang kerja kosong.'), h('li', null, 'Di menu browser HP, pilih "Tambahkan ke layar utama" supaya ada ikonnya.'), h('li', null, 'Untuk membawa file Anda ke HP, pakai Pindah data. Di iPhone, lakukan dari ikon di layar utama dan ketik kodenya.')),
    h('p.mut', null, 'Tidak terbuka? Izinkan Apache HTTP Server di Windows Firewall untuk jaringan pribadi.')), buttons: [{ label: 'Selesai' }] });
}
