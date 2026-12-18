'use strict';
/* Die Format-Modul-Prüfung des Kerns steht wörtlich im Studio (Region FORMAT-MODUL-PRUEFER, tools/build-format-modul-pruefer.js).
   Bis 11.12.2026 führte das Studio eine Handkopie, die nur Einlese-Module kannte; jede Ausgabe-Eigenschaft des Kerns stand im
   Wächter tools/handkopien-gegen-original-pruefen.js als benannte Ausnahme. Diese Probe hält fest: (1) die Region ist derselbe
   Quelltext, (2) Studio und Kern urteilen über Einlese- UND Ausgabe-Module gleich, (3) eine zurückgebliebene Region fällt auf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const B = require('../tools/build-format-modul-pruefer.js');
const { ladeGenerator } = require('./load-generator.js');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');

test('[Format-Prüfer·Region] die Region trägt die Prüfung des Kerns wörtlich, ohne Handkopie daneben', () => {
  const kern = fs.readFileSync(B.KERN, 'utf8');
  const studio = fs.readFileSync(B.GENERATOR, 'utf8');
  const teile = B.teileAusKern(kern);
  assert.ok(teile.namen.includes('formatModulPruefen') && teile.namen.includes('_xmlKanalGrund'), 'Prüfung und Schreiber-Prüfungen gehen mit');
  for (const t of teile.texte) assert.ok(studio.includes(t.split('\n').map((z) => '  ' + z).join('\n')), 'nicht wörtlich im Studio: ' + t.slice(0, 60));
  assert.equal(studio.split(B.BEGIN).length - 1, 1, 'genau eine Region');
  assert.doesNotMatch(studio, /_formatPfadTeileMirror|_formatModulTraegtCodeMirror/, 'die alte Handkopie ist weg');
});

test('[Format-Prüfer·Gleich] Studio und Kern urteilen über Einlese- und Ausgabe-Module gleich', () => {
  const { V: G } = ladeGenerator();
  const { V: K } = ladeKern();
  const ein = { modulTyp: 'format', format: 'x', moduleVersion: 1, richtung: 'import', sektor: 'identity', label: 'X', sprache: 'de',
    leser: 'json@1', zuordnung: [{ feld: 'givenName', ziel: 'a' }] };
  const aus = { modulTyp: 'format', format: 'mein-export', moduleVersion: 1, richtung: 'export', sektor: 'identity', label: 'X',
    sprache: 'de', schreiber: 'xml@1', quelle: 'Person', zuordnung: [{ feld: 'givenName', ziel: 'Vorname' }] };
  const faelle = [
    ein, aus,
    Object.assign({}, aus, { schreiber: 'json@1', quelle: undefined }),
    Object.assign({}, aus, { schreiber: 'gibt-es-nicht@1' }),
    Object.assign({}, aus, { quelle: undefined }),
    Object.assign({}, aus, { zuordnung: [{ feld: 'givenName', ziel: '1kein-xml-name' }] }),
    Object.assign({}, aus, { namensraum: 'urn:beispiel' }),
    Object.assign({}, aus, { schemaUri: 'https://example.org/schema.xsd' }),
    Object.assign({}, ein, { leser: 'unbekannt@1' }),
    Object.assign({}, ein, { sektor: 'gibt-es-nicht' }),
    Object.assign({}, ein, { zuordnung: [{ feld: 'gibt-es-nicht', ziel: 'a' }] }),
    Object.assign({}, ein, { format: 'vcard' }),
  ];
  // U2-ADR-533: Ablage-Module, darunter eingebaute Kennungen (Labor-Paket mit Fassung, Bildung), die beide Seiten abweisen.
  const ablage = { art: 'original', bereich: 'identity', mime: 'application/json', endung: '.json', ig: 'urn:probe:nachweis:1' };
  for (const ig of ['urn:probe:nachweis:1', K.FHIR_LAB_DOC_IG + '#0.1.0', K.BILDUNG_DOK_TYPEN[0].ig, K.MED_DOK_TYPEN[K.MED_DOK_TYPEN.length - 1].ig]) {
    faelle.push(Object.assign({}, ein, { ablage: Object.assign({}, ablage, { ig }) }));
  }
  for (const f of faelle) {
    const g = G.formatModulPruefen(f), k = K.formatModulPruefen(f);
    assert.equal(g.gueltig, k.gueltig, 'gueltig: ' + JSON.stringify(f));
    assert.equal(g.grund, k.grund, 'grund: ' + JSON.stringify(f));
    // Das Studio läuft in einem eigenen Kontext: verglichen wird die Form, nicht die Herkunft der Felder.
    assert.equal(JSON.stringify(g.verworfene), JSON.stringify(k.verworfene), 'verworfene: ' + JSON.stringify(f));
  }
  assert.equal(G.formatModulPruefen(aus).gueltig, true, 'ein Ausgabe-Modul mit Schreiber besteht auch im Studio');
  assert.equal(G.formatModulPruefen(faelle[faelle.length - 3]).grund, 'ablage-ig', 'das Studio weist eine eingebaute Labor-Kennung ab');
  assert.equal(G.formatModulPruefen(faelle[faelle.length - 4]).gueltig, true, 'eine eigene Kennung besteht auch im Studio');
});

test('[Format-Prüfer·Rot-Beweis] eine Region, die hinter dem Kern zurückbleibt, meldet der Erzeuger als Drift', () => {
  const studio = fs.readFileSync(B.GENERATOR, 'utf8');
  const anker = "  const _FORMAT_WERTE_HOECHSTENS = ";
  assert.equal(studio.split(anker).length - 1, 1, 'Anker genau einmal');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'format-pruefer-'));
  const kopie = path.join(ordner, 'studio.html');
  fs.writeFileSync(kopie, studio.replace(anker, anker + '1 + '));
  let rot = false;
  try { execFileSync(process.execPath, [path.join(REPO, 'tools', 'build-format-modul-pruefer.js'), '--generator', kopie], { stdio: 'pipe' }); }
  catch (e) { rot = e.status === 1 && /DRIFT/.test(String(e.stderr)); }
  finally { fs.rmSync(ordner, { recursive: true, force: true }); }
  assert.ok(rot, 'die veränderte Region muss als Drift auffallen');
  execFileSync(process.execPath, [path.join(REPO, 'tools', 'build-format-modul-pruefer.js'), '--generator', B.GENERATOR], { stdio: 'pipe' });
});

test('[Format-Prüfer·Zerleger·Rot-Beweis] der Zerleger überspringt Zeichenketten, Vorlagen und reguläre Ausdrücke', () => {
  const code = "const A = 1;\nfunction f() { return '}' + `${A}}` + /}/.source + B; }\nconst B = { schluessel: C, d: 2 };\nconst C = 3;\n";
  const defs = B.zerlegen(code);
  assert.deepEqual(defs.map((d) => d.name), ['A', 'f', 'B', 'C']);
  assert.ok(defs[1].kennungen.has('A') && defs[1].kennungen.has('B'), 'f nennt A und B');
  assert.ok(defs[2].kennungen.has('C') && !defs[2].kennungen.has('schluessel'), 'ein Objektschlüssel ist keine Kennung');
});
