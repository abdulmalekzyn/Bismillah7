'use strict';
/* ===== search, tafsir, mushaf editions, downloads, khatma, user categories, pinch zoom ===== */

/* ---------- user-defined groups for notes and bookmarks ---------- */
const Cats = (() => {
  const S = () => Store.S;
  const TITLE = { notes: 'تقسيمات الملاحظات', marks: 'تقسيمات العلامات المرجعية' };
  const rename = (kind, from, to) => {
    const list = S().cats[kind], i = list.indexOf(from);
    if (i < 0 || !to || to === from) return;
    if (list.includes(to)) list.splice(i, 1); else list[i] = to; // renaming onto an existing name merges
    if (kind === 'notes') S().notes.forEach(n => { if (n.cat === from) n.cat = to; });
    else for (const g in S().marks) if (S().marks[g] === from) S().marks[g] = to;
  };
  const done = () => { Store.save(); document.dispatchEvent(new Event('catschange')); };
  const manage = kind => {
    const list = S().cats[kind];
    UI.sheet(`<h3>${TITLE[kind]}</h3><p class="mut sm">سمِّ التقسيمات كما تحب. تغيير الاسم ينتقل إلى كل ما بداخلها.</p>
      ${list.map((c, i) => `<div class="row"><input type="text" value="${esc(c)}" data-c="catRename" data-k="${kind}" data-i="${i}"><button class="ib sm" data-a="catDel" data-k="${kind}" data-i="${i}">${ic('trash')}</button></div>`).join('')}
      <div class="row"><input type="text" id="cat-new" placeholder="اسم تقسيمة جديدة"><button class="btn pri" data-a="catAdd" data-k="${kind}">${ic('plus')} أضف</button></div>
      <button class="btn grow" data-a="sheetClose">تم</button>`, () => UI.refresh());
  };
  Act.catsManage = el => manage(el.dataset.k);
  Chg.catRename = el => { const k = el.dataset.k; rename(k, S().cats[k][+el.dataset.i], el.value.trim()); done(); manage(k); };
  Act.catAdd = el => {
    const k = el.dataset.k, v = $('#cat-new').value.trim();
    if (!v) return;
    if (!S().cats[k].includes(v)) S().cats[k].push(v);
    done(); manage(k);
  };
  Act.catDel = el => {
    const k = el.dataset.k, name = S().cats[k][+el.dataset.i];
    const used = k === 'notes' ? S().notes.filter(n => n.cat === name).length : Object.values(S().marks).filter(v => v === name).length;
    const go = () => {
      S().cats[k].splice(+el.dataset.i, 1);
      if (k === 'marks') { for (const g in S().marks) if (S().marks[g] === name) delete S().marks[g]; }
      else { const fb = S().cats.notes[0] || 'عامة'; if (!S().cats.notes.length) S().cats.notes.push(fb); S().notes.forEach(n => { if (n.cat === name) n.cat = fb; }); }
      done(); manage(k);
    };
    if (!used) return go();
    UI.confirm(k === 'marks' ? `حذف «${name}» مع علاماتها (${num(used)})؟` : `حذف «${name}»؟ ستنتقل ملاحظاتها (${num(used)}) إلى أول تقسيمة.`, 'حذف', go, true);
  };
  // choose a bookmark group for an ayah
  const pickMark = g => {
    const cur = S().marks[g];
    UI.sheet(`<h3>${ic('bookmark')} علامة مرجعية</h3><small class="mut">${F.ayahRef(g)}</small>
      <div class="col gap">${S().cats.marks.map(c => `<button class="chip wide ${c === cur ? 'on' : ''}" data-a="markSet" data-g="${g}" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="row"><input type="text" id="mk-new" placeholder="تقسيمة جديدة باسمك"><button class="btn pri" data-a="markNew" data-g="${g}">أضف</button></div>
      ${cur ? `<button class="btn danger grow" data-a="markSet" data-g="${g}" data-v="">إزالة العلامة</button>` : ''}`);
  };
  const setMark = (g, v) => { if (v) S().marks[g] = v; else delete S().marks[g]; Store.save(); UI.closeSheet(); UI.refresh(); UI.toast(v ? 'أُضيفت العلامة إلى «' + v + '»' : 'أُزيلت العلامة'); };
  Act.markSet = el => setMark(+el.dataset.g, el.dataset.v);
  Act.markNew = el => { const v = $('#mk-new').value.trim(); if (!v) return; if (!S().cats.marks.includes(v)) S().cats.marks.push(v); setMark(+el.dataset.g, v); };
  return { manage, pickMark };
})();

/* ---------- pinch zoom for a scrollable box ---------- */
const Zoom = {
  attach(box, target, onChange) {
    let scale = 1, d0 = 0, s0 = 1;
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const set = (s, cx, cy) => {
      s = Math.max(1, Math.min(5, s));
      const r = box.getBoundingClientRect();
      cx = cx == null ? r.width / 2 : cx - r.left; cy = cy == null ? r.height / 2 : cy - r.top;
      const sx = Math.abs(box.scrollLeft), fx = (sx + cx) / scale, fy = (box.scrollTop + cy) / scale;
      target.style.width = s * 100 + '%'; scale = s;
      const nx = fx * s - cx, rtl = getComputedStyle(box).direction === 'rtl';
      box.scrollLeft = rtl ? -nx : nx; box.scrollTop = fy * s - cy;
    };
    box.addEventListener('touchstart', e => { if (e.touches.length === 2) { d0 = dist(e.touches); s0 = scale; } }, { passive: true });
    box.addEventListener('touchmove', e => {
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault();
      set(s0 * dist(e.touches) / d0, (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
    }, { passive: false });
    box.addEventListener('touchend', e => { if (d0 && e.touches.length < 2) { d0 = 0; if (onChange) onChange(scale); } }, { passive: true });
    let lastTap = 0;
    box.addEventListener('click', e => { // double tap toggles zoom
      const n = Date.now();
      if (n - lastTap < 320) { set(scale > 1.2 ? 1 : 2.2, e.clientX, e.clientY); if (onChange) onChange(scale); lastTap = 0; } else lastTap = n;
    });
    return { get scale() { return scale; }, step(f) { set(scale * f); if (onChange) onChange(scale); } };
  },
};

/* ---------- generic download jobs (run inside the page) ---------- */
const DL = (() => {
  const jobs = {};
  const emit = id => document.dispatchEvent(new CustomEvent('dlchange', { detail: id }));
  const run = async (id, label, items, worker, quiet) => {
    if (jobs[id] && jobs[id].on) return;
    const j = jobs[id] = { label, total: items.length, done: 0, fail: 0, on: true, stop: false, quiet: !!quiet };
    let i = 0; emit(id);
    const next = async () => {
      while (i < items.length && !j.stop) {
        const it = items[i++];
        try { await worker(it); } catch (e) { j.fail++; }
        j.done++; emit(id);
      }
    };
    await Promise.all([next(), next(), next(), next()]);
    j.on = false; emit(id);
    if (!j.stop && !(j.quiet && j.fail)) UI.toast(j.fail ? `انتهى «${label}» مع تعذّر ${num(j.fail)} عنصر — أعد المحاولة لإكمالها` : `اكتمل تحميل «${label}»`);
  };
  const stop = id => { if (jobs[id]) jobs[id].stop = true; };
  // native jobs (audio) report through window.onDl
  window.onDl = (id, done, total, fail, fin) => {
    const j = jobs[id] || (jobs[id] = { label: id });
    Object.assign(j, { done, total, fail, on: !fin });
    emit(id);
    if (fin && !j.stop && !(j.quiet && fail)) UI.toast(fail ? `انتهى التحميل مع تعذّر ${num(fail)} ملف — أعد المحاولة لإكمالها` : (id.startsWith('pg:') ? `اكتمل تحميل «${j.label}»` : 'اكتمل تحميل التلاوة'));
  };
  const bar = id => {
    const j = jobs[id];
    if (!j || !j.on) return '';
    return `<div class="dlp"><div class="prog"><i style="width:${j.total ? j.done / j.total * 100 : 0}%"></i></div><div class="row"><small class="grow mut">${num(j.done)} / ${num(j.total)}${j.fail ? ' · تعذّر ' + num(j.fail) : ''}</small><button class="btn sm danger" data-a="dlStop" data-id="${esc(id)}">إيقاف</button></div></div>`;
  };
  Act.dlStop = el => { const id = el.dataset.id; stop(id); if (id.startsWith('au:') && Native && Native.dlCancel) Native.dlCancel(id); };
  return { run, stop, bar, jobs, get: id => jobs[id] };
})();

/* ---------- printed mushaf editions (page images) ---------- */
const Editions = (() => {
  const BASE = 'https://raw.githubusercontent.com/QuranHub/quran-pages-images/main/';
  const LIST = [
    { id: 'kfgqpc/hafs-wasat', ext: 'jpg', name: 'مصحف المدينة النبوية — مجمع الملك فهد (حفص)', mb: 180, pos: true, note: 'الطبعة الحديثة للمجمع؛ تختلف بداية ٢٥ صفحة عن الطبعة القديمة بآية أو آيتين' },
    { id: 'text', name: 'النص التفاعلي (خط حفص العثماني)', note: 'مدمج في التطبيق: يدعم الإخفاء والتسميع والتفسير تحت الآيات — لا يحتاج تنزيلًا' },
    { id: 'ayat/hafs', ext: 'png', name: 'مصحف المدينة — نسخة «آيات» (حفص)', mb: 60 },
    { id: 'ayat/tajweed', ext: 'png', name: 'مصحف التجويد الملوَّن (حفص)', mb: 75 },
    { id: 'kfgqpc/warsh', ext: 'jpg', name: 'مصحف المدينة برواية ورش — مجمع الملك فهد', mb: 220, other: true },
    { id: 'ayat/warsh', ext: 'png', name: 'مصحف ورش — نسخة «آيات»', mb: 70, other: true },
  ];
  const get = id => LIST.find(e => e.id === id) || LIST[0];
  const p3 = p => String(p).padStart(3, '0');
  const dir = id => 'pages/' + id.replace(/\//g, '-');
  const file = (e, p) => `${dir(e.id)}/${p3(p)}.${e.ext}`;
  const key = (id, p) => `pg/${id}/${p3(p)}`;
  const remote = (e, p) => `${BASE}${e.id}/${p}.${e.ext}`;
  const native = () => !!(Native && Native.dlStart);
  const fetchPage = async (e, p) => { // browser fallback: keep pages in IndexedDB
    const r = await fetch(remote(e, p)); if (!r.ok) throw new Error('http ' + r.status);
    const b = await r.blob(); await Blobs.put(key(e.id, p), b); return b;
  };
  const urls = new Map();
  const url = async (id, p) => {
    const e = get(id);
    if (native()) return Reciters.has(file(e, p)) ? '/dl/' + file(e, p) : remote(e, p); // <img> loads either
    const k = key(id, p);
    if (urls.has(k)) return urls.get(k);
    const b = (await Blobs.get(k).catch(() => null)) || await fetchPage(e, p);
    const u = URL.createObjectURL(b); urls.set(k, u);
    if (urls.size > 8) { const first = urls.keys().next().value; URL.revokeObjectURL(urls.get(first)); urls.delete(first); }
    return u;
  };
  const count = async id => {
    if (native()) { try { return JSON.parse(Native.dirInfo(dir(id))).n; } catch (e) { return 0; } }
    return Blobs.keys(`pg/${id}/`).then(k => k.length).catch(() => 0);
  };
  const download = async (id, quiet) => {
    const e = get(id); if (!e.ext) return;
    const jid = 'pg:' + id; if ((DL.get(jid) || {}).on) return;
    if ((await count(id)) >= 604) { if (!quiet) UI.toast('هذه الطبعة منزَّلة كاملة'); return; }
    if (native()) {
      const items = []; for (let p = 1; p <= 604; p++) items.push({ u: remote(e, p), p: file(e, p) }); // existing files are skipped
      DL.jobs[jid] = { label: e.name, total: 604, done: 0, fail: 0, on: true, quiet: !!quiet };
      Native.dlStart(jid, JSON.stringify(items));
    } else {
      const have = new Set(await Blobs.keys(`pg/${id}/`).catch(() => []));
      const items = []; for (let p = 1; p <= 604; p++) if (!have.has(key(id, p))) items.push(p);
      DL.run(jid, e.name, items, p => fetchPage(e, p), quiet);
    }
  };
  const remove = async id => {
    DL.stop('pg:' + id); if (native() && Native.dlCancel) Native.dlCancel('pg:' + id);
    if (native()) Native.deleteDir(dir(id));
    await Blobs.delPrefix(`pg/${id}/`).catch(() => {});
  };
  // choosing a printed edition downloads it completely and removes any other printed edition
  const select = async id => {
    const e = get(id); Store.S.ui.edition = e.id; Store.save();
    if (!e.ext) return;
    let freed = 0;
    for (const o of LIST) if (o.ext && o.id !== e.id && (await count(o.id)) > 0) { await remove(o.id); freed++; }
    if (freed) UI.toast('حُذفت الطبعة السابقة لتوفير المساحة');
    download(e.id, true);
  };
  // which image page holds ayah g (the KFGQPC scan is the newer printing — see build-positions.mjs)
  const pageOf = (id, g) => (get(id).pos && window.QPOS ? QPOS.pg[g] : Q.pageOf[g]);
  // ayah at a point (image pixel coords) on page p, from the end-marker positions
  const ayahAt = (p, x, y) => {
    if (!window.QPOS) return -1;
    const P = QPOS, LH = 70, line = v => Math.round((v - 92) / LH);
    let first = -1, last = -1;
    for (let g = 0; g < P.pg.length; g++) if (P.pg[g] === p) { if (first < 0) first = g; last = g; } else if (first >= 0) break;
    if (first < 0) return -1;
    const lp = Math.round((y - 92 - 12) / LH); // markers sit a little above-left of the ayah-number circle
    for (let g = first; g <= last; g++) { const lm = line(P.y[g]); if (lm > lp || (lm === lp && P.x[g] <= x + 18)) return g; }
    return last;
  };
  return { LIST, get, url, count, download, remove, select, pageOf, ayahAt, dir };
})();

/* ---------- tafsir ---------- */
const Tafsir = (() => {
  const BASE = 'https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/';
  // g: 'hifz' short tafsirs that help memorise, 'rabt' references that help link verses, 'lugha' words & grammar
  const LIST = [
    ['ar-tafsir-al-mukhtasar', 'المختصر في التفسير', 'hifz', 'مختصر واضح، يبدأ كل سورة بمقاصدها فيعين على تصوّر موضوعها'],
    ['ar-tafsir-muyassar', 'التفسير الميسَّر', 'hifz', 'معنى الآية بعبارة سهلة قصيرة — مناسب قبل الحفظ مباشرة'],
    ['ar-tafseer-al-saddi', 'تفسير السعدي', 'hifz', 'معانٍ وفوائد سلسة تقرّب الآية إلى القلب'],
    ['ar-tafsir-al-jalalayn', 'تفسير الجلالين', 'hifz', 'شرح موجز ملاصق للفظ الآية'],
    ['al-wajiz-wahidi', 'الوجيز للواحدي', 'hifz', 'من أوجز التفاسير وأقدمها'],
    ['al-muyassar-fi-al-gharib', 'الميسَّر في غريب القرآن', 'lugha', 'معاني الكلمات الغريبة في الآية — يمنع حفظ ما لا تفهم'],
    ['asseraj-fi-bayan-gharib-alquran', 'السراج في بيان غريب القرآن', 'lugha', 'معاني المفردات بإيجاز'],
    ['al-i-rab-al-muyassar', 'الإعراب الميسَّر', 'lugha', 'إعراب مبسّط يضبط حركات الكلمات'],
    ['nazam-al-durar-al-biqa-i', 'نظم الدرر في تناسب الآيات والسور (البقاعي)', 'rabt', 'أوسع كتاب في وجه اتصال كل آية بما قبلها — أصل في ربط الآيات'],
    ['ar-tafseer-tahrir-al-tanwir', 'التحرير والتنوير (ابن عاشور)', 'rabt', 'يعتني بالمناسبة بين الآيات ومقاصد السور'],
    ['ar-tafsir-ibn-kathir', 'تفسير ابن كثير', 'rabt', 'يفسّر القرآن بالقرآن فيربط الآية بنظائرها'],
    ['adwa-al-bayan', 'أضواء البيان (الشنقيطي)', 'rabt', 'تفسير القرآن بالقرآن — يجمع المواضع المتشابهة'],
    ['tadabbur-wa-amal', 'تدبّر وعمل', 'rabt', 'وقفات تدبّرية وعملية تثبّت المعنى'],
    ['ar-tafsir-al-tabari', 'تفسير الطبري', 'rabt', 'المرجع الأم بالمأثور'],
    ['ar-tafsir-al-baghawi', 'تفسير البغوي', 'rabt', 'تفسير بالمأثور متوسط الحجم'],
    ['ar-tafseer-al-qurtubi', 'تفسير القرطبي', 'rabt', 'الجامع لأحكام القرآن'],
    ['ar-tafsir-al-wasit', 'التفسير الوسيط (طنطاوي)', 'rabt', 'تفسير معاصر مفصّل'],
    ['fath-al-qadir-al-shawkani', 'فتح القدير (الشوكاني)', 'rabt', 'يجمع بين الرواية والدراية'],
    ['tafsir-ibn-al-jawzi', 'زاد المسير (ابن الجوزي)', 'rabt', 'يجمع الأقوال باختصار'],
    ['tafsir-ibn-uthaymeen', 'تفسير ابن عثيمين', 'rabt', 'فوائد مستنبطة من الآيات'],
  ];
  const GROUPS = [['hifz', 'تعين على الحفظ', 'قصيرة وسهلة، اقرأها قبل حفظ المقطع ليثبت بفهم'], ['lugha', 'المفردات والإعراب', 'لضبط معاني الكلمات وحركاتها'], ['rabt', 'مراجع تعين على الربط والفهم', 'لربط الآية بما قبلها وبنظائرها، وفهم مقاصد السورة']];
  const info = slug => LIST.find(t => t[0] === slug) || LIST[0];
  const name = slug => info(slug)[1];
  const SHORT = { 'nazam-al-durar-al-biqa-i': 'نظم الدرر', 'ar-tafseer-tahrir-al-tanwir': 'ابن عاشور', 'ar-tafsir-ibn-kathir': 'ابن كثير', 'adwa-al-bayan': 'أضواء البيان', 'ar-tafsir-al-mukhtasar': 'المختصر', 'ar-tafsir-muyassar': 'الميسَّر', 'ar-tafseer-al-saddi': 'السعدي', 'ar-tafsir-al-jalalayn': 'الجلالين', 'al-muyassar-fi-al-gharib': 'غريب القرآن', 'asseraj-fi-bayan-gharib-alquran': 'السراج', 'al-i-rab-al-muyassar': 'الإعراب' };
  const short = slug => SHORT[slug] || name(slug).split(' (')[0].replace('تفسير ', '');
  const key = (slug, s) => `tf/${slug}/${String(s + 1).padStart(3, '0')}`;
  const clean = t => String(t || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\(p-[\d٠-٩]+\)/g, '').trim(); // drop printed-page markers
  const fetchSurah = async (slug, s) => {
    const r = await fetch(`${BASE}${slug}/${s + 1}.json`); if (!r.ok) throw new Error('http ' + r.status);
    const raw = await r.json(), arr = raw.ayahs || raw, out = new Array(Q.SU[s].count).fill('');
    for (const x of arr) if (x && x.ayah >= 1 && x.ayah <= out.length) out[x.ayah - 1] = clean(x.text);
    await Blobs.put(key(slug, s), out); return out;
  };
  const surah = async (slug, s) => (await Blobs.get(key(slug, s)).catch(() => null)) || fetchSurah(slug, s);
  // text for one ayah; grouped ayahs are explained with an earlier one
  const ayah = async (slug, g) => {
    const r = Q.ref(g), arr = await surah(slug, r.s);
    let a = r.a - 1; while (a > 0 && !arr[a]) a--;
    return { txt: arr[a] || '', from: a + 1, same: a === r.a - 1 };
  };
  const count = slug => Blobs.keys(`tf/${slug}/`).then(k => k.length).catch(() => 0);
  const download = async (slug, only, quiet) => {
    const have = new Set(await Blobs.keys(`tf/${slug}/`).catch(() => []));
    const items = []; for (let s = 0; s < 114; s++) if ((only == null || only === s) && !have.has(key(slug, s))) items.push(s);
    if (!items.length) { if (!quiet) UI.toast('محمّل من قبل'); return; }
    DL.run('tf:' + slug, name(slug), items, s => fetchSurah(slug, s), quiet);
  };
  const remove = slug => Blobs.delPrefix(`tf/${slug}/`);
  // every tafsir the user picks is kept complete on the device (deleted only by the user)
  const tried = new Set();
  const ensure = async slug => {
    if (!slug || tried.has(slug) || (DL.get('tf:' + slug) || {}).on) return;
    tried.add(slug);
    if ((await count(slug)) < 114) download(slug, null, true);
  };
  const choose = slug => { Store.S.ui.tafsir = slug; Store.save(); ensure(slug); };
  const paras = t => t.split(/\n+/).map(p => `<p>${esc(p)}</p>`).join('');

  /* quick picker: tap an ayah → choose a tafsir */
  const picker = (g, here) => { // here: already on the tafsir screen → update it instead of opening another
    const cur = Store.S.ui.tafsir;
    UI.sheet(`<h3>${ic('text')} اختر التفسير</h3><small class="mut">${F.ayahRef(g)}</small>
      ${GROUPS.map(([k, t, d]) => `<p class="lbl">${t}</p><p class="mut sm" style="margin-top:-4px">${d}</p><div class="col gap">${LIST.filter(x => x[2] === k).map(([slug, n, , h]) => `<button class="mcard ${slug === cur ? 'on' : ''}" data-a="tfPickGo" data-v="${slug}" data-g="${g}" data-here="${here ? 1 : ''}"><b>${n}</b><p>${h}</p></button>`).join('')}</div>`).join('')}`);
  };
  Act.tfPickGo = el => { choose(el.dataset.v); UI.closeSheet(); if (el.dataset.here) UI.refresh(); else open(+el.dataset.g); };

  const V = { g: 0 };
  const body = async root => {
    const slug = Store.S.ui.tafsir, g = V.g, box = $('#tf-body', root); if (!box) return;
    box.innerHTML = '<p class="mut c">جارٍ التحميل…</p>';
    try {
      const x = await ayah(slug, g);
      if (V.g !== g || Store.S.ui.tafsir !== slug) return;
      box.innerHTML = x.txt ? `${x.same ? '' : `<p class="tag">تفسير هذه الآية مذكور مع الآية ${num(x.from)}</p>`}${paras(x.txt)}` : '<p class="mut c">لا يوجد تفسير لهذه الآية في هذا الكتاب.</p>';
    } catch (e) { box.innerHTML = `<div class="empty">${ic('download')}<b>تعذّر جلب التفسير</b><p>تحقّق من اتصال الإنترنت، أو نزّل هذا التفسير من «التنزيلات» ليعمل دون إنترنت.</p></div>`; }
  };
  const open = g => {
    V.g = g == null ? Q.pageRange(Mushaf.R.page)[0] : g;
    ensure(Store.S.ui.tafsir);
    UI.push('التفسير', root => {
      const t = info(Store.S.ui.tafsir), grp = GROUPS.find(x => x[0] === t[2]);
      root.innerHTML = `<div class="pad"><small class="mut">${F.ayahRef(V.g)} · صفحة ${num(Q.pageOf[V.g])}</small><p class="qprev">${W.ayah(V.g)}</p>${I18N.meaningHtml(V.g)}
        <button class="tfsel" data-a="tfPicker"><span class="tag">${grp[1]}</span><b class="grow">${t[1]}</b>${ic('list')}</button>
        <div class="chips mt8">${LIST.filter(x => x[2] === t[2]).slice(0, 5).map(([slug, n]) => `<button class="chip ${slug === t[0] ? 'on' : ''}" data-a="tfQuick" data-v="${slug}">${short(slug)}</button>`).join('')}</div>
        <div id="tf-dl">${DL.bar('tf:' + t[0])}</div>
        <div class="tfbody" id="tf-body" translate="no"></div>
        <div class="row gap mt8"><button class="btn grow" data-a="tfStep" data-v="-1">${ic('prev')} السابقة</button><button class="btn" data-a="tfNote" aria-label="ملاحظة">${ic('edit')}</button><button class="btn" data-a="tfGo" aria-label="المصحف">${ic('book')}</button><button class="btn grow" data-a="tfStep" data-v="1">التالية ${ic('next')}</button></div>
        <button class="btn grow mt8" data-a="tfPicker">${ic('list')} كل التفاسير</button></div><div class="sp"></div>`;
      body(root);
    });
  };
  Act.tfPicker = () => picker(V.g, true);
  Act.tfQuick = el => { choose(el.dataset.v); UI.refresh(); };
  Act.tfStep = el => { V.g = Math.max(0, Math.min(Q.N - 1, V.g + +el.dataset.v)); UI.render(); };
  Act.tfNote = () => Journal.editNote(null, V.g);
  Act.tfGo = () => Mushaf.open({ ranges: [[V.g, V.g]], title: 'آية التفسير' });
  Act.toolTafsir = () => open(null);
  document.addEventListener('dlchange', e => { const el = $('#tf-dl'); if (el && e.detail === 'tf:' + Store.S.ui.tafsir) el.innerHTML = DL.bar(e.detail); });
  return { LIST, GROUPS, name, info, open, picker, ayah, count, download, remove, ensure, choose };
})();

/* ---------- search (typed without tashkeel) ---------- */
const Search = (() => {
  let idx = null, loading = null, q = '';
  const load = () => loading || (loading = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'data/search.js';
    s.onload = () => { idx = window.QSEARCH_ARR = window.QSEARCH.split('\n'); window.QSEARCH = null; res(); }; s.onerror = e => { loading = null; rej(e); };
    document.head.appendChild(s);
  }));
  const find = query => {
    const n = bare(query); if (n.length < 2) return [];
    let out = []; for (let g = 0; g < idx.length; g++) if (idx[g].includes(n)) out.push(g);
    if (!out.length && n.includes(' ')) { const ws = n.split(' '); for (let g = 0; g < idx.length; g++) if (ws.every(w => idx[g].includes(w))) out.push(g); }
    return out;
  };
  const results = () => {
    const box = $('#sr-list'); if (!box) return;
    if (!idx) { box.innerHTML = '<p class="mut c">جارٍ تجهيز الفهرس…</p>'; load().then(results); return; }
    if (bare(q).length < 2) { box.innerHTML = '<p class="mut c">اكتب كلمة أو جزءًا من آية، ولا يلزم التشكيل ولا الهمزات.</p>'; return; }
    const r = find(q);
    box.innerHTML = `<p class="mut">${r.length ? `عدد الآيات: ${num(r.length)}${r.length > 150 ? ' — تُعرض أول ١٥٠' : ''}` : 'لا نتائج. جرّب كلمة أقصر أو رسمًا آخر.'}</p>` +
      r.slice(0, 150).map(g => `<article class="card mk" data-a="srOpen" data-g="${g}"><div class="row"><b class="grow">${F.ayahRef(g)}</b><small class="mut">ص ${num(Q.pageOf[g])} · الجزء ${num(Q.juzOf[g])}</small></div><p class="qline">${W.ayah(g)}</p>${I18N.meaningHtml(g)}</article>`).join('');
  };
  const open = () => UI.push('البحث في المصحف', root => {
    root.innerHTML = `<div class="pad"><input type="search" id="sr-q" placeholder="ابحث في القرآن…" data-i="srInput" value="${esc(q)}"><div id="sr-list" class="mt8"></div></div><div class="sp"></div>`;
    results(); if (!q) setTimeout(() => { const i = $('#sr-q'); if (i) i.focus(); }, 100);
  });
  let t;
  Chg.srInput = el => { q = el.value; clearTimeout(t); t = setTimeout(results, 220); };
  Act.srOpen = el => Mushaf.open({ ranges: [[+el.dataset.g, +el.dataset.g]], title: 'نتيجة البحث' });
  Act.toolSearch = open;
  return { open, load };
})();

/* ---------- recitation tilawa khatma ---------- */
const Khatma = (() => {
  const S = () => Store.S;
  const info = () => {
    const k = S().khatma; if (!k) return null;
    const today = DT.today(), elapsed = DT.num(today) - DT.num(k.start), left = 605 - k.page;
    const daysLeft = Math.max(1, k.days - elapsed), readToday = (k.log && k.log[today]) || 0;
    const quota = Math.max(1, Math.ceil((left + readToday) / daysLeft));
    return { k, left, daysLeft, readToday, quota, late: elapsed >= k.days, remainToday: Math.max(0, quota - readToday) };
  };
  const card = () => {
    const i = info(); if (!i) return '';
    return `<button class="method-chip" data-a="toolKhatma">${ic('book')}<span>ختمة التلاوة: <b>ص ${num(Math.min(i.k.page, 604))}</b> · ${i.remainToday ? `بقي من ورد اليوم ${num(i.remainToday)} ص` : 'أتممت ورد اليوم'}</span>${ic('next')}</button>`;
  };
  const advance = toPage => { // toPage = last page read
    const k = S().khatma; if (!k || toPage < k.page) return;
    const today = DT.today(); k.log = k.log || {};
    k.log[today] = (k.log[today] || 0) + (toPage - k.page + 1); k.page = toPage + 1;
    if (k.page > 604) {
      S().khatmaDone = (S().khatmaDone || 0) + 1; S().khatma = null; Store.save();
      UI.sheet(`<div class="cele" style="margin:0">${ic('award')}<b>ختمت القرآن تلاوةً، تقبّل الله منك</b><p>هذه ختمتك رقم ${num(S().khatmaDone)}. جدّد العهد وابدأ ختمة جديدة.</p></div><button class="btn pri grow" data-a="toolKhatma">ختمة جديدة</button>`);
      UI.vibrate([80, 60, 200]);
    } else { Store.save(); UI.toast(`سُجّلت قراءتك حتى صفحة ${num(toPage)}`); }
  };
  const screen = root => {
    const i = info();
    if (!i) {
      root.innerHTML = `<div class="pad"><div class="card quote" style="margin:0 0 12px"><p class="q-hadith">«اقرؤوا القرآن؛ فإنه يأتي يوم القيامة شفيعًا لأصحابه»</p><small>رواه مسلم</small></div>
        <h3>ابدأ ختمة تلاوة</h3><p class="mut">اختر المدة، ويقسّم التطبيق الورد اليومي ويعدّله تلقائيًا إن تقدّمت أو تأخّرت.</p>
        <p class="lbl">مدة الختمة</p>${W.chips('khDays', [[3, '٣ أيام'], [7, 'أسبوع'], [10, '١٠ أيام'], [15, '١٥ يومًا'], [30, 'شهر'], [60, 'شهران']], K.days)}
        <p class="mut c mt8">الورد اليومي ≈ ${num(Math.ceil(604 / K.days))} صفحة (${F.amount(604 / K.days)})</p>
        <label class="fld">البدء من صفحة<input type="number" id="kh-from" value="1" min="1" max="604" inputmode="numeric"></label>
        <button class="btn pri grow mt8" data-a="khStart">ابدأ الختمة</button>
        ${S().khatmaDone ? `<p class="c mut mt8">ختماتك السابقة: ${num(S().khatmaDone)}</p>` : ''}</div>`;
      return;
    }
    const k = i.k, p = Math.min(k.page, 604), r = Q.pageRange(p), end = Math.min(604, k.page + i.remainToday - 1);
    root.innerHTML = `<div class="pad col gap">
      <section class="card row gap">${W.ring((k.page - 1) / 604, 118, num(Math.round((k.page - 1) / 604 * 100)) + '٪', 'من الختمة')}
        <div class="grow col"><b class="big">${num(k.page - 1)} <small>/ ٦٠٤ صفحة</small></b><span class="mut">موضعك: ${F.ayahRef(r[0])} · الجزء ${num(Q.juzOf[r[0]])}</span>
        <span class="mut">${i.late ? 'انتهت المدة المحددة — أكمل على مهلك' : `بقي ${num(i.daysLeft)} يوم`}</span></div></section>
      <section class="card"><h3>ورد اليوم</h3>
        <p>${i.remainToday ? `من صفحة ${num(p)} إلى صفحة ${num(end)} — ${num(i.remainToday)} صفحة` : 'أتممت ورد اليوم، بارك الله فيك. يمكنك الاستزادة.'}</p>
        <p class="mut sm">قرأت اليوم ${num(i.readToday)} صفحة من ${num(i.quota)}.</p>
        <div class="prog mt8"><i style="width:${Math.min(100, i.readToday / i.quota * 100)}%"></i></div>
        <button class="btn pri grow" data-a="khRead">${ic('book')} تابع القراءة من صفحة ${num(p)}</button>
        <p class="mut sm c mt8">في المصحف اضغط «وصلت هنا» عند الصفحة التي انتهيت إليها.</p></section>
      <section class="card"><h3>تسجيل يدوي</h3><div class="row gap"><input type="number" id="kh-to" min="${p}" max="604" placeholder="قرأت حتى صفحة…" inputmode="numeric"><button class="btn pri" data-a="khSet">سجّل</button></div></section>
      <button class="btn danger" data-a="khCancel">إلغاء هذه الختمة</button>
      ${S().khatmaDone ? `<p class="c mut">ختماتك المكتملة: ${num(S().khatmaDone)}</p>` : ''}</div><div class="sp"></div>`;
  };
  const K = { days: 30 };
  Act.toolKhatma = () => { UI.closeSheet(); UI.push('ختمة التلاوة', screen); };
  Act.khDays = el => { K.days = +el.dataset.v; UI.refresh(); };
  Act.khStart = () => { const p = Math.max(1, Math.min(604, +$('#kh-from').value || 1)); S().khatma = { start: DT.today(), days: K.days, page: p, log: {} }; Store.save(); UI.refresh(); };
  Act.khRead = () => Mushaf.open({ page: Math.min(S().khatma.page, 604), khatma: true });
  Act.khSet = () => { const v = +$('#kh-to').value; if (v >= S().khatma.page && v <= 604) { advance(v); if (S().khatma) UI.refresh(); else UI.pop(); } else UI.toast('أدخل رقم صفحة بعد موضعك الحالي'); };
  Act.khCancel = () => UI.confirm('إلغاء الختمة الحالية؟', 'إلغاء الختمة', () => { S().khatma = null; Store.save(); UI.refresh(); }, true);
  return { card, info, advance };
})();

/* ---------- speech engine: pick one and test it ---------- */
const SrSetup = (() => {
  const S = () => Store.S;
  let heard = '', state = '', engine = '';
  const list = () => { try { return JSON.parse(Native.srEngineList()); } catch (e) { return []; } };
  const screen = root => {
    if (!(Native && Native.srEngineList)) { root.innerHTML = W.empty('mic', 'التسميع الآلي يعمل داخل تطبيق أندرويد', 'جرّبه بعد تثبيت التطبيق على الهاتف.'); return; }
    const es = list(), cur = S().cfg.srEngine || '';
    root.innerHTML = `<div class="pad col gap">
      <section class="card"><h3>${ic('mic')} محرك التعرّف على الكلام</h3>
        <p class="mut sm">يستعمل التسميع محرك التعرّف على الكلام في هاتفك. إن لم يعمل محرك فاختر غيره — في هواتف سامسونج قد يعمل «الإدخال الصوتي من سامسونج» حين لا يعمل محرك جوجل، والعكس.</p>
        ${es.length ? `<div class="col gap">${[{ id: '', name: 'تلقائي — جرّب المتاح حتى يعمل', def: false }].concat(es).map(e => `<button class="mcard ${e.id === cur ? 'on' : ''}" data-a="srPick" data-v="${esc(e.id)}"><b>${esc(e.name)}</b>${e.def ? '<p>محرك الهاتف الافتراضي</p>' : ''}</button>`).join('')}</div>`
          : `<div class="empty">${ic('mic')}<b>لا توجد خدمة تعرّف على الكلام على هذا الهاتف</b><p>ثبّت تطبيق Google من المتجر، أو فعّل الإدخال الصوتي من إعدادات الهاتف ← الإدارة العامة ← لوحة المفاتيح. ويبقى بوسعك «سمِّع وسجّل» دون محرك.</p></div>`}
      </section>
      ${es.length ? `<section class="card"><h3>${ic('target')} جرّب المحرك</h3>
        <p class="mut sm">اضغط «ابدأ» ثم اقرأ: <b translate="no">${esc(Q.A[0])}</b></p>
        <div class="srtest ${state}"><b id="sr-heard" translate="no">${heard ? esc(heard) : '—'}</b><small id="sr-state">${state === 'ok' ? 'يعمل المحرك' : state === 'run' ? 'أسمعك…' : state === 'err' ? 'لم يعمل هذا المحرك' : 'لم تبدأ التجربة بعد'}${engine ? ' · ' + esc(engine) : ''}</small></div>
        <div class="row gap"><button class="btn pri grow" data-a="srTest">${ic('mic')} ابدأ التجربة</button><button class="btn" data-a="srTestStop">${ic('stop')}</button></div></section>` : ''}
      <section class="card"><h3>إن لم يعمل أي محرك</h3><p class="mut sm">استعمل «سمِّع وسجّل»: يُخفى النص وتسجَّل تلاوتك، ثم تستمع إليها والنص أمامك فتكتشف أخطاءك بنفسك. وهو يعمل دون إنترنت ودون أي محرك.</p>
        <button class="btn grow" data-a="toolRecite">${ic('mic')} سمِّع وسجّل</button></section>
    </div><div class="sp"></div>`;
  };
  const open = () => { UI.closeSheet(); heard = ''; state = ''; engine = ''; UI.push('محرك التسميع', screen, () => stop()); };
  const upd = () => { const h = $('#sr-heard'), t = $('#sr-state'); if (!h) return; h.textContent = heard || '—'; t.textContent = (state === 'ok' ? 'يعمل المحرك' : state === 'run' ? 'أسمعك…' : state === 'err' ? 'لم يعمل هذا المحرك' : '') + (engine ? ' · ' + engine : ''); const b = $('.srtest'); if (b) b.className = 'srtest ' + state; };
  let on = false;
  window.onSrTest = (type, text) => {
    if (!on) return;
    if (type === 'engine') { engine = text; upd(); return; }
    if (type === 'partial' || type === 'final') { if (text) { heard = text; state = 'ok'; upd(); } return; }
    if (type === 'error') { state = text === 'perm' ? 'err' : 'err'; heard = { perm: 'لم يُسمح باستخدام الميكروفون', unavailable: 'لا توجد خدمة تعرّف على الكلام', engine: 'المحرك لا يستجيب', network: 'يحتاج اتصالًا بالإنترنت' }[text] || heard; on = false; upd(); }
  };
  const stop = () => { if (Native && Native.srStop && on) Native.srStop(); on = false; if (window.__srReal) { window.onSr = window.__srReal; window.__srReal = null; } state = state === 'run' ? '' : state; upd(); };
  Act.srSetup = open;
  Act.srPick = el => { S().cfg.srEngine = el.dataset.v; Store.save(); heard = ''; state = ''; engine = ''; UI.refresh(); };
  Act.srTest = () => {
    if (!(Native && Native.srStart)) return;
    if (Tasmee.on) Tasmee.stop();
    if (window.onSr !== window.onSrTest) window.__srReal = window.onSr;
    window.onSr = window.onSrTest;
    on = true; heard = ''; state = 'run'; engine = ''; upd();
    Native.srStart('ar-SA', S().cfg.srEngine || '');
  };
  Act.srTestStop = () => stop();
  return { open };
})();

/* ---------- downloads screen ---------- */
const Downloads = (() => {
  const A = { kind: 'surah', n: 0 };
  const S = () => Store.S;
  const MEANING_BY = { en: 'Saheeh International (Umm Muhammad)', tr: 'Diyanet İşleri', id: 'Kemenag — وزارة الشؤون الدينية', ur: 'أبو الأعلى المودودي', fr: 'Muhammad Hamidullah' };
  const audioInfo = rec => { try { return Native && Native.dirInfo ? JSON.parse(Native.dirInfo('audio/' + Reciters.folder(rec))) : null; } catch (e) { return null; } };
  const units = rec => { // what the chosen scope means for this reciter
    if (Reciters.isSurah(rec)) {
      let ss = [];
      if (A.kind === 'surah') ss = [A.n];
      else if (A.kind === 'juz') { const [a, b] = Q.juzRange(A.n + 1); for (let s = Q.surahOf[a]; s <= Q.surahOf[b]; s++) ss.push(s); }
      else for (let s = 0; s < 114; s++) ss.push(s);
      return ss.filter(s => Reciters.avail(rec, s)).map(s => ({ s }));
    }
    const r = A.kind === 'surah' ? Q.surahRange(A.n) : A.kind === 'juz' ? Q.juzRange(A.n + 1) : [0, Q.N - 1];
    const out = []; for (let g = r[0]; g <= r[1]; g++) out.push({ g }); return out;
  };
  const audioHtml = () => {
    const rec = S().cfg.reciter;
    if (!(Native && Native.dlStart)) return '<p class="mut">تنزيل التلاوات يعمل داخل تطبيق أندرويد.</p>';
    const inf = audioInfo(rec) || { n: 0, bytes: 0 }, surahType = Reciters.isSurah(rec);
    const opts = A.kind === 'surah' ? Q.SU.map((s, i) => `<option value="${i}" ${i === A.n ? 'selected' : ''} ${Reciters.avail(rec, i) ? '' : 'disabled'}>${num(i + 1)}. ${esc(F.surah(i))}${Reciters.avail(rec, i) ? '' : ' (غير مسجّلة)'}</option>`).join('')
      : A.kind === 'juz' ? Array.from({ length: 30 }, (_, i) => `<option value="${i}" ${i === A.n ? 'selected' : ''}>الجزء ${num(i + 1)}</option>`).join('') : '';
    return `<button class="tfsel" data-a="reciterPick"><span class="tic">${ic('headphones')}</span><span class="grow"><b style="display:block">${esc(Reciters.name(rec))}</b><small class="mut">${esc(Reciters.sub(rec))} — اضغط لتغيير القارئ</small></span>${ic('list')}</button>
      <p class="lbl">ماذا تنزّل؟</p>${W.chips('dlKind', [['surah', 'سورة'], ['juz', 'جزء'], ['all', 'القرآن كاملًا']], A.kind)}
      ${opts ? `<select class="mt8" data-c="dlNum">${opts}</select>` : `<p class="mut sm mt8">القرآن كاملًا ${surahType ? '١١٤ ملفًا' : '٦٢٣٦ ملفًا'} وقد يتجاوز حجمه ${surahType ? '٥٠٠ ميغابايت' : '١ غيغابايت'}؛ يُفضَّل اتصال Wi‑Fi وإبقاء التطبيق مفتوحًا.</p>`}
      ${surahType && A.kind === 'juz' ? '<p class="mut sm">هذا القارئ مسجَّل سورًا كاملة، فتُنزَّل السور التي يقع فيها الجزء.</p>' : ''}
      <button class="btn pri grow mt8" data-a="dlAudio">${ic('download')} نزّل التلاوة</button><div id="dl-au">${DL.bar('au:' + rec)}</div>
      <p class="mut sm mt8">المنزَّل لهذا القارئ: ${num(inf.n)} ملف (${F.size(inf.bytes)}). ما نُزّل يُشغَّل تلقائيًا دون إنترنت.</p>
      ${inf.n ? `<div class="row gap"><button class="btn sm grow" data-a="dlExport">${ic('folder')} احفظ نسخة في ذاكرة الهاتف</button><button class="btn sm danger" data-a="dlAudioDel">${ic('trash')} حذف</button></div><div id="dl-ex"></div>` : ''}`;
  };
  const row = (kind, id, title, sub, n, total) => `<div class="trow"><div class="row"><div class="grow"><b>${title}</b><small class="mut" style="display:block">${sub}${n ? ` · المنزَّل ${num(n)}/${num(total)}` : ''}</small></div>
    ${n >= total ? `<span class="tag">${ic('check')} كامل</span>` : `<button class="btn sm" data-a="dlGet" data-k="${kind}" data-id="${id}">${ic('download')}</button>`}
    ${n ? `<button class="ib sm" data-a="dlDel" data-k="${kind}" data-id="${id}">${ic('trash')}</button>` : ''}</div><div id="dl-${kind}-${id.replace(/\W/g, '_')}">${DL.bar(kind + ':' + id)}</div></div>`;
  let tab = 'audio';
  const screen = async root => {
    root.innerHTML = `<div class="pad"><div class="seg">${[['audio', 'التلاوات'], ['tf', 'التفاسير'], ['pg', 'الطبعات'], ['mean', 'ترجمة المعاني']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-a="dlTab" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="col gap mt8" id="dl-main"></div>
      <p class="mut sm c mt8">المصادر: التلاوات من EveryAyah.com وMP3Quran.net، والتفاسير من مستودع tafsir_api (بيانات quran.com وQUL)، وصور الصفحات من QuranHub.</p></div><div class="sp"></div>`;
    const m = $('#dl-main', root);
    if (tab === 'audio') { m.innerHTML = `<section class="card"><h3>${ic('headphones')} تنزيل التلاوات على الهاتف</h3><div id="dl-audio">${audioHtml()}</div></section>`; return; }
    if (tab === 'tf') {
      m.innerHTML = '<p class="mut">…</p>';
      const rows = await Promise.all(Tafsir.LIST.map(async ([sl, n, g]) => [g, row('tf', sl, n, 'تفسير', await Tafsir.count(sl), 114)]));
      if ($('#dl-main')) $('#dl-main').innerHTML = Tafsir.GROUPS.map(([k, t]) => `<section class="card"><h3>${t}</h3>${rows.filter(r => r[0] === k).map(r => r[1]).join('')}</section>`).join('') + '<p class="mut sm">الكتب المطوّلة كالطبري والقرطبي ونظم الدرر كبيرة الحجم.</p>';
      return;
    }
    if (tab === 'mean') {
      m.innerHTML = '<p class="mut">…</p>';
      const has = {}; for (const [c] of I18N.LANGS) if (I18N.EDITION[c]) has[c] = await I18N.hasMeaning(c);
      if (!$('#dl-main')) return;
      $('#dl-main').innerHTML = `<section class="card"><h3>${ic('text')} ترجمة معاني الآيات</h3>
        <p class="mut sm">تظهر تحت الآية حين تكون لغة التطبيق غير العربية. تُنزَّل مرة واحدة وتبقى على الجهاز (نحو ١ م.ب للغة).</p>
        ${I18N.LANGS.filter(([c]) => I18N.EDITION[c]).map(([c, n]) => `<div class="trow"><div class="row"><div class="grow"><b translate="no">${n}</b><small class="mut" style="display:block">${esc(MEANING_BY[c] || '')}</small></div>
          ${has[c] ? `<span class="tag">${ic('check')} منزَّلة</span><button class="ib sm" data-a="dlMeanDel" data-v="${c}">${ic('trash')}</button>` : `<button class="btn sm" data-a="dlMeanGet" data-v="${c}">${ic('download')}</button>`}</div></div>`).join('')}</section>`;
      return;
    }
    m.innerHTML = '<p class="mut">…</p>';
    const pg = await Promise.all(Editions.LIST.filter(e => e.ext).map(async e => row('pg', e.id, e.name, `≈ ${num(e.mb)} م.ب${e.other ? ' · ترقيم الصفحات قد يخالف خطة الحفظ' : ''}`, await Editions.count(e.id), 604)));
    if ($('#dl-main')) $('#dl-main').innerHTML = `<section class="card"><p class="mut sm">٦٠٤ صفحات مصوّرة لكل طبعة. اختر طبعة العرض من زر «العرض» في المصحف.</p>${pg.join('')}</section>`;
  };
  const open = () => { UI.closeSheet(); tab = 'audio'; UI.push('التنزيلات', screen); };
  Act.toolDownloads = open;
  Act.dlTab = el => { tab = el.dataset.v; UI.refresh(); };
  Act.dlMeanGet = async el => {
    const c = el.dataset.v, was = I18N.lang;
    UI.toast('جارٍ تنزيل ترجمة المعاني…');
    I18N.set(c); const m = await I18N.loadMeaning(); I18N.set(was);
    UI.toast(m ? 'نُزّلت ترجمة المعاني' : 'تعذّر التنزيل — تحقّق من الإنترنت');
    if (UI.depth) UI.refresh();
  };
  Act.dlMeanDel = el => UI.confirm('حذف ترجمة المعاني لهذه اللغة من الجهاز؟', 'حذف', async () => { await I18N.removeMeaning(el.dataset.v); UI.refresh(); }, true);
    Act.dlGet = el => { if (el.dataset.k === 'tf') Tafsir.download(el.dataset.id); else Editions.download(el.dataset.id); };
  Act.dlDel = el => UI.confirm('حذف هذا المحتوى المنزَّل من الجهاز؟', 'حذف', async () => { DL.stop(el.dataset.k + ':' + el.dataset.id); await (el.dataset.k === 'tf' ? Tafsir.remove(el.dataset.id) : Editions.remove(el.dataset.id)); UI.refresh(); }, true);
  const redraw = () => { const el = $('#dl-audio'); if (el) el.innerHTML = audioHtml(); };
  Act.dlKind = el => { A.kind = el.dataset.v; A.n = 0; if (A.kind === 'surah') { const rec = S().cfg.reciter; while (A.n < 113 && !Reciters.avail(rec, A.n)) A.n++; } redraw(); };
  Chg.dlNum = el => { A.n = +el.value; };
  Act.dlAudio = () => {
    const rec = S().cfg.reciter, us = units(rec);
    if (!us.length) { UI.toast('لا توجد ملفات مسجّلة لهذا الاختيار'); return; }
    const items = us.map(u => ({ u: Reciters.remote(rec, u), p: Reciters.local(rec, u) }));
    const go = () => { const id = 'au:' + rec; DL.jobs[id] = { label: Reciters.name(rec), total: items.length, done: 0, fail: 0, on: true }; Native.dlStart(id, JSON.stringify(items)); redraw(); };
    if (A.kind === 'all') UI.confirm('تنزيل القرآن كاملًا بصوت هذا القارئ؟ الحجم كبير ويستغرق وقتًا.', 'ابدأ التنزيل', go); else go();
  };
  Act.dlAudioDel = () => UI.confirm('حذف كل التلاوات المنزَّلة لهذا القارئ من التطبيق؟', 'حذف', () => { Native.deleteDir('audio/' + Reciters.folder(S().cfg.reciter)); redraw(); }, true);
  Act.dlExport = () => {
    if (!(Native && Native.exportDir)) return;
    const rec = S().cfg.reciter;
    UI.confirm(`نسخ تلاوات «${Reciters.name(rec)}» المنزَّلة إلى مجلد الموسيقى في الهاتف (Music/حصون الحفظ) لتستمع إليها بأي مشغّل؟`, 'انسخ', () => {
      if (!Native.exportDir('audio/' + Reciters.folder(rec), Reciters.name(rec))) UI.toast('النسخ إلى ذاكرة الهاتف يتطلب أندرويد ١٠ فأحدث');
    });
  };
  window.onExport = (done, total, fin) => {
    const el = $('#dl-ex'); if (el) el.innerHTML = fin ? '' : `<div class="dlp"><div class="prog"><i style="width:${total ? done / total * 100 : 0}%"></i></div><small class="mut">نسخ ${num(done)} / ${num(total)}</small></div>`;
    if (fin) UI.toast(`نُسخ ${num(done)} ملف إلى Music/حصون الحفظ`);
  };
  document.addEventListener('dlchange', e => {
    const id = e.detail, j = DL.get(id), kind = id.slice(0, 2), rest = id.slice(3);
    if (kind === 'au') { const el = $('#dl-au'); if (el) { if (j.on) el.innerHTML = DL.bar(id); else redraw(); } return; }
    const el = $(`#dl-${kind}-${rest.replace(/\W/g, '_')}`);
    if (el) { if (j.on) el.innerHTML = DL.bar(id); else if (UI.depth) UI.refresh(); }
  });
  // listening sheet (from the mushaf / player bar)
  const reciterSheet = ranges => {
    const c = S().cfg, surahType = Reciters.isSurah(c.reciter);
    UI.sheet(`<h3>${ic('headphones')} الاستماع</h3>
      <button class="tfsel" data-a="rpLib"><span class="tic">${ic('headphones')}</span><span class="grow"><b style="display:block">${esc(Reciters.name(c.reciter))}</b><small class="mut">${esc(Reciters.sub(c.reciter))} — اضغط لاختيار قارئ آخر</small></span>${ic('list')}</button>
      ${(c.favRec || []).length ? `<div class="chips">${c.favRec.slice(0, 8).map(id => `<button class="chip ${id === c.reciter ? 'on' : ''}" data-a="rpFav" data-id="${esc(id)}">${esc(Reciters.name(id))}</button>`).join('')}</div>` : ''}
      ${surahType ? '<p class="mut sm">هذا القارئ يُشغَّل سورةً كاملة.</p>' : `<p class="lbl">تكرار كل آية</p>${W.chips('rpEach', [[1, 'مرة'], [2, '٢'], [3, '٣'], [5, '٥'], [10, '١٠']], c.playRepeat)}`}
      ${ranges ? `<button class="btn pri grow" data-a="rpPlay">${ic('play')} شغّل — ${F.ranges(ranges)}</button>` : `<button class="btn pri grow" data-a="sheetClose">تم</button>`}
      <button class="btn grow" data-a="toolDownloads">${ic('download')} تنزيل التلاوات على الهاتف</button>`);
    Act.rpPlay = () => { UI.closeSheet(); Player.play(ranges); };
    Act.rpEach = el => { c.playRepeat = +el.dataset.v; Store.save(); reciterSheet(ranges); };
    Act.rpFav = el => { Reciters.select(el.dataset.id); reciterSheet(ranges); };
    Act.rpLib = () => Reciters.open(ranges);
  };
  return { reciterSheet, open };
})();
