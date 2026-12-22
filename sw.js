// Membuat aplikasi tetap terbuka saat server mati. File diambil dari server dulu, cadangannya dari perangkat.
const CACHE = 'meja-20';
const js = ['awal', 'gaya', 'aksi', 'asal', 'awan', 'bersama', 'sambung', 'ruang', 'donasi', 'folder', 'bayar', 'pasang', 'hp', 'perbarui', 'epub', 'ebook', 'ebook-ubah', 'buku', 'kenali', 'kindle', 'halaman', 'halaman-isi', 'convert', 'office', 'ai', 'ai-format', 'ai-panel', 'ai-settings', 'chart', 'fonts', 'ribbon', 'draw', 'doc-tools', 'slide-tools', 'pdf-edit', 'pdf-bake', 'board', 'apps', 'core', 'doc', 'files', 'main', 'session', 'settings', 'sheet', 'sheet-frame', 'slide', 'store', 'templates', 'text', 'transfer', 'types', 'view', 'wm', 'xlsx'].map((f) => `assets/js/${f}.js`);
const vendor = ['icons.js', 'google-fonts.json', 'alegreya-800.woff2', 'alegreya-sans-400.woff2', 'alegreya-sans-500.woff2', 'alegreya-sans-700.woff2', 'pdflib.js', 'woff2.js', 'qr.js', 'doc.js', 'docx.js', 'sheet.js', 'sheet.css', 'exceljs.js', 'mammoth.js', 'pptxgen.js', 'pdf.mjs', 'pdf.worker.mjs', 'mobi.js', 'djvu.worker.js', 'libarchive.js', 'libarchive.worker.js', 'libarchive.wasm'].map((f) => 'assets/vendor/' + f);
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'lembar.html', 'manifest.webmanifest', 'assets/css/meja.css', 'assets/img/ikon.svg', 'assets/img/ikon-192.png', ...js, ...vendor]))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('meja-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  // Android: file yang dibagikan ke ekoffice dititipkan sebentar, lalu dibuka oleh halaman
  if (e.request.method === 'POST' && u.pathname.endsWith('/bagikan')) {
    e.respondWith((async () => { const c = await caches.open('bagikan'), f = await e.request.formData(); let i = 0; for (const x of f.getAll('file')) if (x instanceof File) await c.put('titip-' + Date.now() + '-' + i++, new Response(x, { headers: { 'X-Nama': encodeURIComponent(x.name) } })); return Response.redirect('./#bagikan', 303); })());
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin || /(\.(php|apk)|versi\.json)$/.test(u.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // Berkas editor bernama unik per versi, jadi cadangannya selalu benar
    if (/\/editor\/[a-z]+\/assets\//.test(u.pathname)) { const r = await c.match(e.request); if (r) return r; }
    try { const r = await fetch(e.request); if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r; } catch (err) { const r = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./')); if (r) return r; throw err; }
  })());
});
// Setelah aplikasi tenang, simpan editor supaya bisa dibuka tanpa server
self.addEventListener('message', (e) => { if (e.data === 'editor') e.waitUntil((async () => {
  const c = await caches.open(CACHE), l = await (await fetch('editor/daftar.json')).json();
  for (const f of l) { const u = 'editor/' + f; if (!await c.match(u)) try { await c.add(u); } catch { return; } }
})()); });
