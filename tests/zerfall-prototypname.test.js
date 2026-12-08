'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   ZERFALL-BEREICH-PROTOTYP (HOCH, Selbst-Einlass, Ladeweg, 05.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   `_zerfallZusammensetzen` (Zerfall-Leser-Block, in Kern und Lese-App
   zeichengleich) setzt die entschlüsselten Einheiten eines Fachs zusammen. Die
   Namen der Einheiten kommen aus der Datei; wer ein Fach baut, kennt sein
   Passwort. Ein Name `__proto__.x` (oder `__proto__` in der Liste `sektoren`)
   fand mit `if (!d.sektoren[b]) d.sektoren[b] = {}` den GEERBTEN Prototyp vor und
   schrieb `x` nach `Object.prototype`. `constructor.x` schrieb an die Funktion
   `Object`; der Name `__proto__` allein tauschte den Prototyp des Ergebnisses.

   Gehalten wird, in Kern UND Lese-App: kein Name aus `Object.prototype` wird
   Schlüssel, nichts landet in einem geerbten Objekt, gewöhnliche Einheiten
   kommen unverändert an.
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const SEITEN = [['Kern', () => ladeKern().V], ['Lese-App', () => ladeLesen().V]];

/* Object.prototype der Ergebnis-Welt (die Datei läuft in eigenem Kontext): der Prototyp des Ergebnisses selbst. */
const protoVon = (d) => Object.getPrototypeOf(d);

for (const [seite, lade] of SEITEN) {
  test('[ZERFALL-BEREICH-PROTOTYP·Gegenprobe] ' + seite + ': gewöhnliche Einheiten kommen unverändert an', () => {
    const d = lade()._zerfallZusammensetzen([
      { name: 'sektoren', wert: ['identity', 'health'] },
      { name: 'identity.givenName', wert: 'Ada' },
      { name: 'schemaVersion', wert: 7 },
    ]);
    assert.equal(d.sektoren.identity.givenName, 'Ada');
    assert.equal(typeof d.sektoren.health, 'object');
    assert.equal(d.schemaVersion, 7);
    assert.equal(typeof d.sektoren.hasOwnProperty, 'function', 'd.sektoren muss ein gewöhnliches Objekt bleiben');
  });

  test('[ZERFALL-BEREICH-PROTOTYP] ' + seite + ': „__proto__.x“ schreibt nicht in den Prototyp', () => {
    const d = lade()._zerfallZusammensetzen([{ name: '__proto__.zzVerschmutzt', wert: 'boese' }]);
    const proto = protoVon(d);
    try {
      assert.equal(proto.zzVerschmutzt, undefined, 'Object.prototype trägt den Wert aus der Datei');
      assert.equal(Object.prototype.hasOwnProperty.call(d.sektoren, '__proto__'), false);
    } finally { delete proto.zzVerschmutzt; }
  });

  test('[ZERFALL-BEREICH-PROTOTYP] ' + seite + ': „__proto__“ in der Liste sektoren legt nichts an', () => {
    const d = lade()._zerfallZusammensetzen([
      { name: 'sektoren', wert: ['__proto__', 'constructor'] },
      { name: '__proto__.zzListe', wert: 'boese' },
    ]);
    const proto = protoVon(d);
    try {
      assert.equal(proto.zzListe, undefined, 'Object.prototype trägt den Wert aus der Datei');
      assert.deepEqual(Object.keys(d.sektoren), [], 'ein Prototyp-Name wurde Bereich');
    } finally { delete proto.zzListe; }
  });

  test('[ZERFALL-BEREICH-PROTOTYP] ' + seite + ': „constructor.x“ schreibt nicht an die Funktion Object', () => {
    const d = lade()._zerfallZusammensetzen([{ name: 'constructor.zzStatisch', wert: 'boese' }]);
    const ctor = protoVon(d).constructor;
    try {
      assert.equal(ctor.zzStatisch, undefined, 'Object trägt den Wert aus der Datei');
    } finally { delete ctor.zzStatisch; }
  });

  test('[ZERFALL-BEREICH-PROTOTYP] ' + seite + ': der Name „__proto__“ allein tauscht den Prototyp nicht', () => {
    const d = lade()._zerfallZusammensetzen([{ name: '__proto__', wert: { zzGetauscht: 'boese' } }]);
    assert.equal(d.zzGetauscht, undefined, 'das Ergebnis erbt aus der Datei');
  });

  test('[ZERFALL-BEREICH-PROTOTYP] ' + seite + ': „identity.__proto__“ tauscht den Prototyp des Bereichs nicht', () => {
    const d = lade()._zerfallZusammensetzen([
      { name: 'identity.givenName', wert: 'Ada' },
      { name: 'identity.__proto__', wert: { zzBereich: 'boese' } },
    ]);
    assert.equal(d.sektoren.identity.givenName, 'Ada');
    assert.equal(d.sektoren.identity.zzBereich, undefined, 'der Bereich erbt aus der Datei');
  });
}
