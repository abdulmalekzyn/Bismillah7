'use strict';
/* ---------- network policy: nothing is fetched over mobile data unless the user allows it ---------- */
const Net = (() => {
  let pending = null;
  // 'wifi' (unmetered), 'cell' (mobile or metered) or 'none'
  const type = () => { try { return Native && Native.netType ? Native.netType() : (navigator.onLine === false ? 'none' : 'wifi'); } catch (e) { return 'wifi'; } };
  const always = () => (Store.S.cfg.dataMode || 'wifi') === 'always';
  // may the app load things by itself (downloads it starts on its own)?
  const auto = () => type() === 'wifi' || always();
  const online = () => type() !== 'none';
  // run go() when it is fine to use the connection; on mobile data ask first
  const ask = (what, mb, go) => {
    const t = type();
    if (t === 'none') { UI.toast('لا يوجد اتصال بالإنترنت'); return false; }
    if (auto()) { go(); return true; }
    pending = go;
    UI.sheet(`<h3>${ic('download')} بيانات الجوال</h3>
      <p>أنت غير متصل بشبكة واي فاي. «<span translate="no">${esc(what)}</span>» ${mb ? `يستهلك نحو ${num(mb)} م.ب من باقتك.` : 'يستهلك من باقة الإنترنت.'}</p>
      <div class="col gap"><button class="btn pri" data-a="netOnce">نعم، هذه المرة فقط</button><button class="btn" data-a="netAlways">نعم، وأسمح بالبيانات دائمًا</button><button class="btn" data-a="sheetClose">لا، أنتظر الواي فاي</button></div>`);
    return false;
  };
  Act.netOnce = () => { UI.closeSheet(); const f = pending; pending = null; if (f) f(); };
  Act.netAlways = () => { Store.S.cfg.dataMode = 'always'; Store.save(); Act.netOnce(); };
  return { type, auto, online, ask };
})();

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

