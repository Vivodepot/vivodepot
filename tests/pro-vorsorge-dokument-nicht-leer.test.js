'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Pro: Ein Knopf für ein Vorsorge-Dokument öffnet kein leeres Dokument (11.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Pro zeigt im Bereich „Vollmachten“ (Merkmal `vorsorgeRegal`) die Knöpfe für Patienten-, Betreuungs- und KI-Verfügung,
   sobald Angaben dafür im Depot stehen. Ein Weg dorthin ist der Import einer b16-Datei mit Vorsorge-Angaben. Pro backt die
   Dokument-Module dieser Verfügungen nicht ein. Stand der Knopf trotzdem da, bekam die Person ein Dokument ohne Inhalt.
   Regel (Entscheidung 22.10.2026 „Pro ist ein berufliches Depot“, U2-ADR-243 §9): Pro bietet die Vorsorge-Dokumente nicht an.
   Ein Knopf erscheint nur, wo das Rezept das Dokument-Modul trägt (`dokumentModulImRezept`). Die importierten Angaben bleiben
   im Depot stehen und im Bereich lesbar. Gegenprobe Privat: dort steht der Knopf, und das Dokument hat Inhalt.
   Klassenwächter: jede Stelle im Kern, die einen Knopf für eines der vier Vorsorge-Dokumente ausgibt, fragt das Rezept; und in
   allen vier Produkten sagt `dokumentModulImRezept` dasselbe wie die Moduldateien des Rezepts.
   Rot-Beweis: ohne die Abfrage am Knopf fällt die Probe (Mutation unten).
   Pro kommt aus der Produktliste: öffentlich führt sie nur die Privat-Produkte, dann springen die Pro-Proben auf skip.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');

const LOAD_KERN = path.join(__dirname, 'load-kern.js');
const baubar = (slug) => PRODUKTE.some((p) => p.slug === slug);
const OHNE_PRO = baubar('pro-de') ? false : 'öffentlicher Stand ohne Pro-Produkt (pro-de wird nicht gebaut)';
/* Der Bereich mit dem Vorsorge-Regal: in Pro „Vollmachten“, in Privat die Vorsorge. */
const BEREICH_REGAL = { 'pro-de': 'pro-vertretung-vollmachten', 'pro-en': 'pro-vertretung-vollmachten', 'privat-de': 'advanceCare', 'privat-en': 'advanceCare' };
const BINDUNGEN = ['B16_INSTRUMENT_IMPORT', '_pvHatDaten', '_bvHatDaten', '_kiHatDaten', 'bereichKann',
  'dokumentHTML', 'KENNUNG_MAPPING', 'dokumentModulImRezept'];
/* Funktionen liegen je nach Kern direkt am Objekt oder unter __zusatz. */
const fn = (V, name) => (typeof V[name] === 'function' ? V[name] : V.__zusatz[name]);
/* Knopf-Attribut → Dokument-Modul. */
const KNOPF_MODUL = { pv: 'patientenverfuegung', ki: 'ki-verfuegung', bv: 'betreuungsverfuegung', vm: 'vorsorgevollmacht' };

async function kernMitDepot(slug, mutieren) {
  const p = PRODUKTE.find((x) => x.slug === slug);
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-vorsorge-dok-' + slug + '-'));
  const r = konfektionieren({
    ziel, slug, modulauswahl: [],
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n',
    unsignierteModulDateien: modulDateienFuer(p),
  });
  const kern = path.join(r.ordner, 'vivodepot.html');
  if (mutieren) fs.writeFileSync(kern, mutieren(fs.readFileSync(kern, 'utf8')));
  const vorher = process.env.KERN_HTML_PATH;
  process.env.KERN_HTML_PATH = kern;
  delete require.cache[require.resolve(LOAD_KERN)];
  let V;
  try {
    V = require(LOAD_KERN).ladeKern({ blank: true, zusatzBindungen: BINDUNGEN }).V;
  } finally {
    if (vorher === undefined) delete process.env.KERN_HTML_PATH; else process.env.KERN_HTML_PATH = vorher;
    delete require.cache[require.resolve(LOAD_KERN)];
    fs.rmSync(ziel, { recursive: true, force: true });
  }
  await V.depotAnlegen('vorsorge-dokument-probe-2026');
  V.__slug = slug;
  return V;
}

/* Eine b16-Datei mit Behandlungswunsch und Betreuungsverfügung, übernommen wie beim Import: Felder und Instrument-Zeilen. */
function b16Uebernehmen(V) {
  const Z = V.__zusatz;
  const bv = Z.B16_INSTRUMENT_IMPORT.find((d) => d.typ === 'custodianship-declaration');
  const roh = { patientenverf_wunsch: 'Keine Wiederbelebung bei aussichtsloser Lage', [bv.gate]: 'ja' };
  for (const k of Object.keys(bv.felder || {})) roh[k] = 'Ordner im Arbeitszimmer';
  const { felder } = fn(V, '_b16Felder')({ data: roh });
  const d = V.getData();
  for (const f of felder) { d.sektoren[f.sektorId] = d.sektoren[f.sektorId] || {}; d.sektoren[f.sektorId][f.feldId] = f.wert; }
  const zeilen = fn(V, '_b16InstrumentZeilen')(roh, new Set());
  d.sektoren.advanceCare = d.sektoren.advanceCare || {};
  d.sektoren.advanceCare.provisionInstruments = (d.sektoren.advanceCare.provisionInstruments || []).concat(zeilen);
  V.setData(d);
}

/* Eine PV-Angabe, wie sie ein früheres Depot oder der Assistent trägt: das erste Feld mit der alten Kennung `vorsorge.pv_*`.
   Der b16-Import allein löst den PV-Knopf nicht aus; so wird auch die Patientenverfügung gemessen. */
function pvAngabeSetzen(V) {
  const z = V.__zusatz.KENNUNG_MAPPING.find((x) => !x.istUnterfeld && x.kennungAlt.indexOf('vorsorge.pv_') === 0);
  assert.ok(z, 'kein PV-Feld in KENNUNG_MAPPING, dann prüft diese Probe PV nicht');
  const d = V.getData();
  d.sektoren.advanceCare = d.sektoren.advanceCare || {};
  d.sektoren.advanceCare[z.kennungNeu.slice(z.bereichNeu.length + 1)] = 'ja';
  V.setData(d);
}

/* Je Knopf: wird er gezeigt (dieselbe Bedingung wie im Kern), und hat das Dokument dahinter einen Abschnitt mit Text? */
function messen(V) {
  const textAbschnitte = (h) => [...String(h).matchAll(/<section class="pv-dok-abschnitt">([\s\S]*?)<\/section>/g)]
    .filter((m) => /<p>[^<]*\S[^<]*<\/p>/.test(m[1])).length;
  const regal = !!fn(V, 'bereichKann')(BEREICH_REGAL[V.__slug], 'vorsorgeRegal');
  const eins = (hatDaten, modul) => {
    const gezeigt = regal && !!fn(V, 'dokumentModulImRezept')(modul) && !!hatDaten();
    let abschnitte = 0;
    try { abschnitte = textAbschnitte(fn(V, 'dokumentHTML')(modul)); } catch (_) { abschnitte = -1; }
    return { gezeigt, abschnitte };
  };
  return { pv: eins(fn(V, '_pvHatDaten'), KNOPF_MODUL.pv), bv: eins(fn(V, '_bvHatDaten'), KNOPF_MODUL.bv),
    ki: eins(fn(V, '_kiHatDaten'), KNOPF_MODUL.ki) };
}
/* Knöpfe, die gezeigt werden und ein Dokument ohne Abschnitt öffnen. */
const maengel = (m) => Object.entries(m).filter(([, w]) => w.gezeigt && !(w.abschnitte > 0)).map(([art, w]) => art + ' ' + JSON.stringify(w));

test('[Pro·Vorsorge-Dokument] nach einem b16-Import zeigt Pro keinen Knopf ohne Dokument, die Angaben bleiben (pro-de)', { skip: OHNE_PRO }, async () => {
  const V = await kernMitDepot('pro-de');
  b16Uebernehmen(V);
  pvAngabeSetzen(V);
  assert.deepEqual(maengel(messen(V)), []);
  const ac = V.getData().sektoren.advanceCare || {};
  assert.ok((ac.provisionInstruments || []).length > 0, 'die Instrument-Zeilen aus dem Import fehlen im Depot');
  assert.ok(Object.keys(ac).length > 1, 'die PV-Angabe fehlt im Depot');
});

test('[Pro·Vorsorge-Dokument·Rot-Beweis] ohne die Abfrage am Knopf zeigt Pro einen Knopf ohne Dokument', { skip: OHNE_PRO }, async () => {
  const V = await kernMitDepot('pro-de', (q) => q.split('_DOKUMENT_MODUL_IM_REZEPT.has(id)').join('true'));
  b16Uebernehmen(V);
  pvAngabeSetzen(V);
  assert.ok(maengel(messen(V)).length > 0, 'ohne Abfrage müsste ein Knopf ohne Dokument erscheinen');
});

test('[Pro·Vorsorge-Dokument·Gegenprobe] in privat-de zeigen dieselben Angaben PV und BV mit Inhalt', async () => {
  const V = await kernMitDepot('privat-de');
  b16Uebernehmen(V);
  pvAngabeSetzen(V);
  const m = messen(V);
  assert.ok(m.pv.gezeigt && m.pv.abschnitte > 0, 'PV in Privat: ' + JSON.stringify(m.pv));
  assert.ok(m.bv.gezeigt && m.bv.abschnitte > 0, 'BV in Privat: ' + JSON.stringify(m.bv));
});

/* Klassenwächter, Teil 1 (Quelltext): jeder Knopf eines Vorsorge-Dokuments (`data-<…>-dokument`) entsteht an einer Stelle, und die
   fragt das Rezept. */
test('[Vorsorge-Dokument·Klasse] jeder Knopf eines Vorsorge-Dokuments fragt, ob das Rezept das Modul trägt', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  // Seit 24.12.2026 gibt es einen Bau für jeden Knopf (_engineButton), der Name des Attributs kommt aus dem Dokument. Ein Knopf mit festem Namen ist ein Weg daran vorbei.
  assert.doesNotMatch(kern, /<button[^>]*data-(pv|ki|bv|vm)-dokument/);
  const bau = /\nfunction _engineButton\([\s\S]*?\n}\n/.exec(kern);
  assert.ok(bau && bau[0].includes('!dokumentModulImRezept(def.modul)'), 'der eine Bau fragt das Rezept');
  assert.equal((kern.match(/data-' \+ b\.attr/g) || []).length, (kern.match(/= (?:name \? )?_engineButton\(/g) || []).length, 'jeder Knopf kommt aus diesem Bau');
  const ablauf = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', 'vorsorge-ablauf-inhalt-modul.json'), 'utf8')).eintraege;
  for (const [motor, id] of Object.entries(KNOPF_MODUL)) assert.equal(ablauf.motoren[motor].modul, id, 'der Motor ' + motor + ' nennt sein Dokument-Modul');
});

/* Klassenwächter, Teil 2 (alle vier Produkte): `dokumentModulImRezept` sagt dasselbe wie die Moduldateien des Rezepts. */
for (const p of PRODUKTE) {
  test('[Vorsorge-Dokument·Klasse·' + p.slug + '] Abfrage und Rezept stimmen überein', async () => {
    const V = await kernMitDepot(p.slug);
    const dateien = modulDateienFuer(p).map((f) => path.basename(f));
    for (const id of Object.values(KNOPF_MODUL)) {
      assert.equal(!!fn(V, 'dokumentModulImRezept')(id), dateien.includes('vivodepot-dokumentmodul-' + id + '.json'), p.slug + ': ' + id);
    }
  });
}
