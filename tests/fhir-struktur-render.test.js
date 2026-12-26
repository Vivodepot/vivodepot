'use strict';
/* ══════════════════════════════════════════════════════════════════════════
   FHIR-Dokumente aus der Struktur lesen, je Sektion  ·  U2-ADR-076, Nachtrag 02.11.2026

   Bisher zeigte die Mappen-Vorschau eines Entlassbriefs oder einer Patientenkurzakte nur das Narrativ des Ausstellers und
   eine lose Messwerttabelle. Was nur in der Struktur steht (Diagnose in Condition.code, Allergie, Dosierung, Blutdruck in
   component[]), fehlte. `document.read` (formats/fhir-document.js) liest jede Composition.section in Dokumentreihenfolge, löst ihre
   section.entry-Verweise NUR innerhalb des Bündels auf und liefert je Ressource eine Zeile aus Daten (kein HTML). Nichts wird
   abgeleitet oder berechnet; fehlt ein Feld, bleibt es leer. Das Narrativ bleibt je Sektion erhalten (Alles-oder-nichts-Regel
   aus U2-ADR-076 unverändert).
   Fixtures: selbst erzeugt (fixtures/fhir-struktur-eigenprobe-ips.json, -hdr.json), kein Fremdmaterial.
   ══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const lies = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');
const IPS = () => lies('fhir-struktur-eigenprobe-ips.json');
const HDR = () => lies('fhir-struktur-eigenprobe-hdr.json');

/* Since 2026-12-23 formats/fhir-document.js reads the document (`document.read`); the kernel cleans the passages and draws. */
const lesen = (V, text) => V.FORMAT_FUNCTIONS.internal['document.read'](text);
function struktur(text) {
  const { V } = ladeKern();
  assert.equal(typeof V.FORMAT_FUNCTIONS.internal['document.read'], 'function', 'formats/fhir-document.js fehlt im Kern');
  return { V, s: lesen(V, text) };
}
const sektion = (s, titel) => s.sections.find((x) => x.title === titel);

/* The file itself as text, for a red proof: one place changed, called with the kernel functions that it uses for reading. */
const QUELLE = fs.readFileSync(path.join(__dirname, '..', 'formats', 'fhir-document.js'), 'utf8');
function leserAus(quelle) {
  const kernel = { ownValue: (map, key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined),
    parseJson: (text) => { try { return JSON.parse(text); } catch (e) { return null; } },
    settings: (format) => ladeKern().V.formatAngaben(format), listed: (entries) => ladeKern().V.listed(entries), listedGroups: (entries) => entries.join('; '),
    dosageText: (resource, element) => ladeKern().V._calledFormat('document', 'dosage')(JSON.stringify({ resource, element })) };
  return new Function('kernel', quelle + '\nreturn format_fhir_document(kernel);')(kernel).internal['document.read'].write;
}
function mitAenderung(alt, neu) {
  assert.equal(QUELLE.split(alt).length, 2, 'Vorbedingung: die Stelle steht genau einmal in der Datei');
  return leserAus(QUELLE.replace(alt, () => neu));
}

test('[FHIR-Struktur·HDR] die Diagnose steht nur in Condition.code und wird je Sektion gelesen', () => {
  const { s } = struktur(HDR());
  const d = sektion(s, 'Diagnosen bei Entlassung');
  assert.ok(d, 'Sektion „Diagnosen bei Entlassung“');
  assert.equal(d.code, '11535-2');
  assert.equal(d.rows.length, 1);
  assert.equal(d.rows[0].type, 'Condition');
  assert.deepEqual(d.rows[0].read, { diagnosis: 'Lungenentzündung <script>alert(1)</script>', status: 'Resolved', onset: '2026-10-11' },
    'Rohwert aus der Struktur; das Escapen ist Sache der Darstellung');
});

test('[FHIR-Struktur·Sektionscodes] alle Codes einer Sektion bleiben erhalten, auch wenn der erste Eintrag keinen Code trägt', () => {
  const b = JSON.parse(HDR());
  const comp = b.entry.map((e) => e.resource).find((r) => r.resourceType === 'Composition');
  const sek = comp.section.find((x) => x.title === 'Diagnosen bei Entlassung');
  sek.code = { coding: [{ system: 'http://example.org/ohne-code', display: 'nur Anzeige' },
    { system: 'http://loinc.org', code: '11535-2' }, { system: 'http://snomed.info/sct', code: '0000000' }] };
  const { s } = struktur(JSON.stringify(b));
  const d = sektion(s, 'Diagnosen bei Entlassung');
  assert.equal(d.code, '11535-2', 'der erste Eintrag mit Code, nicht der erste Eintrag');
  assert.deepEqual(d.codes, [{ system: 'http://loinc.org', code: '11535-2' }, { system: 'http://snomed.info/sct', code: '0000000' }]);
});

test('[FHIR-Struktur·IPS] Allergie, Medikation, Impfung, Eingriff und Gerät kommen aus der Struktur', () => {
  const { s } = struktur(IPS());
  const gelesen = (titel) => sektion(s, titel).rows.map((z) => ({ type: z.type, ...z.read }));
  assert.deepEqual(gelesen('Allergien und Intoleranzen'),
    [{ type: 'AllergyIntolerance', substance: 'Penicillin', criticality: 'high', reaction: 'Nesselsucht', status: 'Active' }]);
  assert.deepEqual(gelesen('Medikation'), [{ type: 'MedicationStatement', substance: 'Ramipril 5 mg', dosage: '1-0-0 morgens', status: 'active' }]);
  assert.deepEqual(gelesen('Impfungen'), [{ type: 'Immunization', vaccine: 'Tetanus-Diphtherie', date: '2024-05-10', status: 'completed' }]);
  assert.deepEqual(gelesen('Eingriffe'), [{ type: 'Procedure', procedure: 'Blinddarmentfernung', date: '1988-07-14' }]);
  assert.deepEqual(gelesen('Medizinprodukte'), [{ type: 'Device', device: 'Herzschrittmacher' }]);
  assert.deepEqual(gelesen('Probleme'), [{ type: 'Condition', diagnosis: 'Bluthochdruck', status: 'Active', onset: '2019-03-01' }]);
});

test('[FHIR-Struktur·Werte] Blutdruck aus component[] und eine Herzfrequenz als valueInteger erscheinen', () => {
  const { s } = struktur(IPS());
  const z = sektion(s, 'Ergebnisse').rows;
  assert.equal(z.length, 2);
  assert.equal(z[0].read.analyte, 'Blutdruck');
  assert.equal(z[0].read.value, 'systolisch 120 mmHg; diastolisch 80 mmHg', 'jede Komponente mit eigenem Namen, nichts zusammengerechnet; UCUM-Code ohne eckige Klammern');
  assert.equal(z[1].read.value, '64');
  assert.equal(z[1].read.day, '2026-10-28');
});

test('[FHIR-Struktur·Reihenfolge] die Sektionen stehen in Dokumentreihenfolge', () => {
  const { V, s } = struktur(IPS());
  assert.deepEqual(s.sections.map((x) => x.title),
    ['Probleme', 'Medikation', 'Allergien und Intoleranzen', 'Impfungen', 'Ergebnisse', 'Eingriffe', 'Medizinprodukte', 'Sozialanamnese', 'Sonstiges']);
});

test('[FHIR-Struktur·Rückfall] ohne Einträge bleibt das Narrativ; ein unbekannter Typ wird benannt, nicht verschluckt', () => {
  const { V, s } = struktur(IPS());
  const soz = sektion(s, 'Sozialanamnese');
  assert.deepEqual(soz.rows, []);
  assert.match(V._safeMarkup(soz.markup), /Nichtraucherin/);
  const sonst = sektion(s, 'Sonstiges');
  assert.deepEqual(sonst.rows, []);
  assert.deepEqual(sonst.unknown, ['Flag']);
  assert.match(V._safeMarkup(sonst.markup), /Hinweis im Text/);
});

test('[FHIR-Struktur·Grenze] ein Verweis nach außen wird nicht aufgelöst', () => {
  const { V, s } = struktur(HDR());
  const v = sektion(s, 'Weiteres Vorgehen');
  assert.deepEqual(v.rows, []);
  assert.equal(v.unresolved, 1);
  assert.match(V._safeMarkup(v.markup), /Kontrolle in vier Wochen/);
});

test('[FHIR-Struktur·Kopf] Patientin, Aussteller, Datum und Aufenthalt aus der Struktur', () => {
  const { s } = struktur(HDR());
  // The view never showed the day of birth; the PDF does, and reads it from `facts`.
  assert.deepEqual(s.facts.person, [{ text: 'Erika Beispiel' }, { day: '1961-04-02' }]);
  assert.equal(ladeKern().V.documentPdfModel(HDR(), {}).untertitel, 'Erika Beispiel · 02.04.1961');
  assert.deepEqual(s.head, { patient: 'Erika Beispiel', issuer: 'Testklinik Musterhausen', day: '2026-10-20',
    stay: { kind: 'inpatient encounter', from: '2026-10-12', until: '2026-10-20' } });
});

test('[FHIR-Struktur·Lose] Messwerte ohne Sektion bleiben erhalten, verwiesene nicht doppelt', () => {
  const { V, s } = struktur(IPS());
  assert.deepEqual(s.outside.map((z) => z.read.analyte), ['Körpergewicht']);
});

test('[FHIR-Struktur·Defekt] ein defektes text.div unterdrückt das Narrativ, die Struktur bleibt', () => {
  const b = JSON.parse(HDR());
  b.entry[0].resource.section[1].text.div = '<div>offen';
  const { V, s } = struktur(JSON.stringify(b));
  const d = sektion(s, 'Diagnosen bei Entlassung');
  assert.equal(V._safeMarkup(d.markup), null);
  assert.equal(V._documentPassagesHTML(s).broken, true);
  assert.equal(V._documentPassagesHTML(s).html, '');
  assert.equal(d.rows.length, 1);
});

test('[FHIR-Struktur·Obergrenze] je Sektion höchstens 200 Zeilen, das Kappen wird gemeldet', () => {
  const { V } = ladeKern();
  const n = 200;
  const b = JSON.parse(IPS());
  const comp = b.entry[0].resource;
  const viele = [];
  for (let i = 0; i < n + 5; i++) {
    b.entry.push({ fullUrl: 'urn:uuid:viel-' + i, resource: { resourceType: 'Condition', code: { text: 'D' + i } } });
    viele.push({ reference: 'urn:uuid:viel-' + i });
  }
  comp.section[0].entry = viele;
  const p = lesen(V, JSON.stringify(b)).sections[0];
  assert.equal(p.rows.length, n);
  assert.equal(p.truncated, true);
});

test('[FHIR-Struktur·Leser] kein Bündel, kein Composition: leeres Ergebnis, keine Ausnahme', () => {
  const { V } = ladeKern();
  for (const t of ['', 'kein json', '{"resourceType":"Patient"}', '{"resourceType":"Bundle","entry":[]}']) {
    assert.deepEqual(lesen(V, t), /"Bundle"/.test(t) ? { measurements: [] } : null, t);
    assert.equal(V.documentPdfModel(t, {}), null, t);
  }
});

test('[FHIR-Struktur·Rot-Beweis] ohne den component[]-Zweig bliebe der Blutdruck leer', () => {
  const ergebnisse = (lese) => lese(IPS()).sections.find((x) => x.title === 'Ergebnisse').rows;
  assert.notEqual(ergebnisse(leserAus(QUELLE))[0].read.value, '', 'Vorbedingung: unverändert liest die Datei den Blutdruck');
  const z = ergebnisse(mitAenderung('return own ? [own] : list(o.component).map(', 'return [].map('));
  assert.equal(z[0].read.value, '', 'die Kopie ohne den Zweig liest den Blutdruck nicht');
});

/* Fremde Schlüssel (Gegenlesung 30.11.2026, MITTEL): ein Ressourcentyp wie „constructor“ trifft in einer einfachen Tabelle
   eine geerbte Eigenschaft. Die Tabellen werden nur über eigene Schlüssel gelesen; der Eintrag gilt als unbekannter Typ. */
const FREMDE_TYPEN = ['constructor', '__proto__', 'toString', 'hasOwnProperty'];
function mitFremdenTypen(typen = FREMDE_TYPEN) {
  const b = JSON.parse(IPS());
  const comp = b.entry[0].resource;
  comp.section[0].entry = typen.map((typ, i) => {
    b.entry.push({ fullUrl: 'urn:uuid:fremd-' + i, resource: { resourceType: typ, typ: 'Observation', code: { text: 'X' } } });
    return { reference: 'urn:uuid:fremd-' + i };
  });
  return JSON.stringify(b);
}

test('[FHIR-Struktur·Eigene Schlüssel] constructor, __proto__, toString: unbekannter Typ, keine Ausnahme, kein falscher Typ', () => {
  const { V } = ladeKern();
  const p = lesen(V, mitFremdenTypen()).sections[0];
  assert.deepEqual(p.rows, [], 'keine Zeile aus einer geerbten Bau-Funktion');
  assert.deepEqual(p.unknown.slice().sort(), FREMDE_TYPEN.slice().sort());
  assert.doesNotThrow(() => V.documentViewHTML(mitFremdenTypen()));
});

test('[FHIR-Struktur·Deckel] höchstens 8 Ebenen verschachtelter Abschnitte, höchstens 200 Abschnitte', () => {
  const { V } = ladeKern();
  const n = 8;
  const b = JSON.parse(IPS());
  let s = { title: 'E1' };
  b.entry[0].resource.section = [s];
  for (let i = 2; i <= n + 5; i++) { const u = { title: 'E' + i }; s.section = [u]; s = u; }
  assert.equal(lesen(V, JSON.stringify(b)).sections.length, n);
  b.entry[0].resource.section = Array.from({ length: 205 }, (_, i) => ({ title: 'S' + i }));
  assert.equal(lesen(V, JSON.stringify(b)).sections.length, 200);
});

test('[FHIR-Struktur·Eigene Schlüssel·Rot-Beweis] mit dem alten Tabellenzugriff bricht ein „constructor“ die Vorschau', () => {
  const fremd = mitFremdenTypen(['constructor']);
  const alt = leserAus(QUELLE.split('kernel.ownValue(ROWS, r.resourceType)').join('ROWS[r.resourceType]').split('kernel.ownValue(ROWS, resource.resourceType)').join('ROWS[resource.resourceType]'));
  assert.deepEqual(leserAus(QUELLE)(fremd).sections[0].unknown, ['constructor'], 'Vorbedingung: unverändert ein unbekannter Typ');
  let p = null;
  try { p = alt(fremd); } catch (e) { p = null; }
  assert.ok(p === null || p.sections[0].unknown.length === 0, 'die Kopie hält „constructor“ für einen bekannten Typ');
});

/* ── Darstellung: die Mappen-Vorschau baut aus der Struktur je Sektion eine Karte ──────────────────────────────────── */
const ansicht = (text) => ladeKern().V.documentViewHTML(text);

test('[FHIR-Struktur·Ansicht] je Sektion Überschrift, Einträge aus der Struktur, das Narrativ zum Aufklappen', () => {
  const h = ansicht(HDR());
  assert.match(h, /<h4>Diagnosen bei Entlassung<\/h4>/);
  assert.match(h, /<strong>Lungenentzündung &lt;script&gt;alert\(1\)&lt;\/script&gt;<\/strong> · 11\.10\.2026/, 'Diagnose escaped, Beginn als TT.MM.JJJJ');
  assert.doesNotMatch(h, /<script>/, 'kein Rohwert aus der Struktur als HTML');
  assert.match(h, /<details class="doku-mehr document-passage-more"><summary>Text des Ausstellers<\/summary><div class="document-passage-text">/);
  assert.match(h, /<p class="document-head">Für Erika Beispiel · von Testklinik Musterhausen · 20\.10\.2026<\/p>/, 'Kopfzeile');
  assert.match(h, /Kontrolle in vier Wochen/, 'Sektion ohne lesbare Einträge: Narrativ offen');
  assert.ok(h.indexOf('Verlauf') < h.indexOf('Diagnosen bei Entlassung') && h.indexOf('Diagnosen bei Entlassung') < h.indexOf('Weiteres Vorgehen'), 'Dokumentreihenfolge');
});

test('[FHIR-Struktur·Ansicht-IPS] Messwerte als Tabelle, unbekannter Typ als Chip, lose Messwerte unten', () => {
  const h = ansicht(IPS());
  assert.match(h, /<td>Blutdruck<\/td><td>systolisch 120 mmHg; diastolisch 80 mmHg<\/td>/);
  assert.match(h, /<th>Messung<\/th>/);
  assert.match(h, /<td>64<\/td><td>28\.10\.2026<\/td>/, 'Datum in der Tabelle wie in den Listen');
  assert.match(h, /<strong>Penicillin<\/strong> · Nesselsucht/);
  assert.match(h, /<span class="chip">Flag<\/span>/);
  assert.ok(h.lastIndexOf('Körpergewicht') > h.lastIndexOf('Medizinprodukte'), 'lose Messwerte nach den Sektionen');
  assert.doesNotMatch(h, />high</, 'Kritikalitäts-Code ohne Anzeigetext erscheint nicht');
});

test('[FHIR-Struktur·Ansicht-Defekt] defektes Narrativ: ein Hinweis oben, die Struktur bleibt, kein Narrativ', () => {
  const b = JSON.parse(HDR());
  b.entry[0].resource.section[1].text.div = '<div>offen';
  const h = ansicht(JSON.stringify(b));
  assert.match(h, /mappe-narrativ-defekt/);
  assert.match(h, /<strong>Lungenentzündung/);
  assert.doesNotMatch(h, /<details/, 'Alles-oder-nichts: kein Narrativ einer Sektion');
});

test('[FHIR-Struktur·Einheit] der Anzeigetext der Einheit geht vor, sonst der Code ohne eckige Klammern', () => {
  const { V } = ladeKern();
  const b = JSON.parse(IPS());
  const obs = b.entry.map((e) => e.resource).find((r) => r.resourceType === 'Observation' && Array.isArray(r.component));
  obs.component[0].valueQuantity.unit = 'mmHg (Anzeige)';
  const z = lesen(V, JSON.stringify(b)).sections.find((x) => x.title === 'Ergebnisse').rows;
  assert.equal(z[0].read.value, 'systolisch 120 mmHg (Anzeige); diastolisch 80 mmHg');
});

test('[FHIR-Struktur·Kopf-Teile] fehlt ein Teil der Kopfzeile, entfällt er samt Trenner', () => {
  const b = JSON.parse(HDR());
  const comp = b.entry[0].resource;
  delete comp.author;
  const h = ansicht(JSON.stringify(b));
  assert.match(h, /<p class="document-head">Für Erika Beispiel · 20\.10\.2026<\/p>/);
});

/* ── The border between the file and the kernel (2026-12-23): the file hands over foreign markup as it stands, only the kernel cleans it ── */
function kernelWith(old, replacement) {
  const os = require('node:os');
  const { html } = ladeKern();
  assert.equal(html.split(old).length, 2, 'precondition: the place stands once: ' + old);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'document-view-'));
  try {
    const file = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(file, html.replace(old, () => replacement));
    return ladeKern({ htmlPfad: file }).V;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function hostile() {
  const b = JSON.parse(HDR());
  b.entry[0].resource.section[1].text.div = '<div><p onclick="alert(1)">MARK-PASSAGE</p><script>alert(2)</script></div>';
  return JSON.stringify(b);
}

test('[Document·Markup] foreign markup reaches the page only through the cleaning of the kernel', () => {
  const { V, s } = struktur(hostile());
  assert.match(sektion(s, 'Diagnosen bei Entlassung').markup, /<script>/, 'precondition: the file does not clean');
  const h = V.documentViewHTML(hostile());
  assert.match(h, /<p>MARK-PASSAGE<\/p>/);
  assert.doesNotMatch(h, /alert\(2\)|onclick/);
  const pdf = JSON.stringify(V.documentPdfModel(hostile(), {}));
  assert.match(pdf, /MARK-PASSAGE/);
  assert.doesNotMatch(pdf, /alert\(2\)|onclick/);
  const open = kernelWith("  const wrap = parseXML('<vdnarrwrap>' + s + '</vdnarrwrap>', true);", '  return s;\n  const wrap = null;');
  assert.match(open.documentViewHTML(hostile()), /onclick="alert\(1\)"/, 'red proof: without the cleaning the handler reaches the page');
});

test('[Document·Reader] without a reader there is no view; one that throws stops the view and the PDF, nothing goes out empty', () => {
  const without = kernelWith("'document.read': Object.freeze({ input: 'foreignText', write: original })", "'document.gone': Object.freeze({ input: 'foreignText', write: original })");
  assert.equal(without.documentViewHTML(HDR()), '');
  assert.throws(() => without.documentPdfModel(HDR(), {}), /format-function-missing:document\.read/);
  const throwing = kernelWith("'document.read': Object.freeze({ input: 'foreignText', write: original })", "'document.read': Object.freeze({ input: 'foreignText', write: () => { throw new Error('broken'); } })");
  assert.throws(() => throwing.documentViewHTML(HDR()), /broken/);
  assert.throws(() => throwing.documentPdfModel(HDR(), {}), /broken/);
  const noLine = kernelWith('  function resultParts(text) {\n', "  function resultParts(text) {\n    throw new Error('broken');\n");
  assert.throws(() => noLine._formatFunction('document.result-parts')('{}'), /broken/, 'a result without its line stops the summary instead of standing there empty');
  assert.notEqual(ansicht(HDR()), '', 'red proof: with the reader there is a view');
});
