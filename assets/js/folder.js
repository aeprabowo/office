// Folder asli di komputer atau HP: isinya ditampilkan, dibuka, disimpan, dan dihapus langsung di tempatnya.
// Komputer: File System Access (Chrome, Edge) setelah pengguna memilih folder sekali. Android: lewat aplikasi ekoffice (Jembatan.java).
import { appName, h, icon, dialog, toast, get, post, state, setPrefs, changed, createFile, read, guard, splitExt, confirmBox, promptBox, size, when } from './core.js';
import { KINDS, kindOf, label } from './types.js';
import { find } from './wm.js';
import { pendek } from './store.js';
import { openWith } from './aksi.js';
import { jadiEbook, pilihan, ubah } from './buku.js';

const HP = !!window.EkoHP, hp = () => import('./hp.js');
export const PERANGKAT = HP || /Android|iPhone|iPad/.test(navigator.userAgent) ? 'HP' : 'komputer';
export const ada = () => HP ? !!window.EkoHP.folder : !!window.showDirectoryPicker;
/** Jenis file yang bisa dibuka ekoffice. */
export const didukung = (n) => n.kind === 'folder' || !!KINDS[kindOf({ ...n, to: undefined })].app;
const bersih = (s) => { s = pendek(String(s ?? '').replace(/[\x00-\x1f\x7f/\\:*?"<>|]+/g, ' ').trim().replace(/[ .]+$/, '')); if (!s) throw new Error('Nama tidak boleh kosong.'); return s; };
const pesan = (e) => { if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return new Error(`Izin membuka folder ini belum diberikan.`); if (e.name === 'NotFoundError') return new Error('File atau folder ini sudah tidak ada. Mungkin dipindahkan atau diganti namanya.'); if (e.name === 'NoModificationAllowedError') return new Error('File ini sedang dipakai aplikasi lain.'); return e; };
const coba = (f) => async (...a) => { try { return await f(...a); } catch (e) { throw pesan(e); } };

/* ---------- daftar folder yang dihubungkan ---------- */
export async function akar() {
  if (HP) {
    const l = (await (await hp()).folder('akar')).map((x) => ({ id: x.path, name: x.name, kind: 'folder', path: x.path, dev: true, akar: true, icon: x.icon })), u = state.prefs.utama;
    if (u && l.length && !l.some((x) => x.id === u)) l.unshift(folderHP(u)); return l; // folder penyimpanan pilihan tampil paling atas
  }
  return Object.entries(await get('folder')).map(([id, x]) => ({ id, name: x.name, kind: 'folder', handle: x.handle, dev: true, akar: true })).sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }));
}
const folderHP = (path) => ({ id: path, name: path.split('/').pop(), kind: 'folder', path, dev: true, akar: true, icon: 'save' });
/** Minta izin. Harus dipanggil dari klik pengguna. */
export async function izin(d, tanya = true) {
  if (HP) { const H = await hp(); return H.izinFolder(tanya); }
  if (await d.handle.queryPermission({ mode: 'readwrite' }) === 'granted') return true;
  return tanya && await d.handle.requestPermission({ mode: 'readwrite' }) === 'granted';
}
/** Browser menolak folder pribadi dan sistem, dan juga setiap folder atau drive yang memuatnya. */
export const ATURAN = 'Browser menolak folder utama seperti Dokumen, Unduhan, dan Desktop. Drive seperti C: atau D: juga ditolak bila salah satu folder itu, folder Windows, atau program ada di dalamnya. Pilih folder di dalam drive, misalnya D: › Kantor.';
const bantuan = () => dialog({ title: 'Browser menolak foldernya?', body: h('div', null, h('p', null, 'Bila muncul pesan bahwa foldernya tidak bisa dibuka karena berisi file sistem, itu aturan keamanan Chrome dan Edge. File Anda tidak rusak, dan aturan ini tidak bisa dimatikan dari ' + appName() + '.'), h('p.mut', null, ATURAN), h('ol.langkah', null, h('li', null, 'Klik Pilih folder lagi, lalu buka drive-nya, misalnya D:.'), h('li', null, 'Klik satu kali folder di dalamnya, atau klik kanan › Baru › Folder untuk membuat yang baru, misalnya Kantor.'), h('li', null, 'Klik Pilih Folder, lalu Izinkan.')), h('p.mut', null, 'Perlu lebih dari satu folder? Tambahkan satu per satu. Semuanya diingat.')), buttons: [{ label: 'Tutup' }, { label: 'Pilih folder lagi', value: true, primary: true }] });
export async function tambah() {
  let handle; try { handle = await window.showDirectoryPicker({ mode: 'readwrite', id: 'folder' }); } catch (e) { if (e.name !== 'AbortError') throw pesan(e); if (PERANGKAT === 'HP') return null; // penolakan browser dan tombol Batal terlihat sama dari sini
    return await new Promise((ok) => { const t = setTimeout(ok, 15000, null); toast('Belum ada folder yang dipilih. Ditolak browser?', { long: true, action: 'Lihat caranya', run: () => { clearTimeout(t); bantuan().then((v) => (v ? tambah() : null)).then(ok, (x) => { ok(null); toast(x.message, { error: true }); }); } }); }); }
  for (const r of await akar()) if (await r.handle.isSameEntry(handle)) return r;
  const id = crypto.randomUUID(); await post('folder', { id, x: { name: handle.name || 'Drive', handle } }); changed();
  return (await akar()).find((r) => r.id === id);
}
export async function lepas(d) { await post('folder', { id: d.id, x: null }); if (state.prefs.utama === d.id) await setPrefs({ utama: null }); changed(); }

/* ---------- isi folder ---------- */
const anak = (d, x) => ({ id: d.id + '/' + x.name, name: x.name, kind: x.kind, size: x.size || 0, updated: x.updated || 0, dev: true, induk: d, handle: x.handle, path: HP ? d.path.replace(/\/$/, '') + '/' + x.name : undefined });
/** Isi satu folder. semua: tampilkan juga file yang tidak didukung. Hasilnya { items, lain } dengan lain = jumlah file yang disembunyikan. */
export const isi = coba(async (d, semua) => {
  const l = []; let lain = 0; const terima = (x) => (x.name[0] === '.' || x.name === 'desktop.ini' || /^~\$/.test(x.name) || x.name === '$RECYCLE.BIN' || x.name === 'System Volume Information' ? false : semua || didukung(x) || (lain++, false));
  if (HP) { for (const x of await (await hp()).folder('isi', d.path)) if (terima(x)) l.push(anak(d, x)); return { items: l, lain }; }
  const raw = []; for await (const handle of d.handle.values()) { const x = { name: handle.name, kind: handle.kind === 'directory' ? 'folder' : 'file', handle }; if (terima(x)) raw.push(x); }
  for (let i = 0; i < raw.length; i += 50) await Promise.all(raw.slice(i, i + 50).map(async (x) => { if (x.kind === 'file') try { const f = await x.handle.getFile(); x.size = f.size; x.updated = Math.floor(f.lastModified / 1000); } catch { return; /* baru saja dihapus atau dikunci */ } l.push(anak(d, x)); }));
  return { items: l, lain };
});
/** Cari nama file di folder ini dan semua isinya. henti(): true bila pencarian tidak diperlukan lagi. */
export async function cari(d, q, henti) {
  const out = [], antre = [d], t = Date.now(); q = q.toLowerCase();
  while (antre.length && out.length < 200 && Date.now() - t < 10000 && !henti()) { const x = antre.shift(); let r; try { r = await isi(x); } catch { continue; } for (const n of r.items) { if (n.name.toLowerCase().includes(q)) out.push(n); if (n.kind === 'folder') antre.push(n); } }
  return out;
}
const letak = (n) => { const l = []; for (let c = n.induk; c; c = c.induk) l.unshift(c.name); return l.join(' › '); };
const uri = (path) => 'file://' + path.split('/').map(encodeURIComponent).join('/');
export const ambil = coba(async (n) => { if (!HP) return n.handle.getFile(); const b = await (await hp()).current(uri(n.path)); if (!b) throw new Error('File ini tidak bisa dibaca. Mungkin sudah dipindahkan.'); return b; });

export async function buka(n, app) {
  const f = await ambil(n), A = await import('./asal.js');
  await A.openOuter(HP ? { name: n.name, blob: f, uri: uri(n.path), write: true, keep: true } : { name: n.name, blob: f, handle: n.handle, dir: n.induk?.handle, at: f.lastModified }, app);
}
async function namaKosong(d, name) {
  const pakai = new Set((await isi(d, true)).items.map((x) => x.name.toLowerCase())), i = name.lastIndexOf('.'), [b, x] = i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ''];
  let t = name; for (let k = 2; pakai.has(t.toLowerCase()); k++) t = `${b} (${k})${x}`; return t;
}
/** Buat file baru di folder ini. Nama yang sudah dipakai diberi nomor, jadi tidak ada yang tertimpa. */
export const tulis = coba(async (d, name, blob) => {
  name = await namaKosong(d, bersih(name));
  if (HP) { await (await hp()).tulisBaru(d.path, name, blob); return anak(d, { name, kind: 'file', size: blob.size, updated: Date.now() / 1000 }); }
  const handle = await d.handle.getFileHandle(name, { create: true }), w = await handle.createWritable(); try { await w.write(blob); await w.close(); } catch (e) { await w.abort().catch(() => {}); await d.handle.removeEntry(name).catch(() => {}); throw e; }
  return anak(d, { name, kind: 'file', handle, size: blob.size, updated: Date.now() / 1000 });
});
export const folderBaru = coba(async (d) => { const v = await promptBox('Nama folder baru', 'Folder baru', 'Buat'); if (!v) return; const name = await namaKosong(d, bersih(v)); if (HP) await (await hp()).folder('buat', d.path, name); else await d.handle.getDirectoryHandle(name, { create: true }); changed(); });

/** Tautan ke salinan kerja di ekoffice bila file ini pernah dibuka: [id, tautan]. */
async function salinan(n) { for (const [id, l] of Object.entries(await get('asal'))) if (HP ? l.uri === uri(n.path) : l.handle && await n.handle.isSameEntry(l.handle).catch(() => false)) { const x = (await get('info', { id }).catch(() => null))?.node; if (x) return [id, l, x]; } return null; }
export const gantiNama = coba(async (n) => {
  const [b, x] = splitExt(n.name), v = await promptBox('Ganti nama', n.name, 'Simpan', x && n.kind !== 'folder' ? b.length : undefined); if (!v || v === n.name) return;
  const name = bersih(v), s = await salinan(n); if (s && find('f' + s[0])) throw new Error('File ini sedang terbuka. Tutup dulu, lalu ganti namanya.');
  if ((await isi(n.induk, true)).items.some((y) => y.name.toLowerCase() === name.toLowerCase() && y.name !== n.name)) throw new Error(`Sudah ada "${name}" di folder ini.`);
  if (HP) await (await hp()).folder('nama', n.path, name);
  else { if (!n.handle.move) throw new Error('Browser ini belum bisa mengganti nama file di komputer. Perbarui Chrome atau Edge.'); await n.handle.move(name); }
  if (s) { const A = await import('./asal.js'), y = anak(n.induk, { name, kind: 'file' }), r = await post('rename', { id: s[0], name }); await A.link({ ...s[2], ...r.node }, { ...s[1], name, ...(HP ? { uri: uri(y.path) } : { handle: await n.induk.handle.getFileHandle(name) }) }); }
  changed();
});

/* ---------- hapus file asli ---------- */
const bukaSampah = guard(async () => (await import('./files.js')).openFiles({ view: 'trash' }));
const buang = async (n) => { if (HP) await (await hp()).folder('hapus', n.path); else await n.induk.handle.removeEntry(n.name); };
/** Simpan dulu salinannya di Sampah ekoffice beserta tempat asalnya, baru hapus file aslinya. */
async function amankan(name, blob, dulu) { const x = await createFile(null, name, new Blob([await blob.arrayBuffer()])); await post('dulu', { id: x.id, x: { nama: name, ...dulu } }); await post('trash', { ids: [x.id] }); return x; }
const asalnya = (d) => ({ tempat: letak({ induk: d }), folder: d.name, ...(HP ? { path: d.path } : { dir: d.handle }) });
/** Kembalikan isi Sampah: file dari folder perangkat ke foldernya, yang lain ke tempatnya di ekoffice. */
export async function pulihkan(ns) {
  const dulu = await get('dulu'), asal = await get('asal'), ke = new Set(), gagal = []; let n1 = 0;
  const isi = new Set((await get('list', { view: 'trash' })).items.map((n) => n.id)); ns = ns.filter((n) => isi.has(n.id)); if (!ns.length) return toast('File ini sudah tidak ada di Sampah. Mungkin sudah dipulihkan.');
  for (const n of ns) {
    const x = dulu[n.id];
    if (x && (x.dir || x.path)) try {
      const d = { id: x.path || x.folder, name: x.folder, kind: 'folder', handle: x.dir, path: x.path };
      if (!await izin(d)) throw new Error('Izin membuka folder belum diberikan.');
      const { blob } = await read(n.id), f = await tulis(d, x.nama || n.name, blob); if ((await ambil(f)).size !== blob.size) { await buang({ ...f, induk: d }).catch(() => {}); throw new Error('Salinannya tidak utuh.'); }
      await post('purge', { ids: [n.id] }); ke.add(`folder "${x.tempat}" di ${PERANGKAT}`); n1++; continue;
    } catch (e) { console.error(e); gagal.push([x, pesan(e)]); }
    await post('restore', { ids: [n.id] }); await post('dulu', { id: n.id, x: null }); n1++;
    const p = n.parent && !asal[n.id] ? (await get('info', { id: (await get('info', { id: n.id })).node.parent || '-' }).catch(() => null))?.node : null;
    ke.add(asal[n.id] ? 'daftar Terbaru. File aslinya tetap di tempatnya' : p ? `folder "${p.name}" di ${appName()}` : `Beranda ${appName()}`);
  }
  changed(); const apa = ns.length === 1 ? `"${label(ns[0])}"` : `${n1} item`;
  toast(gagal.length ? `Folder "${gagal[0][0].folder}" tidak bisa ditulis (${gagal[0][1].message.replace(/\.$/, '')}), jadi ${ns.length === 1 ? apa : gagal.length + ' file'} dikembalikan ke Beranda ${appName()}.` : `${apa} dikembalikan ke ${[...ke].join(' dan ')}.`, { long: true });
}
export const hapus = coba(async (ns) => {
  const l = ns.filter((n) => n.kind === 'file'), dir = ns.filter((n) => n.kind === 'folder');
  for (const d of dir) if ((await isi(d, true)).items.length) throw new Error(`Folder "${d.name}" masih ada isinya. Hapus isinya dulu, atau hapus foldernya lewat ${HP ? 'aplikasi File di HP' : 'File Explorer'}.`);
  for (const n of l) { const s = await salinan(n); if (s && find('f' + s[0])) throw new Error(`"${n.name}" sedang terbuka. Tutup dulu, lalu hapus.`); }
  const apa = ns.length === 1 ? `"${ns[0].name}"` : ns.length + ' item';
  if (!await confirmBox(`Hapus dari ${PERANGKAT}?`, `${apa} akan dihapus dari folder "${ns[0].induk.name}" di ${PERANGKAT} ini${HP ? '' : ', dan tidak masuk Recycle Bin'}.${l.length ? ` Salinannya disimpan di Sampah ${appName()}, jadi masih bisa dikembalikan dari sana.` : ''}`, `Hapus dari ${PERANGKAT}`, true)) return;
  const jejak = [];
  try { for (const n of l) { const s = await salinan(n); jejak.push(await amankan(n.name, await ambil(n), asalnya(n.induk))); await buang(n); if (s) await lupakan(s[0]); } for (const d of dir) await buang(d); } finally { changed(); }
  toast(`${apa} dihapus dari ${PERANGKAT}.${l.length ? ` Salinannya ada di Sampah ${appName()}.` : ''}`, { long: true, ...(jejak.length && { action: 'Kembalikan', run: guard(() => pulihkan(jejak)), lagi: ['Buka Sampah', bukaSampah] }) });
});
/** Buang salinan kerja yang tersembunyi dan tautannya. */
async function lupakan(id) { await post('asal', { id, link: null }); await post('trash', { ids: [id] }); await post('purge', { ids: [id] }); }
/** File yang dibuka dari perangkat dihapus lewat daftar di ekoffice: tanyakan mana yang dihapus. true bila sudah ditangani. */
export async function hapusTerhubung(n) {
  const l = (await get('asal'))[n.id]; if (!l || !(l.handle || l.uri)) return false; if (find('f' + n.id)) throw new Error('File ini sedang terbuka. Tutup dulu, lalu hapus.');
  const bisa = l.handle ? !!l.handle.remove : HP && l.uri.startsWith('file://'), jauh = l.uri?.startsWith('perangkat:'); let f;
  const way = (ic, t, d, v) => h('button', { type: 'button', onclick: () => f.closest('form').done(v) }, icon(ic, 24), h('span', null, h('b', null, t), h('small', null, d)));
  f = h('div.ways', null, way('x', `Hapus dari daftar ${appName()} saja`, `File aslinya tetap ada di ${jauh ? 'perangkat asalnya' : PERANGKAT + ' ini'}.`, 'sini'), bisa && way('trash-2', `Hapus file aslinya dari ${PERANGKAT}`, 'File hilang dari foldernya. Salinannya disimpan di Sampah ' + appName() + ' dan bisa dikembalikan.', 'asli'));
  const v = await dialog({ title: `Hapus "${label(n)}"?`, body: f, buttons: [{ label: 'Batal' }] }); if (!v) return true;
  if (v === 'asli') {
    if (l.handle) { if (await l.handle.queryPermission({ mode: 'readwrite' }) !== 'granted' && await l.handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('Izin ditolak. File tidak dihapus.'); }
    let asli = null; try { asli = l.handle ? await l.handle.getFile() : await (await hp()).current(l.uri); } catch (e) { if (e.name !== 'NotFoundError') throw pesan(e); }
    let x; if (asli) { const p = HP ? decodeURIComponent(l.uri.slice(7)).replace(/\/[^/]*$/, '') : ''; x = await amankan(l.name || n.name, asli, HP ? { path: p, folder: p.split('/').pop(), tempat: p.split('/').pop() } : l.dir ? { dir: l.dir, folder: l.dir.name, tempat: l.dir.name } : {}); try { if (l.handle) await l.handle.remove(); else await (await hp()).folder('hapus', decodeURIComponent(l.uri.slice(7))); } catch (e) { throw pesan(e); } }
    await lupakan(n.id); toast(`"${label(n)}" dihapus dari ${PERANGKAT}.${x ? ` Salinannya ada di Sampah ${appName()}.` : ''}`, { long: true, ...(x && { action: 'Kembalikan', run: guard(() => pulihkan([x])), lagi: ['Buka Sampah', bukaSampah] }) });
  } else {
    // perubahan yang belum sampai ke file asli tidak boleh ikut hilang
    if (l.rev !== (await get('info', { id: n.id })).node.rev) { await post('asal', { id: n.id, link: null }); await post('trash', { ids: [n.id] }); toast('Dihapus dari daftar. Ada perubahan yang belum tersimpan ke file aslinya, jadi salinannya ditaruh di Sampah ' + appName() + '.', { long: true, action: 'Buka Sampah', run: bukaSampah }); } else { await lupakan(n.id); toast(`Dihapus dari daftar. File aslinya tetap ada di ${jauh ? 'perangkat asalnya' : PERANGKAT}.`); }
  }
  changed(); return true;
}

/* ---------- salin, pindah, dan menu ---------- */
export const papan = { l: [], cut: false };
export const tempel = coba(async (d) => {
  const { l, cut } = papan, t = toast(cut ? 'Memindahkan…' : 'Menyalin…', { sticky: true });
  try { for (const n of l) { if (cut && n.induk.id === d.id) continue; const s = cut && await salinan(n); if (s && find('f' + s[0])) throw new Error(`"${n.name}" sedang terbuka. Tutup dulu.`); const f = await ambil(n); const y = await tulis(d, n.name, new Blob([await f.arrayBuffer()])); if (cut) { if ((await ambil(y)).size !== f.size) throw new Error(`"${n.name}" tidak tersalin utuh, jadi yang lama tidak dihapus.`); await buang(n); if (s) await lupakan(s[0]); } } } finally { t.close(); if (cut) papan.l = []; changed(); }
});
export const menuItem = (ns) => {
  const n = ns[0], satu = ns.length === 1, berkas = ns.every((x) => x.kind === 'file'), w = satu && berkas ? openWith(n, (a) => buka(n, a)) : [];
  if (n.akar) return [
    { label: 'Buka', icon: 'folder', run: () => n.masuk() },
    { label: 'Simpan file baru di sini', icon: 'save', on: state.prefs.utama === n.id, run: () => pakai(state.prefs.utama === n.id ? null : n) },
    !HP && { label: 'Lepas dari daftar ini', icon: 'x', run: async () => { await lepas(n); toast(`Folder "${n.name}" tidak ditampilkan lagi. Folder dan isinya tetap ada di komputer.`); } },
  ];
  return [
    { label: 'Buka', icon: n.kind === 'folder' ? 'folder' : 'external-link', run: async () => { if (n.kind === 'folder') return n.masuk(); for (const x of ns.slice(0, 8)) if (x.kind === 'file') await buka(x); } },
    w.length > 0 && { label: 'Buka dengan', icon: 'app-window', sub: w },
    berkas && ns.every((x) => ['image', 'pdf'].includes(kindOf(x))) && { label: satu ? 'Pindai / ambil teks' : 'Satukan di Pindai & OCR', icon: 'scan-text', run: async () => { const f = []; for (const x of ns) f.push(new File([await ambil(x)], x.name)); await (await import('./pindai.js')).buka({ files: f, teks: satu }); } },
    satu && jadiEbook(n) && { label: 'Jadikan ebook (EPUB)', icon: 'book-open', run: async () => { const x = await (await import('./ebook-ubah.js')).toEpub(n); if (x) await buka(x); } },
    satu && ['ebook', 'komik', 'djvu'].includes(kindOf(n)) && { label: 'Ubah ebook menjadi', icon: 'file-output', sub: pilihan(n).map(([k, l]) => ({ label: l, icon: 'file-output', run: () => ubah(n, k) })) }, '-',
    berkas && { label: 'Potong', icon: 'scissors', run: () => { papan.l = ns; papan.cut = true; toast('Buka folder tujuan, lalu pilih Tempel.'); changed(); } },
    berkas && { label: 'Salin', icon: 'copy', run: () => { papan.l = ns; papan.cut = false; toast('Buka folder tujuan, lalu pilih Tempel.'); changed(); } },
    berkas && { label: `Salin ke Beranda ${appName()}`, icon: 'house', run: async () => { for (const x of ns) await createFile(null, x.name, new Blob([await (await ambil(x)).arrayBuffer()])); toast(`Disalin ke Beranda ${appName()}. File aslinya tetap di tempatnya.`); } }, '-',
    { label: `Hapus dari ${PERANGKAT}`, icon: 'trash-2', danger: true, key: 'Del', run: () => hapus(ns) },
    satu && (HP || n.kind === 'file') && { label: 'Ganti nama', icon: 'pencil', key: 'F2', run: () => gantiNama(n) }, '-',
    satu && { label: 'Properti', icon: 'info', run: () => dialog({ title: n.name, body: h('dl.info', null, [['Letak', letak(n)], ['Jenis', KINDS[kindOf(n)].label], n.kind === 'file' && ['Ukuran', size(n.size)], n.updated && ['Diubah', when(n.updated)], ['Tempat', `Folder asli di ${PERANGKAT}`]].filter(Boolean).map(([a, b]) => [h('dt', null, a), h('dd', null, b)])), buttons: [{ label: 'Tutup', primary: true }] }) },
  ];
};
/* ---------- lokasi penyimpanan file baru ---------- */
const terhubung = async (id) => { const l = (await get('asal'))[id]; return !!(l && (l.handle || l.uri)); };
/** true bila file ini tersimpan di folder perangkat, bukan hanya di ekoffice. */
export const diFolder = (n) => terhubung(n.id);
/** Folder pilihan pengguna tanpa memeriksa izinnya, atau null. */
export async function lokasi() { const u = state.prefs.utama; if (!u || !ada()) return null; return HP ? folderHP(u) : (await akar()).find((x) => x.id === u) || null; }
/** Folder untuk file baru, atau null bila file disimpan di Beranda. Harus dipanggil dari klik pengguna. */
export async function utama() {
  const d = await lokasi(); if (!d) { if (state.prefs.utama) await setPrefs({ utama: null }); return null; }
  if (await izin(d, !HP).catch(() => false)) return d; izinkan(d); return null;
}
let tanya; // pemberitahuan izin cukup satu
function izinkan(d) { tanya?.close(); tanya = toast(`Folder "${d.name}" belum diizinkan. File baru disimpan dulu di Beranda ${appName()}, dan dipindahkan ke sana setelah diizinkan.`, { sticky: true, action: 'Izinkan', run: guard(async () => { if (await izin(d)) await susulkan(); else if (!HP) throw new Error('Izin belum diberikan. File tetap aman di Beranda.'); }) }); }
const tunda = async (id) => setPrefs({ tunggu: [...new Set([...(state.prefs.tunggu || []), id])] });
/** File baru sudah tersimpan di ekoffice; salin ke folder pilihan bila ada. Bila gagal, file tetap ada di Beranda dan disusulkan nanti. */
export async function taruh(node, nama) {
  const d = await utama(); if (!d) { if (state.prefs.utama) await tunda(node.id); else tawarkan(); return node; }
  try { const n = await antar(node, d, nama); if (state.prefs.tunggu?.length) susulkan(); return n; }
  catch (e) { console.error(e); await tunda(node.id); toast(`Belum bisa menyimpan ke folder "${d.name}": ${pesan(e).message} File tetap ada di Beranda ${appName()}.`, { error: true, long: true, action: 'Pengaturan', run: () => pengaturan() }); return node; }
}
const pengaturan = guard(async () => (await import('./settings.js')).open('lokasi'));
/** Sekali saja: beri tahu bahwa lokasi penyimpanan bisa dipilih. */
function tawarkan() { if (!ada() || state.prefs.kenalLokasi) return; setPrefs({ kenalLokasi: true }); toast(`File ini tersimpan otomatis di Beranda ${appName()}. File baru juga bisa langsung disimpan di folder ${PERANGKAT}.`, { long: true, action: 'Pilih lokasi', run: pengaturan }); }
/** Tulis satu file ekoffice ke folder d, periksa hasilnya, lalu hubungkan. Isi dan riwayat versinya tetap ada di ekoffice. */
async function antar(node, d, nama = node.name) {
  const A = await import('./asal.js'), { blob } = await read(node.id), f = await tulis(d, nama, blob), hasil = await ambil(f), sum = await A.mark(blob);
  if (hasil.size !== blob.size || (sum && await A.mark(hasil) !== sum)) { await buang(f).catch(() => {}); throw new Error('Salinannya tidak utuh.'); }
  const o = HP ? { uri: uri(f.path) } : { handle: f.handle, dir: d.handle, at: hasil.lastModified };
  await post('move', { ids: [node.id], parent: await A.kotak() }); let n = (await get('info', { id: node.id })).node;
  if (n.name !== f.name) n = (await post('rename', { id: n.id, name: f.name })).node;
  await A.link(n, { ...o, name: f.name, write: true, keep: true, sum }); return n;
}
let sibuk = false;
/** Pindahkan file yang tertunda karena folder belum bisa ditulis. Tidak meminta izin. */
export async function susulkan() {
  const l = state.prefs.tunggu || []; if (!l.length || sibuk) return; const d = await lokasi(); if (!d) return void await setPrefs({ tunggu: [] });
  if (!await izin(d, false).catch(() => false)) return; sibuk = true; let n = 0; const sisa = [];
  try {
    for (const id of l) {
      const x = (await get('info', { id }).catch(() => null))?.node; if (!x || x.trashed || await terhubung(id)) continue;
      if (find('f' + id)) { sisa.push(id); continue; } // sedang terbuka: nanti
      try { await antar(x, d); n++; } catch (e) { console.error(e); sisa.push(id); }
    }
  } finally { sibuk = false; await setPrefs({ tunggu: sisa }); }
  if (n) { tanya?.close(); changed(); toast(`${n} file yang tertunda sudah disimpan di folder "${d.name}".`); }
}
/** Pakai folder d untuk file baru, atau null untuk Beranda. */
export async function pakai(d) {
  await setPrefs({ utama: d ? d.id : null, kenalLokasi: true, ...(d ? {} : { tunggu: [] }) }); tanya?.close(); changed();
  toast(d ? `Mulai sekarang file baru disimpan di folder "${d.name}".` : `Mulai sekarang file baru disimpan di Beranda ${appName()}.`, { long: true });
}
/** Folder bernama nama di dalam d, dibuat bila belum ada. */
async function sub(d, nama) {
  nama = bersih(nama); const x = (await isi(d, true)).items.find((y) => y.kind === 'folder' && y.name.toLowerCase() === nama.toLowerCase()); if (x) return x;
  if (HP) { await (await hp()).folder('buat', d.path, nama); return anak(d, { name: nama, kind: 'folder' }); }
  return anak(d, { name: nama, kind: 'folder', handle: await d.handle.getDirectoryHandle(nama, { create: true }) });
}
/** File biasa di Beranda yang belum ada di folder perangkat. */
async function diBeranda() { const a = await get('asal'); return (await get('list', { view: 'all' })).items.filter((n) => n.kind === 'file' && !n.to && !(a[n.id]?.handle || a[n.id]?.uri)); }
const pindahkan = coba(async (d) => {
  const l = await diBeranda(); if (!l.length) return toast('Tidak ada file di Beranda yang perlu dipindahkan.');
  if (!await confirmBox(`Pindahkan ${l.length} file ke folder "${d.name}"?`, `File ditulis ke folder itu lengkap dengan susunan foldernya, lalu diperiksa. Setelah itu file tidak lagi tampil di Beranda, tetapi di menu File dan Terbaru. Riwayat versinya tetap ada. File yang namanya sudah ada di sana diberi nomor, tidak ditimpa.`, 'Pindahkan')) return;
  if (!await izin(d)) throw new Error('Izin membuka folder ini belum diberikan.');
  const dir = new Map((await get('list', { view: 'all' })).items.filter((n) => n.kind === 'folder').map((n) => [n.id, n])), jadi = new Map(), t = toast('Memindahkan…', { sticky: true }); let n = 0, lewat = 0, salah = '';
  const ke = async (id) => { if (!id || !dir.has(id)) return d; if (!jadi.has(id)) jadi.set(id, await sub(await ke(dir.get(id).parent), dir.get(id).name)); return jadi.get(id); };
  try { for (const x of l) { if (find('f' + x.id)) { lewat++; continue; } try { await antar(x, await ke(x.parent)); t.text(`Memindahkan ${++n} dari ${l.length}…`); } catch (e) { console.error(e); lewat++; salah = pesan(e).message; if (e.name === 'NotAllowedError' || e.name === 'QuotaExceededError') break; } } }
  finally {
    t.close(); const isiLagi = (await get('list', { view: 'all' })).items, kosong = [...jadi.keys()].filter((id) => !isiLagi.some((y) => y.kind === 'file' && (() => { for (let p = y.parent; p; p = dir.get(p)?.parent) if (p === id) return true; return false; })()));
    if (kosong.length) await post('trash', { ids: kosong }); changed(); // folder yang sudah kosong di ekoffice
  }
  toast(`${n} file dipindahkan ke folder "${d.name}".${lewat ? ` ${l.length - n} file tetap di Beranda${salah ? ': ' + salah : ' karena sedang terbuka.'}` : ''}`, { long: true, error: !!salah });
});
/** Pilih folder di HP. Komputer memakai pemilih folder dari browser. */
async function pilihHP() {
  if (!await izin(null)) { toast(`Nyalakan izin untuk ${appName()} di layar yang terbuka, lalu kembali ke sini dan pilih lagi.`, { long: true }); return null; }
  let d = null, form; const jalan = h('p.mut'), box = h('div.pick');
  const isiBox = guard(async () => {
    const l = d ? (await isi(d)).items.filter((x) => x.kind === 'folder').sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true })) : (await akar()).filter((x) => x.icon !== 'save' && x.icon !== 'message-circle');
    jalan.textContent = d ? (letak(d) ? letak(d) + ' › ' : '') + d.name : 'Pilih tempatnya:';
    const baris = (ic, t, f) => h('button', { type: 'button', onclick: guard(f) }, icon(ic, 18), t);
    box.replaceChildren(...[d ? baris('arrow-left', 'Kembali', () => { d = d.induk || null; isiBox(); }) : null, ...l.map((x) => baris(x.icon || 'folder', x.name, () => { d = x; isiBox(); })), d && baris('folder-plus', 'Folder baru…', async () => { const v = await promptBox('Nama folder baru', 'ekoffice', 'Buat'); if (v) { d = await sub(d, v); isiBox(); } })].filter(Boolean));
  });
  const dok = (await akar()).find((x) => x.icon === 'file-text') || (await akar()).find((x) => x.icon === 'hard-drive');
  form = h('div', null, dok && h('button.b', { type: 'button', onclick: () => form.closest('form').done('usul') }, icon('folder-plus', 16), `Pakai ${dok.name} › ekoffice`), h('p.mut', null, 'Atau pilih folder lain:'), jalan, box); await isiBox();
  const v = await dialog({ title: 'Simpan file di folder mana?', body: form, buttons: [{ label: 'Batal' }, { label: 'Pakai folder ini', primary: true, run: () => { if (!d) throw new Error('Buka dulu salah satu folder.'); return 'ini'; } }] });
  if (v === 'usul') d = await sub(dok, 'ekoffice'); return v ? folderHP(d.path) : null;
}
/** Bagian "Lokasi penyimpanan" di Pengaturan. */
export async function panelLokasi(segarkan) {
  const d = await lokasi(), boleh = d && await izin(d, false).catch(() => false), l = d ? await diBeranda() : [], n = (state.prefs.tunggu || []).length;
  const pilih = guard(async () => { const x = HP ? await pilihHP() : await tambah(); if (!x) return; if (!await izin(x)) throw new Error('Izin menulis ke folder ini belum diberikan.'); await pakai(x); await susulkan(); segarkan(); });
  const cara = (on, ic, t, ket, f, off) => h('button', { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), disabled: off, onclick: guard(f) }, icon(ic, 24), h('span', null, h('b', null, t), h('small', null, ket)), on && icon('check', 20));
  return [h('h3', null, 'Lokasi penyimpanan'), h('p', null, 'File tersimpan otomatis selama Anda mengetik. Pilih di mana file baru disimpan:'),
    h('div.ways.lokasi', null,
      cara(!d, 'house', `Di dalam ${appName()}`, `Tampil di Beranda ${appName()} pada perangkat ini saja.`, async () => { if (!d) return; await pakai(null); segarkan(); }),
      cara(!!d, 'folder', d ? `Folder "${d.name}" di ${PERANGKAT}` : `Di folder ${PERANGKAT}`, !ada() ? (PERANGKAT === 'HP' ? 'Pasang aplikasi Android ekoffice untuk memakai folder HP.' : 'Browser ini belum bisa. Buka lewat Google Chrome atau Microsoft Edge.') : d ? (HP ? d.path.replace(/^\/storage\/emulated\/0\//, 'Penyimpanan HP › ').replace(/\//g, ' › ') : 'Tampil juga di File Explorer. Aplikasi lain bisa membukanya.') : `Tampil juga di ${HP ? 'aplikasi File HP' : 'File Explorer'}. Aplikasi lain bisa membukanya.`, d ? () => {} : pilih, !ada())),
    d && !boleh && h('p.derr', null, `Folder ini belum bisa ditulis karena izinnya belum diberikan. File baru disimpan dulu di Beranda${n ? ` (${n} file menunggu)` : ''}, lalu dipindahkan setelah diizinkan.`),
    d && h('div.srow', null, !boleh && h('button.b.pri', { onclick: guard(async () => { if (!await izin(d)) { if (HP) return; throw new Error('Izin belum diberikan.'); } await susulkan(); segarkan(); }) }, 'Izinkan'), h('button.b', { onclick: pilih }, icon('folder', 16), 'Ganti folder'), boleh && l.length > 0 && h('button.b', { onclick: guard(async () => { await pindahkan(d); segarkan(); }) }, icon('folder-input', 16), `Pindahkan ${l.length} file dari Beranda`)),
    !d && !HP && ada() && h('p.mut', null, ATURAN),
    h('p.mut', null, 'File yang dibuka dari folder lain tetap disimpan di tempat asalnya.')];
}
