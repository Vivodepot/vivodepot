'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   Herkunft je Ressource — „von der Person bereitgestellt“ in jedem FHIR-Bundle, das der Kern selbst erzeugt.
   ────────────────────────────────────────────────────────────────────────────
   VO (EU) 2025/327 (EHDS) Art. 5 Abs. 1: was die Person selbst eingetragen hat, muss „clearly distinguishable“ sein. Eine
   technische Form ist nicht normiert; einen Code „patient-provided“ gibt es nicht, darum erfinden wir keinen. Der Kern sagt
   es mit Standardelementen (Nachtrag U2-ADR-081): eine Provenance, deren `target` JEDE erzeugte Ressource ist, mit
   `agent.type` = author und `agent.who` = Patient (bei Vertretung RelatedPerson mit `onBehalfOf` = Patient).

   Zwei Teile:
     1. Probe je Weg — IPS selbst, IPS delegiert, KBV-PKA, ISiK. Rot-Beweis: eine Ressource ohne Ziel fällt.
     2. Klassenwächter — jede Funktion im Kern, die ein FHIR-Bundle baut, steht unten entweder als ERZEUGER (dann gilt
        die Probe) oder als AUSGENOMMEN mit Grund. Ein neuer Erzeuger ohne Eintrag ist rot.
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');

const JETZT = new Date('2026-10-09T10:00:00Z');
const PROV_TYP = 'http://terminology.hl7.org/CodeSystem/provenance-participant-type';
const DATENVORGANG = 'http://terminology.hl7.org/CodeSystem/v3-DataOperation';
const KVNR = kvnr('A', '12345678');
const ANSCHRIFT = { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' };

// Die Funktionen im Kern, die ein FHIR-Bundle bauen. Ein neuer Eintrag hier braucht das Wort der Gegenlesung.
// Die Messwerte (U2-ADR-530) setzt seit dem 09.12.2026 kein Erzeuger im Kern zusammen, sondern die Vorlage eines Format-Moduls
// (messwerteAusgabe, tools/fhir-messwerte-ausgabe-modul.json); ihr Weg steht weiter unten in WEGE und in der Probe zu den Geräten.
// Ein Eintrag in Anführung nennt ein Format, dessen Vorlage im Format-Modul steht (format-angaben, `documents` oder `bundle`, seit 23.12.2026).
// formats/fhir-ips.js baut zwei Bündel: die Patientenkurzakte (`build`) und die Hülle um ein verwahrtes Original (`custody`). Die Hülle reicht ein fremdes Original
// byte-gleich durch; die Person ist Verwahrerin, nicht Autorin (U2-ADR-444). Sie ist darum hier nicht geprüft, und ein drittes Bündel in der Datei ist rot.
const ERZEUGER = ['formats/fhir-ips.js', "'kbv-pka'", "'isik'"];
const AUFRUF = { 'formats/fhir-ips.js': 'fhirIpsBundle' };   // wie WEGE den Erzeuger ruft
const AUSGENOMMEN = {
  'formats/eu-lab.js': 'alle Einträge kommen unverändert aus dem Original des Labors; die Person ist Autorin der Composition (Composition.author), stellt aber keine Ressource bereit — eine Provenance „von der Person“ über die Befunde wäre falsch (K18, Nachtrag U2-ADR-444, 22.10.2026)',
};

/* Liefert die Ressourcen eines Bundles, die KEIN Ziel einer Autoren-Provenance der Person sind. Leer heißt: erfüllt. */
function ohneHerkunft(bundle) {
  const eintraege = bundle.entry || [];
  const personen = new Set(eintraege.filter((e) => ['Patient', 'RelatedPerson'].includes(e.resource.resourceType)).map((e) => e.fullUrl));
  // Ein gemessener Wert hat das Gerät als Autor (U2-ADR-530): ein Device im selben Bündel zählt wie die Person.
  const geraete = new Set(eintraege.filter((e) => e.resource.resourceType === 'Device').map((e) => e.fullUrl));
  const istPerson = (who) => !!who && (personen.has(who.reference) || geraete.has(who.reference) || (who.type === 'Patient' && !!(who.identifier && who.identifier.value)));
  const ziele = new Set();
  for (const { resource: p } of eintraege) {
    if (p.resourceType !== 'Provenance') continue;
    const vorgang = ((p.activity || {}).coding || []).some((c) => c.system === DATENVORGANG && c.code === 'CREATE');
    const autorin = (p.agent || []).some((a) => ((a.type || {}).coding || []).some((c) => c.system === PROV_TYP && c.code === 'author') && istPerson(a.who));
    if (vorgang && autorin) for (const t of p.target || []) ziele.add(t.reference);
  }
  return eintraege.filter((e) => e.resource.resourceType !== 'Provenance' && !ziele.has(e.fullUrl)).map((e) => e.resource.resourceType);
}

async function depot() {
  const { V } = ladeKern();
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0], ANSCHRIFT);
  // Einträge mit Herkunftsfeld (AllergyIntolerance, MedicationStatement) — sonst prüfte [Herkunft·Felder] nichts.
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Penicillin' }]);
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Ramipril 5 mg' }]);
  return V;
}
function isikPlatzhalter(V) {
  const kdl = Object.fromEntries(Object.entries(V.termSource('kdl').codes).map(([k, code]) => [k, { system: V.termSource('kdl').system, code }]));
  const T = Object.assign({}, V.TERMINOLOGY.isik, kdl);
  const aus = {};
  for (const k of ['kdlVollmacht', 'kdlPatienteneigen', 'xdsTyp', 'xdsKlasse', 'einrichtung', 'fachrichtung']) aus[T[k].system + '|' + T[k].code] = 'Platzhalter ' + k;
  return aus;
}
// Je Weg die erzeugten Bundles. ISiK ohne Urschrift: dann steht nur DR 2 (die IPS) im Bundle — genug für die Herkunft.
const WEGE = {
  'IPS selbst': (V) => [V.fhirIpsBundle(JETZT, { sensibel: true })],
  'IPS delegiert': (V) => [V.fhirIpsBundle(JETZT, { sensibel: true, anker: { name: 'Maria Mustermann', beziehungCode: 'CHILD' } })],
  'KBV-PKA': (V) => V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles,
  'ISiK': (V) => [V.formatBundle('isik', JETZT, { sensibel: true, anzeigetexte: isikPlatzhalter(V) }).bundle],
  'Messwerte': (V) => [V.messwerteAusgabe({ jetzt: JETZT, sensibel: true })],
};

// Der Weg „IPS selbst“ trägt einen wörtlichen Titel: auf ihn zeigt die pruefung:-Zeile des ADR-Nachtrags (statisch lesbar).
test('[Herkunft·IPS selbst] jede erzeugte Ressource ist Ziel einer Provenance mit der Person als Autorin', async () => {
  const V = await depot();
  const [b] = WEGE['IPS selbst'](V);
  assert.ok(b && b.entry.length > 1, 'Positivkontrolle: das Bundle hat Inhalt');
  assert.deepEqual(ohneHerkunft(b), [], 'IPS selbst: Ressourcen ohne Herkunft');
});

for (const [weg, bauen] of Object.entries(WEGE).filter(([w]) => w !== 'IPS selbst')) {
  test('[Herkunft·' + weg + '] jede erzeugte Ressource ist Ziel einer Provenance mit der Person als Autorin', async () => {
    const V = await depot();
    const bundles = bauen(V);
    assert.ok(bundles.length > 0 && bundles.every(Boolean), weg + ': Positivkontrolle — es entsteht ein Bundle');
    for (const b of bundles) {
      assert.ok(b.entry.length > 1, weg + ': das Bundle hat Inhalt');
      assert.deepEqual(ohneHerkunft(b), [], weg + ': Ressourcen ohne Herkunft');
    }
  });
}

test('[Herkunft·delegiert] die Autorin ist die vertretende Person, im Auftrag der Patientin', async () => {
  const V = await depot();
  const b = WEGE['IPS delegiert'](V)[0];
  const prov = b.entry.map((e) => e.resource).find((r) => r.resourceType === 'Provenance');
  const url = (t) => b.entry.find((e) => e.resource.resourceType === t).fullUrl;
  // Die vertretende Person ist die Autorin der Composition (das Vorsorge-Depot trägt weitere RelatedPersons, die Bevollmächtigten).
  const vertretung = b.entry[0].resource.author[0].reference;
  assert.equal(b.entry.find((e) => e.fullUrl === vertretung).resource.resourceType, 'RelatedPerson');
  assert.equal(prov.agent[0].who.reference, vertretung);
  assert.equal(prov.agent[0].onBehalfOf.reference, url('Patient'));
  assert.equal(prov.target[0].reference, b.entry[0].fullUrl, 'die Composition bleibt das erste Ziel');
});

test('[Herkunft·Rot-Beweis] eine Ressource ohne Ziel, eine Provenance ohne author oder ohne CREATE fällt', async () => {
  const V = await depot();
  const kopie = () => JSON.parse(JSON.stringify(WEGE['IPS selbst'](V)[0]));
  const prov = (b) => b.entry.find((e) => e.resource.resourceType === 'Provenance').resource;
  const ohneZiel = kopie(); prov(ohneZiel).target.pop();
  assert.equal(ohneHerkunft(ohneZiel).length, 1, 'eine Ressource ohne Ziel wird gefunden');
  const ohneTyp = kopie(); delete prov(ohneTyp).agent[0].type;
  assert.ok(ohneHerkunft(ohneTyp).length > 0, 'ohne agent.type = author keine Herkunft');
  const ohneVorgang = kopie(); delete prov(ohneVorgang).activity;
  assert.ok(ohneHerkunft(ohneVorgang).length > 0, 'ohne activity = CREATE keine Herkunft');
  const fremd = kopie(); prov(fremd).agent[0].who = { reference: 'urn:uuid:nicht-im-bundle' };
  assert.ok(ohneHerkunft(fremd).length > 0, 'eine Autorin, die nicht die Person ist, zählt nicht');
});

/* Jede Funktion des Kerns, die ein FHIR-Bundle baut (`resourceType: 'Bundle'`), mit ihrem Namen. */
function bundleErzeuger(text) {
  const funde = new Set();
  let fn = null;
  for (const zeile of text.split('\n')) {
    const m = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/.exec(zeile);
    if (m) fn = m[1];
    if (/resourceType\s*:\s*['"]Bundle['"]/.test(zeile)) funde.add(fn || '(oberste Ebene)');
  }
  return funde;
}
function unbekannteErzeuger(funde) {
  return [...funde].filter((f) => !ERZEUGER.includes(f) && !Object.prototype.hasOwnProperty.call(AUSGENOMMEN, f));
}
const KERN_TEXT = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
/* The code of a format has stood in formats/<format>.js since 23.12.2026 (U2-ADR-146): a file that builds a bundle counts like a function of the
   kernel, under its path. `files`: [{ name, text }], in a test also planted ones. */
function formatFiles() {
  const folder = path.join(__dirname, '..', 'formats');
  return fs.readdirSync(folder).filter((n) => n.endsWith('.js')).map((n) => ({ name: 'formats/' + n, text: fs.readFileSync(path.join(folder, n), 'utf8') }));
}
const ROWS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'format-module', 'zuordnung-format-angaben-modul.json'), 'utf8')).zeilen;
function allProducers(kernelText, files, rows) {
  const found = bundleErzeuger(kernelText);
  for (const f of files) if (bundleErzeuger(f.text).size) found.add(f.name);
  for (const [format, row] of Object.entries(rows || {})) if (row && [row.documents, row.bundle].some((d) => d && d.vorlage && d.vorlage.resourceType === 'Bundle')) found.add("'" + format + "'");
  return found;
}

/* Gekoppelte Proben (operating-manual §7.5, tests/pruefstand-bindung.js): ersetzt man die Diskriminante durch eine, die immer meldet,
   muss der jeweilige Wächter rot werden — sonst prüfte er über einem leeren Suchraum. */
const KOPPLUNG = { PROBEN: [
  { fuer: '[Herkunft·IPS selbst] jede erzeugte Ressource ist Ziel einer Provenance mit der Person als Autorin', diskriminante: ohneHerkunft },
  { fuer: '[Herkunft·Klassenwächter] jede Funktion im Kern, die ein FHIR-Bundle baut, ist Erzeuger mit Probe oder benannt ausgenommen', diskriminante: unbekannteErzeuger },
] };
void KOPPLUNG;

test('[Herkunft·Klassenwächter] jede Funktion im Kern, die ein FHIR-Bundle baut, ist Erzeuger mit Probe oder benannt ausgenommen', () => {
  const funde = allProducers(KERN_TEXT, formatFiles(), ROWS);
  assert.equal(funde.size, ERZEUGER.length + Object.keys(AUSGENOMMEN).length, 'Positivkontrolle: genau die bekannten Erzeuger');
  assert.deepEqual(unbekannteErzeuger(funde), [], 'neuer FHIR-Erzeuger ohne Eintrag (ERZEUGER mit Probe in WEGE, oder AUSGENOMMEN mit Grund)');
  const verwaist = ERZEUGER.concat(Object.keys(AUSGENOMMEN)).filter((f) => !funde.has(f));
  assert.deepEqual(verwaist, [], 'Eintrag ohne Erzeuger im Kern — Liste nachziehen');
  const ips = formatFiles().find((f) => f.name === 'formats/fhir-ips.js').text;
  assert.equal((ips.match(/resourceType\s*:\s*['"]Bundle['"]/g) || []).length, 2, 'die Kurzakte und die Hülle, kein drittes Bündel');
  for (const f of ERZEUGER) assert.ok(Object.values(WEGE).some((w) => String(w).includes(AUFRUF[f] || f)), f + ': kein Weg in WEGE prüft diesen Erzeuger');
});

test('[Negativprobe] ein neuer Bundle-Erzeuger ohne Eintrag wird gefunden, ein Bundle in einem Kommentarsatz nicht', () => {
  const gepflanzt = KERN_TEXT + "\nfunction neuerAuszug() {\n  return { resourceType: 'Bundle', type: 'collection', entry: [] };\n}\n";
  assert.deepEqual(unbekannteErzeuger(bundleErzeuger(gepflanzt)), ['neuerAuszug']);
  assert.deepEqual(unbekannteErzeuger(bundleErzeuger(KERN_TEXT)), [], 'Vorbedingung: ohne Pflanzung kein Fund');
  const planted = [{ name: 'formats/new.js', text: "function format_new(kernel) {\n  return { resourceType: 'Bundle' };\n}\n" }];
  assert.deepEqual(unbekannteErzeuger(allProducers(KERN_TEXT, formatFiles().concat(planted), ROWS)), ['formats/new.js'], 'a new format file that builds a bundle is found');
  const row = { new: { documents: { vorlage: { resourceType: 'Bundle' } } } };
  assert.deepEqual(unbekannteErzeuger(allProducers(KERN_TEXT, formatFiles(), Object.assign({}, ROWS, row))), ["'new'"], 'a new template that builds a bundle is found');
});

// Die Herkunftsfelder nennen, wer eingetragen hat (Stempel des Felds), nicht wer exportiert (Befund
// IPS-HERKUNFT-EXPORTEUR-STATT-STEMPEL, 13.11.2026). Das Beispieldepot hat die Person selbst gefüllt: auch wenn eine Vertretung
// exportiert, zeigen die Felder auf den Patient. Den Fall „unter Vollmacht eingetragen“ prüft tests/ips-herkunft-stempel.test.js.
test('[Herkunft·Felder] IPS: recorder/asserter/informationSource/source/performer zeigen auf die Person, die eingetragen hat, auch wenn die Vertretung exportiert', async () => {
  const V = await depot();
  // The list of the writer (formats/fhir-ips.js), read from its source.
  const FELDER = new Function('return ' + /const ENTERED_BY = Object\.freeze\((\{[\s\S]*?\})\);/.exec(fs.readFileSync(path.join(__dirname, '..', 'formats', 'fhir-ips.js'), 'utf8'))[1])();
  assert.ok(FELDER && Object.keys(FELDER).length > 0, 'Positivkontrolle: die Liste ist gelesen');
  for (const weg of ['IPS selbst', 'IPS delegiert']) {
    const b = WEGE[weg](V)[0];
    const ziel = b.entry.find((e) => e.resource.resourceType === 'Patient').fullUrl;
    if (weg === 'IPS delegiert') assert.notEqual(b.entry[0].resource.author[0].reference, ziel, 'Vorbedingung: die Vertretung ist Autorin der Zusammenstellung');
    let geprueft = 0;
    for (const { resource: r } of b.entry) {
      for (const feld of (FELDER[r.resourceType] || [])) {
        const wert = Array.isArray(r[feld]) ? r[feld][0] : r[feld];
        assert.equal(wert && wert.reference, ziel, weg + ': ' + r.resourceType + '.' + feld);
        geprueft++;
      }
    }
    assert.ok(geprueft > 0, weg + ': Positivkontrolle — das Beispieldepot hat Einträge mit Herkunftsfeld');
  }
});

/* U2-ADR-530: Messwerte aus einem Gerät. Jede Observation ist Ziel einer Provenance mit dem Gerät (Device im Bündel) als Autor;
   ein Wert ohne Gerät und der Patient haben die Person als Autorin. Rot-Beweis: ohne das Device fällt die Herkunft der Werte. */
test('[Herkunft·Messwerte·Gerät] jede Observation hat das Gerät als Autor, der Patient die Person', async () => {
  const V = await depot();
  V.messwerteAufnehmen([
    { art: 'tag', code: { system: 'http://loinc.org', code: '8867-4' }, wert: 62, einheit: '/min', beginn: '2026-12-01', ende: '2026-12-01',
      herkunft: { geraet: 'Uhr', app: 'Gesundheit', datei: { name: 'export.zip' }, importiert: '2026-12-05T10:00:00Z' } },
    { art: 'einzel', code: { system: 'http://loinc.org', code: '29463-7' }, wert: 70, einheit: 'kg', beginn: '2026-12-02', ende: '2026-12-02',
      herkunft: { datei: { name: 'waage.csv' }, importiert: '2026-12-05T10:00:00Z' } },
  ]);
  const b = V.messwerteAusgabe({ jetzt: JETZT, sensibel: true });
  const typen = b.entry.map((e) => e.resource.resourceType);
  assert.equal(typen.filter((t) => t === 'Observation').length, 2, 'Positivkontrolle: beide Werte stehen im Bündel');
  assert.equal(typen.filter((t) => t === 'Device').length, 1, 'genau ein Gerät');
  assert.deepEqual(ohneHerkunft(b), [], 'Ressourcen ohne Herkunft');
  const device = b.entry.find((e) => e.resource.resourceType === 'Device').fullUrl;
  const mitGeraet = b.entry.find((e) => e.resource.resourceType === 'Observation' && e.resource.device);
  assert.equal(mitGeraet.resource.device.reference, device, 'Observation.device zeigt auf das Device im Bündel');
  const provGeraet = b.entry.map((e) => e.resource).find((r) => r.resourceType === 'Provenance' && r.agent[0].who.reference === device);
  assert.ok(provGeraet.target.some((t) => t.reference === mitGeraet.fullUrl), 'die Provenance des Geräts nennt den gemessenen Wert');
  const kopie = JSON.parse(JSON.stringify(b));
  kopie.entry = kopie.entry.filter((e) => e.resource.resourceType !== 'Device');
  assert.ok(ohneHerkunft(kopie).includes('Observation'), 'Rot-Beweis: ohne das Device hat der gemessene Wert keine Herkunft');
});
