'use strict';
/* Kern leeren, W08 (22.12.2026; Entscheidung 19.12.2026 „Alles raus aus dem Kern“): Wo der Kern Name, Anschrift, Kinder und Partner findet,
   welche Gruppe der Navigation ein Bereich hat, welche Felder der Geburts-Assistent liest und vor welchem Feld eine Warnung steht, sagt das
   Inhalts-Modul `bereich-ablauf`; die Satzstücke der Personalien stehen in `vorsorge-texte`.
   Abnahme: Ein Produkt, dessen Personen-Bereich anders heißt, schreibt Name, Anschrift und Kind allein durch Module an seinen Ort, ohne
   Kern-Änderung. Ohne das Modul bleibt ein Depot, wie es ist. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');

// Der öffentliche Zuschnitt führt nicht jedes Produkt; dort läuft die Probe über die Produkte, die er baut.
const baubar = (slug) => PRODUKTE.some((p) => p.slug === slug);
const QUELLE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const INHALT = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;
const ZUSATZ = ['_BEREICH_ABLAUF', '_BEREICH_ORTE', '_identitaetPersonalienSatz', '_personalienSatz', 'anschriftFuerAusgabe', 'anschriftVorschlagUebernehmen',
  'feldZeileHTML', 'feldDefFuer', '_supplyHeadcount', '_bereichOrtPartnerId', 'institutionReferenzStellen',
  'depotHatNamen', 'depotHatGeburtsdatum', '_gueltigkeitGeburtsdatum', '_eigenerDepotName', '_rowReferenceNameById', 'aktuellerAnkerName'];
const kopie = (w) => JSON.parse(JSON.stringify(w));
const ordner = [];
after(() => { for (const d of ordner) fs.rmSync(d, { recursive: true, force: true }); });

function laden(text) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-leeren-w08-'));
  ordner.push(d);
  const p = path.join(d, 'vivodepot.html');
  fs.writeFileSync(p, text);
  return ladeKern({ htmlPfad: p, zusatzBindungen: ZUSATZ }).V;
}
// Das Produkt mit umgebauten Inhalts-Modulen; `umbauen` bekommt die gebackene Liste und gibt die neue zurück.
function produktMit(slug, umbauen) {
  const text = testProduktText(QUELLE, { slug });
  assert.match(text, INHALT, 'der Produktbau setzt den Steckplatz');
  return text.replace(INHALT, (z, vor, liste, nach) => vor + JSON.stringify(umbauen(JSON.parse(liste))) + nach);
}

/* Zwei Bereiche unter anderen Namen, mit anderen Feldnamen. Kein Name davon steht im Kern. */
const FELD = (id, typ, mehr) => Object.assign({ id, typ, label: id }, mehr);
const FREMDE_BEREICHE = { modulTyp: 'bereich', moduleVersion: 1, herkunft: 'probe', sprache: 'de', kennung: 'probe/personen', bereiche: {
  'xx-person': { id: 'xx-person', icon: 'user', label: 'XX Person', sektionen: [{ id: 'xx-a', label: 'A', felder: [FELD('street', 'text'), FELD('houseNumber', 'text'),
    FELD('postalCode', 'text'), FELD('city', 'text'), FELD('givenName', 'text'), FELD('xxOrtAlt', 'text'), FELD('xxStrasseAlt', 'text')] }] },
  'xx-menschen': { id: 'xx-menschen', icon: 'user', label: 'XX Menschen', sektionen: [{ id: 'xx-b', label: 'B', felder: [FELD('xxNeuName', 'text'), FELD('xxNeuDatum', 'datum'),
    FELD('xxNeuArt', 'text'), FELD('xxPartner', 'ref', { entitaet: 'person' }),
    FELD('xxKinder', 'liste', { unterFelder: [FELD('person', 'ref', { entitaet: 'person' }), FELD('type', 'text')] })] }] },
} };
// Die Jahre eines Datums und die Teile einer Anschrift sind keine Namen des Produkts; ohne sie gilt kein Datum als möglich und keine Anschrift als vollständig.
const EIGENER_ABLAUF = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', 'bereich-ablauf-inhalt-modul.json'), 'utf8')).eintraege;
const FREMDER_ABLAUF = { modulTyp: 'inhalt', inhalt: 'bereich-ablauf', moduleVersion: 1, eintraege: {
  orte: { person: 'xx-person', vorname: 'givenName', nachname: 'familyName', geburtsdatum: 'xxGeboren', anschriftAlt: ['xxStrasseAlt', 'xxOrtAlt'], menschen: 'xx-menschen', kinder: 'xxKinder', partner: 'xxPartner' },
  personFields: { first: 'givenName', last: 'familyName', born: 'xxGeboren' },
  dateYears: EIGENER_ABLAUF.dateYears, addressFields: EIGENER_ABLAUF.addressFields,
  cluster: { 'xx-person': 'alltag' },
  geburt: { name: 'xxNeuName', geburtsdatum: 'xxNeuDatum', beziehung: 'xxNeuArt', beziehungVorgabe: 'xx-kind', assistent: 'xxwiz' },
  feldWarnung: [{ bereich: 'xx-person', feld: 'street', satz: 'kryptoSeedWarnungVorFeld' }],
} };
async function wirkung(text) {
  const V = laden(text);
  await V.depotAnlegen('kern-leeren-w08-pw');
  V.akteurSelbstErklaeren('Maria Mustermann');
  const d = V.getData();
  d.bereichsModule = [kopie(FREMDE_BEREICHE)];
  d.sektoren['xx-person'] = { xxStrasseAlt: 'Lindenweg 4', xxOrtAlt: '80331 München' };
  d.sektoren['xx-menschen'] = { xxNeuName: 'Lina Muster', xxNeuDatum: '2026-10-01' };
  d.anschriftVorschlaege = { 'xx-person': { street: 'Lindenweg', houseNumber: '4' } };
  V._alleModulRegisterAusDepotAnmelden(d);
  const z = V.__zusatz;
  const zeileAlt = z.anschriftFuerAusgabe('xx-person').zeile;
  const uebernommen = V.anschriftVorschlagUebernehmen('xx-person');
  const kind = V._gebwizKindEintragErstellen();
  const s = V.getData().sektoren;
  return { zeileAlt, uebernommen, strasse: s['xx-person'].street || null, kind: kind ? kind.idx : null,
    kinder: (s['xx-menschen'].xxKinder || []).map((x) => x.type), personen: z._supplyHeadcount({}).anzahl,
    cluster: (z._BEREICH_ABLAUF.cluster || {})['xx-person'] || null,
    warnung: z.feldZeileHTML(z.feldDefFuer('xx-person', 'street'), '', 'xx-person', true).includes('feld-warnung-vor') };
}

test('[Kern leeren W08] ein Produkt mit anders benannten Bereichen findet Anschrift, Kind, Gruppe und Warnung allein durch sein Modul', async () => {
  const fremd = await wirkung(produktMit('privat-de', (ab) => ab.filter((m) => m.inhalt !== 'bereich-ablauf').concat([FREMDER_ABLAUF])));
  assert.deepEqual(fremd, { zeileAlt: 'Lindenweg 4, 80331 München', uebernommen: true, strasse: 'Lindenweg', kind: 0, kinder: ['xx-kind'], personen: 2,
    cluster: 'alltag', warnung: true });
  // Rot-Beweis: mit dem Modul des Produkts kennt derselbe Kern diese Bereiche nicht.
  const eigen = await wirkung(produktMit('privat-de', (ab) => ab));
  assert.deepEqual(eigen, { zeileAlt: '', uebernommen: false, strasse: null, kind: null, kinder: [], personen: 1, cluster: null, warnung: false });
});

test('[Kern leeren W08b] Name und Geburtsdatum der Person liest der Kern dort, wo das Modul sie nennt', async () => {
  const lesen = async (text) => {
    const V = laden(text);
    await V.depotAnlegen('kern-leeren-w08-pw');
    const d = V.getData();
    d.sektoren['xx-person'] = { givenName: 'Maria', familyName: 'Muster', xxGeboren: '1970-01-15' };
    const z = V.__zusatz;
    return [z.depotHatNamen(), z.depotHatGeburtsdatum(), z._gueltigkeitGeburtsdatum(), z._eigenerDepotName()];
  };
  assert.deepEqual(await lesen(produktMit('privat-de', (ab) => ab.filter((m) => m.inhalt !== 'bereich-ablauf').concat([FREMDER_ABLAUF]))),
    [true, true, '1970-01-15', 'Maria Muster']);
  // Rot-Beweis: mit dem Modul des Produkts liest derselbe Kern diesen Bereich nicht.
  assert.deepEqual(await lesen(produktMit('privat-de', (ab) => ab)), [false, false, '', '']);
});

test('[Kern leeren W08b] eine Vollmacht nennt sich nach ihrer Zeile in der Liste, die das Vorsorge-Modul nennt', async () => {
  const V = laden(testProduktText(QUELLE, { slug: 'privat-de' }));
  await V.depotAnlegen('kern-leeren-w08-pw');
  V.getData().sektoren.advanceCare = { provisionInstruments: [{ id: 'vm-1', instrument: 'bank-power-of-attorney', storageLocation: 'Beispielordner' }] };
  assert.match(V.__zusatz._rowReferenceNameById('bank-power-of-attorney', 'vm-1'), /Beispielordner/);
  assert.equal(V.__zusatz._rowReferenceNameById('bank-power-of-attorney', 'fehlt'), '');
});

test('[Kern leeren W08] ohne das Modul bleibt ein Depot unverändert', async () => {
  const V = laden(produktMit('privat-de', (ab) => ab.filter((m) => m.inhalt !== 'bereich-ablauf')));
  await V.depotAnlegen('kern-leeren-w08-pw');
  V.akteurSelbstErklaeren('Maria Mustermann');
  const d = V.getData();
  Object.assign(d.sektoren, { identity: { givenName: 'Maria', streetAddress: 'Lindenweg 4' }, people: { guidedBirthEntryChildsNameNot: 'Lina Muster', childrenAndDependants: [] } });
  d.anschriftVorschlaege = { identity: { street: 'Lindenweg' } };
  V.setData(d);
  const vorher = kopie([V.getData().sektoren, V.getData().anschriftVorschlaege]);
  assert.equal(V.anschriftVorschlagUebernehmen('identity'), false);
  assert.equal(V._gebwizKindEintragErstellen(), null);
  assert.deepEqual(kopie([V.getData().sektoren, V.getData().anschriftVorschlaege]), vorher, 'nichts geht verloren, nichts kommt dazu');
});

for (const { slug } of PRODUKTE) {
  test('[Kern leeren W08] ' + slug + ': Orte, Gruppen, Personalien-Satz und die Warnung vor dem Seed-Feld', async () => {
    const V = laden(testProduktText(QUELLE, { slug }));
    const z = V.__zusatz;
    assert.ok(Object.isFrozen(z._BEREICH_ABLAUF) && Object.isFrozen(z._BEREICH_ORTE));
    assert.equal(Object.keys(z._BEREICH_ABLAUF.cluster).length, 13, 'jeder eingebaute Bereich hat eine Gruppe');
    assert.deepEqual(V.INHALT_MODUL_VERWORFEN, []);
    assert.equal(z._personalienSatz({ name: 'Maria Muster', geburtsdatum: '1970-01-15', geburtsort: 'Köln', adresse: 'Lindenweg 4, 80331 München' }),
      'Maria Muster, geboren am 15.01.1970 in Köln, wohnhaft in Lindenweg 4, 80331 München', 'in jeder Sprache deutsch');
    const def = z.feldDefFuer('administration', 'seedPhraseStorageLocation');
    if (!def) return;   // das Produkt zeigt das Feld nicht
    const html = z.feldZeileHTML(def, '', 'administration', true);
    const warnung = html.indexOf('feld-warnung-vor');
    assert.ok(warnung >= 0, 'die Warnung steht am Feld');
    assert.ok(warnung < html.search(/<(input|textarea|div class="feld-wert)/), 'und zwar davor');
  });
}

test('[Kern leeren W08] der Verweis auf eine Institution nennt den Bereich der Menschen aus dem Textsatz', async () => {
  for (const [slug, name] of [['pro-de', 'Meine Menschen'], ['pro-en', 'My people']].filter(([s]) => baubar(s))) {
    const V = laden(testProduktText(QUELLE, { slug }));
    await V.depotAnlegen('kern-leeren-w08-pw');
    const d = V.getData();
    const feld = V.MENSCHEN_REGISTER_FELD.unterFelder.find((u) => u.typ === 'ref' && u.entitaet === 'institution').id;
    d.institutionen = [{ id: 'i-1', name: 'Beispielpraxis' }];
    d.menschen = [{ id: 'p-1', name: 'Erika Beispiel', [feld]: { ref: 'i-1' } }];
    V.setData(d);
    assert.deepEqual(V.__zusatz.institutionReferenzStellen('i-1').map((s) => s.sektorLabel), [name], slug);
  }
});
