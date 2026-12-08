'use strict';
/* Stellenverzeichnis aus XZuFi 2.2.0 (tools/stellenverzeichnis-xzufi-bauen.js): drei Wege Maschine · PDF · QR,
   gegen das erfundene Fixture tests/fixtures/bezuege/xzufi/organisationseinheiten-klein.xml. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const sv = require('../tools/stellenverzeichnis-xzufi-bauen.js');

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'stellenverzeichnis-test-'));
process.on('exit', () => fs.rmSync(ordner, { recursive: true, force: true }));
let ergebnis = null;
const gebaut = () => (ergebnis = ergebnis || sv.bauen({ quelle: sv.FIXTURE, ausgabe: ordner }));

test('Fixture: drei Stellen, sortiert nach id, Quelle aus dem Nachrichtenkopf', () => {
  const v = sv.lesen(fs.readFileSync(sv.FIXTURE, 'utf8'));
  assert.equal(v.stellen.length, 3);
  assert.deepEqual(v.stellen.map((s) => s.id), ['900000001', '900000002', '900000003']);
  assert.deepEqual(v.quelle, { standard: 'XZuFi', fassung: '2.2.0', nachrichtUUID: '00000000-0000-4000-8000-000000000001', erstellt: '2026-01-01T00:00:00.000+01:00' });
});

test('JSON: Felder wie in XZuFi, Name de-DE, Entitäten dekodiert, Stelle ohne Namen mit name null', () => {
  gebaut();
  const v = JSON.parse(fs.readFileSync(path.join(ordner, 'stellenverzeichnis.json'), 'utf8'));
  const s = v.stellen.find((x) => x.id === '900000002');
  assert.equal(s.idSchema, 'BEISPIEL_OID');
  assert.equal(s.name, 'Musteramt, Abteilung A & B');
  assert.equal(s.uebergeordnet, '900000001');
  assert.deepEqual(s.anschriften[0], { typ: '001', strasse: 'Musterstraße', hausnummer: '1', postfach: null, postleitzahl: '00000', ort: 'Musterstadt' });
  assert.equal(s.anschriften[1].typ, '006');
  assert.equal(s.anschriften[1].postfach, '00 00 01');
  assert.deepEqual(s.erreichbarkeit, [{ kanal: '02', kennung: '+49 30 0000000' }, { kanal: '01', kennung: 'stelle@example.org' }]);
  assert.deepEqual(s.internet, [{ uri: 'https://example.org/musteramt', titel: 'Internetseite des Musteramts', languageCode: 'de-DE' },
    { uri: 'https://example.org/musteramt', titel: 'Website of the sample office', languageCode: 'en' }], 'dieselbe Adresse je Sprache');
  assert.equal(s.oeffnungszeiten, '<p>Mo–Fr 09:00 - 12:00 Uhr</p>');
  const ohne = v.stellen.find((x) => x.id === '900000003');
  assert.equal(ohne.name, null);
});

test('vCard 4.0 Zeile für Zeile: CRLF, FN maskiert, ADR, TEL, EMAIL, URL nur einmal trotz zweier Sprachen, UID', () => {
  gebaut();
  const roh = fs.readFileSync(path.join(ordner, 'vcard', '900000002.vcf'), 'utf8');
  assert.ok(roh.endsWith('\r\n'));
  assert.ok(!/[^\r]\n/.test(roh), 'jede Zeile endet mit CRLF');
  assert.deepEqual(roh.split('\r\n').slice(0, -1), [
    'BEGIN:VCARD',
    'VERSION:4.0',
    'KIND:org',
    'FN:Musteramt\\, Abteilung A & B',
    'ORG:Musteramt\\, Abteilung A & B',
    'ADR;TYPE=work:;;Musterstraße 1;Musterstadt;;00000;',
    'ADR;TYPE=work:00 00 01;;;Musterstadt;;00001;',
    'TEL;VALUE=text;TYPE=work,voice:+49 30 0000000',
    'EMAIL;TYPE=work:stelle@example.org',
    'URL:https://example.org/musteramt',
    'UID:urn:xzufi:BEISPIEL_OID:900000002',
    'END:VCARD',
  ]);
});

test('Rot-Beweis Maskierung: ein unmaskiertes Komma wäre falsch', () => {
  const v = sv.vcard({ id: '1', idSchema: 'S', name: 'A, B; C\\D\nE', anschriften: [], erreichbarkeit: [], internet: [] });
  const fn = v.split('\r\n').find((z) => z.startsWith('FN:'));
  assert.notEqual(fn, 'FN:A, B; C\\D\nE');
  assert.equal(fn, 'FN:A\\, B\\; C\\\\D\\nE');
});

test('Faltung: keine Zeile über 75 Oktette, entfaltet gleich dem Original', () => {
  const lang = 'Ä'.repeat(60) + 'x'.repeat(60);
  const v = sv.vcard({ id: '1', idSchema: 'S', name: lang, anschriften: [], erreichbarkeit: [], internet: [] });
  for (const z of v.split('\r\n')) assert.ok(Buffer.byteLength(z, 'utf8') <= 75, z);
  assert.ok(v.replace(/\r\n /g, '').includes('FN:' + lang));
});

test('Stelle ohne Namen bekommt keine vCard', () => {
  gebaut();
  assert.equal(fs.existsSync(path.join(ordner, 'vcard', '900000003.vcf')), false);
  assert.equal(sv.vcard({ id: 'x', name: null, anschriften: [], erreichbarkeit: [], internet: [] }), null);
  assert.deepEqual(fs.readdirSync(path.join(ordner, 'vcard')).sort(), ['900000001.vcf', '900000002.vcf']);
});

test('PDF beginnt mit %PDF-, SVG ist ein svg, SHA256SUMS trägt jede Datei mit stimmender Summe', () => {
  const r = gebaut();
  assert.equal(fs.readFileSync(path.join(ordner, 'stellenverzeichnis.pdf')).subarray(0, 5).toString('latin1'), '%PDF-');
  assert.match(fs.readFileSync(path.join(ordner, 'stellenverzeichnis-qr.svg'), 'utf8'), /^<svg[\s>][\s\S]*<\/svg>\n$/);
  const summen = new Map(fs.readFileSync(path.join(ordner, 'SHA256SUMS'), 'utf8').trim().split('\n').map((z) => {
    const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(z); assert.ok(m, z); return [m[2], m[1]];
  }));
  const erzeugt = r.dateien.filter((d) => d !== 'SHA256SUMS');
  assert.deepEqual([...summen.keys()].sort(), erzeugt.slice().sort());
  for (const d of erzeugt) assert.equal(summen.get(d), crypto.createHash('sha256').update(fs.readFileSync(path.join(ordner, d))).digest('hex'), d);
});

test('WinAnsi: Zeichen außerhalb werden ersetzt, nicht abgebrochen', () => {
  const winansi = require('../tools/lib/feldregister-sssom.js').WINANSI;
  assert.equal(sv.winAnsiErsetzen('a‑b c ✓ ü', winansi), 'a-b c ? ü');
});

test('Standards-Register: XZuFi-Organisationseinheiten stehen mit Herausgeber, Fassung und Quelle da, noch ohne veröffentlichte Zuordnungen', () => {
  const std = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'feldregister-standards.json'), 'utf8')).standards
    .find((s) => s.datensatz === 'xzufi-organisationseinheit');
  assert.ok(std, 'Eintrag vorhanden');
  assert.equal(std.fassung.de, 'XZuFi 2.2.0');
  // Herausgeber wie im XRepository-Eintrag urn:xoev-de:fim:standard:xzufi (herausgebernameKurz GK_FIM), nicht die FITKO (Quellenprüfung 06.12.2026).
  assert.match(std.herausgeber.de, /^GK FIM – Baustein Leistungen/);
  assert.match(std.herausgeber.en, /^GK FIM – building block services/);
  assert.doesNotMatch(std.herausgeber.de + std.herausgeber.en, /FITKO/);
  assert.match(std.quelle, /^https:\/\/www\.xrepository\.de\//);
  assert.notEqual(std.zuordnungenVeroeffentlicht, true, 'noch keine Zuordnungen');
});
