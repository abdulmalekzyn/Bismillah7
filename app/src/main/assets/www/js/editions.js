'use strict';
/* ---------- mushaf editions: the built-in text (default) and optional page images ---------- */
const Editions = (() => {
  const BASE = 'https://raw.githubusercontent.com/QuranHub/quran-pages-images/main/';
  // layout 'madinah': the pages and lines of the King Fahd Complex printing (data/lines.js); 'classic': the older page index
  const LIST = [
    { id: 'text', layout: 'madinah', name: 'المصحف النصي — على طبعة مجمع الملك فهد', note: 'خفيف جدًّا: النص بخط الطبعة نفسها وفي أسطرها وصفحاتها، دون صور ولا زخارف. لا يحتاج تنزيلًا، ويدعم الإخفاء والتسميع وتحديد الآية.' },
    { id: 'flow', layout: 'classic', name: 'نص متدفّق قابل للتكبير', note: 'نص يملأ الشاشة وتكبّر خطه كما تشاء — مناسب لضعف النظر. ترقيم صفحاته للمصحف القديم.' },
    { id: 'kfgqpc/hafs-wasat', layout: 'madinah', ext: 'jpg', name: 'صور مصحف المدينة — مجمع الملك فهد (حفص)', mb: 75, dlmb: 180, pos: true, note: 'صور الطبعة بزخارفها. تُضغط بعد التنزيل إلى نحو ٤٠٪ من حجمها.' },
    { id: 'ayat/hafs', layout: 'classic', ext: 'png', name: 'صور مصحف المدينة — نسخة «آيات» (حفص)', mb: 45, dlmb: 60 },
    { id: 'ayat/tajweed', layout: 'classic', ext: 'png', name: 'صور مصحف التجويد الملوَّن (حفص)', mb: 50, dlmb: 75 },
    { id: 'kfgqpc/warsh', layout: 'classic', ext: 'jpg', name: 'صور مصحف المدينة برواية ورش — مجمع الملك فهد', mb: 90, dlmb: 220, other: true },
    { id: 'ayat/warsh', layout: 'classic', ext: 'png', name: 'صور مصحف ورش — نسخة «آيات»', mb: 45, dlmb: 70, other: true },
  ];
  const get = id => LIST.find(e => e.id === id) || LIST[0];
  const isText = id => id === 'text' || id === 'flow';
  const p3 = p => String(p).padStart(3, '0');
  const dir = id => 'pages/' + id.replace(/\//g, '-');
  // on the phone the pages are stored as WebP (smaller); in a browser the original files are kept
  const native = () => !!(Native && Native.dlStart);
  const file = (e, p) => `${dir(e.id)}/${p3(p)}.webp`;
  const key = (id, p) => `pg/${id}/${p3(p)}`;
  const remote = (e, p) => `${BASE}${e.id}/${p}.${e.ext}`;
  const fetchPage = async (e, p) => { // browser fallback: keep pages in IndexedDB
    const r = await fetch(remote(e, p)); if (!r.ok) throw new Error('http ' + r.status);
    const b = await r.blob(); await Blobs.put(key(e.id, p), b); return b;
  };
  const urls = new Map();
  // the address of a page image: the stored copy if there is one, otherwise the network (when it may be used)
  const url = async (id, p) => {
    const e = get(id);
    if (native()) { if (Reciters.has(file(e, p))) return '/dl/' + file(e, p); if (!Net.auto()) return null; return remote(e, p); }
    const k = key(id, p);
    if (urls.has(k)) return urls.get(k);
    let b = await Blobs.get(k).catch(() => null);
    if (!b) { if (!Net.auto()) return null; b = await fetchPage(e, p); }
    const u = URL.createObjectURL(b); urls.set(k, u);
    if (urls.size > 8) { const first = urls.keys().next().value; URL.revokeObjectURL(urls.get(first)); urls.delete(first); }
    return u;
  };
  const count = async id => {
    if (native()) { try { return JSON.parse(Native.dirInfo(dir(id))).n; } catch (e) { return 0; } }
    return Blobs.keys(`pg/${id}/`).then(k => k.length).catch(() => 0);
  };
  const start = async (e, quiet) => {
    const jid = 'pg:' + e.id; if ((DL.get(jid) || {}).on) return;
    if ((await count(e.id)) >= 604) { if (!quiet) UI.toast('هذه الطبعة منزَّلة كاملة'); return; }
    if (native()) {
      // existing files are skipped; each page is re-encoded as a smaller WebP after it arrives
      const items = []; for (let p = 1; p <= 604; p++) items.push({ u: remote(e, p), p: file(e, p), x: 'webp' });
      DL.jobs[jid] = { label: e.name, total: 604, done: 0, fail: 0, on: true, quiet: !!quiet };
      Native.dlStart(jid, JSON.stringify(items));
    } else {
      const have = new Set(await Blobs.keys(`pg/${e.id}/`).catch(() => []));
      const items = []; for (let p = 1; p <= 604; p++) if (!have.has(key(e.id, p))) items.push(p);
      DL.run(jid, e.name, items, p => fetchPage(e, p), quiet);
    }
  };
  // quiet: started by the app itself (only on Wi-Fi, or when the user allowed mobile data)
  const download = (id, quiet) => {
    const e = get(id); if (!e.ext) return;
    if (quiet) { if (Net.auto()) start(e, true); return; }
    Net.ask(e.name, e.dlmb, () => start(e, false));
  };
  const remove = async id => {
    DL.stop('pg:' + id); if (native() && Native.dlCancel) Native.dlCancel('pg:' + id);
    if (native()) Native.deleteDir(dir(id));
    await Blobs.delPrefix(`pg/${id}/`).catch(() => {});
  };
  // choosing a page-image edition downloads it completely and removes the other image editions
  const select = async id => {
    const e = get(id); Store.S.ui.edition = e.id; Store.save();
    if (!e.ext) return;
    let freed = 0;
    for (const o of LIST) if (o.ext && o.id !== e.id && (await count(o.id)) > 0) { await remove(o.id); freed++; }
    if (freed) UI.toast('حُذفت الطبعة السابقة لتوفير المساحة');
    download(e.id, false);
  };
  // the first release downloaded the 180 MB JPEG edition by itself: free that space once
  const migrate = async () => {
    const ui = Store.S.ui; if ((ui.edVer || 0) >= 2) return;
    ui.edVer = 2;
    if (ui.edition !== 'text') {
      const had = native() ? (() => { try { return JSON.parse(Native.dirInfo('pages')).bytes; } catch (e) { return 0; } })() : 0;
      ui.edition = 'text';
      if (native() && Native.deleteDir) Native.deleteDir('pages');
      await Blobs.delPrefix('pg/').catch(() => {});
      if (had > 5e6) setTimeout(() => UI.toast(`حُرّرت مساحة ${F.size(had)}: صار المصحف الافتراضي نصيًّا خفيفًا`), 1500);
    }
    Store.save();
  };
  const layout = id => get(id).layout;
  const pageOf = (id, g) => (layout(id) === 'madinah' ? Lines.pageOf(g) : Q.pageOf[g]);
  const range = (id, p) => (layout(id) === 'madinah' ? Lines.range(p) : Q.pageRange(p));
  // ayah at a point (pixels of the 807×1205 scan) on page p, from the positions of the ayah-end markers
  const ayahAt = (p, x, y) => {
    if (!window.QPOS) return -1;
    const P = QPOS, LH = 70, line = v => Math.round((v - 92) / LH), [first, last] = Lines.range(p);
    const lp = Math.round((y - 92 - 12) / LH); // markers sit a little above-left of the ayah-number circle
    for (let g = first; g <= last; g++) { const lm = line(P.y[g]); if (lm > lp || (lm === lp && P.x[g] <= x + 18)) return g; }
    return last;
  };
  return { LIST, get, isText, layout, url, count, download, remove, select, migrate, pageOf, range, ayahAt, dir };
})();
