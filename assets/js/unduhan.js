// Editor diunduh saat pertama dibuka, supaya aplikasi HP tetap kecil dan browser tidak mengambil yang tidak dipakai.
// HP: berkas disimpan aplikasi Android (Editor.java). Browser: berkas disimpan oleh sw.js begitu diambil.
// Tingkat berkas di editor/unduhan.json: 1 wajib, 2 pelengkap (font, gambar), 3 berat dan jarang dipakai (model AI, pembaca teks).
import { SITUS, h, icon, state, setPrefs, dialog, toast, guard, confirmBox, size, namaku } from './core.js';

export const NAMA = { documents: 'Dokumen', spreadsheet: 'Spreadsheet', presentation: 'Presentasi', whiteboard: 'Papan tulis', pdf: 'Editor PDF', foto: 'Editor foto', video: 'Editor video' };
const A = window.EkoHP, HP = !!A?.editor, WEB = !A && !!navigator.serviceWorker && !!window.caches, EDITOR = 'meja-editor';
const batal = () => Object.assign(new Error('batal'), { cancelled: true });
let daftar = null;

/* ---------- browser ---------- */
const isi = async () => (daftar ||= await (await fetch('editor/unduhan.json')).json());
/** Alamat berkas editor di simpanan browser, sama dengan kunciEditor di sw.js. */
const kunci = (f) => new URL(/^editor\/[a-z]+\/assets\//.test(f[0]) ? f[0] : `${f[0]}?sidik=${f[2]}`, document.baseURI).href;
const tersimpan = async () => new Set((await (await caches.open(EDITOR)).keys()).map((r) => r.url));
async function ambilWeb(app, tingkat, maju, signal) {
  const ada = await tersimpan(), l = (await isi())[app].filter((f) => f[3] <= tingkat && !ada.has(kunci(f))), total = l.reduce((n, f) => n + f[1], 0); let sudah = 0, salah = null;
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let f; !salah && (f = l.shift());) try { const r = await fetch(f[0], { signal }); if (!r.ok) throw new Error('internet'); await r.arrayBuffer(); maju?.((sudah += f[1]) / total); } catch (e) { salah ||= signal?.aborted ? batal() : new Error('internet', { cause: e }); }
  }));
  if (salah) throw salah;
}
/** { editor: { ada, total: [1, 2, 3], kurang: [1, 2, 3] } } dalam byte, atau null bila tidak bisa disimpan di sini. */
export async function keadaan() {
  if (HP) return JSON.parse(A.editor());
  if (!WEB || !navigator.serviceWorker.controller) return null;
  const s = await tersimpan(), out = {};
  for (const [app, l] of Object.entries(await isi())) {
    const o = out[app] = { ada: 0, total: [0, 0, 0], kurang: [0, 0, 0] };
    for (const [f, n, d, t] of l) { const y = s.has(kunci([f, n, d])); if (y) o.ada += n; for (let k = t - 1; k < 3; k++) { o.total[k] += n; if (!y) o.kurang[k] += n; } }
  }
  return out;
}

/* ---------- unduh ---------- */
async function ambil(app, tingkat, maju, signal) {
  if (!HP) return ambilWeb(app, tingkat, maju, signal);
  const hp = await import('./hp.js'); hp.situsEditor(state.prefs.upd || SITUS);
  return hp.ambilEditor(app, tingkat, maju, signal);
}
/** Editor yang pernah dipakai dilengkapi lagi sendiri setelah aplikasi diperbarui. */
async function pakai() { const l = state.prefs.editorPakai; if (l) return l; if (!WEB) return []; const s = [...await tersimpan()]; return Object.keys(NAMA).filter((a) => s.some((u) => u.includes(`/editor/${a}/`))); }
async function tandai(app, ya = true) { const l = await pakai(); if (l.includes(app) !== ya || !state.prefs.editorPakai) await setPrefs({ editorPakai: ya ? [...new Set([...l, app])] : l.filter((x) => x !== app) }); }

const pesan = (e) => ({ ruang: 'Ruang di HP tidak cukup. Hapus beberapa file, lalu coba lagi.', versi: 'Versi ekoffice di HP ini tidak sama dengan yang ada di server.', internet: navigator.onLine ? 'Unduhan terputus. Bagian yang sudah diunduh tidak diulang.' : 'Tidak ada internet. Editor ini perlu diunduh satu kali sebelum bisa dipakai tanpa internet.' })[e.message] || e.message;

/** Unduh dengan jendela kemajuan. Berhasil: true. Dibatalkan: galat dengan tanda cancelled. */
async function tampilkan(nama, kerja, ubah = 0) {
  for (;;) {
    const ac = new AbortController(), bar = h('progress', { max: 100, value: 0, 'aria-label': 'Kemajuan unduhan' }), ket = h('p.mut', { role: 'status' }, 'Menghubungi server…');
    const badan = h('div.pdxproses', null, h('p', null, ubah ? `Hanya bagian yang berubah yang diunduh, ${size(ubah)}. Bagian lain tetap dipakai dari HP ini.` : 'Diunduh satu kali saja. Setelah itu bisa dibuka tanpa internet.'), bar, ket);
    const kotak = dialog({ title: `${ubah ? 'Memperbarui' : 'Mengunduh'} ${nama}`, body: badan, locked: true, buttons: [{ label: 'Batal', value: 'batal' }] }).then((v) => { if (v === 'batal') ac.abort(); });
    let salah = null;
    try { await kerja((n) => { const p = Math.min(100, Math.floor(n * 100)); bar.value = p; ket.textContent = p + '%'; }, ac.signal); } catch (e) { salah = e; }
    if (ac.signal.aborted) throw batal();
    badan.closest('form').done(); await kotak; if (!salah) return true;
    console.error('unduh editor', salah); const versi = salah.message === 'versi';
    const v = await dialog({ title: `${nama} belum bisa dibuka`, body: h('p', null, pesan(salah)), buttons: [{ label: 'Tutup' }, versi ? { label: 'Perbarui ekoffice', value: 'baru', primary: true } : { label: 'Coba lagi', value: 'lagi', primary: true }] });
    if (v === 'baru') await (await import('./perbarui.js')).tawarkan();
    if (v !== 'lagi') throw batal();
  }
}

/** Pastikan sebuah editor siap dibuka. Di browser tidak menunggu, karena berkasnya diambil langsung dari server. */
export async function siap(app) {
  if (HP) {
    const k = JSON.parse(A.editor())[app]; if (k?.kurang[0]) await tampilkan(NAMA[app], (maju, signal) => ambil(app, 1, maju, signal), k.ada && (await pakai()).includes(app) ? k.kurang[0] : 0);
    await tandai(app); if (A.hemat()) setTimeout(() => latar([app]), 8000); // pelengkapnya menyusul lewat WiFi
  } else if (WEB) { await tandai(app); setTimeout(() => latar([app]), 15000); }
}

let antre = Promise.resolve();
/** Lengkapi tanpa mengganggu. Yang gagal dicoba lagi saat ekoffice dibuka berikutnya. */
function latar(l) {
  return (antre = antre.then(async () => {
    if (!navigator.onLine || (HP && !A.hemat()) || (WEB && !navigator.serviceWorker.controller)) return;
    const semua = state.prefs.editorSemua, k = await keadaan(), t = semua ? 3 : HP ? 2 : 1;
    for (const a of l) if (k[a]?.kurang[t - 1]) await ambil(a, t);
  }).catch((e) => console.info('editor', e.message)));
}
/** Dipanggil sekali saat ekoffice dibuka. */
export async function start() {
  if (!HP && !WEB) return;
  if (HP) (await import('./hp.js')).situsEditor(state.prefs.upd || SITUS); else (await navigator.serviceWorker.ready).active?.postMessage('editor');
  await latar(state.prefs.editorSemua ? Object.keys(NAMA) : await pakai());
}

async function hapus(app) {
  if (HP) return (await import('./hp.js')).hapusEditor(app);
  const c = await caches.open(EDITOR); for (const f of (await isi())[app]) await c.delete(kunci(f));
}

/** Bagian "Editor" di Pengaturan > Aplikasi. segarkan menggambar ulang tab itu. */
export async function panel(segarkan) {
  const dipakai = await pakai().catch(() => []);
  const k = await keadaan().catch((e) => { console.error(e); return null; }); if (!k) return [];
  const l = Object.keys(NAMA).filter((a) => k[a]), sisa = l.reduce((n, a) => n + k[a].kurang[2], 0), punya = l.reduce((n, a) => n + k[a].ada, 0), alat = HP ? 'HP' : 'perangkat';
  const unduh = guard(async (a) => { await tampilkan(NAMA[a], (m, s) => ambil(a, 2, m, s)); await tandai(a); segarkan(); });
  return [h('h3', null, 'Editor yang tersimpan'), h('p', null, `Editor diunduh sendiri saat pertama dibuka, supaya ${namaku()} tetap kecil. Yang tersimpan bisa dipakai tanpa internet.`),
    h('div.edl', null, l.map((a) => { const siap = !k[a].kurang[0], ubah = !siap && k[a].ada && dipakai.includes(a); return h('div.srow', null, h('span', null, NAMA[a], h('small', null, siap ? `Tersimpan, ${size(k[a].ada)}` : ubah ? `Perlu diperbarui, ${size(k[a].kurang[0])}` : 'Belum diunduh')), siap
      ? h('button.b', { 'aria-label': `Hapus ${NAMA[a]}`, onclick: guard(async () => { if (!await confirmBox(`Hapus ${NAMA[a]}?`, `File Anda tidak ikut terhapus. Editor ini diunduh lagi saat dibuka.`, 'Hapus')) return; await hapus(a); await tandai(a, false); await setPrefs({ editorSemua: false }); segarkan(); }) }, icon('trash-2', 16), 'Hapus')
      : h('button.b', { 'aria-label': `${ubah ? 'Perbarui' : 'Unduh'} ${NAMA[a]}`, onclick: () => unduh(a) }, icon('download', 16), ubah ? 'Perbarui' : 'Unduh')); })),
    sisa ? h('div.srow', null, h('button.b.pri', { onclick: guard(async () => {
      if (HP && !A.hemat() && !await confirmBox('Unduh semua editor?', 'HP ini sedang memakai data seluler. Unduhannya paling banyak ' + size(sisa) + '.', 'Unduh')) return;
      await tampilkan('semua editor', async (m, s) => { let n = 0; for (const a of l) { const b = k[a].kurang[2]; await ambil(a, 3, (x) => m((n + x * b) / sisa), s); n += b; } });
      for (const a of l) await tandai(a); await setPrefs({ editorSemua: true }); toast('Semua editor siap dipakai tanpa internet'); segarkan();
    }) }, icon('download', 16), 'Unduh semua')) : null,
    h('p.mut', null, `Memakai ${size(punya)} di ${alat} ini.` + (sisa ? ` "Unduh semua" menambah sekitar ${size(sisa)}, termasuk pembaca teks dan pengenal orang di video.` : ''))].filter(Boolean);
}
