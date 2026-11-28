// Mistakes log, tests, guided session, late reviews, settings round trip.
const { open } = require('./lib');
module.exports = async () => {
  const t = await open({ state: S => { S.cfg.tracks.new = 1; } }), { p, ok, say } = t;
  await p.evaluate(() => { Store.S.ui.tsmIntro = 1; Mushaf.open({ page: 1 }); Act.mTasmee(); }); await p.waitForTimeout(800);
  await say('بسم الله الرحمن الرحيم الحمد لله رب'); await say('سيارة سريعة');
  ok(await p.evaluate(() => Store.S.mist[1] && Store.S.mist[1].h.includes('سيارة')), 'a mistake is logged with what was heard');
  await p.evaluate(() => { Act.tsmStop(); UI.closeSheet(); Mist.open(); }); await p.waitForTimeout(300);
  ok(await p.locator('.mist .mw').count() >= 1, 'the mistakes screen marks the word');
  await p.evaluate(() => { UI.go('tools'); Tools.test(null); }); await p.waitForTimeout(500);
  for (const m of ['blank', 'surah']) {
    await p.evaluate(m => Act.testMode({ dataset: { v: m } }), m); await p.waitForTimeout(150);
    ok(await p.locator('.qopts button').count() === 4, m + ': four choices');
    await p.locator('.qopts button').first().click(); ok(await p.locator('.qopts button.right').count() === 1, m + ': the right answer is shown');
  }
  await p.evaluate(() => UI.go('today')); await p.waitForTimeout(300);
  await p.locator('[data-a="taskGuide"]').first().click(); ok(await p.locator('.steps .step').count() === 4, 'guided session in four steps');
  await p.evaluate(() => { UI.closeSheet(); const dn = DT.num(DT.today()); Store.S.srs = Array.from({ length: 6 }, (_, i) => ({ rs: [[i * 10, i * 10 + 5]], stage: 1, due: dn - 8 })); Store.S.cfg.tracks.srs = 1; Plan.rebuild(); UI.go('today'); }); await p.waitForTimeout(300);
  ok(await p.locator('.card.late').count() === 1, 'a card for late reviews');
  await p.locator('[data-a="srsSpread"]').click(); ok(await p.evaluate(() => Plan.srsLate().n === 0), 'spreading clears the delay');
  await p.evaluate(() => Act.openSettings()); await p.waitForTimeout(200);
  await p.locator('[data-a="setAmt"]').first().click(); await p.locator('[data-a="setBack"]').click(); await p.waitForTimeout(200);
  ok(await p.evaluate(() => UI.tab === 'today' && !UI.depth), 'after editing the plan: back home');
  // the check mark in the mushaf: a second tap takes the completion back
  await p.evaluate(() => { const i = Plan.day().tasks.findIndex(t => t.t === 'tilawa' || t.t === 'listen'); window.__ti = i; Mushaf.open({ ranges: Plan.day().tasks[i].r, title: 'ورد', ti: i }); }); await p.waitForTimeout(400);
  await p.locator('[data-a="mCheck"]').click(); await p.waitForTimeout(200);
  ok(await p.evaluate(() => !!Plan.day().tasks[__ti].done), 'the check marks the wird done');
  await p.locator('[data-a="mCheck"]').click(); await p.waitForTimeout(200);
  ok(await p.evaluate(() => !Plan.day().tasks[__ti].done), 'a second tap takes it back');
  // every method builds a day
  const bad = await p.evaluate(() => Object.keys(Plan.METHODS).filter(m => { try { Plan.applyMethod(m); Plan.rebuild(); return !(Plan.day().tasks.length || m === 'custom'); } catch (e) { return true; } }));
  ok(!bad.length, 'every method builds a day' + (bad.length ? ': ' + bad : ''));
  ok(await p.evaluate(() => ['turkish', 'koro', 'loh'].every(m => Plan.METHODS[m])), 'Turkish, koro and loh methods exist');
  // the surahs of a reciter on the phone, as a grid
  await p.evaluate(() => { window.__files = ['001001.mp3']; Store.S.cfg.reciter = 'Husary_64kbps'; Downloads.open(); }); await p.waitForTimeout(300);
  ok(await p.locator('.dcell').count() === 114, 'a grid of 114 surahs');
  ok(await p.locator('.dcell.none').count() >= 100, 'the ones not on the phone have the download mark');
  await p.locator('.dcell.none').first().click(); await p.waitForTimeout(150);
  ok(await p.locator('[data-a="confirmYes"]').count() === 1, 'asks before downloading a surah');
  await p.evaluate(() => UI.closeSheet());
  // the kinds of error
  await p.evaluate(() => { UI.go('mushaf'); }); await p.waitForTimeout(200);
  await p.evaluate(() => Act.ayErr({ dataset: { g: 10 } })); ok(await p.locator('[data-a="mistTag"]').count() === 7, 'seven kinds of error to choose from');
  await p.locator('[data-a="mistTag"][data-k="khatm"]').click(); ok(await p.evaluate(() => Store.S.marks[10] === 'أخطاء الخواتيم'), 'one tap puts the ayah in that group');
  await p.evaluate(() => UI.closeSheet());
  await p.evaluate(() => Act.toolHelp()); ok(await p.locator('.help dt').count() > 10, 'the usage guide');
  return t.done();
};
