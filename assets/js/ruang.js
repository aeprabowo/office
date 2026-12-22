// Ruang kerja bersama: layanan ruang milik editor Puter, dijalankan di perangkat yang membagikan dokumen, bukan di server.
// Semua isinya ada di memori saja dan hilang saat jendela ekoffice ditutup. Dipakai oleh sambung.js sebagai Web Worker.
const kv = new Map(), files = new Map(), routes = {}, missing = () => Object.assign(new Error('not found'), { code: 'subject_does_not_exist' });
const live = (k) => { const x = kv.get(k); if (!x) return null; if (x.until && x.until <= Date.now() / 1000) { kv.delete(k); return null; } return x; };
const store = {
  get: async (k) => (Array.isArray(k) ? Promise.all(k.map(store.get)) : structuredClone(live(k)?.v ?? null)),
  async set(k, v, until) { kv.set(k, { v: structuredClone(v), until: Number.isFinite(until) ? until : 0 }); return true; },
  async del(k) { kv.delete(k); return true; },
  async incr(k, n = 1) { const x = live(k), v = Number(x?.v || 0) + n; kv.set(k, { v, until: x?.until || 0 }); return v; },
  async expire(k, s) { const x = live(k); if (x) x.until = Date.now() / 1000 + s; return !!x; },
  async update(k, patch) { const x = live(k); if (!x) throw missing(); for (const [p, v] of Object.entries(patch)) x.v[p.replace(/^\["|"\]$/g, '')] = structuredClone(v); return structuredClone(x.v); },
  async list(o) {
    const p = String(o.pattern ?? o).replace(/\*$/, ''), l = [...kv.keys()].filter((k) => k.startsWith(p) && live(k)).sort(); if (o.reverse) l.reverse();
    const at = Number(o.cursor || 0), n = o.limit || l.length, part = l.slice(at, at + n);
    return { items: part.map((key) => (o.returnValues ? { key, value: structuredClone(kv.get(key).v) } : key)), cursor: at + n < l.length ? String(at + n) : undefined };
  },
};
const fs = {
  // Hanya berkas milik ruang. File pengguna selalu ditulis oleh editor pemiliknya sendiri.
  async write(p, d) { if (p[0] === '/' || p[0] === '~') throw new Error('Bukan berkas ruang.'); files.set(p, d instanceof Blob ? d : new Blob([d])); return { path: p }; },
  async read(p) { if (!files.has(p)) throw missing(); return files.get(p); },
  async stat(p) { if (!files.has(p)) throw missing(); return { path: p, size: files.get(p).size }; },
  async delete(p) { for (const k of [...files.keys()]) if (k === p || k.startsWith(p + '/')) files.delete(k); },
};
let app, self_ = { uuid: '', username: '' };
const add = (m) => (p, f) => { routes[app][m + p] = f; };
self.router = { get: add('GET'), post: add('POST'), put: add('PUT'), delete: add('DELETE'), custom: (m, p, f) => add(m)(p, f) };
self.me = { puter: { kv: store, fs, auth: { getUser: async () => ({ ...self_ }) } } };
const load = (a) => { if (routes[a]) return; routes[app = a] = {}; try { importScripts(`../../editor/${a}/worker/${a}-worker.js`); } catch (e) { delete routes[a]; throw e; } };
// Pengirim sudah dikenali oleh sambungan langsung antarperangkat, jadi layanan menerimanya sebagai sesi yang sah.
const TOKEN = `x.${btoa('{"type":"session"}')}.x`;
self.onmessage = async ({ data: m }) => {
  if (m.me) { self_ = m.me; return; }
  if (m.timer) { setTimeout(() => postMessage({ timer: m.timer }), m.ms); return; } // pewaktu di sini tidak diperlambat saat tab di latar
  try {
    load(m.app);
    const r = await routes[m.app]['POST/api']({ request: new Request('https://ruang.puter.work/api', { method: 'POST', body: m.body, headers: { 'puter-auth': TOKEN } }), user: { puter: { auth: { getUser: async () => ({ ...m.user }) } } } });
    postMessage({ id: m.id, status: r.status, text: await r.text() });
  } catch (e) { postMessage({ id: m.id, status: 500, text: JSON.stringify({ message: e.message }) }); }
};
