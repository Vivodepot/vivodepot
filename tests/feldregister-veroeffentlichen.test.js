'use strict';
/* Feldregister E1: eine Fassung ins öffentliche Verzeichnis, mit Änderungsliste aus dem Vergleich (tools/feldregister-veroeffentlichen.js).
   Fixtures erfunden: tests/fixtures/feldregister-veroeffentlichen/{vorher,nachher}.
   Rot-Beweis: die drei Proben [E1·Rot] verlangen, dass das Werkzeug bei falscher Prüfsumme, fehlender Kennung und
   nicht jüngerer Fassung wirft und nichts schreibt. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const T = require('../tools/feldregister-veroeffentlichen.js');

const FIX = path.join(__dirname, 'fixtures', 'feldregister-veroeffentlichen');
const angelegt = [];
after(() => { for (const d of angelegt) fs.rmSync(d, { recursive: true, force: true }); });
function zielAusVorher() {
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'fr-veroeff-'));
  angelegt.push(ziel);
  fs.cpSync(path.join(FIX, 'vorher'), ziel, { recursive: true });
  return ziel;
}
function quelleKopie() {
  const q = fs.mkdtempSync(path.join(os.tmpdir(), 'fr-quelle-'));
  angelegt.push(q);
  fs.cpSync(path.join(FIX, 'nachher'), q, { recursive: true });
  return q;
}

test('[E1] Änderungsliste nennt neue, geänderte und zurückgezogene Felder und Zuordnungen', () => {
  const ziel = zielAusVorher();
  const r = T.veroeffentlichen({ quelle: path.join(FIX, 'nachher'), ziel });
  assert.deepEqual(r.felder.neu, ['person.neu']);
  assert.deepEqual(r.felder.geaendert, [{ kennung: 'person.name', angaben: ['label'] }]);
  assert.deepEqual(r.felder.zurueckgezogen, [{ kennung: 'person.alt', status: 'obsoleted', nachfolger: 'person.neu' }]);
  assert.deepEqual(r.zuordnungen.neu, ['vd:person.neu skos:exactMatch ex:newThing']);
  assert.deepEqual(r.zuordnungen.geaendert, [{ schluessel: 'vd:person.ort skos:exactMatch ex:place', spalten: ['comment'] }]);
  assert.deepEqual(r.zuordnungen.entfallen, ['vd:person.alt skos:exactMatch ex:oldThing']);
  const cl = fs.readFileSync(path.join(ziel, 'CHANGELOG.md'), 'utf8');
  assert.match(cl, /^## 2026-12-11 \(core v1084\)$/m);
  assert.match(cl, /`person\.alt`: obsoleted, replaced by `person\.neu`/);
  for (const d of ['feldregister.json', 'feldregister.sssom.tsv', 'feldregister.sssom.tsv.sha256', 'README.md', 'LICENSE']) assert.ok(fs.existsSync(path.join(ziel, d)), d);
});

test('[E1] README und LICENSE tragen die Lizenz der Register-Daten (CC0-1.0, feldregister-adressen.js)', () => {
  const ziel = zielAusVorher();
  T.veroeffentlichen({ quelle: path.join(FIX, 'nachher'), ziel });
  const { LIZENZ } = require('../tools/lib/feldregister-adressen.js');
  assert.match(fs.readFileSync(path.join(ziel, 'LICENSE'), 'utf8'), new RegExp('SPDX-License-Identifier: ' + LIZENZ.spdx));
  const rm = fs.readFileSync(path.join(ziel, 'README.md'), 'utf8');
  assert.ok(rm.includes(LIZENZ.url));
  assert.match(rm, /neutral steward later/);
});

test('[E1] die nächste Fassung kommt oben in CHANGELOG.md, die vorige bleibt stehen', () => {
  const ziel = zielAusVorher();
  T.veroeffentlichen({ quelle: path.join(FIX, 'nachher'), ziel });
  const q = quelleKopie();
  const j = JSON.parse(fs.readFileSync(path.join(q, 'feldregister.json'), 'utf8'));
  j.fassung = { datum: '2026-12-18', kern: 'v1085' };
  const text = JSON.stringify(j, null, 2) + '\n';
  fs.writeFileSync(path.join(q, 'feldregister.json'), text);
  fs.writeFileSync(path.join(q, 'feldregister.json.sha256'), require('node:crypto').createHash('sha256').update(text).digest('hex') + '  feldregister.json\n');
  T.veroeffentlichen({ quelle: q, ziel });
  const cl = fs.readFileSync(path.join(ziel, 'CHANGELOG.md'), 'utf8');
  assert.ok(cl.indexOf('## 2026-12-18') < cl.indexOf('## 2026-12-11'));
  assert.equal(cl.match(/^# Changelog$/gm).length, 1);
});

test('[E1·Rot] Prüfsumme passt nicht → wirft, nichts geschrieben', () => {
  const ziel = zielAusVorher();
  const q = quelleKopie();
  fs.appendFileSync(path.join(q, 'feldregister.sssom.tsv'), '\n');
  assert.throws(() => T.veroeffentlichen({ quelle: q, ziel }), /passt nicht/);
  assert.ok(!fs.existsSync(path.join(ziel, 'CHANGELOG.md')));
});

test('[E1·Rot] eine Kennung fehlt gegenüber der vorigen Fassung → wirft (das Register löscht nie)', () => {
  const ziel = zielAusVorher();
  const q = quelleKopie();
  const j = JSON.parse(fs.readFileSync(path.join(q, 'feldregister.json'), 'utf8'));
  j.felder = j.felder.filter((f) => f.kennung !== 'person.ort');
  const text = JSON.stringify(j, null, 2) + '\n';
  fs.writeFileSync(path.join(q, 'feldregister.json'), text);
  fs.writeFileSync(path.join(q, 'feldregister.json.sha256'), require('node:crypto').createHash('sha256').update(text).digest('hex') + '  feldregister.json\n');
  assert.throws(() => T.veroeffentlichen({ quelle: q, ziel }), /löscht nie.*person\.ort/);
});

test('[E1·Rot] dieselbe oder eine ältere Fassung erneut → wirft', () => {
  const ziel = zielAusVorher();
  T.veroeffentlichen({ quelle: path.join(FIX, 'nachher'), ziel });
  assert.throws(() => T.veroeffentlichen({ quelle: path.join(FIX, 'nachher'), ziel }), /nicht jünger/);
});

test('[E1] --pruefen schreibt nichts', () => {
  const ziel = zielAusVorher();
  const r = T.veroeffentlichen({ quelle: path.join(FIX, 'nachher'), ziel, nurPruefen: true });
  assert.deepEqual(r.geschrieben, []);
  assert.ok(!fs.existsSync(path.join(ziel, 'CHANGELOG.md')));
});
