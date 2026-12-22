// Kerja bersama: mengundang orang lain ke dokumen yang terbuka, dan membuka file di perangkat sendiri yang sudah dihubungkan.
import { h, icon, btn, dialog, toast, copyText, guard, state, setPrefs, get, read, post, changed, when, menu, debounce, confirmBox, bus } from './core.js';
import { Win, find } from './wm.js';
import { KINDS, kindOf, label } from './types.js';
import { mark } from './asal.js';
import { qr } from './transfer.js';
import * as S from './sambung.js';

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', later = (ms) => new Promise((ok) => setTimeout(ok, ms));
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => ABC[b & 31]).join(''), pretty = (c) => c.replace(/(.{4})(?=.)/g, '$1-');
const clean = (s) => String(s).toUpperCase().replace(/^.*#B\//, '').replace(/[^A-Z0-9]/g, '');
/** Makin lama menunggu, makin jarang bertanya ke titik temu. */
const jarang = (t0 = Date.now()) => () => { const m = (Date.now() - t0) / 60000; return m < 10 ? 2000 : m < 30 ? 5000 : 15000; };
const orang = (key) => [...S.jalur].filter((j) => !j.tuan && j.ruang.has(key));
const batal = () => Object.assign(new Error('Dibatalkan'), { cancelled: true });

/* ---------- pemilik: membagikan dokumen yang terbuka ---------- */
const sesi = new Map(); // jendela -> sesi
async function undang(frame, role) {
  let e = frame.contentWindow.ekoBersama; if (!e) throw new Error('Tunggu sampai dokumennya terbuka, lalu coba lagi.');
  for (const t = Date.now(); Date.now() - t < 40000;) {
    let l; try { l = await e.mulai(role); } catch (x) { if (/still opening|Buka satu/.test(x.message) && Date.now() - t < 35000) { await later(400); continue; } throw x; }
    if (l) return new URL(l).hash.slice(1); if (l === undefined) throw batal();
    for (const lama = e; Date.now() - t < 40000 && (e = frame.contentWindow.ekoBersama) === lama;) await later(200); // spreadsheet dibuka ulang sebagai ruang
  }
  throw new Error('Dokumen ini belum bisa dibagikan. Coba lagi.');
}
function urai(app, hash) {
  const p = new URLSearchParams(app === 'spreadsheet' ? hash.slice(hash.indexOf('?')) : hash), n = (k) => p.get(app === 'documents' ? 'collab-' + k : k);
  return { app, server: n('server'), token: n('invite'), room: app === 'spreadsheet' ? decodeURIComponent(/^\/live\/([^?]+)/.exec(hash)[1]) : p.get(app === 'documents' ? 'collab-room' : 'board') };
}
async function mulai(win) {
  const ada = sesi.get(win); if (ada) return ada;
  S.bisa(); const o = win.bersama, u = urai(o.app, await undang(o.frame, 'editor')), s = { ...u, win, key: `${u.app}:${u.room}`, role: 'editor' };
  sesi.set(win, s); tandai(s); return s;
}
const undangan = (s) => ({ app: s.app, room: s.room, token: s.token, name: s.win.title.replace(/^● ?/, '') });
async function buatKode(s) {
  if (s.kode) return; s.kode = newCode();
  s.stop = await S.terima({ rahasia: s.kode, nama: 'undang', jarak: jarang(), gagal: (e) => { s.galat = e; S.pendengar.dispatchEvent(new Event('jalur')); }, siap(j) { if (s.selesai) return j.tutup(); j.sesi = s; j.ruang.add(s.key); toast(`${j.peer.nama} ikut mengerjakan "${undangan(s).name}"`); } });
}
async function berhenti(s, muat = true) {
  if (s.selesai) return; s.selesai = true; s.stop?.(); sesi.delete(s.win);
  try { await s.win.bersama.frame.contentWindow.ekoBersama?.henti(); } catch (e) { s.selesai = false; sesi.set(s.win, s); throw e; }
  tandai(s, false);
  setTimeout(() => { for (const j of orang(s.key)) { j.ruang.delete(s.key); if (!j.sendiri && !j.ruang.size) j.tutup(); } }, 5000); // tamu sempat menerima kabar bahwa sesinya selesai
  if (muat && s.app === 'spreadsheet') await s.win.muat();
}
const tandai = (s) => { const n = orang(s.key).length, b = s.win.bersama.tombol; b.classList.toggle('hidup', sesi.has(s.win)); b.replaceChildren(icon('users', 17), h('span', null, sesi.has(s.win) && n ? `${n + 1} orang` : 'Bersama')); };
S.pendengar.addEventListener('jalur', () => { for (const s of sesi.values()) tandai(s); });
addEventListener('beforeunload', (e) => { if ([...sesi.values()].some((s) => orang(s.key).length)) e.preventDefault(); });
/** Dipanggil sebelum jendela pemilik ditutup. false bila dibatalkan. */
export async function menutup(win) {
  const s = sesi.get(win); if (!s) return true; const l = orang(s.key);
  if (l.length && !await confirmBox('Akhiri kerja bersama?', `${l.map((j) => j.peer.nama).join(', ')} masih membuka dokumen ini. Kalau ditutup di sini, mereka tidak bisa mengubahnya lagi. Semua perubahan sudah tersimpan di perangkat ini.`, 'Tutup')) return false;
  await berhenti(s, false); return true;
}
export const bagikan = guard(async (win) => {
  if (win.bersama.tamu) return void dialog({ title: 'Kerja bersama', body: h('div', null, h('p', null, `Dokumen ini milik ${win.bersama.tamu.pemilik}. Yang Anda ubah langsung tampil dan tersimpan di sana.`), h('p.mut', null, 'Untuk menyimpan salinannya di perangkat ini, pakai menu File, lalu simpan salinan atau unduh.')), buttons: [{ label: 'Tutup', primary: true }] });
  S.bisa(); const t = toast('Menyiapkan kerja bersama…', { sticky: true }); let s; try { s = await mulai(win); await buatKode(s); } finally { t.close(); }
  const url = S.alamat() + '#b/' + s.kode, daftar = h('div.orang'), stat = h('p.mut', { role: 'status' });
  const isi = () => { const l = orang(s.key); daftar.replaceChildren(...l.map((j) => h('p', null, icon('circle-user-round', 18), j.peer.nama))); stat.textContent = s.galat ? s.galat.message : l.length ? '' : 'Menunggu orang lain bergabung.'; };
  const izin = h('select.f', { 'aria-label': 'Izin orang yang bergabung', onchange: guard(async () => { s.role = izin.value; s.token = urai(s.app, await undang(win.bersama.frame, s.role)).token; }) }, h('option', { value: 'editor', selected: s.role === 'editor' }, 'boleh mengubah'), h('option', { value: 'viewer', selected: s.role === 'viewer' }, 'hanya melihat'));
  isi(); S.pendengar.addEventListener('jalur', isi);
  const v = await dialog({ title: 'Kerjakan bersama', body: h('div.phone.undang', null, h('p', null, 'Pindai dengan kamera HP, atau buka ekoffice di perangkat lain, pilih Kerja bersama, lalu ketik kode ini.'), await qr(url), h('div.code', null, pretty(s.kode), btn('copy', 'Salin tautan', () => copyText(url))),
    h('div.srow', null, h('span', null, 'Yang bergabung'), izin), daftar, stat, h('p.mut', null, 'Semua perangkat memakai WiFi yang sama. Biarkan dokumen ini terbuka di sini selama dikerjakan bersama. Isinya dikirim langsung antar perangkat dan tidak disimpan di server.')), buttons: [{ label: 'Hentikan', value: 'henti', danger: true }, { label: 'Selesai', value: 'ok', primary: true }] });
  S.pendengar.removeEventListener('jalur', isi);
  if (v === 'henti') { await berhenti(s); toast('Kerja bersama dihentikan. Dokumen tetap tersimpan di perangkat ini.'); }
});

/* ---------- tamu: ikut mengerjakan ---------- */
const TOKEN = /^[\w.~-]{1,500}$/, RUANG = /^[\w-]{1,100}$/, JENIS = { documents: 'docx', spreadsheet: 'xlsx', whiteboard: 'papan' };
async function ikut(j, v, sambungLagi) {
  if (!S.hidup(v?.app) || !RUANG.test(v.room) || !TOKEN.test(v.token)) throw new Error('Undangan tidak bisa dibaca. Perbarui ekoffice di kedua perangkat.');
  const id = j.peer.id.replaceAll('-', ''), key = `${v.app}:${v.room}`, ada = find('tamu-' + key), server = `https://${{ documents: 'd', spreadsheet: 's', whiteboard: 'w' }[v.app]}-${id}.puter.work`;
  const pakai = (x) => { x.tuan = true; x.ruang.add(key); return x; }; pakai(j);
  S.tamu.set(key, { id, ulang: async () => pakai(await sambungLagi()) });
  if (ada) return ada.focus();
  const q = { server, invite: v.token }, hash = v.app === 'documents' ? '#' + new URLSearchParams({ 'collab-server': server, 'collab-room': v.room, 'collab-invite': v.token }) : v.app === 'spreadsheet' ? `#/live/${v.room}?${new URLSearchParams(q)}` : '';
  await (await import('./office.js')).open(v.app, null, null, false, { key: 'tamu-' + key, hash, nama: String(v.name || KINDS[JENIS[v.app]].label).slice(0, 150), pemilik: j.peer.nama, papan: v.app === 'whiteboard' && { server, room: v.room, token: v.token },
    tutup() { S.tamu.delete(key); for (const x of [...S.jalur]) if (x.ruang.delete(key) && x.tuan && !x.ruang.size) { x.tuan = false; if (!x.sendiri) x.tutup(); } } });
}
export async function gabung(raw) {
  const kode = clean(raw); if (!/^[A-HJ-NP-Z2-9]{12}$/.test(kode)) throw new Error('Kode harus 12 huruf dan angka.');
  const masuk = async (tunggu) => { const j = await S.hubungi({ rahasia: kode, tujuan: 'undang', tunggu }); return { j, v: (await j.panggil('undangan')).v }; };
  const t = toast('Menyambungkan ke perangkat lain…', { sticky: true }); let x; try { x = await masuk(25000); } finally { t.close(); }
  if (x.v.pasang) return pasangkan(x.j);
  await ikut(x.j, x.v, async () => (await masuk(12000)).j);
}
export async function ketikKode() {
  const i = h('input.f', { placeholder: 'ABCD-EFGH-JKLM', autocapitalize: 'characters', autocomplete: 'off', spellcheck: false, 'aria-label': 'Kode', autofocus: true });
  await dialog({ title: 'Masukkan kode', body: h('div', null, h('p', null, 'Ketik kode yang tampil di perangkat lain.'), i), buttons: [{ label: 'Batal' }, { label: 'Sambungkan', primary: true, run: async () => { await gabung(i.value); return true; } }] });
}

/* ---------- perangkat sendiri: dihubungkan sekali, lalu bisa saling membuka file ---------- */
const pasangan = () => state.prefs.pasangan || [];
const simpan = async (p) => { await setPrefs({ pasangan: [...pasangan().filter((x) => x.id !== p.id), p] }); mulaiPerangkat(); bus.dispatchEvent(new Event('perangkat')); };
const jadiSendiri = (j) => { j.sendiri = true; j.batas = 6e8; return j; };
let aktif = Date.now(); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { aktif = Date.now(); }, true);
const dengar = new Map(); // id perangkat -> berhenti
let giliran;
export async function mulaiPerangkat() {
  if (!pasangan().length && !dengar.size) return;
  try { S.bisa(); } catch { return; }
  await (giliran ||= new Promise((ok) => { if (!navigator.locks) return ok(); navigator.locks.request('eko-perangkat', () => { ok(); return new Promise(() => {}); }); })); // cukup satu tab yang menjawab
  const diri = await S.aku();
  for (const [id, f] of dengar) if (!pasangan().some((p) => p.id === id)) { dengar.delete(id); f(); }
  for (const p of pasangan()) if (!dengar.has(p.id)) {
    let henti = () => {}; dengar.set(p.id, () => henti());
    henti = await S.terima({ rahasia: p.kunci, nama: diri.id, jarak: () => { const m = (Date.now() - aktif) / 60000; return m < 15 ? 4000 : m < 120 ? 12000 : 30000; }, siap(j) { if (j.peer.id !== p.id || !pasangan().some((x) => x.id === p.id)) return j.tutup(); jadiSendiri(j); aktif = Date.now(); } });
    if (!dengar.has(p.id)) henti();
  }
}
async function hubungi(p, tunggu = 45000) {
  const ada = [...S.jalur].find((j) => j.sendiri && j.peer.id === p.id); if (ada) return ada;
  const j = await S.hubungi({ rahasia: p.kunci, tujuan: p.id, tunggu }); if (j.peer.id !== p.id) { j.tutup(); throw new Error('Perangkat yang menjawab bukan perangkat yang dihubungkan.'); }
  return jadiSendiri(j);
}
/** Tampilkan kode untuk menghubungkan perangkat milik sendiri. */
export async function tampilPasang() {
  S.bisa(); const kode = newCode(), url = S.alamat() + '#b/' + kode; let selesai, tutup, stop = () => {};
  const stat = h('p.mut', { role: 'status' }, 'Menunggu perangkat lain.');
  stop = await S.terima({ rahasia: kode, nama: 'undang', jarak: jarang(), gagal: (e) => { stat.textContent = e ? e.message : 'Menunggu perangkat lain.'; }, siap(j) { j.pasang = async () => { const kunci = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
    if (selesai || !await confirmBox('Hubungkan perangkat ini?', `"${j.peer.nama}" akan bisa membuka dan mengubah semua file di perangkat ini. Lanjutkan hanya kalau itu perangkat Anda sendiri.`, 'Hubungkan')) throw new Error('Perangkat itu menolak.');
    selesai = true; await simpan({ id: j.peer.id, nama: j.peer.nama, kunci }); jadiSendiri(j); tutup?.(); toast(`${j.peer.nama} sudah terhubung`); return { v: { kunci } }; }; } });
  const isi = h('div.phone', null, h('p', null, 'Di perangkat satunya, pindai kode ini dengan kamera, atau buka ekoffice, pilih Kerja bersama, lalu Masukkan kode.'), await qr(url), h('div.code', null, pretty(kode), btn('copy', 'Salin kode', () => copyText(pretty(kode)))), stat);
  tutup = () => isi.closest('form')?.done(); try { await dialog({ title: 'Hubungkan perangkat saya', body: isi, buttons: [{ label: 'Batal' }] }); } finally { stop(); }
}
async function pasangkan(j) {
  if (!await confirmBox('Hubungkan perangkat ini?', `Perangkat ini dan "${j.peer.nama}" akan bisa saling membuka dan mengubah semua file. Lanjutkan hanya kalau keduanya milik Anda.`, 'Hubungkan')) return j.tutup();
  const t = toast(`Setujui di ${j.peer.nama}…`, { sticky: true }); let r; try { r = await j.panggil('pasang', {}, null, 180000); } finally { t.close(); }
  await simpan({ id: j.peer.id, nama: j.peer.nama, kunci: r.v.kunci }); jadiSendiri(j); toast(`Terhubung dengan ${j.peer.nama}`); await bukaPerangkat();
}

/* ---------- permintaan yang dijawab untuk perangkat lain ---------- */
const milik = (j) => { if (!j.sendiri || !pasangan().some((p) => p.id === j.peer.id)) throw new Error('Perangkat ini belum dihubungkan.'); aktif = Date.now(); };
const file = async (id) => { const n = (await get('info', { id })).node; if (n.trashed || n.kind === 'folder') throw new Error('File ini sudah tidak ada di perangkat itu.'); return n; };
const singkat = (n) => ({ id: n.id, name: n.name, kind: 'file', size: n.size, updated: n.updated });
S.layani({
  async undangan(j) { if (j.pasang) return { v: { pasang: true } }; const s = j.sesi; if (!s || s.selesai) throw new Error('Kerja bersama ini sudah dihentikan.'); return { v: undangan(s) }; },
  async pasang(j) { if (!j.pasang) throw new Error('Tidak diizinkan.'); return j.pasang(); },
  async daftar(j) { milik(j); const l = (await get('list', { view: 'all' })).items.filter((n) => n.kind === 'file' && !n.to).sort((a, b) => b.updated - a.updated); return { v: l.slice(0, 1000).map(singkat) }; },
  async ambil(j, { id }) { milik(j); const n = await file(id); return { v: singkat(n), blob: new Blob([await (await read(id)).blob.arrayBuffer()]) }; },
  /** Buka file di sini juga, lalu izinkan perangkat itu ikut mengerjakannya. */
  async buka(j, { id }) {
    milik(j); const n = await file(id), app = KINDS[kindOf(n)].app; if (!S.hidup(app)) throw new Error('Jenis file ini dibuka bergantian.');
    let win = find('f' + id);
    if (!win) { await (await import('./apps.js')).openNode(n); win = find('f' + id); toast(`${j.peer.nama} membuka "${label(n)}"`, { long: true }); }
    if (!win?.bersama) throw new Error('File ini tidak bisa dibuka di perangkat itu.');
    const t = Date.now(); while (!win.bersama.frame.contentWindow?.ekoBersama && Date.now() - t < 40000) await later(250);
    const s = await (win.menyiapkan ||= mulai(win).finally(() => { win.menyiapkan = null; }));
    j.ruang.add(s.key); tandai(s); return { v: { ...undangan(s), token: s.role === 'editor' ? s.token : urai(app, await undang(win.bersama.frame, 'editor')).token } };
  },
  /** Simpan kembali file yang dibuka bergantian. */
  async tulis(j, { id, sum }, blob) {
    milik(j); const n = await file(id); if (!blob) throw new Error('Isi file kosong.');
    if (sum && await mark((await read(id)).blob) !== sum) return { v: { beda: true } };
    const win = find('f' + id); if (/^●/.test(win?.title || '')) throw new Error('File ini sedang diubah di perangkat itu.');
    await post('save', { id: n.id, force: true, data: blob }); changed(); await win?.muat?.(); return { v: {} };
  },
});
/** Tulis balik salinan file ke perangkat asalnya. Alamat: perangkat:<id perangkat>/<id file>. true bila isinya sudah berubah di sana. */
export async function kembalikan(uri, sum, blob) {
  const [id, rid] = uri.slice(10).split('/'), p = pasangan().find((x) => x.id === id); if (!p) throw new Error('perangkatnya sudah dilepas');
  return !!(await (await hubungi(p)).panggil('tulis', { id: rid, sum }, blob, 180000)).v.beda;
}

async function bukaJauh(p, n) {
  const t = toast(`Membuka dari ${p.nama}…`, { sticky: true });
  try {
    const j = await hubungi(p);
    if (S.hidup(KINDS[kindOf(n)].app)) try {
      return await ikut(j, (await j.panggil('buka', { id: n.id }, null, 90000)).v, async () => { const x = await hubungi(p, 20000); await x.panggil('buka', { id: n.id }, null, 60000); return x; });
    } catch (e) { if (!e.jauh) throw e; console.warn('Dibuka sebagai salinan', e.message); }
    const uri = `perangkat:${p.id}/${n.id}`, A = await import('./asal.js'); await A.kirimDulu(uri);
    const { v, blob } = await j.panggil('ambil', { id: n.id }, null, 300000); await A.openOuter({ name: v.name, blob: blob || new Blob([]), uri, write: true, keep: true });
    toast(`Setiap simpanan ditulis kembali ke ${p.nama}. Jangan mengubahnya di dua perangkat sekaligus.`, { long: true });
  } finally { t.close(); }
}

/* ---------- jendela Kerja bersama ---------- */
const kartu = (ic, t, d, run) => h('button', { type: 'button', onclick: guard(run) }, icon(ic, 24), h('span', null, h('b', null, t), h('small', null, d)));
export async function buka() {
  const ada = find('bersama'); if (ada) return ada.focus();
  const win = new Win({ title: 'Kerja bersama', icon: 'users', color: '#2f7d5b', w: 620, h: 620, key: 'bersama' }), isi = h('div.bsm'), utama = () => {
    win.onback = null; const l = pasangan();
    isi.replaceChildren(h('div.ways', null,
      kartu('hash', 'Masukkan kode', 'Ikut mengerjakan dokumen orang lain, atau menghubungkan perangkat.', ketikKode),
      kartu('qr-code', 'Hubungkan perangkat saya', 'Sekali saja. Sesudah itu file di laptop bisa dibuka dari HP, dan sebaliknya.', tampilPasang)),
    h('h3', null, 'Perangkat saya'), ...(l.length ? l.map((p) => h('div.prk', null, h('button.rr', { type: 'button', onclick: guard(() => jauh(p)) }, icon(/\(HP\)$/.test(p.nama) ? 'smartphone' : 'laptop', 22), h('span', null, h('b', null, p.nama), h('small', null, 'Lihat dan buka filenya'))), btn('ellipsis-vertical', 'Menu perangkat', (e) => menu([{ label: 'Lepaskan perangkat', icon: 'unlink', danger: true, run: () => lepas(p) }], e.currentTarget)))) : [h('p.mut', null, 'Belum ada perangkat yang dihubungkan.')]),
    h('h3', null, 'Mengajak orang lain'), h('p', null, 'Buka dokumen, spreadsheet, atau papan tulis, lalu tekan tombol ', h('b', null, 'Bersama'), ' di atasnya. Beberapa orang bisa mengubahnya sekaligus. Presentasi, PDF, dan file lain dikerjakan bergantian.'),
    h('p.mut', null, 'Semua perangkat memakai WiFi yang sama dan ekoffice terbuka di keduanya. Internet hanya dipakai sebentar untuk saling menemukan. Isi file dikirim langsung antar perangkat.'));
  };
  const lepas = async (p) => { if (!await confirmBox('Lepaskan perangkat?', `"${p.nama}" tidak bisa lagi membuka file di perangkat ini.`, 'Lepaskan', true)) return; await setPrefs({ pasangan: pasangan().filter((x) => x.id !== p.id) }); for (const j of [...S.jalur]) if (j.peer.id === p.id) j.tutup(); mulaiPerangkat(); utama(); };
  const jauh = async (p) => {
    win.onback = () => { utama(); return true; };
    const kepala = h('div.srow', null, btn('arrow-left', 'Kembali', utama), h('b', null, p.nama)), wadah = h('div', null, h('p.mut', null, 'Menyambungkan… Pastikan ekoffice terbuka di perangkat itu.')); isi.replaceChildren(kepala, wadah);
    let l; try { l = (await (await hubungi(p)).panggil('daftar')).v; } catch (e) { if (wadah.isConnected) wadah.replaceChildren(h('p', null, e.message), h('button.b', { type: 'button', onclick: () => jauh(p) }, icon('rotate-cw', 16), 'Coba lagi')); return; }
    const cari = h('input.f', { type: 'search', placeholder: 'Cari file', 'aria-label': 'Cari file' }), hasil = h('div'), tampil = () => { const q = cari.value.trim().toLowerCase(), m = l.filter((n) => n.name.toLowerCase().includes(q)); hasil.replaceChildren(...(m.length ? m.slice(0, 100).map((n) => { const k = KINDS[kindOf(n)]; return h('button.rr', { type: 'button', onclick: guard(() => bukaJauh(p, n)) }, h('i.fi', { style: `--c:${k.color}` }, icon(k.icon, 18)), h('span', null, h('b', null, label(n)), h('small', null, `${k.label} · diubah ${when(n.updated).toLowerCase()}`))); }) : [h('p.mut', null, l.length ? 'Tidak ada file yang cocok.' : 'Belum ada file di perangkat itu.')])); };
    cari.oninput = debounce(tampil, 150); wadah.replaceChildren(cari, hasil); tampil();
  };
  const segar = () => { if (!win.onback) utama(); }; bus.addEventListener('perangkat', segar); win.onclose = () => { bus.removeEventListener('perangkat', segar); return true; };
  win.body.append(isi); utama();
}
async function bukaPerangkat() { find('bersama')?.el.isConnected || await buka(); }
