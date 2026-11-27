// Builds data/similar.js: for every ayah, the ayahs most easily confused with it (المتشابهات).
// Pairs are found from shared word sequences in the plain spelling (data/search.js) and ranked by
// the longest shared run plus overall word overlap. The app highlights the differing words at runtime.
// Run: node build-similar.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.join(here, '../app/src/main/assets/www/');
global.window = globalThis;
await import(www + 'data/quran.js');
await import(www + 'data/search.js');
const P = window.QSEARCH.split('\n').map(s => s.split(' '));
const N = P.length;
if (N !== 6236) throw new Error('unexpected ayah count');

const MINRUN = 3;           // a shared run of at least three words
const MAXPARTNERS = 9;      // keep the closest partners of each ayah
// index the runs of MINRUN words; a run shared by very many ayahs (فبأي آلاء ربكما تكذبان) says little
const grams = new Map();
for (let g = 0; g < N; g++) {
  const w = P[g];
  for (let i = 0; i + MINRUN <= w.length; i++) {
    const k = w.slice(i, i + MINRUN).join(' ');
    let a = grams.get(k); if (!a) grams.set(k, a = []);
    if (a[a.length - 1] !== g) a.push(g);
  }
}
const cand = new Map(); // "a,b" -> true
for (const a of grams.values()) {
  if (a.length < 2 || a.length > 40) continue;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) cand.set(a[i] * 10000 + a[j], 1);
}
// Short parallel ayahs (كذبت قوم نوح المرسلين / كذبت عاد المرسلين) share no run of three words,
// so pair short ayahs through single words that are not spread over the whole Quran.
const SHORT = 9;
const byWord = new Map();
for (let g = 0; g < N; g++) {
  if (P[g].length > SHORT) continue;
  for (const w of new Set(P[g])) { let a = byWord.get(w); if (!a) byWord.set(w, a = []); a.push(g); }
}
for (const a of byWord.values()) {
  if (a.length < 2 || a.length > 40) continue;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) cand.set(a[i] * 10000 + a[j], 1);
}
// longest common run of words, and how much of the shorter ayah the two share
const longestRun = (x, y) => {
  let best = 0, prev = new Array(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i++) {
    const cur = new Array(y.length + 1).fill(0);
    for (let j = 1; j <= y.length; j++) if (x[i - 1] === y[j - 1]) { cur[j] = prev[j - 1] + 1; if (cur[j] > best) best = cur[j]; }
    prev = cur;
  }
  return best;
};
const overlap = (x, y) => {
  const c = new Map();
  for (const w of x) c.set(w, (c.get(w) || 0) + 1);
  let n = 0;
  for (const w of y) { const k = c.get(w) || 0; if (k > 0) { c.set(w, k - 1); n++; } }
  return n / Math.min(x.length, y.length);
};
const partners = new Map(); // g -> [{p, score}]
const add = (g, p, score) => { let a = partners.get(g); if (!a) partners.set(g, a = []); a.push({ p, score }); };
for (const key of cand.keys()) {
  const a = Math.floor(key / 10000), b = key % 10000;
  const run = longestRun(P[a], P[b]);
  const ov = overlap(P[a], P[b]);
  const short = P[a].length <= SHORT && P[b].length <= SHORT;
  // short ayahs count when most of their words match, even without a long shared run
  if (run < MINRUN && !(short && run >= 1 && ov >= 0.6 && Math.min(P[a].length, P[b].length) >= 3)) continue;
  // a long shared run matters most; near-identical ayahs (high overlap) come first
  const score = run + ov * 6 + (Math.abs(a - b) < 20 ? 1 : 0); // neighbours are confused even more
  // a three-word run only counts when the two ayahs are alike as a whole (short parallel ayahs)
  if (run === MINRUN && ov < 0.6) continue;
  if (score < (short ? 5 : 6.5)) continue;
  add(a, b, score); add(b, a, score);
}
const out = {};
let pairs = 0;
for (const [g, a] of partners) {
  a.sort((x, y) => y.score - x.score || Math.abs(x.p - g) - Math.abs(y.p - g));
  const list = a.slice(0, MAXPARTNERS).map(x => x.p);
  out[g] = list; pairs += list.length;
}
fs.writeFileSync(www + 'data/similar.js', 'window.QSIM=' + JSON.stringify(out) + ';\n');
console.log(Object.keys(out).length, 'ayahs have partners,', pairs, 'links,', (fs.statSync(www + 'data/similar.js').size / 1024).toFixed(0), 'KB');
