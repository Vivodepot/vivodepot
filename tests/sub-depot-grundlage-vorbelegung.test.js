'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Sub-Depot aus der Liste „Kinder und Schutzbefohlene“ — die Grundlage kommt vorbelegt mit (01.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Befund NIEDRIG aus dem Bau von Vormundschaft und Notvertretung (Fassung v1008): Der Katalog
   REPRESENTATION_GROUNDS kennt seitdem die Notvertretung durch Ehegatten. Beim Anlegen eines Sub-Depots
   aus einer Zeile der Liste wurde die Grundlage aber nur für Betreuung und Vorsorgevollmacht vorbelegt; der
   Kommentar dort sagte, die Notvertretung habe keine Entsprechung im Katalog. Auch das Sorgerecht eines Kindes
   (gemeinsame oder alleinige elterliche Sorge) kam nicht mit, obwohl der Katalog die elterliche Sorge führt.

   Die Vorbelegung steht als Tabelle im Modul representation-rules (prefill). Der Klassen-Wächter
   verlangt: Jeder Wert der beiden Auswahlfelder hat entweder eine Grundlage, die im Katalog steht und wählbar
   ist, oder steht mit Grund (`mehrdeutig`, `ohne-grundlage`) dort unter `open`. Ein neuer Wert ohne Entscheidung macht rot.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const PW = 'pw';

function kinderFeld(V) {
  const sek = V.SEKTOR_BY_ID['people'];
  return sek.sektionen.flatMap((s) => s.felder || []).find((f) => f.id === 'childrenAndDependants');
}

async function vorbelegung(zeile) {
  const { V, document } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Inhaberin');
  const ref = V.personHinzufuegen({ name: 'Herbert Wredenhagen' });
  V.listenEintragHinzufuegen('people', 'childrenAndDependants', Object.assign({ person: { ref } }, zeile));
  V.flowKindSubDepotAnlegen('people', kinderFeld(V), 0);
  const m = document.getElementById('modal-inhalt').innerHTML.match(/<option value="([^"]*)" selected>/);
  return m ? m[1] : '';
}

test('[Grundlage·Vorbelegung·Rot-Beweis] Notvertretung durch Ehegatten kommt als Grundlage mit', async () => {
  assert.equal(await vorbelegung({ type: 'betreuter_erwachsener', basisOfRepresentation: 'ehegattennotvertretung' }), 'ehegattennotvertretung');
});

test('[Grundlage·Vorbelegung] gemeinsame und alleinige elterliche Sorge kommen als elterliche Sorge mit', async () => {
  assert.equal(await vorbelegung({ legalRepresentationParental: 'gemeinsam' }), 'elterliche_sorge');
  assert.equal(await vorbelegung({ legalRepresentationParental: 'allein' }), 'elterliche_sorge');
});

test('[Grundlage·Vorbelegung] „Vormundschaft / Pflegschaft“ und „andere Regelung“ bleiben leer — nichts geraten', async () => {
  assert.equal(await vorbelegung({ legalRepresentationParental: 'vormund' }), '');
  assert.equal(await vorbelegung({ legalRepresentationParental: 'andere' }), '');
});

test('[Grundlage·Vorbelegung·Klasse] jeder Wert der Auswahlfelder hat eine Grundlage aus dem Katalog oder einen Grund', () => {
  const { V } = ladeKern();
  const K = V.REPRESENTATION_GROUNDS;
  const TAB = Object.fromEntries(V.REPRESENTATION_PREFILL.map((r) => [r.field, r.grounds]));
  const OHNE = Object.fromEntries(V.REPRESENTATION_PREFILL.map((r) => [r.field, r.open]));
  assert.deepEqual(Object.keys(TAB), ['basisOfRepresentation', 'legalRepresentationParental'], 'die Vorbelegung steht im Modul, die Grundlage der Person geht vor');
  const felder = { basisOfRepresentation: V.VERTRETUNG_ART_LABEL, legalRepresentationParental: V.SORGERECHT_LABEL };
  for (const [feld, werte] of Object.entries(felder)) {
    for (const wert of Object.keys(werte)) {
      const ziel = TAB[feld] && Object.prototype.hasOwnProperty.call(TAB[feld], wert) ? TAB[feld][wert] : null;
      const grund = OHNE[feld] && Object.prototype.hasOwnProperty.call(OHNE[feld], wert) ? OHNE[feld][wert] : null;
      assert.ok(ziel || grund, feld + '=' + wert + ': weder Grundlage noch Grund');
      assert.ok(!(ziel && grund), feld + '=' + wert + ': steht in beiden Tabellen');
      if (ziel) assert.ok(K[ziel] && K[ziel].asGround, feld + '=' + wert + ' → ' + ziel + ' ist keine wählbare Grundlage im Katalog');
      if (grund) assert.ok(['mehrdeutig', 'ohne-grundlage'].includes(grund), feld + '=' + wert + ': unbekannter Grund ' + grund);
    }
  }
});
