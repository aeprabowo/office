// Memindahkan data ke komputer atau HP lain: langsung lewat kode, atau lewat file .aep.
import { h, icon, btn, dialog, toast, download, pickFiles, copyText, size, changed, setPrefs, guard, state, promptBox } from './core.js';
import { pack, inspect, merge, now } from './store.js';

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PART = 3 * 1024 * 1024;
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => ABC[b & 31]).join('');
const pretty = (c) => c.replace(/(.{4})(?=.)/g, '$1-');
const clean = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

async function server(a, q, body) {
  let r; const hp = window.EkoHP && await import('./hp.js'), at = hp && await hp.server();
  try { r = hp ? await hp.request(at + 'api.php?' + new URLSearchParams({ a, ...q }), body) : await fetch('api.php?' + new URLSearchParams({ a, ...q }), { method: body === undefined ? 'GET' : 'POST', body: body ?? undefined, headers: { 'X-Meja': '1' }, cache: 'no-store' }); } catch { throw new Error('Server tidak terjangkau. Pakai file .aep sebagai gantinya.'); }
  if (r.ok && (a === 'get' || /json/.test(r.headers.get('Content-Type')))) return r;
  let j = {}; try { j = await r.json(); } catch { /* bukan JSON */ }
  throw new Error(j.error || 'Kirim langsung butuh PHP di server. Pakai file .aep sebagai gantinya.');
}
/** Alamat aplikasi yang bisa dibuka perangkat lain. localhost diganti IP jaringan komputer ini. */
export async function baseUrl() {
  if (window.EkoHP) return state.prefs.srv || null;
  const p = location.pathname.replace(/[^/]*$/, '');
  if (!/^(localhost|127\.|\[::1\])/.test(location.hostname)) return location.origin + p;
  try { const { ip } = await (await server('ip')).json(); if (ip) return `${location.protocol}//${ip}${location.port ? ':' + location.port : ''}${p}`; } catch { /* tanpa PHP */ }
  return null;
}
export async function qr(text) {
  const { default: q } = await import('../vendor/qr.js'), c = q(0, 'M');
  c.addData(text); c.make();
  return h('img.qr', { src: c.createDataURL(6, 12), alt: 'Kode QR' });
}

/** ns kosong: kirim semua data. */
export async function sendDialog(ns) {
  const all = !ns, { blob, count, catatan, pustaka } = await pack(ns?.map((n) => n.id));
  if (all && !count && !pustaka) throw new Error('Belum ada file untuk dipindahkan.');
  const v = await dialog({
    title: all ? 'Pindahkan semua data' : 'Kirim ke perangkat lain',
    body: h('div', null, h('p', null, `${count} file, ${size(blob.size)}. Data di perangkat ini tetap ada.${catatan ? ` ${catatan} catatan bacaan ikut terbawa.` : ''}${pustaka ? ` ${pustaka} referensi ikut terbawa.` : ''}`), h('div.ways', null,
      way('smartphone', 'Kirim langsung', 'Pindai QR atau ketik kode di perangkat lain. Keduanya harus bisa membuka alamat ekoffice yang sama jaringannya.', 'live'),
      way('download', 'Simpan sebagai file', 'Pindahkan file .aep lewat flashdisk, WhatsApp, atau email. Bisa juga jadi cadangan.', 'file'))),
  });
  if (v === 'file') { download(blob, all ? `cadangan-ekoffice-${stamp()}.aep` : `${ns[0].name.replace(/\.[^.]+$/, '')}.aep`); if (all) await setPrefs({ saved: now() }); toast('File .aep disimpan di folder unduhan'); }
  if (v === 'live') await live(blob, all);
}
const way = (ic, t, d, v) => { const b = h('button', { type: 'button', onclick: () => b.closest('form').done(v) }, icon(ic, 24), h('span', null, h('b', null, t), h('small', null, d))); return b; };

async function live(blob, all) {
  const code = newCode(), t = toast('Menyiapkan…', { sticky: true });
  try {
    for (let o = 0; o < blob.size; o += PART) { await server('put', { code, offset: o }, blob.slice(o, o + PART)); t.text(`Menyiapkan ${Math.round(Math.min(1, (o + PART) / blob.size) * 100)}%`); }
    await server('done', { code, size: blob.size }, '');
  } finally { t.close(); }
  const base = await baseUrl(), stat = h('p.mut', { role: 'status' }, 'Menunggu diterima. Kode berlaku satu jam dan hanya untuk satu kali terima.');
  let got = false, form;
  const poll = setInterval(async () => { try { if (!(await (await server('has', { code })).json()).ready) { got = true; clearInterval(poll); if (all) await setPrefs({ saved: now() }); form.closest('form')?.done(); toast('Data sudah diterima di perangkat lain'); } } catch { /* dicoba lagi */ } }, 2500);
  form = h('div.phone', null, base ? await qr(base + '#t/' + code) : '', h('div.code', null, pretty(code), btn('copy', 'Salin kode', () => copyText(pretty(code)))),
    h('p', null, 'Pindai dengan kamera perangkat tujuan, atau buka ekoffice di sana lalu pilih Pindah data, Terima, dan ketik kode ini.'), base && h('p.mut', null, base), stat);
  try { await dialog({ title: 'Terima di perangkat lain', body: form, buttons: [{ label: 'Selesai' }] }); } finally { clearInterval(poll); }
  if (!got && await dialog({ title: 'Kode ini belum dipakai', body: h('p', null, 'Batalkan pengiriman, atau biarkan kodenya berlaku sampai satu jam?'), buttons: [{ label: 'Batalkan', value: 'del' }, { label: 'Biarkan berlaku', value: 1, primary: true }] }) === 'del') await server('del', { code }, '');
}

export async function receiveCode(raw) {
  const code = clean(raw);
  if (code.length !== 12) throw new Error('Kode harus 12 huruf dan angka.');
  const t = toast('Mengambil data…', { sticky: true });
  let blob;
  try { blob = await (await server('get', { code })).blob(); } finally { t.close(); }
  if (await receiveFile(blob)) await server('del', { code }, '').catch(() => {});
}
export async function receiveFile(file) {
  const p = await inspect(file);
  const ok = await dialog({ title: 'Terima data', body: h('div', null, h('p', null, `Paket ini berisi ${p.files} file${p.pustaka.item.length ? ` dan ${p.pustaka.item.length} referensi` : ''} (${size(file.size)}).`), h('p.mut', null, 'Isinya digabung dengan data di perangkat ini. File yang sama tidak digandakan. Bila isinya berbeda, yang terbaru dipakai dan yang lain masuk Riwayat versi.')), buttons: [{ label: 'Batal' }, { label: 'Terima', value: true, primary: true }] });
  if (!ok) return false;
  const t = toast('Menyimpan ke perangkat ini…', { sticky: true });
  let r;
  try { r = await merge(p); } finally { t.close(); }
  keep(); changed(); if (Object.keys(p.indeks).length) await import('./pustaka-indeks.js').then((m) => m.muatIndeks(true)).catch(console.error); if (p.pustaka.item.length) await import('./pustaka-data.js').then((m) => m.disegarkan()).catch(console.error);
  toast([r.added && `${r.added} file baru`, r.updated && `${r.updated} diperbarui`, r.kept && `${r.kept} versi lama disimpan di riwayat`].filter(Boolean).join(', ') || 'Semua file sudah sama, tidak ada yang berubah');
  return true;
}
/** Pindah ke alamat web baru: data dikirim langsung antar jendela di perangkat ini, tanpa server. */
export async function moveAddress() {
  const v = await promptBox('Alamat ekoffice yang baru', 'https://', 'Lanjut'); if (!v) return;
  let u; try { u = new URL(v); } catch { throw new Error('Alamat tidak lengkap. Contoh: https://namasitus.com/office/'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Alamat harus diawali https:// atau http://');
  if (u.origin === location.origin) throw new Error('Alamat ini masih di situs yang sama, jadi datanya sudah ikut. Tidak perlu dipindahkan.');
  const { blob, count, pustaka } = await pack(); if (!count && !pustaka) throw new Error('Belum ada file untuk dipindahkan.');
  if (!await dialog({ title: 'Kirim data ke alamat baru?', body: h('div', null, h('p', null, `${count} file (${size(blob.size)}) akan dikirim ke:`), h('p', null, h('b', null, u.origin + u.pathname)), h('p.mut', null, 'Pastikan ini alamat ekoffice Anda sendiri. Data di alamat ini tetap ada. Pengaturan AI diisi ulang di alamat baru.')), buttons: [{ label: 'Batal' }, { label: 'Kirim', value: true, primary: true }] })) return;
  u.hash = 'pindah'; const w = window.open(u.href, '_blank'); if (!w) throw new Error('Browser menahan jendela baru. Izinkan pop-up untuk situs ini, lalu ulangi.');
  const t = toast('Menunggu halaman baru…', { sticky: true });
  await new Promise((ok, no) => {
    const end = (f, x) => { clearTimeout(late); removeEventListener('message', on); t.close(); f(x); }, late = setTimeout(() => end(no, new Error('Halaman baru tidak menjawab. Pastikan ekoffice versi terbaru sudah terpasang di alamat itu, atau pakai file .aep.')), 60000);
    const on = (e) => { if (e.source !== w || e.origin !== u.origin) return; if (e.data === 'eko-siap') { clearTimeout(late); t.text('Data dikirim. Lanjutkan di jendela baru.'); (async () => { const l = []; for (let o = 0; o < blob.size; o += 32e6) l.push(await blob.slice(o, o + 32e6).arrayBuffer()); w.postMessage({ eko: l }, u.origin, l); })().catch((x) => end(no, x)); } if (e.data === 'eko-terima') { end(ok); toast('Data sudah diterima di alamat baru'); } if (e.data === 'eko-batal') end(ok); };
    addEventListener('message', on);
  });
}
/** Sisi penerima, dibuka dengan #pindah oleh alamat lama. */
export function awaitMove() {
  const o = window.opener; if (!o) return;
  addEventListener('message', async function on(e) {
    if (e.source !== o || !Array.isArray(e.data?.eko)) return; removeEventListener('message', on);
    const ok = await dialog({ title: 'Terima data dari alamat lama?', body: h('p', null, 'Pengirim: ', h('b', null, e.origin)), buttons: [{ label: 'Tolak' }, { label: 'Lanjut', value: true, primary: true }] });
    let got = false; if (ok) await guard(async () => { got = await receiveFile(new Blob(e.data.eko)); })(); o.postMessage(got ? 'eko-terima' : 'eko-batal', e.origin);
  });
  o.postMessage('eko-siap', '*'); // hanya tanda siap, tanpa data
}
/** Pindah alamat hanya untuk pengelola yang sedang masuk di kelola.php, kecuali dibuka di sana untuk semua pengguna. */
async function bolehAlamat() {
  if (window.EkoHP || !navigator.onLine) return false;
  try { const r = await fetch('kelola.php?a=menu', { cache: 'no-store' }); return r.ok && (await r.json()).alamat === true; } catch { return false; } // server tanpa PHP
}
export async function moveDialog() {
  const alamat = way('link', 'Pindah ke alamat web baru', 'Bila ekoffice pindah domain atau hosting. Dibuka di perangkat ini.', 'addr'); alamat.hidden = true; bolehAlamat().then((ya) => { alamat.hidden = !ya; });
  const v = await dialog({ title: 'Pindah data', body: h('div.ways', null, way('upload', 'Kirim dari perangkat ini', 'Semua file, Sampah, dan riwayat versi.', 'send'), way('download', 'Terima di perangkat ini', 'Dengan kode atau file .aep dari perangkat lain.', 'get'), alamat) });
  if (v === 'send') return sendDialog();
  if (v === 'addr') return moveAddress();
  if (v !== 'get') return;
  const i = h('input.f', { placeholder: 'ABCD-EFGH-JKLM', autocapitalize: 'characters', autocomplete: 'off', spellcheck: false, 'aria-label': 'Kode', autofocus: true });
  const body = h('div', null, h('p', null, 'Ketik kode yang tampil di perangkat pengirim:'), h('p', null, i), h('p.mut', null, 'Atau'), h('button.b', { type: 'button', onclick: () => body.closest('form').done('file') }, icon('folder', 16), 'Pilih file .aep'));
  const w = await dialog({ title: 'Terima data', body, buttons: [{ label: 'Batal' }, { label: 'Ambil data', primary: true, run: () => { if (clean(i.value).length !== 12) throw new Error('Kode harus 12 huruf dan angka.'); return 'code'; } }] });
  if (w === 'code') await receiveCode(i.value);
  if (w === 'file') { const [f] = await pickFiles(''); if (f) await receiveFile(f); }
}
/** Minta browser tidak menghapus data otomatis saat ruang menipis (hanya tersedia di https atau localhost). */
export const keep = () => { try { navigator.storage?.persist?.(); } catch { /* tidak didukung */ } };
/** Data hanya ada di browser ini, jadi ingatkan membuat cadangan setiap dua minggu. */
export async function remind(items) {
  const s = state.prefs, old = items.reduce((a, n) => Math.min(a, n.created), Infinity), last = Math.max(s.saved || 0, s.asked || 0);
  if (!items.length || now() - Math.max(last, old) < 14 * 86400) return;
  await setPrefs({ asked: now() });
  toast('Data Anda hanya ada di browser ini. Buat cadangan supaya aman.', { action: 'Buat cadangan', run: guard(() => sendDialog()), sticky: true });
}
