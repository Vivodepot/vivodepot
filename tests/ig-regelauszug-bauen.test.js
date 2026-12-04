'use strict';
/* ══════════════════════════════════════════════════════════════════════════
   ig-regelauszug-bauen  ·  Nachtrag U2-ADR-045 (02.11.2026)
   Das Werkzeug zieht aus FHIR-Paketen die Regeln, die der Kern offline prüft. Geprüft wird gegen selbst erzeugte
   Mini-Pakete (tests/fixtures/ig-regelauszug/pakete): ein IG mit Bundle-, Composition- und Patient-Profil, ein Paket mit
   Fremdlizenz (CC-BY-SA-4.0) und ein verkleinertes r4.core. Erreicht der Bau das Fremdprofil, bricht er ab. Rot-Beweis:
   dasselbe Fremdpaket mit CC0 wird übernommen — die Lizenz entscheidet, nicht der Zufall der Auflösung.
   Seit 02.12.2026 ist das Ergebnis ein Prüfmodul der Art fhir-struktur@1 (Modulkopf, Basis-Adresse, Wurzeltyp je Dokument);
   der Kern trägt keinen Auszug mehr.
   ══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const W = require('../tools/ig-regelauszug-bauen.js');

const E = 'http://example.org/fhir/StructureDefinition/';
const WERKZEUG = path.join(__dirname, '..', 'tools', 'ig-regelauszug-bauen.js');

test('[Auszug] Profile stehen als URL|Paket, erreicht vom Bundle-Profil aus', () => {
  const a = W.bauen();
  assert.deepEqual(Object.keys(a.profile).sort(), [E + 'bundle-test-a|test.ig.a#1.0.0', E + 'composition-test-a|test.ig.a#1.0.0', E + 'patient-a|test.ig.a#1.0.0']);
  assert.deepEqual(a.dokumente, [{ paket: 'test.ig.a#1.0.0', ig: 'test.ig.a', version: '1.0.0', ballot: false, bundle: E + 'bundle-test-a', wurzeltyp: 'Bundle',
    kette: ['test.ig.a#1.0.0', 'hl7.fhir.r4.core#4.0.1', 'test.ig.fremd#1.0.0'] }]);
  for (const [k, v] of Object.entries(W.MODUL_KOPF)) assert.equal(a[k], v, 'Modulkopf ' + k);
  assert.equal(a.art, 'fhir-struktur@1');
  assert.equal(a.fhirBasis, 'http://hl7.org/fhir/StructureDefinition/');
  const comp = a.profile[E + 'composition-test-a|test.ig.a#1.0.0'];
  assert.equal(comp.typ, 'Composition');
  assert.deepEqual(comp.r.find((r) => r.i === 'Composition.section'), { i: 'Composition.section', min: 1, sl: [['value', 'code']] });
  assert.deepEqual(comp.r.find((r) => r.i === 'Composition.section:probleme.code'),
    { i: 'Composition.section:probleme.code', pat: { coding: [{ system: 'http://loinc.org', code: '11450-4' }] } });
  assert.deepEqual(comp.r.find((r) => r.i === 'Composition.section.section'), { i: 'Composition.section.section', max: 0 });
});

// Kopie der Fixtures, in der test.ig.a statt seines eigenen Patientenprofils das Profil aus dem Fremdpaket verlangt.
function mitFremdprofil(lizenz) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-auszug-'));
  fs.cpSync(W.FIXTURE_ORDNER, dir, { recursive: true });
  const a = path.join(dir, 'test.ig.a#1.0.0', 'package');
  for (const f of ['StructureDefinition-bundle-test-a.json', 'StructureDefinition-composition-test-a.json']) {
    fs.writeFileSync(path.join(a, f), fs.readFileSync(path.join(a, f), 'utf8').split(E + 'patient-a').join(E + 'patient-fremd'));
  }
  if (lizenz) {
    const meta = path.join(dir, 'test.ig.fremd#1.0.0', 'package', 'package.json');
    fs.writeFileSync(meta, JSON.stringify({ ...JSON.parse(fs.readFileSync(meta, 'utf8')), license: lizenz }));
  }
  return dir;
}

test('[Auszug·Lizenz] erreicht der Bau ein Profil aus einem Paket ohne CC0, bricht er ab und nennt Profil, Paket und Lizenz', () => {
  const dir = mitFremdprofil();
  try {
    assert.throws(() => W.bauen({ ordner: dir, dokumente: W.FIXTURE_DOKUMENTE }),
      (e) => e.message.includes(E + 'patient-fremd') && e.message.includes('test.ig.fremd#1.0.0') && e.message.includes('CC-BY-SA-4.0'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const a = W.bauen();
  for (const p of a.pakete) { assert.equal(p.lizenz, 'CC0-1.0'); assert.match(p.sha256, /^[0-9a-f]{64}$/); }
  assert.ok(!a.pakete.some((p) => p.paket.startsWith('test.ig.fremd')), 'eine Abhängigkeit, aus der nichts erreicht wird, zählt nicht');
});

test('[Auszug·Rot-Beweis] mit CC0 im Fremdpaket würde dasselbe Profil übernommen', () => {
  const dir = mitFremdprofil('CC0-1.0');
  try {
    const a = W.bauen({ ordner: dir, dokumente: W.FIXTURE_DOKUMENTE });
    assert.ok(a.profile[E + 'patient-fremd|test.ig.fremd#1.0.0'], 'ohne die Lizenzsperre stünde das Profil im Auszug');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Auszug·Erweiterung] eine Erweiterung bleibt als URL in der Regel, ihr Inhalt wird nicht übernommen', () => {
  const a = W.bauen();
  const comp = a.profile[E + 'composition-test-a|test.ig.a#1.0.0'];
  assert.deepEqual(comp.r.find((r) => r.i === 'Composition.extension:hinweis'), { i: 'Composition.extension:hinweis', max: 1, pr: [E + 'ext-hinweis'], t: ['Extension'] });
  assert.ok(!Object.keys(a.profile).some((k) => k.startsWith(E + 'ext-hinweis')));
});

test('[Auszug·Basis] aus r4.core je erreichtem Ressourcentyp nur die Pflichtpfade', () => {
  const a = W.bauen();
  assert.deepEqual(a.basis.Composition, ['Composition.status', 'Composition.type', 'Composition.date', 'Composition.author', 'Composition.title']);
  assert.deepEqual(a.basis.Bundle, ['Bundle.type']);
  assert.deepEqual(a.basis.Patient, []);
});

test('[Auszug·Check] --check meldet Gleichheit und Abweichung', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-auszug-check-'));
  try {
    const aus = path.join(dir, 'auszug.json');
    fs.writeFileSync(aus, JSON.stringify(W.bauen()) + '\n');
    execFileSync(process.execPath, [WERKZEUG, '--check', '--aus', aus], { stdio: 'pipe' });
    fs.writeFileSync(aus, '{}\n');
    assert.throws(() => execFileSync(process.execPath, [WERKZEUG, '--check', '--aus', aus], { stdio: 'pipe' }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
