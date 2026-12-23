// Pembaca dan editor ebook. EPUB bisa diedit langsung; Kindle, teks, HTML, dan CSV dibaca di sini tanpa mengubah filenya.
import { h, icon, btn, menu, dialog, toast, guard, read, download, promptBox, confirmBox, splitExt, isPhone, pickFiles, shrinkImage, debounce, bus } from './core.js';
import { FileSession } from './session.js';
import { attach } from './ai-panel.js';
import { toHtml, plain } from './ai-format.js';
import * as E from './epub.js';
import { askMeta, fromEpub, taruh, FORMATS } from './ebook-ubah.js';
import { buka, asliEpub } from './buku.js';
import { buat, WARNA } from './catatan.js';

const LOOK = { fs: 19, theme: 'ikut', font: 'serif', lh: 1.65, w: 42 }, FONT = { serif: 'Georgia,"Noto Serif",serif', sans: '"Alegreya Sans",Arial,sans-serif', asli: '' };
const COLOR = { terang: ['#fffefa', '#1d1d1b', '#14577a'], sepia: ['#f5ead2', '#43351f', '#7a4a12'], gelap: ['#14181a', '#d5d8d2', '#8fc7e8'] };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* penuh atau dimatikan */ } };

export async function open(node, editNow = false) {
  const s = new FileSession(node, { icon: 'book-open', color: '#9a5b13', w: 1040, h: 740 }), win = s.win;
  const spin = h('div.eload', null, h('span.spin'), h('p', null, 'Membuka ebook…')); win.body.append(spin);
  const asli = asliEpub(node), ext = splitExt(node.name)[1].toUpperCase(); if (!asli) s.readOnly();
  let b, at = 0, edit = false, urls = [], page, changedPage = false, turn = 0, speaking = false, range = null;
  const look = { ...LOOK, mode: isPhone() ? 'geser' : 'gulir', ...load('eko-ebook', {}) }, places = load('eko-ebook-letak', {}), mine = places[node.id] || { i: 0, y: 0, marks: [] };
  s.text = async () => { const r = await read(node.id, { open: true }); s.rev = r.node.rev; return r.blob; };
  s.load = async (blob) => { b = await buka(node, blob); at = Math.min(at, b.spine.length - 1); changedPage = false; list(); await show(at); };
  s.read = async () => { await commit(); return E.save(b); };
  try { b = await buka(node, await s.text()); } catch (e) { s.gone = true; win.onclose = null; win.close(); throw e; }

  let C = null; // catatan bacaan
  /* ---------- susunan ---------- */
  const frame = h('iframe.ebpage', { title: 'Isi buku' }), side = h('nav.ebside', { 'aria-label': 'Daftar isi' }), bar = h('div.ebtools', { role: 'toolbar', 'aria-label': 'Alat menulis' });
  const where = h('span.ebwhere'), slide = h('input', { type: 'range', min: 0, max: 1000, 'aria-label': 'Letak bacaan', oninput: () => { const v = slide.value / 1000 * b.spine.length, i = Math.min(b.spine.length - 1, Math.floor(v)); jump(i, v - i); } });
  const prev = btn('chevron-left', 'Bab sebelumnya', () => (lembar() ? forward(-1) : go(at - 1, 'end'))), next = btn('chevron-right', 'Bab berikutnya', () => (lembar() ? forward(1) : go(at + 1)));
  const modeB = h('button.b.ebmode', { type: 'button', onclick: guard(() => (asli ? setEdit(!edit) : salin())) }), top = h('div.ebtop', null, btn('list', 'Daftar isi', () => { side.hidden = !side.hidden; }), btn('search', 'Cari di buku', guard(find)), btn('case-sensitive', 'Tampilan bacaan', lookBox), btn('star', 'Tandai halaman ini', mark), 'speechSynthesis' in window && btn('play', 'Bacakan', speak, 'ebsay'), h('span.sp'), modeB), view = h('div.ebview', null, frame), tengah = h('div.ebmain', null, side, view);
  win.body.append(h('div.eb', null, top, bar, tengah, h('footer.ebfoot', null, prev, slide, where, next)));
  side.hidden = isPhone(); win.setTitle(b.meta.title);

  /* ---------- menampilkan bab ---------- */
  const type = (p) => E.TYPES[p.split('.').pop().toLowerCase()] || '';
  const url = (p) => { const f = b.files.get(p); if (!f) return ''; const u = URL.createObjectURL(new Blob([f], { type: type(p) })); urls.push(u); return u; };
  async function css(path, seen = new Set()) {
    if (seen.has(path) || !b.files.has(path)) return ''; seen.add(path);
    let t = await b.files.get(path).text();
    for (const m of [...t.matchAll(/@import\s+(?:url\()?["']?([^"')\s;]+)["']?\)?[^;]*;/g)]) t = t.replace(m[0], await css(E.join(path, m[1]), seen));
    return t.replace(/url\(\s*(["']?)(?!data:|https?:|#)([^"')]+)\1\s*\)/g, (_, q, u) => `url("${url(E.join(path, u))}")`);
  }
  /* Mode geser: isi bab dibagi menjadi kolom selebar layar. Satu kolom satu halaman. */
  let hal = 0, nHal = 1, lebar = 0, tinggi = 0;
  const lembar = () => { if (look.mode !== 'geser' || edit) return false; const w = frame.contentWindow, d = frame.contentDocument; if (!d?.body) return true; const c = w.getComputedStyle(d.body); return c.direction !== 'rtl' && !c.writingMode.startsWith('vertical'); };
  function hitung() { const d = frame.contentDocument, r = d.documentElement; r.style.setProperty('--eko-n', 1); nHal = Math.max(1, Math.ceil((d.body.scrollWidth - 4) / lebar)); r.style.setProperty('--eko-n', nHal); hal = Math.min(hal, nHal - 1); }
  function buka1(n, halus) { hitung(); hal = Math.max(0, Math.min(nHal - 1, n)); frame.contentWindow.scrollTo({ left: hal * lebar, top: 0, behavior: halus ? 'smooth' : 'instant' }); paint(); remember(); }
  /** Tampilkan bagian tertentu di layar, di mode mana pun. */
  function bawa(el, o) { if (!lembar()) return el.scrollIntoView(o); buka1(Math.floor((el.getBoundingClientRect().left + frame.contentWindow.scrollX + 1) / lebar)); }
  const letak = (y) => { const w = frame.contentWindow; if (lembar()) buka1(y === 'end' ? 1e6 : Math.round(y * (hitung(), nHal - 1))); else { const H = frame.contentDocument.documentElement.scrollHeight - w.innerHeight; w.scrollTo(0, y === 'end' ? H : y * H); } };
  /** Susun ulang tampilan tanpa kehilangan letak bacaan. */
  function tata(y = spotNow()) { if (!frame.contentDocument?.body) return; dress(); letak(y); paint(); }
  function dress() {
    const d = frame.contentDocument; let e = d.getElementById('eko-gaya'); if (!e) { e = d.createElement('style'); e.id = 'eko-gaya'; e.dataset.eko = ''; d.head.append(e); }
    const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme:dark)').matches), [bg, fg, ln] = COLOR[look.theme] || COLOR[dark ? 'gelap' : 'terang'], f = FONT[look.font];
    e.textContent = `html{background:${bg}!important;font-size:${look.fs}px!important;scroll-behavior:auto}body{background:${bg}!important;color:${fg}!important;max-width:${look.w}em;margin:0 auto!important;padding:28px max(20px,4vw) 90px!important;line-height:${look.lh}!important;overflow-wrap:anywhere;outline:0;min-height:90vh;box-sizing:border-box;${f ? `font-family:${f}!important;` : ''}}body p,body li,body div,body span,body h1,body h2,body h3,body h4,body td{${look.theme === 'terang' && !dark ? '' : `color:inherit!important;background-color:transparent!important;`}${f ? 'font-family:inherit!important;' : ''}line-height:inherit}h1,h2,h3{line-height:1.25!important}a{color:${ln}!important}img,svg,video{max-width:100%!important;height:auto;max-height:92vh}table{max-width:100%}mark[data-eko]{background:#ffd54a;color:#111}${Object.entries(WARNA).map(([k, [, c]]) => `::highlight(eko-${k}){background-color:${c};color:#111}`).join('')}::highlight(eko-isi){text-decoration:underline 2px #333}::selection{background:#c8921a66}`;
    const w = frame.contentWindow, L = w.innerWidth, P = Math.max(22, Math.round((L - look.w * look.fs) / 2)), A = lembar();
    if (A) e.textContent += `html{height:100%!important;overflow:hidden!important;margin:0!important;padding:0!important;touch-action:pinch-zoom;position:relative}html::after{content:"";position:absolute;top:0;left:calc(var(--eko-n,1)*${L}px - 1px);width:1px;height:1px}body{display:block!important;position:static!important;width:${L}px!important;max-width:none!important;height:${w.innerHeight}px!important;min-height:0!important;margin:0!important;padding:26px ${P}px 22px!important;overflow:visible!important;columns:auto!important;column-width:${L - 2 * P}px!important;column-gap:${2 * P}px!important;column-fill:auto!important}img,svg,video{max-height:${w.innerHeight - 60}px!important;break-inside:avoid}pre{white-space:pre-wrap!important}h1,h2,h3{break-after:avoid}p{orphans:2;widows:2}`;
    else e.textContent += 'html{touch-action:pan-y pinch-zoom}';
    lebar = L; tinggi = w.innerHeight; if (A) hitung(); else d.documentElement.style.removeProperty('--eko-n');
  }
  async function show(i, spot = 0, frag = '') {
    const my = ++turn; stop(); await commit(); at = Math.max(0, Math.min(b.spine.length - 1, i));
    const path = b.spine[at].path, src = E.parsePage(await b.files.get(path).text()), old = urls; urls = [];
    const styles = []; for (const l of src.querySelectorAll('link[rel~="stylesheet"],style')) styles.push(l.localName === 'style' ? l.textContent : await css(E.join(path, l.getAttribute('href') || '')));
    if (my !== turn) return;
    const box = src.body.cloneNode(true); E.tidy(box); // masih di dokumen pasif, jadi gambarnya belum dimuat
    for (const x of box.querySelectorAll('img,video,audio,source')) { const v = x.getAttribute('src'); if (v && !/^(data|https?):/i.test(v)) { x.dataset.asal = v; x.setAttribute('src', url(E.join(path, v))); } x.removeAttribute('srcset'); }
    for (const x of box.querySelectorAll('svg image')) { const X = 'http://www.w3.org/1999/xlink', v = x.getAttribute('href') || x.getAttributeNS(X, 'href'); if (v && !/^data:/.test(v)) { x.dataset.asal = v; x.removeAttributeNS(X, 'href'); x.setAttribute('href', url(E.join(path, v))); } }
    const ready = new Promise((r) => { frame.onload = r; });
    frame.srcdoc = `<!doctype html><html lang="${b.meta.lang.replace(/[^\w-]/g, '')}"><head><meta charset="utf-8"></head><body></body></html>`; await ready; if (my !== turn) return;
    const d = frame.contentDocument, st = d.createElement('style'); st.textContent = styles.join('\n'); d.head.append(st);
    for (const a of src.body.attributes) if (/^(class|dir|id)$/.test(a.name)) d.body.setAttribute(a.name, a.value);
    for (const n of [...box.childNodes]) d.body.append(d.importNode(n, true));
    page = src; changedPage = false; old.forEach(URL.revokeObjectURL); C?.tutup(); dress(); wire(d); writable(); sorot();
    await Promise.race([Promise.all([...d.images].map((m) => m.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 1200))]); if (my !== turn) return;
    const t = frag && d.getElementById(frag); if (lembar()) dress(); if (t) bawa(t); else letak(spot);
    paint(); if (edit) d.body.focus();
  }
  const go = (i, spot = 0, frag) => { if (i < 0 || i >= b.spine.length) return; return guard(show)(i, spot, frag); };
  const jump = debounce((i, f) => go(i, f), 120);
  const spotNow = () => { if (lembar()) return nHal > 1 ? hal / (nHal - 1) : 0; const w = frame.contentWindow, d = frame.contentDocument, H = d.documentElement.scrollHeight - w.innerHeight; return H > 4 ? Math.min(1, w.scrollY / H) : 0; };
  const remember = debounce(() => { if (!frame.contentDocument?.body) return; const l = load('eko-ebook-letak', {}); l[node.id] = { ...mine, i: at, y: spotNow() }; keep('eko-ebook-letak', l); }, 0);
  function paint() {
    if (!frame.contentDocument) return; const A = lembar(), f = spotNow(), all = (at + f) / b.spine.length; if (document.activeElement !== slide) slide.value = Math.round(all * 1000);
    const last = at === b.spine.length - 1 && (f > 0.98 || (A ? nHal < 2 : frame.contentDocument.documentElement.scrollHeight <= frame.contentWindow.innerHeight + 4)); where.textContent = `${last ? 100 : Math.floor(all * 100)}%`; prev.disabled = !at && !(A && hal); next.disabled = at >= b.spine.length - 1 && !(A && hal < nHal - 1); prev.title = A ? 'Halaman sebelumnya' : 'Bab sebelumnya'; next.title = A ? 'Halaman berikutnya' : 'Bab berikutnya';
    const path = b.spine[at].path; let on = -1; b.toc.forEach((t, k) => { if (b.spine.findIndex((q) => q.path === t.path) <= at && (t.path !== path || !t.frag || (A ? (frame.contentDocument.getElementById(t.frag)?.getBoundingClientRect().left ?? 1e6) < lebar : (frame.contentDocument.getElementById(t.frag)?.getBoundingClientRect().top ?? 1) < 60))) on = k; }); [...side.querySelectorAll('.ebt')].forEach((x, k) => x.classList.toggle('on', k === on));
  }
  let roda = 0, usai = 0;
  function wire(d) {
    d.defaultView.addEventListener('scroll', debounce(() => { paint(); remember(); }, 80), { passive: true });
    d.addEventListener('pointerdown', () => win.focus(false));
    d.defaultView.addEventListener('wheel', (e) => { if (!lembar() || e.ctrlKey) return; const n = Date.now(); if (n - roda < 260 || Math.abs(e.deltaY || e.deltaX) < 8) return; roda = n; forward((e.deltaY || e.deltaX) > 0 ? 1 : -1); }, { passive: true });
    d.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href]'); if (!a || edit) { if (a) e.preventDefault(); return; } e.preventDefault(); const v = a.getAttribute('href'); if (/^(https?|mailto):/i.test(v)) return void window.open(v, '_blank', 'noopener');
      const [p, f = ''] = v.split('#'), q = p ? E.join(b.spine[at].path, p) : b.spine[at].path, i = b.spine.findIndex((x) => x.path === q); if (i === at) { const t = d.getElementById(decodeURIComponent(f)); if (t) bawa(t); } else if (i >= 0) go(i, 0, decodeURIComponent(f));
    });
    d.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && 'sf'.includes(e.key.toLowerCase())) { e.preventDefault(); if (e.key.toLowerCase() === 'f') guard(find)(); else guard(async () => { s.touch(); await s.save(); })(); return; }
      if (edit) return; const w = d.defaultView; if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); forward(1); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); forward(-1); } else if (e.key === 'Escape') w.getSelection().removeAllRanges();
    });
    // usap ke samping di HP untuk pindah halaman
    let u = null; const w = d.defaultView, pilih = () => !d.getSelection().isCollapsed;
    d.addEventListener('touchstart', (e) => { const t = e.touches[0]; u = !edit && e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: e.timeStamp, sx: hal * lebar } : (u?.ikut && letak(spotNow()), null); }, { passive: true });
    d.addEventListener('touchmove', (e) => { if (!u || pilih()) return; const t = e.touches[0], dx = t.clientX - u.x, dy = t.clientY - u.y; if (!u.arah && Math.hypot(dx, dy) > 10) u.arah = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (u.arah === 'x' && lembar()) { u.ikut = true; w.scrollTo({ left: u.sx - dx, behavior: 'instant' }); } }, { passive: true });
    const lepas = (e) => { const a = u; u = null; if (!a || edit) return; const t = e.changedTouches[0], dx = t.clientX - a.x, dy = t.clientY - a.y, cepat = Math.abs(dx) / Math.max(1, e.timeStamp - a.t) > 0.35;
      if (e.type === 'touchend' && !pilih() && Math.abs(dx) > Math.abs(dy) * 1.2 && (Math.abs(dx) > Math.min(70, w.innerWidth * 0.18) || (cepat && Math.abs(dx) > 24))) { usai = Date.now(); if (!(dx < 0 ? next : prev).disabled || !lembar()) return void forward(dx < 0 ? 1 : -1); }
      if (a.ikut) return buka1(hal, true); if (e.type === 'touchend' && !a.arah && e.timeStamp - a.t < 350 && tepi(t.clientX, t.clientY, e.target)) usai = Date.now(); };
    // ketuk tepi kiri atau kanan. Sentuhan dibaca langsung, karena browser kadang tidak mengirim click sesudah geseran
    const tepi = (x, y, el) => { if (!lembar() || pilih() || kena(x, y) || el.closest?.('a[href],audio,video,summary,button')) return false; const f = x / w.innerWidth, k = f < 0.2 ? -1 : f > 0.8 ? 1 : 0; if (k) forward(k); return !!k; };
    d.addEventListener('touchend', lepas, { passive: true }); d.addEventListener('touchcancel', lepas, { passive: true });
    d.addEventListener('click', (e) => { if (Date.now() - usai < 500) return; const x = !edit && !pilih() && !e.target.closest?.('a[href]') && kena(e.clientX, e.clientY); if (x) guard(C.tulis)(x); else tepi(e.clientX, e.clientY, e.target); });
    const tawar = debounce(() => { if (!C || edit || d !== frame.contentDocument) return; const q = d.getSelection(); if (q.isCollapsed || !q.rangeCount || !q.toString().trim()) return C.tutup(); if (tekan) return; const r = q.getRangeAt(0), k = [...r.getClientRects()].filter((x) => x.width && x.bottom > 0 && x.top < w.innerHeight && x.right > 0 && x.left < w.innerWidth); C.tawarkan(letakRange(r, q.toString()), { left: Math.min(...k.map((x) => x.left)), right: Math.max(...k.map((x) => x.right)), top: Math.min(...k.map((x) => x.top)), bottom: Math.max(...k.map((x) => x.bottom)) }, () => d.getSelection().removeAllRanges()); }, 200);
    let tekan = false; d.addEventListener('selectionchange', tawar); d.addEventListener('mousedown', () => { tekan = true; }); d.addEventListener('mouseup', () => { tekan = false; tawar(); }); d.documentElement.addEventListener('mouseleave', () => { tekan = false; });
    d.addEventListener('input', () => { changedPage = true; s.touch(); });
    d.addEventListener('selectionchange', () => { const q = d.getSelection(); if (q.rangeCount && edit) { range = q.getRangeAt(0).cloneRange(); tools(); } });
    d.addEventListener('paste', (e) => { if (!edit) return; const t = e.clipboardData.getData('text/html'), f = [...e.clipboardData.files].find((y) => y.type.startsWith('image/')); if (f) { e.preventDefault(); guard(putImage)(f); } else if (t) { e.preventDefault(); const q = new DOMParser().parseFromString(t, 'text/html').body; E.tidy(q); q.querySelectorAll('*').forEach((y) => { y.removeAttribute('style'); y.removeAttribute('class'); y.removeAttribute('id'); }); q.querySelectorAll('img').forEach((y) => { if (!/^data:/.test(y.src)) y.remove(); }); cmd('insertHTML', q.innerHTML); } });
  }
  function forward(dir) { if (lembar()) { hitung(); return hal + dir < 0 || hal + dir >= nHal ? go(at + dir, dir < 0 ? 'end' : 0) : buka1(hal + dir, true); } const w = frame.contentWindow, d = frame.contentDocument, step = w.innerHeight * 0.9, H = d.documentElement.scrollHeight - w.innerHeight; if (dir > 0 ? w.scrollY >= H - 3 : w.scrollY <= 3) go(at + dir, dir < 0 ? 'end' : 0); else w.scrollBy({ top: step * dir }); }

  /* ---------- catatan: letaknya dihitung dari awal teks bab ---------- */
  const namaBab = (node) => { const path = b.spine[at].path, d = frame.contentDocument, l = b.toc.filter((t) => t.path === path), t = l.findLast((x) => { if (!x.frag || !node) return !x.frag; const el = d.getElementById(x.frag); return el && (el.contains(node) || el.compareDocumentPosition(node) & 4); }) || l[0] || b.toc.findLast((x) => { const i = b.spine.findIndex((q) => q.path === x.path); return i >= 0 && i <= at; }); return t?.title || `Bagian ${at + 1}`; };
  const persen = (f) => `${Math.floor((at + f) / b.spine.length * 100)}%`;
  function letakRange(r, kutip) { const d = frame.contentDocument, a = d.createRange(); a.selectNodeContents(d.body); a.setEnd(r.startContainer, r.startOffset); const u = a.toString().length, asli = r.toString().slice(0, 5000); return { kutip, label: `${namaBab(r.startContainer)} · ${persen(u / Math.max(1, d.body.textContent.length))}`, pos: { i: at, u, path: b.spine[at].path, asli } }; }
  const letakKini = () => { const y = spotNow(); return { label: `${namaBab()} · ${persen(y)}`, pos: { i: at, y, path: b.spine[at].path, u: Math.round(y * frame.contentDocument.body.textContent.length) } }; };
  let sorotan = [];
  /** Cari teks catatan di bab yang tampil. Bila bab pernah diedit, dipakai kutipan sama yang terdekat. */
  function sorot() {
    const d = frame.contentDocument, w = frame.contentWindow; sorotan = []; if (!C || !d?.body) return; const path = b.spine[at].path, l = C.item.filter((x) => x.pos.asli && (x.pos.path ? x.pos.path === path : x.pos.i === at));
    if (l.length) {
      const T = [], semua = d.body.textContent, jalan = d.createTreeWalker(d.body, 4); let n, s = 0; while ((n = jalan.nextNode())) { T.push([s, n]); s += n.data.length; }
      const titik = (u, akhir) => { let a = 0, z = T.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (akhir ? T[m][0] < u : T[m][0] <= u) a = m; else z = m - 1; } return [T[a][1], Math.min(T[a][1].data.length, u - T[a][0])]; };
      for (const x of l) { const q = x.pos.asli; let u = x.pos.u; if (semua.substr(u, q.length) !== q) { u = -1; for (let k = semua.indexOf(q); k >= 0; k = semua.indexOf(q, k + 1)) if (u < 0 || Math.abs(k - x.pos.u) < Math.abs(u - x.pos.u)) u = k; if (u < 0) continue; } const r = d.createRange(); r.setStart(...titik(u)); r.setEnd(...titik(u + q.length, true)); sorotan.push([x, r]); }
    }
    if (!w.CSS?.highlights) return; w.CSS.highlights.clear(); for (const k of Object.keys(WARNA)) { const r = sorotan.filter(([x]) => (WARNA[x.warna] ? x.warna : 'kuning') === k).map((x) => x[1]); if (r.length) w.CSS.highlights.set('eko-' + k, new w.Highlight(...r)); }
    const isi = sorotan.filter(([x]) => x.isi).map((x) => x[1]); if (isi.length) w.CSS.highlights.set('eko-isi', new w.Highlight(...isi));
  }
  const kena = (x, y) => sorotan.findLast(([, r]) => [...r.getClientRects()].some((k) => x >= k.left && x <= k.right && y >= k.top && y <= k.bottom))?.[0];
  async function keCatatan(x) {
    const p = b.spine.findIndex((q) => q.path === x.pos.path), i = p < 0 ? Math.min(x.pos.i, b.spine.length - 1) : p, r0 = () => sorotan.find(([y]) => y === x)?.[1]; if (i !== at || (x.pos.asli && !r0())) await show(i, x.pos.asli ? 0 : x.pos.y || 0);
    const r = r0(); if (!r) { if (!x.pos.asli) letak(x.pos.y || 0); else toast('Teks aslinya sudah berubah, jadi yang dibuka awal babnya.'); return; } if (lembar()) bawa(r); else { const w = frame.contentWindow; w.scrollBy({ top: r.getBoundingClientRect().top - w.innerHeight / 3, behavior: 'instant' }); }
  }

  /* ---------- daftar isi ---------- */
  function list() {
    side.replaceChildren(...[h('b.ebh', null, 'Daftar isi'), ...b.toc.map((t) => h('div.ebr', null, h('button.ebt', { type: 'button', style: `padding-left:${12 + Math.min(4, t.level) * 14}px`, onclick: () => { const i = b.spine.findIndex((x) => x.path === t.path); if (i >= 0) go(i, 0, t.frag); if (isPhone()) side.hidden = true; } }, t.title), edit && btn('ellipsis-vertical', 'Menu bab ' + t.title, (e) => chapterMenu(t, e.currentTarget)))),
      edit && h('button.b', { type: 'button', onclick: guard(addChapter) }, icon('plus', 16), 'Tambah bab'),
      mine.marks?.length > 0 && h('b.ebh', null, 'Penanda'), ...(mine.marks || []).map((m) => h('div.ebr', null, h('button.ebt2', { type: 'button', onclick: () => { go(m.i, m.y); if (isPhone()) side.hidden = true; } }, icon('star', 14), m.t), btn('x', 'Hapus penanda', () => { mine.marks.splice(mine.marks.indexOf(m), 1); remember(); list(); })))].filter(Boolean));
    side.querySelectorAll('.ebt').forEach((x) => { x.title = x.textContent; });
  }
  const dirty = () => { s.touch(); list(); paint(); };
  const chapterMenu = (t, el) => { const i = b.spine.findIndex((x) => x.path === t.path); menu([
    { label: 'Ganti nama bab', icon: 'pencil', run: async () => { const v = await promptBox('Nama bab', t.title); if (v) { t.title = v; dirty(); } } },
    { label: 'Tambah bab setelah ini', icon: 'plus', run: () => addChapter(null, i + 1) },
    { label: 'Naikkan', icon: 'arrow-up', off: i < 1, run: () => moveCh(i, -1) }, { label: 'Turunkan', icon: 'chevron-down', off: i < 0 || i >= b.spine.length - 1, run: () => moveCh(i, 1) },
    { label: t.level ? 'Keluarkan dari sub-bab' : 'Jadikan sub-bab', icon: 'indent-increase', run: () => { t.level = t.level ? t.level - 1 : 1; dirty(); } }, '-',
    { label: 'Hapus bab', icon: 'trash-2', danger: true, off: b.spine.length < 2, run: async () => { if (!await confirmBox('Hapus bab?', `"${t.title}" dihapus dari buku. Isinya bisa dikembalikan lewat Riwayat versi.`, 'Hapus', true)) return; await commit(); b.files.delete(t.path); b.spine.splice(i, 1); b.toc = b.toc.filter((x) => x.path !== t.path); if (b.toc[0]) b.toc[0].level = 0; changedPage = false; page = null; dirty(); await show(Math.min(at, b.spine.length - 1)); } },
  ], el); };
  async function moveCh(i, d) { await commit(); const cur = b.spine[at].path, [x] = b.spine.splice(i, 1); b.spine.splice(i + d, 0, x); const own = b.toc.filter((t) => t.path === x.path), rest = b.toc.filter((t) => t.path !== x.path), ord = (t) => b.spine.findIndex((q) => q.path === t.path), k = rest.findIndex((t) => ord(t) > ord(x)); rest.splice(k < 0 ? rest.length : k, 0, ...own); b.toc = rest; at = b.spine.findIndex((q) => q.path === cur); dirty(); }
  async function addChapter(_, i = b.spine.length) { const v = await promptBox('Judul bab baru', `Bab ${b.toc.length + 1}`, 'Tambah'); if (!v) return; await commit(); E.addChapter(b, v, h('div', null, h('h1', null, v), h('p', null, h('br'))), i); dirty(); await show(i); if (edit) caret(); }
  /** Taruh kursor di paragraf pertama yang masih kosong. */
  function caret() { const d = frame.contentDocument, p = [...d.querySelectorAll('p')].find((x) => !x.textContent.trim()); frame.contentWindow.focus(); d.body.focus(); if (p) d.getSelection().collapse(p, 0); }

  /* ---------- menulis ---------- */
  async function commit() {
    if (!changedPage || !page) return; changedPage = false;
    const d = frame.contentDocument, body = d.body.cloneNode(true), path = b.spine[at].path;
    for (const x of body.querySelectorAll('[data-asal]')) { x.setAttribute(x.localName === 'image' ? 'href' : 'src', x.dataset.asal); delete x.dataset.asal; }
    body.querySelectorAll('mark[data-eko]').forEach((x) => x.replaceWith(...x.childNodes));
    await E.images(b, body, path);
    const hd = page.head, links = hd ? [...hd.children].filter((x) => /^(link|style)$/i.test(x.localName)) : [], out = E.page(b.toc.find((t) => t.path === path)?.title || b.meta.title, body, path, null, b.meta.lang), x = E.parsePage(await out.text());
    for (const l of links) x.head.append(x.importNode(l, true)); for (const a of page.body.attributes) if (/^(class|dir|id)$/.test(a.name)) x.body.setAttribute(a.name, a.value);
    b.files.set(path, E.write(x));
  }
  function cmd(c, v) { const d = frame.contentDocument; frame.contentWindow.focus(); if (range && d.contains(range.startContainer)) { const q = d.getSelection(); q.removeAllRanges(); q.addRange(range); } else d.body.focus(); d.execCommand('styleWithCSS', false, false); d.execCommand(c, false, v); tools(); }
  async function putImage(f) { f ||= (await pickFiles('image/*'))[0]; if (!f) return; const r = await shrinkImage(f, 1600); cmd('insertHTML', `<figure><img src="${r.src}" alt=""></figure><p><br></p>`); }
  const T = [['undo-2', 'Urungkan', 'undo'], ['redo-2', 'Ulangi', 'redo'], 0, ['bold', 'Tebal', 'bold', 1], ['italic', 'Miring', 'italic', 1], ['underline', 'Garis bawah', 'underline', 1], ['strikethrough', 'Coret', 'strikeThrough', 1], ['superscript', 'Pangkat', 'superscript', 1], 0, ['align-left', 'Rata kiri', 'justifyLeft'], ['align-center', 'Rata tengah', 'justifyCenter'], ['align-justify', 'Rata kiri kanan', 'justifyFull'], 0, ['list', 'Daftar', 'insertUnorderedList', 1], ['list-ordered', 'Daftar bernomor', 'insertOrderedList', 1]];
  const style = h('select.f', { 'aria-label': 'Gaya paragraf', onchange: () => cmd('formatBlock', style.value) }, [['p', 'Paragraf'], ['h1', 'Judul bab'], ['h2', 'Subjudul'], ['h3', 'Subjudul kecil'], ['blockquote', 'Kutipan']].map(([v, l]) => h('option', { value: v }, l)));
  const tb = T.map((t) => (t ? btn(t[0], t[1], () => cmd(t[2])) : h('span.ebsep')));
  bar.append(style, ...tb, h('span.ebsep'), btn('image-plus', 'Sisipkan gambar', guard(() => putImage())), btn('link', 'Tautan', guard(async () => { const v = await promptBox('Alamat tautan', 'https://', 'Pasang'); if (v && /^(https?:|mailto:)/i.test(v)) cmd('createLink', v); else if (v) toast('Alamat harus diawali https://'); })), btn('table', 'Sisipkan tabel', () => cmd('insertHTML', `<table><tbody>${'<tr><td><br></td><td><br></td><td><br></td></tr>'.repeat(3)}</tbody></table><p><br></p>`)), btn('separator-horizontal', 'Garis pemisah', () => cmd('insertHorizontalRule')), btn('remove-formatting', 'Hapus format', () => cmd('removeFormat')));
  bar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  function tools() { const d = frame.contentDocument; if (!edit) return; T.forEach((t, i) => { if (t && t[3]) try { tb[i].classList.toggle('on', d.queryCommandState(t[2])); } catch { /* tidak didukung */ } }); let v = ''; try { v = d.queryCommandValue('formatBlock').toLowerCase(); } catch { /* tidak didukung */ } style.value = [...style.options].some((o) => o.value === v) ? v : 'p'; }
  function writable() { const y = frame.contentDocument.body; y.contentEditable = edit ? 'true' : 'false'; y.spellcheck = false; if (edit) frame.contentDocument.execCommand('defaultParagraphSeparator', false, 'p'); }
  /** Format selain EPUB tidak ditulis: buat EPUB-nya, lalu edit yang itu. */
  async function salin() {
    if (!await confirmBox('Edit sebagai EPUB?', `Ebook hanya bisa diedit dalam format EPUB. Salinan EPUB dari "${node.name}" akan dibuat dan dibuka. File aslinya tetap seperti semula.`, 'Buat dan edit')) return;
    const x = await taruh(node, splitExt(node.name)[0] + '.epub', await E.save(b)); toast(`"${x.name}" dibuat${x.letak}`); await win.close(); await open(x, 'edit');
  }
  async function setEdit(on) { stop(); C.tutup(); if (!on) { await commit(); await s.save(); } const y = spotNow(); edit = on; range = null; bar.hidden = !on; win.el.classList.toggle('ebedit', on); modeB.replaceChildren(icon(on ? 'book-open' : 'pencil', 16), on ? 'Baca' : 'Edit'); modeB.classList.toggle('pri', on); writable(); dress(); letak(y); list(); paint(); if (on) { if (!isPhone()) side.hidden = false; frame.contentDocument.body.focus({ preventScroll: true }); letak(y); } }

  /* ---------- alat baca ---------- */
  function lookBox() {
    const set = (o) => { const y = spotNow(); Object.assign(look, o); keep('eko-ebook', look); tata(y); draw(); }, seg = (k, l) => h('div.seg', null, l.map(([v, t]) => h('button', { type: 'button', class: look[k] === v ? 'on' : '', onclick: () => set({ [k]: v }) }, t))), box = h('div');
    const draw = () => box.replaceChildren(h('h3', null, 'Pindah halaman'), seg('mode', [['geser', 'Geser ke samping'], ['gulir', 'Gulir ke bawah']]), h('h3', null, 'Warna'), seg('theme', [['ikut', 'Ikut tema'], ['terang', 'Terang'], ['sepia', 'Sepia'], ['gelap', 'Gelap']]), h('h3', null, 'Huruf'), seg('font', [['serif', 'Berkait'], ['sans', 'Polos'], ['asli', 'Asli buku']]),
      h('h3', null, `Ukuran huruf: ${look.fs}`), h('div.srow', null, btn('a-arrow-down', 'Kecilkan huruf', () => set({ fs: Math.max(12, look.fs - 1) })), btn('a-arrow-up', 'Besarkan huruf', () => set({ fs: Math.min(40, look.fs + 1) }))), h('h3', null, 'Jarak baris'), seg('lh', [[1.4, 'Rapat'], [1.65, 'Sedang'], [1.95, 'Longgar']]), h('h3', null, 'Lebar teks'), seg('w', [[32, 'Sempit'], [42, 'Sedang'], [60, 'Lebar']]));
    draw(); return dialog({ title: 'Tampilan bacaan', body: box, buttons: [{ label: 'Selesai', primary: true }] });
  }
  function mark() { const y = spotNow(), d = frame.contentDocument, el = d.elementFromPoint(d.documentElement.clientWidth / 2, 60), t = (el && el !== d.body && el !== d.documentElement ? el : d.body).textContent.trim().replace(/\s+/g, ' ').slice(0, 60); (mine.marks ||= []).push({ i: at, y, t: t || `Bagian ${at + 1}` }); remember(); list(); toast('Penanda dipasang. Lihat di daftar isi.'); }
  async function find() {
    const i = h('input.f', { type: 'search', placeholder: 'Kata yang dicari', autofocus: true, 'aria-label': 'Kata yang dicari' }), out = h('div.ebfind'); let form, my = 0;
    const run = debounce(async () => { const q = i.value.trim().toLowerCase(), k = ++my; if (q.length < 2) return out.replaceChildren(); await commit(); const res = []; for (const [n, x] of b.spine.entries()) { const t = E.parsePage(await b.files.get(x.path).text()).body.textContent.replace(/\s+/g, ' '), lo = t.toLowerCase(); let p = -1; while ((p = lo.indexOf(q, p + 1)) >= 0 && res.length < 200) res.push([n, t.slice(Math.max(0, p - 45), p), t.slice(p, p + q.length), t.slice(p + q.length, p + q.length + 60), p / Math.max(1, t.length)]); }
      if (k !== my) return; out.replaceChildren(h('p.mut', null, res.length ? `${res.length}${res.length === 200 ? '+' : ''} hasil` : 'Tidak ditemukan'), ...res.map(([n, a, m, z, f]) => h('button', { type: 'button', onclick: () => { form.closest('form').done(); go(n).then(() => hit(q, f)); } }, h('small', null, b.toc.findLast((t) => t.path === b.spine[n].path)?.title || `Bagian ${n + 1}`), h('span', null, '…' + a, h('mark', null, m), z + '…')))); }, 250);
    i.oninput = run; form = h('div', null, i, out); await dialog({ title: 'Cari di buku', body: form });
  }
  /** Gulir ke hasil terdekat dan soroti sebentar. */
  function hit(q, f) { const d = frame.contentDocument, w = d.createTreeWalker(d.body, 4), total = d.body.textContent.length; let n, seen = 0, best = null, gap = Infinity; while ((n = w.nextNode())) { const p = n.data.toLowerCase().indexOf(q); if (p >= 0) { const g = Math.abs((seen + p) / total - f); if (g < gap) { gap = g; best = [n, p]; } } seen += n.data.length; } if (!best) return; const r = d.createRange(); r.setStart(best[0], best[1]); r.setEnd(best[0], best[1] + q.length); const m = d.createElement('mark'); m.dataset.eko = ''; r.surroundContents(m); bawa(m, { block: 'center' }); setTimeout(() => { if (m.isConnected) { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize(); sorot(); } }, 3500); sorot(); }
  function stop() { if (!speaking) return; speaking = false; speechSynthesis.cancel(); sayB(); }
  const sayB = () => { const x = top.querySelector('.ebsay'); x.replaceChildren(icon(speaking ? 'square' : 'play')); x.title = speaking ? 'Berhenti membacakan' : 'Bacakan'; x.setAttribute('aria-label', x.title); };
  function speak() {
    if (!('speechSynthesis' in window)) return toast('Browser ini tidak bisa membacakan teks.'); if (speaking) return stop();
    const d = frame.contentDocument, l = [...d.body.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,td')].filter((x) => x.textContent.trim() && !x.querySelector('p,li') && (lembar() ? x.getBoundingClientRect().right : x.getBoundingClientRect().bottom) > 0); if (!l.length) return toast('Tidak ada teks untuk dibacakan di halaman ini.');
    speaking = true; sayB(); const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(b.meta.lang.slice(0, 2)));
    const say = (i) => { if (!speaking) return; if (i >= l.length) { speaking = false; sayB(); if (at < b.spine.length - 1) go(at + 1).then(speak); return; } bawa(l[i], { block: 'center', behavior: 'smooth' }); const u = new SpeechSynthesisUtterance(l[i].textContent.trim()); u.lang = b.meta.lang; if (v) u.voice = v; u.onend = () => say(i + 1); u.onerror = () => stop(); speechSynthesis.speak(u); }; say(0);
  }

  s.more = () => [
    { label: 'Unduh catatan', icon: 'notebook-pen', off: !C.item.length, run: C.unduh },
    { label: edit ? 'Selesai mengedit' : 'Edit buku ini', icon: 'pencil', run: () => (asli ? setEdit(!edit) : salin()) },
    asli && { label: 'Judul, penulis, dan sampul', icon: 'book-open', run: async () => { const a = await askMeta(b.meta.title, { ...b.meta, cover: b.cover }, 'Data buku'); if (!a) return; await commit(); Object.assign(b.meta, a.meta); const cur = b.spine[at].path; if (a.cover) E.setCover(b, a.cover); at = b.spine.findIndex((x) => x.path === cur); page = null; win.setTitle(b.meta.title); s.touch(); await show(at); } },
    { label: 'Ubah menjadi', icon: 'file-output', sub: FORMATS.filter(([k]) => !(asli && k === 'epub') && k !== ext.toLowerCase()).map(([k, l, i]) => ({ label: l, icon: i, run: async () => { await commit(); await fromEpub(b, node, k); } })) },
    { label: asli ? 'Unduh EPUB' : `Unduh file asli (${ext})`, icon: 'download', run: async () => { await commit(); if (s.dirty !== s.saved) await s.save(); download((await read(node.id)).blob, s.node.name); } }];
  attach(win, { rules: 'Jawab berdasarkan isi buku. Bila diminta menulis untuk buku ini, tulis hasilnya saja dalam Markdown.', hint: 'Tanyakan isi buku ini…',
    source: async () => { const q = frame.contentDocument.getSelection().toString().trim(); if (q) return { title: 'Teks yang dipilih pengguna', text: q, note: `Membaca pilihan: ${q.length.toLocaleString('id-ID')} huruf` }; const t = frame.contentDocument.body.innerText; return { title: `Buku "${b.meta.title}", bab yang sedang dibuka`, text: t, note: 'Membaca bab ini' }; },
    actions: [['Ringkas bab ini', 'Ringkas bab ini menjadi poin-poin penting.'], ['Perbaiki ejaan', 'Perbaiki ejaan, tanda baca, dan tata bahasa teks ini sesuai EYD tanpa mengubah makna. Tulis hasil lengkapnya saja.'], ['Lanjutkan tulisan', 'Lanjutkan tulisan ini dari bagian terakhir dengan gaya yang sama. Tulis lanjutannya saja.'], ['Terjemahkan', 'Terjemahkan teks ini ke bahasa Indonesia. Bila sudah berbahasa Indonesia, terjemahkan ke bahasa Inggris.'], ['Buat pertanyaan', 'Buat 5 pertanyaan dan jawabannya dari isi bab ini.']],
    apply: (r) => (edit ? [{ label: 'Sisipkan di kursor', icon: 'plus', run: () => cmd('insertHTML', toHtml(r)) }] : []).concat(!asli ? [] : { label: 'Jadikan bab baru', icon: 'file-plus', run: async () => { await commit(); const x = h('div'); x.innerHTML = toHtml(r); if (!x.querySelector('h1,h2')) x.prepend(h('h1', null, 'Hasil AI')); E.addChapter(b, x.querySelector('h1,h2').textContent || plain(r).slice(0, 40), x, at + 1); dirty(); await show(at + 1); } }) });
  const theme = () => tata(); bus.addEventListener('prefs', theme);
  const ro = new ResizeObserver(debounce(() => { const w = frame.contentWindow; if (w?.innerWidth && (w.innerWidth !== lebar || (w.innerHeight !== tinggi && lembar()))) tata(); }, 120)); ro.observe(frame);
  s.destroy = () => { C.buang(); ro.disconnect(); bus.removeEventListener('prefs', theme); if (frame.contentDocument?.body) { const l = load('eko-ebook-letak', {}); l[node.id] = { ...mine, i: at, y: spotNow() }; keep('eko-ebook-letak', l); } stop(); urls.forEach(URL.revokeObjectURL); };
  C = await buat(node, { judul: () => b.meta.title || splitExt(node.name)[0], kini: letakKini, ke: keCatatan, lukis: sorot, tempat: view }); tengah.append(C.panel); modeB.previousSibling.before(C.tombol);
  bar.hidden = true; modeB.append(icon('pencil', 16), 'Edit'); list();
  await show(editNow === true ? b.spine.length - 1 : mine.i, editNow === true ? 0 : mine.y); spin.remove(); if (editNow) { await setEdit(true); if (editNow === true) caret(); }
}
