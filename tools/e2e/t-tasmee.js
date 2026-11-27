// Tasmee': following the recitation word by word (the recogniser's guesses are given directly).
const { open } = require('./lib');
module.exports = async () => {
  const t = await open(), { p, ok, say } = t;
  const st = () => p.evaluate(() => { const T = Tasmee._T, k = Math.min(T.base, T.exp.length - 1); return { base: T.base, g: T.words[T.exp[k].w].g, on: Tasmee.on, first: T.words[0].g }; });
  const stop = () => p.evaluate(() => { if (Tasmee.on) Act.tsmStop(); UI.closeSheet(); });
  // a wird of today that starts at al-Fatiha does not pull tasmee' back there from another page
  await p.evaluate(() => { Mushaf.open({ ranges: [[0, 6]], title: 'ورد' }); Mushaf.goPage(3); Act.mTasmee(); }); await p.waitForTimeout(900);
  ok((await st()).first > 6, 'starts on the page shown, even with a wird open');
  ok(await p.locator('#sheet .tips').count() === 1, 'the first tasmee\' explains how it works');
  await stop();
  await p.evaluate(() => { Mushaf.open({ page: 1 }); Act.mTasmee(); }); await p.waitForTimeout(900);
  await p.evaluate(() => UI.closeSheet());
  await say('بسم الله الرحمن الرحيم الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين');
  await say('اياك نعبد واياك نستعين اهدنا الصراط المستقيم صراط الذين انعمت عليهم غير المغضوب عليهم ولا الضالين');
  ok((await st()).g === 7, 'end of al-Fatiha: waits at al-Baqarah 1');
  await say('اعوذ بالله من الشيطان الرجيم بسم الله الرحمن الرحيم');
  ok((await st()).g === 7, "the isti'adha and basmala before al-Baqarah do not go back to al-Fatiha");
  await say(['الف لام ميم', 'الف لا ميم']); ok((await st()).g === 8, 'الم recited by its letter names');
  await say('ذالك الكتاب لا ريب فيه هدى للمتقين'); ok((await st()).g === 9, 'madd spelling (ذالك) accepted');
  await say(['الذي يؤمنون بالغيب', 'الذين يؤمنون بالغيب ويقيمون الصلاه']);
  ok(await p.evaluate(() => Tasmee._T.exp[Tasmee._T.base - 1].t) === 'الصلاه', 'the best of several guesses is followed');
  const b1 = (await st()).base;
  await say('ذلك الكتاب لا ريب فيه هدى للمتقين الذين يؤمنون'); ok((await st()).base === b1, 'repeating recited words never moves back');
  ok(await p.evaluate(() => !Object.keys(Tasmee._T.err).length), 'repeats are not mistakes');
  await say('ومما رزقناهم يكفرون'); ok((await st()).base === b1 + 2, 'a wrong word (يكفرون for ينفقون) is not accepted');
  await say('ينفقون'); ok((await st()).base === b1 + 3, 'goes on with the right word');
  await say('قل هو الله احد الله الصمد'); ok((await st()).g >= 6221, 'reciting another surah moves there');
  await p.evaluate(() => window.onSr('error', 'paused')); ok(await p.evaluate(() => Tasmee.on), 'leaving the app pauses, does not end');
  await p.evaluate(() => { Tasmee._T.paused = false; Tasmee._T.lastHeard = Date.now() - 31000; }); await p.waitForTimeout(5600);
  ok(!(await p.evaluate(() => Tasmee.on)), 'stops by itself after 30 s of silence');
  await stop();
  // hints
  await p.evaluate(() => { Mushaf.open({ page: 1 }); Act.mTasmee(); }); await p.waitForTimeout(800);
  await say('بسم الله الرحمن الرحيم');
  await p.evaluate(() => Act.tsmHint()); ok(await p.locator('.tw.lh').count() === 1 && (await st()).base === 4, 'first hint: the first letter only');
  await p.evaluate(() => Act.tsmHint()); ok((await st()).base === 5, 'second hint: the word');
  await p.evaluate(() => document.querySelector('.tw.h').click()); ok(await p.locator('.tw.pk').count() === 1, 'pressing a hidden word peeks');
  await p.evaluate(() => Act.tsmStop()); await p.waitForTimeout(300);
  ok(await p.locator('.weak > div').count() >= 1, 'the report lists the weak places');
  await stop();
  // lenient mode
  await p.evaluate(() => { Store.S.cfg.tsmStrict = false; Mushaf.open({ page: 1 }); Act.mTasmee(); }); await p.waitForTimeout(800);
  await say('بسم الله الرحمن الرحيم الحمد لله العالمين الرحمن'); ok((await st()).base === 9, 'lenient mode passes a skipped word');
  ok(await p.evaluate(() => Store.S.mist[1].k.skip >= 1), 'and logs it');
  await stop();
  // dictation fallback
  await p.evaluate(() => { Mushaf.open({ page: 604 }); Act.mTasmee(); }); await p.waitForTimeout(800);
  await p.evaluate(() => window.onSr('error', 'engine')); await p.waitForTimeout(200);
  ok(await p.locator('#tsm-dict').count() === 1, 'keyboard dictation when the engine fails');
  await p.fill('#tsm-dict', 'قل هو الله احد'); await p.dispatchEvent('#tsm-dict', 'input'); await p.waitForTimeout(200);
  ok(await p.locator('.tw.ok').count() >= 4, 'dictated words are followed');
  await stop();
  return t.done();
};
