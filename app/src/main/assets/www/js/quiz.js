'use strict';
/* ===== "Which method suits me?" — a short questionnaire that ranks every method; the user chooses ===== */
const Quiz = (() => {
  // each option: label + effects { method: points } + reasons { method: text } + settings hints
  const QS = [
    { id: 'goal', q: 'ما هدفك الآن؟', o: [
      { t: 'أبدأ حفظًا جديدًا أو أكمل ما بدأت', p: { husoon: 2, sabaq: 2, takrar: 2, srs: 2, turkish: 2, koro: 1, loh: 1, tathbeet: -4 } },
      { t: 'أثبّت ما أتممت حفظه ولا أريد جديدًا الآن', p: { tathbeet: 6, srs: 1, husoon: -2, sabaq: -2, takrar: -2 }, r: { tathbeet: 'هدفك تثبيت المحفوظ لا الزيادة' } },
    ] },
    { id: 'have', q: 'كم تحفظ من القرآن حاليًا؟', o: [
      { t: 'لا شيء أو قليل جدًا', p: { husoon: 1, takrar: 1, tathbeet: -3 } },
      { t: 'أقل من ٥ أجزاء', p: { husoon: 1, sabaq: 1, takrar: 1 } },
      { t: 'من ٥ إلى ٢٠ جزءًا', p: { husoon: 2, sabaq: 1, srs: 1 }, r: { husoon: 'محفوظك كبير ويحتاج مراجعة بعيدة منتظمة' } },
      { t: 'أكثر من ٢٠ جزءًا أو القرآن كاملًا', p: { tathbeet: 3, husoon: 1, srs: 1 }, r: { tathbeet: 'محفوظك قريب من الختم، وتثبيته أولى' } },
    ] },
    { id: 'speed', q: 'كم تحتاج لتحفظ وجهًا (صفحة) واحدًا؟', o: [
      { t: 'أقل من ٢٠ دقيقة — أحفظ بسهولة', p: { husoon: 1, srs: 2, sabaq: 1 }, amt: 2, r: { srs: 'تحفظ بسهولة، فيكفيك تكرار متباعد قصير' } },
      { t: 'من ٢٠ إلى ٤٥ دقيقة', p: { husoon: 1, sabaq: 1, takrar: 1 }, amt: 1 },
      { t: 'أكثر من ٤٥ دقيقة — أحفظ بصعوبة', p: { takrar: 3, husoon: 1, srs: -1 }, amt: 0.5, r: { takrar: 'الحفظ يصعب عليك، والتكرار المنظّم للآية ثم الربط يسهّله' } },
    ] },
    { id: 'forget', q: 'إذا لم تراجع ما حفظته، متى تنساه؟', o: [
      { t: 'نادرًا ما أنسى', p: { srs: 2, sabaq: 1 }, near: 10 },
      { t: 'أنساه بعد أيام أو أسابيع', p: { husoon: 1, sabaq: 1, srs: 1 }, near: 20 },
      { t: 'أنسى بسرعة، أحيانًا في اليوم التالي', p: { husoon: 3, takrar: 2, srs: -1 }, near: 20, r: { husoon: 'تنسى بسرعة، والحصون تحيط الحفظ بتحضير ومراجعتين يوميًا', takrar: 'تنسى بسرعة، والتكرار الكثيف يرسّخ قبل الانتقال' } },
    ] },
    { id: 'time', q: 'كم من وقتك تستطيع أن تخصّص للقرآن يوميًا؟', o: [
      { t: 'أقل من نصف ساعة', p: { srs: 4, sabaq: 1, husoon: -3 }, cap: 0.5, r: { srs: 'وقتك قليل، والتكرار المتباعد يعطيك أقل ورد يحفظ المحفوظ' } },
      { t: 'من نصف ساعة إلى ساعة', p: { sabaq: 3, takrar: 2, srs: 1 }, cap: 1, r: { sabaq: 'وقتك متوسط، والسبق والسبقي والمنزل ثلاثية مركّزة تناسبه' } },
      { t: 'من ساعة إلى ساعتين', p: { husoon: 3, takrar: 1, sabaq: 1 }, cap: 2, r: { husoon: 'لديك وقت يكفي لأوراد الحصون الخمسة كلها' } },
      { t: 'أكثر من ساعتين', p: { husoon: 4 }, cap: 3, r: { husoon: 'وقتك واسع، والحصون الخمسة تستثمره كاملًا' } },
    ] },
    { id: 'regular', q: 'كيف هو انتظام يومك؟', o: [
      { t: 'منتظم، وأستطيع وردًا ثابتًا كل يوم', p: { husoon: 2, sabaq: 1, takrar: 1 } },
      { t: 'أغلب الأيام، مع انقطاع أحيانًا', p: { sabaq: 1, srs: 1, husoon: 1 } },
      { t: 'متقلّب ومشغول، أوقاتي تتغيّر كثيرًا', p: { srs: 4, husoon: -2 }, r: { srs: 'أوقاتك متقلّبة، والتكرار المتباعد يقدّم الأحوج للمراجعة كلما وجدت وقتًا' } },
    ] },
    { id: 'teacher', q: 'هل تحفظ مع شيخ أو في حلقة؟', o: [
      { t: 'نعم، أسمّع على شيخ بانتظام', p: { sabaq: 4, turkish: 3, koro: 2, loh: 2 }, r: { sabaq: 'تسمّع على شيخ، و«السبق والسبقي والمنزل» هي طريقة الحلقات نفسها' } },
      { t: 'أحيانًا', p: { sabaq: 1, husoon: 1 } },
      { t: 'لا، أحفظ وحدي', p: { husoon: 1, takrar: 1, srs: 1 } },
    ] },
    { id: 'style', q: 'ما الذي يعينك على الحفظ أكثر؟', o: [
      { t: 'النظر إلى صورة الصفحة', p: { husoon: 1, takrar: 1 }, tip: 'احفظ من مصحف واحد لا تغيّره، واستعن بالطبعات المصوّرة في التطبيق' },
      { t: 'الاستماع إلى قارئ متقن', p: { husoon: 2 }, listen: true, tip: 'فعّل ورد الاستماع واختر قارئًا آية آية لتكرار الآيات', r: { husoon: 'تحفظ بالسماع، وفي الحصن الأول ورد استماع يومي' } },
      { t: 'الترديد والتكرار بصوتي', p: { takrar: 3, koro: 3, loh: 1 }, tip: 'استعمل «جلسة التكرار والربط» والعدّاد', r: { takrar: 'تحفظ بالترديد، وهذه الطريقة مبنية عليه' } },
      { t: 'فهم المعنى أولًا', p: { husoon: 1, sabaq: 1 }, tip: 'اقرأ «الميسَّر» أو «المختصر» قبل حفظ المقطع، و«نظم الدرر» لربط الآيات' },
    ] },
  ];
  const IDS = ['husoon', 'sabaq', 'takrar', 'srs', 'turkish', 'koro', 'loh', 'tathbeet'];
  let ans = {}, step = 0, host = null;

  const result = () => {
    const sc = {}, why = {}, max = {};
    IDS.forEach(m => { sc[m] = 0; why[m] = []; max[m] = 0; });
    QS.forEach(q => {
      IDS.forEach(m => { max[m] += Math.max(0, ...q.o.map(o => (o.p[m] || 0))); });
      const o = q.o[ans[q.id]]; if (!o) return;
      IDS.forEach(m => { sc[m] += o.p[m] || 0; });
      if (o.r) for (const m in o.r) why[m].push(o.r[m]);
    });
    const ranked = IDS.map(m => ({ m, pct: Math.max(5, Math.min(99, Math.round(sc[m] / max[m] * 100))), why: why[m] })).sort((a, b) => b.pct - a.pct);
    // suggested settings
    const sp = QS[2].o[ans.speed] || {}, tm = QS[4].o[ans.time] || {}, fg = QS[3].o[ans.forget] || {}, st = QS[7].o[ans.style] || {};
    const amt = Math.max(0.25, Math.min(sp.amt || 1, tm.cap || 1));
    return { ranked, amt, near: fg.near || 20, listen: !!st.listen, tip: st.tip };
  };
  const AMT = { 0.25: 'ربع صفحة', 0.5: 'نصف صفحة', 1: 'صفحة', 2: 'صفحتان', 3: 'ثلاث صفحات' };

  const view = () => {
    if (step < QS.length) {
      const q = QS[step];
      return `<div class="prog"><i style="width:${step / QS.length * 100}%"></i></div>
        <p class="mut sm">سؤال ${num(step + 1)} من ${num(QS.length)}</p><h2 class="mt8">${q.q}</h2>
        <div class="col gap mt8">${q.o.map((o, i) => `<button class="mcard ${ans[q.id] === i ? 'on' : ''}" data-a="qzAns" data-i="${i}"><b>${o.t}</b></button>`).join('')}</div>
        ${step ? `<button class="btn grow mt8" data-a="qzBack">${ic('back')} السابق</button>` : ''}`;
    }
    const r = result(), best = r.ranked[0];
    return `<div class="card cele" style="margin:0">${ic('target')}<b>الأنسب لك غالبًا: ${Plan.METHODS[best.m].name}</b><p>هذه ترشيحات لا إلزام فيها؛ اقرأ الطرق كلها واختر ما يرتاح له قلبك.</p></div>
      <div class="card mt8"><h3>${ic('gear')} مقدار مقترح</h3><p>الحفظ اليومي: <b>${AMT[r.amt] || num(r.amt) + ' صفحة'}</b> · مراجعة القريب: <b>${num(r.near)} صفحة</b>${r.listen ? ' · مع ورد استماع يومي' : ''}</p>${r.tip ? `<p class="mut sm">${r.tip}</p>` : ''}<p class="mut sm">يُطبَّق هذا المقدار مع الطريقة التي تختارها، ويمكنك تعديله لاحقًا.</p></div>
      <p class="lbl">الطرق كلها مرتّبة بحسب مناسبتها لك</p>
      ${r.ranked.map((x, k) => { const M = Plan.METHODS[x.m]; return `<div class="mcard qzr ${k === 0 ? 'on' : ''}"><div class="row"><b class="grow">${M.name}</b><span class="tag">${num(x.pct)}٪</span></div>
        <div class="prog"><i style="width:${x.pct}%"></i></div><p>${M.desc}</p>${x.why.length ? `<ul class="tips">${x.why.map(w => `<li><span>${w}</span></li>`).join('')}</ul>` : ''}
        <button class="btn sm ${k === 0 ? 'pri' : ''}" data-a="qzPick" data-v="${x.m}">${Store.S.method === x.m ? 'خطتك الحالية — طبّق المقدار' : 'اختر هذه الطريقة'}</button></div>`; }).join('')}
      <div class="mcard qzr"><b>${Plan.METHODS.custom.name}</b><p>${Plan.METHODS.custom.desc}</p><button class="btn sm" data-a="qzPick" data-v="custom">اختر هذه الطريقة</button></div>
      <button class="btn grow mt8" data-a="qzRedo">${ic('refresh')} أعد الاختبار</button>`;
  };
  const draw = () => { if (host && host.isConnected) { host.innerHTML = view(); const v = $('#view'); if (v) v.scrollTop = 0; } };
  let onPick = null;
  Act.qzAns = el => { ans[QS[step].id] = +el.dataset.i; step++; draw(); };
  Act.qzBack = () => { step = Math.max(0, step - 1); draw(); };
  Act.qzRedo = () => { ans = {}; step = 0; draw(); };
  Act.qzPick = el => {
    const m = el.dataset.v, r = result();
    const apply = () => {
      if (Store.S.method !== m) Plan.applyMethod(m);
      const c = Store.S.cfg; c.newAmt = r.amt; c.nearPages = r.near; if (r.listen) c.tracks.listen = 1;
      Store.S.quiz = { at: Date.now(), best: r.ranked[0].m, ans };
      Store.save(); if (Store.S.setup) Plan.rebuild();
      UI.toast('اخترت: ' + Plan.METHODS[m].name);
      if (onPick) onPick(m);
    };
    if (Store.S.setup && Store.S.method !== m) UI.confirm(`الانتقال إلى «${Plan.METHODS[m].name}»؟ يبقى محفوظك وتقدّمك كما هو.`, 'انتقل', apply); else apply();
  };
  // render inside a container (used by onboarding) or as its own screen
  const mount = (el, pick) => { host = el; onPick = pick || null; if (Store.S.quiz && Store.S.quiz.ans && !Object.keys(ans).length) { ans = Object.assign({}, Store.S.quiz.ans); step = QS.length; } draw(); };
  const open = () => { UI.closeSheet(); ans = {}; step = 0; UI.push('أيّ طريقة تناسبني؟', root => { root.innerHTML = '<div class="pad" id="qz"></div><div class="sp"></div>'; mount($('#qz', root), () => UI.pop()); }); };
  Act.toolQuiz = open;
  Act.quizDismiss = () => { Store.S.ui.quizSeen = 1; Store.save(); UI.refresh(); };
  return { open, mount, reset: () => { ans = {}; step = 0; } };
})();
