/*
 * Menerjemahkan tampilan editor ke bahasa Indonesia saat ditampilkan. Kata yang tidak ada di kamus.js tetap berbahasa Inggris.
 * Isi dokumen, sel, dan slide tidak pernah disentuh.
 */
(() => {
  if (!window.puter || !window.EKO_KAMUS || localStorage.getItem('eko-bahasa') === 'en') return;
  const D = new Map(window.EKO_KAMUS.map(([a, b]) => [a.toLowerCase(), b])), memo = new Map();
  // Kalimat berisi bagian yang berubah: § di kamus.txt, dipanggil §1, §2, … di terjemahannya. § yang menempel pada huruf adalah akhiran jamak.
  const POLA = window.EKO_KAMUS.filter(([a]) => a.includes('§')).map(([a, b]) => {
    const r = a.split('§').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); let p = r[0];
    for (let i = 1; i < r.length; i++) p += (/[a-z]$/i.test(r[i - 1]) && !/^[a-z]/i.test(r[i]) ? '(s?)' : '(.+?)') + r[i];
    return [new RegExp(`^${p}$`), b, a.replaceAll('§', '').length];
  }).sort((x, y) => y[2] - x[2]);
  const RULES = [
    [/^Unsupported features detected \((\d+)\)$/, (m) => `Bagian yang belum didukung (${m[1]})`], [/^(Grouped drawings|Shape extensions|Pictures|Charts|Drawing|Diagram)\b.* with .+$/i, () => 'Gambar atau bentuk yang rumit'], [/^(Tables|Table \d+).* .+$/, (m) => (/not support|approximated|with /i.test(m[0]) ? 'Tabel dengan susunan khusus' : null)], [/^Unsupported (?:run content|numbering format).*$/, () => 'Isi yang tidak dikenal'],
    // Petunjuk letak perintah: "Format ▸ Borders · Home ▸ Font (ribbon)"
    [/\S\n\s*\S/, (m) => { const r = m.input.split('\n').map((x) => one(x.trim())).join('\n'); return r === m.input ? null : r; }],
    [/▸/, (m) => m.input.split(' · ').map((x) => x.replace(/ \(ribbon\)$/, '').split(/ ?▸ ?/).map(one).join(' ▸ ') + (/ \(ribbon\)$/.test(x) ? ' (pita)' : '')).join(' · ')],
    [/^(\d+) objects? selected$/, (m) => `${m[1]} objek dipilih`], [/^Recognizing page (\d+) \((\d+) of (\d+)\)…$/, (m) => `Membaca halaman ${m[1]} (${m[2]} dari ${m[3]})…`], [/^Recognized (\S+) words? on (\d+) pages?\. The text can now be searched and selected\.$/, (m) => `${m[1]} kata dikenali di ${m[2]} halaman. Teksnya sekarang bisa dicari dan dipilih.`], [/^Recognized text removed from (\d+) pages?\.$/, (m) => `Teks hasil OCR dihapus dari ${m[1]} halaman.`],
    [/^Repeat (.+)$/, (m) => `Ulangi ${one(m[1]).toLowerCase()}`], [/^Options for (.+)$/, (m) => `Opsi untuk ${m[1]}`], [/^Opening (“.+”.*)$/, (m) => `Membuka ${m[1]}`], [/^(.+) — Rename$/, (m) => `${one(m[1])} — ganti nama`], [/^Rename (".+")$/, (m) => `Ganti nama ${m[1]}`],
    [/^Slide (\d+) has the (.+) transition\. Play it\.$/, (m) => `Slide ${m[1]} memakai transisi ${one(m[2])}. Putar.`], [/^Style (\d+)\. Right-click to apply to selected slides\.$/, (m) => `Gaya ${m[1]}. Klik kanan untuk menerapkan ke slide terpilih.`],
    [/^(Level|Category|Icon boundary|Pen|Column|Series) (\d+)$/, (m) => `${{ level: 'Tingkat', category: 'Kategori', 'icon boundary': 'Batas ikon', pen: 'Pena', column: 'Kolom', series: 'Seri' }[m[1].toLowerCase()]} ${m[2]}`], [/^Column ([A-Z]{1,3})$/, (m) => `Kolom ${m[1]}`], [/^(\d+)-Point Star$/, (m) => `Bintang ${m[1]} sudut`], [/^Page (\d+) actions$/, (m) => `Tindakan halaman ${m[1]}`],
    [/^([\d.,]+) rows?, ([\d.,]+) columns?$/, (m) => `${m[1]} baris, ${m[2]} kolom`], [/^([\d.,]+) changes? on this sheet\.$/, (m) => `${m[1]} perubahan di lembar ini.`], [/^([\d.,]+) changes?\.?$/, (m) => `${m[1]} perubahan`], [/^([\d.,]+) cells?( changed)?$/, (m) => `${m[1]} sel${m[2] ? ' berubah' : ''}`], [/^([\d.,]+) replacements?$/, (m) => `${m[1]} penggantian`], [/^([\d.,]+) (dependents|precedents) highlighted$/, (m) => `${m[1]} sel disorot`],
    [/^([\d.,]+)–([\d.,]+) of ([\d.,]+) results?$/, (m) => `${m[1]}–${m[2]} dari ${m[3]} hasil`], [/^Match (\d+) of (\d+)(.*)$/, (m) => `Hasil ${m[1]} dari ${m[2]}${m[3]}`], [/^(\d+) (spreadsheets?|documents?|presentations?|PDFs?)$/, (m) => `${m[1]} ${{ s: 'spreadsheet', d: 'dokumen', p: /^pdf/i.test(m[2]) ? 'PDF' : 'presentasi' }[m[2][0].toLowerCase()]}`], [/^(\d+) more$/, (m) => `${m[1]} lagi`], [/^(\d+) (days?|hours?|minutes?|seconds?)( ago)?$/, (m) => `${m[1]} ${{ d: 'hari', h: 'jam', m: 'menit', s: 'detik' }[m[2][0]]}${m[3] ? ' lalu' : ''}`],
    [/^No changes to (.+) on this sheet\.$/, (m) => `Tidak ada perubahan pada ${m[1]} di lembar ini.`], [/^Cut the text in (.+) into columns\.$/, (m) => `Pecah teks di ${m[1]} menjadi beberapa kolom.`], [/^(Write|Insert) into (.+)$/, (m) => `${m[1] === 'Write' ? 'Tulis' : 'Sisipkan'} ke ${m[2]}`], [/^Create names from values in the selected (.+)$/, (m) => `Buat nama dari nilai di ${m[1]}`], [/^Rules on this sheet \((\d+)\)$/, (m) => `Aturan di lembar ini (${m[1]})`], [/^Looking up (.+)$/, (m) => `Mencari ${m[1]}`], [/^Leave blank to use your (?:Puter|ekoffice) account name, (.+)\.$/, () => 'Kosongkan untuk memakai nama bawaan.'],
    [/^Subtotals for (.+): rows are grouped where the chosen column changes, a total row goes under each group, and a grand total under all of them\.$/, (m) => `Subtotal untuk ${m[1]}: baris digrupkan setiap kolom terpilih berubah, dengan total di bawah tiap grup dan total keseluruhan di paling bawah.`], [/^([\d.,]+) rows, (.+)\. The table is written to a new sheet as formulas that follow your data\.$/, (m) => `${m[1]} baris, ${m[2].replace(/^sum of/, 'jumlah').replace(/^count of/, 'banyaknya').replace(/^average of/, 'rata-rata')}. Tabel ditulis di lembar baru sebagai rumus yang mengikuti data Anda.`], [/^([\d.,]+) rows? below the header on (.+)\.$/, (m) => `${m[1]} baris di bawah judul di ${m[2]}.`],
    [/^Data sent: (.+?)(?: \(the sheet's data; select cells first to ask about part of it\))? on (.+), values as shown, with the names of the sheets, tables, and named ranges\.$/, (m) => `Data yang dikirim: ${m[1].replace('headers in', 'judul di').replace(' and rows ', ' dan baris ').replace(' of ', ' dari ')} di ${m[2]}, sesuai yang tampil, dengan nama lembar, tabel, dan rentang.`], [/^(The assistant could not answer|The thesaurus could not answer|The translation failed): (?:The AI service said: )?(.+)$/, (m) => `${{ a: 'Asisten tidak bisa menjawab', t: 'Tesaurus tidak bisa menjawab', r: 'Terjemahan gagal' }[m[1][4] === 'a' ? 'a' : m[1][5] === 'h' ? 't' : 'r']}: ${m[2]}`],
    [/^(".+") is not saved to Puter yet\. Save it where you choose, or leave: .+$/, (m) => `${m[1]} belum disimpan. Simpan di tempat pilihan Anda, atau keluar: perubahan tetap ada di perangkat ini dan bisa dipulihkan dari halaman awal.`], [/^The document goes back to how it was on (.+)\. The current version is kept in the history\.$/, (m) => `Dokumen kembali seperti pada ${m[1]}. Versi sekarang tetap disimpan di riwayat.`], [/^The rehearsal took (.+?)\. Keep .+$/, (m) => `Latihan berlangsung ${m[1]}. Simpan waktu tiap slide supaya tayangan berjalan sendiri dengan kecepatan yang sama?`],
    [/^A simulated merge of (\d+) documents? found(:?)$/, (m) => `Simulasi penggabungan ${m[1]} dokumen menemukan${m[2]}`], [/^(.+) — Not available in footnotes and endnotes$/, (m) => `${one(m[1])} — tidak tersedia di catatan kaki dan catatan akhir`], [/^Position in (Top|Middle|Bottom) (Left|Center|Right) with Square Text Wrapping$/, (m) => `Letak ${{ Left: 'kiri', Center: 'tengah', Right: 'kanan' }[m[2]]} ${{ Top: 'atas', Middle: 'tengah', Bottom: 'bawah' }[m[1]]}, dikelilingi teks`], [/^(.+) \((diagonal|horizontal)\)$/, (m) => `${m[1]} (${m[2] === 'diagonal' ? 'miring' : 'mendatar'})`],
    [/^(.+) \((pt|in|cm|mm|px|%|°)\)$/, (m) => sub(m[1], (x) => `${x} (${m[2] === 'in' ? 'inci' : m[2]})`)], [/^(.+) \((\d+)(?: of (\d+))?\)$/, (m) => sub(m[1], (x) => `${x} (${m[2]}${m[3] ? ` dari ${m[3]}` : ''})`)],
    [/^You joined "(.+)"\. Everyone here sees changes as they happen$/, (m) => `Anda ikut mengerjakan "${m[1]}". Semua orang langsung melihat perubahannya`], [/^Offline · (\d+) (?:changes? )?waiting$/, (m) => `Tidak tersambung · ${m[1]} perubahan menunggu`],
    [/^(.+) is not in the document text right now\.$/, (m) => `${m[1]} sedang tidak berada di teks dokumen.`], [/^(.+) \(you\)(.*)$/, (m) => `${m[1]} (Anda)${m[2].replace('Owner', 'Pemilik').replace(/can edit/i, 'Bisa mengubah').replace(/can view/i, 'Hanya melihat')}`],
    [/^Saved to Puter as (.+)\.$/, (m) => `Tersimpan sebagai ${m[1]}.`], [/^(.+) has unsaved changes\. Save them to Puter before leaving, or leave and discard them\.$/, (m) => `${m[1]} punya perubahan yang belum disimpan. Simpan dulu, atau tutup tanpa menyimpan.`],
    [/^Accessibility: (\d+) errors? to fix$/, (m) => `Aksesibilitas: ${m[1]} masalah`], [/^Tighten the wording on slide (\d+)$/, (m) => `Rapikan kalimat di slide ${m[1]}`],
    // Editor foto
    [/^(.+) Tool$/, (m) => (D.has(m[1].toLowerCase()) ? `Alat ${one(m[1]).toLowerCase()}` : null)], [/^Also in this slot: (.+)\.$/, (m) => `Juga di tempat ini: ${m[1].split(', ').map((x) => one(x).toLowerCase()).join(', ')}.`], [/^(#[0-9a-f]{6}) — click: foreground, Ctrl-click: background, Alt-click or Delete: remove$/i, (m) => `${m[1]} — klik: warna depan, Ctrl-klik: warna latar, Alt-klik atau Delete: hapus`],
    [/^Shortcut: (.+)$/, (m) => `Pintasan: ${m[1]}`], [/^About (\d+) min$/, (m) => `Sekitar ${m[1]} menit`], [/^Create (Large web page|Square social post|A4 sheet|Photo print 6 × 4|Standard phone)$/, (m) => `Buat ${one(m[1]).toLowerCase()}`], [/^([\d.,]+[KMG]?B?) flattened \/ ([\d.,]+[KMG]?B?) in layers$/, (m) => `${m[1]} diratakan / ${m[2]} berlapis`], [/^Opened (\d+) straightened photos?\.$/, (m) => `${m[1]} foto yang diluruskan dibuka.`], [/^Opened (.+)$/, (m) => `${m[1]} dibuka`], [/^Saved (.+)$/, (m) => `${m[1]} tersimpan`], [/^Exported (.+)$/, (m) => `${m[1]} diekspor`],
    [/^Show or hide the (.+) adjustments$/, (m) => `Tampilkan atau sembunyikan ${one(m[1]).toLowerCase()}`], [/^Reset (?!to )(.+)$/, (m) => sub(m[1], (x) => `Setel ulang ${x.toLowerCase()}`)], [/^(.+) for every photo( \(.+\))?$/, (m) => sub(m[1], (x) => `${x} untuk semua foto${(m[2] || '').replace(' to ', ' sampai ')}`)], [/^(.+) — click to choose$/, (m) => `${one(m[1])} — klik untuk memilih`], [/^(Script|Editing|Action): (.+)$/, (m) => `${{ S: 'Skrip', E: 'Mengedit', A: 'Tindakan' }[m[1][0]]}: ${one(m[2])}`],
    [/^The edited result is placed at (.+)\.$/, (m) => `Hasilnya diletakkan seukuran ${m[1]}.`], [/^Results are about (.+) or smaller and are scaled to the canvas \((.+)\)\.$/, (m) => `Hasil sekitar ${m[1]} atau lebih kecil, lalu disesuaikan ke kanvas (${m[2]}).`], [/^The (layer|visible image|selected area|embedded object)(?: (“.+”))?(?: \((.+?)\))? and your instruction are sent to the AI chosen in ekoffice settings\. .+$/, (m) => `${{ l: 'Lapisan', v: 'Gambar yang tampak', s: 'Area terpilih', e: 'Objek tertanam' }[m[1][0]]}${m[2] ? ` ${m[2] === '“Background”' ? '“Latar belakang”' : m[2]}` : ''}${m[3] ? ` (${m[3]})` : ''} dan perintah Anda dikirim ke AI pilihan di Pengaturan ekoffice. Yang gratis didahulukan; yang berbayar meminta izin dulu. Tiap variasi dihitung satu permintaan. Tidak ada yang dikirim sebelum Anda menekan Buat.`],
    [/^Save changes to (“.+”) before closing\?$/, (m) => `Simpan perubahan pada ${m[1]} sebelum menutup?`], [/^(\d+) layers?$/, (m) => `${m[1]} lapisan`], [/^(\d+) files? · (.+)$/, (m) => `${m[1]} file · ${m[2]}`], [/^(Light|Channel|Source|Count Group|Artboard|Path|Stylistic Set|Layer|Group|Pin|Audio|Mask|Snapshot|Alpha|Frame|Slice|Version) (\d+)$/, (m) => `${{ light: 'Lampu', channel: 'Kanal', source: 'Sumber', 'count group': 'Kelompok hitungan', artboard: 'Papan gambar', path: 'Jalur', 'stylistic set': 'Kumpulan gaya', layer: 'Lapisan', group: 'Grup', pin: 'Pin', audio: 'Audio', mask: 'Topeng', snapshot: 'Rekaman', alpha: 'Alfa', frame: 'Bingkai', slice: 'Irisan', version: 'Versi' }[m[1].toLowerCase()]} ${m[2]}`],
    [/^(.+?) \(((?:Ctrl|Alt|Shift|Cmd|F\d+|Esc|Tab|Enter|[A-Z])(?:[/+ ].*)?)\)$/, (m) => sub(m[1], (x) => `${x} (${m[2]})`)],
    [/^(.+?)(…|\.\.\.|:)$/, (m) => sub(m[1], (x) => x + m[2])],
    [/^Page (\d+) of (\d+)$/, (m) => `Halaman ${m[1]} dari ${m[2]}`], [/^Slide (\d+) of (\d+)$/, (m) => `Slide ${m[1]} dari ${m[2]}`],
    [/^([\d.,]+) of ([\d.,]+) (words?|characters?)$/, (m) => `${m[1]} dari ${m[2]} ${m[3][0] === 'w' ? 'kata' : 'karakter'}`], [/^([\d.,]+) words?$/, (m) => `${m[1]} kata`], [/^([\d.,]+) characters?$/, (m) => `${m[1]} karakter`],
    [/^Sends the whole document \((.+) words?\)\.$/, (m) => `Mengirim seluruh dokumen (${m[1]} kata).`],
    [/^(\d+) columns?, (\d+) rows?$/, (m) => `${m[1]} kolom, ${m[2]} baris`],
    [/^(\d+) × (\d+) table$/, (m) => `Tabel ${m[1]} × ${m[2]}`],
    [/^(.+): unavailable in this session$/, (m) => sub(m[1], (x) => `${x}: tidak tersedia`) || `${m[1]}: tidak tersedia`],
    [/^Close (?:the )?(.+?)( pane| panel)?$/, (m) => sub(m[1], (x) => `Tutup ${x.toLowerCase()}`)],
    [/^(.+) options$/, (m) => sub(m[1], (x) => `Opsi ${x.toLowerCase()}`)],
    [/^More (.+)$/, (m) => sub(m[1], (x) => `${x} lainnya`)],
    [/^Insert (?:an? )?(.+)$/, (m) => sub(m[1], (x) => `Sisipkan ${x.toLowerCase()}`)],
    [/^(Light|Dark|Accent) (\d)(, (\d+)% (lighter|darker))?$/, (m) => `${{ Light: 'Terang', Dark: 'Gelap', Accent: 'Aksen' }[m[1]]} ${m[2]}${m[3] ? `, ${m[4]}% lebih ${m[5] === 'lighter' ? 'terang' : 'gelap'}` : ''}`],
    [/^Saved(?: to Puter)? · (.+)$/, (m) => `Tersimpan · ${m[1]}`], [/^Puter › (.+)$/, (m) => `ekoffice › ${m[1]}`],
    [/^([^:]{2,60}): (.{1,80})$/, (m) => { if (POLA.some((p) => p[2] > 12 && p[0].test(m.input))) return null; const x = one(m[1]), y = one(m[2]); return x === m[1] && y === m[2] ? null : `${x}: ${y}`; }],
    [/^(Top|Left|Before) [\d.]+.*( · .+)+$/, (m) => m.input.replace(/\b(Top|Bottom|Left|Right|Inside|Outside|Before|After|Line)\b/g, (x) => ({ Top: 'Atas', Bottom: 'Bawah', Left: 'Kiri', Right: 'Kanan', Inside: 'Dalam', Outside: 'Luar', Before: 'Sebelum', After: 'Sesudah', Line: 'Baris' })[x])],
    [/^(No formulas read) (.+)$/, (m) => `Tidak ada rumus yang membaca ${m[2]}`], [/^Note on (.+)$/, (m) => `Catatan di ${m[1]}`], [/^by (.+)$/, (m) => `oleh ${m[1]}`], [/^Powered by (.+)$/, () => 'ekoffice'], [/^(Black|Red|Dark Red|Blue|Gray|Yellow|Green), ([\d.]+) mm$/, (m) => `${one(m[1])}, ${m[2]} mm`],
    [/ · /, (m) => { const l = m.input.split(' · '), r = l.map((x) => one(x)); return r.some((x, i) => x !== l[i]) ? r.join(' · ') : null; }],
    [/^(.+) \| Presentation$/, (m) => `${m[1]} | Presentasi`], [/^(.+) — Documents$/, (m) => `${m[1]} — Dokumen`],
  ];
  const sub = (s, f) => { const x = one(s); return x === s && !D.has(s.toLowerCase()) ? null : f(x); };
  function one(s) {
    if (memo.has(s)) return memo.get(s);
    let r = D.get(s.toLowerCase());
    if (r === undefined) for (const [re, f] of RULES) { const m = re.exec(s); if (m) { r = f(m); if (r) break; } }
    if (!r) for (const [re, b] of POLA) { const m = re.exec(s); if (m) { r = b.replace(/§(\d)/g, (_, i) => { const x = m[i] || '', y = one(x); return y !== x && b[0] !== '§' && /^[A-Z][a-z]/.test(y) && !/^[A-Z]/.test(x) ? y.toLowerCase() : y; }); break; } }
    if (!r) r = /Puter/.test(s) && !/Technologies|github/i.test(s) ? s.replace(/Puter’s AI|Puter's AI|Puter AI/g, 'AI').replace(/\bPuter\b/g, 'ekoffice') : s;
    if (memo.size < 8000) memo.set(s, r);
    return r;
  }
  // Isi milik pengguna dan nama berkas
  const KEEP = 'script,style,textarea,[contenteditable=true],[contenteditable=plaintext-only],.document-page,.document-scroller,.slide-stage,.stage,.thumbnail,.slide-thumb,.assistant-message,.message,.markdown,.textLayer,.text-layer,.page-text,.object-list,.ed-doc-name,[data-notranslate],svg,.grid-cells,.grid-canvas,.sheet-tabs,.tab-name,.recent-name,.file-name,.filename,.ai-msg,.ai-bubble,.as-answer,.comment-text,.comment-msg,.comment-message,.rv-comment-text,.outline-item,.nav-result,.nav-heading,.canvas-outline-entry,.find-result-cell,.doc-title,.editor-title,#board-outline,[data-user-content],.outline-row,.sorter-section-name,.sorter-thumb,.master-pane-thumb,.file-text,.file-open,.reuse-file,.thesaurus-results,.ai-user-chip,.board-open,.project-title,.project-name,.media-row-name,.clip-name,.missing-name,.export-file-name,.mc-card-name,.mc-cut-name,.tr-words,.fr-word,.pcard-name';
  // Bagian antarmuka di dalam KEEP yang tetap diterjemahkan: langkah asisten di gelembung jawabannya
  const TAMPIL = '.ai-step,.ai-approve,.ai-stopped,.ai-error,.ai-typing,.ai-foot', simpan = (e) => { const k = e?.closest(`${KEEP},${TAMPIL}`); return !!k && !k.matches(TAMPIL); };
  const ATTR = ['title', 'placeholder', 'data-tooltip', 'data-tip'], OPT = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR };
  // Fitur yang butuh akun atau server Puter
  const OFF = /^(Invite People|Share with people|Copy Link|Sign in|Sign out|Join an organization|Set up an organization|Google Workspace|Send feedback|Report a problem)(…|\.\.\.)?$/i;
  const text = (n) => { const s = n.data, t = s.trim(); if (t.length < 2 || t.length > 1500 || !/[A-Za-z]{2}/.test(t)) return; if (OFF.test(t)) { const b = n.parentElement.closest('[role=menuitem],button,a'); if (b) { b.style.display = 'none'; const l = b.previousElementSibling; if (/^organization$/i.test(l?.textContent.trim() || '')) l.style.display = 'none'; } return; } const r = one(t.replace(/\s+/g, ' ')); if (r !== t.replace(/\s+/g, ' ')) n.data = s.replace(t, () => r); };
  const attrs = (e) => { for (const a of ATTR) { const v = e.getAttribute?.(a); if (v) { const r = one(v); if (r !== v) e.setAttribute(a, r); } } };
  function walk(root) {
    if (root.nodeType === 3) { if (root.parentElement && !simpan(root.parentElement)) text(root); return; }
    if (root.nodeType !== 1) return;
    if (simpan(root)) { if (!simpan(root.parentElement)) attrs(root); for (const x of root.querySelectorAll(TAMPIL)) if (!simpan(x)) walk(x); return; }
    attrs(root);
    const dalam = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (n) => (n.nodeType === 1 && n.matches(KEEP) ? (attrs(n), dalam.push(...n.querySelectorAll(TAMPIL)), NodeFilter.FILTER_REJECT) : NodeFilter.FILTER_ACCEPT));
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeType === 3) text(n); else attrs(n);
    for (const x of dalam) if (x !== root && !simpan(x)) walk(x);
  }
  const mo = new MutationObserver((l) => {
    mo.disconnect();
    try { for (const m of l) { if (m.type === 'childList') { for (const n of m.addedNodes) if (n.isConnected) walk(n); } else if (m.type === 'attributes') { if (!simpan(m.target.parentElement)) attrs(m.target); } else walk(m.target); } }
    finally { mo.observe(document.documentElement, OPT); }
  });
  window.ekoKata = one; // nama tombol untuk pemandu (assets/js/pemandu.js)
  walk(document.body); mo.observe(document.documentElement, OPT);
})();
