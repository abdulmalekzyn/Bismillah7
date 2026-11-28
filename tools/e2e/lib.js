// Shared helpers for the browser tests: a static server for the web app, a phone-like page with a fake
// Android bridge, and small assertion helpers. Uses the Playwright that is installed on the machine.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../../app/src/main/assets/www');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const serve = () => new Promise(res => {
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => res(srv));
});
// the Android bridge the page talks to (window.Android), with no real speech engine or downloads
const bridge = () => {
  window.__calls = []; window.__net = 'wifi';
  window.Android = {
    fileExists: () => false, dirInfo: () => '{"n":0,"bytes":0}', deleteDir() {}, dlStart: (id, j) => __calls.push(['dl', id]), dlCancel() {}, exportDir: () => true,
    httpGet: id => setTimeout(() => window.onHttp && window.onHttp(id, false, 'test'), 0), keepScreenOn() {}, setDark() {}, setReminders() {}, setImmersive() {},
    netType: () => window.__net, listDir: () => JSON.stringify(window.__files || []), deleteFile: p => { __calls.push(['del', p]); return true; }, exitApp: () => __calls.push(['exit']), srAvailable: () => true, srEngineList: () => '[]', srStart: (l, e) => __calls.push(['sr', l]), srStop() {}, saveFile() {},
  };
};
// open the app as a set-up user; o.state(S) may change the stored state before the start
const open = async (o = {}) => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}/index.html`;
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
  const browser = await chromium.launch({ proxy });
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 393, height: 800 }, locale: 'ar-EG', hasTouch: true, isMobile: true, ignoreHTTPSErrors: true }, o.ctx || {}));
  await ctx.addInitScript(bridge);
  // no real network: tafsirs and translations are answered with small made-up files, everything else fails
  await ctx.route(/^https:\/\//, r => {
    const u = r.request().url();
    let m = u.match(/tafsir_api\/main\/tafsir\/([^/]+)\/(\d+)\.json$/);
    if (m && !o.offline) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ayahs: Array.from({ length: 300 }, (_, i) => ({ ayah: i + 1, text: `تفسير ${m[1]} للسورة ${m[2]} الآية ${i + 1}` })) }) });
    m = u.match(/quran-api\/1\/editions\/([^/]+)\.min\.json$/);
    if (m && !o.offline) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ quran: Array.from({ length: 6236 }, (_, i) => ({ text: `${m[1]} verse ${i + 1}` })) }) });
    return r.abort();
  });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push('page error: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.goto(base); await p.waitForTimeout(300);
  await p.evaluate(fn => {
    const S = Store.defaults(); S.setup = true; S.ui.edInit = 1; S.ui.edVer = 2; S.ui.edition = 'text'; S.ui.quizSeen = 1; S.ui.lpHint = 1; S.ui.page = 1;
    S.cfg.memDays = [1, 1, 1, 1, 1, 1, 1]; for (let g = 0; g < 300; g++) S.mem[g] = 1;
    if (fn) (0, eval)('(' + fn + ')')(S);
    Store.replace(S);
  }, o.state ? o.state.toString() : null);
  await p.reload(); await p.waitForTimeout(600);
  let failed = 0;
  const ok = (c, m) => { if (c) console.log('  ok  ', m); else { failed++; console.log('  FAIL', m); } };
  const done = async () => { errs.forEach(e => { failed++; console.log('  FAIL', e); }); await browser.close(); srv.close(); return failed; };
  // the recogniser's guesses for one utterance
  const say = t => p.evaluate(t => window.onSr('finals', JSON.stringify(Array.isArray(t) ? t : [t])), t);
  return { p, ok, done, say, errs };
};
module.exports = { open };
