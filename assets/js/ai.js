// Dukungan AI: Expert AI lebih dulu, lalu AI lain satu per satu sampai ada yang menjawab.
// Pengaturan dan key hanya disimpan di browser ini. Tidak ikut paket .aep dan tidak disimpan di server.
import { appName, h, icon, dialog, copyText } from './core.js';

const KEY = 'meja-ai';
export const MAX = 6;
export const BUY = 'https://t.me/expertapibot', DONATE = 'https://duit.andrieko.my.id';
const EXPERT = { p: 'expert', url: 'https://andrieko.my.id/apikeybot/api/v1' };

/** Penyedia berformat OpenAI. Alamatnya harus sama dengan daftar URLS di ai.php. */
export const PROVIDERS = {
  chat: { label: 'Mode Chat (salin dan tempel)', hint: `Untuk pelanggan ChatGPT, Claude, atau Gemini yang tidak punya API key. ${appName()} menyiapkan prompt, Anda menyalinnya ke chat AI, lalu menempel jawabannya. Selama aktif, AI lain tidak dipakai.` },
  lokal: { label: 'AI lokal di perangkat ini', url: 'http://localhost:1234/v1', free: true, optKey: true, hint: 'LM Studio (port 1234), Ollama (11434), Jan (1337), atau llama.cpp (8080). Buka aplikasinya, muat satu model, lalu nyalakan server-nya. Isi file tidak keluar dari perangkat.' },
  server: { label: 'AI lokal di komputer server', url: 'http://localhost:11434/v1', free: true, optKey: true, hint: 'AI di komputer yang menjalankan ekoffice. Pilihan ini membuat HP bisa memakai LM Studio atau Ollama di komputer Anda.' },
  gemini: { label: 'Google Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', site: 'https://aistudio.google.com/apikey', hint: 'Ada paket gratis.', prefer: /flash(?!.*(lite|image|tts|live|exp))/i },
  openai: { label: 'OpenAI (ChatGPT)', url: 'https://api.openai.com/v1', site: 'https://platform.openai.com/api-keys', hint: 'Berbayar, terpisah dari langganan ChatGPT.', prefer: /^gpt-[\d.]+o?-mini$/i },
  claude: { label: 'Claude (Anthropic)', url: 'https://api.anthropic.com/v1', site: 'https://platform.claude.com/settings/keys', hint: 'Berbayar, terpisah dari langganan Claude.', prefer: /^claude-sonnet/i, models: ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5'] },
  deepseek: { label: 'DeepSeek', url: 'https://api.deepseek.com/v1', site: 'https://platform.deepseek.com/api_keys', hint: 'Berbayar.', prefer: /^deepseek-chat$/i, models: ['deepseek-chat', 'deepseek-reasoner'], max: 8192 },
  qwen: { label: 'Qwen (Alibaba Cloud)', url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', urls: { 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1': 'Singapura', 'https://dashscope-us.aliyuncs.com/compatible-mode/v1': 'Virginia (AS)', 'https://dashscope.aliyuncs.com/compatible-mode/v1': 'Beijing' }, hint: 'Pilih wilayah yang sama dengan wilayah key.', prefer: /^qwen-plus$/i, models: ['qwen-plus', 'qwen-max', 'qwen-turbo'] },
  groq: { label: 'Groq', url: 'https://api.groq.com/openai/v1', site: 'https://console.groq.com/keys', hint: 'Ada paket gratis dengan batas per menit.', prefer: /(llama-3\.3-70b|gpt-oss-120b|qwen)/i },
  openrouter: { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', site: 'https://openrouter.ai/keys', hint: 'Satu key untuk banyak model. Yang berakhiran ":free" gratis.', prefer: /(deepseek|qwen|llama|gemma|mistral).*:free$/i },
  mistral: { label: 'Mistral', url: 'https://api.mistral.ai/v1', site: 'https://console.mistral.ai/api-keys', prefer: /^mistral-(medium|small|large)-latest$/i },
  xai: { label: 'xAI (Grok)', url: 'https://api.x.ai/v1', site: 'https://console.x.ai', hint: 'Berbayar.', prefer: /^grok-[\d.]+(-fast)?$/i },
  together: { label: 'Together AI', url: 'https://api.together.ai/v1', site: 'https://api.together.ai/settings/api-keys', prefer: /(llama-3\.3-70b|deepseek-v3|qwen)/i },
  cerebras: { label: 'Cerebras', url: 'https://api.cerebras.ai/v1', site: 'https://cloud.cerebras.ai', hint: 'Ada paket gratis.', prefer: /(gpt-oss|qwen|llama)/i, max: 8192 },
  cloudflare: { label: 'Cloudflare Workers AI', url: '', akun: true, site: 'https://dash.cloudflare.com/profile/api-tokens', hint: 'Bisa menulis dan menggambar. Ada jatah gratis setiap hari; di akun paket gratis, permintaan ditolak saat jatahnya habis dan tidak ditagih. Perlu Account ID dan token dengan izin Workers AI.', prefer: /gpt-oss-120b/, tetap: ['@cf/openai/gpt-oss-120b', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/google/gemma-4-26b-a4b-it', '@cf/qwen/qwen3-30b-a3b-fp8'], max: 8192 },
  puter: { label: 'Puter', url: 'https://api.puter.com', masuk: true, site: 'https://puter.com/dashboard#account', hint: 'Satu akun Puter untuk menulis, menggambar, video, dan suara. Akun gratis punya jatah kecil setiap bulan; bila habis permintaan ditolak, tidak ditagih. Akun Puter hanya untuk AI ini, ekoffice tetap tanpa akun.', prefer: /^(google\/)?gemini-[\d.]+-flash-lite$|^(openai\/)?gpt-[\d.]+-(nano|mini)$/ },
  custom: { label: 'Kustom (format OpenAI)', url: '', free: true, optKey: true, donate: true, hint: 'Server apa pun berformat OpenAI, misalnya vLLM atau gateway kantor. Isi alamat sampai /v1.' },
};
export const alamatCloudflare = (id) => `https://api.cloudflare.com/client/v4/accounts/${id}/ai/v1`;
export const nameOf = (e) => (e.p === 'expert' ? 'Expert' : PROVIDERS[e.p]?.label.replace(/ \(.*/, '') || e.p);

/* ---------- pengaturan ---------- */
let mem = null;
export function config() {
  if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY)); } catch { /* pengaturan rusak: mulai dari kosong */ } mem = { expert: '', skip: false, ...mem, list: (mem?.list || []).filter((e) => PROVIDERS[e?.p]) }; }
  return mem;
}
export function saveConfig(o) { mem = { ...config(), ...o }; localStorage.setItem(KEY, JSON.stringify(mem)); models.clear(); dispatchEvent(new Event('meja-ai')); }
export function clearConfig() { localStorage.removeItem(KEY); mem = null; models.clear(); dispatchEvent(new Event('meja-ai')); }
addEventListener('storage', (e) => { if (e.key === KEY) { mem = null; dispatchEvent(new Event('meja-ai')); } });
/** Urutan AI yang akan dicoba. Mode Chat menggantikan semuanya. */
export function chain() {
  const c = config(), on = c.list.filter((e) => e.on !== false), chat = on.find((e) => e.p === 'chat');
  if (chat) return [chat];
  return gratisDulu([...(c.expert && !c.skip ? [{ ...EXPERT, k: c.expert, m: c.model }] : []), ...on].map(lengkap));
}
export const lengkap = (e) => ({ ...e, url: e.url || PROVIDERS[e.p]?.url || '' });

/* ---------- biaya dan izin ---------- */
// ekoffice tidak bisa mengetahui apakah penagihan aktif di sebuah key. Layanan yang punya paket gratis dianggap gratis
// dan dipakai tanpa peringatan, kecuali pengguna menandai key-nya berbayar (permintaan pemilik aplikasi). Expert tidak pernah memunculkan
// peringatan (permintaan pemilik aplikasi): tokennya paket yang sudah dibeli, tanpa tagihan tambahan.
const GRATIS = /^(chat|expert|lokal|server)$/, BAYAR = /^(openai|claude|deepseek|qwen|xai|together)$/;
const modelGratis = (m) => /:free$|^openrouter\/free$/.test(m || '');
/** Kemampuan AI yang izinnya dicatat terpisah. */
export const JENIS = { teks: 'Teks', gambar: 'Membuat gambar', video: 'Membuat video', suara: 'Membuat suara', dengar: 'Mengubah suara menjadi teks' };
const HITUNG = { teks: 'Biayanya sesuai panjang teks', gambar: 'Biayanya dihitung per gambar', video: 'Video AI paling mahal: biayanya dihitung per detik video', suara: 'Biayanya sesuai panjang teks yang dibacakan', dengar: 'Biayanya sesuai lama suara' };
/** 0 gratis, 1 punya paket gratis, 2 berbayar. jenis: salah satu JENIS. */
export function biaya(e, jenis = 'teks', m = e.m) {
  if (GRATIS.test(e.p)) return 0;
  if (e.p === 'openrouter') return modelGratis(m) || (jenis === 'teks' && !m) ? 0 : 2; // tanpa pilihan model, pick() hanya memakai yang gratis
  if (BAYAR.test(e.p) || e.tarif === 'bayar' || (e.p === 'gemini' && jenis === 'gambar') || jenis === 'video') return 2;
  return 1;
}
export const KATA_BIAYA = ['gratis', 'punya paket gratis', 'berbayar'];
export const bisaDitandai = (p) => biaya({ p }) === 1;
export const utamakanGratis = () => config().gratisDulu !== false;
const gratisDulu = (l) => (utamakanGratis() ? [...l].sort((a, b) => (biaya(a) === 2) - (biaya(b) === 2)) : l);
const tetap = (e, jenis) => config().list.some((x) => x.izin?.[jenis] && kunciAI(lengkap(x)) === kunciAI(e));
/** Boleh dipakai tanpa bertanya. izin: catatan persetujuan untuk satu permintaan. */
export const boleh = (e, jenis = 'teks', izin, m) => biaya(e, jenis, m) < 2 || tetap(e, jenis) || !!izin?.['ya' + jenis]?.includes(kunciAI(e));
export const DITOLAK = 'AI berbayar tidak dipakai karena Anda tidak mengizinkannya.';
let antre = Promise.resolve();
/** Anjurkan AI berbayar setelah yang gratis tidak bisa, dan minta persetujuan sebelum memakainya. Sekali ditolak, permintaan itu tidak bertanya lagi. */
export function minta(e, { jenis = 'teks', izin = {}, alasan = '', model, signal } = {}) {
  const tanya = async () => {
    if (signal?.aborted) throw abort();
    if (boleh(e, jenis, izin, model)) return true;
    if (izin['tidak' + jenis]) return false;
    const n = nameOf(e), g = jenis === 'gambar', pu = e.p === 'puter';
    const v = await dialog({ title: 'Lanjutkan dengan AI berbayar?', body: h('div.izin', null,
      alasan && h('p', null, alasan),
      h('p', null, `Anjuran: pakai ${n}${model ? ` (${model})` : ''}. ${HITUNG[jenis]}${g && e.p === 'gemini' ? ', dan paket gratis Gemini tidak mencakup gambar, jadi penagihan harus aktif di key Anda' : ''}.`),
      h('p', null, pu ? 'Puter mengambilnya dari jatah atau saldo akun Puter Anda. Bila tidak cukup, permintaannya ditolak.' : `Tagihannya datang dari ${n} ke pemilik key, bukan dari ${appName()}.`),
      h('p.mut', null, `"Izinkan seterusnya" berlaku untuk ${JENIS[jenis].toLowerCase()} dengan key ini, dan bisa dibatalkan kapan saja di Pengaturan, bagian AI.`)),
    buttons: [{ label: 'Jangan pakai', value: 'tidak' }, { label: 'Izinkan seterusnya', value: 'terus' }, { label: 'Sekali ini', value: 'sekali', primary: true }] });
    if (v === 'terus') beriIzin(e, jenis, true); else if (v === 'sekali') (izin['ya' + jenis] ||= []).push(kunciAI(e)); else izin['tidak' + jenis] = true;
    if (signal?.aborted) throw abort();
    return v === 'terus' || v === 'sekali';
  };
  const p = antre.then(tanya, tanya); antre = p.catch(() => {}); return p;
}
export function beriIzin(e, jenis, ya) {
  saveConfig({ list: config().list.map((x) => { if (kunciAI(lengkap(x)) !== kunciAI(lengkap(e))) return x; const { izin, ...s } = x, z = { ...izin }; if (ya) z[jenis] = Date.now(); else delete z[jenis]; return Object.keys(z).length ? { ...s, izin: z } : s; }) });
}
/** AI yang baru saja gagal dicoba paling akhir selama tiga menit, supaya percakapan tidak menunggunya di setiap langkah. */
const gagal = new Map();
export const kunciAI = (e) => e.p + e.url + (e.k || '');
export const lelah = (e) => gagal.set(kunciAI(e), Date.now());
export const urutkan = (l) => { const x = (e) => Date.now() - (gagal.get(kunciAI(e)) || 0) < 18e4; return gratisDulu([...l.filter((e) => !x(e)), ...l.filter(x)]); };
addEventListener('meja-ai', () => gagal.clear());
export const ready = () => chain().length > 0;

/* ---------- sambungan ---------- */
const here = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const abort = () => Object.assign(new Error('Dibatalkan'), { cancelled: true });
/** Satu permintaan. Hasil: {http, data, raw, net}, atau {http, blob} bila jawabannya gambar, suara, atau video. Gagal sambung tidak dilempar sebagai galat.
 * opsi.form: kolom multipart (teks atau Blob). opsi.biner: jawabannya boleh berupa file. */
export async function send(e, body, signal, jalur = '', opsi = {}) {
  if (e.p === 'puter') return (await import('./ai-puter.js')).kirim(e, body, signal, jalur);
  if (window.EkoHP) try { return await (await import('./hp.js')).ai(e, body, signal, jalur, opsi); } catch (x) { if (signal?.aborted) throw abort(); throw x; }
  // Di localhost, server dan perangkat adalah komputer yang sama, jadi lewat PHP dan tidak perlu izin CORS.
  if (e.p === 'lokal' && !here()) {
    const fd = opsi.form && formulir(opsi.form), head = { ...(body && { 'Content-Type': 'application/json' }), ...(e.k && { Authorization: 'Bearer ' + e.k }) };
    try {
      const r = await fetch(e.url + '/' + (jalur || (body ? 'chat/completions' : 'models')), { method: body || fd ? 'POST' : 'GET', headers: head, body: fd || (body && JSON.stringify(body)), signal, credentials: 'omit' });
      if (r.ok && opsi.biner && !/json|text/.test(r.headers.get('Content-Type') || '')) return { http: 200, blob: await r.blob() };
      const raw = await r.text();
      let data = null; try { data = JSON.parse(raw); } catch { /* bukan JSON */ }
      return { http: r.status, data, raw: data ? '' : raw.slice(0, 300) };
    } catch (x) { if (signal?.aborted) throw abort(); return { http: 0, net: 'cors' }; }
  }
  let r;
  try {
    r = await fetch('ai.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Meja': '1' }, body: JSON.stringify({ p: e.p, url: e.url, key: e.k || '', body, jalur, form: opsi.form && await titip(opsi.form), biner: !!opsi.biner }), signal, cache: 'no-store' });
    if (r.headers.get('X-Eko-File') === '1') return { http: 200, blob: await r.blob() };
    const j = JSON.parse(await r.text());
    return j.error ? { http: 0, own: j.error } : j;
  } catch (x) { if (signal?.aborted) throw abort(); return { http: 0, own: r ? `Server ${appName()} tidak bisa menjalankan ai.php. Fitur AI selain Mode Chat butuh PHP.` : `Server ${appName()} tidak bisa dihubungi. Periksa sambungan.` }; }
}
export const formulir = (f) => { const d = new FormData(); for (const [k, v] of Object.entries(f)) for (const x of [v].flat()) if (x instanceof Blob) d.append(k, x, x.name || 'file.' + (x.type.split('/')[1] || 'bin').replace(/;.*/, '')); else d.append(k, String(x)); return d; };
export const kode64 = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
const titip = async (f) => { const o = {}; for (const [k, v] of formulir(f)) (o[k] ||= []).push(v instanceof Blob ? { data: (await kode64(v)).split(',')[1], nama: v.name, tipe: v.type } : v); return o; };
export function detail(r) {
  const d = r.data, x = Array.isArray(d) ? d[0]?.error : d?.error || d?.errors?.[0];
  return String((typeof x === 'string' ? x : x?.message) || d?.message || d?.detail || r.raw || '');
}
export const HABIS = /quota|billing|credit|balance|kuota|saldo|insufficient|free allocation|neurons/i;
export function explain(e, r) {
  if (r.own) return r.own;
  const n = nameOf(e), ex = e.p === 'expert', pu = e.p === 'puter', local = ['lokal', 'server', 'custom'].includes(e.p);
  let m = detail(r);
  // Expert adalah layanan perantara: nama dan akun penyedia di belakangnya tidak ditampilkan
  if (ex) m = m.replace(/groq/gi, 'Expert').replace(/\s+in organization `[^`]*`/i, '').replace(/\s*Need more tokens\?[\s\S]*$/i, '').trim();
  const t = m ? ` (${m.slice(0, 220)})` : '';
  if (r.net === 'timeout') return `⏱️ ${n} tidak menjawab dalam batas waktu. Coba lagi, atau persingkat permintaannya.`;
  if (r.net === 'ssl') return `🔌 Sertifikat keamanan ${n} tidak bisa diperiksa. Periksa jam komputer dan curl.cainfo di php.ini.`;
  if (r.net === 'cors') return `🔌 AI lokal di ${e.url} tidak bisa dihubungi dari browser. Pastikan server-nya menyala dan CORS untuk ${location.origin} diizinkan.`;
  if (r.net) return local ? `🔌 Tidak ada yang menjawab di ${e.url}. Buka aplikasi AI-nya, muat satu model, lalu nyalakan server-nya.` : `🔌 Tidak bisa tersambung ke ${n}. Periksa sambungan internet.`;
  const quota = HABIS.test(m);
  if (r.http === 401 || (r.http === 400 && /api.?key/i.test(m))) return `🔑 ${ex ? 'Token Expert' : pu ? 'Sambungan ke akun Puter' : 'API key ' + n} ditolak: salah atau sudah tidak berlaku.${pu ? ' Masuk lagi di Pengaturan, bagian AI.' : ''}${t}`;
  if (r.http === 402 || (quota && [400, 403, 429].includes(r.http))) return `💳 Kuota atau saldo ${n} habis.${e.p === 'cloudflare' ? ' Jatah gratisnya terisi lagi setiap hari pukul 00.00 UTC (07.00 WIB).' : ''}${ex ? ' Perpanjang lewat bot Telegram Expert.' : ''}${t}`;
  if (r.http === 403) return `⛔ Akses ke ${n} ditolak. Paket, model, atau wilayahnya tidak diizinkan untuk key ini.${t}`;
  if (r.http === 404) return `❓ Model atau alamat ${n} tidak ditemukan. Pilih model lain di pengaturan AI.${t}`;
  if (r.http === 429) return `⏳ Batas permintaan ${n} per menit sedang penuh. Tunggu 1–2 menit.${t}`;
  if (tooBig(r, m)) return `📏 Permintaan terlalu panjang untuk ${n}. Pilih sebagian teks saja, atau pakai model lain.${t}`;
  if (r.http >= 500) return `🛠️ Server ${n} sedang bermasalah atau penuh. Coba lagi sebentar lagi.${t}`;
  if (r.http === 200) return `🧭 ${n} membalas dengan data yang tidak dikenal. Periksa alamat AI di pengaturan.`;
  return `⚠️ ${n} menolak permintaan (kode ${r.http}).${t}`;
}
export const tooBig = (r, m) => r.http === 413 || (r.http >= 400 && /too large|too long|reduce|context.?(length|size|window)|maximum context|too many tokens|max_(completion_)?tokens/i.test(m));

/* ---------- model ---------- */
const models = new Map(), sig = (e) => e.p + e.url + e.k;
const NOT_CHAT = /embed|whisper|tts|orpheus|dall-?e|imagen|veo|image|audio|speech|transcri|moderation|rerank|guard|aqa|lyria|realtime|search-preview|computer-use/i;
export async function listModels(e, signal) {
  const s = sig(e); if (models.has(s)) return models.get(s);
  const p = PROVIDERS[e.p] || {}; if (p.tetap) return p.tetap; if (e.p === 'puter') { const l = await (await import('./ai-puter.js')).daftar('chat', signal); models.set(s, l); return l; }
  const r = await send(e, null, signal), rows = r.data?.data || r.data?.models;
  let ids;
  if (r.http === 200 && Array.isArray(rows)) {
    ids = rows.filter((m) => m?.active !== false).map((m) => ({ id: String(m?.id || m?.name || m || '').replace(/^models\//, ''), n: m?.context_window || 0 })).filter((m) => m.id && !NOT_CHAT.test(m.id) && !(e.p === 'expert' && /groq/i.test(m.id)));
    if (e.p === 'expert') ids.sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));
    ids = [...new Set(ids.map((m) => m.id))];
    if (!ids.length) throw new Error(`${nameOf(e)} belum punya model chat${PROVIDERS[e.p]?.free ? '. Unduh atau muat satu model dulu di aplikasinya' : ''}.`);
  } else if (p.models && ![0, 401, 403].includes(r.http)) ids = p.models; else throw new Error(explain(e, r));
  models.set(s, ids);
  return ids;
}
export const pick = async (e, signal) => { if (e.m) return e.m; const l = await listModels(e, signal), f = PROVIDERS[e.p]?.prefer; if (e.p === 'openrouter') return l.find((x) => f.test(x)) || l.find(modelGratis) || 'openrouter/free'; return (f && l.find((x) => f.test(x))) || l[0]; };

/* ---------- percakapan ---------- */
export const sleep = (s, signal) => new Promise((ok, no) => { const t = setTimeout(ok, s * 1000); signal?.addEventListener('abort', () => { clearTimeout(t); no(abort()); }, { once: true }); });
export const clean = (s) => s.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
const join = (a, b) => (!a ? b.trimStart() : /^\s|^[.,;:!?)\]]/.test(b) || /\s$/.test(a) ? a + b : a + ' ' + b);
/** Sambung potongan jawaban apa adanya. Bagian yang diulang AI di awal sambungan dibuang. */
export function sambung(a, b) {
  if (!a) return b;
  b = b.replace(/^\s*```[a-z]*\s*\n/i, '');
  for (let n = Math.min(200, a.length, b.length); n > 7; n--) if (a.endsWith(b.slice(0, n))) return a + b.slice(n);
  return a + b;
}
export function waitFor(m, n) {
  const x = /try again in\s*(?:(\d+)m(?!s))?\s*(?:([\d.]+)s)?/i.exec(m), s = x && (+(x[1] || 0) * 60 + +(x[2] || 0));
  return s ? Math.ceil(s) + 1 : 3 * n;
}
/** Potong pesan terpanjang selain instruksi, untuk model dengan batas kecil. */
function shrink(msgs, k) {
  let at = -1; msgs.forEach((m, i) => { if (m.role !== 'system' && m.content.length > (msgs[at]?.content.length || 2000)) at = i; });
  if (at < 0) msgs.forEach((m, i) => { if (m.content.length > (msgs[at]?.content.length || 2000)) at = i; });
  return at < 0 ? null : msgs.map((m, i) => (i === at ? { ...m, content: m.content.slice(0, Math.max(1500, Math.floor(m.content.length * k))) + '\n\n[sebagian isi dipotong agar muat]' } : m));
}
const caps = new Map(), noTemp = new Set(), noEffort = new Set();
/** mentah: jawaban berisi blok JSON, jadi sambungannya tidak boleh ditambahi spasi. */
export async function one(e, input, { signal, onstatus, max = 6000, tries = 3, more = 8, patient, mentah }) {
  const model = await pick(e, signal), id = e.url + model;
  let base = input, msgs = input, out = '', left = more, fails = 0, limit = Math.min(max, PROVIDERS[e.p]?.max || max, caps.get(id) || (e.p === 'expert' ? (/gpt-oss/i.test(model) ? 2000 : 900) : max)), cut = false;
  for (let guard = 0; guard < 40; guard++) {
    onstatus?.(out ? `${nameOf(e)} melanjutkan tulisan…` : `${nameOf(e)} sedang menulis…`, clean(out));
    const body = { model, messages: msgs, [e.p === 'openai' ? 'max_completion_tokens' : 'max_tokens']: limit };
    if (!noTemp.has(id) && e.p !== 'claude' && !/^(o\d|gpt-5)/i.test(model)) body.temperature = 0.4;
    if (/gpt-oss/i.test(model) && !noEffort.has(id)) body.reasoning_effort = 'low'; // tanpa ini sebagian besar jatah kata habis untuk berpikir
    const r = await send(e, body, signal), ch = r.data?.choices?.[0], m = detail(r);
    if (r.http === 200 && ch) {
      let t = ch.message?.content ?? ch.text ?? ''; if (Array.isArray(t)) t = t.map((x) => x.text || '').join('');
      out = mentah ? sambung(out, t) : join(out, t);
      if (ch.finish_reason !== 'length') { if (!clean(out)) throw new Error(`📭 ${nameOf(e)} mengirim jawaban kosong. Coba lagi, atau pilih model lain.`); return { text: clean(out), by: nameOf(e), model, cut }; }
      if (!clean(out) || !t.trim()) { if (limit < max) { limit = Math.min(max, limit * 2); out = ''; if (--left > 0) continue; } throw new Error(`📏 Jatah token ${nameOf(e)} habis sebelum sempat menulis. Pilih model lain.`); }
      if (left-- <= 0) return { text: clean(out), by: nameOf(e), model, cut: true };
      msgs = [...base, { role: 'assistant', content: out }, { role: 'user', content: 'Jawabanmu terpotong. Lanjutkan tepat dari kata terakhir sampai selesai, tanpa mengulang dan tanpa kalimat pengantar.' }];
      fails = 0; continue;
    }
    if (/temperature/i.test(m) && !noTemp.has(id)) { noTemp.add(id); continue; }
    if (r.http >= 400 && r.http < 500 && /reasoning/i.test(m) && !noEffort.has(id)) { noEffort.add(id); continue; }
    if (tooBig(r, m) && fails++ < 6) {
      const lim = +(/Limit\s*:?\s*(\d+)/i.exec(m)?.[1] || 0), want = +(/Requested\s*:?\s*(\d+)/i.exec(m)?.[1] || 0);
      if (/output tokens? (per minute|limit|exceed)|\bOTPM\b/i.test(m) && lim && limit > lim - 24) { limit = Math.max(64, lim - 24); caps.set(id, limit); continue; }
      if (lim && want > lim && limit - (want - lim) > 600) { limit -= want - lim + 100; continue; }
      const k = lim && want ? Math.max(0.25, (lim * 0.6) / want) : 0.6, s = shrink(msgs, k);
      if (s) { msgs = s; base = shrink(base, k) || base; cut = true; continue; }
      if (limit > 1024) { limit = Math.floor(limit * 0.6); continue; }
    }
    if ((r.http === 429 || r.http >= 500) && !HABIS.test(m) && fails++ < tries) {
      const s = waitFor(m, fails);
      if (s <= (patient ? 65 : 10)) { onstatus?.(`${nameOf(e)} sedang penuh, mencoba lagi dalam ${s} detik…`, clean(out)); await sleep(s, signal); continue; }
    }
    if (clean(out)) return { text: clean(out), by: nameOf(e), model, cut: true };
    throw new Error(explain(e, r));
  }
  throw new Error(`⚠️ ${nameOf(e)} tidak selesai menjawab.`);
}
export const alasanTeks = (coba) => (coba.length ? `${coba.join(', ')} sudah dicoba tetapi belum bisa menyelesaikannya.` : 'Tidak ada AI gratis yang aktif di Pengaturan.');
/** Ditambahkan bila semua yang gratis gagal dan belum ada AI berbayar di Pengaturan. */
export const anjuran = (l) => (l.some((e) => biaya(e) === 2) ? '' : 'Anjuran: tambahkan AI lain di Pengaturan, bagian AI. AI berbayar biasanya lebih mampu untuk permintaan yang berat.');
/** Tanyakan ke AI. messages berformat OpenAI (isi teks). Hasil: {text, by, model, cut}. */
/** Satu AI diberi waktu terbatas, supaya yang diam tidak menahan pengguna dan giliran pindah ke AI berikutnya. */
export async function berbatas(e, detik, signal, kerja) {
  if (e.p === 'chat') return kerja(signal);
  const ac = new AbortController(), batal = () => ac.abort(); let habis = false; if (signal?.aborted) batal(); signal?.addEventListener('abort', batal);
  const t = setTimeout(() => { habis = true; ac.abort(); }, detik * 1000);
  try { return await kerja(ac.signal); } catch (x) { if (habis && !signal?.aborted) throw new Error(`⏱️ ${nameOf(e)} tidak selesai menjawab dalam ${detik} detik.`); throw x; } finally { clearTimeout(t); signal?.removeEventListener('abort', batal); }
}
export async function ask(messages, opt = {}) {
  const list = chain();
  if (!list.length) throw new Error('AI belum diatur. Isi token Expert atau pilih AI lain di Pengaturan, bagian AI.');
  if (list[0].p === 'chat') return manual(messages, opt);
  const notes = [], izin = opt.izin || {}, coba = [];
  for (const e of urutkan(list)) try {
    if (!await minta(e, { izin, alasan: alasanTeks(coba), model: e.m, signal: opt.signal })) { if (!notes.includes(DITOLAK)) notes.push(DITOLAK); continue; }
    coba.push(nameOf(e)); const patient = !list.some((x) => x !== e && boleh(x, 'teks', izin));
    return await berbatas(e, patient ? 240 : 90, opt.signal, (signal) => one(e, messages, { ...opt, signal, patient }));
  } catch (x) { if (x.cancelled) throw x; lelah(e); notes.push(x.message); if (e !== list.at(-1)) opt.onstatus?.(`${nameOf(e)} gagal, mencoba AI berikutnya…`); }
  throw new Error([notes.length > 1 ? `Semua AI yang dicoba gagal:\n${notes.map((n) => '• ' + n).join('\n')}` : notes[0], anjuran(list)].filter(Boolean).join('\n'));
}
/** Uji satu penyedia. */
export async function test(e) {
  const x = { ...e, url: e.url || PROVIDERS[e.p]?.url || EXPERT.url }, t = Date.now();
  const r = await one(x, [{ role: 'user', content: 'Ini uji sambungan. Balas hanya dengan satu kata: OK' }], { max: 1500, tries: 1, more: 1 });
  return `Tersambung. Model ${r.model} menjawab dalam ${((Date.now() - t) / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} detik.`;
}
export const expertEntry = (k) => ({ ...EXPERT, k });

/* ---------- Mode Chat ---------- */
const SITES = [['ChatGPT', 'https://chatgpt.com/', 'https://chatgpt.com/?q='], ['Claude', 'https://claude.ai/new', 'https://claude.ai/new?q='], ['Gemini', 'https://gemini.google.com/app'], ['Copilot', 'https://copilot.microsoft.com/']];
function oneText(msgs) {
  const sys = msgs.filter((m) => m.role === 'system'), rest = msgs.filter((m) => m.role !== 'system'), last = rest.pop();
  return [sys.length && '### INSTRUKSI\n' + sys.map((m) => m.content).join('\n\n'), rest.length && '### PERCAKAPAN SEBELUMNYA\n' + rest.map((m) => (m.role === 'assistant' ? 'AI:\n' : 'PENGGUNA:\n') + m.content).join('\n\n'), '### TUGAS\n' + last.content, '### CATATAN\nTulis jawabannya saja, tanpa kalimat pembuka atau penutup. Ikuti format yang diminta.'].filter(Boolean).join('\n\n');
}
export async function manual(msgs, { signal }) {
  const prompt = oneText(msgs), ans = h('textarea.f.ta', { rows: 7, placeholder: 'Tempel seluruh jawaban AI di sini', 'aria-label': 'Jawaban AI' });
  const go = ([, url, q]) => { window.open(q && prompt.length < 5000 ? q + encodeURIComponent(prompt) : url, '_blank', 'noopener'); copyText(prompt); };
  const body = h('div.mchat', null,
    h('p', null, h('b', null, '1. '), 'Buka chat AI langganan Anda. Prompt otomatis tersalin, lalu tempel dan kirim di sana.'),
    h('div.srow', null, SITES.map((s) => h('button.b', { type: 'button', onclick: () => go(s) }, icon('external-link', 15), s[0])), h('button.b', { type: 'button', onclick: () => copyText(prompt) }, icon('copy', 15), 'Salin prompt')),
    h('details', null, h('summary', null, `Lihat prompt (${prompt.length.toLocaleString('id-ID')} karakter)`), h('textarea.f.ta', { rows: 6, readOnly: true, value: prompt, 'aria-label': 'Prompt' })),
    h('p', null, h('b', null, '2. '), 'Salin jawabannya, lalu tempel di sini.'), ans);
  const v = await dialog({ title: 'Mode Chat', body, wide: true, buttons: [{ label: 'Batal' }, { label: 'Pakai jawaban', primary: true, run: () => {
    const t = clean(ans.value.replace(/\r\n/g, '\n')); if (!t) throw new Error('Tempel dulu jawabannya.');
    if (t === prompt.trim()) throw new Error('Yang ditempel masih prompt-nya. Tempel jawaban dari chat AI.');
    return t;
  } }] });
  if (!v || signal?.aborted) throw abort();
  return { text: v, by: 'Mode Chat' };
}
