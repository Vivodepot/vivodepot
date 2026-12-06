'use strict';
/* Quellformate des Werkzeugs tools/bezuege-erheben.js (04.12.2026): XML Schema, RFC-Text (vCard), OIDC Core (HTML),
   PID-Rulebook (Markdown, SD-JWT-VC-Kodierung), RDF/XML und die FHIR-Auflösung von Datentypen und Wahltypen. Jede Fixture unter
   tests/fixtures/bezuege/quellformate/ ist erfunden und folgt nur dem Aufbau der echten Quelle. Je Format: die erwarteten Ziele
   stehen da, und ein Ziel, das die Datei nicht als Ziel führt, steht nicht da (Rot-Beweis). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const B = require('../tools/bezuege-erheben.js');

const ORDNER = path.join(__dirname, 'fixtures', 'bezuege', 'quellformate');
const lesen = (datei) => B.quelleLesen(path.join(ORDNER, datei));
const hat = (r, ziele) => { for (const z of ziele) assert.ok(Object.prototype.hasOwnProperty.call(r.elemente, z), 'Ziel fehlt: ' + z); };
const hatNicht = (r, ziele) => { for (const z of ziele) assert.ok(!Object.prototype.hasOwnProperty.call(r.elemente, z), 'Ziel darf nicht da sein: ' + z); };

test('[Quellformate] XML Schema: <complexType>/<element>, verschachtelt, globale Elemente, Fassung aus xs:schema/@version', () => {
  const r = lesen('probe-melde.xsd');
  assert.equal(r.format, 'xsd');
  assert.equal(r.fassung, '9.01');
  hat(r, ['type.Person/vornamen', 'type.Person/familienname', 'type.Person/geburtsdatum', 'type.Person/geburtsdatumUnbekannt',
    'type.Person/anschrift', 'type.Person/anschrift/strasse', 'type.Person/anschrift/postleitzahl', 'type.PersonMitNachweis/nachweis',
    'hinweis', 'meldung.0001', 'meldung.0001/person']);
  assert.equal(r.elemente['type.Person/familienname'].min, 0);
  assert.equal(r.elemente['type.Person/anschrift'].max, '*');
  assert.equal(r.elemente['type.PersonMitNachweis/nachweis'].max, '3');
  assert.equal(r.elemente['type.Person/vornamen'].typ, 'xsd:string');
  assert.equal(r.elemente['type.Person/vornamen'].definition, 'Die Vornamen der Person.');
});

test('[Quellformate·Rot-Beweis] XML Schema: ref, einfacher Typ und Elemente fremder Namensräume sind keine Ziele', () => {
  const r = lesen('probe-melde.xsd');
  hatNicht(r, ['type.Person/hinweis', 'type.Familienstand', 'type.Person', 'standard', 'nameKurz', 'type.Person/strasse']);
  // ohne Präfix (Standardnamensraum XML Schema) liest der Leser gleich
  const ohne = B.xsdElemente('<schema xmlns="http://www.w3.org/2001/XMLSchema" version="1"><complexType name="T"><sequence>'
    + '<element name="a" type="string"/></sequence></complexType></schema>');
  assert.deepEqual(Object.keys(ohne.elemente), ['T/a']);
  assert.throws(() => B.xsdElemente('<schema><complexType name="T"/></schema>'), /Namensraum/);
});

test('[Quellformate] RFC-Text: vCard-Eigenschaften aus den Überschriften in Kapitel 6', () => {
  const r = lesen('probe-vcard.txt');
  assert.equal(r.format, 'rfc');
  assert.equal(r.fassung, 'RFC 9999');
  assert.deepEqual(Object.keys(r.elemente).sort(), ['BEGIN', 'CLIENTPIDMAP', 'FN', 'N', 'TEL']);
});

test('[Quellformate·Rot-Beweis] RFC-Text: Inhaltsverzeichnis, Kapitel 5 und Abschnittstitel sind keine Ziele', () => {
  hatNicht(lesen('probe-vcard.txt'), ['NURIMVERZEICHNIS', 'LANGUAGE', 'General Properties', 'EMAIL']);
});

test('[Quellformate] OIDC Core: Claims aus 5.1 und address-Unterfelder aus 5.1.1', () => {
  const r = lesen('probe-oidc.html');
  assert.equal(r.format, 'oidc');
  assert.equal(r.fassung, '9.9 Probe');
  assert.deepEqual(Object.keys(r.elemente).sort(), ['address', 'address.locality', 'address.street_address', 'birthdate', 'given_name', 'sub']);
  assert.equal(r.elemente.address.typ, 'JSON object');
});

test('[Quellformate·Rot-Beweis] OIDC Core: Tabellen anderer Abschnitte und Kopfzeilen sind keine Ziele', () => {
  hatNicht(lesen('probe-oidc.html'), ['iss', 'Member', 'nicht_adresse', 'address.nicht_adresse', 'locality']);
});

test('[Quellformate] PID-Rulebook: Kennungen der SD-JWT-VC-Kodierung, beide Ebenen, Glieder aus dem Hinweis', () => {
  const r = lesen('probe-pid.md');
  assert.equal(r.format, 'pid-sdjwt');
  assert.equal(r.fassung, '0.2');
  hat(r, ['family_name', 'birthdate', 'place_of_birth', 'place_of_birth.country', 'place_of_birth.region', 'place_of_birth.locality',
    'address', 'address.locality', 'date_of_expiry']);
  assert.equal(r.elemente.birthdate.kurz, 'birth_date');
  assert.equal(r.elemente.place_of_birth.typ, 'JSON structure');
});

test('[Quellformate·Rot-Beweis] PID-Rulebook: Datenkennungen aus Kapitel 2 und Tabellen nach Kapitel 4 sind keine Ziele', () => {
  hatNicht(lesen('probe-pid.md'), ['birth_date', 'only_in_chapter_two', 'birth_place', 'not_sd_jwt', 'resident_city']);
});

test('[Quellformate] RDF/XML: volle IRIs aus rdf:about und rdf:ID gegen xml:base, Fassung aus owl:versionInfo', () => {
  const r = lesen('probe-lernmodell.rdf');
  assert.equal(r.format, 'rdfxml');
  assert.equal(r.fassung, '7.1.0');
  assert.deepEqual(Object.keys(r.elemente).sort(), [
    'https://beispiel.invalid/lernmodell', 'https://beispiel.invalid/lernmodell/#LokaleKlasse', 'https://beispiel.invalid/lernmodell/Abschluss',
    'https://beispiel.invalid/lernmodell/relativeEigenschaft', 'https://beispiel.invalid/lernmodell/verleihungsdatum']);
});

test('[Quellformate·Rot-Beweis] RDF/XML: rdf:resource, Text und Labels sind keine Ziele', () => {
  hatNicht(lesen('probe-lernmodell.rdf'), ['https://beispiel.invalid/lernmodell/nurAlsVerweis', 'https://beispiel.invalid/lernmodell/nurImText', 'Abschluss']);
});

test('[Quellformate] FHIR: ein komplexer Datentyp wird eine Ebene tief aufgelöst, ein Wahltyp je erlaubtem Typ', () => {
  const r = lesen(path.join('fhir', 'StructureDefinition-ProbeBefund.json'));
  assert.equal(r.format, 'fhir');
  hat(r, ['ProbeBefund#ProbeBefund.name', 'ProbeBefund#ProbeBefund.name.given', 'ProbeBefund#ProbeBefund.name.zeit',
    'ProbeBefund#ProbeBefund.wert[x]', 'ProbeBefund#ProbeBefund.wertProbeName', 'ProbeBefund#ProbeBefund.wertDateTime']);
  assert.equal(r.elemente['ProbeBefund#ProbeBefund.name.given'].kurz, 'Vorname');
  assert.equal(r.elemente['ProbeBefund#ProbeBefund.name.family'].kurz, 'Vom Profil selbst geführt', 'was der Snapshot führt, bleibt');
  assert.equal(r.elemente['ProbeBefund#ProbeBefund.wertDateTime'].typ, 'dateTime');
});

test('[Quellformate·Rot-Beweis] FHIR: nur eine Ebene, kein Rückgrat, kein Primitiv, fehlende Datentyp-Datei ohne Fehler', () => {
  const r = lesen(path.join('fhir', 'StructureDefinition-ProbeBefund.json'));
  hatNicht(r, ['ProbeBefund#ProbeBefund.name.zeit.tiefer', 'ProbeBefund#ProbeBefund.name.zeit.given', 'ProbeBefund#ProbeBefund.wert[x].given',
    'ProbeBefund#ProbeBefund.wertProbeName.given', 'ProbeBefund#ProbeBefund.anschrift.strasse', 'ProbeBefund#ProbeBefund.kontakt.id',
    'ProbeBefund#ProbeBefund.wertString']);
  hat(r, ['ProbeBefund#ProbeBefund.anschrift', 'ProbeBefund#ProbeBefund.datum']);
  // ohne Leser für Datentypen bleibt es beim Snapshot und den Wahltypen
  const ohne = B.fhirElemente(require(path.join(ORDNER, 'fhir', 'StructureDefinition-ProbeBefund.json')));
  assert.ok(!('ProbeBefund#ProbeBefund.name.given' in ohne));
});
