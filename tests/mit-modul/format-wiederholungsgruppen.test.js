'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Benannte Wiederholungsgruppen in der Ausgabe (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Ein Fachschema führt verschiedene Nummern im selben wiederholten Element (etwa Versicherungsnummer und Steuer-Identifikationsnummer
   je als `identifikationsnummer` mit eigener Nummernart). Zwei Listen an `name[*]` schrieben über dieselben Wiederholungen. `name[*g]`
   gibt jeder Gruppe eigene Wiederholungen; in der Datei stehen sie hintereinander, in der Folge des ersten Auftretens. Gehalten wird:
   · zwei Gruppen ergeben ihre Wiederholungen hintereinander, je mit ihrem festen Wert; eine leere Gruppe fehlt ganz;
   · Rot-Beweis: an demselben `name[*]` überschreibt die zweite Liste die erste;
   · `wenn` mit einer Gruppe im Pfad verlangt dieselbe Gruppe im Ziel (Kern); Schema und Kern nehmen dieselben Formen an.
   Die Angaben sind erfunden; die Nummern sind veröffentlichte Beispiele mit gültiger Prüfziffer.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));
const RV = 'liste:pensionInsuranceNumbers:*:pensionInsuranceNumber';
const ST = 'liste:taxIdsTaxNumbers:*:taxNumber';

function modul(a, b, extra) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-gruppen', richtung: 'export', schreiber: 'xml@1',
    sektor: 'socialInsurance', label: 'Probe Gruppen', wurzel: 'antrag',
    zuordnung: [
      { feld: RV, zeilen: { kennungsform: 'de-rv-nr' }, ziel: 'nr[' + a + '].id' },
      { fest: '11', ziel: 'nr[' + a + '].art' },
      { feld: ST, bereich: 'finance', zeilen: { kennungsform: 'de-steuer-idnr' }, ziel: 'nr[' + b + '].id' },
      { fest: '09', ziel: 'nr[' + b + '].art' },
      { fest: 'ende', ziel: 'schluss' },
    ].concat(extra || []),
  };
}
async function depot(mitSteuer) {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.listenEintragHinzufuegen('socialInsurance', 'pensionInsuranceNumbers', { system: 'DRV', pensionInsuranceNumber: '65170839J003' });
  V.listenEintragHinzufuegen('socialInsurance', 'pensionInsuranceNumbers', { system: 'DRV', pensionInsuranceNumber: '15070649C103' });
  if (mitSteuer) V.listenEintragHinzufuegen('finance', 'taxIdsTaxNumbers', { system: 'Deutschland', taxNumber: '86095742719' });
  return V;
}
const bauen = (V, m) => {
  const kanal = V.formatModulZuExportKanal(m);
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  return kanal.baue({ sensibel: true, _antragGruende: [], _unabgebildet: [] });
};

test('[Format·Gruppen] zwei Gruppen stehen hintereinander, je mit ihrem festen Wert', async () => {
  const V = await depot(true);
  assert.match(bauen(V, modul('*rv', '*st')),
    /<nr><id>65170839J003<\/id><art>11<\/art><\/nr><nr><id>15070649C103<\/id><art>11<\/art><\/nr><nr><id>86095742719<\/id><art>09<\/art><\/nr><schluss>ende<\/schluss>/);
});

test('[Format·Gruppen] eine leere Gruppe fehlt ganz, auch ihr fester Wert', async () => {
  const V = await depot(false);
  const xml = bauen(V, modul('*rv', '*st'));
  assert.equal((xml.match(/<nr>/g) || []).length, 2);
  assert.doesNotMatch(xml, /<art>09<\/art>/);
});

test('[Format·Gruppen·Rot-Beweis] an demselben `name[*]` überschreibt die zweite Liste die erste', async () => {
  const V = await depot(true);
  const xml = bauen(V, modul('*', '*'));
  assert.equal((xml.match(/<nr>/g) || []).length, 2, 'nur so viele Wiederholungen wie die längere Liste');
  assert.doesNotMatch(xml, /65170839J003/, 'die erste Nummer ist überschrieben');
});

test('[Format·Gruppen·Schema] `wenn` bindet an die Gruppe des Ziels; Schema und Kern nehmen dieselben Formen an', async () => {
  const V = await depot(true);
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  const gut = modul('*rv', '*st', [{ fest: 'x', ziel: 'nr[*st].@v', wenn: { pfad: 'nr[*st].id' } }]);
  assert.ok(pruefe(gut), JSON.stringify(pruefe.errors));
  assert.equal(V.formatModulPruefen(gut).kanal.zuordnung.length, 6);
  const fremd = modul('*rv', '*st', [{ fest: 'x', ziel: 'nr[*rv].@v', wenn: { pfad: 'nr[*st].id' } }]);
  assert.equal(V.formatModulPruefen(fremd).kanal.zuordnung.length, 5, 'Kern: `wenn` mit einer anderen Gruppe');
  for (const falsch of ['*RV', '*abcdefghi', '*r-v']) {
    const m = modul(falsch, '*st');
    assert.equal(pruefe(m), false, 'Schema: ' + falsch);
    // der Kern weist das ganze Modul ab: `nr[*RV]` ist kein gültiger Elementname (schreiber-xml-zielname)
    assert.equal(V.formatModulPruefen(m).gueltig, false, 'Kern: ' + falsch);
  }
});
