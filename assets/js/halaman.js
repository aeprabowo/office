// Penampil buku bergambar: komik (CBZ, CBR, CB7, CBT) dan DjVu. Halaman CBZ juga bisa diatur ulang.
import { h, icon, btn, menu, dialog, toast, guard, read, download, promptBox, confirmBox, copyText, isPhone, isTouch, pickFiles, debounce, splitExt } from './core.js';
import { FileSession } from './session.js';
import { attach } from './ai-panel.js';
import { KINDS, kindOf } from './types.js';
import { buka, cbz, ubah, simpanGambar } from './halaman-isi.js';
import { pilihan } from './buku.js';
import { taruh } from './ebook-ubah.js';
import { buat, warna } from './catatan.js';

const muatObj = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } }, simpan = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* penuh atau dimatikan */ } };

export async function open(node, atur = false) {
  const K = KINDS[kindOf(node)], komik = kindOf(node) === 'komik', bisa = splitExt(node.name)[1] === 'cbz', s = new FileSession(node, { icon: K.icon, color: K.color, w: 1040, h: 760 }), win = s.win;
  const spin = h('div.eload', null, h('span.spin'), h('p', null, komik ? 'Membuka komik…' : 'Membuka DjVu…')); win.body.append(spin); if (bisa) s.tunda = true; else s.readOnly();
  let b, ubahan = false; s.text = async () => { const r = await read(node.id, { open: true }); s.rev = r.node.rev; return r.blob; };
  try { b = await buka(node, await s.text()); } catch (e) { s.gone = true; win.onclose = null; win.close(); throw e; }
  s.load = async (x) => { b.tutup(); b = await buka(node, x); ubahan = false; susun(); }; s.read = () => cbz(b, ubahan);
  const milik = muatObj('eko-ebook-letak', {})[node.id] || {}, tanda = milik.marks || [], jenis = komik ? 'eko-komik' : 'eko-djvu', T = { mode: isPhone() && komik ? 'satu' : 'gulir', pas: 'lebar', ...muatObj(jenis, {}) };
  let at = Math.min(milik.i || 0, b.n - 1), zoom = 1, kanan = milik.kanan ?? b.kanan, tampil = [], mati = false, sorot = null, tSorot;

  let C = null; // catatan bacaan
  /* ---------- susunan ---------- */
  const panggung = h('div.hlpang', { tabIndex: 0, 'aria-label': 'Halaman' }), sisi = h('nav.ebside.hlsisi', { 'aria-label': 'Daftar halaman', hidden: true });
  const where = h('button.hlno', { type: 'button', title: 'Pergi ke halaman', onclick: guard(async () => { const v = await promptBox('Pergi ke halaman', String(at + 1), 'Pergi'), n = parseInt(v, 10); if (n >= 1 && n <= b.n) pergi(n - 1); else if (v) toast(`Nomor halaman 1 sampai ${b.n}.`); }) }), slide = h('input', { type: 'range', min: 0, 'aria-label': 'Letak halaman', oninput: () => { where.textContent = `${+slide.value + 1} / ${b.n}`; lompat(+slide.value); } });
  const prev = btn('chevron-left', 'Halaman sebelumnya', () => maju(kanan && T.mode !== 'gulir' ? 1 : -1)), next = btn('chevron-right', 'Halaman berikutnya', () => maju(kanan && T.mode !== 'gulir' ? -1 : 1)), simpanB = h('button.b.pri.ebmode', { type: 'button', hidden: true, onclick: guard(async () => { await s.save(); toast('Tersimpan'); }) }, 'Simpan');
  const top = h('div.ebtop', null, btn('layout-grid', komik ? 'Daftar dan atur halaman' : 'Daftar isi dan halaman', () => { sisi.hidden = !sisi.hidden; if (!sisi.hidden) daftar(); }), b.teks && btn('search', 'Cari di buku', guard(cari)), btn('zoom-out', 'Perkecil', () => besar(zoom / 1.25)), btn('zoom-in', 'Perbesar', () => besar(zoom * 1.25)), btn('case-sensitive', 'Tampilan halaman', tampilan), btn('star', 'Tandai halaman ini', tandai), h('span.sp'), simpanB);
  top.children[b.teks ? 4 : 3].replaceChildren(icon('columns-2'));
  const view = h('div.ebview', null, panggung), tengah = h('div.ebmain', null, sisi, view);
  win.body.append(h('div.eb', null, top, tengah, h('footer.ebfoot', null, prev, slide, where, next))); if (b.judul) win.setTitle(b.judul);

  /* ---------- memuat gambar: yang terakhir diminta didahulukan, yang sudah lewat dibatalkan ---------- */
  const simpanan = new Map(), antre = []; let jalan = 0; const maks = komik ? 3 : 1;
  const minta = (i, perlu) => new Promise((ok, no) => { const f = simpanan.get(b.hal?.[i] ?? i); if (f) return ok(f); antre.push({ i, perlu, ok, no }); kerja(); });
  async function kerja() {
    while (jalan < maks && antre.length) {
      const k = antre.findLastIndex((x) => x.perlu() === 2), t = antre.splice(k < 0 ? antre.length - 1 : k, 1)[0]; if (mati || !t.perlu()) { t.ok(null); continue; }
      const kunci = b.hal?.[t.i] ?? t.i; let g = simpanan.get(kunci); if (g) { t.ok(g); continue; }
      jalan++; b.gambar(t.i).then((x) => { simpanan.set(kunci, x); while (simpanan.size > 14) simpanan.delete(simpanan.keys().next().value); t.ok(x); }, t.no).finally(() => { jalan--; kerja(); });
    }
  }
  const mata = new IntersectionObserver((l) => { for (const e of l) { const x = e.target; x.dekat = e.isIntersecting; if (x.dekat) isiHal(x); else kosongkan(x); } }, { root: panggung, rootMargin: '120% 60%' });
  function kosongkan(x) { if (x.url) URL.revokeObjectURL(x.url); x.url = null; x.replaceChildren(h('span.hlk', null, x.i + 1)); }
  async function isiHal(x) {
    if (x.url || x.sibuk) return; x.sibuk = true;
    try {
      const g = await minta(x.i, () => (x.isConnected && x.dekat ? 2 : 0)); if (!g || !x.isConnected || !x.dekat) return;
      const im = h('img', { alt: `Halaman ${x.i + 1}`, draggable: false }), url = URL.createObjectURL(g); im.src = url; try { await im.decode(); } catch { URL.revokeObjectURL(url); x.replaceChildren(h('span.hlk', null, 'Gambar halaman ini rusak')); return; }
      if (!x.isConnected || !x.dekat) return URL.revokeObjectURL(url); x.url = url; const u = { w: im.naturalWidth, h: im.naturalHeight }; if (b.hal) b.hal[x.i].ukuran = u; if (Math.abs(x.r - u.h / u.w) > 0.002) { x.r = u.h / u.w; ukur(); } x.replaceChildren(im); sorotHal(x); if (b.teks) lapisan(x).catch(() => {});
    } catch (e) { if (!e.cancelled) { console.error(e); x.replaceChildren(h('span.hlk', null, e.message)); } } finally { x.sibuk = false; if (x.isConnected && x.dekat && !x.url && !x.querySelector('.hlk')) isiHal(x); }
  }
  /** Teks transparan di atas gambar supaya bisa disorot dan disalin. */
  async function lapisan(x) {
    const t = await b.teks(x.i); if (!x.url || !t.kotak.length || t.putar) return; const u = b.ukuran(x.i), L = h('div.hlteks');
    const cari = sorot?.toLowerCase();
    for (const [a, y, w, tg, kata] of t.kotak) { if (!kata.trim()) continue; L.append(h('span', { class: cari && kata.toLowerCase().includes(cari) ? 'kena' : '', style: `left:${a / u.w * 100}%;top:${y / u.h * 100}%;width:${w / u.w * 100}%;height:${tg / u.h * 100}%;font-size:${tg / u.w * 85}cqw` }, kata.trimEnd() + ' ')); }
    x.querySelector('.hlteks')?.remove(); x.append(L); if (sorot && x.i === at) { const k = L.querySelector('.kena'); if (k) { k.scrollIntoView({ block: 'center' }); clearTimeout(tSorot); tSorot = setTimeout(() => { sorot = null; panggung.querySelectorAll('.kena').forEach((y) => y.classList.remove('kena')); }, 6000); } }
  }

  /* ---------- catatan: letaknya nomor halaman dan kotak teks dalam bagian dari ukuran halaman ---------- */
  const labelHal = (i) => `Halaman ${i + 1}`;
  function sorotHal(x) {
    x.querySelectorAll('.ctm,.ctic').forEach((y) => y.remove()); if (!C || !x.url) return; const im = x.querySelector('img'), l = C.item.filter((c) => c.pos.i === x.i || c.pos.r?.some((r) => r[0] === x.i));
    for (const c of l) for (const r of c.pos.r || []) if (r[0] === x.i) im?.after(h('i.ctm', { 'data-ct': c.id, style: `--c:${warna(c)[2]};left:${r[1] * 100}%;top:${r[2] * 100}%;width:${r[3] * 100}%;height:${r[4] * 100}%` }));
    l.filter((c) => !c.pos.r && c.pos.i === x.i).forEach((c, k) => x.append(h('button.ctic', { type: 'button', title: c.isi, 'aria-label': 'Buka catatan', style: `--c:${warna(c)[2]};right:${8 + k * 34}px`, onclick: (e) => { e.stopPropagation(); guard(C.tulis)(c); } }, icon('notebook-pen', 16))));
  }
  const tawar = debounce(() => {
    if (!C || mati || tekan) return; const q = getSelection(); if (q.isCollapsed || !q.rangeCount || !panggung.contains(q.anchorNode)) return C.tutup(); const g = q.getRangeAt(0), kutip = q.toString().replace(/\s+/g, ' ').trim(); if (!kutip) return C.tutup();
    const r = [], L = [], v = view.getBoundingClientRect(); for (const x of tampil) { if (!g.intersectsNode(x)) continue; const p = x.getBoundingClientRect(); for (const w of x.querySelectorAll('.hlteks span')) { if (!g.intersectsNode(w)) continue; const k = w.getBoundingClientRect(), z = r.at(-1), a = [x.i, (k.left - p.left) / p.width, (k.top - p.top) / p.height, k.width / p.width, k.height / p.height]; L.push(k); if (z && z[0] === a[0] && Math.abs(z[2] - a[2]) < a[4] * 0.5 && a[1] >= z[1] && a[1] - z[1] - z[3] < a[4]) { z[3] = a[1] + a[3] - z[1]; const y = Math.max(z[2] + z[4], a[2] + a[4]); z[2] = Math.min(z[2], a[2]); z[4] = y - z[2]; } else r.push(a); } }
    if (!r.length) return C.tutup(); const S = L.filter((k) => k.bottom > v.top && k.top < v.bottom), K = S.length ? S : L; r.forEach((a) => { for (let i = 1; i < 5; i++) a[i] = +a[i].toFixed(5); });
    C.tawarkan({ kutip, label: labelHal(r[0][0]), pos: { i: r[0][0], u: +(r[0][2] * 1000 + r[0][1]).toFixed(3), r } }, { left: Math.min(...K.map((k) => k.left)) - v.left, right: Math.max(...K.map((k) => k.right)) - v.left, top: Math.min(...K.map((k) => k.top)) - v.top, bottom: Math.max(...K.map((k) => k.bottom)) - v.top }, () => getSelection().removeAllRanges());
  }, 200);
  let tekan = false; const tekanUp = () => { if (tekan) { tekan = false; tawar(); } }; if (b.teks) { document.addEventListener('selectionchange', tawar); panggung.addEventListener('mousedown', () => { tekan = true; }); addEventListener('mouseup', tekanUp); }

  /* ---------- tata letak ---------- */
  const rasio = (i) => { const u = b.ukuran(i); return u ? u.h / u.w : 1.45; }, hal = (i) => { const x = h('div.hl', { 'data-i': i }, h('span.hlk', null, i + 1)); x.i = i; x.r = rasio(i); return x; };
  /** Halaman yang tampil bersama di mode dua halaman: sampul sendiri, lalu berpasangan. */
  const pasangan = (i) => (T.mode !== 'dua' || !i ? [i] : [i - ((i - 1) % 2), i - ((i - 1) % 2) + 1].filter((k) => k < b.n));
  function susun(ke = at) {
    at = Math.max(0, Math.min(b.n - 1, ke)); for (const x of tampil) { mata.unobserve(x); if (x.url) URL.revokeObjectURL(x.url); x.url = null; } const gulir = T.mode === 'gulir', l = gulir ? [...Array(b.n).keys()] : pasangan(at);
    tampil = l.map(hal); if (!gulir && kanan) tampil.reverse(); panggung.className = 'hlpang ' + T.mode; panggung.replaceChildren(h('div.hlisi', null, tampil)); slide.max = b.n - 1; slide.dir = kanan && !gulir ? 'rtl' : 'ltr'; ukur(); if (gulir) keHal(at); else { panggung.scrollTo(0, 0); siapkan(); } tampil.forEach((x) => mata.observe(x)); lukis();
  }
  /** Muat lebih dulu halaman sesudahnya. */
  const siapkan = () => { for (const k of pasangan(Math.min(b.n - 1, at + pasangan(at).length))) if (k > at) { const dari = at; minta(k, () => (at === dari ? 1 : 0)).catch(() => {}); } };
  function ukur() {
    const vw = panggung.clientWidth - (isPhone() ? 0 : 24), vh = panggung.clientHeight - (isPhone() ? 4 : 20); if (vw <= 0) return; const gulir = T.mode === 'gulir', dasar = gulir ? Math.min(vw, 980) : (vw - 4) / tampil.length;
    for (const x of tampil) { const w = Math.floor((T.pas === 'layar' ? Math.min(dasar, vh / x.r) : dasar) * zoom); x.style.width = w + 'px'; x.style.height = Math.round(w * x.r) + 'px'; }
  }
  const keHal = (i) => { const x = tampil[i]; if (x) panggung.scrollTop = x.offsetTop - 6; };
  function pergi(i) { i = Math.max(0, Math.min(b.n - 1, i)); if (T.mode === 'gulir') { at = i; keHal(i); lukis(); } else susun(i); ingat(); }
  const lompat = debounce(pergi, 90);
  function maju(d) { const l = pasangan(at); if (T.mode === 'gulir') return pergi(at + d); const k = d > 0 ? l.at(-1) + 1 : l[0] - 1; if (k >= 0 && k < b.n) pergi(k); }
  function lukis() { const l = pasangan(at); where.textContent = `${l.length > 1 ? `${l[0] + 1}-${l[1] + 1}` : at + 1} / ${b.n}`; if (document.activeElement !== slide) slide.value = at; prev.disabled = kanan && T.mode !== 'gulir' ? l.at(-1) >= b.n - 1 : !l[0]; next.disabled = kanan && T.mode !== 'gulir' ? !l[0] : l.at(-1) >= b.n - 1; sisi.querySelectorAll('.hlth').forEach((x) => x.classList.toggle('on', l.includes(x.i))); }
  const ingat = debounce(() => { const o = muatObj('eko-ebook-letak', {}); o[node.id] = { i: at, marks: tanda, ...(kanan !== b.kanan ? { kanan } : {}) }; simpan('eko-ebook-letak', o); }, 150);
  function besar(z, x, y) { z = Math.max(0.3, Math.min(6, z)); const k = z / zoom, r = panggung.getBoundingClientRect(), cx = x == null ? r.width / 2 : x - r.left, cy = y == null ? r.height / 2 : y - r.top, sx = panggung.scrollLeft + cx, sy = panggung.scrollTop + cy; zoom = Math.abs(z - 1) < 0.04 ? 1 : z; ukur(); panggung.scrollLeft = sx * k - cx; panggung.scrollTop = sy * k - cy; }
  panggung.addEventListener('scroll', debounce(() => { if (T.mode !== 'gulir' || mati) return; const y = panggung.scrollTop + panggung.clientHeight * 0.35; let a = 0, z = tampil.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (tampil[m].offsetTop <= y) a = m; else z = m - 1; } if (panggung.scrollTop + panggung.clientHeight >= panggung.scrollHeight - 3 && panggung.scrollTop > 0) a = tampil.length - 1; if (a !== at) { at = a; lukis(); ingat(); } }, 60), { passive: true });
  const lihat = new ResizeObserver(debounce(() => { if (mati || !panggung.clientWidth) return; ukur(); if (T.mode === 'gulir') keHal(at); }, 80)); lihat.observe(panggung);

  /* ---------- sentuhan, tetikus, papan ketik ---------- */
  const cubit = new Map(); let awal = null, geser = false, ketuk = 0, tKetuk;
  panggung.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); besar(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY); } }, { passive: false });
  const jarak = () => { const [p, q] = [...cubit.values()]; return [Math.hypot(p[0] - q[0], p[1] - q[1]), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
  panggung.addEventListener('touchstart', (e) => { cubit.clear(); for (const t of e.touches) cubit.set(t.identifier, [t.clientX, t.clientY]); if (e.touches.length === 2) awal = { z: zoom, d: jarak()[0], cubit: true }; else if (e.touches.length === 1) awal = { x: e.touches[0].clientX, y: e.touches[0].clientY, sl: panggung.scrollLeft }; }, { passive: true });
  panggung.addEventListener('touchmove', (e) => { if (e.touches.length !== 2 || !awal?.cubit) return; e.preventDefault(); for (const t of e.touches) cubit.set(t.identifier, [t.clientX, t.clientY]); const [d, x, y] = jarak(); besar(awal.z * d / awal.d, x, y); }, { passive: false });
  panggung.addEventListener('touchend', (e) => { const a = awal; if (e.touches.length) return; awal = null; if (!a || a.cubit) { geser = true; setTimeout(() => { geser = false; }, 350); return; } const t = e.changedTouches[0], dx = t.clientX - a.x; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(t.clientY - a.y) * 1.2 && getSelection().isCollapsed && Math.abs(panggung.scrollLeft - a.sl) < 2) { geser = true; setTimeout(() => { geser = false; }, 350); maju((dx < 0 ? 1 : -1) * (kanan && T.mode !== 'gulir' ? -1 : 1)); } }, { passive: true });
  panggung.addEventListener('click', (e) => {
    if (geser || !getSelection().isCollapsed) return; const ct = document.elementsFromPoint(e.clientX, e.clientY).find((y) => y.dataset?.ct), cx = ct && C.item.find((y) => y.id === ct.dataset.ct); if (cx) return void guard(C.tulis)(cx); const kini = Date.now(); if (kini - ketuk < 300) { clearTimeout(tKetuk); ketuk = 0; return besar(zoom > 1.05 ? 1 : 2, e.clientX, e.clientY); } ketuk = kini; if (T.mode === 'gulir') return;
    const r = panggung.getBoundingClientRect(), f = (e.clientX - r.left) / r.width, d = f < 0.3 ? -1 : f > 0.7 ? 1 : 0; if (d) { clearTimeout(tKetuk); tKetuk = setTimeout(() => { if (ketuk === kini) maju(kanan ? -d : d); }, 300); }
  });
  win.el.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && b.teks) { e.preventDefault(); return guard(cari)(); } if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,.dlg,.aip')) return; const g = T.mode === 'gulir', k = e.key; let ok = true;
    if (k === 'ArrowRight') maju(kanan && !g ? -1 : 1); else if (k === 'ArrowLeft') maju(kanan && !g ? 1 : -1); else if (!g && (k === 'PageDown' || (k === ' ' && !e.target.closest('button')))) maju(1); else if (!g && k === 'PageUp') maju(-1); else if (k === 'Home') pergi(0); else if (k === 'End') pergi(b.n - 1); else if (k === '+' || k === '=') besar(zoom * 1.25); else if (k === '-') besar(zoom / 1.25); else if (k === '0') besar(1); else ok = false; if (ok) e.preventDefault();
  });

  /* ---------- daftar isi, penanda, dan gambar kecil ---------- */
  const mataKecil = new IntersectionObserver((l) => { for (const e of l) { const x = e.target; x.dekat = e.isIntersecting; if (x.dekat && !x.jadi) kecil(x); } }, { root: sisi, rootMargin: '200px' });
  async function kecil(x) {
    x.jadi = true; try { await new Promise((r) => setTimeout(r, 120)); const g = x.dekat && !sisi.hidden && await minta(x.i, () => (x.isConnected && x.dekat && !sisi.hidden ? 1 : 0)); if (!g) { x.jadi = false; return; } const bm = await createImageBitmap(g, { resizeWidth: 150, resizeQuality: 'medium' }), c = h('canvas', { width: bm.width, height: bm.height }); c.getContext('2d').drawImage(bm, 0, 0); bm.close(); x.querySelector('.hlg').replaceChildren(c); } catch { /* gambar rusak: nomornya saja */ }
  }
  function daftar() {
    mataKecil.disconnect(); const ke = (i) => () => { pergi(i); if (isPhone()) sisi.hidden = true; };
    const th = [...Array(b.n).keys()].map((i) => { const x = h('div.hlth', { 'data-i': i }, h('button', { type: 'button', 'aria-label': `Halaman ${i + 1}`, onclick: ke(i) }, h('span.hlg', { style: `aspect-ratio:1/${Math.min(2, rasio(i))}` }), h('small', null, i + 1)), komik && btn('ellipsis-vertical', `Menu halaman ${i + 1}`, (e) => menu(menuHal(i), e.currentTarget))); x.i = i; return x; });
    sisi.replaceChildren(...[b.isi.length > 0 && h('b.ebh', null, 'Daftar isi'), ...b.isi.map((t) => h('div.ebr', null, h('button.ebt', { type: 'button', title: t.judul, style: `padding-left:${12 + Math.min(4, t.lv) * 14}px`, onclick: ke(t.n) }, t.judul))),
      tanda.length > 0 && h('b.ebh', null, 'Penanda'), ...tanda.map((m) => h('div.ebr', null, h('button.ebt2', { type: 'button', onclick: ke(m.i) }, icon('star', 14), `Halaman ${m.i + 1}`), btn('x', 'Hapus penanda', () => { tanda.splice(tanda.indexOf(m), 1); ingat(); daftar(); }))),
      h('b.ebh', null, 'Halaman'), komik && h('button.b', { type: 'button', onclick: guard(() => sisip(b.n)) }, icon('image-plus', 16), 'Tambah halaman'), h('div.hlths', null, th)].flat().filter(Boolean));
    th.forEach((x) => mataKecil.observe(x)); lukis(); sisi.querySelector('.hlth.on')?.scrollIntoView({ block: 'center' });
  }
  function tandai() { if (tanda.some((m) => m.i === at)) return toast('Halaman ini sudah ditandai.'); tanda.push({ i: at }); tanda.sort((x, y) => x.i - y.i); ingat(); if (!sisi.hidden) daftar(); toast('Penanda dipasang. Lihat di daftar halaman.'); }

  /* ---------- mengatur halaman komik ---------- */
  /** Hanya CBZ yang bisa ditulis. Format lain dibuatkan CBZ dulu. */
  async function boleh() {
    if (bisa) return true;
    if (!await confirmBox('Atur sebagai CBZ?', `Halaman hanya bisa diatur dalam format CBZ. Salinan CBZ dari "${node.name}" akan dibuat dan dibuka. File aslinya tetap seperti semula.`, 'Buat dan atur')) return false;
    const x = await taruh(node, splitExt(node.name)[0] + '.cbz', await cbz(b)); toast(`"${x.name}" dibuat${x.letak}`); await win.close(); await open(x, true); return false;
  }
  const berubah = (ke) => { ubahan = true; b.isi = []; s.touch(); simpanB.hidden = false; susun(ke); daftar(); };
  const stat = s.status.bind(s); s.status = (t, ...a) => { stat(t, ...a); if (t === 'Tersimpan') simpanB.hidden = true; };
  const geserTanda = (f) => { for (const m of [...tanda]) { const k = f(m.i); if (k == null) tanda.splice(tanda.indexOf(m), 1); else m.i = k; } ingat();
    for (const c of C.item) { const k = f(c.pos.i) ?? Math.max(0, c.pos.i - 1); if (k !== c.pos.i) { c.pos.r?.forEach((r) => { r[0] = f(r[0]) ?? k; }); c.pos.i = k; c.label = labelHal(k); c.diubah = Date.now(); C.simpan(c).catch(console.error); } } C.segar(); };
  async function pindah(i, ke) { if (!await boleh()) return; ke = Math.max(0, Math.min(b.n - 1, ke)); if (ke === i) return; const [x] = b.hal.splice(i, 1); b.hal.splice(ke, 0, x); geserTanda((k) => (k === i ? ke : k > i && k <= ke ? k - 1 : k < i && k >= ke ? k + 1 : k)); berubah(ke); }
  async function sisip(ke) { if (!await boleh()) return; const l = (await pickFiles('image/jpeg,image/png,image/webp,image/gif', true)).filter((f) => /\.(jpe?g|png|webp|gif)$/i.test(f.name)); if (!l.length) return; b.hal.splice(ke, 0, ...l.map((f) => ({ name: f.name, data: async () => f }))); geserTanda((k) => (k >= ke ? k + l.length : k)); berubah(ke); }
  const menuHal = (i) => [
    { label: 'Naikkan', icon: 'arrow-up', off: !i, run: () => pindah(i, i - 1) }, { label: 'Turunkan', icon: 'chevron-down', off: i >= b.n - 1, run: () => pindah(i, i + 1) },
    { label: 'Pindahkan ke nomor…', icon: 'hash', off: b.n < 2, run: async () => { const v = parseInt(await promptBox('Pindahkan ke halaman nomor', String(i + 1), 'Pindahkan'), 10); if (v) await pindah(i, v - 1); } }, { label: 'Sisipkan gambar setelah ini', icon: 'image-plus', run: () => sisip(i + 1) }, '-',
    { label: 'Simpan sebagai gambar', icon: 'image-down', run: () => simpanGambar(b, node, i) }, { label: 'Hapus halaman', icon: 'trash-2', danger: true, off: b.n < 2, run: async () => { if (!await boleh()) return; if (!await confirmBox('Hapus halaman?', `Halaman ${i + 1} dihapus dari komik ini. Isi sebelumnya bisa dikembalikan lewat Riwayat versi.`, 'Hapus', true)) return; b.hal.splice(i, 1); geserTanda((k) => (k === i ? null : k > i ? k - 1 : k)); berubah(Math.min(at, b.n - 1)); } }];

  /* ---------- alat ---------- */
  function tampilan() {
    const box = h('div'), seg = (k, l) => h('div.seg', null, l.map(([v, t]) => h('button', { type: 'button', class: T[k] === v ? 'on' : '', onclick: () => { T[k] = v; simpan(jenis, T); zoom = 1; susun(); gambar(); } }, t)));
    const gambar = () => box.replaceChildren(...[h('h3', null, 'Cara membaca'), seg('mode', [['gulir', 'Gulir ke bawah'], ['satu', 'Per halaman'], ['dua', 'Dua halaman']]), h('h3', null, 'Ukuran'), seg('pas', [['lebar', 'Selebar layar'], ['layar', 'Satu layar penuh']]), T.mode !== 'gulir' && h('h3', null, 'Arah'), T.mode !== 'gulir' && h('div.seg', null, [[false, 'Kiri ke kanan'], [true, 'Kanan ke kiri (manga)']].map(([v, t]) => h('button', { type: 'button', class: kanan === v ? 'on' : '', onclick: () => { kanan = v; ingat(); susun(); gambar(); } }, t))),
      h('p.mut', null, `${isTouch() ? 'Cubit atau ketuk dua kali' : 'Klik dua kali, atau Ctrl dan roda tetikus,'} untuk memperbesar.${T.mode === 'gulir' ? '' : isTouch() ? ' Usap atau ketuk tepi layar untuk ganti halaman.' : ' Klik tepi halaman atau tekan panah untuk ganti halaman.'}`)].filter(Boolean));
    gambar(); return dialog({ title: 'Tampilan halaman', body: box, buttons: [{ label: 'Selesai', primary: true }] });
  }
  async function cari() {
    const i = h('input.f', { type: 'search', placeholder: 'Kata yang dicari', autofocus: true, 'aria-label': 'Kata yang dicari' }), out = h('div.ebfind'); let form, my = 0;
    const run = debounce(guard(async () => {
      const q = i.value.trim().toLowerCase(), k = ++my; if (q.length < 2) return out.replaceChildren(); const res = []; let ada = false; out.replaceChildren(h('p.mut', null, 'Mencari…'));
      for (let n = 0; n < b.n && res.length < 200; n++) { const t = (await b.teks(n)).teks.replace(/\s+/g, ' '); if (k !== my || !out.isConnected) return; ada ||= !!t.trim(); const lo = t.toLowerCase(); let p = -1; while ((p = lo.indexOf(q, p + 1)) >= 0 && res.length < 200) res.push([n, t.slice(Math.max(0, p - 45), p), t.slice(p, p + q.length), t.slice(p + q.length, p + q.length + 60)]); }
      out.replaceChildren(h('p.mut', null, res.length ? `${res.length}${res.length === 200 ? '+' : ''} hasil` : ada ? 'Tidak ditemukan' : 'DjVu ini hanya berisi gambar, jadi teksnya tidak bisa dicari. Ubah menjadi PDF, lalu jalankan Pindai & OCR di Editor PDF.'), ...res.map(([n, a, m, z]) => h('button', { type: 'button', onclick: () => { form.closest('form').done(); sorot = q.split(' ')[0]; pergi(n); for (const x of tampil) if (x.url) lapisan(x).catch(() => {}); } }, h('small', null, `Halaman ${n + 1}`), h('span', null, '…' + a, h('mark', null, m), z + '…'))));
    }), 250);
    i.oninput = run; form = h('div', null, i, out); await dialog({ title: 'Cari di buku', body: form }); my++;
  }
  s.more = () => [
    { label: 'Unduh catatan', icon: 'notebook-pen', off: !C.item.length, run: C.unduh },
    komik && { label: 'Atur halaman', icon: 'layout-grid', run: () => { sisi.hidden = false; daftar(); } },
    { label: 'Ubah menjadi', icon: 'file-output', sub: pilihan(node).map(([k, l]) => ({ label: l, icon: 'file-output', run: () => ubah(b, node, k) })) },
    { label: 'Simpan halaman ini sebagai gambar', icon: 'image-down', run: () => simpanGambar(b, node, at) },
    b.teks && { label: 'Salin teks halaman ini', icon: 'copy', run: async () => { const t = (await b.teks(at)).teks.trim(); if (!t) throw new Error('Halaman ini tidak punya teks. Ubah menjadi PDF, lalu jalankan Pindai & OCR di Editor PDF.'); await copyText(t); toast('Teks halaman disalin'); } },
    { label: `Unduh file (${splitExt(node.name)[1].toUpperCase()})`, icon: 'download', run: async () => { if (s.dirty !== s.saved) await s.save(); download((await read(node.id)).blob, s.node.name); } }];
  if (b.teks) attach(win, { rules: 'Jawab berdasarkan isi buku.', hint: 'Tanyakan isi halaman ini…', source: async () => { const q = getSelection().toString().trim(); if (q && panggung.contains(getSelection().anchorNode)) return { title: 'Teks yang dipilih pengguna', text: q, note: 'Membaca pilihan' }; const l = pasangan(at), t = (await Promise.all(l.map((i) => b.teks(i)))).map((x) => x.teks).join('\n'); return { title: `Buku "${splitExt(node.name)[0]}", halaman ${l[0] + 1}`, text: t, note: t.trim() ? `Membaca halaman ${l[0] + 1}` : 'Halaman ini tidak punya teks' }; }, actions: [['Ringkas halaman ini', 'Ringkas halaman ini menjadi poin-poin penting.'], ['Jelaskan', 'Jelaskan isi halaman ini dengan bahasa sederhana.'], ['Terjemahkan', 'Terjemahkan teks ini ke bahasa Indonesia. Bila sudah berbahasa Indonesia, terjemahkan ke bahasa Inggris.']], apply: () => [] });
  s.destroy = () => { mati = true; C.buang(); document.removeEventListener('selectionchange', tawar); removeEventListener('mouseup', tekanUp); mata.disconnect(); mataKecil.disconnect(); lihat.disconnect(); clearTimeout(tKetuk); clearTimeout(tSorot); for (const t of antre.splice(0)) t.ok(null); for (const x of tampil) if (x.url) URL.revokeObjectURL(x.url); b.tutup(); };
  C = await buat(node, { judul: () => b.judul || splitExt(node.name)[0], kini: () => ({ label: labelHal(at), pos: { i: at, u: 0 } }), ke: (c) => { pergi(Math.min(b.n - 1, c.pos.i)); if (c.pos.r && T.mode === 'gulir') { const x = tampil[at]; panggung.scrollTop = x.offsetTop + c.pos.r[0][2] * x.offsetHeight - panggung.clientHeight / 3; } }, lukis: () => tampil.forEach(sorotHal), tempat: view });
  tengah.append(C.panel); simpanB.previousSibling.before(C.tombol); if (!b.teks) C.ajakan('Klik "Catat halaman ini" untuk menulis catatan di halaman yang sedang dibuka.');
  spin.remove(); susun(); panggung.focus({ preventScroll: true }); if (atur) { sisi.hidden = false; daftar(); }
}
