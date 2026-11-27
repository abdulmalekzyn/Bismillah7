'use strict';
/* ===== Mushaf reader with memorisation helpers ===== */
const Mushaf = (() => {
  const R = { page: 1, hide: 0, ctx: null, kh: false, rv: new Set(), full: false, fallback: false }; // hide: 0 off, 1 all, 2 keep first word
  const AD = '٠١٢٣٤٥٦٧٨٩';
  const adig = n => String(n).replace(/\d/g, d => AD[d]);
  const inCtx = g => !!R.ctx && R.ctx.ranges.some(([a, b]) => g >= a && g <= b);
  const ed = () => Editions.get(Store.S.ui.edition);
  // the ayah positions of the printed edition are loaded with it, not at start-up
  let posLoading = null;
  const loadPos = () => posLoading || (posLoading = new Promise(res => { const s = document.createElement('script'); s.src = 'data/pos-kfgqpc.js'; s.onload = s.onerror = () => res(); document.head.appendChild(s); }));
  // the interactive text is used for hiding, tasmee', tafsir lines, and while a page image is unavailable
  const isText = () => ed().id === 'text' || !!R.hide || Tasmee.on || R.fallback;
  const tfOn = () => !!Store.S.ui.tfView && !R.hide && !Tasmee.on;
  let tfWarned = false;
  const fillTafsir = async () => {
    if (!tfOn() || !isText()) return;
    const p = R.page, slug = Store.S.ui.tfLine || 'ar-tafsir-muyassar', [a, b] = Q.pageRange(p);
    for (let g = a; g <= b; g++) {
      let html;
      try { const x = await Tafsir.ayah(slug, g); html = !x.txt ? '' : x.same ? esc(x.txt) : `<i>انظر تفسير الآية ${num(x.from)}</i>`; }
      catch (e) { html = ''; if (!tfWarned) { tfWarned = true; UI.toast('يظهر التفسير تحت الآيات بعد تنزيله — يحتاج اتصالًا بالإنترنت أول مرة'); } }
      if (R.page !== p) return;
      const el = $('#tfl-' + g); if (el) el.innerHTML = html;
    }
  };

  const pageHtml = p => {
    const [a, b] = Q.pageRange(p), S = Store.S, noted = new Set(S.notes.filter(n => n.g != null).map(n => n.g));
    let h = '';
    for (let g = a; g <= b; g++) {
      const r = Q.ref(g);
      if (r.a === 1) {
        h += `<div class="sura-h"><span>سورة ${Q.SU[r.s].name}</span></div>`;
        if (r.s !== 0 && r.s !== 8) h += `<div class="basm">${esc(Q.A[0])}</div>`;
      }
      const t = Q.A[g], hl = inCtx(g), mk = S.marks[g];
      const cls = ['ay', S.mem[g] ? 'mem' : '', hl ? 'hl' : '', mk ? (mk === S.cats.marks[0] ? 'mk-e' : 'mk-m') : '', noted.has(g) ? 'nt' : '', Player.cur() === g ? 'playing' : ''];
      let body;
      if (Tasmee.on && Tasmee.html(g, 0, '') != null) { // word by word while following the recitation
        body = t.split(' ').filter(Boolean).map((w, i) => Tasmee.html(g, i, w)).join(' ');
      } else {
        const sp = t.indexOf(' '), fw = sp < 0 ? t : t.slice(0, sp), rest = sp < 0 ? '' : t.slice(sp);
        const hd = R.hide && (!R.ctx || hl) && !R.rv.has(g);
        cls.push(hd ? 'hd' : '', R.hide === 2 ? 'h2' : '');
        body = `<span class="fw">${esc(fw)}</span><span class="rs">${esc(rest)}</span>`;
      }
      h += `<span class="${cls.join(' ')}" data-g="${g}">${body} <span class="aend">${adig(r.a)}</span></span> `;
      if (tfOn()) h += `<span class="tfl" id="tfl-${g}" data-a="tflTap" data-g="${g}" translate="no"></span>`;
    }
    return h;
  };
  const head = () => {
    const [a] = Q.pageRange(R.page), r = Q.ref(a);
    return `<button class="ib" data-a="mJump" aria-label="فهرس">${ic('list')}</button><button class="ib" data-a="toolSearch" aria-label="بحث">${ic('search')}</button>
      <button class="mtitle" data-a="mJump"><b>${Q.SU[r.s].name}</b><small>الجزء ${num(Q.juzOf[a])} · صفحة ${num(R.page)}</small></button>
      <button class="ib" data-a="mTafsir" aria-label="التفسير">${ic('text')}</button><button class="ib" data-a="mView" aria-label="العرض">${ic('image')}</button>`;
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
  const ctxBar = () => {
    let h = '';
    if (Tasmee.on) return '<div class="ctx tsm" id="tsm-bar"></div>';
    if (R.ctx) {
      const t = R.ctx.ti != null ? Plan.day().tasks[R.ctx.ti] : null;
      h += `<div class="ctx"><div class="grow"><b>${esc(R.ctx.title)}</b><small>${F.ranges(R.ctx.ranges)}</small></div>
        ${t && !t.done ? `<button class="btn sm pri" data-a="mDone">${ic('check')} تم</button>` : (t ? `<span class="tag">${ic('check')} منجز</span>` : '')}
        <button class="ib sm" data-a="mCtxClose">${ic('x')}</button></div>`;
    }
    const k = Store.S.khatma;
    if (R.kh && k) h += `<div class="ctx"><div class="grow"><b>ختمة التلاوة</b><small>${R.page >= k.page ? `من صفحة ${num(k.page)} — أنت في صفحة ${num(R.page)}` : `موضع ختمتك صفحة ${num(k.page)}`}</small></div>
      ${R.page >= k.page ? `<button class="btn sm pri" data-a="mKhHere">${ic('check')} وصلت هنا</button>` : `<button class="btn sm" data-a="mKhGo">اذهب</button>`}
      <button class="ib sm" data-a="mKhClose">${ic('x')}</button></div>`;
    if (R.fallback && !R.hide && !Tasmee.on) {
      const j = DL.get('pg:' + ed().id);
      h += `<div class="ctx soft"><small class="grow">تُعرض هذه الصفحة نصًّا حتى تتوفر صورتها${j && j.on ? ` — تنزيل الطبعة ${num(Math.round(j.done / j.total * 100))}٪` : ' — تحتاج اتصالًا بالإنترنت أو تنزيل الطبعة'}</small><button class="btn sm" data-a="mRetry">${ic('refresh')}</button></div>`;
    }
    return h;
  };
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
    const S = Store.S.ui, s = Q.surahOf[Q.pageRange(R.page)[0]];
    const list = (S.recent || []).filter(x => x.s !== s);
    list.unshift({ p: R.page, s }); S.recent = list.slice(0, 4);
  };
  const render = root => {
    root.className = 'mushaf' + (R.full ? ' full' : '');
    document.body.classList.toggle('immersive', R.full);
    const body = isText()
      ? `<div class="page" id="mpage" translate="no">${pageHtml(R.page)}</div><div class="pnum">${num(R.page)}</div>`
      : `<div class="pimg-box" id="pbox"><img id="pimg" class="pimg" alt="صفحة ${R.page}"></div><div class="empty" id="pmsg"><p>جارٍ تحميل الصفحة…</p></div>`;
    root.innerHTML = `<header class="mbar">${head()}</header>${ctxBar()}
      <div class="page-wrap ${isText() ? '' : 'img'}" id="mwrap" data-a="mTap">${body}</div>
      <div class="mtools" id="mtools">${tools()}</div>`;
    Store.S.ui.page = R.page; remember(); Store.save();
    gestures($('#mwrap'));
    if (!isText()) { if (ed().pos && !window.QPOS) loadPos(); zoomer = Zoom.attach($('#mwrap'), $('#pbox')); loadImage(); } else { zoomer = null; fillTafsir(); }
    if (Tasmee.on) Tasmee.bar();
  };
  const update = () => { if (UI.tab === 'mushaf' && !UI.depth) { const y = $('#mwrap') ? $('#mwrap').scrollTop : 0; UI.render(); if ($('#mwrap')) $('#mwrap').scrollTop = y; } };
  const goPage = p => { R.page = Math.max(1, Math.min(Q.NP, p)); R.fallback = false; if (UI.tab === 'mushaf' && !UI.depth) UI.render(); };
  const setFull = on => { R.full = on; if (Native && Native.setImmersive) Native.setImmersive(on); const v = $('#view'); if (v) v.classList.toggle('full', on); document.body.classList.toggle('immersive', on); };

  /* gestures: swipe turns pages, tap shows/hides the bars, long press opens the ayah under the finger */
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
  const longPress = (x, y, target) => {
    if (isText()) {
      let ay = target && target.closest && target.closest('.ay');
      if (!ay) { // pressed between words: take the closest ayah line
        let best = null, bd = 1e9;
        for (const el of $$('#mpage .ay')) for (const r of el.getClientRects()) {
          const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
          if (d < bd) { bd = d; best = el; }
        }
        if (bd < 40) ay = best;
      }
      if (ay) aySheet(+ay.dataset.g);
      return;
    }
    const img = $('#pimg'); if (!img || !img.naturalWidth) return;
    if (ed().pos && window.QPOS) {
      const r = img.getBoundingClientRect(), px = (x - r.left) / r.width * QPOS.w, py = (y - r.top) / r.height * QPOS.h;
      const g = Editions.ayahAt(R.page, px, py); if (g >= 0) return aySheet(g);
    }
    pageAyahs();
  };
  const pageAyahs = () => {
    const [a, b] = Q.pageRange(R.page); let h = '';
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
    if (Tasmee.on) return;
    if (!Store.S.ui.lpHint) { Store.S.ui.lpHint = 1; Store.save(); setTimeout(() => UI.toast('اضغط مطوّلًا على الآية لخياراتها: التفسير والملاحظة والاستماع'), 500); }
    if (isText()) { setFull(!R.full); return; }
    // images: wait to tell a single tap from the double tap that zooms
    const n = Date.now(), dbl = n - lastTap < 320; lastTap = n; clearTimeout(tapT);
    if (dbl) return;
    tapT = setTimeout(() => setFull(!R.full), 330);
  };
  const open = o => {
    o = o || {};
    R.ctx = o.ranges ? { ranges: o.ranges, title: o.title || 'مقطع', ti: o.ti } : null;
    R.kh = !!o.khatma; R.fallback = false;
    R.hide = o.hide ? 1 : 0; R.rv = new Set();
    if (o.ranges) { const g = o.ranges[0][0]; R.page = (o.hide || o.tasmee || ed().id === 'text') ? Q.pageOf[g] : Editions.pageOf(ed().id, g); }
    else if (o.page) R.page = o.page;
    if (R.full) setFull(false);
    UI.go('mushaf');
  };
  const scope = () => (R.ctx ? R.ctx.ranges : [Q.pageRange(R.page)]);

  Act.mPrev = () => goPage(R.page - 1);
  Act.mNext = () => goPage(R.page + 1);
  Act.mRetry = () => { R.fallback = false; update(); };
  Act.mHide = () => { R.hide = (R.hide + 1) % 3; R.rv = new Set(); update(); };
  Act.mTasmee = () => { if (Tasmee.on) Act.tsmStop(); else Tasmee.start(scope(), R.ctx ? R.ctx.title : 'تسميع — ' + F.ranges(scope())); };
  Act.mRec = () => Rec.toggle({ label: R.ctx ? `${R.ctx.title} — ${F.ranges(R.ctx.ranges)}` : `صفحة ${num(R.page)} — ${F.range(Q.pageRange(R.page))}`, g: scope()[0][0] });
  Act.mPlay = () => { if (Player.on) Player.stop(); else Downloads.reciterSheet(scope()); };
  Act.mCount = () => Tools.counter({ ranges: scope() });
  Act.mCtxClose = () => { R.ctx = null; update(); };
  Act.mDone = () => { const el = document.createElement('i'); el.dataset.i = R.ctx.ti; UI.go('today'); Act.taskDone(el); };
  Act.mKhHere = () => { Khatma.advance(R.page); if (Store.S.khatma) goPage(R.page + 1); else { R.kh = false; update(); } };
  Act.mKhGo = () => goPage(Store.S.khatma.page);
  Act.mKhClose = () => { R.kh = false; update(); };
  Act.mTafsir = () => Tafsir.open(R.ctx ? R.ctx.ranges[0][0] : Q.pageRange(R.page)[0]);
  Act.tflTap = el => Tafsir.open(+el.dataset.g);

  /* view: edition + font size */
  Act.mView = async () => {
    const cur = ed().id, counts = {};
    for (const e of Editions.LIST) if (e.ext) counts[e.id] = await Editions.count(e.id);
    const state = e => { if (!e.ext) return ''; const j = DL.get('pg:' + e.id); if (j && j.on) return ` · جارٍ التنزيل ${num(Math.round(j.done / j.total * 100))}٪`; return counts[e.id] >= 604 ? ' · منزَّلة على جهازك' : ''; };
    UI.sheet(`<h3>طبعة المصحف</h3><p class="mut sm">اختيار طبعة مصوّرة ينزّلها كاملة على جهازك ويحذف الطبعة المصوّرة السابقة لتوفير المساحة.</p><div class="col gap">${Editions.LIST.map(e => `<button class="mcard ${e.id === cur ? 'on' : ''}" data-a="mEdSet" data-v="${e.id}"><b>${e.name}</b><p>${e.note ? e.note + ' · ' : ''}${e.ext ? `≈ ${num(e.mb)} م.ب` : ''}${e.other ? ' · ترقيم صفحاتها قد يخالف خطة الحفظ' : ''}${state(e)}</p></button>`).join('')}</div>
      <p class="lbl">ربط المصحف بالتفسير (في العرض النصي)</p><div class="row"><label class="sw"><input type="checkbox" data-c="mTfView" ${Store.S.ui.tfView ? 'checked' : ''}><i></i></label><span class="grow">اعرض تفسيرًا مختصرًا تحت كل آية</span></div>
      ${Store.S.ui.tfView ? `<select data-c="mTfLine">${Tafsir.LIST.filter(t => t[2] !== 'rabt').concat(Tafsir.LIST.filter(t => t[0] === 'nazam-al-durar-al-biqa-i')).map(([v, n]) => `<option value="${v}" ${v === (Store.S.ui.tfLine || 'ar-tafsir-muyassar') ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}
      ${ed().id === 'text' ? `<p class="lbl">حجم الخط</p>${W.chips('mFontSet', [[20, 'صغير'], [23, 'متوسط'], [26, 'كبير'], [30, 'أكبر'], [34, 'الأكبر']], Store.S.ui.font)}` : '<p class="mut sm">في الطبعات المصوّرة: كبّر بإصبعين أو بالضغط مرتين، واضغط مطوّلًا على الآية لخياراتها.</p>'}
      <button class="btn pri grow" data-a="sheetClose">تم</button>`);
  };
  Chg.mTfView = el => { Store.S.ui.tfView = el.checked; if (el.checked && ed().id !== 'text') Store.S.ui.edition = 'text'; Store.save(); if (el.checked) Tafsir.ensure(Store.S.ui.tfLine || 'ar-tafsir-muyassar'); Act.mView(); update(); };
  Chg.mTfLine = el => { Store.S.ui.tfLine = el.value; Store.save(); Tafsir.ensure(el.value); update(); };
  Act.mEdSet = async el => {
    const id = el.dataset.v; UI.closeSheet();
    if (id !== 'text' && Store.S.ui.tfView) Store.S.ui.tfView = false;
    const g = Q.pageRange(R.page)[0];
    await Editions.select(id); R.fallback = false;
    R.page = id === 'text' ? Q.pageOf[g] : Editions.pageOf(id, g);
    update();
  };
  Act.mFontSet = el => { Store.S.ui.font = +el.dataset.v; Store.save(); UI.theme(); Act.mView(); };

  const aySheet = async g => {
    const S = Store.S, notes = S.notes.filter(n => n.g === g), mk = S.marks[g];
    await Similar.load();
    const sim = Similar.count(g);
    UI.sheet(`<small class="mut">${F.ayahRef(g)} · صفحة ${num(Q.pageOf[g])}</small><p class="qprev" translate="no">${W.ayah(g)}</p>${I18N.meaningHtml(g)}
      <div class="agrid">
        <button data-a="ayTafsir" data-g="${g}">${ic('text')}<span>التفسير</span></button>
        <button data-a="ayPlay" data-g="${g}">${ic('headphones')}<span>استمع</span></button>
        <button data-a="ayCount" data-g="${g}">${ic('repeat')}<span>كرّرها</span></button>
        ${sim ? `<button data-a="aySim" data-g="${g}" class="on">${ic('link')}<span>متشابهاتها (${num(sim)})</span></button>` : ''}
        <button data-a="ayNote" data-g="${g}" class="${notes.length ? 'on' : ''}">${ic('edit')}<span>${notes.length ? (notes.length > 1 ? `ملاحظاتك (${num(notes.length)})` : 'ملاحظتك — تعديل') : 'ملاحظة'}</span></button>
        <button data-a="ayMark" data-g="${g}" class="${mk ? 'on' : ''}">${ic('bookmark')}${mk ? `<span translate="no">${esc(mk)}</span>` : '<span>علامة مرجعية</span>'}</button>
        <button data-a="ayMem" data-g="${g}" class="${S.mem[g] ? 'on' : ''}">${ic('check')}<span>${S.mem[g] ? 'محفوظة' : 'علّمها محفوظة'}</span></button>
      </div>
      ${notes.map(n => `<div class="mini-note" data-a="noteEdit" data-id="${n.id}" translate="no"><b>${esc(n.title || 'ملاحظة')}</b><p>${esc(n.text)}</p></div>`).join('')}`);
  };
  Act.ayOpen = el => aySheet(+el.dataset.g);
  Act.aySim = el => { UI.closeSheet(); Similar.open(+el.dataset.g); };
  Act.ayTafsir = el => { UI.closeSheet(); Tafsir.open(+el.dataset.g); };
  Act.ayPlay = el => { UI.closeSheet(); Player.play([[+el.dataset.g, +el.dataset.g]], { each: 3 }); };
  Act.ayCount = el => { UI.closeSheet(); Tools.counter({ ranges: [[+el.dataset.g, +el.dataset.g]] }); };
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
    const cs = Q.surahOf[Q.pageRange(R.page)[0]], list = (Store.S.ui.recent || []).filter(x => x.s !== cs).slice(0, 3);
    if (!list.length) return '';
    return `<p class="lbl" style="margin-top:4px">آخر المواضع</p><div class="recent">${list.map(x => `<button data-a="mGoRecent" data-v="${x.p}"><b>سورة <span translate="no">${esc(F.surah(x.s))}</span></b><small>صفحة ${num(x.p)}</small></button>`).join('')}</div>`;
  };
  Act.mJump = () => UI.sheet(`${recentHtml()}<div class="seg">${[['s', 'السور'], ['j', 'الأجزاء'], ['p', 'الصفحة']].map(([k, l]) => `<button class="${jtab === k ? 'on' : ''}" data-a="mJumpTab" data-v="${k}">${l}</button>`).join('')}</div><div class="jump">${jumpBody()}</div>
    <button class="btn grow" data-a="toolSearch">${ic('search')} البحث عن كلمة في المصحف</button>`);
  Act.mJumpTab = el => { jtab = el.dataset.v; Act.mJump(); };
  Chg.mJumpFlt = el => { $('#jlist').innerHTML = surahList(el.value); };
  const goAyah = g => goPage(isText() ? Q.pageOf[g] : Editions.pageOf(ed().id, g));
  Act.mGoSurah = el => { UI.closeSheet(); goAyah(Q.SU[+el.dataset.v].start); };
  Act.mGoJuz = el => { UI.closeSheet(); goAyah(Q.D.juz[+el.dataset.v - 1]); };
  Act.mGoPage = () => { const p = +$('#jp').value; if (p >= 1 && p <= 604) { UI.closeSheet(); goPage(p); } };
  Act.mGoRecent = el => { UI.closeSheet(); goPage(+el.dataset.v); };

  document.addEventListener('recchange', () => { if ($('#mtools')) $('#mtools').innerHTML = tools(); });
  document.addEventListener('playerayah', e => {
    const g = e.detail;
    if ($('#mtools')) $('#mtools').innerHTML = tools();
    if (UI.tab !== 'mushaf' || UI.depth || g < 0) return;
    const pg = isText() ? Q.pageOf[g] : Editions.pageOf(ed().id, g);
    if (pg !== R.page) return goPage(pg);
    $$('.ay.playing').forEach(x => x.classList.remove('playing'));
    const el = $(`.ay[data-g="${g}"]`); if (el) { el.classList.add('playing'); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  });
  document.addEventListener('dlchange', e => { // keep the "downloading" note current
    if (UI.tab === 'mushaf' && !UI.depth && R.fallback && e.detail === 'pg:' + ed().id) { const j = DL.get(e.detail); if (!j.on || j.done % 25 === 0) update(); }
  });
  document.addEventListener('tabchange', () => { if (R.full && UI.tab !== 'mushaf') setFull(false); });
  UI.screens.mushaf = root => { if (!R.inited) { R.inited = true; if (!R.ctx) R.page = Store.S.ui.page || 1; } render(root); };
  return { open, goPage, R, refresh: update, exitFull: () => setFull(false) };
})();
