// Asisten yang bisa bekerja: AI meminta perintah (alat), ekoffice menjalankannya, lalu melaporkan hasilnya.
// Dipakai asisten di Dokumen, Spreadsheet, dan Presentasi, lewat editor/sdk.js.
// Ada dua cara. "Asli": fitur tools berformat OpenAI. "Teks": perintah ditulis AI sebagai blok JSON di jawabannya,
// sehingga model tanpa tools, Expert, dan Mode Chat pun bisa mengubah file.
import { ask, chain, urutkan, lelah, kunciAI, PROVIDERS, nameOf, one, send, detail, explain, tooBig, pick, sleep, clean, waitFor, manual, biaya, boleh, minta, alasanTeks, anjuran, DITOLAK, HABIS, berbatas } from './ai.js';
import { toast } from './core.js';

const KEY = 'eko-ai-cara', HEMAT = /^(expert|groq|cerebras|lokal|server)$/;
const cara = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const ingat = (id, v) => { const c = cara(); if (v) c[id] = [v, Date.now()]; else delete c[id]; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* penyimpanan penuh: dicoba lagi lain kali */ } };
/** Expert langsung memakai cara teks: batas per menitnya kecil, dan daftar alat lengkap Spreadsheet saja sudah melebihinya. */
const caraUntuk = (e, id) => { const c = cara()[id]; return c && Date.now() - c[1] < 7 * 864e5 ? c[0] : e.p === 'expert' ? 'teks' : 'asli'; };

const CATATAN = /\n+\((Dikerjakan oleh|Gambar dibuat oleh|Gambar dari|Anjuran:) [^\n]*\)\s*$/;
/* ---------- merapikan percakapan ---------- */
const teksDari = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => (typeof x === 'string' ? x : x?.text ?? (typeof x?.content === 'string' ? x.content : ''))).filter(Boolean).join('\n') : c == null ? '' : String(c));
/** Editor Puter menulis sebagian pesan dalam bentuk khusus Claude. Semuanya dijadikan format OpenAI. */
export async function rapikan(messages) {
  const out = [];
  for (let m of messages) {
    if (m.role === 'assistant' && typeof m.content === 'string') m = { ...m, content: m.content.replace(CATATAN, '') };
    if (Array.isArray(m.content)) {
      const hasil = m.content.filter((c) => c?.type === 'tool_result'), sisa = m.content.filter((c) => c?.type !== 'tool_result');
      for (const t of hasil) out.push({ role: 'tool', tool_call_id: t.tool_use_id, content: teksDari(t.content) });
      if (hasil.length && !sisa.length) continue;
      const isi = [];
      for (const c of sisa) {
        if (c.type === 'image' && c.source) isi.push({ type: 'image_url', image_url: { url: `data:${c.source.media_type};base64,${c.source.data}` } });
        else if (c.type === 'document' && c.source?.data) isi.push({ type: 'text', text: await pdfTeks(c) });
        else if (c.type === 'document') isi.push({ type: 'text', text: `${c.title || ''}\n${teksDari(c.source?.content ?? c.source?.data ?? '')}` });
        else if (c.type === 'image_url') isi.push(c); else isi.push({ type: 'text', text: teksDari([c]) });
      }
      out.push({ role: m.role, content: isi.every((c) => c.type === 'text') ? isi.map((c) => c.text).join('\n') : isi, ...(m.tool_calls && { tool_calls: m.tool_calls }) });
    } else out.push({ role: m.role, content: m.content ?? null, ...(m.tool_calls?.length && { tool_calls: m.tool_calls }), ...(m.tool_call_id && { tool_call_id: m.tool_call_id }) });
  }
  return out;
}
const sudah = new Map(), biner = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
/** Lampiran dikirim ulang di setiap giliran, jadi hasil bacanya disimpan selama jendela terbuka. */
const sekali = (k, f) => { if (!sudah.has(k)) { if (sudah.size > 20) sudah.delete(sudah.keys().next().value); const p = f(); sudah.set(k, p); p.catch(() => sudah.delete(k)); } return sudah.get(k); };
const kunci = (d) => d.length + d.slice(-80) + d.slice(d.length >> 1, (d.length >> 1) + 80);
async function pdfTeks(c) {
  try { const { baca } = await import('./berkas-teks.js'), b = await sekali(kunci(c.source.data), () => baca(new Blob([biner(c.source.data)], { type: 'application/pdf' }), c.title || 'lampiran.pdf')); return `Text of the attached PDF ${c.title || ''}:\n${b.bagian.map((x) => `[${x.nama}]\n${x.teks}`).join('\n\n').slice(0, 60000)}`; }
  catch (x) { return `[The attached PDF could not be read: ${x.message}]`; }
}
async function gambarTeks(url) {
  const m = /^data:(.*?);base64,(.*)$/.exec(url); if (!m) return '[image]';
  try {
    const t = await sekali(kunci(m[2]), async () => { const b = new Blob([biner(m[2])], { type: m[1] }), g = await createImageBitmap(b), { bacaGambar } = await import('./pindai-teks.js'), r = await bacaGambar(b, { w: g.width, h: g.height }); g.close?.(); return r.teks; });
    return t.trim() ? `[Attached picture. You cannot see it; this is the text on it, read by OCR:]\n${t.slice(0, 8000)}` : '[Attached picture without readable text. You cannot see it; say so if it matters.]';
  } catch { return '[Attached picture that you cannot see.]'; }
}

/* ---------- cara teks ---------- */
const jenis = (s, d = 0) => {
  if (!s) return 'any'; if (s.enum) return s.enum.map((x) => JSON.stringify(x)).join('|'); if (s.const !== undefined) return JSON.stringify(s.const);
  const t = [s.type].flat(); if (t.length > 1) return t.join('|');
  if (t[0] === 'array') { const i = jenis(s.items, d + 1); return (/[|]/.test(i) && !/^\{/.test(i) ? `(${i})` : i) + '[]'; }
  if (t[0] === 'object' && s.properties) return `{${isi(s, d + 1)}}`;
  return { integer: 'int' }[t[0]] || t[0] || 'any';
};
const contoh = (d = '') => { const m = /(?:e\.g\.|such as|like) ("[^"]{1,40}")/.exec(d); return m ? ` e.g. ${m[1]}` : ''; };
const isi = (s, d) => Object.entries(s.properties || {}).map(([k, v]) => `${k}${s.required?.includes(k) ? '' : '?'}: ${jenis(v, d)}${d ? '' : contoh(v.description)}`).join(', ');
const singkat = (t = '', n = 170) => { t = t.replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const c = t.slice(0, n), i = Math.max(c.lastIndexOf('. '), c.lastIndexOf('; ')); return i > 50 ? c.slice(0, i + 1) : c.slice(0, c.lastIndexOf(' ')) + '…'; };
export const tandaTangan = (t, n) => `- ${t.function.name}(${isi(t.function.parameters || {}, 0)}): ${singkat(t.function.description, n)}`;
const ATURAN = (defs, n) => `# Running commands
You work inside the app through commands. There is no native function calling here: to run commands, end your reply with exactly ONE block like this:
\`\`\`commands
{"calls":[{"name":"command_name","args":{"key":"value"}}],"done":"Short closing message to the user in their language, saying what was changed"}
\`\`\`
- The app runs the calls in order and sends you the results. Put all calls you already know into one block, in order.
- Add "done" only when these calls complete the whole request and you do not need to see their results. Leave "done" out when you must read something first.
- The block is strict JSON: double quotes, no comments, line breaks inside strings written as \\n.
- A reply without a block is your final answer. Never claim a change you did not make with a command, and never show the block or command names to the user as an explanation.
- When the request asks for a change, make it with commands instead of describing how to do it.

Commands ("?" marks optional arguments):
${defs.map((t) => tandaTangan(t, n)).join('\n')}`;
const longgar = (t) => { try { return JSON.parse(t); } catch { /* dicoba setelah dirapikan */ }
  let s = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q && c === '\\') { s += c + (t[++i] ?? ''); continue; } if (c === '"') q = !q; s += q && c === '\n' ? '\\n' : q && c === '\t' ? '\\t' : q && c === '\r' ? '' : c; }
  s = s.replace(/,(\s*[}\]])/g, '$1'); try { return JSON.parse(s); } catch { return undefined; } };
/** Objek atau larik JSON pertama yang utuh, mulai dari letak i. */
function potong(t, i) { let d = 0, q = false; for (let k = i; k < t.length; k++) { const c = t[k]; if (q) { if (c === '\\') k++; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{' || c === '[') d++; else if ((c === '}' || c === ']') && --d === 0) return t.slice(i, k + 1); } return null; }
/** Jawaban cara teks menjadi {text, calls, done, rusak}. */
export function uraikan(t, nama) {
  const m = /```[ \t]*(commands|command|tool_calls|tool_call|tools|json)?[ \t]*\r?\n?\s*(?=[{[])/i.exec(t); let at = m ? m.index + m[0].length : t.search(/\{\s*"(calls|name|tool_calls)"\s*:/);
  if (at < 0) return { text: t.trim(), calls: [] };
  const src = potong(t, at), d = src ? longgar(src) : undefined, kenal = (x) => x && typeof x === 'object' && nama.has(x.name || x.function?.name || x.command);
  const l = d && (Array.isArray(d) ? d : Array.isArray(d.calls) ? d.calls : Array.isArray(d.tool_calls) ? d.tool_calls : [d]);
  if (!l || !l.some(kenal)) {
    const niat = /commands?|tool/i.test(m?.[1] || '') || /"(calls|tool_calls)"\s*:/.test(t.slice(at, at + 40));
    return niat ? { text: t.slice(0, m ? m.index : at).trim(), calls: [], rusak: src ? l?.[0]?.name ? `unknown command "${l[0].name}"` : 'the JSON is not valid' : 'the block is not finished' } : { text: t.trim(), calls: [] };
  }
  const calls = l.filter(kenal).map((x) => { let a = x.args ?? x.arguments ?? x.parameters ?? x.input ?? x.function?.arguments; if (typeof a === 'string') a = longgar(a); if (a === undefined) { const { name, command, id, type, function: f, ...sisa } = x; a = sisa; } return { name: x.name || x.function?.name || x.command, args: a || {} }; });
  return { text: t.slice(0, m ? m.index : at).replace(/```\s*$/, '').trim(), calls, done: typeof d.done === 'string' ? d.done.trim() : '' };
}
const GAGAL = /^\s*(error|not run|the user (declined|stopped|refused))|#(REF|NAME|VALUE|DIV\/0|N\/A|SPILL|NUM)/i;
/** hemat: penyedia dengan batas kecil per menit, seluruh permintaan dijaga sekitar 6.000 token. */
async function pesanTeks(msgs, defs, hemat, tanpaOcr) {
  const out = [], sys = [], tol = new Map(defs.map((t) => [t.function.name, t])), nama = new Map(), push = (role, content) => { if (out.at(-1)?.role === role) out.at(-1).content += '\n\n' + content; else out.push({ role, content }); };
  let akhir = -1; msgs.forEach((m, i) => { if (m.role === 'user') akhir = i; });
  for (const [i, m] of msgs.entries()) {
    if (m.role === 'system') { sys.push(teksDari(m.content)); continue; }
    if (m.role === 'tool') {
      const n = nama.get(m.tool_call_id) || 'command', c = teksDari(m.content), t = tol.get(n), lama = i < akhir;
      push('user', `[Result of ${n}]\n${lama && c.length > 400 ? c.slice(0, 400) + ' […]' : c}${!lama && /^\s*error/i.test(c) && t ? `\nFull definition of ${n}: ${JSON.stringify(t.function.parameters)}` : ''}`);
    } else if (m.role === 'assistant') {
      const calls = (m.tool_calls || []).map((c) => { const f = c.function || {}; nama.set(c.id, f.name); return { name: f.name, args: typeof f.arguments === 'string' ? longgar(f.arguments) ?? {} : f.arguments || {} }; });
      let j = JSON.stringify({ calls }); if (i < akhir && j.length > 400) j = JSON.stringify({ calls: calls.map((c) => ({ name: c.name, args: {} })) });
      push('assistant', [teksDari(m.content), calls.length && '```commands\n' + j + '\n```'].filter(Boolean).join('\n\n') || '-');
    } else {
      let c = m.content; if (Array.isArray(c)) c = (await Promise.all(c.map((x) => (x.type === 'image_url' ? tanpaOcr ? '[Attached preview that you cannot see. Work from the description.]' : gambarTeks(x.image_url.url) : teksDari([x]))))).join('\n'); push('user', teksDari(c) || '-');
    }
  }
  // giliran tertua dibuang lebih dulu bila percakapan terlalu panjang; giliran terbaru selalu utuh
  const kepala = sys.join('\n\n') + '\n\n' + ATURAN(defs, hemat && defs.length > 25 ? 95 : 360), batas = hemat ? Math.max(6000, 23000 - kepala.length) : 90000; let n = out.reduce((a, m) => a + m.content.length, 0);
  while (n > batas && out.length > 3 && out.slice(2).some((m) => m.role === 'user' && !m.content.startsWith('[Result'))) { const x = out.splice(0, 2); n -= x[0].content.length + x[1].content.length; }
  // tugas panjang: hasil perintah yang lebih lama diringkas, dua giliran terakhir tetap utuh
  for (let i = 0; n > batas && i < out.length - 3; i++) { const m = out[i], h = m.content.startsWith('[Result of'); if (m.content.length < 500 || m.role === 'user' && !h) continue; const c = h ? m.content.slice(0, 300) + ' […shortened; read it again if you still need it]' : m.content.replace(/```commands[\s\S]*$/, (x) => (x.length > 400 ? '```commands\n{"calls":[]}\n```' : x)); n -= m.content.length - c.length; m.content = c; }
  if (out[0]?.role === 'assistant') out.unshift({ role: 'user', content: '[earlier conversation left out]' });
  return [{ role: 'system', content: kepala }, ...out];
}
let urut = 0; const idBaru = () => `eko_${Date.now().toString(36)}_${(++urut).toString(36)}`;
async function caraTeks(e, msgs, defs, { signal, onstatus, max, sabar = true, tanpaOcr }) {
  const nama = new Set(defs.map((t) => t.function.name)), pm = await pesanTeks(msgs, defs, HEMAT.test(e.p) || e.p === 'chat', tanpaOcr), opt = { signal, onstatus, max: Math.min(max || 6000, 8000), patient: sabar, mentah: true };
  let r = e.p === 'chat' ? await manual(pm, opt) : await one(e, pm, opt), u = uraikan(r.text, nama);
  if (u.rusak) {
    const ulang = [...pm, { role: 'assistant', content: r.text.slice(-3000) }, { role: 'user', content: `Your commands were not run: ${u.rusak}. Reply again with one complete, valid \`\`\`commands block, in smaller pieces if it was long.` }];
    r = e.p === 'chat' ? await manual(ulang, opt) : await one(e, ulang, opt); u = uraikan(r.text, nama);
    if (u.rusak) throw new Error(`🧩 ${nameOf(e)}${r.model ? ` (${r.model})` : ''} menulis perintah yang tidak bisa dijalankan. Coba lagi dengan permintaan yang lebih pendek, atau pilih model lain di Pengaturan ekoffice, bagian AI.`);
  }
  return { text: u.text, done: u.calls.length ? u.done : '', calls: u.calls.map((c) => ({ id: idBaru(), type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })), cut: !!r.cut && !u.calls.length };
}

/* ---------- cara asli ---------- */
const pindah = (tetap) => Object.assign(new Error('pindah'), { pindah: true, tetap });
async function caraAsli(e, model, msgs, defs, { signal, onstatus, max, sabar = true }) {
  let limit = Math.min(max || 4096, PROVIDERS[e.p]?.max || 16000), fails = 0, salah = 0;
  for (let guard = 0; guard < 12; guard++) {
    onstatus?.(`${nameOf(e)} sedang bekerja…`);
    const r = await send(e, { model, messages: msgs, [e.p === 'openai' ? 'max_completion_tokens' : 'max_tokens']: limit, ...(defs.length && { tools: defs }) }, signal), ch = r.data?.choices?.[0], m = detail(r);
    if (r.http === 200 && ch) return { text: clean(teksDari(ch.message?.content)), calls: (ch.message?.tool_calls || []).map((c) => ({ ...c, id: c.id || idBaru() })), cut: ch.finish_reason === 'length' };
    if (tooBig(r, m)) { if (limit > 4000) { limit = 4000; continue; } if (defs.length) throw pindah(true); if (limit > 900) { limit = Math.max(900, limit >> 1); continue; } }
    if ((r.http === 429 || r.http >= 500) && !HABIS.test(m) && fails++ < 3) { const s = waitFor(m, fails); if (s <= (sabar ? 65 : 10)) { onstatus?.(`${nameOf(e)} sedang penuh, mencoba lagi dalam ${s} detik…`); await sleep(s, signal); continue; } }
    if (defs.length && (r.http === 400 || r.http === 404 || r.http === 422) && /tool|function|schema/i.test(m)) { if (/failed_generation|failed to (call|parse)|validation failed/i.test(m + JSON.stringify(r.data || '').slice(0, 600)) && !salah++) continue; throw pindah(!salah); }
    throw new Error(explain(e, r));
  }
  throw new Error(`⚠️ ${nameOf(e)} tidak selesai menjawab.`);
}
/** Penyedia yang modelnya bisa melihat gambar. Yang lain hanya menerima teks hasil OCR. */
const MATA = /^(gemini|openai|claude|xai|mistral)$/;
/** Jawaban pendek yang isinya mengaku tidak mampu, bukan hasil kerja. */
const TOLAK = /\b(tidak|belum|tak) (bisa|dapat|mampu|memiliki kemampuan|punya (kemampuan|akses))\b.{0,80}\b(gambar|menggambar|mengubah|mengedit|membuat|membuka|melihat|menjalankan|mengakses)|\b(can(?:no|')t|cannot|unable to|not able to|don't have (the ability|access))\b.{0,80}\b(draw|image|picture|edit|change|create|open|see|run|access)/i;
/**
 * Satu giliran, dari AI pertama yang sanggup. Bila AI utama gagal, menulis perintah yang rusak, atau mengaku tidak
 * mampu, AI berikutnya di Pengaturan yang mengerjakan. r.oleh berisi siapa penggantinya dan mengapa.
 */
async function tanya(msgs, defs, opt) {
  const asal = chain(), notes = []; if (!asal.length) throw new Error('AI belum diatur. Isi token Expert atau pilih AI lain di Pengaturan ekoffice, bagian AI.');
  const lihat = msgs.some((m) => Array.isArray(m.content) && m.content.some((c) => c.type === 'image_url')), urut = [...urutkan(asal)].sort((a, b) => (kunciAI(b) === opt.pengganti) - (kunciAI(a) === opt.pengganti)), list = lihat ? [...urut.filter((e) => MATA.test(e.p)), ...urut.filter((e) => !MATA.test(e.p))] : urut;
  const utama = asal[0], baru = msgs.at(-1)?.role === 'user', izin = opt.izin || {}, coba = [], o = { ...opt }; let cadangan = null, sebab = lihat && !MATA.test(utama.p) ? 'tidak bisa melihat gambar' : 'baru saja gagal';
  const jadi = (r, e) => (e === utama ? r : { ...r, oleh: { kunci: kunciAI(e), nama: nameOf(e) + (biaya(e) === 2 ? ' (berbayar)' : ''), utama: nameOf(utama), sebab } });
  const satu = async (e, o) => {
    if (e.p === 'chat') return caraTeks(e, msgs, defs, o);
    const model = await pick(e, o.signal), id = e.url + model, x = { ...e, m: model };
    if (!defs.length && lihat && MATA.test(e.p) || (defs.length ? caraUntuk(e, id) === 'asli' : e.p !== 'expert')) try {
      const r = await caraAsli(x, model, msgs, defs, o); if (!defs.length || r.calls.length) return r;
      // ada model yang menulis perintahnya sebagai teks biasa walau fitur tools tersedia
      const u = uraikan(r.text, new Set(defs.map((t) => t.function.name))); return u.calls.length ? { text: u.text, done: u.done, calls: u.calls.map((c) => ({ id: idBaru(), type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })), cut: false } : r;
    } catch (z) { if (!z.pindah) throw z; if (z.tetap) ingat(id, 'teks'); }
    return caraTeks(x, msgs, defs, o);
  };
  for (const [i, e] of list.entries()) try {
    if (!boleh(e, 'teks', izin)) opt.onstatus?.('Menunggu persetujuan Anda…');
    const alasan = cadangan ? `${coba.join(', ')} tidak bisa mengerjakan permintaan ini.` : lihat && MATA.test(e.p) && !coba.length ? 'Permintaan ini berisi gambar. AI gratis di Pengaturan hanya bisa membaca teksnya, tidak bisa melihat gambarnya.' : alasanTeks(coba);
    if (!await minta(e, { izin, alasan, model: e.m, signal: opt.signal })) { if (!notes.includes(DITOLAK)) notes.push(DITOLAK); continue; }
    coba.push(nameOf(e)); o.sabar = !list.some((x) => x !== e && boleh(x, 'teks', izin));
    // AI yang masih punya pengganti diberi waktu lebih pendek
    const r = await berbatas(e, (o.sabar ? 240 : 90) * (opt.singkat ? 0.65 : 1), opt.signal, (signal) => satu(e, { ...o, signal }));
    if (defs.length && baru && !r.calls.length && i < list.length - 1 && r.text.length < 600 && TOLAK.test(r.text)) { cadangan ||= r; sebab = 'tidak bisa mengerjakannya'; opt.onstatus?.(`${nameOf(e)} tidak bisa, mencoba AI berikutnya…`); continue; }
    const tolak = defs.length && baru && !r.calls.length && r.text.length < 600 && TOLAK.test(r.text);
    if (tolak) return { ...(cadangan || jadi(r, e)), anjuran: anjuran(list) };
    return jadi(r, e);
  } catch (x) { if (x.cancelled) throw x; lelah(e); notes.push(x.message); if (e === utama) sebab = singkatSebab(x.message); if (i < list.length - 1) opt.onstatus?.(`${nameOf(e)} gagal, mencoba AI berikutnya…`); }
  if (cadangan) return { ...cadangan, anjuran: anjuran(list) };
  throw new Error([notes.length > 1 ? `Semua AI yang dicoba gagal:\n${notes.map((n) => '• ' + n).join('\n')}` : notes[0], anjuran(list)].filter(Boolean).join('\n'));
}
const singkatSebab = (m) => (/^💳/.test(m) ? 'kuotanya habis' : /^🔑/.test(m) ? 'token atau key-nya ditolak' : /^⏱️/.test(m) ? 'terlalu lama menjawab' : /^⏳/.test(m) ? 'batas per menitnya penuh' : /^🧩/.test(m) ? 'tidak bisa menjalankan perintahnya' : /^📏/.test(m) ? 'permintaannya terlalu panjang' : 'gagal menjawab');

/** Jawaban berupa petunjuk untuk pengguna: daftar langkah yang menyuruh mengeklik atau membuka menu. */
const MENERANGKAN = (t) => { const l = t.split('\n').filter((x) => /^\s*(\d+[.)]|[-*•])\s/.test(x)); return l.length > 1 && l.filter((x) => /\b(klik|pilih|buka|tekan|ketuk|masuk ke|gunakan (menu|alat)|seret|click|select|open|press|choose|drag)\b/i.test(x)).length >= 2; };
const TANYA = /^\s*(bagaimana|gimana|apa|apakah|kenapa|mengapa|di ?mana|cara|jelaskan|how|what|why|where|explain)\b/i, permintaan = (c) => teksDari(c).replace(/^[\s\S]*(<\/\w+_state>|\n\[Request\]\n)\s*/, '');

/* ---------- percakapan dari editor ---------- */
const sesi = new WeakMap(), kunciPesan = (m) => m.tool_calls?.[0]?.id || 't:' + teksDari(m.content).trim().slice(0, 200);
/**
 * Satu balasan untuk asisten di editor. host adalah penghubung editor (office.js): host.berkas berisi file tambahan pilihan
 * pengguna, host.status(teks) menampilkan kemajuan. Alat milik ekoffice (membaca file tambahan, membuat file baru) dijalankan
 * di sini; alat milik editor dikembalikan supaya dijalankan editor.
 */
export async function chat(messages, opt = {}, host = {}) {
  if (messages.at(-1)?.role === 'user') { host.oleh = host.pelukis = null; host.gambarKe = 0; host.izin = {}; host.sumber = []; host.pilihAI = false; }
  const r = await balas(messages, opt, host);
  // jawaban penutup menyebut penggantinya, karena isi permintaan ikut terkirim ke penyedia itu
  if (!opt.tools?.length || r.calls?.length) return r;
  const catatan = [host.oleh && `Dikerjakan oleh ${host.oleh.nama} karena ${host.oleh.utama} ${host.oleh.sebab}.`, host.pelukis && !r.text.includes(host.pelukis) && `Gambar dibuat oleh ${host.pelukis}${host.pelukisBayar ? ' (berbayar)' : ''}.`, host.sumber?.length && `Gambar dari ${host.sumber.join('; ')}. Cantumkan sumber ini bila filenya dibagikan.`, r.anjuran].filter(Boolean);
  return catatan.length ? { ...r, text: `${r.text}\n\n(${catatan.join(' ')})` } : r;
}
async function balas(messages, { tools, max = 4096, signal } = {}, host = {}) {
  if (!tools?.length && messages.every((m) => typeof m.content === 'string')) return ask(messages, { signal, izin: host.izin, max: Math.min(max || 6000, 8000), onstatus: host.status }).finally(() => host.status?.(''));
  const msgs = await rapikan(messages), S = sesi.get(host) || { sisip: new Map(), tutup: new Map() }; sesi.set(host, S);
  const defs = (tools || []).map((t) => ({ type: 'function', function: { name: t.function?.name || t.name, description: t.function?.description || t.description, parameters: t.function?.parameters || t.input_schema || { type: 'object', properties: {} } } }));
  // satu permintaan diselesaikan AI yang sama: sekali diganti, penggantinya meneruskan sampai selesai
  const foto = host.app === 'foto', media = foto || host.app === 'video', opt = { signal, max, onstatus: host.status, izin: host.izin, pengganti: host.oleh?.kunci, singkat: media, tanpaOcr: media };
  try {
    const catat = (r) => { if (r.oleh) { if (host.oleh?.kunci !== r.oleh.kunci) host.oleh = r.oleh; opt.pengganti = r.oleh.kunci; } return r; };
    if (!defs.length) { const r = catat(await tanya(msgs, defs, opt)); if (r.oleh) toast(`Dikerjakan oleh ${r.oleh.nama} karena ${r.oleh.utama} ${r.oleh.sebab}.`); return r; }
    // perintah terakhir sudah menutup permintaan dan semuanya berhasil: tidak perlu bertanya lagi ke AI
    let i = msgs.length; while (i && msgs[i - 1].role === 'tool') i--;
    if (i < msgs.length && msgs[i - 1]?.tool_calls) { const t = S.tutup.get(msgs[i - 1].tool_calls.at(-1).id); if (t && msgs.slice(i).length === msgs[i - 1].tool_calls.length && !msgs.slice(i).some((m) => GAGAL.test(teksDari(m.content)))) return { text: t, calls: [], cut: false }; }
    const B = await import('./ai-berkas.js'), milik = foto ? [] : B.alat(host), nama = new Set(milik.map((t) => t.function.name)), all = [...defs, ...milik];
    if (msgs.at(-1)?.role === 'user' && typeof msgs.at(-1).content === 'string') { const t = await B.gambarCepat(host, msgs.at(-1).content, signal); if (t) return { text: t, calls: [], cut: false }; }
    const full = []; for (const m of msgs) { if (m.role === 'assistant') full.push(...(S.sisip.get(kunciPesan(m)) || [])); full.push(m); }
    const p = full.find((m) => m.role === 'system'), tambah = await B.petunjuk(host); if (p) full[full.indexOf(p)] = { ...p, content: teksDari(p.content) + '\n\n' + tambah }; else full.unshift({ role: 'system', content: tambah });
    const tanyaan = msgs.at(-1)?.role === 'user' && B.mintaGambar(teksDari(msgs.at(-1).content).replace(/^[\s\S]*(<\/\w+_state>|\n\[Request\]\n)\s*/, '')) && nama.has('create_picture'); let ditegur = false;
    const simpan = [];
    for (let putaran = 0; putaran < 14; putaran++) {
      const r = catat(await tanya(full, all, opt)), kita = r.calls.filter((c) => nama.has(c.function?.name)), mereka = r.calls.filter((c) => !nama.has(c.function?.name));
      if (kita.length) {
        const x = [{ role: 'assistant', content: mereka.length ? null : r.text || null, tool_calls: kita }]; let akhir = '';
        for (const c of kita) { let a = c.function.arguments; if (typeof a === 'string') a = longgar(a || '{}') || {}; const h = await B.jalankan(host, c.function.name, a, { signal }).catch((z) => { if (z.cancelled) throw z; return { teks: 'Error: ' + z.message }; }); if (h.selesai) akhir = h.selesai; x.push({ role: 'tool', tool_call_id: c.id, content: h.teks }); }
        full.push(...x); simpan.push(...x);
        if (!mereka.length) { if (r.done && !x.some((m) => m.role === 'tool' && GAGAL.test(m.content)) || akhir) { const t = r.done || akhir; S.sisip.set('t:' + t.trim().slice(0, 200), simpan); return { text: t, calls: [], cut: false }; } continue; }
      }
      // diminta gambar tetapi hanya dijawab dengan kata-kata: AI diingatkan sekali
      if (tanyaan && !ditegur && !r.calls.length && !simpan.length && !/\?\s*$/.test(r.text)) { ditegur = true; full.push({ role: 'assistant', content: r.text || '-' }, { role: 'user', content: 'No picture has been added yet. Call create_picture now for the picture I asked for; choose the subject from the open file.' }); continue; }
      // AI hanya menerangkan caranya, padahal diminta mengerjakan: diingatkan sekali
      if (!foto && !ditegur && !r.calls.length && !simpan.length && msgs.at(-1)?.role === 'user' && MENERANGKAN(r.text) && !TANYA.test(permintaan(msgs.at(-1).content))) { ditegur = true; full.push({ role: 'assistant', content: r.text }, { role: 'user', content: 'You only described it; the file has not changed. Do the work yourself now with commands. Only for the parts that no command can do, call guide_user with those steps.' }); continue; }
      if (simpan.length) { S.sisip.set(mereka[0]?.id || 't:' + r.text.trim().slice(0, 200), simpan); if (S.sisip.size > 12) S.sisip.delete(S.sisip.keys().next().value); }
      if (r.done && mereka.length) S.tutup.set(mereka.at(-1).id, r.done);
      return { text: r.text, calls: mereka, cut: r.cut, anjuran: r.anjuran };
    }
    return { text: 'Saya berhenti karena langkahnya terlalu banyak. Tulis "lanjutkan" bila ingin diteruskan.', calls: [], cut: false };
  } finally { host.status?.(''); }
}
/** Uji apakah AI yang aktif bisa menjalankan perintah. Hasilnya kalimat untuk Pengaturan. */
export async function ujiAlat() {
  const defs = [{ type: 'function', function: { name: 'write_cells', description: 'Write values into cells.', parameters: { type: 'object', properties: { start_cell: { type: 'string', description: 'Top-left cell, e.g. "B2"' }, values: { type: 'array', items: { type: 'array', items: { type: 'number' } } } }, required: ['start_cell', 'values'] } } }], e = chain()[0], t0 = Date.now();
  const r = await tanya([{ role: 'system', content: 'You edit a spreadsheet with commands.' }, { role: 'user', content: 'Tulis angka 1 sampai 3 ke bawah mulai sel H1.' }], defs, { max: 1500 }), c = r.calls[0]; let a = {}; try { a = JSON.parse(c?.function.arguments || '{}'); } catch { /* dinilai di bawah */ }
  if (c?.function.name !== 'write_cells' || !Array.isArray(a.values) || a.values.flat().join() !== '1,2,3') throw new Error(`${nameOf(e)} tersambung, tetapi perintahnya belum tepat. Asisten mungkin sering salah; model yang lebih besar biasanya lebih baik.`);
  return `${nameOf(e)} bisa mengubah file (${((Date.now() - t0) / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} detik).`;
}
