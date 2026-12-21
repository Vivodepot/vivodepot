'use strict';
/* Kern-Ratsche (19.12.2026): je Klasse (Gestaltung, Sprache, Rechtsraum, Inhalte, Formate, Modul-Listen) darf die Zahl der
   Fundstellen im Kern nur sinken, Ziel 0. Ein neuer Treffer im Kern ist rot. Sinkt eine Zahl, wird die Grundlinie im selben
   Commit gesenkt (node tools/kern-inventur.js --grundlinie-schreiben). Werkzeug: tools/kern-inventur.js.
   Die Fixtures unten sind erfunden und zeigen nur die Mechanik. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const KI = require('../tools/kern-inventur.js');

const REPO = path.join(__dirname, '..');
const grundlinie = JSON.parse(fs.readFileSync(path.join(REPO, KI.GRUNDLINIE_REL), 'utf8'));

test('Kern gegen Grundlinie: kein neuer Treffer, keine ungesenkte Zahl', () => {
  const { ist } = KI.messen(REPO);
  const fehler = KI.pruefen(ist, grundlinie);
  assert.deepEqual(fehler, [], 'Kern-Ratsche rot:\n  - ' + fehler.join('\n  - '));
});

test('Grundlinie: alle Klassen und Kerndateien, Summen stimmen, Ziel 0', () => {
  assert.equal(grundlinie.ziel, 0);
  for (const k of KI.KLASSEN) {
    assert.ok(grundlinie.deckel[k], 'Klasse fehlt: ' + k);
    for (const d of KI.DATEIEN) assert.ok(grundlinie.deckel[k][d], k + ' ohne Datei ' + d);
    const s = Object.keys(grundlinie.deckel[k]).reduce((a, d) => a + Object.values(grundlinie.deckel[k][d]).reduce((x, y) => x + y, 0), 0);
    assert.equal(grundlinie.summe[k], s, 'summe.' + k + ' passt nicht zu den Deckeln');
  }
});

/* ── Mechanik an erfundenen Fixtures ─────────────────────────────────────── */
const FIXTURE = [
  '<!DOCTYPE html>',
  '<html><head>',
  '<style>',
  '.karte { border-radius: var(--rund); }',
  '/* .alt { border-radius: 3px; } */',
  '</style>',
  '</head><body>',
  '<script>',
  'const FARBEN = Object.freeze({ a: "x" });',
  '/* GEBACKEN-KERN:BEGIN */',
  'const GEBACKEN = ["sha256:aa", "sha256:bb"];',
  '/* GEBACKEN-KERN:END */',
  '/* ERZEUGT:BEGIN */',
  'const ERZEUGT = { titel: "Das ist ein fester Satz" };',
  '/* ERZEUGT:END */',
  'function zeigen() { return 1; }',
  '</script>',
  '</body></html>',
].join('\n');

function alsRepo(text) {
  const { zaehlung } = KI.messenText(text);
  const ist = Object.fromEntries(KI.KLASSEN.map((k) => [k, Object.fromEntries(KI.DATEIEN.map((d) => [d, d === 'haupt' ? zaehlung[k] : {}]))]));
  return ist;
}
const BASIS = KI.grundlinieErstanlage(alsRepo(FIXTURE));
const mit = (alt, neu) => { assert.ok(FIXTURE.includes(alt)); return FIXTURE.replace(alt, neu); };

test('Fixture: Basis ist grün, Region und Kommentar zählen nicht in den Klassen 1–5', () => {
  assert.deepEqual(KI.pruefen(alsRepo(FIXTURE), BASIS), []);
  assert.equal(BASIS.summe.gestaltung, 0);
  assert.equal(BASIS.summe.sprache, 0);
  assert.equal(BASIS.summe['modul-listen'], 1, 'Klasse 6 zählt den Eintrag in der …-KERN-Region');
});

test('Rot-Beweis: border-radius: 7px im Stilblock ist ein neuer Treffer (gestaltung)', () => {
  const f = KI.pruefen(alsRepo(mit('.karte { border-radius: var(--rund); }', '.karte { border-radius: 7px; }')), BASIS);
  assert.equal(f.length, 1, f.join('\n'));
  assert.match(f[0], /^gestaltung · vivodepot\.html: neuer Treffer im Kern in „<style>“/);
});

test('Rot-Beweis: auch im einzeiligen Stilelement', () => {
  const f = KI.pruefen(alsRepo(mit('<html><head>', '<html><head><style id="x">.y{border-radius: 7px}</style>')), BASIS);
  assert.equal(f.length, 1, f.join('\n'));
  assert.match(f[0], /^gestaltung · /);
});

test('Rot: Fokusrahmen, Randbreite, Ebene und Zeilenhöhe im Schutz-Stil zählen mit', () => {
  for (const regel of ['outline-offset: 2px', 'border-top: 1px solid var(--linie)', 'z-index: 1000', 'line-height: 1.5', 'min-height: 26px']) {
    const f = KI.pruefen(alsRepo(mit('.karte { border-radius: var(--rund); }', '.karte { border-radius: var(--rund); ' + regel + '; }')), BASIS);
    assert.equal(f.length, 1, regel + ': ' + f.join('\n'));
    assert.match(f[0], /^gestaltung · /);
  }
});

/* Gegenprobe der Übergabe-Wege (19.12.2026): ein Modul als feste Konstante im Kern, die Region daneben leer. Erkannt wird es an
   der Form (modulTyp in einer Konstante, Zeilen mit `kennung`), nicht an einer Liste seiner Kennungen. */
test('Rot: ein Modul als Kern-Konstante neben leerer Region (Form statt Liste)', () => {
  const modul = [
    'const WEGE_FEST = {',
    '  "modulTyp": "beispielWege",',
    '  "empfaenger": [',
    '    { "kennung": "person-beispiel",',
    '      "beschriftung": "beispielEmpfPerson" }',
    '  ]',
    '};',
    '/* AB_WERK_BEISPIEL_WEGE:BEGIN */',
    'const AB_WERK_BEISPIEL_WEGE = null;',
    '/* AB_WERK_BEISPIEL_WEGE:END */',
  ].join('\n');
  const f = KI.pruefen(alsRepo(mit('function zeigen()', modul + '\nfunction zeigen()')), BASIS);
  assert.ok(f.some((x) => /^inhalte · vivodepot\.html: neuer Treffer im Kern in „WEGE_FEST“ \(2\)/.test(x)), JSON.stringify(f));
  // Dasselbe Modul in der Region ist kein Kern-Treffer, und ein Bauer (Funktion) mit modulTyp auch nicht.
  const inRegion = modul.replace('const AB_WERK_BEISPIEL_WEGE = null;', 'const AB_WERK_BEISPIEL_WEGE = { "modulTyp": "beispielWege" };')
    .replace(/^const WEGE_FEST[\s\S]*?\};\n/, '');
  assert.deepEqual(KI.pruefen(alsRepo(mit('function zeigen()', inRegion + '\nfunction zeigen()')), BASIS), []);
  assert.deepEqual(KI.pruefen(alsRepo(mit('function zeigen() { return 1; }', 'function zeigen() { return { modulTyp: "x" }; }')), BASIS), []);
});

test('Grün: derselbe Wert in einer erzeugten Region oder im Kommentar', () => {
  assert.deepEqual(KI.pruefen(alsRepo(mit('const ERZEUGT = {', 'const ERZEUGT = { s: "border-radius: 7px", f: "#ff0000",')), BASIS), []);
  assert.deepEqual(KI.pruefen(alsRepo(mit('/* .alt { border-radius: 3px; } */', '/* .alt { border-radius: 7px; } */')), BASIS), []);
});

test('Rot: neue Deklaration mit Farbe, Satz, Rechtsraum, Bereich, Formattabelle', () => {
  const faelle = {
    gestaltung: 'const NEU = "#ff0000";',
    sprache: 'el.textContent = "Bitte wählen Sie eine Datei aus";',
    rechtsraum: 'const PLZ = /^\\d{5}$/;',
    inhalte: 'const B = "finance";',
    formate: 'const NEU_MAPPING = [1];',
    'modul-listen': 'const SPRACHEN_BEKANNT = ["xx"];',
  };
  const alleScharf = Object.fromEntries(KI.KLASSEN.map((k) => [k, true]));
  for (const [k, zeile] of Object.entries(faelle)) {
    const f = KI.pruefen(alsRepo(mit('function zeigen()', zeile + '\nfunction zeigen()')), BASIS, alleScharf);
    assert.ok(f.some((x) => x.startsWith(k + ' · ')), k + ': erwartet rot, bekommen ' + JSON.stringify(f));
  }
});

test('Gesunken ohne gesenkte Grundlinie ist rot; Senken hebt nie an', () => {
  const alleScharf = Object.fromEntries(KI.KLASSEN.map((k) => [k, true]));
  const ohne = mit('const GEBACKEN = ["sha256:aa", "sha256:bb"];', '');
  const f = KI.pruefen(alsRepo(ohne), BASIS, alleScharf);
  assert.equal(f.length, 1);
  assert.match(f[0], /grundlinie-schreiben/);
  const { neu, verweigert } = KI.grundlinieSenken(alsRepo(ohne), BASIS, alleScharf);
  assert.deepEqual(verweigert, []);
  assert.deepEqual(KI.pruefen(alsRepo(ohne), neu, alleScharf), []);
  const hoch = KI.grundlinieSenken(alsRepo(mit('.karte { border-radius: var(--rund); }', '.karte { border-radius: 7px; }')), BASIS);
  assert.equal(hoch.verweigert.length, 1, 'ein Zuwachs darf nicht in die Grundlinie geschrieben werden');
});

test('Schalter: alle Klassen außer modul-listen sind scharf; modul-listen misst, wird aber nicht rot', () => {
  for (const k of KI.KLASSEN) assert.equal(KI.SCHARF[k], k !== 'modul-listen', 'Schalter ' + k);
  const mehr = alsRepo(mit('"sha256:bb"]', '"sha256:bb",\n"sha256:cc"]'));
  assert.equal(mehr['modul-listen'].haupt['GEBACKEN-KERN'], 2, 'die Klasse misst weiter');
  assert.deepEqual(KI.pruefen(mehr, BASIS), []);
  const { neu, verweigert } = KI.grundlinieSenken(mehr, BASIS);
  assert.deepEqual(verweigert, []);
  assert.deepEqual(neu.deckel['modul-listen'], BASIS.deckel['modul-listen'], 'eine nicht scharfe Klasse bleibt in der Grundlinie stehen');
  const scharf = KI.klasseNeuMessen(mehr, BASIS, 'modul-listen');
  assert.equal(scharf.summe['modul-listen'], 2);
  assert.deepEqual(KI.pruefen(mehr, scharf, Object.fromEntries(KI.KLASSEN.map((k) => [k, true]))), []);
});

test('Kerndateien: alle festen Dateien und Kern-Ordner werden gemessen; .css im Stil-Modus', () => {
  const dateien = KI.kernDateien(REPO);
  for (const d of KI.DATEIEN) assert.ok(dateien[d], 'feste Kerndatei fehlt: ' + d);
  for (const o of KI.KERN_ORDNER) assert.ok(Object.values(dateien).some((p) => p.startsWith(o + '/')), 'Kern-Ordner ohne Datei: ' + o);
  const css = KI.messenText('.knopf { border-radius: 7px; color: var(--ink); }\n/* .alt { padding: 3px; } */', 'css').zaehlung;
  assert.deepEqual(css.gestaltung, { '<style>': 1 });
});

test('Rot: eine neue Datei in einem Kern-Ordner mit Treffer; Senken legt sie nicht an', () => {
  const ist = alsRepo(FIXTURE);
  const neu = KI.messenText('.x { margin: 4px; }', 'css').zaehlung;
  for (const k of KI.KLASSEN) ist[k]['share/neu.css'] = neu[k];
  const f = KI.pruefen(ist, BASIS);
  assert.equal(f.length, 1, f.join('\n'));
  assert.match(f[0], /^gestaltung · share\/neu\.css: neuer Treffer/);
  assert.equal(KI.grundlinieSenken(ist, BASIS).verweigert.length, 1);
});

test('Listen-Regionen: AB_WERK_-Steckplätze zählen nicht als Modul-Liste', () => {
  assert.equal(KI.istListenRegion('SCHUTZ-SCHLUESSEL-KERN'), true);
  assert.equal(KI.istListenRegion('RECHTSRAUM_BEKANNT'), true);
  assert.equal(KI.istListenRegion('AB_WERK_BEREICHE_BEKANNT'), false);
  assert.equal(KI.istListenRegion('SEKTOREN'), false);
});
