'use strict';
/* design-md.test.js — das Gestaltungsdokument wird erzeugt, nicht geschrieben (06.12.2026)
   ─────────────────────────────────────────────────────────────────
   DESIGN.md (englisch), docs/DESIGN_de.md und docs/design-tokens.tokens.json (W3C Design Tokens Format Module 2025.10) entstehen
   mit tools/design-md-erzeugen.js aus der Gestaltungsdefinition (U2-ADR-525), der Größenleiter und dem gebackenen Block VD-FORMATE.
   Geprüft wird:
     • [DESIGN·Gleichstand] die Dokumente im Repo sind genau das, was der Erzeuger heute schreibt;
     • [DESIGN·Farbsätze] jede Farbe der Definition und jede Rolle hat in jeder Sprache einen Bedeutungssatz;
     • [DESIGN·Abschnitte] jede Sprache trägt die zwölf Pflichtabschnitte, jeder mit eigenem Text;
     • [DESIGN·Token] die Token-Datei hat die Form des Standards (Farbe als sRGB-Objekt, Maß als value/unit, Verweise lösen auf);
     • [DESIGN·Selbstprobe] und die Rot-Beweise an den Fixtures: ein geänderter Wert, ein fehlender Farbsatz, ein Abschnitt aus
       nur einem Link, eine von Hand geänderte Token-Datei und eine Farbe ohne Wert im Block VD-FORMATE werden gefunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const erzeuger = require('../tools/design-md-erzeugen.js');

const REPO = path.join(__dirname, '..');
const FIX = path.join(REPO, 'tools', 'design-md-fixtures');

test('[DESIGN·Gleichstand] DESIGN.md, die deutsche Fassung und die Token-Datei stimmen mit der Definition überein', () => {
  assert.deepEqual(erzeuger.pruefen(REPO), []);
});

test('[DESIGN·Farbsätze] jede Farbe der Definition und jede Rolle hat in jeder Sprache einen Satz', () => {
  const m = erzeuger.modell(REPO);
  const namen = m.farben.map((f) => f.name).concat(m.bedeutung.map((t) => t.token));
  assert.ok(namen.length >= 20, 'Positivkontrolle: die Farben der Definition werden gelesen (' + namen.length + ')');
  for (const sprache of Object.keys(m.inhalt.sprachen)) {
    const ohne = namen.filter((n) => !(m.inhalt.farben[n] && String(m.inhalt.farben[n][sprache] || '').trim()));
    assert.deepEqual(ohne, [], 'ohne Satz (' + sprache + ')');
  }
});

test('[DESIGN·Abschnitte] jede Sprache trägt zwölf Pflichtabschnitte', () => {
  const m = erzeuger.modell(REPO);
  for (const [sprache, s] of Object.entries(m.inhalt.sprachen)) {
    assert.equal(s.pflichtabschnitte.length, 12, sprache);
  }
});

test('[DESIGN·Token] die Token-Datei hat die Form des Design Tokens Format Module 2025.10', () => {
  const t = JSON.parse(erzeuger.tokens(erzeuger.modell(REPO)));
  const farben = Object.values(t.color);
  assert.ok(farben.length > 0);
  for (const f of farben) {
    assert.equal(f.$type, 'color');
    assert.equal(f.$value.colorSpace, 'srgb');
    assert.equal(f.$value.components.length, 3);
    assert.match(f.$value.hex, /^#[0-9a-f]{6}$/);
  }
  for (const [name, r] of Object.entries(t.role)) {
    const ziel = /^\{color\.([\w-]+)\}$/.exec(r.$value);
    assert.ok(ziel && t.color[ziel[1]], 'Rolle ' + name + ' verweist auf eine Farbe der Datei');
  }
  for (const gruppe of ['spacing', 'radius', 'size']) {
    for (const [name, x] of Object.entries(t[gruppe])) {
      if (name.startsWith('$')) continue;
      assert.equal(typeof x.$value.value, 'number', gruppe + '.' + name);
      assert.ok(['px', 'rem'].includes(x.$value.unit), gruppe + '.' + name);
    }
  }
});

test('[DESIGN·Selbstprobe] ohne Argument: die grüne Fixture ist grün, jede rote wird gefunden', () => {
  const r = spawnSync(process.execPath, [path.join(REPO, 'tools', 'design-md-erzeugen.js')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('[DESIGN·Rot-Beweis] geänderter Wert, fehlender Farbsatz, Abschnitt aus nur einem Link, geänderte Token-Datei, Farbe ohne Wert', () => {
  assert.deepEqual(erzeuger.pruefen(path.join(FIX, 'gruen')), []);
  const fall = (name) => erzeuger.pruefen(path.join(FIX, name)).join('\n');
  assert.match(fall('rot-wert-geaendert'), /DESIGN\.md weicht ab/);
  assert.match(fall('rot-wert-geaendert'), /design-tokens\.tokens\.json weicht ab/);
  assert.match(fall('rot-farbsatz-fehlt'), /kein Bedeutungssatz \(de\): --warning/);
  assert.match(fall('rot-abschnitt-nur-link'), /Pflichtabschnitt ohne eigenen Text \(de\): 2\. Raster/);
  assert.match(fall('rot-token-datei-geaendert'), /design-tokens\.tokens\.json weicht ab/);
  assert.match(fall('rot-farbe-ohne-wert'), /Farbe ohne Wert im Block VD-FORMATE \(kontrast: --warning\)/);
});
