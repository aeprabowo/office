// "Cari atau buat dengan AI" di menu gambar tiap editor: bisa dipakai tanpa asisten dan tanpa AI di Pengaturan.
import { toast } from './core.js';
import { pilihGambar, kredit } from './ai-cari.js';
import { ringan } from './ai-gambar.js';

/** Editor yang menerima gambar lewat cara yang sama seperti file yang diseret ke kanvasnya. */
const TUJUAN = { foto: ['#viewport', '.workspace'], video: ['.player-stage', '.home'], whiteboard: ['.canvas-wrap'] };

export async function sisipkan(host, frame) {
  const w = frame.contentWindow, d = frame.contentDocument, tujuan = (TUJUAN[host.app] || []).map((s) => d?.querySelector(s)).find((x) => x?.offsetWidth), pasangkan = !TUJUAN[host.app] && w?.ekoGambar;
  if (!tujuan && !pasangkan) return toast('Buka atau buat filenya dulu, lalu tambahkan gambar.');
  const v = await pilihGambar({ app: host.app }); if (!v) return;
  const blob = host.app === 'foto' ? v.blob : await ringan(v.blob);
  const alt = v.g ? `${v.g.judul} (${kredit(v.g)})` : v.kata || 'Gambar', f = new w.File([await blob.arrayBuffer()], `${alt.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 60)}.${/jpeg/.test(blob.type) ? 'jpg' : 'png'}`, { type: blob.type });
  if (pasangkan) await pasangkan(f, { alt });
  else {
    const dt = new w.DataTransfer(), r = tujuan.getBoundingClientRect(); dt.items.add(f);
    tujuan.dispatchEvent(new w.DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
  }
  toast('Gambar ditambahkan. Bisa diurungkan dengan Ctrl+Z.');
}
