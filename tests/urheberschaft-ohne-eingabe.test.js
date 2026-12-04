'use strict';
/* URHEBERSCHAFT-AENDERT-SICH-OHNE-EINGABE (19.11.2026, HOCH): Sichern ohne Eingabe darf keinen Herkunftsstempel schreiben.
   Gemessen am Kern: ein Sichern ohne Eingabe hängte an Felder einen Stempel „manuell“, als hätte die Person sie eingetragen.
   Zwei Ursachen im Faltweg (_faltContainer), beide hier gehalten:
   (1) Ein Feld mit Marke `laeuftAb` oder `giltAb` zeigt seinen Wert über feldRohwert: zuerst den Gültigkeitsort, sonst einen noch
       nicht umgezogenen Bestandswert im Bereich. Der Vergleich las nur den Gültigkeitsort. Der Bestandswert galt darum als geändert,
       zog um und bekam einen Stempel.
   (2) Ein Verweisfeld wird als {ref, override} gespeichert. Ein gespeicherter Verweis ohne `override` galt beim Vergleich mit dem
       leeren Textfeld als geändert.
   Die Testumgebung des Kerns trägt keine Eingaben im DOM; die Probe reicht darum einen Behälter mit den Eingaben, wie das Feld sie
   zeigt, direkt an _faltContainer. Den Weg durch die Oberfläche über alle Bereiche, Situationen und Lebenslagen hält
   die Browser-Probe „[Bearbeiten ohne Änderung·Herkunft]“.
   ROT-BEWEIS: am Stand vor dem Fix bekommen beide Felder beim Sichern ohne Eingabe einen Stempel. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'urheberschaft-ohne-eingabe-probe';
const VORRAT = { sektor: 'emergencyPreparedness', feld: 'drinkingWaterSupplyCheckShelf', wert: '2027-05-01' };
const KASSE = { sektor: 'health', feld: 'healthInsurance', ref: '3f1c2a7e-1b2c-4d5e-8f90-123456789abc' };

/* Ein Eingabeelement, wie der Faltweg es liest: Attribute, Wert, kein Listeneintrag drumherum. */
function element(attrs, value) {
  return { value, getAttribute: (n) => (Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
    hasAttribute: (n) => Object.prototype.hasOwnProperty.call(attrs, n), closest: () => null,
    setAttribute: () => {}, removeAttribute: () => {} };
}
/* Ein Behälter mit genau diesen Elementen. Gesucht wird nach dem Attributnamen, bei [name="wert"] auch nach dem Wert. */
function behaelter(els) {
  const passt = (el, sel) => {
    const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel);
    if (!m || !el.hasAttribute(m[1])) return false;
    return m[2] === undefined || el.getAttribute(m[1]) === m[2];
  };
  return { querySelectorAll: (sel) => els.filter((el) => passt(el, sel)), querySelector: (sel) => els.find((el) => passt(el, sel)) || null };
}

async function depot() {
  const { V } = ladeKern({ zusatzBindungen: ['_faltContainer', 'feldHatMarke', 'feldRohwert'] });
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Lena');
  return V;
}
const falten = (V, sektor, els) =>
  V.__zusatz._faltContainer(behaelter(els), V.getData().sektoren[sektor] || {}, (neu) => V.kernAPI.schreibBereich(sektor, neu), sektor);
const alleStempel = (V) => JSON.stringify(V.getData().urheberschaft || {});

test('[Herkunft·ohne Eingabe] ein Bestandswert in einem Feld mit Ablaufdatum bekommt beim Sichern ohne Eingabe keinen Stempel', async () => {
  const V = await depot();
  assert.equal(V.__zusatz.feldHatMarke(VORRAT.sektor, VORRAT.feld, 'laeuftAb'), true, 'Vorbedingung: das Feld trägt die Marke laeuftAb');
  V.getData().sektoren[VORRAT.sektor] = Object.assign({}, V.getData().sektoren[VORRAT.sektor], { [VORRAT.feld]: VORRAT.wert });
  assert.equal(V.__zusatz.feldRohwert(VORRAT.sektor, VORRAT.feld), VORRAT.wert, 'Vorbedingung: das Feld zeigt den Bestandswert');
  const vorher = alleStempel(V);
  const geaendert = falten(V, VORRAT.sektor, [element({ 'data-edit': VORRAT.feld, 'data-typ': 'datum' }, VORRAT.wert)]);
  assert.deepEqual(geaendert, [], 'nichts gilt als geändert');
  assert.equal(alleStempel(V), vorher, 'die Herkunft bleibt, wie sie war');
  assert.equal(V.__zusatz.feldRohwert(VORRAT.sektor, VORRAT.feld), VORRAT.wert, 'der Wert bleibt lesbar');
});

test('[Herkunft·ohne Eingabe] ein gespeicherter Verweis ohne Freitext bekommt beim Sichern ohne Eingabe keinen Stempel', async () => {
  const V = await depot();
  V.getData().sektoren[KASSE.sektor] = Object.assign({}, V.getData().sektoren[KASSE.sektor], { [KASSE.feld]: { ref: KASSE.ref } });
  const vorher = alleStempel(V);
  const geaendert = falten(V, KASSE.sektor, [element({ 'data-edit-ref': KASSE.feld }, KASSE.ref), element({ 'data-edit-override': KASSE.feld }, '')]);
  assert.deepEqual(geaendert, [], 'nichts gilt als geändert');
  assert.equal(alleStempel(V), vorher, 'die Herkunft bleibt, wie sie war');
  assert.equal(V.getData().sektoren[KASSE.sektor][KASSE.feld].ref, KASSE.ref, 'der Verweis bleibt');
});

/* Gegenprobe: eine echte Eingabe bekommt weiter genau ihren Stempel. Ohne sie bliebe die Probe auch grün, wenn der Faltweg gar
   nicht mehr stempelte. */
test('[Herkunft·mit Eingabe] eine echte Änderung bekommt weiter ihren Stempel, in beiden Feldarten', async () => {
  const V = await depot();
  V.getData().sektoren[VORRAT.sektor] = Object.assign({}, V.getData().sektoren[VORRAT.sektor], { [VORRAT.feld]: VORRAT.wert });
  V.getData().sektoren[KASSE.sektor] = Object.assign({}, V.getData().sektoren[KASSE.sektor], { [KASSE.feld]: { ref: KASSE.ref } });
  const vorher = alleStempel(V);
  assert.deepEqual(falten(V, VORRAT.sektor, [element({ 'data-edit': VORRAT.feld, 'data-typ': 'datum' }, '2027-06-01')]), [VORRAT.feld]);
  assert.deepEqual(falten(V, KASSE.sektor, [element({ 'data-edit-ref': KASSE.feld }, KASSE.ref), element({ 'data-edit-override': KASSE.feld }, 'AOK Nordost')]), [KASSE.feld]);
  assert.notEqual(alleStempel(V), vorher, 'die Herkunft hat neue Einträge');
  assert.equal(V.__zusatz.feldRohwert(VORRAT.sektor, VORRAT.feld), '2027-06-01');
});
