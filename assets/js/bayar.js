// Pembayaran donasi di dalam ekoffice. Tagihan dibuat payhub.php di server; halaman ini tidak pernah memegang key atau secret.
import { SITUS, h, icon, state, copyText, download, toast, confirmBox } from './core.js';

const SIMPAN = 'eko-donasi', PILIHAN = [5000, 10000, 25000, 50000], MIN = 1000, MAKS = 1e7;
const rp = (n) => 'Rp' + Number(n).toLocaleString('id-ID');
const angka = (s) => Number(String(s).replace(/\D/g, '')) || 0;
let dasar; // alamat payhub.php yang siap dipakai

async function minta(base, q, body) {
  const url = `${base}payhub.php?${q}`;
  if (window.EkoHP) return (await import('./hp.js')).http(url, body);
  const r = await fetch(url, body ? { method: 'POST', body: JSON.stringify(body), cache: 'no-store' } : { cache: 'no-store' }); return { ok: r.ok, data: await r.json() };
}
/** Cari server yang sudah diatur: situs ini sendiri, lalu situs utama. Hasilnya false bila belum ada. */
export function siap() {
  return dasar ||= (async () => {
    const sini = new URL('.', location.href).href, l = window.EkoHP ? [state.prefs.upd || SITUS] : [...new Set([sini, SITUS])];
    for (const b of l) { try { const r = await minta(b, 'a=info'); if (r.ok && r.data.aktif) return b; } catch { /* tidak ada PHP atau tidak tersambung */ } }
    dasar = null; return false;
  })();
}
async function panggil(q, body) {
  const b = await siap(); if (!b) throw new Error('Pembayaran memerlukan internet. Coba lagi sebentar.');
  let r; try { r = await minta(b, q, body); } catch { throw new Error('Server donasi tidak bisa dihubungi. Periksa internet Anda.'); }
  if (!r.ok || r.data.error) throw new Error(r.data.error || 'Server donasi sedang bermasalah.'); return r.data;
}
const simpan = (t) => (t ? localStorage.setItem(SIMPAN, JSON.stringify(t)) : localStorage.removeItem(SIMPAN));
const lama = () => { try { const t = JSON.parse(localStorage.getItem(SIMPAN)); return t?.sampai > Date.now() && t.cara?.length ? t : null; } catch { return null; } };

/** QRIS sebagai kanvas, supaya bisa disimpan sebagai PNG dan dibuka dari galeri. */
async function kanvasQr(isi) {
  const { default: q } = await import('../vendor/qr.js'), c = q(0, 'M'); c.addData(isi); c.make();
  const n = c.getModuleCount(), k = 8, m = 4 * k, v = h('canvas', { width: n * k + 2 * m, height: n * k + 2 * m, role: 'img' }), g = v.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, v.width, v.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) g.fillRect(m + x * k, m + y * k, k, k);
  return v;
}

/** Tampilkan pembayaran di box. selesai() dipanggil saat pengguna menutupnya, luar(alamat) membuka halaman PayHub. */
export function tampil(box, { selesai, luar }) {
  let detak = 0, tanya = 0;
  const henti = () => { clearInterval(detak); clearTimeout(tanya); };
  const isi = (...x) => box.replaceChildren(h('div.bayar', null, ...x));

  function formulir(pesan) {
    henti();
    const n = h('input.f', { inputMode: 'numeric', autocomplete: 'off', value: '10.000', 'aria-label': 'Nominal donasi dalam rupiah' }), nama = h('input.f', { maxLength: 60, placeholder: 'Boleh dikosongkan', value: state.prefs.name || '' }), ps = h('input.f', { maxLength: 200, placeholder: 'Boleh dikosongkan' }), err = h('p.derr', { role: 'alert' }, pesan || '');
    const chip = PILIHAN.map((v) => h('button.b', { type: 'button', onclick: () => { n.value = rp(v).slice(2); tandai(); } }, rp(v)));
    const tandai = () => chip.forEach((c, i) => { const on = PILIHAN[i] === angka(n.value); c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
    n.addEventListener('input', () => { const v = angka(n.value); n.value = v ? v.toLocaleString('id-ID') : ''; tandai(); });
    const go = h('button.b.emas', { type: 'submit' }, icon('heart', 17), 'Lanjut ke pembayaran');
    isi(h('form', { onsubmit: async (e) => {
      e.preventDefault(); const v = angka(n.value); if (v < MIN || v > MAKS) { err.textContent = `Isi nominal antara ${rp(MIN)} dan ${rp(MAKS)}.`; return n.focus(); }
      go.disabled = true; err.textContent = ''; go.lastChild.textContent = 'Menyiapkan…';
      try { const t = await panggil('a=buat', { nominal: v, nama: nama.value, pesan: ps.value }); t.sampai = Date.now() + t.detik * 1000; t.status = 'pending'; if (!t.cara.length) throw new Error('Belum ada cara pembayaran yang aktif.'); simpan(t); if (box.isConnected) tagihan(t); }
      catch (x) { err.textContent = x.message; go.disabled = false; go.lastChild.textContent = 'Lanjut ke pembayaran'; }
    } }, h('h1', null, 'Dukung ekoffice'), h('p.mut', null, 'Bayar lewat QRIS atau transfer bank, langsung di sini.'), h('div.pilih', { role: 'group', 'aria-label': 'Pilihan nominal' }, chip),
    h('label', null, 'Nominal (Rp)', n), h('div.dua', null, h('label', null, 'Nama', nama), h('label', null, 'Pesan', ps)), err, go));
    tandai();
  }

  function tagihan(t) {
    henti();
    const s = rp(t.total), p = t.unik > 0 ? s.length - 3 : s.length, sisa = h('b'), st = h('p.stat', { role: 'status' }), cara = h('div.cara'), tab = h('div.seg', { role: 'group', 'aria-label': 'Cara membayar' });
    const sudah = h('button.b', { type: 'button', onclick: async () => { sudah.disabled = true; try { status((await panggil('a=kirim', { id: t.id })).status); toast('Pengelola sudah diberi tahu. Terima kasih.'); } catch (x) { sudah.disabled = false; toast(x.message, { error: true }); } } }, icon('check', 16), 'Saya sudah bayar');
    const pilih = (i) => {
      const c = t.cara[i]; [...tab.children].forEach((b, k) => b.classList.toggle('on', k === i));
      if (c.jenis === 'bank') return cara.replaceChildren(h('dl.info', null, h('dt', null, 'Bank'), h('dd', null, c.nama), h('dt', null, 'Nomor rekening'), h('dd', null, h('b', null, c.isi), ' ', h('button.b', { type: 'button', onclick: () => copyText(c.isi.replace(/\D/g, '')) }, icon('copy', 15), 'Salin')), h('dt', null, 'Atas nama'), h('dd', null, c.an)));
      const wadah = h('div.qris', null, h('p', null, 'Menyiapkan QR…'));
      cara.replaceChildren(wadah, h('div', null, h('b', null, c.nama), c.an && h('small', null, `a.n. ${c.an}`), h('p', null, 'Pindai dengan aplikasi e-wallet atau m-banking. Nominal sudah tercantum di QR.'), h('p.mut', null, 'Membayar dari HP ini? Simpan QR, lalu buka dari galeri di aplikasi pembayaran.'),
        h('button.b', { type: 'button', onclick: () => wadah.querySelector('canvas')?.toBlob((b) => download(b, `donasi-ekoffice-${t.total}.png`)) }, icon('download', 16), 'Simpan QR')));
      kanvasQr(c.isi).then((v) => { v.setAttribute('aria-label', `QRIS ${s}`); wadah.replaceChildren(v); }, () => wadah.replaceChildren(h('p', null, 'QR tidak bisa ditampilkan. Buka halaman PayHub di bawah.')));
    };
    function status(x) {
      if (x === 'approved') { simpan(null); return terima(t); }
      if (x === 'expired' || x === 'cancelled' || x === 'rejected') { simpan(null); return formulir(x === 'rejected' ? 'Pembayaran tidak bisa diverifikasi. Bila Anda sudah membayar, hubungi pengelola.' : x === 'expired' ? 'Waktu pembayaran habis. Silakan buat donasi baru.' : 'Tagihan dibatalkan. Silakan buat donasi baru.'); }
      if (x) { t.status = x; simpan(t); } sudah.disabled = t.status === 'submitted';
      st.textContent = t.status === 'submitted' ? 'Pengelola sudah diberi tahu. Menunggu verifikasi…' : 'Menunggu pembayaran. Status diperiksa otomatis.';
    }
    const mulai = Date.now(), periksa = async () => {
      if (!box.isConnected || !st.isConnected) return henti();
      if (!document.hidden) { try { const r = await panggil('a=status&id=' + t.id); if (!st.isConnected) return; status(r.status); if (!st.isConnected) return; } catch { /* coba lagi pada pemeriksaan berikutnya */ } }
      tanya = setTimeout(periksa, Date.now() - mulai < 6e5 ? 5000 : 15000);
    };
    const hitung = () => { const d = Math.max(0, Math.round((t.sampai - Date.now()) / 1000)); if (!st.isConnected) return henti(); sisa.textContent = d >= 3600 ? `${Math.floor(d / 3600)} jam ${Math.floor(d % 3600 / 60)} menit` : `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`; if (!d) status('expired'); };
    if (t.cara.length > 1) tab.append(...t.cara.map((c, i) => h('button', { type: 'button', onclick: () => pilih(i) }, c.jenis === 'qris' ? `QRIS ${c.nama.replace(/^QRIS\s*/i, '')}` : c.nama)));
    isi(h('div.total', null, h('span', null, 'Bayar tepat sebesar'), h('strong', null, s.slice(0, p), p < s.length && h('mark', null, s.slice(p))), h('button.b', { type: 'button', onclick: () => copyText(String(t.total)) }, icon('copy', 15), 'Salin nominal')),
      t.unik > 0 && h('p.mut', null, 'Tiga angka terakhir adalah kode unik supaya donasi Anda dikenali otomatis. Jangan dibulatkan.'), tab, cara, st,
      h('div.srow.wrap', null, sudah, h('button.b', { type: 'button', onclick: async () => { if (await confirmBox('Ganti nominal?', 'Tagihan ini ditinggalkan. Jangan lakukan bila Anda sudah membayar.', 'Ganti')) { simpan(null); formulir(); } } }, 'Ganti nominal')),
      h('p.mut', null, 'Berlaku ', sisa, ' lagi. Anda boleh menutup jendela ini dan kembali nanti. ', t.laman && h('button.taut', { type: 'button', onclick: () => luar(t.laman) }, 'Buka di halaman PayHub')));
    pilih(0); status(t.status); hitung(); detak = setInterval(hitung, 1000); tanya = setTimeout(periksa, 1500);
  }
  function terima(t) { henti(); isi(h('div.terima', null, icon('heart', 54), h('h1', null, 'Terima kasih!'), h('p', null, `Donasi ${rp(t.total)} sudah kami terima. Semoga menjadi amal jariyah dan membawa berkah.`), h('button.b.emas', { type: 'button', onclick: selesai }, 'Selesai'))); }

  const t = lama(); if (t) tagihan(t); else formulir();
  return henti;
}
