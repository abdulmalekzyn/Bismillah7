// Lists the interface texts that have no translation yet (to add to a new i18n/strings-NN.tsv),
// and with --prune removes rows of texts that no longer exist in the app.
// Run after i18n-extract.mjs:  node i18n-missing.mjs [--prune]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'i18n');
const keys = JSON.parse(fs.readFileSync(path.join(dir, 'keys.json'), 'utf8')), ids = new Set(keys.map(k => k.id));
const files = fs.readdirSync(dir).filter(f => /^strings.*\.tsv$/.test(f)).sort(), have = new Set();
let pruned = 0;
for (const f of files) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
  const keep = lines.filter(l => { if (!l.trim() || l.startsWith('#')) return true; const id = l.split('\t')[0]; if (ids.has(id)) { have.add(id); return true; } pruned++; return !process.argv.includes('--prune'); });
  if (process.argv.includes('--prune')) fs.writeFileSync(path.join(dir, f), keep.join('\n'));
}
const missing = keys.filter(k => !have.has(k.id));
for (const k of missing) console.log(`${k.id}\t${k.k}\t(${k.at})`);
console.log(`${missing.length} missing, ${pruned} stale${process.argv.includes('--prune') ? ' (removed)' : ''}`);
