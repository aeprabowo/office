// Membuka file dengan aplikasi yang tepat dan membuat file baru.
import { post, get, menu, toast, changed, createFile, read, dialog, confirmBox, h, icon } from './core.js';
import { find } from './wm.js';
import { KINDS, kindOf, label, isPack } from './types.js';
import { openFiles, uploadPick, downloadNodes, paste, clip } from './files.js';
import { receiveFile } from './transfer.js';
import { tulis, buka as bukaAsli, folderBaru, diFolder } from './folder.js';
import { isArchive, unpack, newFolder, pushUndo, OLD, lengkapi } from './aksi.js';

const mods = { doc: () => import('./doc.js'), slide: () => import('./slide.js'), text: () => import('./text.js'), view: () => import('./view.js'), pdf: () => import('./pdf-edit.js'), board: () => import('./board.js'), ebook: () => import('./ebook.js'), halaman: () => import('./halaman.js') };
const BLANK = { doc: 'kosong.docx', sheet: 'kosong.xlsx', slide: 'kosong.pptx' };
const opening = new Set();

export async function openNode(n, withApp) {
  if (n.to) {
    const r = await get('info', { id: n.to }).catch(() => null);
    if (!r || r.node.trashed) throw new Error('File asli pintasan ini sudah tidak ada.');
    return openNode(r.node, withApp);
  }
  if (n.kind === 'folder') return openFiles({ id: n.id });
  if (isArchive(n)) { if (await confirmBox('Ekstrak arsip?', `Isi "${n.name}" akan ditaruh di folder baru di tempat yang sama.`, 'Ekstrak')) await unpack(n); return; }
  const ex = find('f' + n.id);
  if (ex) return ex.focus();
  if (opening.has(n.id)) return;
  opening.add(n.id);
  const kind = kindOf(n), app = withApp || KINDS[kind].app;
  const wait = toast('Membuka ' + label(n) + '…', { sticky: true });
  try {
    if (isPack(n)) return await receiveFile((await read(n.id)).blob);
    if (!app) {
      const { namaBenar } = await import('./kenali.js'), nm = await namaBenar(n.name, (await read(n.id)).blob); if (nm === n.name) return await downloadPrompt(n);
      const r = { ...n, ...(await post('rename', { id: n.id, name: nm })).node }; await (await import('./asal.js')).akhiranBaru(r); changed(); opening.delete(n.id); wait.close(); return await openNode(r);
    }
    if (!withApp && OLD[kind]) {
      let r = null; try { r = await lengkapi(n); } catch (e) { console.error(e); if (kind === 'sheet') throw new Error(`"${label(n)}" belum bisa diubah ke format Excel. File aslinya tidak berubah.`, { cause: e }); toast('File format lama ini belum bisa diubah, jadi dibuka dengan editor ringan.', { error: true }); }
      if (r) { opening.delete(n.id); wait.close(); return await openNode(r); }
    }
    const O = await import('./office.js');
    if (O.APPS[app]) return await O.open(app, n);
    await (await mods[app === 'pdflama' ? 'pdf' : app]()).open(n);
  } finally { opening.delete(n.id); wait.close(); }
}
async function downloadPrompt(n) {
  const v = await dialog({ title: label(n), body: h('p', null, 'Jenis file ini belum dikenal. Anda bisa mengunduhnya lalu membukanya dengan aplikasi lain, atau mencoba melihat isinya di Editor teks.'), buttons: [{ label: 'Batal' }, { label: 'Buka sebagai teks', value: 'teks' }, { label: 'Unduh', value: 'unduh', primary: true }] });
  if (v === 'unduh') await downloadNodes([n]); else if (v === 'teks') await (await mods.text()).open(n);
}
export async function create(kind, parent, tpl) {
  const t = tpl || { name: KINDS[kind].label + ' baru' };
  let ext = '.txt', data = '';
  if (kind !== 'text') {
    if (t.make || kind === 'board') ({ ext, blob: data } = await (await import('./convert.js')).toOffice(kind, t.make ? t.make() : { items: [] }, t.name));
    else { const r = await fetch('editor/kosong/' + BLANK[kind]); if (!r.ok) throw new Error('Halaman kosong tidak bisa dimuat. Sambungkan ke server sekali lagi.'); data = await r.blob(); ext = BLANK[kind].slice(6); }
  }
  // parent bisa berupa folder asli di komputer atau HP
  if (parent?.dev) { const f = await tulis(parent, t.name + ext, data instanceof Blob ? data : new Blob([data])); changed(); return bukaAsli(f); }
  const n = await createFile(parent, t.name + ext, data);
  if (!await diFolder(n)) pushUndo('membuat file', () => post('trash', { ids: [n.id] }));
  await openNode(n);
}
/** Isi submenu Baru. */
export const newItems = (parent) => [
  { label: 'Folder', icon: 'folder-plus', run: () => (parent?.dev ? folderBaru(parent) : newFolder(parent)) }, '-',
  { label: 'Dokumen (.docx)', icon: 'file-text', run: () => create('doc', parent) },
  { label: 'Spreadsheet (.xlsx)', icon: 'table-2', run: () => create('sheet', parent) },
  { label: 'Presentasi (.pptx)', icon: 'presentation', run: () => create('slide', parent) },
  { label: 'Papan tulis', icon: 'pen-tool', run: () => create('board', parent) },
  !parent?.dev && { label: 'Ebook (.epub)', icon: 'book-open', run: async () => (await import('./ebook-ubah.js')).newBook(parent) },
  { label: 'File teks (.txt)', icon: 'notebook-text', run: () => create('text', parent) },
  { label: 'Dari templat…', icon: 'layers', run: () => templates(parent) },
];
export function newFileMenu(at, parent) {
  menu([...newItems(parent), '-', { label: 'Tambah file dari perangkat', icon: 'upload', run: () => uploadPick(parent) }, { label: 'Buka dari cloud', icon: 'cloud', run: async () => (await import('./awan.js')).openDialog() }, clip.ids.length && { label: 'Tempel', icon: 'clipboard-paste', run: () => paste(parent) }], at);
}
export async function templates(parent, only) {
  const { TEMPLATES } = await import('./templates.js');
  let form;
  const body = h('div.tpls', null, TEMPLATES.filter((t) => !only || t.kind === only).map((t) => h('button', { type: 'button', style: `--c:${KINDS[t.kind].color}`, onclick: () => form.closest('form').done(t) }, icon(KINDS[t.kind].icon, 22), h('b', null, t.name), h('small', null, t.desc))));
  form = body;
  const t = await dialog({ title: 'Mulai dari templat', body, wide: true });
  if (t) await create(t.kind, parent, t);
}
export const openTool = async (name) => (await import('./settings.js')).open(name);
