'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Ein Codefeld in der Form seiner Liste im Rechtsraum-Modul (U2-ADR-482, U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Manche Fachstandards verlangen den Schlüssel der amtlichen Liste (etwa den Schlüssel einer Staatsangehörigkeit) samt Fassung,
   nicht die PID-Form. `codeliste: "rechtsraum"` schreibt die gespeicherten Schlüssel, `codeliste: "rechtsraum-fassung"` die
   Fassung der Liste; welche Liste, steht im Rechtsraum-Modul. Gehalten wird:
   · die Schlüssel stehen am Ziel (mehrfach: ein Element je Schlüssel), die Fassung am Attribut;
   · `codeliste: true` gibt für dasselbe Feld die PID-Form (Rot-Beweis: ohne die neue Form kein Schlüssel der Liste);
   · ein Altwert als Text ergibt keinen Wert, keinen geratenen;
   · nur an einem Codefeld und nur in der Ausgabe (Kern), Schema und Kern laufen gleich.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));
const DE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'rechtsraum-de-modul.json'), 'utf8'));
const LISTE = DE.codeListen.find((l) => l.systemId === DE.felder['identity.nationality'].codeListe);

function modul(codeliste, extra) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-codeliste-rechtsraum', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Codeliste', wurzel: 'antrag',
    zuordnung: [
      { feld: 'familyName', ziel: 'person.name' },
      { feld: 'nationality', codeliste: codeliste === true ? true : 'rechtsraum-fassung', ziel: 'person.staat[*].@listVersionID' },
      { feld: 'nationality', codeliste, ziel: 'person.staat[*].code' },   // ein Wert je Schlüssel; die Fassung steht in jeder Wiederholung
    ].concat(extra || []),
  };
}
async function depot(staat) {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  V.sektorFeldSetzen('identity', 'nationality', staat);
  return V;
}
const bauen = (V, m) => V.formatModulZuExportKanal(m).baue({ sensibel: true, _antragGruende: [], _unabgebildet: [] });
const c = (...codes) => codes.map((code) => ({ liste: LISTE.systemId, code }));

test('[Format·Codeliste·Rechtsraum] die Schlüssel der Liste stehen am Ziel, je Schlüssel ein Element, die Fassung am Attribut', async () => {
  const V = await depot(c('000', '121'));
  const xml = bauen(V, modul('rechtsraum'));
  const v = LISTE.version.replace(/[.-]/g, '\\$&');
  assert.match(xml, new RegExp('<staat listVersionID="' + v + '"><code>000</code></staat><staat listVersionID="' + v + '"><code>121</code></staat>'));
});

test('[Format·Codeliste·Rechtsraum·Rot-Beweis] mit `codeliste: true` steht die PID-Form, kein Schlüssel der Liste; ein Altwert ergibt nichts', async () => {
  const V = await depot(c('000'));
  const pid = bauen(V, modul(true));
  assert.doesNotMatch(pid, /<code>000<\/code>/);
  assert.match(pid, /<code>DE<\/code>/);
  const alt = await depot('deutsch');
  assert.doesNotMatch(bauen(alt, modul('rechtsraum')), /<staat/, 'ein Altwert als Text wird nicht geraten');
});

test('[Format·Codeliste·Rechtsraum·Schema] nur an einem Codefeld und nur in der Ausgabe; Schema und Kern nehmen dieselben Formen an', async () => {
  const V = await depot(c('000'));
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  assert.ok(pruefe(modul('rechtsraum')), JSON.stringify(pruefe.errors));
  assert.equal(V.formatModulPruefen(modul('rechtsraum')).kanal.zuordnung.length, 3);
  const amTextfeld = modul('rechtsraum', [{ feld: 'givenName', codeliste: 'rechtsraum', ziel: 'person.vorname' }]);
  assert.equal(V.formatModulPruefen(amTextfeld).kanal.zuordnung.length, 3, 'Kern: kein Codefeld');
  for (const falsch of ['iso', 'Rechtsraum', 1]) {
    const m = modul(falsch);
    assert.equal(pruefe(m), false, 'Schema: ' + JSON.stringify(falsch));
    assert.equal(V.formatModulPruefen(m).kanal.zuordnung.length, 2, 'Kern: ' + JSON.stringify(falsch));
  }
  const einlesen = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-codeliste-ein', richtung: 'import', leser: 'json@1',
    sektor: 'identity', label: 'Probe Einlesen', zuordnung: [{ feld: 'familyName', ziel: 'name' }, { feld: 'nationality', codeliste: 'rechtsraum', ziel: 'staat' }] };
  const p = V.formatModulPruefen(einlesen);
  assert.ok(!p.gueltig || p.kanal.zuordnung.every((z) => z.feld !== 'nationality'), 'Kern: nur in der Ausgabe');
});
