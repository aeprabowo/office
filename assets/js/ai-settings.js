// Pengaturan AI: token Expert, daftar AI lain, uji sambungan.
import { h, icon, btn, guard, toast, dialog, confirmBox, field } from './core.js';
import { PROVIDERS, MAX, BUY, DONATE, config, saveConfig, listModels, test, expertEntry, nameOf } from './ai.js';
import { ujiAlat } from './ai-alat.js';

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
    h('div', null, h('b', null, nameOf(e)), h('small', null, e.p === 'chat' ? 'Dipakai langsung, AI lain dilewati' : [e.m || 'model otomatis', PROVIDERS[e.p].free && e.url].filter(Boolean).join(' · '))),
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
    h('h3', null, 'Asisten di editor'), h('p.mut', null, 'Asisten di Dokumen, Spreadsheet, dan Presentasi mengubah file yang sedang dibuka sesuai permintaan Anda. Uji ini memastikan AI yang aktif bisa melakukannya.'),
    h('div.srow', null, h('button.b', { type: 'button', onclick: run(bisa, async () => { saveTok(); return ujiAlat(); }) }, 'Uji kemampuan mengubah file')), bisa,
    h('h3', null, 'Privasi'), h('p.mut', null, 'Token dan key disimpan di browser ini saja dan tidak ikut dalam file .aep maupun kirim langsung. Saat AI dipakai, permintaan dan isi file yang dibaca dikirim ke penyedia AI yang Anda pilih. Untuk isi yang rahasia, pakai AI lokal.'),
  ];
}

async function edit(i) {
  const c = config(), old = c.list[i] || {}, say = h('p.aisay', { role: 'status' }), box = h('div');
  const kind = h('select.f', { 'aria-label': 'Penyedia', onchange: () => draw() }, Object.entries(PROVIDERS).filter(([k]) => k !== 'chat' || !c.list.some((e) => e.p === 'chat')).map(([k, p]) => h('option', { value: k, selected: k === old.p }, p.label)));
  let key, url, model, dl;
  const value = () => { const p = kind.value, P = PROVIDERS[p], e = { p, on: old.on !== false }; if (p === 'chat') return e; const k = key.value.trim(), u = (url?.value || '').trim().replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/i, '');
    if (!k && !P.optKey) throw new Error('API key belum diisi.'); if (P.free && !/^https?:\/\/\S+$/i.test(u)) throw new Error('Isi alamat AI, misalnya http://localhost:1234/v1');
    if (k) e.k = k; if (u) e.url = u; if (model.value.trim()) e.m = model.value.trim(); return e; };
  const full = () => { const e = value(); return { ...e, url: e.url || PROVIDERS[e.p].url }; };
  const run = (f) => async (ev) => { const b = ev.currentTarget; b.disabled = true; say.className = 'aisay'; say.textContent = 'Menghubungi…'; try { say.textContent = await f(); say.classList.add('ok'); } catch (x) { say.textContent = x.message; say.classList.add('bad'); } finally { b.disabled = false; } };
  function draw() {
    const p = kind.value, P = PROVIDERS[p], same = p === old.p; say.textContent = '';
    if (p === 'chat') return box.replaceChildren(h('p.mut', null, P.hint));
    const [k, eye] = secret(same ? old.k : '', P.optKey ? 'Boleh kosong' : 'Tempel API key'); key = k;
    url = P.urls ? h('select.f', null, Object.entries(P.urls).map(([u, l]) => h('option', { value: u, selected: same && u === old.url }, l))) : P.free ? h('input.f', { value: (same && old.url) || P.url, placeholder: 'https://alamat/v1', inputMode: 'url', autocapitalize: 'off' }) : null;
    dl = h('datalist', { id: 'aimodel' }); model = h('input.f', { value: (same && old.m) || '', placeholder: 'Otomatis', autocomplete: 'off', autocapitalize: 'off' }); model.setAttribute('list', 'aimodel');
    box.replaceChildren(P.hint ? h('p.mut', null, P.hint) : '', url ? field(P.urls ? 'Wilayah' : 'Alamat', url) : '', field('API key', h('div.srow', null, k, eye)), field('Model', model), dl,
      h('div.srow.wrap', null, h('button.b', { type: 'button', onclick: run(async () => { const l = await listModels(full()); dl.replaceChildren(...l.map((m) => h('option', { value: m }))); return `${l.length} model tersedia. Ketik atau pilih di kolom Model.`; }) }, 'Ambil daftar model'), h('button.b', { type: 'button', onclick: run(() => test(full())) }, 'Uji sambungan'), P.site && out(P.site, 'Buat key'), P.donate && out(DONATE, 'Donasi')), say);
  }
  draw();
  return dialog({ title: i < 0 ? 'Tambah AI lain' : 'Ubah ' + nameOf(old), body: h('div', null, field('Penyedia', kind), box), buttons: [{ label: 'Batal' }, { label: 'Simpan', primary: true, run: () => { const e = value(), l = [...c.list]; if (i < 0) l.push(e); else l[i] = e; saveConfig({ list: l }); return true; } }] });
}
