'use strict';
/* ===== blob storage (IndexedDB), voice recorder, recitation player ===== */
const Blobs = (() => {
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('husoon', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('blobs');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = (mode, fn) => db().then(d => new Promise((res, rej) => {
    const t = d.transaction('blobs', mode), rq = fn(t.objectStore('blobs'));
    t.oncomplete = () => res(rq.result); t.onerror = t.onabort = () => rej(t.error);
  }));
  return {
    put: (id, blob) => tx('readwrite', s => s.put(blob, id)),
    get: id => tx('readonly', s => s.get(id)),
    del: id => tx('readwrite', s => s.delete(id)),
    keys: prefix => tx('readonly', s => s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff'))),
    delPrefix: prefix => tx('readwrite', s => s.delete(IDBKeyRange.bound(prefix, prefix + '\uffff'))),
  };
})();

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* save a blob outside the app (Android: system "save as" dialog; browser: download) */
const exportBlob = (blob, name) => {
  if (Native && Native.saveFile) {
    const fr = new FileReader();
    fr.onload = () => Native.saveFile(name, blob.type || 'application/octet-stream', String(fr.result).split(',')[1] || '');
    fr.readAsDataURL(blob);
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
};

const Rec = (() => {
  let mr = null, stream = null, chunks = [], t0 = 0, meta = null, tick = null;
  const active = () => !!mr;
  const dock = () => {
    const el = $('#rec-dock'); if (el) el.remove();
    if (!mr) return;
    const d = document.createElement('div'); d.id = 'rec-dock'; d.className = 'dockbar rec';
    d.innerHTML = `<span class="pulse"></span><div class="grow"><b>جارٍ التسجيل</b><small id="rec-t">٠:٠٠</small> <small>· ${esc(meta.label)}</small></div><button class="btn sm danger" data-a="recStop">${ic('stop')} إيقاف وحفظ</button>`;
    $('#dock').appendChild(d);
  };
  const start = async m => {
    if (mr) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) { UI.toast('التسجيل غير مدعوم على هذا الجهاز'); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { UI.toast('لم يُسمح باستخدام الميكروفون'); return; }
    Player.stop();
    meta = m || { label: 'تسجيل حر' }; chunks = [];
    try { mr = new MediaRecorder(stream, { audioBitsPerSecond: 64000 }); } catch (e) { mr = new MediaRecorder(stream); }
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = finish;
    mr.start(); t0 = Date.now(); // one chunk at stop: fewer wake-ups while reciting
    dock();
    tick = setInterval(() => { const el = $('#rec-t'); if (el) el.textContent = F.dur((Date.now() - t0) / 1000); }, 500);
    if (Native && Native.keepScreenOn) Native.keepScreenOn(true);
    document.dispatchEvent(new Event('recchange'));
  };
  const finish = async () => {
    const blob = new Blob(chunks, { type: (mr && mr.mimeType) || 'audio/webm' });
    const dur = (Date.now() - t0) / 1000;
    stream.getTracks().forEach(t => t.stop());
    clearInterval(tick); mr = null; stream = null; dock();
    if (Native && Native.keepScreenOn) Native.keepScreenOn(false);
    if (dur >= 1 && blob.size) {
      const id = newId();
      try {
        await Blobs.put(id, blob);
        Store.S.recs.unshift(Object.assign({ id, ts: Date.now(), dur, size: blob.size }, meta));
        Store.save(); Badges.check();
        UI.toast('حُفظ التسجيل في «دفتري»');
      } catch (e) { UI.toast('تعذّر حفظ التسجيل'); }
    }
    document.dispatchEvent(new Event('recchange'));
  };
  const stop = () => { if (mr && mr.state !== 'inactive') mr.stop(); };
  Act.recStop = stop;
  return { start, stop, active, toggle: m => (mr ? stop() : start(m)) };
})();

/* ===== Reciters: verse-by-verse (EveryAyah) + whole-surah recordings (mp3quran.net) ===== */
const RECITERS = [ // EveryAyah folders, checked against two independent lists of the site's folders
  ['Husary_64kbps', 'محمود خليل الحصري'],
  ['Husary_Muallim_128kbps', 'الحصري (المصحف المعلّم)'],
  ['Minshawy_Murattal_128kbps', 'محمد صديق المنشاوي'],
  ['Abdul_Basit_Murattal_64kbps', 'عبد الباسط عبد الصمد'],
  ['Alafasy_64kbps', 'مشاري العفاسي'],
  ['Hudhaify_64kbps', 'علي الحذيفي'],
  ['Ayman_Sowaid_64kbps', 'أيمن سويد'],
  ['Minshawy_Mujawwad_192kbps', 'المنشاوي (مجوّد)'],
  ['Abdul_Basit_Mujawwad_128kbps', 'عبد الباسط (مجوّد)'],
  ['Abdurrahmaan_As-Sudais_192kbps', 'عبد الرحمن السديس'],
  ['Saood_ash-Shuraym_128kbps', 'سعود الشريم'],
  ['MaherAlMuaiqly128kbps', 'ماهر المعيقلي'],
  ['Abu_Bakr_Ash-Shaatree_128kbps', 'أبو بكر الشاطري'],
  ['Muhammad_Ayyoub_128kbps', 'محمد أيوب'],
  ['Nasser_Alqatami_128kbps', 'ناصر القطامي'],
  ['Yasser_Ad-Dussary_128kbps', 'ياسر الدوسري'],
  ['Ghamadi_40kbps', 'سعد الغامدي'],
  ['Abdullah_Basfar_192kbps', 'عبد الله بصفر'],
  ['Muhammad_Jibreel_128kbps', 'محمد جبريل'],
  ['Hani_Rifai_192kbps', 'هاني الرفاعي'],
  ['Ali_Jaber_64kbps', 'علي جابر'],
  ['Fares_Abbad_64kbps', 'فارس عباد'],
  ['Salah_Al_Budair_128kbps', 'صلاح البدير'],
  ['Abdullaah_3awwaad_Al-Juhaynee_128kbps', 'عبد الله عواد الجهني'],
  ['khalefa_al_tunaiji_64kbps', 'خليفة الطنيجي'],
  ['Ibrahim_Akhdar_32kbps', 'إبراهيم الأخضر'],
];
const Reciters = (() => {
  const API = 'https://www.mp3quran.net/api/v3/reciters?language=ar';
  // names suggested in the library when mp3quran lists them
  const SUGGEST = ['أنس العمادي', 'إسلام صبحي', 'محمد النقيدان', 'يوسف الصقير', 'أبو بكر الشاطري', 'ناصر القطامي', 'ياسر الدوسري', 'عبدالله الجهني', 'منصور السالمي', 'إدريس أبكر', 'هزاع البلوشي', 'بندر بليلة', 'عبدالرحمن العوسي', 'محمد اللحيدان', 'خالد الجليل', 'شيرزاد عبدالرحمن طاهر', 'محمود الشيمي', 'رعد الكردي'];
  const C = () => Store.S.cfg;
  const isSurah = id => String(id).startsWith('mq:');
  const meta = id => (C().mq || {})[id];
  const name = id => {
    if (isSurah(id)) { const m = meta(id); return m ? m.n : 'قارئ'; }
    return (RECITERS.find(r => r[0] === id) || ['', id])[1];
  };
  const sub = id => (isSurah(id) ? (meta(id) || {}).m || 'سور كاملة' : 'آية آية');
  const avail = (id, s) => { // is surah s (0-based) recorded?
    if (!isSurah(id)) return true;
    const m = meta(id); if (!m) return false;
    if (!m._set) m._set = new Set(String(m.sl).split(',').map(Number));
    return m._set.has(s + 1);
  };
  const p3 = n => String(n).padStart(3, '0');
  const folder = id => (isSurah(id) ? 'mq-' + id.slice(3) : id);
  // unit: {g} for an ayah, {s} for a surah
  const remote = (id, u) => {
    if (isSurah(id)) return meta(id).srv + p3(u.s + 1) + '.mp3';
    const r = Q.ref(u.g); return `https://everyayah.com/data/${id}/${p3(r.s + 1)}${p3(r.a)}.mp3`;
  };
  const local = (id, u) => {
    if (isSurah(id)) return `audio/${folder(id)}/${p3(u.s + 1)}.mp3`;
    const r = Q.ref(u.g); return `audio/${id}/${p3(r.s + 1)}${p3(r.a)}.mp3`;
  };
  const has = p => { try { return !!(Native && Native.fileExists && Native.fileExists(p)); } catch (e) { return false; } };
  const url = (id, u) => { const p = local(id, u); return has(p) ? '/dl/' + p : remote(id, u); };
  const remember = (id, r, m) => { // keep what is needed to play/download offline
    const mq = C().mq || (C().mq = {});
    mq[id] = { n: r.name, m: m.name, srv: m.server, sl: m.surah_list, t: m.surah_total };
  };
  const isFav = id => (C().favRec || []).includes(id);
  const toggleFav = id => { const f = C().favRec || (C().favRec = []); const i = f.indexOf(id); if (i < 0) f.unshift(id); else f.splice(i, 1); Store.save(); };
  const select = id => { C().reciter = id; if (!isSurah(id)) C().reciterAyah = id; Store.save(); Player.restart(); }; // reciterAyah: the verse-by-verse reciter used for single ayahs

  /* ---- online catalogue (read through the native layer to avoid CORS; cached for offline) ---- */
  let cat = null, loading = null;
  const httpGet = u => new Promise((res, rej) => {
    if (Native && Native.httpGet) {
      const id = newId();
      (window.__http = window.__http || {})[id] = (ok, text) => { delete window.__http[id]; ok ? res(text) : rej(new Error(text)); };
      Native.httpGet(id, u);
    } else fetch(u).then(r => (r.ok ? r.text() : Promise.reject(new Error('http ' + r.status)))).then(res, rej);
  });
  window.onHttp = (id, ok, text) => { const f = window.__http && window.__http[id]; if (f) f(ok, text); };
  const parse = text => {
    const d = JSON.parse(text), out = [];
    for (const r of d.reciters || []) for (const m of r.moshaf || []) {
      if (!m.server || !m.surah_list) continue;
      out.push({ id: 'mq:' + m.id, r: { name: r.name }, m: { name: m.name, server: m.server.endsWith('/') ? m.server : m.server + '/', surah_list: m.surah_list, surah_total: m.surah_total }, b: bare(r.name) });
    }
    out.sort((a, b) => a.r.name.localeCompare(b.r.name, 'ar'));
    return out;
  };
  const catalog = (force) => {
    if (cat && !force) return Promise.resolve(cat);
    if (loading && !force) return loading;
    return (loading = (async () => {
      try { cat = parse(await httpGet(API)); Blobs.put('mq/catalog', JSON.stringify(cat.map(x => [x.id, x.r.name, x.m.name, x.m.server, x.m.surah_list, x.m.surah_total]))).catch(() => {}); }
      catch (e) {
        const saved = await Blobs.get('mq/catalog').catch(() => null);
        if (!saved) { loading = null; throw e; }
        cat = JSON.parse(saved).map(([id, n, mn, srv, sl, t]) => ({ id, r: { name: n }, m: { name: mn, server: srv, surah_list: sl, surah_total: t }, b: bare(n), offline: true }));
      }
      return cat;
    })());
  };
  const find = id => (cat || []).find(x => x.id === id);

  /* ---- library screen ---- */
  const L = { tab: 'fav', q: '', ranges: null };
  const row = (id, title, subtitle) => {
    const on = C().reciter === id;
    return `<div class="rrow ${on ? 'on' : ''}"><button class="grow rsel" data-a="recSel" data-id="${esc(id)}"><b>${esc(title)}</b><small>${esc(subtitle)}</small></button>
      <button class="ib sm ${isFav(id) ? 'fav' : ''}" data-a="recFav" data-id="${esc(id)}" aria-label="مفضّل">${ic('star')}</button>
      <button class="ib sm" data-a="recDl" data-id="${esc(id)}" aria-label="تنزيل">${ic('download')}</button></div>`;
  };
  const mqRow = x => row(x.id, x.r.name, `${x.m.name} · ${+x.m.surah_total >= 114 ? 'المصحف كاملًا' : `${num(x.m.surah_total)} من ١١٤ سورة`}`);
  const body = async () => {
    const box = $('#rl-body'); if (!box) return;
    if (L.tab === 'fav') {
      const f = C().favRec || [];
      box.innerHTML = (f.length ? f.map(id => row(id, name(id), sub(id))).join('') : W.empty('star', 'لا قرّاء مفضّلين بعد', 'اضغط النجمة بجانب أي قارئ ليظهر هنا، فتصل إلى شيوخك الذين تحبهم بسرعة.')) + '<div id="rl-sug"></div>';
      try {
        const c = await catalog(), seen = new Set(f);
        const sug = SUGGEST.map(n => c.filter(x => x.b.includes(bare(n)) && !seen.has(x.id))[0]).filter(Boolean);
        const el = $('#rl-sug'); if (el && sug.length) el.innerHTML = `<p class="lbl">مقترحات من شيوخ مشهورين</p>${sug.map(mqRow).join('')}`;
      } catch (e) { /* offline: suggestions need the catalogue */ }
      return;
    }
    if (L.tab === 'ayah') { box.innerHTML = `<p class="mut sm">هذه التلاوات مقسّمة آيةً آية: تدعم تكرار الآية، والترديد، وتظليل الآية في المصحف أثناء الاستماع.</p>${RECITERS.filter(([, n]) => !L.q || bare(n).includes(bare(L.q))).map(([id, n]) => row(id, n, 'آية آية — مناسبة للحفظ')).join('')}`; return; }
    box.innerHTML = '<p class="mut c">جارٍ جلب قائمة القرّاء من موقع mp3quran…</p>';
    try {
      const c = await catalog(), q = bare(L.q);
      const list = c.filter(x => !q || x.b.includes(q) || bare(x.m.name).includes(q));
      const b2 = $('#rl-body'); if (!b2 || L.tab !== 'surah') return;
      b2.innerHTML = `<p class="mut sm">${num(c.length)} تسجيلًا لأكثر من مئتي قارئ — تُشغَّل سورةً كاملة.${c[0] && c[0].offline ? ' (نسخة محفوظة — اتصل بالإنترنت للتحديث)' : ''}</p>` +
        (list.length ? list.slice(0, 120).map(mqRow).join('') + (list.length > 120 ? `<p class="mut c">اكتب اسم القارئ لتضييق النتائج (${num(list.length)})</p>` : '') : '<p class="mut c">لا نتائج</p>');
    } catch (e) {
      const b2 = $('#rl-body'); if (b2) b2.innerHTML = `<div class="empty">${ic('headphones')}<b>تعذّر جلب قائمة القرّاء</b><p>تحتاج اتصالًا بالإنترنت أول مرة، ثم تُحفظ القائمة على جهازك.</p><button class="btn pri" data-a="rlRetry">إعادة المحاولة</button></div>`;
    }
  };
  const open = ranges => {
    L.ranges = ranges || null;
    UI.closeSheet();
    UI.push('القرّاء', root => {
      root.innerHTML = `<div class="pad"><div class="card row gap now"><span class="tic">${ic('headphones')}</span><div class="grow"><small class="mut">القارئ الحالي</small><b style="display:block">${esc(name(C().reciter))}</b><small class="mut">${esc(sub(C().reciter))}</small></div>
          ${L.ranges ? `<button class="btn sm pri" data-a="rlPlay">${ic('play')} شغّل</button>` : ''}</div>
        <div class="seg mt8">${[['fav', 'المفضّلون'], ['surah', 'كل القرّاء'], ['ayah', 'آية آية']].map(([k, l]) => `<button class="${L.tab === k ? 'on' : ''}" data-a="rlTab" data-v="${k}">${l}</button>`).join('')}</div>
        ${L.tab !== 'fav' ? `<input type="search" class="mt8" placeholder="ابحث باسم القارئ، مثل: العمادي" data-i="rlQ" value="${esc(L.q)}">` : ''}
        <div id="rl-body" class="mt8"></div></div><div class="sp"></div>`;
      body();
    });
  };
  let qt;
  Chg.rlQ = el => { L.q = el.value; clearTimeout(qt); qt = setTimeout(body, 250); };
  Act.rlTab = el => { L.tab = el.dataset.v; UI.refresh(); };
  Act.rlRetry = () => { loading = null; body(); };
  Act.rlPlay = () => { const r = L.ranges; UI.pop(); Player.play(r); };
  const ensure = id => { if (isSurah(id) && !meta(id)) { const x = find(id); if (x) remember(id, x.r, x.m); } return !isSurah(id) || !!meta(id); };
  Act.recSel = el => {
    const id = el.dataset.id; if (!ensure(id)) return;
    select(id); UI.toast('القارئ: ' + name(id) + (isSurah(id) ? ' — تُشغَّل السور كاملة' : ''));
    if (L.ranges) { const r = L.ranges; UI.pop(); Player.play(r); } else UI.refresh();
  };
  Act.recFav = el => { const id = el.dataset.id; if (!ensure(id)) return; toggleFav(id); UI.refresh(); };
  Act.recDl = el => { const id = el.dataset.id; if (!ensure(id)) return; select(id); Downloads.open(); };
  Act.reciterPick = () => open(null);
  return { isSurah, name, sub, avail, url, remote, local, folder, has, meta, open, catalog, select, isFav, toggleFav, SUGGEST };
})();

const Player = (() => {
  const au = new Audio(); au.preload = 'auto';
  // items: {g} ayah units, or {s} surah units for whole-surah reciters
  let list = [], i = 0, rep = 0, loops = 0, opts = null, on = false, gapT = null, fails = 0, rec = '';
  const unitName = u => (u.s != null ? 'سورة ' + Q.SU[u.s].name : F.ayahRef(u.g));
  const cur = () => (on && list[i] && list[i].g != null ? list[i].g : -1);
  const emit = () => document.dispatchEvent(new CustomEvent('playerayah', { detail: cur() }));
  const dock = () => {
    let d = $('#play-dock');
    if (!on) { if (d) d.remove(); return; }
    if (!d) { d = document.createElement('div'); d.id = 'play-dock'; d.className = 'dockbar'; $('#dock').appendChild(d); }
    d.innerHTML = `<button class="ib" data-a="playToggle">${ic(au.paused && !gapT ? 'play' : 'pause')}</button><div class="grow" data-a="reciterPick"><b>${unitName(list[i])}</b><small>${esc(Reciters.name(rec))} · ${num(i + 1)}/${num(list.length)}${opts.each > 1 ? ` · تكرار ${num(rep + 1)}/${num(opts.each)}` : ''}${opts.loop > 1 ? ` · دورة ${num(loops + 1)}/${num(opts.loop)}` : ''}</small></div><button class="ib" data-a="playPrev">${ic('prev')}</button><button class="ib" data-a="playNext">${ic('next')}</button><button class="ib" data-a="playStop">${ic('x')}</button>`;
  };
  const load = () => { au.src = Reciters.url(rec, list[i]); au.play().catch(() => {}); dock(); emit(); };
  const advance = () => {
    rep++;
    if (rep < opts.each) return load();
    rep = 0; i++;
    if (i >= list.length) { loops++; i = 0; if (loops >= opts.loop) return stop(true); }
    load();
  };
  au.addEventListener('ended', () => {
    fails = 0;
    if (opts.gap && list[i].g != null) { const ms = (au.duration || 3) * 1000 * opts.gap; gapT = setTimeout(() => { gapT = null; advance(); }, ms); dock(); }
    else advance();
  });
  au.addEventListener('error', () => {
    if (!on || !au.getAttribute('src')) return;
    if (++fails >= 2) { stop(); UI.toast('تعذّر تشغيل التلاوة — تحقّق من اتصال الإنترنت أو نزّلها من «التنزيلات»'); } else advance();
  });
  au.addEventListener('play', dock); au.addEventListener('pause', dock);
  const build = ranges => {
    if (!Reciters.isSurah(rec)) return Q.expand(ranges).map(g => ({ g }));
    const ss = []; for (const [a, b] of ranges) for (let s = Q.surahOf[a]; s <= Q.surahOf[b]; s++) if (!ss.includes(s)) ss.push(s);
    return ss.filter(s => Reciters.avail(rec, s)).map(s => ({ s }));
  };
  const play = (ranges, o) => {
    if (Rec.active()) { UI.toast('أوقف التسجيل أولًا'); return; }
    const c = Store.S.cfg; rec = c.reciter;
    // a reciter recorded as whole surahs cannot give one ayah (it would stream the whole surah): use a verse-by-verse reciter then
    if (Reciters.isSurah(rec) && Q.expand(ranges).length < Q.SU[Q.surahOf[ranges[0][0]]].count) { rec = c.reciterAyah || 'Husary_64kbps'; if (!play.told) { play.told = 1; UI.toast('هذا القارئ مسجَّل سورًا كاملة، فاستُعمل «' + Reciters.name(rec) + '» (آية آية) لهذه الآية'); } }
    opts = Object.assign({ each: c.playRepeat || 1, loop: 1, gap: c.playGap || 0 }, o);
    list = build(ranges);
    if (!list.length) { UI.toast(Reciters.isSurah(rec) ? 'هذه السورة غير مسجّلة لهذا القارئ — اختر قارئًا آخر' : 'لا شيء للتشغيل'); return; }
    i = 0; rep = 0; loops = 0; fails = 0; on = true; clearTimeout(gapT); gapT = null;
    load();
  };
  const stop = finished => {
    on = false; clearTimeout(gapT); gapT = null; au.pause(); au.removeAttribute('src'); dock(); emit();
    if (finished === true) UI.toast('انتهى الاستماع');
  };
  Act.playToggle = () => { if (gapT) { clearTimeout(gapT); gapT = null; advance(); } else if (au.paused) au.play().catch(() => {}); else au.pause(); };
  Act.playStop = () => stop();
  Act.playNext = () => { clearTimeout(gapT); gapT = null; rep = 0; i = Math.min(i + 1, list.length - 1); load(); };
  Act.playPrev = () => { clearTimeout(gapT); gapT = null; rep = 0; i = Math.max(i - 1, 0); load(); };
  const restart = () => { // reciter changed while playing: restart with the same span
    if (!on) return;
    const span = list[i].g != null ? [[list[0].g, list[list.length - 1].g]] : list.map(u => Q.surahRange(u.s));
    stop(); play(span, opts);
  };
  const recName = () => Reciters.name(Store.S.cfg.reciter);
  return { play, stop, cur, recName, restart, get on() { return on; } };
})();

const beep = () => {
  try {
    const C = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(t => {
      const o = C.createOscillator(), g = C.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(C.destination);
      g.gain.setValueAtTime(0.25, C.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, C.currentTime + t + 0.3);
      o.start(C.currentTime + t); o.stop(C.currentTime + t + 0.3);
    });
  } catch (e) {}
};
