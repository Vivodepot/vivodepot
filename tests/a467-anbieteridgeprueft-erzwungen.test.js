'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   A467 (Laufzettel Nacht 22./23.08.2026, Posten 13) — Schicht 3:
   `anbieterIdGeprueft` überlebt die Selbstauskunft nicht mehr
   ────────────────────────────────────────────────────────────────────────────
   GEMESSEN am 21.08. (Stresstest 1, [S1·6b]): ein Modul, das
   `anbieterIdGeprueft: true` über sich selbst behauptete, wurde angenommen,
   und die Behauptung stand danach unverändert im gespeicherten Slot — anders
   als `ungeprueft`/`eingelassenAm`, die `modulEinlassen` schon immer erzwang.
   „Heute folgenlos" (kein Leser im ausgelieferten Bestand), aber eine
   Behauptung, die niemand widerlegt, ist keine Prüfung.

   GEBAUT: dieselbe erzwungene Gruppe — `anbieterIdGeprueft` wird beim Einlass
   IMMER auf `false` gesetzt, unabhängig davon, was das Modul selbst behauptet.
   Nur wenn `modulEinlassen` seinen eigenen dritten Parameter (die GEPRÜFTE
   Quelle, noch ungenutzt) bekommt, wird sie auf `true` gehoben.
   ════════════════════════════════════════════════════════════════════════════ */
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

/* Seit 29.11.2026 (Einlass nur geprüft, U2-ADR-145/499 Nachtrag) weist der Knopf ein unsigniertes Modul ab. Die Selbstauskunft
   kann darum gar nicht mehr wirken; über den geprüften Weg kommt die Kennung aus dem Zertifikat, nicht aus dem Modul. */
test('[A467] eine Selbstauskunft `anbieterIdGeprueft: true` wird beim Einlass verworfen', async () => {
  const { V } = ladeKern();
  const roh = JSON.stringify({ modulTyp: 'textsatz', sprache: 'hu', moduleVersion: 1,
    texte: {}, anbieterId: 'vivodepot-gmbh', anbieterIdGeprueft: true });
  const d = V.leeresDepot();
  const r = V.modulEinlassen(roh, d);
  assert.equal(r.angenommen, false, 'unsigniert: die Behauptung hebt den Einlass nicht');
  assert.equal(r.grund, 'nur-signiert-erlaubt');
  assert.equal((d.textsatzModule || []).length, 0, 'nichts eingelassen');
  const g = V.leeresDepot();
  const rg = await einlassenSigniert(V, roh, g, { anbieterId: 'institution/a467-zertifikat' });
  assert.equal(rg.angenommen, true, rg.grund || '');
  assert.equal(g.textsatzModule[0].anbieterId, 'institution/a467-zertifikat',
    'die Kennung kommt aus dem Zertifikat, nicht aus der Selbstauskunft — Gegenprobe zu [S1·5]');
});

test('[A467] ein Modul OHNE jede Angabe wird weder unsigniert noch mit leerer Herkunft eingelassen', () => {
  /* Vor dem 29.11.2026 bekam es anbieterIdGeprueft:false. Heute gibt es den Zustand „eingelassen, ungeprüft“ über den Knopf nicht
     mehr: eine leere Herkunft zählt nicht als geprüft (V.modulEinlassen, Tor vor der erzwungenen Gruppe). */
  const { V } = ladeKern();
  const d = V.leeresDepot();
  const roh = JSON.stringify({ modulTyp: 'textsatz', sprache: 'hu', moduleVersion: 1, texte: {} });
  assert.equal(V.modulEinlassen(roh, d).grund, 'nur-signiert-erlaubt', 'unsigniert: abgewiesen');
  assert.equal(V.modulEinlassen(roh, d, '').grund, 'nur-signiert-erlaubt', 'leere Herkunft: abgewiesen');
  assert.equal(V.modulEinlassen(roh, d, '   ').grund, 'nur-signiert-erlaubt', 'nur Leerzeichen: abgewiesen');
  assert.equal((d.textsatzModule || []).length, 0);
});

test('[A467·Gegenprobe] der geprüfte Quelle-Weg (dritter Parameter) hebt die Marke weiterhin auf true', () => {
  const { V } = ladeKern();
  const d = V.leeresDepot();
  const r = V.modulEinlassen(JSON.stringify({ modulTyp: 'textsatz', sprache: 'hu', moduleVersion: 1,
    texte: {}, anbieterId: 'behauptet-sich-selbst' }), d, 'echte-kammer');
  assert.equal(r.angenommen, true);
  assert.equal(d.textsatzModule[0].anbieterId, 'echte-kammer', 'die geprüfte Kennung gewinnt über die Selbstauskunft');
  assert.equal(d.textsatzModule[0].anbieterIdGeprueft, true, 'und NUR dieser Weg darf die Marke heben');
});
