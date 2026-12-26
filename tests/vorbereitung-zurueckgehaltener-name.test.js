'use strict';
/* Befund VORBEREITUNG-NENNT-ZURUECKGEHALTENEN-NAMEN (22.12.2026, HOCH): eine Vorbereitung (Logikmodul, etwa Beratungshilfe oder Erbschein)
   druckte Vor- und Nachnamen, auch wenn die Person sie zurückhält; ein Verweis auf die Person selbst nannte sie ebenso. Gemessen am
   gedruckten Blatt, am gezeichneten PDF samt Kopf und an der Datei im PDF, für jedes Logikmodul ab Werk und für jede Leseart eines Namens.
   Rot-Beweis: am Stand davor fallen alle Fälle. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
const { wurzelIstOeffentlich } = require('../tools/lib/wurzel-kopfzeile.js');

const REPO = path.join(__dirname, '..');
const OEFFENTLICH = wurzelIstOeffentlich(REPO);
const PRO = (OEFFENTLICH ? PRODUKTE[0] : PRODUKTE.find((p) => p.proModulPfad)).slug;   // the public part builds its own products

const NAME = { givenName: 'Quirinalda', familyName: 'Xanthmarker', secondLastName: 'Zwoelfmarker' };
const teile = (s) => Object.values(NAME).filter((n) => s.includes(n));
const ZUSATZ = ['_logikModuleAlle', '_logikModulGenerator', 'dokumentDatensatz', 'dokumentHTML', '_inhaberPersonIdFinden'];

async function depot(V) {
  await V.depotAnlegen('vorbereitung-2026');
  V.akteurSelbstErklaeren('Quirinalda');
  for (const [f, w] of Object.entries(NAME)) V.sektorFeldSetzen('identity', f, w);
  V.ankerNameAusIdentitaetSpeisen();
  const ich = { ref: V.aktuellerSitzungsAkteur().personId };
  V.getData().sektoren.people = Object.assign({}, V.getData().sektoren.people, { childrenAndDependants: [{ person: ich }] });
  V.getData().sektoren.advanceCare = Object.assign({}, V.getData().sektoren.advanceCare, { heirsBriefOverview: [ich],
    provisionInstruments: [{ instrument: 'will', personsNamedInTheWill: [ich] }, { instrument: 'contract-of-inheritance', personsNamedInTheWill: [ich] }] });
}
/* Die Vorbereitungen, die einen Namen lesen: ab Werk. Liefert das Produkt keine (öffentlicher Zuschnitt), liegt eine im Depot, das neutrale Gegenstück
   der Erbschein-Vorbereitung; im Hauptbaum müssen sie ab Werk da sein. */
function vorbereitungen(V) {
  const alle = () => V.__zusatz._logikModuleAlle(V.getData()).filter((x) => x && liest(x));
  if (!alle().length) {
    assert.ok(OEFFENTLICH, 'Vorbedingung: im Hauptbaum liefert das Produkt Vorbereitungen');
    V.getData().logikModule = [JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, 'tests/fixtures/erbschein-vorbereitung-logikmodul.json'), 'utf8'))];
  }
  return alle();
}
// Im Hauptbaum die genannte Vorbereitung, sonst die erste, die einen Namen liest.
const vorbereitung = (V) => (vorbereitungen(V).find((m) => m.id === 'zugang-zum-recht-beratungshilfe') || vorbereitungen(V)[0]).id;
const zurueckhalten = (V, an) => { for (const f of Object.keys(NAME)) V.sensibelFeldSetzen('identity', f, an); };
/* Jeder Text, den das PDF zeichnet, der Kopf eingeschlossen. */
function gezeichnet(V, id) {
  const texte = [];
  const seite = { getWidth: () => 595, getHeight: () => 842 };
  const doc = { internal: { pageSize: seite, getNumberOfPages: () => 1 }, getTextWidth: (s) => String(s).length * 5,
    splitTextToSize: (s) => String(s == null ? '' : s).split('\n'), text: (s) => texte.push(...[].concat(s).map(String)) };
  // Was der Zeichner sonst am Blatt aufruft (Schrift, Farbe, Linien), hat hier keine Wirkung.
  V.drawDocumentSheet(new Proxy(doc, { get: (o, k) => (k in o ? o[k] : (typeof k === 'string' && !k.startsWith('_') ? () => {} : undefined)) }), id);
  return texte.join('\n');
}
const liest = (o) => /givenName|familyName|secondLastName|ersonenNamen/.test(JSON.stringify(o.datenSchema || {}));

test('[Vorbereitung·Name] jedes Logikmodul ab Werk: weder das Blatt noch seine Datei nennt einen zurückgehaltenen Namensteil', async () => {
  let gemessen = 0;
  for (const p of PRODUKTE) {
    const { V } = ladeKern({ produkt: p.slug, zusatzBindungen: ZUSATZ });
    await depot(V);
    for (const m of vorbereitungen(V)) {
      const lies = () => V.__zusatz.dokumentHTML(m.id) + gezeichnet(V, m.id) + JSON.stringify(V.__zusatz.dokumentDatensatz(m.id));
      zurueckhalten(V, false);
      assert.ok(teile(lies()).length > 0, p.slug + '/' + m.id + ': Kontrolle, ohne Zurückhalten steht der Name da');
      zurueckhalten(V, true);
      assert.deepEqual(teile(lies()), [], p.slug + '/' + m.id);
      gemessen++;
    }
  }
  assert.ok(gemessen > 0, 'Vorbedingung: es gibt solche Vorbereitungen');
});

// The second family name follows the family name, in every output (2026-12-25): alone it would stand there as the family name.
test('[Vorbereitung·Name] nur der Nachname zurückgehalten: es steht genau der Vorname', async () => {
  const { V } = ladeKern({ produkt: PRODUKTE[0].slug, zusatzBindungen: ZUSATZ });
  await depot(V);
  V.sensibelFeldSetzen('identity', 'familyName', true);
  // Das Gegenstück im Zuschnitt nennt die Person über einen Verweis; auch dort steht nur der Vorname.
  assert.deepEqual(teile(V.__zusatz.dokumentHTML(vorbereitung(V))), ['Quirinalda']);
});

test('[Vorbereitung·Name] nur der zweite Nachname zurückgehalten: Vor- und Nachname stehen', async () => {
  const { V } = ladeKern({ produkt: PRODUKTE[0].slug, zusatzBindungen: ZUSATZ });
  await depot(V);
  V.sensibelFeldSetzen('identity', 'secondLastName', true);
  assert.deepEqual(teile(V.__zusatz.dokumentHTML(vorbereitung(V))), ['Quirinalda', 'Xanthmarker']);
});

test('[Vorbereitung·Klasse] jede Leseart, die einen Namen liefern kann, liest ihn ohne den zurückgehaltenen Teil', async () => {
  const { V } = ladeKern({ produkt: PRODUKTE[0].slug, zusatzBindungen: ZUSATZ });
  await depot(V);
  const instrument = { sektor: 'advanceCare', feld: 'provisionInstruments', diskriminante: { feld: 'instrument', wert: 'will' }, unterfeld: 'personsNamedInTheWill' };
  const datenSchema = {
    feld: { typ: 'feld', sektor: 'identity', feld: 'familyName' },
    verbinden: { typ: 'verbinden', teile: [{ sektor: 'identity', feld: 'familyName' }, { sektor: 'identity', feld: 'secondLastName' }], trenner: ' ' },
    personenNamen: { typ: 'personenNamen', sektor: 'advanceCare', feld: 'heirsBriefOverview' },
    personenNamenUnterfeld: { typ: 'personenNamen', sektor: 'people', feld: 'childrenAndDependants', unterfeld: 'person' },
    listenfeldPersonenNamen: Object.assign({ typ: 'listenfeldPersonenNamen' }, instrument),
  };
  const lies = () => V.__zusatz._logikModulGenerator({ id: 'probe', datenSchema, abschnitte: [] }).datenLesen();
  const offen = lies();
  for (const k of Object.keys(datenSchema)) assert.ok(teile(JSON.stringify(offen[k])).length > 0, k + ': Kontrolle');
  const vorher = JSON.stringify(V.getData().sektoren.identity);
  zurueckhalten(V, true);
  assert.deepEqual(teile(JSON.stringify(lies())), []);
  assert.equal(JSON.stringify(V.getData().sektoren.identity), vorher, 'das Depot selbst bleibt unverändert');
});

test('[Vorbereitung·PDF] die fertige Datei trägt keinen zurückgehaltenen Namensteil', async () => {
  for (const [an, erwartet] of [[false, true], [true, false]]) {
    const k = ladeMitAusgabe({ produkt: PRODUKTE[0].slug, zusatzBindungen: ZUSATZ });
    await depot(k.V);
    zurueckhalten(k.V, an);
    k.V.flowDokumentDateiSichern(vorbereitung(k.V), undefined, 'aufbewahren');
    assert.equal(await warteAufDateien(k, 1, 20000), 1, 'das PDF wurde ausgegeben');
    const anhaenge = (await k.V.pdfAnhaengeLesen(await k.bytes(0))).map((a) => Buffer.from(a.bytes).toString('utf8')).join('');
    assert.ok(anhaenge.length > 0, 'Kontrolle: die Datei steckt im PDF');
    assert.equal(teile(anhaenge).length > 0, erwartet, 'zurückgehalten: ' + an);
  }
});

test('[Vorbereitung·PDF-Kopf] die Person unter dem Titel: gefiltert bei jeder Vorbereitung, voll bei einer eigenen Erklärung', async () => {
  const { V } = ladeKern({ produkt: PRODUKTE[0].slug, zusatzBindungen: ZUSATZ });
  await depot(V);
  vorbereitungen(V);
  const ids = V.__zusatz._logikModuleAlle(V.getData()).filter(Boolean).map((m) => m.id);
  assert.ok(ids.length > 0, 'Vorbedingung: es gibt Vorbereitungen');
  for (const id of ids) assert.equal(teile(gezeichnet(V, id)).length, 3, id + ': Kontrolle, ohne Zurückhalten steht der Name im Kopf');
  zurueckhalten(V, true);
  for (const id of ids) assert.deepEqual(teile(gezeichnet(V, id)), [], id);
  assert.equal(teile(gezeichnet(V, 'patientenverfuegung')).length, 3, 'die eigene Erklärung behält den Namen');
});

/* A document that the person signs herself (`dokAusgabe.signedByPerson`) needs the whole name in its head, else it can be void. The mark counts
   only for a module of the product; the rule of the extract stays for every other one (U2-ADR-245, addendum). */
test('[Vorbereitung·PDF-Kopf·Pro] ein Dokument, das die Person selbst unterschreibt, trägt den vollen Namen, jeder Auszug daneben den gefilterten', async () => {
  const { V } = ladeKern({ produkt: PRO, zusatzBindungen: ZUSATZ });
  await depot(V);
  const all = V.__zusatz._logikModuleAlle(V.getData()).filter(Boolean);
  const signed = all.filter((m) => m.dokAusgabe && m.dokAusgabe.signedByPerson === true).map((m) => m.id);
  if (OEFFENTLICH) assert.ok(signed.length === 0 || signed.length === 4);   // the public part ships none of them; the counter-check below runs there too
  else assert.equal(signed.length, 4, 'Vorbedingung: vier Dokumente ab Werk tragen das Kennzeichen');
  for (const m of all) assert.equal(teile(gezeichnet(V, m.id)).length, 3, m.id + ': Kontrolle, ohne Zurückhalten steht der Name im Kopf');
  zurueckhalten(V, true);
  for (const m of all) assert.equal(teile(gezeichnet(V, m.id)).length, signed.includes(m.id) ? 3 : 0, m.id);
});

test('[Vorbereitung·PDF-Kopf·Fremd] ein fremdes Modul bekommt mit dem Kennzeichen „signedByPerson“ keinen zurückgehaltenen Namen in den Kopf', async () => {
  for (const produkt of new Set([PRODUKTE[0].slug, PRO])) {
    const { V } = ladeKern({ produkt, zusatzBindungen: ZUSATZ });
    await depot(V);
    const foreign = JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, 'tests/fixtures/erbschein-vorbereitung-logikmodul.json'), 'utf8'));
    foreign.id = 'fremder-auszug';   // the id of a module of the product is refused
    foreign.dokAusgabe.signedByPerson = true;
    V.getData().logikModule = [foreign];
    assert.equal(V._modulOderVorlage('fremder-auszug').dokAusgabe.signedByPerson, true, 'das Kennzeichen ist gelesen (Positivkontrolle)');
    assert.equal(teile(gezeichnet(V, 'fremder-auszug')).length, 3, produkt + ': Kontrolle, ohne Zurückhalten steht der Name im Kopf');
    zurueckhalten(V, true);
    assert.deepEqual(teile(gezeichnet(V, 'fremder-auszug')), [], produkt);
  }
});
