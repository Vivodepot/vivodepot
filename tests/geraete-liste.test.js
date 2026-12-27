'use strict';
/* geraete-liste.test.js — Implantate, Prothesen und Geräte am Körper als Liste (25.12.2026, Schema 116)
   ─────────────────────────────────────────────────────────────────
   Belegt:
     • [Geräte·Umzug] der bisherige Text wird genau eine Zeile, Zeichen für Zeichen; ein zweites Öffnen ändert nichts; leer ergibt keine
       Zeile; die Quelle des Texts steht an der Zeile;
     • [Geräte·Stufe] ein Feld außer den Impfungen, das seinen Text in eine Liste gibt, verlangt einen Kern ab Stufe 116;
     • [Geräte·FHIR] je Zeile ein Device und ein DeviceUseStatement; ein Kalenderdatum in timingPeriod.start, anderer Text im Wortlaut;
     • [Geräte·Bezeichnung] die Bezeichnung wird an jedem der drei Elemente gelesen, an dem sie stehen kann;
     • [Geräte·Kreislauf] Ausgabe und Import ergeben dieselben Zeilen, zweimal eingelesen keine doppelt;
     • [Geräte·Unvollständig] eine Angabe ohne Platz in der Zeile (Körperstelle, Zeitpunkt) lässt die Ressource als nicht gelesen stehen;
     • [Geräte·Fremde Eingabe] ein Objekt an der Stelle eines Textes bricht den Import nicht ab und wird keine Angabe;
     • [Geräte·Status] ein nicht mehr verwendetes Gerät wird keine Zeile und als nicht gelesen benannt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const JETZT = '2026-12-25T12:00:00Z';
const klar = (w) => JSON.parse(JSON.stringify(w));
async function frisch() {
  const { V } = ladeKern();
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  return V;
}
const buendel = (V) => klar(V.fhirIpsBundle(JETZT, { sensibel: true }));
const arten = (b, art) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === art);
const einlesen = (V, b) => { const plan = V.importPlan('fhir-ips', JSON.stringify(b)); V.importAnwenden(plan); return plan; };

const FELD = 'implantsProsthesesPacemakers';
const TEXT = '  Künstliches Hüftgelenk rechts (Stryker), seit 2019; Insulinpumpe\n— „Ausweis“ in der Mappe ';
const ZEILEN = [{ device: 'Herzschrittmacher', since: '2019', typeDesignation: 'Beispielmodell, Beispielfirma' }, { device: 'Insulinpumpe', since: 'ca. 2021' }];
const zeilenEintragen = (V) => { for (const z of ZEILEN) V.listenEintragHinzufuegen('health', FELD, z); };
/* Was nicht gelesen wurde: abgelehnt genannt oder, bei einem erkannten Dokument, als am Original aufbewahrt. */
const nichtGelesen = (g) => (g.verworfene || []).concat(g.amOriginal || []);
const ohneId = (zeilen) => klar(zeilen || []).map(({ id, ...rest }) => rest);
function altesDepot(V, health) {
  const d = V.leeresDepot();
  d.schemaVersion = 114;
  d.sektoren.health = health;
  return d;
}

test('[Geräte·Umzug] der Text wird genau eine Zeile, zeichengleich; ein zweites Öffnen ändert nichts', () => {
  const { V } = ladeKern();
  const einmal = V.depotNormalisieren(altesDepot(V, { [FELD]: TEXT, bloodType: 'A+' }));
  assert.deepEqual(ohneId(einmal.sektoren.health[FELD]), [{ device: TEXT }], 'nichts geteilt, kein Datum geraten');
  assert.equal(einmal.sektoren.health.bloodType, 'A+');
  const vorher = JSON.stringify(einmal.sektoren.health[FELD]);
  assert.equal(JSON.stringify(V.depotNormalisieren(einmal).sektoren.health[FELD]), vorher);
  assert.equal(V.depotNormalisieren(altesDepot(V, { [FELD]: '  ' })).sektoren.health[FELD], undefined, 'leer ergibt keine Zeile');
});

test('[Geräte·Umzug] die Quelle des Texts steht nach dem Öffnen an der Zeile, die alte Angabe bleibt', async () => {
  const A = await frisch();
  A.urheberschaftAnhaengen('health', FELD, { eingabeArt: 'import', quelle: 'Praxis Beispielweg' });
  const d = A.getData();
  d.schemaVersion = 114;
  d.sektoren.health = Object.assign({}, d.sektoren.health, { [FELD]: TEXT });
  const { V } = ladeKern();
  await V.depotLaden(await A.depotSerialisieren(), 'pw');
  const n = V.getData(), stempel = n.urheberschaft.health[FELD];
  assert.equal(stempel.length, 2);
  assert.equal(stempel[0].eintragId, undefined, 'die vorhandene Angabe ist unverändert');
  assert.equal(stempel[1].eintragId, n.sektoren.health[FELD][0].id);
  assert.equal(stempel[1].quelle, 'Praxis Beispielweg');
});

/* Der Umzug läuft bei jedem Öffnen, sobald das Template eine Liste mit `ausText` erklärt. Ohne neue Stufe schriebe der Kern die Liste unter
   der alten Zahl, und eine frühere Fassung öffnete sie schreibend, obwohl sie nur den Text kennt. */
const zuJung = (felder, stufe) => (stufe >= 116 ? [] : felder.filter((f) => f !== 'health.vaccinations'));
test('[Geräte·Stufe] ein weiteres Feld mit ausText verlangt einen Kern ab Stufe 116', () => {
  const { V } = ladeKern(), felder = [];
  for (const b of V.bereicheAlle()) for (const s of b.sektionen || []) for (const f of s.felder || []) if (f.ausText) felder.push(b.id + '.' + f.id);
  assert.ok(felder.includes('health.' + FELD) && felder.includes('health.vaccinations'), 'Vorbedingung: ' + felder.join(', '));
  assert.deepEqual(zuJung(felder, V.SCHEMA_VERSION_AKTUELL), [], 'der Kern steht auf Stufe ' + V.SCHEMA_VERSION_AKTUELL);
  assert.deepEqual(zuJung(felder, 115), ['health.' + FELD], 'Rot-Beweis: mit Stufe 115 schlägt die Probe an');
});

test('[Geräte·FHIR] zwei Zeilen ergeben zwei Geräte; nur ein Kalenderdatum wird zum Beginn', async () => {
  const V = await frisch();
  zeilenEintragen(V);
  const b = buendel(V), geraete = arten(b, 'Device'), nutzung = arten(b, 'DeviceUseStatement');
  assert.deepEqual(geraete.map((g) => g.type), [{ text: 'Herzschrittmacher' }, { text: 'Insulinpumpe' }]);
  assert.deepEqual(geraete.map((g) => g.deviceName), [[{ name: 'Beispielmodell, Beispielfirma', type: 'patient-reported-name' }], undefined]);
  assert.deepEqual(nutzung[0].timingPeriod, { start: '2019' });
  assert.equal(nutzung[0]._timingDateTime, undefined, 'timing[x] steht genau einmal');
  assert.equal(nutzung[1].timingPeriod, undefined, 'aus „ca. 2021“ wird kein Datum');
  assert.deepEqual(nutzung[1]._timingDateTime.extension.map((x) => x.valueCode || x.valueString), ['unknown', 'ca. 2021'], 'timing[x] ist Pflicht: unbekannt, dazu der Wortlaut');
  assert.ok(nutzung[1].text.div.includes('ca. 2021'), 'der Text der Person bleibt lesbar');
});

/* Die Pfade stehen hier wörtlich: was eine öffentliche Probe nennt, behält auch das neutrale Testprodukt. */
const ORTE_DER_BEZEICHNUNG = {
  'deviceName.0.name': (wert) => ({ deviceName: [{ name: wert, type: 'model-name' }] }),
  modelNumber: (wert) => ({ modelNumber: wert }),
  manufacturer: (wert) => ({ manufacturer: wert }),
};
test('[Geräte·Bezeichnung] sie wird an jedem der drei Elemente gelesen, an dem sie stehen kann', async () => {
  const A = await frisch(), { V } = ladeKern();
  zeilenEintragen(A);
  for (const [ort, setzen] of Object.entries(ORTE_DER_BEZEICHNUNG)) {
    const b = buendel(A), geraet = arten(b, 'Device')[0];
    delete geraet.deviceName;
    Object.assign(geraet, setzen('Beispielmodell'));
    const zeilen = V.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(JSON.stringify(b)).listen.find((l) => l.feldId === FELD).eintraege;
    assert.equal(zeilen[0].typeDesignation, 'Beispielmodell', ort);
  }
});

test('[Geräte·Kreislauf] Ausgabe und Import ergeben dieselben Zeilen, zweimal eingelesen keine doppelt', async () => {
  const A = await frisch(), B = await frisch();
  zeilenEintragen(A);
  const b = buendel(A);
  einlesen(B, b);
  const erwartet = ZEILEN;   // auch „ca. 2021“ kommt im Wortlaut zurück
  assert.deepEqual(ohneId(B.feldRohwert('health', FELD)), erwartet);
  einlesen(B, b);
  assert.deepEqual(ohneId(B.feldRohwert('health', FELD)), erwartet);
  const gelesen = B.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(JSON.stringify(b));
  assert.equal(nichtGelesen(gelesen).some((v) => /^Device/.test(v.name)), false, 'Device und DeviceUseStatement sind gelesen');
});

test('[Geräte·Unvollständig] eine Angabe ohne Platz in der Zeile geht nicht still verloren', async () => {
  const A = await frisch(), { V } = ladeKern();
  zeilenEintragen(A);
  for (const [element, wert] of [['bodySite', { text: 'links' }], ['note', [{ text: 'Beispielnotiz' }]], ['reasonReference', [{ display: 'Beispielgrund' }]]]) {
    const b = buendel(A);
    arten(b, 'DeviceUseStatement')[0][element] = wert;
    const gelesen = V.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(JSON.stringify(b));
    assert.equal(gelesen.listen.find((l) => l.feldId === FELD).eintraege.length, 2, 'die Zeile entsteht trotzdem');
    assert.ok(nichtGelesen(gelesen).some((v) => v.name === 'DeviceUseStatement' && v.anzahl === 1), element + ': ' + JSON.stringify(nichtGelesen(gelesen)));
  }
});

test('[Geräte·Unvollständig] Angaben am verwiesenen Gerät ohne Platz in der Zeile werden benannt, auch wenn es enthalten ist', async () => {
  const A = await frisch(), { V } = ladeKern();
  zeilenEintragen(A);
  const lesen = (b) => {
    const gelesen = V.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(JSON.stringify(b));
    assert.equal(gelesen.listen.find((l) => l.feldId === FELD).eintraege.length, 2, 'die Zeile entsteht trotzdem');
    return klar(nichtGelesen(gelesen).filter((v) => /^Device/.test(v.name)).map((v) => [v.name, v.anzahl]));
  };
  for (const [element, wert] of [['serialNumber', 'BEISPIEL-123'], ['lotNumber', 'L-1'], ['safety', [{ text: 'Beispielhinweis' }]]]) {
    const b = buendel(A);
    arten(b, 'Device')[0][element] = wert;
    assert.deepEqual(lesen(b), [['Device', 1]], element);
  }
  // Ein enthaltenes Gerät ist kein eigener Eintrag: dann bleibt die Ressource stehen, die es enthält.
  const enthalten = (mitNummer) => {
    const b = buendel(A), nutzung = arten(b, 'DeviceUseStatement')[0];
    const stelle = b.entry.findIndex((x) => x.fullUrl === nutzung.device.reference), geraet = b.entry[stelle].resource;
    b.entry.splice(stelle, 1);
    nutzung.contained = [Object.assign(geraet, { id: 'g1' }, mitNummer ? { serialNumber: 'BEISPIEL-123' } : {})];
    nutzung.device = { reference: '#g1' };
    return b;
  };
  assert.deepEqual(lesen(enthalten(false)), []);
  assert.deepEqual(lesen(enthalten(true)), [['DeviceUseStatement', 1]]);
});

test('[Geräte·Fremde Eingabe] ein Objekt an der Stelle eines Textes bricht nichts ab und wird keine Angabe', async () => {
  const A = await frisch(), { V } = ladeKern();
  zeilenEintragen(A);
  const zeilen = (b) => {
    const l = V.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(JSON.stringify(b)).listen.find((x) => x.feldId === FELD);
    return ohneId(l && l.eintraege);
  };
  const verweis = buendel(A);
  arten(verweis, 'DeviceUseStatement')[0].device = { reference: { charAt: 'x' } };
  assert.deepEqual(zeilen(verweis), [ZEILEN[1]], 'ohne lesbaren Verweis entsteht keine Zeile, die andere bleibt');
  const wortlaut = buendel(A);
  arten(wortlaut, 'DeviceUseStatement')[1]._timingDateTime.extension.find((x) => 'valueString' in x).valueString = { a: 1 };
  assert.deepEqual(zeilen(wortlaut), [ZEILEN[0], { device: 'Insulinpumpe' }], 'aus einem Objekt wird kein Text');
});

test('[Geräte·Status] ein nicht mehr verwendetes Gerät wird keine Zeile und als nicht gelesen benannt', async () => {
  const A = await frisch(), B = await frisch();
  zeilenEintragen(A);
  const b = buendel(A);
  arten(b, 'DeviceUseStatement')[0].status = 'completed';
  einlesen(B, b);
  assert.deepEqual(ohneId(B.feldRohwert('health', FELD)), [ZEILEN[1]]);
  const gelesen = B.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(JSON.stringify(b));
  assert.ok(nichtGelesen(gelesen).some((v) => v.name === 'DeviceUseStatement'), JSON.stringify(nichtGelesen(gelesen)));
});
