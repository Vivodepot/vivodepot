'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Werte der Stelle über die Übergabe, und PDF und Link auch ohne die Datei im Standard (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Manche Fachstandards verlangen im Inhalt Werte, die nur die Stelle vergibt, an die der Antrag geht (etwa Vorgangsnummer und
   Zeitpunkt eines Onlinedienstes). Ein Format-Modul nennt sie als `uebergabe`; der Wert kommt beim Erzeugen über
   `optionen.uebergabe`, nie aus dem Depot und nie erfunden. Gehalten wird, für jedes Format-Modul:
   · ein übergebener Wert steht am Ziel, in der Form seines Typs (`zeitpunkt` = xs:dateTime), mit Herkunft „uebergabe“;
   · fehlt ein Pflichtwert, entsteht keine Datei (Grund `uebergabe-fehlt`), ein falscher Wert gibt `uebergabe-ungueltig`;
     der Inhalt ist trotzdem gesammelt, wenn der Aufrufer ihn erfragt;
   · über die Oberfläche bekommt die Person dann PDF und Link mit QR-Code, einen Satz zu dem, was fehlt, und keine Datei;
     das PDF zeigt die Angaben der Datei, auch aus einem anderen Bereich;
   · Kern und Schema nehmen dieselben Formen an.
   Die Angaben sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeMitAusgabe, warteAufDateien } = require('../ausgabe-fang.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));

function modul(extra) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-uebergabe', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Übergabe', wurzel: 'antrag',
    zuordnung: [
      { uebergabe: { id: 'vorgang', beschriftung: 'Vorgangsnummer des Onlinedienstes', typ: 'text', pflicht: true }, ziel: 'tracking.id' },
      { uebergabe: { id: 'zeit', beschriftung: 'Zeitpunkt des Abschlusses', typ: 'zeitpunkt', pflicht: true }, ziel: 'zeitstempel' },
      { feld: 'familyName', ziel: 'person.name' },
      { feld: 'bloodType', bereich: 'health', ziel: 'person.blutgruppe' },
    ].concat(extra || []),
  };
}
async function bereit() {
  const k = ladeMitAusgabe();
  const { V } = k;
  await V.depotAnlegen('format-uebergabe-2026!');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  return { k, V, modale };
}
const WERTE = Object.freeze({ vorgang: 'OD-4711', zeit: '2026-12-02T21:30:00+01:00' });

test('[Übergabe] übergebene Werte stehen am Ziel, mit Herkunft „uebergabe“', async () => {
  const { V } = await bereit();
  const kanal = V.formatModulZuExportKanal(modul());
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  assert.deepEqual(kanal.uebergabeFelder.map((u) => u.id), ['vorgang', 'zeit']);
  const o = { uebergabe: WERTE, sensibel: true, _antragGruende: [], _herkunft: [] };
  const xml = kanal.baue(o);
  assert.match(xml, /<tracking><id>OD-4711<\/id><\/tracking><zeitstempel>2026-12-02T21:30:00\+01:00<\/zeitstempel>/);
  assert.deepEqual(o._antragGruende, []);
  assert.deepEqual(o._herkunft.filter((z) => z.art === 'uebergabe').map((z) => z.name), ['Vorgangsnummer des Onlinedienstes', 'Zeitpunkt des Abschlusses']);
});

test('[Übergabe·Rot-Beweis] fehlt ein Pflichtwert oder passt er nicht, entsteht keine Datei; der Inhalt ist trotzdem gesammelt', async () => {
  const { V } = await bereit();
  const kanal = V.formatModulZuExportKanal(modul());
  const ohne = { uebergabe: { vorgang: 'OD-4711' }, sensibel: true, _antragGruende: [], _herkunft: [] };
  assert.equal(kanal.baue(ohne), null);
  assert.deepEqual(ohne._antragGruende, [{ uebergabe: 'zeit', grund: 'uebergabe-fehlt' }]);
  assert.ok(ohne._herkunft.some((z) => z.name && z.wert === 'Muster'), 'die Angaben der Person sind gesammelt');
  assert.ok(!ohne._herkunft.some((z) => z.art === 'uebergabe' && z.wert === undefined), 'kein leerer Wert der Stelle');
  const falsch = { uebergabe: { vorgang: 'OD-4711', zeit: '02.12.2026 21:30' }, _antragGruende: [] };
  assert.equal(kanal.baue(falsch), null);
  assert.deepEqual(falsch._antragGruende, [{ uebergabe: 'zeit', grund: 'uebergabe-ungueltig' }]);
  assert.equal(kanal.baue({ uebergabe: { vorgang: 'OD-4711', zeit: '2026-02-30T10:00:00' }, _antragGruende: [] }), null, 'kein 30. Februar');
});

test('[Übergabe·ohne Datei] über die Oberfläche: ein Satz, PDF und Link, keine Datei; das PDF trägt auch die Angabe aus einem anderen Bereich', async () => {
  const { k, V, modale } = await bereit();
  const kanal = V.formatModulZuExportKanal(modul());
  V._formatExportDownload(kanal, { _ausgabeWahl: true, sensibel: true, uebergabe: { vorgang: 'OD-4711' } });
  for (let i = 0; i < 100 && !modale.length; i++) await tick(10);
  const wahl = modale[modale.length - 1];
  assert.ok(wahl, 'ein Dialog öffnet sich');
  assert.match(wahl.koerperHTML, /Zeitpunkt des Abschlusses/, 'der Satz nennt, was fehlt');
  assert.equal(wahl.primaerLabel, V.STRINGS.antwortPdfKnopf, 'erster Knopf: das PDF');
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.linkSendenKnopf, 'zweiter Knopf: Link mit QR-Code');
  assert.notEqual(wahl.primaerLabel, V.STRINGS.herunterladenKnopf, 'keine Datei im Standard');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  assert.match(k.gefangen[0].name, /\.pdf$/);
  const pdf = (await k.bytes(0)).toString('latin1');
  assert.doesNotMatch(pdf, /<antrag/, 'keine Datei im Standard eingebettet');
  const modell = V._formatInhaltPdfModell({ titel: kanal.label, zeilen: [{ name: 'Blutgruppe', wert: 'A+' }, { name: 'Erklärung', wert: true }] });
  assert.deepEqual(modell.bereiche[0].sektionen[0].zeilen, [{ label: 'Blutgruppe', wert: 'A+' }, { label: 'Erklärung', wert: V.STRINGS.formatAngabenJa }]);
});

test('[Übergabe·Schema] Kern und Schema nehmen `uebergabe` an und weisen dieselben falschen Formen ab', async () => {
  const { V } = await bereit();
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  assert.ok(pruefe(modul()), JSON.stringify(pruefe.errors));
  for (const u of [{ id: 'x', beschriftung: 'X', typ: 'janein' }, { id: 'x', beschriftung: 'X', typ: 'auswahl' },
    { id: 'x', beschriftung: '', typ: 'text' }, { id: 'x y', beschriftung: 'X', typ: 'text' }, { id: 'x', beschriftung: 'X', typ: 'text', frage: 'X' }]) {
    const m = modul([{ uebergabe: u, ziel: 'probe.wert' }]);
    assert.equal(pruefe(m), false, 'Schema: ' + JSON.stringify(u));
    const p = V.formatModulPruefen(m);
    assert.equal(p.gueltig && p.kanal.zuordnung.some((z) => z.ziel === 'probe.wert'), false, 'Kern: ' + JSON.stringify(u));
  }
  const mitFeld = modul([{ uebergabe: { id: 'x', beschriftung: 'X', typ: 'text' }, feld: 'familyName', ziel: 'probe.wert' }]);
  assert.equal(pruefe(mitFeld), false, 'Schema: `uebergabe` steht allein');
});
