// Menyusun editor/kamus.js dari editor/kamus.txt (baris "English=Indonesia").
import { readFileSync, writeFileSync } from 'node:fs';
const f = (x) => new URL('../editor/' + x, import.meta.url), l = readFileSync(f('kamus.txt'), 'utf8').split('\n').filter(Boolean).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; });
writeFileSync(f('kamus.js'), 'window.EKO_KAMUS=' + JSON.stringify(l) + ';\n'); console.log(l.length, 'kata');
