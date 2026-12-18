'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Ein Kind ohne Namensraum unter einem qualifizierten Element: `namensraeume` mit "" (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Codelisten-Elemente nach xoev-code tragen `listVersionID` als Attribut und ein Kind `code` ohne Namensraum, auch wenn
   das Element selbst im Namensraum des Fachstandards steht. Der allgemeine Weg dafür: `namensraeume` nennt für den Pfad
   des Kindes den leeren Text, der Kern schreibt `xmlns=""`. Ein leerer Namensraum behauptet keinen Standard, er braucht
   darum keine Signatur. Gehalten wird:
   · "" an einem Pfad schreibt xmlns="" genau dort, bei Wiederholung an jedem Element;
   · ein leerer Text an `namensraum` (Wurzel) bleibt abgewiesen wie bisher;
   · das Modul-Schema nimmt "" an `namensraeume` an, Kern und Schema laufen gleich (Ajv).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));

function modul(extra) {
  return Object.assign({
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-namensraum-leer', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Codeliste', wurzel: 'antrag', namensraum: 'urn:vivodepot:probe:codeliste:v1',
    namensraeume: { 'person.geschlecht.code': '' },
    zuordnung: [
      { feld: 'familyName', ziel: 'person.name' },
      { fest: '1.0', ziel: 'person.geschlecht.@listVersionID' },
      { fest: 'w', ziel: 'person.geschlecht.code' },
    ],
  }, extra || {});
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

test('[Format·Namensraum·leer] "" an einem Pfad schreibt xmlns="" am Kind, das Element darüber behält den Namensraum der Wurzel', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(modul());
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  const xml = kanal.baue({ _antragGruende: [], _unabgebildet: [] });
  assert.match(xml, /<antrag xmlns="urn:vivodepot:probe:codeliste:v1">/);
  assert.match(xml, /<geschlecht listVersionID="1\.0"><code xmlns="">w<\/code><\/geschlecht>/);
});

test('[Format·Namensraum·leer·Rot-Beweis] ohne den Eintrag erbt `code` den Namensraum; ein leerer `namensraum` an der Wurzel bleibt abgewiesen', async () => {
  const V = await depot();
  const ohne = modul({ namensraeume: undefined });
  delete ohne.namensraeume;
  const xml = V.formatModulZuExportKanal(ohne).baue({ _antragGruende: [], _unabgebildet: [] });
  assert.doesNotMatch(xml, /xmlns=""/);
  const p = V.formatModulPruefen(modul({ namensraum: '' }));
  assert.equal(p.gueltig, false, 'ein leerer Wurzel-Namensraum ist keine Angabe');
});

test('[Format·Namensraum·leer·Schema] das Modul-Schema nimmt "" an `namensraeume` an und weist `@xmlns` als Ziel ab, wie der Kern', async () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const pruefe = ajv.compile(SCHEMA);
  assert.ok(pruefe(modul()), JSON.stringify(pruefe.errors));
  const mitXmlns = modul({ zuordnung: modul().zuordnung.concat([{ fest: 'urn:x:y', ziel: 'person.@xmlns' }]) });
  assert.equal(pruefe(mitXmlns), false, 'Schema: @xmlns ist kein Ziel');
  const V = await depot();
  assert.equal(V.formatModulPruefen(mitXmlns).gueltig, false, 'Kern: @xmlns ist kein Ziel');
});
