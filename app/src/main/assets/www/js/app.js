'use strict';
/* ===== background jobs after start ===== */
const Startup = {
  done: false,
  run() {
    if (this.done || !Store.S.setup) return; this.done = true;
    const ui = Store.S.ui;
    if (!ui.edInit) { ui.edInit = 1; ui.edition = 'text'; Store.save(); } // default: the light text mushaf set in the lines of the King Fahd Complex printing
    if (!ui.tsmV) { ui.tsmV = 1; Store.S.cfg.tsmStrict = true; Store.save(); } // tasmee': not passing a mistake is the default
    Editions.migrate(); // frees the page images the first versions downloaded by themselves
    setTimeout(() => {
      const e = Editions.get(ui.edition); if (e.ext) Editions.download(e.id, true); // completes (or resumes) a chosen printed edition (Wi-Fi only unless allowed)
      Tafsir.ensure('ar-tafsir-muyassar'); // the default tafsir stays on the device (Wi-Fi only); any other one is downloaded when the user asks
      I18N.ensureMeaning(); // the meanings of the ayahs in the interface language
    }, 2500);
  },
};
/* ===== bootstrap ===== */
(() => {
  Store.init();
  I18N.init();
  UI.theme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', UI.theme);
  Settings.start();
  Startup.run();
  // a new day may begin while the app stays open
  let lastDay = DT.today();
  const tick = () => {
    if (DT.today() !== lastDay && Store.S.setup) { lastDay = DT.today(); if (UI.tab === 'today' && !UI.depth) UI.render(); }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) Store.flush(); else tick(); });
  setInterval(tick, 60000);
  window.addEventListener('pagehide', () => Store.flush());
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
