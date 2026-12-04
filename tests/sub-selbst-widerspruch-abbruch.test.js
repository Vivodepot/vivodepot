'use strict';
/* Widerspruch im Selbstweg eines Sub-Depots (Datenverlust-Klasse): bricht die Person das Sichern der Datei ab, steht nie
   „Widerspruch festgehalten.“ da, der geprüfte Zustand bleibt, und der Widerspruch geht nicht verloren: der nächste Versuch gibt
   die Kopie mit genau diesem einen Widerspruch heraus.
   Rot-Beweis: mit der früheren Fassung (Ausgabe ohne Rückmeldung, Meldung und Zurücksetzen immer) meldete der Abbruch
   „festgehalten“ und verwarf den Zustand. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const ANKER = 'ws-abbruch-anker-2026';
const SUB_PW = 'ws-abbruch-inhaberin-2026';
const GEGENSTAND = 'Weitergabe meiner Angaben an die Bank';

async function widerspruchMitAbbruch(htmlPfad) {
  const k = ladeMitAusgabe(htmlPfad ? { htmlPfad, backen: true } : undefined);
  const { V } = k;
  await V.depotAnlegen(ANKER);
  const eintrag = await V.subDepotAnlegen({ bezeichnung: 'Depot Oma', inhaberin: 'Oma', verwaltungsTyp: 'verwaltet' }, SUB_PW);
  const quelle = V.subDepotBlackboxExportieren(eintrag.depotUUID);
  const modale = [];
  const meldungen = [];
  V.ui.modal = (o) => { modale.push(o); };
  V.ui.toast = (t) => { meldungen.push(String(t)); };
  const felder = { 'ssb-datei': { files: [{ text: async () => JSON.stringify(quelle) }] }, 'ssb-pw': { value: SUB_PW }, 'ssb-ws-gegenstand': { value: GEGENSTAND }, 'ssb-ws-fehler': {} };
  const echt = k.document.getElementById.bind(k.document);
  const feld = (o) => Object.assign(o, { hidden: o.hidden === undefined ? true : o.hidden, textContent: o.textContent || '' });
  k.document.getElementById = (id) => (felder[id] ? feld(felder[id]) : echt(id));
  // Der Sicher-Dialog des Geräts (nativer Weg in dateiAusgeben): erst abgebrochen, dann ein Ziel.
  const ziele = [null, '/ziel/oma.vivodepot'];
  const geschrieben = [];
  k.window.__TAURI__ = { dialog: { save: async () => ziele.shift() }, fs: { writeFile: async (p, bytes) => { geschrieben.push(Buffer.from(bytes)); } } };

  V.flowSubDepotSelbstbedienung();
  await modale[0].onPrimaer(() => {});
  assert.equal(modale.length, 2, 'Vorbedingung: die Aktionen nach dem Öffnen');
  modale[1].drittAktion.handler(() => {});
  const dialog = modale[2];
  assert.ok(dialog && typeof dialog.onPrimaer === 'function', 'Vorbedingung: der Widerspruch-Dialog');
  let geschlossen = 0;
  await dialog.onPrimaer(() => { geschlossen++; });   // 1. Versuch: abgebrochen
  const nachAbbruch = { meldungen: [...meldungen], geschlossen, umschlag: V._subSelbstUmschlagHalter(), fehler: felder['ssb-ws-fehler'] };
  return { k, V, dialog, nachAbbruch, geschrieben, meldungen, weiter: async () => dialog.onPrimaer(() => { geschlossen++; }), geschlossen: () => geschlossen };
}

test('[Sub-Selbst·Widerspruch·Abbruch] abgebrochene Ausgabe: keine Meldung „festgehalten“, der Zustand bleibt, der Widerspruch geht nicht verloren', async () => {
  const r = await widerspruchMitAbbruch();
  const festgehalten = r.V.STRINGS.widerspruchFestgehalten;
  assert.ok(!r.nachAbbruch.meldungen.includes(festgehalten), 'nach dem Abbruch steht nicht „festgehalten“ da');
  assert.equal(r.nachAbbruch.geschlossen, 0, 'der Dialog bleibt offen');
  assert.ok(r.nachAbbruch.umschlag, 'der entsperrte Zustand bleibt');
  assert.equal(r.nachAbbruch.fehler.hidden, false, 'der Dialog sagt, dass nichts gesichert ist');
  assert.equal(r.geschrieben.length, 0, 'Vorbedingung: der erste Versuch schrieb nichts');
  // 2. Versuch: die Datei geht hinaus, mit genau einem Widerspruch.
  await r.weiter();
  assert.equal(r.geschrieben.length, 1, 'der zweite Versuch gibt die Kopie heraus');
  assert.ok(r.meldungen.includes(festgehalten), 'erst jetzt „festgehalten“');
  assert.equal(r.geschlossen(), 1);
  assert.equal(r.V._subSelbstUmschlagHalter(), null, 'erst nach dem Sichern wird der Zustand verworfen');
  const datei = JSON.parse(r.V.magicStrippen(r.geschrieben[0].toString('utf8')).json);
  const inhalt = (await r.V.subDepotEntsiegeln(datei, SUB_PW)).inhalt;
  const text = JSON.stringify(inhalt);
  assert.equal(text.split(GEGENSTAND).length - 1, 1, 'der Widerspruch steht genau einmal in der Kopie');
});

test('[Sub-Selbst·Widerspruch·Abbruch·Rot-Beweis] mit der früheren Fassung meldete der Abbruch „festgehalten“ und verwarf den Zustand', async () => {
  const a = KERN.indexOf('function _subSelbstWiderspruchZeigen() {');
  const b = KERN.indexOf('\n}\n', a) + 3;
  assert.ok(a > 0 && b > a, 'Vorbedingung: die Funktion steht im Kern');
  const frueher = `function _subSelbstWiderspruchZeigen() {
  ui.modal({
    titel: STRINGS.btnWiderspruchFesthalten,
    koerperHTML: '<textarea id="ssb-ws-gegenstand" rows="3"></textarea><div id="ssb-ws-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.btnWiderspruchFesthalten,
    onAbbrechen: () => { _subSelbstZuruecksetzen(); },
    onPrimaer: async (schliessen) => {
      const gegenstand = (document.getElementById('ssb-ws-gegenstand') || {}).value || '';
      const neu = await subDepotEigenenWiderspruchErfassen(_subSelbstUmschlag, _subSelbstPasswort, { gegenstand });
      const datei = depotDateiAusUmschlag(neu);
      const blob = new Blob([dateiMitMagic(JSON.stringify(datei, null, 2))], { type: 'application/octet-stream' });
      _subSelbstDateiSichern(blob, _subSelbstDateiname(_dateiNamePraefix() + '-Sub_' + neu.depotUUID));
      schliessen();
      ui.toast(STRINGS.widerspruchFestgehalten, 'ok');
      _subSelbstZuruecksetzen();
    },
  });
}
`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-sub-selbst-ws-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, KERN.slice(0, a) + frueher + KERN.slice(b));
    const r = await widerspruchMitAbbruch(kopie);
    assert.ok(r.nachAbbruch.meldungen.includes(r.V.STRINGS.widerspruchFestgehalten), 'der Abbruch meldete „festgehalten“');
    assert.equal(r.nachAbbruch.umschlag, null, 'und verwarf den Zustand');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Dieselbe Klasse an „Erneut sichern“ im Selbstweg: ein Abbruch meldet nicht „gesichert“ und verwirft den Zustand nicht;
   der nächste Versuch gibt die Datei unverändert heraus. Rot-Beweis: die frühere Fassung meldete und verwarf auch beim Abbruch. */
const ERNEUT_NEU = "        if (!weg || weg === 'abgebrochen' || weg === 'vorschau') return;\n";
async function erneutSichernMitAbbruch(htmlPfad) {
  const k = ladeMitAusgabe(htmlPfad ? { htmlPfad, backen: true } : undefined);
  const { V } = k;
  await V.depotAnlegen(ANKER);
  const eintrag = await V.subDepotAnlegen({ bezeichnung: 'Depot Oma', inhaberin: 'Oma', verwaltungsTyp: 'verwaltet' }, SUB_PW);
  const quelle = V.subDepotBlackboxExportieren(eintrag.depotUUID);
  const modale = [];
  const meldungen = [];
  V.ui.modal = (o) => { modale.push(o); };
  V.ui.toast = (t) => { meldungen.push(String(t)); };
  const felder = { 'ssb-datei': { files: [{ text: async () => JSON.stringify(quelle) }] }, 'ssb-pw': { value: SUB_PW } };
  const echt = k.document.getElementById.bind(k.document);
  k.document.getElementById = (id) => (felder[id] ? Object.assign(felder[id], { hidden: true, textContent: '' }) : echt(id));
  const ziele = [null, '/ziel/oma.vivodepot'];
  const geschrieben = [];
  k.window.__TAURI__ = { dialog: { save: async () => ziele.shift() }, fs: { writeFile: async (p, bytes) => { geschrieben.push(Buffer.from(bytes)); } } };
  V.flowSubDepotSelbstbedienung();
  await modale[0].onPrimaer(() => {});
  assert.equal(modale.length, 2, 'Vorbedingung: die Aktionen nach dem Öffnen');
  let geschlossen = 0;
  await modale[1].zweitAktion.handler(() => { geschlossen++; });   // 1. Versuch: abgebrochen
  const nachAbbruch = { meldungen: [...meldungen], geschlossen, umschlag: V._subSelbstUmschlagHalter() };
  return { V, quelle, nachAbbruch, meldungen, geschrieben, weiter: () => modale[1].zweitAktion.handler(() => { geschlossen++; }), geschlossen: () => geschlossen };
}
test('[Sub-Selbst·Erneut-sichern·Abbruch] abgebrochene Ausgabe: keine Meldung „gesichert“, der Zustand bleibt; der nächste Versuch sichert', async () => {
  const r = await erneutSichernMitAbbruch();
  const gesichert = r.V.STRINGS.subSelbstExportiert;
  assert.ok(!r.nachAbbruch.meldungen.includes(gesichert), 'nach dem Abbruch keine Meldung „gesichert“');
  assert.equal(r.nachAbbruch.geschlossen, 0, 'der Dialog bleibt offen');
  assert.ok(r.nachAbbruch.umschlag, 'der Zustand bleibt');
  await r.weiter();
  assert.equal(r.geschrieben.length, 1, 'der zweite Versuch gibt die Datei heraus');
  assert.deepEqual(JSON.parse(r.V.magicStrippen(r.geschrieben[0].toString('utf8')).json), r.quelle, 'unverändert, kein Re-Encrypt');
  assert.ok(r.meldungen.includes(gesichert), 'erst jetzt „gesichert“');
  assert.equal(r.V._subSelbstUmschlagHalter(), null, 'erst nach dem Sichern wird der Zustand verworfen');
});
test('[Sub-Selbst·Erneut-sichern·Abbruch·Rot-Beweis] ohne die Prüfung des Wegs meldete der Abbruch „gesichert“ und verwarf den Zustand', async () => {
  assert.equal(KERN.split(ERNEUT_NEU).length, 2, 'Vorbedingung: die Prüfung steht einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-sub-selbst-erneut-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, KERN.replace(ERNEUT_NEU, ''));
    const r = await erneutSichernMitAbbruch(kopie);
    assert.ok(r.nachAbbruch.meldungen.includes(r.V.STRINGS.subSelbstExportiert), 'der Abbruch meldete „gesichert“');
    assert.equal(r.nachAbbruch.umschlag, null, 'und verwarf den Zustand');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
