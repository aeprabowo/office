// Berjalan di dalam lembar.html: memuat mesin spreadsheet dalam bingkai sendiri supaya pintasan dan gayanya tidak bercampur.
import { createUniver, LocaleType, mergeLocales, UniverSheetsCorePreset, locales, extras } from '../vendor/sheet.js';

const loc = LocaleType.ID_ID || 'idID';
let api, wb, live = false;
window.meja = {
  onchange: null, onsave: null, onselect: null,
  init(data, { dark }) {
    if (api) { live = false; api.disposeUnit(wb.getId()); } else {
      // pita alat dibuat sendiri di sheet.js, jadi bilah alat bawaan dimatikan
      ({ univerAPI: api } = createUniver({ locale: loc, locales: { [loc]: mergeLocales(...locales) }, darkMode: !!dark, presets: [UniverSheetsCorePreset({ container: 's', toolbar: false }), ...extras()] }));
      let t;
      api.addEvent(api.Event.CommandExecuted, (e) => {
        if (live && e.type === 2 && /^(sheet|doc|data-validation)\.mutation/.test(e.id)) window.meja.onchange?.();
        clearTimeout(t); t = setTimeout(() => window.meja.onselect?.(), 60);
      });
    }
    wb = api.createWorkbook(data);
    try { wb.setNumfmtLocal('id'); } catch { /* format angka bawaan */ } // 1.500.000,50
    setTimeout(() => { live = true; }, 400);
  },
  async commit() { try { await wb.endEditingAsync(true); } catch { /* tidak sedang mengedit sel */ } },
  get() {
    const s = JSON.parse(JSON.stringify(wb.save()));
    // hanya simpan tambahan yang berisi: filter, validasi, format bersyarat, catatan, tautan, gambar
    s.resources = (s.resources || []).filter((r) => r.data && r.data !== '{}' && r.data !== '[]' && r.data !== '""' && /FILTER|DATA_VALIDATION|CONDITIONAL|NOTE|HYPER_LINK|DRAWING|DEFINED_NAME/i.test(r.name));
    if (!s.resources.length) delete s.resources;
    // rumus hasil tarik hanya menyimpan acuan ke rumus induk; tulis lengkap supaya bisa diekspor
    for (const [id, sh] of Object.entries(s.sheets)) {
      let ws;
      for (const [r, row] of Object.entries(sh.cellData || {})) for (const [c, x] of Object.entries(row || {})) if (x?.si) {
        if (!x.f || x.x || x.y) x.f = (ws ||= wb.getSheetBySheetId(id)).getRange(+r, +c).getFormula() || x.f;
        if (x.f) { delete x.si; delete x.x; delete x.y; }
      }
    }
    return s;
  },
  /** Isi sel dalam satu langkah urungkan. null: sel dibiarkan apa adanya. */
  write(rows, { r, c }) {
    const ws = wb.getActiveSheet(), w = Math.max(...rows.map((x) => x.length));
    if (r + rows.length > ws.getMaxRows()) ws.setRowCount(r + rows.length + 20);
    if (c + w > ws.getMaxColumns()) ws.setColumnCount(c + w + 4);
    const m = {};
    rows.forEach((x, i) => x.forEach((v, j) => { if (v) (m[r + i] ||= {})[c + j] = v.f ? { f: v.f, v: null, p: null } : { ...v, f: null, si: null, p: null }; }));
    const g = ws.getRange(r, c, rows.length, w);
    g.setValues(m); g.activate();
  },
  /** Jalankan perintah Univer pada sel terpilih. */
  cmd: (id, p) => api.executeCommand(id, p),
  focus: () => { window.focus(); document.querySelector('[data-u-comp=editor] [contenteditable], canvas')?.focus?.(); },
  api: () => api, book: () => wb, sheet: () => wb.getActiveSheet(), range: () => wb.getActiveSheet().getActiveRange(),
};
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); window.meja.onsave?.(); } }, true);
