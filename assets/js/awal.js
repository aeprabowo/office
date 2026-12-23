// Dimuat sebelum halaman tampil: memasang warna dan nama pilihan pengguna supaya warna bawaan tidak berkedip. Isinya ditulis gaya.js.
(() => {
  try {
    const g = JSON.parse(localStorage.getItem('eko-gaya') || 'null'); if (!g) return;
    if (g.css) { const s = document.createElement('style'); s.id = 'gaya'; s.textContent = g.css; document.head.append(s); document.documentElement.dataset.theme = g.mode || 'auto'; }
    const nama = g.habis > Date.now() ? g.sementara : g.nama; if (nama) document.title = nama;
  } catch { /* penyimpanan lokal dimatikan */ }
})();
