// Mencari gambar yang sudah ada, sebagai pilihan selain menggambar dengan AI.
// Sumber utamanya Wikimedia Commons (dibantu Wikipedia untuk kata Indonesia), tambahannya foto Flickr lewat Openverse. Semua berlisensi bebas dan tanpa akun. Pexels, Pixabay, dan Unsplash memakai key gratis milik pengguna.
// Google tidak menyediakan pencarian gambar untuk aplikasi lain, jadi dan menolak tampil di dalam halaman lain. Google Gambar dibuka di jendela samping, lalu gambarnya diseret atau disalin.
import { config, saveConfig, nameOf, biaya } from './ai.js';
import { buatGambar, siapGambar, bisaGambar } from './ai-gambar.js';
import { bukaGenerator, terimaKe, titipan } from './perchance.js';
import { h, icon, dialog, toast, pickFiles, isPhone } from './core.js';

const DASAR = 'https://commons.wikimedia.org/w/', API = DASAR + 'api.php', JENIS = /^image\/(jpeg|png|webp|gif|svg\+xml|tiff)$/;
/** Commons juga memuat foto anatomi dan karya telanjang; yang tertandai begitu tidak ditampilkan. */
const DEWASA = /\b(nud(e|es|ity|ism)|naked|topless|erotic\w*|sexual\w*|porn\w*|genital\w*|penis\w*|vulva\w*|vagina\w*|breasts?|nipples?|masturbat\w*|bdsm|fetish\w*)\b/i;
const polos = (s, n = 90) => { const t = new DOMParser().parseFromString(String(s || ''), 'text/html').body.textContent.replace(/[\s()]+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };

const SIBUK = 'Pencarian Wikimedia Commons sedang penuh. Coba lagi sebentar lagi, atau pilih sumber lain.', LEMBAR = 24;
const jeda = (ms, signal) => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true }); });
/** Layanan ini sering menjawab "penuh" dengan kode 200 berisi galat, jadi isi jawabannya ikut diperiksa. */
async function minta(url, signal) {
  let r; try { r = await fetch(url, { signal, credentials: 'omit' }); } catch (x) { if (signal?.aborted) throw x; throw new Error('Wikimedia Commons tidak bisa dihubungi. Periksa sambungan internet.'); }
  let d = null; try { d = await r.json(); } catch { /* halaman galat, bukan JSON */ }
  if (r.ok && d && !d.error) return d;
  throw Object.assign(new Error(r.status === 429 || r.status >= 500 || /busy/i.test(d?.error?.code || '') ? SIBUK : `Pencarian gambar gagal (kode ${d?.error?.code || r.status}).`), { sibuk: true });
}
const rapi = (t) => 'File:' + String(t).replace(/^[^:]+:/, '').replace(/_/g, ' ');
/** Nama berkas yang cocok, terurut. Jalur REST dicoba dulu; pencarian lama menjadi cadangan karena lebih sering penuh. */
async function berkas(kata, signal) {
  const q = `filetype:bitmap|drawing ${kata}`, rest = async () => (await minta(`${DASAR}rest.php/v1/search/page?${new URLSearchParams({ q, limit: '96' })}`, signal)).pages?.filter((p) => /^File:/.test(p.key)).map((p) => rapi(p.key)) || [];
  try { return await rest(); } catch (x) { if (!x.sibuk) throw x; }
  await jeda(1500, signal);
  try { return ((await minta(`${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', list: 'search', srnamespace: '6', srlimit: '50', srprop: '', srsearch: q })}`, signal)).query?.search || []).map((p) => rapi(p.title)); } catch (x) { if (!x.sibuk) throw x; }
  await jeda(3000, signal); return rest();
}
/** Kata yang biasa ada di judul slide tetapi tidak pernah ada di keterangan foto. */
const PENGISI = /\b(pengantar|pendahuluan|pengenalan|kesimpulan|penutup|latar belakang|ringkasan|judul|gambar|foto|ilustrasi|tentang|mengenai|unsur|utama|contoh|definisi|pengertian|introduction|overview|conclusion|summary|picture|photo|image|of|the|dan|di|yang|untuk|dari|pada|dalam|sebagai|and|to)\b/gi;
const inti = (kata) => kata.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').replace(PENGISI, ' ').replace(/\s+/g, ' ').trim() || kata;
/** Padanan Inggris kata yang sering dicari. Keterangan foto di Commons dan Flickr kebanyakan berbahasa Inggris. */
const KAMUS = Object.fromEntries('budaya:culture,kebudayaan:culture,melayu:Malay,adat:traditional,tradisional:traditional,tradisi:tradition,rumah:house,istana:palace,masjid:mosque,gereja:church,pura:temple,candi:temple,pakaian:clothing,baju:dress,busana:costume,kain:fabric,tenun:weaving,songket:songket,batik:batik,tari:dance,tarian:dance,musik:music,alat:instrument,seni:art,kesenian:art,ukiran:carving,lukisan:painting,kerajinan:handicraft,makanan:food,masakan:cuisine,kuliner:food,minuman:drink,buah:fruit,sayur:vegetables,sayuran:vegetables,nasi:rice,sawah:rice field,padi:rice plant,ikan:fish,burung:bird,kucing:cat,anjing:dog,sapi:cow,ayam:chicken,kuda:horse,gajah:elephant,harimau:tiger,hewan:animal,binatang:animal,bunga:flower,pohon:tree,tanaman:plant,tumbuhan:plant,daun:leaf,hutan:forest,gunung:mountain,laut:sea,pantai:beach,sungai:river,danau:lake,pulau:island,langit:sky,awan:cloud,hujan:rain,banjir:flood,matahari:sun,bulan:moon,bintang:star,bumi:earth,air:water,api:fire,tanah:soil,batu:rock,pagi:morning,malam:night,senja:sunset,kota:city,desa:village,kampung:village,jalan:road,jembatan:bridge,pasar:market,toko:shop,kantor:office,gedung:building,sekolah:school,kelas:classroom,universitas:university,kampus:campus,perpustakaan:library,laboratorium:laboratory,rumahsakit:hospital,guru:teacher,siswa:students,murid:pupils,mahasiswa:university students,dokter:doctor,perawat:nurse,petani:farmer,nelayan:fisherman,pedagang:trader,pekerja:workers,anak:children,ibu:mother,ayah:father,keluarga:family,orang:people,pria:man,wanita:woman,perempuan:woman,pemuda:youth,masyarakat:community,pernikahan:wedding,perkawinan:wedding,upacara:ceremony,festival:festival,buku:book,komputer:computer,laptop:laptop,ponsel:mobile phone,teknologi:technology,internet:internet,robot:robot,mobil:car,motor:motorcycle,sepeda:bicycle,kereta:train,pesawat:airplane,kapal:ship,perahu:boat,olahraga:sport,sepakbola:football,ekonomi:economy,uang:money,bisnis:business,rapat:meeting,pertanian:agriculture,perikanan:fisheries,perkebunan:plantation,industri:industry,pabrik:factory,kesehatan:health,pendidikan:education,penelitian:research,ilmu:science,sejarah:history,kuno:ancient,peta:map,lingkungan:environment,alam:nature,sampah:garbage,energi:energy,listrik:electricity,agama:religion,islam:Islam,doa:prayer,puasa:fasting,kelapa:coconut,sawit:oil palm,kopi:coffee,teh:tea,karet:rubber,besar:big,kecil:small,tua:old,baru:new,indah:beautiful,merah:red,putih:white,hijau:green,biru:blue,hitam:black,riau:Riau,indonesia:Indonesia,sumatra:Sumatra,sumatera:Sumatra,jawa:Java,kalimantan:Kalimantan,sulawesi:Sulawesi,papua:Papua,bali:Bali,pekanbaru:Pekanbaru,jakarta:Jakarta,khas:traditional'.split(',').map((x) => x.split(':')));
/** Terjemahan kata demi kata, atau '' bila ada yang tidak dikenal. Susunannya dibalik: "rumah adat melayu" menjadi "Malay traditional house". */
const terjemah = (q) => { const w = q.toLowerCase().split(' ').map((x) => Object.hasOwn(KAMUS, x) ? KAMUS[x] : ''); return w.every(Boolean) ? [...new Set(w.reverse())].join(' ') : ''; };
/** Foto dari satu acara biasanya bernama sama dengan nomor berbeda; dua saja di depan, sisanya di belakang. */
const jarang = (l) => { const n = new Map(), belakang = []; const depan = l.filter((t) => { const k = t.replace(/\.\w+$/, '').replace(/[\d\W_]+/g, '').toLowerCase().slice(0, 40), c = (n.get(k) || 0) + 1; n.set(k, c); if (c > 2) belakang.push(t); return c <= 2; }); return [...depan, ...belakang]; };
/** Untuk kata Indonesia: artikel Wikipedia yang paling cocok memberi padanan Inggris dan gambar yang dipakai di artikelnya. */
async function wiki(kata, signal, ada) {
  const W = 'https://id.wikipedia.org/w/', s = (await minta(`${W}rest.php/v1/search/page?${new URLSearchParams({ q: kata, limit: '2' })}`, signal)).pages || []; if (!s.length) return [];
  const d = (await minta(`${W}api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', pageids: s.map((p) => p.id).join('|'), prop: 'langlinks|images', lllang: 'en', lllimit: '10', imlimit: '200' })}`, signal)).query?.pages || [], kt = kata.toLowerCase().split(' ').filter((x) => x.length > 3), p = s.map((x) => d.find((y) => y.pageid === x.id)).filter((x) => x && kt.some((k) => x.title.toLowerCase().includes(k)));
  const isi = p.flatMap((x) => (x.images || []).map((i) => rapi(i.title))).filter((t) => !/\.svg$|\b(flag|logo|icon|map|locator|coat of arms|bendera|peta|lambang)\b/i.test(t)), en = p[0]?.langlinks?.[0]?.title?.replace(/[()]/g, ' ');
  return selang([isi, en && !ada ? await berkas(en, signal).catch(() => []) : []]);
}
const selang = (a) => [...new Set(Array.from({ length: Math.max(...a.map((x) => x.length), 0) }, (_, i) => a.map((x) => x[i])).flat().filter(Boolean))];
/** Cari gambar di Wikimedia. Hasilnya fungsi yang memberi 24 gambar berikutnya: {l: [{judul, kecil, besar, laman, pembuat, lisensi, sumber}], lagi}. */
export async function cari(kata, signal, inggris) {
  // satu pencarian saja bila hasilnya cukup: Wikimedia cepat menjawab "penuh" bila terlalu sering ditanya
  const q = inti(kata), en = inggris ? '' : terjemah(q), CUKUP = 12, coba = async (f) => { try { return await f(); } catch (x) { if (signal?.aborted) throw x; return []; } };
  const asal = en && en.toLowerCase() !== q.toLowerCase(), pendek = (en || q).replace(/\btraditional\b/i, ' ').replace(/\s+/g, ' ').trim(); let semua = await berkas(en || q, signal), ke = 0;
  const tambah = async (f) => { if (semua.length < CUKUP) semua = [...new Set([...semua, ...await coba(f)])]; };
  await tambah(() => wiki(q, signal, asal));
  if (asal) await tambah(() => berkas(q, signal));
  if (pendek && pendek !== (en || q)) await tambah(() => berkas(pendek, signal));
  if (semua.length < 6 && /\s/.test(q)) await tambah(() => berkas(q.split(' ').sort((a, b) => b.length - a.length).slice(0, 3).join(' OR '), signal));
  semua = jarang(semua);
  return async (signal) => {
    const nama = semua.slice(ke, ke + LEMBAR); if (!nama.length) return { l: [], lagi: false };
    const u = `${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', titles: nama.join('|'), prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1280', iiextmetadatafilter: 'LicenseShortName|Artist|Categories' })}`;
    const d = await minta(u, signal).catch(async (x) => { if (!x.sibuk) throw x; await jeda(2500, signal); return minta(u, signal); });
    const l = (d.query?.pages || []).sort((a, b) => nama.indexOf(rapi(a.title)) - nama.indexOf(rapi(b.title))).map((p) => {
      const i = p.imageinfo?.[0], m = i?.extmetadata || {}, judul = String(p.title).replace(/^[^:]+:/, '').replace(/\.\w+$/, '').replace(/_/g, ' ');
      if (!i?.thumburl || !JENIS.test(i.mime) || i.width < 200 || DEWASA.test(`${judul} ${m.Categories?.value || ''}`)) return null;
      // lebar 330 dan 1280 termasuk ukuran baku Wikimedia; gambar yang lebih kecil dari itu memakai berkas aslinya
      return { sumber: 'Wikimedia Commons', judul: polos(judul, 80), kecil: i.thumburl.replace(/\/1280px-/, '/330px-'), besar: i.thumburl, laman: i.descriptionurl, pembuat: polos(m.Artist?.value, 60) || 'pembuat tidak disebutkan', lisensi: polos(m.LicenseShortName?.value, 30) || 'lihat halamannya' };
    }).filter(Boolean);
    ke += LEMBAR; return { l, lagi: ke < semua.length };
  };
}
/** Foto Flickr berlisensi bebas lewat Openverse. Tanpa akun hanya 10 pencarian per hari, jadi dipakai saat diminta atau saat Wikimedia kurang. */
export async function flickr(kata, signal) {
  let r; try { r = await fetch('https://api.openverse.org/v1/images/?' + new URLSearchParams({ q: terjemah(inti(kata)) || inti(kata), page_size: '20', source: 'flickr', license_type: 'commercial,modification' }), { signal, credentials: 'omit' }); } catch (x) { if (signal?.aborted) throw x; throw new Error('Foto Flickr tidak bisa dihubungi. Periksa sambungan internet.'); }
  if (r.status === 429) throw new Error('Jatah pencarian foto Flickr hari ini sudah habis (10 kali per hari). Pilih sumber lain.');
  if (!r.ok) throw new Error(`Pencarian foto Flickr gagal (kode ${r.status}).`);
  const kali = new Map(), urut = ((await r.json()).results || []).map((g) => { const c = kali.get(g.title) || 0; kali.set(g.title, c + 1); return [c > 1 ? 1 : 0, g]; }).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  return urut.filter((g) => /^https:\/\/live\.staticflickr\.com\//.test(g.url) && !DEWASA.test(`${g.title} ${(g.tags || []).map((t) => t.name).join(' ')}`)).map((g) => ({ sumber: 'Flickr', judul: polos(g.title, 80) || 'Tanpa judul', kecil: g.thumbnail, besar: g.url, laman: g.foreign_landing_url, pembuat: polos(g.creator, 60) || 'pembuat tidak disebutkan', lisensi: /^(cc0|pdm)$/.test(g.license) ? 'Public domain' : `CC ${g.license.toUpperCase()} ${g.license_version || ''}`.trim() }));
}
/* ---------- sumber yang memerlukan key gratis milik pengguna ---------- */
const UTM = '?utm_source=ekoffice&utm_medium=referral';
/** Key salah, jatah habis, atau sambungan putus, dalam kata-kata yang bisa ditindaklanjuti. */
async function mintaKey(nama, url, opsi) {
  let r; try { r = await fetch(url, { ...opsi, credentials: 'omit' }); } catch (x) { if (opsi.signal?.aborted) throw x; throw Object.assign(new Error(`${nama} tidak menjawab. Periksa key dan sambungan internet.`), { key: true }); }
  if (r.status === 429) throw new Error(`Jatah pencarian ${nama} sedang habis. Coba lagi nanti atau pilih sumber lain.`);
  if ([400, 401, 403].includes(r.status)) throw Object.assign(new Error(`Key ${nama} ditolak. Periksa lagi key-nya.`), { key: true });
  if (!r.ok) throw new Error(`Pencarian ${nama} gagal (kode ${r.status}).`); return r.json();
}
const bahasa = (kata, inggris) => { const q = inti(kata), e = inggris ? q : terjemah(q); return { q: (e || q).slice(0, 100), id: !e }; };
/** Pixabay mewajibkan hasil pencarian disimpan 24 jam, supaya pencarian yang sama tidak dikirim berulang. */
const simpanan = { K: 'eko-pixabay', baca(u) { try { const x = JSON.parse(localStorage.getItem(this.K))[u]; return x && Date.now() - x.t < 864e5 ? x.d : null; } catch { return null; } }, tulis(u, d) { let l = {}; try { l = JSON.parse(localStorage.getItem(this.K)) || {}; } catch { /* rusak: mulai baru */ } l[u] = { t: Date.now(), d }; const e = Object.entries(l).sort((a, b) => b[1].t - a[1].t).slice(0, 12); try { localStorage.setItem(this.K, JSON.stringify(Object.fromEntries(e))); } catch { /* penuh: tidak apa-apa */ } } };
export const FOTO = {
  pexels: { label: 'Pexels', site: 'https://www.pexels.com/api/', async cari(kata, { k, hal, signal, inggris }) {
    const { q, id } = bahasa(kata, inggris), d = await mintaKey('Pexels', 'https://api.pexels.com/v1/search?' + new URLSearchParams({ query: q, page: hal, per_page: '24', ...(id ? { locale: 'id-ID' } : {}) }), { signal, headers: { Authorization: k } });
    return { l: (d.photos || []).map((g) => ({ sumber: 'Pexels', judul: polos(g.alt, 80) || 'Foto Pexels', kecil: g.src.medium, besar: g.src.large2x || g.src.large, laman: g.url, pembuat: polos(g.photographer, 60), lisensi: 'Lisensi Pexels' })), lagi: !!d.next_page };
  } },
  pixabay: { label: 'Pixabay', site: 'https://pixabay.com/api/docs/', async cari(kata, { k, hal, signal, inggris }) {
    const { q, id } = bahasa(kata, inggris), n = new URLSearchParams({ q, page: hal, per_page: '24', safesearch: 'true', lang: id ? 'id' : 'en' }).toString();
    let d = simpanan.baca(n); if (!d) { const x = await mintaKey('Pixabay', `https://pixabay.com/api/?key=${encodeURIComponent(k)}&${n}`, { signal }); d = { n: x.totalHits, h: (x.hits || []).map((g) => [g.tags, g.previewURL, g.webformatURL, g.largeImageURL, g.pageURL, g.user]) }; simpanan.tulis(n, d); }
    // alamat besar kadang tidak boleh diambil dari halaman lain; salinan di cdn menjadi cadangan
    return { l: d.h.map(([t, kecil, sedang, besar, laman, u]) => ({ sumber: 'Pixabay', judul: polos(t, 80) || 'Gambar Pixabay', kecil: sedang.replace(/_640(\.\w+)$/, '_340$1'), besar, cadangan: [sedang, kecil.replace(/_150(\.\w+)$/, '_640$1')], laman, pembuat: polos(u, 60), lisensi: 'Lisensi Pixabay' })), lagi: hal * 24 < d.n };
  } },
  unsplash: { label: 'Unsplash', site: 'https://unsplash.com/oauth/applications', async cari(kata, { k, hal, signal, inggris }) {
    const H = { Authorization: 'Client-ID ' + k }, d = await mintaKey('Unsplash', 'https://api.unsplash.com/search/photos?' + new URLSearchParams({ query: bahasa(kata, inggris).q, page: hal, per_page: '24', content_filter: 'high' }), { signal, headers: H });
    return { l: (d.results || []).map((g) => ({ sumber: 'Unsplash', judul: polos(g.alt_description || g.description, 80) || 'Foto Unsplash', kecil: g.urls.small, besar: g.urls.regular, laman: g.links.html + UTM, pembuat: polos(g.user?.name, 60), profil: g.user?.links?.html && g.user.links.html + UTM, lisensi: 'Lisensi Unsplash',
      // Unsplash meminta diberi tahu setiap kali sebuah foto dipakai
      dipakai: () => { if (/^https:\/\/api\.unsplash\.com\//.test(g.links.download_location || '')) fetch(g.links.download_location, { headers: H, credentials: 'omit' }).catch(() => {}); } })), lagi: hal < d.total_pages };
  } },
};
export const kunciFoto = () => config().foto || {};
export const simpanKunci = (n, k) => { const f = { ...kunciFoto() }; if (k) f[n] = k; else delete f[n]; saveConfig({ foto: f }); };
/** Situs tanpa layanan pencarian untuk aplikasi lain: halamannya dibuka di jendela samping. */
const SITUS = [['Google Gambar', (q) => 'https://www.google.com/search?udm=2&q=' + q], ['Burst', (q) => 'https://www.shopify.com/stock-photos/photos/search?q=' + q, true], ['Pixnio', (q) => 'https://pixnio.com/?s=' + q, true], ['Free-Images', (q) => 'https://free-images.com/search/?q=' + q, true]];

export const kredit = (g) => `${g.pembuat}, ${g.lisensi}${g.lisensi.endsWith(g.sumber) ? '' : `, ${g.sumber}`}`;
const ambilSatu = async (url) => { const r = await fetch(url, { credentials: 'omit' }), b = await r.blob(); if (!r.ok || !/^image\//.test(b.type)) throw new Error('bukan gambar'); return b; };
const ambil = async (g) => { for (const u of [g.besar, ...(g.cadangan || [])]) try { return await ambilSatu(u); } catch (x) { console.info('gambar', x.message); } throw new Error('Gambar itu tidak bisa diunduh. Pilih yang lain, atau periksa sambungan.'); };

/** Penyedia yang bisa menggambar bila key-nya diisi, dan keterangan biayanya. */
const PELUKIS = ['cloudflare', 'puter', 'gemini', 'openai', 'openrouter', 'xai'], TARIF = { cloudflare: 'Jatah gratis tiap hari', puter: 'Jatah gratis kecil tiap bulan', gemini: 'Berbayar', openai: 'Berbayar', openrouter: 'Umumnya berbayar', xai: 'Berbayar' };
const tarif = (e) => (TARIF[e.p] ? (biaya(e, 'gambar') === 2 && /^Jatah/.test(TARIF[e.p]) ? 'Berbayar' : TARIF[e.p]) : 'Gratis, bila modelnya bisa menggambar');
/** Jendela pilihan. Hasil: {blob, g} dari sumber foto, {blob} dari pengguna, {blob, oleh, p, bayar, kata} dari AI, atau undefined bila dibatalkan. app, bentuk, rasio: supaya gambarnya dibuat dengan bentuk yang cocok.
 * perintah: kalimat lengkap untuk AI, dipakai selama pengguna tidak mengubah tulisannya. */
export function pilihGambar({ kata = '', untuk = '', perintah = '', inggris = false, saran, app, bentuk, rasio, izin = {} } = {}) {
  const input = h('input.f', { value: kata, 'aria-label': 'Cari gambar', placeholder: 'Misalnya: pantai saat matahari terbit', enterKeyHint: 'search' }), hasil = h('div.gcari', { role: 'group', 'aria-label': 'Hasil pencarian' }), say = h('p.mut', { role: 'status' }), lagi = h('button.b', { type: 'button', hidden: true, onclick: () => muat(true) }, 'Tampilkan lagi');
  const PETUNJUK = 'Gambar bebas pakai. Klik satu untuk memilih, klik dua kali untuk langsung memakainya.', NAMA = { wikimedia: 'Wikimedia', flickr: 'Flickr', ...Object.fromEntries(Object.entries(FOTO).map(([k, x]) => [k, x.label])) };
  let sumber = config().sumberFoto, kataInggris = new Set(inggris ? [kata] : []), ac, lanjut, dipilih, keLuar = false, salinan = ''; if (!NAMA[sumber] || (FOTO[sumber] && !kunciFoto()[sumber])) sumber = 'wikimedia';
  const chip = Object.entries(NAMA).map(([k, l]) => h('button.b', { type: 'button', 'data-s': k, onclick: () => { sumber = k; if (k !== 'flickr') saveConfig({ sumberFoto: k }); // jatah Flickr sedikit, jadi tidak dijadikan pilihan tetap
    tandai(); muat(); } }, l)), tandai = () => chip.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === sumber)));
  const situs = SITUS.map(([l, f, en]) => h('a.b', { target: '_blank', rel: 'noopener', onclick: (e) => {
    const q = input.value.trim() || untuk; keLuar = true; e.currentTarget.href = f(encodeURIComponent(en && !kataInggris.has(q) ? terjemah(inti(q)) || inti(q) : q)); if (isPhone()) return; e.preventDefault();
    // jendela kecil di samping, supaya gambarnya bisa langsung diseret ke sini
    const w = Math.min(720, Math.round(screen.availWidth * 0.5)); window.open(e.currentTarget.href, '_blank', `popup,noopener,width=${w},height=${screen.availHeight},left=${(screen.availLeft || 0) + screen.availWidth - w},top=0`);
  }, href: f('') }, icon('external-link', 15), l));
  const tutup = (v) => badan.closest('form').done(v), langsung = () => badan.closest('form').requestSubmit();
  const pakai = async (blob) => { if (!/^image\/(png|jpeg|webp|gif)$/.test(blob?.type || '')) throw new Error('Yang dipilih bukan gambar.'); tutup({ blob }); };
  const tekan = (b) => { badan.querySelectorAll('.gsatu[aria-pressed="true"]').forEach((x) => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); };
  const luar = (u, t) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t);
  const kartu = (g) => { const b = h('button.gsatu', { type: 'button', 'aria-pressed': 'false', title: `${g.judul} · ${kredit(g)}`, onclick: () => { tekan(b); dipilih = g; say.replaceChildren(`${g.judul} · oleh `, g.profil ? luar(g.profil, g.pembuat) : g.pembuat, ` · ${g.lisensi} · `, luar(g.laman, `lihat di ${g.sumber}`)); }, ondblclick: langsung }, h('img', { src: g.kecil, alt: g.judul, loading: 'lazy' }), h('small', null, `${g.pembuat} · ${g.lisensi}`)); return b; };
  /** Fungsi yang memberi halaman berikutnya dari satu sumber. */
  const buka = async (s, q, signal) => {
    const en = kataInggris.has(q); if (s === 'wikimedia') return cari(q, signal, en); if (s === 'flickr') return async (sg) => ({ l: await flickr(q, sg), lagi: false });
    let hal = 0; return async (sg) => FOTO[s].cari(q, { k: kunciFoto()[s], hal: ++hal, signal: sg, inggris: en });
  };
  function mintaKunci(s, galat = '') {
    const k = h('input.f', { type: 'password', autocomplete: 'off', placeholder: `Tempel key ${NAMA[s]}`, 'aria-label': `Key ${NAMA[s]}` }), simpan = () => { if (!k.value.trim()) return k.focus(); simpanKunci(s, k.value.trim()); kunci.replaceChildren(); muat(); };
    k.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); simpan(); } }); say.textContent = galat;
    kunci.replaceChildren(h('p', null, `${NAMA[s]} gratis, tetapi perlu key milik Anda sendiri. Daftar sekali, salin key-nya, lalu tempel di sini. Key hanya disimpan di perangkat ini.`), h('div.srow.wrap', null, k, h('button.b.pri', { type: 'button', onclick: simpan }, 'Simpan'), h('a.b', { href: FOTO[s].site, target: '_blank', rel: 'noopener' }, icon('external-link', 15), 'Buat key')));
  }
  async function muat(tambah) {
    const q = input.value.trim(), s = sumber; if (!tambah) { ac?.abort(); lanjut = dipilih = null; hasil.replaceChildren(); kunci.replaceChildren(); } lagi.hidden = true;
    if (FOTO[s] && !kunciFoto()[s]) return mintaKunci(s); if (!q) { say.textContent = 'Tulis gambar yang dicari.'; return; }
    ac?.abort(); const a = ac = new AbortController(); say.textContent = `Mencari di ${NAMA[s]}…`;
    try {
      const f = lanjut || await buka(s, q, a.signal); if (a !== ac) return; lanjut = f; const r = await f(a.signal); if (a !== ac) return;
      hasil.append(...r.l.map(kartu)); if (s === 'wikimedia' && !r.lagi && hasil.children.length < 8) await tambahan(a, q); if (a !== ac) return;
      lagi.hidden = !r.lagi; say.textContent = hasil.children.length ? PETUNJUK : 'Tidak ada hasil. Coba kata lain, bahasa Inggris, atau sumber lain.';
    } catch (x) { if (a !== ac) return; if (x.key) return mintaKunci(s, x.message); say.textContent = x.message; if (x.sibuk && !hasil.children.length && await tambahan(a, q) && a === ac) say.textContent = PETUNJUK; }
  }
  /** Wikimedia penuh atau hasilnya sedikit: lengkapi dari sumber lain yang siap dipakai. */
  async function tambahan(a, q) {
    const s = Object.keys(FOTO).find((x) => kunciFoto()[x]) || 'flickr';
    try { const l = (await (await buka(s, q, a.signal))(a.signal)).l; if (a === ac) hasil.append(...l.map(kartu)); return l.length; } catch (x) { console.info('gambar', x.message); return 0; }
  }
  /** Kembali dari situs lain: gambar yang baru disalin langsung tampil terpilih. */
  const kembali = async () => {
    if (!keLuar || !badan.isConnected || !navigator.clipboard?.read) return;
    try {
      for (const i of await navigator.clipboard.read()) {
        const t = i.types.find((x) => /^image\/(png|jpeg|webp|gif)$/.test(x)); if (!t) continue; const blob = await i.getType(t), tanda = blob.size + t; if (tanda === salinan) return; salinan = tanda;
        ac?.abort(); ac = null; const g = { blob }, b = h('button.gsatu', { type: 'button', 'aria-pressed': 'true', onclick: () => { tekan(b); dipilih = g; }, ondblclick: langsung }, h('img', { src: URL.createObjectURL(blob), alt: 'Gambar yang disalin' }), h('small', null, 'Yang Anda salin'));
        tekan(b); hasil.prepend(b); hasil.scrollTop = 0; dipilih = g; say.textContent = 'Gambar yang Anda salin sudah terpilih. Klik Pakai gambar ini.'; return;
      }
    } catch { say.textContent = 'Sudah menyalin gambar? Tekan Ctrl+V di jendela ini.'; }
  };
  const seret = async (e) => {
    const dt = e.dataTransfer, f = [...dt.files].find((x) => /^image\//.test(x.type)), src = new DOMParser().parseFromString(dt.getData('text/html') || '', 'text/html').querySelector('img')?.src; e.preventDefault(); e.stopPropagation();
    try { if (f) await pakai(f); else if (/^data:image\//.test(src || '')) await pakai(await (await fetch(src)).blob()); else say.textContent = 'Gambar itu tidak bisa diseret. Klik kanan gambarnya, pilih Salin gambar, lalu kembali ke sini.'; } catch (x) { say.textContent = x.message; }
  };
  const tempel = navigator.clipboard?.read && h('button.b', { type: 'button', onclick: async () => {
    try { for (const i of await navigator.clipboard.read()) { const t = i.types.find((x) => /^image\//.test(x)); if (t) return await pakai(await i.getType(t)); } say.textContent = 'Belum ada gambar yang disalin. Klik kanan gambarnya lalu pilih Salin gambar.'; }
    catch { say.textContent = 'Browser tidak mengizinkan. Tekan Ctrl+V di jendela ini, atau pakai Dari perangkat.'; }
  } }, icon('clipboard-paste', 15), 'Tempel gambar');
  const usul = h('div.srow.wrap.gsaran', { hidden: true }); saran?.then((l) => { if (!l?.length || !badan.isConnected) return; l.forEach((k) => kataInggris.add(k)); usul.hidden = false; usul.replaceChildren(h('span.mut', null, 'Kata lain:'), ...l.map((k) => h('button.b', { type: 'button', onclick: () => { input.value = k; muat(); } }, k))); });
  // AI menggambar: lewat generator di Perchance, atau AI milik pengguna di Pengaturan. Jendela ini tetap terbuka, hasilnya muncul di sini.
  let acAI; const tulis = h('textarea.f.ta', { rows: 3, maxLength: 3000, placeholder: 'Misalnya: kebun teh saat pagi berkabut, gaya cat air', 'aria-label': 'Gambar yang ingin dibuat' }), kabar = h('p.gkabar', { role: 'status' }), jadi = h('div.gcari', { role: 'group', 'aria-label': 'Gambar buatan AI' }), daftar = h('div');
  const ukuran = h('select.f', { 'aria-label': 'Bentuk gambar' }, [['', 'Bentuk: otomatis'], ['square', 'Persegi'], ['wide', 'Mendatar'], ['tall', 'Tegak']].map(([v, t]) => h('option', { value: v }, t)));
  const teksAI = () => { const t = tulis.value.trim(); if (!t) { kabar.textContent = 'Tulis dulu gambar yang ingin dibuat di kolom ini.'; tulis.focus(); } return t; };
  const generator = () => {
    const teks = teksAI(); if (!teks) return; keLuar = true;
    if (!bukaGenerator({ teks, app, bentuk: ukuran.value || bentuk, rasio: ukuran.value ? undefined : rasio })) kabar.textContent = 'Browser menahan jendela baru. Izinkan pop-up untuk ekoffice, lalu ulangi.';
    else kabar.textContent = window.EkoHP ? 'Setelah gambarnya jadi: ketuk Unduh di sana, kembali ke sini, lalu Dari perangkat.' : 'Generator terbuka di jendela lain. Klik Buat gambar di sana, lalu Masukkan ke ekoffice pada gambar yang Anda suka.';
  };
  const gambarkan = async (e) => {
    const kata = teksAI(); if (!kata || acAI) return; const a = acAI = new AbortController(), teks = h('span'), status = (t) => { teks.textContent = t; }; delete izin.tidakgambar; // dipilih lagi berarti boleh ditanya lagi
    status(`${nameOf(e)} sedang bersiap…`); buatAI.scrollIntoView({ block: 'start', behavior: 'smooth' }); kabar.replaceChildren(teks, ' ', h('button.b', { type: 'button', onclick: () => a.abort() }, 'Batalkan')); daftar.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    try {
      const g = await buatGambar(kata === awal && perintah ? perintah.slice(0, 3000) : kata, { pakai: e.p, bentuk: ukuran.value || bentuk || (app === 'presentation' || app === 'video' ? 'wide' : 'square'), rasio: ukuran.value ? undefined : rasio, asli: app === 'foto' || app === 'video', signal: a.signal, status, izin });
      if (a.signal.aborted) throw new Error('Dibatalkan.');
      const o = { ...g, p: e.p, kata }, b = h('button.gsatu', { type: 'button', 'aria-pressed': 'false', title: kata, onclick: () => { tekan(b); dipilih = o; }, ondblclick: langsung }, h('img', { src: URL.createObjectURL(g.blob), alt: kata }), h('small', null, `Buatan ${g.oleh}`));
      jadi.prepend(b); tekan(b); dipilih = o; kabar.textContent = 'Gambar sudah jadi. Klik Pakai gambar ini, atau ubah tulisannya lalu buat lagi.'; b.scrollIntoView({ block: 'nearest' });
    } catch (x) { kabar.textContent = x.cancelled || a.signal.aborted ? 'Dibatalkan.' : x.message; } finally { acAI = null; daftar.querySelectorAll('button').forEach((x) => { x.disabled = false; }); }
  };
  const satuAI = (ikon, nama, ket, klik) => h('button.b.gai', { type: 'button', onclick: klik }, icon(ikon, 16), h('span', null, h('b', null, nama), h('small', null, ket)));
  const isiKey = (p) => async () => { try { await (await import('./ai-settings.js')).tambahAI(p); } catch (x) { kabar.textContent = x.message; } };
  /** Semua AI yang bisa menggambar: yang siap, lalu yang key-nya belum diisi. Digambar ulang saat Pengaturan berubah. */
  const susun = () => {
    const c = config(), mati = c.gambar === '-', siap = mati ? [] : [...new Map(siapGambar().reverse().map((e) => [e.p, e])).values()].reverse().sort((a, b) => /^Berbayar|^Umum/.test(tarif(a)) - /^Berbayar|^Umum/.test(tarif(b))), padam = c.list.filter((e) => e.on === false && bisaGambar(e.p));
    const belum = mati ? [] : PELUKIS.filter((p) => !c.list.some((e) => e.p === p)), penulis = [...new Set([c.expert && !c.skip && 'Expert', ...c.list.filter((e) => e.on !== false && e.p !== 'chat' && !bisaGambar(e.p)).map(nameOf)].filter(Boolean))];
    daftar.replaceChildren(h('p.mut', null, 'Pilih AI yang menggambar:'), h('div.gais', null, satuAI('external-link', 'perchance.org', 'Gratis, terbuka di jendela lain', generator), siap.map((e) => satuAI('sparkles', nameOf(e), tarif(e), () => gambarkan(e))), mati ? [] : padam.map((e) => satuAI('sparkles', nameOf(e), 'Sedang dimatikan. Klik untuk menyalakan', () => saveConfig({ list: config().list.map((x) => (x.p === e.p && x.k === e.k ? { ...x, on: true } : x)) })))),
      belum.length ? h('p.mut', null, 'Belum diisi. Klik untuk memasukkan key Anda:') : '', belum.length ? h('div.gais', null, belum.map((p) => satuAI('plus', nameOf({ p }), TARIF[p], isiKey(p)))) : '',
      mati ? h('p.mut', null, 'Membuat gambar dengan AI lain sedang dimatikan di Pengaturan, bagian AI.') : penulis.length ? h('p.mut', null, `${penulis.join(', ').replace(/, ([^,]+)$/, ' dan $1')} hanya bisa menulis teks, jadi tidak ada di daftar ini.`) : '',
      h('p.mut', null, 'perchance.org dibiayai iklan dan untuk usia 18 tahun ke atas. Jangan menulis data pribadi atau rahasia.'));
    if (acAI) daftar.querySelectorAll('button').forEach((x) => { x.disabled = true; });
  };
  // kolomnya terisi dari kotak pencarian; kata Inggris buatan asisten tidak dipakai bila ada keterangannya
  let awal = ''; const panelAI = h('div.gbuat', { hidden: true }, h('label', null, h('span', null, 'Gambar apa yang ingin dibuat?'), tulis), ukuran, kabar, jadi, daftar), buatAI = h('button.b', { type: 'button', 'aria-expanded': 'false', onclick: () => {
    panelAI.hidden = !panelAI.hidden; buatAI.setAttribute('aria-expanded', String(!panelAI.hidden)); if (panelAI.hidden) return;
    const q = input.value.trim(); if (!tulis.value.trim() || tulis.value === awal) tulis.value = awal = q && q !== kata && !kataInggris.has(q) ? q : untuk || q; susun(); tulis.focus({ preventScroll: true }); buatAI.scrollIntoView({ block: 'start', behavior: 'smooth' });
  } }, icon('sparkles', 15), 'Buat dengan AI');
  const tiba = h('div.gcari', { role: 'group', 'aria-label': 'Gambar dari Perchance' }, titipan.map((g) => { const b = h('button.gsatu', { type: 'button', 'aria-pressed': 'false', onclick: () => { tekan(b); dipilih = g; }, ondblclick: langsung }, h('img', { src: URL.createObjectURL(g.blob), alt: 'Gambar dari Perchance' }), h('small', null, 'Dari Perchance')); return b; }));
  const kunci = h('div.gkunci'), badan = h('div.gpilih', null, untuk && h('p', null, 'Untuk: ', h('b', null, untuk)), h('div.srow', null, input, h('button.b', { type: 'button', onclick: () => muat() }, icon('search', 15), 'Cari')), usul, h('div.srow.wrap.gsumber', { role: 'group', 'aria-label': 'Sumber gambar' }, chip), say, kunci, tiba, hasil, lagi,
    h('p.mut.gluar', null, 'Tidak ada yang cocok?'), h('div.srow.wrap', null, buatAI), panelAI,
    h('p.mut.gluar', null, 'Atau cari di situs lain:'), h('div.srow.wrap', null, situs), h('p.mut', null, isPhone() ? 'Salin gambarnya di sana lalu kembali ke sini, atau unduh lalu pilih Dari perangkat. Gambar di Google biasanya ada pemiliknya, jadi periksa izin pakainya.' : 'Situsnya terbuka di jendela samping. Seret gambarnya ke sini, atau klik kanan, Salin gambar, lalu kembali ke sini. Gambar di Google biasanya ada pemiliknya, jadi periksa izin pakainya.'),
    h('div.srow.wrap', null, tempel, h('button.b', { type: 'button', onclick: async () => { const f = (await pickFiles('image/png,image/jpeg,image/webp,image/gif'))?.[0]; if (f) pakai(f).catch((x) => { say.textContent = x.message; }); } }, icon('upload', 15), 'Dari perangkat')));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); muat(); } });
  const saatTempel = (e) => { if (!badan.isConnected) return; const f = [...(e.clipboardData?.files || [])].find((x) => /^image\//.test(x.type)); if (f) { e.preventDefault(); pakai(f).catch((x) => { say.textContent = x.message; }); } };
  addEventListener('paste', saatTempel); addEventListener('focus', kembali); addEventListener('meja-ai', susun);
  const p = dialog({ title: 'Pilih gambar', wide: true, body: badan, buttons: [{ label: 'Batal' }, { label: 'Pakai gambar ini', primary: true, run: async () => { if (!dipilih) throw new Error('Klik satu gambar dulu.'); if (dipilih.blob) { const i = titipan.indexOf(dipilih); if (i >= 0) titipan.splice(i, 1); return dipilih.oleh ? dipilih : { blob: dipilih.blob }; } const g = dipilih, blob = await ambil(g); g.dipakai?.(); return { blob, g }; } }] });
  const kotak = badan.closest('form'); kotak.addEventListener('dragover', (e) => e.preventDefault()); kotak.addEventListener('drop', seret); tandai(); const lepas = terimaKe((blob) => { tutup({ blob }); toast('Gambar dari Perchance diterima.'); }); if (kata) muat(); else input.focus();
  return p.finally(() => { ac?.abort(); acAI?.abort(); removeEventListener('meja-ai', susun); lepas(); removeEventListener('paste', saatTempel); removeEventListener('focus', kembali); });
}
