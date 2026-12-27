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

// The rows of the PDF of the contacts, computed by the format file itself (as in tests/anschrift-ausgaben-spiegel.test.js).
const peopleForPdf = (V) => require('../tools/lib/format-code.js').tablesOf('vcard', fs.readFileSync(path.join(__dirname, '..', 'formats', 'vcard.js'), 'utf8'),
  V.FORMAT_KERNEL).mechanics['vcard-menschen.pdf@1'].pdf(V._releasedPeople('vcard'));

async function depot() {
  const { V } = ladeKern({ produkt: PRODUKTE[0].slug,
    zusatzBindungen: ['bereichDatensatz', '_withheldPeople', '_dokumentPersonEinbetten', 'formatVertreterAufloesen',
      'personZurAusgabe'] });
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Erika');
  V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  V.sektorFeldSetzen('identity', 'familyName', 'Probeheim');
  V.ankerNameAusIdentitaetSpeisen();
  assert.equal(V.situationPdfMeta(null).generierer, 'Erika Probeheim', 'Vorbedingung: der Name steht im Fuß');
  return V;
}
const namen = (V) => ({ situation: V.situationPdfMeta(null).generierer, anlass: V.anlassPdfMeta(null).generierer,
  gesamt: V.vollDepotPdfMeta().generierer, absender: (V.anfrageAbsender() || {}).name || '', notfallkarte: V.cardMeta().name });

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
  assert.equal(V.cardMeta().name, 'Erika');
  V.personHinzufuegen({ name: 'Nora Notfall', tel: '+49 30 1111111' });
  const nora = V.getData().menschen.find((m) => m.name === 'Nora Notfall');
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: nora.id }]);
  const notfall = V.cardContactsQrText();
  assert.ok(notfall && !notfall.includes('Probeheim'), String(notfall));
});

test('[Name·zurückgehalten] Empfänger-PDF: der zurückgehaltene Nachname steht in keiner gedruckten Angabe', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const teile = V.empfaengerPdfModell({ name: 'Nachbarin', bausteine: [], ausnahmen: [] });
  assert.ok(!JSON.stringify(teile.modell).includes('Probeheim'), JSON.stringify(teile.modell));
});

test('[Name·zurückgehalten] Kreis-Ausschnitt: das Register trägt die Inhaberin gefiltert', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  V.personHinzufuegen({ name: 'Nora Nachbarin' });
  const weit = V.empfaengerBausteineAlle().find((b) => b.weit);
  const kreis = { name: 'Familie', bausteine: [weit.id], ausnahmen: [] };
  const namen = () => V.empfaengerZuschnittModell(kreis).menschen.map((m) => m.name);
  assert.ok(namen().includes('Erika') && !namen().includes('Erika Probeheim') && namen().includes('Nora Nachbarin'), namen().join());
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

test('[Name·zurückgehalten] Fach: trägt jede Person des Registers, die Inhaberin ohne den zurückgehaltenen Namensteil', async () => {
  const V = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  V.personHinzufuegen({ name: 'Nora Nachbarin' });
  const weit = V.empfaengerBausteineAlle().find((b) => b.weit);
  // Ein Kreis mit Fachmaterial (nur die Form, die der Schreibweg verlangt; keine Verschlüsselung in dieser Probe).
  V.getData().empfaengerkreise = [{ id: 'k1', name: 'Familie', kennung: 'k1', bausteine: [weit.id], ausnahmen: [],
    fachKeyRoh: 'x', fachSchluessel: 'x', kdfSalt: 'x' }];
  const [fach] = V._empfaengerFaecherFuerSchreibweg();
  assert.ok(!fach.namen.includes('menschen'), 'die volle Einheit nennte den zurückgehaltenen Namensteil');
  const namen = fach.ownLists.find((e) => e.name === 'menschen').wert.map((m) => m.name);
  assert.ok(namen.includes('Erika') && namen.includes('Nora Nachbarin') && !namen.some((n) => n.includes('Probeheim')), namen.join());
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

/* BEFUND NAME-IM-PERSONENBLOCK (22.12.2026, HOCH): verweist eine mitgegebene Angabe auf die Person selbst, ging ihr zurückgehaltener
   Nachname aus dem Personenregister mit: im Block `personen` des Datensatzes, in der Vertretung der Patientenkurzakte, in den
   Personenfeldern einer Antwort, in der vCard aus einem Sub-Depot. Rot-Beweis: am Stand vor dem Fix sind diese Fälle rot. */
async function depotMitMir(uebrig = {}) {
  const V = await depot();
  const ich = V.getData().menschen.find((m) => m.name === 'Erika Probeheim');
  Object.assign(ich, { familyName: 'Probeheim', givenName: 'Erika', tel: '+49 30 2222222' }, uebrig);
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: ich.id }]);
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'enduring-power-of-attorney',
    typeOfPowerOfAttorney: 'vorsorge', dateOfLastChange: '2026-01-02', authorizedPersons: [{ ref: ich.id }] });
  return { V, ich };
}
const meineAngaben = (ds, id) => (ds.personen || []).find((p) => p.ref === id);

test('[Name·Personenblock] Datensatz einer Zusammenstellung: der Block trägt nur den freigegebenen Teil, mit Freigabe den vollen', async () => {
  const { V, ich } = await depotMitMir();
  const block = (opt) => meineAngaben(V.zusammenstellungDatensatz(['health.emergencyContacts'], null, opt), ich.id);
  assert.equal(block({ sensibel: true }).name, 'Erika Probeheim', 'Vorbedingung: ohne Zurückhaltung steht er da');
  V.sensibelFeldSetzen('identity', 'familyName', true);
  assert.deepEqual({ ...block({}) }, { ref: ich.id, name: 'Erika', givenName: 'Erika' });
  assert.deepEqual({ ...block({ sensibel: true }) }, { ref: ich.id, name: 'Erika Probeheim', familyName: 'Probeheim', givenName: 'Erika' });
  V.sensibelFeldSetzen('identity', 'givenName', true);
  assert.deepEqual({ ...block({}) }, { ref: ich.id });
});

test('[Name·Personenblock] Datensatz jedes Anlasses und jedes Bereichs: nirgends der zurückgehaltene Nachname', async () => {
  const { V } = await depotMitMir();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  let mitBlock = 0;
  for (const a of V.anlaesseAlle()) {
    const ds = V.anlassDatensatz(a.id, {});
    if (ds && ds.personen) mitBlock++;
    assert.ok(!JSON.stringify(ds).includes('Probeheim'), 'Anlass ' + a.id);
    assert.ok(!JSON.stringify(V.situationModell(a.id)).includes('Probeheim'), 'Blatt ' + a.id);
  }
  for (const b of V.bereicheAlle()) {
    const ds = V.__zusatz.bereichDatensatz(b.id, {});
    if (ds && ds.personen) mitBlock++;
    assert.ok(!JSON.stringify(ds).includes('Probeheim'), 'Bereich ' + b.id);
  }
  assert.ok(mitBlock > 0, 'Vorbedingung: mindestens ein Datensatz trägt den Block');
});

test('[Name·Personenblock] eine andere Person mit demselben Nachnamen behält im Block alle drei Namensangaben', async () => {
  const { V } = await depotMitMir();
  V.getData().menschen.push({ id: 'person-hans', name: 'Hans Probeheim', familyName: 'Probeheim', givenName: 'Hans' });
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: 'person-hans' }]);
  V.sensibelFeldSetzen('identity', 'familyName', true);
  assert.deepEqual({ ...meineAngaben(V.zusammenstellungDatensatz(['health.emergencyContacts'], null, {}), 'person-hans') },
    { ref: 'person-hans', name: 'Hans Probeheim', familyName: 'Probeheim', givenName: 'Hans' });
});

test('[Name·Personenblock] Antwort auf eine Anfrage: weder der Block noch die verlangten Personenfelder noch die Übersicht tragen ihn', async () => {
  const { V, ich } = await depotMitMir();
  const anfrage = { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Beispielstelle', zweck: 'Probe', grundlage: 'Probe', vorgang: 'NAME-1',
    gestelltAm: '2026-12-22', gueltigBis: '2099-12-31', antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid' },
    felder: [{ kennung: 'health.emergencyContacts', zweck: 'Probe', pflicht: true,
      personFelder: ['people.person/name', 'people.person/familyName', 'people.person/givenName', 'people.person/telephone'] }] };
  const g = V.anfragePruefen(anfrage);
  assert.ok(g.gueltig, JSON.stringify(g));
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const ds = V.anfrageAntwortDatensatz(anfrage, {});
  const p = meineAngaben(ds, ich.id);
  assert.equal(p.name, 'Erika');
  assert.equal(p.telephone, '+49 30 2222222', 'das übrige Verlangte geht mit');
  assert.ok(!JSON.stringify(ds).includes('Probeheim'), JSON.stringify(p));
  const zeilen = V.anfragePersonZeilen(anfrage, ['health.emergencyContacts']);
  assert.ok(zeilen.length && !JSON.stringify(zeilen).includes('Probeheim'), JSON.stringify(zeilen));
});

test('[Name·Personenblock] Patientenkurzakte: die Vertretung trägt den Nachnamen nur mit Freigabe', async () => {
  const { V } = await depotMitMir();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const vertretung = (frei) => V.fhirIpsBundle(new Date(2026, 11, 20), { sensibel: frei }).entry
    .map((e) => e.resource).filter((r) => r.resourceType === 'RelatedPerson');
  assert.ok(vertretung(false).length, 'Vorbedingung: eine Vertretung steht darin');
  assert.ok(!JSON.stringify(vertretung(false)).includes('Probeheim'), JSON.stringify(vertretung(false)));
  const n = vertretung(true)[0].name[0];
  assert.deepEqual([n.text, n.family, [...n.given]], ['Erika Probeheim', 'Probeheim', ['Erika']]);
  assert.ok(!JSON.stringify(V.fhirIpsBundle(new Date(2026, 11, 20), {})).includes('Probeheim'), 'ganzes Bündel');
});

test('[Name·Personenblock] Kreis-Ausschnitt: auch die getrennten Namensteile im Register sind gefiltert', async () => {
  const { V, ich } = await depotMitMir();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const weit = V.empfaengerBausteineAlle().find((b) => b.weit);
  const m = V.empfaengerZuschnittModell({ name: 'Familie', bausteine: [weit.id], ausnahmen: [] }).menschen.find((x) => x.id === ich.id);
  assert.ok(!JSON.stringify(m).includes('Probeheim'), JSON.stringify(m));
  assert.equal(V.getData().menschen.find((x) => x.id === ich.id).familyName, 'Probeheim', 'gespeichert bleibt er');
});

test('[Name·Personenblock] vCard der Kontakte aus einem Sub-Depot: die Inhaberin dort steht mit ihren freigegebenen Teilen', async () => {
  const { V, uuid } = await mitSubDepot();
  V.subKontextBetreten(uuid);
  const D = V.getData();
  V.sektorFeldSetzen('identity', 'givenName', 'Gertrud');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  let sie = D.menschen.find((m) => m.id === D.inhaberPersonId);
  if (!sie) { sie = { id: 'person-gertrud' }; D.menschen.push(sie); D.inhaberPersonId = sie.id; }
  Object.assign(sie, { name: 'Gertrud Mustermann', familyName: 'Mustermann', givenName: 'Gertrud' });
  assert.ok(V.vcardMenschen().includes('Mustermann'), 'Vorbedingung: sie steht als Kontakt darin');
  V.sensibelFeldSetzen('identity', 'familyName', true);
  assert.ok(V.vcardMenschen().includes('FN:Gertrud') && !V.vcardMenschen().includes('Mustermann'), V.vcardMenschen());
  assert.ok(!JSON.stringify(peopleForPdf(V)).includes('Mustermann'));
  V.sensibelFeldSetzen('identity', 'givenName', true);
  assert.ok(!V.vcardMenschen().includes('Gertrud'));
  assert.equal(V.__zusatz._withheldPeople().filter((e) => e.id === sie.id).length, 1, 'die Box nennt sie als nicht mitgeschickt');
});

test('[Name·Personenblock] Antrag mit Vertretung und Datenfassung eines Dokuments: nur der freigegebene Teil', async () => {
  const { V, ich } = await depotMitMir();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const vertreter = (frei) => V.__zusatz.formatVertreterAufloesen(frei).person;
  assert.deepEqual([vertreter(false).familyName, vertreter(false).givenName, vertreter(true).familyName], [undefined, 'Erika', 'Probeheim']);
  assert.deepEqual({ ...V.__zusatz._dokumentPersonEinbetten({ ref: ich.id }, 'name') }, { ref: ich.id, name: 'Erika' });
});

/* BEFUND KONTAKT-PRIVAT-IM-BLATT (22.12.2026): ein als „Privat“ markierter Kontakt ging mit der Personenliste eines Blatts hinaus. */
test('[Kontakt·Privat] die Personenliste eines Blatts trägt keinen als „Privat“ markierten Kontakt, in keiner Ausgabe', async () => {
  const V = await depot();
  V.getData().menschen.push({ id: 'p-privat', name: 'Paula Verborgen', tel: '0301234', anmerkung: 'Notiz', nichtMitgeben: true },
    { id: 'p-offen', name: 'Olaf Offen', tel: '0305678' });
  let mitListe = 0;
  for (const a of V.anlaesseAlle()) {
    for (const ds of [V.anlassDatensatz(a.id, {}), V.anlassDatensatz(a.id, { sensibel: true }), V.situationModell(a.id)]) {
      const t = JSON.stringify(ds) || '';
      if (t.includes('Olaf Offen')) mitListe++;
      assert.ok(!t.includes('Paula Verborgen') && !t.includes('0301234'), a.id);
    }
  }
  assert.ok(mitListe > 0, 'Vorbedingung: ein Blatt trägt die Personenliste');
  assert.equal(V.getData().menschen.filter((m) => m.id === 'p-privat').length, 1, 'im Depot bleibt er');
});

/* BEFUND NOTFALL-AUSGABE-NENNT-ZURUECKGEHALTENEN-NAMEN (22.12.2026): die Karte zeigte den Namen gefiltert, ihre Datei und ihre Anhänge nicht. */
test('[Name·Notfall] Patientenkurzakte und Datensatz der Notfallkarte tragen den Nachnamen nicht, die übrigen Zeilen der Karte schon', async () => {
  const { V, ich } = await depotMitMir();
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: ich.id }]);
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  assert.ok(JSON.stringify(V.notfallIpsBundle(new Date(2026, 11, 22))).includes('Probeheim'), 'Vorbedingung: freigegeben steht er darin');
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const ips = JSON.stringify(V.notfallIpsBundle(new Date(2026, 11, 22)));
  const ds = JSON.stringify(V.cardRecord(V.cardModel()));
  assert.ok(ips.includes('Erika') && !ips.includes('Probeheim'), ips);
  assert.ok(ds.includes('Erika') && !ds.includes('Probeheim'), ds);
  assert.equal(V.personName({ ref: ich.id }, true), 'Erika Probeheim', 'danach gilt die Anzeige in der App wieder voll');
});

test('[Name·Personenblock] zweiter Nachname zurückgehalten: der Familienname im Register verliert nur ihn', async () => {
  const { V, ich } = await depotMitMir();
  V.sektorFeldSetzen('identity', 'secondLastName', 'Zweitname');
  Object.assign(ich, { name: 'Erika Probeheim Zweitname', familyName: 'Probeheim Zweitname' });
  V.sensibelFeldSetzen('identity', 'secondLastName', true);
  assert.equal(V.__zusatz.personZurAusgabe(ich).familyName, 'Probeheim');
  V.sensibelFeldSetzen('identity', 'secondLastName', false);
  V.sensibelFeldSetzen('identity', 'givenName', true);
  const nurFamilie = V.__zusatz.personZurAusgabe(ich);
  assert.deepEqual([nurFamilie.familyName, nurFamilie.givenName], ['Probeheim Zweitname', undefined]);
});

test('[Name·Personenblock] die ausdrückliche Freigabe kommt in Personenliste, Antwort und Antrag an; eigener Text am Verweis geht vor', async () => {
  const { V, ich } = await depotMitMir();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const mitListe = V.anlaesseAlle().map((a) => a.id).filter((id) => JSON.stringify(V.anlassDatensatz(id, { sensibel: true }) || '').includes('+49 30 2222222'));
  assert.ok(mitListe.length, 'Vorbedingung: ein Blatt trägt die Personenliste');
  for (const id of mitListe) {
    assert.ok(JSON.stringify(V.anlassDatensatz(id, { sensibel: true })).includes('Probeheim'), id + ' freigegeben');
    assert.ok(!JSON.stringify(V.anlassDatensatz(id, {})).includes('Probeheim'), id + ' zurückgehalten');
  }
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: ich.id }]);
  const anfrage = { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Beispielstelle', zweck: 'Probe', grundlage: 'Probe', vorgang: 'NAME-2',
    gestelltAm: '2026-12-22', gueltigBis: '2099-12-31', antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid' },
    felder: [{ kennung: 'health.emergencyContacts', zweck: 'Probe', pflicht: true, personFelder: ['people.person/familyName'] }] };
  assert.equal(meineAngaben(V.anfrageAntwortDatensatz(anfrage, { sensibel: true }), ich.id).familyName, 'Probeheim');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'), /formatVertreterAufloesen\(!!\(opt && opt\.sensibel\)\)/);
  const liste = V.getData().sektoren.advanceCare.provisionInstruments;
  liste[0].authorizedPersons = [{ ref: ich.id, override: 'Erika P., Tochter' }];
  assert.ok(JSON.stringify(V.fhirIpsBundle(new Date(2026, 11, 20), {})).includes('Erika P., Tochter'), 'eigener Text am Verweis');
});

/* BEFUND KBV-PKA-NENNT-ZURUECKGEHALTENEN-NAMEN (22.12.2026, HOCH): der Weg las die Identität ungefiltert. Sein Profil verlangt den
   Familiennamen; er ist darum Pflichtangabe wie das Geschlecht: ohne Freigabe entsteht keine Datei, auch keine am Bereichs-PDF. */
test('[Name·KBV-PKA] zurückgehaltener Familienname: ohne Freigabe keine Datei, mit Häkchen oder Freigabe der volle Name', async () => {
  const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
  const { kvnr } = require('../tools/isik-validieren.js');
  const { V } = ladeKern();
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  const familie = V.getData().sektoren.identity.familyName, vorname = V.getData().sektoren.identity.givenName;
  const pflicht = V.formatDocumentsKennungen('kbv-pka').map((k) => V.kennungZuSelektor(k)).filter(Boolean).map((s) => ({ sektor: s.sektorId, feld: s.feldId }));
  const alle = pflicht.map((e) => e.sektor + '/' + e.feld);
  assert.ok(alle.includes('identity/familyName'), 'die Übersicht des Wegs bietet den Familiennamen an');
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const mit = async (gewaehlt) => {
    let r = null;
    await V.exportAuswahlEphemerAnwenden(pflicht, new Set(gewaehlt), (o) => { r = V.formatDocuments('kbv-pka', '2026-12-22T12:00:00Z', o); });
    return r;
  };
  const ohne = await mit(alle.filter((k) => k !== 'identity/familyName'));
  assert.equal(ohne.bundles.length, 0);
  assert.ok(ohne.gruende.includes('sensibel-nicht-freigegeben'), JSON.stringify(ohne.gruende));
  const an = await mit(alle);
  assert.equal(an.bundles.length, 1, JSON.stringify(an.gruende));
  const patient = (r) => r.bundles[0].entry.map((e) => e.resource).find((x) => x.resourceType === 'Patient').name[0];
  assert.equal(patient(an).family, familie);
  assert.equal(patient(V.formatDocuments('kbv-pka', '2026-12-22T12:00:00Z', { sensibel: true })).family, familie);
  V.sensibelFeldSetzen('identity', 'givenName', true);
  const ohneVorname = patient(await mit(alle));
  assert.ok(ohneVorname.given === undefined && !ohneVorname.text.includes(vorname), 'der Vorname ist keine Pflicht und bleibt zurück');
});

/* BEFUND ZWEITER-NACHNAME-IM-PDF (25.12.2026): the overview of an area offers first and family name, not the second family name. Without the family name the
   second one alone stood in footer, header and record. It follows the family name wherever a name is built. */
async function withSecond(options) {
  const { V } = ladeKern(Object.assign({ produkt: PRODUKTE[0].slug }, options));
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Erika');
  for (const [f, w] of Object.entries({ givenName: 'Erika', familyName: 'Probeheim', secondLastName: 'Zweitname', birthDate: '1960-05-05' })) V.sektorFeldSetzen('identity', f, w);
  V.ankerNameAusIdentitaetSpeisen();
  return V;
}
const everyName = (V) => Object.assign(namen(V), { header: V.vollDepotPdfMeta().person, vcard: V.vcardIdentitaet(),
  credential: V.formatSerialisieren(V.exportFormatFuerId('sd-jwt-vc-identitaet').baue({})),
  summary: JSON.stringify(V.fhirIpsBundle(new Date(2026, 11, 25), {}).entry.map((e) => e.resource).find((x) => x.resourceType === 'Patient')) });
async function under(V, offered, ticked) {
  let out = null;
  await V.exportAuswahlEphemerAnwenden(offered.map((feld) => ({ sektor: 'identity', feld })), new Set(ticked.map((f) => 'identity/' + f)), () => { out = everyName(V); });
  return out;
}
const withSecondName = (all) => Object.keys(all).filter((k) => all[k].includes('Zweitname'));
test('[Name·second] follows the family name in every built name: overview, mark at the vault, ticked alone; with the family name it is there', async () => {
  const V = await withSecond();
  const all = Object.keys(everyName(V));
  assert.deepEqual(withSecondName(everyName(V)), all, 'precondition: nothing held back, it is in every name');
  assert.deepEqual(withSecondName(await under(V, ['givenName', 'familyName'], [])), [], 'neither ticked, the second one not offered');
  assert.deepEqual(withSecondName(await under(V, ['givenName', 'familyName'], ['givenName'])), [], 'only the first name ticked');
  assert.deepEqual(withSecondName(await under(V, ['givenName', 'familyName'], ['familyName'])), all, 'family name ticked');
  assert.deepEqual(withSecondName(await under(V, ['givenName', 'familyName', 'secondLastName'], ['secondLastName'])), [], 'ticked alone: no name on its own');
  assert.deepEqual(withSecondName(await under(V, ['familyName', 'secondLastName'], ['familyName'])), [], 'its own "no" still holds');
  V.sensibelFeldSetzen('identity', 'familyName', true);
  assert.deepEqual(withSecondName(everyName(V)), [], 'the family name is marked at the vault');
});
test('[Name·second·Red proof] without the rule the second family name alone is the name', async (t) => {
  const rule = "return held(feld) || (feld === personField(second) && held(personField(last)));";
  const text = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(text.split(rule).length, 2, 'the rule stands exactly once');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'second-name-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const htmlPfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(htmlPfad, text.replace(rule, 'return held(feld);'));
  const V = await withSecond({ htmlPfad, backen: true });
  assert.ok(withSecondName(await under(V, ['givenName', 'familyName'], [])).includes('header'));
});
