'use strict';
/* ═══════════════════════════════════════════════════════════
   Generator: alte Bereichs-Beschriftungen führen auf HEUTIGE Bereichs-IDs (15.09.2026)
   ───────────────────────────────────────────────────────────
   `normBereich` im Template-Generator liest eine alte Einreichung oder ein CSV, das den Bereich
   noch als deutsche Beschriftung trägt. Zuerst gegen die heutige Beschriftung, dann gegen das
   Archiv `BEREICH_ALT_LABEL` (erzeugt aus ein nicht öffentliches Werkzeug). Nach dem Kennungs-Umbau zeigte
   das Archiv noch auf die deutschen IDs: jede Beschriftung, die es nur dort gibt („Menschen",
   „Identität", „Vorsorge" …), landete auf einem Bereich, den der Generator nicht kennt.
   Der Kern (`_BEREICH_ALT_LABEL`) war schon englisch — beide müssen dasselbe liefern.
   ═══════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { mitRegister } = require('./helfer/studio-register-probe.js');

function generatorLaden(pfad) {
  const vorher = process.env.GENERATOR_HTML_PATH;
  if (pfad) process.env.GENERATOR_HTML_PATH = pfad; else delete process.env.GENERATOR_HTML_PATH;
  const lader = require.resolve('./load-generator.js');
  delete require.cache[lader];
  try { return require(lader).ladeGenerator().V; } finally {
    if (vorher === undefined) delete process.env.GENERATOR_HTML_PATH; else process.env.GENERATOR_HTML_PATH = vorher;
    delete require.cache[lader];
  }
}

function nurImArchiv(G) {
  const heutige = new Set(G.BEREICHE.map((id) => String(G.bereichLabel(id)).toLowerCase()));
  return Object.keys(G.BEREICH_ALT_LABEL).filter((l) => !heutige.has(l.toLowerCase()));
}

test('[Generator·Alt-Label] jede alte Beschriftung führt auf einen Bereich, den der Generator kennt — gleich wie der Kern', () => {
  const G = generatorLaden(null);
  const archivOnly = nurImArchiv(G);
  assert.ok(archivOnly.length >= 5, 'die Probe braucht Beschriftungen, die nur im Archiv stehen — gefunden: ' + archivOnly.join(', '));
  for (const label of Object.keys(G.BEREICH_ALT_LABEL)) {
    const id = G.normBereich(label);
    assert.ok(G.BEREICHE.includes(id), '„' + label + '" → „' + id + '" ist kein Bereich des Generators');
  }
  assert.equal(G.normBereich('Menschen'), 'people');
  assert.equal(G.normBereich('Vorsorge'), 'advanceCare');

  // Der Kern liest dieselbe Tabelle (`_BEREICH_ALT_LABEL`) seit 22.12.2026 aus dem Inhalts-Modul `bereichsnamen-frueher`.
  const kernTabelle = require('./load-kern.js').ladeKern().V._BEREICH_ALT_LABEL;
  assert.ok(Object.keys(kernTabelle).length > 0, 'die Tabelle des Produkts ist besetzt');
  for (const label of Object.keys(G.BEREICH_ALT_LABEL)) {
    assert.equal(G.BEREICH_ALT_LABEL[label], kernTabelle[label], '„' + label + '": Generator und Kern führen auf verschiedene Bereiche');
  }
});

test('[Generator·Alt-Label·Rot-Beweis] mit dem Archiv auf den deutschen IDs fällt die Probe', () => {
  const echt = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8');
  const deutsch = { people: 'meine-menschen', identity: 'identitaet', advanceCare: 'vorsorge', administration: 'verwaltung' };
  const mutiert = mitRegister(echt, (r) => {
    for (const [wort, id] of Object.entries(r.bereichAltNamen)) if (deutsch[id]) r.bereichAltNamen[wort] = deutsch[id];
  });
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'generator-alt-label-'));
  try {
    const kopie = path.join(o, 'generator.html');
    fs.writeFileSync(kopie, mutiert);
    const G = generatorLaden(kopie);
    assert.equal(G.normBereich('Menschen'), 'meine-menschen', 'Testaufbau: die Mutation muss greifen');
    assert.ok(!G.BEREICHE.includes(G.normBereich('Menschen')), 'der alte Wert darf kein Bereich sein — sonst beweist die Probe oben nichts');
  } finally { fs.rmSync(o, { recursive: true, force: true }); }
});
