'use strict';
/* Das Allergiefeld im englischen Produkt: die Vorschläge (<datalist>) stehen in der Sprache der Oberfläche, und ein gewählter
   Vorschlag geht mit seinem Code hinaus (Befund CODELISTEN-VORSCHLAEGE-DEUTSCH-IN-EN, Weg: privat-en und pro-en).
   Die Probe tests/codeliste-sprache-anzeige.test.js hält den Chip (codeChipInhaltHTML, codeChipKlartext), nicht die Vorschlagsliste.
   - [Vorschläge] Jede <option> des Allergiefelds ist im englischen Produkt der amtliche englische Begriff (quellBegriff), im
     deutschen der deutsche Name der Liste.
   - [coding] Ein im englischen Produkt gewählter Vorschlag wird ein Chip mit Code; die Patientenkurzakte trägt ihn als
     AllergyIntolerance.code.coding mit SNOMED-Code und dem unveränderten Begriff.
   - [Gleichstand] englisch dieselben Vorschläge wie deutsch: codiert trifft jeder seinen Code, ein eigener Eintrag geht in
     beiden Sprachen als Text ohne Code hinaus.
   - [Rot-Beweis] an einer Kopie des Kerns, deren Anzeige den Textsatz nicht liest: die englischen Vorschläge wären deutsch. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const baubar = (slug) => require('../tools/lib/vier-produkte.js').PRODUKTE.some((p) => p.slug === slug);

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const LISTE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'code-listen', 'snomedAllergen.json'), 'utf8'));
const FELD = 'allergiesMedicationFoodOther';
const SNOMED = 'http://snomed.info/sct';

function vorschlaege(V) {
  const h = V.feldInputHTML(V.feldDefFuer('health', FELD), [], null, 'health');
  const liste = /<datalist[^>]*>([\s\S]*?)<\/datalist>/.exec(h);
  assert.ok(liste, 'das Allergiefeld trägt eine Vorschlagsliste');
  const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return [...liste[1].matchAll(/<option value="([^"]*)"/g)].map((m) => unescape(m[1]));
}
const ladeV = (produkt, htmlPfad) => ladeKern(htmlPfad ? { htmlPfad, backen: true, produkt } : { produkt, backen: true }).V;

test('[Allergiefeld·Vorschläge] englisch der amtliche englische Begriff, deutsch der deutsche Name', () => {
  assert.ok(LISTE.daten.length >= 1, 'Vorbedingung: die Liste trägt Einträge');
  const englisch = LISTE.daten.map((e) => e.quellBegriff);
  for (const produkt of ['privat-en', 'pro-en'].filter(baubar)) {
    assert.deepEqual(vorschlaege(ladeV(produkt)), englisch, produkt);
  }
  for (const produkt of ['privat-de', 'pro-de'].filter(baubar)) {
    assert.deepEqual(vorschlaege(ladeV(produkt)), LISTE.daten.map((e) => e.anzeigeName), produkt);
  }
});

test('[Allergiefeld·coding] ein im englischen Produkt gewählter Vorschlag geht mit SNOMED-Code in die Patientenkurzakte', async () => {
  for (const produkt of ['privat-en', 'pro-en'].filter(baubar)) {
    const V = ladeV(produkt);
    await V.depotAnlegen('allergie-coding-pw');
    V.akteurSelbstErklaeren('T');
    V.sektorFeldSetzen('identity', 'givenName', 'Rosa');
    V.sektorFeldSetzen('identity', 'familyName', 'Beispiel');
    V.sektorFeldSetzen('identity', 'birthDate', '1961-05-14');
    const gewaehlt = vorschlaege(V)[0];
    const chip = V.chipAusEingabe('snomedAllergen', gewaehlt);
    assert.equal(chip.code && chip.code.code, LISTE.daten[0].code, produkt + ': der Vorschlag trifft den Code');
    V.sektorFeldSetzen('health', FELD, [chip]);
    const bundle = V.fhirIpsBundle(undefined, { sensibel: true });   // die Allergie ist sensibel, hier freigegeben
    const allergien = bundle.entry.map((e) => e.resource).filter((r) => r && r.resourceType === 'AllergyIntolerance');
    const codings = allergien.flatMap((r) => (r.code && r.code.coding) || []);
    assert.ok(codings.some((c) => c.system === SNOMED && c.code === LISTE.daten[0].code && c.display === LISTE.daten[0].quellBegriff),
      produkt + ': ' + JSON.stringify(allergien.map((r) => r.code)));
  }
});

/* Gleichstand (Bedingung zur Abnahme, 02.12.2026): die englische Fassung bietet nicht weniger an als die deutsche. */
const codesDerVorschlaege = (V) => vorschlaege(V).map((o) => { const c = V.chipAusEingabe('snomedAllergen', o); return c && c.code && c.code.code; });
test('[Allergiefeld·Gleichstand·codiert] englisch dieselben Vorschläge wie deutsch, jeder mit seinem Code', () => {
  const de = ['privat-de', 'pro-de'].filter(baubar).map((p) => codesDerVorschlaege(ladeV(p)));
  const en = ['privat-en', 'pro-en'].filter(baubar).map((p) => codesDerVorschlaege(ladeV(p)));
  assert.ok(de.length >= 1 && en.length >= 1, 'Vorbedingung: je ein deutsches und ein englisches Produkt baubar');
  const liste = LISTE.daten.map((e) => e.code);
  for (const codes of de.concat(en)) assert.deepEqual(codes, liste, 'jeder Vorschlag trifft seinen Code, keiner fehlt');
});

test('[Allergiefeld·Gleichstand·uncodiert] ein eigener Eintrag geht englisch wie deutsch als Text ohne Code hinaus', async () => {
  const EIGEN = 'Hausstaubmilbe (eigener Eintrag)';
  for (const produkt of ['privat-de', 'pro-de', 'privat-en', 'pro-en'].filter(baubar)) {
    const V = ladeV(produkt);
    await V.depotAnlegen('allergie-uncodiert-pw');
    V.akteurSelbstErklaeren('T');
    V.sektorFeldSetzen('identity', 'givenName', 'Rosa');
    V.sektorFeldSetzen('identity', 'familyName', 'Beispiel');
    V.sektorFeldSetzen('identity', 'birthDate', '1961-05-14');
    const chip = V.chipAusEingabe('snomedAllergen', EIGEN);
    assert.deepEqual(chip, { text: EIGEN }, produkt + ': ein eigener Eintrag bleibt ohne Code');
    V.sektorFeldSetzen('health', FELD, [chip]);
    const bundle = V.fhirIpsBundle(undefined, { sensibel: true });
    const codes = bundle.entry.map((e) => e.resource).filter((r) => r && r.resourceType === 'AllergyIntolerance').map((r) => r.code);
    assert.deepEqual(codes, [{ text: EIGEN }], produkt);
  }
});

const ENGLISCH = ['privat-en', 'pro-en'].find((slug) => baubar(slug));
test('[Allergiefeld·Rot-Beweis] liest die Anzeige den Textsatz nicht, stehen die englischen Vorschläge deutsch da', () => {
  assert.ok(ENGLISCH, 'ein englisches Produkt ist baubar');
  const text = fs.readFileSync(KERN, 'utf8');
  const kopf = 'function codeListeAnzeigeName(systemId, code, quelle) {\n';
  assert.equal(text.split(kopf).length, 2, 'die Funktion steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'allergie-vorschlaege-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, text.replace(kopf, kopf + '  return quelle;\n'));
    const v = vorschlaege(ladeV(ENGLISCH, kopie));
    assert.deepEqual(v, LISTE.daten.map((e) => e.anzeigeName), 'die Mutation zeigt die deutschen Namen');
    assert.notDeepEqual(v, LISTE.daten.map((e) => e.quellBegriff), 'die Probe [Vorschläge] wäre rot');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
