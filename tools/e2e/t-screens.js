// Every screen and tool opens without errors and without sideways scrolling, on a small phone, a usual phone and a tablet.
const { open } = require('./lib');
const SIZES = [['small phone', 320, 568], ['phone', 393, 800], ['tablet', 800, 1280], ['landscape', 800, 393]];
module.exports = async () => {
  let failed = 0;
  for (const [name, w, h] of SIZES) {
    const t = await open({ offline: true, ctx: { viewport: { width: w, height: h } } }), { p, ok } = t;
    const wide = () => p.evaluate(() => { const v = document.querySelector('#view'); const over = [...document.querySelectorAll('#view *, #sheet *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || e.closest('.chips, .tfp-rec, .seg, .recent, [data-scroll]')) return false; let a = e.parentElement; while (a) { const cs = getComputedStyle(a); if (/(auto|scroll)/.test(cs.overflowX) && a.scrollWidth > a.clientWidth) return false; a = a.parentElement; } return r.right > innerWidth + 1 || r.left < -1; }).slice(0, 3).map(e => e.className || e.tagName); return { sw: document.documentElement.scrollWidth, over }; });
    const check = async label => { const r = await wide(); ok(r.sw <= w + 1 && !r.over.length, `${name}: ${label} fits the width${r.over.length ? ' (' + r.over.join(', ') + ')' : ''}`); };
    for (const tab of ['today', 'mushaf', 'tools', 'journal', 'progress']) { await p.evaluate(x => UI.go(x), tab); await p.waitForTimeout(250); await check('tab ' + tab); }
    await p.evaluate(() => UI.go('tools')); await p.waitForTimeout(200);
    const tools = await p.evaluate(() => [...document.querySelectorAll('#view [data-a]')].map(e => e.dataset.a));
    for (const a of tools) {
      await p.evaluate(a => { UI.closeSheet(); while (UI.depth) UI.pop(); UI.go('tools'); Act[a](document.createElement('i')); }, a); await p.waitForTimeout(250);
      await check('tool ' + a);
    }
    await p.evaluate(() => { UI.closeSheet(); while (UI.depth) UI.pop(); Act.openSettings(); }); await p.waitForTimeout(250); await check('settings');
    await p.evaluate(() => { UI.closeSheet(); while (UI.depth) UI.pop(); UI.go('mushaf'); Act.mView(); }); await p.waitForTimeout(300); await check('mushaf view sheet');
    await p.evaluate(() => { UI.closeSheet(); Tafsir.open(10); }); await p.waitForTimeout(300); await check('tafsir panel');
    await p.screenshot({ path: `/tmp/husoon-${w}x${h}.png` });
    failed += await t.done();
  }
  return failed;
};
