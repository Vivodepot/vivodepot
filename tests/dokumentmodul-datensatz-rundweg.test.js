'use strict';
/* Rundweg der Dokument-PDFs (30.11.2026, Einbettung im Standard, Leseseite).
   Ein Dokument-PDF trägt den Datensatz, den `datenLesen` seines Moduls liefert. Hier wird er aus einem Depot gelesen, in ein
   anderes Depot zurückgelegt (`dokumentModulDatensatzUebernehmen`) und dort wieder gelesen: die Werte stehen im richtigen
   Dokument. Dazu: fremde Schlüssel (der ganze Bereich) kommen nicht hinein, ein abweichender Wert bleibt als Konflikt stehen,
   eine Person, die es im Zieldepot nicht gibt, wird nie still angelegt, sondern namentlich angeboten (personenOffen) und erst auf
   die Wahl hin angelegt, Zeilen einer Mehrzeilen-Angabe (_zeilen) kommen als Listenzeilen an, und `dokumentMitDateiAblegen` legt
   Datei und Datensatz an EINER Stelle ab, ohne Dublette.
   [Rot]: auf dem Kern ohne die Umkehrung fehlen beide Funktionen. */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const ZUSATZ = ['dokumentModulDatensatzUebernehmen', 'dokumentMitDateiAblegen', '_DOKUMENT_MODUL_DATENLESEN_MOTOREN',
  '_dokumentDatenfassung', '_modulOderVorlage', 'formatSerialisieren',
  'PV_BMJ', 'KI_KORPUS', 'VOLLMACHT_BMJ', '_bvZeile', 'akteurSelbstErklaeren'];

function kern() {
  const { V } = ladeKern({ zusatzBindungen: ZUSATZ });
  return { V, Z: V.__zusatz };
}
function depot(sektoren, menschen) {
  return { schemaVersion: 31, sektoren: Object.assign({ advanceCare: {}, identity: {} }, sektoren || {}), menschen: menschen || [],
    mappe: [], dokumente: [] };
}
// Je Korpus bis zu drei Schritte mit Optionen und ein gültiger Wert dafür (die erste Option).
function werteAus(korpus) {
  const w = {};
  for (const s of (korpus && korpus.steps) || []) {
    const f = s && s.feld;
    if (!f || !Array.isArray(f.optionen) || !f.optionen.length || f.verborgenWenn) continue;
    w[f.id] = f.typ === 'mehrfachauswahl' ? [f.optionen[0].wert] : f.optionen[0].wert;
    if (Object.keys(w).length >= 3) break;
  }
  return w;
}
// Was das PDF einbettet: die Datenfassung des Dokuments (_dokumentDatenfassung), serialisiert über formatSerialisieren — derselbe Weg
// wie pdfDatenfassungEinbetten (er lässt „__“-Schlüssel weg; daran ging __zeilen verloren).
function einbettung(Z, modulId, zeilenId) {
  const reg = Z._modulOderVorlage(modulId);
  return JSON.parse(Z.formatSerialisieren(Z._dokumentDatenfassung(reg.generator, zeilenId)));
}
// Ein erfundenes Logikmodul trägt die Fälle unten: sie prüfen den Kern (Rundweg, Zeilen, alles oder nichts), nicht den Inhalt
// eines bestimmten Moduls, und laufen darum in jedem Stand.
const MODUL_ERFUNDEN = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, 'fixtures', 'dokumentmodul-rundweg-erfunden.json'), 'utf8'));
function akteur(V, Z) {
  if (typeof Z.akteurSelbstErklaeren === 'function') Z.akteurSelbstErklaeren('Test');
  else if (typeof V.akteurSelbstErklaeren === 'function') V.akteurSelbstErklaeren('Test');
}

// Die Wahl steht je Eintrag unter seinem Schlüssel (personenOffen[].schluessel), nie unter dem Namen.
const wahlAlle = (r, wahl) => Object.fromEntries(r.personenOffen.map((o) => [o.schluessel, wahl]));

test('[Rot] die Umkehrung und die Ablagestelle gibt es im Kern', () => {
  const { Z } = kern();
  assert.equal(typeof Z.dokumentModulDatensatzUebernehmen, 'function');
  assert.equal(typeof Z.dokumentMitDateiAblegen, 'function');
});

test('[Rundweg] Vollmacht: die Einbettung aus Depot A kommt in Depot B in einer Vollmacht-Zeile an', () => {
  const { V, Z } = kern();
  const werte = werteAus(Z.VOLLMACHT_BMJ);
  assert.ok(Object.keys(werte).length > 0, 'Vollmacht-Korpus ohne Auswahlschritte');
  V.setData(depot({ advanceCare: { provisionInstruments: [Object.assign({ id: 'vm-1', instrument: 'enduring-power-of-attorney' }, werte)] } }));
  const daten = einbettung(Z, 'vorsorgevollmacht', 'vm-1');
  V.setData(depot());
  akteur(V, Z);
  const r = Z.dokumentModulDatensatzUebernehmen('vorsorgevollmacht', daten, { zeilenId: 'vm-1', herkunft: 'PDF Test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.zeilenId, 'neue Zeile ohne Id');
  const zurueck = Z._DOKUMENT_MODUL_DATENLESEN_MOTOREN.vm(r.zeilenId);
  for (const k of Object.keys(werte)) assert.deepEqual(zurueck[k], werte[k], k);
  assert.deepEqual(r.konflikte, []);
});

test('[Rundweg] KI: füllt die vorhandene KI-Zeile, legt keine zweite an', () => {
  const { V, Z } = kern();
  const werte = werteAus(Z.KI_KORPUS);
  assert.ok(Object.keys(werte).length > 0, 'KI-Korpus ohne Auswahlschritte');
  V.setData(depot({ advanceCare: { provisionInstruments: [{ id: 'ki-b', instrument: 'ki-verfuegung' }] } }));
  akteur(V, Z);
  // herkunft als Objekt, so wie der Datensatz-Leser sie aus der Hülle reicht
  const r = Z.dokumentModulDatensatzUebernehmen('ki-verfuegung', Object.assign({ id: 'ki-a', instrument: 'ki-verfuegung' }, werte),
    { herkunft: { quelle: 'pdf-anhang', formatKennung: 'vivodepot-anlass@1', erstelltAm: '2026-11-30' } });
  assert.ok(!JSON.stringify(V.getData()).includes('[object Object]'));
  assert.equal(r.ok, true, JSON.stringify(r));
  const zeilen = V.getData().sektoren.advanceCare.provisionInstruments.filter((x) => x.instrument === 'ki-verfuegung');
  assert.equal(zeilen.length, 1);
  assert.equal(zeilen[0].id, 'ki-b');
  for (const k of Object.keys(werte)) assert.deepEqual(zeilen[0][k], werte[k], k);
});

test('[Rundweg] PV: die Felder, die das Dokument liest, nicht der ganze Bereich und keine fremden Instrumente', () => {
  const { V, Z } = kern();
  const werte = werteAus(Z.PV_BMJ);
  assert.ok(Object.keys(werte).length > 0, 'PV-Korpus ohne Auswahlschritte');
  V.setData(depot());
  akteur(V, Z);
  // ownAdditionalSituation ist kein Auswahlschritt, sondern ein Feld, das ein Abschnitt liest: es kommt mit (dieselbe Menge wie die Einbettung).
  const daten = Object.assign({}, werte, { ownAdditionalSituation: 'Rundweg-Situation', provisionInstruments: [{ id: 'x', instrument: 'testament' }], fremdesFeld: 'geheim' });
  const r = Z.dokumentModulDatensatzUebernehmen('patientenverfuegung', daten, { herkunft: 'PDF Test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const sek = V.getData().sektoren.advanceCare;
  for (const k of Object.keys(werte)) assert.deepEqual(sek[k], werte[k], k);
  assert.equal(sek.ownAdditionalSituation, 'Rundweg-Situation');
  assert.equal(sek.fremdesFeld, undefined);
  assert.ok(!Array.isArray(sek.provisionInstruments) || sek.provisionInstruments.length === 0);
  assert.deepEqual(r.verworfen.map((v) => v.feldId + ':' + v.grund).sort(),
    ['fremdesFeld:nicht-im-dokument', 'provisionInstruments:eigenes-dokument']);
});

test('[Konflikt] ein abweichender Wert bleibt stehen und kommt als Konflikt zurück', () => {
  const { V, Z } = kern();
  const werte = werteAus(Z.KI_KORPUS);
  const k0 = Object.keys(werte)[0];
  const zeile = { id: 'ki-b', instrument: 'ki-verfuegung' };
  zeile[k0] = 'eigener-wert';
  V.setData(depot({ advanceCare: { provisionInstruments: [zeile] } }));
  akteur(V, Z);
  const r = Z.dokumentModulDatensatzUebernehmen('ki-verfuegung', werte, {});
  assert.equal(r.ok, true);
  assert.deepEqual(r.konflikte.map((c) => c.feldId), [k0]);
  assert.equal(V.getData().sektoren.advanceCare.provisionInstruments[0][k0], 'eigener-wert');
});

test('[Personen] Betreuung: eine fremde Person wird angeboten, nicht still angelegt; angelegt erst auf die Wahl', () => {
  const { V, Z } = kern();
  V.setData(depot());
  akteur(V, Z);
  const vorher = V.getData().menschen.length;
  const daten = {
    proposedPerson: [{ ref: 'fremde-id', name: 'Erika Muster', tel: '030 1234' }],
    alternatePerson: [{ ref: 'andere-fremde-id' }],
    whatTheCareArrangementShould: 'Zu Hause bleiben',
  };
  const r1 = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', daten, { herkunft: 'PDF Test' });
  assert.equal(r1.ok, true, JSON.stringify(r1));
  assert.equal(V.getData().menschen.length, vorher, 'nie still angelegt');
  assert.deepEqual(r1.personenOffen.map((o) => [o.feldId, o.name, o.angaben.tel]), [['proposedPerson', 'Erika Muster', '030 1234']]);
  assert.equal(Z._bvZeile().proposedPerson, undefined, 'das Feld wartet');
  assert.equal(Z._bvZeile().whatTheCareArrangementShould, 'Zu Hause bleiben');
  assert.deepEqual(r1.verworfen, [{ feldId: 'alternatePerson', grund: 'verweis-ohne-angaben' }]);
  const r2 = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', daten, { herkunft: 'PDF Test', personen: { 'ref:fremde-id': 'anlegen' } });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  const p = V.getData().menschen.find((m) => m.name === 'Erika Muster');
  assert.ok(p && p.tel === '030 1234', 'mit den gezeigten Angaben angelegt');
  assert.deepEqual(Z._bvZeile().proposedPerson, { ref: p.id });
  assert.deepEqual(r2.personenOffen, []);
});

test('[Personen] eine Person, die es im Zieldepot gibt, wird über die ref zugeordnet, eine gewählte über ihre Id', () => {
  const { V, Z } = kern();
  V.setData(depot({}, [{ id: 'p-da', name: 'Hans Da' }, { id: 'p-gleich', name: 'Gerda Gleich' }]));
  akteur(V, Z);
  const vorher = V.getData().menschen.length;
  const r = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', {
    proposedPerson: [{ ref: 'p-da', name: 'Hans Da' }],
    alternatePerson: [{ ref: 'fremd', name: 'Gerda Gleich' }],
  }, { personen: { 'ref:fremd': 'p-gleich' } });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(Z._bvZeile().proposedPerson, { ref: 'p-da' });
  assert.deepEqual(Z._bvZeile().alternatePerson, { ref: 'p-gleich' });
  assert.equal(V.getData().menschen.length, vorher, 'keine Person neu angelegt');
});

test('[Ablage] dokumentMitDateiAblegen: Datei in der Mappe, Datensatz mit mappeRef, keine Dublette', () => {
  const { V, Z } = kern();
  V.setData(depot());
  const obj = { typ: 'enduring-power-of-attorney', name: 'Vorsorgevollmacht', sektorId: 'advanceCare', dateiname: 'vollmacht.pdf',
    mime: 'application/pdf', inhalt: 'data:application/pdf;base64,JVBERi0xLjQK', beschriftung: 'Vorsorgevollmacht', quelle: 'import' };
  const a = Z.dokumentMitDateiAblegen(obj, new Date('2026-11-30T12:00:00Z'));
  assert.equal(a.ok, true, JSON.stringify(a));
  assert.equal(a.neu, true);
  const dok = V.getData().dokumente.find((d) => d.id === a.dokId);
  assert.equal(dok.quelle, 'import');
  assert.deepEqual(dok.mappeRef, { ref: a.mappeId, override: null });
  assert.equal(V.getData().mappe.find((m) => m.id === a.mappeId).inhalt, obj.inhalt);
  const b = Z.dokumentMitDateiAblegen(obj, new Date('2026-11-30T12:00:00Z'));
  assert.deepEqual([b.ok, b.neu, b.dokId, b.mappeId], [true, false, a.dokId, a.mappeId]);
  assert.equal(V.getData().mappe.length, 1);
  assert.equal(V.getData().dokumente.length, 1);
});

test('[Rundweg] PV: die Einbettung des PDF bringt auch die Freitext-Felder zurück', () => {
  const { V, Z } = kern();
  const werte = Object.assign(werteAus(Z.PV_BMJ), { ownAdditionalSituation: 'Rundweg-Situation-PV' });
  V.setData(depot({ advanceCare: Object.assign({ provisionInstruments: [{ id: 'vm-x', instrument: 'enduring-power-of-attorney' }] }, werte) }));
  const daten = einbettung(Z, 'patientenverfuegung');
  assert.equal(daten.ownAdditionalSituation, 'Rundweg-Situation-PV', 'Vorbedingung: die Einbettung trägt das Freitext-Feld');
  V.setData(depot());
  akteur(V, Z);
  const r = Z.dokumentModulDatensatzUebernehmen('patientenverfuegung', daten, { herkunft: 'PDF Test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const sek = V.getData().sektoren.advanceCare;
  for (const k of Object.keys(daten)) if (k !== 'provisionInstruments') assert.deepEqual(sek[k], daten[k], k);
  assert.ok(!Array.isArray(sek.provisionInstruments) || sek.provisionInstruments.length === 0, 'fremde Instrumente bleiben draußen');
});

test('[Rundweg] Logikmodul (erfunden): Feld, Zeile und Personen aus der Einbettung kommen an, Personen erst auf die Wahl', () => {
  const { V, Z } = kern();
  const quelle = depot({
    identity: { nationality: 'Rundwegland' },
    advanceCare: { provisionInstruments: [{ id: 'w-1', instrument: 'will', form: 'eigenhaendig', personsNamedInTheWill: [{ ref: 'p-1' }] }] },
    people: { childrenAndDependants: [{ id: 'k-1', person: { ref: 'p-2' } }] },
  }, [{ id: 'p-1', name: 'Erbin Rundweg' }, { id: 'p-2', name: 'Kind Rundweg' }]);
  quelle.logikModule = [MODUL_ERFUNDEN];
  V.setData(quelle);
  const daten = einbettung(Z, 'rundweg-erfunden');
  assert.equal(daten.staatsangehoerigkeit, 'Rundwegland', 'Vorbedingung: die Einbettung trägt das Feld');
  const ziel = depot();
  ziel.logikModule = [MODUL_ERFUNDEN];
  V.setData(ziel);
  akteur(V, Z);
  const vorher = V.getData().menschen.length;
  const r1 = Z.dokumentModulDatensatzUebernehmen('rundweg-erfunden', daten, { herkunft: 'PDF Test' });
  assert.equal(r1.ok, true, JSON.stringify(r1));
  const d = V.getData();
  assert.equal(d.sektoren.identity.nationality, 'Rundwegland');
  const will = () => V.getData().sektoren.advanceCare.provisionInstruments.filter((x) => x.instrument === 'will');
  assert.equal(will().length, 1);
  assert.equal(will()[0].form, 'eigenhaendig');
  assert.equal(will()[0].personsNamedInTheWill, undefined, 'die Personen warten');
  assert.deepEqual(r1.personenOffen.map((o) => o.name).sort(), ['Erbin Rundweg', 'Kind Rundweg']);
  assert.equal(d.menschen.length, vorher, 'nie still angelegt');
  const r2 = Z.dokumentModulDatensatzUebernehmen('rundweg-erfunden', daten,
    { herkunft: 'PDF Test', personen: wahlAlle(r1, 'anlegen') });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  const menschen = V.getData().menschen;
  const erbin = menschen.find((m) => m.name === 'Erbin Rundweg');
  const kind = menschen.find((m) => m.name === 'Kind Rundweg');
  assert.ok(erbin && kind);
  assert.deepEqual(will()[0].personsNamedInTheWill, [{ ref: erbin.id }]);
  const kinder = V.getData().sektoren.people.childrenAndDependants;
  assert.equal(kinder.length, 1, 'Kinder als Zeilen');
  assert.deepEqual(kinder[0].person, { ref: kind.id });
  assert.ok(r2.verworfen.every((v) => v.grund === 'abgeleitet' || v.grund === 'nicht-im-dokument'), JSON.stringify(r2.verworfen));
});

test('[Zeilen] eine Mehrzeilen-Angabe kommt über _zeilen als Listenzeilen an; eine gleiche Zeile bleibt', () => {
  const { V, Z } = kern();
  // Das erfundene Modul mit einer zusätzlichen Mehrzeilen-Angabe (listenfeldAlleVerbunden), die ein Block zeigt.
  const modul = JSON.parse(JSON.stringify(MODUL_ERFUNDEN));
  modul.datenSchema.instrumente = { typ: 'listenfeldAlleVerbunden', sektor: 'advanceCare', feld: 'provisionInstruments', unterfelder: ['instrument', 'form'] };
  modul.abschnitte[0].bloecke.push({ typ: 'frageAntwortOderLuecke', feldId: 'instrumente', frage: 'Instrumente', format: { typ: 'liste' }, luecke: '—' });
  const ziel = depot({ advanceCare: { provisionInstruments: [{ id: 'z-1', instrument: 'will', form: 'eigenhaendig' }] } });
  ziel.logikModule = [modul];
  V.setData(ziel);
  akteur(V, Z);
  const daten = { instrumente: ['Testament, eigenhändig', 'Erbvertrag, beurkundet'],
    _zeilen: { instrumente: [{ instrument: 'will', form: 'eigenhaendig' }, { instrument: 'contract-of-inheritance', form: 'beurkundet' }] } };
  const r = Z.dokumentModulDatensatzUebernehmen('rundweg-erfunden', daten, { herkunft: 'PDF Test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const liste = V.getData().sektoren.advanceCare.provisionInstruments;
  assert.equal(liste.length, 2, 'die gleiche Zeile bleibt, die neue kommt dazu');
  assert.ok(liste.some((x) => x.instrument === 'contract-of-inheritance' && x.form === 'beurkundet'));
  assert.deepEqual(r.gesetzt, ['instrumente']);
  const ohne = Z.dokumentModulDatensatzUebernehmen('rundweg-erfunden', { instrumente: ['x'] }, {});
  assert.deepEqual(ohne.verworfen, [{ feldId: 'instrumente', grund: 'abgeleitet' }], 'ohne mitgereiste Zeilen abgeleitet');
});

function modulMit(schema, bloecke) {
  const modul = JSON.parse(JSON.stringify(MODUL_ERFUNDEN));
  Object.assign(modul.datenSchema, schema);
  for (const feldId of bloecke) modul.abschnitte[0].bloecke.push({ typ: 'frageAntwortOderLuecke', feldId, frage: feldId, format: { typ: 'liste' }, luecke: '—' });
  return modul;
}
test('[Zeilen·Vielfachheit] zwei echte gleiche Zeilen bleiben zwei; dieselbe Datei ein zweites Mal verdoppelt nichts', () => {
  const { V, Z } = kern();
  const modul = modulMit({ instrumente: { typ: 'listenfeldAlleVerbunden', sektor: 'advanceCare', feld: 'provisionInstruments', unterfelder: ['instrument', 'form'] } }, ['instrumente']);
  const ziel = depot({ advanceCare: { provisionInstruments: [{ id: 'z-1', instrument: 'will', form: 'eigenhaendig' }] } });
  ziel.logikModule = [modul];
  V.setData(ziel);
  akteur(V, Z);
  const daten = { instrumente: ['a', 'b', 'c'], _zeilen: { instrumente: [{ instrument: 'will', form: 'eigenhaendig' },
    { instrument: 'will', form: 'eigenhaendig' }, { instrument: 'contract-of-inheritance', form: 'beurkundet' }] } };
  const zaehle = () => V.getData().sektoren.advanceCare.provisionInstruments.filter((x) => x.instrument === 'will').length;
  const r = Z.dokumentModulDatensatzUebernehmen('rundweg-erfunden', daten, { herkunft: 'PDF Test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(zaehle(), 2, 'zweimal im Dokument, einmal im Depot: eine kommt dazu');
  assert.equal(V.getData().sektoren.advanceCare.provisionInstruments.length, 3);
  const nochmal = Z.dokumentModulDatensatzUebernehmen('rundweg-erfunden', daten, {});
  assert.equal(nochmal.ok, true, JSON.stringify(nochmal));
  assert.equal(V.getData().sektoren.advanceCare.provisionInstruments.length, 3, 'dieselbe Datei verdoppelt nicht');
  assert.ok(nochmal.gleich.includes('instrumente'));
  const leer = depot(); leer.logikModule = [modul];
  V.setData(leer);
  akteur(V, Z);
  Z.dokumentModulDatensatzUebernehmen('rundweg-erfunden', daten, {});
  assert.equal(zaehle(), 2, 'in ein leeres Depot kommen beide gleichen Zeilen');
});

test('[Zeilen·Form] eine von Hand angelegte Zeile ({ ref, override: \'\' }, leeres Unterfeld) zählt als gleich, nicht doppelt', () => {
  const { V, Z } = kern();
  const modul = modulMit({ instrumente: { typ: 'listenfeldAlleVerbunden', sektor: 'advanceCare', feld: 'provisionInstruments',
    unterfelder: ['instrument', 'proposedPerson', 'form'] } }, ['instrumente']);
  const ziel = depot({ advanceCare: { provisionInstruments: [{ id: 'z-1', instrument: 'custodianship-declaration',
    proposedPerson: { ref: 'p-1', override: '' }, form: '' }] } }, [{ id: 'p-1', name: 'Max Muster' }]);
  ziel.logikModule = [modul];
  V.setData(ziel);
  akteur(V, Z);
  const daten = { instrumente: ['x'], _zeilen: { instrumente: [{ instrument: 'custodianship-declaration', proposedPerson: { ref: 'p-1', name: 'Max Muster' } }] } };
  const r = Z.dokumentModulDatensatzUebernehmen('rundweg-erfunden', daten, { herkunft: 'PDF Test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(V.getData().sektoren.advanceCare.provisionInstruments.length, 1, 'dieselbe Zeile, nur andere Form: keine Dublette');
  assert.ok(r.gleich.includes('instrumente'));
});

test('[Alles oder nichts] wirft ein Schreibschritt mitten im Lauf, steht das Depot wie vorher', () => {
  const { V, Z } = kern();
  // „a“ schreibt zuerst, „b“ zielt mit 'feld' auf ein Listenfeld; sektorFeldSetzen wirft dort (U2-ADR-104).
  const modul = modulMit({ a: { typ: 'feld', sektor: 'identity', feld: 'rundwegProbeA' },
    b: { typ: 'feld', sektor: 'advanceCare', feld: 'provisionInstruments' } }, ['a', 'b']);
  // Das Listenfeld ist leer, damit „b“ wirklich schreibt (ein Wert dort käme nur als Konflikt zurück).
  const ziel = depot({ identity: { vorhanden: 'bleibt' } }, [{ id: 'p-1', name: 'Vorher' }]);
  ziel.logikModule = [modul];
  V.setData(ziel);
  akteur(V, Z);
  const vorher = JSON.stringify(V.getData());
  const r = Z.dokumentModulDatensatzUebernehmen('rundweg-erfunden', { a: 'geschrieben', b: 'wirft' }, { herkunft: 'PDF Test' });
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.equal(r.zurueckgesetzt, true);
  assert.equal(V.getData().sektoren.identity.rundwegProbeA, undefined, 'der erste Schritt bleibt nicht halb stehen');
  assert.equal(JSON.stringify(V.getData()), vorher, 'das Depot steht wie vorher, Stempel eingeschlossen');
});

test('[Alles oder nichts] Vorsorge-Modul: eine auf die Wahl angelegte Person bleibt nicht stehen, wenn danach ein Schritt wirft', () => {
  const { V, Z } = kern();
  V.setData(depot());
  akteur(V, Z);
  const vorher = JSON.stringify(V.getData());
  // proposedPerson wird auf die Wahl angelegt; alternatePerson ist ein roher Text in einem Verweis-Unterfeld, daran wirft das
  // Anhängen der Zeile (A56) — nach dem Anlegen.
  const r = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung',
    { proposedPerson: { ref: 'fremd', name: 'Neue Person' }, alternatePerson: 'roher Text' },
    { personen: { 'ref:fremd': 'anlegen' } });
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.equal(r.zurueckgesetzt, true);
  assert.ok(!V.getData().menschen.some((m) => m.name === 'Neue Person'), 'die angelegte Person bleibt nicht stehen');
  assert.equal(JSON.stringify(V.getData()), vorher);
});

test('[Vollmacht] dieselbe Datei ohne zeilenId ein zweites Mal: keine zweite Vollmacht', () => {
  const { V, Z } = kern();
  const werte = werteAus(Z.VOLLMACHT_BMJ);
  V.setData(depot({ advanceCare: { provisionInstruments: [Object.assign({ id: 'vm-1', instrument: 'enduring-power-of-attorney' }, werte)] } }));
  const daten = einbettung(Z, 'vorsorgevollmacht', 'vm-1');
  V.setData(depot());
  akteur(V, Z);
  const vms = () => V.getData().sektoren.advanceCare.provisionInstruments.filter((x) => x.instrument === 'enduring-power-of-attorney');
  const r1 = Z.dokumentModulDatensatzUebernehmen('vorsorgevollmacht', daten, { herkunft: 'PDF Test' });
  assert.equal(r1.ok, true, JSON.stringify(r1));
  const r2 = Z.dokumentModulDatensatzUebernehmen('vorsorgevollmacht', daten, { herkunft: 'PDF Test' });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(vms().length, 1, 'keine Dublette');
  assert.equal(r2.zeilenId, r1.zeilenId);
  assert.deepEqual(r2.gesetzt, []);
});

test('[Modul] eine Vorlage ohne Generator und ein unbekanntes Modul kommen als modul-unbekannt zurück', () => {
  const { V, Z } = kern();
  V.setData(depot());
  assert.deepEqual(Z.dokumentModulDatensatzUebernehmen('gibt-es-nicht', { a: 1 }, {}), { ok: false, grund: 'modul-unbekannt' });
});

/* ── Rundweg über die ECHTE Einbettung, zwei Depots (30.11.2026, Personen und Mehrzeilen-Angaben) ── */
test('[Rundweg·echt] Betreuung: die eingebettete Person kommt in Depot B namentlich an, angelegt erst auf die Wahl', () => {
  const { V, Z } = kern();
  V.setData(depot({ advanceCare: { provisionInstruments: [{ id: 'bv-1', instrument: 'custodianship-declaration',
    proposedPerson: { ref: 'p-b' }, whatTheCareArrangementShould: 'Zu Hause' }] } }, [{ id: 'p-b', name: 'Bert Betreuer', tel: '040 55' }]));
  const daten = einbettung(Z, 'betreuungsverfuegung');
  const pe = [].concat(daten.proposedPerson)[0];
  assert.ok(pe && pe.name === 'Bert Betreuer', 'Vorbedingung: die Einbettung trägt den Namen: ' + JSON.stringify(daten.proposedPerson));
  V.setData(depot());
  akteur(V, Z);
  const vorher = V.getData().menschen.length;
  const r1 = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', daten, { herkunft: 'PDF Test' });
  assert.equal(r1.ok, true, JSON.stringify(r1));
  assert.equal(V.getData().menschen.length, vorher);
  assert.deepEqual(r1.personenOffen.map((o) => o.name), ['Bert Betreuer']);
  const r2 = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', daten, { personen: wahlAlle(r1, 'anlegen') });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  const p = V.getData().menschen.find((m) => m.name === 'Bert Betreuer');
  assert.ok(p);
  assert.deepEqual(Z._bvZeile().proposedPerson, { ref: p.id });
  assert.equal(Z._bvZeile().whatTheCareArrangementShould, 'Zu Hause');
});

// Pro-Kern wie in der Probe [Pro·E3·Zeilen] (konfektioniert, einmal je Lauf).
let _proKern = null;
function proKern() {
  if (_proKern) return _proKern;
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const VP = require('../tools/lib/vier-produkte.js');
  const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
  const { ladeIssuer } = require('./load-issuer.js');
  const produkt = VP.PRODUKTE.find((p) => p.slug === 'pro-de');
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'rundweg-pro-'));
  process.on('exit', () => fs.rmSync(ziel, { recursive: true, force: true }));
  const { V: issuer } = ladeIssuer();
  konfektionieren({ ziel, slug: 'pro-de', modulauswahl: [], vorDepotKonfigurationInhaltFn: issuer.vorDepotKonfigurationDateiInhalt,
    unsignierteModulDateien: VP.modulDateienFuer(produkt) });
  _proKern = path.join(ziel, 'pro-de', 'vivodepot.html');
  return _proKern;
}
test('[Rundweg·echt] Bank-Auszug (Pro): die Konten kommen über _zeilen als Zeilen in Depot B an', async () => {
  const pfad = proKern();
  const a = ladeKern({ htmlPfad: pfad, zusatzBindungen: ZUSATZ });
  await a.V.depotAnlegen('Rundweg-Pro-A-2026!');
  const dA = a.V.getData();
  dA.sektoren['pro-finanzen-verbindlichkeiten'] = Object.assign({}, dA.sektoren['pro-finanzen-verbindlichkeiten'], { tpl_bankverbindung: [
    { id: 'k1', tpl_institut: 'Sparkasse Rundweg' }, { id: 'k2', tpl_institut: 'Volksbank Rundweg', tpl_vollmacht_inhaber: 'Erika Beispiel' }] });
  a.V.setData(dA);
  const reg = a.V.__zusatz._modulOderVorlage('pro-auszug-bank');
  const daten = JSON.parse(a.V.__zusatz.formatSerialisieren(a.V.__zusatz._dokumentDatenfassung(reg.generator)));
  assert.ok(daten._zeilen && Array.isArray(daten._zeilen.konto) && daten._zeilen.konto.length === 2,
    'Vorbedingung: die Einbettung trägt die Konto-Zeilen: ' + JSON.stringify(daten._zeilen));
  const b = ladeKern({ htmlPfad: pfad, zusatzBindungen: ZUSATZ });
  await b.V.depotAnlegen('Rundweg-Pro-B-2026!');
  akteur(b.V, b.V.__zusatz);
  const r = b.V.__zusatz.dokumentModulDatensatzUebernehmen('pro-auszug-bank', daten, { herkunft: 'PDF Test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const konten = b.V.getData().sektoren['pro-finanzen-verbindlichkeiten'].tpl_bankverbindung;
  assert.deepEqual(konten.map((k) => [k.tpl_institut, k.tpl_vollmacht_inhaber || null]),
    [['Sparkasse Rundweg', null], ['Volksbank Rundweg', 'Erika Beispiel']]);
  assert.ok(r.gesetzt.includes('konto'));
  const nochmal = b.V.__zusatz.dokumentModulDatensatzUebernehmen('pro-auszug-bank', daten, {});
  assert.equal(b.V.getData().sektoren['pro-finanzen-verbindlichkeiten'].tpl_bankverbindung.length, 2, 'gleiche Zeilen bleiben');
  assert.ok(nochmal.gleich.includes('konto'));
});

test('[Rundweg·echt] Bank-Auszug (Pro): zwei Konten bei derselben Bank mit derselben Person kommen als zwei an', async () => {
  const pfad = proKern();
  const a = ladeKern({ htmlPfad: pfad, zusatzBindungen: ZUSATZ });
  await a.V.depotAnlegen('Rundweg-Pro-A-2026!');
  const dA = a.V.getData();
  dA.sektoren['pro-finanzen-verbindlichkeiten'] = Object.assign({}, dA.sektoren['pro-finanzen-verbindlichkeiten'], { tpl_bankverbindung: [
    { id: 'k1', tpl_institut: 'Sparkasse Rundweg', tpl_vollmacht_inhaber: 'Erika Beispiel' },
    { id: 'k2', tpl_institut: 'Sparkasse Rundweg', tpl_vollmacht_inhaber: 'Erika Beispiel' }] });
  a.V.setData(dA);
  const reg = a.V.__zusatz._modulOderVorlage('pro-auszug-bank');
  const daten = JSON.parse(a.V.__zusatz.formatSerialisieren(a.V.__zusatz._dokumentDatenfassung(reg.generator)));
  assert.equal(daten._zeilen.konto.length, 2, 'Vorbedingung: zwei Konto-Zeilen eingebettet');
  const b = ladeKern({ htmlPfad: pfad, zusatzBindungen: ZUSATZ });
  await b.V.depotAnlegen('Rundweg-Pro-B-2026!');
  akteur(b.V, b.V.__zusatz);
  const konten = () => b.V.getData().sektoren['pro-finanzen-verbindlichkeiten'].tpl_bankverbindung;
  const r = b.V.__zusatz.dokumentModulDatensatzUebernehmen('pro-auszug-bank', daten, { herkunft: 'PDF Test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(konten().length, 2, 'zwei echte gleiche Zeilen bleiben zwei');
  b.V.__zusatz.dokumentModulDatensatzUebernehmen('pro-auszug-bank', daten, {});
  assert.equal(konten().length, 2, 'zweites Einlesen ohne Dublette');
});

/* Eine Kern-Kopie mit genau einer Änderung, als volles Produkt geladen; das Wegwerf-Verzeichnis wird geräumt. */
async function mitKernKopie(stelle, ersatz, opts, fn) {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(kern.split(stelle).length, 2, 'die Mutationsstelle steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rot-kopie-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, kern.replace(stelle, ersatz));
    return await fn(ladeKern(Object.assign({ htmlPfad: datei, backen: true }, opts)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Konflikt·Rot-Beweis] überschreibt die Übernahme immer, verschwindet der eigene Wert ohne Konflikt', async () => {
  await mitKernKopie('      if (opt.ueberschreiben === true) { aus.gesetzt.push(k); return true; }', '      { aus.gesetzt.push(k); return true; }',
    { zusatzBindungen: ZUSATZ }, async ({ V }) => {
      const Z = V.__zusatz;
      const werte = werteAus(Z.KI_KORPUS);
      const k0 = Object.keys(werte)[0];
      const zeile = { id: 'ki-b', instrument: 'ki-verfuegung' };
      zeile[k0] = 'eigener-wert';
      V.setData(depot({ advanceCare: { provisionInstruments: [zeile] } }));
      akteur(V, Z);
      const r = Z.dokumentModulDatensatzUebernehmen('ki-verfuegung', werte, {});
      assert.deepEqual(r.konflikte, [], 'kein Konflikt');
      assert.notEqual(V.getData().sektoren.advanceCare.provisionInstruments[0][k0], 'eigener-wert', 'der eigene Wert ist weg: die Probe [Konflikt] fiele');
    });
});
