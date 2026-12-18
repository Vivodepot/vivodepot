'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Ein fremder Namensraum kommt auch nicht über ein Attribut `@xmlns` in die Datei (U2-ADR-465)
   ────────────────────────────────────────────────────────────────────────
   Ein selbst angedocktes Format-Modul ohne Signatur bekommt keinen Kanal, wenn es einen fremden Namensraum in `namensraum`,
   `namensraeume`, `schemaUri` oder `standard.register` nennt (Befund FORMAT-NAMENSRAUM-AUS-SELBSTAUSKUNFT). Ein Ziel darf
   aber auf `@name` enden, und `fest` schreibt jeden Text. Gehalten wird: Ein Ziel mit der Stufe `@xmlns` oder `@xmlns:…`
   schreibt keinen fremden Namensraum an dem Tor vorbei, weder über `fest` noch über ein Depotfeld.
   Gegen den Kanon vom 17.12.2026 gefahren: beide Angriffe waren dort schon abgewiesen (kein Befund); die Probe hält das fest,
   die Positivkontrolle zeigt, dass sie nicht jedes Attribut abweist.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const FREMD = 'urn:xoev-de:xunternehmen:standard:generischeantragsnachricht_1.0';

function modul(zuordnungExtra) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-namensraum-attribut', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Namensraum', wurzel: 'antrag',
    zuordnung: [{ feld: 'familyName', ziel: 'person.name' }].concat(zuordnungExtra),
  };
}

async function depot() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  V.sektorFeldSetzen('identity', 'city', FREMD);
  return V;
}

function ausgabe(V, m) {
  const kanal = V.formatModulZuExportKanal(m);
  if (!kanal) return null;
  return kanal.baue({ _antragGruende: [], _unabgebildet: [] });
}

test('[Format·Namensraum·Attribut] Vorbedingung: der fremde Namensraum direkt am Modul bekommt ohne Signatur keinen Kanal', async () => {
  const V = await depot();
  assert.equal(V.formatModulZuExportKanal(Object.assign(modul([]), { namensraum: FREMD })), null);
});

test('[Format·Namensraum·Attribut] `fest` an `@xmlns` schreibt keinen fremden Namensraum', async () => {
  const V = await depot();
  for (const ziel of ['person.@xmlns', '@xmlns', 'person.@xmlns:x']) {
    const xml = ausgabe(V, modul([{ fest: FREMD, ziel }]));
    assert.ok(xml === null || !String(xml).includes(FREMD), ziel + ': ' + xml);
  }
});

test('[Format·Namensraum·Attribut] ein Depotfeld an `@xmlns` schreibt keinen fremden Namensraum', async () => {
  const V = await depot();
  const xml = ausgabe(V, modul([{ feld: 'city', ziel: 'person.@xmlns' }]));
  assert.ok(xml === null || !String(xml).includes(FREMD), String(xml));
});

test('[Format·Namensraum·Attribut·Positivkontrolle] gewöhnliche Attribute bleiben möglich', async () => {
  const V = await depot();
  const xml = ausgabe(V, modul([{ fest: '1.0', ziel: 'person.@listVersionID' }]));
  assert.match(String(xml), /listVersionID="1\.0"/);
});
