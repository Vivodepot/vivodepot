'use strict';
/* Nach dem Schließen und nach dem Hintergrund-Wipe steht kein Klartext mehr in #content.
   Die Proben fahren die echten Wege des Kerns. Der Klartext wird gepflanzt, weil das DOM-Gerüst der Proben nicht rendert: Gemessen wird, ob der
   Weg #content räumt. Mit echtem Rendern: tests/e2e/schliessen-raeumt-klartext.spec.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');
const { pruefen, ohneKommentare } = require('../tools/dom-raeumen-pruefen.js');

const PW = 'raeumen-probe-pw-1!';
const KLARTEXT = '<p>Maria Beispiel, Pflegegrad 3</p>';

async function gespeichertesDepot() {
  const k = ladeKern({ indexedDB: createIdbMock(), location: { protocol: 'https:', href: 'https://example.test/' } });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Maria Beispiel');
  await k.V.depotInternSichern();
  k.document.getElementById('content').innerHTML = KLARTEXT;
  return k;
}

test('[Wipe] nach dem Hintergrund-Wipe enthält #content keinen Klartext', async () => {
  const { V, document } = await gespeichertesDepot();
  V._hintergrundWipeVielleicht();
  assert.equal(document.getElementById('content').innerHTML, '');
});

test('[Schließen] nach „Trotzdem schließen“ enthält #content keinen Klartext', async () => {
  const { V, document } = await gespeichertesDepot();
  V.flowTrotzdemSchliessen();
  assert.equal(document.getElementById('content').innerHTML, '', 'die Schluss-Sicht ersetzt nur das Overlay');
});

test('[Wächter·Bestand] jeder Aufrufer im Kern räumt das Dokument oder steht mit Grund auf der Liste', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const { ausnahmen } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'dom-raeumen-ausnahmen.json'), 'utf8'));
  const r = pruefen(kern, ausnahmen);
  assert.deepEqual(r.verstoesse, []);
  assert.ok(r.aufrufe >= 4, 'die Lesung findet die Aufrufer');
});

const KOPF = 'function _depotSpeicherZuruecksetzen() {\n  data = null;\n}\n';

test('[Wächter·Rot-Beweis] ein Aufrufer ohne Räumen wird genannt, mit Funktionsname', () => {
  const r = pruefen(KOPF + 'function neuerWeg() {\n  _depotSpeicherZuruecksetzen();\n  weiter();\n}\n', {});
  assert.equal(r.verstoesse.length, 1);
  assert.match(r.verstoesse[0], /neuerWeg/);
});

test('[Wächter·Rot-Beweis] Räumen vor dem Zurücksetzen oder in der nächsten Funktion zählt nicht', () => {
  const davor = pruefen(KOPF + 'function a() {\n  _eingangsschirmDomAufraeumen();\n  _depotSpeicherZuruecksetzen();\n}\n', {});
  assert.equal(davor.verstoesse.length, 1);
  const naechste = pruefen(KOPF + 'function a() {\n  _depotSpeicherZuruecksetzen();\n}\nfunction b() {\n  _eingangsschirmDomAufraeumen();\n}\n', {});
  assert.equal(naechste.verstoesse.length, 1);
});

test('[Wächter·Rot-Beweis] Räumen nur im Kommentar zählt nicht, ein Aufruf nur im Kommentar auch nicht', () => {
  const nurKommentar = pruefen(KOPF + 'function a() {\n  _depotSpeicherZuruecksetzen();\n  // _eingangsschirmDomAufraeumen();\n}\n', {});
  assert.equal(nurKommentar.verstoesse.length, 1);
  const block = pruefen(KOPF + 'function a() {\n  _depotSpeicherZuruecksetzen();\n  _eingangsschirmDomAufraeumen();\n}\n/* function b() {\n  _depotSpeicherZuruecksetzen();\n} */\n', {});
  assert.deepEqual(block.verstoesse, []);
  assert.equal(block.aufrufe, 1);
});

test('[Wächter·Rot-Beweis] eine Ausnahme gilt nur für ihre Funktion, eine unbenutzte wird genannt, ohne Aufruf ist rot', () => {
  const quelle = KOPF + 'function a() {\n  _depotSpeicherZuruecksetzen();\n}\n';
  assert.deepEqual(pruefen(quelle, { a: 'Grund' }).verstoesse, []);
  assert.match(pruefen(quelle, { a: 'Grund', b: 'Grund' }).verstoesse[0], /ohne Bedarf: b/);
  assert.match(pruefen(KOPF, {}).verstoesse[0], /kein Aufruf/);
});

test('[Wächter·Lesung] eine URL in einer Zeile beendet die Zeile nicht als Kommentar', () => {
  assert.equal(ohneKommentare("const u = 'https://example.test'; f();").join(''), "const u = 'https://example.test'; f();");
});

/* Befund DOKUMENT-NACH-SPERREN-SICHTBAR (20.12.2026): Räumen heißt, das ganze Gerüst vom Start wiederherzustellen, nicht einzelne Flächen zu leeren.
   Gemessen je Fläche und Sperrweg im Browser: tests/e2e/sperre-raeumt-jede-flaeche.spec.js. Hier steht, dass die Regel verdrahtet ist. */
function geruestVerstoesse(kern) {
  const zeilen = ohneKommentare(kern);
  const rumpf = (name) => { const a = zeilen.findIndex((z) => z.startsWith('function ' + name + '(')); return a < 0 ? '' : zeilen.slice(a, zeilen.indexOf('}', a)).join('\n'); };
  const v = [];
  if (!rumpf('_eingangsschirmDomAufraeumen').includes('_startGeruestHerstellen()')) v.push('das Aufräumen stellt das Gerüst nicht wieder her');
  const start = rumpf('booteEingang');
  const merken = start.indexOf('_startGeruestMerken()');
  if (merken < 0) v.push('der Start merkt sich das Gerüst nicht');
  else if (['vorDepotKonfigurationAnwenden(', 'renderWelcome(', 'vorfuehrungStarten('].some((w) => start.includes(w) && start.indexOf(w) < merken)) v.push('der Start merkt sich das Gerüst erst nach dem ersten Zeichnen');
  return v;
}
test('[Gerüst] die Sperre stellt das Gerüst vom Start wieder her, gemerkt vor dem ersten Zeichnen', () => {
  assert.deepEqual(geruestVerstoesse(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8')), []);
});
test('[Gerüst·Rot-Beweis] ohne Aufruf und bei spätem Merken rot', () => {
  const gut = 'function _eingangsschirmDomAufraeumen() {\n  _startGeruestHerstellen();\n}\nfunction booteEingang() {\n  _startGeruestMerken();\n  renderWelcome();\n}\n';
  assert.deepEqual(geruestVerstoesse(gut), []);
  assert.equal(geruestVerstoesse(gut.replace('_startGeruestHerstellen();', '')).length, 1);
  assert.equal(geruestVerstoesse(gut.replace('  _startGeruestMerken();\n  renderWelcome();', '  renderWelcome();\n  _startGeruestMerken();')).length, 1);
});

/* Befund SPERRE-RESTE-IN-DER-SEITE (20.12.2026): Eingetipptes, das nie ins Depot kam (Assistent, Zusammenstellung, Suchtreffer), blieb im Speicher. */
test('[Speicher] der Reset leert Kontext, Selbstbedienung und die ausstehende Ansage', () => {
  const zeilen = ohneKommentare(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'));
  const a = zeilen.findIndex((z) => z.startsWith('function _depotSpeicherZuruecksetzen('));
  const reset = zeilen.slice(a, zeilen.indexOf('}', a)).join('\n');
  for (const w of ['kontextZustandZuruecksetzen()', '_subSelbstZuruecksetzen()', 'clearTimeout(_autosaveAnsageTimer)', '_autosaveAnsageFelder = []']) assert.ok(reset.includes(w), w);
  const k = zeilen.findIndex((z) => z.startsWith('const KONTEXT_ZUSTAND'));
  const liste = zeilen.slice(k, zeilen.indexOf('];', k)).join('\n');
  for (const w of ['_suchtrefferText', '_suchtrefferListe', 'wizardZeilenEingabe']) assert.ok(liste.includes("['" + w + "'"), w);
});

test('[Vorschau] der Eingangsschirm hält die Stimme an und verwirft die Vorschau nicht', () => {
  const { V } = ladeKern();
  V.flowVorschauBetreten();
  assert.equal(V.imVorschau(), true, 'Aufbau');
  let angehalten = 0;
  V._setVorleseEngine({ cancel: () => { angehalten++; }, getVoices: () => [], speak: () => {} });
  V.renderWelcome();
  assert.ok(angehalten > 0, 'die Stimme läuft weiter');
  assert.equal(V.imVorschau(), true, 'die Vorschau ist verworfen');
});

/* Befund VORLESEN-NACH-SPERRE (20.12.2026): Die Stimme las nach der Sperre Angaben weiter vor. */
test('[Stimme] Hintergrund-Sperre und Schließen halten das Vorlesen an', async () => {
  for (const weg of ['_hintergrundWipeVielleicht', 'flowTrotzdemSchliessen']) {
    const { V } = await gespeichertesDepot();
    let angehalten = 0;
    V._setVorleseEngine({ cancel: () => { angehalten++; }, getVoices: () => [], speak: () => {} });
    V[weg]();
    assert.ok(angehalten > 0, weg + ': die Stimme läuft weiter');
  }
});
