// Membaca dan menulis file EPUB. Tidak ada tampilan di sini.
import { entries } from './aksi.js';
import { zipFiles, uid } from './store.js';

const XH = 'http://www.w3.org/1999/xhtml', OPF = 'http://www.idpf.org/2007/opf', DC = 'http://purl.org/dc/elements/1.1/', OPS = 'http://www.idpf.org/2007/ops';
export const TYPES = { xhtml: 'application/xhtml+xml', html: 'application/xhtml+xml', htm: 'application/xhtml+xml', css: 'text/css', ncx: 'application/x-dtbncx+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dir = (p) => p.slice(0, p.lastIndexOf('/') + 1);
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
/** Gabungkan alamat relatif di dalam buku menjadi letak file di arsip. */
export function join(base, href) { const out = []; for (const x of (dir(base) + decode(href)).split('/')) { if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); } return out.join('/'); }
export function relative(from, to) { const a = dir(from).split('/').filter(Boolean), b = to.split('/'); while (a.length && b.length > 1 && a[0] === b[0]) { a.shift(); b.shift(); } return '../'.repeat(a.length) + b.map(encodeURIComponent).join('/'); }
const xml = (t) => { const d = new DOMParser().parseFromString(t, 'application/xml'); return d.querySelector('parsererror') ? null : d; };
const local = (d, name) => [...d.getElementsByTagNameNS('*', name)];

/** Bab bisa berupa XHTML yang tidak rapi, jadi dibaca longgar bila perlu. */
export function parsePage(text) { const d = new DOMParser().parseFromString(text, 'application/xhtml+xml'); return d.querySelector('parsererror') || !d.body ? new DOMParser().parseFromString(text.replace(/<\?xml[^>]*\?>/, ''), 'text/html') : d; }

export async function open(blob) {
  const bad = (m) => new Error(m || 'File ini bukan ebook EPUB, atau filenya rusak.');
  let l; try { l = await entries(blob, 'buku.zip'); } catch { throw bad(); }
  const files = new Map();
  for (const f of l) if (!f.dir) files.set(f.name, await f.data());
  const text = async (p) => files.has(p) ? files.get(p).text() : null;
  if (files.has('META-INF/rights.xml') || /EncryptionMethod[^>]+(?!obfuscat)aes/i.test(await text('META-INF/encryption.xml') || '')) throw bad('Ebook ini dikunci dengan DRM oleh penjualnya, jadi hanya bisa dibuka di aplikasi penjual tersebut.');
  const cont = xml(await text('META-INF/container.xml') || ''), path = cont && local(cont, 'rootfile')[0]?.getAttribute('full-path');
  const opf = path && xml(await text(path) || ''); if (!opf) throw bad();
  const items = new Map(), m = {};
  for (const i of local(opf, 'item')) items.set(i.getAttribute('id'), { path: join(path, i.getAttribute('href') || ''), type: i.getAttribute('media-type') || '', props: i.getAttribute('properties') || '' });
  const one = (n) => local(opf, n).find((e) => e.namespaceURI === DC)?.textContent.trim() || '';
  Object.assign(m, { title: one('title') || 'Tanpa judul', author: local(opf, 'creator').map((e) => e.textContent.trim()).filter(Boolean).join(', '), lang: one('language') || 'id', publisher: one('publisher'), about: one('description'), id: one('identifier') });
  const spine = local(opf, 'itemref').map((r) => items.get(r.getAttribute('idref'))).filter((i) => i && files.has(i.path)).map((i) => ({ path: i.path }));
  if (!spine.length) throw bad('Ebook ini tidak punya bab yang bisa dibaca.');
  const cid = local(opf, 'meta').find((e) => e.getAttribute('name') === 'cover')?.getAttribute('content');
  const cover = [...items.values()].find((i) => /\bcover-image\b/.test(i.props))?.path || items.get(cid)?.path;
  const book = { files, opfPath: path, meta: m, spine, cover: files.has(cover) ? cover : null, toc: [], old: { nav: [...items.values()].find((i) => /\bnav\b/.test(i.props))?.path, ncx: [...items.values()].find((i) => i.type === TYPES.ncx)?.path } };
  book.toc = await contents(book, text);
  return book;
}
async function contents(b, text) {
  const out = [], add = (title, href, base, level) => { if (!href) return; const [p, frag = ''] = href.split('#'); out.push({ title: title.replace(/\s+/g, ' ').trim() || 'Tanpa judul', path: p ? join(base, p) : base, frag: decode(frag), level }); };
  if (b.old.nav && b.files.has(b.old.nav)) {
    const d = parsePage(await text(b.old.nav)), n = [...d.querySelectorAll('nav')].find((x) => /\btoc\b/.test(x.getAttributeNS(OPS, 'type') || x.getAttribute('epub:type') || '')) || d.querySelector('nav');
    const walk = (ol, lv) => { for (const li of ol?.children || []) { const a = [...li.children].find((x) => /^(a|span)$/i.test(x.localName)); if (a) add(a.textContent, a.getAttribute('href'), b.old.nav, lv); walk([...li.children].find((x) => x.localName.toLowerCase() === 'ol'), lv + 1); } };
    walk(n?.querySelector('ol'), 0);
  }
  if (!out.length && b.old.ncx && b.files.has(b.old.ncx)) {
    const d = xml(await text(b.old.ncx)), kid = (e, n) => [...e.children].find((x) => x.localName === n);
    const walk = (e, lv) => { for (const p of e.children) if (p.localName === 'navPoint') { add(kid(p, 'navLabel')?.textContent || '', kid(p, 'content')?.getAttribute('src'), b.old.ncx, lv); walk(p, lv + 1); } };
    const map = d && local(d, 'navMap')[0]; if (map) walk(map, 0);
  }
  return out.length ? out : titles(b);
}
/** Daftar isi dari judul tiap bab, untuk buku yang tidak punya daftar isi. */
export async function titles(b) {
  const out = [], text = (p) => b.files.get(p).text();
  for (const [i, s] of b.spine.entries()) { const d = parsePage(await text(s.path)); out.push({ title: (d.querySelector('h1,h2,h3')?.textContent || d.title || `Bagian ${i + 1}`).trim(), path: s.path, frag: '', level: 0 }); }
  return out;
}

/* ---------- menulis ---------- */
export const CSS = 'body{font-family:serif;line-height:1.6;margin:0 5%}h1,h2,h3{line-height:1.25;margin:1.4em 0 .6em;page-break-after:avoid}h1{font-size:1.7em}h2{font-size:1.35em}h3{font-size:1.15em}p{margin:0 0 .8em}img{max-width:100%;height:auto}figure{margin:1em 0;text-align:center}figcaption{font-size:.9em}blockquote{margin:1em 1.5em;font-style:italic}table{border-collapse:collapse;width:100%;margin:1em 0}td,th{border:1px solid #999;padding:.3em .5em;vertical-align:top}pre{white-space:pre-wrap;font-size:.9em}.sampul{margin:0;text-align:center}.sampul img{max-height:100vh}';
/** Halaman bab dari node HTML. cssPath boleh null. */
export function page(title, body, path, cssPath, lang = 'id') {
  const d = document.implementation.createDocument(XH, 'html'), e = (n, t) => { const x = d.createElementNS(XH, n); if (t) x.textContent = t; return x; }, r = d.documentElement, hd = e('head'), b = e('body');
  r.setAttribute('lang', lang); r.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:lang', lang);
  hd.append(e('title', title)); if (cssPath) { const l = e('link'); l.setAttribute('rel', 'stylesheet'); l.setAttribute('type', 'text/css'); l.setAttribute('href', relative(path, cssPath)); hd.append(l); }
  for (const n of [...body.childNodes]) b.append(d.importNode(n, true));
  tidy(b); r.append(hd, b);
  return write(d);
}
/** Buang hal yang tidak boleh ada di ebook: skrip, atribut ganjil, elemen formulir. */
export function tidy(root) {
  root.querySelectorAll('script,iframe,object,embed,form>button,input,textarea,select,meta,link,style[data-eko],base').forEach((x) => x.remove());
  for (const x of root.querySelectorAll('*')) for (const a of [...x.attributes]) if (/^on|^data-|^contenteditable$|^spellcheck$/i.test(a.name) || !/^[A-Za-z_][\w.:-]*$/.test(a.name) || (/^(href|src)$/i.test(a.localName) && /^\s*(javascript|vbscript):/i.test(a.value))) x.removeAttributeNode(a);
  // karakter kendali membuat XML tidak sah
  const w = root.ownerDocument.createTreeWalker(root, 4); let n; while ((n = w.nextNode())) if (/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(n.data)) n.data = n.data.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '');
}
export const write = (d) => new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n', ...(d.doctype ? [] : ['<!DOCTYPE html>\n']), new XMLSerializer().serializeToString(d).replace(/^<\?xml[^>]*\?>\s*/, '')], { type: TYPES.xhtml });

export function blank(meta) {
  const css = 'OEBPS/gaya.css';
  return { files: new Map([[css, new Blob([CSS], { type: 'text/css' })]]), opfPath: 'OEBPS/buku.opf', meta: { lang: 'id', author: '', publisher: '', about: '', ...meta, id: 'urn:uuid:' + (crypto.randomUUID?.() || uid()) }, spine: [], cover: null, toc: [], old: {} };
}
/** Letak file baru yang belum dipakai, di folder yang sama dengan OPF. */
export function place(b, name) { const m = /^(.*?)(\.[^.]+)$/.exec(name) || [0, name, ''], root = dir(b.opfPath), k = m[1].normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).toLowerCase() || 'file'; let p = root + k + m[2], i = 2; while (b.files.has(p)) p = root + k + '-' + i++ + m[2]; return p; }
export const styleOf = (b) => [...b.files.keys()].find((p) => p.endsWith('gaya.css')) || null;
export function addChapter(b, title, body, at = b.spine.length) {
  const p = place(b, 'bab.xhtml'), last = b.spine[at - 1]?.path;
  b.files.set(p, page(title, body, p, styleOf(b), b.meta.lang)); b.spine.splice(at, 0, { path: p });
  let i = last ? b.toc.findLastIndex((t) => t.path === last) + 1 : 0; if (last && !i) i = b.toc.length;
  b.toc.splice(i, 0, { title, path: p, frag: '', level: 0 });
  return p;
}
/** Ambil gambar data: di dalam bab menjadi file tersendiri. */
export async function images(b, root, path) {
  for (const i of root.querySelectorAll('img')) {
    const s = i.getAttribute('src') || ''; if (!/^data:image\//.test(s)) { if (/^(https?|blob|file):/i.test(s) || !s) i.remove(); continue; }
    const blob = await (await fetch(s)).blob(), ext = ({ 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' })[blob.type] || blob.type.slice(6); if (!TYPES[ext]) { i.remove(); continue; }
    const p = place(b, 'gambar.' + ext); b.files.set(p, blob); i.setAttribute('src', relative(path || b.opfPath, p)); if (!i.hasAttribute('alt')) i.setAttribute('alt', '');
  }
}
export function setCover(b, blob) {
  const p = place(b, 'sampul.' + (blob.type === 'image/png' ? 'png' : 'jpg')); b.files.set(p, blob); b.cover = p;
  const old = b.spine.find((s) => /(^|\/)sampul(-\d+)?\.xhtml$/.test(s.path)), h = old?.path || place(b, 'sampul.xhtml'), box = document.implementation.createHTMLDocument('').createElement('div'); // dokumen pasif: gambarnya tidak ikut dimuat
  box.innerHTML = '<div class="sampul"><img alt="Sampul"></div>'; box.querySelector('img').setAttribute('src', relative(h, p));
  b.files.set(h, page('Sampul', box, h, styleOf(b), b.meta.lang)); if (!old) b.spine.unshift({ path: h });
}

export async function save(b) {
  const root = dir(b.opfPath), inside = (p) => relative(b.opfPath, p), m = b.meta, nav = b.old.nav || (b.old.nav = place(b, 'daftar-isi.xhtml')), ncx = b.old.ncx || (b.old.ncx = place(b, 'toc.ncx'));
  const toc = b.toc.filter((t) => b.files.has(t.path)), to = (from, t) => relative(from, t.path) + (t.frag ? '#' + encodeURIComponent(t.frag) : '');
  // daftar bertingkat
  const nest = (l) => { const top = []; const st = [[-1, top]]; for (const t of l) { while (st.at(-1)[0] >= t.level) st.pop(); const n = { t, kids: [] }; st.at(-1)[1].push(n); st.push([t.level, n.kids]); } return top; };
  const ol = (l) => (l.length ? `<ol>${l.map((n) => `<li><a href="${esc(to(nav, n.t))}">${esc(n.t.title)}</a>${ol(n.kids)}</li>`).join('')}</ol>` : ''), tree = nest(toc.length ? toc : [{ title: m.title, path: b.spine[0].path, frag: '', level: 0 }]);
  b.files.set(nav, new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="${XH}" xmlns:epub="${OPS}" lang="${esc(m.lang)}" xml:lang="${esc(m.lang)}"><head><title>Daftar isi</title></head><body><nav epub:type="toc" id="toc"><h1>Daftar isi</h1>${ol(tree)}</nav></body></html>`]));
  let k = 0; const pts = (l) => l.map((n) => `<navPoint id="n${++k}" playOrder="${k}"><navLabel><text>${esc(n.t.title)}</text></navLabel><content src="${esc(to(ncx, n.t))}"/>${pts(n.kids)}</navPoint>`).join('');
  const body = pts(tree), id = m.id || 'urn:uuid:' + uid();
  b.files.set(ncx, new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${esc(id)}"/></head><docTitle><text>${esc(m.title)}</text></docTitle><navMap>${body}</navMap></ncx>`]));
  const keep = [...b.files.keys()].filter((p) => p !== b.opfPath && p !== 'mimetype' && !p.startsWith('META-INF/')), ids = new Map(keep.map((p, i) => [p, 'f' + i]));
  const props = async (p) => { const l = []; if (p === nav) l.push('nav'); if (p === b.cover) l.push('cover-image'); if (/\.x?html?$/i.test(p) && p !== nav) { const t = await b.files.get(p).text(); if (/<svg[\s>]/i.test(t)) l.push('svg'); if (/<math[\s>]/i.test(t)) l.push('mathml'); } return l.length ? ` properties="${l.join(' ')}"` : ''; };
  const man = []; for (const p of keep) { const ty = TYPES[p.split('.').pop().toLowerCase()] || b.files.get(p).type || 'application/octet-stream'; man.push(`<item id="${ids.get(p)}" href="${esc(inside(p))}" media-type="${ty}"${await props(p)}/>`); }
  const authors = m.author.split(/\s*,\s*/).filter(Boolean).map((a) => `<dc:creator>${esc(a)}</dc:creator>`).join('');
  b.files.set(b.opfPath, new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="${OPF}" version="3.0" unique-identifier="uid" xml:lang="${esc(m.lang)}"><metadata xmlns:dc="${DC}"><dc:identifier id="uid">${esc(id)}</dc:identifier><dc:title>${esc(m.title)}</dc:title><dc:language>${esc(m.lang || 'id')}</dc:language>${authors}${m.publisher ? `<dc:publisher>${esc(m.publisher)}</dc:publisher>` : ''}${m.about ? `<dc:description>${esc(m.about)}</dc:description>` : ''}<meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta>${b.cover ? `<meta name="cover" content="${ids.get(b.cover)}"/>` : ''}</metadata><manifest>${man.join('')}</manifest><spine toc="${ids.get(ncx)}">${b.spine.map((s) => `<itemref idref="${ids.get(s.path)}"/>`).join('')}</spine></package>`]));
  b.files.set('META-INF/container.xml', new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="${esc(b.opfPath)}" media-type="application/oebps-package+xml"/></rootfiles></container>`]));
  // mimetype wajib menjadi isi pertama arsip
  const z = await zipFiles([['mimetype', new Blob(['application/epub+zip'])], ...[...b.files].filter(([p]) => p !== 'mimetype')]);
  return new Blob([z], { type: 'application/epub+zip' });
}
