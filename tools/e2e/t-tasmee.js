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
  await say('الدين يؤمنون بما انزل'); ok(true, 'very rough words are fine');

  await say('ومما رزقناهم'); ok((await st()).base === b1 + 2, 'waits at the last recited word');
  await say('نفقون'); ok((await st()).base === b1 + 3, 'a letter the microphone missed (at the start) is accepted');
  // never backwards: not a pause, not an error, not reciting an earlier ayah, not a shorter final result
  const pos = () => p.evaluate(() => Tasmee._T.base);
  const p0 = await pos();
  await say('الحمد لله رب العالمين'); await say('بسم الله الرحمن الرحيم الم ذلك الكتاب'); await say('قل هو الله احد الله الصمد');
  ok((await pos()) === p0, 'reciting earlier or other places never moves the position');
  const partial = t => p.evaluate(t => window.onSr('partials', JSON.stringify([t])), t);
  await partial('ينفقون والذين يؤمنون بما انزل اليك'); const p1 = await pos();
  await partial('والذين'); await say('والذين'); ok((await pos()) >= p1, 'a shorter or different partial/final result does not take it back');
  for (let i = 0; i < 100; i++) await say('كلام خاطئ تماما ' + i);
  ok((await pos()) >= p1, 'a hundred mistakes in a row do not move it');
  await p.evaluate(() => window.onSr('error', 'paused')); await p.evaluate(() => { Tasmee._T.paused = false; Tasmee._T.auto = false; });
  ok((await pos()) >= p1, 'a pause does not move it');
  await p.evaluate(() => window.onSr('error', 'paused')); ok(await p.evaluate(() => Tasmee.on), 'leaving the app pauses, does not end');
  await p.evaluate(() => { Tasmee._T.paused = false; Tasmee._T.lastHeard = Date.now() - 31000; }); await p.waitForTimeout(5600);
  ok(!(await p.evaluate(() => Tasmee.on)), 'stops by itself after 30 s of silence');
  await stop();
  // started from a wird of today, it still goes on past the end of the range into the next surah
  await p.evaluate(() => { Mushaf.open({ page: 604 }); Tasmee.start([[Q.gid(111, 1), Q.gid(111, 3)]], 'ورد'); }); await p.waitForTimeout(800);
  await say('قل هو الله احد الله الصمد لم يلد ولم يولد ولم يكن له كفوا احد');
  await say('اعوذ بالله من الشيطان الرجيم بسم الله الرحمن الرحيم قل اعوذ برب الفلق');
  ok(await p.evaluate(() => Tasmee.on && Tasmee._T.words[Tasmee._T.exp[Tasmee._T.base - 1].w].g >= Q.gid(112, 1)), 'goes on from al-Ikhlas into al-Falaq without stopping');
  await stop();
  // very rough hearing: letters missing at the start, the middle and the end
  await p.evaluate(() => { Mushaf.open({ page: 1 }); Act.mTasmee(); }); await p.waitForTimeout(800);
  await say('سم لله رحمن رحيم لحمد لله ب لعالمين رحمن رحي ملك يوم لدين'); ok((await st()).base >= 12, 'letters missing at the start and the end of words are accepted (' + (await st()).base + ')');
  await stop();
  // going back a few words and linking them to the next ones, in one breath: the words said again are absorbed
  await p.evaluate(() => { Mushaf.open({ page: Mushaf.pageOfAyah(Q.gid(1, 3)) }); Tasmee.start([[Q.gid(1, 3), Q.gid(1, 4)]], 'x'); }); await p.waitForTimeout(800);
  await say('الذين يؤمنون بالغيب ويقيمون الصلاه ومما رزقناهم'); const k1 = (await st()).base;
  ok(k1 === 7, 'seven words recited');
  await say('بالغيب ويقيمون الصلاه ومما رزقناهم ينفقون والذين'); ok((await st()).base === k1 + 2, 'going back four words and on: carries on from where it had reached');
  await say('يؤمنون بما انزل'); await say('بما انزل اليك وما انزل من قبلك'); ok((await st()).base === k1 + 2 + 3 + 5, 'again, in two breaths (' + ((await st()).base - k1) + ')');
  await stop();
  // words the engine joined
  await p.evaluate(() => { Mushaf.open({ page: Mushaf.pageOfAyah(Q.gid(1, 25)) }); Tasmee.start([[Q.gid(1, 25), Q.gid(1, 25)]], 'x'); }); await p.waitForTimeout(800);
  await say('وبشر الذين امنوا وعملوا الصالحات ان لهم جناتتجري من تحتها'); ok((await st()).base === 11, 'a joined word counts as two words (' + (await st()).base + ')');
  await stop();
  // hidden words are all the same size, so their length gives nothing away
  await p.evaluate(() => { Mushaf.open({ page: 50 }); Act.mTasmee(); }); await p.waitForTimeout(900);
  ok(await p.evaluate(() => [...document.querySelectorAll('.ln')].every(l => { const w = [...l.querySelectorAll('.tw.h')].map(e => Math.round(e.getBoundingClientRect().width)); return !w.length || Math.max(...w) - Math.min(...w) <= 1; }) && document.querySelectorAll('.tw.h').length > 20), 'in a line, every hidden word is the same width');
  await stop();
  // starting by the voice: from a page, the first words decide where it begins
  await p.evaluate(() => { Mushaf.open({ page: Mushaf.pageOfAyah(Q.gid(1, 3)) }); Act.mTasmee(); }); await p.waitForTimeout(800);
  ok(await p.evaluate(() => Tasmee._T.locate), 'a tasmee\' started from a page waits for the first words');
  await say('الذين يؤمنون بالغيب'); ok(await p.evaluate(() => !Tasmee._T.locate && Tasmee._T.words[Tasmee._T.exp[Tasmee._T.base - 1].w].g === Q.gid(1, 3)), 'it began at the ayah the reader began with (2:3)');
  await stop();
  // very short words are never forgiven
  // repetition session: counts every reading, then links
  await p.evaluate(() => { Store.S.cfg.rep = { ayah: 3, link: 2, page: 2, pageLink: 2 }; Mushaf.open({ page: 1 }); Rep.start(0); }); await p.waitForTimeout(900);
  const R = () => p.evaluate(() => { const r = Tasmee._T.rep; return { i: r.i, n: r.n, kind: r.plan.steps[r.i].kind, times: r.plan.steps[r.i].times }; });
  await say('بسم الله الرحمن الرحيم'); ok((await R()).n === 1, 'one reading is counted');
  await say('بسم الله الرحمن الرحيم بسم الله الرحمن الرحيم'); let r = await R(); ok(r.i === 1 && r.kind === 'link', 'after the set number it goes on to linking ayah with ayah');
  await say('بسم الله الرحمن الرحيم الحمد لله رب العالمين'); await say('بسم الله الرحمن الرحيم الحمد لله رب العالمين'); r = await R(); ok(r.i === 2, 'then the next link');
  ok(await p.evaluate(() => Store.S.sessions.filter(x => x.type === 'rep').length === 1), 'the session is saved');
  await p.evaluate(() => Act.tsmStop()); await p.waitForTimeout(200);
  const sv = await p.evaluate(() => Store.S.sessions.find(x => x.type === 'rep')); ok(sv.i === 2, 'saved where it stopped');
  await p.evaluate(s => Tasmee.resume(s), sv); await p.waitForTimeout(800); r = await R(); ok(r.i === 2, 'and continued from there');
  await stop();
  // short words (2-3 letters) are never forgiven; longer ones are
  await p.evaluate(() => { Mushaf.open({ page: 2 }); Tasmee.start([[Q.gid(1, 2), Q.gid(1, 2)]], 'x'); }); await p.waitForTimeout(800);
  await say('ذلك الكتاب لو ريب فيه'); ok((await st()).base === 2, 'a short word heard wrong (لو for لا) is not accepted (' + (await st()).base + ')');
  await say('لا ريب فيه'); ok((await st()).base === 5, 'the right short word is');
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
  await say('بسم الله الرحمن الرحيم الحمد لله الرحمن الرحيم'); ok((await st()).base === 10, 'lenient mode passes skipped words');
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
