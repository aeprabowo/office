// File dari luar ekoffice: dibuka lewat klik ganda di komputer, atau lewat aplikasi lain di HP, atau dipilih dari folder cloud.
// Isinya disalin ke ekoffice, lalu setiap simpanan ditulis kembali ke file aslinya bila diizinkan.
import { appName, get, post, read, toast, bus, guard, changed, splitExt, state, setPrefs } from './core.js';
import { openNode } from './apps.js';
import { receiveFile } from './transfer.js';
import { kindOf } from './types.js';
import { namaBenar } from './kenali.js';

const FOLDER = 'Dibuka dari perangkat', links = new Map(); // id node -> { handle | uri, name, rev, at, write, ... }
const same = async (a, b) => { if (a.size !== b.size) return false; const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]), p = new Uint8Array(x), q = new Uint8Array(y); return p.every((v, i) => v === q[i]); };
const FIELDS = ['handle', 'uri', 'name', 'rev', 'at', 'write', 'keep', 'ext', 'stop', 'sum', 'dir', 'tampil'];
/** Sidik isi terakhir yang diketahui pada file asli. Aplikasi cloud bisa mengubah tanggal file tanpa mengubah isinya. */
export const mark = async (b) => (crypto.subtle ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer())), (x) => x.toString(16).padStart(2, '0')).join('') : null);
const keep = (id, l) => post('asal', { id, link: Object.fromEntries(FIELDS.map((k) => [k, l[k]])) });

const folder = async (nama) => ((await get('list', { view: 'folder', dot: true })).items.find((n) => n.kind === 'folder' && n.name === nama) || (await post('mkdir', { parent: null, name: nama })).node).id;
/** Folder kerja tersembunyi untuk satu file yang aslinya ada di luar ekoffice. */
export const kotak = async () => (await post('mkdir', { parent: await folder('.perangkat'), name: Date.now().toString(36) })).node.id;

/** src: { name, blob, handle } di komputer atau { name, blob, uri, write, keep } di HP. */
export async function openOuter(src, app) {
  if (/\.(gdoc|gsheet|gslides)$/i.test(src.name)) throw new Error(`"${src.name}" hanya tautan ke Google. Unduh dulu dari Google Drive sebagai Word, Excel, atau PowerPoint, lalu buka hasilnya.`);
  src.blob = new Blob([await src.blob.arrayBuffer()]); // salinan lepas: tetap terbaca walau file aslinya berubah atau dihapus
  if (/\.(aep|meja)$/i.test(src.name)) return receiveFile(src.blob);
  src.name = await namaBenar(src.name, src.blob);
  let node = null;
  for (const [id, l] of Object.entries(await get('asal'))) {
    if (src.handle ? !(l.handle && await src.handle.isSameEntry(l.handle).catch(() => false)) : !src.uri || l.uri !== src.uri) continue;
    const n = (await get('info', { id }).catch(() => null))?.node; if (n && !n.trashed) { node = n; break; }
  }
  if (node) {
    // pernah masuk dengan nama yang akhirannya hilang
    if (kindOf(node) === 'other' && kindOf({ kind: 'file', name: src.name }) !== 'other') node = { ...node, ...(await post('rename', { id: node.id, name: src.name })).node };
    // file asli berubah sejak terakhir dibuka: isinya jadi versi baru, isi lama masuk Riwayat versi
    if (!await same(src.blob, (await read(node.id)).blob)) { const r = await post('save', { id: node.id, force: true, data: src.blob }); node = { ...node, rev: r.rev }; changed(); }
  } else {
    // Yang bisa ditulis kembali hanya disalin ke folder tersembunyi: bagi pengguna, filenya tetap ada di tempat aslinya saja
    ({ node } = await post('create', { parent: src.handle || (src.uri && src.write) ? await kotak() : await folder(FOLDER), name: src.name, data: src.blob })); changed();
  }
  const l = await link(node, { handle: src.handle, dir: src.dir, uri: src.uri, name: src.name, at: src.at, write: src.write, keep: src.keep, sum: await mark(src.blob) });
  await openNode(node, app);
  if (src.handle && await src.handle.queryPermission({ mode: 'readwrite' }) !== 'granted') ask(node.id, l);
}
/** Akhiran file sudah dibetulkan: tautan ke file aslinya tetap berlaku. */
export async function akhiranBaru(node) { const l = links.get(node.id) || (await get('asal'))[node.id]; if (!l) return; l.ext = splitExt(node.name)[1]; l.tampil = node.name; await keep(node.id, l); }
/** Hubungkan file di ekoffice dengan file aslinya, supaya setiap simpanan ditulis ke sana juga. */
export async function link(node, o) { const l = { at: 0, rev: node.rev, ...o, ext: splitExt(node.name)[1], tampil: node.name, here: true }; clearTimeout(links.get(node.id)?.timer); links.set(node.id, l); await keep(node.id, l); return l; }
function ask(id, l) {
  if (l.ask) return; l.ask = true;
  toast(`Simpan perubahan langsung ke file asli "${l.name}"?`, { sticky: true, action: 'Izinkan', run: guard(async () => { l.ask = false; if (await l.handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('Izin ditolak. Perubahan hanya disimpan di ' + appName() + '.'); await flush(id); }) });
}
let busy = Promise.resolve();
// Satu tab saja yang menulis pada satu waktu, dengan catatan terbaru, supaya tab lain tidak dikira aplikasi lain
const flush = (id) => (navigator.locks ? navigator.locks.request('asal:' + id, () => put(id)) : put(id));
async function put(id) {
  const l = links.get(id), saved = (await get('asal'))[id]; if (!l) return; if (saved) for (const k of ['rev', 'at', 'stop', 'sum', 'tampil', 'name', 'handle', 'uri']) l[k] = saved[k];
  if (l.stop) return;
  const { node, blob } = await read(id);
  if (splitExt(node.name)[1] !== l.ext) return; // sudah menjadi jenis file lain
  if (l.tampil && node.name !== l.tampil && !await namaAsli(id, l, node.name)) return;
  if (node.rev === l.rev) return;
  const clash = async () => { l.stop = true; await keep(id, l); toast(`File asli "${l.name}" sudah diubah di tempat lain, jadi tidak ditimpa. Perubahan Anda tetap ada di ${appName()}.`, { error: true, sticky: true, action: 'Simpan sebagai file baru', run: guard(async () => (await import('./awan.js')).saveDialog(node)) }); };
  if (l.handle) {
    if (await l.handle.queryPermission({ mode: 'readwrite' }) !== 'granted') return ask(id, l);
    const now = (await l.handle.getFile()).lastModified;
    if (l.at && now > l.at && (!l.sum || await mark(await l.handle.getFile()) !== l.sum)) return clash();
    const w = await l.handle.createWritable(); try { await w.write(blob); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; }
    l.at = (await l.handle.getFile()).lastModified;
  } else if (l.uri?.startsWith('perangkat:')) {
    if (await (await import('./bersama.js')).kembalikan(l.uri, l.sum, blob)) return clash();
  } else if (l.uri && l.write) {
    const H = await import('./hp.js'), now = l.sum && await H.current(l.uri); if (now && await mark(now) !== l.sum) return clash();
    await H.writeBack(l.uri, blob);
  }
  else { if (!l.told) toast('File asli ini hanya bisa dibaca. Perubahan disimpan di ' + appName() + '.', { long: true, action: 'Simpan sebagai file baru', run: guard(async () => (await import('./awan.js')).saveDialog(node)) }); l.told = true; return; }
  l.rev = node.rev; l.sum = await mark(blob); await keep(id, l);
}
/** Nama diganti di ekoffice: ganti juga nama file aslinya. Bila gagal, nama di ekoffice dikembalikan supaya keduanya tetap sama. false: tunggu izin dulu. */
async function namaAsli(id, l, nama) {
  const path = l.uri?.startsWith('file://') && decodeURIComponent(l.uri.slice(7)); if (!l.handle && !path) { l.tampil = nama; await keep(id, l); return true; }
  if (l.handle && await l.handle.queryPermission({ mode: 'readwrite' }) !== 'granted') { ask(id, l); return false; }
  try {
    if (path) { await (await import('./hp.js')).folder('nama', path, nama); l.uri = 'file://' + (path.slice(0, path.lastIndexOf('/') + 1) + nama).split('/').map(encodeURIComponent).join('/'); }
    else {
      const d = l.dir, sama = nama.toLowerCase() === l.handle.name.toLowerCase();
      if (d && !sama && await d.getFileHandle(nama).then(() => true, () => false)) throw new Error('nama itu sudah dipakai file lain di folder yang sama.');
      let ok = false; if (l.handle.move) try { await l.handle.move(nama); ok = true; } catch (e) { if (!d || sama) throw e; }
      if (!ok) {
        if (!d || sama) throw new Error('browser ini belum bisa mengganti nama file di komputer.');
        const isi = await l.handle.getFile(), b = await d.getFileHandle(nama, { create: true }), w = await b.createWritable(); await w.write(isi); await w.close();
        if ((await b.getFile()).size !== isi.size) throw new Error('salinan dengan nama baru tidak utuh.'); await d.removeEntry(l.handle.name); l.handle = b;
      }
      l.at = (await l.handle.getFile()).lastModified;
    }
    l.name = l.tampil = nama; await keep(id, l);
  } catch (e) { console.error(e); await post('rename', { id, name: l.tampil }); changed(); toast(`Nama file asli tidak bisa diganti: ${e.message}`, { error: true, long: true }); }
  return true;
}
/** Cari file terhubung yang isinya lebih baru daripada aslinya. Tautan yang dibuat tab lain ditunggu, supaya tab itu yang menulis dulu. */
const sync = guard(async () => {
  if (!links.size) return; const rev = new Map(), nama = new Map(); for (const n of (await get('list', { view: 'all', dot: true })).items) { rev.set(n.id, n.rev); nama.set(n.id, n.name); }
  for (const [id, l] of links) {
    if (l.stop || !rev.has(id)) continue; l.tampil ??= nama.get(id); if (rev.get(id) === l.rev && nama.get(id) === l.tampil) continue;
    const run = () => { busy = busy.then(() => flush(id)).catch((e) => { console.error(e); toast(`File asli "${l.name}" belum bisa ditulis: ${e.message}`, { error: true }); }); };
    clearTimeout(l.timer); const ms = !l.here ? 15000 : l.uri ? 3000 : 0; if (ms) l.timer = setTimeout(run, ms); else run();
  }
});
/** Sebelum file di perangkat lain dibuka lagi: kirim dulu perubahan di sini yang belum sampai ke sana. */
export async function kirimDulu(uri) { for (const [id, l] of links) if (l.uri === uri && !l.stop) { clearTimeout(l.timer); await flush(id); } }
/** Dipasang sekali saat aplikasi mulai. */
export function start() {
  bus.addEventListener('files', sync);
  // file yang pernah dihubungkan tetap terhubung setelah halaman dimuat ulang
  guard(async () => { for (const [id, l] of Object.entries(await get('asal'))) if (!links.has(id) && !l.stop && (l.handle || (l.uri && l.keep))) links.set(id, { ...l, ext: l.ext ?? splitExt(l.name)[1] }); await sync(); })();
  if ('launchQueue' in window) window.launchQueue.setConsumer(guard(async (p) => { if (p.files?.length && !state.prefs.pwa) setPrefs({ pwa: true }).then(() => bus.dispatchEvent(new Event('install'))); for (const handle of p.files || []) { if (/^Cek aplikasi default/i.test(handle.name) && await (await import('./bawaan.js')).terbuka(handle.name)) continue; const f = await handle.getFile(); await openOuter({ name: f.name, blob: f, handle, at: f.lastModified }); } }));
}
/** File yang dibagikan dari aplikasi lain ke ekoffice (Android, bila dipasang dari alamat HTTPS). */
export async function shared() {
  const c = await caches.open('bagikan'), l = await c.keys();
  for (const k of l) { const r = await c.match(k); await c.delete(k); const name = decodeURIComponent(r.headers.get('X-Nama') || 'File'); await openOuter({ name, blob: await r.blob(), uri: 'bagikan:' + name + Date.now() }); }
}
