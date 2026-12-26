/*
 * Pengganti SDK Puter untuk ekoffice. Editor dari github.com/HeyPuter/everything memanggil objek global `puter`;
 * di sini semuanya dilayani di perangkat ini: file dari penyimpanan ekoffice (IndexedDB), AI dari pengaturan AI ekoffice.
 * Tidak ada akun Puter dan tidak ada data yang dikirim ke puter.com.
 */
(() => {
  const host = (() => { try { return window.frameElement?.eko; } catch { return null; } })();
  if (!host) { location.replace(new URL('../../', document.baseURI)); return; }
  host.hias?.(document); // warna pilihan pengguna
  host.equip?.(window); // aplikasi Android: unduhan dan cetak lewat aplikasi
  if (host.sisipGambar) window.ekoPilihGambar = () => host.sisipGambar(); // dipanggil dari menu gambar tiap editor
  // Di http biasa (HP lewat WiFi) browser tidak menyediakan randomUUID
  if (!crypto.randomUUID) crypto.randomUUID = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-'); };
  // Tema mengikuti ekoffice, sampai diubah sendiri di dalam editor
  try { if (localStorage.getItem('eko-tema') !== host.theme) { localStorage.setItem('eko-tema', host.theme); localStorage.setItem('eko-tema-sel', '1'); for (const k of ['documents:theme', 'spreadsheet:theme', 'presentation:theme', 'pdf-editor:theme', 'whiteboard-theme', 'video-studio:theme']) localStorage.setItem(k, host.theme); if (document.documentElement.dataset.editor === 'foto') { const k = 'photo-studio-preferences', p = JSON.parse(localStorage.getItem(k) || 'null') || {}; localStorage.setItem(k, JSON.stringify({ ...p, theme: host.theme })); } const r = document.documentElement; if (/^(documents|spreadsheet)$/.test(r.dataset.editor)) { if (host.theme === 'system') delete r.dataset.theme; else r.dataset.theme = host.theme; } } } catch { /* penyimpanan lokal dimatikan */ }
  const base = document.currentScript.src, store = import(new URL('../assets/js/store.js', base).href);
  const FOLDERS = { Documents: /\.(docx|docm|dotx)$/i, Spreadsheets: /\.(xlsx|xlsm)$/i, Presentations: /\.pptx$/i, 'PDF Editor': /\.pdf$/i };
  const MIME = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', csv: 'text/csv', txt: 'text/plain', json: 'application/json' };
  const missing = (p) => Object.assign(new Error(`${p} does not exist`), { code: 'subject_does_not_exist' });
  const done = (x) => { host.changed(); return x; };

  /* ---------- letak file: "/Folder/Nama.docx", tanpa folder khusus aplikasi ---------- */
  const parts = (p) => { const l = String(p).replace(/^~/, '').split('/').filter((x) => x && x !== '.'); if (/^[~/]/.test(p)) return l; if (l[0] in FOLDERS) l.shift(); else if (l.length) return ['.editor', ...l]; return l.length && (l[0][0] === '.' || l[0] === 'Templates' || l[0] === 'Trash') ? ['.editor', ...l] : l; };
  const all = async () => { const s = await store; return s.tx('readonly', (t) => s.tree(t)); };
  const pathOf = (t, n) => { const l = []; for (let c = n; c; c = t.m.get(c.parent)) l.unshift(c.name); return '/' + l.join('/'); };
  const item = (t, n) => ({ path: pathOf(t, n), name: n.name, is_dir: n.kind === 'folder', isDirectory: n.kind === 'folder', size: n.kind === 'folder' ? null : n.size, modified: n.updated, created: n.created, uid: n.id, id: n.id });
  function locate(t, p) {
    if (p && typeof p === 'object') { const n = t.m.get(p.uid || p.id); return n && !t.hidden(n) ? n : p.path ? locate(t, p.path) : null; }
    let at = null; const l = parts(p);
    for (const name of l) { const k = name.toLowerCase(); at = t.children(at?.id ?? null).find((n) => !n.trashed && n.name.toLowerCase() === k); if (!at) return null; }
    return at;
  }
  const need = (t, p) => { const n = locate(t, p); if (!n) throw missing(typeof p === 'object' ? p.uid : p); return n; };
  let folders = Promise.resolve();
  const folderFor = (l) => (folders = folders.catch(() => {}).then(() => makeFolders(l)));
  async function makeFolders(l) {
    const s = await store; let id = null;
    for (const name of l) { const t = await all(), n = t.children(id).find((x) => !x.trashed && x.kind === 'folder' && x.name.toLowerCase() === name.toLowerCase()); id = n ? n.id : (await s.post('mkdir', { parent: id, name })).node.id; }
    return id;
  }
  const one = async (id) => { const t = await all(); return item(t, t.get(id)); };
  const blobOf = (d, name) => new Blob([d ?? ''], { type: d?.type || MIME[/\.([^.]+)$/.exec(name)?.[1]?.toLowerCase()] || '' });

  const fs = {
    async stat(p) { const t = await all(); if (typeof p === 'string' && !parts(p).length) return { path: '/', name: 'Beranda', is_dir: true, uid: 'root', size: null, modified: 0, created: 0 }; return item(t, need(t, p)); },
    async readdir(p) {
      const t = await all(), app = !/^[~/]/.test(p) && FOLDERS[String(p).replace(/\/+$/, '')];
      if (app) return [...t.m.values()].filter((n) => n.kind === 'file' && app.test(n.name) && !t.hidden(n) && !t.dot(n)).map((n) => item(t, n));
      const l = parts(p), n = l.length ? need(t, p) : null;
      return t.children(n?.id ?? null).filter((x) => !x.trashed).map((x) => item(t, x));
    },
    async read(p) { const n = need(await all(), p), r = await (await store).read(n.id, { open: true }); return blobOf(r.blob, n.name); },
    async write(p, data, o = {}) {
      const s = await store, t = await all(), l = parts(typeof p === 'string' ? p : p.path), name = l.pop() || 'Tanpa nama', body = blobOf(data, name), old = o.dedupeName ? null : locate(t, p);
      if (old) {
        if (o.overwrite === false) throw Object.assign(new Error('A file with this name already exists'), { code: 'item_with_same_name_exists' });
        for (let k = 0; ; k++) try { await s.post('save', { id: old.id, rev: (await s.read(old.id)).node.rev, data: body }); break; } catch (e) { if (!e.conflict || k > 3) throw e; }
        return done(await one(old.id));
      }
      const r = await s.post('create', { parent: await folderFor(l), name, data: body });
      return done(await one(r.node.id));
    },
    async mkdir(p) { return done(await one(await folderFor(parts(p)))); },
    async rename(p, name) { const n = need(await all(), p); await (await store).post('rename', { id: n.id, name }); return done(await one(n.id)); },
    async delete(p) { const t = await all(), s = await store, l = [p].flat().map((x) => need(t, x)), own = l.filter((n) => t.dot(n)).map((n) => n.id); await s.post('trash', { ids: l.map((n) => n.id) }); if (own.length) await s.post('purge', { ids: own }); done(); },
    async copy(a, b) { const t = await all(), n = need(t, a), l = parts(b); await (await store).post('copy', { ids: [n.id], parent: await folderFor(l) }); return done({ name: n.name }); },
    async move(a, b) { const t = await all(), n = need(t, a); await (await store).post('move', { ids: [n.id], parent: await folderFor(parts(b)) }); return done(await one(n.id)); },
    async getReadURL(p) { return URL.createObjectURL(await fs.read(p)); },
    async space() { const u = await (await store).get('usage'); return { used: u.used, capacity: u.used + (u.free || 0) }; },
  };

  /* ---------- pengaturan kecil milik editor ---------- */
  const kvtx = async (mode, fn) => { const s = await store; return s.tx(mode, (t) => fn(t.kv, s.req)); };
  // Kerja bersama: ruangnya ada di memori halaman ekoffice pemilik dokumen (assets/js/ruang.js), jadi ingatannya juga hanya di memori
  const app = /\/editor\/([a-z]+)\//.exec(location.pathname)?.[1], RUANG = /^(documents-collab-(room|file):|spreadsheet-collab-file-)/, ingat = host.ingat ||= new Map();
  let kunci, build;
  async function bersama(k) {
    if (/-auth-v1:/.test(k)) { kunci ||= crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']).then(async (p) => ({ privateKey: await crypto.subtle.exportKey('jwk', p.privateKey), publicKey: await crypto.subtle.exportKey('jwk', p.publicKey) })); return { keys: await kunci, path: 'eko', token: 'eko', expires: Date.now() + 864e5 }; }
    build ||= fetch(new URL(`worker/${app}-worker.js`, document.baseURI)).then((r) => r.text()).then((t) => ({ build: /-worker build=([a-f0-9]+)/.exec(t)[1], builtAt: Number(/ at=(\d+)/.exec(t.slice(0, 150))?.[1]) || 0 }));
    return { name: 'eko', path: 'eko', server: await (await host.net()).serverku(app), ...await build };
  }
  const kv = {
    async get(k) {
      if (/^(documents-collab|spreadsheet-collab|whiteboard-collaboration)-(auth|worker)-v1/.test(k)) return bersama(k);
      if (RUANG.test(k)) return ingat.get(k) ?? null;
      const v = await kvtx('readonly', async (t, r) => (await r(t.get('puter:' + k))) ?? null);
      // Spreadsheet menyimpan temanya di sini, bukan di localStorage
      if (k !== 'spreadsheet:settings:v1' || !localStorage.getItem('eko-tema-sel')) return v;
      localStorage.removeItem('eko-tema-sel');
      const next = { ...(typeof v === 'string' ? JSON.parse(v) : v), theme: host.theme }; await kv.set(k, next); return next;
    },
    set: async (k, v) => RUANG.test(k) ? !!ingat.set(k, v) : kvtx('readwrite', async (t) => { t.put(JSON.parse(JSON.stringify(v ?? null)), 'puter:' + k); return true; }),
    del: async (k) => RUANG.test(k) ? (ingat.delete(k), true) : kvtx('readwrite', async (t) => { t.delete('puter:' + k); return true; }),
    list: (pat = '*', vals) => kvtx('readonly', async (t, r) => { const g = IDBKeyRange.bound('puter:', 'puter:\uffff'), k = await r(t.getAllKeys(g)), v = await r(t.getAll(g)), pre = String(pat).replace(/\*$/, ''); return k.map((x, i) => ({ key: x.slice(6), value: v[i] })).filter((x) => x.key.startsWith(pre)).map((x) => (vals === true || pat === true ? x : x.key)); }),
    incr: async (k, n = 1) => { const v = Number(await kv.get(k) || 0) + n; await kv.set(k, v); return v; },
  };

  /* ---------- AI ---------- */
  async function chat(prompt, ...rest) {
    const opt = rest.filter((x) => x && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Blob)).pop() || {}, pic = rest.find((x) => typeof x === 'string' && /^(data|https?):/.test(x)) || rest.find((x) => x instanceof Blob);
    let msgs = Array.isArray(prompt) ? prompt : [{ role: 'user', content: String(prompt) }];
    if (pic) { const url = typeof pic === 'string' ? pic : await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(pic); }); msgs = [{ role: 'user', content: [{ type: 'text', text: String(prompt) }, { type: 'image_url', image_url: { url } }] }]; }
    const r = await host.ai(JSON.parse(JSON.stringify(msgs)), { tools: opt.tools, max: opt.max_tokens, signal: opt.signal });
    const message = { role: 'assistant', content: r.text, tool_calls: r.calls?.length ? r.calls : undefined };
    if (!opt.stream) return { message, finish_reason: r.cut ? 'length' : 'stop', toString: () => r.text, valueOf: () => r.text };
    return (async function* () {
      for (const w of r.text.match(/[\s\S]{1,60}(?=\s|$)|[\s\S]{1,60}/g) || []) { yield { type: 'text', text: w }; await new Promise((ok) => setTimeout(ok, 12)); }
      for (const c of r.calls || []) { let input = c.function?.arguments ?? {}; if (typeof input === 'string') try { input = input.trim() ? JSON.parse(input) : {}; } catch { input = { __unreadable: input }; } yield { type: 'tool_use', id: c.id, name: c.function?.name, input }; }
      if (r.cut) yield { type: 'usage', finish_reason: 'length', usage: { completion_tokens: opt.max_tokens } };
    })();
  }

  const foto = /\/(foto|video)\//.test(location.pathname), dataURL = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  /** Gambar dari kalimat, sebagai elemen <img> seperti SDK Puter. */
  async function txt2img(prompt, opt = {}) {
    if (prompt?.prompt) opt = prompt;
    const acuan = await Promise.all([opt.input_images || opt.input_image || []].flat().map((x) => (x instanceof Blob ? dataURL(x) : x)));
    const g = await host.gambar(String(prompt?.prompt ?? prompt), { signal: opt.signal, ...(opt.ratio && { rasio: opt.ratio }), acuan, mutu: opt.quality, pakai: opt.model || undefined, asli: foto }), i = new Image();
    i.src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(g.blob); }); await i.decode(); return i;
  }

  // Editor foto menampilkan sendiri kemajuan AI di panel asistennya
  if (/\/foto\//.test(location.pathname)) host.status = (t) => dispatchEvent(new CustomEvent('eko-ai-status', { detail: t || '' }));
  /** Pengguna memilih gambar bebas pakai, atau AI yang menggambarnya. Hasilnya Blob, atau undefined bila dibatalkan. */
  async function pickImage({ search = '', description = '', ratio, signal } = {}) {
    const v = await host.pilihGambar({ kata: search.slice(0, 80), inggris: true, untuk: description.slice(0, 120), perintah: description, rasio: ratio });
    return signal?.aborted ? undefined : v?.blob;
  }

  /** Video, suara, dan teks dari suara. Hasilnya berupa alamat sementara, seperti SDK Puter. */
  const sumber = (b) => ({ src: URL.createObjectURL(b), dataset: { mimeType: b.type }, getAttribute: () => null });
  const bidang = (x) => (x instanceof Blob ? dataURL(x) : x);
  async function txt2vid(prompt, opt = {}) {
    if (prompt?.prompt) opt = prompt;
    return sumber((await host.video(String(prompt?.prompt ?? prompt), { detik: opt.seconds, rasio: opt.aspect, awal: await bidang(opt.input_reference), akhir: await bidang(opt.last_frame), suara: opt.generate_audio, hindari: opt.negative_prompt, pakai: opt.model && opt.model !== 'auto' ? opt.model : undefined, signal: opt.signal })).blob);
  }
  const txt2speech = async (teks, opt = {}) => sumber((await host.bacakan(teks, { suara: opt.suara, signal: opt.signal })).blob);
  const speech2txt = async (file, opt = {}) => { if (!(file instanceof Blob)) { opt = file; file = opt.file; } return host.dengar(file, { bahasa: opt.language, signal: opt.signal }); };

  /** Dialog yang bisa dibatalkan: SDK Puter menaruh janji kedua yang selesai dengan undefined saat batal. */
  const asked = (work) => { let ok; const p = new Promise((r) => { ok = r; }); p.undefinedOnCancel = work.then((x) => { if (x) ok(x); return x || undefined; }, () => undefined); return p; };

  /* ---------- papan tulis: satu papan = satu file .papan ---------- */
  const wb = /\/whiteboard\//.test(location.pathname), files = new Map(), wait = new Map();
  const safe = (t) => (String(t || '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 150) || 'Papan tulis') + '.papan';
  let chain = Promise.resolve();
  const flushOne = (id) => { const w = wait.get(id); if (!w) return chain; wait.delete(id); clearTimeout(w.timer); return chain = chain.catch(() => {}).then(() => put(id, w.json, w.title, w.gone)).catch((e) => host.error(e)); };
  const flush = () => { for (const id of [...wait.keys()]) flushOne(id); return chain; };
  async function put(id, json, title, gone) {
    const s = await store, f = files.get(id);
    if (gone) { files.delete(id); if (f) await s.post('trash', { ids: [f.id] }); return done(); }
    if (!f) { const r = await s.post('create', { parent: host.parent ?? null, name: safe(title), data: new Blob([json], { type: 'application/json' }) }); files.set(id, { id: r.node.id, title }); return done(); }
    await s.post('save', { id: f.id, force: true, data: new Blob([json], { type: 'application/json' }) });
    if (f.title !== title) { f.title = title; const r = await s.post('rename', { id: f.id, name: safe(title) }); if (r?.node) f.title = title; }
    done();
  }
  if (wb) {
    window.eko = { boards: {
      async load() {
        await flush(); if (host.tamu) return []; // papan milik orang lain hanya dipinjam
        const s = await store, t = await all(), out = [], open = host.items?.[0]?.uid; host.items = null; files.clear();
        const l = [...t.m.values()].filter((n) => n.kind === 'file' && /\.papan$/i.test(n.name) && !t.hidden(n) && (!t.dot(n) || n.id === open)).sort((a, b) => a.created - b.created);
        for (const n of l) {
          let b; try { b = JSON.parse(await (await s.read(n.id, { open: n.id === open })).blob.text()); } catch { continue; }
          if (!b || !Array.isArray(b.items)) continue;
          if (!b.id || files.has(b.id)) b.id = crypto.randomUUID(); // salinan file adalah papan tersendiri
          b.title = n.name.replace(/\.papan$/i, ''); b.updated ||= n.updated; delete b.deletedAt; delete b.shared;
          files.set(b.id, { id: n.id, title: b.title }); out.push(b);
          if (n.id === open) history.replaceState(null, '', '#local=' + encodeURIComponent(b.id));
        }
        return out;
      },
      save(b) { if (host.tamu) return; const w = wait.get(b.id); clearTimeout(w?.timer); wait.set(b.id, { json: JSON.stringify(b), title: b.title, gone: !!b.deletedAt, timer: setTimeout(() => flushOne(b.id), 700) }); },
      remove(id) { if (host.tamu) return; wait.delete(id); if (files.has(id)) { wait.set(id, { gone: true, timer: 0 }); flushOne(id); } },
    } };
    host.onclose = async () => { try { await window.eko.finish?.(); } catch (e) { console.error(e); } await flush(); host.exit(); };
    addEventListener('pagehide', flush);
  }

  /* ---------- kerja bersama: permintaan ke ruang dan sambungan antar editor lewat sambung.js ---------- */
  const workers = {
    create: async () => ({ url: await (await host.net()).serverku(app) }),
    async exec(url, o = {}) {
      if (/\/health$/.test(url)) return new Response(JSON.stringify({ ok: true, build: (await bersama('worker')).build }));
      const { status, text } = await (await host.net()).exec(url, o.body); return new Response(text, { status, headers: { 'Content-Type': 'application/json' } });
    },
  };
  const peer = { serve: async () => (await host.net()).peer.serve(), connect: async (k) => (await host.net()).peer.connect(k) };
  const siapa = async () => { try { return (await (await host.net()).aku()).id; } catch { return 'lokal'; } }; // tanpa https tidak ada kerja bersama
  let masuk = false;
  const user = { username: host.user, uuid: 'lokal', email: '', email_confirmed: true, is_temp: false };
  window.puter = {
    env: 'app', appID: 'ekoffice', auth: { isSignedIn: () => !wb || masuk, signIn: async () => (masuk = true), signOut() { masuk = false; }, getUser: async () => ({ ...user, uuid: await siapa() }), getProfilePicture: async () => null },
    authToken: 'eko', ekoShare: host.bagikan && (() => host.bagikan()), workers, peer, fs, kv, ai: { chat, pickImage, txt2img, txt2vid, txt2speech, speech2txt, videographers: () => host.videoAda || [], painters: () => host.pelukisAda || [] }, net: { fetch: (...a) => fetch(...a) }, exit: () => host.exit(),
    ui: {
      setWindowTitle: async (t) => host.title(t),
      onLaunchedWithItems(f) { if (host.items?.length) { const l = host.items; host.items = null; f(l); } },
      onItemsOpened(f) { host.more = f; if (host.items?.length) { const l = host.items; host.items = null; f(l); } },
      onWindowClose(f) { host.onclose = f; },
      showOpenFilePicker: (o) => asked(host.pickOpen(o || {}).then(async (id) => { if (!id) return; const f = await one(id); f.read = () => fs.read(f); return f; })),
      showSaveFilePicker: (data, name) => asked((async () => { const at = await host.pickSave(name || 'Tanpa nama'); if (!at) return null; const s = await store; let id = at.over; const body = blobOf(data, at.name); if (id) await s.post('save', { id, force: true, data: body }); else id = (await s.post('create', { parent: at.parent, name: at.name, data: body })).node.id; return done(await one(id)); })()),
      showDirectoryPicker: () => asked(host.pickDir().then((id) => id === undefined ? undefined : id ? one(id) : fs.stat('/'))),
    },
  };
  addEventListener('pointerdown', () => host.focus(), true);
  // Tautan ke puter.com tidak berguna di sini
  addEventListener('click', (e) => { const a = e.composedPath().find((x) => x.tagName === 'A'); if (a && /^https:\/\/([\w-]+\.)?puter\.(com|site)\b/.test(a.href)) { e.preventDefault(); host.about(); } }, true);
})();
