// Folder asli di komputer atau HP: isinya ditampilkan, dibuka, disimpan, dan dihapus langsung di tempatnya.
// Komputer: File System Access (Chrome, Edge) setelah pengguna memilih folder sekali. Android: lewat aplikasi ekoffice (Jembatan.java).
import { appName, h, icon, dialog, toast, get, post, state, setPrefs, changed, createFile, splitExt, confirmBox, promptBox, size, when } from './core.js';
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
  if (HP) { const r = await (await hp()).folder('akar'); return r.map((x) => ({ id: x.path, name: x.name, kind: 'folder', path: x.path, dev: true, akar: true, icon: x.icon })); }
  return Object.entries(await get('folder')).map(([id, x]) => ({ id, name: x.name, kind: 'folder', handle: x.handle, dev: true, akar: true })).sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }));
}
/** Minta izin. Harus dipanggil dari klik pengguna. */
export async function izin(d, tanya = true) {
  if (HP) { const H = await hp(); return H.izinFolder(tanya); }
  if (await d.handle.queryPermission({ mode: 'readwrite' }) === 'granted') return true;
  return tanya && await d.handle.requestPermission({ mode: 'readwrite' }) === 'granted';
}
export async function tambah() {
  let handle; try { handle = await window.showDirectoryPicker({ mode: 'readwrite', id: 'folder' }); } catch (e) { if (e.name === 'AbortError') return null; throw pesan(e); }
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
  await A.openOuter(HP ? { name: n.name, blob: f, uri: uri(n.path), write: true, keep: true } : { name: n.name, blob: f, handle: n.handle, at: f.lastModified }, app);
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
const buang = async (n) => { if (HP) await (await hp()).folder('hapus', n.path); else await n.induk.handle.removeEntry(n.name); };
/** Simpan dulu salinannya di Sampah ekoffice, baru hapus file aslinya. */
async function amankan(name, blob) { const x = await createFile(null, name, new Blob([await blob.arrayBuffer()])); await post('trash', { ids: [x.id] }); }
export const hapus = coba(async (ns) => {
  const l = ns.filter((n) => n.kind === 'file'), dir = ns.filter((n) => n.kind === 'folder');
  for (const d of dir) if ((await isi(d, true)).items.length) throw new Error(`Folder "${d.name}" masih ada isinya. Hapus isinya dulu, atau hapus foldernya lewat ${HP ? 'aplikasi File di HP' : 'File Explorer'}.`);
  for (const n of l) { const s = await salinan(n); if (s && find('f' + s[0])) throw new Error(`"${n.name}" sedang terbuka. Tutup dulu, lalu hapus.`); }
  const apa = ns.length === 1 ? `"${ns[0].name}"` : ns.length + ' item';
  if (!await confirmBox(`Hapus dari ${PERANGKAT}?`, `${apa} akan dihapus dari folder "${ns[0].induk.name}" di ${PERANGKAT} ini${HP ? '' : ', dan tidak masuk Recycle Bin'}.${l.length ? ` Salinannya disimpan di Sampah ${appName()}, jadi masih bisa dikembalikan dari sana.` : ''}`, `Hapus dari ${PERANGKAT}`, true)) return;
  try { for (const n of l) { const s = await salinan(n); await amankan(n.name, await ambil(n)); await buang(n); if (s) await lupakan(s[0]); } for (const d of dir) await buang(d); } finally { changed(); }
  toast(`${apa} dihapus dari ${PERANGKAT}.${l.length ? ' Salinannya ada di Sampah ekoffice.' : ''}`, { long: true });
});
/** Buang salinan kerja yang tersembunyi dan tautannya. */
async function lupakan(id) { await post('asal', { id, link: null }); await post('trash', { ids: [id] }); await post('purge', { ids: [id] }); }
/** File yang dibuka dari perangkat dihapus lewat daftar di ekoffice: tanyakan mana yang dihapus. true bila sudah ditangani. */
export async function hapusTerhubung(n) {
  const l = (await get('asal'))[n.id]; if (!l || !(l.handle || l.uri)) return false; if (find('f' + n.id)) throw new Error('File ini sedang terbuka. Tutup dulu, lalu hapus.');
  const bisa = l.handle ? !!l.handle.remove : HP && l.uri.startsWith('file://'), jauh = l.uri?.startsWith('perangkat:'); let f;
  const way = (ic, t, d, v) => h('button', { type: 'button', onclick: () => f.closest('form').done(v) }, icon(ic, 24), h('span', null, h('b', null, t), h('small', null, d)));
  f = h('div.ways', null, way('x', `Hapus dari daftar ${appName()} saja`, `File aslinya tetap ada di ${jauh ? 'perangkat asalnya' : PERANGKAT + ' ini'}.`, 'sini'), bisa && way('trash-2', `Hapus file aslinya dari ${PERANGKAT}`, 'File hilang dari foldernya. Salinannya disimpan di Sampah ekoffice.', 'asli'));
  const v = await dialog({ title: `Hapus "${label(n)}"?`, body: f, buttons: [{ label: 'Batal' }] }); if (!v) return true;
  if (v === 'asli') {
    if (l.handle) { if (await l.handle.queryPermission({ mode: 'readwrite' }) !== 'granted' && await l.handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('Izin ditolak. File tidak dihapus.'); }
    let asli = null; try { asli = l.handle ? await l.handle.getFile() : await (await hp()).current(l.uri); } catch (e) { if (e.name !== 'NotFoundError') throw pesan(e); }
    if (asli) { await amankan(l.name || n.name, asli); try { if (l.handle) await l.handle.remove(); else await (await hp()).folder('hapus', decodeURIComponent(l.uri.slice(7))); } catch (e) { throw pesan(e); } }
    await lupakan(n.id); toast(`"${label(n)}" dihapus dari ${PERANGKAT}. Salinannya ada di Sampah ekoffice.`, { long: true });
  } else {
    // perubahan yang belum sampai ke file asli tidak boleh ikut hilang
    if (l.rev !== (await get('info', { id: n.id })).node.rev) { await post('asal', { id: n.id, link: null }); await post('trash', { ids: [n.id] }); toast('Dihapus dari daftar. Ada perubahan yang belum tersimpan ke file aslinya, jadi salinannya ditaruh di Sampah ' + appName() + '.', { long: true }); } else { await lupakan(n.id); toast(`Dihapus dari daftar. File aslinya tetap ada di ${jauh ? 'perangkat asalnya' : PERANGKAT}.`); }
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
    { label: 'Simpan file baru di sini', icon: 'save', on: state.prefs.utama === n.id, run: async () => { const on = state.prefs.utama !== n.id; await setPrefs({ utama: on ? n.id : null }); toast(on ? `File baru dari menu Dokumen, Spreadsheet, dan lainnya dibuat di folder "${n.name}".` : 'File baru dibuat di Beranda ekoffice.', { long: true }); } },
    !HP && { label: 'Lepas dari daftar ini', icon: 'x', run: async () => { await lepas(n); toast(`Folder "${n.name}" tidak ditampilkan lagi. Folder dan isinya tetap ada di komputer.`); } },
  ];
  return [
    { label: 'Buka', icon: n.kind === 'folder' ? 'folder' : 'external-link', run: async () => { if (n.kind === 'folder') return n.masuk(); for (const x of ns.slice(0, 8)) if (x.kind === 'file') await buka(x); } },
    w.length > 0 && { label: 'Buka dengan', icon: 'app-window', sub: w },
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
/** Folder asli yang dipilih untuk file baru, atau null. */
export async function utama() {
  if (!state.prefs.utama || !ada()) return null;
  const d = (await akar()).find((x) => x.id === state.prefs.utama); if (!d) return null;
  if (await izin(d).catch(() => false)) return d; toast(`Folder "${d.name}" belum diizinkan, jadi file baru dibuat di Beranda ekoffice.`, { long: true }); return null;
}
