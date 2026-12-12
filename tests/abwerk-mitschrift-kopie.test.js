'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Die Ab-Werk-Mitschrift ist eine Kopie, kein Verweis (08.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Befund ABWERK-MITSCHRIFT-VERWEIS-STATT-KOPIE (HOCH): `_abWerkStrukturInsDepot`
   legte die Fächer der Mitschrift als Verweise auf die Ab-Werk-Konstanten des
   Produkts ins Depot (`dokumente`, `dokumentModule`, `situationen`, `wizards`,
   `angehoerigen`, `logikModul`, `rechtsraumModule`, … — `.slice()` kopiert nur
   die äußere Liste). Ein späterer Textsatz-Lauf (`textsatzNeuAnwenden`, der Boot,
   ein Sprachmodul aus einer Datei) schreibt diese Konstanten an Ort und Stelle um;
   damit änderte sich das Depot der Person ohne ihr Zutun, und beim nächsten
   Speichern stand die veränderte Mitschrift in der Datei. Sichtbar wurde es auf
   einem langsamen Runner an tests/sicherbarkeit-fehlerfaelle.test.js
   [Falsches Passwort]: der Boot-Lauf fiel in das Fenster zwischen „vorher“ und
   „nachher“.

   Fix an der Quelle: `_abWerkMitschriftErzeugen()` gibt eine tiefe Kopie zurück.
   Alle drei Schreiber der Mitschrift lesen dort (`_abWerkStrukturInsDepot`,
   `_abWerkMitschriftFelderNachtragen`, `_abWerkMitschriftAusLebendemTemplateFuellen`).

   KLASSE, NICHT EINZELFALL: die erste Probe sammelt jedes Objekt, das aus der
   Mitschrift des Depots erreichbar ist, und verlangt, dass keines davon aus einer
   zweiten Erzeugung oder aus einer Ab-Werk-Konstante erreichbar ist — gleich,
   welches Fach ein künftiger Schreiber hinzufügt.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'mitschrift-kopie-pw-417';

function objekte(wurzel) {
  const menge = new Set();
  const stapel = [wurzel];
  while (stapel.length) {
    const w = stapel.pop();
    if (!w || typeof w !== 'object' || menge.has(w)) continue;
    menge.add(w);
    for (const k of Object.keys(w)) stapel.push(w[k]);
  }
  return menge;
}
/* Welche Fächer der Mitschrift teilen ein Objekt mit einer der Quellen? [[fach, anzahl], …] */
function geteilteFaecher(mitschrift, quellen) {
  const fremd = new Set();
  for (const q of quellen) for (const o of objekte(q)) fremd.add(o);
  const raus = [];
  for (const fach of Object.keys(mitschrift)) {
    let n = 0;
    for (const o of objekte(mitschrift[fach])) if (fremd.has(o)) n++;
    if (n) raus.push([fach, n]);
  }
  return raus;
}
const quellenVon = (V) => [V._abWerkMitschriftErzeugen()].concat(abWerkKonstanten(V));

test('[Mitschrift·Kopie·Klasse] die Mitschrift eines neuen Depots teilt kein Objekt mit dem Produkt', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const ms = V.getData().abWerkMitschrift;
  assert.ok(ms && typeof ms === 'object' && ms.dokumente, 'Vorlauf: die Mitschrift trägt das Fach dokumente');
  assert.deepEqual(geteilteFaecher(ms, quellenVon(V)), [], 'kein Fach der Mitschrift verweist auf ein Objekt des Produkts');
});

test('[Mitschrift·Kopie·Klasse] zwei Erzeugungen der Mitschrift teilen kein Objekt — jeder Schreiber bekommt eine eigene Kopie', () => {
  const { V } = ladeKern();
  const a = V._abWerkMitschriftErzeugen();
  assert.deepEqual(geteilteFaecher(a, [V._abWerkMitschriftErzeugen(), V.KI_KORPUS]), []);
});

/* Jede Ab-Werk-Konstante, die der Kern nach außen gibt, und der KI-Korpus: ein Textsatz-Lauf, ein Sprachmodul oder der Boot
   schreiben sie an Ort und Stelle um. Die Probe macht dasselbe mit einer Marke an jedem erreichbaren Objekt. */
const abWerkKonstanten = (V) => Object.keys(V).filter((k) => /^AB_WERK_/.test(k) && V[k] && typeof V[k] === 'object').map((k) => V[k]).concat([V.KI_KORPUS]);
const MARKE = '__vonAussenGeaendert';

test('[Mitschrift·Kopie·Klasse] ändern sich die Ab-Werk-Konstanten nach dem Anlegen, bleibt die Mitschrift des Depots, wie sie war', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const vorher = JSON.stringify(V.getData().abWerkMitschrift);
  let markiert = 0;
  for (const q of abWerkKonstanten(V)) {
    for (const o of objekte(q)) {
      if (Array.isArray(o)) continue;
      try { o[MARKE] = true; markiert++; } catch (_) { /* eingefroren: kann sich auch nicht ändern */ }
    }
  }
  assert.ok(markiert > 0, 'Vorlauf: die Ab-Werk-Konstanten tragen Objekte');
  const nachher = JSON.stringify(V.getData().abWerkMitschrift);
  assert.ok(!nachher.includes(MARKE), 'keine Änderung an einer Ab-Werk-Konstante erreicht die Mitschrift');
  assert.equal(nachher, vorher);
});

test('[Mitschrift·Kopie·Rot-Beweis] ein Verweis auf eine Ab-Werk-Konstante in der Mitschrift wird gefunden', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const ms = Object.assign({}, V.getData().abWerkMitschrift, { dokumente: V.KI_KORPUS });
  const geteilt = geteilteFaecher(ms, quellenVon(V));
  assert.ok(geteilt.some(([fach, n]) => fach === 'dokumente' && n > 0), 'der Sucher sieht den gesetzten Verweis: ' + JSON.stringify(geteilt));
});
