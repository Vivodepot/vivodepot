'use strict';
/* PRÜFMODUL STATT KERN (02.12.2026, Neuschnitt FHIR-Prüfer, Schritte 0 und 1). Der Kern trägt die Struktur, die Standards kommen
   als Modul: Regeln, Profile, Fassungen und Ressourcennamen stehen im Prüfmodul (tools/ig-regelauszug.json), das das Rezept
   einschaltet; der Kern kennt nur die Prüfer-Art fhir-struktur@1, einen reinen Mechanismus.
   Gehalten:
   (1) Im Kern steht keine Fassung eines FHIR-Pakets („paket#fassung“); die Ziel-IGs der Dokumenttypen sind Paketnamen.
   (2) Die Werkzeuge, die gegen dieselbe IG urteilen, lesen die Fassung aus dem Modul (tools/lib/pruefmodul-paket.js), nicht
       aus einem eigenen Pin.
   (3) Die Prüfer-Art nennt keinen Ressourcennamen, keine Adresse und keine Fassung. Verboten ist, was das Modul als Daten führt:
       jeder Ressourcentyp (profile[].typ, basis, dokumente[].wurzeltyp), jede Adresse, jede Fassung.
   (4) Prüffrage Grundkonzept: ein zweites Prüfmodul (erfunden, aus den Mini-Paketen der Werkzeugprobe) wirkt allein über die
       Liste der Module, ohne eine Zeile Kernänderung; ohne Modul steht keine Aussage.
   Rot-Beweise: eine Fassung im Kern, ein eingeschleustes „Patient“ in der Prüfer-Art, ein Werkzeug mit eigenem Pin. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { entkommentiert } = require('../tools/nur-vom-test-erreicht-pruefen.js');
const { pruefmodulPaket } = require('../tools/lib/pruefmodul-paket.js');
const W = require('../tools/ig-regelauszug-bauen.js');

const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const MODUL = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'ig-regelauszug.json'), 'utf8'));

// (1) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const FASSUNG_IM_KERN = /\b(?:hl7\.fhir|myhealth\.eu\.fhir|hl7\.eu\.fhir)\.[a-z0-9.-]+#\d/g;
// Im Code, nicht in Herkunfts- und Lizenzangaben: ein Kommentar darf die Quelle mit Fassung nennen (@vd-terminologie).
const fassungenIn = (text) => entkommentiert(text).match(FASSUNG_IM_KERN) || [];
const ORIGINALE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'originale-gesundheit-dokumenttyp-modul.json'), 'utf8'));
const paketeIn = (text) => entkommentiert(text).match(/\b(?:hl7\.fhir|myhealth\.eu\.fhir|hl7\.eu\.fhir)\.[a-z0-9.-]*[a-z0-9]/g) || [];

test('[Prüfmodul·Fassung] im Kern steht keine Fassung eines FHIR-Pakets, die Ziel-IGs sind Paketnamen', () => {
  assert.deepEqual(fassungenIn(KERN), []);
  // Seit dem 23.12.2026 nennt der Kern gar kein Paket mehr; die Paketnamen stehen im Modul der Originale.
  assert.deepEqual(paketeIn(KERN), [], 'der Kern nennt kein Paket');
  const pakete = ORIGINALE.dokumenttypen.map((d) => d.paket);
  assert.deepEqual(pakete, ['hl7.fhir.eu.laboratory', 'myhealth.eu.fhir.laboratory', 'hl7.fhir.eu.hdr', 'hl7.fhir.uv.ips']);
  for (const paket of pakete) assert.ok(!paket.includes('#'), 'ein Paketname ohne Fassung: ' + paket);
});

test('[Prüfmodul·Fassung·Rot-Beweis] eine eingeschleuste Fassung im Kern fällt', () => {
  const kopie = KERN.replace('\nfunction originalTypes() {\n', "\nconst PROBE_PAKET = 'hl7.fhir.uv.ips#2.0.0';\nfunction originalTypes() {\n");
  assert.notEqual(kopie, KERN, 'Vorbedingung: die Stelle steht so im Kern');
  assert.deepEqual(fassungenIn(kopie), ['hl7.fhir.uv.ips#2']);
  assert.deepEqual(paketeIn(kopie), ['hl7.fhir.uv.ips'], 'auch ohne Fassung fällt ein Paketname im Kern');
});

// (2) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const WERKZEUGE = ['tests/konformitaet/externe-validatoren.mjs', 'tools/ips-vorsorge-validieren.js', 'tools/vorfuehrung/patientin/befunde-validieren.js'];
const eigenePins = (text) => (text.match(/'(?:hl7\.fhir\.uv\.ips|hl7\.fhir\.eu\.laboratory|hl7\.fhir\.eu\.hdr)#[^']*'/g) || []);

test('[Prüfmodul·Werkzeuge] die Validator-Werkzeuge lesen die Fassung aus dem Modul, keines pinnt eine eigene', () => {
  for (const f of WERKZEUGE) {
    const text = fs.readFileSync(path.join(REPO, f), 'utf8');
    assert.deepEqual(eigenePins(text), [], f);
    assert.match(text, /pruefmodulPaket\(/, f + ' liest die Fassung aus dem Modul');
  }
  for (const d of MODUL.dokumente) assert.equal(pruefmodulPaket(d.ig), d.paket);
  assert.throws(() => pruefmodulPaket('erfunden.ig'), /führt kein Dokument/);
});

test('[Prüfmodul·Werkzeuge·Rot-Beweis] ein Werkzeug mit eigenem IPS-Pin fällt', () => {
  assert.deepEqual(eigenePins("const PAKETE = ['hl7.fhir.uv.ips#2.0.0', 'x'];"), ["'hl7.fhir.uv.ips#2.0.0'"]);
});

// (3) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The kind is a source file since 2026-12-23 (checks/fhir-structure-check.js); in the kernel stay the selection of the modules and the display.
const CHECK_FILE = fs.readFileSync(path.join(REPO, 'checks', 'fhir-structure-check.js'), 'utf8');
const PRUEFER_ART = ['pruefmoduleDerArt', '_documentCheckResult', '_documentCheckHTML'];

function funktion(kern, name) {
  const a = kern.indexOf('\nfunction ' + name + '(');
  if (a < 0) return null;
  return kern.slice(a, kern.indexOf('\n}\n', a) + 2);
}

// Was das Modul als Daten führt und darum in der Prüfer-Art nicht stehen darf: Ressourcentypen, Adressen, Fassungen.
function verboteneNamen(modul) {
  const typen = new Set(Object.keys(modul.basis || {}));
  for (const p of Object.values(modul.profile || {})) if (p && p.typ) typen.add(p.typ);
  for (const d of modul.dokumente || []) if (d.wurzeltyp) typen.add(d.wurzeltyp);
  return [...typen].sort();
}

function verstoesse(kern, modul, check = CHECK_FILE) {
  const raus = [];
  const namen = verboteneNamen(modul);
  for (const f of ['the check'].concat(PRUEFER_ART)) {
    const roh = f === 'the check' ? check : funktion(kern, f);
    if (!roh) { raus.push(f + ' fehlt'); continue; }
    const code = entkommentiert(roh);
    for (const n of namen) if (new RegExp('\\b' + n + '\\b').test(code)) raus.push(f + ' nennt den Ressourcentyp ' + n);
    if (/https?:\/\//.test(code)) raus.push(f + ' nennt eine Adresse');
    if (/\d+\.\d+\.\d+/.test(code)) raus.push(f + ' nennt eine Fassung');
  }
  return raus;
}

test('[Prüfmodul·Art] die Prüfer-Art fhir-struktur@1 nennt keinen Ressourcentyp, keine Adresse und keine Fassung', () => {
  const namen = verboteneNamen(MODUL);
  for (const n of ['Bundle', 'Composition', 'Patient', 'Observation']) assert.ok(namen.includes(n), 'Vorbedingung: das Modul führt ' + n);
  assert.deepEqual(verstoesse(KERN, MODUL), []);
});

test('[Prüfmodul·Art·Rot-Beweis] ein eingeschleustes „Patient“ in der Prüfer-Art fällt', () => {
  const alt = '      const typ = res.resourceType;\n';
  assert.equal(CHECK_FILE.split(alt).length, 2, 'Vorbedingung: die Zeile steht genau einmal in der Prüfung');
  const kopie = CHECK_FILE.replace(alt, alt + "      if (typ === 'Patient') soft = true;\n");
  assert.deepEqual(verstoesse(KERN, MODUL, kopie), ['the check nennt den Ressourcentyp Patient']);
});

test('[Prüfmodul·Art·Rot-Beweis] ein fester Wurzeltyp „Bundle“ (N1) und die feste Basis-Adresse (N2) fallen', () => {
  const alt = 'b.resourceType !== entry.wurzeltyp';
  assert.equal(CHECK_FILE.split(alt).length, 2, 'Vorbedingung: der Vergleich steht genau einmal in der Prüfung');
  assert.deepEqual(verstoesse(KERN, MODUL, CHECK_FILE.replace(alt, "b.resourceType !== 'Bundle'")), ['the check nennt den Ressourcentyp Bundle']);
  const basis = 'const coreBase = rules.fhirBasis;';
  assert.equal(CHECK_FILE.split(basis).length, 2, 'Vorbedingung: die Basis kommt aus dem Modul');
  assert.deepEqual(verstoesse(KERN, MODUL, CHECK_FILE.replace(basis, "const coreBase = '" + MODUL.fhirBasis + "';")), ['the check nennt eine Adresse']);
});

// (4) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const E = 'http://example.org/fhir/StructureDefinition/';
const FIXTURE_BUENDEL = JSON.stringify({
  resourceType: 'Bundle', meta: { profile: [E + 'bundle-test-a'] }, type: 'document',
  entry: [
    { fullUrl: 'urn:uuid:c1', resource: {
      resourceType: 'Composition', status: 'final', type: { coding: [{ system: 'http://loinc.org', code: '60591-5' }] }, date: '2026-11-02',
      author: [{ reference: 'urn:uuid:p1' }], subject: { reference: 'urn:uuid:p1' },
      section: [{ title: 'Probleme', code: { coding: [{ system: 'http://loinc.org', code: '11450-4' }] }, text: { status: 'generated', div: '<div xmlns="http://www.w3.org/1999/xhtml">x</div>' } }],
    } },
    { fullUrl: 'urn:uuid:p1', resource: { resourceType: 'Patient', id: 'p1' } },
  ],
});
const REGION = /(\/\* AB_WERK_PRUEFMODUL_QUELLEN:BEGIN \*\/\n)[\s\S]*?(\/\* AB_WERK_PRUEFMODUL_QUELLEN:END \*\/)/;

function kernMitModulen(t, module) {
  assert.match(KERN, REGION, 'Vorbedingung: die Region steht im Kern');
  // The finished product, so that the texts of the language module are there; only its list of check modules is another one.
  const text = require('./produkt-test-backen.js').testProduktText(KERN, { slug: 'privat-de' }).replace(REGION, (_, a, e) => a + 'const AB_WERK_PRUEFMODUL_QUELLEN = ' + JSON.stringify(module) + ';\n' + e);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pruefmodul-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, text);
  delete require.cache[require.resolve('./load-kern.js')];
  return require('./load-kern.js').ladeKern({ htmlPfad: pfad }).V;
}

test('[Prüfmodul·Prüffrage] ein zweites Prüfmodul wirkt allein über die Modulliste, ohne Kernänderung', (t) => {
  const zweites = W.bauen();   // erfundene IG test.ig.a aus den Mini-Paketen: anderes Profil, andere Fassung, anderer Ressourcenbestand
  assert.equal(zweites.art, 'fhir-struktur@1');
  const ohne = kernMitModulen(t, []);
  assert.equal(ohne._igStrukturBefund(FIXTURE_BUENDEL), null, 'ohne Modul keine Aussage');
  const mit = kernMitModulen(t, [MODUL, zweites]);
  const b = mit._igStrukturBefund(FIXTURE_BUENDEL);
  assert.ok(b && b.aussage, 'mit dem zweiten Modul wird das Dokument geprüft');
  assert.equal(b.ig, 'test.ig.a');
  assert.equal(b.version, '1.0.0');
  assert.deepEqual(b.fehler.map((f) => f.pfad + ' ' + f.regel), ['Composition.title min'], 'die Regel des zweiten Moduls greift');
  // Schnittstelle zum Befundbericht (02.12.2026): Schwere wie OperationOutcome, sprachfreie Kennung, Paket der Regel (Basis-Pflichtpfad: basisPaket).
  assert.deepEqual(b.fehler[0], { pfad: 'Composition.title', regel: 'min', schwere: 'error', kennung: 'fhir-pruefer:kardinalitaet-min', paket: zweites.basisPaket });
  assert.equal(zweites.basisPaket, 'hl7.fhir.r4.core#4.0.1');
  const wordless = kernMitModulen(t, [MODUL, Object.assign({}, zweites, { texts: {} })])._igStrukturBefund(FIXTURE_BUENDEL);
  assert.ok(!(wordless && wordless.aussage), 'Rot-Beweis: ohne seine Texte prüft das zweite Modul nichts');
});

test('[Prüfmodul·Module] ein Profil aus einem anderen eingeschalteten Modul wird über die Kette gefunden; seine Regel trägt ihr Paket', (t) => {
  const ganz = W.bauen();
  const schluessel = E + 'composition-test-a|test.ig.a#1.0.0';
  const ohneComp = Object.assign({}, ganz, { profile: Object.fromEntries(Object.entries(ganz.profile).filter(([k]) => k !== schluessel)) });
  const nurComp = { modulTyp: 'pruefmodul', kennung: 'nur-profil', art: 'fhir-struktur@1', dokumente: [], profile: { [schluessel]: ganz.profile[schluessel] } };
  const getrennt = kernMitModulen(t, [ohneComp, nurComp])._igStrukturBefund(FIXTURE_BUENDEL);
  const zusammen = kernMitModulen(t, [ganz])._igStrukturBefund(FIXTURE_BUENDEL);
  assert.deepEqual(getrennt.fehler, zusammen.fehler, 'dasselbe Ergebnis, ob das Profil im selben oder im anderen Modul steht');
  const allein = kernMitModulen(t, [ohneComp])._igStrukturBefund(FIXTURE_BUENDEL);
  assert.ok(allein.ohneRegel.includes(E + 'composition-test-a'), 'Rot-Beweis: ohne das zweite Modul fehlt das Profil');
});

test('[Prüfmodul·Prüffrage·Rot-Beweis] ein Modul einer anderen Prüfer-Art bleibt ohne Wirkung', (t) => {
  const fremd = Object.assign({}, W.bauen(), { art: 'fhir-struktur@2' });
  const V = kernMitModulen(t, [fremd]);
  assert.equal(V._igStrukturBefund(FIXTURE_BUENDEL), null);
});
