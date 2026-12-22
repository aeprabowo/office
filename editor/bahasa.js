/*
 * Menerjemahkan tampilan editor ke bahasa Indonesia saat ditampilkan. Kata yang tidak ada di kamus.js tetap berbahasa Inggris.
 * Isi dokumen, sel, dan slide tidak pernah disentuh.
 */
(() => {
  if (!window.puter || !window.EKO_KAMUS || localStorage.getItem('eko-bahasa') === 'en') return;
  const D = new Map(window.EKO_KAMUS.map(([a, b]) => [a.toLowerCase(), b])), memo = new Map();
  const RULES = [
    [/^Unsupported features detected \((\d+)\)$/, (m) => `Bagian yang belum didukung (${m[1]})`], [/^(Grouped drawings|Shape extensions|Pictures|Charts|Drawing|Diagram)\b.* with .+$/i, () => 'Gambar atau bentuk yang rumit'], [/^(Tables|Table \d+).* .+$/, (m) => (/not support|approximated|with /i.test(m[0]) ? 'Tabel dengan susunan khusus' : null)], [/^Unsupported (?:run content|numbering format).*$/, () => 'Isi yang tidak dikenal'],
    [/^You joined "(.+)"\. Everyone here sees changes as they happen$/, (m) => `Anda ikut mengerjakan "${m[1]}". Semua orang langsung melihat perubahannya`], [/^Offline · (\d+) (?:changes? )?waiting$/, (m) => `Tidak tersambung · ${m[1]} perubahan menunggu`],
    [/^(.+) is not in the document text right now\.$/, (m) => `${m[1]} sedang tidak berada di teks dokumen.`], [/^(.+) \(you\)(.*)$/, (m) => `${m[1]} (Anda)${m[2].replace('Owner', 'Pemilik').replace(/can edit/i, 'Bisa mengubah').replace(/can view/i, 'Hanya melihat')}`],
    [/^Saved to Puter as (.+)\.$/, (m) => `Tersimpan sebagai ${m[1]}.`], [/^(.+) has unsaved changes\. Save them to Puter before leaving, or leave and discard them\.$/, (m) => `${m[1]} punya perubahan yang belum disimpan. Simpan dulu, atau tutup tanpa menyimpan.`],
    [/^Accessibility: (\d+) errors? to fix$/, (m) => `Aksesibilitas: ${m[1]} masalah`], [/^Tighten the wording on slide (\d+)$/, (m) => `Rapikan kalimat di slide ${m[1]}`],
    [/^(.+?) \(((?:Ctrl|Alt|Shift|Cmd|F\d+|Esc|Tab|Enter|[A-Z])(?:[/+ ].*)?)\)$/, (m) => sub(m[1], (x) => `${x} (${m[2]})`)],
    [/^(.+?)(…|\.\.\.|:)$/, (m) => sub(m[1], (x) => x + m[2])],
    [/^Page (\d+) of (\d+)$/, (m) => `Halaman ${m[1]} dari ${m[2]}`], [/^Slide (\d+) of (\d+)$/, (m) => `Slide ${m[1]} dari ${m[2]}`],
    [/^([\d.,]+) words?$/, (m) => `${m[1]} kata`], [/^([\d.,]+) characters?$/, (m) => `${m[1]} karakter`],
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
  ];
  const sub = (s, f) => { const x = one(s); return x === s && !D.has(s.toLowerCase()) ? null : f(x); };
  function one(s) {
    if (memo.has(s)) return memo.get(s);
    let r = D.get(s.toLowerCase());
    if (r === undefined) for (const [re, f] of RULES) { const m = re.exec(s); if (m) { r = f(m); if (r) break; } }
    if (!r) r = /Puter/.test(s) && !/Technologies|github/i.test(s) ? s.replace(/Puter’s AI|Puter's AI|Puter AI/g, 'AI').replace(/\bPuter\b/g, 'ekoffice') : s;
    if (memo.size < 8000) memo.set(s, r);
    return r;
  }
  // Isi milik pengguna dan nama berkas
  const KEEP = 'script,style,textarea,[contenteditable=true],[contenteditable=plaintext-only],.document-page,.document-scroller,.slide-stage,.stage,.thumbnail,.slide-thumb,.assistant-message,.message,.markdown,.textLayer,.text-layer,.page-text,.object-list,.ed-doc-name,[data-notranslate],svg,.grid-cells,.grid-canvas,.sheet-tabs,.tab-name,.recent-name,.file-name,.filename,.ai-msg,.ai-bubble,.as-answer,.comment-text,.comment-msg,.comment-message,.rv-comment-text,.outline-item,.nav-result,.nav-heading,.canvas-outline-entry,.find-result-cell,.doc-title,.editor-title,#board-outline,[data-user-content],.outline-row,.sorter-section-name,.sorter-thumb,.master-pane-thumb,.file-text,.file-open,.reuse-file,.thesaurus-results,.ai-user-chip,.board-open';
  const ATTR = ['title', 'placeholder', 'data-tooltip', 'data-tip'], OPT = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR };
  // Fitur yang butuh akun atau server Puter
  const OFF = /^(Invite People|Share with people|Copy Link|Sign in|Sign out|Join an organization|Set up an organization|Google Workspace|Send feedback|Report a problem)(…|\.\.\.)?$/i;
  const text = (n) => { const s = n.data, t = s.trim(); if (t.length < 2 || t.length > 400 || !/[A-Za-z]{2}/.test(t)) return; if (OFF.test(t)) { const b = n.parentElement.closest('[role=menuitem],button,a'); if (b) { b.style.display = 'none'; const l = b.previousElementSibling; if (/^organization$/i.test(l?.textContent.trim() || '')) l.style.display = 'none'; } return; } const r = one(t.replace(/\s+/g, ' ')); if (r !== t.replace(/\s+/g, ' ')) n.data = s.replace(t, () => r); };
  const attrs = (e) => { for (const a of ATTR) { const v = e.getAttribute?.(a); if (v) { const r = one(v); if (r !== v) e.setAttribute(a, r); } } };
  function walk(root) {
    if (root.nodeType === 3) { if (root.parentElement && !root.parentElement.closest(KEEP)) text(root); return; }
    if (root.nodeType !== 1) return;
    if (root.closest(KEEP)) { if (!root.parentElement?.closest(KEEP)) attrs(root); return; }
    attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (n) => (n.nodeType === 1 && n.matches(KEEP) ? (attrs(n), NodeFilter.FILTER_REJECT) : NodeFilter.FILTER_ACCEPT));
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeType === 3) text(n); else attrs(n);
  }
  const mo = new MutationObserver((l) => {
    mo.disconnect();
    try { for (const m of l) { if (m.type === 'childList') { for (const n of m.addedNodes) if (n.isConnected) walk(n); } else if (m.type === 'attributes') { if (!m.target.parentElement?.closest(KEEP)) attrs(m.target); } else walk(m.target); } }
    finally { mo.observe(document.documentElement, OPT); }
  });
  walk(document.body); mo.observe(document.documentElement, OPT);
})();
