'use strict';
/* BEFUND PRIVATER-KONTAKT-IM-EMPFAENGERKREIS (22.12.2026, HOCH; Nachtrag zu U2-ADR-156): ein Eintrag der Personenliste mit dem Haken
   „Privat“ ging mit Namen und Telefonnummer in die Datei, den Code, das PDF und das Fach eines Empfängerkreises.
   Jetzt gilt der Haken in jedem engen Baustein. Selbst Eingetragenes (Notfallkontakt) bleibt, Bevollmächtigte erscheinen nur mit ihrer
   Rolle, der weite Baustein bleibt weit (U2-ADR-156 §3). Alle Personen sind erfunden.
   Rot-Beweis: am Stand davor stehen Name und Telefonnummer des privaten Kontakts in Datei, Code und PDF. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'Kreis-Privat-2026!';
const PRIVAT = { id: 'p-privat', name: 'Paula Verborgen', tel: '0309', nichtMitgeben: true };
const OFFEN = { id: 'p-offen', name: 'Otto Offen', tel: '0308' };

async function depot(sektoren, ohnePrivat) {
  const { V } = ladeKern({ produkt: 'privat-de', zusatzBindungen: ['_empfaengerFaecherFuerSchreibweg', '_kreisUnterfelderZurueckHTML'] });
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Erika');
  const d = V.getData();
  d.menschen.push(Object.assign({}, OFFEN));
  if (!ohnePrivat) d.menschen.push(Object.assign({}, PRIVAT));
  for (const [sek, felder] of Object.entries(sektoren || {})) d.sektoren[sek] = Object.assign({}, d.sektoren[sek], JSON.parse(JSON.stringify(felder)));
  V.setData(d);
  return V;
}
const kreis = (id) => ({ id: 'k', name: 'Probe', bausteine: [id], ausnahmen: [] });
const enge = (V) => V.empfaengerBausteineAlle().filter((b) => !b.weit).map((b) => b.id);
const weite = (V) => V.empfaengerBausteineAlle().filter((b) => b.weit).map((b) => b.id);
const datei = (V, id, opt) => JSON.stringify(V.empfaengerZuschnittModell(kreis(id), undefined, opt));
const pdf = (V, id) => JSON.stringify(V.empfaengerPdfModell(kreis(id)).modell);
const nennt = (s) => s.includes(PRIVAT.name) || s.includes(PRIVAT.tel);
const VOLLMACHT = { advanceCare: { provisionInstruments: [{ id: 'v-1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge',
  authorizedPersons: [{ ref: PRIVAT.id }, { ref: OFFEN.id }] }] } };

test('[Kreis·Privat·Klasse] kein enger Baustein gibt einen privaten Kontakt der Personenliste mit, in Datei, Code und PDF', async () => {
  const V = await depot();
  const ids = enge(V);
  assert.ok(ids.length >= 10, 'Kontrolle: es gibt enge Bausteine');
  assert.ok(ids.some((id) => datei(V, id).includes(OFFEN.name)), 'Kontrolle: ein Baustein trägt die Personenliste');
  for (const id of ids) {
    assert.equal(nennt(datei(V, id)), false, id + ' · Datei');
    assert.equal(nennt(datei(V, id, { ohneMitschrift: true, ohneDateien: true })), false, id + ' · Code');
    assert.equal(nennt(pdf(V, id)), false, id + ' · PDF');
  }
});

test('[Kreis·Privat] der weite Baustein nimmt alle Menschen mit, auch private', async () => {
  const V = await depot();
  assert.ok(weite(V).length >= 1);
  for (const id of weite(V)) assert.ok(nennt(datei(V, id)), id);
});

test('[Kreis·Privat] selbst Eingetragenes bleibt: der Notfallkontakt geht mit, auch wenn er in der Liste privat ist', async () => {
  const V = await depot({ health: { emergencyContacts: [{ ref: PRIVAT.id }] } });
  assert.ok(nennt(datei(V, 'notfall')));
  assert.ok(pdf(V, 'notfall').includes(PRIVAT.name));
});

test('[Kreis·Privat] Bevollmächtigte: die private Person steht nur mit ihrer Rolle da, Zahl und Reihenfolge bleiben', async () => {
  const V = await depot(VOLLMACHT);
  const id = 'bereich:advanceCare';
  const z = V.empfaengerZuschnittModell(kreis(id));
  const refs = z.sektoren.advanceCare.provisionInstruments[0].authorizedPersons.map((r) => r.ref);
  assert.deepEqual(refs, [undefined, OFFEN.id], 'keine Kennung der privaten Person');
  assert.deepEqual(z.menschen.map((m) => m.name), [OFFEN.name]);
  const text = pdf(V, id);
  assert.ok(text.includes('Privat, ' + OFFEN.name) && !nennt(text));
  assert.equal(z.sektoren.advanceCare.provisionInstruments[0].authorizedPersons[0].override, 'Privat', 'der Empfänger liest „Privat“, nicht „nicht hinterlegt“');
  // Ein eigener Text am Verweis nennt sie auch nicht.
  V.getData().sektoren.advanceCare.provisionInstruments[0].authorizedPersons[0].override = 'Paula eigener Text';
  for (const b of enge(V)) assert.ok(!datei(V, b).includes('Paula eigener Text') && !pdf(V, b).includes('Paula eigener Text'), b);
  assert.equal(V.getData().sektoren.advanceCare.provisionInstruments[0].authorizedPersons[0].override, 'Paula eigener Text', 'das Depot selbst bleibt unverändert');
});

test('[Kreis·Privat·Fach] ein enges Fach öffnet die volle Personenliste nur ohne privaten Kontakt, sonst eine eigene ohne ihn', async () => {
  const material = { kennung: 'f-1', fachKeyRoh: 'AA==', fachSchluessel: { iv: 'AA==', ct: 'AA==' }, kdfSalt: 'AA==' };
  const namen = (V, id) => {
    V.getData().empfaengerkreise = [Object.assign(kreis(id), material)];
    return V.__zusatz._empfaengerFaecherFuerSchreibweg(V.getData())[0].namen;
  };
  const eigene = (V, id) => { namen(V, id); return JSON.stringify(V.__zusatz._empfaengerFaecherFuerSchreibweg(V.getData())[0].ownLists); };
  assert.ok(namen(await depot(null, true), 'bereich:people').includes('menschen'), 'Kontrolle: ohne private Kontakte öffnet das Fach die Liste');
  const v = await depot(VOLLMACHT);
  const vollmacht = eigene(v, 'bereich:advanceCare');
  assert.ok(vollmacht.includes('provisionInstruments') && vollmacht.includes('"Privat"') && !nennt(vollmacht) && !vollmacht.includes(PRIVAT.id), 'die Vollmacht bleibt im Fach, die private Person nur mit ihrer Rolle');
  v.getData().sektoren.advanceCare.provisionInstruments[0].authorizedPersons[0].override = 'Paula eigener Text';
  assert.ok(!namen(v, 'bereich:advanceCare').some((n) => n.includes('provisionInstruments')) && !eigene(v, 'bereich:advanceCare').includes('Paula eigener Text'), 'ein eigener Text am Verweis geht nicht mit');
  const V = await depot();
  assert.ok(!namen(V, 'bereich:people').includes('menschen') && eigene(V, 'bereich:people').includes(OFFEN.name) && !nennt(eigene(V, 'bereich:people')));
  assert.ok(namen(V, weite(V)[0]).includes('menschen'), 'das weite Fach öffnet sie ganz');
});

const MATERIAL = { kennung: 'f-1', fachKeyRoh: 'AA==', fachSchluessel: { iv: 'AA==', ct: 'AA==' }, kdfSalt: 'AA==' };
test('[Kreis·Privat·Doppelrolle] Notfallkontakt und bevollmächtigt: der Kontakt geht mit, die Vollmacht nennt ihn nirgends', async () => {
  const V = await depot(Object.assign({ health: { emergencyContacts: [{ ref: PRIVAT.id }] } }, VOLLMACHT));
  let mitVollmacht = 0;
  for (const id of enge(V)) {
    const z = V.empfaengerZuschnittModell(kreis(id));
    const zeilen = (z.sektoren.advanceCare || {}).provisionInstruments;
    if (zeilen) { mitVollmacht++; assert.ok(!JSON.stringify(zeilen).includes(PRIVAT.id) && !nennt(JSON.stringify(zeilen)), id + ' · Datei'); }
    V.getData().empfaengerkreise = [Object.assign(kreis(id), MATERIAL)];
    const namen = V.__zusatz._empfaengerFaecherFuerSchreibweg(V.getData())[0].namen;
    assert.ok(!(namen.includes('menschen') && namen.some((n) => n.includes('provisionInstruments'))), id + ' · Fach öffnet Name und Vollmacht zusammen');
  }
  assert.ok(mitVollmacht >= 2, 'Kontrolle: Bausteine mit Vollmacht');
  assert.ok(nennt(datei(V, 'notfall')), 'der Notfallkontakt selbst bleibt');
});

test('[Kreis·Privat·Verweis] eine nachgezogene Bankvollmacht bringt keine private Person mit', async () => {
  // Eine nachgezogene Zeile trägt nur, was der Katalog bei ihrer Art führt (KREIS-NACHGEZOGENE-VOLLMACHT-UNGEFILTERT, 23.12.2026).
  const zeilen = [
    { id: 'v-bank', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank', proposedPerson2: { ref: PRIVAT.id }, personsNamedInTheWill: [{ ref: PRIVAT.id }] },
    { id: 'v-vorsorge', instrument: 'enduring-power-of-attorney', authorizedPersons: [{ ref: OFFEN.id }, { ref: PRIVAT.id }] },
    { id: 'v-vormund', instrument: 'guardian-nomination', proposedPerson2: { ref: PRIVAT.id } },
  ];
  const V = await depot({ advanceCare: { provisionInstruments: zeilen },
    finance: { accounts: [{ id: 'b-1', bankingPowersOfAttorneyFrom: zeilen.map((z) => ({ ref: z.id })) }] } });
  const s = datei(V, 'bereich:finance');
  assert.ok(s.includes('v-bank') && s.includes(OFFEN.name), 'Kontrolle: die Zeile ist nachgezogen');
  const keiner = (wann) => { for (const id of enge(V)) assert.ok(!nennt(datei(V, id)) && !datei(V, id).includes(PRIVAT.id) && !nennt(pdf(V, id)), id + wann); };
  keiner('');
  V.sensibelFeldSetzen('advanceCare', 'liste:provisionInstruments:guardian-nomination:proposedPerson2', true);
  keiner(' · Unterfeld zurückgenommen');
});

test('[Kreis·Privat] ohne private Kontakte ändert sich am Zuschnitt nichts, der Haken wirkt sofort', async () => {
  const V = await depot(VOLLMACHT);
  const p = V.getData().menschen.find((m) => m.id === PRIVAT.id);
  delete p.nichtMitgeben;
  assert.ok(nennt(datei(V, 'bereich:people')) && pdf(V, 'bereich:advanceCare').includes(PRIVAT.name));
  p.nichtMitgeben = true;
  assert.ok(!nennt(datei(V, 'bereich:people')) && !pdf(V, 'bereich:advanceCare').includes(PRIVAT.name));
});

test('[Kreis·Privat·Anzeige] der Kasten „Nicht mitgeschickt“ nennt der Inhaberin die zurückgehaltenen Kontakte, der weite Kreis nicht', async () => {
  const V = await depot();
  const kasten = (id) => V.__zusatz._kreisUnterfelderZurueckHTML(kreis(id));
  assert.ok(kasten('bereich:people').includes(PRIVAT.name) && !kasten('bereich:people').includes(OFFEN.name));
  assert.ok(!kasten(weite(V)[0]).includes(PRIVAT.name));
  assert.ok(!kasten('bereich:housing').includes(PRIVAT.name), 'ein Kreis ohne Personenliste hält keinen Kontakt zurück');
});

test('[Kreis·Privat·Inhaberin] der eigene Eintrag mit dem Haken „Privat“ geht mit, auch ohne gespeicherte Kennung der Inhaberin', async () => {
  const V = await depot();
  const ich = V.getData().menschen.find((m) => m.name === 'Erika');
  assert.ok(ich, 'Vorbedingung: die Inhaberin steht in der Liste');
  ich.nichtMitgeben = true;
  V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  delete V.getData().inhaberPersonId;
  assert.ok(V.empfaengerZuschnittModell(kreis('bereich:people')).menschen.some((m) => m.id === ich.id));
});

test('[Kreis·Privat·Anzeige] ein privater Kontakt ohne Namen steht mit seiner Telefonnummer im Kasten', async () => {
  const V = await depot();
  delete V.getData().menschen.find((m) => m.id === PRIVAT.id).name;
  assert.ok(V.__zusatz._kreisUnterfelderZurueckHTML(kreis('bereich:people')).includes(PRIVAT.tel + ' (Privat)'));
});
