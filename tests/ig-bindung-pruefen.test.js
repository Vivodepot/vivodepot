'use strict';
/* ══════════════════════════════════════════════════════════════════════════
   Bindungen im FHIR-Prüfer (Schritt 3a, Neubau 07.12.2026; RbB FHIR-Prüfer im Kern, Neuschnitt „Standards als Modul“)
   Der Kern (Prüfer-Art fhir-struktur@1, `_igStrukturPruefen`) prüft einen Code gegen die Bindung seines Elements (Regelfeld `b`
   im Prüfmodul), wenn das Modul die Wertemenge mitführt (`wertemengen`, Schlüssel „<vs>|<paket#fassung>“):
   required → Fehler, extensible → Hinweis, Wertemenge fehlt → „nicht geprüft“ (ohneRegel). Die Meldung folgt der Schnittstelle B
   (pfad, regel 'bindung', schwere, kennung, paket). Geprüft gegen ein erfundenes Mini-Modul mit erfundenem Ressourcentyp
   „Sammlung“: der Kern kennt keinen Ressourcen- oder Codesystemnamen, alles kommt aus dem Modul.
   Das Werkzeug (tools/ig-regelauszug-bauen.js) schreibt `b` und die Wertemengen ins Modul, nie in den Kern; aufgenommen wird nur,
   was sich ohne Netz aufzählen lässt und aus HL7-Codesystemen (CC0) kommt. Geprüft gegen eine Kopie der Mini-Pakete
   (tests/fixtures/ig-regelauszug/pakete) mit eingesetzten Bindungen.
   Rot-Beweise: ein Kern ohne den Aufruf der Bindungsprüfung übersieht den required-Verstoß; ein HL7-System statt eines fremden
   bringt dieselbe Wertemenge ins Modul.
   ══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const W = require('../tools/ig-regelauszug-bauen.js');

const REPO = path.join(__dirname, '..');
// Der Kern samt der Prüfung, die der Bau aus checks/fhir-structure-check.js einsetzt.
const KERN = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(REPO, 'vivodepot.html'));

function kern(t, text) {
  if (!text) { delete require.cache[require.resolve('./load-kern.js')]; return require('./load-kern.js').ladeKern().V; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-bindung-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, text);
  delete require.cache[require.resolve('./load-kern.js')];
  return require('./load-kern.js').ladeKern({ htmlPfad: pfad }).V;
}

/* ── Erfundenes Mini-Modul ─────────────────────────────────────────────────────────────────────────────────────── */
const X = 'http://example.org/erfunden/';
const PAKET = 'probe.bindung#1.0.0';
const MODUL = Object.freeze({
  modulTyp: 'pruefmodul', kennung: 'bindung-probe', art: 'fhir-struktur@1', fhirBasis: X + 'basis/', fassung: 1,
  pakete: [], basis: {},
  dokumente: [{ paket: PAKET, ig: 'probe.bindung', version: '1.0.0', ballot: false, bundle: X + 'profil/sammlung', wurzeltyp: 'Sammlung', kette: [PAKET, 'probe.terminologie#2.0.0'] }],
  profile: {
    [X + 'profil/sammlung|' + PAKET]: { typ: 'Sammlung', r: [
      { i: 'Sammlung.zustand', b: { staerke: 'required', vs: X + 'vs/zustand' } },
      { i: 'Sammlung.art', b: { staerke: 'extensible', vs: X + 'vs/art' } },
      { i: 'Sammlung.farbe', b: { staerke: 'required', vs: X + 'vs/farbe-nicht-im-modul' } },
      { i: 'Sammlung.form', b: { staerke: 'required', vs: X + 'vs/form' } },
    ] },
  },
  wertemengen: {
    [X + 'vs/zustand|' + PAKET]: { [X + 'cs/zustand']: ['fertig', 'vorlaeufig'] },
    [X + 'vs/art|' + PAKET]: { [X + 'cs/art']: ['a', 'b'] },
  },
});
// Die Wertemenge „form“ liegt in einem zweiten Modul, im Paket probe.terminologie, das in der Kette des Dokuments steht.
const TERMINOLOGIE = Object.freeze({ modulTyp: 'pruefmodul', kennung: 'bindung-probe-terminologie', art: 'fhir-struktur@1', dokumente: [], profile: {},
  wertemengen: { [X + 'vs/form|probe.terminologie#2.0.0']: { [X + 'cs/form']: ['rund', 'eckig'] } } });

function sammlung(aendern) {
  const s = { resourceType: 'Sammlung', meta: { profile: [X + 'profil/sammlung'] }, zustand: 'fertig',
    art: { coding: [{ system: X + 'cs/art', code: 'a' }] }, farbe: { coding: [{ system: X + 'cs/farbe', code: 'rot' }] },
    form: { system: X + 'cs/form', code: 'rund' } };
  if (aendern) aendern(s);
  return JSON.stringify(s);
}
const meldungen = (b) => ({ fehler: b.fehler, hinweise: b.hinweise });

test('[Bindung] gültige Codes: keine Meldung; die Wertemenge aus dem zweiten Modul wird über die Kette gefunden', () => {
  const V = kern();
  const b = V._igStrukturPruefen(sammlung(), MODUL, [MODUL, TERMINOLOGIE]);
  assert.equal(b.aussage, true);
  assert.deepEqual(meldungen(b), { fehler: [], hinweise: [] });
  assert.deepEqual(b.ohneRegel, ['Sammlung.farbe → ' + X + 'vs/farbe-nicht-im-modul']);
});

test('[Bindung·required] ein Code außerhalb einer required-Wertemenge ist ein Fehler nach Schnittstelle B', () => {
  const V = kern();
  const erwartet = [{ pfad: 'Sammlung.zustand', regel: 'bindung', schwere: 'error', kennung: 'fhir-pruefer:bindung', paket: PAKET }];
  assert.deepEqual(V._igStrukturPruefen(sammlung((s) => { s.zustand = 'kaputt'; }), MODUL, [MODUL, TERMINOLOGIE]).fehler, erwartet, 'Code als Zeichenkette');
  // Coding mit dem richtigen Code, aber einem anderen System: nicht in der Wertemenge.
  const coding = V._igStrukturPruefen(sammlung((s) => { s.form = { system: X + 'cs/anders', code: 'rund' }; }), MODUL, [MODUL, TERMINOLOGIE]);
  assert.deepEqual(coding.fehler.map((f) => f.pfad + ' ' + f.regel + ' ' + f.schwere), ['Sammlung.form bindung error'], 'Coding: System und Code zählen');
});

test('[Bindung·extensible] ein Code außerhalb einer extensible-Wertemenge ist ein Hinweis, kein Fehler', () => {
  const V = kern();
  const b = V._igStrukturPruefen(sammlung((s) => { s.art = { coding: [{ system: X + 'cs/eigen', code: 'z' }], text: 'eigene Art' }; }), MODUL, [MODUL, TERMINOLOGIE]);
  assert.deepEqual(b.fehler, []);
  assert.deepEqual(b.hinweise, [{ pfad: 'Sammlung.art', regel: 'bindung', schwere: 'warning', kennung: 'fhir-pruefer:bindung', paket: PAKET }]);
  // Ein Konzept mit einem passenden und einem fremden Coding erfüllt die Bindung.
  const zwei = V._igStrukturPruefen(sammlung((s) => { s.art.coding.push({ system: X + 'cs/eigen', code: 'z' }); }), MODUL, [MODUL, TERMINOLOGIE]);
  assert.deepEqual(meldungen(zwei), { fehler: [], hinweise: [] });
});

test('[Bindung·ohne Wertemenge] fehlt die Wertemenge im Modul, steht die Bindung unter „nicht geprüft“, nie als Fehler', () => {
  const V = kern();
  const b = V._igStrukturPruefen(sammlung((s) => { s.farbe = { coding: [{ system: X + 'cs/farbe', code: 'gibt-es-nicht' }] }; }), MODUL, [MODUL]);
  assert.deepEqual(b.fehler, []);
  assert.deepEqual(b.ohneRegel, ['Sammlung.farbe → ' + X + 'vs/farbe-nicht-im-modul', 'Sammlung.form → ' + X + 'vs/form'], 'ohne das zweite Modul auch „form“ nicht geprüft');
});

test('[Bindung·ohne Code] ein Element nur mit Text oder data-absent-reason wird nicht bewertet', () => {
  const V = kern();
  const b = V._igStrukturPruefen(sammlung((s) => {
    s.art = { text: 'frei beschrieben' };
    s.form = { extension: [{ url: X + 'ext/abwesend', valueCode: 'unknown' }] };
  }), MODUL, [MODUL, TERMINOLOGIE]);
  assert.deepEqual(meldungen(b), { fehler: [], hinweise: [] });
});

test('[Bindung·Rot-Beweis] ein Kern ohne den Aufruf der Bindungsprüfung übersieht den required-Verstoß', (t) => {
  const AUFRUF = "        if (r.b && typeof r.b.vs === 'string') examineBinding(w, r, path, soft);\n";
  assert.equal(KERN.split(AUFRUF).length, 2, 'Vorbedingung: der Aufruf steht genau einmal im Kern');
  const V = kern(t, KERN.replace(AUFRUF, ''));
  const b = V._igStrukturPruefen(sammlung((s) => { s.zustand = 'kaputt'; }), MODUL, [MODUL, TERMINOLOGIE]);
  assert.deepEqual(b.fehler, [], 'ohne den Aufruf bleibt der Verstoß unbemerkt');
});

/* ── Werkzeug: `b` und `wertemengen` kommen ins Modul ──────────────────────────────────────────────────────────── */
const E = 'http://example.org/fhir/';
const HL7_STATUS = 'http://hl7.org/fhir/composition-status';

// Kopie der Mini-Pakete: drei Bindungen am Composition-Profil, zwei ValueSets in test.ig.a, ein CodeSystem in r4.core.
function mitBindungen(fremdesSystem) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-bindung-auszug-'));
  fs.cpSync(W.FIXTURE_ORDNER, dir, { recursive: true });
  const a = path.join(dir, 'test.ig.a#1.0.0', 'package');
  const sdPfad = path.join(a, 'StructureDefinition-composition-test-a.json');
  const sd = JSON.parse(fs.readFileSync(sdPfad, 'utf8'));
  sd.differential.element.push(
    { id: 'Composition.status', binding: { strength: 'required', valueSet: E + 'ValueSet/status-a|1.0.0' } },
    { id: 'Composition.category', binding: { strength: 'extensible', valueSet: E + 'ValueSet/kategorie-fremd' } },
    { id: 'Composition.confidentiality', binding: { strength: 'extensible', valueSet: E + 'ValueSet/fehlt' } },
    { id: 'Composition.language', binding: { strength: 'preferred', valueSet: E + 'ValueSet/sprache' } });
  fs.writeFileSync(sdPfad, JSON.stringify(sd));
  fs.writeFileSync(path.join(a, 'ValueSet-status-a.json'), JSON.stringify({ resourceType: 'ValueSet', url: E + 'ValueSet/status-a',
    compose: { include: [{ system: HL7_STATUS }], exclude: [{ system: HL7_STATUS, filter: [{ property: 'concept', op: 'is-a', value: 'entered-in-error' }] }] } }));
  fs.writeFileSync(path.join(a, 'ValueSet-kategorie-fremd.json'), JSON.stringify({ resourceType: 'ValueSet', url: E + 'ValueSet/kategorie-fremd',
    compose: { include: [{ system: fremdesSystem, concept: [{ code: '100' }, { code: '200' }] }] } }));
  fs.writeFileSync(path.join(dir, 'hl7.fhir.r4.core#4.0.1', 'package', 'CodeSystem-composition-status.json'), JSON.stringify({
    resourceType: 'CodeSystem', url: HL7_STATUS, content: 'complete',
    concept: [{ code: 'preliminary' }, { code: 'final', concept: [{ code: 'amended' }] }, { code: 'entered-in-error' }] }));
  return dir;
}

test('[Bindung·Werkzeug] required/extensible stehen als `b` an der Regel, die aufzählbare HL7-Wertemenge im Modul, der Rest im Protokoll', () => {
  const dir = mitBindungen('http://snomed.info/sct');
  try {
    const e = W.bindungenErheben({ ordner: dir, dokumente: W.FIXTURE_DOKUMENTE });
    const comp = e.modul.profile[E + 'StructureDefinition/composition-test-a|test.ig.a#1.0.0'];
    assert.deepEqual(comp.r.find((r) => r.i === 'Composition.status'), { i: 'Composition.status', b: { staerke: 'required', vs: E + 'ValueSet/status-a' } }, 'ValueSet-URL ohne Fassung');
    assert.deepEqual(comp.r.find((r) => r.i === 'Composition.category').b, { staerke: 'extensible', vs: E + 'ValueSet/kategorie-fremd' });
    assert.equal(comp.r.find((r) => r.i === 'Composition.language'), undefined, 'preferred trägt keine Regel');
    assert.deepEqual(e.modul.wertemengen, { [E + 'ValueSet/status-a|test.ig.a#1.0.0']: { [HL7_STATUS]: ['amended', 'final', 'preliminary'] } },
      'is-a schließt entered-in-error aus; nur die HL7-Wertemenge steht im Modul');
    assert.deepEqual(e.nichtAufgenommen.map((x) => x.vs + ' ' + x.grund).sort(), [E + 'ValueSet/fehlt fehlt', E + 'ValueSet/kategorie-fremd lizenz']);
    assert.deepEqual(e.zahlen, { required: 1, extensible: 2, wertemengen: 1, nichtAufgenommen: 2 });
    // Die verwendeten Terminologie-Dateien zählen in die Prüfsummen ihres Pakets.
    const ohne = W.bauen();
    const dateien = (m, k) => m.pakete.find((p) => p.paket === k).dateien;
    assert.equal(dateien(e.modul, 'test.ig.a#1.0.0'), dateien(ohne, 'test.ig.a#1.0.0') + 1, 'ValueSet-status-a.json');
    assert.equal(dateien(e.modul, 'hl7.fhir.r4.core#4.0.1'), dateien(ohne, 'hl7.fhir.r4.core#4.0.1') + 1, 'CodeSystem-composition-status.json');
    assert.ok(!('wertemengen' in ohne), 'ohne Bindung kein Feld wertemengen (das bisherige Modul bleibt gleich)');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Bindung·Werkzeug·Rot-Beweis] mit einem HL7-System statt des fremden käme dieselbe Wertemenge ins Modul', () => {
  const dir = mitBindungen('http://terminology.hl7.org/CodeSystem/erfunden');
  try {
    const e = W.bindungenErheben({ ordner: dir, dokumente: W.FIXTURE_DOKUMENTE });
    assert.deepEqual(e.modul.wertemengen[E + 'ValueSet/kategorie-fremd|test.ig.a#1.0.0'], { 'http://terminology.hl7.org/CodeSystem/erfunden': ['100', '200'] });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Bindung·Modul] das Prüfmodul trägt Bindungen und Wertemengen; jede Wertemenge hat nur HL7-Systeme, jede Bindung eine Stärke', () => {
  const M = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'ig-regelauszug.json'), 'utf8'));
  const regeln = Object.values(M.profile).flatMap((p) => p.r.filter((r) => r.b));
  assert.ok(regeln.length > 0, 'das Modul führt Bindungen');
  for (const r of regeln) assert.ok(['required', 'extensible'].includes(r.b.staerke) && !r.b.vs.includes('|'), r.i);
  assert.ok(Object.keys(M.wertemengen || {}).length > 0, 'das Modul führt Wertemengen');
  for (const [k, w] of Object.entries(M.wertemengen)) {
    assert.match(k, /\|[^|#]+#[^|#]+$/, 'Schlüssel „<vs>|<paket#fassung>“: ' + k);
    for (const sys of Object.keys(w)) assert.match(sys, /^http:\/\/(?:hl7\.org\/fhir\/|terminology\.hl7\.org\/)/, k + ': ' + sys);
  }
  assert.ok(!/wertemengen/.test(KERN.slice(KERN.indexOf('/* AB_WERK_PRUEFMODUL_QUELLEN:BEGIN */'), KERN.indexOf('/* AB_WERK_PRUEFMODUL_QUELLEN:END */'))), 'das Gerüst trägt keine Wertemenge');
});

test('[Bindung·Werkzeug·nur HL7] die Entfaltung einer Hierarchie nimmt nur HL7-Systeme; SNOMED CT geht nie hindurch', () => {
  // Rot-Beweis: ohne die Sperre am Anfang von _codesystem käme SNOMED CT bis zur Suche in der Paketkette („fehlt“), und ein
  // Paket mit einem vollständigen SNOMED-CodeSystem würde entfaltet. Mit der Sperre steht es vorher als „lizenz“ da.
  const leer = [];
  assert.deepEqual(W._codesystem(leer, 'http://snomed.info/sct', undefined), { grund: 'lizenz', system: 'http://snomed.info/sct' });
  assert.deepEqual(W._codesystem(leer, 'http://loinc.org', undefined), { grund: 'lizenz', system: 'http://loinc.org' });
  assert.deepEqual(W._codesystem(leer, 'http://terminology.hl7.org/CodeSystem/v3-ActCode', undefined),
    { grund: 'fehlt', system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode' }, 'ein HL7-System geht weiter zur Suche');
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'tools', 'ig-regelauszug-bauen.js'), 'utf8');
  const kopf = quelle.slice(quelle.indexOf('function _codesystem('), quelle.indexOf('let cs = null;', quelle.indexOf('function _codesystem(')));
  assert.match(kopf, /if \(!HL7_SYSTEM\.test\(system \|\| ''\)\) return \{ grund: 'lizenz', system \};/, 'die Sperre steht vor jeder Entfaltung');
});
