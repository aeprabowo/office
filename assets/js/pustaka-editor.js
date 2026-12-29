// Pustaka referensi untuk editor Dokumen: dipakai pita Referensi dan asisten AI (lewat window.frameElement.eko.pustaka).
import * as P from './pustaka-data.js';
import { get } from './core.js';

const PANJANG = 5000, kata = (q) => String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
/** Bagian teks lengkap yang paling cocok dengan pertanyaan; tanpa pertanyaan, bagian awalnya. */
function cuplik(isi, q, huruf) {
  const k = kata(q), b = isi.bagian.flatMap((x) => { const o = []; for (let i = 0; i < x.teks.length; i += 1500) o.push({ nama: x.nama, t: x.teks.slice(i, i + 1600) }); return o; });
  const n = k.length ? b.map((x, i) => { const z = x.t.toLowerCase(); return { ...x, i, n: k.reduce((s, w) => s + Math.min(3, z.split(w).length - 1), 0) }; }).filter((x) => x.n).sort((x, y) => y.n - x.n) : b.map((x, i) => ({ ...x, i }));
  const out = []; let sisa = huruf; for (const x of n) { if (sisa < 300) break; out.push(x); sisa -= x.t.length; } return out.sort((x, y) => x.i - y.i).map((x) => `[${x.nama}] ${x.t}`).join('\n…\n');
}
export async function untuk(host) {
  await P.muat();
  return {
    semua: P.semua, sumber: () => P.semua().map(P.sumber), samakan: P.samakan, cari: P.cari, saring: P.saring, baris: P.baris,
    pilih: async (o) => { const r = await (await import('./pustaka.js')).pilih(o); return r && { sumber: r.l.map(P.sumber), halaman: r.halaman, entri: r.l }; },
    /** Isi satu sumber untuk AI: data, abstrak, catatan, tanda di PDF, dan bagian teks lengkap yang cocok. */
    async baca(e, q, hemat) {
      const l = [P.baris(e)], batas = hemat ? 2500 : PANJANG; if (e.ditarik) l.push('WARNING: this article was retracted by its publisher. Do not cite it.');
      if (e.abstrak) l.push(`Abstract: ${e.abstrak.slice(0, 2500)}`); if (e.catatan) l.push(`The user's notes: ${e.catatan.slice(0, 1500)}`);
      if (e.berkas) try {
        const c = await get('catatan', { id: e.berkas }), t = Object.values(c?.item || {}).map((x) => [x.kutip && `"${x.kutip.slice(0, 300)}"`, x.isi?.slice(0, 300)].filter(Boolean).join(' — ')).filter(Boolean).slice(0, 12); if (t.length) l.push(`The user's highlights in the file:\n${t.join('\n')}`);
        host.status?.(`Membaca ${P.penulisRingkas(e)}…`); const isi = await P.teksPenuh(e), s = cuplik(isi, q, batas); l.push(s ? `Passages from the full text${q ? ` about "${q}"` : ' (its beginning; give a question for other parts)'}:\n${s}` : `The full text has no passage about "${q}". Try other words, also in the language of the source.`);
      } catch (x) { l.push(`(The linked file could not be read: ${x.message})`); }
      if (!e.abstrak && !e.catatan && !e.berkas) l.push('Only the title and publication data are known, not the content. Do not say what this source found or argues; cite it only where its title alone is enough, or tell the user to add its abstract or PDF.');
      return l.join('\n');
    },
  };
}
