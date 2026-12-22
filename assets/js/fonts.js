// Font Windows, Google, dan font dari file. Font Windows hanya dipakai bila sudah ada di perangkat;
// ekoffice tidak membagikannya karena lisensinya milik Microsoft dan pemegang hak lain.
import { appName, h, icon, btn, dialog, toast, guard, pickFiles, bus } from './core.js';
import { fontPut, fontDel, fontAll } from './store.js';

/** Font Windows dan Office beserta pengganti gratis di Google Fonts. [pengganti, sama lebar huruf?] */
export const WIN = {
  Arial: ['Arimo', 1], 'Arial Black': ['Archivo Black'], 'Arial Narrow': ['Archivo Narrow'], Aptos: ['Inter'], Bahnschrift: ['Barlow'], 'Baskerville Old Face': ['Libre Baskerville'], 'Book Antiqua': ['EB Garamond'], 'Bookman Old Style': ['Libre Baskerville'], Calibri: ['Carlito', 1], 'Calibri Light': ['Carlito'], Cambria: ['Caladea', 1], Candara: ['Cabin'], 'Century Gothic': ['Questrial'], 'Century Schoolbook': ['Libre Caslon Text'], 'Comic Sans MS': ['Comic Neue'], Consolas: ['Inconsolata'], Constantia: ['Lora'], Corbel: ['Lato'], 'Courier New': ['Cousine', 1], 'Franklin Gothic Medium': ['Libre Franklin'], Garamond: ['EB Garamond'], Georgia: ['Gelasio', 1], 'Gill Sans MT': ['Lato'], Impact: ['Anton'], 'Ink Free': ['Caveat'], 'Lucida Console': ['Inconsolata'], 'Lucida Sans Unicode': ['Open Sans'], 'Microsoft Sans Serif': ['Arimo'], 'Palatino Linotype': ['EB Garamond'], Rockwell: ['Rokkitt'], 'Segoe Print': ['Kalam'], 'Segoe Script': ['Dancing Script'], 'Segoe UI': ['Open Sans'], Sylfaen: ['EB Garamond'], Tahoma: ['Noto Sans'], 'Times New Roman': ['Tinos', 1], 'Traditional Arabic': ['Amiri'], 'Trebuchet MS': ['Fira Sans'], 'Tw Cen MT': ['Jost'], Verdana: ['Noto Sans'],
};
const TOP = ['Roboto', 'Open Sans', 'Poppins', 'Montserrat', 'Lato', 'Inter', 'Noto Sans', 'Noto Serif', 'Plus Jakarta Sans', 'Nunito', 'Raleway', 'Oswald', 'Merriweather', 'Playfair Display', 'Lora', 'EB Garamond', 'Source Sans 3', 'Work Sans', 'Quicksand', 'Bebas Neue', 'Dancing Script', 'Pacifico', 'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', 'JetBrains Mono'];
const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-.*|inherit|initial)$/i;
export const clean = (f) => String(f || '').split(',')[0].replace(/["']/g, '').trim();

/* ---------- terpasang di browser ini ---------- */
const own = new Map(), docs = new Set([document]);
let google = null, localList = null;
const quote = (f) => `"${f.replace(/["\\]/g, '')}"`;
function put(d, f) { // FontFace harus dibuat oleh jendela yang memakainya
  const W = d.defaultView; if (!W) return [];
  return f.faces.map((x) => { const o = new W.FontFace(f.name, x.data, { style: x.style, weight: x.weight, ...(x.range && { unicodeRange: x.range }) }); d.fonts.add(o); (d.__fonts ||= new Map()).set(f.name, [...(d.__fonts.get(f.name) || []), o]); return o; });
}
const loading = (async () => { try { for (const f of await fontAll()) { own.set(f.name, f); put(document, f); } } catch { /* penyimpanan belum bisa dibuka */ } })();
/** Siapkan font terpasang di dokumen lain: bingkai spreadsheet atau bingkai cetak. */
export async function applyTo(d, names) {
  await loading; docs.add(d);
  const l = [...own.values()].filter((f) => !names || names.includes(f.name)).flatMap((f) => put(d, f));
  if (names) await Promise.all(l.map((x) => x.load().catch(() => {})));
}
async function install(name, faces, from) {
  if (own.has(name)) drop(name);
  const f = { name, faces, from }; await fontPut(f); own.set(name, f); known.delete(name);
  for (const d of [...docs]) { if (!d.defaultView) { docs.delete(d); continue; } put(d, f); }
  await document.fonts.load(`16px ${quote(name)}`).catch(() => {});
  bus.dispatchEvent(new CustomEvent('fonts', { detail: name }));
}
function drop(name) { for (const d of docs) for (const o of d.__fonts?.get(name) || []) d.fonts.delete(o); docs.forEach((d) => d.__fonts?.delete(name)); own.delete(name); known.delete(name); }
export async function remove(name) { drop(name); await fontDel(name); bus.dispatchEvent(new CustomEvent('fonts', { detail: name })); }
export const installed = () => [...own.values()];

/* ---------- pemeriksaan ---------- */
const known = new Map();
let cx;
/** true bila font ada di perangkat: lebar hurufnya berbeda dari font cadangan. */
export function has(name) {
  name = clean(name);
  if (!name || GENERIC.test(name) || own.has(name)) return true;
  if (!known.has(name)) {
    cx ||= document.createElement('canvas').getContext('2d');
    const w = (f) => { cx.font = `72px ${f}`; return ['mmmmmmmlliWQ@', 'Agjy 0123456789'].map((t) => cx.measureText(t).width).join(); };
    known.set(name, ['monospace', 'serif', 'sans-serif'].some((g) => w(`${quote(name)},${g}`) !== w(g)));
  }
  return known.get(name);
}
export const load = () => loading;

/* ---------- unduhan dari Google Fonts ---------- */
export async function googleList() { google ||= await (await fetch('assets/vendor/google-fonts.json')).json(); return google; }
export const isGoogle = async (n) => Object.values(await googleList()).some((l) => l.includes(n));
/** Unduh font Google. as: simpan dengan nama lain, misalnya Carlito sebagai Calibri. */
export async function fetchGoogle(family, as = family) {
  const wait = toast(`Mengunduh ${family}…`, { sticky: true });
  try {
    // Diminta satu per satu: untuk satu ketebalan Google memberi font statis, yang bisa ditanam ke PDF. Permintaan gabungan memberi font variabel.
    const ask = async (q) => {
      let r; try { r = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}${q}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch { throw new Error('Google Fonts tidak bisa dihubungi. Periksa sambungan internet.'); }
      if (r.ok) return r.text(); if (r.status === 400) return '';
      throw new Error('Google Fonts sedang tidak bisa dipakai. Coba lagi nanti.');
    };
    const css = (await Promise.all([':wght@400', ':wght@700', ':ital,wght@1,400', ':ital,wght@1,700'].map(ask))).join('\n') || await ask('');
    if (!css) throw new Error(`${family} tidak ditemukan di Google Fonts.`);
    let list = [...css.matchAll(/(?:\/\*\s*(.+?)\s*\*\/\s*)?@font-face\s*{([^}]+)}/g)].map(([, sub, b]) => ({ sub: sub || '', style: /font-style:\s*(\w+)/.exec(b)?.[1] || 'normal', weight: /font-weight:\s*([\d ]+)/.exec(b)?.[1].trim() || '400', url: /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(b)?.[1], range: /unicode-range:\s*([^;]+)/.exec(b)?.[1] })).filter((x) => x.url);
    if (list.some((x) => x.sub.startsWith('['))) list = list.filter((x) => x.style === 'normal' && x.weight === '400'); // font CJK terbagi menjadi ratusan potongan
    else { const keep = /^(latin|latin-ext|arabic|javanese|balinese|sundanese|symbols|math|)$/; if (list.some((x) => /^latin/.test(x.sub))) list = list.filter((x) => keep.test(x.sub)); }
    const files = new Map(); let done = 0;
    const urls = [...new Set(list.map((x) => x.url))];
    await Promise.all(Array.from({ length: 6 }, async () => { while (urls.length) { const u = urls.shift(), r = await fetch(u, { credentials: 'omit' }); if (!r.ok) throw new Error('Sebagian font gagal diunduh. Coba lagi.'); files.set(u, await r.arrayBuffer()); wait.text(`Mengunduh ${family}… ${++done}`); } }));
    await install(as, list.map((x) => ({ style: x.style, weight: x.weight, range: x.range, data: files.get(x.url) })), as === family ? 'Google Fonts' : `Pengganti: ${family}`);
    toast(as === family ? `${family} siap dipakai` : `${family} dipakai sebagai pengganti ${as}`);
  } finally { wait.close(); }
}
/** Baca nama keluarga dan gaya dari tabel "name" dan "OS/2" file TTF atau OTF. */
export function info(buf) {
  const v = new DataView(buf), n = v.getUint16(4), tab = {};
  for (let i = 0; i < n; i++) { const p = 12 + i * 16; tab[String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3))] = v.getUint32(p + 8); }
  if (!tab.name) throw new Error(); const o = tab.name, c = v.getUint16(o + 2), s = o + v.getUint16(o + 4), names = {};
  for (let i = 0; i < c; i++) { const p = o + 6 + i * 12, pf = v.getUint16(p), id = v.getUint16(p + 6), len = v.getUint16(p + 8), at = s + v.getUint16(p + 10); if ((id !== 1 && id !== 16) || names[id] || (pf !== 3 && pf !== 0 && pf !== 1)) continue; let t = ''; if (pf === 1) for (let k = 0; k < len; k++) t += String.fromCharCode(v.getUint8(at + k)); else for (let k = 0; k < len; k += 2) t += String.fromCharCode(v.getUint16(at + k)); names[id] = t; }
  const w = tab['OS/2'] ? v.getUint16(tab['OS/2'] + 4) : 400, sel = tab['OS/2'] ? v.getUint16(tab['OS/2'] + 62) : 0;
  return { name: names[1] || names[16], weight: String(sel & 32 && w < 600 ? 700 : w), style: sel & 1 ? 'italic' : 'normal' };
}
/** Pasang dari file. Beberapa file satu keluarga (biasa, tebal, miring) digabung. */
export async function fromFiles(as) {
  const files = await pickFiles('.ttf,.otf,.woff,.woff2', true); if (!files.length) return null;
  const fam = {};
  for (const f of files) {
    const data = await f.arrayBuffer(), base = f.name.replace(/\.[^.]+$/, '');
    let x; try { x = info(await sfnt(data)); } catch { x = { name: null, weight: /bold|tebal/i.test(base) ? '700' : '400', style: /italic|oblique/i.test(base) ? 'italic' : 'normal' }; }
    const name = as || x.name || base.replace(/[-_ ]?(regular|bold|italic|oblique|light|medium)+$/gi, '') || base;
    try { await new FontFace('uji', data).load(); } catch { throw new Error(`${f.name} bukan file font yang bisa dipakai.`); }
    (fam[name] ||= []).push({ style: x.style, weight: x.weight, data });
  }
  for (const [n, faces] of Object.entries(fam)) await install(n, [...(own.get(n)?.from === 'File' ? own.get(n).faces.filter((a) => !faces.some((b) => b.weight === a.weight && b.style === a.style)) : []), ...faces], 'File');
  toast(Object.keys(fam).join(', ') + ' siap dipakai');
  return Object.keys(fam)[0];
}
/** Semua font di komputer ini. Hanya Chrome dan Edge desktop, di localhost atau HTTPS, setelah pengguna mengizinkan. */
export const canQuery = () => 'queryLocalFonts' in window;
export async function queryLocal() { let l; try { l = await window.queryLocalFonts(); } catch { throw new Error('Izin membaca font ditolak. Ubah izinnya lewat ikon di kiri alamat situs.'); } if (!l.length) throw new Error('Browser tidak memberi izin membaca daftar font.'); localList = [...new Set(l.map((f) => f.family))]; return localList; }
/** Ubah WOFF atau WOFF2 menjadi TTF/OTF biasa, karena PDF tidak menerima keduanya. */
async function sfnt(buf) {
  const v = new DataView(buf), sig = v.getUint32(0);
  if (sig === 0x774f4632) return new Uint8Array((await import('../vendor/woff2.js')).decompress(new Uint8Array(buf))).buffer;
  if (sig !== 0x774f4646) return buf;
  const n = v.getUint16(12), tabs = [];
  for (let i = 0; i < n; i++) {
    const p = 44 + i * 20, at = v.getUint32(p + 4), c = v.getUint32(p + 8), len = v.getUint32(p + 12), raw = buf.slice(at, at + c);
    tabs.push({ tag: v.getUint32(p), sum: v.getUint32(p + 16), len, data: new Uint8Array(c < len ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer() : raw) });
  }
  let at = 12 + n * 16; const out = new Uint8Array(at + tabs.reduce((a, t) => a + (t.len + 3 & ~3), 0)), o = new DataView(out.buffer), e = Math.floor(Math.log2(n));
  o.setUint32(0, v.getUint32(4)); o.setUint16(4, n); o.setUint16(6, 16 << e); o.setUint16(8, e); o.setUint16(10, n * 16 - (16 << e));
  tabs.forEach((t, i) => { const p = 12 + i * 16; o.setUint32(p, t.tag); o.setUint32(p + 4, t.sum); o.setUint32(p + 8, at); o.setUint32(p + 12, t.len); out.set(t.data, at); at += t.len + 3 & ~3; });
  return out.buffer;
}
/** Data font untuk ditanam ke PDF. */
export async function bytes(name, weight = 400, italic = false) {
  name = clean(name); await loading;
  const st = italic ? 'italic' : 'normal', f = own.get(name);
  if (f) { const l = f.faces.filter((x) => !x.range || /U\+0000|U\+0?0?20-/i.test(x.range)), near = (x) => (x.style === st ? 0 : 1000) + Math.min(...x.weight.split(' ').map((w) => Math.abs(w - weight))); const d = [...l].sort((a, b) => near(a) - near(b))[0]?.data; return d ? sfnt(d).catch(() => null) : null; }
  if (canQuery()) try { const l = (await window.queryLocalFonts()).filter((x) => x.family === name), want = (x) => (/italic|oblique/i.test(x.style) === italic ? 0 : 2) + (/bold/i.test(x.style) === weight >= 600 ? 0 : 1); const x = l.sort((a, b) => want(a) - want(b))[0]; if (x) return (await x.blob()).arrayBuffer(); } catch { /* tidak diizinkan */ }
  return null;
}

/* ---------- pilihan font ---------- */
/** Tombol pemilih font. get(): font aktif; set(nama). */
export function picker(get, set, width = 140) {
  const lab = h('span'), b = h('button.fpick', { type: 'button', title: 'Font', 'aria-label': 'Font', style: `width:${width}px`, onmousedown: (e) => e.preventDefault(), onclick: guard(() => choose(get(), set)) }, lab, icon('chevron-down', 13));
  b.paint = () => { const f = clean(get()) || 'Arial'; if (lab.textContent === f) return; lab.textContent = f; lab.style.fontFamily = `${quote(f)},sans-serif`; b.title = has(f) ? 'Font: ' + f : `${f} tidak ada di perangkat ini`; b.classList.toggle('miss', !has(f)); };
  bus.addEventListener('fonts', () => { lab.textContent = ''; if (b.isConnected) b.paint(); });
  return b;
}
export async function choose(cur, set) {
  await loading; const G = await googleList(), all = Object.values(G).flat().sort((a, b) => a.localeCompare(b));
  const q = h('input.f', { type: 'search', placeholder: 'Cari nama font', 'aria-label': 'Cari nama font' }), list = h('div.fonts');
  const use = (n) => { list.closest('form').done(); set(n); };
  const row = (n, state) => h('button', { type: 'button', class: n === clean(cur) ? 'on' : '', onclick: guard(async () => {
    if (state === 'dl') { await fetchGoogle(n); use(n); } else if (state === 'miss') { list.closest('form').done(); if (await missing([n])) set(n); } else use(n);
  }) }, h('span', { style: state ? '' : `font-family:${quote(n)},sans-serif` }, n), state && h('small', null, state === 'dl' ? 'Unduh' : 'Tidak ada'), state && icon(state === 'dl' ? 'download' : 'triangle-alert', 15));
  const draw = () => {
    const s = q.value.trim().toLowerCase(), f = (l) => l.filter((n) => n.toLowerCase().includes(s)), sec = (t, l) => (l.length ? [h('h3', null, t), ...l] : []);
    const mine = f([...own.keys()].sort()), win = f(Object.keys(WIN)).filter((n) => !own.has(n)), here = f(localList || []).filter((n) => !own.has(n) && !WIN[n]), g = f(s ? all : TOP).filter((n) => !own.has(n) && !(localList || []).includes(n));
    list.replaceChildren(...sec(`Terpasang di ${appName()}`, mine.map((n) => row(n))), ...sec('Windows dan Office', win.filter(has).map((n) => row(n))), ...sec('Font lain di komputer ini', here.map((n) => row(n))),
      ...sec(s ? 'Google Fonts' : 'Google Fonts yang sering dipakai', g.slice(0, 60).map((n) => (has(n) ? row(n) : row(n, 'dl')))), ...sec('Font Windows yang tidak ada di perangkat ini', win.filter((n) => !has(n)).map((n) => row(n, 'miss'))));
    if (!list.children.length) list.append(h('p.mut', null, 'Font tidak ditemukan. Pasang dari file bila Anda punya.'));
  };
  q.oninput = draw; draw();
  await dialog({ title: 'Pilih font', body: h('div', null, q, h('div.srow.wrap', null, canQuery() && h('button.b', { type: 'button', onclick: guard(async () => { await queryLocal(); draw(); }) }, icon('monitor', 15), 'Baca semua font komputer'), h('button.b', { type: 'button', onclick: guard(async () => { if (await fromFiles()) draw(); }) }, icon('upload', 15), 'Pasang dari file')), list) });
}
/** Tawarkan jalan keluar untuk font yang tidak ada. Hasil: true bila ada yang dipasang. */
export async function missing(names) {
  let any = false; const body = h('div.miss-l');
  const draw = async () => {
    const G = new Set(Object.values(await googleList()).flat());
    body.replaceChildren(h('p', null, 'Isi file tetap aman. Sebelum fontnya ada, tulisan tampil dengan font lain sehingga tata letaknya bisa bergeser.'), ...names.map((n) => {
      const alt = WIN[n]; if (has(n)) return h('div.missrow', null, icon('circle-check', 18), h('b', null, n), h('small', null, own.get(n)?.from || 'Tersedia'));
      const on = (f) => guard(async () => { if (await f() !== null) { any = true; await draw(); } });
      return h('div.missrow', null, icon('triangle-alert', 18), h('b', null, n), h('div.srow.wrap', null,
        G.has(n) && h('button.b.pri', { type: 'button', onclick: on(() => fetchGoogle(n)) }, icon('download', 15), 'Unduh dari Google Fonts'),
        !G.has(n) && alt && h('button.b.pri', { type: 'button', onclick: on(() => fetchGoogle(alt[0], n)) }, icon('download', 15), `Unduh pengganti: ${alt[0]}`),
        h('button.b', { type: 'button', onclick: on(() => fromFiles(n)) }, icon('upload', 15), 'Pasang dari file')),
      !G.has(n) && h('small', null, alt ? (alt[1] ? `${alt[0]} gratis dan lebar hurufnya sama, jadi tata letak tidak berubah.` : `${alt[0]} gratis dan bentuknya mirip, tetapi lebar hurufnya sedikit berbeda.`) + ' Font aslinya berlisensi, jadi tidak bisa diunduh dari sini. Bila Anda punya Windows, ambil filenya dari C:\\Windows\\Fonts.' : 'Font ini tidak ada di Google Fonts.'));
    }));
  };
  await draw(); await dialog({ title: names.length > 1 ? 'Beberapa font tidak ada' : `Font ${names[0]} tidak ada`, body, wide: true, buttons: [{ label: 'Selesai', primary: true }] });
  return any;
}
const told = new Set();
/** Dipanggil saat file dibuka: beri tahu bila ada font yang tidak tersedia. */
export async function check(names) {
  await loading; const l = [...new Set(names.map(clean))].filter((n) => n && !has(n) && !told.has(n)); if (!l.length) return;
  l.forEach((n) => told.add(n));
  toast(l.length > 1 ? `${l.length} font di file ini tidak ada di perangkat: ${l.slice(0, 3).join(', ')}` : `Font ${l[0]} tidak ada di perangkat ini`, { action: 'Atur font', run: () => guard(missing)(l) });
}
/** Isi tab Font di Pengaturan. */
export function fontTab(redraw) {
  const l = installed(), total = (f) => f.faces.reduce((t, x) => t + x.data.byteLength, 0);
  return [h('h3', null, 'Font terpasang'), h('p.mut', null, 'Font ini tersimpan di browser perangkat ini dan bisa dipakai di semua editor, juga tanpa internet.'),
    l.length ? h('div.ailist', null, l.map((f) => h('div.airowset', null, h('div', null, h('b', { style: `font-family:${quote(f.name)}` }, f.name), h('small', null, `${f.from} · ${Math.round(total(f) / 1024).toLocaleString('id-ID')} KB`)), btn('trash-2', 'Hapus font', guard(async () => { await remove(f.name); redraw(); }))))) : h('p', null, 'Belum ada font tambahan.'),
    h('div.srow.wrap', null, h('button.b.pri', { onclick: guard(async () => { await choose('', () => {}); redraw(); }) }, icon('download', 16), 'Cari di Google Fonts'), h('button.b', { onclick: guard(async () => { if (await fromFiles()) redraw(); }) }, icon('upload', 16), 'Pasang dari file')),
    h('h3', null, 'Font Windows'), h('p.mut', null, `${Object.keys(WIN).filter(has).length} dari ${Object.keys(WIN).length} font Windows dan Office ada di perangkat ini. Font Windows berlisensi, jadi ${appName()} hanya memakai yang sudah terpasang. Di HP, pasang dari file milik Anda atau unduh penggantinya.`),
    h('button.b', { onclick: guard(async () => { const m = Object.keys(WIN).filter((n) => !has(n)); if (!m.length) return toast('Semua font Windows sudah tersedia'); await missing(m); redraw(); }) }, 'Lihat font yang belum ada')];
}
