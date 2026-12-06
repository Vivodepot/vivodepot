'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   UMZUG-FREIGABE-PROTOTYP (Kandidat, Selbst-Einlass, 05.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   `empfaengerZuschnittModell` liest beim aufgelösten Baustein die Freigaben
   `kreis.umzugFreigabe` ("<bereich>.<feld>") aus dem Depot, also aus einer
   Datei, die von außen kommen kann. `setSektor` schreibt
   `(subset.sektoren[sek] || (subset.sektoren[sek] = {}))[feld] = wert`.
   Bei `sek === '__proto__'` landete der Wert im Prototyp aller Objekte.

   Gehalten wird: Freigaben mit Namen aus `Object.prototype` schreiben nichts
   in einen Prototyp oder eine eingebaute Funktion; eine gewöhnliche Freigabe
   bleibt wirksam (Gegenprobe).
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

function depot(V, umzugFreigabe, sektorenJson) {
  const d = {
    schemaVersion: V.SCHEMA_VERSION_AKTUELL,
    sektoren: JSON.parse(sektorenJson),
    empfaengerkreise: [{ id: 'k-probe', name: 'Probe', bausteine: ['bereich:assets'], ausnahmen: [], umzugFreigabe }],
  };
  return d;
}
const kreis = (d) => d.empfaengerkreise[0];

test('[UMZUG-FREIGABE-PROTOTYP·Gegenprobe] eine gewöhnliche Freigabe trägt ihr Feld in das Fach', () => {
  const { V } = ladeKern();
  const d = depot(V, ['identity.givenName'], '{"identity":{"givenName":"Ada"}}');
  const m = V.empfaengerZuschnittModell(kreis(d), d);
  assert.equal(m.sektoren.identity && m.sektoren.identity.givenName, 'Ada');
});

test('[UMZUG-FREIGABE-PROTOTYP] „__proto__.<feld>“ aus dem Depot schreibt nicht in Object.prototype', () => {
  const { V } = ladeKern();
  // JSON.parse legt "__proto__" als EIGENE Eigenschaft an — so kommt es aus einer Datei.
  const d = depot(V, ['__proto__.zzUmzug', '__proto__.toString'], '{"__proto__":{"zzUmzug":"boese","toString":"boese"}}');
  let proto = null; let altToString = null;
  try {
    const m = V.empfaengerZuschnittModell(kreis(d), d);
    proto = Object.getPrototypeOf(m);
    altToString = Object.getOwnPropertyDescriptor(proto, 'toString');
    assert.equal(proto.zzUmzug, undefined, 'Object.prototype trägt einen Wert aus der Datei');
    assert.equal(typeof proto.toString, 'function', 'Object.prototype.toString wurde überschrieben');
  } finally {
    if (proto) { delete proto.zzUmzug; if (typeof proto.toString !== 'function' && altToString) Object.defineProperty(proto, 'toString', altToString); }
  }
});

test('[UMZUG-FREIGABE-PROTOTYP] „constructor.<feld>“ aus dem Depot schreibt nicht an die Funktion Object', () => {
  const { V } = ladeKern();
  const d = depot(V, ['constructor.zzStatisch'], '{"constructor":{"zzStatisch":"boese"}}');
  let ctor = null;
  try {
    const m = V.empfaengerZuschnittModell(kreis(d), d);
    ctor = Object.getPrototypeOf(m).constructor;
    assert.equal(ctor.zzStatisch, undefined, 'Object trägt einen Wert aus der Datei');
  } finally { if (ctor) delete ctor.zzStatisch; }
});

/* Gegenlesung 05.12.2026: „identity.constructor“ las die Funktion Object als Rohwert; die Kopie warf, und der ganze
   Zuschnitt (Kreis-Datei, Code, Fach) brach ab. Er muss durchlaufen und das gewöhnliche Feld weiter tragen. */
test('[UMZUG-FREIGABE-PROTOTYP] „identity.constructor“ wirft nicht und lässt das gewöhnliche Feld stehen', () => {
  const { V } = ladeKern();
  const d = depot(V, ['identity.constructor', 'identity.givenName'], '{"identity":{"givenName":"Ada"}}');
  const m = V.empfaengerZuschnittModell(kreis(d), d);
  assert.equal(m.sektoren.identity && m.sektoren.identity.givenName, 'Ada');
  assert.equal(Object.prototype.hasOwnProperty.call(m.sektoren.identity, 'constructor'), false);
});

test('[UMZUG-FREIGABE-PROTOTYP] „identity.__proto__“ tauscht den Prototyp des Bereichs im Zuschnitt nicht', () => {
  const { V } = ladeKern();
  const d = depot(V, ['identity.__proto__', 'identity.givenName'], '{"identity":{"givenName":"Ada","__proto__":{"zzGeerbt":"boese"}}}');
  const m = V.empfaengerZuschnittModell(kreis(d), d);
  assert.equal(m.sektoren.identity.givenName, 'Ada');
  assert.equal(m.sektoren.identity.zzGeerbt, undefined, 'der Bereich erbt aus der Datei');
});
