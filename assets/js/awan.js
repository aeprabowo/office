// File di cloud milik pengguna, tanpa pendaftaran: folder Google Drive, OneDrive, atau Dropbox yang tersinkron di komputer,
// dan pemilih file Android yang menampilkan aplikasi cloud di HP. Pengiriman ke cloud dikerjakan aplikasi cloud itu sendiri.
import { appName, h, icon, dialog, toast, guard, read, pickFiles, splitExt } from './core.js';
import { openOuter, link, mark } from './asal.js';

const pc = () => !!window.showOpenFilePicker;
const help = () => {
  const li = (...x) => h('li', null, ...x), a = (u, t) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t);
  if (window.EkoHP) return h('div', null, h('p', null, 'File dibuka dari Drive Anda sendiri. Tidak perlu mendaftar.'), h('ol', null, li('Pastikan aplikasi Google Drive, OneDrive, atau Dropbox sudah terpasang dan masuk di HP ini.'), li('Ketuk Buka dari cloud, lalu pilih Drive di menu ☰ pemilih file.'), li('Bila Drive tidak tampil, buka aplikasi Drive, ketuk ⋮ di samping file, Buka dengan, lalu ekoffice.')), h('p.mut', null, 'Perubahan disimpan kembali ke file yang sama bila aplikasi cloud mengizinkannya. Bila tidak, ekoffice memberi tahu dan menyimpannya di HP.'));
  if (!pc()) return h('div', null, h('p', null, window.isSecureContext ? 'Browser ini hanya bisa membuka salinan file cloud. Supaya tersimpan kembali ke file yang sama, pakai Chrome atau Edge di komputer, atau aplikasi ekoffice di Android.' : 'Alamat ini memakai http biasa, jadi file cloud hanya bisa dibuka sebagai salinan. Buka lewat localhost atau https.'));
  if (/Android/.test(navigator.userAgent)) return h('div', null, h('p', null, 'File dibuka dari Drive Anda sendiri. Tidak perlu mendaftar.'), h('ol', null, li('Pastikan aplikasi Google Drive, OneDrive, atau Dropbox sudah masuk di HP ini.'), li('Ketuk Buka dari cloud, lalu pilih Drive di menu ☰ pemilih file.')), h('p.mut', null, 'Perubahan disimpan kembali bila aplikasi cloud mengizinkannya.'));
  return h('div', null, h('p', null, 'File dibuka dari Drive Anda sendiri dan disimpan kembali ke file yang sama. Tidak perlu mendaftar.'),
    h('ol', null, li('Pasang ', a('https://www.google.com/drive/download/', 'Google Drive untuk desktop'), ', OneDrive, atau Dropbox di komputer ini, lalu masuk dengan akun Anda. Lewati bila sudah ada.'), li('Drive muncul sebagai drive atau folder di File Explorer.'), li('Klik Buka dari cloud, pilih filenya, lalu klik Izinkan saat diminta.')),
    h('p.mut', null, 'Google Dokumen dan Google Spreadsheet perlu diunduh dulu sebagai Word atau Excel, karena isinya tidak ada di folder itu.'));
};
/** Pilih file dari perangkat atau folder cloud, lalu buka. */
export async function pick() {
  if (window.EkoHP) return (await import('./hp.js')).pickDoc();
  if (!pc()) { for (const f of await pickFiles('', true)) await openOuter({ name: f.name, blob: f }); return; }
  let l; try { l = await window.showOpenFilePicker({ multiple: true, id: 'awan' }); } catch (e) { if (e.name === 'AbortError') return; throw e; }
  for (const handle of l) { const f = await handle.getFile(); await openOuter({ name: f.name, blob: f, handle, at: f.lastModified }); }
}
/** Menu "Buka dari cloud". Penjelasan hanya tampil pertama kali; setelah itu ada di Pengaturan > Cloud. */
export async function openDialog() {
  if (!localStorage.awan) { if (!await dialog({ title: 'Buka dari cloud', body: help(), buttons: [{ label: 'Batal' }, { label: 'Pilih file', value: true, primary: true }] })) return; localStorage.awan = '1'; }
  await pick();
}
/** Simpan satu file ke folder cloud, lalu hubungkan supaya perubahan berikutnya ikut tersimpan. */
export async function saveDialog(n) {
  const { node, blob } = await read(n.id), done = (name) => toast(`"${name}" tersimpan. Perubahan berikutnya ikut tersimpan ke sana.`, { long: true });
  if (window.EkoHP) { const r = await (await import('./hp.js')).createDoc(blob, node.name); if (r) { await link(node, { uri: r.uri, name: r.name, write: true, keep: true, sum: await mark(blob) }); done(r.name); } return; }
  if (!window.showSaveFilePicker) throw new Error('Browser ini belum bisa menyimpan ke folder cloud. Pakai Unduh, atau buka ekoffice di Chrome atau Edge lewat localhost atau https.');
  const x = splitExt(node.name)[1]; let handle;
  try { handle = await window.showSaveFilePicker({ suggestedName: node.name, id: 'awan', ...(x && { types: [{ description: x.toUpperCase(), accept: { 'application/octet-stream': ['.' + x] } }] }) }); } catch (e) { if (e.name === 'AbortError') return; throw e; }
  const w = await handle.createWritable(); await w.write(blob); await w.close();
  await link(node, { handle, name: handle.name, at: (await handle.getFile()).lastModified, sum: await mark(blob) }); done(handle.name);
}
export const tab = () => [h('h3', null, 'Google Drive, OneDrive, dan Dropbox'), help(), h('button.b.pri', { onclick: guard(pick) }, icon('cloud', 16), 'Buka dari cloud'), h('p.mut', null, `Untuk menaruh file ${appName()} di cloud, klik kanan filenya lalu pilih Simpan ke cloud.`)];
