'use strict';
/* Speicheranzeige rot ohne Sicherungskopie (Entscheidung 17.11.2026):
   „Ist noch keine Sicherungskopie gemacht oder ist die Sicherung fällig, droht Datenverlust. Das ist kritisch und wird rot, mit dem Knopf
   ‚Sicherungskopie erstellen‘. Ein grüner Haken ohne Sicherungskopie entfällt.“
   Vorher galt das nur im WebKit-Tab; in jedem anderen Browser stand nach dem Anlegen „Auf diesem Gerät aktuell ✓“.
   Belegt:
     • [1] nie gesichert: rot mit Knopf, kein Haken; [2] gesichert und nicht fällig: „aktuell“, auch nach weiteren Änderungen;
       [3] Schwelle der Erinnerung erreicht: rot;
     • [4] die Anzeige selbst: Klasse, Kurztitel, Name des Info-Zeichens, Beschriftung des Knopfs; ein Klick erstellt die Sicherungskopie,
       danach steht die Anzeige auf gesichert;
     • [5] im Sub-Depot gilt die Sicherungskopie des Anker-Depots, und eine Änderung dort zählt an seinem Stand mit;
     • [6] kommt ein neuer Code im Sub-Depot nirgends an, trägt der Stand des Anker-Depots danach wieder den Merker „Code in der Datei“;
     • [Rot-Beweis] ein Kern mit dem früheren Modell fällt in [1] und [3] durch, einer, der den Stand aus der Sicht liest, in [5],
       einer, dessen Rückweg den Stand der Sicht festhält, in [6]. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const PW = 'speicherstatus-rot-pw';
const SUB_PW = 'speicherstatus-rot-sub-pw';

function kern(opt) {
  return ladeKern(Object.assign({ indexedDB: createIdbMock(), location: HOSTED, zusatzBindungen: ['renderSaveStatus', '_whcKontrolleEinrichten'] }, opt || {}));
}
async function angelegt(opt) {
  const k = kern(opt);
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Maria');
  await k.V._internAutoSpeichernAbschluss();
  assert.equal(k.V.internerSpeicherModus(), true, 'Vorbedingung: Speicher auf dem Gerät');
  assert.equal(k.V.webkitTabMitFrist(), false, 'Vorbedingung: kein WebKit-Tab');
  return k;
}
async function aendern(V) {
  V.markiereUngespeichert(1);
  await V._internAutoSpeichernAbschluss();
  assert.equal(V.ungespeichertAnzahl(), 0, 'Vorbedingung: auf dem Gerät gesichert');
}
async function nieGesichert(opt) {
  const { V } = await angelegt(opt);
  await aendern(V);
  return V.saveStatusModell();
}
async function faellig(opt) {
  const { V } = await angelegt(opt);
  V.markiereAlsDateiGesichert();
  await aendern(V);
  const tage = V.exportErinnerungModell().schwelleTage;
  V.getData().sicherungsStand.letzteDateiIso = new Date(Date.now() - (tage + 1) * 86400000).toISOString();
  assert.equal(V.exportErinnerungModell().faellig, true, 'Vorbedingung: fällig');
  return V.saveStatusModell();
}
async function subBetreten(V, vorher) {
  const e = await V.subDepotAnlegen({ bezeichnung: 'Depot Lena', inhaberin: 'Lena', verwaltungsTyp: 'verwaltet' }, SUB_PW);
  await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  if (vorher) await vorher();
  V.markiereAlsDateiGesichert();
  V.subKontextBetreten(e.depotUUID);
  await V._internAutoSpeichernAbschluss();
  assert.equal(V.imSubKontext(), true, 'Vorbedingung: Sub-Kontext aktiv');
}
/* Sicherungskopie im Anker-Depot, dann eine Änderung im Sub-Depot. */
async function imSubDepotGeaendert(opt) {
  const { V } = await angelegt(opt);
  await subBetreten(V);
  const vorher = V.ankerDaten().sicherungsStand.aenderungenDanach;
  await aendern(V);
  return { zustand: V.saveStatusModell().zustand, dazu: V.ankerDaten().sicherungsStand.aenderungenDanach - vorher };
}
/* Die Datei trägt den Code; im Sub-Depot wird ein neuer eingerichtet, das Speichern scheitert. Gibt den Merker danach zurück. */
async function neuerCodeKommtNichtAn(opt) {
  const { V, document } = await angelegt(opt);
  await subBetreten(V, () => V.whcHuelleWickeln(PW, V.whcCodeErzeugen().slice(0, V.WHC_STELLEN)));
  const stand = V.ankerDaten().sicherungsStand;
  assert.equal(stand.whcInDatei, true, 'Vorbedingung: die Datei trägt den Code');
  V.VdStore._backendSetzen({ art: 'mock-fehler', setzen: () => Promise.reject(new Error('Schreiben scheitert')),
    holen: async () => null, liste: async () => [], loeschen: async () => {} });
  const meldungen = [];
  V.ui.toast = (text) => { meldungen.push(String(text)); };
  const code = V.whcCodeErzeugen();
  const stub = document.getElementById;
  document.getElementById = (id) => (id === 'whc-kontrolle' ? { value: code } : stub(id));
  await V.__zusatz._whcKontrolleEinrichten(code, PW, false, () => {}, () => {});
  document.getElementById = stub;
  await V._internAutoSpeichernAbschluss();
  assert.ok(meldungen.includes(String(V.STRINGS.zugangUnveraendert)), 'Vorbedingung: der neue Code kam nirgends an: ' + JSON.stringify(meldungen));
  assert.equal(V.ankerDaten().sicherungsStand, stand, 'derselbe Stand');
  return stand.whcInDatei;
}
async function mitKern(anker, ersatz, fn) {
  assert.equal(KERN.split(anker).length - 1, 1, 'Vorbedingung: Anker ' + anker);
  const tmp = path.join(os.tmpdir(), 'speicherstatus-rot-' + process.pid + '-' + Date.now() + '.html');
  fs.writeFileSync(tmp, KERN.replace(anker, () => ersatz));
  try { return await fn({ htmlPfad: tmp, backen: true }); } finally { fs.unlinkSync(tmp); }
}

test('[Speicher·rot·1] nie gesichert: rot mit Knopf, kein Haken', async () => {
  const m = await nieGesichert();
  assert.equal(m.zustand, 'keine-datei');
  assert.equal(m.knopfAktiv, true);
});

test('[Speicher·rot·2] gesichert und nicht fällig: „aktuell“, auch nach weiteren Änderungen', async () => {
  const { V } = await angelegt();
  V.markiereAlsDateiGesichert();
  assert.equal(V.saveStatusModell().zustand, 'als-datei');
  await aendern(V);
  assert.equal(V.exportErinnerungModell().faellig, false, 'Vorbedingung: nicht fällig');
  const m = V.saveStatusModell();
  assert.equal(m.zustand, 'intern-aktuell');
  assert.equal(m.knopfAktiv, false);
});

test('[Speicher·rot·3] Schwelle der Erinnerung erreicht: rot mit Knopf', async () => {
  const m = await faellig();
  assert.equal(m.zustand, 'keine-datei');
  assert.equal(m.knopfAktiv, true);
});

test('[Speicher·rot·4] die Anzeige: Kurztitel und Knopf „Sicherungskopie erstellen“; der Klick erstellt sie', async () => {
  let geschrieben = 0;
  const { V, document } = await angelegt({
    showSaveFilePicker: async () => ({ name: 'probe.vivodepot', createWritable: async () => ({ write: async () => {}, close: async () => { geschrieben++; } }) }),
  });
  await aendern(V);
  const el = document.getElementById('tb-save-status');
  const klassen = new Set();
  el.classList = { add: (k) => klassen.add(k), remove: (k) => klassen.delete(k), contains: (k) => klassen.has(k),
    toggle: (k, an) => ((an === undefined ? !klassen.has(k) : an) ? klassen.add(k) : klassen.delete(k)) };
  // Der Knoten-Stub gibt je Aufruf ein neues Element; hier bleiben die Teile der Anzeige dieselben.
  const teile = {};
  el.querySelector = (sel) => (teile[sel] = teile[sel] || document.createElement('span'));
  V.__zusatz.renderSaveStatus();
  assert.equal(klassen.has('ist-keine-datei'), true, 'rot');
  assert.equal(klassen.has('ist-gespeichert'), false, 'kein Haken');
  assert.equal(teile['.tb-save-text'].textContent, V.STRINGS.saveStatusKeineDateiKurz);
  const knopf = teile['.tb-save-knopf'];
  assert.equal(knopf.hidden, false);
  assert.ok(String(knopf.innerHTML).includes('Sicherungskopie erstellen'), 'Beschriftung wie im Menü');
  knopf.querySelector = () => null;   // volle Breite: der Knopf handelt direkt
  await knopf.onclick();
  assert.equal(geschrieben, 1, 'eine Datei ist geschrieben');
  assert.equal(V.saveStatusModell().zustand, 'als-datei');
  assert.equal(klassen.has('ist-keine-datei'), false, 'nicht mehr rot');
});

test('[Speicher·rot·5] im Sub-Depot gilt die Sicherungskopie des Anker-Depots, die Änderung zählt an seinem Stand', async () => {
  const r = await imSubDepotGeaendert();
  assert.equal(r.zustand, 'intern-aktuell', 'eine Sicherungskopie besteht und ist nicht fällig');
  assert.ok(r.dazu >= 1, 'die Änderung fehlt in der Datei und wird gezählt: ' + r.dazu);
});

test('[Speicher·rot·Rot-Beweis] mit dem früheren Modell stünde ohne Sicherungskopie und bei fälliger Sicherung „aktuell“', async () => {
  await mitKern('if (intern && !ohneCode && !exportErinnerungModell().faellig) return', 'if (intern && !ohneCode) return', async (opt) => {
    assert.equal((await nieGesichert(opt)).zustand, 'intern-aktuell', '[1] wäre rot');
    assert.equal((await faellig(opt)).zustand, 'intern-aktuell', '[3] wäre rot');
  });
});

test('[Speicher·rot·Rot-Beweis] aus der Sicht gelesen, stünde das Sub-Depot nach der Sicherungskopie weiter rot', async () => {
  await mitKern('  const depot = ankerDaten();\n  return (depot && depot.sicherungsStand', '  const depot = data;\n  return (depot && depot.sicherungsStand', async (opt) => {
    const r = await imSubDepotGeaendert(opt);
    assert.equal(r.zustand, 'keine-datei', '[5] wäre rot');
    assert.equal(r.dazu, 0, 'und die Änderung bliebe ungezählt');
  });
});

test('[Speicher·rot·6] kommt ein neuer Code im Sub-Depot nirgends an, gilt der Merker des Anker-Depots wieder', async () => {
  assert.equal(await neuerCodeKommtNichtAn(), true, 'die Datei trägt weiter den bisherigen Code');
});

test('[Speicher·rot·Rot-Beweis] hielte der Rückweg den Stand der Sicht fest, bliebe der Merker im Sub-Depot verloren', async () => {
  await mitKern('  const standVorher = _sicherungsStandDesDepots();', '  const standVorher = data && data.sicherungsStand;', async (opt) => {
    assert.equal(await neuerCodeKommtNichtAn(opt), false, '[6] wäre rot');
  });
});

module.exports = { PROBEN: [
  { fuer: '[Speicher·rot·1] nie gesichert: rot mit Knopf, kein Haken', diskriminante: nieGesichert },
] };
