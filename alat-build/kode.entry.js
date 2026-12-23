// CodeMirror 6 dan bahasa yang didukung Editor teks.
export { EditorState, EditorSelection, Compartment, StateField, StateEffect, RangeSet, Prec } from '@codemirror/state';
export { EditorView, keymap, lineNumbers, gutter, GutterMarker, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, highlightWhitespace, highlightTrailingWhitespace, drawSelection, dropCursor, rectangularSelection, crosshairCursor, placeholder } from '@codemirror/view';
export { history, historyKeymap, defaultKeymap, indentWithTab, undo, redo, selectAll, toggleComment, copyLineDown, deleteLine, moveLineUp, moveLineDown, indentMore, indentLess, cursorMatchingBracket, insertTab } from '@codemirror/commands';
export { search, searchKeymap, openSearchPanel, closeSearchPanel, highlightSelectionMatches, SearchQuery, setSearchQuery, getSearchQuery, findNext, findPrevious, selectMatches, replaceNext, replaceAll, selectNextOccurrence, selectSelectionMatches } from '@codemirror/search';
export { autocompletion, completionKeymap, completeAnyWord, closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
export { syntaxHighlighting, HighlightStyle, bracketMatching, foldGutter, foldKeymap, foldAll, unfoldAll, foldCode, unfoldCode, indentOnInput, indentUnit, indentRange, foldService } from '@codemirror/language';
export { tags } from '@lezer/highlight';
import { StreamLanguage, LanguageSupport } from '@codemirror/language';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { php } from '@codemirror/lang-php';
import { python } from '@codemirror/lang-python';
import { java } from '@codemirror/lang-java';
import { cpp } from '@codemirror/lang-cpp';
import { sql, MySQL } from '@codemirror/lang-sql';
import { xml } from '@codemirror/lang-xml';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { yaml } from '@codemirror/lang-yaml';
import { rust } from '@codemirror/lang-rust';
import { go } from '@codemirror/lang-go';
import { sass } from '@codemirror/lang-sass';
import { less } from '@codemirror/lang-less';
import { vue } from '@codemirror/lang-vue';
import { json } from '@codemirror/lang-json';
import { csharp, kotlin, dart, scala } from '@codemirror/legacy-modes/mode/clike';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { powerShell } from '@codemirror/legacy-modes/mode/powershell';
import { properties } from '@codemirror/legacy-modes/mode/properties';
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { perl } from '@codemirror/legacy-modes/mode/perl';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { r } from '@codemirror/legacy-modes/mode/r';
import { swift } from '@codemirror/legacy-modes/mode/swift';
import { diff } from '@codemirror/legacy-modes/mode/diff';
import { vb } from '@codemirror/legacy-modes/mode/vb';
import { vbScript } from '@codemirror/legacy-modes/mode/vbscript';
import { pascal } from '@codemirror/legacy-modes/mode/pascal';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { nginx } from '@codemirror/legacy-modes/mode/nginx';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { gas } from '@codemirror/legacy-modes/mode/gas';
import { cmake } from '@codemirror/legacy-modes/mode/cmake';
import { groovy } from '@codemirror/legacy-modes/mode/groovy';
import { octave } from '@codemirror/legacy-modes/mode/octave';
import { haskell } from '@codemirror/legacy-modes/mode/haskell';
import { fortran } from '@codemirror/legacy-modes/mode/fortran';

// Batch dan log tidak ada di CodeMirror, jadi dibuat di sini.
const batch = {
  name: 'batch', startState: () => ({ awal: true }), languageData: { commentTokens: { line: 'REM ' } },
  token(s, st) {
    if (s.sol()) st.awal = true;
    if (s.eatSpace()) return null;
    if (st.awal && (s.match(/^@?rem\b.*/i) || s.match(/^::.*/))) return 'comment';
    if (st.awal && s.match(/^:[\w.-]+/)) { st.awal = false; return 'labelName'; }
    if (s.match(/^%%?~?[\w:*.,=\\-]+%?/) || s.match(/^![\w:]+!/)) { st.awal = false; return 'variableName'; }
    if (s.match(/^"[^"]*"?/)) { st.awal = false; return 'string'; }
    if (s.match(/^@?(echo|set|setlocal|endlocal|if|else|not|exist|defined|for|in|do|goto|call|exit|pause|cls|cd|chdir|copy|xcopy|robocopy|move|del|erase|ren|rename|md|mkdir|rd|rmdir|start|shift|title|color|type|find|findstr|sort|more|path|pushd|popd|choice|timeout|taskkill|tasklist|reg|errorlevel|equ|neq|lss|leq|gtr|geq|nul|con|off|on)\b/i)) { st.awal = false; return 'keyword'; }
    if (s.match(/^\d+\b/)) return 'number';
    if (s.match(/^[&|()]/)) { st.awal = true; return 'operator'; }
    if (s.match(/^\/[a-z?]+/i)) return 'attributeName';
    st.awal = false; if (!s.match(/^[\w.$-]+/)) s.next(); return null;
  },
};
const log = {
  name: 'log',
  token(s) {
    if (s.eatSpace()) return null;
    if (s.match(/^\d{4}-\d\d-\d\d([T ]\d\d:\d\d(:\d\d([.,]\d+)?)?(Z|[+-]\d\d:?\d\d)?)?/) || s.match(/^\d\d:\d\d:\d\d([.,]\d+)?/)) return 'number';
    if (s.match(/^(fatal|error|err|gagal|critical|exception)\b/i)) return 'invalid';
    if (s.match(/^(warn|warning|peringatan)\b/i)) return 'keyword';
    if (s.match(/^(info|debug|trace|notice|ok)\b/i)) return 'atom';
    if (s.match(/^"[^"]*"/)) return 'string';
    if (!s.match(/^\w+/)) s.next(); return null;
  },
};
const lama = (m) => () => new LanguageSupport(StreamLanguage.define(m));
/** Nama bahasa -> pembuat ekstensi. */
export const BAHASA = {
  JavaScript: () => javascript({ jsx: true }), TypeScript: () => javascript({ jsx: true, typescript: true }), HTML: () => html(), CSS: () => css(), PHP: () => php(), Python: () => python(), Java: () => java(), 'C/C++': () => cpp(), 'C#': lama(csharp), SQL: () => sql({ dialect: MySQL, upperCaseKeywords: true }),
  JSON: () => json(), XML: () => xml(), Markdown: () => markdown({ base: markdownLanguage }), YAML: () => yaml(), TOML: lama(toml), INI: lama(properties), Batch: lama(batch), PowerShell: lama(powerShell), Shell: lama(shell), Log: lama(log),
  Go: () => go(), Rust: () => rust(), Kotlin: lama(kotlin), Dart: lama(dart), Swift: lama(swift), Scala: lama(scala), Ruby: lama(ruby), Perl: lama(perl), Lua: lama(lua), R: lama(r), Vue: () => vue(), SCSS: () => sass(), Sass: () => sass({ indented: true }), Less: () => less(),
  'Visual Basic': lama(vb), VBScript: lama(vbScript), Pascal: lama(pascal), LaTeX: lama(stex), Diff: lama(diff), Nginx: lama(nginx), Dockerfile: lama(dockerFile), Assembly: lama(gas), CMake: lama(cmake), Groovy: lama(groovy), Matlab: lama(octave), Haskell: lama(haskell), Fortran: lama(fortran),
};
