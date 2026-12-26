'use strict';
/* Befund DRUCK-BEREICHSZEILEN-OHNE-SCHUTZFILTER (HOCH, 17.12.2026): Druckte die Person ein Blatt aus der Bildschirmansicht (Strg+P),
   standen die geschützten Bereichszeilen auf dem Papier, etwa Diagnose, Allergie und Medikation beim Arzttermin. Das PDF desselben
   Blatts ließ sie weg. Das Druck-Stylesheet blendete nur Werkzeugleisten aus, und der Druckweg renderSituation(…, { druck: true })
   filterte nur die eigenen Felder des Blatts.
   Jetzt trägt am Bildschirm jede geschützte Zeile, die nicht mitgeht, das Attribut data-nur-bildschirm. Das Schutz-CSS des Kerns,
   das kein Modul überschreiben kann, blendet sie im Druck aus. Der Druckweg lässt dieselben Zeilen weg. Maßstab ist derselbe wie beim
   PDF: blattDruckFrei.
   Proben: die Regel im Schutz-CSS; die Zeichen am Bildschirm (geschützt ja, offen nein); der Druckweg ohne die geschützte Bereichszeile.
   Rot-Beweis: ohne die Regel oder ohne das Zeichen schlägt die Prüfung an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = require('../tools/lib/grundstil.js').mitGrundstil(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'));   // der Text der Stilelemente kommt aus dem Grundstil-Modul
const SIT = () => ({
  id: 'tsitd', titel: 'Test-Blatt', icon: 'star', modus: 'eigen', einfuehrung: 'Eine Probe.',
  bloecke: [
    { titel: 'Aus Ihren Bereichen', eintraege: [{ quelle: 'identity', feld: 'givenName' }, { quelle: 'identity', feld: 'familyName' }] },
    { titel: 'Für dieses Blatt', eintraege: [
      { feld: { id: 'tsitd_offen', label: 'Offen', typ: 'text' } },
      { feld: { id: 'tsitd_geheim', label: 'Geheim', typ: 'text', sensibel: true } },
    ] },
  ],
});

function schutzStil(kern) {
  const m = kern.match(/<style id="schutz-stil">([\s\S]*?)<\/style>/);
  assert.ok(m, 'Block schutz-stil nicht gefunden');
  return m[1];
}
function pruefeRegel(kern) {
  assert.match(schutzStil(kern), /@media print\s*\{\s*\[data-nur-bildschirm\]\s*\{\s*display:\s*none\s*!important;?\s*\}\s*\}/,
    'das Schutz-CSS blendet geschützte Zeilen im Druck nicht aus');
}

async function offen() {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('B');
  k.V.sektorFeldSetzen('identity', 'givenName', 'Probe-Vorname');
  k.V.sektorFeldSetzen('identity', 'familyName', 'Probe-Nachname');
  k.V.sensibelFeldSetzen('identity', 'familyName', true);   // die Person schützt den Nachnamen selbst
  k.V.situationFeldSetzen('tsitd', 'tsitd_offen', 'Probe-Offen');
  k.V.situationFeldSetzen('tsitd', 'tsitd_geheim', 'Probe-Geheim');
  return k;
}
const zeilen = (html) => [...html.matchAll(/<div ([^>]*)class="feld-zeile[^"]*"[^>]*>([\s\S]*?)(?=<div [^>]*class="feld-zeile|<\/details>|<h3|$)/g)]
  .map((m) => ({ nurBildschirm: /data-nur-bildschirm/.test(m[0].slice(0, m[0].indexOf('>'))), text: m[2] }));
function pruefeZeichen(html) {
  const z = (wert) => zeilen(html).find((r) => r.text.includes(wert));
  for (const wert of ['Probe-Nachname', 'Probe-Geheim']) {
    assert.ok(z(wert), 'Zeile mit ' + wert + ' nicht gefunden');
    assert.equal(z(wert).nurBildschirm, true, wert + ': geschützt, trägt aber kein data-nur-bildschirm');
  }
  for (const wert of ['Probe-Vorname', 'Probe-Offen']) {
    assert.ok(z(wert), 'Zeile mit ' + wert + ' nicht gefunden');
    assert.equal(z(wert).nurBildschirm, false, wert + ': offen, trägt aber data-nur-bildschirm');
  }
}

test('[Druck·Bildschirm] das Schutz-CSS des Kerns blendet geschützte Zeilen im Druck (Strg+P) aus', () => {
  pruefeRegel(KERN);
});

test('[Druck·Bildschirm] am Bildschirm trägt jede geschützte Zeile das Zeichen, jede offene nicht', async () => {
  const k = await offen();
  k.V.renderSituation(SIT());
  pruefeZeichen(k.document.getElementById('content').innerHTML);
});

test('[Druck·Weg] der Druckweg lässt die geschützte Bereichszeile weg, wie das PDF', async () => {
  const k = await offen();
  k.V.renderSituation(SIT(), { druck: true });
  const druck = k.document.getElementById('content').innerHTML;
  assert.ok(druck.includes('Probe-Vorname') && druck.includes('Probe-Offen'), 'offene Angaben stehen im Druck');
  assert.ok(!druck.includes('Probe-Nachname'), 'die geschützte Bereichszeile steht im Druck');
  assert.ok(!druck.includes('Probe-Geheim'), 'das geschützte eigene Feld steht im Druck');
  assert.ok(!JSON.stringify(k.V.situationModell(SIT())).includes('Probe-Nachname'), 'Vorbedingung: das PDF lässt sie weg');
});

test('[Druck·Bildschirm·Rot-Beweis] ohne die Regel oder ohne das Zeichen schlägt die Prüfung an', async () => {
  assert.throws(() => pruefeRegel(KERN.replace(/\[data-nur-bildschirm\]/g, '[data-anders]')));
  const k = await offen();
  k.V.renderSituation(SIT());
  const html = k.document.getElementById('content').innerHTML;
  assert.throws(() => pruefeZeichen(html.replace(/ ?data-nur-bildschirm(="[^"]*")?/g, '')));
});
