// Builds app/src/main/assets/www/i18n/<lang>.js from i18n/keys.json and i18n/<lang>.tsv
// (one line per string: "<id>\t<translation>"). Checks that placeholders ({}) are kept.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const keys = JSON.parse(fs.readFileSync(path.join(here, 'i18n/keys.json'), 'utf8'));
const byId = new Map(keys.map(k => [k.id, k.k]));
const out = path.join(here, '../app/src/main/assets/www/i18n');
fs.mkdirSync(out, { recursive: true });
let failed = false;
// i18n/strings*.tsv: "<id>\t<en>\t<tr>\t<id>\t<ur>\t<fr>" — all languages of a string on one line
const LANGS = ['en', 'tr', 'id', 'ur', 'fr'];
const rows = [];
for (const f of fs.readdirSync(path.join(here, 'i18n')).filter(f => /^strings.*\.tsv$/.test(f)).sort()) {
  for (const line of fs.readFileSync(path.join(here, 'i18n', f), 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const c = line.split('\t');
    if (c.length !== 6) { console.error(f, 'expected 6 columns:', line.slice(0, 80)); failed = true; continue; }
    rows.push(c.map(x => x.trim()));
  }
}
for (const [li, lang] of LANGS.entries()) {
  const dict = {};
  let unknown = 0;
  for (const c of rows) {
    const id = c[0], t = c[li + 1], k = byId.get(id);
    if (!k) { unknown++; continue; }
    const n = s => (s.match(/\{\}/g) || []).length;
    if (n(k) !== n(t)) { console.error(`${lang} ${id}: placeholders differ\n  ${k}\n  ${t}`); failed = true; continue; }
    dict[k] = t;
  }
  const missing = keys.filter(k => !(k.k in dict));
  fs.writeFileSync(path.join(out, `${lang}.js`), `(window.I18N_DATA=window.I18N_DATA||{}).${lang}=` + JSON.stringify(dict) + ';\n');
  console.log(`${lang}: ${Object.keys(dict).length}/${keys.length} translated${missing.length ? `, ${missing.length} missing` : ''}${unknown ? `, ${unknown} stale lines` : ''}`);
}
if (process.env.STRICT && keys.length !== rows.filter(r => byId.has(r[0])).length) { console.error('some interface texts have no translation — add them to i18n/strings-*.tsv'); failed = true; }
if (failed) process.exit(1);
