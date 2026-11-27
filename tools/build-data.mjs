// Generates the offline Quran data + copies fonts and pdf.js into the app assets.
// Text: quran-json (Uthmani text from QuranEnc.com, CC-BY-4.0) — copied verbatim, never modified.
// Page / juz / hizb boundaries: quran-meta (Hafs, Madani mushaf, 604 pages).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as hafs from 'quran-meta/hafs';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.join(here, '../app/src/main/assets/www');
const quran = require('quran-json/dist/quran.json');

const ayahs = [];
const surahs = [];
for (const s of quran) {
  if (s.verses.length !== s.total_verses) throw new Error('verse count mismatch in surah ' + s.id);
  surahs.push({ name: s.name, start: ayahs.length, count: s.verses.length, makki: s.type === 'meccan' });
  s.verses.forEach((v, i) => {
    if (v.id !== i + 1 || !v.text) throw new Error(`bad verse ${s.id}:${i + 1}`);
    ayahs.push(v.text);
  });
}
if (ayahs.length !== 6236 || surahs.length !== 114) throw new Error('unexpected totals');
// cross-check surah starts with quran-meta
surahs.forEach((s, i) => {
  const [first, count] = hafs.SurahList[i + 1];
  if (first - 1 !== s.start || count !== s.count) throw new Error('surah boundary mismatch ' + (i + 1));
});
const list = (l, n) => {
  const out = l.slice(1, -1).map(x => x - 1);
  if (out.length !== n || out[0] !== 0) throw new Error('bad list');
  return out;
};
const data = {
  surahs,
  ayahs,
  pages: list(hafs.PageList, 604),
  juz: list(hafs.JuzList, 30),
  rub: list(hafs.HizbQuarterList, 240),
  manzil: list(hafs.ManzilList, 7),
  sajda: hafs.SajdaList.map(x => x - 1),
  tr: quran.map(s => s.transliteration), // surah names in Latin letters (Tanzil transliteration)
};
fs.writeFileSync(path.join(www, 'data/quran.js'), 'window.QDATA=' + JSON.stringify(data) + ';\n');

// Search index: imla'i (simple) text from quran-json@2.0.0 (Al Quran Cloud "quran-simple"), reduced to bare letters.
// It is only used to find ayahs when the user types without tashkeel; it is never displayed.
const bare = s => s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const BASM = bare('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ');
const idx = [];
for (let s = 1; s <= 114; s++) {
  const su = require(`quran-json-simple/surahs/${s}.json`);
  if (su.verses.length !== surahs[s - 1].count) throw new Error('search index: verse count mismatch in surah ' + s);
  su.verses.forEach((v, i) => {
    let t = bare(v.text);
    if (i === 0 && s !== 1 && s !== 9) { if (!t.startsWith(BASM + ' ')) throw new Error('search index: no basmala prefix in ' + s); t = t.slice(BASM.length + 1); }
    if (!t) throw new Error('search index: empty ayah');
    idx.push(t);
  });
}
if (idx.length !== 6236) throw new Error('search index size');
// Word alignment for recitation following: the displayed Uthmani words vs the plain words above.
// They differ in 371 ayahs (mostly the vocative «يا» joined to the next word: يَٰٓأَيُّهَا = «يا أيها»).
// For those, store how many plain words each Uthmani word covers, found by a minimum-edit-distance alignment.
const bareU = w => bare(w).replace(/[ؤ]/g, 'و').replace(/[ئ]/g, 'ي').replace(/ء/g, '').replace(/ا/g, '');
const lev = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const split = {};
ayahs.forEach((u, g) => {
  const U = u.split(' ').filter(Boolean), P = idx[g].split(' ');
  if (U.length === P.length) return;
  // dp[i][j]: best cost aligning U[0..i) with P[0..j); each Uthmani word takes 1..3 plain words
  const INF = 1e9, dp = Array.from({ length: U.length + 1 }, () => new Array(P.length + 1).fill(INF)), from = dp.map(r => r.map(() => 0));
  dp[0][0] = 0;
  for (let i = 1; i <= U.length; i++) for (let j = 1; j <= P.length; j++) {
    for (let k = 1; k <= 3 && k <= j; k++) {
      const c = dp[i - 1][j - k] + lev(bareU(U[i - 1]), bareU(P.slice(j - k, j).join(''))) + (k - 1) * 0.5;
      if (c < dp[i][j]) { dp[i][j] = c; from[i][j] = k; }
    }
    if (i >= 2) { // two Uthmani words written as one plain word (بَعۡدَ مَا = بعدما)
      const c = dp[i - 2][j - 1] + lev(bareU(U[i - 2] + U[i - 1]), bareU(P[j - 1])) + 0.5;
      if (c < dp[i][j]) { dp[i][j] = c; from[i][j] = -1; }
    }
  }
  if (dp[U.length][P.length] >= INF) throw new Error('alignment failed at ayah ' + g);
  const ks = [];
  for (let i = U.length, j = P.length; i > 0;) {
    if (from[i][j] === -1) { ks.unshift(1, 0); i -= 2; j -= 1; } else { ks.unshift(from[i][j]); j -= from[i][j]; i--; }
  }
  if (ks.length !== U.length || ks.reduce((x, y) => x + y, 0) !== P.length) throw new Error('bad alignment at ' + g);
  split[g] = ks.join('');
});
if (Object.keys(split).length !== 371) throw new Error('unexpected alignment count ' + Object.keys(split).length);
fs.writeFileSync(path.join(www, 'data/search.js'), 'window.QSEARCH=' + JSON.stringify(idx.join('\n')) + ';\nwindow.QSPLIT=' + JSON.stringify(split) + ';\n');

// Translations of the meanings (quran-json; sources listed in the README): shown under the ayahs when
// the interface is not Arabic. en: Saheeh International, tr: Diyanet, id: Kemenag, ur: Maududi, fr: Hamidullah.
for (const l of ['en', 'tr', 'id', 'ur', 'fr']) {
  const t = require(`quran-json/dist/quran_${l}.json`), a = [];
  t.forEach((s, i) => { if (s.verses.length !== surahs[i].count) throw new Error(`translation ${l}: surah ${i + 1}`); s.verses.forEach(v => a.push(v.translation)); });
  if (a.length !== 6236 || a.some(x => !x)) throw new Error('translation ' + l);
  fs.writeFileSync(path.join(www, `data/tr-${l}.js`), `(window.QTR=window.QTR||{}).${l}=` + JSON.stringify({ s: t.map(x => x.translation), a }) + ';\n');
}

const nm = p => path.join(here, 'node_modules', p);
const cp = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
// The mushaf font (KFGQPC HAFS Uthmanic Script v18) is committed in assets/fonts: the QuranEnc text uses its encoding.
for (const w of [400, 500, 700]) cp(nm(`@fontsource/tajawal/files/tajawal-arabic-${w}-normal.woff2`), path.join(www, `fonts/tajawal-${w}.woff2`));
cp(nm('pdfjs-dist/legacy/build/pdf.min.mjs'), path.join(www, 'pdfjs/pdf.min.mjs'));
cp(nm('pdfjs-dist/legacy/build/pdf.worker.min.mjs'), path.join(www, 'pdfjs/pdf.worker.min.mjs'));
cp(nm('pdfjs-dist/LICENSE'), path.join(www, 'pdfjs/LICENSE'));
fs.cpSync(nm('pdfjs-dist/standard_fonts'), path.join(www, 'pdfjs/standard_fonts'), { recursive: true });
console.log('ok', ayahs.length, 'ayahs');
