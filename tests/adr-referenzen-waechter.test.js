'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   ADR-Referenzen-Wächter rotmachbar — Posten 2, Auftrag
   ADR_Referenzen_und_Auflagen_Rubrik (03.08.2026)
   ────────────────────────────────────────────────────────────────────────────
   `tools/adr-referenzen-pruefen.js` sammelt jede `U2-ADR-<Zahl>`/`ADR-<Zahl>`-
   Referenz in `vivodepot.html` und `tools/` und prüft sie gegen die ADR-Dateien
   unter `docs/adr/`. Geprüft hier: die Sammel-/Prüffunktion selbst, und
   Rotmachbarkeit gegen eine Kopie (nie im Arbeitsbaum).
   ════════════════════════════════════════════════════════════════════════════ */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: s. tests/helfer/nur-privat.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const { adrNummernAusDateinamen, pruefeQuellen } = require('../tools/adr-referenzen-pruefen.js');

const REPO = path.join(__dirname, '..');
const PRODUKT = path.join(REPO, 'vivodepot.html');

/* ── 1 · DIE SAMMLUNG SELBST ─────────────────────────────────────────────────── */

test('[ADR-Referenzen-Wächter] "U2-ADR-100" zählt als EIN Treffer, nicht als U2-ADR- und ADR- getrennt', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-waechter-'));
  const datei = path.join(tmp, 'probe.js');
  fs.writeFileSync(datei, '// Begründung siehe U2-ADR-100.\n');
  try {
    const { referenzen } = pruefeQuellen([datei], new Set([100]));
    assert.equal(referenzen.length, 1);
    assert.equal(referenzen[0].nummer, 100);
    assert.equal(referenzen[0].zeile, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('[ADR-Referenzen-Wächter] eine bekannte Nummer bleibt unbeanstandet', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-waechter-'));
  const datei = path.join(tmp, 'probe.js');
  fs.writeFileSync(datei, '// ADR-22 kennt das.\n');
  try {
    const { unbekannt } = pruefeQuellen([datei], new Set([22]));
    assert.deepEqual(unbekannt, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('[ADR-Referenzen-Wächter] eine erfundene Nummer landet in `unbekannt`, mit Fundstelle', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-waechter-'));
  const datei = path.join(tmp, 'probe.js');
  fs.writeFileSync(datei, 'zeile eins\n// U2-ADR-9999 gibt es nicht.\n');
  try {
    const { unbekannt } = pruefeQuellen([datei], new Set([1, 2, 3]));
    assert.equal(unbekannt.length, 1);
    assert.equal(unbekannt[0].nummer, 9999);
    assert.equal(unbekannt[0].zeile, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('[ADR-Referenzen-Wächter] die ADR-Nummern-Menge kommt exakt aus den Dateinamen unter docs/adr/', () => {
  const nummern = adrNummernAusDateinamen();
  assert.ok(nummern.has(1), 'ADR-001 muss gefunden werden');
  // 470 statt 100 (15.12.2026): U2-ADR-100 bleibt im öffentlichen Zuschnitt drinnen; U2-ADR-470 geht hinaus, die Probe hält in beiden.
  assert.ok(nummern.has(470), 'U2-ADR-470 muss gefunden werden');
  assert.ok(!nummern.has(9999), 'eine nicht existierende Nummer darf nicht auftauchen');
});

/* ── 2 · ROTMACHBARKEIT: gepflanzt auf einer KOPIE, nie im Baum ─────────────── */

function gateGegenKopie(inhalt) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-waechter-gate-'));
  const f = path.join(tmp, 'vivodepot.html');
  fs.writeFileSync(f, inhalt);
  const leererToolsOrdner = path.join(tmp, 'tools-leer');
  fs.mkdirSync(leererToolsOrdner);
  try {
    const r = cp.spawnSync('node', ['tools/adr-referenzen-pruefen.js', '--gate'], {
      cwd: REPO,
      encoding: 'utf8',
      env: { ...process.env, KERN_HTML_PATH: f, ADR_TOOLS_PATH: leererToolsOrdner },
      maxBuffer: 64 * 1024 * 1024,
    });
    return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test('[ADR-Referenzen-Wächter] Negativkontrolle: die unveränderte Kopie lässt das Gate grün', () => {
  const html = fs.readFileSync(PRODUKT, 'utf8');
  const r = gateGegenKopie(html);
  assert.equal(r.code, 0, 'Gegen den heutigen Stand darf das Gate nicht rot sein. Ausgabe:\n' + r.out.slice(-300));
});

test('[ADR-Referenzen-Wächter] Positivkontrolle: eine erfundene ADR-Nummer macht das Gate ROT', () => {
  const html = fs.readFileSync(PRODUKT, 'utf8');
  const anker = '<!DOCTYPE html>';
  assert.equal(html.split(anker).length - 1, 1, 'Der Pflanz-Anker muss genau einmal vorkommen.');
  const gepflanzt = html.replace(anker, anker + '\n<!-- U2-ADR-9999 gibt es nicht -->');
  const r = gateGegenKopie(gepflanzt);
  assert.equal(r.code, 1, 'Eine erfundene ADR-Nummer MUSS rot machen. Ausgabe:\n' + r.out.slice(-300));
  assert.match(r.out, /U2-ADR-9999/, 'Das Rot muss die erfundene Nummer beim Namen nennen.');
});

/* ── 2b · FIXTURE-DATEINAMEN (14.12.2026): ein Pfad unter tests/fixtures/ im Namensschema
   vivodepot-U2-ADR-<n>-… ist keine Referenz; eine freistehende Nummer bleibt rot, auch in derselben Zeile. ── */

test('[ADR-Referenzen-Wächter·Fixture-Name] ein Fixture-Dateiname zählt nicht, eine freistehende Nummer daneben schon', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-waechter-'));
  const datei = path.join(tmp, 'stand.json');
  fs.writeFileSync(datei, [
    '  "tests/fixtures/adr-entscheider-formeln/vivodepot-U2-ADR-9901-kopf-2026-09-17.md",',
    '  "tests/fixtures/x/vivodepot-U2-ADR-9902-a-2026-01-01.md", "siehe U2-ADR-9903"',
    '  "docs/adr/vivodepot-U2-ADR-9904-nicht-unter-fixtures-2026-01-01.md"',
    '  "vivodepot-U2-ADR-9905-ohne-fixture-pfad-2026-01-01.md"',
  ].join('\n') + '\n');
  try {
    const { unbekannt } = pruefeQuellen([datei], new Set());
    assert.deepEqual(unbekannt.map((u) => u.nummer), [9903, 9904, 9905]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('[ADR-Referenzen-Wächter·Fixture-Name·Rot-Beweis] eine freistehende unbekannte Referenz in tools/ macht das Gate rot', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-waechter-gate-'));
  const tools = path.join(tmp, 'tools');
  fs.mkdirSync(tools);
  fs.writeFileSync(path.join(tools, 'liste.json'), '["tests/fixtures/a/vivodepot-U2-ADR-9901-x-2026-01-01.md"]\n');
  // Ein leerer Kern (15.12.2026): geprüft wird nur tools/; der echte Kern nennt im öffentlichen Zuschnitt zurückgehaltene ADRs.
  const kern = path.join(tmp, 'vivodepot.html');
  fs.writeFileSync(kern, '<!DOCTYPE html>\n');
  const lauf = () => cp.spawnSync('node', ['tools/adr-referenzen-pruefen.js', '--gate'], {
    cwd: REPO, encoding: 'utf8', env: { ...process.env, ADR_TOOLS_PATH: tools, KERN_HTML_PATH: kern }, maxBuffer: 64 * 1024 * 1024,
  });
  try {
    assert.equal(lauf().status, 0, 'nur ein Fixture-Dateiname: grün');
    fs.writeFileSync(path.join(tools, 'probe.js'), '// Begründung siehe U2-ADR-901.\n');
    const r = lauf();
    assert.equal(r.status, 1, 'freistehend: rot');
    assert.match((r.stdout || '') + (r.stderr || ''), /probe\.js:1 „U2-ADR-901"/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ── 3 · GEGEN DAS ECHTE PRODUKT: keine unbekannte Referenz heute ───────────── */

test('[ADR-Referenzen-Wächter] das echte Produkt trägt heute keine unbekannte ADR-Referenz', () => {
  const r = cp.spawnSync('node', ['tools/adr-referenzen-pruefen.js', '--gate'],
    { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, 'Das Gate ist gegen den eingecheckten Stand rot. Ausgabe:\n'
    + ((r.stdout || '') + (r.stderr || '')).slice(-600));
});
