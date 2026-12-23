// Catatan bacaan di Editor PDF. Editornya ada di bingkai sendiri dan tidak diubah: sorotan dan bilah ditaruh di atasnya.
import { h, icon, btn, debounce, isPhone, isTouch, toast } from './core.js';
import { buat, warna } from './catatan.js';

const GAYA = `.eko-ct{position:absolute;inset:0;pointer-events:none;z-index:3}.eko-ct i{position:absolute;opacity:.38;mix-blend-mode:multiply;border-radius:2px}.eko-ct button{position:absolute;top:8px;width:28px;height:28px;border:0;border-radius:8px;color:#111;display:grid;place-items:center;pointer-events:auto;cursor:pointer;box-shadow:0 1px 5px #0006}
html.eko-kutip .page-slot,html.eko-kutip .page-slot .textLayer,html.eko-kutip .page-slot .textLayer *{-webkit-user-select:text!important;user-select:text!important}html.eko-kutip .page-slot *{pointer-events:none!important}html.eko-kutip .page-slot .textLayer :is(span,br){pointer-events:auto!important;cursor:text!important}html.eko-kutip .page-slot .textLayer{z-index:5!important}html.eko-kutip .page-slot br::selection{background:transparent!important}html.eko-kutip .page-slot ::selection{background:#c8921a66!important}`;

export async function pasang(win, node, frame) {
  const doc = () => frame.contentDocument, slot = (i) => doc()?.querySelector(`.page-slot[data-page="${i}"]`), label = (i) => `Halaman ${i + 1}`; let kutip = false;
  /** Halaman yang paling banyak terlihat. */
  const kini = () => { const H = frame.contentWindow.innerHeight; let i = 0, m = 0; for (const s of doc().querySelectorAll('.page-slot')) { const r = s.getBoundingClientRect(), t = Math.min(r.bottom, H) - Math.max(r.top, 0); if (t > m) { m = t; i = +s.dataset.page; } } return i; };
  function lukis() {
    const d = doc(); if (!d) return; d.querySelectorAll('.eko-ct').forEach((x) => x.remove());
    for (const s of d.querySelectorAll('.page-slot')) {
      const i = +s.dataset.page, p = s.querySelector('.paper'), l = C.item.filter((x) => x.pos.i === i || x.pos.r?.some((r) => r[0] === i)); if (!p || !l.length) continue; let k = 0;
      p.append(h('div.eko-ct', null, l.map((x) => (x.pos.r ? x.pos.r.filter((r) => r[0] === i).map((r) => h('i', { style: `background:${warna(x)[2]};left:${r[1] * 100}%;top:${r[2] * 100}%;width:${r[3] * 100}%;height:${r[4] * 100}%` })) : h('button', { type: 'button', title: x.isi, 'aria-label': 'Buka catatan', style: `background:${warna(x)[2]};right:${8 + 34 * k++}px`, onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); C.tulis(x); } }, icon('notebook-pen', 16))))));
    }
  }
  const C = await buat(node, {
    judul: () => win.titleEl.textContent.replace(/^●\s*/, '').trim() || node.name, kini: () => { const i = kini(); return { label: label(i), pos: { i, u: 0 } }; }, lukis, tempat: win.body,
    ke: (x) => { const s = slot(x.pos.i); if (!s) return toast('Halaman catatan ini sudah tidak ada.'); s.scrollIntoView({ block: 'start' }); const t = x.pos.r?.[0][2]; if (t > 0.3) { let w = s.parentElement; while (w && w.scrollHeight <= w.clientHeight + 4) w = w.parentElement; w?.scrollBy(0, t * s.getBoundingClientRect().height - w.clientHeight / 3); } },
  });
  C.ajakan(isTouch() ? 'Ketuk Kutip teks, lalu tekan lama pada teks PDF.' : 'Klik Kutip teks, lalu seret di teks PDF.');
  const pesan = h('div.ctmode', { hidden: true }, icon('highlighter', 17), h('span', null, isTouch() ? 'Tekan lama pada teks untuk mengutip' : 'Seret di teks untuk mengutip'), h('button.b', { type: 'button', onclick: () => mode(false) }, 'Selesai'));
  function mode(on) { kutip = on; pesan.hidden = !on; doc()?.documentElement.classList.toggle('eko-kutip', on); if (!on) { C.tutup(); doc()?.getSelection().removeAllRanges(); } else if (isPhone()) C.buka(false); }
  C.alat(h('button.b.ctt', { type: 'button', onclick: () => mode(!kutip) }, icon('highlighter', 16), 'Kutip teks'));

  function sambung() {
    const d = doc(), w = frame.contentWindow; if (d?.readyState !== 'complete' || d.URL === 'about:blank' || d.ekoCt) return; d.ekoCt = true;
    d.head.append(Object.assign(d.createElement('style'), { textContent: GAYA })); mode(false);
    // selama mengutip, editor tidak menerima tekanan di halaman, supaya teksnya terpilih dan bukan tergeser
    for (const n of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'touchstart', 'touchmove', 'touchend']) w.addEventListener(n, (e) => { if (kutip && e.target.closest?.('.workspace')) e.stopImmediatePropagation(); if (n === 'mousedown') tekan = true; if (n === 'mouseup') { tekan = false; tawar(); } }, { capture: true, passive: true });
    let tekan = false;
    const tawar = debounce(() => {
      if (!kutip || tekan || d !== doc()) return; const q = d.getSelection(); if (q.isCollapsed || !q.rangeCount) return C.tutup(); const g = q.getRangeAt(0), teks = q.toString().replace(/(\p{L})-\s+(?=\p{Ll})/gu, '$1').replace(/\s+/g, ' ').trim(); if (!teks) return C.tutup();
      const r = [], K = []; for (const s of d.querySelectorAll('.page-slot')) { const T = s.querySelector('.textLayer'), P = s.querySelector('.paper')?.getBoundingClientRect(); if (!T || !P || !g.intersectsNode(T)) continue;
        for (const x of T.querySelectorAll('span')) { if (x.classList.contains('markedContent') || !g.intersectsNode(x) || !x.firstChild) continue; const a = d.createRange(); a.selectNodeContents(x); if (g.compareBoundaryPoints(Range.START_TO_START, a) > 0) a.setStart(g.startContainer, g.startOffset); if (g.compareBoundaryPoints(Range.END_TO_END, a) < 0) a.setEnd(g.endContainer, g.endOffset); const k = a.getBoundingClientRect(); if (k.width < 1 || !a.toString().trim()) continue; K.push(k); r.push([+s.dataset.page, (k.left - P.left) / P.width, (k.top - P.top) / P.height, k.width / P.width, k.height / P.height].map((v, i) => (i ? +v.toFixed(5) : v))); } }
      if (!r.length) return C.tutup(); const f = frame.getBoundingClientRect(), b = win.body.getBoundingClientRect(), dx = f.left - b.left, dy = f.top - b.top, S = K.filter((k) => k.bottom > 0 && k.top < w.innerHeight), L = S.length ? S : K;
      C.tawarkan({ kutip: teks, label: label(r[0][0]), pos: { i: r[0][0], u: +(r[0][2] * 1000 + r[0][1]).toFixed(3), r: r.slice(0, 400) } }, { left: Math.min(...L.map((k) => k.left)) + dx, right: Math.max(...L.map((k) => k.right)) + dx, top: Math.min(...L.map((k) => k.top)) + dy, bottom: Math.max(...L.map((k) => k.bottom)) + dy }, () => d.getSelection().removeAllRanges());
    }, 200);
    d.addEventListener('selectionchange', tawar);
    // halaman digambar ulang oleh editor saat digulir atau diperbesar
    const ulang = debounce(() => { if (d !== doc()) return; if (C.item.some((x) => { const p = slot(x.pos.i)?.querySelector('.paper'); return p && !p.querySelector('.eko-ct'); })) lukis(); }, 150); new w.MutationObserver(ulang).observe(d.body, { childList: true, subtree: true }); lukis();
  }
  frame.addEventListener('load', sambung); sambung(); win.extra.prepend(C.tombol); win.body.append(C.panel, pesan); win.el.classList.add('ctpdf');
  const lama = win.onclose; win.onclose = async () => { const v = await lama(); if (v !== false) C.buang(); return v; };
  return C;
}
