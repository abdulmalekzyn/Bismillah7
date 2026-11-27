'use strict';
/* ===== the khatma of recitation: a reading plan through the whole mushaf ===== */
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
      <section class="card row gap">${W.ring((k.page - 1) / 604, 118, num2((k.page - 1) / 604 * 100) + '٪', 'من الختمة')}
        <div class="grow col"><b class="big">${num(k.page - 1)} <small>/ ٦٠٤ صفحة</small></b><span class="mut">موضعك: ${F.ayahRef(r[0])} · الجزء ${num(Q.juzOf[r[0]])}</span>
        <span class="mut">${i.late ? 'انتهت المدة المحددة — أكمل على مهلك' : `بقي ${num(i.daysLeft)} يوم`}</span></div></section>
      <section class="card"><h3>ورد اليوم</h3>
        <p>${i.remainToday ? `من صفحة ${num(p)} إلى صفحة ${num(end)} — ${num(i.remainToday)} صفحة` : 'أتممت ورد اليوم، بارك الله فيك. يمكنك الاستزادة.'}</p>
        <p class="mut sm">قرأت اليوم ${num(i.readToday)} صفحة من ${num(i.quota)}.</p>
        <div class="prog mt8"><i style="width:${Math.min(100, i.readToday / i.quota * 100)}%"></i></div>
        <button class="btn pri grow" data-a="khRead">${ic('book')} تابع القراءة من صفحة ${num(p)}</button>
        <p class="mut sm c mt8">في المصحف اضغط علامة ✓ في الشريط العلوي عند الصفحة التي انتهيت إليها.</p></section>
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
