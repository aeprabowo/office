// Pustaka referensi pengguna: simpanan di perangkat ini, pencarian ke indeks ilmiah terbuka, dan tukar data dengan Zotero atau Mendeley.
// Bentuk satu sumber sama dengan yang dipakai Dokumen dan Word: { tag, type, names: { Author: [{last, first, middle} | {corporate}] }, fields: {…}, guid }.
import { get, post, bus, uid } from './pustaka-inti.js';
import { config, saveConfig, send as panggil } from './ai.js';
import { INDEKS, muatIndeks, adaIndeks, masukIndeks } from './pustaka-indeks.js';

export const JENIS = { JournalArticle: 'Artikel jurnal', Book: 'Buku', BookSection: 'Bab buku', ConferenceProceedings: 'Prosiding', Report: 'Laporan, skripsi, tesis', InternetSite: 'Halaman web', Misc: 'Lainnya' };
/** Bidang yang tampil di formulir untuk tiap jenis. */
export const BIDANG = {
  JournalArticle: ['Title', 'JournalName', 'Year', 'Volume', 'Issue', 'Pages'], Book: ['Title', 'Year', 'Publisher', 'City', 'Edition', 'StandardNumber'],
  BookSection: ['Title', 'BookTitle', 'Year', 'Pages', 'Publisher', 'City'], ConferenceProceedings: ['Title', 'ConferenceName', 'Year', 'Pages', 'Publisher', 'City'],
  Report: ['Title', 'Institution', 'Year', 'ThesisType', 'City'], InternetSite: ['Title', 'InternetSiteTitle', 'Year', 'Month', 'Day'], Misc: ['Title', 'PublicationTitle', 'Year', 'Publisher', 'City'],
};
export const NAMA_BIDANG = { Title: 'Judul', JournalName: 'Nama jurnal', Year: 'Tahun', Volume: 'Volume', Issue: 'Nomor', Pages: 'Halaman', Publisher: 'Penerbit', City: 'Kota', Edition: 'Edisi', StandardNumber: 'ISBN', BookTitle: 'Judul buku', ConferenceName: 'Nama prosiding atau konferensi', Institution: 'Lembaga', ThesisType: 'Jenis (mis. Skripsi)', InternetSiteTitle: 'Nama situs', Month: 'Bulan', Day: 'Tanggal', PublicationTitle: 'Dimuat di' };

const rapi = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
/** Teks biasa dari abstrak yang berisi tanda XML atau HTML. */
const polos = (s) => rapi(new DOMParser().parseFromString(String(s ?? '').replace(/<\/(jats:)?(p|title|sec|h\d)>/gi, ' '), 'text/html').body.textContent).replace(/^(abstract|abstrak)[\s:.]+(?=\S)/i, '');
const datar = (s) => rapi(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const kosong = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rapi(v)]).filter(([, v]) => v));

/* ---------- nama orang ---------- */
const LEMBAGA = /\b(universitas|university|kementerian|ministry|badan|dinas|lembaga|organization|organisation|institute?|department|departemen|pusat|center|centre|association|asosiasi|komisi|commission|republik|bank|press|tim|team|group|consortium|yayasan|foundation)\b/i;
/** "Smith, John A." atau "John A. Smith" menjadi nama yang terpisah. Nama satu kata tetap utuh. */
export function orang(s) {
  s = rapi(s).replace(/^\{(.*)\}$/, '$1'); if (!s) return null; if (LEMBAGA.test(s)) return { corporate: s };
  if (s.includes(',')) { const [last, ...r] = s.split(',').map(rapi), [first = '', ...m] = r.join(' ').split(' ').filter(Boolean); return { last, first, middle: m.join(' ') }; }
  const k = s.split(' '); if (k.length === 2 && k[0].toLowerCase() === k[1].toLowerCase()) k.pop(); if (k.length === 1) return { last: k[0], first: '', middle: '' };
  let i = k.length - 1; while (i > 1 && /^(van|von|de|der|den|da|di|du|la|le|bin|binti|al|el|dos|ter)$/i.test(k[i - 1])) i--; // nama keluarga yang berawalan
  return { last: k.slice(i).join(' '), first: k[0], middle: k.slice(1, i).join(' ') };
}
const bagi = (last, first) => { last = rapi(last); first = rapi(first); if (last && last === first) first = ''; const [a = '', ...m] = first.split(' ').filter(Boolean); return last ? { last, first: a, middle: m.join(' ') } : orang(first); };
export const namaLengkap = (p) => p.corporate || [p.first, p.middle, p.last].filter(Boolean).join(' ');
export const namaBalik = (p) => p.corporate || [p.last, [p.first, p.middle].filter(Boolean).join(' ')].filter(Boolean).join(', ');
export const penulis = (s) => s.names?.Author?.length ? s.names.Author : s.names?.Editor || [];
/** Penulis untuk daftar: paling banyak tiga nama belakang. */
export const penulisRingkas = (s) => { const l = penulis(s).map((p) => p.corporate || p.last || p.first); return l.length > 3 ? `${l[0]} dkk.` : l.length > 1 ? `${l.slice(0, -1).join(', ')} dan ${l.at(-1)}` : l[0] || 'Tanpa penulis'; };
export const doi = (s) => /10\.\d{4,9}\/[^\s"<>]+/.exec(decodeURIComponent(String(s ?? '').replace(/%(?![0-9a-f]{2})/gi, '%25')))?.[0].replace(/[.,;)\]}]+$/, '').toLowerCase() || '';
export const doiDari = (s) => { const u = s.fields?.URL || ''; return /doi\.org\/|^doi:|^10\./i.test(u) ? doi(u) : ''; };
export const wadah = (s) => { const f = s.fields || {}; return f.JournalName || f.BookTitle || f.ConferenceName || f.PublicationTitle || f.InternetSiteTitle || f.Publisher || f.Institution || ''; };

/** Word hanya menerima nama lembaga sendirian; lembaga di antara nama orang disimpan sebagai nama biasa. */
const namaSah = (n) => Object.fromEntries(Object.entries(n || {}).map(([k, l]) => [k, k === 'Author' && l.length === 1 ? l : l.map((p) => (p.corporate ? { last: p.corporate, first: '', middle: '' } : p))]).filter(([, l]) => l.length));
/** Kunci sitasi: nama belakang penulis pertama dan tahun, misalnya hasanuddin2017. */
export function kunci(s, ada) {
  const p = penulis(s)[0], n = datar(p?.last || p?.corporate || p?.first || s.fields?.Title || 'sumber').split(' ').slice(0, p?.last ? 2 : 1).join('').replace(/[^a-z0-9]/g, '').slice(0, 24) || 'sumber', d = n + (s.fields?.Year || '').replace(/\D/g, '').slice(0, 4);
  const pakai = ada instanceof Set ? ada : new Set([...ada].map((x) => String(x).toLowerCase())); if (!pakai.has(d)) return d; for (let i = 0; ; i++) { const k = d + (i < 25 ? String.fromCharCode(98 + i) : 'z' + i); if (!pakai.has(k)) return k; }
}
const guid = () => `{${crypto.randomUUID ? crypto.randomUUID().toUpperCase() : uid().toUpperCase()}}`;

/* ---------- simpanan ---------- */
let daftar = null, memuat = null;
export const semua = () => daftar || [];
export async function muat(ulang) {
  if (daftar && !ulang) return daftar;
  return memuat ||= (async () => { try { daftar = Object.values((await get('pustaka')).item); await pindahkanLama(); return daftar; } finally { memuat = null; } })();
}
const kabar = () => { bus.dispatchEvent(new Event('pustaka')); saluran?.postMessage(1); };
const saluran = 'BroadcastChannel' in window ? new BroadcastChannel('eko-pustaka') : null;
saluran?.addEventListener('message', async () => { if (daftar) { await muat(true); bus.dispatchEvent(new Event('pustaka')); } });
/** Daftar sumber milik Dokumen dari sebelum ada pustaka ini, dipindahkan sekali. */
async function pindahkanLama() {
  const l = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^documents\.bibliography\.master/.test(k)) l.push(k); }
  for (const k of l) { try { const s = JSON.parse(localStorage.getItem(k)); if (Array.isArray(s) && s.length) await tambah(s.filter((x) => x?.tag && (x.fields?.Title || penulis(x).length)).map((x) => ({ s: x }))); localStorage.removeItem(k); } catch (e) { console.warn('pustaka lama', e); } }
}
/** Bagian yang disimpan di dalam dokumen Word. */
export const sumber = (e) => ({ tag: e.tag, type: e.type, names: e.names || {}, fields: e.fields || {}, guid: e.guid });
export const cari = (tag) => semua().find((e) => e.tag.toLowerCase() === String(tag).toLowerCase());
/** Entri yang sama: DOI sama, atau judul sama dengan tahun yang tidak bertentangan. */
export function kembar(s, l = semua()) {
  const d = s.doi || doiDari(s), t = datar(s.fields?.Title), y = s.fields?.Year;
  return l.find((e) => { const ed = e.doi || doiDari(e); if (d && ed) return d === ed; return t.length > 8 && datar(e.fields?.Title) === t && (!y || !e.fields?.Year || Math.abs(y - e.fields.Year) < 2); });
}
/** Masukkan hasil pencarian atau impor: [{ s: sumber, abstrak, catatan, koleksi, pdf }]. Yang sudah ada dilengkapi, bukan digandakan. Hasil: { baru, sama } berisi entri. */
export async function tambah(l) {
  const kini = daftar || await muat(), baru = [], sama = [], simpanan = new Map(), dDoi = new Map(), dJudul = new Map(), dTag = new Set();
  const catat = (e) => { if (e.doi) dDoi.set(e.doi, e.id); const t = datar(e.fields?.Title); if (t) dJudul.set(t, [...(dJudul.get(t) || []).filter((x) => x !== e.id), e.id]); dTag.add(e.tag.toLowerCase()); isi.set(e.id, e); }, isi = new Map(); kini.forEach(catat);
  for (const x of l) {
    const s = x.s, d = s.doi || doiDari(s), t = Date.now(), e = isi.get(dDoi.get(d)) || kembar({ ...s, doi: d }, (dJudul.get(datar(s.fields?.Title)) || []).map((i) => isi.get(i)));
    if (e) { // hanya mengisi yang masih kosong
      const n = { ...e, abstrak: e.abstrak || rapi(x.abstrak), pdf: e.pdf || x.pdf || '', issn: e.issn || x.issn || '', fields: { ...kosong(s.fields || {}), ...e.fields }, koleksi: [...new Set([...(e.koleksi || []), ...(x.koleksi || [])])], diubah: t }; n.doi ||= doiDari(n); catat(n); simpanan.set(n.id, n); if (!sama.includes(n.id)) sama.push(n.id); continue;
    }
    const tag = /^[\p{L}\p{N}_:.+\/-]{2,60}$/u.test(s.tag || '') && !dTag.has(s.tag.toLowerCase()) ? s.tag : kunci(s, dTag);
    const n = { id: uid(), tag, type: s.type || 'Misc', names: namaSah(s.names), fields: kosong(s.fields || {}), guid: s.guid || guid(), doi: d, abstrak: rapi(x.abstrak).slice(0, 12000), catatan: String(x.catatan || '').slice(0, 50000), koleksi: x.koleksi || [], pdf: x.pdf || '', issn: x.issn || '', ditarik: !!x.ditarik, dibuat: t, diubah: t }; catat(n); simpanan.set(n.id, n); baru.push(n.id);
  }
  await post('pustaka', { simpan: [...simpanan.values()] }); daftar = [...isi.values()]; kabar(); return { baru: baru.map((i) => isi.get(i)), sama: sama.filter((i) => !baru.includes(i)).map((i) => isi.get(i)) };
}
export async function ubah(id, o) { const l = await muat(), i = l.findIndex((e) => e.id === id); if (i < 0) return null; l[i] = { ...l[i], ...o, ...(o.names && { names: namaSah(o.names) }), diubah: Date.now() }; if (o.fields) l[i].doi = doiDari(l[i]); await post('pustaka', { simpan: [l[i]] }); kabar(); return l[i]; }
export async function hapus(ids) { const l = await muat(), s = new Set(ids), buang = l.filter((e) => s.has(e.id)); daftar = l.filter((e) => !s.has(e.id)); await post('pustaka', { hapus: ids }); kabar(); return buang; }
export async function pulihkan(l) { await muat(); const t = Date.now(), k = l.map((e) => ({ ...e, diubah: t })); daftar.push(...k); await post('pustaka', { simpan: k }); kabar(); }
/** Kelola Sumber di Dokumen menyimpan seluruh daftarnya: samakan pustaka dengan daftar itu. */
export async function samakan(l) {
  const kini = await muat(), ada = new Map(kini.map((e) => [e.tag.toLowerCase(), e])), pakai = new Set(), simpan = [], t = Date.now();
  for (const s of l) {
    const e = ada.get(s.tag.toLowerCase()) || kini.find((z) => z.guid && z.guid === s.guid);
    if (!e) { const n = { id: uid(), abstrak: '', catatan: '', koleksi: [], pdf: '', dibuat: t, diubah: t, ...sumber({ guid: guid(), ...s }), doi: doiDari(s) }; kini.push(n); simpan.push(n); pakai.add(n.id); continue; }
    pakai.add(e.id); if (JSON.stringify(sumber(e)) === JSON.stringify(sumber({ guid: e.guid, ...s }))) continue; const n = { ...e, ...sumber({ guid: e.guid, ...s }), doi: doiDari(s), diubah: t }; kini[kini.indexOf(e)] = n; simpan.push(n);
  }
  const buang = kini.filter((e) => !pakai.has(e.id)).map((e) => e.id); daftar = kini.filter((e) => pakai.has(e.id)); if (simpan.length || buang.length) { await post('pustaka', { simpan, hapus: buang }); kabar(); }
}
/** Kata yang dicari di seluruh isi entri; yang cocok di judul dan penulis lebih dulu. Kosong berarti semua, terbaru dulu. */
export function saring(q, l = semua()) {
  const k = datar(q).split(' ').filter((x) => x.length > 1 || /\d/.test(x)); if (!k.length) return [...l].sort((a, b) => b.dibuat - a.dibuat);
  return l.map((e) => { const a = datar(`${e.fields?.Title} ${penulis(e).map(namaLengkap).join(' ')} ${e.fields?.Year} ${e.tag}`), b = datar(`${wadah(e)} ${e.abstrak} ${e.catatan} ${(e.koleksi || []).join(' ')}`); let n = 0, c = 0; for (const w of k) { if (a.includes(w)) { n += 3; c++; } else if (b.includes(w)) { n++; c++; } } return { e, n, c }; }).filter((x) => x.c).sort((a, b) => b.c - a.c || b.n - a.n).map((x) => x.e);
}

/* ---------- pencarian ---------- */
const JENIS_CR = { 'journal-article': 'JournalArticle', book: 'Book', monograph: 'Book', 'edited-book': 'Book', 'reference-book': 'Book', 'book-chapter': 'BookSection', 'book-section': 'BookSection', 'proceedings-article': 'ConferenceProceedings', report: 'Report', dissertation: 'Report', 'posted-content': 'Misc' };
const JENIS_OA = { article: 'JournalArticle', review: 'JournalArticle', letter: 'JournalArticle', editorial: 'JournalArticle', book: 'Book', 'book-chapter': 'BookSection', dissertation: 'Report', report: 'Report', preprint: 'Misc' };
async function minta(url, signal, headers) {
  const batas = AbortSignal.timeout ? AbortSignal.timeout(20000) : null;
  try { return await fetch(url, { signal: batas && AbortSignal.any ? AbortSignal.any([batas, ...(signal ? [signal] : [])]) : signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers }); } catch (e) { if (signal?.aborted) throw Object.assign(new Error('Dibatalkan'), { cancelled: true }); throw new Error(navigator.onLine ? 'tidak menjawab' : 'perlu internet'); }
}
async function ambil(url, signal) {
  const r = await minta(url, signal); if (r.status === 404) return null; if (r.status === 429 || r.status === 409) throw new Error('sedang penuh, coba beberapa saat lagi'); if (!r.ok) throw Object.assign(new Error(`menolak (${r.status})`), { status: r.status }); return r.json();
}
// OpenAlex memberi jatah harian: kecil tanpa key, sekitar 10 kali lipat dengan key gratis. Saat servernya ramai, pencarian tanpa key ditolak dulu.
const OA = 'https://api.openalex.org/', simpanan = new Map(); let jatah = null, libur = null;
/** Sumber yang memakai API key gratis milik pengguna. wajib: tidak dipakai sebelum key-nya diisi. */
export const KUNCI = {
  openalex: { nama: 'OpenAlex', buat: 'https://openalex.org/settings/api-key', ket: 'Sumber utama. Tanpa key tetap jalan, tetapi jatahnya kecil dan sering ditunda saat servernya ramai. Dengan key gratis jatahnya sekitar 10 kali lipat.' },
  core: { nama: 'CORE', buat: 'https://core.ac.uk/services/api#form', wajib: true, ket: 'Artikel, skripsi, dan tesis dari repositori kampus, banyak yang dari Indonesia dan ada PDF-nya. Key dikirim ke email Anda.' },
  semantic: { nama: 'Semantic Scholar', buat: 'https://www.semanticscholar.org/product/api#api-key-form', wajib: true, ket: 'Artikel ilmiah internasional semua bidang. Isi formulirnya, lalu key dikirim ke email Anda.' },
};
export const kunciCari = (n) => config().cari?.[n] || '', kunciOA = () => kunciCari('openalex');
/** Sisa jatah menurut jawaban terakhir: { cari: kira-kira berapa pencarian lagi }. null bila belum diketahui. */
export const jatahOA = () => (jatah && jatah.kunci === kunciOA() && jatah.sampai > Date.now() ? jatah : null);
/** Simpan key setelah dicoba. Kosong berarti menghapusnya. */
export async function simpanKunciCari(n, k) {
  k = k.trim(); const { nama } = KUNCI[n]; if (k) {
    if (!/^[\x21-\x7e]{8,300}$/.test(k)) throw new Error(`Key ${nama} tampaknya belum lengkap. Salin lagi key-nya.`);
    let s; try { s = n === 'core' ? (await mintaCore('q=pendidikan&limit=1', k)).http : (n === 'semantic' ? await mintaS2('query=education&limit=1', k) : await minta(`${OA}rate-limit`, undefined, { Authorization: `Bearer ${k}` })).status; } catch (e) { throw new Error(`${nama} ${e.message}. Key belum disimpan.`); }
    if (s === 401 || s === 403) throw new Error(`${nama} tidak mengenali key itu. Bila baru dibuat, periksa dulu apakah ada tautan aktivasi di email Anda.`); if (s !== 200 && s !== 429) throw new Error(`${nama} belum bisa dihubungi (${s}). Key belum disimpan, coba lagi nanti.`);
  }
  const c = { ...config().cari }; if (k) c[n] = k; else delete c[n]; saveConfig({ cari: c }); if (n === 'openalex') libur = jatah = null;
}
// CORE tidak mengizinkan panggilan langsung dari browser, jadi lewat ai.php (di HP lewat aplikasinya). Key tidak dicatat di server.
const S2 = 'https://api.semanticscholar.org/graph/v1/paper/search?';
// Saat menolak, Semantic Scholar tidak mengizinkan browser membaca alasannya, jadi key yang salah dan server yang penuh tidak bisa dibedakan.
const mintaS2 = (q, k, signal) => minta(S2 + q, signal, { 'x-api-key': k }).catch((e) => { throw e.cancelled || !navigator.onLine ? e : new Error('menolak permintaan: key-nya belum benar atau servernya sedang penuh'); });
async function mintaCore(q, k, signal) {
  const r = await panggil({ p: 'core', url: 'https://api.core.ac.uk/v3', k }, null, signal, `search/works/?${q}`); if (r.own) throw new Error(`gagal: ${r.own}`); if (!r.http) throw new Error(navigator.onLine ? 'tidak menjawab' : 'perlu internet'); return r;
}
const jam = (t) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
function tolakOA() {
  const s = Math.max(1, Math.ceil((libur.sampai - Date.now()) / 1000)), k = libur.kunci;
  throw Object.assign(new Error(libur.habis ? `kehabisan jatah harian${k ? '' : ' tanpa API key'}, terisi lagi pukul ${jam(libur.sampai)}` : `${k ? 'sedang ramai' : 'sedang ramai dan menunda pencarian tanpa API key'}, coba lagi ${s < 90 ? `${s} detik` : `${Math.ceil(s / 60)} menit`} lagi`), { batas: true });
}
/** Permintaan ke OpenAlex. Jawaban yang sama tidak diminta dua kali, supaya jatahnya hemat. */
async function mintaOA(u, signal, ulang = 0) {
  if (simpanan.has(u)) return simpanan.get(u); const k = kunciOA(); if (libur && (libur.kunci !== k || libur.sampai <= Date.now())) libur = null; if (libur) tolakOA();
  const r = await minta(OA + u, signal, k ? { Authorization: `Bearer ${k}` } : undefined);
  if (r.status === 404) return null; if (r.status === 401 && k) throw Object.assign(new Error('tidak mengenali API key Anda. Periksa atau ganti key-nya'), { batas: true });
  if (r.status === 429) {
    const b = await r.json().catch(() => ({})), t = `${b.reason || ''} ${b.message || ''}`, habis = /daily|budget|insufficient/i.test(t), s = +r.headers.get('retry-after') || +b.retryAfter || 0;
    if (!habis && s <= 4 && ulang < 2) { await new Promise((ok) => setTimeout(ok, (s || 1) * 1000)); if (signal?.aborted) throw Object.assign(new Error('Dibatalkan'), { cancelled: true }); return mintaOA(u, signal, ulang + 1); }
    const d = new Date(); libur = { kunci: k, habis, sampai: habis ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) : Date.now() + (s || 30) * 1000 }; tolakOA();
  }
  if (!r.ok) throw Object.assign(new Error(`menolak (${r.status})`), { status: r.status });
  const sisa = parseFloat(r.headers.get('x-ratelimit-remaining-usd')), reset = +r.headers.get('x-ratelimit-reset'); if (sisa >= 0) jatah = { kunci: k, cari: Math.floor(sisa / 0.001), sampai: Date.now() + (reset > 0 ? reset : 3600) * 1000 };
  const j = await r.json(); simpanan.set(u, j); if (simpanan.size > 24) simpanan.delete(simpanan.keys().next().value); return j;
}
/** Bidang dasar yang wadahnya bergantung pada jenis. */
const susun = (type, f, w) => ({ ...f, ...({ JournalArticle: { JournalName: w }, BookSection: { BookTitle: w }, ConferenceProceedings: { ConferenceName: w }, Misc: { PublicationTitle: w } }[type] || {}) });
// Data asli sering kotor: judul berhuruf besar semua atau berulang, nama dobel, alamat server penerbit sendiri.
const KECIL = new Set('dan atau di ke dari pada dalam untuk dengan yang oleh terhadap sebagai antara bagi serta melalui tentang and or of in on at to for with the a an by from as'.split(' '));
const SINGKATAN = new Set('SD SMP SMA SMK MI TK RA PAUD SLB UMKM UKM BUMN BUMD APBD APBN DPR DPRD MPR KPK KUHP KUHAP UU UUD RI NKRI TNI POLRI TVRI RRI PT CV UIN IAIN STAIN USA UK HIV AIDS TB COVID DNA RNA AI ICT TIK IT STEM STEAM IPA IPS PKN PAI BIPA TOEFL PISA TPACK HOTS IOT GIS SEM PLS SPSS LKPD RPP QR AR VR 2D 3D MBKM P5 KKN KDRT ASN PNS BPJS WHO ASEAN II III IV VI VII VIII IX XI XII XIII'.split(' '));
const besar = (t) => { const h = t.replace(/[^\p{L}]/gu, ''); return h.length > 12 && h === h.toUpperCase(); };
const judulRapi = (t) => { let awal = true; return t.replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*|[:.?!]/gu, (w) => { if (/^[:.?!]$/.test(w)) { awal = true; return w; } const k = w.toLowerCase(), a = awal; awal = false; return SINGKATAN.has(w) || /\d/.test(w) ? w : !a && KECIL.has(k) ? k : k[0].toUpperCase() + k.slice(1); }); };
const judulTunggal = (t) => { const m = /^(.{8,}?): (.+)$/.exec(t); if (!m) return t; const h = Math.floor(t.length / 2) - 1; for (let i = t.indexOf(': '); i > 0; i = t.indexOf(': ', i + 1)) if (Math.abs(i - h) < 4 && datar(t.slice(0, i)) === datar(t.slice(i + 2))) return t.slice(0, i); return t; };
function namaBersih(p) {
  if (!p || p.corporate) return p; const b = (x) => rapi(String(x || '').replace(/\([^)]*\)?/g, ' ')); let last = b(p.last), g = b(`${p.first || ''} ${p.middle || ''}`).split(' ').filter(Boolean); const asli = /\(([^)]+)\)/.exec(`${p.first || ''} ${p.middle || ''}`);
  if (!last) return p; if (g[0] && datar(g[0]) === datar(last)) g = g.slice(1); if (asli && datar(asli[1]) === datar(last)) g = []; if (besar(last + g.join('')) || (last.length > 3 && last === last.toUpperCase())) { last = judulRapi(last); g = g.map((x) => (x.length > 3 ? judulRapi(x) : x)); }
  return { ...p, last, first: g[0] || '', middle: g.slice(1).join(' ') };
}
function rapikan(f) {
  const n = { ...f }, t = judulTunggal(rapi(n.Title)); n.Title = besar(t) ? judulRapi(t) : t;
  if (/^https?:\/\/(localhost|127\.|10\.|192\.168\.|\[)/i.test(n.URL || '')) n.URL = ''; if (n.Pages && /\d{4}/.test(n.Pages) && String(n.URL || '').includes(`/${n.Pages}/`)) n.Pages = ''; return n;
}
const issnSemua = (l) => [...new Set([].concat(l || []).map((x) => rapi(x).toUpperCase().replace(/^(\d{4})(\d{3}[\dX])$/, '$1-$2')).filter((x) => /^\d{4}-\d{3}[\dX]$/.test(x)))], issnSah = (l) => issnSemua(l)[0] || '';
const hasil = (sumberNama, type, names, bidang, x = {}, fields = rapikan(bidang)) => ({ dari: sumberNama, kapital: besar(rapi(bidang.Title)), s: { type, names: Object.fromEntries(Object.entries(names).map(([k, v]) => [k, (v || []).map(namaBersih).filter((p) => p && (p.corporate || p.last))]).filter(([, v]) => v.length)), fields: kosong(fields), doi: doiDari({ fields }) }, abstrak: polos(x.abstrak), pdf: /^https?:/.test(x.pdf || '') ? x.pdf : '', kutipan: x.kutipan || 0, ditarik: !!x.ditarik, issn: type === 'JournalArticle' ? issnSah(x.issn) : '', indeks: x.indeks || [], palsu: !!x.palsu, issns: type === 'JournalArticle' ? issnSemua(x.issn) : [] });
const halaman = (a, b) => rapi(a) + (rapi(b) && rapi(b) !== rapi(a) ? '-' + rapi(b) : '');
const orangCR = (l) => (l || []).map((p) => (p.name ? { corporate: rapi(p.name) } : bagi(p.family, p.given)));
function dariCrossref(m) {
  const type = JENIS_CR[m.type] || 'Misc', judul = polos([m.title?.[0], m.subtitle?.[0]].filter(Boolean).join(': ')); if (!judul) return null;
  return hasil('Crossref', type, { Author: orangCR(m.author), Editor: orangCR(m.editor) }, susun(type, { Title: judul, Year: m.issued?.['date-parts']?.[0]?.[0] || '', Volume: m.volume, Issue: m.issue, Pages: m.page || m['article-number'], Publisher: ['JournalArticle', 'Report'].includes(type) ? '' : m.publisher, Institution: type === 'Report' ? m.publisher : '', ThesisType: m.type === 'dissertation' ? 'Tesis' : '', Edition: m['edition-number'], StandardNumber: type === 'Book' ? m.ISBN?.[0] : '', URL: `https://doi.org/${m.DOI}` }, polos(m['container-title']?.[0])),
    { abstrak: m.abstract, pdf: m.link?.find((l) => /pdf/.test(l['content-type']) || /\.pdf($|\?)/i.test(l.URL))?.URL, kutipan: m['is-referenced-by-count'], issn: m.ISSN, ditarik: (m['updated-by'] || []).some((u) => /retract/i.test(u.type)) });
}
function dariDoaj({ bibjson: b }) {
  const d = b.identifier?.find((i) => i.type === 'doi')?.id, u = b.link?.find((l) => l.type === 'fulltext')?.url;
  return hasil('DOAJ', 'JournalArticle', { Author: (b.author || []).map((a) => orang(a.name)) }, { Title: polos(b.title), JournalName: b.journal?.title, Year: b.year, Volume: b.journal?.volume, Issue: b.journal?.number, Pages: halaman(b.start_page, b.end_page), URL: d ? `https://doi.org/${d}` : u }, { abstrak: b.abstract, issn: b.journal?.issns, pdf: b.link?.find((l) => /pdf/i.test(l.content_type || ''))?.url });
}
const daftarJurnal = (src) => { const l = src?.listed_in || [], s = /sinta-s([1-4])\b/.exec(l.join(' ')); return [s && `SINTA ${s[1]}`, l.includes('cwts-core') && !s && 'Inti internasional (CWTS)'].filter(Boolean); };
function dariOpenAlex(w) {
  const type = JENIS_OA[w.type] || 'Misc', src = w.primary_location?.source, ab = []; for (const [k, l] of Object.entries(w.abstract_inverted_index || {})) for (const i of l) ab[i] = k;
  return hasil('OpenAlex', type, { Author: (w.authorships || []).map((a) => orang(a.author?.display_name || a.raw_author_name)) }, susun(type, { Title: polos(w.display_name), Year: w.publication_year, Volume: w.biblio?.volume, Issue: w.biblio?.issue, Pages: halaman(w.biblio?.first_page, w.biblio?.last_page), Publisher: type === 'Book' ? src?.host_organization_name : '', Institution: type === 'Report' ? src?.display_name : '', URL: w.doi || w.primary_location?.landing_page_url }, src?.display_name),
    { abstrak: ab.join(' '), pdf: w.open_access?.oa_url && /pdf|download/i.test(w.open_access.oa_url) ? w.open_access.oa_url : w.primary_location?.pdf_url, kutipan: w.cited_by_count, ditarik: w.is_retracted, issn: [src?.issn_l, ...(src?.issn || [])], palsu: src?.is_suspected_hijacked, indeks: daftarJurnal(src) });
}
function dariPmc(r) {
  const j = r.journalInfo, pdf = r.fullTextUrlList?.fullTextUrl?.find((u) => u.documentStyle === 'pdf' && /open|free/i.test(u.availability || ''))?.url;
  return hasil('Europe PMC', 'JournalArticle', { Author: (r.authorList?.author || []).map((a) => (a.collectiveName ? { corporate: a.collectiveName } : bagi(a.lastName, a.firstName || a.initials))) }, { Title: polos(r.title).replace(/\.$/, ''), JournalName: j?.journal?.title, Year: r.pubYear, Volume: j?.volume, Issue: j?.issue, Pages: r.pageInfo, URL: r.doi ? `https://doi.org/${r.doi}` : `https://europepmc.org/article/${r.source}/${r.id}` }, { abstrak: r.abstractText, pdf, issn: [j?.journal?.issn, j?.journal?.essn], kutipan: r.citedByCount, ditarik: (r.pubTypeList?.pubType || []).some((t) => /retracted/i.test(t)) });
}
const JENIS_S2 = (l) => (l?.includes('Book') ? 'Book' : l?.includes('BookSection') ? 'BookSection' : l?.includes('Conference') && !l.includes('JournalArticle') ? 'ConferenceProceedings' : 'JournalArticle');
function dariS2(w) {
  const type = JENIS_S2(w.publicationTypes), v = w.publicationVenue, d = w.externalIds?.DOI;
  return hasil('Semantic Scholar', type, { Author: (w.authors || []).map((a) => orang(a.name)) }, susun(type, { Title: polos(w.title), Year: w.year, Volume: rapi(w.journal?.volume).split(' ')[0], Pages: rapi(w.journal?.pages), URL: d ? `https://doi.org/${d}` : w.url }, v?.name || w.journal?.name || w.venue), { abstrak: w.abstract, pdf: w.openAccessPdf?.url, kutipan: w.citationCount, issn: [v?.issn, ...(v?.alternate_issns || [])].filter(Boolean) });
}
// Nama portal atau repositori kampus bukan nama jurnal, jadi tidak dipakai di sitasi.
const PORTAL = /universit|institut|politeknik|repositor|digilib|portal|rumah jurnal|jurnal online|e-?journals?\b|journal system|perpustakaan|library/i;
function dariCore(w) {
  const j = w.journals?.find((x) => x.title), gudang = w.dataProviders?.map((p) => p.name).find((x) => !/^crossref$/i.test(x)) || '', tesis = /thesis/i.test(w.documentType || ''), type = tesis ? 'Report' : j || w.doi || /journal|jurnal/i.test(gudang) ? 'JournalArticle' : 'Misc', d = rapi(w.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
  return hasil('CORE', type, { Author: (w.authors || []).map((a) => orang(rapi(a.name).replace(/,?\s*(NIM\.?\s*)?\d{6,}$/i, ''))) }, susun(type, { Title: polos(w.title), Year: w.yearPublished, Institution: tesis ? w.publisher || gudang : '', ThesisType: tesis ? 'Tesis' : '', URL: d ? `https://doi.org/${d}` : w.links?.find((l) => l.type === 'display')?.url }, j?.title || (type === 'Misc' || !PORTAL.test(gudang) ? gudang : '')), { abstrak: w.abstract, pdf: w.downloadUrl, kutipan: w.citationCount, issn: (j?.identifiers || []).map((x) => String(x?.identifier || x).replace(/^issn:/i, '')) });
}
const dariOL = (b) => hasil('Open Library', 'Book', { Author: (b.author_name || []).map(orang) }, { Title: [b.title, b.subtitle].filter(Boolean).join(': '), Year: b.first_publish_year, Publisher: b.publisher?.[0], City: b.publish_place?.[0], StandardNumber: b.isbn?.find((i) => i.length === 13) || b.isbn?.[0], URL: `https://openlibrary.org${b.key}` }, {});
const dariDataCite = ({ attributes: a }) => { const t = String(a.types?.resourceTypeGeneral || ''), type = t === 'Book' ? 'Book' : /Dissertation|Report/.test(t) ? 'Report' : /JournalArticle/.test(t) ? 'JournalArticle' : 'Misc', p = typeof a.publisher === 'string' ? a.publisher : a.publisher?.name; return hasil('DataCite', type, { Author: (a.creators || []).map((c) => (c.familyName ? bagi(c.familyName, c.givenName) : orang(c.name))) }, susun(type, { Title: polos(a.titles?.[0]?.title), Year: a.publicationYear, Publisher: type === 'Report' ? '' : p, Institution: type === 'Report' ? p : '', URL: `https://doi.org/${a.doi}` }, a.container?.title), { abstrak: a.descriptions?.find((d) => d.descriptionType === 'Abstract')?.description }); };

const CR = 'DOI,title,subtitle,author,editor,issued,container-title,volume,issue,page,publisher,type,abstract,ISBN,link,is-referenced-by-count,article-number,ISSN', E = encodeURIComponent, BANYAK = 15;
// Bidang ilmu: nama, kata lain yang dikenali, saringan OpenAlex, istilah subjek DOAJ (LCC), subjek Open Library.
const SB = (x) => `primary_topic.subfield.id:${x}`, FD = (x) => `primary_topic.field.id:${x}`;
export const ILMU = {
  pendidikan: ['Pendidikan', 'pengajaran, pembelajaran, kurikulum, keguruan, paud, education', SB('3304|3204'), ['Education'], 'education'],
  agama: ['Agama dan studi Islam', 'agama, islam, studi islam, teologi, tafsir, hadis, fikih, religion', SB('1212|1211'), ['Religion', 'Islam'], 'religion OR islam'],
  sosial: ['Sosial dan politik', 'sosial, sosiologi, politik, pemerintahan, administrasi publik, antropologi, social science', SB('3312|3320|3314|3321|3316|3303'), ['"Social Sciences"', '"Political science"', 'Sociology'], 'sociology OR politics'],
  hukum: ['Hukum', 'ilmu hukum, perundang-undangan, law', SB('3308'), ['Law'], 'law'],
  ekonomi: ['Ekonomi, bisnis, dan manajemen', 'ekonomi, bisnis, manajemen, akuntansi, keuangan, pemasaran, kewirausahaan, perbankan, economics, business', FD('14|20'), ['Commerce', 'Business', 'Economics', 'Finance'], 'economics OR business OR management'],
  bahasa: ['Bahasa dan sastra', 'bahasa, sastra, linguistik, language, literature', SB('1203|1208|3310'), ['"Language and Literature"', 'Philology'], 'language OR literature'],
  budaya: ['Sejarah, seni, dan budaya', 'sejarah, seni, budaya, kebudayaan, arkeologi, musik, history, art, culture', SB('1202|1213|1204|1210|1209|3316|3314'), ['History', 'Arts', 'Music', 'Anthropology'], 'history OR art OR culture'],
  psikologi: ['Psikologi', 'konseling, psychology', FD('32'), ['Psychology'], 'psychology'],
  komunikasi: ['Komunikasi, perpustakaan, dan informasi', 'komunikasi, media, jurnalistik, perpustakaan, ilmu perpustakaan, informasi, kearsipan, library, communication', SB('3315|3309'), ['Communication', '"Library science"'], 'communication OR libraries'],
  kesehatan: ['Kesehatan dan kedokteran', 'kesehatan, kedokteran, keperawatan, kebidanan, farmasi, gizi, kesehatan masyarakat, medicine, nursing, health', FD('27|29|30|35|36'), ['Medicine', 'Nursing', 'Pharmacy'], 'medicine OR health'],
  komputer: ['Komputer dan informatika', 'komputer, informatika, teknologi informasi, sistem informasi, ilmu komputer, kecerdasan buatan, computer science', FD('17'), ['"Computer science"', '"Information technology"'], 'computers'],
  teknik: ['Teknik', 'rekayasa, teknik sipil, teknik mesin, teknik elektro, arsitektur, engineering', FD('22|21|15|25'), ['Engineering', 'Architecture'], 'engineering'],
  pertanian: ['Pertanian, peternakan, dan perikanan', 'pertanian, peternakan, perikanan, perkebunan, kehutanan, agriculture', FD('11|34'), ['Agriculture', 'Forestry', 'Fisheries'], 'agriculture'],
  mipa: ['Matematika dan sains', 'matematika, statistika, sains, ipa, fisika, kimia, biologi, mathematics, science', FD('26|31|16|13'), ['Mathematics', 'Physics', 'Chemistry', 'Biology'], 'mathematics OR science'],
  lingkungan: ['Lingkungan dan kebumian', 'lingkungan, geografi, geologi, iklim, environment', FD('23|19'), ['"Environmental sciences"', 'Geography', 'Geology'], 'environment'],
};
/** Ketikan pengguna dicocokkan dengan bidang di atas; yang tidak dikenal dipakai sebagai kata wajib. */
export function cariBidang(t) { const k = datar(t); return k && Object.keys(ILMU).find((b) => datar(ILMU[b][0]) === k || ILMU[b][1].split(',').some((x) => datar(x) === k)) || ''; }
export const CAKUPAN = { sinta1: 'SINTA 1', sinta2: 'SINTA 2', sinta3: 'SINTA 3', sinta4: 'SINTA 4', scopus: 'Scopus', wos: 'Web of Science', internasional: 'Jurnal internasional', indonesia: 'Jurnal Indonesia', buku: 'Buku' };
// Scopus dan Web of Science: lihat pustaka-indeks.js. "internasional" memakai daftar inti CWTS (Universitas Leiden) di OpenAlex, tanpa jurnal terbitan Indonesia.
export const KETERANGAN = { internasional: 'Jurnal inti internasional menurut CWTS, Universitas Leiden. Ini bukan daftar Scopus atau Web of Science. Untuk memastikan, pakai Cek indeks di tiap hasil.' };
/** Kunci jenis untuk pencarian: SINTA digabung jadi satu permintaan, begitu juga Scopus dan WoS. Kosong berarti semua terbitan. */
const kelompok = (l) => { const s = l.map((k) => /^sinta([1-4])$/.exec(k)?.[1]).filter(Boolean), d = l.filter((k) => INDEKS[k]), o = l.filter((k) => ['internasional', 'indonesia', 'buku'].includes(k)).map((jenis) => ({ jenis })); if (s.length) o.push({ jenis: 'sinta', sinta: s }); if (d.length) o.push({ jenis: 'indeks', indeks: d }); return o.length ? o : [{ jenis: 'semua' }]; };
const LS = 'primary_location.source.';
/** Tempat resmi untuk memastikan status indeks sebuah jurnal, dicari lewat ISSN atau namanya. */
export const cekIndeks = (issn, nama) => { const k = E(issn || nama); return [['Scopus, lewat SCImago', `https://www.scimagojr.com/journalsearch.php?q=${k}`], ['Scopus, daftar resmi', 'https://www.scopus.com/sources'], ['Web of Science', `https://mjl.clarivate.com/search-results?${issn ? 'issn' : 'search'}=${k}`], ['SINTA', `https://sinta.kemdiktisaintek.go.id/journals?q=${E(nama || issn)}`]]; };
// o: { jenis, bid (baris ILMU), kata (bidang ketikan), dari, sampai, hal, signal }
const polosQ = (q) => rapi(q.replace(/[+\-=&|><!(){}[\]^"~*?:\\/]/g, ' ').replace(/\b(AND|OR|NOT)\b/g, (w) => w.toLowerCase()));
// Jenis yang bisa dicocokkan dengan daftar jurnal milik pengguna. Hasilnya disaring di perangkat ini, jadi sumber mana pun bisa dipakai.
const berdaftar = (o) => (o.jenis === 'indeks' ? o.indeks.some(adaIndeks) : o.jenis === 'sinta' && !!adaIndeks('sinta'));
const cocokDaftar = (l, o) => l.filter((x) => x?.issns.some((i) => masukIndeks(i, o)));
const OAF = 'id,doi,display_name,publication_year,type,authorships,primary_location,open_access,biblio,cited_by_count,is_retracted,abstract_inverted_index';
const SUMBER = {
  Crossref: async (q, o) => { if (berdaftar(o)) { const r = await ambil(`https://api.crossref.org/works?query.bibliographic=${E(`${q} ${o.kata || (o.bid ? o.bid[0] : '')}`.trim())}&rows=100&offset=${o.hal * 100}&filter=${E(['type:journal-article', ...(o.dari ? [`from-pub-date:${o.dari}`] : []), ...(o.sampai ? [`until-pub-date:${o.sampai}`] : [])].join(','))}&select=${CR}`, o.signal), l = r?.message?.items || []; return Object.assign(cocokDaftar(l.map(dariCrossref), o), { lagi: l.length === 100 }); }
    const f = ['type:journal-article', 'type:proceedings-article', 'type:book-chapter'], b = ['type:book', 'type:monograph', 'type:edited-book'], j = [...(o.jenis === 'buku' ? b : [...f, ...b, 'type:dissertation', 'type:report']), ...(o.dari ? [`from-pub-date:${o.dari}`] : []), ...(o.sampai ? [`until-pub-date:${o.sampai}`] : [])]; const r = await ambil(`https://api.crossref.org/works?query.bibliographic=${E(`${q} ${o.kata}`.trim())}&rows=${BANYAK}&offset=${o.hal * BANYAK}&filter=${E(j.join(','))}&select=${CR}`, o.signal); return (r?.message?.items || []).map(dariCrossref); },
  DOAJ: async (q, o) => { const s = [`(${polosQ(q)})`, o.kata && `(${polosQ(o.kata)})`, o.bid && `bibjson.subject.term:(${o.bid[3].join(' OR ')})`, (o.jenis === 'indonesia' || o.jenis === 'sinta') && 'bibjson.journal.country:ID', (o.dari || o.sampai) && `bibjson.year:[${o.dari || 1500} TO ${o.sampai || 2100}]`].filter(Boolean).join(' AND '), minta1 = (n, p) => ambil(`https://doaj.org/api/search/articles/${E(s)}?pageSize=${n}&page=${p}`, o.signal);
    if (berdaftar(o)) { let l = [], a = 0; for (let i = 1; i <= 2; i++) { const r = (await minta1(50, o.hal * 2 + i))?.results || []; a = r.length; l.push(...cocokDaftar(r.map(dariDoaj), o)); if (a < 50 || l.length >= 10) break; } return Object.assign(l, { lagi: a === 50 }); }
    const r = await minta1(BANYAK, o.hal + 1); return (r?.results || []).map(dariDoaj); },
  OpenAlex: async (q, o) => { const f = [o.dari && `from_publication_date:${o.dari}-01-01`, o.sampai && `to_publication_date:${o.sampai}-12-31`, o.jenis === 'buku' && 'type:book', o.jenis === 'indonesia' && 'language:id', o.jenis === 'internasional' && `${LS}listed_in:cwts-core,${LS}country_code:!ID,${LS}type:journal`, o.jenis === 'sinta' && `${LS}listed_in:${o.sinta.map((n) => `sinta-s${n}`).join('|')}`, o.bid && o.bid[2]].filter(Boolean), c = o.kata ? `(${polosQ(q)}) AND (${polosQ(o.kata)})` : q.replace(/,/g, ' ');
    const cari = async (n, p, l) => ((await mintaOA(`works?search=${E(c)}&per-page=${n}&page=${p}${l.length ? `&filter=${E(l.join(','))}` : ''}&select=${OAF}`, o.signal))?.results || []).map(dariOpenAlex);
    if (berdaftar(o)) {
      // satu permintaan 100 artikel, lalu disaring dengan daftar pengguna
      const l = await cari(100, o.hal + 1, o.sinta ? f : [...f, `${LS}type:journal`]), a = cocokDaftar(l, o); a.lagi = l.length === 100; if (a.length >= 8 || o.hal) return a;
      // terlalu sedikit: jurnal mana saja yang memuat topik ini, lalu hanya yang ada di daftar yang dicari
      try {
        const g = [...f.filter((x) => !x.startsWith(`${LS}listed_in:`)), o.sinta ? `${LS}country_code:ID` : `${LS}listed_in:cwts-core`], m = ((await mintaOA(`works?search=${E(c)}&filter=${E([...g, `${LS}type:journal`].join(','))}&group_by=${LS}issn&per-page=200`, o.signal))?.group_by || []).map((x) => String(x.key).replace(/^.*\//, '')).filter((i) => masukIndeks(i, o)).slice(0, 100);
        if (m.length) a.push(...cocokDaftar(await cari(50, 1, [...g, `${LS}issn:${m.join('|')}`]), o));
      } catch (e) { if (e.cancelled || !a.length) throw e; } return a;
    }
    return cari(['internasional', 'sinta'].includes(o.jenis) ? 25 : BANYAK, o.hal + 1, f); },
  'Semantic Scholar': async (q, o) => {
    const d = berdaftar(o), n = d ? 100 : BANYAK, r = await mintaS2(`query=${E(polosQ(`${q} ${o.kata || (o.bid && !BIDANG_S2[o.bid[4]] ? o.bid[4].split(' OR ')[0] : '')}`))}&limit=${n}&offset=${o.hal * n}&fields=title,abstract,year,venue,publicationVenue,journal,externalIds,authors,citationCount,openAccessPdf,publicationTypes,url${o.dari || o.sampai ? `&year=${o.dari || ''}-${o.sampai || ''}` : ''}${o.bid && BIDANG_S2[o.bid[4]] ? `&fieldsOfStudy=${E(BIDANG_S2[o.bid[4]])}` : ''}`, kunciCari('semantic'), o.signal);
    if (r.status === 401 || r.status === 403) throw new Error('tidak mengenali API key Anda'); if (r.status === 429) throw new Error('sedang penuh, coba beberapa saat lagi'); if (!r.ok) throw new Error(`menolak (${r.status})`);
    const l = ((await r.json()).data || []).map(dariS2); return Object.assign(d ? cocokDaftar(l, o) : l, { lagi: l.length === n });
  },
  CORE: async (q, o) => {
    const s = [`(${polosQ(q)})`, o.kata && `(${polosQ(o.kata)})`, o.bid && `(${[o.bid[0].split(/,| dan /)[0], ...o.bid[4].split(' OR ')].map((x) => polosQ(x).trim()).join(' OR ')})`, o.jenis === 'indonesia' && 'language.code:id', o.dari && `yearPublished>=${o.dari}`, o.sampai && `yearPublished<=${o.sampai}`].filter(Boolean).join(' AND ');
    const r = await mintaCore(`q=${E(s)}&limit=${BANYAK}&offset=${o.hal * BANYAK}&exclude=fullText`, kunciCari('core'), o.signal); if (r.http === 401 || r.http === 403) throw new Error('tidak mengenali API key Anda'); if (r.http === 429) throw new Error('sedang penuh, coba beberapa saat lagi'); if (r.http !== 200) throw new Error(`menolak (${r.http})`);
    const l = r.data?.results || []; return Object.assign(l.map(dariCore), { lagi: l.length === BANYAK });
  },
  'Europe PMC': async (q, o) => { if (o.hal) return []; const r = await ambil(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${E(q + (o.dari || o.sampai ? ` AND FIRST_PDATE:[${o.dari || 1500}-01-01 TO ${o.sampai || 2100}-12-31]` : ''))}&format=json&pageSize=25&resultType=core`, o.signal); return (r?.resultList?.result || []).map(dariPmc); },
  'Open Library': async (q, o) => { const c = [o.dari || o.sampai || o.bid || o.kata ? polosQ(`${q} ${o.kata}`) : q, o.bid && `subject:(${o.bid[4]})`, (o.dari || o.sampai) && `first_publish_year:[${o.dari || 1500} TO ${o.sampai || 2100}]`].filter(Boolean).join(' AND '), r = await ambil(`https://openlibrary.org/search.json?q=${E(c)}&limit=${BANYAK}&page=${o.hal + 1}&fields=key,title,subtitle,author_name,first_publish_year,publisher,isbn,publish_place`, o.signal); return (r?.docs || []).map(dariOL); },
};
// Nama bidang di Semantic Scholar, dicari lewat subjek Open Library di ILMU.
const BIDANG_S2 = { education: 'Education', 'sociology OR politics': 'Sociology,Political Science', law: 'Law', 'economics OR business OR management': 'Economics,Business', psychology: 'Psychology', 'medicine OR health': 'Medicine', computers: 'Computer Science', engineering: 'Engineering', agriculture: 'Agricultural and Food Sciences', environment: 'Environmental Science,Geography,Geology', 'mathematics OR science': 'Mathematics,Physics,Chemistry,Biology', 'history OR art OR culture': 'History,Art', 'language OR literature': 'Linguistics' };
// Crossref tidak mencatat bidang ilmu, jadi tidak dipakai bila bidangnya dipilih.
const sumberUntuk = (o) => (o.jenis === 'buku' ? ['Open Library', !o.bid && 'Crossref', 'OpenAlex'] : o.jenis === 'indonesia' ? ['DOAJ', 'OpenAlex', kunciCari('core') && 'CORE'] : ['internasional', 'sinta', 'indeks'].includes(o.jenis) ? ['OpenAlex', berdaftar(o) && 'DOAJ', berdaftar(o) && kunciCari('semantic') && 'Semantic Scholar'] : [o.bid === ILMU.kesehatan && 'Europe PMC', 'OpenAlex', !o.bid && 'Crossref', 'DOAJ', kunciCari('semantic') && 'Semantic Scholar', kunciCari('core') && 'CORE']).filter(Boolean);
const isbn = (s) => { const n = s.replace(/^isbn[\s:]*/i, '').replace(/[\s-]/g, ''); return /^(97[89]\d{10}|\d{9}[\dXx])$/.test(n) ? n : ''; };
/** Lengkapi hasil CORE dari Crossref sebelum disimpan: CORE sering tidak mencatat nama jurnal, volume, dan halamannya. */
export async function lengkapi(l) {
  const x = l.filter((r) => r.dari === 'CORE' && r.s.doi && !/[,|]/.test(r.s.doi)), m = new Map();
  try { for (let i = 0; i < x.length; i += 30) for (const c of (await ambil(`https://api.crossref.org/works?filter=${E(x.slice(i, i + 30).map((r) => `doi:${r.s.doi}`).join(','))}&rows=30&select=${CR}`))?.message?.items || []) { const b = dariCrossref(c); if (b) m.set(b.s.doi.toLowerCase(), b); } } catch (e) { console.info('lengkapi', e.message); }
  return l.map((r) => { const b = r.dari === 'CORE' && m.get(String(r.s.doi).toLowerCase()); return b ? { ...r, s: { ...b.s, names: penulis(b.s).length ? b.s.names : r.s.names, fields: { ...r.s.fields, ...b.s.fields } } } : r; });
}
/** Satu sumber lewat DOI. */
export async function lewatDoi(d, signal) {
  let r = null; try { r = await ambil(`https://api.crossref.org/works/${E(d)}`, signal); } catch (e) { if (e.cancelled) throw e; }
  if (r?.message) return dariCrossref(r.message); r = await ambil(`https://api.datacite.org/dois/${E(d)}`, signal); return r?.data ? dariDataCite(r.data) : null;
}
/** Cari referensi. Hasil tiap sumber digabung, yang kembar disatukan. { l, gagal: [nama: sebab] } */
export async function telusuri(q, { jenis = [], bidang = '', dari = 0, sampai = 0, hal = 0, signal } = {}) {
  q = rapi(q).slice(0, 300); const d = doi(q), i = isbn(q);
  if (d) { const x = await lewatDoi(d, signal); return { l: x ? [x] : [], gagal: [], satu: true }; }
  if (i) { // data cetakannya sendiri, supaya tahun dan penerbitnya tepat
    const r = await ambil(`https://openlibrary.org/api/books?bibkeys=ISBN:${i}&format=json&jscmd=data`, signal), b = r && Object.values(r)[0];
    return { l: b?.title ? [hasil('Open Library', 'Book', { Author: (b.authors || []).map((a) => orang(a.name)) }, { Title: [b.title, b.subtitle].filter(Boolean).join(': '), Year: /\b(1[5-9]|20)\d\d\b/.exec(b.publish_date || '')?.[0] || '', Publisher: b.publishers?.[0]?.name, City: b.publish_places?.[0]?.name, StandardNumber: i, URL: String(b.url || '').replace(/^http:/, 'https:') })] : [], gagal: [], satu: true };
  }
  if (dari && sampai && dari > sampai) [dari, sampai] = [sampai, dari];
  const kunciB = ILMU[bidang] ? bidang : cariBidang(bidang), o = { bid: ILMU[kunciB], kata: kunciB ? '' : rapi(bidang).slice(0, 80), dari, sampai, hal, signal }; await muatIndeks(); const kerja = kelompok([].concat(jenis)).flatMap((g) => sumberUntuk({ ...o, ...g }).map((k) => [k, { ...o, ...g }])), gagal = []; let batas = false;
  const jalan = ([k, x]) => SUMBER[k](q, x).catch((e) => { if (e.cancelled) throw e; if (e.batas) batas = true; gagal.push(`${k} ${e.message}`); return k === 'OpenAlex' && berdaftar(x) ? jalan(['Crossref', x]) : []; }), r = await Promise.all(kerja.map(jalan));
  if (gagal.length >= kerja.length && !r.some((x) => x.length)) throw Object.assign(new Error(`Pencarian belum berhasil: ${[...new Set(gagal)].join('; ')}.`), { batas });
  const kata = new Set(datar(q).split(' ').filter((w) => w.length > 2)), l = [];
  const masuk = (y) => { const t = +y.s.fields.Year; return !t || ((!dari || t >= dari) && (!sampai || t <= sampai)); };
  r.forEach((x) => x.filter((y) => y?.s.fields.Title && masuk(y)).forEach((y, k) => {
    const e = kembar(y.s, l.map((z) => z.s)), z = e && l.find((o) => o.s === e);
    if (z) { z.n += 0.5; if (!z.dari.includes(y.dari)) z.dari += `, ${y.dari}`; if (y.abstrak.length > z.abstrak.length) z.abstrak = y.abstrak; z.pdf ||= y.pdf; z.kutipan = Math.max(z.kutipan, y.kutipan); z.ditarik ||= y.ditarik; z.issn ||= y.issn; z.issns = [...new Set([...z.issns, ...y.issns])]; z.palsu ||= y.palsu; if (!z.indeks.length) z.indeks = y.indeks; if (z.kapital && !y.kapital) { z.s.fields.Title = y.s.fields.Title; z.kapital = false; } for (const [a, b] of Object.entries(y.s.fields)) z.s.fields[a] ||= b; if (!penulis(z.s).length) z.s.names = y.s.names; z.s.doi ||= y.s.doi; return; }
    const t = datar(`${y.s.fields.Title} ${wadah(y.s)}`), a = datar(y.abstrak), c = [...kata].reduce((s, w) => s + (t.includes(w) ? 1 : a.includes(w) ? 0.5 : 0), 0) / (kata.size || 1);
    l.push({ ...y, n: c * 2 + 1 / (k + 1) + (y.abstrak ? 0.2 : 0) });
  }));
  return { l: l.sort((a, b) => b.n - a.n), gagal: [...new Set(gagal)], batas, lagi: r.some((x) => x.lagi ?? x.length >= BANYAK) };
}
/** Situs yang tidak menyediakan pencarian terbuka, dibuka di jendela lain. */
export const SITUS_LAIN = [['Google Scholar', (q) => `https://scholar.google.com/scholar?hl=id&q=${E(q)}`], ['Garuda', (q) => `https://garuda.kemdiktisaintek.go.id/documents?select=title&q=${E(q)}`], ['Perpusnas', (q) => `https://www.google.com/search?q=${E(`site:perpusnas.go.id ${q}`)}`], ['CORE', (q) => `https://core.ac.uk/search?q=${E(q)}`], ['ERIC (pendidikan)', (q) => `https://eric.ed.gov/?q=${E(q)}`], ['PubMed (kesehatan)', (q) => `https://pubmed.ncbi.nlm.nih.gov/?term=${E(q)}`], ['BASE', (q) => `https://www.base-search.net/Search/Results?lookfor=${E(q)}`]];

/* ---------- BibTeX, RIS, CSL-JSON ---------- */
const AKSEN = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', c: '\u0327', v: '\u030c', '=': '\u0304', '.': '\u0307', u: '\u0306', H: '\u030b', k: '\u0328', r: '\u030a' }, HURUF = { ss: 'ß', o: 'ø', O: 'Ø', l: 'ł', L: 'Ł', ae: 'æ', AE: 'Æ', oe: 'œ', aa: 'å', AA: 'Å', i: 'i', j: 'j', textendash: '–', textemdash: '—', textquoteright: '’', textquoteleft: '‘' };
const latex = (s) => rapi(s.replace(/\{?\\([`'^"~=.])\s*\{?\\?([A-Za-z])\}?\}?|\{?\\([cvuHkr])\s*(?:\{\\?([A-Za-z])\}|\s([A-Za-z]))\}?/g, (m, a, x, b, y, z) => ((x || y || z) + AKSEN[a || b]).normalize('NFC')).replace(/\\(text(?:en|em)dash|textquote(?:right|left)|ss|ae|AE|oe|aa|AA|[oOlLij])(?![A-Za-z])(?:\{\})?\s?/g, (m, k) => HURUF[k]).replace(/\\url\{([^}]*)\}/g, '$1').replace(/\\[a-zA-Z]+\s?(?=\{)/g, '').replace(/\\([&%$#_{}])/g, '\u0001$1').replace(/\$([^$]*)\$/g, '$1').replace(/(?<!\u0001)[{}]/g, '').replace(/\u0001/g, '').replace(/~/g, ' ').replace(/---/g, '—').replace(/--/g, '–'));
const BIB = { article: 'JournalArticle', book: 'Book', booklet: 'Book', inbook: 'BookSection', incollection: 'BookSection', inproceedings: 'ConferenceProceedings', conference: 'ConferenceProceedings', proceedings: 'ConferenceProceedings', phdthesis: 'Report', mastersthesis: 'Report', thesis: 'Report', techreport: 'Report', report: 'Report', online: 'InternetSite', electronic: 'InternetSite', www: 'InternetSite' };
export function bacaBib(t) {
  const out = [], teks = { jan: '1', feb: '2', mar: '3', apr: '4', may: '5', jun: '6', jul: '7', aug: '8', sep: '9', oct: '10', nov: '11', dec: '12' }; let i = 0;
  const lewat = () => { while (i < t.length && /[\s,]/.test(t[i])) i++; };
  const nilai = () => {
    let v = ''; for (;;) {
      while (/\s/.test(t[i] || '')) i++;
      if (t[i] === '{') { let d = 0; const a = i + 1; for (; i < t.length; i++) { if (t[i] === '\\') { i++; continue; } if (t[i] === '{') d++; else if (t[i] === '}' && !--d) break; } v += t.slice(a, i); i++; }
      else if (t[i] === '"') { let d = 0; const a = ++i; for (; i < t.length; i++) { if (t[i] === '\\') { i++; continue; } if (t[i] === '{') d++; else if (t[i] === '}') d--; else if (t[i] === '"' && !d) break; } v += t.slice(a, i); i++; }
      else { const m = /^[^\s,}#]+/.exec(t.slice(i, i + 200)); if (!m) return v; v += teks[m[0].toLowerCase()] ?? m[0]; i += m[0].length; }
      while (/\s/.test(t[i] || '')) i++; if (t[i] !== '#') return v; i++;
    }
  };
  while ((i = t.indexOf('@', i)) >= 0) {
    const m = /^@\s*([A-Za-z]+)\s*[{(]/.exec(t.slice(i, i + 60)); if (!m) { i++; continue; } i += m[0].length; const j = m[1].toLowerCase(); if (j === 'comment' || j === 'preamble') continue;
    if (j === 'string') { const k = /^\s*([^\s=]+)\s*=/.exec(t.slice(i, i + 200)); if (k) { i += k[0].length; teks[k[1].toLowerCase()] = nilai(); } continue; }
    const k = /^\s*([^,\s}]*)\s*,?/.exec(t.slice(i, i + 300)); i += k[0].length; const f = {};
    for (;;) { lewat(); const n = /^([A-Za-z][\w-]*)\s*=/.exec(t.slice(i, i + 80)); if (!n) { i++; break; } i += n[0].length; const v = nilai(); f[n[1].toLowerCase()] ??= v; }
    const l = (x) => latex(f[x] || ''), type = BIB[j] || (f.journal ? 'JournalArticle' : 'Misc'), nama = (x) => (f[x] ? f[x].split(/\s+and\s+/i).filter((n) => !/^others$/i.test(n.trim())).map((n) => (/^\s*\{.*\}\s*$/s.test(n) && !/^\s*\{\\/.test(n) ? { corporate: latex(n) } : orang(latex(n)))).filter(Boolean) : []);
    const tgl = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/.exec(l('date')) || [], d = doi(l('doi'));
    const isi = susun(type, { Title: l('title') + (f.subtitle ? `: ${l('subtitle')}` : ''), Year: l('year') || tgl[1], Month: l('month') || tgl[2], Day: tgl[3], Volume: l('volume'), Issue: l('number') || l('issue'), Pages: l('pages').replace(/\s*–\s*/g, '-'), Publisher: type === 'Report' ? '' : l('publisher'), Institution: type === 'Report' ? l('school') || l('institution') : '', ThesisType: { phdthesis: 'Disertasi', mastersthesis: 'Tesis' }[j] || (type === 'Report' ? l('type') : ''), City: l('address') || l('location'), Edition: l('edition').replace(/^(\d+)(st|nd|rd|th)$/i, '$1'), StandardNumber: l('isbn'), InternetSiteTitle: type === 'InternetSite' ? l('organization') : '', URL: d ? `https://doi.org/${d}` : (f.url || '').replace(/\\([_%&#~])/g, '$1').replace(/^\\url\{(.*)\}$/, '$1') || /https?:\/\/[^\s}]+/.exec(f.howpublished || '')?.[0] }, l('journal') || l('journaltitle') || l('booktitle'));
    if (isi.Title) out.push({ s: { tag: k[1], type, names: Object.fromEntries([['Author', nama('author')], ['Editor', nama('editor')]].filter(([, v]) => v.length)), fields: kosong(isi) }, abstrak: l('abstract'), catatan: l('annote') || l('annotation') || l('note'), koleksi: [] });
  }
  return out;
}
const RIS = { JOUR: 'JournalArticle', JFULL: 'JournalArticle', MGZN: 'JournalArticle', EJOUR: 'JournalArticle', BOOK: 'Book', EBOOK: 'Book', EDBOOK: 'Book', CHAP: 'BookSection', ECHAP: 'BookSection', CONF: 'ConferenceProceedings', CPAPER: 'ConferenceProceedings', THES: 'Report', RPRT: 'Report', GOVDOC: 'Report', ELEC: 'InternetSite', BLOG: 'InternetSite', WEB: 'InternetSite' };
export function bacaRis(t) {
  const out = []; let r = null, akhir = '';
  for (const b of t.replace(/^\ufeff/, '').split(/\r\n?|\n/)) {
    const m = /^([A-Z][A-Z0-9])  ?- ?(.*)$/.exec(b); if (!m) { if (r && akhir && b.trim()) r[akhir][r[akhir].length - 1] += ' ' + b.trim(); continue; }
    if (m[1] === 'TY') { r = { TY: [m[2].trim()] }; continue; } if (!r) continue;
    if (m[1] !== 'ER') { (r[akhir = m[1]] ||= []).push(m[2].trim()); continue; }
    const g = (...k) => rapi(k.map((x) => r[x]?.[0]).find(Boolean) || ''), type = RIS[r.TY[0]] || 'Misc', d = doi(g('DO')) || (r.UR || []).filter((u) => /doi\.org/.test(u)).map(doi)[0] || '', tgl = g('PY', 'Y1', 'DA').split(/[/-]/), nama = (...k) => k.flatMap((x) => r[x] || []).map(orang).filter(Boolean), au = nama('AU', 'A1');
    const isi = susun(type, { Title: g('TI', 'T1', 'CT'), Year: /\d{4}/.exec(tgl[0])?.[0] || '', Month: type === 'InternetSite' ? tgl[1] : '', Day: type === 'InternetSite' ? tgl[2] : '', Volume: g('VL'), Issue: g('IS'), Pages: halaman(g('SP'), g('EP')).replace(/\s*[–—]\s*/g, '-'), Publisher: type === 'Report' ? '' : g('PB'), Institution: type === 'Report' ? g('PB') : '', ThesisType: r.TY[0] === 'THES' ? g('M3') || 'Tesis' : '', City: g('CY', 'PP'), Edition: g('ET'), StandardNumber: /BOOK/.test(r.TY[0]) ? g('SN') : '', InternetSiteTitle: type === 'InternetSite' ? g('T2') : '', URL: d ? `https://doi.org/${d}` : g('UR', 'L1') }, g('JO', 'JF', 'T2', 'BT', 'JA', 'J2'));
    const ed = nama(...(type === 'BookSection' || type === 'ConferenceProceedings' ? ['A2', 'ED'] : ['ED'])); if (isi.Title) out.push({ s: { tag: '', type, names: { ...(au.length && { Author: au }), ...(ed.length && { Editor: ed }) }, fields: kosong(isi) }, abstrak: g('AB', 'N2'), catatan: (r.N1 || []).join('\n'), koleksi: [] }); r = null; akhir = '';
  }
  return out;
}
const CSL = { 'article-journal': 'JournalArticle', 'article-magazine': 'JournalArticle', article: 'JournalArticle', book: 'Book', chapter: 'BookSection', 'paper-conference': 'ConferenceProceedings', thesis: 'Report', report: 'Report', webpage: 'InternetSite', 'post-weblog': 'InternetSite' };
export function bacaCsl(t) {
  const j = JSON.parse(t); return (Array.isArray(j) ? j : j.items || [j]).filter((x) => x?.title).map((x) => {
    const type = CSL[x.type] || 'Misc', n = (l) => (l || []).map((p) => (p.literal ? { corporate: p.literal } : bagi([p['non-dropping-particle'], p.family].filter(Boolean).join(' '), p.given))).filter(Boolean), au = n(x.author), ed = n(x.editor), d = doi(x.DOI), dp = x.issued?.['date-parts']?.[0] || [/\d{4}/.exec(x.issued?.raw || x.issued?.literal || '')?.[0]];
    return { s: { tag: String(x['citation-key'] || ''), type, names: { ...(au.length && { Author: au }), ...(ed.length && { Editor: ed }) }, fields: kosong(susun(type, { Title: polos(x.title), Year: dp[0], Volume: x.volume, Issue: x.issue, Pages: x.page, Publisher: type === 'Report' ? '' : x.publisher, Institution: type === 'Report' ? x.publisher : '', ThesisType: type === 'Report' ? x.genre : '', City: x['publisher-place'], Edition: x.edition, StandardNumber: type === 'Book' ? x.ISBN : '', InternetSiteTitle: type === 'InternetSite' ? x['container-title'] : '', URL: d ? `https://doi.org/${d}` : x.URL }, x['container-title'])) }, abstrak: polos(x.abstract), catatan: x.note || '', koleksi: [] };
  });
}
/** Baca file dari Zotero, Mendeley, atau EndNote menurut isinya, bukan akhirannya. */
export function bacaFile(t) {
  const x = t.replace(/^\ufeff/, '').trimStart(); let l = [];
  try { l = /^[[{]/.test(x) ? bacaCsl(x) : /^TY  ?-/m.test(x) ? bacaRis(x) : /@\s*[A-Za-z]+\s*[{(]/.test(x) ? bacaBib(x) : []; } catch (e) { console.warn('impor', e); }
  if (!l.length) throw new Error('Tidak ada referensi yang bisa dibaca di file ini. Di Zotero atau Mendeley, ekspor pustaka sebagai BibTeX (.bib) atau RIS (.ris).'); return l;
}
const keBib = (s) => rapi(s).replace(/([&%$#_])/g, '\\$1').replace(/[{}]/g, '');
export const tulisBib = (l) => l.map((e) => {
  const f = e.fields, j = { JournalArticle: 'article', Book: 'book', BookSection: 'incollection', ConferenceProceedings: 'inproceedings', Report: /disertasi|dissertation|phd/i.test(f.ThesisType || '') ? 'phdthesis' : f.ThesisType ? 'mastersthesis' : 'techreport' }[e.type] || 'misc', n = (x) => (e.names?.[x] || []).map((p) => (p.corporate ? `{${keBib(p.corporate)}}` : keBib(namaBalik(p)))).join(' and ');
  const isi = { author: n('Author'), editor: n('Editor'), title: f.Title && `{${keBib(f.Title)}}`, journal: keBib(f.JournalName), booktitle: keBib(f.BookTitle || f.ConferenceName), year: keBib(f.Year), month: keBib(f.Month), volume: keBib(f.Volume), number: keBib(f.Issue), pages: keBib(f.Pages).replace(/\s*[-–]+\s*/g, '--'), publisher: keBib(f.Publisher), [j === 'techreport' ? 'institution' : 'school']: keBib(f.Institution), type: j === 'mastersthesis' ? keBib(f.ThesisType) : '', address: keBib(f.City), edition: keBib(f.Edition), isbn: keBib(f.StandardNumber), howpublished: keBib(f.PublicationTitle || f.InternetSiteTitle), doi: doiDari(e), url: doiDari(e) ? '' : f.URL, abstract: keBib(e.abstrak), annote: keBib(e.catatan) };
  return `@${j}{${e.tag.replace(/[{},\s]/g, '')},\n${Object.entries(isi).filter(([, v]) => v).map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}\n`;
}).join('\n');
export const tulisRis = (l) => l.map((e) => {
  const f = e.fields, [a, z] = String(f.Pages || '').split(/\s*[-–]+\s*/), j = { JournalArticle: 'JOUR', Book: 'BOOK', BookSection: 'CHAP', ConferenceProceedings: 'CONF', Report: f.ThesisType ? 'THES' : 'RPRT', InternetSite: 'ELEC' }[e.type] || 'GEN';
  const b = [['TY', j], ...(e.names?.Author || []).map((p) => ['AU', namaBalik(p)]), ...(e.names?.Editor || []).map((p) => [e.type === 'BookSection' ? 'A2' : 'ED', namaBalik(p)]), ['TI', f.Title], ['T2', f.JournalName || f.BookTitle || f.ConferenceName || f.PublicationTitle || f.InternetSiteTitle], ['PY', f.Year], ['VL', f.Volume], ['IS', f.Issue], ['SP', a], ['EP', z], ['PB', f.Publisher || f.Institution], ['CY', f.City], ['ET', f.Edition], ['SN', f.StandardNumber], ['M3', f.ThesisType], ['DO', doiDari(e)], ['UR', f.URL], ['AB', e.abstrak], ['N1', e.catatan], ...(e.koleksi || []).map((k) => ['KW', k])];
  return b.filter(([, v]) => rapi(v)).map(([k, v]) => `${k}  - ${rapi(v)}`).join('\r\n') + '\r\nER  - \r\n';
}).join('\r\n');

/* ---------- isi untuk asisten ---------- */
/** Dipanggil setelah data dari perangkat lain digabung. */
export const disegarkan = async () => { daftar = null; await muat(); kabar(); };
/** Satu baris yang mengenalkan entri kepada AI. */
export const baris = (e) => `[@${e.tag}] ${penulisRingkas(e).replace(' dkk.', ' et al.').replace(' dan ', ' & ')} (${e.fields?.Year || 'n.d.'}). ${rapi(e.fields?.Title).slice(0, 160)}${wadah(e) ? `. ${wadah(e).slice(0, 70)}` : ''}${e.ditarik ? ' {RETRACTED, do not cite}' : ''} {${[e.abstrak && 'abstract', e.catatan && 'notes', e.berkas && 'full text'].filter(Boolean).join(', ') || 'title only'}}`;
const isiPdf = new Map();
/** Teks lengkap dari file yang ditautkan, dibaca sekali. */
export async function teksPenuh(e, opsi) {
  if (!e.berkas) return null; if (isiPdf.has(e.berkas)) return isiPdf.get(e.berkas);
  const [{ read }, { baca }] = await Promise.all([import('./core.js'), import('./berkas-teks.js')]), { node, blob } = await read(e.berkas), r = await baca(blob, node.name, opsi); isiPdf.set(e.berkas, r); return r;
}
