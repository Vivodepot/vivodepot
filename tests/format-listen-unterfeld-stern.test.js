'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Ein Unterfeld einer Liste in der Ausgabe im Standard (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Manche Angaben stehen im Depot als Zeilen einer Liste (Rentenversicherungsnummern, Konten, Steuernummern). Ein Format-Modul
   nennt sie mit dem Listen-Selektor `liste:<liste>:<typ>:<unterfeld>`; `*` als Typ meint jede Zeile. Gehalten wird:
   · zwei Zeilen geben an `name[*]` zwei Wiederholungen; ein fester Wert an `[*]` steht in jeder;
   · eine Zeile gibt eine Wiederholung; ohne Zeile steht nichts, auch kein fester Wert an `[*]`;
   · das Tor des Unterfelds gilt: ein sensibles Unterfeld nur mit Freigabe;
   · Rot-Beweis: die übrigen Wege lesen den Selektor wie bisher nicht, und ein Typ, den keine Zeile trägt, liest nichts.
   Die Angaben sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const SEL = 'liste:pensionInsuranceNumbers:*:pensionInsuranceNumber';
function modul(feld) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-listen-unterfeld', richtung: 'export', schreiber: 'xml@1',
    sektor: 'socialInsurance', label: 'Probe Listen-Unterfeld', wurzel: 'antrag',
    zuordnung: [{ feld: feld || SEL, ziel: 'rv[*].nummer' }, { fest: 'DRV', ziel: 'rv[*].@art' }],
  };
}
async function depot(nummern) {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  for (const n of nummern) V.listenEintragHinzufuegen('socialInsurance', 'pensionInsuranceNumbers', { system: 'DRV', pensionInsuranceNumber: n });
  return V;
}
const bauen = (V, o, feld) => {
  const kanal = V.formatModulZuExportKanal(modul(feld));
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  return kanal.baue(Object.assign({ _antragGruende: [], _unabgebildet: [] }, o || {}));
};

test('[Format·Listen-Unterfeld] zwei Zeilen geben zwei Wiederholungen, der feste Wert steht in jeder', async () => {
  const V = await depot(['12 010180 M 001', '65 150770 F 002']);
  assert.match(bauen(V, { sensibel: true }),
    /<rv art="DRV"><nummer>12 010180 M 001<\/nummer><\/rv><rv art="DRV"><nummer>65 150770 F 002<\/nummer><\/rv>/);
});

test('[Format·Listen-Unterfeld] eine Zeile gibt eine Wiederholung; ohne Zeile steht nichts, auch kein fester Wert', async () => {
  const eine = await depot(['12 010180 M 001']);
  const xml = bauen(eine, { sensibel: true });
  assert.equal((xml.match(/<rv /g) || []).length, 1);
  assert.match(xml, /<rv art="DRV"><nummer>12 010180 M 001<\/nummer><\/rv>/);
  const keine = await depot([]);
  const kanal = keine.formatModulZuExportKanal(modul());
  const leer = kanal ? kanal.baue({ sensibel: true, _antragGruende: [], _unabgebildet: [] }) : null;
  assert.doesNotMatch(String(leer), /<rv/, 'ohne Zeile kein Element, auch nicht mit dem festen Wert');
});

test('[Format·Listen-Unterfeld] ein sensibles Unterfeld geht nur mit Freigabe hinaus', async () => {
  const V = await depot(['12 010180 M 001']);
  assert.doesNotMatch(String(bauen(V, {})), /12 010180 M 001/);
});

test('[Format·Listen-Unterfeld·Rot-Beweis] die übrigen Wege lesen den Selektor nicht; ein Typ ohne Zeile liest nichts', async () => {
  const V = await depot(['12 010180 M 001']);
  assert.deepEqual(V.baueAusMapping('socialInsurance', [{ feld: SEL, ziel: 'x' }], { sensibel: true }), {}, 'ohne `listenwerte` wie bisher');
  assert.deepEqual(V.baueAusMapping('socialInsurance', [{ feld: SEL, ziel: 'x', listenwerte: true }], { sensibel: true }), { x: ['12 010180 M 001'] });
  assert.equal(V.listenZeilenWaehlen('socialInsurance', 'pensionInsuranceNumbers', 'living-will').length, 0);
  assert.doesNotMatch(String(bauen(V, { sensibel: true }, 'liste:pensionInsuranceNumbers:living-will:pensionInsuranceNumber')), /12 010180 M 001/);
});
