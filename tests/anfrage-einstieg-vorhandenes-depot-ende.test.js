'use strict';
/* Anfrage über QR-Code oder Link, die Person hat schon ein Depot (Befund ANFRAGE-EINSTIEG-OHNE-EIGENES-DEPOT, HOCH, 18.11.2026).
   Der Weg zu Ende: die Anfrage kommt an, solange kein Depot offen ist; „Mein Depot öffnen“; das vorhandene Depot wird geöffnet;
   danach liegt die Anfrage im Depot, ohne die Marke `einstiegDepot` (das Depot entstand nicht aus ihr). Dasselbe, wenn die Person
   das Ankunftsfenster schließt und ihr Depot danach öffnet. Ein zweites Betreten legt nichts doppelt an.
   Rot-Beweis: an einer Kern-Kopie ohne den Haken in betreteApp fehlt die Anfrage nach dem Öffnen.
   Die Fensterprobe (zweiter Weg vorhanden, Adresse nicht nur beim Start gelesen) hält tests/anfrage-einstieg-vorhandenes-depot.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, HTML_PATH } = require('./load-kern.js');

const PW = 'Vorhandenes-Depot-2026!';
const ANFRAGE = {
  modulTyp: 'anfrage', anfrageVersion: 1, von: 'Stadtbibliothek Probestadt', zweck: 'Ausstellen eines Bibliotheksausweises',
  grundlage: 'Benutzungsordnung', vorgang: 'BIB-2026-0002', gestelltAm: '2026-11-18', gueltigBis: '2026-12-31',
  felder: [{ kennung: 'identity.givenName', zweck: 'Ausweis', pflicht: true }, { kennung: 'identity.familyName', zweck: 'Ausweis', pflicht: true }],
  antwort: { art: 'einmalpasswort', an: 'ausweis@bibliothek.example.de' },
};

/* Ein vorhandenes Depot als Datei, angelegt in einem eigenen Kern. */
async function vorhandenesDepot() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  return V.depotSerialisieren();
}

/* Ein frischer Kern ohne offenes Depot: die Anfrage kommt an, das Ankunftsfenster wird abgefangen. */
async function ankunft(V) {
  const fenster = [];
  const echt = V.ui.modal;
  V.ui.modal = (opt) => { fenster.push(opt); return () => {}; };
  assert.equal(await V.flowAnfrageEinstieg({ anfrage: ANFRAGE }), true, 'die Anfrage führt in den Einstieg');
  V.ui.modal = echt;
  return fenster[fenster.length - 1];
}

const eintraege = (V) => ((V.getData() && V.getData().anfragen) || []).filter((e) => e && e.vorgang === ANFRAGE.vorgang);

test('[Anfrage·vorhandenes Depot·Ende] „Mein Depot öffnen“, Depot öffnen: die Anfrage liegt im Depot, ohne Einstiegs-Marke', async () => {
  const datei = await vorhandenesDepot();
  const { V } = ladeKern();
  const fenster = await ankunft(V);
  assert.ok(fenster.zweitAktion, 'zweiter Weg im Ankunftsfenster');
  assert.equal(fenster.zweitAktion.label, V.STRINGS.btnDepotOeffnen);
  fenster.zweitAktion.handler(() => {});
  assert.equal(V.getData(), null, 'vor dem Öffnen ist nichts geschrieben');
  await V.depotLaden(datei, PW);
  V.betreteApp();
  const e = eintraege(V);
  assert.equal(e.length, 1, 'die Anfrage liegt genau einmal im geöffneten Depot');
  assert.notEqual(e[0].einstiegDepot, true, 'das Depot entstand nicht aus der Anfrage');
  V.betreteApp();
  assert.equal(eintraege(V).length, 1, 'ein zweites Betreten legt nichts doppelt an');
});

test('[Anfrage·vorhandenes Depot·Ende] Fenster geschlossen, Depot danach geöffnet: die Anfrage geht nicht verloren', async () => {
  const datei = await vorhandenesDepot();
  const { V } = ladeKern();
  const fenster = await ankunft(V);
  assert.equal(typeof fenster.onAbbrechen, 'function', 'Schließen merkt die Anfrage');
  fenster.onAbbrechen();
  await V.depotLaden(datei, PW);
  V.betreteApp();
  assert.equal(eintraege(V).length, 1, 'die Anfrage liegt nach dem Öffnen im Depot');
});

test('[Anfrage·vorhandenes Depot·Ende] im Sub-Depot und in der Vorschau übernimmt der Haken nichts', () => {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const a = html.indexOf('function _anfrageNachOeffnenVielleicht(');
  const rumpf = html.slice(a, html.indexOf('\n}\n', a));
  assert.match(rumpf, /if \(!data \|\| imVorschau\(\) \|\| imSubKontext\(\)\) return false;/);
  assert.ok(rumpf.indexOf('imSubKontext()') < rumpf.indexOf('_anfrageNachOeffnen = null'), 'die wartende Anfrage bleibt, bis ein eigenes Depot offen ist');
});

test('[Anfrage·vorhandenes Depot·Ende·Rot-Beweis] ohne den Haken in betreteApp fehlt die Anfrage nach dem Öffnen', async () => {
  let roh = fs.readFileSync(HTML_PATH, 'utf8');
  const haken = "  if (!warSchonDrin) { try { _anfrageNachOeffnenVielleicht(); }";
  assert.equal(roh.split(haken).length, 2, 'der Haken steht genau einmal in betreteApp');
  roh = roh.replace(haken, '  if (false) { try { _anfrageNachOeffnenVielleicht(); }');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anfrage-ohne-haken-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, roh);
    const datei = await vorhandenesDepot();
    const { V } = ladeKern({ htmlPfad: kopie, backen: true });
    const fenster = await ankunft(V);
    fenster.zweitAktion.handler(() => {});
    await V.depotLaden(datei, PW);
    V.betreteApp();
    assert.equal(eintraege(V).length, 0, 'ohne Haken bleibt die Anfrage draußen — die Probe oben misst also den Haken');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
