// Menulis nomor versi dan sidik setiap berkas aplikasi ke sw.js dan core.js. Dijalankan bangun.sh, atau: node alat-build/versi.mjs
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
const A = new URL('../', import.meta.url), baca = (f) => readFileSync(new URL(f, A)), teks = (f) => baca(f).toString('utf8');
const m = teks('alat-build/android/AndroidManifest.xml'), V = (k) => new RegExp(`android:${k}="([^"]*)"`).exec(m)[1], versi = `{ code: ${V('versionCode')}, name: '${V('versionName')}' }`;
const ganti = (f, l) => { let s = teks(f); for (const [a, b] of l) { if (!a.test(s)) throw new Error(`${f}: ${a} tidak ditemukan`); s = s.replace(a, () => b); } writeFileSync(new URL(f, A), s); };
ganti('assets/js/core.js', [[/export const VERSI = \{.*?\};/, `export const VERSI = ${versi};`]]);
// Editor tidak ikut di dalam APK: HP dan mode offline mengambilnya saat dibuka. Tiap berkas: [letak, ukuran, sidik, tingkat]
// tingkat 1 wajib untuk membuka editor, 2 pelengkap (font, gambar), 3 berat dan jarang dipakai (model AI, pembaca teks). HP menolak berkas yang sidiknya lain.
const wajib = new Set(JSON.parse(teks('editor/daftar.json')).filter((f) => f[0] !== '?')), unduhan = {};
const catat = (app, f, t) => { const b = baca(f); (unduhan[app] ||= []).push([f, b.length, createHash('sha256').update(b).digest('hex'), t]); return b.length; };
const telusur = (app, d) => { for (const x of readdirSync(new URL(d + '/', A)).sort()) { const f = `${d}/${x}`; if (statSync(new URL(f, A)).isDirectory()) telusur(app, f); else if (x[0] !== '.' && !x.endsWith('.gz')) catat(app, f, wajib.has(f.slice(7)) ? 1 : /\/ocr\//.test(f) || statSync(new URL(f, A)).size > 1e6 ? 3 : 2); } };
for (const a of ['documents', 'spreadsheet', 'presentation', 'whiteboard', 'pdf', 'foto', 'video']) telusur(a, 'editor/' + a);
for (const f of ['assets/vendor/sheet.js', 'assets/vendor/sheet.css']) catat('ringan', f, 1); // editor Spreadsheet ringan
for (const f of ['perubahan.patch', 'kamus.txt', 'pasang.txt']) catat('sumber', 'editor/' + f, 3); // dibuka hanya dari halaman kode sumber
writeFileSync(new URL('editor/unduhan.json', A), JSON.stringify(unduhan));
const VENDOR = ['icons.js', 'google-fonts.json', 'alegreya-800.woff2', 'alegreya-sans-400.woff2', 'alegreya-sans-500.woff2', 'alegreya-sans-700.woff2', 'pdflib.js', 'woff2.js', 'qr.js', 'doc.js', 'docx.js', 'exceljs.js', 'mammoth.js', 'pptxgen.js', 'pdf.mjs', 'pdf.worker.mjs', 'mobi.js', 'kode.js', 'tesseract.js', 'djvu.worker.js', 'libarchive.js', 'libarchive.worker.js', 'libarchive.wasm'];
const l = ['lembar.html', 'manifest.webmanifest', 'assets/css/meja.css', 'assets/img/ikon.svg', 'assets/img/ikon-192.png', ...readdirSync(new URL('assets/js/', A)).filter((f) => f.endsWith('.js')).sort().map((f) => 'assets/js/' + f), ...VENDOR.map((f) => 'assets/vendor/' + f)];
const sidik = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16), isi = { '.': sidik(baca('index.html')) }; for (const f of l) isi[f] = sidik(baca(f));
const daftar = '{\n' + Object.entries(isi).map(([k, v]) => `  '${k}': '${v}',`).join('\n') + '\n}';
ganti('sw.js', [[/const VERSI = \{.*?\};/, `const VERSI = ${versi};`], [/const ISI = \{[^]*?\};/, `const ISI = ${daftar};`], [/const TANDA = '.*?'/, `const TANDA = '${sidik(versi + daftar)}'`]]);
console.log(versi, l.length + 1, 'berkas');
