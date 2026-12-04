'use strict';
/* Passwortwechsel im Selbstweg eines Sub-Depots (Klasse Sperre/Selbst-Einlass): „Passwort gewechselt“ steht erst da, wenn die neu
   verschlüsselte Datei hinausging. Bricht die Person das Sichern ab, bleibt der Dialog offen, der geprüfte Zustand (alte Datei, altes
   Passwort) bleibt, und ein neuer Versuch ist möglich; die dann gesicherte Datei öffnet mit dem neuen Passwort, nicht mit dem alten.
   Ableitung und Verschlüsselung sind unverändert; geprüft wird nur der Zeitpunkt von Meldung und Verwerfen.
   Rot-Beweis: ohne die Prüfung des Ausgabewegs meldete der Abbruch „gewechselt“ und verwarf den Zustand. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const ANKER = 'pw-abbruch-anker-2026';
const ALT = 'pw-abbruch-inhaberin-alt-2026';
const NEU = 'pw-abbruch-inhaberin-neu-2026-xyz';
const PRUEFUNG = "      if (!weg || weg === 'abgebrochen' || weg === 'vorschau') { zeigeFehler(STRINGS.saveStatusAenderungenNichtGesichert); return; }\n";

async function wechselMitAbbruch(htmlPfad) {
  const k = ladeMitAusgabe(htmlPfad ? { htmlPfad, backen: true } : undefined);
  const { V } = k;
  await V.depotAnlegen(ANKER);
  const eintrag = await V.subDepotAnlegen({ bezeichnung: 'Depot Oma', inhaberin: 'Oma', verwaltungsTyp: 'verwaltet' }, ALT);
  const quelle = V.subDepotBlackboxExportieren(eintrag.depotUUID);
  const modale = [];
  const meldungen = [];
  V.ui.modal = (o) => { modale.push(o); };
  V.ui.toast = (t) => { meldungen.push(String(t)); };
  const feld = (o) => Object.assign({ hidden: true, textContent: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, removeAttribute() {}, focus() {} }, o);
  const felder = { 'ssb-datei': feld({ files: [{ text: async () => JSON.stringify(quelle) }] }), 'ssb-pw': feld({ value: ALT }), 'ssb-neu': feld({ value: NEU }), 'ssb-neu2': feld({ value: NEU }), 'ssb-neu-fehler': feld({}) };
  const echt = k.document.getElementById.bind(k.document);
  k.document.getElementById = (id) => felder[id] || echt(id);
  const ziele = [null, '/ziel/oma.vivodepot'];
  const geschrieben = [];
  k.window.__TAURI__ = { dialog: { save: async () => ziele.shift() }, fs: { writeFile: async (p, bytes) => { geschrieben.push(Buffer.from(bytes)); } } };
  V.flowSubDepotSelbstbedienung();
  await modale[0].onPrimaer(() => {});
  await modale[1].onPrimaer(() => {});
  const dialog = modale[2];
  assert.ok(dialog && typeof dialog.onPrimaer === 'function', 'Vorbedingung: der Passwort-Dialog');
  let geschlossen = 0;
  await dialog.onPrimaer(() => { geschlossen++; });   // 1. Versuch: abgebrochen
  const nachAbbruch = { meldungen: [...meldungen], geschlossen, umschlag: V._subSelbstUmschlagHalter(), passwort: V._subSelbstPasswortHalter(), fehler: felder['ssb-neu-fehler'] };
  return { V, nachAbbruch, meldungen, geschrieben, weiter: () => dialog.onPrimaer(() => { geschlossen++; }), geschlossen: () => geschlossen };
}

test('[Sub-Selbst·Passwortwechsel·Abbruch] abgebrochene Ausgabe: keine Meldung „gewechselt“, Zustand bleibt; gelungene: die Datei öffnet nur mit dem neuen Passwort', async () => {
  const r = await wechselMitAbbruch();
  const gewechselt = r.V.STRINGS.subSelbstPwGewechselt;
  assert.ok(!r.nachAbbruch.meldungen.includes(gewechselt), 'nach dem Abbruch steht nicht „gewechselt“ da');
  assert.equal(r.nachAbbruch.geschlossen, 0, 'der Dialog bleibt offen');
  assert.ok(r.nachAbbruch.umschlag, 'der geprüfte Zustand bleibt');
  assert.equal(r.nachAbbruch.passwort, ALT, 'es gilt weiter das alte Passwort');
  assert.equal(r.nachAbbruch.fehler.hidden, false, 'der Dialog sagt, dass nichts gesichert ist');
  assert.equal(r.geschrieben.length, 0, 'Vorbedingung: der erste Versuch schrieb nichts');
  await r.weiter();
  assert.equal(r.geschrieben.length, 1, 'der zweite Versuch gibt die neue Datei heraus');
  assert.ok(r.meldungen.includes(gewechselt), 'erst jetzt „gewechselt“');
  assert.equal(r.geschlossen(), 1);
  assert.equal(r.V._subSelbstUmschlagHalter(), null, 'erst nach dem Sichern wird der Zustand verworfen');
  const datei = JSON.parse(r.V.magicStrippen(r.geschrieben[0].toString('utf8')).json);
  const inhalt = (await r.V.subDepotEntsiegeln(datei, NEU)).inhalt;
  assert.equal(inhalt.verwaltungsTyp, 'verwaltet', 'die neue Datei öffnet mit dem neuen Passwort');
  await assert.rejects(() => r.V.subDepotEntsiegeln(datei, ALT), 'und nicht mit dem alten');
});

test('[Sub-Selbst·Passwortwechsel·Abbruch·Rot-Beweis] ohne die Prüfung des Ausgabewegs meldete der Abbruch „gewechselt“ und verwarf den Zustand', async () => {
  assert.equal(KERN.split(PRUEFUNG).length, 2, 'Vorbedingung: die Prüfung steht einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-sub-selbst-pw-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, KERN.replace(PRUEFUNG, ''));
    const r = await wechselMitAbbruch(kopie);
    assert.ok(r.nachAbbruch.meldungen.includes(r.V.STRINGS.subSelbstPwGewechselt), 'der Abbruch meldete „gewechselt“');
    assert.equal(r.nachAbbruch.umschlag, null, 'und verwarf den Zustand');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
