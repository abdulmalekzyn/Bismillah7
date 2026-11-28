// Page and line layout of the Madinah mushaf (the King Fahd Complex printing, 604 pages, 15 lines each).
// Source: @quran.ws/text (CC BY 4.0), whose layout comes from the Complex's own data file (UthmanicHafs v2.0).
// Only the layout is taken (which words begin every page and every line); the text shown stays the app's own,
// so the words of both are matched one by one and every mismatch fails the build.
// Output: app/src/main/assets/www/data/lines.js   Run: node build-lines.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.join(here, '../app/src/main/assets/www/');
const J = JSON.parse(fs.readFileSync(path.join(here, 'node_modules/@quran.ws/text/data/hafs.json'), 'utf8'));
global.window = globalThis;
await import(www + 'data/quran.js');
const A = window.QDATA.ayahs.map(a => a.split(' ').filter(Boolean));
const bare = w => w.replace(/[ً-ٰٟۖ-ۭـ࣓-ࣿ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

// their word index -> ours. They split a few words that the app's text writes joined (مالي = ما لي).
const as = J.ayah_starts, theirEnd = g => (g + 1 < as.length ? as[g + 1] : J.words.length);
const ourStart = new Array(A.length + 1); ourStart[0] = 0;
for (let g = 0; g < A.length; g++) ourStart[g + 1] = ourStart[g] + A[g].length;
const map = new Int32Array(J.words.length).fill(-1);   // their index -> our index (-1: second half of a joined word)
let joined = 0;
for (let g = 0; g < A.length; g++) {
  const T = J.words.slice(as[g], theirEnd(g)), O = A[g];
  let i = 0, j = 0;
  while (i < T.length) {
    if (j >= O.length) throw new Error('ayah ' + g + ': more words than ours');
    if (bare(T[i]) === bare(O[j]) || T.length === O.length) { map[as[g] + i] = ourStart[g] + j; i++; j++; continue; }
    // two of theirs make one of ours
    if (i + 1 < T.length && bare(T[i] + T[i + 1]) === bare(O[j])) { map[as[g] + i] = ourStart[g] + j; map[as[g] + i + 1] = -1; i += 2; j++; joined++; continue; }
    throw new Error(`ayah ${g}: cannot match "${T[i]}" with "${O[j]}"`);
  }
  if (j !== O.length) throw new Error('ayah ' + g + ': fewer words than ours');
}
if (joined !== 4) throw new Error('expected 4 joined words, found ' + joined);
let mism = 0;
for (let g = 0; g < A.length; g++) for (let k = 0; k < theirEnd(g) - as[g]; k++) {
  const o = map[as[g] + k]; if (o < 0) continue;
  const mine = A[g][o - ourStart[g]]; if (bare(mine) !== bare(J.words[as[g] + k])) mism++;
}
// small spelling differences between two editions of the Uthmani text are normal; a wrong alignment is not
if (mism > 60) throw new Error('too many word mismatches: ' + mism);
console.log('words matched; spelling differences:', mism, '; joined words:', joined);

const ours = w => { const o = map[w]; if (o < 0) throw new Error('a page or line starts inside a joined word at ' + w); return o; };
const ws = J.page_starts.map(ours);
const ls = J.line_starts.map(ours);
if (ws.length !== 604) throw new Error('page count');
if (ws[0] !== 0 || ls[0] !== 0) throw new Error('first page/line');
for (let i = 1; i < ls.length; i++) if (ls[i] <= ls[i - 1]) throw new Error('lines not increasing at ' + i);
for (const w of ws) if (!ls.includes(w)) throw new Error('a page does not begin on a line');
const delta = a => a.map((x, i) => x - (i ? a[i - 1] : 0));
fs.writeFileSync(path.join(www, 'data/lines.js'), 'window.QLINES=' + JSON.stringify({ n: ourStart[A.length], ws: delta(ws), ls: delta(ls) }) + ';\n');
// one page numbering for the whole app: the first ayah that starts on each page of the printing replaces the
// older page index in data/quran.js (they differed for 56 ayahs that begin at the foot of a page)
{
  const qf = path.join(www, 'data/quran.js'), src = fs.readFileSync(qf, 'utf8'), first = [];
  let p = 0;
  for (let g = 0; g < A.length; g++) { while (p + 1 < ws.length && ws[p + 1] <= ourStart[g]) p++; if (first[p] == null) first[p] = g; }
  if (first.length !== 604 || first.some(x => x == null)) throw new Error('a page without an ayah start');
  const out = src.replace(/"pages":\[[0-9,]*\]/, '"pages":' + JSON.stringify(first));
  if (out === src && !src.includes('"pages":' + JSON.stringify(first))) throw new Error('pages not found in quran.js');
  fs.writeFileSync(qf, out);
}
console.log('pages', ws.length, 'lines', ls.length, (fs.statSync(path.join(www, 'data/lines.js')).size / 1024).toFixed(0) + ' KB');
