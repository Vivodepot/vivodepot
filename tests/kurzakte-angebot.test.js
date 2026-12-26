'use strict';
/* KURZAKTE-GIBT-NICHT-ANGEBOTENES-MIT und NOTFALL-WIDERSPRUCH-ZIEHT-VOLLMACHTEN-NACH (22.12.2026, HOCH). Die Patientenkurzakte trug Anschrift, Geschlecht und die Vorsorgedokumente
   samt Name, Telefon und E-Mail der Bevollmächtigten; die Übersicht vor dem Export bot nichts davon an. Dieselbe Klasse an der
   Notfall-Ausgabe: der Widerspruch gegen die Notvertretung zog alle Vollmachten und den Ehegatten nach. Am Konto stand im PDF der Finanzen
   der geschützte Ablageort der Bankvollmacht.
   Rot-Beweis: am Stand vor dem Fix fallen [Angebot], [Kein Häkchen], [Einzeln], [Notfall] und [Bankvollmacht·Ablageort], die Gegenproben bleiben grün. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const ANSCHRIFT = ['identity/street', 'identity/houseNumber', 'identity/postalCode', 'identity/city'];
const LISTE = 'advanceCare/provisionInstruments', WIDERSPRUCH = 'advanceCare/spousalRepresentationObjection', EHE = 'people/spouseOrCivilPartner';
const SPUR = { anschrift: ['KANstrasse', 'KANort', '99999'], vollmacht: ['KANvertreterin', '0301111', 'vertretung@example.org'], ehe: ['KANehegatte', '0302222'] };

async function depot() {
  const { V } = ladeKern({ zusatzBindungen: ['AB_WERK_SPRACHE_PRODUKT'] });
  await V.depotAnlegen('kurzakte-angebot-passwort');
  V.akteurSelbstErklaeren('Tester');
  for (const [k, w] of Object.entries({ givenName: 'KANvorname', familyName: 'KANnachname', birthDate: '1960-05-04', gender: 'w',
    street: 'KANstrasse', houseNumber: '17', postalCode: '99999', city: 'KANort' })) V.sektorFeldSetzen('identity', k, w);
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'KANallergie' }]);
  const d = V.getData();
  d.menschen = (d.menschen || []).concat([
    { id: 'p-vertretung', name: 'KANvertreterin', tel: '0301111', email: 'vertretung@example.org' },
    { id: 'p-ehe', name: 'KANehegatte', tel: '0302222' }]);
  d.sektoren.advanceCare = Object.assign({}, d.sektoren.advanceCare, {
    provisionInstruments: [{ id: 'v1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'gesundheit', authorizedPersons: [{ ref: 'p-vertretung' }] }],
    spousalRepresentationObjection: 'ja' });
  d.sektoren.people = Object.assign({}, d.sektoren.people, { spouseOrCivilPartner: { ref: 'p-ehe' } });
  V.setData(d);
  return V;
}
const schluessel = (e) => e.sektor + '/' + e.feld;
const angebot = (V, format) => { const m = V.exportUebersichtModell('health', format); return m.enthalten.concat(m.zurueckgehalten); };
async function kurzakte(V, gewaehlt, format) {
  let r;
  await V.exportAuswahlEphemerAnwenden(angebot(V, format || 'fhir-ips'), new Set(gewaehlt), (o) => { r = JSON.stringify(V.fhirIpsBundle(undefined, o)); });
  return r;
}
const drin = (text, spuren) => spuren.filter((s) => text.includes(s));

for (const format of ['fhir-ips', 'isik']) {
  test('[Angebot·' + format + '] Anschrift, Geschlecht und Vorsorgedokumente stehen in der Übersicht', async () => {
    const V = await depot(), an = new Set(angebot(V, format).map(schluessel));
    assert.deepEqual(ANSCHRIFT.concat(['identity/gender', LISTE, WIDERSPRUCH, EHE]).filter((k) => !an.has(k)), []);
  });
}

test('[Zusatz] trägt das Sprachmodul den Text, nennt die Zeile die Kontaktdaten; sonst bleibt der Feldname', async () => {
  const V = await depot(), k = 'strings:mitnahme_kurzakte_provisionInstruments.text';
  const zeile = (format) => angebot(V, format).find((e) => schluessel(e) === LISTE).label;
  // Wie der Text ankommt: in der Sprachbasis des Produkts und im Fach der aktiven Sprache.
  const saetze = [V.__zusatz.AB_WERK_SPRACHE_PRODUKT.texte, V._TEXTSATZ_MODUL_REGISTRY[V.textsatzSpracheAktiv()]['']];
  for (const satz of saetze) delete satz[k];
  await null;
  const name = zeile('fhir-ips');
  assert.ok(name && !name.includes('mitnahme_'), 'ohne den Text steht der Feldname da: ' + name);
  for (const satz of saetze) satz[k] = 'KANtext';
  await null;
  assert.deepEqual([zeile('fhir-ips'), zeile('isik')], ['KANtext', 'KANtext']);
  assert.ok(!V.exportUebersichtModell('advanceCare').enthalten.some((e) => e.label === 'KANtext'), 'im eigenen Bereich bleibt der Feldname');
});

test('[Kein Häkchen] nichts Freiwilliges geht mit, Name und Geburtsdatum bleiben', async () => {
  const t = await kurzakte(await depot(), []);
  assert.deepEqual(drin(t, Object.values(SPUR).flat()), []);
  assert.ok(!t.includes('"gender"'));
  assert.ok(t.includes('KANnachname') && t.includes('1960-05-04'));
});

test('[Einzeln] jede Wahl bringt genau ihre Angaben mit', async () => {
  const faelle = [[ANSCHRIFT, 'anschrift'], [[LISTE], 'vollmacht'], [[WIDERSPRUCH, EHE], 'ehe']];
  for (const [wahl, art] of faelle) {
    const t = await kurzakte(await depot(), wahl);
    for (const [k, spuren] of Object.entries(SPUR)) assert.deepEqual(drin(t, spuren), k === art ? spuren : [], art + ' gewählt, geprüft ' + k);
  }
  const ohneEhe = await kurzakte(await depot(), [WIDERSPRUCH]);
  assert.deepEqual(drin(ohneEhe, SPUR.ehe), []);
});

test('[Gegenprobe] alles gewählt: nichts wird gestrichen', async () => {
  const V = await depot();
  const t = await kurzakte(V, angebot(V, 'fhir-ips').map(schluessel).concat(ANSCHRIFT, [LISTE, WIDERSPRUCH, EHE]));
  assert.deepEqual(drin(t, Object.values(SPUR).flat()).length, Object.values(SPUR).flat().length);
});

test('[Bankvollmacht] was die Kurzakte nicht trägt, bietet sie nicht an', async () => {
  const V = await depot(), d = V.getData();
  d.sektoren.advanceCare.provisionInstruments[0].typeOfPowerOfAttorney = 'bank';
  delete d.sektoren.advanceCare.spousalRepresentationObjection;
  V.setData(d);
  const an = angebot(V, 'fhir-ips').map(schluessel);
  assert.ok(!an.includes(LISTE) && !an.includes(EHE));
});

test('[Notfall] der Widerspruch gegen die Notvertretung zieht weder Vollmacht noch Ehegatten nach', async () => {
  const V = await depot();
  const felder = [{ bereich: 'advanceCare', feld: 'spousalRepresentationObjection', label: 'Widerspruch', wert: 'ja' }];
  const t = JSON.stringify(V.fhirIpsBundle(undefined, { sensibel: true, anlass: { anlass: { titel: 'Notfall' }, felder } }));
  assert.deepEqual(drin(t, SPUR.vollmacht.concat(SPUR.ehe)), []);
  assert.ok(t.includes('"Consent"'), 'der Widerspruch selbst bleibt');
});

test('[Bankvollmacht·Ablageort] das PDF der Finanzen nennt am Konto die Person, nicht den geschützten Ablageort', async () => {
  const V = await depot(), d = V.getData();
  Object.assign(d.sektoren.advanceCare.provisionInstruments[0], { typeOfPowerOfAttorney: 'bank', storageLocation: 'KANablage' });
  d.sektoren.finance = Object.assign({}, d.sektoren.finance, { accounts: [{ id: 'k1', note: 'KANkonto', bankingPowersOfAttorneyFrom: [{ ref: 'v1' }] }] });
  V.setData(d);
  for (const bau of ['bereichVollModell', 'docxBereichModell']) {
    const ohne = JSON.stringify(V[bau]('finance', {})), mit = JSON.stringify(V[bau]('finance', { sensibel: true }));
    assert.ok(ohne.includes('KANkonto') && ohne.includes('KANvertreterin'), bau);
    assert.ok(!ohne.includes('KANablage'), bau + ' ohne Freigabe');
    assert.ok(mit.includes('KANablage'), bau + ' mit Freigabe');
  }
  // Ohne genannte Person steht die Art der Vollmacht da, nie „nicht hinterlegt“ für etwas, das es gibt.
  d.sektoren.advanceCare.provisionInstruments[0].authorizedPersons = [];
  V.setData(d);
  const wert = V.rowReferenceText({ ref: 'v1' }, 'bank-power-of-attorney');
  assert.ok(wert && !wert.includes('KANablage'), 'Art statt leer');
  assert.ok(JSON.stringify(V.bereichVollModell('finance', {})).includes(wert), 'die Art steht im PDF');
});
