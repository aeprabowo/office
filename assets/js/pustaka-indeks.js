// Daftar jurnal milik pengguna: daftar sendiri (SINTA, Scopus, WoS), atau CSV yang diunduh dari SCImago.
// Daftarnya sengaja tidak disertakan di ekoffice: SCImago, Elsevier, dan Clarivate tidak mengizinkan daftarnya dibagikan ulang.
import { get, post } from './pustaka-inti.js';

export const INDEKS = {
  scopus: { nama: 'Scopus', unduh: 'https://www.scimagojr.com/journalrank.php?out=xls', halaman: 'https://www.scimagojr.com/journalrank.php' },
  wos: { nama: 'Web of Science', unduh: 'https://www.scimagojr.com/journalrank.php?wos=true&out=xls', halaman: 'https://www.scimagojr.com/journalrank.php?wos=true' },
};
const DAFTAR = [...Object.keys(INDEKS), 'jurnal'], garis = (i) => `${i.slice(0, 4)}-${i.slice(4)}`;
const peta = {}; let ket = null;
// Isi 'scopus' dan 'wos': 8 huruf ISSN + kuartil, dirangkai. Isi 'jurnal': baris "issn issn|sinta|scopus|wos|catatan", scopus = 0-4, a (aktif tanpa kuartil), t (tidak aktif), h (dihentikan), d (diterima).
const rakit = (k, r) => {
  const m = new Map(); if (k !== 'jurnal') { for (let i = 0; i < r.isi.length; i += 9) m.set(garis(r.isi.slice(i, i + 8)), +r.isi[i + 8]); return m; }
  for (const b of r.isi.split('\n')) { const [i, s, c, w, p] = b.split('|'), x = { s: +s || 0, c, w, p: p ? r.catatan[+p] || '' : '' }; for (const n of i.split(' ')) m.set(garis(n), x); } return m;
};
/** Keterangan daftar yang sudah dimasukkan: { scopus: { file, tanggal, dibuat, n }, jurnal: { …, jumlah } }. */
export async function muatIndeks(ulang) {
  if (ket && !ulang) return ket; const d = await get('indeks'); ket = {};
  for (const k of DAFTAR) { delete peta[k]; if (d[k]?.isi) { const { isi, catatan, ...r } = d[k]; peta[k] = rakit(k, d[k]); ket[k] = r; } } return ket;
}
export const daftarKu = (k) => ket?.[k] || null;
/** Daftar yang dipakai untuk saringan k: 'sinta', 'scopus', atau 'wos'. */
export const adaIndeks = (k) => (ket?.jurnal?.jumlah[k] ? ket.jurnal : ket?.[k] || null);
const catatanSaya = (issns) => { const i = (issns || []).find((x) => peta.jurnal?.has(x)); return i && peta.jurnal.get(i); };
const keluarWos = (x) => /Dikeluarkan dari WoS|menurut WoS/i.test(x.p);
/** Apakah jurnal ini masuk salah satu saringan: { sinta: ['1'], indeks: ['scopus'] }. Status di daftar sendiri lebih dipercaya daripada CSV SCImago. */
export function masukIndeks(issn, { sinta = [], indeks = [] }) {
  const x = peta.jurnal?.get(issn); if (x && sinta.includes(String(x.s))) return true;
  return indeks.some((k) => { if (k === 'scopus') { if (x && x.c !== '0') return /[1-4a]/.test(x.c); return !!peta.scopus?.has(issn); } return !!(x?.w || (peta.wos?.has(issn) && !(x && keluarWos(x)))); });
}
/** Label untuk sebuah jurnal: { sinta: true bila peringkatnya dari daftar sendiri, l: [{ t, ket, awas }] }. */
export function statusJurnal(issns) {
  const x = catatanSaya(issns), l = [], cari = (k) => (issns || []).find((i) => peta[k]?.has(i)), asal = (k) => `Menurut daftar ${ket[k].file}`;
  if (x) {
    if (x.s) l.push({ t: `SINTA ${x.s}`, ket: asal('jurnal') }); if (/[1-4a]/.test(x.c)) l.push({ t: x.c === 'a' ? 'Scopus' : `Scopus Q${x.c}`, ket: asal('jurnal') }); if (x.w) l.push({ t: `WoS ${x.w}`, ket: asal('jurnal') });
    for (const p of x.p.split('; ').filter(Boolean)) l.push({ t: p.length > 60 ? `${p.slice(0, 58)}…` : p, ket: p, awas: /dihentikan|dikeluarkan|tidak aktif/i.test(p) ? 'awas' : 'abu' });
  }
  const s = cari('scopus'), w = cari('wos'); if (s && !(x && x.c !== '0')) l.push({ t: 'Scopus' + (peta.scopus.get(s) ? ` Q${peta.scopus.get(s)}` : ''), ket: asal('scopus') }); if (w && !x?.w && !(x && keluarWos(x))) l.push({ t: 'WoS', ket: asal('wos') });
  return { sinta: !!x && !!ket.jurnal.jumlah.sinta, l };
}

/** Baris CSV, dengan pemisah titik koma, koma, atau tab. */
function* barisCsv(t, p) {
  const n = t.length; let i = 0, b = [];
  while (i < n) {
    let s;
    if (t[i] === '"') { s = ''; for (i++; ;) { const j = t.indexOf('"', i); if (j < 0) { s += t.slice(i); i = n; break; } s += t.slice(i, j); if (t[j + 1] === '"') { s += '"'; i = j + 2; } else { i = j + 1; break; } } while (i < n && t[i] !== p && t[i] !== '\n') i++; }
    else { const a = i; while (i < n && t[i] !== p && t[i] !== '\n') i++; s = t.slice(a, i).replace(/\r$/, ''); }
    b.push(s); if (i >= n || t[i] === '\n') { yield b; b = []; } else if (i + 1 >= n) { b.push(''); yield b; } i++;
  }
}
const issnDari = (t) => String(t || '').toUpperCase().replace(/-/g, '').match(/\b\d{7}[\dX]\b/g) || [];
/** Baca CSV. Hasil: { k: 'jurnal', … } untuk daftar sendiri, atau { n, isi } untuk daftar satu indeks. */
export function bacaDaftar(t) {
  t = t.replace(/^\uFEFF/, ''); if (/^PK\u0003/.test(t)) throw new Error('File Excel belum bisa dibaca di sini. Buka filenya, simpan sebagai CSV, lalu pilih CSV-nya.');
  const awal = t.slice(0, t.indexOf('\n') + 1 || undefined), p = [';', '\t', ','].sort((a, b) => awal.split(b).length - awal.split(a).length)[0], g = barisCsv(t, p), k = (g.next().value || []).map((x) => x.trim().toLowerCase());
  const kI = k.flatMap((x, i) => (/issn/.test(x) ? [i] : [])), kol = (...n) => k.findIndex((x) => n.includes(x));
  if (!kI.length) throw new Error('Kolom ISSN tidak ditemukan. Pilih file CSV yang berisi daftar jurnal.');
  const cS = kol('sinta'), cQ = kol('scopus_q', 'scopus'), cT = kol('scopus_status'), cW = kol('wos'), cP = kol('peringatan'); let n = 0;
  if (cS >= 0 || cQ >= 0 || cT >= 0 || cW >= 0) {
    const baris = [], catatan = [''], no = new Map([['', 0]]), ada = new Set(), jumlah = { sinta: 0, sinta1: 0, sinta2: 0, sinta3: 0, sinta4: 0, scopus: 0, wos: 0 };
    for (const b of g) {
      const l = [...new Set(kI.flatMap((i) => issnDari(b[i])))].filter((x) => !ada.has(x)); if (!l.length) continue; l.forEach((x) => ada.add(x)); n++;
      const s = /^(?:sinta\s*|s)?([1-4])$/i.exec((b[cS] || '').trim())?.[1] || '0', q = /^q?([1-4])$/i.exec((b[cQ] || '').trim())?.[1] || '', st = (b[cT] || '').trim().toLowerCase(), w = (b[cW] || '').trim(), wos = /^(|0|-|tidak|no|false)$/i.test(w) ? '' : w.replace(/[|\n]/g, ' ').slice(0, 40);
      const c = /^dihentikan|discontinued/.test(st) ? 'h' : /^tidak|inactive/.test(st) ? 't' : /^diterima|accepted/.test(st) ? 'd' : q || (/^aktif|^active/.test(st) ? 'a' : '0');
      let pr = (b[cP] || '').replace(/\s+/g, ' ').trim().slice(0, 300); if (c === 'd') pr = [pr, `Diterima Scopus, belum terindeks${/\d{4}-\d\d-\d\d/.exec(st) ? ` (${/\d{4}-\d\d-\d\d/.exec(st)[0]})` : ''}`].filter(Boolean).join('; '); else if (c === 'h' && !/scopus/i.test(pr)) pr = [pr, 'Dihentikan Scopus'].filter(Boolean).join('; '); else if (c === 't' && !/scopus/i.test(pr)) pr = [pr, 'Tidak aktif di Scopus'].filter(Boolean).join('; ');
      if (!no.has(pr)) { no.set(pr, catatan.length); catatan.push(pr); }
      if (s !== '0') { jumlah.sinta++; jumlah[`sinta${s}`]++; } if (/[1-4a]/.test(c)) jumlah.scopus++; if (wos) jumlah.wos++;
      baris.push(`${l.join(' ')}|${s}|${c}|${wos}|${no.get(pr) || ''}`);
    }
    if (!n) throw new Error('Tidak ada satu pun ISSN yang terbaca di file ini.'); return { k: 'jurnal', n, jumlah, catatan, isi: baris.join('\n') };
  }
  const kQ = k.findIndex((x) => /quartile/.test(x)), kS = k.findIndex((x) => /active or inactive/.test(x)), m = new Map();
  if (k.some((x) => /coverage change/.test(x))) throw new Error('Ini file perubahan bulanan atau tahunan WoS, bukan daftar jurnal lengkap.');
  for (const b of g) { if (kS >= 0 && /inactive/i.test(b[kS] || '')) continue; const l = kI.flatMap((i) => issnDari(b[i])); if (!l.length) continue; n++; const q = +(/Q([1-4])/.exec(b[kQ] || '')?.[1] || 0); for (const x of l) if (!m.has(x)) m.set(x, q); }
  if (n < 50) throw new Error('Isi daftarnya terlalu sedikit. Pastikan yang diunduh adalah daftar lengkap.');
  return { n, isi: [...m].map(([i, q]) => i + q).join('') };
}
/** Simpan daftar baru; yang lama diganti. Daftar sendiri dikenali dari kolomnya, tombol mana pun yang dipakai. Hasil: { k, … } */
export async function simpanDaftar(k, file) {
  if (file.size > 90e6) throw new Error('Filenya terlalu besar untuk sebuah daftar jurnal.'); const { k: jenis, ...r } = bacaDaftar(await file.text()), d = await get('indeks');
  if (jenis) k = jenis; else if (k === 'jurnal') throw new Error('Kolom sinta, scopus_q, atau wos tidak ditemukan. Untuk file dari SCImago, pakai pilihan Scopus atau Web of Science dari SCImago.');
  const lain = Object.keys(INDEKS).find((x) => x !== k && d[x]?.isi === r.isi); if (lain) throw new Error(`File ini sama persis dengan daftar ${INDEKS[lain].nama} yang sudah dimasukkan. Unduh daftar ${INDEKS[k].nama} lewat tombolnya.`);
  await post('indeks', { k, r: { ...r, file: file.name.slice(0, 120), tanggal: file.lastModified || 0, dibuat: Date.now() } }); await muatIndeks(true); return { k, ...ket[k] };
}
export async function hapusDaftar(k) { await post('indeks', { k }); await muatIndeks(true); }
