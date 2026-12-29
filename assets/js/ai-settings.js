// Pengaturan AI: token Expert, daftar AI lain, uji sambungan.
import { appName, h, icon, btn, guard, toast, dialog, confirmBox, field } from './core.js';
import { PROVIDERS, MAX, BUY, DONATE, config, saveConfig, listModels, test, expertEntry, nameOf, biaya, KATA_BIAYA, bisaDitandai, beriIzin, utamakanGratis, alamatCloudflare, JENIS } from './ai.js';
import { masuk, jelaskan } from './ai-puter.js';
import { ujiAlat } from './ai-alat.js';
import { pilihanGambar, buatGambar, TANPA } from './ai-gambar.js';
import { FOTO, kunciFoto, simpanKunci } from './ai-cari.js';

const secret = (v, ph) => { const i = h('input.f', { type: 'password', value: v || '', placeholder: ph, autocomplete: 'off', spellcheck: false }); return [i, btn('eye', 'Lihat atau sembunyikan', () => { i.type = i.type === 'password' ? 'text' : 'password'; })]; };
const out = (url, label) => h('a.b', { href: url, target: '_blank', rel: 'noopener' }, icon('external-link', 15), label);

/** Isi tab AI. redraw dipanggil setelah pengaturan berubah. */
export function aiTab(redraw) {
  const c = config(), chatOn = c.list.some((e) => e.p === 'chat' && e.on !== false);
  const [tok, eye] = secret(c.expert, 'eak_…'), say = h('p.aisay', { role: 'status' }), bisa = h('p.aisay', { role: 'status' });
  const model = h('select.f', { 'aria-label': 'Model Expert', onchange: () => saveConfig({ model: model.value }) }, h('option', { value: '' }, 'Model: otomatis'), c.model && h('option', { value: c.model, selected: true }, c.model));
  const fillModels = async () => { const l = await listModels(expertEntry(config().expert)); model.replaceChildren(h('option', { value: '' }, 'Model: otomatis'), ...l.map((m) => h('option', { value: m, selected: m === config().model }, m))); };
  const run = (el, f) => async (e) => { const b = e.currentTarget; b.disabled = true; el.className = 'aisay'; el.textContent = 'Menghubungi…'; try { el.textContent = await f(); el.classList.add('ok'); } catch (x) { el.textContent = x.message; el.classList.add('bad'); } finally { b.disabled = false; } };
  const saveTok = () => { const v = tok.value.trim(); if (v && !v.startsWith('eak_')) throw new Error('Token Expert harus diawali "eak_".'); if (v !== config().expert) saveConfig({ expert: v, model: '' }); return v; };
  const row = (e, i) => h('div.airowset', null,
    h('input', { type: 'checkbox', checked: e.on !== false, 'aria-label': 'Aktifkan ' + nameOf(e), onchange: (x) => { const l = [...c.list]; l[i] = { ...e, on: x.target.checked }; saveConfig({ list: l }); redraw(); } }),
    h('div', null, h('b', null, nameOf(e)), h('small', null, e.p === 'chat' ? 'Dipakai langsung, AI lain dilewati' : [KATA_BIAYA[biaya(e)], e.m || 'model otomatis', PROVIDERS[e.p].free && e.url].filter(Boolean).join(' · '))),
    i > 0 && btn('arrow-up', 'Dahulukan', () => { const l = [...c.list]; l.splice(i - 1, 0, l.splice(i, 1)[0]); saveConfig({ list: l }); redraw(); }),
    e.p !== 'chat' && btn('pencil', 'Ubah', guard(async () => { if (await edit(i)) redraw(); })),
    btn('trash-2', 'Hapus', guard(async () => { if (await confirmBox('Hapus ' + nameOf(e) + '?', 'Key yang tersimpan di browser ini ikut dihapus.', 'Hapus', true)) { saveConfig({ list: c.list.filter((_, k) => k !== i) }); redraw(); } })));
  return [
    h('h3', null, 'Expert AI'), h('p.mut', null, 'Token Expert dicoba lebih dulu. Tokennya sama dengan yang dipakai di Expert Library.'),
    h('div.srow', null, tok, eye), h('div.srow', null, model, btn('rotate-ccw', 'Ambil daftar model', guard(async () => { saveTok(); await fillModels(); toast('Daftar model diperbarui'); }))),
    h('div.srow.wrap', null, h('button.b.pri', { onclick: guard(() => { saveTok(); toast(tok.value ? 'Token disimpan di browser ini' : 'Token dihapus'); redraw(); }) }, 'Simpan'), h('button.b', { onclick: run(say, async () => { const v = saveTok(); if (!v) throw new Error('Isi token Expert dulu.'); return test({ ...expertEntry(v), m: config().model }); }) }, 'Uji sambungan'), out(BUY, 'Beli token')), say,
    h('label.ck', null, h('input', { type: 'checkbox', checked: c.skip, onchange: (e) => { saveConfig({ skip: e.target.checked }); redraw(); } }), 'Jangan pakai Expert AI'),
    h('h3', null, 'AI lain'), h('p.mut', null, chatOn ? 'Mode Chat sedang aktif, jadi Expert dan AI lain dilewati.' : c.expert && !c.skip ? 'Dipakai berurutan bila Expert gagal atau tokennya habis.' : 'Dipakai berurutan dari atas sampai ada yang menjawab.'),
    h('div.ailist', null, c.list.map(row)),
    h('button.b', { disabled: c.list.length >= MAX, onclick: guard(async () => { if (await edit(-1)) redraw(); }) }, icon('plus', 16), 'Tambah AI lain'),
    ...izinTab(c, redraw),
    h('h3', null, 'Asisten di editor'), h('p.mut', null, 'Asisten di Dokumen, Spreadsheet, Presentasi, dan Papan tulis mengubah file yang sedang dibuka sesuai permintaan Anda. Uji ini memastikan AI yang aktif bisa melakukannya.'),
    h('div.srow', null, h('button.b', { type: 'button', onclick: run(bisa, async () => { saveTok(); return ujiAlat(); }) }, 'Uji kemampuan mengubah file')), bisa,
    h('p.mut', null, 'Bila AI utama gagal atau tidak mampu, AI berikutnya di daftar yang sudah diisi melanjutkan, dan jawabannya menyebut siapa yang mengerjakan. Isi permintaan ikut terkirim ke AI itu.'),
    ...gambarTab(run), ...fotoTab(redraw),
    h('h3', null, 'Pencarian referensi'), h('p.mut', null, 'API key gratis dari OpenAlex, CORE, dan Semantic Scholar menambah jatah dan sumber artikel di Referensi.'), h('div.srow.wrap', null, h('button.b', { type: 'button', onclick: guard(async () => { await (await import('./pustaka.js')).aturKunciCari(); redraw(); }) }, icon('plus', 15), 'Atur API key pencarian')),
    h('h3', null, 'Privasi'), h('p.mut', null, 'Token dan key disimpan di browser ini saja dan tidak ikut dalam file .aep maupun kirim langsung. Saat AI dipakai, permintaan dan isi file yang dibaca dikirim ke penyedia AI yang Anda pilih. Untuk isi yang rahasia, pakai AI lokal.'),
  ];
}

/** Biaya: urutan gratis dulu, dan daftar izin AI berbayar yang bisa dibatalkan. */
function izinTab(c, redraw) {
  const l = c.list.flatMap((e) => Object.keys(JENIS).filter((j) => e.izin?.[j]).map((j) => [e, j]));
  return [h('h3', null, 'Biaya dan izin'),
    h('label.ck', null, h('input', { type: 'checkbox', checked: utamakanGratis(), onchange: (e) => { saveConfig({ gratisDulu: e.target.checked }); redraw(); } }), 'Utamakan AI gratis'),
    h('p.mut', null, l.length ? 'AI ini boleh dipakai tanpa bertanya lagi:' : 'AI yang punya paket gratis langsung dipakai. AI berbayar baru dianjurkan bila yang gratis tidak bisa, dan persetujuan Anda diminta lebih dulu. Belum ada izin tetap.'),
    l.length > 0 && h('div.ailist', null, l.map(([e, j]) => h('div.airowset', null, h('div', null, h('b', null, nameOf(e)), h('small', null, `${JENIS[j]} · diizinkan ${new Date(e.izin[j]).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`)),
      h('button.b', { type: 'button', onclick: () => { beriIzin(e, j, false); toast(`Izin ${nameOf(e)} dibatalkan`); redraw(); } }, 'Batalkan'))))];
}
function gambarTab(run) {
  const l = pilihanGambar(), c = config(), say = h('p.aisay', { role: 'status' }), hasil = h('div');
  const pilih = h('select.f', { 'aria-label': 'AI untuk membuat gambar', onchange: () => saveConfig({ gambar: pilih.value }) }, h('option', { value: '' }, 'Otomatis'), ...l.map(([p, n]) => h('option', { value: p, selected: c.gambar === p }, n)), h('option', { value: '-', selected: c.gambar === '-' }, 'Jangan buat gambar'));
  return [h('h3', null, 'Membuat gambar'),
    h('p.mut', null, l.length ? 'Expert menulis, AI lain yang menggambar. Contoh: "buat gambar sampul bertema pantai". Saat diminta, Anda bisa memilih gambar yang sudah ada atau membuat yang baru. Yang gratis didahulukan, misalnya Cloudflare Workers AI dengan jatah harian. Google Gemini, OpenAI, dan xAI berbayar per gambar, jadi persetujuan Anda diminta dulu.' : TANPA),
    l.length > 0 && h('div.srow.wrap', null, pilih, h('button.b', { type: 'button', onclick: run(say, async () => { say.textContent = 'Menggambar…'; const g = await buatGambar('A simple flat illustration of a small sailing boat on a calm sea at sunrise, no text.'); hasil.replaceChildren(h('img', { src: URL.createObjectURL(g.blob), alt: 'Contoh gambar buatan AI', width: 160 })); return `${g.oleh} bisa menggambar (${g.model}).`; }) }, 'Coba buat 1 gambar')), say, hasil];
}
/** Key gratis untuk sumber foto di jendela Pilih gambar. */
function fotoTab(redraw) {
  const isi = kunciFoto();
  return [h('h3', null, 'Sumber foto'), h('p.mut', null, 'Saat memilih gambar, Wikimedia dan Flickr langsung bisa dipakai. Pexels, Pixabay, dan Unsplash juga gratis, tetapi memerlukan key milik Anda sendiri.'),
    ...Object.entries(FOTO).map(([n, x]) => { const [k, eye] = secret(isi[n], `Tempel key ${x.label}`); return field(x.label, h('div.srow.wrap', null, k, eye, h('button.b', { type: 'button', onclick: () => { simpanKunci(n, k.value.trim()); toast(k.value.trim() ? `Key ${x.label} disimpan di browser ini` : `Key ${x.label} dihapus`); redraw(); } }, 'Simpan'), out(x.site, 'Buat key'))); })];
}
/** Isi key satu penyedia dari jendela lain, tanpa membuka Pengaturan. */
export function tambahAI(p) { if (config().list.length >= MAX) throw new Error(`Daftar AI di Pengaturan sudah penuh (${MAX}). Hapus satu dulu, lalu tambahkan ${nameOf({ p })}.`); return edit(-1, p); }
async function edit(i, awal) {
  const c = config(), old = c.list[i] || {}, say = h('p.aisay', { role: 'status' }), box = h('div');
  const kind = h('select.f', { 'aria-label': 'Penyedia', onchange: () => draw() }, Object.entries(PROVIDERS).filter(([k]) => k !== 'chat' || !c.list.some((e) => e.p === 'chat')).map(([k, p]) => h('option', { value: k, selected: k === (old.p || awal) }, p.label)));
  let key, url, model, dl, tarif;
  const value = () => { const p = kind.value, P = PROVIDERS[p], e = { p, on: old.on !== false }; if (p === 'chat') return e; const k = key.value.trim(), u = (url?.value || '').trim().replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/i, '');
    if (!k && !P.optKey) throw new Error(P.masuk ? 'Masuk ke Puter dulu, atau tempel tokennya.' : 'API key belum diisi.'); if (P.akun) { const id = u.toLowerCase().match(/[0-9a-f]{32}/)?.[0]; if (!id) throw new Error('Account ID belum benar. Isinya 32 huruf dan angka, ada di dasbor Cloudflare.'); e.url = alamatCloudflare(id); } if (P.free && !/^https?:\/\/\S+$/i.test(u)) throw new Error('Isi alamat AI, misalnya http://localhost:1234/v1');
    if (k) e.k = k; if (u && !P.akun) e.url = u; if (model.value.trim()) e.m = model.value.trim(); if (tarif?.value) e.tarif = tarif.value;
    if (old.izin && e.p === old.p && e.k === old.k && (e.url || '') === (old.url || '') && e.m === old.m) e.izin = old.izin; return e; }; // key atau model lain: izinnya ditanyakan lagi
  const full = () => { const e = value(); return { ...e, url: e.url || PROVIDERS[e.p].url }; };
  const run = (f) => async (ev) => { const b = ev.currentTarget; b.disabled = true; say.className = 'aisay'; say.textContent = 'Menghubungi…'; try { say.textContent = await f(); say.classList.add('ok'); } catch (x) { say.textContent = x.message; say.classList.add('bad'); } finally { b.disabled = false; } };
  function draw() {
    const p = kind.value, P = PROVIDERS[p], same = p === old.p; say.textContent = '';
    if (p === 'chat') return box.replaceChildren(h('p.mut', null, P.hint));
    const [k, eye] = secret(same ? old.k : '', P.optKey ? 'Boleh kosong' : P.masuk ? 'Terisi sendiri setelah masuk' : 'Tempel API key'); key = k;
    url = P.urls ? h('select.f', null, Object.entries(P.urls).map(([u, l]) => h('option', { value: u, selected: same && u === old.url }, l))) : P.akun ? h('input.f', { value: (same && old.url?.match(/[0-9a-f]{32}/)?.[0]) || '', placeholder: '32 huruf dan angka', autocomplete: 'off', autocapitalize: 'off', spellcheck: false }) : P.free ? h('input.f', { value: (same && old.url) || P.url, placeholder: 'https://alamat/v1', inputMode: 'url', autocapitalize: 'off' }) : null;
    dl = h('datalist', { id: 'aimodel' }); model = h('input.f', { value: (same && old.m) || '', placeholder: 'Otomatis', autocomplete: 'off', autocapitalize: 'off' }); model.setAttribute('list', 'aimodel');
    tarif = bisaDitandai(p) ? h('select.f', null, [['', 'Paket gratis'], ['bayar', 'Berbayar, tanya saya dulu']].map(([v, t]) => h('option', { value: v, selected: same && (old.tarif || '') === v }, t))) : null;
    box.replaceChildren(P.hint ? h('p.mut', null, P.hint) : '', url ? field(P.urls ? 'Wilayah' : P.akun ? 'Account ID' : 'Alamat', url) : '', P.masuk ? h('div.srow', null, h('button.b.pri', { type: 'button', onclick: run(async () => { if (!await jelaskan()) return ''; k.value = await masuk(); return 'Tersambung ke Puter. Tekan Simpan.'; }) }, 'Masuk ke Puter')) : '', field(P.masuk ? 'Token Puter' : 'API key', h('div.srow', null, k, eye)), field('Model', model), dl, tarif ? field('Biaya key ini', tarif, `${appName()} tidak bisa memeriksanya sendiri. Pilih Berbayar bila penagihan aktif di key ini.`) : '',
      h('div.srow.wrap', null, h('button.b', { type: 'button', onclick: run(async () => { const l = await listModels(full()); dl.replaceChildren(...l.map((m) => h('option', { value: m }))); return `${l.length} model tersedia. Ketik atau pilih di kolom Model.`; }) }, 'Ambil daftar model'), h('button.b', { type: 'button', onclick: run(() => test(full())) }, 'Uji sambungan'), P.site && out(P.site, P.masuk ? 'Buat token' : 'Buat key'), P.donate && out(DONATE, 'Donasi')), say);
  }
  draw();
  return dialog({ title: i < 0 ? 'Tambah AI lain' : 'Ubah ' + nameOf(old), body: h('div', null, field('Penyedia', kind), box), buttons: [{ label: 'Batal' }, { label: 'Simpan', primary: true, run: () => { const e = value(), l = [...c.list]; if (i < 0) l.push(e); else l[i] = e; saveConfig({ list: l }); return true; } }] });
}
