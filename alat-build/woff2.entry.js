// WOFF2 menjadi TTF/OTF, tanpa WebAssembly dan tanpa eval supaya kebijakan keamanan halaman tetap ketat.
import { decompress as BrotliDecompressBuffer } from 'brotli/decompress';

const TAGS = 'cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'.match(/.{4} ?/g).map((t) => t.slice(0, 4));

class Rd {
  constructor(u8) { this.b = u8; this.v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); this.p = 0; }
  u8() { return this.b[this.p++]; }
  u16() { const x = this.v.getUint16(this.p); this.p += 2; return x; }
  i16() { const x = this.v.getInt16(this.p); this.p += 2; return x; }
  u32() { const x = this.v.getUint32(this.p); this.p += 4; return x; }
  take(n) { const x = this.b.subarray(this.p, this.p + n); this.p += n; return x; }
  base128() { let a = 0; for (let i = 0; i < 5; i++) { const c = this.u8(); a = a * 128 + (c & 127); if (!(c & 128)) return a; } throw new Error('WOFF2 rusak'); }
  u255() { const c = this.u8(); if (c === 253) return this.u16(); if (c === 255) return this.u8() + 253; if (c === 254) return this.u8() + 506; return c; }
}
class Wr {
  constructor(n = 1024) { this.b = new Uint8Array(n); this.p = 0; }
  room(n) { if (this.p + n > this.b.length) { const x = new Uint8Array(Math.max(this.b.length * 2, this.p + n)); x.set(this.b); this.b = x; } }
  u8(x) { this.room(1); this.b[this.p++] = x; }
  u16(x) { this.u8(x >> 8 & 255); this.u8(x & 255); }
  put(a) { this.room(a.length); this.b.set(a, this.p); this.p += a.length; }
  done() { return this.b.slice(0, this.p); }
}

/** Susun ulang tabel glyf dan loca dari bentuk padatnya. */
function glyphs(data) {
  const r = new Rd(data); r.u16(); const opt = r.u16(), n = r.u16(), fmt = r.u16(), len = Array.from({ length: 7 }, () => r.u32());
  const [nC, nP, fl, gl, co, bb, ins] = len.map((l) => new Rd(r.take(l))), over = opt & 1 ? r.take(n + 7 >> 3) : null;
  const bits = bb.take((n + 31 >> 5) * 4), has = (i) => bits[i >> 3] & 128 >> (i & 7), out = new Wr(data.length * 2), loca = [0], xMin = [];
  for (let g = 0; g < n; g++) {
    const c = nC.i16();
    if (c === 0) { if (has(g)) throw new Error('WOFF2 rusak'); xMin.push(0); }
    else if (c === -1) {
      const at = co.p; let f, instr = false;
      do { f = co.u16(); co.p += 2 + (f & 1 ? 4 : 2) + (f & 8 ? 2 : f & 64 ? 4 : f & 128 ? 8 : 0); if (f & 256) instr = true; } while (f & 32);
      const body = co.b.subarray(at, co.p); out.u16(0xffff); const box = bb.take(8); xMin.push(box[0] << 24 >> 16 | box[1]); out.put(box); out.put(body);
      if (instr) { const k = gl.u255(); out.u16(k); out.put(ins.take(k)); }
    } else {
      const ends = []; let tot = 0; for (let i = 0; i < c; i++) { tot += nP.u255(); ends.push(tot - 1); }
      const pts = []; let x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let i = 0; i < tot; i++) {
        let f = fl.u8(); const on = !(f >> 7); f &= 127; const s = (q, v) => (q & 1 ? v : -v); let dx, dy;
        if (f < 10) { dx = 0; dy = s(f, ((f & 14) << 7) + gl.u8()); }
        else if (f < 20) { dx = s(f, ((f - 10 & 14) << 7) + gl.u8()); dy = 0; }
        else if (f < 84) { const b0 = f - 20, b1 = gl.u8(); dx = s(f, 1 + (b0 & 48) + (b1 >> 4)); dy = s(f >> 1, 1 + ((b0 & 12) << 2) + (b1 & 15)); }
        else if (f < 120) { const b0 = f - 84; dx = s(f, 1 + (Math.floor(b0 / 12) << 8) + gl.u8()); dy = s(f >> 1, 1 + ((b0 % 12 >> 2) << 8) + gl.u8()); }
        else if (f < 124) { const a = gl.u8(), b = gl.u8(), d = gl.u8(); dx = s(f, (a << 4) + (b >> 4)); dy = s(f >> 1, ((b & 15) << 8) + d); }
        else { dx = s(f, gl.u16()); dy = s(f >> 1, gl.u16()); }
        x += dx; y += dy; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); pts.push([dx, dy, on]);
      }
      const k = gl.u255(); out.u16(c); if (has(g)) { const box = bb.take(8); xMin.push(box[0] << 24 >> 16 | box[1]); out.put(box); } else { for (const v of [x0, y0, x1, y1]) out.u16(v); xMin.push(x0); }
      ends.forEach((e) => out.u16(e)); out.u16(k); out.put(ins.take(k));
      pts.forEach(([dx, dy, on], i) => out.u8((on ? 1 : 0) | (dx === 0 ? 16 : Math.abs(dx) < 256 ? 2 | (dx > 0 ? 16 : 0) : 0) | (dy === 0 ? 32 : Math.abs(dy) < 256 ? 4 | (dy > 0 ? 32 : 0) : 0) | (!i && over && over[g >> 3] & 128 >> (g & 7) ? 64 : 0)));
      for (const a of [0, 1]) for (const p of pts) { const d = p[a]; if (d) Math.abs(d) < 256 ? out.u8(Math.abs(d)) : out.u16(d); }
    }
    while (out.p & 3) out.u8(0); loca.push(out.p);
  }
  const l = new Wr(loca.length * 4); for (const o of loca) if (fmt) { l.u16(o >>> 16); l.u16(o & 65535); } else l.u16(o >> 1);
  return { glyf: out.done(), loca: l.done(), xMin };
}
/** Lebar huruf yang sisi kirinya dihilangkan karena sama dengan xMin. */
function widths(data, n, k, xMin) {
  const r = new Rd(data), f = r.u8(), adv = Array.from({ length: k }, () => r.u16()), out = new Wr(k * 4 + (n - k) * 2);
  const a = Array.from({ length: k }, (_, i) => (f & 1 ? xMin[i] : r.i16())), b = Array.from({ length: n - k }, (_, i) => (f & 2 ? xMin[k + i] : r.i16()));
  adv.forEach((w, i) => { out.u16(w); out.u16(a[i]); }); b.forEach((x) => out.u16(x)); return out.done();
}
const sum = (u) => { let s = 0; for (let i = 0; i < u.length; i += 4) s = s + ((u[i] << 24 | u[i + 1] << 16 | u[i + 2] << 8 | u[i + 3]) >>> 0) >>> 0; return s; };

export function decompress(u8) {
  const r = new Rd(u8); if (r.u32() !== 0x774f4632) throw new Error('Bukan WOFF2');
  const flavor = r.u32(); if (flavor === 0x74746366) throw new Error('Kumpulan font tidak didukung');
  r.p = 12; const n = r.u16(); r.p = 20; const size = r.u32(); r.p = 48;
  const tabs = Array.from({ length: n }, () => {
    const f = r.u8(), tag = (f & 63) === 63 ? String.fromCharCode(...r.take(4)) : TAGS[f & 63], ver = f >> 6, len = r.base128();
    const moved = tag === 'glyf' || tag === 'loca' ? ver !== 3 : ver !== 0; return { tag, moved, len: moved ? r.base128() : len };
  });
  const all = BrotliDecompressBuffer(r.take(size)), t = {}; let at = 0;
  for (const x of tabs) { t[x.tag] = all.subarray(at, at + x.len); at += x.len; }
  const moved = (k) => tabs.some((x) => x.tag === k && x.moved); let g;
  if (moved('glyf')) { g = glyphs(t.glyf); t.glyf = g.glyf; t.loca = g.loca; }
  if (moved('hmtx')) { if (!g) throw new Error('WOFF2 rusak'); t.hmtx = widths(t.hmtx, t.maxp[4] << 8 | t.maxp[5], t.hhea[34] << 8 | t.hhea[35], g.xMin); }
  delete t.DSIG; t.head = t.head.slice(); t.head.fill(0, 8, 12);
  const keys = Object.keys(t).sort((a, b) => (a < b ? -1 : 1)), m = keys.length, e = Math.floor(Math.log2(m)); at = 12 + m * 16;
  const out = new Uint8Array(at + keys.reduce((a, k) => a + (t[k].length + 3 & ~3), 0)), o = new DataView(out.buffer);
  o.setUint32(0, flavor); o.setUint16(4, m); o.setUint16(6, 16 << e); o.setUint16(8, e); o.setUint16(10, m * 16 - (16 << e)); let head;
  keys.forEach((k, i) => { const p = 12 + i * 16, l = t[k].length; for (let j = 0; j < 4; j++) out[p + j] = k.charCodeAt(j); out.set(t[k], at); o.setUint32(p + 4, sum(out.subarray(at, at + (l + 3 & ~3)))); o.setUint32(p + 8, at); o.setUint32(p + 12, l); if (k === 'head') head = at; at += l + 3 & ~3; });
  o.setUint32(head + 8, 0xb1b0afba - sum(out) >>> 0); return out;
}
