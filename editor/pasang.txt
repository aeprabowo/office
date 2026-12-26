// Memasang editor Puter hasil build ke folder editor/.
// 1. git clone https://github.com/HeyPuter/everything.git
// 2. di src/<nama>: npm ci && npm run build
// 3. node editor.mjs <folder everything> [satu nama editor]
import { cpSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const src = process.argv[2], out = fileURLToPath(new URL('../editor/', import.meta.url));
const NAMA = { documents: 'Dokumen', spreadsheet: 'Spreadsheet', presentation: 'Presentasi', whiteboard: 'Papan tulis', pdf: 'Editor PDF', foto: 'Editor foto', video: 'Editor video' };
const ASAL = { foto: 'photo-studio', video: 'video-studio' }; // nama folder di proyek Everything bila berbeda
const BUANG = ['fixtures', 'playground.html', 'mirror.html', 'og', 'email', 'robots.txt', 'sitemap.xml', 'manifest.json', 'fonts/cjk', 'worker/photo-studio-worker.js', 'worker/video-studio-review-worker.js'];
for (const [a, nama] of Object.entries(NAMA)) {
  if (process.argv[3] && process.argv[3] !== a) continue;
  const d = join(out, a); rmSync(d, { recursive: true, force: true });
  const f = ASAL[a] || a; cpSync(join(src, 'src', f, 'dist'), d, { recursive: true });
  for (const x of BUANG) rmSync(join(d, x), { recursive: true, force: true });
  if (existsSync(join(src, 'src', f, 'LICENSE'))) cpSync(join(src, 'src', f, 'LICENSE'), join(d, 'LICENSE')); else cpSync(join(src, 'LICENSE'), join(d, 'LICENSE'));
  let s = readFileSync(join(d, 'index.html'), 'utf8');
  s = s.replace(/<!--[^>]*Plausible[^>]*-->/gi, '').replace(/<script[^>]*plausible\.io[^>]*><\/script>/gi, '').replace(/<script>\s*window\.plausible[\s\S]*?<\/script>/gi, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '').replace(/<link[^>]*rel="(canonical|manifest)"[^>]*>/g, '').replace(/<meta\s+(property="og:|name="twitter:|name="description")[^>]*>/g, '')
    .replace(/<script\s[^>]*js\.puter\.com[^>]*>\s*<\/script>/, `<script src="../sdk.js"></script>\n    <script>window.__settlePuter?.(true)</script>\n    <script src="../kamus.js" defer></script>\n    <script src="../bahasa.js" defer></script>\n    <link rel="stylesheet" href="../tema.css" />`)
    .replace(/<title>[^<]*<\/title>/, `<title>${nama}</title>`).replace(/(src|href)="\/(?!\/)/g, '$1="./').replace(/<html lang="en">/, `<html lang="en" data-editor="${a}">`);
  if (/plausible|js\.puter\.com/.test(s)) throw new Error('Masih ada skrip luar di ' + a);
  writeFileSync(join(d, 'index.html'), s);
}
// Kamus ejaan Editor foto juga tanpa gzip
if (existsSync(join(out, 'foto/dictionaries/en-US.txt.gz'))) { writeFileSync(join(out, 'foto/dictionaries/en-US.txt'), gunzipSync(readFileSync(join(out, 'foto/dictionaries/en-US.txt.gz')))); rmSync(join(out, 'foto/dictionaries/en-US.txt.gz')); }
// Data OCR disimpan tanpa gzip, karena file .gz sering dilewati oleh alat unggah
if (!process.argv[3] || process.argv[3] === 'pdf') {
  const lang = join(out, 'pdf/ocr/lang'), eng = readdirSync(join(out, 'pdf/assets')).filter((f) => /^ocr-engine-.*\.js$/.test(f)).map((f) => join(out, 'pdf/assets', f))[0], js = readFileSync(eng, 'utf8');
  if (js.split('gzip:!0').length !== 2) throw new Error('Pengaturan gzip OCR berubah');
  writeFileSync(eng, js.replace('gzip:!0', 'gzip:!1')); for (const f of readdirSync(lang)) { writeFileSync(join(lang, f.replace(/\.gz$/, '')), gunzipSync(readFileSync(join(lang, f)))); rmSync(join(lang, f)); }
}
let total = 0; // Berkas berat (wasm, model AI) baru disimpan setelah pertama kali dipakai: ditandai dengan ? di depannya
const daftar = ['sdk.js', 'kamus.js', 'bahasa.js', 'tema.css', 'asisten.css', 'kosong/kosong.docx', 'kosong/kosong.xlsx', 'kosong/kosong.pptx'];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else { total += statSync(p).size; if (/\.(js|mjs|css|html)$/.test(f) && !/ocr|openjpeg|quickjs|zh-Hans/.test(p) || /(Carlito-(Regular|Bold)|NotoSans(-Regular)?|NotoSans-Bold)\.ttf$/.test(f)) daftar.push(p.slice(out.length).replace(/\\/g, '/')); else if (!f.endsWith('.gz') && /^(foto|video)\/assets\//.test(p.slice(out.length).replace(/\\/g, '/'))) daftar.push('?' + p.slice(out.length).replace(/\\/g, '/')); if (/\.(js|mjs|css|json|wasm)$/.test(f) && statSync(p).size > 20000) writeFileSync(p + '.gz', gzipSync(readFileSync(p), { level: 9 })); } } };
for (const a of Object.keys(NAMA)) walk(join(out, a));
writeFileSync(join(out, 'daftar.json'), JSON.stringify(daftar));
console.log('selesai', daftar.length + ' file untuk mode offline,', Math.round(total / 1e6) + ' MB');
