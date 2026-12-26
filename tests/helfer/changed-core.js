'use strict';
/* The core with one rule replaced, loaded like the real one, for a red proof: the probe must notice that the rule is gone.
   `rule` stands in the core exactly once, otherwise the red proof would prove nothing. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
function changedCore(rule, instead, load) {
  const { gefuelltLesen } = require('../../tools/lib/ab-werk-listen.js');
  const text = gefuelltLesen(path.join(__dirname, '..', '..', 'vivodepot.html'));
  assert.equal(text.split(rule).length, 2, 'the rule stands in the core exactly once: ' + rule);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'changed-core-'));
  try {
    fs.writeFileSync(path.join(folder, 'vivodepot.html'), text.split(rule).join(instead));
    return load({ htmlPfad: path.join(folder, 'vivodepot.html'), backen: true });
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}
module.exports = { changedCore };
