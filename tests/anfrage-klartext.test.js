'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* Klartext in der Anfrage, aus drei Kalt-Lesetests der Klinikaufnahme-Demo (26.09.2026). Ein Leser ohne Vorkontext stolperte über:
   - Katalognamen im Freigabe-Dialog („Gesundheitssorge — allgemein entscheiden", zweimal „Ablageort") — die Person, die freigibt,
     soll dieselben Worte sehen wie die Stelle, die empfängt (antwortBeschriftung der Lese-App);
   - eine Aktenzeile im Kopf der Anfrage („Vorgang: … · Gilt bis: 2027-12-31 · offen");
   - einen dezenten Link für die wichtigste Wahl im Dialog („Einzeln entscheiden, was mitgeht").
   Die Texte stehen in den Sprachmodulen; geprüft wird darum am gebackenen Produkt, nicht am blanken Kern. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { _standardProduktBaken } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');
const S = require('../tools/vorfuehrung-showcase-erzeugen.js');

const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
let _V = null;
const produkt = () => (_V || (_V = S._kernAusProdukt(_standardProduktBaken(KERN))));
const MODUL = (sprache) => JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-' + sprache + '-modul.json'), 'utf8')).texte;

const FELD_TEXTE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'format-module', 'zuordnung-format-angaben-modul.json'), 'utf8')).zeilen.answer.fieldTexts;
test('[Anfrage·Beschriftung] der Freigabe-Dialog beschriftet wie die Lese-App; die zwei Ablageorte heißen verschieden', () => {
  const V = produkt();
  const L = ladeLesen().V;
  const kennungen = Object.keys(FELD_TEXTE);
  assert.ok(kennungen.length >= 7, 'die Zuordnung ist da');
  for (const k of kennungen) {
    assert.equal(L.antwortBeschriftung(k), L.STRINGS[FELD_TEXTE[k]], k);
    assert.equal(V._anfrageBeschriftung({ kennung: k }), L.antwortBeschriftung(k), k + ': dieselben Worte wie beim Empfänger');
  }
  const orte = ['advanceCare.provisionInstruments[enduring-power-of-attorney].storageLocation', 'advanceCare.provisionInstruments[custodianship-declaration].storageLocation']
    .map((k) => V._anfrageBeschriftung({ kennung: k }));
  assert.notEqual(orte[0], orte[1], 'nicht zweimal „Ablageort"');
  assert.equal(V._anfrageBeschriftung({ kennung: 'health.bloodType' }), null, 'Rot-Beweis: ohne Zuordnung bleibt der Katalogname');
  for (const sprache of ['de', 'en']) {
    const t = MODUL(sprache);
    for (const k of Object.values(FELD_TEXTE)) assert.ok(t['strings:' + k + '.text'], sprache + ' fehlt: ' + k);
  }
});

test('[Format texts · build] no product is built when a sentence around a format is missing', () => {
  const P = require('../tools/lib/produkt-text-erzeugen.js'), VP = require('../tools/lib/vier-produkte.js');
  const kern = require('../tools/lib/bibliotheken-einsetzen.js').kernMitBibliotheken(require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html')));
  const build = (change) => {
    const module = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
    change(module.find((m) => m.roh.zuordnung === 'format-angaben').roh.zeilen, module.find((m) => m.roh.format === 'sd-jwt-vc-identitaet' && m.roh.export).roh.export,
      module.find((m) => m.roh.modulTyp === 'textsatz').roh.texte);
    return P.produktTextErzeugen(kern, { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: module });
  };
  const objection = (z) => z.answer.valueTexts['advanceCare.spousalRepresentationObjection'];
  assert.doesNotThrow(() => build(() => {}));
  for (const [change, name] of [
    [(z) => { delete z.vcard.rejections; }, /rejections\.several-cards/],
    [(z) => { delete z.icalendar.texte.dueDate; }, /texte\.dueDate/],
    [(z) => { delete z.answer.fieldTexts; }, /answer\.fieldTexts/],
    [(z) => { delete z.answer.valueTexts; }, /answer\.valueTexts\.ja, answer\.valueTexts\.nein/],
    [(z) => { delete objection(z).ja; }, /answer\.valueTexts\.ja/],
    [(z) => { objection(z).nein = ' '; }, /answer\.valueTexts\.nein/],
    [(z) => { delete z['sd-jwt']; }, /checkRejections\.signiert-pruefung-fehlt, checkRejections\.offenlegung-verschachtelt/],
    [(z) => { z['module-form'].originalKind = 'kind'; }, /module-form\.originalKind/],
    [(z) => { delete z['module-form'].outputKinds; }, /module-form\.outputKinds/],
    [(z) => { z['module-form'].outputKinds.push('text/html'); }, /module-form\.outputKinds/],
    [(z) => { z['module-form'].outputEndings = []; }, /module-form\.outputEndings/],
    [(z) => { z['module-form'].outputEndings.push('svg'); }, /module-form\.outputEndings/],
    [(z) => { delete z['module-form'].dateParts.TT; }, /module-form\.dateParts/],
    [(z) => { z['module-form'].dateParts.MM = 'minute'; }, /module-form\.dateParts/],
    [(z) => { delete z.pdf.sheetNames; }, /pdf\.sheetNames/],
    [(z) => { delete z['fhir-ips'].sentences; }, /fhir-ips\.sentences/],
    [(z) => { z['fhir-ips'].sentences = z['fhir-ips'].sentences.filter((k) => k !== 'leerAllergien'); }, /sentence leerAllergien/],
    [(z) => { delete z['ips-vorsorge'].sentences; }, /ips-vorsorge\.sentences/],
    [(z) => { delete z['fhir-ips'].wanderingTerms; }, /fhir-ips\.wanderingTerms/],
    [(z) => { delete z.vertretung.rollen.bank.sentence; }, /vertretung\.rollen\.bank\.sentence/],
    [(z) => { delete z.fhir.andereBeziehungText; }, /fhir\.andereBeziehungText/],
    [(z) => { delete z.icalendar.texte.calendar; }, /icalendar\.texte\.calendar/],
    [(z) => { delete z.csv; }, /csv\.texte\.separator/],
    [(z, e, t) => { delete t['strings:csvSeparator.text']; }, /\(de\) fehlt das Trennzeichen für CSV \(strings:csvSeparator\.text\), nicht gebaut/],
    [(z, e, t) => { t['strings:csvSeparator.text'] = ':'; }, /fehlt das Trennzeichen für CSV/],
    [(z) => { delete z['country-codes'].userAssigned; }, /country-codes\.userAssigned/],
    [(z) => { z['country-codes'].userAssigned = '.*'; }, /country-codes\.userAssigned/],
    [(z) => { delete z['output-person'].nameFunction; }, /output-person\.nameFunction/],
    [(z) => { z['output-person'].languageFunction = 'gibt-es.nicht'; }, /output-person\.languageFunction/],
    [(z, e) => { delete e.texteGetter.notIncluded; }, /sd-jwt-vc-identitaet\.notIncluded/],
    [(z, e) => { e.baue.mit.huelle.iss = 'https://stelle.example'; }, /another issuer \(iss\).*not built: sd-jwt-vc-identitaet$/],
    [(z, e) => { e.baue.mit.huelle.iss = { aus: 'zeitpunkt' }; }, /another issuer \(iss\)/],
    [(z, e) => { delete e.baue.mit.huelle.iss; }, /another issuer \(iss\)/],
  ]) assert.throws(() => build(change), name);
});

test('[Anfrage·Kopf] „Anfrage vom … · gilt bis …" mit deutschem Datum; „offen" steht nicht als Wort da', () => {
  const de = MODUL('de'), en = MODUL('en');
  assert.equal(de['strings:anfrageVomLabel.text'], 'Anfrage vom {datum}');
  assert.equal(de['strings:anfrageGueltigBisLabel.text'], 'gilt bis {datum}');
  assert.equal(en['strings:anfrageVomLabel.text'], 'Request of {datum}');
  const zeile = (KERN.match(/'<p class="fs-sm" id="anfrage-meta">'[\s\S]*?'<\/p><\/div>';/) || [])[0] || '';
  assert.ok(zeile, 'die Kopfzeile der Anfrage gefunden');
  assert.match(zeile, /_datumDeutsch\(a\.gestelltAm\)/);
  assert.match(zeile, /_datumDeutsch\(a\.gueltigBis\)/);
  assert.match(zeile, /zustand !== 'offen'/, 'der Zustand nur, wenn er etwas sagt');
  assert.equal(produkt()._datumDeutsch('2027-12-31'), '31.12.2027');
});

test('[Anfrage·Einzeln] einzeln entschieden wird an den Häkchen, ohne zweiten Weg (Häkchen in Gruppen, 17.11.2026)', () => {
  assert.match(KERN, /<input type="checkbox" class="export-haken" id="' \+ escapeAttr\(id\) \+ '"' \+ attr/);
  assert.doesNotMatch(KERN, /id="exp-zurueckhalten-weg"/);
});
