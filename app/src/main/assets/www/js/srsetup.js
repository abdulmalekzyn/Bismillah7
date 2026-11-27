'use strict';
/* ===== the speech engine for tasmee': pick one and test it ===== */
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
