'use strict';
/* ===== saved sessions: where a tasmee' or a repetition session stopped (the last 10), to continue from there ===== */
const Sess = (() => {
  const L = () => Store.S.sessions || (Store.S.sessions = []);
  // a session is saved again and again as it goes on (same id), so the newest place is always the one kept
  const put = s => {
    const l = L(), i = l.findIndex(x => x.id === s.id);
    if (i >= 0) l.splice(i, 1);
    l.unshift(Object.assign({}, s, { ts: Date.now() }));
    if (l.length > 10) l.length = 10;
    Store.save();
  };
  const drop = id => { Store.S.sessions = L().filter(x => x.id !== id); Store.save(); };
  const ago = ts => {
    const d = Math.floor((Date.now() - ts) / 86400000), m = Math.floor((Date.now() - ts) / 60000);
    return d >= 1 ? (d === 1 ? 'أمس' : `منذ ${num(d)} أيام`) : m >= 60 ? `منذ ${num(Math.floor(m / 60))} ساعة` : m >= 1 ? `منذ ${num(m)} دقيقة` : 'الآن';
  };
  const where = x => (x.type === 'rep' ? `${F.ayahRef(x.at != null ? x.at : x.g0)}` : F.ayahRef(x.g));
  // the list for a sheet: type is 'tasmee' or 'rep'
  const html = type => {
    const l = L().filter(x => x.type === type);
    if (!l.length) return '';
    return `<p class="lbl">${ic('clock')} جلسات سابقة — تابع من حيث توقفت</p><div class="col gap">${l.map(x => `<div class="sess row"><button class="grow" data-a="sessGo" data-id="${x.id}"><b translate="no">${esc(where(x))}</b><small class="mut">${esc(x.title)} · ${ago(x.ts)}${x.type === 'rep' ? ` · ${num(x.n + 1)}` : ''}</small></button><button class="ib sm" data-a="sessDel" data-id="${x.id}" aria-label="حذف">${ic('trash')}</button></div>`).join('')}</div>`;
  };
  Act.sessGo = el => { const x = L().find(y => y.id === el.dataset.id); if (x) Tasmee.resume(x); };
  Act.sessDel = el => { drop(el.dataset.id); el.closest('.sess').remove(); };
  return { put, drop, html, list: L };
})();
