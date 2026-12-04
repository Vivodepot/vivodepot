'use strict';
/* Bereichsname und Gruppentitel eines fremden Bereichsmoduls werden maskiert eingesetzt.

   Ein Bereichsmodul bringt `label` (Name des Bereichs) und `clusterTitel` (Titel seiner Gruppe) mit. Beide sind Text
   aus fremder Hand und dürfen in der Seite nur als Text stehen, nie als Markup: in der Seitenleiste (Bereichsknopf und
   Gruppe), im Kartenraster des Eintragen-Tabs (Gruppentitel und Karte) und im Kopf des Bereichs. Den Gruppentitel maskiert
   schon bereichClusterTitel an der Quelle (die Gruppe trägt ihn als fertiges Markup); die Probe hält fest, dass er genau
   einmal maskiert dasteht. Den Namen maskiert jede Einsetzstelle.

   Der Einlass weist Tags und vollständige Zeichenreferenzen zurück (kein-reiner-text). Ein Name wie „Mutter &amp Kind < Vater“
   ist dort reiner Text und kommt durch; roh eingesetzt liest der Browser „&amp“ als „&“, die Person sähe einen anderen Namen,
   als das Modul trägt. Darum maskiert jede Einsetzstelle selbst, statt sich auf den Einlass zu verlassen.

   Rot-Beweis: vor dem Fix setzten renderSidebar, renderEintragenKartenraster und renderSektor diese Werte roh ein;
   die Probe fand dann die Zeichenkette unmaskiert im Markup. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
// Seit 29.11.2026 (Einlass nur geprüft) lässt die Probe das Modul signiert ein (tests/helfer/modul-signiert-einlassen.js).
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen.js');

const NAME = 'Mutter &amp Kind < Vater';
const GRUPPE = 'Gruppe &copy < Fremd';
const NAME_MASKIERT = 'Mutter &amp;amp Kind &lt; Vater';
const GRUPPE_MASKIERT = 'Gruppe &amp;copy &lt; Fremd';
const BEREICH_ID = 'hebammenwesen';
const BEREICH_MODUL = {
  modulTyp: 'bereich', sprache: 'de', moduleVersion: 1, herkunft: 'probe-maskierung',
  bereiche: { [BEREICH_ID]: { label: NAME, icon: 'folder', cluster: 'probecluster', clusterTitel: GRUPPE } },
};

async function depotMitFremdemBereich() {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  const r = await einlassenSigniert(k.V, BEREICH_MODUL);
  assert.equal(r.angenommen, true, 'Vorbedingung: das Bereichsmodul muss angenommen werden — ' + r.grund);
  k.V._bereichsModuleAusDepotAnmelden(k.V.getData());
  return k;
}

function ohneRohtext(html, wo) {
  assert.ok(!html.includes(NAME) && !html.includes(GRUPPE), wo + ': Name oder Gruppentitel aus dem Modul steht unmaskiert in der Seite');
}

test('[Maskierung·Seitenleiste] Name und Gruppentitel eines fremden Bereichs stehen als Text in der Leiste', async () => {
  const { V, document } = await depotMitFremdemBereich();
  V.betreteApp();
  V.oeffneSektor(BEREICH_ID);
  const html = document.getElementById('sidebar').innerHTML;
  assert.ok(html.includes('data-sektor="' + BEREICH_ID + '"'), 'Vorbedingung: der fremde Bereich steht in der Leiste');
  ohneRohtext(html, 'Seitenleiste');
  assert.ok(html.includes(NAME_MASKIERT), 'der Name steht maskiert da');
});

test('[Maskierung·Kartenraster] Gruppentitel und Name eines fremden Bereichs stehen als Text im Kartenraster', async () => {
  const { V } = await depotMitFremdemBereich();
  const html = V.renderEintragenKartenraster();
  assert.ok(html.includes('data-sektor="' + BEREICH_ID + '"'), 'Vorbedingung: der fremde Bereich steht im Raster');
  ohneRohtext(html, 'Kartenraster');
  assert.ok(html.includes(GRUPPE_MASKIERT) && html.includes(NAME_MASKIERT), 'Gruppentitel und Name stehen maskiert da');
});

test('[Maskierung·Bereichskopf] der Name eines fremden Bereichs steht als Text im Kopf des Bereichs', async () => {
  const { V, document } = await depotMitFremdemBereich();
  V.betreteApp();
  V.oeffneSektor(BEREICH_ID);
  const html = document.getElementById('content').innerHTML;
  ohneRohtext(html, 'Bereichskopf');
  assert.ok(html.includes('<h1>' + NAME_MASKIERT + '</h1>'), 'der Name steht maskiert in der Überschrift');
});
