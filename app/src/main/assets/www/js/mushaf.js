'use strict';
/* ===== Mushaf reader with memorisation helpers ===== */
const Mushaf = (() => {
  const R = { page: 1, hide: 0, ctx: null, kh: false, rv: new Set(), full: false, fallback: false, sel: null }; // hide: 0 off, 1 all, 2 keep first word; full: bars hidden; sel: the selected ayah
  const AD = '٠١٢٣٤٥٦٧٨٩';
  const adig = n => String(n).replace(/\d/g, d => AD[d]);
  const inCtx = g => !!R.ctx && R.ctx.ranges.some(([a, b]) => g >= a && g <= b);
  const ed = () => Editions.get(Store.S.ui.edition);
  // the ayah positions of the printed edition are loaded with it, not at start-up
  let posLoading = null;
  const loadPos = () => posLoading || (posLoading = new Promise(res => { const s = document.createElement('script'); s.src = 'data/pos-kfgqpc.js'; s.onload = s.onerror = () => res(); document.head.appendChild(s); }));
  // the interactive text is used for hiding, tasmee', and while a page image is unavailable
  const isText = () => Editions.isText(ed().id) || !!R.hide || Tasmee.on || R.fallback;
  const lined = () => Editions.layout(ed().id) === 'madinah' && Lines.ok(); // text set in the lines of the Madinah mushaf
  const pageOfAyah = g => Editions.pageOf(ed().id, g);
  const rangeOf = p => Editions.range(ed().id, p);

  /* ---- the text of one page ---- */
  const ayCls = (g, S, noted) => {
    const hl = inCtx(g), mk = S.marks[g], hd = R.hide && (!R.ctx || hl) && !R.rv.has(g);
    return ['ay', S.mem[g] ? 'mem' : '', hl ? 'hl' : '', mk ? (mk === S.cats.marks[0] ? 'mk-e' : 'mk-m') : '', noted.has(g) ? 'nt' : '', Player.cur() === g ? 'playing' : '', R.sel === g ? 'sel' : '', hd ? 'hd' : '', hd && R.hide === 2 ? 'h2' : ''].filter(Boolean).join(' ');
  };
  const wordsOf = g => Q.A[g].split(' ').filter(Boolean);
  // a part of an ayah (words i0..i1 of ayah g)
  const part = (g, i0, i1, last, S, noted) => {
    const ws = wordsOf(g).slice(i0, i1), tsm = Tasmee.on && Tasmee.html(g, 0, '') != null;
    let body;
    if (tsm) body = ws.map((w, k) => Tasmee.html(g, i0 + k, w)).join(' ');
    else body = (i0 === 0 ? `<span class="fw">${esc(ws[0])}</span><span class="rs">${ws.length > 1 ? ' ' + esc(ws.slice(1).join(' ')) : ''}</span>` : `<span class="rs">${esc(ws.join(' '))}</span>`);
    return `<span class="${ayCls(g, S, noted)}" data-g="${g}">${body}${last ? ` <span class="aend">${adig(Q.ref(g).a)}</span>` : ''}</span>`;
  };
  const lineHtml = (ln, S, noted) => {
    let h = '', w = ln.a;
    while (w < ln.b) {
      const g = Lines.g(w), i0 = Lines.i(w), end = Lines.ayahStart(g) + Lines.count(g), e = Math.min(ln.b, end);
      h += part(g, i0, i0 + (e - w), e === end, S, noted) + ' '; w = e;
    }
    return h;
  };
  // lines of the Madinah mushaf: the surah heading and the basmala stand on their own lines like in the printing
  const pageLines = p => {
    const S = Store.S, noted = new Set(S.notes.filter(n => n.g != null).map(n => n.g));
    return Lines.lines(p).map(ln => {
      const g = Lines.g(ln.a); let h = '';
      if (Lines.i(ln.a) === 0 && Q.ref(g).a === 1) {
        h += `<div class="sh"><span>سورة ${Q.SU[Q.ref(g).s].name}</span></div>`;
        if (Q.ref(g).s !== 0 && Q.ref(g).s !== 8) h += `<div class="ln bs">${esc(Q.A[0])}</div>`;
      }
      return h + `<div class="ln">${lineHtml(ln, S, noted)}</div>`;
    }).join('');
  };
  // flowing text (older page numbering, or when the layout data is missing)
  const pageFlow = p => {
    const [a, b] = Q.pageRange(p), S = Store.S, noted = new Set(S.notes.filter(n => n.g != null).map(n => n.g));
    let h = '';
    for (let g = a; g <= b; g++) {
      const r = Q.ref(g);
      if (r.a === 1) {
        h += `<div class="sura-h"><span>سورة ${Q.SU[r.s].name}</span></div>`;
        if (r.s !== 0 && r.s !== 8) h += `<div class="basm">${esc(Q.A[0])}</div>`;
      }
      h += part(g, 0, wordsOf(g).length, true, S, noted) + ' ';
    }
    return h;
  };
  // set the font so that the widest line fills the width and all lines fit the height
  const fit = () => {
    const pg = $('#mpage'), w = $('#mwrap'); if (!pg || !w || !pg.classList.contains('lines')) return;
    const W = w.clientWidth - 20, H = w.clientHeight - 16 - 26; // fixed margins: the page must not change size when the tafsir panel adds room below it
    if (W <= 0 || H <= 0) return;
    pg.classList.add('measure'); pg.style.fontSize = '40px';
    const rows = [...pg.children], widths = rows.map(r => (r.classList.contains('ln') ? r.getBoundingClientRect().width : 0));
    pg.classList.remove('measure');
    const max = Math.max(...widths, 1), nrows = Math.max(rows.length, 15);
    // upright: the whole page fits the screen; sideways (or a very wide tablet) the lines fill the width and the page scrolls
    const byWidth = 40 * W / max * .99, fs = Math.max(12, Math.min(byWidth, W > H * 1.15 ? 44 : H / (nrows * 1.95), 46));
    pg.style.fontSize = fs.toFixed(2) + 'px';
    // every line runs from edge to edge: a short line (pages 1-2, the end of a surah, the basmala) is set in a larger
    // type (up to 1.3x) and the rest is spread between its words, so there are no gaps at the sides
    rows.forEach((r, i) => {
      if (!widths[i]) return;
      const sc = Math.min(1.3, Math.max(1, W / (widths[i] * fs / 40) * .985));
      if (sc > 1.02) { r.style.fontSize = sc.toFixed(3) + 'em'; r.style.lineHeight = (1.95 / sc).toFixed(3); }
    });
  };
  const refit = () => requestAnimationFrame(fit);
  window.addEventListener('resize', () => { if ($('#mpage') && !(document.activeElement && document.activeElement.id === 'tsm-dict')) refit(); }); // the keyboard of the dictation field must not shrink the page

  const head = () => {
    const [a] = rangeOf(R.page), r = Q.ref(a), t = R.ctx && R.ctx.ti != null ? Plan.day().tasks[R.ctx.ti] : null;
    // one check button for what is being read: today's wird, or the khatma
    let chk = '';
    if (t) chk = `<button class="ib chk ${t.done ? 'on' : ''}" data-a="mCheck" aria-label="${esc(R.ctx.title)}">${ic('check')}</button>`;
    else if (R.kh && Store.S.khatma) chk = `<button class="ib chk ${R.page < Store.S.khatma.page ? '' : 'go'}" data-a="mCheck" aria-label="ختمة التلاوة">${ic('check')}</button>`;
    return `<button class="ib" data-a="mJump" aria-label="فهرس">${ic('list')}</button><button class="ib" data-a="toolSearch" aria-label="بحث">${ic('search')}</button>${chk}
      <button class="mtitle" data-a="mJump"><b>${Q.SU[r.s].name}</b><small>الجزء ${num(Q.juzOf[a])} · صفحة ${num(R.page)}${R.ctx ? ' · ' + esc(R.ctx.title) : ''}</small></button>
      <button class="ib ${Tafsir.on ? 'on' : ''}" data-a="mTafsir" aria-label="التفسير">${ic('text')}</button><button class="ib" data-a="mView" aria-label="العرض">${ic('image')}</button>`;
  };
  const tools = () => {
    const hideLbl = ['إخفاء', 'مخفي', 'أول كلمة'][R.hide];
    return `<button class="mt" data-a="mPrev">${ic('prev')}<span>السابقة</span></button>
      <button class="mt ${R.hide ? 'on' : ''}" data-a="mHide">${ic(R.hide ? 'eyeoff' : 'eye')}<span>${hideLbl}</span></button>
      <button class="mt ${Tasmee.on ? 'on' : ''}" data-a="mTasmee">${ic('target')}<span>تسميع</span></button>
      <button class="mt ${Rec.active() ? 'rec' : ''}" data-a="mRec">${ic(Rec.active() ? 'stop' : 'mic')}<span>${Rec.active() ? 'إيقاف' : 'سجّل'}</span></button>
      <button class="mt ${Player.on ? 'on' : ''}" data-a="mPlay">${ic(Player.on ? 'stop' : 'headphones')}<span>${Player.on ? 'إيقاف' : 'استمع'}</span></button>
      <button class="mt" data-a="mCount">${ic('repeat')}<span>عدّاد</span></button>
      <button class="mt" data-a="mNext">${ic('next')}<span>التالية</span></button>`;
  };
  const tsmBar = () => (Tasmee.on ? '<div class="ctx tsm" id="tsm-bar"></div>' : '');
  let zoomer = null;
  const loadImage = async () => {
    const p = R.page, e = ed(), img = $('#pimg'); if (!img) return;
    let u;
    try { u = await Editions.url(e.id, p); } catch (err) { u = null; }
    if (R.page !== p || !$('#pimg')) return;
    const fail = () => { if (R.page === p && !isText()) { R.fallback = true; update(); } };
    if (!u) return fail();
    img.onerror = fail;
    img.onload = () => { const m = $('#pmsg'); if (m) m.hidden = true; [p + 1, p - 1].forEach(n => { if (n >= 1 && n <= 604) Editions.url(e.id, n).catch(() => {}); }); };
    img.src = u;
  };
  const remember = () => { // last places, one per surah, for the ☰ menu
    const S = Store.S.ui, s = Q.surahOf[rangeOf(R.page)[0]];
    const list = (S.recent || []).filter(x => x.s !== s);
    list.unshift({ p: R.page, s }); S.recent = list.slice(0, 4);
  };
  const render = root => {
    root.className = 'mushaf' + (R.full ? ' full' : '') + (Tafsir.on ? ' tfon' : '');
    if (Tafsir.on) R.sel = Tafsir.V.g;
    const text = isText(), ln = text && lined();
    const body = text
      ? `${R.fallback && !R.hide && !Tasmee.on ? `<div class="fbnote"><small class="grow">تُعرض هذه الصفحة نصًّا حتى تتوفر صورتها${(DL.get('pg:' + ed().id) || {}).on ? ' — جارٍ تنزيل الطبعة' : ' — نزّل الطبعة أو اتصل بالإنترنت'}</small><button class="ib sm" data-a="mRetry">${ic('refresh')}</button></div>` : ''}<div class="page${ln ? ' lines' : ''}" id="mpage" translate="no">${ln ? pageLines(R.page) : pageFlow(R.page)}</div><div class="pnum">${num(R.page)}</div>`
      : `<div class="pimg-box" id="pbox"><img id="pimg" class="pimg" alt="صفحة ${R.page}"></div><div class="empty" id="pmsg"><p>جارٍ تحميل الصفحة…</p></div>`;
    root.innerHTML = `<header class="mbar" id="mbar">${head()}</header>${tsmBar()}
      <div class="page-wrap ${text ? '' : 'img'}${Tafsir.on ? ' tfpad' : ''}" id="mwrap" data-a="mTap">${body}</div>
      <div class="mtools" id="mtools">${tools()}</div><div class="tfp" id="tfp">${Tafsir.on ? Tafsir.panelHtml() : ''}</div>`;
    Store.S.ui.page = R.page; remember(); Store.save();
    gestures($('#mwrap'));
    if (!text) { if (ed().pos && !window.QPOS) loadPos(); zoomer = Zoom.attach($('#mwrap'), $('#pbox')); loadImage(); } else { zoomer = null; if (ln) refit(); }
    if (Tasmee.on) Tasmee.bar();
    if (Tafsir.on) Tafsir.fill();
  };
  const update = () => { if (UI.tab === 'mushaf' && !UI.depth) { const y = $('#mwrap') ? $('#mwrap').scrollTop : 0; UI.render(); if ($('#mwrap')) $('#mwrap').scrollTop = y; } };
  const goPage = p => { R.page = Math.max(1, Math.min(Q.NP, p)); R.fallback = false; if (!Tafsir.on) R.sel = null; if (UI.tab === 'mushaf' && !UI.depth) UI.render(); };
  // the bars are only hidden (their space stays), so the page never moves when they come and go
  const setFull = on => { R.full = on; const v = $('#view'); if (v) v.classList.toggle('full', on); };
  // select an ayah in the text (all its lines); null clears it
  const select = g => { R.sel = g == null ? null : g; $$('.ay.sel').forEach(x => x.classList.remove('sel')); if (g != null) $$(`.ay[data-g="${g}"]`).forEach(x => x.classList.add('sel')); };
  // scroll so that ayah g is above the tafsir panel
  const reveal = g => {
    const els = $$(`.ay[data-g="${g}"]`), w = $('#mwrap'); if (!els.length || !w) return;
    const r = els[0].getBoundingClientRect(), wr = w.getBoundingClientRect(), vis = wr.height * (Tafsir.on ? .6 : 1);
    if (r.top < wr.top + 8 || r.bottom > wr.top + vis) w.scrollTop += r.top - wr.top - vis / 2 + r.height / 2;
  };

  /* gestures: swipe turns pages, tap shows/hides the bars, long press selects the ayah under the finger */
  let lastLong = 0; // time of the last long press: the click that follows it is not a tap
  const fireLong = (x, y, t) => { lastLong = Date.now(); longPress(x, y, t); };
  const gestures = el => {
    let x0 = null, y0 = 0, multi = false, lp = null;
    const cancel = () => { clearTimeout(lp); lp = null; };
    el.addEventListener('touchstart', e => {
      multi = e.touches.length > 1; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
      cancel(); if (multi) return;
      const t = e.touches[0], x = t.clientX, y = t.clientY, target = t.target;
      lp = setTimeout(() => { lp = null; UI.vibrate(25); fireLong(x, y, target); }, 480);
    }, { passive: true });
    el.addEventListener('touchmove', e => { if (Math.hypot(e.touches[0].clientX - x0, e.touches[0].clientY - y0) > 10) cancel(); }, { passive: true });
    el.addEventListener('touchend', e => {
      cancel();
      if (x0 == null || multi || e.touches.length) { if (!e.touches.length) x0 = null; return; }
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (zoomer && zoomer.scale > 1.05) return; // panning a zoomed page
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) goPage(R.page + (dx > 0 ? 1 : -1)); // like turning a real mushaf
    }, { passive: true });
    el.addEventListener('contextmenu', e => { e.preventDefault(); if (Date.now() - lastLong > 700) fireLong(e.clientX, e.clientY, e.target); }); // mouse / stylus
  };
  const ayahAtPoint = (x, y, target) => {
    let ay = target && target.closest && target.closest('.ay');
    if (ay) return +ay.dataset.g;
    let best = null, bd = 1e9; // pressed between words: take the closest ayah
    for (const el of $$('#mpage .ay')) for (const r of el.getClientRects()) {
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (d < bd) { bd = d; best = el; }
    }
    return bd < 40 ? +best.dataset.g : -1;
  };
  const longPress = (x, y, target) => {
    if (isText()) { const g = ayahAtPoint(x, y, target); if (g >= 0) aySheet(g); return; }
    const img = $('#pimg'); if (!img || !img.naturalWidth) return;
    if (ed().pos && window.QPOS) {
      const r = img.getBoundingClientRect(), px = (x - r.left) / r.width * QPOS.w, py = (y - r.top) / r.height * QPOS.h;
      const g = Editions.ayahAt(R.page, px, py); if (g >= 0) return aySheet(g, true);
    }
    pageAyahs();
  };
  const pageAyahs = () => {
    const [a, b] = rangeOf(R.page); let h = '';
    for (let g = a; g <= b; g++) h += `<button data-a="ayOpen" data-g="${g}"><span class="sn">${num(Q.ref(g).a)}</span><b class="qline one" translate="no">${esc(Q.A[g])}</b></button>`;
    UI.sheet(`<h3>آيات الصفحة ${num(R.page)}</h3><div class="slist">${h}</div>`);
  };
  let tapT = 0, lastTap = 0;
  Act.mTap = (el, e) => {
    if (Date.now() - lastLong < 700) return;
    const ay = e.target.closest('.ay');
    if (R.hide && ay && (!R.ctx || inCtx(+ay.dataset.g))) { // reveal a hidden ayah while reciting from memory
      const g = +ay.dataset.g; if (R.rv.has(g)) R.rv.delete(g); else R.rv.add(g); ay.classList.toggle('hd'); return;
    }
    if (Tasmee.on) { const w = e.target.closest('.tw.h'); if (w) Tasmee.peek(w); return; } // a look at a hidden word
    if (Tafsir.on) { // the panel follows the ayah that is tapped
      if (ay && +ay.dataset.g !== Tafsir.V.g) { Tafsir.V.g = +ay.dataset.g; Tafsir.sync(); }
      return;
    }
    if (R.sel != null) select(null);
    if (!Store.S.ui.lpHint) { Store.S.ui.lpHint = 1; Store.save(); setTimeout(() => UI.toast('اضغط مطوّلًا على الآية لخياراتها: التفسير والملاحظة والاستماع'), 500); }
    if (isText()) { setFull(!R.full); return; }
    // images: wait to tell a single tap from the double tap that zooms
    const n = Date.now(), dbl = n - lastTap < 320; lastTap = n; clearTimeout(tapT);
    if (dbl) return;
    tapT = setTimeout(() => setFull(!R.full), 330);
  };
  const open = o => {
    o = o || {};
    R.ctx = o.ranges && !o.tasmee ? { ranges: o.ranges, title: o.title || 'مقطع', ti: o.ti } : null; // tasmee' must not leave its range behind as the "current wird"
    R.kh = !!o.khatma; R.fallback = false; R.sel = null;
    R.hide = o.hide ? 1 : 0; R.rv = new Set();
    if (o.ranges) R.page = pageOfAyah(o.ranges[0][0]);
    else if (o.page) R.page = o.page;
    if (R.full) setFull(false);
    R.inited = true; // an explicit place wins over the last place remembered at start-up
    UI.go('mushaf');
  };
  const scope = () => (R.ctx ? R.ctx.ranges : [rangeOf(R.page)]);

  Act.mPrev = () => goPage(R.page - 1);
  Act.mNext = () => goPage(R.page + 1);
  Act.mRetry = () => { R.fallback = false; update(); };
  Act.mHide = () => { R.hide = (R.hide + 1) % 3; R.rv = new Set(); update(); };
  Act.mTasmee = () => {
    if (Tasmee.on) { Act.tsmStop(); return; }
    // always from what is on the screen: the selected ayah, or the start of the wird if it is on this page, or the top of the page
    const [p0, p1] = rangeOf(R.page), c = R.ctx, w = c && c.ranges[0][0] >= p0 && c.ranges[0][0] <= p1 ? c.ranges[0][0] : null;
    const pr = R.sel == null && w == null ? Tasmee.start([[p0, p1]], 'تسميع — ' + F.ayahRef(p0), true, { locate: true }) : tasmeeFrom(R.sel != null ? R.sel : w);
    if (c) pr.then(() => { R.ctx = c; update(); }); // the wird stays the current one (its ✓ button)
  };
  const tasmeeFrom = g => Tasmee.start([[g, rangeOf(pageOfAyah(g))[1]]], 'تسميع من ' + F.ayahRef(g), true);
  Act.ayTasmee = el => { UI.closeSheet(); tasmeeFrom(+el.dataset.g); };
  Act.mRec = () => Rec.toggle({ label: R.ctx ? `${R.ctx.title} — ${F.ranges(R.ctx.ranges)}` : `صفحة ${num(R.page)} — ${F.range(rangeOf(R.page))}`, g: scope()[0][0] });
  Act.mPlay = () => { if (Player.on) Player.stop(); else Downloads.reciterSheet(scope()); };
  Act.mCount = () => Tools.counter({ ranges: scope() });
  // the check button of the top bar: mark today's wird (or the khatma position) as done, with a short note
  Act.mCheck = () => {
    if (R.ctx && R.ctx.ti != null) {
      const t = Plan.day().tasks[R.ctx.ti];
      if (t && t.done) { Plan.undo(t); update(); UI.note('أُلغي إنجاز الورد'); return; } // a second tap takes it back
      const el = document.createElement('i'); el.dataset.i = R.ctx.ti; Act.taskDone(el);
      if (Plan.day().tasks[R.ctx.ti].done) UI.note('تم تسجيل الورد ✓');
      return;
    }
    const k = Store.S.khatma; if (!k) return;
    if (R.page >= k.page) { Khatma.advance(R.page); UI.note('سُجّلت الختمة عند صفحة ' + num(R.page) + ' ✓'); if (Store.S.khatma) goPage(R.page + 1); else { R.kh = false; update(); } }
    else { UI.note('موضع ختمتك صفحة ' + num(k.page)); goPage(k.page); }
  };
  Act.mTafsir = () => { if (Tafsir.on) Tafsir.close(); else Tafsir.open(R.sel != null ? R.sel : rangeOf(R.page)[0]); };

  /* view: edition + font size */
  Act.mView = async () => {
    const cur = ed().id, counts = {};
    for (const e of Editions.LIST) if (e.ext) counts[e.id] = await Editions.count(e.id);
    const state = e => { if (!e.ext) return ''; const j = DL.get('pg:' + e.id); if (j && j.on) return ` · جارٍ التنزيل ${num(Math.round(j.done / j.total * 100))}٪`; return counts[e.id] >= 604 ? ' · منزَّلة على جهازك' : ''; };
    UI.sheet(`<h3>طبعة المصحف</h3><p class="mut sm">الطبعة النصية خفيفة ولا تحتاج تنزيلًا. اختيار طبعة مصوّرة ينزّلها كاملة على جهازك ويحذف الطبعة المصوّرة السابقة لتوفير المساحة.</p><div class="col gap">${Editions.LIST.map(e => `<button class="mcard ${e.id === cur ? 'on' : ''}" data-a="mEdSet" data-v="${e.id}"><b>${e.name}</b><p>${[e.note, e.ext ? `≈ ${num(e.mb)} م.ب` : '', e.other ? 'ترقيم صفحاتها قد يخالف خطة الحفظ' : '', state(e).replace(/^ · /, '')].filter(Boolean).join(' · ')}</p></button>`).join('')}</div>
      ${cur === 'flow' ? `<p class="lbl">حجم الخط</p>${W.chips('mFontSet', [[20, 'صغير'], [23, 'متوسط'], [26, 'كبير'], [30, 'أكبر'], [34, 'الأكبر']], Store.S.ui.font)}` : '<p class="mut sm">في الطبعات المصوّرة: كبّر بإصبعين أو بالضغط مرتين. اضغط مطوّلًا على الآية لخياراتها.</p>'}
      <div class="row gap"><button class="btn grow" data-a="toolHelp">${ic('help')} دليل الاستخدام</button><button class="btn pri grow" data-a="sheetClose">تم</button></div>`);
  };
  Act.mEdSet = async el => {
    const id = el.dataset.v; UI.closeSheet();
    const g = rangeOf(R.page)[0];
    await Editions.select(id); R.fallback = false;
    R.page = Editions.pageOf(id, g);
    update();
  };
  Act.mFontSet = el => { Store.S.ui.font = +el.dataset.v; Store.save(); UI.theme(); Act.mView(); };

  // options of an ayah. In the text the ayah is selected where it stands (no second copy of it); on a page image it is shown, as it cannot be marked there
  const aySheet = async (g, showText) => {
    const S = Store.S, notes = S.notes.filter(n => n.g === g), mk = S.marks[g];
    await Similar.load();
    const sim = Similar.count(g);
    if (isText()) { select(g); reveal(g); }
    UI.sheet(`<small class="mut">${F.ayahRef(g)} · صفحة ${num(pageOfAyah(g))}</small>${showText || !isText() ? `<p class="qprev" translate="no">${W.ayah(g)}</p>` : ''}
      <div class="agrid">
        <button data-a="ayTafsir" data-g="${g}">${ic('text')}<span>التفسير</span></button>
        <button data-a="ayPlay" data-g="${g}">${ic('headphones')}<span>استمع</span></button>
        <button data-a="ayCount" data-g="${g}">${ic('repeat')}<span>كرّرها</span></button>
        <button data-a="ayTasmee" data-g="${g}">${ic('target')}<span>سمّع من هنا</span></button>
        <button data-a="ayRep" data-g="${g}">${ic('repeat')}<span>تكرار وربط</span></button>
        <button data-a="ayErr" data-g="${g}">${ic('flag')}<span>علّم خطأً</span></button>
        <button data-a="ayCopy" data-g="${g}">${ic('copy')}<span>نسخ</span></button>
        ${sim ? `<button data-a="aySim" data-g="${g}" class="on">${ic('link')}<span>متشابهاتها (${num(sim)})</span></button>` : ''}
        <button data-a="ayNote" data-g="${g}" class="${notes.length ? 'on' : ''}">${ic('edit')}<span>${notes.length ? (notes.length > 1 ? `ملاحظاتك (${num(notes.length)})` : 'ملاحظتك — تعديل') : 'ملاحظة'}</span></button>
        <button data-a="ayMark" data-g="${g}" class="${mk ? 'on' : ''}">${ic('bookmark')}${mk ? `<span translate="no">${esc(mk)}</span>` : '<span>علامة مرجعية</span>'}</button>
        <button data-a="ayMem" data-g="${g}" class="${S.mem[g] ? 'on' : ''}">${ic('check')}<span>${S.mem[g] ? 'محفوظة' : 'علّمها محفوظة'}</span></button>
      </div>
      ${notes.map(n => `<div class="mini-note" data-a="noteEdit" data-id="${n.id}" translate="no"><b>${esc(n.title || 'ملاحظة')}</b><p>${esc(n.text)}</p></div>`).join('')}`);
  };
  Act.ayOpen = el => aySheet(+el.dataset.g, true);
  Act.aySim = el => { UI.closeSheet(); Similar.open(+el.dataset.g); };
  Act.ayTafsir = el => { UI.closeSheet(); Tafsir.open(+el.dataset.g); };
  Act.ayPlay = el => { UI.closeSheet(); Player.play([[+el.dataset.g, +el.dataset.g]], { each: 3 }); };
  Act.ayCount = el => { UI.closeSheet(); Tools.counter({ ranges: [[+el.dataset.g, +el.dataset.g]] }); };
  Act.ayCopy = async el => {
    const g = +el.dataset.g, m = await I18N.loadMeaning(false);
    UI.closeSheet(); UI.copy(`${Q.A[g]} ﴿${adig(Q.ref(g).a)}﴾ — ${F.ayahRef(g)}${m && m.a[g] ? '\n' + m.a[g] : ''}`);
  };
  Act.ayNote = el => { const g = +el.dataset.g, n = Store.S.notes.filter(x => x.g === g).length; UI.closeSheet(); if (n > 1) Act.noteList(el); else Journal.editNote(null, g); };
  Act.ayMark = el => Cats.pickMark(+el.dataset.g);
  Act.ayMem = el => { const g = +el.dataset.g; Plan.setMem([g, g], !Store.S.mem[g]); Plan.rebuild(); UI.closeSheet(); update(); };

  /* jump: last places + surah / juz / page */
  let jtab = 's';
  const jumpBody = flt => {
    if (jtab === 'j') return `<div class="jgrid">${Array.from({ length: 30 }, (_, i) => `<button data-a="mGoJuz" data-v="${i + 1}">${num(i + 1)}</button>`).join('')}</div>`;
    if (jtab === 'p') return `<div class="row gap"><input type="number" id="jp" min="1" max="604" placeholder="رقم الصفحة (١–٦٠٤)" inputmode="numeric"><button class="btn pri" data-a="mGoPage">اذهب</button></div>`;
    return `<input type="search" placeholder="ابحث عن سورة" data-i="mJumpFlt" value="${esc(flt || '')}"><div class="slist" id="jlist">${surahList(flt)}</div>`;
  };
  const surahList = flt => Q.SU.map((s, i) => (!flt || bare(s.name).includes(bare(flt)) || F.surahLatin(i).toLowerCase().includes(String(flt).toLowerCase())) ? `<button data-a="mGoSurah" data-v="${i}"><span class="sn">${num(i + 1)}</span><b translate="no">${esc(F.surah(i))}</b><small>${s.makki ? 'مكية' : 'مدنية'} · ${num(s.count)} آية · ص ${num(Q.pageOf[s.start])}</small></button>` : '').join('');
  const recentHtml = () => {
    const cs = Q.surahOf[rangeOf(R.page)[0]], list = (Store.S.ui.recent || []).filter(x => x.s !== cs).slice(0, 3);
    if (!list.length) return '';
    return `<p class="lbl" style="margin-top:4px">آخر المواضع</p><div class="recent">${list.map(x => `<button data-a="mGoRecent" data-v="${x.p}"><b>سورة <span translate="no">${esc(F.surah(x.s))}</span></b><small>صفحة ${num(x.p)}</small></button>`).join('')}</div>`;
  };
  Act.mJump = () => UI.sheet(`${recentHtml()}<div class="seg">${[['s', 'السور'], ['j', 'الأجزاء'], ['p', 'الصفحة']].map(([k, l]) => `<button class="${jtab === k ? 'on' : ''}" data-a="mJumpTab" data-v="${k}">${l}</button>`).join('')}</div><div class="jump">${jumpBody()}</div>
    <button class="btn grow" data-a="toolSearch">${ic('search')} البحث عن كلمة في المصحف</button>`);
  Act.mJumpTab = el => { jtab = el.dataset.v; Act.mJump(); };
  Chg.mJumpFlt = el => { $('#jlist').innerHTML = surahList(el.value); };
  const goAyah = g => goPage(pageOfAyah(g));
  Act.mGoSurah = el => { UI.closeSheet(); goAyah(Q.SU[+el.dataset.v].start); };
  Act.mGoJuz = el => { UI.closeSheet(); goAyah(Q.D.juz[+el.dataset.v - 1]); };
  Act.mGoPage = () => { const p = +$('#jp').value; if (p >= 1 && p <= 604) { UI.closeSheet(); goPage(p); } };
  Act.mGoRecent = el => { UI.closeSheet(); goPage(+el.dataset.v); };

  document.addEventListener('recchange', () => { if ($('#mtools')) $('#mtools').innerHTML = tools(); });
  document.addEventListener('playerayah', e => {
    const g = e.detail;
    if ($('#mtools')) $('#mtools').innerHTML = tools();
    if (UI.tab !== 'mushaf' || UI.depth || g < 0) return;
    const pg = pageOfAyah(g);
    if (pg !== R.page) return goPage(pg);
    $$('.ay.playing').forEach(x => x.classList.remove('playing'));
    $$(`.ay[data-g="${g}"]`).forEach(x => x.classList.add('playing')); reveal(g);
  });
  document.addEventListener('dlchange', e => { // keep the "downloading" note current
    if (UI.tab === 'mushaf' && !UI.depth && R.fallback && e.detail === 'pg:' + ed().id) { const j = DL.get(e.detail); if (!j.on || j.done % 25 === 0) update(); }
  });
  document.addEventListener('tabchange', () => { if (R.full && UI.tab !== 'mushaf') setFull(false); });
  UI.screens.mushaf = root => { if (!R.inited) { R.inited = true; if (!R.ctx) R.page = Store.S.ui.page || 1; } render(root); };
  return { open, goPage, R, refresh: update, exitFull: () => setFull(false), select, reveal, pageOfAyah, rangeOf,  pageEnd: g => rangeOf(pageOfAyah(g))[1], current: () => (R.sel != null ? R.sel : rangeOf(R.page)[0]) };
})();
