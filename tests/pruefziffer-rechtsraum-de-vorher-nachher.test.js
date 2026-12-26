'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Prüfziffer-Meldung beim Eintragen: der Umzug ins Rechtsraum-Modul DE ändert nichts (Nachtrag 18.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Bis zum 18.12.2026 rechnete der Kern Steuer-Identifikationsnummer, Krankenversichertennummer und Versicherungsnummer der
   Rentenversicherung selbst. Seither beschreibt das Rechtsraum-Modul DE Verfahren und Felder (`kennungsformen.*.melden`), der
   Kern rechnet mit allgemeinen Bausteinen. Gehalten wird:
   · vorher gegen nachher: jeder Wert der Tabelle meldet genau dann, wenn die Kernfunktionen vor dem Umzug gemeldet hätten
     (tests/fixtures/pruefziffer-vorher-nachher.json, erfundene Werte);
   · ab Werk ohne Lücke: jedes Produkt mit dem Rechtsraum-Modul DE meldet einen ungültigen Wert an allen drei Feldern weiter —
     prüfen, sagen, nicht sperren;
   · Rot-Beweis: ein Produkt ohne Rechtsraum-Modul sagt an diesen Feldern nichts; die IBAN prüft der Kern weiter.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { PRODUKTE, RECHTSRAUM_DE_PFAD } = require('../tools/lib/vier-produkte.js');
const TABELLE = require('./fixtures/pruefziffer-vorher-nachher.json').werte;

const ORT = Object.freeze({
  steuerid: ['finance', 'taxIdsTaxNumbers', 'taxNumber'],
  kvnr: ['health', 'insuranceNumber', null],
  rvnr: ['socialInsurance', 'pensionInsuranceNumbers', 'pensionInsuranceNumber'],
});
const IBAN_DREHER = 'DE89370400440532010300';
// je Art der erste Wert der Tabelle, der vorher meldete
const UNGUELTIG = Object.freeze(Object.fromEntries(Object.keys(ORT).map((art) => [art, TABELLE[art].find(([, meldet]) => meldet)[0]])));

test('[Prüfziffer·vorher-nachher] jeder Wert meldet wie vor dem Umzug ins Modul', () => {
  const { V } = ladeKern();
  assert.deepEqual(Object.keys(TABELLE).sort(), Object.keys(ORT).sort());
  for (const art of Object.keys(ORT)) {
    const [sektor, feld, unterfeld] = ORT[art];
    assert.ok(TABELLE[art].some(([, m]) => m) && TABELLE[art].some(([, m]) => !m), art + ': die Tabelle trägt beide Ausgänge');
    for (const [wert, meldet] of TABELLE[art]) {
      const h = V.pruefzifferHinweis(sektor, feld, wert, unterfeld);
      assert.equal(!!h, meldet, art + ' ' + JSON.stringify(wert));
      if (h) assert.equal(h.art, art);
    }
  }
});

const MIT_DE = PRODUKTE.filter((p) => p.modulPfade.some((m) => path.resolve(m) === path.resolve(RECHTSRAUM_DE_PFAD)));

test('[Prüfziffer·ab Werk] es gibt Produkte mit dem Rechtsraum-Modul DE', () => {
  assert.ok(MIT_DE.length >= 1, 'sonst prüfte die nächste Probe nichts');
});

for (const produkt of MIT_DE) {
  test('[Prüfziffer·ab Werk] ' + produkt.slug + ': ein ungültiger Wert wird an allen drei Feldern weiter gemeldet', () => {
    const { V } = ladeKern({ produkt: produkt.slug });
    for (const art of Object.keys(ORT)) {
      const [sektor, feld, unterfeld] = ORT[art];
      const h = V.pruefzifferHinweis(sektor, feld, UNGUELTIG[art], unterfeld);
      assert.ok(h, produkt.slug + ' ' + art + ': die falsche Prüfziffer fällt beim Eintragen auf');
      assert.equal(h.art, art);
    }
  });
}

test('[Prüfziffer·ab Werk·Rot-Beweis] ein Produkt ohne Rechtsraum-Modul sagt an diesen Feldern nichts', () => {
  const { V } = ladeKern({ rechtsraumModule: [] });
  for (const art of Object.keys(ORT)) {
    const [sektor, feld, unterfeld] = ORT[art];
    assert.equal(V.pruefzifferHinweis(sektor, feld, UNGUELTIG[art], unterfeld), null, art);
  }
  // Seit 23.12.2026 nennt auch bei der IBAN (ISO 13616) das Modul das Feld; der Kern bringt nur das Rechenverfahren mit.
  assert.equal(V.pruefzifferHinweis('finance', 'accounts', IBAN_DREHER, 'iban'), null, 'ohne Modul auch die IBAN nicht');
  assert.ok(ladeKern().V.pruefzifferHinweis('finance', 'accounts', IBAN_DREHER, 'iban'), 'mit dem DE-Modul meldet dasselbe Produkt den Dreher');
});
