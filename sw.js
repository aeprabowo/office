// Membuat aplikasi tetap terbuka saat server mati, dan memperbarui aplikasi secara utuh.
// Semua berkas aplikasi diambil dan diperiksa dulu, baru dipakai sekaligus, jadi kode lama dan baru tidak pernah tercampur.
// VERSI dan ISI (sidik tiap berkas) diisi oleh alat-build/versi.mjs. Jalankan skrip itu setiap kali ada berkas yang berubah.
const VERSI = { code: 79, name: '4.29' };
const ISI = {
  '.': 'f5ed33306c421e62',
  'lembar.html': 'd333f04619ec8fae',
  'manifest.webmanifest': '084dbe4f91d52815',
  'assets/css/meja.css': 'b04d2760dee64568',
  'assets/img/ikon.svg': '7ddddb474e5f12e0',
  'assets/img/ikon-192.png': 'b41f3baa334fa982',
  'assets/js/ai-alat.js': 'e5438db5b30759c4',
  'assets/js/ai-berkas.js': '9cce9655594cf93b',
  'assets/js/ai-cari.js': '30ac37928834f8e3',
  'assets/js/ai-format.js': 'b469024fba057868',
  'assets/js/ai-gambar.js': '81073d5bcfbfc675',
  'assets/js/ai-media.js': 'd3cf23cc728c8970',
  'assets/js/ai-panel.js': '0dc1452bcd38c03e',
  'assets/js/ai-puter.js': '331c5374cfdd196d',
  'assets/js/ai-settings.js': 'dcd2ebc3e6aab905',
  'assets/js/ai.js': 'b61e708392300738',
  'assets/js/aksi.js': 'ca1e6c6c3cd9ac02',
  'assets/js/apps.js': 'fc75697930d206eb',
  'assets/js/asal.js': 'ad10279dc3edfda1',
  'assets/js/awal.js': '8addfaa12e173fda',
  'assets/js/awan.js': 'be004160a87af490',
  'assets/js/baru.js': 'e49ea46bd51a27fe',
  'assets/js/bayar.js': '633380892ca1d54f',
  'assets/js/berkas-teks.js': 'd08bd5fa38ff351e',
  'assets/js/bersama.js': '8c25f9b78ac54558',
  'assets/js/board.js': 'ff48785e178eb741',
  'assets/js/buku.js': 'fc678732534c3f4b',
  'assets/js/catatan-pdf.js': '110dce986824a004',
  'assets/js/catatan.js': '7324d7c4cff1f8a1',
  'assets/js/chart.js': '20f2157dfb0df558',
  'assets/js/convert.js': 'bc3d211c8e619a64',
  'assets/js/core.js': '3824f01e96d6cb72',
  'assets/js/doc-tools.js': 'dd64d68b21050a76',
  'assets/js/doc.js': '0a734b88c059a822',
  'assets/js/donasi.js': '9222644f24c28c35',
  'assets/js/draw.js': '242dbace906d8c1f',
  'assets/js/ebook-ubah.js': '68b203786f32f345',
  'assets/js/ebook.js': 'e0d13a450e4dbc7e',
  'assets/js/epub.js': '9e257cdcdf55c305',
  'assets/js/files.js': 'cf54296ac323e4ba',
  'assets/js/folder.js': 'eda564d359a0cce2',
  'assets/js/fonts.js': 'a795c1fc4d4a223b',
  'assets/js/gaya.js': 'f63fad95e47ec042',
  'assets/js/halaman-isi.js': 'b8d080b239505196',
  'assets/js/halaman.js': 'def9814ac46d91d1',
  'assets/js/hp.js': 'ec80ee0d253a6ae4',
  'assets/js/kampanye.js': '6a1b62e206a25a29',
  'assets/js/kenali.js': '1164a7e0497a3534',
  'assets/js/kindle.js': '3cc95e0fda814760',
  'assets/js/main.js': '1c76516dcb8c860a',
  'assets/js/office.js': '72491f717158eda9',
  'assets/js/pasang.js': '67d28ff1a49edacd',
  'assets/js/pdf-bake.js': 'a5ad5d6cc59bb23f',
  'assets/js/pdf-edit.js': '955fbd6d054b67eb',
  'assets/js/perbarui.js': '6fd4970504fdaeac',
  'assets/js/pindai-olah.js': 'aaa049166fab8603',
  'assets/js/pindai-simpan.js': '120fe6b5d7f6f77d',
  'assets/js/pindai-teks.js': '42b1b4d2061f061b',
  'assets/js/pindai.js': 'af94e8f132fadf61',
  'assets/js/ribbon.js': '8192f0d1b20f496a',
  'assets/js/ruang.js': 'e3de23ad1f7436e7',
  'assets/js/sambung.js': 'ab3510315eeb3bee',
  'assets/js/session.js': '40aa7396fa0d8007',
  'assets/js/settings.js': 'e615f684f6055ae2',
  'assets/js/sheet-frame.js': 'a561f777cf72bf4a',
  'assets/js/sheet.js': '1ca693c33259d126',
  'assets/js/slide-tools.js': 'a796ef4b2583bcc2',
  'assets/js/slide.js': 'b69adcd820ae7d2f',
  'assets/js/store.js': '1ce1270078045e62',
  'assets/js/teks-jenis.js': 'd9b133bdb1e7e00e',
  'assets/js/templates.js': '6e502e9015febaa5',
  'assets/js/text.js': '472ebf1b095b8526',
  'assets/js/transfer.js': '0b7b328804ff1501',
  'assets/js/types.js': 'd91c8b5a5a79bc6d',
  'assets/js/unduhan.js': '487f9f291199a10b',
  'assets/js/view.js': 'e9988c3c7d250dde',
  'assets/js/wm.js': 'ffef85caa0f3dc99',
  'assets/js/xlsx.js': '19b441ec11187d95',
  'assets/vendor/icons.js': '7c42d8c99dce4f2f',
  'assets/vendor/google-fonts.json': 'f5f3c604caab85d0',
  'assets/vendor/alegreya-800.woff2': '6017cab559acc723',
  'assets/vendor/alegreya-sans-400.woff2': 'b2a5a35a2563a2f9',
  'assets/vendor/alegreya-sans-500.woff2': '55b61d22cc7afd0b',
  'assets/vendor/alegreya-sans-700.woff2': '5acd19a588614d23',
  'assets/vendor/pdflib.js': 'c83b52f17e0a6858',
  'assets/vendor/woff2.js': '2d9071c91abbc46e',
  'assets/vendor/qr.js': '51935dfba7e86cf4',
  'assets/vendor/doc.js': '539b545c140cf674',
  'assets/vendor/docx.js': '085e4b991f42790f',
  'assets/vendor/exceljs.js': '7e49da68588e250d',
  'assets/vendor/mammoth.js': '766d130ab1feed41',
  'assets/vendor/pptxgen.js': '4fb9eac5cfefb213',
  'assets/vendor/pdf.mjs': '522ad2c83bc8a001',
  'assets/vendor/pdf.worker.mjs': 'b4c8353ded0d88d2',
  'assets/vendor/mobi.js': '62adaded3450b606',
  'assets/vendor/kode.js': 'a1661f0b6b2576cd',
  'assets/vendor/tesseract.js': '90aec2f7a88d02fd',
  'assets/vendor/djvu.worker.js': '8564bf8222c87248',
  'assets/vendor/libarchive.js': '7948329343f4039e',
  'assets/vendor/libarchive.worker.js': '552fd4c4e96e677b',
  'assets/vendor/libarchive.wasm': '8a66066ed3ea1e6d',
};
const TANDA = '3f8d820944d21b8e', CACHE = 'meja-' + TANDA, EDITOR = 'meja-editor';
const jeda = (ms) => new Promise((ok) => setTimeout(ok, ms)), BIASA = '.' /* halaman utama */;
const sidik = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);

/** Ambil satu berkas. Saat server sedang setengah diperbarui isinya belum cocok, jadi dicoba lagi. Isi yang tetap sama setelah itu diterima. */
async function ambil(f) {
  let lalu = null;
  for (let i = 0; ; i++) {
    let r = null; try { r = await fetch(f === BIASA ? './' : f, { cache: 'no-store' }); } catch (e) { if (i >= 3) throw e; }
    if (r?.ok) { const b = await r.arrayBuffer(), s = await sidik(b), h = new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') || '' } }); if (s === ISI[f] || (i >= 3 && s === lalu)) return h; lalu = s; } else if (i >= 3) throw new Error(f + ' tidak bisa diambil');
    await jeda(8000);
  }
}
async function pasang() {
  const c = await caches.open(CACHE), lama = await Promise.all((await caches.keys()).filter((n) => n.startsWith('meja-') && n !== CACHE && n !== EDITOR).map((n) => caches.open(n))), antre = Object.keys(ISI);
  const satu = async () => {
    for (let f; (f = antre.shift());) {
      const u = f === BIASA ? './' : f; let r = null;
      for (const l of [c, ...lama]) { const x = await l.match(u); if (x && await sidik(await x.clone().arrayBuffer()) === ISI[f]) { r = x; break; } } // yang tidak berubah tidak diunduh lagi
      await c.put(u, r || await ambil(f));
    }
  };
  try { await Promise.all(Array.from({ length: 6 }, satu)); } catch (e) { antre.length = 0; await caches.delete(CACHE); throw e; }
  if (!self.registration.active) await self.skipWaiting(); // pemasangan pertama
}
self.addEventListener('install', (e) => e.waitUntil(pasang()));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('meja-') && n !== CACHE && n !== EDITOR).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  // Android: file yang dibagikan ke ekoffice dititipkan sebentar, lalu dibuka oleh halaman
  if (e.request.method === 'POST' && u.pathname.endsWith('/bagikan')) {
    e.respondWith((async () => { const c = await caches.open('bagikan'), f = await e.request.formData(); let i = 0; for (const x of f.getAll('file')) if (x instanceof File) await c.put('titip-' + Date.now() + '-' + i++, new Response(x, { headers: { 'X-Nama': encodeURIComponent(x.name) } })); return Response.redirect('./#bagikan', 303); })());
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin || /(\.(php|apk)|versi\.json)$/.test(u.pathname)) return;
  const akar = new URL('./', location.href).pathname, f = u.pathname.startsWith(akar) ? u.pathname.slice(akar.length).replace(/^index\.html$/, '') || BIASA : '';
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (Object.hasOwn(ISI, f)) { const r = await c.match(f === BIASA ? './' : f); if (r) return r; }
    // Berkas editor bernama unik per versi, jadi cadangannya selalu benar
    const tetap = /\/editor\/[a-z]+\/assets\//.test(u.pathname), t = tetap ? await caches.open(EDITOR) : c; if (tetap) { const r = await t.match(e.request); if (r) return r; }
    try { const r = await fetch(e.request); if (r.ok && r.status === 200) t.put(e.request, r.clone()); return r; } catch (err) { const r = await t.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./')); if (r) return r; throw err; }
  })());
});
self.addEventListener('message', (e) => {
  if (e.data === 'versi') e.ports[0]?.postMessage({ ...VERSI, tanda: TANDA });
  if (e.data === 'pakai') self.skipWaiting();
  // Editor disimpan begitu dipakai (assets/js/unduhan.js). Di sini hanya membuang berkas editor versi lama.
  if (e.data === 'editor') e.waitUntil((async () => {
    const t = await caches.open(EDITOR), pakai = new Set((await (await fetch('editor/daftar.json')).json()).map((f) => new URL('editor/' + f.replace('?', ''), location.href).href));
    for (const r of await t.keys()) if (!pakai.has(r.url.split('?')[0])) await t.delete(r);
  })().catch(() => {}));
});
