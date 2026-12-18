'use strict';
/* Währung im Studio: die Vorlage notariat des Produktmoduls (Gegenlesung 04.10.2026, Abnahme (1)).
   Prüft den Wortlaut der Studio-Produktmodule (zurückgehalten, ZURUECK_INHALTE) und läuft darum nur privat
   (tests/helfer/nur-privat.js, Grund VORLAGEN). Das erfundene Gegenstück steht in der öffentlichen Probe daneben und liest
   tests/fixtures/studio-module/ über den Modulweg der Anwendung. */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);
const assert = require('node:assert/strict');

/* ── Studio bei fehlender Währung (Gegenlesung, 04.10.2026, Abnahme (1)) ──
   Die Vorlage `notariat` nennt im Feldnamen keine Währung; der Betrag trägt seinen Code allein über codeSystem ISO 4217 und
   codeWerte aus der mitgelieferten Liste. Ohne codeWerte gibt es keinen Code — nie still EUR. */
test('[Währung·Studio] „Vermögenswert“ nennt keine Währung im Namen; der Code kommt nur aus der Liste ISO 4217', () => {
  const { ladeGenerator } = require('./load-generator.js');
  const { V } = ladeGenerator(require('./helfer/studio-produkt-module.js').produkt());
  const felder = Object.values(V.BEISPIEL_TEMPLATES).flatMap((t) => (t && t.felder) || []);
  const betrag = felder.filter((f) => /^Vermögenswert/.test(f.feldname));
  assert.equal(betrag.length, 1, 'Vorbedingung: das Feld steht in genau einer Vorlage');
  const f = betrag[0];
  assert.ok(!/\b[A-Z]{3}\b|€/.test(f.feldname), 'der Feldname nennt eine Währung: ' + f.feldname);
  assert.equal(f.codeSystem, 'urn:iso:std:iso:4217');
  const liste = new Set(V.VD_CODE_LISTEN.iso4217.daten.map((e) => e.code));
  const nichtInListe = (codes) => [...codes].filter((c) => !liste.has(c.code)).map((c) => String(c.code));   // Array aus dem Generator-Kontext: neu anlegen
  assert.deepEqual(nichtInListe(f.codeWerte), []);
  assert.deepEqual(nichtInListe([{ code: 'XXX' }]), ['XXX'], 'Rot-Beweis: ein Code außerhalb der Liste fällt auf');
  for (const andere of felder.filter((x) => x !== f)) assert.ok(!/\((EUR|USD|GBP|CHF)\)/.test(andere.feldname), 'Währung im Feldnamen: ' + andere.feldname);
});
