// Mengubah file format lama (.mdoc, .msheet, .mslide, .mboard) ke format yang dipakai editor Office.
import { read, createFile, rid } from './core.js';

const TO = { doc: '.docx', sheet: '.xlsx', slide: '.pptx', board: '.papan' };
/** Isi format lama menjadi { ext, blob } format baru. */
export async function toOffice(kind, data, name) {
  const v = () => (typeof data === 'string' ? JSON.parse(data || '{}') : data);
  const blob = kind === 'doc' ? await (await import('./doc.js')).exportDocx(data, name, true)
    : kind === 'sheet' ? await (await import('./xlsx.js')).exportXlsx(v(), name, true)
      : kind === 'slide' ? await (await import('./slide.js')).exportPptx(v(), name, true)
        : new Blob([JSON.stringify(papan(v(), name))], { type: 'application/json' });
  return { ext: TO[kind], blob };
}
/** Salinan node lama dalam format baru, di folder yang sama. File lama tidak diubah. */
export async function convertNode(n, kind) {
  const name = n.name.replace(/\.[^.]+$/, ''), { ext, blob } = await toOffice(kind, await (await read(n.id)).blob.text(), name);
  return createFile(n.parent, name + ext, blob);
}

/* ---------- papan tulis ---------- */
const SH = { bulat: 'bpmn-task', segitiga: 'triangle', wajik: 'diamond', segienam: 'hexagon', bintang: 'star' };
const hex = (c, d) => { const m = /^#([\da-f]{6})/i.exec(c || ''); return m ? '#' + m[1].toLowerCase() : d; };
export function papan(b, title) {
  const at = new Map((b.items || []).map((e) => [e.id, e])), num = (v, d = 0) => (Number.isFinite(+v) ? +v : d), items = [];
  const mid = (e) => [e.x + e.w / 2, e.y + e.h / 2];
  for (const e of b.items || []) {
    const box = { id: e.id || rid(), x: num(e.x), y: num(e.y), w: Math.max(1, num(e.w, 100)), h: Math.max(1, num(e.h, 60)) }, font = { ...(e.fs ? { fontSize: Math.min(100, Math.max(8, Math.round(e.fs))) } : {}) };
    if (e.t === 'note') items.push({ ...box, type: 'note', text: String(e.text || ''), color: hex(e.bg, '#f7e08a'), ...font });
    else if (e.t === 'text') items.push({ ...box, type: 'text', text: String(e.text || ''), color: hex(e.color, '#1b1b1b'), ...font });
    else if (e.t === 'shape') { const s = SH[e.sh]; items.push({ ...box, type: e.sh === 'oval' ? 'ellipse' : 'rect', ...(s ? { shape: s } : {}), text: String(e.text || ''), color: hex(e.bg, '#ffffff'), textColor: hex(e.color, '#1b1b1b'), ...font }); }
    else if (e.t === 'image') { if (/^data:image\/(png|jpeg|webp);base64,/.test(e.src || '')) items.push({ ...box, type: 'image', src: e.src, text: '' }); }
    else if (e.t === 'line') { const A = at.get(e.a), B = at.get(e.b), p = e.p || [0, 0, 0, 0], [x, y] = A ? mid(A) : p, [x2, y2] = B ? mid(B) : [p[2], p[3]]; items.push({ id: box.id, type: 'arrow', x, y, w: x2 - x, h: y2 - y, text: '', color: hex(e.lc, '#14432f'), ...(A ? { startId: A.id } : {}), ...(B ? { endId: B.id } : {}), ...(e.arrow ? {} : { endCap: 'none' }) }); }
    else if (e.t === 'ink' && e.p?.length >= 4) { const pts = []; for (let i = 0; i < e.p.length; i += 2) pts.push([e.p[i], e.p[i + 1]]); const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x = Math.min(...xs), y = Math.min(...ys); items.push({ id: box.id, type: 'pen', x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, text: '', color: hex(e.lc, '#1b1b1b'), points: pts.map((q) => [q[0] - x, q[1] - y]) }); }
  }
  return { version: 1, id: rid(), title, updated: Date.now(), favorite: false, items };
}
