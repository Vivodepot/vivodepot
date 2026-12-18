'use strict';
/* ════════════════════════════════════════════════════════════════════════
   `namensraeume` als Liste: ein Pfad in Stufenform (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Manche Fachschemas tragen Elementnamen mit Punkt (etwa `anschrift.inland`). Als Schlüssel der Karte `namensraeume` trennt ein
   solcher Name an jedem Punkt; die Listenform `[{ pfad, uri }]` nimmt den Pfad auch als Liste von Stufen. Gehalten wird:
   · ein Eintrag mit Stufenliste setzt den Namensraum genau am Element mit Punkt im Namen;
   · dieselbe Angabe als Karte trifft ein anderes Element (Rot-Beweis: die Karte reicht dafür nicht);
   · Kern und Schema nehmen die Listenform an und weisen dieselben falschen Formen ab.
   Die Angaben sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));

function modul(namensraeume) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-namensraeume-liste', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Namensräume', wurzel: 'antrag', namensraum: 'urn:vivodepot:probe:aussen:v1',
    namensraeume,
    zuordnung: [
      { feld: 'familyName', ziel: ['person', 'anschrift.inland', 'name'] },
      { fest: 'x', ziel: ['person', 'anschrift', 'inland'] },
    ],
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
const bauen = (V, m) => V.formatModulZuExportKanal(m).baue({ _antragGruende: [], _unabgebildet: [] });

test('[Format·Namensräume·Liste] eine Stufenliste setzt den Namensraum am Element mit Punkt im Namen', async () => {
  const V = await depot();
  const xml = bauen(V, modul([{ pfad: ['person', 'anschrift.inland'], uri: 'urn:vivodepot:probe:innen:v1' }]));
  assert.match(xml, /<anschrift\.inland xmlns="urn:vivodepot:probe:innen:v1"><name>Muster<\/name><\/anschrift\.inland>/);
  assert.match(xml, /<anschrift><inland>x<\/inland><\/anschrift>/, 'das Element ohne Punkt bleibt unberührt');
});

test('[Format·Namensräume·Liste·Rot-Beweis] dieselbe Angabe als Karte trifft das Element ohne Punkt', async () => {
  const V = await depot();
  const xml = bauen(V, modul({ 'person.anschrift.inland': 'urn:vivodepot:probe:innen:v1' }));
  assert.doesNotMatch(xml, /<anschrift\.inland xmlns=/);
  assert.match(xml, /<inland xmlns="urn:vivodepot:probe:innen:v1">x<\/inland>/);
});

test('[Format·Namensräume·Liste·Schema] Kern und Schema nehmen die Listenform an und weisen dieselben falschen Formen ab', async () => {
  const V = await depot();
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  const gut = modul([{ pfad: ['person', 'anschrift.inland'], uri: '' }, { pfad: 'person', uri: 'urn:vivodepot:probe:innen:v1' }]);
  assert.ok(pruefe(gut), JSON.stringify(pruefe.errors));
  assert.equal(V.formatModulPruefen(gut).gueltig, true);
  for (const falsch of [[], [{ pfad: 'person' }], [{ pfad: 'person', uri: 'kein namensraum' }], [{ pfad: 'person', uri: '', mehr: 1 }],
    [{ pfad: [], uri: '' }]]) {
    assert.equal(pruefe(modul(falsch)), false, 'Schema: ' + JSON.stringify(falsch));
    assert.equal(V.formatModulPruefen(modul(falsch)).gueltig, false, 'Kern: ' + JSON.stringify(falsch));
  }
});
