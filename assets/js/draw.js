// Kanvas coretan dan tanda tangan. Hasilnya gambar PNG transparan yang sudah dipotong pas.
import { h, btn, dialog } from './core.js';

/** Hasil: {src, w, h} atau undefined bila dibatalkan. */
export async function drawDialog(title = 'Coretan', { ink = '#14432f' } = {}) {
  const W = 1200, H = 600, cv = h('canvas.drawpad', { width: W, height: H, 'aria-label': 'Bidang gambar' }), cx = cv.getContext('2d');
  let lines = [], color = ink, size = 5;
  const paint = () => {
    cx.clearRect(0, 0, W, H); cx.lineCap = cx.lineJoin = 'round';
    for (const l of lines) { cx.strokeStyle = cx.fillStyle = l.c; cx.lineWidth = l.s; const p = l.p; cx.beginPath(); if (p.length < 2) { cx.arc(p[0][0], p[0][1], l.s / 2, 0, 7); cx.fill(); continue; } cx.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) cx.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); cx.lineTo(...p.at(-1)); cx.stroke(); }
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  cv.onpointerdown = (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); const l = { c: color, s: size, p: [at(e)] }; lines.push(l); paint(); cv.onpointermove = (m) => { for (const x of m.getCoalescedEvents?.() || [m]) l.p.push(at(x)); paint(); }; cv.onpointerup = cv.onpointercancel = () => { cv.onpointermove = null; }; };
  const sw = ['#14432f', '#1b1b1b', '#1d4ed8', '#b3261e', '#c8921a'].map((c) => h('button.dot', { type: 'button', style: `background:${c}`, 'aria-label': 'Warna ' + c, onclick: (e) => { color = c; sw.forEach((x) => x.classList.toggle('on', x === e.currentTarget)); } })); sw[Math.max(0, ['#14432f', '#1b1b1b'].indexOf(ink))].classList.add('on');
  const sz = h('input', { type: 'range', min: 2, max: 24, value: size, 'aria-label': 'Tebal garis', oninput: () => { size = +sz.value; } });
  const ok = await dialog({ title, wide: true, body: h('div', null, h('div.srow.wrap', null, sw, sz, h('span.sp'), btn('undo-2', 'Urungkan', () => { lines.pop(); paint(); }), btn('trash-2', 'Bersihkan', () => { lines = []; paint(); })), cv), buttons: [{ label: 'Batal' }, { label: 'Sisipkan', primary: true, run: () => { if (!lines.length) throw new Error('Gambar dulu di bidang putih.'); return true; } }] });
  if (!ok) return undefined;
  const xs = lines.flatMap((l) => l.p.map((p) => [p[0] - l.s, p[0] + l.s])).flat(), ys = lines.flatMap((l) => l.p.map((p) => [p[1] - l.s, p[1] + l.s])).flat(), x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)), w = Math.ceil(Math.min(W, Math.max(...xs)) - x), hh = Math.ceil(Math.min(H, Math.max(...ys)) - y);
  const o = h('canvas', { width: w, height: hh }); o.getContext('2d').drawImage(cv, x, y, w, hh, 0, 0, w, hh);
  return { src: o.toDataURL('image/png'), w, h: hh };
}
const SYM = '© ® ™ § ¶ • … – — “ ” ‘ ’ « » ± × ÷ ≈ ≠ ≤ ≥ ∞ √ ∑ ∫ π Ω µ ° % ‰ ½ ¼ ¾ ¹ ² ³ ⁴ ₁ ₂ ₃ α β γ δ ε θ λ σ φ ω ← ↑ → ↓ ↔ ⇒ ⇔ ✓ ✗ ☐ ☑ ★ ☆ ● ○ ■ □ ▲ ▼ ◆ ♥ ☎ ✉ € £ ¥ ¢ Rp ﷺ ﷻ'.split(' ');
export function symbolDialog(pick) { const g = h('div.syms', null, SYM.map((s) => h('button', { type: 'button', onclick: () => { g.closest('form').done(); pick(s); } }, s))); return dialog({ title: 'Simbol', body: g }); }
/** Dikte suara lewat layanan browser. onText menerima teks jadi. Hasil: fungsi berhenti. */
export const canDictate = () => 'webkitSpeechRecognition' in window && isSecureContext;
export function dictate(onText, onEnd) {
  const r = new window.webkitSpeechRecognition(); r.lang = 'id-ID'; r.continuous = true;
  r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript.trim()); };
  r.onerror = (e) => { r.err = { 'not-allowed': 'Izin mikrofon ditolak.', network: 'Dikte butuh internet.', 'no-speech': 'Tidak ada suara yang terdengar.' }[e.error] || 'Dikte berhenti.'; };
  r.onend = () => onEnd(r.err); r.start(); return () => r.stop();
}
