// Jenis file teks: akhiran yang dikenal, bahasa untuk pewarnaan, encoding, dan akhir baris.

/** Bahasa menurut akhiran. Kunci harus ada di BAHASA pada alat-build/kode.entry.js. */
const EKS = {
  JavaScript: 'js mjs cjs jsx', TypeScript: 'ts tsx mts cts', HTML: 'html htm xhtml hta', CSS: 'css', PHP: 'php php3 php4 php5 phtml inc', Python: 'py pyw pyi', Java: 'java jsp', 'C/C++': 'c h cpp hpp cc cxx hh ino', 'C#': 'cs csx', SQL: 'sql', JSON: 'json jsonc json5 geojson ipynb', XML: 'xml xsl xslt xsd svg rss kml gpx plist config csproj vbproj resx xaml', Markdown: 'md markdown',
  YAML: 'yml yaml', TOML: 'toml', INI: 'ini cfg conf inf env properties reg editorconfig htaccess gitconfig', Batch: 'bat cmd', PowerShell: 'ps1 psm1 psd1', Shell: 'sh bash zsh', Log: 'log', Go: 'go', Rust: 'rs', Kotlin: 'kt kts', Dart: 'dart', Swift: 'swift', Scala: 'scala', Ruby: 'rb erb', Perl: 'pl pm', Lua: 'lua', R: 'r', Vue: 'vue', SCSS: 'scss', Sass: 'sass', Less: 'less',
  'Visual Basic': 'vb bas frm cls', VBScript: 'vbs', Pascal: 'pas dpr lpr', LaTeX: 'tex sty bib', Diff: 'diff patch', Dockerfile: 'dockerfile', Assembly: 'asm s', CMake: 'cmake', Groovy: 'groovy gradle', Haskell: 'hs', Fortran: 'f90 f95 f',
};
const POLOS = 'txt text nfo srt vtt ass lrc gitignore gitattributes npmrc dockerignore m3u url lst';
const peta = new Map(); for (const [b, l] of Object.entries(EKS)) for (const x of l.split(' ')) peta.set(x, b);
/** Semua akhiran yang dibuka Editor teks. */
export const AKHIRAN = [...peta.keys(), ...POLOS.split(' ')];
const NAMA = { dockerfile: 'Dockerfile', makefile: 'Shell', 'cmakelists.txt': 'CMake', 'nginx.conf': 'Nginx', gemfile: 'Ruby', license: '', readme: '', changelog: '', procfile: 'INI' };
const eks = (n) => { const i = n.lastIndexOf('.'); return i < 0 ? '' : n.slice(i + 1).toLowerCase(); };
/** File tanpa akhiran biasa yang tetap berupa teks, misalnya .htaccess dan Dockerfile. */
export const namaTeks = (n) => { const k = n.toLowerCase(); return k in NAMA || (k.startsWith('.') && AKHIRAN.includes(eks(k))) || /^\.env(\.|$)/.test(k); };
export function bahasaDari(nama, awal = '') {
  const k = nama.toLowerCase(); if (k in NAMA) return NAMA[k] || null; if (/^\.env(\.|$)/.test(k)) return 'INI';
  const b = peta.get(eks(k)); if (b) return b; if (POLOS.split(' ').includes(eks(k)) && eks(k) !== 'txt') return null;
  return /^<\?php/.test(awal) ? 'PHP' : /^<\?xml/.test(awal) ? 'XML' : /^\s*<!doctype html/i.test(awal) ? 'HTML' : /^#!.*\bpython/.test(awal) ? 'Python' : /^#!.*\bnode/.test(awal) ? 'JavaScript' : /^#!.*sh\b/.test(awal) ? 'Shell' : null;
}
/** Isi menu Bahasa. */
export const KELOMPOK = [
  ['Web', ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'PHP', 'Vue', 'SCSS', 'Sass', 'Less']], ['Data dan pengaturan', ['JSON', 'XML', 'YAML', 'TOML', 'INI', 'SQL', 'Markdown', 'LaTeX', 'Log', 'Diff']], ['Program', ['Python', 'Java', 'C/C++', 'C#', 'Go', 'Rust', 'Kotlin', 'Dart', 'Swift', 'Scala', 'Ruby', 'Visual Basic', 'Pascal']],
  ['Skrip', ['Batch', 'PowerShell', 'Shell', 'VBScript', 'Perl', 'Lua', 'R']], ['Lainnya', ['Assembly', 'CMake', 'Dockerfile', 'Fortran', 'Groovy', 'Haskell', 'Matlab', 'Nginx']],
];

export const ENCODING = [['utf8', 'UTF-8'], ['utf8bom', 'UTF-8 dengan BOM'], ['ansi', 'ANSI (Windows-1252)'], ['utf16le', 'UTF-16 LE'], ['utf16be', 'UTF-16 BE']];
export const BARIS = [['crlf', 'Windows (CRLF)'], ['lf', 'Unix (LF)'], ['cr', 'Mac lama (CR)']];

/** Baca isi file sebagai teks dan kenali encoding-nya. paksa: encoding pilihan pengguna. */
export async function baca(blob, paksa) {
  const u = new Uint8Array(await blob.arrayBuffer()), D = (e, o) => new TextDecoder(e, o).decode(u);
  const bom = u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf ? 'utf8bom' : u[0] === 0xff && u[1] === 0xfe ? 'utf16le' : u[0] === 0xfe && u[1] === 0xff ? 'utf16be' : null;
  let enc = paksa === 'utf8' && bom === 'utf8bom' ? bom : paksa || bom;
  if (!enc) {
    const a = u.subarray(0, 65536), nol = [0, 0]; a.forEach((c, i) => { if (!c) nol[i & 1]++; }); // teks UTF-16 tanpa BOM: nol selalu di sisi yang sama
    const n = a.length / 2; if (n > 1 && nol[1] > n * 0.4 && !nol[0]) enc = 'utf16le'; else if (n > 1 && nol[0] > n * 0.4 && !nol[1]) enc = 'utf16be';
    else if (nol[0] + nol[1]) return { teks: D('windows-1252'), enc: 'ansi', biner: true };
    else try { return { teks: D('utf-8', { fatal: true }), enc: 'utf8' }; } catch { enc = 'ansi'; }
  }
  return { teks: D({ utf8: 'utf-8', utf8bom: 'utf-8', ansi: 'windows-1252', utf16le: 'utf-16le', utf16be: 'utf-16be' }[enc]), enc };
}
let ansi;
/** Teks menjadi byte menurut encoding. Melempar { ansi: huruf } bila ada huruf yang tidak dikenal ANSI. */
export function tulis(s, enc) {
  if (enc === 'utf8') return new Blob([s]); if (enc === 'utf8bom') return new Blob(['\ufeff', s]);
  if (enc === 'ansi') {
    if (!ansi) { ansi = new Map(); [...new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 256 }, (_, i) => i))].forEach((c, i) => ansi.set(c.charCodeAt(0), i)); }
    const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) { const b = ansi.get(s.charCodeAt(i)); if (b === undefined) throw Object.assign(new Error('Huruf ini tidak ada di ANSI.'), { ansi: String.fromCodePoint(s.codePointAt(i)) }); u[i] = b; } return new Blob([u]);
  }
  const v = new DataView(new ArrayBuffer(s.length * 2 + 2)), le = enc === 'utf16le'; v.setUint16(0, 0xfeff, le); for (let i = 0; i < s.length; i++) v.setUint16(i * 2 + 2, s.charCodeAt(i), le); return new Blob([v.buffer]);
}
/** Akhir baris yang paling banyak dipakai. File baru memakai kebiasaan sistemnya. */
export function barisDari(s) {
  let crlf = 0, lf = 0, cr = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c === 13) { if (s.charCodeAt(i + 1) === 10) { crlf++; i++; } else cr++; } else if (c === 10) lf++; }
  if (!crlf && !lf && !cr) return { eol: /Windows/.test(navigator.userAgent) ? 'crlf' : 'lf', campur: false };
  const m = Math.max(crlf, lf, cr); return { eol: m === crlf ? 'crlf' : m === lf ? 'lf' : 'cr', campur: m !== crlf + lf + cr };
}
