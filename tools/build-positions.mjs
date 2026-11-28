// Ayah end-marker positions on the King Fahd Complex (KFGQPC) Hafs page images from
// QuranHub/quran-pages-images (The Unlicense). One point per ayah, in pixels of the 807×1205 images.
// Used to open the ayah under a long press. Run: node build-positions.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const url = 'https://raw.githubusercontent.com/QuranHub/quran-pages-images/main/kfgqpc/hafs-wasat/data/data.csv';
const text = await (await fetch(url)).text();
const rows = text.trim().split('\n').slice(1).map(l => l.split(',').map(Number));
if (rows.length !== 6236) throw new Error('expected 6236 rows, got ' + rows.length);
const x = [], y = [], pg = [];
rows.forEach(([id, page, px, py], i) => {
  if (id !== i + 1) throw new Error('unexpected order at ' + id);
  pg.push(page); x.push(px); y.push(py);
});
// This is the newer KFGQPC printing: on 25 pages its page breaks differ by an ayah or two from the
// older Madinah layout used for the app's text pages, so the image's own page of every ayah is stored too.
for (let i = 1; i < pg.length; i++) if (pg[i] < pg[i - 1] || pg[i] > pg[i - 1] + 1) throw new Error('page sequence broken at ayah ' + i);
if (pg[0] !== 1 || pg[pg.length - 1] !== 604) throw new Error('page range');
// the page of every ayah now comes from data/lines.js (checked identical, ayah by ayah), so only x and y are stored
fs.writeFileSync(path.join(here, '../app/src/main/assets/www/data/pos-kfgqpc.js'), 'window.QPOS=' + JSON.stringify({ w: 807, h: 1205, x, y }) + ';\n');
console.log('ok', rows.length);
