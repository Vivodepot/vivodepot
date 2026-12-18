'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Die Ableitung `uuid`: eine neue Kennung je Erzeugen (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Manche Fachstandards verlangen im Inhalt eine technische Nummer des Vorgangs im Quellsystem, als UUID. Ein Modul nennt dafür
   nur die Regel; den Wert erzeugt der Kern (RFC 4122, Version 4). Gehalten wird:
   · der Wert hat die Form 8-4-4-4-12, Version 4, ohne „urn:uuid:“;
   · in einer Datei tragen Zuordnungen mit demselben Präfix denselben Wert (Kennung und Verweis passen), mit anderem Präfix
     einen anderen; die nächste Datei bekommt neue Werte;
   · `praefix` nur in der Form eines XML-Namens, `uuid` ohne Feld und ohne `teil`, `heute` ohne `praefix` (Kern und Schema).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function modul(extra) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-uuid', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Kennung', wurzel: 'antrag',
    zuordnung: [
      { feld: 'familyName', ziel: 'person.name' },
      { abgeleitet: { regel: 'uuid' }, ziel: 'vorgang.vorgangsID' },
      { abgeleitet: { regel: 'uuid', praefix: 'p-' }, ziel: 'person.@id' },
      { abgeleitet: { regel: 'uuid', praefix: 'p-' }, ziel: 'antragsteller.@ref' },
    ].concat(extra || []),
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
const bauen = (kanal) => kanal.baue({ _antragGruende: [], _unabgebildet: [] });

test('[Format·uuid] Version 4, gleiches Präfix gleicher Wert, die nächste Datei neue Werte', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(modul());
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  const eins = bauen(kanal);
  const vorgang = /<vorgangsID>([^<]+)<\/vorgangsID>/.exec(eins)[1];
  const id = /<person id="([^"]+)"/.exec(eins)[1];
  const ref = /<antragsteller ref="([^"]+)"/.exec(eins)[1];
  assert.match(vorgang, UUID4);
  assert.match(id, /^p-/);
  assert.match(id.slice(2), UUID4);
  assert.equal(ref, id, 'Kennung und Verweis tragen denselben Wert');
  assert.notEqual(id.slice(2), vorgang, 'anderes Präfix, anderer Wert');
  const zwei = bauen(kanal);
  assert.notEqual(/<vorgangsID>([^<]+)<\/vorgangsID>/.exec(zwei)[1], vorgang, 'die nächste Datei bekommt einen neuen Wert');
});

test('[Format·uuid·Rot-Beweis] Feld, `teil` oder ein Präfix, das kein XML-Name ist, weisen Kern und Schema ab', async () => {
  const V = await depot();
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const pruefe = ajv.compile(SCHEMA);
  assert.ok(pruefe(modul()), JSON.stringify(pruefe.errors));
  assert.equal(V.formatModulPruefen(modul()).gueltig, true);
  for (const abgeleitet of [{ regel: 'uuid', feld: 'familyName' }, { regel: 'uuid', teil: 'jahr' }, { regel: 'uuid', praefix: '1x' },
    { regel: 'uuid', praefix: 'a b' }, { regel: 'heute', praefix: 'p-' }]) {
    const m = modul([{ abgeleitet, ziel: 'probe.wert' }]);
    assert.equal(pruefe(m), false, 'Schema: ' + JSON.stringify(abgeleitet));
    const p = V.formatModulPruefen(m);
    // Der Kern verwirft eine ungültige Zuordnung einzeln; geprüft wird, dass sie nicht im Kanal steht.
    const imKanal = p.gueltig && p.kanal.zuordnung.some((z) => z.ziel === 'probe.wert');
    assert.equal(imKanal, false, 'Kern: ' + JSON.stringify(abgeleitet));
  }
});
