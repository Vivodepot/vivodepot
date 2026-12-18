'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Eine Bedingung mit Verneinung in der Ausgabe (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Fachschemas verlangen ein Element nur dann, wenn ein anderes fehlt oder einen bestimmten Code nicht trägt (etwa einen Hinweis
   „nur Jahr bekannt“, wenn der Tag fehlt). `wenn: { pfad, gleich?, nicht: true }` kehrt die Bedingung um. Gehalten wird:
   · ohne `gleich`: geschrieben nur, wenn am Pfad kein Wert steht;
   · mit `gleich`: geschrieben, wenn am Pfad nicht genau dieser Wert steht (auch ohne Wert);
   · Rot-Beweis: ohne `nicht` gilt die Bedingung umgekehrt;
   · `nicht` nimmt nur `true` an, in Kern und Schema.
   Die Angaben sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));
const FRAGE = { id: 'g', frage: 'Geschlecht', typ: 'auswahl', werte: { w: 'weiblich', m: 'männlich' } };

function modul(zuordnung) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-wenn-nicht', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Verneinung', wurzel: 'antrag',
    zuordnung: [{ feld: 'familyName', ziel: 'person.name' }, { antrag: FRAGE, ziel: 'person.geschlecht.code' }].concat(zuordnung),
  };
}
async function depot() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  return V;
}
const bauen = (V, z, antwort) => {
  const kanal = V.formatModulZuExportKanal(modul(z));
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  return kanal.baue({ antrag: antwort ? { g: antwort } : {}, _antragGruende: [], _unabgebildet: [] });
};

test('[Format·wenn·nicht] ohne `gleich`: das Element steht nur, wenn am Pfad kein Wert steht', async () => {
  const V = await depot();
  const z = [{ fest: 'unbekannt', ziel: 'person.geschlechtHinweis', wenn: { pfad: 'person.geschlecht.code', nicht: true } }];
  assert.match(bauen(V, z), /<geschlechtHinweis>unbekannt<\/geschlechtHinweis>/, 'ohne Antwort steht der Hinweis');
  assert.doesNotMatch(bauen(V, z, 'w'), /geschlechtHinweis/, 'mit Antwort kein Hinweis');
});

test('[Format·wenn·nicht] mit `gleich`: das Element steht, wenn am Pfad nicht genau dieser Wert steht', async () => {
  const V = await depot();
  const z = [{ fest: 'ja', ziel: 'person.nichtW', wenn: { pfad: 'person.geschlecht.code', gleich: 'w', nicht: true } }];
  assert.doesNotMatch(bauen(V, z, 'w'), /nichtW/);
  assert.match(bauen(V, z, 'm'), /<nichtW>ja<\/nichtW>/);
  assert.match(bauen(V, z), /<nichtW>ja<\/nichtW>/, 'auch ohne Wert');
});

test('[Format·wenn·nicht·Rot-Beweis] ohne `nicht` gilt die Bedingung umgekehrt', async () => {
  const V = await depot();
  const z = [{ fest: 'unbekannt', ziel: 'person.geschlechtHinweis', wenn: { pfad: 'person.geschlecht.code' } }];
  assert.doesNotMatch(bauen(V, z), /geschlechtHinweis/);
  assert.match(bauen(V, z, 'w'), /<geschlechtHinweis>unbekannt<\/geschlechtHinweis>/);
});

test('[Format·wenn·nicht·Schema] `nicht` nimmt nur `true` an, in Kern und Schema', async () => {
  const V = await depot();
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  const gut = modul([{ fest: 'x', ziel: 'p.x', wenn: { pfad: 'person.name', nicht: true } }]);
  assert.ok(pruefe(gut), JSON.stringify(pruefe.errors));
  assert.ok(V.formatModulPruefen(gut).kanal.zuordnung.some((z) => z.ziel === 'p.x' && z.wenn && z.wenn.nicht === true));
  for (const nicht of [false, 'ja', 1]) {
    const m = modul([{ fest: 'x', ziel: 'p.x', wenn: { pfad: 'person.name', nicht } }]);
    assert.equal(pruefe(m), false, 'Schema: ' + JSON.stringify(nicht));
    const p = V.formatModulPruefen(m);
    assert.equal(p.gueltig && p.kanal.zuordnung.some((z) => z.ziel === 'p.x'), false, 'Kern: ' + JSON.stringify(nicht));
  }
});
