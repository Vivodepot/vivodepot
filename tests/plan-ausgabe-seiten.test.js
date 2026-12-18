'use strict';
/* PLAN-AUSGABE: WAHLEN, SEITEN UND TRÄGER AUS DEM FORMAT-MODUL (18.12.2026)
   Ein erfundenes Modul (tests/helfer/plan-probe-modul.js, hier um die Teile ergänzt) beschreibt:
     [Plan·Wahl]          eine Frage vor der Ausgabe; ohne ausdrückliches Ja steht der Teil nicht (Bedingung Krypto K8)
     [Plan·Seiten]        Einträge auf Seiten nach Zeilen und Zeichen je Träger; Seitenattribute nur bei mehr als einer Seite
     [Plan·Seiten·Grund]  ein Eintrag, der allein nicht passt, oder zu viele Seiten: keine Seiten, ein Grund mit Eintrag
     [Plan·Teile·Einlass] feste Grenzen und Namen (K2, K3), Träger nur mit Seiten
   Rot-Beweise: je Regel ein Wert, der anders ausgehen muss. Personen und Werte sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const BASIS = require('./helfer/plan-probe-modul.js').planProbeBasis();
const kopie = (x) => JSON.parse(JSON.stringify(x));
function modul(aend) {
  const m = kopie(BASIS);
  m.ausgabe.wahlen = [{ name: 'extra', label: 'formatmodul:' + require('./helfer/plan-probe-modul.js').PLAN_PROBE_FORMAT + '.wahl.extra' }];
  m.ausgabe.seiten = { liste: 'PL.E', zeilen: 3, seitenHoechstens: 2, zeichenJeTraeger: 400, gewicht: [{ attr: 'x', plus: 1 }], attrSeite: 'a', attrSeiten: 'z' };
  m.ausgabe.traeger = { art: 'datamatrix' };
  m.ausgabe.vorlage.PL.O = { '@wenn': 'wahl.extra', '@attr': { w: 'ja' } };
  if (aend) aend(m);
  return m;
}
async function lauf(chips, m, opt) {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  k.V.sektorFeldSetzen('health', 'medicationOngoing', chips);
  const g = k.V.formatModulPruefen(m || modul());
  assert.equal(g.gueltig, true, 'Probe-Modul gültig: ' + g.grund);
  const baum = k.V.bereichAusgabe(g.kanal, Object.assign({ sensibel: true }, opt || {}));
  return { V: k.V, kanal: g.kanal, baum };
}
const chips = (n, dosis) => Array.from({ length: n }, (_, i) => ({ text: 'Mittel ' + (i + 1), dosis: dosis || '1' }));

test('[Plan·Wahl] ohne ausdrückliches Ja steht der Teil nicht; mit Ja steht er; ein fremder Name wirkt nicht', async () => {
  assert.equal((await lauf(chips(1))).baum.PL.O, undefined, 'ohne Antwort: nein');
  assert.equal((await lauf(chips(1), null, { wahlen: new Set(['anders']) })).baum.PL.O, undefined);
  assert.deepEqual((await lauf(chips(1), null, { wahlen: new Set(['extra']) })).baum.PL.O, { '@w': 'ja' });
});

test('[Plan·Seiten] Einträge nach Zeilen auf Seiten; Seitenattribute nur bei mehr als einer Seite; XML ohne Prolog', async () => {
  const eine = await lauf(chips(2));
  const r1 = eine.V.planSeitenAufteilen(eine.kanal, eine.baum);
  assert.equal(r1.seiten.length, 1);
  assert.equal(r1.seiten[0].PL['@a'], undefined);
  assert.ok(eine.V.planXmlOhneProlog(r1.seiten[0]).startsWith('<PL v="7">'));
  const fuenf = await lauf(chips(5));
  const r = fuenf.V.planSeitenAufteilen(fuenf.kanal, fuenf.baum);
  assert.deepEqual(r.seiten.map((s) => s.PL.E.length), [3, 2]);
  assert.deepEqual(r.seiten.map((s) => [s.PL['@a'], s.PL['@z']]), [['1', '2'], ['2', '2']]);
  assert.equal(fuenf.baum.PL.E.length, 5, 'der Baum bleibt unverändert');
  // Rot-Beweis Gewicht: ein Eintrag mit x zählt zwei Zeilen.
  const lang = await lauf([{ text: 'A', dosis: 'jeden zweiten Tag' }, { text: 'B', dosis: '1' }, { text: 'C', dosis: '1' }]);
  assert.deepEqual(lang.V.planSeitenAufteilen(lang.kanal, lang.baum).seiten.map((s) => s.PL.E.length), [2, 1]);
});

test('[Plan·Seiten] die Zeichen je Träger teilen ebenso', async () => {
  const m = modul((x) => { x.ausgabe.seiten.zeichenJeTraeger = 90; x.ausgabe.seiten.zeilen = 50; });
  const r = await lauf(chips(3), m);
  const s = r.V.planSeitenAufteilen(r.kanal, r.baum).seiten;
  assert.ok(s.length >= 2, 'mehr als eine Seite');
  for (const t of s) assert.ok(Array.from(r.V.planXmlOhneProlog(t)).length <= 90);
});

test('[Plan·Seiten·Grund] ein Eintrag, der allein nicht passt, und zu viele Seiten ergeben einen Grund, keine Seiten', async () => {
  const klein = modul((x) => { x.ausgabe.seiten.zeichenJeTraeger = 40; });
  const r = await lauf(chips(2), klein);
  assert.deepEqual(r.V.planSeitenAufteilen(r.kanal, r.baum), { ok: false, grund: 'seite-eintrag-zu-gross', eintrag: 1 });
  const viele = await lauf(chips(7));
  assert.deepEqual(viele.V.planSeitenAufteilen(viele.kanal, viele.baum), { ok: false, grund: 'zu-viele-seiten' });
});

// Auflage Krypto A1 (18.12.2026): die Grenze der Seiten bricht in der Schleife ab, und je Eintrag wird nie der ganze Baum kopiert.
// Rot-Beweis ohne Zeitmessung: der letzte Eintrag allein passt nicht; wer erst nach der Schleife zählt, meldet ihn statt der Seitenzahl.
test('[Plan·Seiten·Abbruch] bei langer Liste endet die Aufteilung an der Seitengrenze, nicht am Ende der Liste', async () => {
  const r = await lauf(chips(1));
  const n = 4000;
  const eintraege = Array.from({ length: n }, (_, i) => ({ '@a': 'Mittel ' + (i + 1), '@t': '1' }));
  eintraege[n - 1] = { '@a': 'x'.repeat(2000), '@t': '1' };
  const baum = { PL: { '@v': '7', E: eintraege } };
  const t0 = Date.now();
  assert.deepEqual(r.V.planSeitenAufteilen(r.kanal, baum), { ok: false, grund: 'zu-viele-seiten' });
  assert.ok(Date.now() - t0 < 3000, 'ohne Kopie des ganzen Baums je Eintrag');
  // Gegenprobe: unter der Grenze wird bis zum Ende gelesen, der zu große Eintrag ist der Grund.
  assert.deepEqual(r.V.planSeitenAufteilen(r.kanal, { PL: { '@v': '7', E: [eintraege[0], eintraege[n - 1]] } }),
    { ok: false, grund: 'seite-eintrag-zu-gross', eintrag: 2 });
});

test('[Plan·Teile·Einlass] feste Grenzen und Namen; ein Träger nur mit Seiten', () => {
  const { V } = ladeKern();
  assert.equal(V.formatModulPruefen(modul()).gueltig, true, 'Gegenprobe');
  for (const [fall, aend] of [
    ['zeilen 0', (m) => { m.ausgabe.seiten.zeilen = 0; }], ['zeilen 101', (m) => { m.ausgabe.seiten.zeilen = 101; }],
    ['seiten 100', (m) => { m.ausgabe.seiten.seitenHoechstens = 100; }],
    ['über ECC200', (m) => { m.ausgabe.seiten.zeichenJeTraeger = 1557; }],
    ['Seitenattribut xmlns', (m) => { m.ausgabe.seiten.attrSeite = 'xmlns'; }],
    ['gleiche Seitenattribute', (m) => { m.ausgabe.seiten.attrSeiten = 'a'; }],
    ['unbekannter Schlüssel', (m) => { m.ausgabe.seiten.mehr = 1; }],
    ['Gewicht plus 6', (m) => { m.ausgabe.seiten.gewicht = [{ attr: 'x', plus: 6 }]; }],
    ['Gewicht __proto__', (m) => { m.ausgabe.seiten.gewicht = [{ liste: '__proto__', anzahl: 1, plus: 1 }]; }],
    ['Wahl __proto__', (m) => { m.ausgabe.wahlen = [{ name: '__proto__', label: 'a.b' }]; }],
    ['Wahl doppelt', (m) => { m.ausgabe.wahlen.push(m.ausgabe.wahlen[0]); }],
    ['Wahl mit Text statt Kennung', (m) => { m.ausgabe.wahlen[0].label = '<b>Ja</b>'; }],
    ['Träger ohne Seiten', (m) => { delete m.ausgabe.seiten; }],
    ['Träger unbekannt', (m) => { m.ausgabe.traeger.art = 'qr'; }],
  ]) {
    const g = V.formatModulPruefen(modul(aend));
    assert.equal(g.gueltig, false, fall);
    assert.equal(g.grund, 'ausgabe-plan', fall);
  }
});
