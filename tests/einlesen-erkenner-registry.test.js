'use strict';
/* Erkenner-Registry an der einen Einlesestelle (30.11.2026, Auftrag „Einbettung Leseseite“). Jedes Format, das eine Datei oder ein
   in eine PDF eingebetteter Anhang tragen kann, ist ein Eintrag der Format-Registry: erkennen(text), dazu parse(text) für die
   Feld-Vorschau oder einlesen(kontext) für einen eigenen Weg (Ablage, Abgleich). Die Einlesestelle selbst kennt kein Format.
   Rot-Beweis: auf c1432b0c4 verzweigten importAutoDatei und flowImportDatei über die Kennzeichen autoritativDoc und xpsAbgleich;
   dort ist [Erkenner-Registry·Einlesestelle] rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
function rumpf(kopf) {
  const a = KERN.indexOf(kopf);
  assert.ok(a >= 0, kopf + ' steht da');
  const b = KERN.indexOf('\n}\n', a);
  return KERN.slice(a, b);
}

test('[Erkenner-Registry·Einlesestelle] beide Datei-Wege fragen den Eintrag, nicht ein Format-Kennzeichen', () => {
  for (const kopf of ['async function importAutoDatei(', 'function flowImportDatei(']) {
    const r = rumpf(kopf);
    assert.match(r, /_einlesenUeberEintrag\(/, kopf + ': der Eintrag bestimmt den Weg');
    // Verzweigt wird nicht mehr an einem Kennzeichen (die Anzeige des Yellow Button darf es weiter lesen).
    assert.doesNotMatch(r, /if \([^)]*\.(autoritativDoc|xpsAbgleich)\) \{[^}]*return;/, kopf + ': kein Format-Sonderfall an der Einlesestelle');
  }
});

test('[Erkenner-Registry·Einträge] jeder Eintrag mit eigenem Weg trägt einlesen, jeder andere parse', () => {
  const { V } = ladeKern();
  for (const f of V.formatListe('import')) {
    if (f.autoritativDoc || f.xpsAbgleich) assert.equal(typeof f.einlesen, 'function', f.id + ': einlesen');
    else if (!f.signiert) assert.ok(typeof f.parse === 'function' || typeof f.einlesen === 'function', f.id + ': parse oder einlesen');   // signiert: nur über den geprüften Pfad
  }
});

test('[Erkenner-Registry·Haken] ein Eintrag mit einlesen bekommt den Kontext, ohne ihn geht der Weg zur Vorschau weiter', async () => {
  const { V } = ladeKern();
  let k = null, zu = 0;
  const nach = () => {}, ohne = () => {};
  const def = { id: 'probe-format', einlesen: (x) => { k = x; } };
  const teil = { text: 'probe', unveraendert: true, opts: { a: 1 } };
  const roh = new Uint8Array([1, 2, 3]);
  assert.equal(await V._einlesenUeberEintrag(def, 'probe-format', teil, roh, { nachEinlesen: nach, ohneDaten: ohne }, () => { zu++; }), true);
  assert.equal(zu, 1, 'der Dialog schließt');
  assert.deepEqual({ f: k.formatId, t: k.text, o: k.opts }, { f: 'probe-format', t: 'probe', o: { a: 1 } });
  assert.equal(k.rohBytes, roh, 'unveränderte Datei: die Bytes gehen mit');
  assert.equal(k.nachEinlesen, nach); assert.equal(k.ohneDaten, ohne);
  await V._einlesenUeberEintrag(def, 'probe-format', { text: 'x', unveraendert: false }, roh, null, () => {});
  assert.equal(k.rohBytes, null, 'ausgeschnittener Text: nicht die Bytes der ganzen Datei (U2-ADR-233)');
  assert.equal(k.nachEinlesen, null);
  assert.equal(await V._einlesenUeberEintrag({ id: 'nur-parse', parse: () => null }, 'nur-parse', teil, roh, {}, () => { zu++; }), false);
  assert.equal(await V._einlesenUeberEintrag(undefined, 'x', teil, roh, {}, () => { zu++; }), false);
  assert.equal(zu, 1, 'ohne einlesen schließt nichts, die Vorschau übernimmt');
});

test('[Erkenner-Registry·Rang] ein spezifischer Erkenner geht vor dem allgemeinen, auch wenn das Ziel dessen Bereich ist', () => {
  const { V } = ladeKern();
  const ips = V.formatListe('import').find((f) => f.id === 'fhir-ips');
  assert.equal(ips.erkennerRang, 1, 'fhir-ips ist allgemein');
  // Ein beliebiges Bundle ohne spezifischen Eintrag bleibt beim allgemeinen Erkenner.
  assert.equal(V.importFormatErkennen('{"resourceType":"Bundle","type":"collection","entry":[]}', 'advanceCare'), 'fhir-ips');
  // Die Sortierung: Rang vor Bereich. Quelltext-Probe, weil die Registry eingefroren ist.
  const kopf = /function importFormatErkennen\(text, sektorId\) \{[\s\S]*?\n\}/.exec(KERN)[0];
  assert.ok(kopf.indexOf('_erkennerRang(a)') < kopf.indexOf('a.sektor === sektorId'), 'erst der Rang, dann der Bereich');
});

test('[Erkenner-Registry·Haken·einlesenWenn] ein Eintrag geht den eigenen Weg nur, wenn er es für diese Datei sagt', async () => {
  const { V } = ladeKern();
  let gerufen = 0, zu = 0;
  const def = { id: 'teil', einlesenWenn: (t) => t === 'eigen', einlesen: () => { gerufen++; } };
  assert.equal(await V._einlesenUeberEintrag(def, 'teil', { text: 'feld', unveraendert: true }, null, {}, () => { zu++; }), false);
  assert.equal(gerufen + zu, 0, 'sonst die Feld-Vorschau, der Dialog bleibt offen');
  assert.equal(await V._einlesenUeberEintrag(def, 'teil', { text: 'eigen', unveraendert: true }, null, {}, () => { zu++; }), true);
  assert.deepEqual([gerufen, zu], [1, 1]);
  const wirft = { id: 'w', einlesenWenn: () => { throw new Error('x'); }, einlesen: () => { gerufen++; } };
  assert.equal(await V._einlesenUeberEintrag(wirft, 'w', { text: 'x' }, null, {}, () => {}), false, 'ein Fehler im Prädikat: Feld-Vorschau');
});
