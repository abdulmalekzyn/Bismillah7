'use strict';
/* ===== Tasmee': follow the reciter's voice and reveal each hidden word once it is recited =====
 * Speech is recognised by the phone's speech service (Android SpeechRecognizer, Arabic). The recognised
 * plain-spelling words are matched against the plain spelling of the ayahs (data/search.js), and every
 * plain word is tied to the Uthmani word it belongs to (QSPLIT), so the displayed word is revealed. */
const Tasmee = (() => {
  const T = { engine: '', diag: [], dict: false, lh: -1, lhg: new Set(), slow: new Set(), err: {}, lastTs: 0, simG: -1, conf: '', on: false, listening: false, paused: false, words: [], exp: [], base: 0, cur: 0, tmp: null, wrong: 0, hints: 0, ranges: null, title: '', heard: '' };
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
  const close = (h, e) => {
    if (!h || !e) return false;
    if (h === e) return true;
    const d = lev(h, e), n = Math.max(h.length, e.length);
    return n <= 3 ? d === 0 || (n === 3 && d === 1 && h[0] === e[0]) : d / n <= 0.34;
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
        for (let c = 0; c < n; c++) { exp.push({ w: wi, t: norm(P[j + c]) }); words[wi].n++; }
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
  /* align the words heard in the current utterance, starting from the committed position */
  const align = heard => {
    const marks = new Map(); let cur = T.base, wrong = 0;
    // how many of the next heard words continue in order from expected position k
    const follow = (h, k) => { let n = 0; for (let x = h + 1; x < heard.length && x <= h + 3 && k < T.exp.length; x++, k++) { if (close(heard[x], T.exp[k].t)) n++; else break; } return n; };
    for (let h = 0; h < heard.length; h++) {
      const w = heard[h]; let hit = -1, span = 1, score = -1;
      // a word can occur several times close together (لم … ولم … ولم): of the candidates,
      // prefer the one the following heard words agree with, then the nearest
      for (let j = 0; j <= 0 && cur + j < T.exp.length; j++) { // no skipping: a wrong or repeated word waits until the right one comes (or a hint is taken)
        let sp = 0;
        if (close(w, T.exp[cur + j].t)) sp = 1;
        // the recogniser may join two expected words (يا ايها → ياايها)
        else if (cur + j + 1 < T.exp.length && close(w, T.exp[cur + j].t + T.exp[cur + j + 1].t)) sp = 2;
        if (!sp) continue;
        const sc = follow(h, cur + j + sp) * 2 - j * 0.1;
        if (sc > score) { score = sc; hit = j; span = sp; }
      }
      if (hit < 0) { wrong++; continue; }
      for (let j = 0; j < hit; j++) marks.set(cur + j, 2);
      for (let s = 0; s < span; s++) marks.set(cur + hit + s, 1);
      cur += hit + span;
    }
    return { marks, cur, wrong };
  };
  const words = text => norm(text).split(' ').filter(Boolean);
  /* the user starts somewhere else (or goes back): find where the heard words are in the Quran, nearest to the current place */
  let NP = null;
  const locate = heard => {
    if (heard.length < 4) return null;
    NP = NP || window.QSEARCH_ARR.map(x => x.split(' ').map(norm));
    const cur = T.exp.length ? T.words[T.exp[Math.min(T.base, T.exp.length - 1)].w].g : 0;
    for (const start of [heard.length - 4, 0]) {
      if (start < 0) continue;
      const seq = heard.slice(start, start + 4); if (seq.join(' ') === words(Q.A[0]).join(' ')) return null; // the basmala is not a place
      let best = null, bd = 1e9;
      for (let g = 0; g < NP.length; g++) {
        const w = NP[g];
        for (let k = 0; k + 4 <= w.length; k++) {
          if (w[k] === seq[0] && w[k + 1] === seq[1] && w[k + 2] === seq[2] && w[k + 3] === seq[3]) { const d = Math.abs(g - cur); if (d < bd) { bd = d; best = { g, k: k + 4 }; } break; }
        }
      }
      if (best) return best; // continue after the matched words
    }
    return null;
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
  // a word-by-word check of the heard words against the look-alikes of the ayah being recited
  const confusion = (hw, cg) => { const t = Similar.of(cg).find(o => (window.QSEARCH_ARR[o] || '').includes(hw.slice(0, 3).join(' '))); if (t != null) { T.conf = F.ayahRef(t); bar(); } };
  const lost = heard => { // nothing matches here: maybe the user began another place
    if (heard.length < 5) return false;
    const at = locate(heard); if (!at) return false;
    const cg = T.exp.length && T.base < T.exp.length ? T.words[T.exp[Math.min(T.base, T.exp.length - 1)].w].g : -1;
    if (cg >= 0 && Similar.of(cg).includes(at.g)) { T.err[cg] = (T.err[cg] || 0) + 1; T.conf = F.ayahRef(at.g); bar(); return true; } // read the look-alike ayah instead of this one
    relocate(at.g, at.k); paint(); return true;
  };
  const onPartial = text => {
    if (!T.on) return;
    const hw = words(text), r = align(hw);
    if (!r.marks.size && lost(hw)) return;
    T.heard = text; T.tmp = r; paint();
  };
  const onFinal = text => {
    if (!T.on) return;
    const hw = words(text), r = align(hw);
    if (!r.marks.size && lost(hw)) return;
    const now = Date.now(), cg = T.exp.length && T.base < T.exp.length ? T.words[T.exp[T.base].w].g : -1;
    if (!r.marks.size) { if (hw.length >= 2 && cg >= 0) { T.err[cg] = (T.err[cg] || 0) + 1; confusion(hw, cg); } } // said something, but not the expected words
    else if (T.lastTs && now - T.lastTs > 8000 && cg >= 0) T.slow.add(cg); // a long pause before the words came
    if (r.marks.size) T.lastTs = now;
    r.marks.forEach((st, k) => { if (!T.exp[k].st) T.exp[k].st = st; });
    T.base = T.cur = r.cur; T.wrong += r.wrong; T.tmp = null; T.heard = '';
    while (T.base >= T.exp.length - 20 && extend());
    paint();
    if (T.base >= T.exp.length) finish();
  };
  window.onSr = (type, text) => {
    if (type === 'partial') onPartial(text);
    else if (type === 'final') onFinal(text);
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
    if (n > 8) { onFinal(el.value); el.value = ''; } else onPartial(el.value); // the finished words leave the field, so the newest are always visible
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && T.on && T.auto) { T.auto = false; T.paused = false; T.lastTs = Date.now(); if (T.dict) { T.listening = true; bar(); } else listen(); bar(); } });
  // browser fallback (desktop Chrome) — Android uses the native recogniser
  let web = null;
  const startWeb = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return false;
    web = new SR(); web.lang = 'ar-SA'; web.continuous = true; web.interimResults = true;
    web.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; (r.isFinal ? onFinal : onPartial)(r[0].transcript); } };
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
    const cgi = T.base < T.exp.length ? T.words[T.exp[T.base].w].g : -1;
    if (cgi !== T.simG) { T.simG = cgi; T.conf = ''; }
    const nsim = cgi >= 0 ? Similar.count(cgi) : 0;
    const s = stats(), keep = $('#tsm-dict'), val = keep ? keep.value : '', focus = keep && document.activeElement === keep;
    el.innerHTML = `<span class="${T.listening && !T.paused ? 'pulse' : 'pulse off'}"></span><div class="grow"><b>${T.paused ? 'التسميع متوقف مؤقتًا' : T.listening ? 'أسمعك… اقرأ من حفظك' : 'جارٍ تشغيل الميكروفون…'}</b>
      <small>${num(s.ok)} صحيحة · ${num(s.sk)} فائتة · ${num(s.hint)} بالتلميح · ${num(s.total - s.ok - s.sk - s.hint)} باقية${T.engine ? ' · ' + esc(T.engine) : ''}</small>${T.conf ? `<small class="conf">⚠ هذه الآية تتشابه مع {} — انتبه</small>`.replace('{}', esc(T.conf)) : nsim ? `<small class="sim">⚠ لها ${num(nsim)} متشابه — انتبه للفرق</small>` : ''}${T.heard ? `<small class="heard" translate="no">«${esc(T.heard.split(' ').filter(Boolean).slice(-5).join(' '))}»</small>` : ''}</div>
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
    Object.assign(T, { lh: -1, lhg: new Set(), slow: new Set(), err: {}, lastTs: Date.now(), simG: -1, conf: '', dict: false, diag: [], on: true, paused: false, auto: false, listening: false, words: [], exp: [], base: 0, cur: 0, tmp: null, wrong: 0, hints: 0, ranges, title: title || 'التسميع', heard: '', cont: !!cont });
    build(ranges, T.words, T.exp);
    T.exp.forEach(x => { x.st = 0; });
    Mushaf.open({ ranges, title: T.title, tasmee: true });
    listen();
    if (Native && Native.keepScreenOn) Native.keepScreenOn(true);
    return true;
  };
  const stop = () => {
    if (!T.on) return;
    T.on = false; mute();
    if (Native && Native.keepScreenOn) Native.keepScreenOn(false);
    Mushaf.refresh();
  };
  const finish = () => {
    const s = stats(), r = T.ranges, title = T.title, cont = T.cont;
    // weak places: a hint was needed, a pause was long, or the ayah was missed twice or more
    const why = {}, add = (g, k) => { (why[g] = why[g] || new Set()).add(k); };
    T.exp.forEach(x => { if (x.st === 3) add(T.words[x.w].g, 'hint'); });
    T.lhg.forEach(g => add(g, 'letter')); T.slow.forEach(g => add(g, 'slow'));
    Object.keys(T.err).forEach(g => { if (T.err[g] >= 2) add(+g, 'err'); });
    // ayahs recited from start to end with no weakness count as solid
    const seen = new Set(T.exp.filter(x => !x.pre).map(x => T.words[x.w].g)), clean = new Set([...seen].filter(g => !why[g] && T.exp.filter(x => T.words[x.w].g === g).every(x => x.st === 1)));
    const weak = Object.keys(why).map(Number).sort((a, b) => a - b), rev = weak.length || clean.size ? Plan.tasmeeReview(weak, clean) : { added: 0, advanced: 0 };
    stop();
    const pct = s.total ? Math.round(s.ok / s.total * 100) : 0;
    UI.sheet(`<div class="cele" style="margin:0">${ic('award')}<b>${pct >= 95 ? 'ما شاء الله، تسميع متقن' : pct >= 80 ? 'أحسنت، راجع المواضع الفائتة' : 'يحتاج المقطع مراجعة أكثر'}</b><p>${esc(title)}</p></div>
      <div class="stat4 mt8"><div class="card"><b>${num(pct)}٪</b><small>نسبة الصحيح</small></div><div class="card"><b>${num(s.ok)}</b><small>كلمة صحيحة</small></div><div class="card"><b>${num(s.sk)}</b><small>كلمة فائتة</small></div><div class="card"><b>${num(s.hint)}</b><small>بالتلميح</small></div></div>
      ${weak.length ? `<p class="lbl">مواضع تحتاج مراجعة</p><div class="weak">${weak.slice(0, 12).map(g => `<div><b>${F.ayahRef(g)}</b><small class="mut">${[...why[g]].map(k => ({ hint: 'احتجتَ تلميحًا', letter: 'تلميح الحرف الأول', slow: 'توقفتَ طويلًا', err: 'أخطأتَ فيها' }[k])).join(' · ')}</small></div>`).join('')}</div>${rev.added ? `<p class="card soft">${ic('clock')} أُضيف ${num(rev.added)} موضعًا إلى مراجعة الغد.</p>` : ''}<button class="btn grow" data-a="tsmMark">${ic('bookmark')} علّمها في «${esc(Store.S.cats.marks[0] || 'مواضع الخطأ')}»</button>` : ''}${rev.advanced ? `<p class="card soft">${ic('check')} تباعد موعد مراجعة ${num(rev.advanced)} مقطعًا أتقنتَه.</p>` : ''}
      <div class="row gap"><button class="btn pri grow" data-a="tsmAgain">${ic('refresh')} أعد التسميع</button><button class="btn grow" data-a="sheetClose">تم</button></div>`);
    Act.tsmMark = () => { const c = Store.S.cats.marks[0] || 'مواضع الخطأ'; weak.forEach(g => { Store.S.marks[g] = c; }); Store.save(); UI.closeSheet(); UI.toast('أُضيفت إلى العلامات'); };
    Act.tsmAgain = () => { UI.closeSheet(); start(r, title, cont); };
    UI.vibrate([60, 60, 160]);
  };
  Act.tsmHint = () => { // first the first letter, then the whole word
    if (T.base >= T.exp.length) return;
    const w = T.exp[T.base].w, g = T.words[w].g;
    if (T.lh !== w) { T.lh = w; T.lhg.add(g); T.tmp = null; paint(); return; }
    T.lh = -1;
    while (T.base < T.exp.length && T.exp[T.base].w === w) T.exp[T.base++].st = 3;
    T.tmp = null; while (T.base >= T.exp.length - 20 && extend()); paint(); if (T.base >= T.exp.length) finish();
  };
  Act.tsmPause = () => { if (T.paused) { if (T.dict) T.paused = false; else listen(); } else { mute(); T.paused = true; } bar(); };
  Act.tsmStop = () => { if (stats().ok + stats().sk + stats().hint) finish(); else stop(); };
  Act.toolTasmee = () => {
    UI.sheet(`<h3>${ic('mic')} التسميع الآلي</h3><p class="mut">اقرأ من حفظك، والتطبيق يستمع: تظهر كل كلمة تقرؤها بعد أن كانت مخفية، وتظهر الكلمات التي تتجاوزها باللون الأحمر.</p>
      <p class="lbl">ماذا تسمّع؟</p>${Tools.rangePick('tsm')}<button class="btn pri grow" data-a="tsmGo">${ic('mic')} ابدأ التسميع</button>
      <p class="mut sm">يستعمل خدمة التعرّف على الكلام في هاتفك، وقد تحتاج اتصالًا بالإنترنت. اقرأ بوضوح وبسرعة معتدلة.</p>
      <button class="btn sm grow" data-a="srSetup">${ic('gear')} محرك التسميع وتجربته</button>`);
  };
  Act.tsmGo = () => { const r = Tools.readRange('tsm'); UI.closeSheet(); start(r, 'تسميع — ' + F.ranges(r)); };
  return { start, stop, html, relocate, bar, get diag() { return T.diag; }, dict: () => startDict(false), get on() { return T.on; }, _T: T, _align: align, _norm: norm };
})();
