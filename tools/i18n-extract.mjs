// Collects the Arabic UI strings of the app for translation.
// Every string literal and every run of text in template literals (between HTML tags) that contains
// Arabic becomes a key; runs that embed simple values (${num(x)}, ${esc(name)}, …) become patterns with {}.
// Output: i18n/keys.json  (then translations live in app/src/main/assets/www/i18n/<lang>.js)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
const here = path.dirname(fileURLToPath(import.meta.url));
const js = path.join(here, '../app/src/main/assets/www/js');
const AR = /[ء-ي]/;
const keys = new Map();
const add = (k, file, line) => {
  k = k.replace(/\s+/g, ' ').trim().replace(/^[\s·—\-–|]+|[\s·—\-–|]+$/g, '').trim(); // keep brackets, quotes and colons
  if (!AR.test(k) || k.length < 2) return;
  if (!keys.has(k)) keys.set(k, `${file}:${line}`);
};
// expressions that render plain text inside a sentence (anything else may render markup)
const inline = (src, node) => {
  const s = src.slice(node.start, node.end);
  if (/^(num|esc|F\.\w+|Plan\.trackTitle|Reciters\.(name|sub)|Q\.SU\[[^\]]+\]\.name|adig)\(/.test(s) && !/</.test(s)) return true;
  if (/^[\w.$[\]]+$/.test(s)) return true; // plain variables / properties
  return false;
};
const splitTags = text => text.split(/<[^>]*>/);
const hash = k => { let h = 2166136261; for (const c of k) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36).padStart(7, '0'); };
for (const f of fs.readdirSync(js).filter(f => f.endsWith('.js'))) {
  const src = fs.readFileSync(path.join(js, f), 'utf8');
  const ast = acorn.parse(src, { ecmaVersion: 'latest', locations: true });
  walk.full(ast, node => {
    if (node.type === 'Literal' && typeof node.value === 'string' && AR.test(node.value)) {
      for (const part of splitTags(node.value)) add(part, f, node.loc.start.line);
    } else if (node.type === 'TemplateLiteral') {
      // join the template with markers for its expressions, drop whole tags (attributes may hold
      // expressions), then split at markup expressions; inline ones become {} placeholders
      let s = '';
      node.quasis.forEach((q, i) => { s += q.value.cooked; if (i < node.expressions.length) s += inline(src, node.expressions[i]) ? '\u0001' : '\u0002'; });
      for (const m of s.matchAll(/(?:placeholder|aria-label|title|alt)="([^"]*)"/g)) add(m[1].replace(/\u0001/g, '{}'), f, node.loc.start.line); // texts inside attributes
      s = s.replace(/<[^>]*>/g, '\u0002');
      for (const part of s.split('\u0002')) add(part.replace(/\u0001/g, '{}'), f, node.loc.start.line);
    }
  });
}
// a pattern with no text besides placeholders is useless
// patterns may be short ("ص {}" = "p. {}"); plain keys need two letters
const out = [...keys].filter(([k]) => k.replace(/\{\}/g, '').replace(/[\s·:،—\-–|/()«»٪%]+/g, '').length >= (k.includes('{}') ? 1 : 2)).map(([k, at]) => ({ id: hash(k), k, at }));
if (new Set(out.map(x => x.id)).size !== out.length) throw new Error('hash collision');
fs.writeFileSync(path.join(here, 'i18n/keys.json'), JSON.stringify(out, null, 1));
console.log(out.length, 'keys,', out.filter(x => x.k.includes('{}')).length, 'patterns,', out.reduce((n, x) => n + x.k.length, 0), 'chars');
