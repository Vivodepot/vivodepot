'use strict';
/* Der Import schluckt einen abweichenden Wert in einem belegten Feld nicht still (31.10.2026, Erhebung „Additives Mergen“).
   Zwei Stellen in `importAnwenden` füllen nur leere Felder und lassen einen ankommenden, abweichenden Wert ohne Spur fallen:
   - IMPORT-GATE-INSTRUMENT-SCHLUCKT: eine Instrument-Zeile aus einem Gate (b16-Import) trifft auf eine vorhandene Zeile desselben
     Instruments; ein anderer Ablageort aus der Quelle verschwindet, der Zähler `listen` zählt nur Gefülltes.
   - IMPORT-REGISTER-SCHLUCKT: eine Person des Registers mit bekannter id (Voll-Depot-JSON) trägt eine andere Telefonnummer; die
     Nummer der Quelle verschwindet, die Import-Vorschau zeigt das Register nicht.
   Verlangt ist: das Ergebnis von `importAnwenden` nennt den abweichenden Wert, und die Import-Vorschau zeigt ihn vor dem
   Übernehmen. Rot vor dem Fix (gemessen 31.10.2026 auf 64edb8158: beide Nennungs-Prüfungen rot, Gegenproben grün). Der Bestand bleibt dabei unangetastet (kein stilles Überschreiben). Die Gegenproben
   halten fest, dass ein gleicher Wert keine Meldung erzeugt und ein leeres Feld weiter gefüllt wird. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'import-merge-pw';
async function frischesDepot() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('B');
  return V;
}
const leererPlan = (teil) => Object.assign({ zeilen: [], listen: [], register: [], verworfeneFelder: [] }, teil);
const nennt = (erg, wert) => JSON.stringify(erg).includes(wert);

function mitPatientenverfuegung(V, ort) {
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'living-will', storageLocation: ort });
}
const patientenverfuegung = (V) => V.getData().sektoren.advanceCare.provisionInstruments.filter((r) => r && r.instrument === 'living-will');
const gateZeile = (ort) => ({ sektorId: 'advanceCare', feldId: 'provisionInstruments',
  eintraege: [{ instrument: 'living-will', storageLocation: ort, _ausGate: true }] });

test('[Import·Gate-Instrument] ein abweichender Ablageort aus einem Gate wird nicht still verworfen',
  async () => {
    const V = await frischesDepot();
    mitPatientenverfuegung(V, 'Schreibtisch, oberste Schublade');
    const erg = V.importAnwenden(leererPlan({ listen: [gateZeile('Bei der Hausärztin')] }), {});
    const zeilen = patientenverfuegung(V);
    assert.equal(zeilen.length, 1, 'eine Gate-Zeile ergibt keine zweite Patientenverfügung');
    assert.equal(zeilen[0].storageLocation, 'Schreibtisch, oberste Schublade', 'der Bestand bleibt stehen');
    assert.ok(nennt(erg, 'Bei der Hausärztin'), 'das Ergebnis nennt den abweichenden Ablageort: ' + JSON.stringify(erg));
  });

test('[Import·Gate-Instrument·Gegenprobe] ein gleicher Wert erzeugt keine Meldung, ein leeres Unterfeld wird gefüllt', async () => {
  const V = await frischesDepot();
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'living-will' });
  V.importAnwenden(leererPlan({ listen: [gateZeile('Bei der Hausärztin')] }), {});
  assert.equal(patientenverfuegung(V)[0].storageLocation, 'Bei der Hausärztin');
  const erg = V.importAnwenden(leererPlan({ listen: [gateZeile('Bei der Hausärztin')] }), {});
  assert.equal(patientenverfuegung(V).length, 1);
  assert.equal(erg.listen, 0, 'nichts Neues, nichts gezählt');
});

test('[Import·Register] eine abweichende Telefonnummer einer bekannten Person wird nicht still verworfen',
  async () => {
    const V = await frischesDepot();
    const id = V.personHinzufuegen({ name: 'Erna Probe', tel: '0431 111' });
    const erg = V.importAnwenden(leererPlan({ register: [{ id, name: 'Erna Probe', tel: '0431 222' }] }), {});
    const p = V.getData().menschen.find((m) => m.id === id);
    assert.equal(p.tel, '0431 111', 'der Bestand bleibt stehen');
    assert.ok(nennt(erg, '0431 222'), 'das Ergebnis nennt die abweichende Nummer: ' + JSON.stringify(erg));
  });

test('[Import·Register·Gegenprobe] ein leeres Feld einer bekannten Person wird gefüllt, eine neue id übernommen', async () => {
  const V = await frischesDepot();
  const id = V.personHinzufuegen({ name: 'Erna Probe' });
  const erg = V.importAnwenden(leererPlan({ register: [{ id, name: 'Erna Probe', tel: '0431 222' }, { id: 'neu-1', name: 'Kurt Probe' }] }), {});
  const m = V.getData().menschen;
  assert.equal(m.find((x) => x.id === id).tel, '0431 222');
  assert.ok(m.some((x) => x.id === 'neu-1'));
  assert.ok(!nennt(erg, '0431 111'));
});

test('[Import·Vorschau] die Vorschau zeigt beide Abweichungen vor dem Übernehmen', async () => {
  const V = await frischesDepot();
  mitPatientenverfuegung(V, 'Schreibtisch, oberste Schublade');
  const id = V.personHinzufuegen({ name: 'Erna Probe', tel: '0431 111' });
  const plan = leererPlan({ formatId: 'json', listen: [gateZeile('Bei der Hausärztin')], register: [{ id, name: 'Erna Probe', tel: '0431 222' }] });
  let gesehen = null;
  const echt = V.ui.modal;
  V.ui.modal = (opt) => { gesehen = opt; return () => {}; };
  try { V.flowImportVorschau(plan); } finally { V.ui.modal = echt; }
  assert.ok(gesehen, 'die Vorschau öffnet sich');
  for (const w of ['Bei der Hausärztin', 'Schreibtisch, oberste Schublade', '0431 222', '0431 111', 'Erna Probe']) {
    assert.ok(gesehen.koerperHTML.includes(w), 'die Vorschau nennt „' + w + '“');
  }
  assert.equal(V.getData().menschen.find((m) => m.id === id).tel, '0431 111', 'die Vorschau schreibt nichts');
});

/* Dieselbe Klasse an der dritten Stelle (30.11.2026, beim Neuaufsetzen gefunden): ein Kind aus einer Geburtsurkunde trifft auf ein
   Kind gleichen Namens und Geburtsdatums in der Liste der Kinder. Nur leere Felder werden ergänzt; ein abweichender Geburtsort
   muss genannt werden, der Bestand bleibt. */
test('[Import·Gleiches Kind] ein abweichender Geburtsort aus einer Geburtsurkunde wird nicht still verworfen', async () => {
  const V = await frischesDepot();
  // Über alle Bereiche, nicht nur die im frischen Depot schon angelegten (die Liste der Kinder entsteht erst mit dem ersten Eintrag).
  const sektorId = V.bereicheAlle().map((b) => b.id).find((s) => V.bereichRolle(s, 'schutzbefohleneListe'));
  assert.ok(sektorId, 'es gibt eine Liste der Kinder');
  const feldId = V.bereichRolle(sektorId, 'schutzbefohleneListe');
  const kind = (ort, gleich) => leererPlan({ listen: [{ sektorId, feldId,
    eintraege: [Object.assign({ _person: { name: 'Mia Probe', birthDate: '2015-04-02', birthPlace: ort } }, gleich ? { _gleichesKind: ['birthDate', 'yearOfBirthIfTheExactDayIs'] } : {})] }] });
  V.importAnwenden(kind('Kiel', false), {});
  const vorher = V.getData().menschen.filter((m) => m.name === 'Mia Probe');
  assert.equal(vorher.length, 1, 'das Kind steht einmal im Register');
  const erg = V.importAnwenden(kind('Lübeck', true), {});
  const nachher = V.getData().menschen.filter((m) => m.name === 'Mia Probe');
  assert.equal(nachher.length, 1, 'kein zweites Kind');
  assert.equal(nachher[0].birthPlace, 'Kiel', 'der Bestand bleibt stehen');
  assert.ok(nennt(erg, 'Lübeck'), 'das Ergebnis nennt den abweichenden Geburtsort: ' + JSON.stringify(erg));
  const a = erg.abweichendNichtUebernommen.find((x) => x.datei === 'Lübeck');
  assert.ok(a && /^Mia Probe, \S/.test(a.titel) && a.titel !== 'Mia Probe, birthPlace', 'die Zeile nennt Person und Feldbeschriftung: ' + (a && a.titel));
  const gleich = V.importAnwenden(kind('Kiel', true), {});
  assert.ok(!nennt(gleich.abweichendNichtUebernommen, 'Kiel'), 'ein gleicher Geburtsort ergibt keine Meldung');
});

test('[Import·Register·Zeile] die Zeile einer Person nennt das Feld und zeigt keinen Rohtext', async () => {
  const V = await frischesDepot();
  const id = V.personHinzufuegen({ name: 'Erna Probe', tel: '0431 111' });
  const erg = V.importAnwenden(leererPlan({ register: [{ id, name: 'Erna Probe', tel: '0431 222', adresse: { x: 1 } }] }), {});
  const zeilen = erg.abweichendNichtUebernommen;
  assert.equal(zeilen.length, 1, 'nur das Feld mit Beschriftung im Register wird gemeldet: ' + JSON.stringify(zeilen));
  assert.match(zeilen[0].titel, /^Erna Probe, \S/, 'Person und Feldbeschriftung');
  assert.ok(!zeilen.some((z) => /[{}\[\]]/.test(z.bisher + z.datei)), 'kein JSON in der Zeile');
});

test('[Import·Zeile·wörtlich] $-Muster und Platzhalter in einem Wert bleiben in der Zeile wörtlich', async () => {
  const V = await frischesDepot();
  const zeile = V.importAbweichungZeile({ titel: 'A $& {datei}', bisher: "x $' $$ {titel}", datei: 'y $1 {bisher}' });
  assert.ok(zeile.includes('A $& {datei}'), 'titel wörtlich: ' + zeile);
  assert.ok(zeile.includes("x $' $$ {titel}"), 'bisher wörtlich: ' + zeile);
  assert.ok(zeile.includes('y $1 {bisher}'), 'datei wörtlich: ' + zeile);
});
