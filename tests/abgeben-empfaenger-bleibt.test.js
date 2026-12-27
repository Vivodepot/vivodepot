'use strict';
/* Befund ABGEBEN-EMPFAENGER-GEHT-VERLOREN (23.12.2026): Wer beim Abgeben eines Sub-Depots den vorgeschlagenen Empfänger ändert, findet
   genau diesen Namen im Eintrag und in der Geschichte. Der zweite Dialog hat das Feld nicht mehr; vorher stand dort der Name der Inhaberin.
   Das Feld gibt es hier wie im Browser nur, solange der Dialog offen ist, der es trägt. Alle Personen sind erfunden.
   Rot-Beweis: liest `vollziehen` das Feld erst im zweiten Dialog, steht die Inhaberin als Empfängerin. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const UUID = 'e9146357-aaaa-4bbb-8ccc-1234567890ab', NAME = 'Hilde Beispiel', HEIM = 'Heim „Lindenhof“ & Söhne';

async function dialog() {
  const { V, document: dok } = ladeKern();
  await V.depotAnlegen('abgeben-empfaenger-2026');
  V.akteurSelbstErklaeren('Ida Inhaberin');
  V.getData().verwalteteDepots = [{ depotUUID: UUID, bezeichnung: 'Depot Hilde', inhaberin: NAME, verwaltungsTyp: 'verwaltet', status: 'aktiv',
    verselbststaendigungMoeglich: false, delegationsGeschichte: [], umschlag: {} }];
  const lage = { offen: null, feld: null };
  const echt = dok.getElementById.bind(dok);
  dok.getElementById = (id) => (id === 'aus-empf' ? lage.feld : echt(id));
  V.ui.modal = (o) => {
    lage.offen = o;
    const m = /<input id="aus-empf"[^>]*value="([^"]*)"/.exec(o.koerperHTML);
    lage.feld = m ? { value: m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&') } : null;
  };
  const zu = () => { lage.offen = null; lage.feld = null; };
  V.flowSubDepotAushaengen(UUID);
  const eintrag = () => V.getData().verwalteteDepots.find((e) => e.depotUUID === UUID);
  const steht = (wer) => {
    const e = eintrag(), g = e.delegationsGeschichte[e.delegationsGeschichte.length - 1];
    assert.equal(e.empfaenger, wer);
    assert.ok(JSON.stringify(g).includes(JSON.stringify(wer).slice(1, -1)), 'die Geschichte nennt den Empfänger');
  };
  return { V, lage, zu, steht, abgeben: () => lage.offen.zweitAktion.handler(zu), bestaetigen: () => lage.offen.onPrimaer(zu) };
}

test('[Abgeben·Empfänger] der geänderte Empfänger steht im Eintrag und in der Geschichte', async () => {
  const d = await dialog();
  assert.equal(d.lage.feld.value, NAME, 'Vorbedingung: vorgeschlagen ist die Inhaberin');
  d.lage.feld.value = HEIM;
  d.abgeben();
  assert.equal(d.lage.feld, null, 'Vorbedingung: der zweite Dialog hat kein Feld');
  d.bestaetigen();
  d.steht(HEIM);
});
test('[Abgeben·Empfänger·Zurück] „Zurück“ zeigt den geänderten Empfänger wieder, danach geht er mit', async () => {
  const d = await dialog();
  d.lage.feld.value = HEIM;
  d.abgeben();
  d.abgeben();   // im zweiten Dialog ist die Zweitaktion „Zurück“
  assert.equal(d.lage.feld.value, HEIM);
  d.abgeben(); d.bestaetigen();
  d.steht(HEIM);
});
test('[Abgeben·Empfänger·Gegenprobe] unverändert, geleert und beim Beiseitelegen bleibt es wie bisher', async () => {
  for (const [eingabe, wer] of [[null, NAME], ['', NAME]]) {
    const d = await dialog();
    if (eingabe !== null) d.lage.feld.value = eingabe;
    d.abgeben(); d.bestaetigen(); d.steht(wer);
  }
  const b = await dialog();
  b.lage.feld.value = HEIM;
  b.bestaetigen();   // im ersten Dialog ist der Primärknopf „beiseitelegen“
  b.steht(HEIM);
});
