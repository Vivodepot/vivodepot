'use strict';
/* Rot-Beweis: am Kanon vor dem Fix (5469803ec8) waren Fußzeile, Absender und Identitätsnachweis rot (Nachstellung im Befundbericht).
   BEFUND NAME-ZURUECKGEHALTEN (20.12.2026, HOCH): Vorname, Nachname oder zweiter Nachname zurückgehalten, der Name geht trotzdem in den
   PDF-Fuß und in den Absender einer Anfrage. Zurückhalten gilt für die Weitergabe; ohne freigegebenen Rest steht kein Name da. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');

async function depot() {
  const { V } = ladeKern({ produkt: PRODUKTE[0].slug });
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Erika');
  V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  V.sektorFeldSetzen('identity', 'familyName', 'Probeheim');
  V.ankerNameAusIdentitaetSpeisen();
  assert.equal(V.situationPdfMeta(null).generierer, 'Erika Probeheim', 'Vorbedingung: der Name steht im Fuß');
  return V;
}
const namen = (V) => ({ situation: V.situationPdfMeta(null).generierer, anlass: V.anlassPdfMeta(null).generierer,
  gesamt: V.vollDepotPdfMeta().generierer, absender: (V.anfrageAbsender() || {}).name || '', notfallkarte: V.notfallKartenMeta().name });

test('[Name·zurückgehalten] der Nachname steht in keinem Ersteller- und Absendernamen', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  for (const [weg, name] of Object.entries(namen(V))) assert.equal(name, 'Erika', weg);
});

test('[Name·zurückgehalten] alles zurückgehalten: kein Name; wieder freigegeben: der volle', async () => {
  const V = await depot();
  for (const f of ['givenName', 'familyName']) V.sensibelFeldSetzen('identity', f, true);
  for (const [weg, name] of Object.entries(namen(V))) assert.equal(name, '', weg);
  for (const f of ['givenName', 'familyName']) V.sensibelFeldSetzen('identity', f, false);
  for (const [weg, name] of Object.entries(namen(V))) assert.equal(name, 'Erika Probeheim', weg);
});

test('[Name·zurückgehalten] an der Kennung: eine andere Person mit demselben Nachnamen bleibt, wie sie steht', async () => {
  const V = await depot();
  V.getData().menschen.push({ id: 'person-hans', name: 'Hans Probeheim' });
  V.sensibelFeldSetzen('identity', 'familyName', true);
  assert.equal(V.personNameZurAusgabe('person-hans', 'Hans Probeheim'), 'Hans Probeheim');
});

test('[Name·zurückgehalten] je Ausgang: zurückgehalten ohne Nachname, ausdrücklich freigegeben mit ihm', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const faelle = {
    anlassFuss: (frei) => V.anlassPdfMeta(null, frei).generierer,
    gesamtFuss: (frei) => V.vollDepotPdfMeta(undefined, frei).generierer,
    gesamtKopf: (frei) => V.vollDepotPdfMeta(undefined, frei).person,
    absender: (frei) => V.anfrageAbsender(frei).name,
  };
  for (const [weg, lies] of Object.entries(faelle)) {
    assert.equal(lies(false), 'Erika', weg + ' zurückgehalten');
    assert.equal(lies(true), 'Erika Probeheim', weg + ' freigegeben');
  }
});

test('[Name·zurückgehalten] Patientenkurzakte: ohne Freigabe kein Nachname, mit Freigabe mit ihm', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const patient = (frei) => JSON.stringify(V.fhirIpsBundle(new Date(2026, 11, 20), { sensibel: frei }).entry
    .map((e) => e.resource).find((r) => r.resourceType === 'Patient'));
  assert.ok(!patient(false).includes('Probeheim'), patient(false));
  assert.ok(patient(true).includes('Probeheim'));
});

test('[Name·zurückgehalten] vCard und Notfallkarte: dieselbe Regel wie für jede andere zurückgehaltene Angabe', async () => {
  const V = await depot();
  V.sektorFeldSetzen('identity', 'email', 'erika@example.org');
  for (const f of ['familyName', 'email']) V.sensibelFeldSetzen('identity', f, true);
  const vcard = V.vcardIdentitaet();
  assert.ok(!vcard.includes('Probeheim') && !vcard.includes('erika@example.org'), vcard);
  assert.equal(V.notfallKartenMeta().name, 'Erika');
  V.personHinzufuegen({ name: 'Nora Notfall', tel: '+49 30 1111111' });
  const nora = V.getData().menschen.find((m) => m.name === 'Nora Notfall');
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: nora.id }]);
  const notfall = V.notfallKontakteVcard();
  assert.ok(notfall && !notfall.includes('Probeheim'), String(notfall));
});

test('[Name·zurückgehalten] Empfänger-PDF: der zurückgehaltene Nachname steht in keiner gedruckten Angabe', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const teile = V.empfaengerPdfModell({ name: 'Nachbarin', bausteine: [], ausnahmen: [] });
  assert.ok(!JSON.stringify(teile.modell).includes('Probeheim'), JSON.stringify(teile.modell));
});

test('[Name·zurückgehalten] Kreis-Ausschnitt: das Register trägt die Inhaberin gefiltert; fürs Fach bleibt es vergleichbar', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  V.personHinzufuegen({ name: 'Nora Nachbarin' });
  const weit = V.empfaengerBausteineAlle().find((b) => b.weit);
  const kreis = { name: 'Familie', bausteine: [weit.id], ausnahmen: [] };
  const namen = (opt) => V.empfaengerZuschnittModell(kreis, undefined, opt).menschen.map((m) => m.name);
  assert.ok(namen().includes('Erika') && !namen().includes('Erika Probeheim') && namen().includes('Nora Nachbarin'), namen().join());
  assert.ok(namen({ fuerFach: true }).includes('Erika Probeheim'));
});

/* Sub-Depot: die handelnde Person kommt aus dem Anker in ein fremdes Depot. */
async function mitSubDepot() {
  const V = await depot();
  const e = await V.subDepotAnlegen({ bezeichnung: 'Mutter', inhaberin: 'Gertrud Mustermann', verwaltungsTyp: 'verwaltet', akzent: 'sand' }, 'pw');
  await V.subDepotVertrauenOeffnen(e.depotUUID, 'pw');
  return { V, uuid: e.depotUUID };
}
const namenImSub = (V) => V.getData().menschen.map((m) => m.name);

test('[Name·zurückgehalten] Sub-Depot, erstes Betreten, alles zurückgehalten: kein Teil des Namens dort', async () => {
  const { V, uuid } = await mitSubDepot();
  for (const f of ['givenName', 'familyName']) V.sensibelFeldSetzen('identity', f, true);
  V.subKontextBetreten(uuid);
  assert.ok(!JSON.stringify(V.getData().menschen).includes('Erika'), namenImSub(V).join('|'));
});

test('[Name·zurückgehalten] Sub-Depot: eine fremde Erika ist nicht die handelnde Person; erneutes Betreten legt keine zweite an', async () => {
  const { V, uuid } = await mitSubDepot();
  V.subKontextBetreten(uuid);
  V.getData().menschen.length = 0;
  V.getData().menschen.push({ id: 'fremde-erika', name: 'Erika' });
  await V.subKontextVerlassen();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  V.subKontextBetreten(uuid);
  const erste = V.getData().menschen.filter((m) => m.name === 'Erika');
  assert.equal(erste.length, 2, namenImSub(V).join('|'));
  await V.subKontextVerlassen();
  V.subKontextBetreten(uuid);
  assert.equal(V.getData().menschen.length, 2, namenImSub(V).join('|'));
});

test('[Name·zurückgehalten] Empfänger-PDF mit Blättern, die auf die Person selbst verweisen: nirgends der Nachname', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const ich = V.getData().menschen.find((m) => m.name === 'Erika Probeheim');
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: ich.id }]);
  for (const b of V.empfaengerBausteineAlle().filter((x) => !x.weit)) {
    const teile = V.empfaengerPdfModell({ name: 'Nachbarin', bausteine: [b.id], ausnahmen: [] });
    assert.ok(!JSON.stringify(teile.modell).includes('Probeheim'), b.id);
  }
});

/* Der wirkliche Weg der Person: die Auswahl vor dem Ausgeben, nur für diese eine Ausgabe. */
test('[Name·zurückgehalten] Auswahl vor dem Ausgeben, Nachname abgewählt: weder Inhalt noch Fuß noch Kopf; danach wieder voll', async () => {
  const V = await depot();
  const kandidaten = [{ sektor: 'identity', feld: 'givenName' }, { sektor: 'identity', feld: 'familyName' }];
  const lies = (opt) => ({ inhalt: JSON.stringify(V.vollDepotModell(opt)), meta: V.vollDepotPdfMeta() });
  let gefiltert = null;
  await V.exportAuswahlEphemerAnwenden(kandidaten, new Set(['identity/givenName']), (opt) => { gefiltert = lies(opt); });
  assert.ok(!gefiltert.inhalt.includes('Probeheim'), 'Inhalt');
  assert.equal(gefiltert.meta.generierer, 'Erika', 'Fuß');
  assert.equal(gefiltert.meta.person, 'Erika', 'Kopf');
  const danach = lies({ sensibel: false });
  assert.ok(danach.inhalt.includes('Probeheim'));
  assert.equal(danach.meta.generierer, 'Erika Probeheim');
});

test('[Name·zurückgehalten] Auswahl ohne den Namen als Kandidaten: der Fuß bleibt wie heute', async () => {
  const V = await depot();
  V.sektorFeldSetzen('health', 'insuranceNumber', 'A123456780');
  let fuss = null;
  await V.exportAuswahlEphemerAnwenden([{ sektor: 'health', feld: 'insuranceNumber' }], new Set(), () => { fuss = V.vollDepotPdfMeta().generierer; });
  assert.equal(fuss, 'Erika Probeheim');
});

test('[Name·zurückgehalten] Fach: trägt das ganze Register, auch wenn ein Namensteil zurückgehalten ist', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  V.personHinzufuegen({ name: 'Nora Nachbarin' });
  const weit = V.empfaengerBausteineAlle().find((b) => b.weit);
  // Ein Kreis mit Fachmaterial (nur die Form, die der Schreibweg verlangt; keine Verschlüsselung in dieser Probe).
  V.getData().empfaengerkreise = [{ id: 'k1', name: 'Familie', kennung: 'k1', bausteine: [weit.id], ausnahmen: [],
    fachKeyRoh: 'x', fachSchluessel: 'x', kdfSalt: 'x' }];
  const [fach] = V._empfaengerFaecherFuerSchreibweg();
  assert.ok(fach.namen.includes('menschen'), fach.namen.join());
});

test('[Name·zurückgehalten] Listenzeile und Verweis-Zeile mit der Person selbst: Ausgaben ohne den Nachnamen, mit Freigabe mit ihm', async () => {
  const V = await depot();
  const ich = V.getData().menschen.find((m) => m.name === 'Erika Probeheim');
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'enduring-power-of-attorney', authorizedPersons: [{ ref: ich.id }] });
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const lies = (sensibel) => {
    const m = V.vollDepotModell({ sensibel });
    const teile = [];
    JSON.stringify(m, (k, v) => { if (v && v.eintraege) teile.push(v.eintraege); return v; });
    return JSON.stringify([m, teile]);
  };
  assert.ok(!lies(false).includes('Probeheim'), 'zurückgehalten');
  assert.ok(lies(true).includes('Probeheim'), 'freigegeben');
  assert.ok(!V._verweisExportZeile('person', 'vertretung', { ref: ich.id }).includes('Probeheim'), 'Verweis-Zeile');
});

test('[Name·zurückgehalten] Sub-Depot nach Speichern und Neuöffnen: dieselbe handelnde Person, keine zweite', async () => {
  const { V, uuid } = await mitSubDepot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  V.subKontextBetreten(uuid);
  const vorher = namenImSub(V);
  await V.subKontextVerlassen();
  await V.depotLaden(await V.depotSerialisieren(), 'pw');
  await V.subDepotVertrauenOeffnen(uuid, 'pw');
  V.subKontextBetreten(uuid);
  assert.deepEqual(namenImSub(V), vorher);
});

test('[Name·zurückgehalten] Format-Ausgabe einer ganzen Liste mit Verweis auf die Person selbst: Nachname nur mit Freigabe', async () => {
  const V = await depot();
  const ich = V.getData().menschen.find((m) => m.name === 'Erika Probeheim');
  // Zuerst ein geprüfter Eintrag, danach ein eigener: das führt in den Zweig, der die Liste ohne die geprüften neu schreibt.
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'living-will', authorizedPersons: [{ ref: ich.id }] });
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'enduring-power-of-attorney', authorizedPersons: [{ ref: ich.id }] });
  const stempel = V.getData().urheberschaft.advanceCare;   // Stempel sind eingefroren: die Liste ersetzen
  stempel.provisionInstruments = stempel.provisionInstruments.map((x, i) => (i === 0 ? Object.assign({}, x, { verifiziert: true }) : x));
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const zurueck = [];
  const aus = (opt) => String(V.baueAusMapping('advanceCare', [{ feld: 'provisionInstruments', ziel: 'w' }], Object.assign({ _zurueck: zurueck }, opt)).w);
  assert.ok(aus({}).includes('Erika'), aus({}));
  assert.ok(!aus({}).includes('Probeheim'), aus({}));
  assert.ok(aus({ sensibel: true }).includes('Probeheim'), aus({ sensibel: true }));
  assert.ok(zurueck.some((z) => z.eintragId), 'Vorbedingung: ein geprüfter Eintrag blieb draußen');
});

test('[Name·zurückgehalten] Identitätsnachweis: ein zurückgehaltener zweiter Nachname steht nur mit Freigabe darin', async () => {
  const V = await depot();
  V.sektorFeldSetzen('identity', 'secondLastName', 'Zweitname');
  V.sensibelFeldSetzen('identity', 'secondLastName', true);
  assert.ok(!JSON.stringify(await V.sdJwtVcIdentitaet({})).includes('Zweitname'));
  assert.ok(JSON.stringify(await V.sdJwtVcIdentitaet({ sensibel: true })).includes('Probeheim Zweitname'));
});

test('[Name·zurückgehalten] der Kreis-Dialog zeigt den Hinweis an keiner anderen Bedingung als dem Satz im Textsatz', () => {
  // Den Dialog mit dem echten Satz prüft die Probe des Textsatz-Moduls; hier steht, was der Kern tut.
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const zeile = quelle.split('\n').find((l) => l.includes("textElement('p', 'class=\"einst-hint\"', STRINGS.kreiseNameBleibtHinweis)"));
  assert.ok(zeile, 'die Zeile mit dem Hinweis fehlt im Kreis-Dialog');
  assert.ok(!zeile.includes('nameZurueckgehalten'), 'der Hinweis hängt an keiner Bedingung außer dem Satz im Textsatz');
  assert.ok(zeile.includes('(STRINGS.kreiseNameBleibtHinweis ?'), 'ohne den Satz zeigt der Kern nichts');
});
