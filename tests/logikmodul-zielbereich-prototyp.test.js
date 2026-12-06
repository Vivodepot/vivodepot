'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   LOGIKMODUL-ZIELBEREICH-PROTOTYP (Kandidat, 05.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Die Prüfung eines Logikmoduls fragt den Bereichskatalog ohne eigene
   Eigenschaft. Ein Modul mit dem Zielbereich `__proto__` oder `constructor`
   besteht sie darum. Wird danach ein Datensatz in das Depot zurückgelegt
   (`dokumentModulDatensatzUebernehmen`), schreibt der Setter in
   `data.sektoren['__proto__']`, also in den Prototyp aller Objekte.

   Gehalten wird: ein solches Modul gilt nicht als gültig, und das Zurücklegen
   schreibt nichts in Object.prototype oder an die Funktion Object. Auch der
   Setter selbst (`sektorFeldSetzen`) schreibt über solche Namen nicht dorthin,
   gleich wer ihn ruft: die Wand trägt die ganze Klasse. Ein Modul mit einem
   echten Bereich bleibt wirksam (Gegenprobe).
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const ZUSATZ = ['dokumentModulDatensatzUebernehmen', 'logikModulPruefen', 'akteurSelbstErklaeren', 'sektorFeldSetzen',
  'listenEintragHinzufuegen', 'urheberschaftAnhaengen', 'situationFeldSetzen',
  '_wizardZielAufloesbar'];
const MODUL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'dokumentmodul-rundweg-erfunden.json'), 'utf8'));

function kern() {
  const { V } = ladeKern({ zusatzBindungen: ZUSATZ });
  return { V, Z: V.__zusatz };
}
function akteur(V, Z) {
  if (typeof Z.akteurSelbstErklaeren === 'function') Z.akteurSelbstErklaeren('Test');
  else if (typeof V.akteurSelbstErklaeren === 'function') V.akteurSelbstErklaeren('Test');
}
function depot(modul) {
  return { schemaVersion: 31, sektoren: { advanceCare: {}, identity: {} }, menschen: [], mappe: [], dokumente: [],
    logikModule: [modul] };
}
// Das erfundene Modul, dessen eine Angabe in den Bereich `ziel` zeigt.
function modulMitZiel(ziel) {
  const m = JSON.parse(JSON.stringify(MODUL));
  m.id = 'prototyp-probe';
  m.datenSchema.zzWert = { typ: 'feld', sektor: ziel, feld: 'zzLogikProbe', sensibelErlaubt: true };
  m.abschnitte[0].bloecke.push({ typ: 'frageAntwortOderLuecke', feldId: 'zzWert', frage: 'Probe', luecke: '—' });
  return m;
}
// Der Kern läuft in einem eigenen Bereich (vm): sein Object.prototype ist nicht das dieser Datei. Gemessen wird am Prototyp
// eines Objekts aus dem Kern.
function kernProto(V) { return Object.getPrototypeOf(V.getData()); }
function aufraeumen(proto) {
  if (!proto) return;
  delete proto.zzLogikProbe;
  delete proto.constructor.zzLogikProbe;
}

test('[LOGIKMODUL-ZIELBEREICH-PROTOTYP·Gegenprobe] ein Modul mit echtem Bereich legt seinen Wert zurück', () => {
  const { V, Z } = kern();
  V.setData(depot(modulMitZiel('identity')));
  akteur(V, Z);
  const r = Z.dokumentModulDatensatzUebernehmen('prototyp-probe', { zzWert: 'gut' }, { herkunft: 'PDF Test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(V.getData().sektoren.identity.zzLogikProbe, 'gut');
});

for (const ziel of ['__proto__', 'constructor', 'prototype']) {
  test(`[LOGIKMODUL-ZIELBEREICH-PROTOTYP] die Modulprüfung weist den Zielbereich „${ziel}“ ab`, () => {
    const { Z } = kern();
    const g = Z.logikModulPruefen(modulMitZiel(ziel));
    assert.equal(g && g.gueltig, false, 'ein Modul mit Zielbereich ' + ziel + ' gilt als gültig');
  });

  test(`[LOGIKMODUL-ZIELBEREICH-PROTOTYP] das Zurücklegen über den Zielbereich „${ziel}“ schreibt nicht in Object`, () => {
    const { V, Z } = kern();
    let proto = null;
    try {
      V.setData(depot(modulMitZiel(ziel)));
      proto = kernProto(V);
      akteur(V, Z);
      try { Z.dokumentModulDatensatzUebernehmen('prototyp-probe', { zzWert: 'boese' }, { herkunft: 'PDF Test' }); } catch (_) { /* Wurf ist erlaubt */ }
      assert.equal(proto.zzLogikProbe, undefined, 'Object.prototype trägt einen Wert aus dem Datensatz');
      assert.equal(proto.constructor.zzLogikProbe, undefined, 'die Funktion Object trägt einen Wert aus dem Datensatz');
    } finally { aufraeumen(proto); }
  });
}

for (const ziel of ['__proto__', 'constructor', 'prototype']) {
  test(`[LOGIKMODUL-ZIELBEREICH-PROTOTYP·Setter] sektorFeldSetzen über den Bereich „${ziel}“ schreibt nicht in Object`, () => {
    const { V, Z } = kern();
    let proto = null;
    try {
      V.setData(depot(modulMitZiel('identity')));
      proto = kernProto(V);
      akteur(V, Z);
      try { Z.sektorFeldSetzen(ziel, 'zzLogikProbe', 'boese'); } catch (_) { /* Wurf ist erlaubt */ }
      assert.equal(proto.zzLogikProbe, undefined, 'Object.prototype trägt einen Wert aus dem Setter');
      assert.equal(proto.constructor.zzLogikProbe, undefined, 'die Funktion Object trägt einen Wert aus dem Setter');
    } finally { aufraeumen(proto); }
  });
}

/* Gegenlesung 05.12.: die Stempel-Senke (`urheberschaftAnhaengen`) lief in `listenEintragHinzufuegen` vor `_listeOder` — sie
   braucht dieselbe Wand, sonst landet die Stempelliste im Prototyp. */
for (const ziel of ['__proto__', 'constructor', 'prototype']) {
  test(`[LOGIKMODUL-ZIELBEREICH-PROTOTYP·Senke] listenEintragHinzufuegen und der Stempel über „${ziel}“ schreiben nicht in Object`, () => {
    const { V, Z } = kern();
    let proto = null;
    try {
      V.setData(depot(modulMitZiel('identity')));
      proto = kernProto(V);
      akteur(V, Z);
      assert.throws(() => Z.listenEintragHinzufuegen(ziel, 'zzLogikProbe', {}));
      assert.throws(() => Z.urheberschaftAnhaengen(ziel, 'zzLogikProbe', {}), /LOGIKMODUL-ZIELBEREICH-PROTOTYP/);
      assert.equal(proto.zzLogikProbe, undefined, 'Object.prototype trägt einen Wert aus dem Listenweg');
      assert.equal(proto.constructor.zzLogikProbe, undefined, 'die Funktion Object trägt einen Wert aus dem Listenweg');
    } finally { aufraeumen(proto); }
  });
}

/* Gegenlesung 05.12. (NIEDRIG, dieselbe Klasse): Unterfeld und Diskriminante werden beim Zurücklegen zu Zeilenschlüsseln. Sie gehen
   durch dieselbe Schlüsselprüfung; ein gewöhnliches Unterfeld bleibt gültig (Gegenprobe). */
function modulMitListenfeld(unterfeld, diskFeld) {
  const m = JSON.parse(JSON.stringify(MODUL));
  m.id = 'prototyp-probe';
  m.datenSchema.zzListe = { typ: 'listenfeld', sektor: 'advanceCare', feld: 'provisionInstruments',
    diskriminante: { feld: diskFeld, wert: 'will' }, unterfeld };
  return m;
}
test('[LOGIKMODUL-ZIELBEREICH-PROTOTYP·Zeile·Gegenprobe] ein gewöhnliches Unterfeld mit Diskriminante bleibt gültig', () => {
  const { Z } = kern();
  const g = Z.logikModulPruefen(modulMitListenfeld('form', 'instrument'));
  assert.equal(g && g.gueltig, true, JSON.stringify(g && g.verworfene));
});
for (const name of ['__proto__', 'constructor', 'prototype']) {
  test(`[LOGIKMODUL-ZIELBEREICH-PROTOTYP·Zeile] die Modulprüfung weist das Unterfeld „${name}“ ab`, () => {
    const { Z } = kern();
    const g = Z.logikModulPruefen(modulMitListenfeld(name, 'instrument'));
    assert.equal(g && g.gueltig, false, 'ein Modul mit Unterfeld ' + name + ' gilt als gültig');
  });
  test(`[LOGIKMODUL-ZIELBEREICH-PROTOTYP·Zeile] die Modulprüfung weist die Diskriminante „${name}“ ab`, () => {
    const { Z } = kern();
    const g = Z.logikModulPruefen(modulMitListenfeld('form', name));
    assert.equal(g && g.gueltig, false, 'ein Modul mit Diskriminante ' + name + ' gilt als gültig');
  });
}

/* Gegenlesung 05.12., Nachtrag: der Schreibweg der Situationen braucht dieselbe Wand. */
for (const name of ['__proto__', 'constructor', 'prototype']) {
  test(`[LOGIKMODUL-ZIELBEREICH-PROTOTYP·Situation] situationFeldSetzen über „${name}“ wirft und schreibt nicht in Object`, () => {
    const { V, Z } = kern();
    let proto = null;
    try {
      const d = depot(modulMitZiel('identity')); d.situationen = {};
      V.setData(d);
      proto = kernProto(V);
      akteur(V, Z);
      assert.throws(() => Z.situationFeldSetzen(name, 'zzLogikProbe', 'boese'), /LOGIKMODUL-ZIELBEREICH-PROTOTYP/);
      assert.throws(() => Z.situationFeldSetzen('zzSituation', name, 'boese'), /LOGIKMODUL-ZIELBEREICH-PROTOTYP/);
      assert.equal(proto.zzLogikProbe, undefined, 'Object.prototype trägt einen Wert aus dem Situationsweg');
      assert.equal(proto.constructor.zzLogikProbe, undefined, 'die Funktion Object trägt einen Wert aus dem Situationsweg');
    } finally { aufraeumen(proto); }
  });
}

/* Gegenlesung 05.12., Nachtrag: der Wizard-Einlass fragt den Situations- und Bereichsindex nur nach eigenen Einträgen. */
test('[LOGIKMODUL-ZIELBEREICH-PROTOTYP·Wizard·Gegenprobe] ein Wizard-Ziel auf einen echten Bereich ist auflösbar', () => {
  const { Z } = kern();
  assert.equal(Z._wizardZielAufloesbar({ sektor: 'identity' }), true);
});
for (const name of ['__proto__', 'constructor']) {
  test(`[LOGIKMODUL-ZIELBEREICH-PROTOTYP·Wizard] ein Wizard-Ziel „${name}“ ist weder als Situation noch als Bereich auflösbar`, () => {
    const { Z } = kern();
    assert.equal(Z._wizardZielAufloesbar({ situation: name }), false);
    assert.equal(Z._wizardZielAufloesbar({ sektor: name }), false);
  });
}
