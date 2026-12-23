// Sesi pengeditan satu file: muat, simpan otomatis, dan benturan dengan tab lain.
import { h, icon, btn, menu, bus, post, get, read, toBlob, createFile, dialog, toast, oops, guard, changed, splitExt, promptBox, download } from './core.js';
import { Win } from './wm.js';
import { versionsDialog } from './files.js';
import { sendDialog } from './transfer.js';

export class FileSession {
  /** app: {icon, color, w, h}, atau {win, penuh} bila jendelanya sudah ada (tab Editor teks) dan namanya tampil lengkap dengan akhirannya.
   *  encode dan decode boleh diisi untuk file yang bukan UTF-8. Pemanggil mengisi: read() -> teks isi, load(teks), dan more() -> isi menu. */
  constructor(node, app) { // ro: hanya dibaca, tidak pernah ditulis. tunda: disimpan saat diminta atau saat ditutup
    this.node = node; this.rev = node.rev; this.dirty = 0; this.saved = 0;
    this.judul = (n) => (app.penuh ? n : splitExt(n)[0]);
    this.win = app.win || new Win({ title: this.judul(node.name), icon: app.icon, color: app.color, w: app.w || 1040, h: app.h || 680, key: 'f' + node.id });
    this.stat = h('span.stat', { role: 'status' });
    this.moreBtn = btn('ellipsis-vertical', 'Menu file', (e) => menu(this.menu(), e.currentTarget));
    this.win.extra.append(this.stat, this.moreBtn);
    this.win.onclose = () => this.close();
    this.warn = (e) => { if (this.dirty !== this.saved) { this.save().catch(() => {}); e.preventDefault(); } };
    addEventListener('beforeunload', this.warn);
    this.hide = () => { if (document.hidden && this.dirty !== this.saved) this.save().catch(() => {}); };
    document.addEventListener('visibilitychange', this.hide);
    this.key = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); this.touch(); guard(() => this.save())(); } };
    this.win.el.addEventListener('keydown', this.key);
    this.watch = () => this.check();
    bus.addEventListener('files', this.watch);
    this.status('Tersimpan', 'check');
  }
  status(t, ic, cls = '') { this.stat.className = 'stat ' + cls; this.stat.title = t; this.stat.replaceChildren(icon(ic, 15), h('span', null, t)); }
  /** Buka hanya untuk dibaca. File aslinya tidak akan ditulis. */
  readOnly() { this.ro = true; this.status('Hanya dibaca', 'eye'); }
  async text() { const r = await read(this.node.id, { open: true }); this.rev = r.node.rev; return this.decode ? this.decode(r.blob) : r.blob.text(); }
  touch() {
    if (this.ro) return;
    this.dirty++;
    if (this.conflict) return;
    this.status('Belum disimpan', 'pencil');
    clearTimeout(this.t);
    if (this.tunda) return;
    this.t = setTimeout(() => this.save().catch(() => {}), 1500);
  }
  async save(force = false) {
    clearTimeout(this.t);
    if (this.ro) return;
    if (this.busy) { await this.busy.catch(() => {}); }
    if (this.dirty === this.saved && !force) return;
    const mark = this.dirty;
    this.busy = (async () => {
      const s = await this.read();
      if (s === this.last && !force) { this.saved = mark; this.status('Tersimpan', 'check'); return; }
      this.status('Menyimpan…', 'upload');
      const r = await post('save', { id: this.node.id, rev: this.rev, force, data: toBlob(this.encode ? this.encode(s) : s) });
      this.rev = r.rev; this.last = s; this.saved = mark; this.conflict = false;
      this.status('Tersimpan', 'check');
      changed();
    })();
    try { await this.busy; } catch (e) {
      if (e.conflict) { this.conflict = true; this.status('Ada perubahan lain', 'triangle-alert', 'bad'); this.resolve(); }
      else {
        this.status('Gagal menyimpan', 'triangle-alert', 'bad');
        if (!this.told) { this.told = true; oops(e); }
        this.t = setTimeout(() => this.save().then(() => { this.told = false; }).catch(() => {}), 6000);
      }
      throw e;
    } finally { this.busy = null; }
    if (this.dirty !== this.saved && !this.conflict) this.t = setTimeout(() => this.save().catch(() => {}), 1500);
  }
  async resolve() {
    if (this.asking) return;
    this.asking = true;
    const v = await dialog({
      title: 'File ini sudah diubah di jendela lain', locked: true,
      body: h('div', null, h('p', null, 'Isinya disimpan dari tab lain setelah Anda membukanya di sini. Mau diapakan perubahan di jendela ini?'), h('p.mut', null, 'Isi yang tertimpa tetap bisa dikembalikan dari Riwayat versi.')),
      buttons: [{ label: 'Buang perubahan ini', value: 'load' }, { label: 'Timpa', value: 'force' }, { label: 'Simpan sebagai salinan', value: 'copy', primary: true }],
    });
    this.asking = false;
    await guard(async () => {
      if (v === 'force') return this.save(true);
      if (v === 'copy') {
        const [b, x] = splitExt(this.node.name);
        const isi = await this.read(); await createFile(this.node.parent, `${b} (salinan)${x ? '.' + x : ''}`, this.encode ? this.encode(isi) : isi);
        toast('Perubahan Anda disimpan sebagai salinan');
      }
      await this.reload();
    })();
  }
  async reload() {
    const t = await this.text();
    this.conflict = false; this.loading = true;
    await this.load(t);
    this.loading = false; this.last = null; this.saved = this.dirty;
    if (!this.ro) this.status('Tersimpan', 'check');
  }
  async check() {
    if (this.gone || this.busy) return;
    try {
      const { node: n } = await get('info', { id: this.node.id });
      if (this.gone || this.busy) return;
      if (n.name !== this.node.name) this.win.setTitle(this.judul(n.name));
      this.node = { ...this.node, name: n.name, parent: n.parent };
      if (n.rev > this.rev && this.dirty === this.saved) await this.reload();
    } catch { /* file sudah dihapus permanen; simpanan berikutnya akan memberi tahu */ }
  }
  menu() {
    const n = this.node;
    return [
      ...(this.more?.() || []), '-',
      !this.ro && { label: 'Simpan sekarang', icon: 'save', key: 'Ctrl+S', run: async () => { this.touch(); await this.save(); toast('Tersimpan'); } },
      { label: 'Ganti nama', icon: 'pencil', run: () => this.rename() },
      { label: 'Buat salinan', icon: 'copy', run: async () => { await this.save(); const [b, x] = splitExt(n.name), y = await createFile(n.parent, `${b} (salinan)${x ? '.' + x : ''}`, (await read(n.id)).blob); toast(`"${y.name}" dibuat`); } },
      { label: 'Kirim ke perangkat lain', icon: 'share-2', run: async () => { await this.save(); await sendDialog([n]); } },
      !this.ro && { label: 'Riwayat versi', icon: 'history', run: async () => { await this.save(); await versionsDialog(n, () => this.reload()); } },
    ];
  }
  async rename() {
    const [b, x] = splitExt(this.node.name);
    const v = await promptBox('Ganti nama', b);
    if (!v) return;
    const r = await post('rename', { id: this.node.id, name: v + (x ? '.' + x : '') });
    this.node.name = r.node.name; this.win.setTitle(this.judul(r.node.name)); changed();
  }
  async close() {
    if (this.conflict) { this.resolve(); return false; }
    try { await this.beforeClose?.(); await this.save(); } catch (e) {
      if (e.conflict) return false;
      const v = await dialog({ title: 'Perubahan terakhir belum tersimpan', body: h('p', null, e.message), buttons: [{ label: 'Tutup tanpa menyimpan', value: 'x', danger: true }, { label: 'Tetap buka', primary: true, value: 'stay' }] });
      if (v !== 'x') return false;
    }
    this.gone = true; clearTimeout(this.t);
    removeEventListener('beforeunload', this.warn); document.removeEventListener('visibilitychange', this.hide);
    bus.removeEventListener('files', this.watch);
    try { this.destroy?.(); } catch (e) { console.error(e); } // isi sudah tersimpan: jendela harus tetap bisa ditutup
    return true;
  }
}
export const original = (n) => ({ label: 'Unduh file asli', icon: 'download', run: async () => download((await read(n.id)).blob, n.name) });
