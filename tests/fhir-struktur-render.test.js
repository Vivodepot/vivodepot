'use strict';
/* ══════════════════════════════════════════════════════════════════════════
   FHIR-Dokumente aus der Struktur lesen, je Sektion  ·  U2-ADR-076, Nachtrag 02.11.2026

   Bisher zeigte die Mappen-Vorschau eines Entlassbriefs oder einer Patientenkurzakte nur das Narrativ des Ausstellers und
   eine lose Messwerttabelle. Was nur in der Struktur steht (Diagnose in Condition.code, Allergie, Dosierung, Blutdruck in
   component[]), fehlte. `_fhirSektionStruktur` liest jede Composition.section in Dokumentreihenfolge, löst ihre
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

function struktur(text) {
  const { V } = ladeKern();
  assert.equal(typeof V._fhirSektionStruktur, 'function', '_fhirSektionStruktur fehlt im Kern');
  return { V, s: V._fhirSektionStruktur(text) };
}
const sektion = (s, titel) => s.sektionen.find((x) => x.titel === titel);

test('[FHIR-Struktur·HDR] die Diagnose steht nur in Condition.code und wird je Sektion gelesen', () => {
  const { s } = struktur(HDR());
  const d = sektion(s, 'Diagnosen bei Entlassung');
  assert.ok(d, 'Sektion „Diagnosen bei Entlassung“');
  assert.equal(d.code, '11535-2');
  assert.equal(d.zeilen.length, 1);
  assert.deepEqual(d.zeilen[0], { typ: 'Condition', diagnose: 'Lungenentzündung <script>alert(1)</script>', status: 'Resolved', beginn: '2026-10-11' },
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
  assert.deepEqual(sektion(s, 'Allergien und Intoleranzen').zeilen,
    [{ typ: 'AllergyIntolerance', substanz: 'Penicillin', kritikalitaet: 'high', reaktion: 'Nesselsucht', status: 'Active' }]);
  assert.deepEqual(sektion(s, 'Medikation').zeilen, [{ typ: 'MedicationStatement', wirkstoff: 'Ramipril 5 mg', dosierung: '1-0-0 morgens', status: 'active' }]);
  assert.deepEqual(sektion(s, 'Impfungen').zeilen, [{ typ: 'Immunization', impfstoff: 'Tetanus-Diphtherie', datum: '2024-05-10', status: 'completed' }]);
  assert.deepEqual(sektion(s, 'Eingriffe').zeilen, [{ typ: 'Procedure', prozedur: 'Blinddarmentfernung', datum: '1988-07-14' }]);
  assert.deepEqual(sektion(s, 'Medizinprodukte').zeilen, [{ typ: 'Device', geraet: 'Herzschrittmacher' }]);
  assert.deepEqual(sektion(s, 'Probleme').zeilen, [{ typ: 'Condition', diagnose: 'Bluthochdruck', status: 'Active', beginn: '2019-03-01' }]);
});

test('[FHIR-Struktur·Werte] Blutdruck aus component[] und eine Herzfrequenz als valueInteger erscheinen', () => {
  const { s } = struktur(IPS());
  const z = sektion(s, 'Ergebnisse').zeilen;
  assert.equal(z.length, 2);
  assert.equal(z[0].analyt, 'Blutdruck');
  assert.equal(z[0].wert, 'systolisch 120 mmHg; diastolisch 80 mmHg', 'jede Komponente mit eigenem Namen, nichts zusammengerechnet; UCUM-Code ohne eckige Klammern');
  assert.equal(z[1].wert, '64');
  assert.equal(z[1].datum, '2026-10-28');
});

test('[FHIR-Struktur·Reihenfolge] die Sektionen stehen in Dokumentreihenfolge', () => {
  const { s } = struktur(IPS());
  assert.deepEqual(s.sektionen.map((x) => x.titel),
    ['Probleme', 'Medikation', 'Allergien und Intoleranzen', 'Impfungen', 'Ergebnisse', 'Eingriffe', 'Medizinprodukte', 'Sozialanamnese', 'Sonstiges']);
});

test('[FHIR-Struktur·Rückfall] ohne Einträge bleibt das Narrativ; ein unbekannter Typ wird benannt, nicht verschluckt', () => {
  const { s } = struktur(IPS());
  const soz = sektion(s, 'Sozialanamnese');
  assert.deepEqual(soz.zeilen, []);
  assert.match(soz.narrativ.html, /Nichtraucherin/);
  const sonst = sektion(s, 'Sonstiges');
  assert.deepEqual(sonst.zeilen, []);
  assert.deepEqual(sonst.unbekannt, ['Flag']);
  assert.match(sonst.narrativ.html, /Hinweis im Text/);
});

test('[FHIR-Struktur·Grenze] ein Verweis nach außen wird nicht aufgelöst', () => {
  const { s } = struktur(HDR());
  const v = sektion(s, 'Weiteres Vorgehen');
  assert.deepEqual(v.zeilen, []);
  assert.equal(v.unaufgeloest, 1);
  assert.match(v.narrativ.html, /Kontrolle in vier Wochen/);
});

test('[FHIR-Struktur·Kopf] Patientin, Aussteller, Datum und Aufenthalt aus der Struktur', () => {
  const { s } = struktur(HDR());
  assert.deepEqual(s.kopf, { patient: 'Erika Beispiel', geburtsdatum: '1961-04-02', aussteller: 'Testklinik Musterhausen', datum: '2026-10-20',
    aufenthalt: { art: 'inpatient encounter', von: '2026-10-12', bis: '2026-10-20' } });
});

test('[FHIR-Struktur·Lose] Messwerte ohne Sektion bleiben erhalten, verwiesene nicht doppelt', () => {
  const { s } = struktur(IPS());
  assert.deepEqual(s.ohneSektion.map((z) => z.analyt), ['Körpergewicht']);
});

test('[FHIR-Struktur·Defekt] ein defektes text.div unterdrückt das Narrativ, die Struktur bleibt', () => {
  const b = JSON.parse(HDR());
  b.entry[0].resource.section[1].text.div = '<div>offen';
  const { s } = struktur(JSON.stringify(b));
  const d = sektion(s, 'Diagnosen bei Entlassung');
  assert.equal(d.narrativ.defekt, true);
  assert.equal(d.narrativ.html, '');
  assert.equal(d.zeilen.length, 1);
});

test('[FHIR-Struktur·Obergrenze] je Sektion höchstens FHIR_STRUKTUR_HOECHSTENS Zeilen, das Kappen wird gemeldet', () => {
  const { V } = ladeKern();
  const n = V.FHIR_STRUKTUR_HOECHSTENS;
  assert.ok(Number.isInteger(n) && n > 0);
  const b = JSON.parse(IPS());
  const comp = b.entry[0].resource;
  const viele = [];
  for (let i = 0; i < n + 5; i++) {
    b.entry.push({ fullUrl: 'urn:uuid:viel-' + i, resource: { resourceType: 'Condition', code: { text: 'D' + i } } });
    viele.push({ reference: 'urn:uuid:viel-' + i });
  }
  comp.section[0].entry = viele;
  const p = V._fhirSektionStruktur(JSON.stringify(b)).sektionen[0];
  assert.equal(p.zeilen.length, n);
  assert.equal(p.gekappt, true);
});

test('[FHIR-Struktur·Leser] kein Bündel, kein Composition: leeres Ergebnis, keine Ausnahme', () => {
  const { V } = ladeKern();
  for (const t of ['', 'kein json', '{"resourceType":"Patient"}', '{"resourceType":"Bundle","entry":[]}']) {
    assert.deepEqual(V._fhirSektionStruktur(t), { kopf: null, sektionen: [], ohneSektion: [] }, t);
  }
});

test('[FHIR-Struktur·Rot-Beweis] ohne den component[]-Zweig bliebe der Blutdruck leer', () => {
  const os = require('node:os');
  const roh = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const alt = '  if (Array.isArray(o.component) && o.component.length) {';
  assert.equal(roh.split(alt).length, 2, 'Vorbedingung: der Zweig steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fhir-struktur-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, roh.replace(alt, '  if (false) {'));
    const { V } = ladeKern({ htmlPfad: kopie, backen: true });
    const z = V._fhirSektionStruktur(IPS()).sektionen.find((x) => x.titel === 'Ergebnisse').zeilen;
    assert.equal(z[0].wert, '', 'die Kopie ohne den Zweig liest den Blutdruck nicht');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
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
  const p = V._fhirSektionStruktur(mitFremdenTypen()).sektionen[0];
  assert.deepEqual(p.zeilen, [], 'keine Zeile aus einer geerbten Bau-Funktion');
  assert.deepEqual(p.unbekannt.slice().sort(), FREMDE_TYPEN.slice().sort());
  for (const typ of FREMDE_TYPEN) assert.equal(V._fhirZeileHTML({ typ }), '', typ + ': keine Felder aus dem Prototyp');
  assert.doesNotThrow(() => V._fhirDokumentAnsichtHTML(mitFremdenTypen()));
});

test('[FHIR-Struktur·Deckel] höchstens FHIR_STRUKTUR_TIEFE Ebenen verschachtelter Abschnitte', () => {
  const { V } = ladeKern();
  const n = V.FHIR_STRUKTUR_TIEFE;
  assert.ok(Number.isInteger(n) && n > 0 && Number.isInteger(V.FHIR_STRUKTUR_SEKTIONEN));
  const b = JSON.parse(IPS());
  let s = { title: 'E1' };
  b.entry[0].resource.section = [s];
  for (let i = 2; i <= n + 5; i++) { const u = { title: 'E' + i }; s.section = [u]; s = u; }
  assert.equal(V._fhirSektionStruktur(JSON.stringify(b)).sektionen.length, n);
});

test('[FHIR-Struktur·Eigene Schlüssel·Rot-Beweis] mit dem alten Tabellenzugriff bricht ein „constructor“ die Vorschau', () => {
  const os = require('node:os');
  const roh = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const neuZ = '      const bau = _eigenerWert(_FHIR_STRUKTUR_ZEILE, r.resourceType);';
  assert.equal(roh.split(neuZ).length, 2, 'Vorbedingung: der Zugriff steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fhir-struktur-eigen-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, roh.replace(neuZ, '      const bau = _FHIR_STRUKTUR_ZEILE[r.resourceType];'));
    const { V } = ladeKern({ htmlPfad: kopie, backen: true });
    const p = V._fhirSektionStruktur(mitFremdenTypen(['constructor'])).sektionen[0];
    assert.ok(p.zeilen.length > 0, 'die Kopie baut Zeilen aus geerbten Eigenschaften');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* ── Darstellung: die Mappen-Vorschau baut aus der Struktur je Sektion eine Karte ──────────────────────────────────── */
const ansicht = (text) => ladeKern().V._fhirDokumentAnsichtHTML(text);

test('[FHIR-Struktur·Ansicht] je Sektion Überschrift, Einträge aus der Struktur, das Narrativ zum Aufklappen', () => {
  const h = ansicht(HDR());
  assert.match(h, /<h4>Diagnosen bei Entlassung<\/h4>/);
  assert.match(h, /<strong>Lungenentzündung &lt;script&gt;alert\(1\)&lt;\/script&gt;<\/strong> · 11\.10\.2026/, 'Diagnose escaped, Beginn als TT.MM.JJJJ');
  assert.doesNotMatch(h, /<script>/, 'kein Rohwert aus der Struktur als HTML');
  assert.match(h, /<details class="doku-mehr fhir-narrativ-aufklapper"><summary>Text des Ausstellers<\/summary><div class="fhir-narrativ-inhalt">/);
  assert.match(h, /<p class="fhir-kopf">Für Erika Beispiel · von Testklinik Musterhausen · 20\.10\.2026<\/p>/, 'Kopfzeile');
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
  const z = V._fhirSektionStruktur(JSON.stringify(b)).sektionen.find((x) => x.titel === 'Ergebnisse').zeilen;
  assert.equal(z[0].wert, 'systolisch 120 mmHg (Anzeige); diastolisch 80 mmHg');
});

test('[FHIR-Struktur·Kopf-Teile] fehlt ein Teil der Kopfzeile, entfällt er samt Trenner', () => {
  const b = JSON.parse(HDR());
  const comp = b.entry[0].resource;
  delete comp.author;
  const h = ansicht(JSON.stringify(b));
  assert.match(h, /<p class="fhir-kopf">Für Erika Beispiel · 20\.10\.2026<\/p>/);
});
