// Pengolah foto dokumen untuk Pindai: mencari tepi kertas, meluruskan, dan memperjelas. Berjalan sebagai Web Worker, tanpa pustaka luar.

/* ---------- mencari tepi kertas ---------- */
/** Turunan gambar per titik, diambil dari kanal warna yang paling berubah. */
function turunan(px, w, h) {
  const n = w * h, ch = [0, 1, 2].map((c) => { let a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = px[i * 4 + c]; for (let k = 0; k < 2; k++) a = kabur3(a, w, h); return a; });
  const gx = new Float32Array(n), gy = new Float32Array(n), m = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; let b = -1;
    for (const a of ch) {
      const dx = a[i - w + 1] + 2 * a[i + 1] + a[i + w + 1] - a[i - w - 1] - 2 * a[i - 1] - a[i + w - 1], dy = a[i + w - 1] + 2 * a[i + w] + a[i + w + 1] - a[i - w - 1] - 2 * a[i - w] - a[i - w + 1], q = Math.hypot(dx, dy);
      if (q > b) { b = q; gx[i] = dx; gy[i] = dy; }
    }
    m[i] = b;
  }
  const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = (ch[0][i] * 77 + ch[1][i] * 150 + ch[2][i] * 29) / 256;
  return { gx, gy, m, g };
}
function kabur3(a, w, h) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = (a[x ? i - 1 : i] + 2 * a[i] + a[x < w - 1 ? i + 1 : i]) / 4; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = (t[y ? i - w : i] + 2 * t[i] + t[y < h - 1 ? i + w : i]) / 4; }
  return o;
}
const potong = (a, b) => { const d = a.c * b.s - a.s * b.c; return Math.abs(d) < 1e-6 ? null : [(a.r * b.s - b.r * a.s) / d, (a.c * b.r - b.c * a.r) / d]; };
/**
 * Empat sudut kertas (kiri atas, kanan atas, kanan bawah, kiri bawah) sebagai pecahan 0 sampai 1, atau null bila tidak yakin.
 * Garis lurus dicari dengan transformasi Hough, lalu dipilih segi empat yang sisinya paling didukung oleh tepi di foto.
 */
export function cariTepi(px, w, h) {
  const { gx, gy, m, g } = turunan(px, w, h), urut = Float32Array.from(m).sort(), ambang = Math.max(24, urut[Math.floor(urut.length * 0.86)]), batas = Math.max(ambang * 3, 160);
  const R = Math.ceil(Math.hypot(w, h)), T = 180, cos = [], sin = []; for (let t = 0; t < T; t++) { cos[t] = Math.cos(t * Math.PI / T); sin[t] = Math.sin(t * Math.PI / T); }
  const H = new Float32Array(T * (2 * R + 1));
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, q = m[i]; if (q < ambang) continue;
    // hanya puncak tepi
    const ax = Math.abs(gx[i]), ay = Math.abs(gy[i]), a = ax > ay ? 1 : w; if (m[i - a] > q || m[i + a] > q) continue;
    let t0 = Math.round(Math.atan2(gy[i], gx[i]) * T / Math.PI); const v = Math.min(q, batas) / batas;
    for (let d = -3; d <= 3; d++) { const t = ((t0 + d) % T + T) % T; H[t * (2 * R + 1) + Math.round(x * cos[t] + y * sin[t]) + R] += v; }
  }
  const puncak = (datar) => {
    const l = [];
    for (let t = 0; t < T; t++) { const miring = t > 45 && t < 135; if (miring !== datar) continue; for (let r = 1; r < 2 * R; r++) { const k = t * (2 * R + 1) + r, v = H[k] + 0.5 * (H[k - 1] + H[k + 1]); if (v > 0.07 * Math.min(w, h)) l.push([v, t, r - R]); } }
    l.sort((a, b) => b[0] - a[0]); const o = [];
    for (const [v, t, r] of l) { if (o.length >= 16) break; if (o.some((x) => { let d = Math.abs(x.t - t), s = 1; if (d > 90) { d = 180 - d; s = -1; } return d < 5 && Math.abs(x.r - s * r) < 0.018 * R + 2; })) continue; o.push({ v, t, r, c: cos[t], s: sin[t] }); }
    return o;
  };
  // kertas sering terpotong oleh pinggir foto, jadi pinggir foto ikut menjadi calon
  const V = [...puncak(false), { r: 1, c: 1, s: 0, tepi: 1 }, { r: w - 2, c: 1, s: 0, tepi: 1 }], D = [...puncak(true), { r: 1, c: 0, s: 1, tepi: 1 }, { r: h - 2, c: 0, s: 1, tepi: 1 }];
  const sisi = (A, B, tepi, pusat) => {
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy); if (L < 12) return [0, 0];
    let nx = -dy / L, ny = dx / L; if ((pusat[0] - A[0]) * nx + (pusat[1] - A[1]) * ny < 0) { nx = -nx; ny = -ny; }
    let ada = 0, terang = 0, k = 0;
    for (let j = 1; j < 40; j++) {
      const x = A[0] + dx * j / 40, y = A[1] + dy * j / 40; k++;
      let b = 0; for (let d = -2; d <= 2; d++) { const X = Math.round(x + nx * d), Y = Math.round(y + ny * d); if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue; const i = Y * w + X; if (m[i] > b && Math.abs(gx[i] * nx + gy[i] * ny) > 0.8 * m[i]) b = m[i]; }
      ada += Math.min(1, b / (ambang * 1.3));
      const p = (d) => { const X = Math.round(x + nx * d), Y = Math.round(y + ny * d); return X < 0 || Y < 0 || X >= w || Y >= h ? null : g[Y * w + X]; }, a = p(6), c = p(-6); if (a !== null && c !== null) terang += Math.sign(Math.round((a - c) / 6));
    }
    return tepi ? [0.42, 0] : [ada / k, terang / k];
  };
  let juara = null;
  for (let a = 0; a < V.length; a++) for (let b = 0; b < V.length; b++) {
    if (a === b) continue; const l = V[a], r = V[b]; if (l.tepi && r.tepi && l.r > r.r) continue;
    const ym = h / 2, xa = (l.r - l.s * ym) / l.c, xb = (r.r - r.s * ym) / r.c; if (xb - xa < 0.25 * w) continue;
    for (let c = 0; c < D.length; c++) for (let d = 0; d < D.length; d++) {
      if (c === d) continue; const t = D[c], e = D[d], xm = w / 2, ya = (t.r - t.c * xm) / t.s, yb = (e.r - e.c * xm) / e.s; if (yb - ya < 0.25 * h) continue;
      const n = !!l.tepi + !!r.tepi + !!t.tepi + !!e.tepi; if (n > 2) continue;
      const q = [potong(l, t), potong(r, t), potong(r, e), potong(l, e)]; if (q.some((p) => !p || p[0] < -0.03 * w || p[1] < -0.03 * h || p[0] > 1.03 * w || p[1] > 1.03 * h)) continue;
      const luas = Math.abs(q.reduce((s, p, i) => { const z = q[(i + 1) % 4]; return s + p[0] * z[1] - z[0] * p[1]; }, 0)) / 2 / (w * h); if (luas < 0.14) continue;
      const L = q.map((p, i) => { const z = q[(i + 1) % 4]; return Math.hypot(z[0] - p[0], z[1] - p[1]); }); if (Math.min(L[0] / L[2], L[2] / L[0], L[1] / L[3], L[3] / L[1]) < 0.45) continue;
      if (q.some((p, i) => { const u = q[(i + 3) % 4], z = q[(i + 1) % 4], k = ((u[0] - p[0]) * (z[0] - p[0]) + (u[1] - p[1]) * (z[1] - p[1])) / (L[i] * L[(i + 3) % 4]); return Math.abs(k) > 0.6; })) continue;
      const pusat = [q.reduce((s, p) => s + p[0], 0) / 4, q.reduce((s, p) => s + p[1], 0) / 4], S = [sisi(q[0], q[1], t.tepi, pusat), sisi(q[1], q[2], r.tepi, pusat), sisi(q[2], q[3], e.tepi, pusat), sisi(q[3], q[0], l.tepi, pusat)];
      const min = Math.min(...S.map((x) => x[0])), rata = S.reduce((s, x) => s + x[0], 0) / 4, terang = S.reduce((s, x) => s + x[1], 0) / 4, nilai = (0.55 * rata + 0.45 * min + 0.3 * Math.max(0, terang)) * Math.pow(luas, 0.3);
      if (!juara || nilai > juara.nilai) juara = { nilai, min, rata, terang, luas, q, n };
    }
  }
  if (!juara || juara.rata < 0.6 || juara.min < 0.4) return null;
  const jepit = (v) => Math.min(1, Math.max(0, v));
  return { sudut: juara.q.map(([x, y]) => [jepit((x + 0.5) / w), jepit((y + 0.5) / h)]), yakin: juara.rata };
}
/** Tepatkan sudut pada foto yang lebih besar: tiap sisi dicocokkan lagi dengan tepi terkuat di dekatnya. */
export function tepatkan(px, w, h, sudut) {
  const { gx, gy } = turunan(px, w, h), q = sudut.map(([x, y]) => [x * w, y * h]), cari = Math.max(5, Math.round(Math.max(w, h) / 90)), garis = [];
  for (let i = 0; i < 4; i++) {
    const A = q[i], B = q[(i + 1) % 4], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, P = [];
    for (let j = 3; j < 58; j++) {
      const x = A[0] + dx * j / 60, y = A[1] + dy * j / 60; let b = 0, bd = null;
      for (let d = -cari; d <= cari; d++) { const X = Math.round(x + nx * d), Y = Math.round(y + ny * d); if (X < 2 || Y < 2 || X >= w - 2 || Y >= h - 2) continue; const k = Y * w + X, v = Math.abs(gx[k] * nx + gy[k] * ny) * (1 - 0.35 * Math.abs(d) / cari); if (v > b) { b = v; bd = d; } }
      if (bd !== null && b > 45) P.push([j / 60 * L, bd]);
    }
    let a = 0, c = 0, ok = P.length >= 18;
    if (ok) { // garis terbaik dengan pasangan titik, lalu rata-rata titik yang cocok
      let best = -1; for (let s = 0; s < P.length; s += 2) for (let t = s + 8; t < P.length; t += 3) { const k = (P[t][1] - P[s][1]) / (P[t][0] - P[s][0]), z = P[s][1] - k * P[s][0], n = P.reduce((u, p) => u + (Math.abs(p[1] - k * p[0] - z) < 1.6), 0); if (n > best) { best = n; a = k; c = z; } }
      ok = best >= P.length * 0.4; const M = P.filter((p) => Math.abs(p[1] - a * p[0] - c) < 1.6), n = M.length, sx = M.reduce((s, p) => s + p[0], 0), sy = M.reduce((s, p) => s + p[1], 0), sxx = M.reduce((s, p) => s + p[0] * p[0], 0), sxy = M.reduce((s, p) => s + p[0] * p[1], 0), det = n * sxx - sx * sx;
      if (ok && det > 1) { a = (n * sxy - sx * sy) / det; c = (sy - a * sx) / n; } else ok = false;
    }
    if (!ok) a = c = 0;
    const p = [A[0] + nx * c, A[1] + ny * c], z = [B[0] + nx * (c + a * L), B[1] + ny * (c + a * L)], K = Math.hypot(z[0] - p[0], z[1] - p[1]), co = -(z[1] - p[1]) / K, si = (z[0] - p[0]) / K;
    garis.push({ c: co, s: si, r: p[0] * co + p[1] * si });
  }
  return q.map((o, i) => { const p = potong(garis[(i + 3) % 4], garis[i]); return p && Math.hypot(p[0] - o[0], p[1] - o[1]) < cari * 3 ? [Math.min(1, Math.max(0, p[0] / w)), Math.min(1, Math.max(0, p[1] / h))] : [o[0] / w, o[1] / h]; });
}

/* ---------- meluruskan ---------- */
/** Perbandingan sisi kertas yang umum, dengan kelonggarannya. KTP dan kartu lain hanya bila mendatar. A4 dan F4 didahulukan karena paling sering dipakai di Indonesia. */
const KERTAS = [['a4', 297 / 210, 0.065], ['f4', 330 / 215, 0.04], ['letter', 11 / 8.5, 0.02], ['kartu', 85.6 / 54, 0.03]];
/** Perbandingan tinggi dan lebar kertas yang sebenarnya, dihitung dari kemiringan foto (titik pusat lensa dianggap di tengah foto). */
function perbandingan(q, w, h) {
  const p = q.map(([x, y]) => [x - w / 2, y - h / 2, 1]), X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const [a, b, d, c] = p, k2 = D(X(a, d), c) / D(X(b, d), c), k3 = D(X(a, d), b) / D(X(c, d), b), n2 = b.map((v, i) => k2 * v - a[i]), n3 = c.map((v, i) => k3 * v - a[i]);
  if (Math.abs(n2[2]) < 0.03 || Math.abs(n3[2]) < 0.03) return null; const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]), s = Math.max(w, h); if (!(f2 > (0.45 * s) ** 2 && f2 < (3 * s) ** 2)) return null;
  return Math.sqrt((n3[0] ** 2 + n3[1] ** 2 + n3[2] ** 2 * f2) / (n2[0] ** 2 + n2[1] ** 2 + n2[2] ** 2 * f2));
}
export function ukuran(sudut, w, h, maks) {
  const q = sudut.map(([x, y]) => [x * w, y * h]), d = (a, b) => Math.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1]);
  let W = Math.max(d(0, 1), d(3, 2)), H = Math.max(d(0, 3), d(1, 2)), kertas = ''; const penuh = sudut.every(([x, y]) => (x < 0.002 || x > 0.998) && (y < 0.002 || y > 0.998));
  if (!penuh) {
    const kira = (d(0, 3) + d(1, 2)) / (d(0, 1) + d(3, 2)), t = perbandingan(q, w, h); let r = t && t / kira > 0.6 && t / kira < 1.7 ? t : kira;
    const L = r < 1 ? 1 / r : r, k = KERTAS.filter((x) => x[0] !== 'kartu' || r < 1).map((x) => [x, Math.abs(x[1] - L) / L / x[2]]).filter((x) => x[1] < 1).sort((a, b) => a[1] - b[1])[0]?.[0]; if (k) { kertas = k[0]; r = r < 1 ? 1 / k[1] : k[1]; }
    if (H / W < r) H = W * r; else W = H / r;
  }
  const s = Math.min(1, maks / Math.max(W, H)); return { W: Math.max(8, Math.round(W * s)), H: Math.max(8, Math.round(H * s)), kertas };
}
function homografi(W, H, q) { // dari titik hasil ke titik foto
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, D = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / D, k = (dx1 * sy - sx * dy1) / D;
  return [(x1 - x0 + g * x1) / W, (x3 - x0 + k * x3) / H, x0, (y1 - y0 + g * y1) / W, (y3 - y0 + k * y3) / H, y0, g / W, k / H];
}
export function luruskan(px, w, h, sudut, W, H) {
  const m = homografi(W, H, sudut.map(([x, y]) => [x * w, y * h])), o = new Uint8ClampedArray(W * H * 4); let k = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
    const X = x + 0.5, Y = y + 0.5, d = m[6] * X + m[7] * Y + 1; let u = (m[0] * X + m[1] * Y + m[2]) / d - 0.5, v = (m[3] * X + m[4] * Y + m[5]) / d - 0.5;
    u = u < 0 ? 0 : u > w - 1.001 ? w - 1.001 : u; v = v < 0 ? 0 : v > h - 1.001 ? h - 1.001 : v;
    const a = u | 0, b = v | 0, fx = u - a, fy = v - b, i = (b * w + a) * 4, j = i + w * 4;
    for (let c = 0; c < 3; c++) o[k + c] = (px[i + c] * (1 - fx) + px[i + 4 + c] * fx) * (1 - fy) + (px[j + c] * (1 - fx) + px[j + 4 + c] * fx) * fy;
    o[k + 3] = 255;
  }
  return o;
}
export function putar(px, w, h, n) {
  n = ((n % 4) + 4) % 4; if (!n) return { px, w, h };
  const a = new Uint32Array(px.buffer, px.byteOffset, w * h), W = n === 2 ? w : h, H = n === 2 ? h : w, o = new Uint32Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[n === 1 ? x * W + (W - 1 - y) : n === 2 ? (h - 1 - y) * W + (w - 1 - x) : (H - 1 - x) * W + y] = a[y * w + x];
  return { px: new Uint8ClampedArray(o.buffer), w: W, h: H };
}

/* ---------- memperjelas ---------- */
/** Terang kertas di tiap bagian: nilai terang per kotak, diperlebar supaya tulisan dan gambar kecil tidak ikut terbaca sebagai kertas. */
function latar(a, w, h) {
  const B = Math.max(12, Math.round(Math.max(w, h) / 90)), cw = Math.ceil(w / B), ch = Math.ceil(h / B); let o = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const H = new Uint16Array(256); let n = 0; for (let j = y * B; j < Math.min(h, (y + 1) * B); j += 2) for (let i = x * B; i < Math.min(w, (x + 1) * B); i += 2) { H[a[j * w + i]]++; n++; }
    let t = n * 0.12, v = 255; while (v > 0 && (t -= H[v]) > 0) v--; o[y * cw + x] = v;
  }
  const lebar = (f, r) => { for (const [dx, dy] of [[1, 0], [0, 1]]) { const p = new Float32Array(o.length); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const l = []; for (let d = -r; d <= r; d++) l.push(o[Math.min(ch - 1, Math.max(0, y + dy * d)) * cw + Math.min(cw - 1, Math.max(0, x + dx * d))]); p[y * cw + x] = f(l); } o = p; } };
  lebar((l) => Math.max(...l), 3); lebar((l) => Math.min(...l), 3); lebar((l) => l.reduce((s, x) => s + x, 0) / l.length, 1);
  return (x, y) => { const u = Math.min(cw - 1.001, Math.max(0, x / B - 0.5)), v = Math.min(ch - 1.001, Math.max(0, y / B - 0.5)), i = u | 0, j = v | 0, p = u - i, q = v - j, k = j * cw + i, r = cw > 1 ? 1 : 0, s = ch > 1 ? cw : 0; return (o[k] * (1 - p) + o[k + r] * p) * (1 - q) + (o[k + s] * (1 - p) + o[k + s + r] * p) * q; };
}
const abu = (px, n) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8; return a; };
/** Lengkung kontras: kertas menjadi putih, tulisan menjadi gelap. */
const LENGKUNG = (() => { const t = new Uint8Array(1025); for (let i = 0; i <= 1024; i++) { const v = Math.min(1, Math.max(0, (i / 1024 * 1.25 - 0.18) / 0.93)); t[i] = Math.round(255 * (v * v * (3 - 2 * v) * 0.45 + v * 0.55)); } return t; })();
export function jelaskan(px, w, h, saring) {
  const n = w * h; if (saring === 'asli') return px;
  if (saring === 'warna') {
    const L = [0, 1, 2].map((c) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = px[i * 4 + c]; return latar(a, w, h); });
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x += 8) { const b = L.map((f) => 1024 / Math.max(40, f(x + 4, y))), e = Math.min(w, x + 8); for (let k = x; k < e; k++, i += 4) for (let c = 0; c < 3; c++) px[i + c] = LENGKUNG[Math.min(1024, px[i + c] * b[c] | 0)]; }
    return px;
  }
  const a = abu(px, n);
  if (saring === 'abu') {
    const f = latar(a, w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x += 8) { const b = 1024 / Math.max(40, f(x + 4, y)), e = Math.min(w, x + 8); for (let k = x; k < e; k++, i++) { const v = LENGKUNG[Math.min(1024, a[i] * b | 0)]; px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; } }
    return px;
  }
  // hitam putih: ambang per bagian (Sauvola)
  const S = new Float64Array((w + 1) * (h + 1)), Q = new Float64Array((w + 1) * (h + 1)), W = w + 1;
  for (let y = 0; y < h; y++) { let s = 0, q = 0; for (let x = 0; x < w; x++) { const v = a[y * w + x]; s += v; q += v * v; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + s; Q[(y + 1) * W + x + 1] = Q[y * W + x + 1] + q; } }
  const r = Math.max(10, Math.round(Math.max(w, h) / 110));
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(w, x + r + 1), y1 = Math.min(h, y + r + 1), k = (x1 - x0) * (y1 - y0), s = (S[y1 * W + x1] - S[y0 * W + x1] - S[y1 * W + x0] + S[y0 * W + x0]) / k, q = (Q[y1 * W + x1] - Q[y0 * W + x1] - Q[y1 * W + x0] + Q[y0 * W + x0]) / k, v = a[i] > s * (1 + 0.24 * (Math.sqrt(Math.max(0, q - s * s)) / 128 - 1)) ? 255 : 0;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
  }
  return px;
}

/* ---------- pesan dari halaman ---------- */
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = ({ data: d }) => {
  try {
    const px = new Uint8ClampedArray(d.px);
    if (d.op === 'tepi') { const r = cariTepi(px, d.w, d.h); return self.postMessage({ id: d.id, hasil: r }); }
    if (d.op === 'tepat') return self.postMessage({ id: d.id, hasil: tepatkan(px, d.w, d.h, d.sudut) });
    const u = ukuran(d.sudut, d.w, d.h, d.maks || 2800), p = putar(jelaskan(luruskan(px, d.w, d.h, d.sudut, u.W, u.H), u.W, u.H, d.saring), u.W, u.H, d.putar || 0);
    self.postMessage({ id: d.id, hasil: { px: p.px.buffer, w: p.w, h: p.h, kertas: u.kertas } }, [p.px.buffer]);
  } catch (e) { self.postMessage({ id: d.id, salah: e.message }); }
};
