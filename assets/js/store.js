// Penyimpanan di perangkat ini (IndexedDB). Tidak ada file yang dikirim ke server.
const DB = 'meja', MAX_VERSIONS = 50, VERSION_GAP = 6e5; // simpanan dalam 10 menit digabung jadi satu versi
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
export const now = () => Math.floor(Date.now() / 1000);
const nice = (e) => (e?.name === 'QuotaExceededError' ? new Error('Ruang penyimpanan browser penuh. Hapus file yang tidak dipakai lalu kosongkan Sampah.') : e || new Error('Penyimpanan browser gagal dipakai.'));

let opening;
function db() {
  return opening ||= new Promise((ok, no) => {
    if (!window.indexedDB) return no(new Error('Browser ini tidak menyediakan penyimpanan lokal. Coba keluar dari mode penyamaran.'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('nodes', { keyPath: 'id' }); d.createObjectStore('blobs');
      d.createObjectStore('versions', { keyPath: 'id' }).createIndex('node', 'node'); d.createObjectStore('kv');
    };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
    r.onerror = () => { opening = null; no(new Error('Penyimpanan browser tidak bisa dibuka. Mode penyamaran atau pengaturan privasi mungkin memblokirnya.')); };
  });
}
export const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(nice(r.error)); });
/** Jalankan fn dalam satu transaksi: semua perubahan masuk, atau tidak sama sekali. */
export async function tx(mode, fn) {
  const t = (await db()).transaction(['nodes', 'blobs', 'versions', 'kv'], mode);
  const end = new Promise((ok, no) => { t.oncomplete = ok; t.onabort = () => no(nice(t.error)); });
  end.catch(() => {});
  const s = Object.fromEntries(['nodes', 'blobs', 'versions', 'kv'].map((n) => [n, t.objectStore(n)]));
  try { const r = await fn(s); await end; return r; } catch (e) { try { t.abort(); } catch { /* sudah selesai */ } throw nice(e); }
}
export class Tree {
  constructor(list, s) { this.s = s; this.m = new Map(list.map((n) => [n.id, n])); this.kids = new Map(); for (const n of list) { if (!this.kids.has(n.parent)) this.kids.set(n.parent, []); this.kids.get(n.parent).push(n); } }
  get(id) { const n = this.m.get(id); if (!n) throw Object.assign(new Error('File tidak ditemukan.'), { status: 404 }); return n; }
  children(id) { return this.kids.get(id ?? null) || []; }
  under(id) { const out = [this.get(id)]; for (let i = 0; i < out.length; i++) out.push(...this.children(out[i].id)); return out; }
  hidden(n) { for (let c = n; c; c = this.m.get(c.parent)) if (c.trashed) return true; return false; }
  /** File atau folder berawalan titik, juga semua isinya: riwayat dan templat milik editor, atau disembunyikan pengguna. */
  /** Salinan kerja dari file yang dibuka langsung di folder komputer atau HP. */
  luar(n) { let c = n; while (c.parent && this.m.get(c.parent)) c = this.m.get(c.parent); return c !== n && c.name === '.perangkat'; }
  dot(n) { for (let c = n; c; c = this.m.get(c.parent)) if (c.name[0] === '.') return true; return false; }
  put(n) { const o = this.m.get(n.id); if (o && this.kids.get(o.parent)) this.kids.set(o.parent, this.kids.get(o.parent).filter((x) => x.id !== n.id)); this.m.set(n.id, n); if (!this.kids.has(n.parent)) this.kids.set(n.parent, []); this.kids.get(n.parent).push(n); this.s.nodes.put(n); return n; }
  /** Nama yang belum dipakai di folder yang sama: "Laporan (2).docx". */
  free(name, parent, skip) {
    const used = new Set(this.children(parent).filter((n) => !n.trashed && n.id !== skip).map((n) => n.name.toLowerCase())), i = name.lastIndexOf('.'), [b, x] = i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ''];
    let t = name; for (let k = 2; used.has(t.toLowerCase()); k++) t = `${b} (${k})${x}`;
    return t;
  }
  folder(id) { if (!id) return null; const n = this.get(id); if (n.kind !== 'folder') throw new Error('Tujuan bukan folder.'); if (this.hidden(n)) throw new Error('Folder tujuan ada di Sampah.'); return id; }
}
export const tree = async (s) => new Tree(await req(s.nodes.getAll()), s);
/** Nama yang terlalu panjang dipotong di tengah: akhirannya harus tetap ada, supaya jenis filenya dikenali. */
export function pendek(s, max = 180) { if (s.length <= max) return s; const x = /\.[A-Za-z0-9]{1,8}$/.exec(s)?.[0] || ''; return s.slice(0, max - x.length).replace(/[ .\ud800-\udbff]+$/, '') + x; }
export function cleanName(s) {
  s = pendek(String(s ?? '').replace(/[\x00-\x1f\x7f/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^ +|[ .]+$/g, ''));
  if (!s) throw new Error('Nama tidak boleh kosong.');
  return s;
}
/** updated: isi terakhir berubah. mt: nama, letak, atau status terakhir berubah. Dipakai saat menggabungkan data dua perangkat. */
const fresh = (kind, name, parent, extra) => ({ id: uid(), kind, name, parent, size: 0, rev: 1, trashed: null, star: false, opened: 0, created: now(), updated: now(), mt: Date.now(), ...extra });
async function toHistory(s, n) {
  s.versions.put({ id: uid(), node: n.id, blob: n.blob, size: n.size, updated: n.updated, saved: Date.now() });
  const v = (await req(s.versions.index('node').getAll(n.id))).sort((a, b) => b.saved - a.saved);
  for (const x of v.slice(MAX_VERSIONS)) { s.versions.delete(x.id); s.blobs.delete(x.blob); }
}
async function replace(s, t, n, data, force) {
  const last = (await req(s.versions.index('node').getAll(n.id))).reduce((a, b) => (a && a.saved > b.saved ? a : b), null);
  if (!force && last && Date.now() - last.saved < VERSION_GAP) s.blobs.delete(n.blob); else await toHistory(s, n);
  const blob = uid(); s.blobs.put(data, blob);
  return t.put({ ...n, blob, size: data.size, rev: n.rev + 1, updated: now() });
}
const write = (fn) => tx('readwrite', async (s) => fn(s, await tree(s)));

const GET = {
  async list({ view = 'folder', id, q, dot }) {
    return tx('readonly', async (s) => {
      const t = await tree(s), all = [...t.m.values()].filter((n) => dot || !t.dot(n)), luar = () => [...t.m.values()].filter((n) => n.kind === 'file' && t.luar(n)).map((n) => ({ ...n, luar: true })), live = (n) => !t.hidden(n), path = [];
      let items, folder = null;
      if (view === 'folder') {
        if (id) { folder = t.get(id); if (t.hidden(folder)) t.get('-'); for (let c = folder; c; c = t.m.get(c.parent)) path.unshift({ id: c.id, name: c.name }); }
        items = t.children(id || null).filter((n) => !n.trashed && (dot || n.name[0] !== '.'));
      } else if (view === 'trash') items = [...t.m.values()].filter((n) => n.trashed && (!t.dot(n) || t.luar(n))) /* termasuk salinan kerja file perangkat, yang foldernya tersembunyi */.sort((a, b) => b.trashed - a.trashed);
      else if (view === 'starred') items = all.filter((n) => n.star && live(n));
      else if (view === 'all') items = all.filter(live);
      else if (view === 'recent') items = [...all, ...(dot ? [] : luar())].filter((n) => n.opened && live(n)).sort((a, b) => b.opened - a.opened).slice(0, 40);
      else { const k = q.toLowerCase(); items = all.filter((n) => n.name.toLowerCase().includes(k) && live(n)).sort((a, b) => b.updated - a.updated).slice(0, 100); }
      return { folder, path, items };
    });
  },
  info: ({ id }) => tx('readonly', async (s) => { const u = (await tree(s)).under(id); return { node: u[0], total: u.reduce((a, n) => a + n.size, 0), count: u.length - 1 }; }),
  versions: ({ id }) => tx('readonly', async (s) => ({ items: (await req(s.versions.index('node').getAll(id))).sort((a, b) => b.saved - a.saved) })),
  /** Folder asli di komputer yang dihubungkan. */
  folder: () => tx('readonly', async (s) => (await req(s.kv.get('folder'))) || {}),
  asal: () => tx('readonly', async (s) => { const o = {}, g = IDBKeyRange.bound('asal:', 'asal:\uffff'), k = await req(s.kv.getAllKeys(g)), v = await req(s.kv.getAll(g)); k.forEach((x, i) => { o[x.slice(5)] = v[i]; }); return o; }),
  /** Tempat asal file yang dihapus dari folder perangkat, supaya bisa dikembalikan ke sana. */
  dulu: () => tx('readonly', async (s) => (await req(s.kv.get('dulu'))) || {}),
  wall: () => tx('readonly', (s) => req(s.kv.get('latar'))),
  /** Catatan bacaan satu file: { judul, item: { id: catatan }, hapus: { id: waktu } }. */
  catatan: ({ id }) => tx('readonly', (s) => req(s.kv.get('catatan:' + id))),
  /** Pustaka referensi: { item: { id: entri }, hapus: { id: waktu } }. */
  pustaka: () => tx('readonly', (s) => pustakaKv(s)),
  /** Daftar jurnal (SINTA, Scopus, WoS) yang dimasukkan pengguna. */
  indeks: () => tx('readonly', async (s) => (await req(s.kv.get('indeks'))) || {}),
  catatanSemua: () => tx('readonly', (s) => catatanKv(s)),
  async usage() {
    const used = await tx('readonly', async (s) => [...await req(s.nodes.getAll()), ...await req(s.versions.getAll())].reduce((a, n) => a + n.size, 0));
    let e = {}; try { e = await navigator.storage.estimate(); } catch { /* hanya tersedia di https atau localhost */ }
    return { used, free: e.quota ? e.quota - e.usage : null };
  },
};
const catatanKv = async (s) => { const g = IDBKeyRange.bound('catatan:', 'catatan:\uffff'), k = await req(s.kv.getAllKeys(g)), v = await req(s.kv.getAll(g)); return k.map((x, i) => ({ id: x.slice(8), ...v[i] })); };
const pustakaKv = async (s) => (await req(s.kv.get('pustaka'))) || { item: {}, hapus: {} };
const POST = {
  indeks: ({ k, r }) => tx('readwrite', async (s) => { const d = (await req(s.kv.get('indeks'))) || {}; if (r) d[k] = r; else delete d[k]; s.kv.put(d, 'indeks'); }),
  /** Simpan atau hapus entri pustaka. Digabung di dalam transaksi supaya jendela lain tidak saling menimpa. */
  pustaka: ({ simpan = [], hapus = [] }) => tx('readwrite', async (s) => { const p = await pustakaKv(s), t = Date.now(); for (const e of simpan) { p.item[e.id] = e; delete p.hapus[e.id]; } for (const id of hapus) { delete p.item[id]; p.hapus[id] = t; } s.kv.put(p, 'pustaka'); }),
  /** Simpan satu catatan. Digabung di dalam transaksi supaya tab lain tidak saling menimpa. */
  catat: ({ id, judul, x }) => tx('readwrite', async (s) => {
    if (!await req(s.nodes.get(id))) throw new Error('File ini sudah dihapus, jadi catatannya tidak bisa disimpan.');
    const c = (await req(s.kv.get('catatan:' + id))) || { item: {}, hapus: {} }; c.judul = judul; if (x.hapus) { delete c.item[x.id]; c.hapus[x.id] = x.diubah; } else { c.item[x.id] = x; delete c.hapus[x.id]; } s.kv.put(c, 'catatan:' + id);
  }),
  /** Hubungan node dengan file asli di luar ekoffice. */
  asal: ({ id, link }) => tx('readwrite', async (s) => { if (link) s.kv.put(link, 'asal:' + id); else s.kv.delete('asal:' + id); }),
  dulu: ({ id, x }) => tx('readwrite', async (s) => { const o = { ...await req(s.kv.get('dulu')), [id]: x }; if (!x) delete o[id]; s.kv.put(o, 'dulu'); }),
  folder: ({ id, x }) => tx('readwrite', async (s) => { const o = { ...await req(s.kv.get('folder')), [id]: x }; if (!x) delete o[id]; s.kv.put(o, 'folder'); }),
  create: ({ parent, name, data }) => write((s, t) => { t.folder(parent); const blob = uid(); s.blobs.put(data, blob); return { node: t.put(fresh('file', t.free(cleanName(name), parent ?? null), parent ?? null, { blob, size: data.size })) }; }),
  /** Pintasan: file kecil yang menunjuk ke file atau folder lain (to). */
  shortcut: ({ id, parent }) => write((s, t) => { const n = t.get(id), blob = uid(), data = new Blob([n.name]); s.blobs.put(data, blob); parent = t.folder(parent); return { node: t.put(fresh('file', t.free(n.kind === 'folder' ? n.name + ' - pintasan' : n.name.replace(/(\.[^.]*)?$/, (x) => ' - pintasan' + x), parent), parent, { blob, size: data.size, to: n.to || id, toKind: n.kind })) }; }),
  wall: ({ data }) => tx('readwrite', async (s) => { s.kv.put(data, 'latar'); }),
  mkdir: ({ parent, name }) => write((s, t) => { t.folder(parent); return { node: t.put(fresh('folder', t.free(cleanName(name), parent ?? null), parent ?? null)) }; }),
  save: ({ id, rev, force, data }) => write(async (s, t) => {
    const n = t.get(id);
    if (t.hidden(n)) throw new Error('File ini ada di Sampah. Pulihkan dulu.');
    if (n.rev !== rev && !force) throw Object.assign(new Error('File sudah diubah di jendela lain.'), { conflict: true });
    return { rev: (await replace(s, t, n, data, force)).rev };
  }),
  rename: ({ id, name }) => write((s, t) => { const n = t.get(id); return { node: t.put({ ...n, name: t.free(cleanName(name), n.parent, id), mt: Date.now() }) }; }),
  move: ({ ids, parent }) => write((s, t) => { parent = t.folder(parent); const from = []; for (const id of ids) { const n = t.get(id); if (n.parent === parent) continue; if (parent && t.under(id).some((x) => x.id === parent)) throw new Error('Folder tidak bisa dipindahkan ke dalam dirinya sendiri.'); from.push([id, n.parent]); t.put({ ...n, parent, name: t.free(n.name, parent, id), mt: Date.now() }); } return { from }; }),
  copy: ({ ids, parent }) => write(async (s, t) => {
    parent = t.folder(parent); const made = [];
    const dup = async (n, p) => {
      const kids = t.children(n.id).filter((k) => !k.trashed); // diambil dulu supaya menyalin folder ke dalam dirinya tidak berulang
      const c = fresh(n.kind, t.free(n.name, p), p, { size: n.size, ...(n.to ? { to: n.to, toKind: n.toKind } : {}) });
      if (p === parent) made.push(c.id);
      if (n.kind === 'file') { c.blob = uid(); s.blobs.put(await req(s.blobs.get(n.blob)), c.blob); }
      t.put(c); for (const k of kids) await dup(k, c.id);
    };
    for (const id of ids) await dup(t.get(id), parent);
    return { ids: made };
  }),
  star: ({ id, on }) => write((s, t) => { t.put({ ...t.get(id), star: !!on }); }),
  trash: ({ ids }) => write((s, t) => { for (const id of ids) t.put({ ...t.get(id), trashed: now(), mt: Date.now() }); }),
  restore: ({ ids }) => write(async (s, t) => { for (const id of ids) { const n = t.get(id), lepas = t.luar(n) && !await req(s.kv.get('asal:' + id)), p = !lepas && n.parent && t.m.get(n.parent) && !t.hidden(t.m.get(n.parent)) ? n.parent : null; t.put({ ...n, trashed: null, parent: p, name: t.free(n.name, p, id), mt: Date.now() }); } }),
  purge: ({ ids, all }) => write(async (s, t) => {
    const gone = new Set();
    for (const id of all ? [...t.m.values()].filter((n) => n.trashed).map((n) => n.id) : ids) { if (!t.get(id).trashed) throw new Error('Pindahkan ke Sampah dulu.'); for (const n of t.under(id)) gone.add(n); }
    const dulu = await req(s.kv.get('dulu')); if (dulu) { for (const n of gone) delete dulu[n.id]; s.kv.put(dulu, 'dulu'); }
    for (const n of gone) { s.nodes.delete(n.id); s.kv.delete('catatan:' + n.id); if (n.blob) s.blobs.delete(n.blob); for (const v of await req(s.versions.index('node').getAll(n.id))) { s.versions.delete(v.id); s.blobs.delete(v.blob); } }
  }),
  version_restore: ({ id, version }) => write(async (s, t) => { const v = await req(s.versions.get(version)); if (!v || v.node !== id) throw new Error('Versi tidak ditemukan.'); return { rev: (await replace(s, t, t.get(id), await req(s.blobs.get(v.blob)), true)).rev }; }),
  prefs: (o) => tx('readwrite', async (s) => { s.kv.put({ ...await req(s.kv.get('prefs')), ...o }, 'prefs'); }),
};
export const get = async (a, q = {}) => GET[a](q);
export const post = async (a, b = {}) => (await POST[a](b)) || {};
export const prefs = () => tx('readonly', async (s) => (await req(s.kv.get('prefs'))) || {});
/** Isi file sebagai Blob, beserta data filenya. */
export const read = (id, { version, open } = {}) => tx(open ? 'readwrite' : 'readonly', async (s) => {
  const n = await req(s.nodes.get(id)); if (!n) throw Object.assign(new Error('File tidak ditemukan.'), { status: 404 });
  const v = version && await req(s.versions.get(version)), blob = await req(s.blobs.get(v ? v.blob : n.blob));
  if (!blob) throw new Error('Isi file tidak ditemukan.');
  if (open) s.nodes.put({ ...n, opened: Date.now() });
  return { node: n, blob };
});

/* ---------- paket pindahan (.aep, dulu .meja) ---------- */
const MAGIC = 'MEJA1\n';
/** ids kosong: seluruh data termasuk Sampah dan riwayat versi. */
export async function pack(ids) {
  return tx('readonly', async (s) => {
    const t = await tree(s), nodes = ids ? [...new Map(ids.flatMap((i) => t.under(i)).map((n) => [n.id, n])).values()].filter((n) => !n.trashed || ids.includes(n.id)) : [...t.m.values()];
    const vers = ids ? [] : await req(s.versions.getAll()), blobs = [], parts = [];
    for (const x of [...nodes.filter((n) => n.blob), ...vers]) { const b = await req(s.blobs.get(x.blob)); if (!b) continue; blobs.push([x.blob, b.size]); parts.push(b); }
    const ikut = new Set(nodes.map((n) => n.id)), catatan = (await catatanKv(s)).filter((c) => ikut.has(c.id));
    const pustaka = ids ? null : await pustakaKv(s), indeks = ids ? null : await req(s.kv.get('indeks'));
    const head = new TextEncoder().encode(JSON.stringify({ v: 1, made: now(), full: !ids, nodes, versions: vers, blobs, catatan, ...(pustaka && { pustaka }), ...(indeks && { indeks }) }));
    const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, head.length);
    return { blob: new Blob([MAGIC, len, head, ...parts], { type: 'application/octet-stream' }), count: nodes.filter((n) => n.kind === 'file').length, catatan: catatan.reduce((a, c) => a + Object.keys(c.item).length, 0), pustaka: pustaka ? Object.keys(pustaka.item).length : 0 };
  });
}
const num = (x, d = 0) => (Number.isFinite(x) && x >= 0 ? x : d), okId = (x) => typeof x === 'string' && /^[a-z0-9]{8,40}$/.test(x);
const str = (x, m) => (typeof x === 'string' ? x.slice(0, m) : ''), angka = (x) => (Number.isFinite(x) ? x : 0);
/** Catatan dari paket: hanya bidang yang dikenal, dengan jenis dan panjang yang benar. */
const catatanSah = (l) => (Array.isArray(l) ? l : []).filter((c) => okId(c?.id) && c.item && typeof c.item === 'object').map((c) => ({ id: c.id, judul: str(c.judul, 300), hapus: Object.fromEntries(Object.entries(c.hapus || {}).filter(([k, v]) => okId(k) && Number.isFinite(v))),
  item: Object.fromEntries(Object.values(c.item).filter((x) => okId(x?.id) && x.pos && typeof x.pos === 'object').map((x) => [x.id, { id: x.id, warna: str(x.warna, 12), kutip: str(x.kutip, 5000), isi: str(x.isi, 50000), label: str(x.label, 300), dibuat: num(x.dibuat), diubah: num(x.diubah), pos: { i: num(x.pos.i), u: num(x.pos.u), y: num(x.pos.y), ...(x.pos.asli ? { asli: str(x.pos.asli, 5000) } : {}), ...(x.pos.path ? { path: str(x.pos.path, 500) } : {}), ...(Array.isArray(x.pos.r) ? { r: x.pos.r.filter(Array.isArray).slice(0, 400).map((r) => r.slice(0, 5).map(angka)) } : {}) } }])) }));
/** Pustaka dari paket: hanya bidang yang dikenal. */
const orangSah = (l) => (Array.isArray(l) ? l : []).slice(0, 500).map((p) => (p?.corporate ? { corporate: str(p.corporate, 300) } : { last: str(p?.last, 200), first: str(p?.first, 200), middle: str(p?.middle, 200) }));
const teksSah = (o, m) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^\w{1,40}$/.test(k) && typeof v === 'string').map(([k, v]) => [k, v.slice(0, m)]));
const pustakaSah = (p) => ({ hapus: Object.fromEntries(Object.entries(p?.hapus || {}).filter(([k, v]) => okId(k) && Number.isFinite(v))), item: Object.values(p?.item || {}).filter((e) => okId(e?.id) && typeof e.tag === 'string' && /^[^\s"\\]{1,60}$/.test(e.tag)).map((e) => ({ id: e.id, tag: e.tag, type: str(e.type, 40) || 'Misc', guid: str(e.guid, 60), names: Object.fromEntries(Object.entries(e.names || {}).filter(([k]) => /^\w{1,40}$/.test(k)).map(([k, v]) => [k, orangSah(v)])), fields: teksSah(e.fields, 3000), doi: str(e.doi, 300), abstrak: str(e.abstrak, 12000), catatan: str(e.catatan, 50000), koleksi: (Array.isArray(e.koleksi) ? e.koleksi : []).map((k) => str(k, 80)).filter(Boolean).slice(0, 50), pdf: /^https?:/.test(e.pdf) ? str(e.pdf, 2000) : '', ditarik: !!e.ditarik, ...(okId(e.berkas) ? { berkas: e.berkas } : {}), dibuat: num(e.dibuat), diubah: num(e.diubah) })) });
/** Daftar jurnal dari paket: bentuk yang salah dibuang. */
const indeksSah = (d) => Object.fromEntries(['scopus', 'wos', 'jurnal'].flatMap((k) => {
  const r = d?.[k]; if (typeof r?.isi !== 'string' || !r.isi || r.isi.length > 2e7) return []; const u = { isi: r.isi, n: num(r.n), file: str(r.file, 120), tanggal: num(r.tanggal), dibuat: num(r.dibuat) };
  if (k !== 'jurnal') return r.isi.length % 9 || /[^\dX]/.test(r.isi) ? [] : [[k, u]];
  if (!r.isi.split('\n').every((b) => /^[\dX ]{8,90}\|[0-4]\|[0-4athd]\|[^|]{0,40}\|\d{0,6}$/.test(b))) return [];
  return [[k, { ...u, catatan: (Array.isArray(r.catatan) ? r.catatan : ['']).map((x) => str(x, 400)), jumlah: Object.fromEntries(['sinta', 'sinta1', 'sinta2', 'sinta3', 'sinta4', 'scopus', 'wos'].map((x) => [x, num(r.jumlah?.[x])])) }]];
}));
/** Baca dan periksa paket sebelum apa pun ditulis. */
export async function inspect(file) {
  const bad = () => new Error('Ini bukan paket ekoffice, atau filenya rusak.');
  const h = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  if (h.length < 10 || new TextDecoder().decode(h.slice(0, 6)) !== MAGIC) throw bad();
  const len = new DataView(h.buffer).getUint32(6);
  let d; try { d = JSON.parse(await file.slice(10, 10 + len).text()); } catch { throw bad(); }
  if (!Array.isArray(d.nodes) || !Array.isArray(d.blobs)) throw bad();
  if (d.v !== 1) throw new Error('Paket ini dibuat oleh versi ekoffice yang lebih baru. Perbarui ekoffice di perangkat ini.');
  const blobs = new Map(); let at = 10 + len;
  for (const [id, size] of d.blobs) { blobs.set(id, file.slice(at, at + num(size))); at += num(size); }
  if (at !== file.size) throw new Error('Paket tidak lengkap. Pindahkan sekali lagi.');
  const nodes = d.nodes.filter((n) => okId(n?.id) && (n.kind === 'folder' || (n.kind === 'file' && blobs.has(n.blob)))).map((n) => ({ id: n.id, kind: n.kind, name: cleanName(n.name || 'Tanpa nama'), parent: okId(n.parent) ? n.parent : null, ...(okId(n.to) ? { to: n.to, toKind: n.toKind === 'folder' ? 'folder' : 'file' } : {}), blob: n.kind === 'file' ? n.blob : undefined, size: n.kind === 'file' ? blobs.get(n.blob).size : 0, rev: 1, trashed: n.trashed ? num(n.trashed) : null, star: !!n.star, opened: num(n.opened), created: num(n.created), updated: num(n.updated), mt: num(n.mt) }));
  return { nodes, versions: (d.versions || []).filter((v) => okId(v?.id) && blobs.has(v.blob)), blobs, catatan: catatanSah(d.catatan), pustaka: pustakaSah(d.pustaka), indeks: indeksSah(d.indeks), files: nodes.filter((n) => n.kind === 'file').length };
}
const same = async (a, b) => { if (a.size !== b.size) return false; const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]), p = new Uint8Array(x), q = new Uint8Array(y); return p.every((v, i) => v === q[i]); };
/** Gabungkan paket ke data perangkat ini. Bila satu file berubah di dua tempat, yang terbaru dipakai dan yang lain masuk Riwayat versi. */
export async function merge(p) {
  const mem = new Map(), r = { added: 0, updated: 0, kept: 0 };
  // baca dan bandingkan di luar transaksi: IndexedDB menutup transaksi yang menunggu pembacaan file
  const load = async (id) => { if (!mem.has(id)) mem.set(id, new Blob([await p.blobs.get(id).arrayBuffer()])); return mem.get(id); };
  const local = await tx('readonly', async (s) => { const m = new Map(); for (const n of await req(s.nodes.getAll())) m.set(n.id, { n, b: n.blob && await req(s.blobs.get(n.blob)) }); return m; });
  const eq = new Set();
  for (const n of p.nodes) { const l = local.get(n.id); if (n.blob) { await load(n.blob); if (l?.b && await same(l.b, mem.get(n.blob))) eq.add(n.id + l.n.blob); } }
  for (const v of p.versions) await load(v.blob);
  await write(async (s, t) => {
    const todo = [], jadi = new Map();
    for (const n of p.nodes) {
      const l = t.m.get(n.id);
      if (!l || l.kind !== n.kind) { const x = { ...n, id: l ? uid() : n.id }; if (n.blob) { x.blob = uid(); s.blobs.put(mem.get(n.blob), x.blob); if (n.kind === 'file') r.added++; } todo.push(x); jadi.set(n.id, x.id); t.m.set(x.id, x); continue; }
      const x = { ...l, star: l.star || n.star, opened: Math.max(l.opened, n.opened) };
      if (n.mt > l.mt) Object.assign(x, { name: n.name, parent: n.parent, trashed: n.trashed, mt: n.mt });
      if (n.blob && !eq.has(n.id + l.blob)) {
        const id = uid(); s.blobs.put(mem.get(n.blob), id);
        if (n.updated >= l.updated) { await toHistory(s, l); Object.assign(x, { blob: id, size: n.size, updated: n.updated, rev: l.rev + 1 }); r.updated++; } else { await toHistory(s, { id: l.id, blob: id, size: n.size, updated: n.updated }); r.kept++; }
      }
      todo.push(x); t.m.set(x.id, x);
    }
    for (const { id, judul, item, hapus } of p.catatan || []) { // per catatan, yang terakhir diubah yang dipakai
      const ke = jadi.get(id) || id; if (t.m.get(ke)?.kind !== 'file') continue; const c = (await req(s.kv.get('catatan:' + ke))) || { judul, item: {}, hapus: {} };
      for (const x of Object.values(item)) if (x.diubah > Math.max(c.item[x.id]?.diubah || 0, c.hapus[x.id] || 0)) { c.item[x.id] = x; delete c.hapus[x.id]; }
      for (const [k, w] of Object.entries(hapus)) if (w >= (c.item[k]?.diubah || 0) && w > (c.hapus[k] || 0)) { delete c.item[k]; c.hapus[k] = w; }
      s.kv.put(c, 'catatan:' + ke);
    }
    if (p.pustaka && (p.pustaka.item.length || Object.keys(p.pustaka.hapus).length)) { // per entri, yang terakhir diubah yang dipakai
      const c = await pustakaKv(s), tag = new Map(Object.values(c.item).map((e) => [e.tag.toLowerCase(), e.id]));
      for (const e of p.pustaka.item) if (e.diubah > Math.max(c.item[e.id]?.diubah || 0, c.hapus[e.id] || 0)) {
        let k = e.tag; for (let i = 2; tag.has(k.toLowerCase()) && tag.get(k.toLowerCase()) !== e.id; i++) k = `${e.tag}-${i}`;
        tag.set(k.toLowerCase(), e.id); c.item[e.id] = { ...e, tag: k, ...(e.berkas && jadi.get(e.berkas) && { berkas: jadi.get(e.berkas) }) }; delete c.hapus[e.id];
      }
      for (const [k, w] of Object.entries(p.pustaka.hapus)) if (w >= (c.item[k]?.diubah || 0) && w > (c.hapus[k] || 0)) { delete c.item[k]; c.hapus[k] = w; }
      s.kv.put(c, 'pustaka');
    }
    if (Object.keys(p.indeks || {}).length) { const c = (await req(s.kv.get('indeks'))) || {}; for (const [k, v] of Object.entries(p.indeks)) if (v.dibuat > (c[k]?.dibuat || 0)) c[k] = v; s.kv.put(c, 'indeks'); }
    // folder induk yang tidak ikut dipindahkan, atau yang jadi melingkar, diganti Beranda
    for (const x of todo) { if (x.parent && t.m.get(x.parent)?.kind !== 'folder') x.parent = null; const seen = new Set([x.id]); for (let c = t.m.get(x.parent); c; c = t.m.get(c.parent)) { if (seen.has(c.id)) { x.parent = null; break; } seen.add(c.id); } }
    const nt = new Tree([...t.m.values()], s);
    for (const x of todo) { if (!x.trashed) x.name = nt.free(x.name, x.parent, x.id); nt.put(x); }
    for (const v of p.versions) if (nt.m.has(v.node) && !await req(s.versions.get(v.id))) { const id = uid(); s.blobs.put(mem.get(v.blob), id); s.versions.put({ id: v.id, node: v.node, blob: id, size: mem.get(v.blob).size, updated: num(v.updated), saved: num(v.saved) }); }
  });
  return r;
}

/* ---------- unduhan folder sebagai ZIP (tanpa kompresi) ---------- */
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const collect = (ids) => tx('readonly', async (s) => {
  const t = await tree(s), out = [];
  const walk = async (n, dir) => { const p = dir + n.name; if (n.kind === 'file') out.push([p, await req(s.blobs.get(n.blob))]); else { out.push([p + '/', new Blob()]); for (const k of t.children(n.id)) if (!k.trashed) await walk(k, p + '/'); } };
  for (const i of ids) await walk(t.get(i), '');
  return out;
});
export async function tarball(ids) {
  const enc = new TextEncoder(), parts = [];
  const head = (name, size, type) => { const u = new Uint8Array(512), put = (o, x) => u.set(typeof x === 'string' ? enc.encode(x) : x, o), oct = (n, l) => n.toString(8).padStart(l - 1, '0') + '\0'; put(0, name.subarray(0, 100)); put(100, '0000644\0'); put(108, oct(0, 8)); put(116, oct(0, 8)); put(124, oct(size, 12)); put(136, oct(Math.floor(Date.now() / 1000), 12)); put(148, '        '); put(156, type); put(257, 'ustar\x0000'); put(148, u.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 '); return u; };
  const add = (name, blob, type) => { parts.push(head(name, blob.size, type), blob, new Uint8Array((512 - blob.size % 512) % 512)); };
  for (const [name, b] of await collect(ids)) { const n = enc.encode(name); if (n.length > 100) add(enc.encode('././@LongLink'), new Blob([n, new Uint8Array(1)]), 'L'); add(n, b, name.endsWith('/') ? '5' : '0'); }
  return new Blob([...parts, new Uint8Array(1024)], { type: 'application/x-tar' });
}
export const zip = async (ids) => zipFiles(await collect(ids));
/** files: [[nama, Blob]]. Disimpan tanpa kompresi. */
export async function zipFiles(files) {
  const parts = [], dir = []; let at = 0, dl = 0;
  for (const [name, b] of files) {
    let c = ~0; for (const x of new Uint8Array(await b.arrayBuffer())) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
    const nm = new TextEncoder().encode(name), mk = (n, f) => { const u = new Uint8Array(n); f(new DataView(u.buffer)); return u; };
    const core = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, ~c >>> 0, true); v.setUint32(o + 14, b.size, true); v.setUint32(o + 18, b.size, true); v.setUint16(o + 22, nm.length, true); };
    const here = at;
    parts.push(mk(30, (v) => { v.setUint32(0, 0x04034b50, true); core(v, 4); }), nm, b); at += 30 + nm.length + b.size;
    dir.push(mk(46, (v) => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); core(v, 6); v.setUint32(42, here, true); }), nm); dl += 46 + nm.length;
  }
  const end = new Uint8Array(22), v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, dl, true); v.setUint32(16, at, true);
  return new Blob([...parts, ...dir, end], { type: 'application/zip' });
}

/** Titipan kecil per perangkat, misalnya jadwal iklan. Tidak ikut cadangan. */
export const titip = (k, v) => tx('readwrite', async (s) => { s.kv.put(v, 'titip:' + k); });
/** Ubah titipan dalam satu langkah, aman walaupun ekoffice terbuka di beberapa tab. f mengubah isinya di tempat; hasil f dikembalikan. */
export const titipUbah = (k, f) => tx('readwrite', async (s) => { const x = (await req(s.kv.get('titip:' + k))) || {}, r = f(x); s.kv.put(x, 'titip:' + k); return r; });
export const titipan = (k) => tx('readonly', (s) => req(s.kv.get('titip:' + k)));

/* ---------- font yang dipasang di browser ini ---------- */
export const fontPut = (f) => tx('readwrite', async (s) => { s.kv.put(f, 'font:' + f.name); });
export const fontDel = (name) => tx('readwrite', async (s) => { s.kv.delete('font:' + name); });
export const fontAll = () => tx('readonly', (s) => req(s.kv.getAll(IDBKeyRange.bound('font:', 'font:\uffff'))));
