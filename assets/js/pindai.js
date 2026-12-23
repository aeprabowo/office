// Pindai & OCR: memotret dokumen, meluruskan, memperjelas, menyatukan menjadi PDF, dan mengambil teksnya. Semua diolah di perangkat.
import { h, btn, icon, menu, guard, oops, toast, dialog, confirmBox, field, copyText, createFile, download, pickFiles, isPhone, isTouch, read, splitExt, state, setPrefs, get } from './core.js';
import { Win, find } from './wm.js';
import { BAHASA, bacaGambar, tutup as tutupMesin } from './pindai-teks.js';

const SARING = [['warna', 'Jernih'], ['asli', 'Asli'], ['abu', 'Abu-abu'], ['hp', 'Hitam putih']], PENUH = [[0, 0], [1, 0], [1, 1], [0, 1]];
const FOTO = 3600, GAMBAR = 'image/*,.jpg,.jpeg,.png,.webp,.bmp,.heic', PDF = 'application/pdf,.pdf', SUDUT = ['kiri atas', 'kanan atas', 'kanan bawah', 'kiri bawah'];
const kanvas = (w, hh) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(hh)); return c; };
const jadiBlob = (c, t = 'image/jpeg', q = 0.88) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Memori perangkat tidak cukup untuk gambar ini.'))), t, q));
const penuh = (s) => s.every((p, i) => Math.abs(p[0] - PENUH[i][0]) < 0.003 && Math.abs(p[1] - PENUH[i][1]) < 0.003);
const cembung = (s) => s.every((p, i) => { const a = s[(i + 1) % 4], b = s[(i + 2) % 4]; return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]) > 1e-4; });
const batal = () => Object.assign(new Error('Dibatalkan'), { cancelled: true });

/* ---------- pengolah gambar di latar belakang ---------- */
class Tukang {
  constructor() { this.w = new Worker(new URL('pindai-olah.js', import.meta.url), { type: 'module' }); this.n = 0; this.t = new Map(); this.w.onmessage = ({ data: d }) => { const a = this.t.get(d.id); this.t.delete(d.id); if (d.salah) a?.[1](new Error('Gambar tidak bisa diolah: ' + d.salah)); else a?.[0](d.hasil); }; this.w.onerror = () => { for (const a of this.t.values()) a[1](new Error('Pengolah gambar tidak bisa dimuat. Muat ulang aplikasi.')); this.t.clear(); }; }
  kerja(op, c, o = {}) { const g = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height), id = ++this.n; return new Promise((ok, no) => { this.t.set(id, [ok, no]); this.w.postMessage({ id, op, px: g.data.buffer, w: c.width, h: c.height, ...o }, [g.data.buffer]); }); }
  tutup() { this.w.terminate(); for (const a of this.t.values()) a[1](batal()); this.t.clear(); }
}
const kecil = (src, w, hh, m) => { const k = Math.min(1, m / Math.max(w, hh)), c = kanvas(w * k, hh * k), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c; };
async function bukaGambar(blob) {
  try { return await createImageBitmap(blob); } catch {
    const u = URL.createObjectURL(blob), im = new Image(); im.src = u; // SVG dan jenis yang hanya dikenal elemen gambar
    try { await im.decode(); return im; } catch { throw new Error('Gambar ini tidak bisa dibaca. Foto HEIC dari iPhone perlu disimpan sebagai JPG dulu.'); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
  }
}

/* ---------- jendela ---------- */
let kini = null;
/** Buka Pindai. o: { blob, nama, teks } untuk langsung memakai gambar atau PDF; teks: langsung baca tulisannya. */
export async function buka(o = {}) {
  const ada = find('pindai'); if (ada && kini) { ada.focus(); if (o.files) await kini.masuk(o.files, o.teks); return; }
  kini = new Pindai(); if (o.files) await kini.masuk(o.files, o.teks);
}
export async function dariNode(ns, teks) { const f = []; for (const n of ns) { const { blob } = await read(n.id, { open: true }); f.push(new File([blob], n.name, { type: blob.type })); } return buka({ files: f, teks }); }

class Pindai {
  constructor() {
    this.hal = []; this.tukang = new Tukang(); this.antre = Promise.resolve(); this.lang = state.prefs.ocrBahasa || 'ind+eng'; this.kertas = state.prefs.pindaiKertas || 'auto'; this.saring = state.prefs.pindaiSaring || 'warna'; this.nama = ''; this.tersimpan = true;
    this.win = new Win({ title: 'Pindai & OCR', icon: 'scan-text', color: '#2d6a8f', w: 1000, h: 700, key: 'pindai' });
    this.isi = this.win.body.appendChild(h('div.pdx'));
    this.win.onclose = () => this.usai(); this.win.onback = () => this.mundur();
    this.isi.ondragover = (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); } };
    this.isi.ondrop = guard(async (e) => { const f = [...e.dataTransfer.files]; if (!f.length) return; e.preventDefault(); e.stopPropagation(); await this.masuk(f); });
    this.isi.onpaste = guard(async (e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); await this.masuk(f); } }); this.isi.tabIndex = -1;
    this.awal();
  }
  async usai() {
    if (this.hal.length && !this.tersimpan && !await confirmBox('Tutup tanpa menyimpan?', `${this.hal.length} halaman hasil pindai belum disimpan dan akan hilang.`, 'Tutup', true)) return false;
    this.matiKamera(); this.putus?.abort(); this.tukang.tutup(); tutupMesin(); this.hal.forEach((p) => this.lepas(p)); kini = null; return true;
  }
  mundur() { if (this.kembali) { this.kembali(); return true; } return false; }
  tampil(el, kembali = null) { this.matiKamera(); this.kembali = kembali; this.isi.replaceChildren(el); return el; }
  lepas(p) { for (const u of [p.urlKecil, p.urlHasil, p.urlFoto]) if (u) URL.revokeObjectURL(u); }

  /* ---------- layar awal ---------- */
  awal() {
    const kartu = (i, t, s, f) => h('button', { type: 'button', onclick: guard(f) }, h('i', { style: '--c:#2d6a8f' }, icon(i, 22)), h('span', null, h('b', null, t), h('small', null, s)));
    this.tampil(h('div.pdxawal', null, h('div.pdxisi', null, h('h2', null, 'Pindai dokumen dan ambil teksnya'), h('p.mut', null, 'Potret kertas dengan kamera, lalu simpan sebagai PDF atau ambil tulisannya. Semua diolah di perangkat ini, gambar tidak dikirim ke mana pun.'),
      h('div.ways', null, kartu('camera', isPhone() ? 'Potret dokumen' : 'Potret dengan kamera', 'Tepi kertas dikenali dan diluruskan otomatis. Bisa banyak halaman.', () => this.kamera()),
        kartu('image', 'Pilih foto atau gambar', 'Foto dokumen, tangkapan layar, atau hasil pemindai (JPG, PNG).', () => this.pilih(GAMBAR)),
        kartu('file-type', 'Buka PDF hasil pindai', 'Agar tulisannya bisa dicari, disalin, atau dijadikan Word.', () => this.pilih(PDF))),
      !isTouch() && h('p.pdxinfo', null, icon('info', 16), h('span', null, 'Punya pemindai (scanner) USB? Halaman web tidak bisa mengendalikannya langsung. Pindai dulu dengan aplikasi Windows ("Pemindai" atau "Faks dan Pindai Windows"), lalu buka hasilnya di sini.')))));
  }
  async pilih(jenis) { const f = await pickFiles(window.EkoHP && jenis === GAMBAR ? 'image/*' : jenis === PDF && window.EkoHP ? 'application/pdf' : jenis, true); if (f.length) await this.masuk(f); }
  /** Tambah foto, gambar, atau PDF. teks: langsung baca tulisannya. */
  async masuk(files, teks) {
    const t = toast('Mengolah gambar…', { sticky: true }), dari = this.hal.length; let gagal;
    try {
      for (const [i, f] of files.entries()) {
        if (files.length > 1) t.text(`Mengolah ${i + 1} dari ${files.length}…`);
        try { if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) await this.dariPdf(f, t); else await this.tambahFoto(f, { tangkapan: /png|gif|bmp/i.test(f.type || splitExt(f.name || '')[1]) }); } catch (e) { if (e.cancelled) return; gagal = e; }
      }
    } finally { t.close(); }
    if (gagal) oops(gagal);
    if (this.hal.length === dari) return;
    if (!this.nama && files[0].name && !/^(img|dsc|pxl|image|screenshot|whatsapp|cam|foto|\d)/i.test(files[0].name)) this.nama = splitExt(files[0].name)[0];
    this.tersimpan = false;
    if (teks) return this.teks(); this.daftar();
  }
  async tambahFoto(blob, { tangkapan } = {}) {
    const b = await bukaGambar(blob), w = b.naturalWidth || b.width, hh = b.naturalHeight || b.height, c = kecil(b, w, hh, FOTO); b.close?.();
    const p = { foto: c.width === w && /jpe?g/.test(blob.type) ? blob : await jadiBlob(c, 'image/jpeg', 0.92), w: c.width, h: c.height, putar: 0, saring: this.saring };
    const r = await this.tukang.kerja('tepi', kecil(c, c.width, c.height, 320)); // tangkapan layar dan gambar kecil bukan foto kertas: tepinya hanya dipakai bila diminta lewat Atur tepi
    if (r) p.sudut = await this.tukang.kerja('tepat', kecil(c, c.width, c.height, 1000), { sudut: r.sudut });
    else p.sudut = PENUH.map((x) => [...x]);
    p.otomatis = p.sudut.map((x) => [...x]); p.kenal = !!r; if (tangkapan || Math.max(w, hh) < 900) { p.sudut = PENUH.map((x) => [...x]); p.saring = 'asli'; }
    await this.olah(p, c); this.hal.push(p); this.tersimpan = false; return p;
  }
  /** Buat hasil dari foto: diluruskan, diputar, dan diperjelas. Dikerjakan satu per satu supaya memori HP cukup. */
  olah(p, siap) {
    const kerja = this.antre.then(async () => {
      let c = siap; if (!c) { const b = await bukaGambar(p.foto); c = kecil(b, p.w, p.h, FOTO); b.close?.(); }
      const s = p.saring, r = await this.tukang.kerja('olah', c, { sudut: p.sudut, saring: s, putar: p.putar }); c.width = 0;
      const o = kanvas(r.w, r.h); o.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.px), r.w, r.h), 0, 0); await this.jadi(p, o, r.kertas, s === 'hp');
    });
    this.antre = kerja.catch(() => {}); return kerja;
  }
  async jadi(p, c, kertas, hp) {
    const k = kecil(c, c.width, c.height, 420), blob = await jadiBlob(c, hp ? 'image/png' : 'image/jpeg'); this.lepas(p);
    Object.assign(p, { hasil: { blob, w: c.width, h: c.height, kertas, hp }, urlKecil: URL.createObjectURL(await jadiBlob(k)), urlHasil: null, urlFoto: null, kata: null, teks: null, yakin: null }); c.width = 0;
  }
  async dariPdf(f, t) {
    const J = await import('../vendor/pdf.mjs'); J.GlobalWorkerOptions.workerSrc ||= new URL('../vendor/pdf.worker.mjs', import.meta.url).href;
    let d; try { d = await J.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise; } catch (e) { throw new Error(e.name === 'PasswordException' ? 'PDF ini memakai kata sandi. Buka di Editor PDF, simpan tanpa kata sandi, lalu coba lagi.' : 'PDF ini rusak atau tidak bisa dibaca.'); }
    try {
      let ada = 0;
      for (let i = 1; i <= d.numPages; i++) {
        t.text(`Membuka halaman ${i} dari ${d.numPages}…`); const q = await d.getPage(i), v1 = q.getViewport({ scale: 1 }), v = q.getViewport({ scale: Math.min(300 / 72, 3000 / Math.max(v1.width, v1.height)) }), c = kanvas(v.width, v.height), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        await q.render({ canvasContext: x, canvas: c, viewport: v }).promise;
        const p = { pdf: f, no: i - 1, utuh: true, pt: [v1.width, v1.height], w: c.width, h: c.height, putar: 0, saring: 'asli', sudut: PENUH.map((z) => [...z]), otomatis: PENUH.map((z) => [...z]), kenal: false }, tx = (await q.getTextContent()).items.map((z) => (z.str || '') + (z.hasEOL ? '\n' : '')).join('').trim();
        await this.jadi(p, c, '', false); p.foto = p.hasil.blob; if (tx.replace(/\s/g, '').length > 40) { p.adaTeks = true; p.teks = tx; p.kata = []; ada++; } q.cleanup(); this.hal.push(p);
      }
      if (ada) toast(ada === d.numPages ? 'PDF ini sudah berisi teks, jadi tulisannya langsung diambil.' : `${ada} dari ${d.numPages} halaman sudah berisi teks. Sisanya bisa dibaca dengan OCR.`, { long: true });
    } finally { d.loadingTask.destroy(); }
  }

  /* ---------- kamera ---------- */
  async kamera() {
    const darurat = async () => { if (!isTouch()) return false; const i = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: 'display:none' }); const f = await new Promise((ok) => { i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); document.body.append(i); i.click(); }); i.remove(); if (f.length) await this.masuk(f); return true; };
    if (!navigator.mediaDevices?.getUserMedia) { if (await darurat()) return; throw new Error('Kamera hanya bisa dipakai lewat alamat https atau localhost. Pilih foto dari perangkat sebagai gantinya.'); }
    let arus;
    try { arus = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } }); } catch (e) {
      if (/NotFound|DevicesNotFound|Overconstrained/.test(e.name)) throw new Error('Tidak ada kamera di perangkat ini. Potret dengan HP, atau pilih foto yang sudah ada.');
      if (/NotReadable|TrackStart/.test(e.name)) throw new Error('Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.');
      if (/NotAllowed|Security|Permission/.test(e.name)) throw new Error(window.EkoHP ? 'Izin kamera belum diberikan. Buka Pengaturan HP, Aplikasi, ekoffice, Izin, lalu izinkan Kamera.' : 'Izin kamera ditolak. Klik ikon di sebelah kiri alamat web, izinkan Kamera, lalu coba lagi.');
      throw e;
    }
    if (!this.win.el.isConnected) { arus.getTracks().forEach((x) => x.stop()); return; }
    const vid = h('video', { autoplay: true, muted: true, playsInline: true }), garis = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), poli = garis.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'polygon')), pesan = h('div.pdxpesan', { role: 'status' }, 'Arahkan ke kertas. Usahakan seluruh tepinya terlihat.');
    const trek = arus.getVideoTracks()[0], bisa = trek.getCapabilities?.() || {}, jml = h('span'), kecilan = h('button.pdxjml', { type: 'button', hidden: true, 'aria-label': 'Selesai, lihat hasil', onclick: () => this.daftar() }, h('img', { alt: '' }), jml);
    const jepret = h('button.pdxjepret', { type: 'button', 'aria-label': 'Potret', title: 'Potret (spasi)' }), senter = bisa.torch && btn('flashlight', 'Senter', guard(async () => { senter.classList.toggle('on'); await trek.applyConstraints({ advanced: [{ torch: senter.classList.contains('on') }] }); }));
    const selesai = h('button.b.pri', { type: 'button', hidden: !this.hal.length, onclick: () => this.daftar() }, 'Selesai'), el = this.tampil(h('div.pdxkam', null, h('div.pdxvid', null, vid, garis, pesan), h('div.pdxkaki', null, h('div', null, btn('x', 'Tutup kamera', () => (this.hal.length ? this.daftar() : this.awal())), senter), jepret, h('div', null, kecilan, selesai))), () => (this.hal.length ? this.daftar() : this.awal()));
    vid.srcObject = arus; this.arus = arus; await vid.play().catch(() => {});
    const segar = () => { const n = this.hal.length; kecilan.hidden = selesai.hidden = !n; if (n) { kecilan.querySelector('img').src = this.hal.at(-1).urlKecil; jml.textContent = n; } }; segar();
    // tepi kertas ditandai langsung di layar
    let sibuk = false, hilang = 0;
    const intip = async () => {
      if (this.arus !== arus) return;
      if (!sibuk && vid.videoWidth && !document.hidden) { const r = await this.tukang.kerja('tepi', kecil(vid, vid.videoWidth, vid.videoHeight, 320)).catch(() => null); if (this.arus !== arus) return; garis.setAttribute('viewBox', `0 0 ${vid.videoWidth} ${vid.videoHeight}`); if (r) { hilang = 0; poli.setAttribute('points', r.sudut.map(([x, y]) => `${x * vid.videoWidth},${y * vid.videoHeight}`).join(' ')); pesan.textContent = 'Kertas terlihat. Tekan tombol untuk memotret.'; } else if (++hilang > 2) { poli.setAttribute('points', ''); pesan.textContent = 'Arahkan ke kertas. Usahakan seluruh tepinya terlihat.'; } }
      setTimeout(intip, 180);
    };
    intip();
    jepret.onclick = guard(async () => {
      if (sibuk || !vid.videoWidth) return; sibuk = true; jepret.disabled = true;
      try {
        pesan.textContent = 'Tahan sebentar…'; let f; el.classList.add('kilat'); setTimeout(() => el.classList.remove('kilat'), 160);
        // foto dari kamera lebih tajam daripada potongan video, tetapi tidak semua HP mendukungnya
        if (window.ImageCapture && Math.max(vid.videoWidth, vid.videoHeight) < 2900) f = await Promise.race([new ImageCapture(trek).takePhoto().catch(() => null), new Promise((ok) => setTimeout(ok, 5000, null))]);
        if (f) { const b = await createImageBitmap(f).catch(() => null); if (!b || Math.max(b.width, b.height) < Math.max(vid.videoWidth, vid.videoHeight)) f = null; b?.close(); }
        f ||= await jadiBlob(kecil(vid, vid.videoWidth, vid.videoHeight, FOTO), 'image/jpeg', 0.93); pesan.textContent = 'Mengolah foto…';
        await this.tambahFoto(f); if (this.arus === arus) { segar(); pesan.textContent = `Halaman ${this.hal.length} tersimpan. Lanjutkan ke halaman berikutnya, atau tekan Selesai.`; }
      } finally { sibuk = false; jepret.disabled = false; }
    });
    el.onkeydown = (e) => { if (e.key === ' ' && e.target === el) { e.preventDefault(); jepret.click(); } }; jepret.focus({ preventScroll: true });
    trek.onended = () => { if (this.arus === arus) { toast('Kamera berhenti.'); if (this.hal.length) this.daftar(); else this.awal(); } };
  }
  matiKamera() { const a = this.arus; this.arus = null; a?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); }

  /* ---------- daftar halaman ---------- */
  daftar() {
    if (!this.hal.length) return this.awal();
    const kisi = h('div.pdxkisi'), isi = () => {
      kisi.replaceChildren(...this.hal.map((p, i) => h('div.pdxhal', { draggable: !isTouch(), ondragstart: (e) => { this.seret = i; e.dataTransfer.effectAllowed = 'move'; }, ondragover: (e) => { if (this.seret !== undefined) e.preventDefault(); }, ondrop: (e) => { if (this.seret === undefined) return; e.preventDefault(); this.geser(this.seret, i); this.seret = undefined; isi(); }, ondragend: () => { this.seret = undefined; } },
        h('button', { type: 'button', 'aria-label': `Sunting halaman ${i + 1}`, onclick: () => this.sunting(i) }, h('img', { src: p.urlKecil, alt: '', draggable: false })), h('small', null, `${i + 1}`, p.teks !== null && h('em', { title: 'Teksnya sudah dibaca' }, icon('check', 12), 'teks')),
        btn('ellipsis-vertical', `Pilihan halaman ${i + 1}`, (e) => menu([{ label: 'Sunting', icon: 'crop', run: () => this.sunting(i) }, i > 0 && { label: 'Pindahkan ke depan', icon: 'arrow-left', run: () => { this.geser(i, i - 1); isi(); } }, i < this.hal.length - 1 && { label: 'Pindahkan ke belakang', icon: 'arrow-right', run: () => { this.geser(i, i + 1); isi(); } }, '-', { label: 'Hapus halaman', icon: 'trash-2', danger: true, run: () => this.hapus(i) }].filter(Boolean), e.currentTarget)))),
      h('button.pdxtambah', { type: 'button', onclick: (e) => this.menuTambah(e.currentTarget) }, icon('plus', 26), 'Tambah halaman'));
    };
    isi();
    this.tampil(h('div.pdxdaftar', null, h('div.pdxbar', null, h('b', null, `${this.hal.length} halaman`), h('span.sp'), h('button.b', { type: 'button', onclick: guard(() => this.teks()) }, icon('scan-text', 17), 'Ambil teks'), h('button.b.pri', { type: 'button', onclick: guard(() => this.simpanPdf()) }, icon('save', 17), 'Simpan PDF'), btn('ellipsis-vertical', 'Pilihan lain', (e) => menu([{ label: 'Simpan sebagai Word', icon: 'file-text', run: guard(() => this.simpanWord()) }, { label: 'Simpan sebagai gambar', icon: 'image-down', run: guard(() => this.simpanGambar()) }, '-', { label: 'Tampilan semua halaman', icon: 'wand-sparkles', sub: SARING.map(([k, l]) => ({ label: l, run: guard(() => this.semua(k)) })) }, { label: 'Mulai dari awal', icon: 'trash-2', danger: true, run: guard(async () => { if (this.tersimpan || await confirmBox('Buang semua halaman?', 'Hasil pindai yang belum disimpan akan hilang.', 'Buang', true)) { this.hal.forEach((p) => this.lepas(p)); this.hal = []; this.nama = ''; this.tersimpan = true; this.awal(); } }) }], e.currentTarget))), kisi));
  }
  menuTambah(el) { menu([{ label: 'Potret dengan kamera', icon: 'camera', run: guard(() => this.kamera()) }, { label: 'Pilih foto atau gambar', icon: 'image', run: guard(() => this.pilih(GAMBAR)) }, { label: 'Buka PDF hasil pindai', icon: 'file-type', run: guard(() => this.pilih(PDF)) }], el); }
  geser(a, b) { const [p] = this.hal.splice(a, 1); this.hal.splice(b, 0, p); this.tersimpan = false; }
  hapus(i) { const [p] = this.hal.splice(i, 1); this.tersimpan = !this.hal.length; toast(`Halaman ${i + 1} dihapus`, { action: 'Urungkan', run: () => { if (!kini) return; this.hal.splice(Math.min(i, this.hal.length), 0, p); this.daftar(); } }); this.daftar(); }
  async semua(k) { const t = toast('Mengolah…', { sticky: true }); try { for (const [i, p] of this.hal.entries()) { t.text(`Mengolah ${i + 1} dari ${this.hal.length}…`); if (p.saring !== k) await this.ubah(p, { saring: k }); } this.saring = k; await setPrefs({ pindaiSaring: k }); } finally { t.close(); } this.daftar(); }
  async ubah(p, o) { const lama = { sudut: p.sudut, saring: p.saring, putar: p.putar, utuh: p.utuh, adaTeks: p.adaTeks }; Object.assign(p, o, { utuh: false, adaTeks: false }); this.tersimpan = false; try { await this.olah(p); } catch (e) { Object.assign(p, lama); throw e; } }

  /* ---------- sunting satu halaman ---------- */
  sunting(i, tepi = false) {
    const p = this.hal[i], n = this.hal.length, panggung = h('div.pdxlihat'), kabar = h('div.pdxsibuk', { hidden: true }, 'Mengolah…');
    const ubah = (o) => guard(async () => { kabar.hidden = false; try { await this.ubah(p, o); if (o.saring) { this.saring = o.saring; await setPrefs({ pindaiSaring: o.saring }); } } finally { kabar.hidden = true; } if (el.isConnected) this.sunting(this.hal.indexOf(p)); })();
    const chip = SARING.map(([k, l]) => h('button', { type: 'button', class: p.saring === k ? 'on' : '', 'aria-pressed': String(p.saring === k), onclick: () => p.saring !== k && ubah({ saring: k }) }, l));
    let pakai = null;
    const el = h('div.pdxedit', null, h('div.pdxbar', null, btn('arrow-left', 'Kembali ke daftar', () => this.daftar()), h('b', null, `Halaman ${i + 1} dari ${n}`), h('span.sp'), btn('chevron-left', 'Halaman sebelumnya', () => i && this.sunting(i - 1)), btn('chevron-right', 'Halaman berikutnya', () => i < n - 1 && this.sunting(i + 1)), btn('trash-2', 'Hapus halaman', () => this.hapus(i))), panggung, kabar,
      tepi ? h('div.pdxalat', null, h('button.b', { type: 'button', onclick: () => pakai.set(p.otomatis) }, 'Otomatis'), h('button.b', { type: 'button', onclick: () => pakai.set(PENUH) }, 'Seluruh foto'), h('span.sp'), h('button.b', { type: 'button', onclick: () => this.sunting(i) }, 'Batal'), h('button.b.pri', { type: 'button', onclick: () => { if (!cembung(pakai.sudut)) return toast('Keempat titik harus membentuk kotak. Geser lagi titiknya.', { error: true }); ubah({ sudut: pakai.sudut }); } }, 'Pakai'))
        : h('div.pdxalat', null, h('button.b', { type: 'button', onclick: () => this.sunting(i, true) }, icon('crop', 17), 'Atur tepi'), h('button.b', { type: 'button', onclick: () => ubah({ putar: (p.putar + 1) % 4 }) }, icon('rotate-cw', 17), 'Putar'), h('span.sp'), h('div.seg', { role: 'group', 'aria-label': 'Tampilan' }, chip)));
    if (tepi) pakai = this.pegangan(p, panggung); else panggung.append(h('img', { src: p.urlHasil ||= URL.createObjectURL(p.hasil.blob), alt: `Halaman ${i + 1}` }), !p.kenal && penuh(p.sudut) && !p.pdf && p.saring !== 'asli' ? h('p.pdxhint', null, 'Tepi kertas tidak ditemukan. Bila perlu, tekan Atur tepi.') : '');
    this.tampil(el, () => (tepi ? this.sunting(i) : this.daftar()));
  }
  /** Empat titik sudut yang bisa digeser, dengan kaca pembesar. */
  pegangan(p, panggung) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), poli = svg.appendChild(document.createElementNS(NS, 'path')), im = h('img', { src: p.urlFoto ||= URL.createObjectURL(p.foto), alt: 'Foto asli', draggable: false }), kaca = h('canvas.pdxkaca', { width: 132, height: 132, hidden: true }), o = { sudut: p.sudut.map((x) => [...x]) };
    svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none');
    const titik = o.sudut.map((_, i) => h('button.pdxtitik', { type: 'button', 'aria-label': `Sudut ${SUDUT[i]}. Geser atau pakai tombol panah.` })), kotak = h('div.pdxfoto', { style: `aspect-ratio:${p.w}/${p.h};--r:${p.w / p.h}` }, im, svg, titik, kaca);
    const gambar = () => { poli.setAttribute('d', `M0 0H1V1H0ZM${o.sudut.map((x) => x.join(' ')).join('L')}Z`); titik.forEach((t, i) => { t.style.left = o.sudut[i][0] * 100 + '%'; t.style.top = o.sudut[i][1] * 100 + '%'; }); };
    const besar = (i) => { const [x, y] = o.sudut[i], g = kaca.getContext('2d'), s = Math.max(p.w, p.h) / 14, k = 132 / s; g.fillStyle = '#222'; g.fillRect(0, 0, 132, 132); g.drawImage(im, x * p.w - s / 2, y * p.h - s / 2, s, s, 0, 0, 132, 132); g.strokeStyle = '#19b36b'; g.lineWidth = 2; g.beginPath(); for (const j of [(i + 1) % 4, (i + 3) % 4]) { const [u, v] = o.sudut[j]; g.moveTo(66, 66); g.lineTo(66 + (u - x) * p.w * k, 66 + (v - y) * p.h * k); } g.stroke(); kaca.hidden = false; kaca.className = 'pdxkaca ' + (y < 0.4 ? 'bawah ' : '') + (x < 0.5 ? 'kanan' : ''); };
    const taruh = (i, x, y) => { o.sudut[i] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]; gambar(); besar(i); };
    titik.forEach((t, i) => {
      t.onpointerdown = (e) => { e.preventDefault(); t.focus({ preventScroll: true }); t.setPointerCapture(e.pointerId); const r = kotak.getBoundingClientRect(), dx = o.sudut[i][0] * r.width - (e.clientX - r.left), dy = o.sudut[i][1] * r.height - (e.clientY - r.top); besar(i); t.onpointermove = (ev) => taruh(i, (ev.clientX - r.left + dx) / r.width, (ev.clientY - r.top + dy) / r.height); t.onpointerup = t.onpointercancel = () => { t.onpointermove = null; kaca.hidden = true; }; };
      t.onkeydown = (e) => { const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!a) return; e.preventDefault(); const s = e.shiftKey ? 0.02 : 0.003; taruh(i, o.sudut[i][0] + a[0] * s, o.sudut[i][1] + a[1] * s); }; t.onblur = () => { kaca.hidden = true; };
    });
    o.set = (s) => { o.sudut = s.map((x) => [...x]); gambar(); }; gambar(); panggung.append(kotak); return o;
  }

  /* ---------- mengambil teks ---------- */
  /** Baca semua halaman yang belum dibaca. Hasilnya false bila dihentikan. */
  async bacaSemua(lagi) {
    const perlu = this.hal.filter((p) => !p.adaTeks && (lagi || p.teks === null)); if (!perlu.length) return true;
    const ac = this.putus = new AbortController(), bar = h('progress', { max: perlu.length, value: 0 }), ket = h('p', { role: 'status' }, 'Menyiapkan pembaca teks…'); let tutup, dihentikan = false;
    const baca = (p, i) => bacaGambar(p.hasil.blob, { lang: this.lang, w: p.hasil.w, h: p.hasil.h, signal: ac.signal, maju: (v) => { bar.value = i + v; } });
    const kotak = dialog({ title: 'Membaca teks', body: h('div.pdxproses', null, ket, bar, h('p.mut', null, 'Diolah di perangkat ini. Satu halaman penuh biasanya perlu beberapa detik.')), locked: true, buttons: [{ label: 'Hentikan', value: 'stop' }] }).then((v) => { if (v === 'stop') { dihentikan = true; ac.abort(); } });
    tutup = () => bar.closest('form')?.done('usai');
    try { for (const [i, p] of perlu.entries()) { ket.textContent = perlu.length > 1 ? `Membaca halaman ${i + 1} dari ${perlu.length}…` : 'Membaca tulisan…'; let r = await baca(p, i); if (r.yakin < 60 && await this.tegakkan(p, r.yakin, ac.signal, ket)) r = await baca(p, i); p.teks = r.teks; p.kata = r.kata; p.yakin = r.yakin; } return true; } catch (e) { if (dihentikan) return false; throw e; } finally { tutup(); await kotak; this.putus = null; }
  }
  /** Halaman yang tidak terbaca mungkin miring atau terbalik: arah lain dicoba pada gambar kecil, lalu halamannya diputar. */
  async tegakkan(p, yakin, signal, ket) {
    ket.textContent = 'Memeriksa arah halaman…'; const b = await createImageBitmap(p.hasil.blob), k = Math.min(1, 1600 / Math.max(b.width, b.height)); let best = [yakin + 15, 0];
    for (const n of [1, 3, 2]) { const w = b.width * k, hh = b.height * k, c = n === 2 ? kanvas(w, hh) : kanvas(hh, w), x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(n * Math.PI / 2); x.drawImage(b, -w / 2, -hh / 2, w, hh); const r = await bacaGambar(await jadiBlob(c), { lang: this.lang, w: c.width, h: c.height, signal }); if (r.kata.length > 2 && r.yakin > best[0]) best = [r.yakin, n]; if (best[0] > 80) break; }
    b.close(); if (!best[1]) return false; await this.ubah(p, { putar: (p.putar + best[1]) % 4 }); toast(`Halaman ${this.hal.indexOf(p) + 1} diputar supaya tegak`); return true;
  }
  async teks(ke = 0) {
    if (!this.hal.length || !await this.bacaSemua()) { this.daftar(); return; }
    const n = this.hal.length, bahasa = h('select.f', { 'aria-label': 'Bahasa tulisan' }, BAHASA.map(([v, l]) => h('option', { value: v, selected: v === this.lang }, l)));
    bahasa.onchange = guard(async () => { const lama = this.lang; if (this.disunting && !await confirmBox('Baca ulang?', 'Perubahan yang Anda ketik di teks ini akan diganti.', 'Baca ulang')) { bahasa.value = lama; return; } this.lang = bahasa.value; await setPrefs({ ocrBahasa: this.lang }); this.disunting = false; if (this.hal.some((p) => !p.adaTeks) && !await this.bacaSemua(true)) this.lang = lama; this.teks(ke); });
    const kosong = this.hal.every((p) => !p.teks.trim()), ragu = this.hal.some((p) => p.yakin !== null && p.yakin < 70 && p.teks.trim());
    const blok = this.hal.map((p, i) => { const t = h('textarea', { value: p.teks, spellcheck: false, 'aria-label': `Teks halaman ${i + 1}`, placeholder: 'Tidak ada tulisan yang terbaca di halaman ini.', oninput: () => { p.teks = t.value; this.disunting = true; this.tersimpan = false; muat(t); } }); return h('section', { 'data-i': i }, n > 1 && h('h3', null, `Halaman ${i + 1}`), h('div.pdxpasang', null, h('button', { type: 'button', 'aria-label': `Lihat halaman ${i + 1}`, onclick: () => this.perbesar(p, i) }, h('img', { src: p.urlHasil ||= URL.createObjectURL(p.hasil.blob), alt: `Halaman ${i + 1}`, loading: 'lazy' })), t)); });
    const muat = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; }, semua = () => this.hal.map((p) => p.teks.trim()).filter(Boolean).join('\n\n');
    this.tampil(h('div.pdxteks', null, h('div.pdxbar', null, btn('arrow-left', 'Kembali ke daftar', () => this.daftar()), bahasa, h('span.sp'), h('button.b', { type: 'button', onclick: guard(() => copyText(semua())) }, icon('copy', 17), 'Salin'), h('button.b.pri', { type: 'button', onclick: guard(() => this.simpanWord()) }, icon('file-text', 17), h('span', null, h('span.pdxpj', null, 'Jadikan '), 'Word')), btn('ellipsis-vertical', 'Pilihan lain', (e) => menu([{ label: 'Simpan PDF yang bisa dicari', icon: 'file-type', run: guard(() => this.simpanPdf()) }, { label: 'Simpan sebagai teks (.txt)', icon: 'notebook-text', run: guard(() => this.taruh(this.judul() + '.txt', new Blob([semua() + '\n'], { type: 'text/plain' }))) }, { label: 'Baca ulang', icon: 'rotate-cw', run: guard(async () => { await this.bacaSemua(true); this.teks(); }) }], e.currentTarget))),
      h('div.pdxgulir', null, kosong ? h('p.pdxinfo', null, icon('info', 16), h('span', null, 'Tidak ada tulisan yang terbaca. Pastikan foto terang, tidak buram, dan tegak. Bila miring atau terbalik, putar halamannya lebih dulu.')) : ragu ? h('p.pdxinfo', null, icon('info', 16), h('span', null, 'Sebagian tulisan kurang jelas, jadi hasilnya mungkin banyak yang keliru. Foto yang lebih terang dan dekat akan membantu. Tulisan tangan umumnya tidak terbaca dengan baik.')) : h('p.mut', null, 'Periksa hasilnya, terutama angka dan nama. Teks bisa diperbaiki langsung di sini.'), blok)), () => this.daftar());
    blok.forEach((b) => muat(b.querySelector('textarea'))); if (ke) blok[ke]?.scrollIntoView();
  }
  perbesar(p, i) { dialog({ title: `Halaman ${i + 1}`, wide: true, body: h('div.pdxbesar', null, h('img', { src: p.urlHasil, alt: '' })) }); }

  /* ---------- menyimpan ---------- */
  judul() { const d = new Date(), z = (v) => String(v).padStart(2, '0'); return (this.nama || `Pindai ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}`).replace(/[\\/:*?"<>|]/g, '-').trim(); }
  async taruh(nama, blob) {
    const n = await createFile(undefined, nama, blob); this.tersimpan = true;
    toast(`"${n.name}" tersimpan`, { long: true, action: 'Buka', run: guard(async () => (await import('./apps.js')).openNode((await get('info', { id: n.id })).node)) }); return n;
  }
  async simpanPdf() {
    const { KERTAS, keBentukPdf } = await import('./pindai-simpan.js'), nama = h('input.f', { value: this.judul(), maxLength: 160, autofocus: true }), kertas = h('select.f', null, Object.entries(KERTAS).map(([k, v]) => h('option', { value: k, selected: k === this.kertas }, v[0]))), cari = h('input', { type: 'checkbox', checked: state.prefs.pindaiCari !== false });
    const v = await dialog({ title: 'Simpan PDF', body: h('div', null, field('Nama file', nama), field('Ukuran kertas', kertas), h('label.ck', null, cari, h('span', null, 'Tulisannya bisa dicari dan disalin', h('br'), h('small.mut', null, 'Perlu beberapa detik per halaman untuk membaca teksnya.')))), buttons: [{ label: 'Batal' }, { label: 'Unduh', value: 'unduh' }, { label: 'Simpan', value: 'simpan', primary: true }] });
    if (!v) return; this.nama = nama.value.trim() || this.judul(); this.kertas = kertas.value; await setPrefs({ pindaiKertas: this.kertas, pindaiCari: cari.checked });
    if (cari.checked && !await this.bacaSemua()) return;
    const t = toast('Membuat PDF…', { sticky: true });
    try { const b = await keBentukPdf(this.hal.map((p) => (cari.checked ? p : { ...p, kata: null })), { kertas: this.kertas, judul: this.nama, maju: (x) => t.text(`Membuat PDF ${Math.round(x * 100)}%…`) }), f = this.judul() + '.pdf'; if (v === 'unduh') { download(b, f); this.tersimpan = true; } else await this.taruh(f, b); } finally { t.close(); }
  }
  async simpanWord() {
    if (!await this.bacaSemua()) return; const t = this.hal.map((p) => p.teks.trim()).filter(Boolean); if (!t.length) throw new Error('Tidak ada tulisan yang terbaca, jadi tidak ada yang bisa dijadikan Word.');
    const { keWord } = await import('./pindai-simpan.js'); await this.taruh(this.judul() + '.docx', await keWord(t, this.judul()));
  }
  async simpanGambar() {
    const nm = this.judul(), t = toast('Menyimpan gambar…', { sticky: true }); let n;
    try { for (const [i, p] of this.hal.entries()) n = await createFile(undefined, `${nm}${this.hal.length > 1 ? ' ' + String(i + 1).padStart(2, '0') : ''}.${p.hasil.hp ? 'png' : 'jpg'}`, p.hasil.blob); } finally { t.close(); }
    this.tersimpan = true; toast(this.hal.length > 1 ? `${this.hal.length} gambar tersimpan` : `"${n.name}" tersimpan`);
  }
}
