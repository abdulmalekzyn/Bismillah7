// Runs every test file in this folder (or the ones named): node tools/e2e/run.js [name…]
const fs = require('fs');
const path = require('path');
(async () => {
  const names = process.argv.slice(2), files = fs.readdirSync(__dirname).filter(f => /^t-.*\.js$/.test(f) && (!names.length || names.some(n => f.includes(n)))).sort();
  let failed = 0;
  for (const f of files) {
    console.log('\n' + f);
    try { failed += await require(path.join(__dirname, f))(); } catch (e) { failed++; console.log('  FAIL', e.message.split('\n')[0]); }
  }
  console.log(failed ? `\n${failed} failure(s)` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
