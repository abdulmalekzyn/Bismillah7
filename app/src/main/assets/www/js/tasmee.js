'use strict';
/* ===== Tasmee': follow the reciter's voice and reveal each hidden word once it is recited =====
 * Speech is recognised by the phone's speech service (Android SpeechRecognizer, Arabic). The recognised
 * plain-spelling words are matched against the plain spelling of the ayahs (data/search.js), and every
 * plain word is tied to the Uthmani word it belongs to (QSPLIT), so the displayed word is revealed. */
const Tasmee = (() => {
  const T = { engine: '', diag: [], dict: false, lh: -1, lhg: new Set(), err: {}, lastHeard: 0, on: false, listening: false, paused: false, words: [], exp: [], base: 0, cur: 0, tmp: null, wrong: 0, hints: 0, ranges: null, title: '', heard: '' };
  const norm = s => bare(s).replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '').replace(/[^ء-ي ]/g, '');
  const lev = (a, b) => {
    if (a === b) return 0;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  };
  // a heard word matches an expected word when it is close enough for its length
  const coll = w => w.replace(/(.)\1+/g, '$1'); // a letter drawn out (madd) or doubled counts once
  const noAlif = w => w[0] + w.slice(1).replace(/ا/g, ''); // الرحمان = الرحمن, السماوات = السموات
  const close1 = (h, e) => {
    if (h === e) return true;
    const d = lev(h, e), n = Math.max(h.length, e.length);
    if (h[0] !== e[0]) return false; // يعلمون / تعلمون, a missing و… are real mistakes
    return n <= 3 ? n === 3 && d === 1 : d <= (n >= 10 ? 2 : 1); // one letter off at most: the recogniser's spelling, not another word (ينفقون / يكفرون, العالمين / المسلمين)
  };
  const close = (h, e) => {
    if (!h || !e) return false;
    if (close1(h, e)) return true;
    const ch = coll(h), ce = coll(e);
    if (ch === ce || (ch.length > 3 && close1(ch, ce))) return true;
    return h.length >= 5 && e.length >= 5 && noAlif(ch) === noAlif(ce);
  };
  /* the separate letters that open some surahs are recited by their names: الم = ألف لام ميم */
  const NAMES = { ا: 'الف', ل: 'لام', م: 'ميم', ص: 'صاد', ر: 'را', ك: 'كاف', ه: 'ها', ي: 'يا', ع: 'عين', ط: 'طا', س: 'سين', ح: 'حا', ق: 'قاف', ن: 'نون' };
  let MUQ = null;
  const muq = g => {
    if (!MUQ) { MUQ = new Set([2, 3, 7, 10, 11, 12, 13, 14, 15, 19, 20, 26, 27, 28, 29, 30, 31, 32, 36, 38, 40, 41, 42, 43, 44, 45, 46, 50, 68].map(n => Q.SU[n - 1].start)); MUQ.add(Q.SU[41].start + 1); } // and عسق (42:2)
    return MUQ.has(g);
  };

  /* build the word lists for the ranges (appended, so the span can grow page by page) */
  const build = (ranges, words, exp) => {
    const plain = window.QSEARCH_ARR;
    for (const g of Q.expand(ranges)) {
      const U = Q.A[g].split(' ').filter(Boolean), P = plain[g].split(' '), k = (window.QSPLIT || {})[g];
      let j = 0;
      U.forEach((u, i) => {
        const n = k ? +k[i] : 1, wi = words.length;
        words.push({ g, i, st: 0, n: 0 });
        if (n === 0) { words[wi].alias = wi - 1; return; } // written together with the previous word (بعد ما)
        for (let c = 0; c < n; c++) {
          const t = norm(P[j + c]), x = { w: wi, t };
          if (i === 0 && c === 0 && muq(g) && [...t].every(ch => NAMES[ch])) x.alt = [...t].map(ch => NAMES[ch]);
          exp.push(x); words[wi].n++;
        }
        j += n;
      });
      T.lastG = g;
    }
    T.index = new Map(words.map((w, k) => [w.g * 1000 + w.i, k]));
  };
  // keep a page of words ahead hidden, so that finishing a surah goes on into the next one by itself
  const extend = () => {
    if (!T.cont || T.lastG >= Q.N - 1) return false;
    const g = T.lastG + 1;
    build([[g, Mushaf.pageEnd(g)]], T.words, T.exp);
    return true;
  };
  // states: 0 hidden, 1 recited, 2 skipped (shown as a mistake), 3 revealed by a hint
  const wordState = (wi, marks) => {
    const w = T.words[wi]; if (w.alias != null) return wordState(w.alias, marks);
    let any = false, all = true, worst = 1;
    T.exp.forEach((x, k) => {
      if (x.w !== wi) return;
      const st = marks && marks.has(k) ? marks.get(k) : x.st || 0;
      if (st) { any = true; if (st > worst) worst = st; } else all = false;
    });
    return any && all ? worst : 0;
  };
  const strict = () => Store.S.cfg.tsmStrict !== false; // Tarteel's "don't progress until the mistake is fixed", on by default
  /* align the words heard in the current utterance, starting from the committed position.
   * Only the next expected word is accepted: a wrong or repeated word waits until the right one comes (or a hint). */
  const align = heard => {
    const marks = new Map(); let cur = T.base, wrong = 0;
    for (let h = 0; h < heard.length && cur < T.exp.length; h++) {
      const ex = T.exp[cur], w = heard[h];
      if (ex.alt) { // letter names, one by one (still being said at the end of the utterance is fine)
        let m = 0; while (m < ex.alt.length && h + m < heard.length && close(heard[h + m], ex.alt[m])) m++;
        if (m === ex.alt.length) { marks.set(cur++, 1); h += m - 1; continue; }
        if (m > 0 && h + m === heard.length) break;
        let q = 0; while (q < ex.t.length && h + q < heard.length && heard[h + q] === ex.t[q]) q++; // or the letters themselves: ا ل م
        if (q === ex.t.length && q > 1) { marks.set(cur++, 1); h += q - 1; continue; }
        if (close(w, ex.alt.join(''))) { marks.set(cur++, 1); continue; }
      }
      if (close(w, ex.t)) { marks.set(cur++, 1); continue; }
      // the recogniser may join two expected words (يا ايها → ياايها)
      if (cur + 1 < T.exp.length && close(w, ex.t + T.exp[cur + 1].t)) { marks.set(cur++, 1); marks.set(cur++, 1); continue; }
      if (!strict()) { // the lenient mode: a skipped word (up to 3) is passed and shown red, when the next heard word agrees
        let j = 1;
        for (; j <= 3 && cur + j < T.exp.length; j++) if (close(w, T.exp[cur + j].t) && (h + 1 >= heard.length || cur + j + 1 >= T.exp.length || close(heard[h + 1], T.exp[cur + j + 1].t))) break;
        if (j <= 3 && cur + j < T.exp.length) { for (let x = 0; x < j; x++) marks.set(cur + x, 2); marks.set(cur + j, 1); cur += j + 1; continue; }
      }
      wrong++;
    }
    return { marks, cur, wrong };
  };
  const words = text => norm(text).split(' ').filter(Boolean);
  // أعوذ بالله من الشيطان الرجيم, taken from the Quran's own words (113:1 and 16:98)
  const isti = () => { const P = window.QSEARCH_ARR; return [words(P[Q.SU[112].start])[1]].concat(words(P[Q.SU[15].start + 97]).slice(-4)); };
  const drop = (hw, seq) => {
    const out = [];
    for (let i = 0; i < hw.length;) {
      let m = 0; while (m < seq.length && i + m < hw.length && close(hw[i + m], seq[m])) m++;
      if (m === seq.length || (m >= 1 && i + m === hw.length && m >= Math.min(2, seq.length))) { i += m; continue; } // the whole phrase, or its start at the end
      out.push(hw[i++]);
    }
    return out;
  };
  const strip = hw => {
    const next = T.exp.slice(T.base, T.base + 5).map(x => x.t);
    for (const seq of [words(Q.A[0]), isti()]) {
      if (next.length && close(next[0], seq[0]) && (next.length < 2 || close(next[1], seq[1]))) continue; // expected here (al-Fatiha, an-Naml 30, …)
      hw = drop(hw, seq);
    }
    return hw;
  };
  // words the user already recited just before the position (going back over them is not a mistake)
  const repeat = hw => {
    if (!hw.length) return true;
    const recent = new Set(T.exp.slice(Math.max(0, T.base - 80), T.base).map(x => x.t));
    return hw.filter(w => recent.has(w)).length >= Math.ceil(hw.length * 0.6);
  };
  /* the user starts somewhere else (or goes back): find where the heard words are in the Quran, nearest to the current place */
  const SEQ = 5; // contiguous words needed to decide that the user is somewhere else
  let FW = null, FG = null, FK = null; // every plain word of the Quran in order, with its ayah and its place in the ayah
  const locate = heard => {
    if (heard.length < SEQ + 1) return null;
    if (!FW) {
      FW = []; FG = []; FK = [];
      window.QSEARCH_ARR.forEach((x, g) => x.split(' ').forEach((w, k) => { FW.push(norm(w)); FG.push(g); FK.push(k); }));
    }
    const cur = T.exp.length ? T.words[T.exp[Math.min(T.base, T.exp.length - 1)].w].g : 0;
    const seq = heard.slice(heard.length - SEQ);
    let best = null, bd = 1e9;
    for (let i = 0; i + SEQ <= FW.length; i++) {
      if (FW[i] !== seq[0]) continue;
      let ok = true; for (let x = 1; x < SEQ && ok; x++) ok = FW[i + x] === seq[x];
      if (!ok) continue;
      const e = i + SEQ - 1, d = Math.abs(FG[e] - cur); // the words may run over the end of an ayah
      if (d < bd) { bd = d; best = { g: FG[e], k: FK[e] + 1 }; }
    }
    return best;
  };
  // move the position to plain word k of ayah g
  const relocate = (g, k) => {
    let at = T.exp.findIndex(x => T.words[x.w].g === g);
    if (at < 0) { // outside the words built so far: start a new span from there
      T.words = []; T.exp = []; build([[g, Mushaf.pageEnd(g)]], T.words, T.exp); at = 0;
      T.rebuilt = true;
    }
    const idx = Math.min(at + k, T.exp.length);
    T.exp.forEach((x, i) => { if (i >= idx) x.st = 0; });
    for (let i = at; i < idx; i++) { T.exp[i].st = 1; T.exp[i].pre = true; } // words before the place reached are not counted
    T.base = T.cur = idx; T.tmp = null; T.heard = '';
    while (T.base >= T.exp.length - 20 && extend());
    if (T.rebuilt) { T.rebuilt = false; Mushaf.refresh(); } // the page was drawn with the old word numbers
  };

  /* recogniser events */
  // nothing matches here: maybe the user went to another place. Going back inside what is being recited,
  // a few ayahs ahead, or into a look-alike of the expected ayah never moves the position: it waits.
  const lost = heard => {
    const at = locate(heard); if (!at) return false;
    const cg = T.base < T.exp.length ? T.words[T.exp[T.base].w].g : T.lastG;
    if (Similar.of(cg).includes(at.g)) return true;
    const inSpan = T.exp.findIndex(x => T.words[x.w].g === at.g);
    if (inSpan >= 0 && inSpan + at.k <= T.base + 2) return true; // backwards: wait here
    if (at.g >= cg && at.g <= cg + 10) return true; // a little ahead: no skipping
    relocate(at.g, at.k); paint(); return true;
  };
  // the recogniser gives several guesses: follow the one that agrees best with the text
  const best = texts => {
    let top = null;
    for (const t of texts) {
      const hw = strip(words(t)), r = align(hw);
      if (!top || r.marks.size > top.r.marks.size) top = { t, hw, r };
    }
    return top;
  };
  const heardNow = () => { T.lastHeard = Date.now(); };
  const onPartial = texts => {
    if (!T.on) return;
    const b = best(texts); if (!b) return;
    if (b.hw.length) heardNow();
    if (!b.r.marks.size && !repeat(b.hw) && b.hw.length > SEQ && lost(b.hw)) return;
    T.heard = b.t; T.tmp = b.r; paint();
  };
  const onFinal = texts => {
    if (!T.on) return;
    const b = best(texts); if (!b) return;
    const { hw, r } = b;
    if (hw.length) heardNow();
    if (!r.marks.size) {
      if (repeat(hw)) { T.tmp = null; T.heard = ''; paint(); return; } // went back over recited words: just wait
      if (hw.length > SEQ && lost(hw)) return;
      const cg = T.base < T.exp.length ? T.words[T.exp[T.base].w].g : -1;
      if (hw.length >= 2 && cg >= 0) { T.err[cg] = (T.err[cg] || 0) + 1; Mist.add(cg, T.words[T.exp[T.base].w].i, 'err', b.t); } // said something, but not the expected words
    }
    r.marks.forEach((st, k) => { if (!T.exp[k].st) { T.exp[k].st = st; if (st === 2) { const w = T.words[T.exp[k].w]; Mist.add(w.g, w.i, 'skip', b.t); } } });
    T.base = T.cur = r.cur; T.wrong += r.wrong; T.tmp = null; T.heard = '';
    while (T.base >= T.exp.length - 20 && extend());
    paint();
    if (T.base >= T.exp.length) finish();
  };
  const list = t => { try { const a = JSON.parse(t); return Array.isArray(a) ? a.map(String) : [String(t)]; } catch (e) { return [String(t || '')]; } };
  window.onSr = (type, text) => {
    if (type === 'partial') onPartial([text]);
    else if (type === 'final') onFinal([text]);
    else if (type === 'partials') onPartial(list(text));
    else if (type === 'finals') onFinal(list(text));
    else if (type === 'ready') { T.listening = true; bar(); }
    else if (type === 'engine') { T.engine = text; bar(); }
    else if (type === 'error') {
      T.listening = false;
      if (text === 'paused') { if (T.on) { T.paused = true; T.auto = true; } bar(); return; } // the user left the app: keep the place
      bar();
      const msg = {
        perm: 'لم يُسمح باستخدام الميكروفون',
        unavailable: 'لا توجد خدمة تعرّف على الكلام على هذا الهاتف — ثبّت تطبيق Google أو فعّل الإدخال الصوتي من إعدادات الهاتف',
        engine: 'تعذّر على محرك التعرّف على الكلام العمل — جرّب محركًا آخر من «محرك التسميع» في الإعدادات',
        network: 'التعرّف على الكلام يحتاج اتصالًا بالإنترنت على بعض الهواتف',
      }[text];
      // the phone's speech service does not work: fall back to the keyboard's own voice typing, which every phone has
      if (text === 'engine' || text === 'unavailable' || text === 'network') { if (T.on) startDict(true); }
      else if (msg) { UI.toast(msg); stop(); }
    } else if (type === 'diag') { T.diag.push(text); if (T.diag.length > 8) T.diag.shift(); }
  };
  /* dictation mode: the user speaks through the keyboard's microphone key (Gboard, Samsung, SwiftKey, Indian / Japanese / Korean keyboards …)
   * into a field, and the words that appear are followed exactly like recognised speech. Works wherever voice typing works. */
  const startDict = auto => {
    mute(); T.paused = false; T.dict = true; T.listening = true; bar();
    const el = $('#tsm-dict');
    if (auto) UI.toast('تعذّر محرك التعرّف المباشر — استعملنا الإملاء بلوحة المفاتيح: اضغط الحقل ثم زر الميكروفون في لوحة مفاتيحك');
    if (el) setTimeout(() => el.focus(), 50);
  };
  Act.tsmDict = () => { if (T.dict) { T.dict = false; listen(); bar(); } else startDict(false); };
  Chg.tsmDictIn = el => {
    if (!T.on) return;
    const n = words(el.value).length;
    if (n > 8) { onFinal([el.value]); el.value = ''; } else onPartial([el.value]); // the finished words leave the field, so the newest are always visible
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && T.on && T.auto) { T.auto = false; T.paused = false; T.lastHeard = Date.now(); if (T.dict) { T.listening = true; bar(); } else listen(); bar(); } });
  // browser fallback (desktop Chrome) — Android uses the native recogniser
  let web = null;
  const startWeb = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return false;
    web = new SR(); web.lang = 'ar-SA'; web.continuous = true; web.interimResults = true; web.maxAlternatives = 5;
    web.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i], alts = Array.from(r).map(x => x.transcript); (r.isFinal ? onFinal : onPartial)(alts); } };
    web.onstart = () => window.onSr('ready');
    web.onend = () => { if (T.on && !T.paused) try { web.start(); } catch (e) {} };
    web.onerror = e => { if (e.error === 'not-allowed') window.onSr('error', 'perm'); };
    web.start(); return true;
  };
  const listen = () => {
    T.paused = false;
    if (Native && Native.srStart) { Native.srStart('ar-SA', Store.S.cfg.srEngine || ''); return true; }
    return startWeb();
  };
  const mute = () => { T.listening = false; if (Native && Native.srStop) Native.srStop(); if (web) { try { web.stop(); } catch (e) {} } };

  /* drawing: Mushaf renders the words; we update their classes */
  const CLS = ['h', 'ok', 'sk', 'hint'];
  const cursorWord = () => { const k = T.tmp ? T.tmp.cur : T.base; return k < T.exp.length ? T.exp[k].w : -1; };
  const paint = () => {
    if (!T.on) return;
    const marks = T.tmp ? T.tmp.marks : null, cw = cursorWord();
    for (let wi = 0; wi < T.words.length; wi++) {
      const el = document.getElementById('tw-' + wi); if (!el) continue;
      const st = wordState(wi, marks), want = 'tw ' + CLS[st] + (wi === cw ? ' cur' : '') + (wi === T.lh && !st ? ' lh' : '');
      if (el.className !== want) el.className = want;
    }
    // follow to the page of the next word
    if (cw >= 0) {
      const g = T.words[cw].g;
      if (Mushaf.pageOfAyah(g) !== Mushaf.R.page) Mushaf.goPage(Mushaf.pageOfAyah(g));
      else { const el = document.getElementById('tw-' + cw); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    }
    bar();
  };
  const stats = () => {
    let ok = 0, sk = 0, hint = 0;
    T.exp.forEach(x => { if (x.pre) return; if (x.st === 1) ok++; else if (x.st === 2) sk++; else if (x.st === 3) hint++; });
    return { ok, sk, hint, total: T.exp.filter(x => !x.pre).length };
  };
  const bar = () => {
    const el = $('#tsm-bar'); if (!el || !T.on) return;
    const s = stats(), keep = $('#tsm-dict'), val = keep ? keep.value : '', focus = keep && document.activeElement === keep;
    el.innerHTML = `<span class="${T.listening && !T.paused ? 'pulse' : 'pulse off'}"></span><div class="grow"><b>${T.paused ? 'التسميع متوقف مؤقتًا' : T.listening ? 'أسمعك… اقرأ من حفظك' : 'جارٍ تشغيل الميكروفون…'}</b>
      <small>${num(s.ok)} صحيحة · ${num(s.sk)} فائتة · ${num(s.hint)} بالتلميح · ${num(s.total - s.ok - s.sk - s.hint)} باقية${T.engine ? ' · ' + esc(T.engine) : ''}</small>${T.heard ? `<small class="heard" translate="no">«${esc(T.heard.split(' ').filter(Boolean).slice(-5).join(' '))}»</small>` : ''}</div>
      <button class="ib sm ${T.dict ? 'on' : ''}" data-a="tsmDict" aria-label="الإملاء بلوحة المفاتيح">${ic('edit')}</button><button class="btn sm" data-a="tsmHint">تلميح</button><button class="ib sm" data-a="tsmPause">${ic(T.paused ? 'play' : 'pause')}</button><button class="ib sm" data-a="tsmStop">${ic('x')}</button>${T.dict ? `<input id="tsm-dict" class="dict" type="text" dir="rtl" lang="ar" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="اضغط هنا ثم زر الميكروفون في لوحة المفاتيح واقرأ…" data-i="tsmDictIn">` : ''}`;
    const nd = $('#tsm-dict'); if (nd) { nd.value = val; if (focus) nd.focus(); }
  };
  const html = (g, i, uth) => { // one Uthmani word, called by Mushaf while rendering a page
    if (!T.on) return null;
    const wi = T.index.get(g * 1000 + i); if (wi == null) return null;
    return `<span id="tw-${wi}" class="tw ${CLS[wordState(wi, T.tmp && T.tmp.marks)]}${wi === cursorWord() ? ' cur' : ''}${wi === T.lh ? ' lh' : ''}">${esc(uth)}</span>`;
  };

  /* start / stop */
  const ready = () => (window.QSEARCH_ARR ? Promise.resolve() : Search.load());
  const start = async (ranges, title, cont) => {
    const can = (Native && Native.srStart) || window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!can) { UI.toast('التسميع الآلي يعمل داخل تطبيق أندرويد'); return false; }
    if (Native && Native.srAvailable && !Native.srAvailable()) { window.onSr('error', 'unavailable'); return false; }
    if (Rec.active()) Rec.stop();
    Player.stop();
    await ready(); await Similar.load();
    Object.assign(T, { peek: new Set(), lh: -1, lhg: new Set(), err: {}, lastHeard: Date.now(), dict: false, diag: [], on: true, paused: false, auto: false, listening: false, words: [], exp: [], base: 0, cur: 0, tmp: null, wrong: 0, hints: 0, ranges, title: title || 'التسميع', heard: '', cont: !!cont });
    build(ranges, T.words, T.exp);
    T.exp.forEach(x => { x.st = 0; });
    Mushaf.open({ ranges, title: T.title, tasmee: true });
    listen();
    if (Native && Native.keepScreenOn) Native.keepScreenOn(true);
    UI.vibrate(40);
    if (!Store.S.ui.tsmIntro) { // the first time: how it works, in four lines
      Store.S.ui.tsmIntro = 1; Store.save();
      setTimeout(() => UI.sheet(`<h3>${ic('target')} كيف يعمل التسميع؟</h3><ul class="tips">
        <li>اقرأ من حفظك بصوت واضح، وتظهر كل كلمة تقرؤها صحيحة.</li>
        <li>إن أخطأت ينتظرك حتى تقرأ الكلمة الصحيحة؛ وإعادة ما قرأت لا تُحسب خطأ.</li>
        <li>«تلميح» يُظهر الحرف الأول ثم الكلمة، والضغط على كلمة مخفية يُريكها لحظة.</li>
        <li>يتوقف وحده بعد ٣٠ ثانية من الصمت، ويعطيك تقريرًا بمواضع الضعف.</li></ul>
        <button class="btn pri grow" data-a="sheetClose">فهمت، أبدأ</button>`), 300);
    }
    clearInterval(T.idle);
    T.idle = setInterval(() => {
      if (!T.on) { clearInterval(T.idle); return; }
      if (!T.paused && Date.now() - T.lastHeard > 30000) { UI.toast('توقف التسميع بعد ٣٠ ثانية دون كلام'); Act.tsmStop(); }
    }, 5000);
    return true;
  };
  const stop = () => {
    if (!T.on) return;
    T.on = false; mute(); clearInterval(T.idle);
    if (Native && Native.keepScreenOn) Native.keepScreenOn(false);
    Mushaf.refresh();
  };
  const finish = () => {
    const s = stats(), r = T.ranges, title = T.title, cont = T.cont;
    // weak places: a hint was needed, or the ayah was missed twice or more (taking time to remember is not a mistake)
    const why = {}, add = (g, k) => { (why[g] = why[g] || new Set()).add(k); };
    T.exp.forEach(x => { if (x.st === 3) add(T.words[x.w].g, 'hint'); });
    T.lhg.forEach(g => add(g, 'letter')); (T.peek || new Set()).forEach(g => add(g, 'peek'));
    Object.keys(T.err).forEach(g => { if (T.err[g] >= 2) add(+g, 'err'); });
    // ayahs recited from start to end with no weakness count as solid
    const seen = new Set(T.exp.filter(x => !x.pre).map(x => T.words[x.w].g)), clean = new Set([...seen].filter(g => !why[g] && T.exp.filter(x => T.words[x.w].g === g).every(x => x.st === 1)));
    const weak = Object.keys(why).map(Number).sort((a, b) => a - b), rev = weak.length || clean.size ? Plan.tasmeeReview(weak, clean) : { added: 0, advanced: 0 };
    clean.forEach(g => Mist.clean(g));
    stop();
    const pct = s.total ? Math.round(s.ok / s.total * 100) : 0;
    UI.sheet(`<div class="cele" style="margin:0">${ic('award')}<b>${pct >= 95 ? 'ما شاء الله، تسميع متقن' : pct >= 80 ? 'أحسنت، راجع المواضع الفائتة' : 'يحتاج المقطع مراجعة أكثر'}</b><p>${esc(title)}</p></div>
      <div class="stat4 mt8"><div class="card"><b>${num(pct)}٪</b><small>نسبة الصحيح</small></div><div class="card"><b>${num(s.ok)}</b><small>كلمة صحيحة</small></div><div class="card"><b>${num(s.sk)}</b><small>كلمة فائتة</small></div><div class="card"><b>${num(s.hint)}</b><small>بالتلميح</small></div></div>
      ${weak.length ? `<p class="lbl">مواضع تحتاج مراجعة</p><div class="weak">${weak.slice(0, 12).map(g => `<div><b>${F.ayahRef(g)}</b><small class="mut">${[...why[g]].map(k => ({ hint: 'احتجتَ تلميحًا', letter: 'تلميح الحرف الأول', peek: 'اختلستَ النظر', err: 'أخطأتَ فيها' }[k])).join(' · ')}</small></div>`).join('')}</div>${rev.added ? `<p class="card soft">${ic('clock')} أُضيف ${num(rev.added)} موضعًا إلى مراجعة الغد.</p>` : ''}<button class="btn grow" data-a="tsmMark">${ic('bookmark')} علّمها في «${esc(Store.S.cats.marks[0] || 'مواضع الخطأ')}»</button>` : ''}${rev.advanced ? `<p class="card soft">${ic('check')} تباعد موعد مراجعة ${num(rev.advanced)} مقطعًا أتقنتَه.</p>` : ''}
      <div class="row gap"><button class="btn pri grow" data-a="tsmAgain">${ic('refresh')} أعد التسميع</button><button class="btn grow" data-a="sheetClose">تم</button></div>`);
    Act.tsmMark = () => { const c = Store.S.cats.marks[0] || 'مواضع الخطأ'; weak.forEach(g => { Store.S.marks[g] = c; }); Store.save(); UI.closeSheet(); UI.toast('أُضيفت إلى العلامات'); };
    Act.tsmAgain = () => { UI.closeSheet(); start(r, title, cont); };
    UI.vibrate([60, 60, 160]);
  };
  Act.tsmHint = () => { // first the first letter, then the whole word
    if (T.base >= T.exp.length) return;
    const w = T.exp[T.base].w, g = T.words[w].g;
    if (T.lh !== w) { T.lh = w; T.lhg.add(g); Mist.add(g, T.words[w].i, 'hint'); T.tmp = null; paint(); return; }
    T.lh = -1;
    while (T.base < T.exp.length && T.exp[T.base].w === w) T.exp[T.base++].st = 3;
    T.tmp = null; while (T.base >= T.exp.length - 20 && extend()); paint(); if (T.base >= T.exp.length) finish();
  };
  // a quick look at a hidden word (pressing it): shown for a moment and counted, like Tarteel's "peeking"
  const peek = el => {
    const wi = +String(el.id).slice(3); if (!(wi >= 0) || !T.words[wi]) return;
    const w = T.words[wi]; el.classList.add('pk'); setTimeout(() => el.classList.remove('pk'), 1600);
    T.peek = T.peek || new Set(); T.peek.add(w.g); Mist.add(w.g, w.i, 'peek');
  };
  Act.tsmPause = () => { if (T.paused) { T.lastHeard = Date.now(); if (T.dict) T.paused = false; else listen(); } else { mute(); T.paused = true; } bar(); };
  Act.tsmStop = () => { if (stats().ok + stats().sk + stats().hint) finish(); else stop(); };
  Act.toolTasmee = () => {
    UI.sheet(`<h3>${ic('mic')} التسميع الآلي</h3><p class="mut">اقرأ من حفظك، والتطبيق يستمع: تظهر كل كلمة تقرؤها بعد أن كانت مخفية، وإن أخطأت ينتظرك حتى تقرأ الكلمة الصحيحة (يمكن تغيير ذلك من الإعدادات).</p>
      <p class="lbl">ماذا تسمّع؟</p>${Tools.rangePick('tsm')}<button class="btn pri grow" data-a="tsmGo">${ic('mic')} ابدأ التسميع</button>
      <p class="mut sm">يستعمل خدمة التعرّف على الكلام في هاتفك، وقد تحتاج اتصالًا بالإنترنت. اقرأ بوضوح وبسرعة معتدلة.</p>
      <button class="btn sm grow" data-a="srSetup">${ic('gear')} محرك التسميع وتجربته</button>`);
  };
  Act.tsmGo = () => { const r = Tools.readRange('tsm'); UI.closeSheet(); start(r, 'تسميع — ' + F.ranges(r)); };
  return { start, stop, html, relocate, peek, bar, get diag() { return T.diag; }, dict: () => startDict(false), get on() { return T.on; }, _T: T, _align: align, _norm: norm };
})();
