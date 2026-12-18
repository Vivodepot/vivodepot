'use strict';
/* PLAN-AUSGABE: ATTRIBUTE, AUSWEICHFELD UND AUSGABEWERTE IN DER AUSGABE-VORLAGE (18.12.2026)
   Generische Stücke des Vorlagen-Motors, gelesen aus einem erfundenen Format-Modul (tests/helfer/plan-probe-modul.js):
     [Plan·Attr]          `@attr` wird zu Attributen im Baum; die eine Schreibstelle maskiert jeden Wert (Bedingung Krypto K5)
     [Plan·Attr·Einlass]  Namen in XML-Form ohne Doppelpunkt, ohne xml/xmlns, ohne __proto__; kein Objekt, kein |xml; höchstens 50 (K3)
     [Plan·Ausweichfeld]  `|passt:<g>` und `|ueber:<g>`: ein kurzer Wert ins eine, ein langer ins andere Attribut, nie gekürzt
     [Plan·Grenze·Einlass] eine Grenze, die das Modul nicht führt, weist das Modul ab (K7)
     [Plan·Ausgabewerte]  Zeichenersatz; ein zu langer Wert oder ein Zeichen ohne Ersatz: keine Datei, der Grund nennt Eintrag und Feld,
                          nicht den Wert (K7)
   Rot-Beweise: je Regel ein Modul oder ein Wert, der anders ausgehen muss. Personen und Werte sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const MODUL = require('./helfer/plan-probe-modul.js').planProbeBasis();
const kopie = (x) => JSON.parse(JSON.stringify(x));

async function lauf(chips, modul) {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  k.V.sektorFeldSetzen('health', 'medicationOngoing', chips);
  const g = k.V.formatModulPruefen(modul || MODUL);
  assert.equal(g.gueltig, true, 'Probe-Modul gültig: ' + g.grund);
  const gruende = [];
  const aus = k.V.bereichAusgabe(g.kanal, { sensibel: true, _ausgabeGruende: gruende });
  return { V: k.V, aus, gruende };
}

test('[Plan·Attr] @attr wird zu Attributen; die Schreibstelle maskiert jeden Wert', async () => {
  const { V, aus } = await lauf([{ text: 'A<B&"C', dosis: '1-0-1' }]);
  assert.equal(aus.PL['@v'], '7');
  assert.deepEqual(aus.PL.E, [{ '@a': 'A<B&"C', '@t': '1-0-1' }]);
  const xml = V._xmlElementSchreiben('PL', aus.PL, null);
  assert.equal(xml, '<PL v="7"><E a="A&lt;B&amp;&quot;C" t="1-0-1"/></PL>');
});

test('[Plan·Ausweichfeld] ein kurzer Wert geht ins eine, ein langer ins andere Attribut, nie gekürzt', async () => {
  const lang = 'jeden zweiten Tag eine';
  const { aus } = await lauf([{ text: 'Eins', dosis: '1-0-0' }, { text: 'Zwei', dosis: lang }]);
  assert.deepEqual(aus.PL.E[0], { '@a': 'Eins', '@t': '1-0-0' });
  assert.deepEqual(aus.PL.E[1], { '@a': 'Zwei', '@x': lang }, 'Rot-Beweis: über der Grenze t steht der ganze Text in x');
});

test('[Plan·Attr·Einlass] unzulässige Namen und Werte weisen das Modul ab', () => {
  const { V } = ladeKern();
  const mit = (attr) => { const m = kopie(MODUL); m.ausgabe.vorlage.PL['@attr'] = attr; return V.formatModulPruefen(m); };
  assert.equal(mit({ v: '7' }).gueltig, true, 'Gegenprobe');
  for (const [fall, attr] of [
    ['xmlns', { xmlns: 'urn:x' }], ['xml-Vorsilbe', { xmlLang: 'de' }], ['Doppelpunkt', { 'a:b': '1' }],
    ['__proto__', JSON.parse('{"__proto__":"1"}')], ['constructor', { constructor: '1' }], ['Objekt als Wert', { v: { w: '1' } }],
    ['null als Wert', { v: null }], ['|xml', { v: '{{jetzt|xml}}' }], ['leer', {}],
    ['zu viele', Object.fromEntries(Array.from({ length: 51 }, (_, i) => ['n' + i, '1']))],
  ]) assert.equal(mit(attr).gueltig, false, fall);
});

test('[Plan·Grenze·Einlass] eine Grenze, die das Modul nicht führt, weist das Modul ab', () => {
  const { V } = ladeKern();
  const m = kopie(MODUL);
  m.ausgabe.vorlage.PL.E[0]['@attr'].t = '{{e.angaben.dosis|passt:zz}}';
  const g = V.formatModulPruefen(m);
  assert.equal(g.gueltig, false);
  assert.equal(g.grund, 'ausgabe-grenze');
});

test('[Plan·Ausgabewerte] Zeichenersatz wirkt; ein zu langer Wert ergibt keine Datei, der Grund nennt Eintrag und Feld, nicht den Wert', async () => {
  const ok = await lauf([{ text: 'Preis in €', dosis: '1' }]);
  assert.equal(ok.aus.PL.E[0]['@a'], 'Preis in EUR');
  const zuLang = 'Ein sehr langer Name';
  const r = await lauf([{ text: 'Kurz', dosis: '1' }, { text: zuLang, dosis: '1' }]);
  assert.equal(r.aus, null, 'keine Datei');
  assert.deepEqual(r.gruende, [{ grund: 'ausgabewerte', fehler: [{ ziel: 'PL.E.@a', name: 'a', art: 'laenge', eintrag: 2 }] }]);
  assert.ok(!JSON.stringify(r.gruende).includes(zuLang), 'der Wert steht nicht im Grund');
  const z = await lauf([{ text: 'Omega Ω', dosis: '1' }]);
  assert.equal(z.aus, null);
  assert.equal(z.gruende[0].fehler[0].art, 'zeichen');
});
