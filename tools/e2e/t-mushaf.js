// The text mushaf, the tafsir panel and the data policy.
const { open } = require('./lib');
module.exports = async () => {
  const t = await open(), { p, ok } = t;
  await p.evaluate(() => { UI.go('mushaf'); Mushaf.goPage(50); }); await p.waitForTimeout(600);
  ok(await p.locator('.ln').count() >= 13, 'page 50 is set in its lines');
  const y0 = await p.evaluate(() => document.querySelector('.ln').getBoundingClientRect().top);
  await p.touchscreen.tap(200, 300); await p.waitForTimeout(300);
  ok(await p.evaluate(y0 => document.querySelector('.ln').getBoundingClientRect().top === y0, y0), 'a tap hides the bars without moving the page');
  await p.touchscreen.tap(200, 300); await p.waitForTimeout(200);
  ok(await p.evaluate(() => Q.pageOf[Q.gid(2, 75)] === Mushaf.pageOfAyah(Q.gid(2, 75))), 'one page numbering everywhere');
  // every line runs from edge to edge
  ok(await p.evaluate(() => { const w = document.querySelector('#mpage').clientWidth; const L = [...document.querySelectorAll('.ln')]; return L.length > 10 && L.every(l => getComputedStyle(l).textAlignLast === 'justify' && Math.abs(l.getBoundingClientRect().width - w) < 3); }), 'all lines are justified edge to edge');
  await p.evaluate(() => Mushaf.goPage(1)); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.querySelectorAll('.ln.c').length === 0), 'no centred short lines (page 1)');
  // leaving the app asks first
  await p.evaluate(() => { UI.go('today'); }); await p.waitForTimeout(200);
  ok(await p.evaluate(() => window.onAndroidBack() === true), 'back at the first screen is handled');
  ok(await p.locator('[data-a="confirmYes"]').count() === 1, 'asks before leaving');
  ok(await p.evaluate(() => !__calls.some(c => c[0] === 'exit')), 'not left yet');
  await p.locator('[data-a="confirmYes"]').click(); ok(await p.evaluate(() => __calls.some(c => c[0] === 'exit')), 'leaves after the yes');
  await p.evaluate(() => { UI.go('mushaf'); Mushaf.goPage(50); }); await p.waitForTimeout(300);
  // tafsir panel
  await p.evaluate(() => { Store.S.ui.tafsir = 'ar-tafsir-al-baghawi'; Tafsir.open(Q.gid(2, 255)); }); await p.waitForTimeout(700);
  ok(await p.locator('.ay.sel').count() > 0, 'the ayah is selected in the mushaf');
  ok(await p.locator('.tfp-bar button').count() === 5, 'five buttons in the fixed bar');
  ok(await p.locator('[data-a="tfAsk"]').count() === 1, 'an undownloaded surah asks first');
  await p.locator('[data-a="tfAsk"]').click(); await p.locator('[data-a="tfDlSurah"]').click(); await p.waitForTimeout(1500);
  ok(/تفسير/.test(await p.locator('.tfp-body').innerText()), 'this surah only is downloaded and shown');
  ok(await p.evaluate(() => document.querySelector('.tfl-t').dir === 'rtl'), 'Arabic tafsir is right to left');
  await p.evaluate(() => window.onAndroidBack()); await p.waitForTimeout(200);
  ok(await p.evaluate(() => UI.tab === 'mushaf' && !Tafsir.on), 'back closes only the panel');
  // mobile data
  await p.evaluate(() => { window.__net = 'cell'; Store.S.ui.tafsir = 'ar-tafsir-ibn-kathir'; Tafsir.open(20); }); await p.waitForTimeout(500);
  await p.locator('[data-a="tfAsk"]').click(); await p.locator('[data-a="tfDlAll"]').click(); await p.waitForTimeout(200);
  ok(await p.locator('[data-a="netOnce"]').count() === 1, 'asks before using mobile data');
  return t.done();
};
