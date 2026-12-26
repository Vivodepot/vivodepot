'use strict';
/* Notfallkarte und Zuschnitt aus Modulen (23.12.2026). Der Kern und die Lese-App tragen keine Liste; sie lesen allein die Region
   AB_WERK_CARD, die der Bau aus festen Pfaden füllt.
   Gehalten wird: Bau bricht bei abweichendem, fehlendem, leerem, doppeltem Modul ab · der Kern liest nur die Region, alle Module oder
   keines · ohne sie steht die Notkarte: eine Teilmenge der vollen Karte, nie leer, wenn Name oder Kontakt da ist · nichts aus Depot,
   Mitschrift, Import oder dem Platz der übrigen Inhalts-Module ändert die Listen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');
const { testProduktText } = require('./produkt-test-backen.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { NOTFALL_KARTE_KENNUNGEN, NOTFALL_KARTE_PFADE, notfallKarteModuleLesen } = require('../tools/lib/notfall-karte-module.js');
const { BEREICH_TEMPLATE_PFADE_PRIVAT_13 } = require('../tools/lib/vier-produkte.js');
const { imOeffentlichenZuschnitt } = require('../tools/lib/wurzel-kopfzeile.js');
const { sammelAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
const REPO = path.join(__dirname, '..');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');
const mitBibliothekenLesen = (datei) => listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(datei));   // wie der Bau: Bibliotheken und Listen
const KERN = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(REPO, 'vivodepot.html')));
const LESEN = mitBibliothekenLesen(path.join(REPO, 'vivodepot-lesen.html'));
const flach = (x) => JSON.parse(JSON.stringify(x));
const REGION = /(\/\* AB_WERK_CARD:BEGIN \*\/\nconst AB_WERK_CARD = )(.*)(;\n\/\* AB_WERK_CARD:END \*\/)/;
const PW = 'Notfall-Module-2026!';
const BINDUNGEN = ['CARD_COMPLETE', 'CARD_DEFAULT', 'CARD_SWITCHES', 'cardChoice', 'cardMeta', 'angehoerigenCacheModell', '_cardFields'];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'notfall-module-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
// Ein gebautes Produkt mit genau diesen Modulen in der Region (ein Eingriff in die fertige Datei, kein Bauweg).
function kernMit(module, aendern) {
  let text = testProduktText(KERN).replace(REGION, (_, a, alt, e) => a + JSON.stringify(module(JSON.parse(alt))) + e);
  if (aendern) text = aendern(text);
  const datei = path.join(tmp, 'kern-' + (++n) + '.html');
  fs.writeFileSync(datei, text);
  return ladeKern({ htmlPfad: datei, zusatzBindungen: BINDUNGEN }).V;
}
async function gefuellt(V, mehr) {
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.sektoren.identity = { givenName: 'Anna', familyName: 'Muster', birthDate: '1950-01-02' };
  d.menschen = [{ id: 'p1', name: 'Berta Beispiel', tel: '030 1234' }, { id: 'p2', name: 'Ohne Nummer' }];
  d.sektoren.health = { bloodType: 'A+', chronicConditionsDiagnoses: 'DIAGNOSE', emergencyContacts: [{ ref: 'p1' }, { ref: 'p2' }] };
  if (mehr) mehr(d);
  return V;
}
const karte = (V) => flach(V.cardModel());
const KLASSE = (m) => P._unsigniertesModulKlassifizieren(m, m.inhalt + '.json');
const bauen = (module, kern = KERN) => P._abWerkModuleAufText(kern, module.map(KLASSE), 'vivodepot.html').quelle;

test('[Notfallkarte·Module] Kern und Lese-App tragen keine Liste; gebaut stehen dort genau die Module der festen Pfade', () => {
  for (const text of [KERN, LESEN]) {
    assert.equal(text.match(REGION)[2], 'Object.freeze([])');
    assert.doesNotMatch(text, /\{ sektor: '[a-zA-Z]+', feld: '[a-zA-Z:-]+'/);
  }
  assert.deepEqual(JSON.parse(testProduktText(KERN).match(REGION)[2]), notfallKarteModuleLesen());
  const { V } = ladeKern({ zusatzBindungen: BINDUNGEN });
  const m = Object.fromEntries(notfallKarteModuleLesen().map((x) => [x.inhalt.replace('card-', ''), x.eintraege]));
  assert.equal(V.__zusatz.CARD_COMPLETE, true);
  assert.deepEqual(flach(V.CARD_FIELDS), m.fields);
  assert.deepEqual(flach(ladeLesen().V.CARD_FIELDS), m.fields);
  assert.deepEqual(flach(V.EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER), m['recipient-sheet']);
  assert.deepEqual([...V._ANG_CACHE_ERLAUBT], m['relatives-view'].map((e) => [e.blatt, e.quelle, e.feld].join('|')));
  assert.deepEqual(flach(V.leeresDepot().notfallKarte.auswahl), m.default);
});
test('[Notfallkarte·Module] der Umfang ist festgehalten: jede Erweiterung der Module ist eine Entscheidung', () => {
  const zahl = notfallKarteModuleLesen().map((m) => [m.inhalt.replace('card-', ''), Object.keys(m.eintraege).length]);
  assert.deepEqual(Object.fromEntries(zahl), { fields: 29, switches: 7, default: 7, 'recipient-sheet': 3, 'relatives-view': 87, places: 4 });
});
test('[Notfallkarte·Module] nur Daten; jeder Schalter hat eine Beschriftung in de, en und fr und eine Vorgabe', () => {
  const m = Object.fromEntries(notfallKarteModuleLesen().map((x) => [x.inhalt, x.eintraege]));
  assert.ok(!/"(wandler|getter)"/.test(JSON.stringify(m)), 'keine Kern-Funktion');
  assert.deepEqual(Object.keys(m['card-default']), m['card-switches'].map((s) => s.id));
  const erlaubt = new Set(m['card-fields'].map((e) => e.feld));
  for (const s of m['card-switches']) for (const f of s.felder) assert.ok(erlaubt.has(f), s.id + ': ' + f);
  // Der französische Textsatz geht nicht hinaus; geprüft wird jede Sprache, die der Stand trägt, im Kanon alle drei.
  const sprachen = ['de', 'en', 'fr'].filter((s) => s !== 'fr' || !imOeffentlichenZuschnitt(REPO));
  for (const sprache of sprachen) {
    const texte = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-' + sprache + '-modul.json'), 'utf8')).texte;
    for (const s of m['card-switches'].map((e) => e.textSchluessel).concat('notfallKarteUnvollstaendig')) assert.ok(String(texte['strings:' + s + '.text'] || '').trim(), sprache + ': ' + s);
  }
});
test('[Notfallkarte·Rolle] das Bereichs-Template nennt Feld und Schalter der Notfallkontakte, passend zu den Modulen und zur Lese-App', () => {
  const b = sammelAufloesen(REPO, BEREICH_TEMPLATE_PFADE_PRIVAT_13).map((p) => JSON.parse(fs.readFileSync(p, 'utf8')).bereiche.health).find(Boolean);
  const rolle = b.rollen.notfallKontakte, m = Object.fromEntries(notfallKarteModuleLesen().map((x) => [x.inhalt, x.eintraege]));
  assert.deepEqual(m['card-fields'].filter((e) => e.rolle === 'call').map((e) => [e.sektor, e.feld]), [['health', rolle.feld]]);
  assert.deepEqual(m['card-switches'].filter((s) => s.felder.includes(rolle.feld)).map((s) => s.id), [rolle.schalter]);
  assert.deepEqual(flach(ladeLesen().V.SEKTOREN.find((s) => s.id === 'health').rollen.notfallKontakte), rolle);
});
test('[Notfallkarte·Bau] abweichend, fehlend, doppelt, leer oder unbekannt: das Produkt wird nicht gebaut', () => {
  const soll = notfallKarteModuleLesen();
  assert.match(bauen(soll), /"card-fields"/, 'Positivkontrolle');
  const anders = flach(soll); anders[0].eintraege.push({ sektor: 'finance', feld: 'accounts' });
  assert.throws(() => bauen(anders), /weicht von der Vorgabe ab.*card-fields/);
  assert.throws(() => bauen(soll.slice(1)), /fehlt.*card-fields/);
  assert.throws(() => bauen(soll.concat(soll[3])), /mehrfach.*card-recipient-sheet/);
  assert.throws(() => bauen(soll.concat({ modulTyp: 'inhalt', inhalt: 'card-erfunden', eintraege: [1] })), /unbekanntes Modul.*erfunden/);
  try {
    P.notfallKarteErwartungSetzen(() => { const m = flach(soll); m[0].eintraege = []; return m; });
    assert.throws(() => bauen(soll), /ohne Einträge/);
    P.notfallKarteErwartungSetzen(null);
    assert.throws(() => bauen(soll), /keine Vorgabe/);
  } finally { P.notfallKarteErwartungSetzen(notfallKarteModuleLesen); }
});
test('[Notfallkarte·Bau] nennt ein Rezept keines der Module, trägt das Produkt die Notkarte, nie die Karte eines anderen Rechtsraums; ein Teil baut nicht', async () => {
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  const alle = modulDateienFuer(PRODUKTE.find((p) => p.slug === 'privat-de')).map((d) => ({ basisname: path.basename(d), roh: JSON.parse(fs.readFileSync(d, 'utf8')) }));
  const kern = (liste) => P.produktTextErzeugen(KERN, { modulauswahl: [], vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModule: liste }).text;
  const lesen = (liste) => P.leseTextErzeugen(LESEN, { unsignierteModule: require('../tools/lib/lese-fertigen.js').mitEigenenModulen(liste) }).text;
  const ohne = alle.filter((m) => !NOTFALL_KARTE_KENNUNGEN.includes(m.roh.inhalt));
  assert.equal(alle.length - ohne.length, 6);
  for (const bauen of [kern, lesen]) {
    assert.deepEqual(JSON.parse(bauen(alle).match(REGION)[2]), notfallKarteModuleLesen());
    assert.equal(bauen(ohne).match(REGION)[2], 'Object.freeze([])');
    for (const k of NOTFALL_KARTE_KENNUNGEN) assert.throws(() => bauen(alle.filter((m) => m.roh.inhalt !== k)), new RegExp('fehlt, nicht gebaut: ' + k), k);
  }
  const datei = path.join(tmp, 'ohne-module.html');
  fs.writeFileSync(datei, kern(ohne));
  const V = await gefuellt(ladeKern({ htmlPfad: datei, zusatzBindungen: BINDUNGEN }).V);
  assert.equal(V.__zusatz.CARD_COMPLETE, false);
  assert.deepEqual(karte(V).map((x) => x.feld), ['emergencyContacts']);
});
test('[Notfallkarte·Bau] jedes Vivodepot-Produkt nennt die sechs Module', () => {
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  assert.ok(PRODUKTE.length >= 1);   // im öffentlichen Zuschnitt nur die dort baubaren
  for (const p of PRODUKTE) assert.deepEqual(modulDateienFuer(p).filter((d) => NOTFALL_KARTE_PFADE.includes(d)).sort(), [...NOTFALL_KARTE_PFADE].sort(), p.slug);
});
test('[Notfallkarte·Bau] ein Rezept mit einem eigenen Modul derselben Kennung baut nicht, auch über die Konfektion', () => {
  const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  const fremd = JSON.parse(fs.readFileSync(NOTFALL_KARTE_PFADE[0], 'utf8'));
  fremd.eintraege.push({ sektor: 'finance', feld: 'accounts' });
  const datei = path.join(tmp, 'fremd-modul.json');
  fs.writeFileSync(datei, JSON.stringify(fremd));
  const dateien = modulDateienFuer(PRODUKTE.find((p) => p.slug === 'privat-de')).filter((d) => d !== NOTFALL_KARTE_PFADE[0]).concat(datei);
  assert.throws(() => konfektionieren({ ziel: tmp, slug: 'privat-de', modulauswahl: [], vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModulDateien: dateien }), /weicht von der Vorgabe ab/);
});
test('[Notfallkarte·Notkarte] fehlt, doppelt oder fremd: Name und Kontakt mit Nummer, eine Teilmenge der vollen Karte, nie leer', async () => {
  const voll = karte(await gefuellt(ladeKern().V));
  const faelle = {
    leer: () => [], 'eines fehlt': (m) => m.slice(1), doppelt: (m) => m.concat(m[0]), 'zwei statt eines': (m) => [m[0], m[0], ...m.slice(2)],
    'falsche Form': (m) => m.map((x, i) => (i === 0 ? { ...x, eintraege: { a: 1 } } : x)), 'fremdes dazu': (m) => m.concat({ modulTyp: 'inhalt', inhalt: 'xx', eintraege: [1] }),
  };
  for (const [name, f] of Object.entries(faelle)) {
    const V = await gefuellt(kernMit(f)), z = karte(V);
    assert.equal(V.__zusatz.CARD_COMPLETE, false, name);
    assert.deepEqual(z.map((x) => [x.feld, x.wert, x.kontakte]), [['emergencyContacts', 'Berta Beispiel, 030 1234', [{ name: 'Berta Beispiel', tel: '030 1234', adresse: '' }]]], name);
    assert.ok(z.every((x) => voll.some((v) => v.feld === x.feld)), name + ': Teilmenge');
    assert.equal(V.__zusatz.cardMeta().name, 'Anna Muster', name);
    assert.match(V.cardContactsQrText(), /030 1234/, name);
    assert.doesNotMatch(JSON.stringify(V.__zusatz.angehoerigenCacheModell()), /Anna|DIAGNOSE|Berta/, name + ': Angehörigen-Sicht leer');
    assert.equal(V.empfaengerBausteineAlle().filter((b) => !b.weit && !V.empfaengerSensibelFilterGilt(b)).length, 0, name + ': jedes enge Blatt gefiltert');
    assert.equal(V.getData().notfallKarte.auswahl, null, name + ': die Vorgabe steht aus');
  }
});
test('[Notfallkarte·Notkarte] Rücknahme und Schalter der Person gelten weiter', async () => {
  const leer = () => [];
  const aus = await gefuellt(kernMit(leer), (d) => { d.notfallKarte = { auswahl: { contacts: false } }; });
  assert.deepEqual(karte(aus), []);
  assert.equal(aus.cardContactsQrText(), '');
  const zurueck = await gefuellt(kernMit(leer), (d) => { d.sensibelFelder = { health: { emergencyContacts: true } }; });
  assert.deepEqual(karte(zurueck), []);
  assert.equal(zurueck.cardContactsQrText(), '');
});
test('[Notfallkarte·Vorgabe] ein Depot aus der Notkarte bekommt mit den Modulen die Vorgabe, ein altes ohne Auswahl behält alles', () => {
  const { V } = ladeKern({ zusatzBindungen: BINDUNGEN });
  assert.equal(V.__zusatz.cardChoice({ notfallKarte: { auswahl: null } }).organDonation, false);
  assert.equal(V.__zusatz.cardChoice({ notfallKarte: {} }).organDonation, true);
  assert.equal(V.__zusatz.cardChoice({}).organDonation, true);
});
test('[Notfallkarte·Grenze] Depot, Mitschrift, Import und der Platz der übrigen Inhalts-Module ändern keine Liste', async () => {
  const mehrFelder = flach(notfallKarteModuleLesen()[0]); mehrFelder.eintraege.push({ sektor: 'health', feld: 'chronicConditionsDiagnoses2' }, { sektor: 'finance', feld: 'accounts' });
  const mehrBlatt = flach(notfallKarteModuleLesen()[3]); mehrBlatt.eintraege.push({ kennung: 'eigen-x', adr: 'x', grund: 'x' });
  const { V: ruhe } = ladeKern();
  const soll = [flach(ruhe.CARD_FIELDS), flach(ruhe.EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER), [...ruhe._ANG_CACHE_ERLAUBT]];
  const ist = (V) => [flach(V.CARD_FIELDS), flach(V.EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER), [...V._ANG_CACHE_ERLAUBT]];
  const depot = await gefuellt(ladeKern().V, (d) => {
    d.inhaltModule = [mehrFelder, mehrBlatt];
    d.abWerkMitschrift = Object.assign({}, d.abWerkMitschrift, { inhalt: [mehrFelder, mehrBlatt], notfallKarte: [mehrFelder, mehrBlatt] });
  });
  const datei = flach(await depot.depotSerialisierenV4());
  const V = ladeKern().V; await V.depotLaden(datei, PW);
  assert.deepEqual(ist(V), soll, 'Depot und Mitschrift');
  assert.notEqual(V.modulEinlassen(JSON.stringify(mehrFelder), undefined, 'probe/notfall').angenommen, true, 'der Import nimmt kein Inhalts-Modul');
  assert.deepEqual(ist(V), soll, 'Import');
  const steck = kernMit((m) => m, (t) => t.replace(/(const AB_WERK_INHALT_QUELLEN = )(\[.*\])(;\n)/, (_, a, b, c) => a + JSON.stringify(JSON.parse(b).concat(mehrFelder, mehrBlatt)) + c));
  assert.deepEqual(ist(steck), soll, 'zweites Modul im Platz der übrigen Inhalts-Module');
});
test('[Notfallkarte·Lese-App] ohne Module nur die Notfallkontakte, mit Modulen die volle Liste', () => {
  const voll = ladeLesen().V, leer = ladeLesen({ html: LESEN }).V;
  assert.equal(voll.CARD_FIELDS.length, 29);
  assert.equal(leer.CARD_FIELDS.length, 0);
  for (const [V, zahl] of [[voll, 2], [leer, 1]]) {
    V.setData({ sektoren: { identity: { givenName: 'Anna' }, health: { emergencyContacts: [{ override: 'Berta' }] } }, menschen: [] });
    assert.equal(V.cardModel().length, zahl);
  }
});
