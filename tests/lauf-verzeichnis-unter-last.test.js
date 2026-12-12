'use strict';
/* Ein Laufverzeichnis wird auch unter Last geräumt, ohne den Lauf rot zu machen (11.12.2026): tools/lib/temp-aufraeumen.js.
   Ein Pick-Hook wurde bei hoher Last zweimal rot mit ENOTEMPTY beim Räumen seines Laufverzeichnisses, ohne rotes
   Probenergebnis: ein ausklingendes Kind schrieb noch hinein. Die Wahl von rm ist einspritzbar; das falsche rm bildet Node nach
   (mit maxRetries hält die Wiederholung den Schreiber aus, ohne sie bleibt ENOTEMPTY).
   1. laufVerzeichnisRaeumen ruft rm mit Wiederholungen und meldet true.
   2. Rot-Beweis: derselbe Aufruf ohne Wiederholungen scheitert an ENOTEMPTY — die Wiederholung trägt 1.
   3. Bleibt nach den Wiederholungen ein Rest, wirft das Räumen nicht und meldet false; der Rest bleibt für verwaisteLaeufeRaeumen.
   4. Andere Fehler als ENOTEMPTY, EBUSY, EPERM werfen weiter. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const T = require('../tools/lib/temp-aufraeumen.js');

const enotempty = () => Object.assign(new Error('ENOTEMPTY: directory not empty, rmdir'), { code: 'ENOTEMPTY' });
// Wie Node unter einem noch schreibenden Kind: ohne Wiederholung ENOTEMPTY, mit maxRetries geräumt.
const rmWieNode = (aufrufe) => (dir, opt) => { aufrufe.push(opt); if (!(opt && opt.maxRetries > 0)) throw enotempty(); };

test('[Laufverzeichnis·Last] laufVerzeichnisRaeumen räumt mit Wiederholungen', () => {
  const aufrufe = [];
  assert.equal(T.laufVerzeichnisRaeumen('/gibt/es/nicht', 'linux', rmWieNode(aufrufe)), true);
  assert.equal(aufrufe.length, 1);
  assert.ok(aufrufe[0].maxRetries > 0 && aufrufe[0].retryDelay > 0, 'Wiederholungen gesetzt');
  assert.equal(aufrufe[0].recursive, true);
  assert.equal(aufrufe[0].force, true);
});

test('[Laufverzeichnis·Last·Rot-Beweis] ohne Wiederholungen bleibt ENOTEMPTY', () => {
  assert.throws(() => rmWieNode([])('/gibt/es/nicht', { recursive: true, force: true }), { code: 'ENOTEMPTY' });
});

test('[Laufverzeichnis·Last·Rest] ein Rest nach den Wiederholungen wirft nicht', () => {
  const alt = process.stderr.write; let meldung = '';
  process.stderr.write = (s) => { meldung += s; return true; };
  try {
    for (const code of ['ENOTEMPTY', 'EBUSY', 'EPERM']) {
      const r = T.laufVerzeichnisRaeumen('/x', 'linux', () => { throw Object.assign(new Error(code), { code }); });
      assert.equal(r, false, code);
    }
  } finally { process.stderr.write = alt; }
  assert.match(meldung, /verwaisteLaeufeRaeumen/);
});

test('[Laufverzeichnis·Last·Andere] andere Fehler werfen weiter', () => {
  assert.throws(() => T.laufVerzeichnisRaeumen('/x', 'linux', () => { throw Object.assign(new Error('EIO'), { code: 'EIO' }); }), { code: 'EIO' });
});

