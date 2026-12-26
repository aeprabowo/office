// Pemandu langkah demi langkah di dalam editor, untuk bagian yang tidak bisa dikerjakan AI.
// AI menyebut langkahnya dan nama tombolnya; pemandu menunjukkan letak tombol itu di layar.
import { icon } from './core.js';

const rapi = (t) => String(t || '').replace(/\s+/g, ' ').replace(/[…:]+$/, '').trim(), kecil = (t) => rapi(t).toLowerCase();
const PANEL = '.ai-panel, .ai-body, .as-pane, .eko-pandu, .eko-berkas', KLIK = 'button, [role=button], [role=tab], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=option], summary, a[href], select, input:not([type=hidden]), label';
const terlihat = (x) => { const r = x.getBoundingClientRect(), s = x.ownerDocument.defaultView.getComputedStyle(x); return r.width > 4 && r.height > 4 && s.visibility !== 'hidden' && s.opacity !== '0' && !x.closest('[inert]'); };
/** aria-label editor tetap berbahasa Inggris; di sini disamakan dengan yang dibaca pengguna. */
const terjemah = (x) => { const a = rapi(x.getAttribute('aria-label')), k = x.ownerDocument.defaultView.ekoKata; return a && k ? k(a) : a; };
const nama = (x) => [...new Set([x.tagName === 'SELECT' ? '' : x.innerText, x.getAttribute('data-tip') || x.getAttribute('data-tooltip') || x.title, terjemah(x)].map(rapi).filter((t) => t && t.length < 45))];
const semua = (d) => [...d.querySelectorAll(KLIK)].filter((x) => !x.closest(PANEL) && !x.closest('[contenteditable=true]') && terlihat(x));
/** Nama tombol yang sedang tampil, supaya AI menyebut nama yang benar-benar ada. */
export function tombolTampil(d, maks = 900) {
  const out = []; let n = 0; if (!d?.body) return '';
  for (const x of semua(d)) { const t = nama(x).find((t) => t.length > 1 && t.length < 32 && /\p{L}{2}/u.test(t)); if (!t || out.includes(t) || /akun|account|ganti nama|rename|\d$| · \//i.test(t)) continue; if ((n += t.length + 2) > maks) break; out.push(t); }
  return out.join(', ');
}
function cari(d, kata) {
  const k = kecil(kata); if (!k) return null; let baik = null, nilai = 0;
  for (const x of semua(d)) for (const t of nama(x).map(kecil)) {
    const v = t === k ? 100 : t.replace(/\s*\(.*\)$/, '') === k ? 90 : t.startsWith(k) ? 70 - t.length / 4 : k.length > 3 && t.includes(k) ? 50 - t.length / 4 : t.length > 4 && k.includes(t) ? 30 + t.length / 4 : 0;
    if (v > nilai) { nilai = v; baik = x; }
  }
  return baik;
}
const hapusSorot = (d) => { d.__ekoSorot?.(); d.__ekoSorot = null; };
/** Beri tanda pada tombol selama beberapa detik. Nama "Sisipkan > Gambar" diikuti satu per satu. */
export function tunjukkan(d, jalur) {
  hapusSorot(d); const l = String(jalur || '').split(/\s*(?:>|›|→|»)\s*/).filter(Boolean); if (!l.length) return false;
  let i = l.length - 1, x = null; while (i >= 0 && !(x = cari(d, l[i]))) i--;
  if (!x) return false;
  x.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  // kartu pemandu tidak boleh menutupi tombol yang ditunjukkan
  const k = d.querySelector('.eko-pandu'), a = k?.getBoundingClientRect(), z = x.getBoundingClientRect(); if (a && z.left < a.right && z.right > a.left && z.top < a.bottom + 10 && z.bottom > a.top - 10) k.classList.toggle('atas', z.top > d.defaultView.innerHeight / 2);
  const W = d.defaultView, s = d.createElement('div'); s.className = 'eko-sorot'; d.body.append(s);
  let r = 0; const letak = () => { if (!x.isConnected || !terlihat(x)) return selesai(); const b = x.getBoundingClientRect(); Object.assign(s.style, { left: b.left - 5 + 'px', top: b.top - 5 + 'px', width: b.width + 10 + 'px', height: b.height + 10 + 'px' }); r = W.requestAnimationFrame(letak); };
  const lanjut = () => { selesai(); if (i < l.length - 1) setTimeout(() => tunjukkan(d, l.slice(i + 1).join(' > ')), 450); };
  const t = setTimeout(() => selesai(), 12000), selesai = () => { W.cancelAnimationFrame(r); clearTimeout(t); x.removeEventListener('click', lanjut, true); s.remove(); };
  x.addEventListener('click', lanjut, true); d.__ekoSorot = selesai; letak(); return true;
}
/** Kartu pemandu. langkah: [{teks, tombol}]. */
export function pandu(host, judul, langkah) {
  const d = host.frame?.contentDocument; if (!d?.body || !langkah.length) return false;
  d.querySelector('.eko-pandu')?.remove(); hapusSorot(d); let i = 0, usai = false; const modal = () => { try { return [...d.querySelectorAll('dialog:modal')].at(-1); } catch { return null; } };
  const E = (tag, cls, ...k) => { const x = d.createElement(tag); if (cls) x.className = cls; x.append(...k.filter((y) => y != null && y !== false)); return x; }, ic = (n, s = 16) => d.importNode(icon(n, s), true);
  const B = (cls, teks, run) => { const b = E('button', cls, teks); b.type = 'button'; b.onclick = run; return b; };
  const kartu = E('section', 'eko-pandu'); kartu.setAttribute('role', 'region'); kartu.setAttribute('aria-label', 'Panduan langkah demi langkah');
  const tutup = () => { usai = true; hapusSorot(d); kartu.remove(); };
  const ke = (n) => { hapusSorot(d); i = n; gambar(); };
  function gambar() {
    const x = B('eko-pandu-x', ic('x'), tutup); x.setAttribute('aria-label', 'Tutup panduan');
    if (i >= langkah.length) { kartu.replaceChildren(E('header', '', E('b', '', 'Panduan selesai'), x), E('p', '', 'Semua langkah sudah dilewati. Bila hasilnya belum sesuai, tulis lagi ke asisten.'), E('footer', '', B('', 'Ulangi', () => ke(0)), B('utama', 'Tutup', tutup))); return; }
    const s = langkah[i], pesan = E('small', ''); pesan.hidden = true;
    const lihat = s.tombol && B('', 'Tunjukkan tempatnya', () => {
      const m = modal(); if (m) { const x = [...m.querySelectorAll('button')].find((b) => terlihat(b) && !b.closest('.eko-pandu') && /^(tutup|close)/i.test(nama(b)[0] || '')); d.body.append(kartu); if (x) x.click(); if (m.open) m.close(); }
      // di HP panel asisten menutupi editor, jadi ditutup dulu
      if (d.defaultView.innerWidth < 800) host.tutupPanel?.();
      if (d.defaultView.innerWidth < 800) [...d.querySelectorAll('.ai-sheet button, .sheet.ai-sheet button, .ai-panel button, .as-pane button')].find((b) => terlihat(b) && /^(tutup|ciutkan|close|collapse)/i.test(b.getAttribute('aria-label') || ''))?.click();
      setTimeout(() => { if (!tunjukkan(d, s.tombol)) { pesan.textContent = `Tombol "${s.tombol}" sedang tidak tampil. Buka menunya dulu, atau pilih bagian yang ingin diubah.`; pesan.hidden = false; } else pesan.hidden = true; }, 300);
    });
    kartu.replaceChildren(E('header', '', E('b', '', judul || 'Panduan'), E('span', '', `${i + 1} dari ${langkah.length}`), x), E('p', '', s.teks), pesan,
      E('footer', '', i > 0 && B('', 'Kembali', () => ke(i - 1)), lihat, B('utama', i < langkah.length - 1 ? 'Sudah, lanjut' : 'Selesai', () => ke(i + 1))));
  }
  if (d.defaultView.innerWidth < 800) kartu.classList.add('atas'); // kotak pesan asisten ada di bawah
  gambar();
  // Asisten Papan tulis adalah jendela modal: kartunya ikut di dalamnya, lalu pindah ke halaman saat jendelanya ditutup
  const m = modal(); (m || d.body).append(kartu); m?.addEventListener('close', () => { if (!usai) d.body.append(kartu); }, { once: true });
  return true;
}
