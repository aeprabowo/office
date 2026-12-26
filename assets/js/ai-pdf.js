// Asisten AI di Editor PDF: menjawab dari isi PDF, dan memandu langkah demi langkah bila PDF-nya ingin diubah.
import { splitExt, createFile, get, read } from './core.js';
import { attach } from './ai-panel.js';
import { baca } from './berkas-teks.js';
import { pandu, tombolTampil } from './pemandu.js';

/** "[PANDU] Judul" lalu langkah bernomor. Nama tombol ditulis di antara tanda « dan ». */
export function langkahDari(t) {
  const m = /\[PANDU\][ \t]*([^\n]*)\n([\s\S]*)/i.exec(t); if (!m) return null;
  const l = m[2].split('\n').map((x) => /^\s*(?:\d+[.)]|[-*•])\s+(.+)$/.exec(x)?.[1]).filter(Boolean).slice(0, 10).map((x) => ({ teks: x.replace(/[«»]/g, '"').replace(/\*\*/g, ''), tombol: /«([^»]+)»/.exec(x)?.[1] || '' }));
  return l.length ? { judul: m[1].replace(/[*#]/g, '').trim() || 'Panduan', langkah: l } : null;
}
export function pasang(win, node, host) {
  let simpan = null, rev;
  const isi = async () => { const n = (await get('info', { id: node.id })).node; if (simpan && rev === n.rev) return simpan; simpan = await baca((await read(node.id)).blob, n.name); rev = n.rev; return simpan; };
  const ctx = {
    hint: 'Tanyakan isi PDF ini, atau minta dipandu mengubahnya…', rules: '',
    actions: [['Ringkas PDF ini', 'Ringkas isi PDF ini menjadi poin-poin penting dengan nomor halaman.'], ['Ambil data penting', 'Ambil tanggal, nama, nomor, dan angka penting dari PDF ini dalam bentuk tabel.'], ['Terjemahkan', 'Terjemahkan isi PDF ini ke bahasa Indonesia. Bila sudah berbahasa Indonesia, terjemahkan ke bahasa Inggris.'], ['Pandu saya mengubah PDF ini', 'Pandu saya langkah demi langkah untuk:']],
    source: async () => {
      ctx.rules = `Jawab pertanyaan hanya berdasarkan isi PDF dan sebutkan nomor halamannya. Bila tidak ada di PDF, katakan tidak ada. Anda tidak bisa mengubah PDF ini sendiri. Bila pengguna ingin mengubah, menandatangani, menandai, menggabung, atau mencetak PDF, jawab HANYA dengan baris pertama "[PANDU] judul singkat", lalu 2 sampai 8 langkah bernomor. Satu langkah satu tindakan. Nama tombol ditulis persis seperti di layar di antara tanda « dan ». Tombol yang sedang tampil: ${tombolTampil(host.frame?.contentDocument, 1500)}.`;
      try { const b = await isi(); return { title: 'Isi PDF', text: b.bagian.map((x) => (x.teks.startsWith('[halaman') ? x.teks : `[${x.nama}]\n${x.teks}`)).join('\n\n'), note: `Membaca ${b.bagian.length} halaman` }; } catch (e) { return { title: 'Isi PDF', text: '', note: e.message }; }
    },
    langsung: (r) => { const p = langkahDari(r); return p && pandu(host, p.judul, p.langkah) ? { teks: p.langkah.map((x, i) => `${i + 1}. ${x.teks}`).join('\n'), selesai: `Panduan "${p.judul}" tampil di layar.`, pandu: true } : null; },
    apply: (t) => [{ label: 'Jadikan dokumen', icon: 'file-text', run: async () => { const [{ fromHtml }, { toHtml }, { openNode }, { toOffice }] = await Promise.all([import('./doc.js'), import('./ai-format.js'), import('./apps.js'), import('./convert.js')]), nama = `Hasil AI ${splitExt(node.name)[0]}`, { ext, blob } = await toOffice('doc', fromHtml(toHtml(t)), nama); await openNode(await createFile(node.parent, nama + ext, blob)); } }],
  };
  attach(win, ctx);
  // di HP panel menutupi editor, jadi ditutup saat pemandu menunjukkan tombol
  host.tutupPanel = () => { if (win.body.classList.contains('hasai')) win.onback(); };
}
