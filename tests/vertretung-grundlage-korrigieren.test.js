'use strict';
/* Probe: Wer ein Sub-Depot selbst führt, kann die Grundlage der Vertretung an der geöffneten Karte korrigieren. Ein gespeicherter
   Verweis auf eine Vollmacht erscheint nur, solange er zur Grundlage passt. Änderungen an der Karte gehen in den Umschlag.
   Rot-Beweise: [Rot] nimmt die jeweilige Bedingung aus dem Kern. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const SUB_PW = 'Korrektur-Sub-2026!';
const VOLLMACHT = { id: 'vm-probe-1', instrument: 'enduring-power-of-attorney', dateOfLastChange: '2025-03-01' };
const BESTELLUNG = { id: 'bb-probe-1', instrument: 'custodian-appointment', appointedSince: '2024-02-01' };
const DATUM_V = /01\.03\.2025/;
const DATUM_B = /01\.02\.2024/;

async function sub(V, grundlage) {
  await V.depotAnlegen('Korrektur-Anker-2026!');
  V.akteurSelbstErklaeren('Tochter');
  const angabe = { vorname: 'Ilse', verwaltungsTyp: 'verwaltet' };
  if (grundlage) angabe.vertretungsGrundlage = grundlage;
  const e = await V.subDepotAnlegen(angabe, SUB_PW);
  await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  V.subKontextBetreten(e.depotUUID);
  const d = V.getData();
  d.sektoren.advanceCare = d.sektoren.advanceCare || {};
  d.sektoren.advanceCare.provisionInstruments = [Object.assign({}, VOLLMACHT), Object.assign({}, BESTELLUNG)];
  return e;
}
function mitKern(ersetzen, fn) {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(kern.split(ersetzen[0]).length, 2, 'die Stelle steht im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-grundlage-k-'));
  const kopie = path.join(dir, 'kern.html');
  fs.writeFileSync(kopie, kern.replace(ersetzen[0], ersetzen[1]));
  return Promise.resolve(fn(ladeKern({ htmlPfad: kopie, backen: true }).V)).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}
const auswahl = (V, fn, e) => { const o = []; V[fn]({ appendChild: (x) => o.push(x) }, e); return o; };

test('[Korrektur] eine gesetzte Grundlage lässt sich ändern, die Art folgt', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, 'elterliche_sorge'), true);
  assert.equal(V._delegationsRecht().grundlage, 'elterliche_sorge');
  assert.equal(V._aktuelleVertretungsArt(), 'gesetzlich');
});

test('[Korrektur] leer nimmt eine gewählte Grundlage zurück, eine frühere Angabe bleibt', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, ''), true);
  assert.equal(V._delegationsRecht().grundlage, null);
  assert.equal(V._aktuelleVertretungsArt(), 'ohne');
  V.sessionSubKeys.get(e.depotUUID).inhalt.vertretungsGrundlage = 'betreuung';
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, ''), false);
  assert.equal(V._delegationsRecht().grundlage, 'betreuung');
});

test('[Korrektur] Platz ungleich 0 oder ohne Master: abgewiesen, nichts geschrieben', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  const sitz = V.sessionSubKeys.get(e.depotUUID);
  sitz.platz = 1;
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, 'elterliche_sorge'), false);
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, ''), false);
  sitz.platz = 0;
  const master = sitz.master;
  sitz.master = null;
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, 'elterliche_sorge'), false);
  sitz.master = master;
  assert.equal(sitz.inhalt.vertretungsGrundlage, 'vorsorge');
});

test('[Verweis] Vollmacht bei gesetzlicher Grundlage: an der Karte und in der Vertretungsangabe nicht genannt; zurück: wieder da', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  assert.equal(V.subDepotVollmachtSetzen(e.depotUUID, VOLLMACHT.id), true);
  assert.match(V.anlassVertretung().eigenschaftText, DATUM_V);
  V.subDepotGrundlageSetzen(e.depotUUID, 'elterliche_sorge');
  assert.equal(V._vertretungsVollmachtLesen(e), null);
  assert.doesNotMatch(V.vertretungsGrundlageMitVollmacht(e), DATUM_V, 'Karte');
  assert.doesNotMatch(V.anlassVertretung().eigenschaftText, DATUM_V, 'Vertretungsangabe der Antwort');
  V.subDepotGrundlageSetzen(e.depotUUID, 'vorsorge');
  assert.match(V.anlassVertretung().eigenschaftText, DATUM_V, 'der Verweis blieb gespeichert');
});

test('[Verweis] Betreuerbestellung gehört zur gesetzlichen Betreuung, nicht zur Vollmacht und nicht zur elterlichen Sorge', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'gesetzliche_betreuung');
  assert.equal(V.subDepotVollmachtSetzen(e.depotUUID, VOLLMACHT.id), false, 'keine Vorsorgevollmacht bei gesetzlicher Betreuung');
  assert.equal(V.subDepotVollmachtSetzen(e.depotUUID, BESTELLUNG.id), true);
  assert.match(V.anlassVertretung().eigenschaftText, DATUM_B);
  V.subDepotGrundlageSetzen(e.depotUUID, 'vorsorge');
  assert.doesNotMatch(V.anlassVertretung().eigenschaftText, DATUM_B);
  V.subDepotGrundlageSetzen(e.depotUUID, 'elterliche_sorge');
  assert.doesNotMatch(V.vertretungsGrundlageMitVollmacht(e), DATUM_B);
});

test('[Verweis] die Auswahl bietet nur passende Zeilen an; ohne bekannte Grundlage bleibt ein Verweis erhalten', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  assert.deepEqual(auswahl(V, '_vollmachtAuswahlFuellen', e).map((o) => o.value), ['', VOLLMACHT.id]);
  V.subDepotVollmachtSetzen(e.depotUUID, VOLLMACHT.id);
  V.subDepotGrundlageSetzen(e.depotUUID, '');
  assert.match(V.vertretungsGrundlageMitVollmacht(e), DATUM_V);
});

test('[Karte] die Auswahl zeigt die aktuelle Grundlage; eine frühere Angabe steht als erste Zeile', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  const o = auswahl(V, '_grundlageAuswahlFuellen', e);
  assert.equal(o.filter((x) => x.selected === true).map((x) => x.value).join(), 'vorsorge');
  assert.ok(!o.some((x) => x.value === 'betreuung'), 'nicht mehr wählbar');
  V.sessionSubKeys.get(e.depotUUID).inhalt.vertretungsGrundlage = 'betreuung';
  const alt = auswahl(V, '_grundlageAuswahlFuellen', e);
  assert.equal(alt[0].value, '');
  assert.equal(alt[0].textContent, 'Betreuungsvollmacht');
  assert.equal(alt[0].selected, true);
});

test('[Karte·Sichern] eine Änderung an der Karte steht nach dem Schließen und Öffnen im Sub-Depot', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  await V.subKontextVerlassen();
  V.subDepotVollmachtSetzen(e.depotUUID, VOLLMACHT.id);
  V.subDepotGrundlageSetzen(e.depotUUID, 'general');
  await V._karteSubAenderungSichern(e.depotUUID, {});
  V.subDepotVertrauenSchliessen(e.depotUUID);
  await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  assert.equal(V.sessionSubKeys.get(e.depotUUID).inhalt.vertretungsGrundlage, 'general');
  assert.equal((V._vertretungsVollmachtLesen(e) || {}).ref, VOLLMACHT.id);
});

test('[Klasse] Grundlage und Beziehung aus dem Export (im Sub-Kontext) stehen nach Verlassen und Schließen im Sub-Depot', async () => {
  const { V } = ladeKern();
  const e = await sub(V, null);
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, 'gesetzliche_betreuung'), true);
  assert.equal(V.subDepotBeziehungSetzen(e.depotUUID, 'CHILD'), true);
  await V.subKontextVerlassen();
  V.subDepotVertrauenSchliessen(e.depotUUID);
  await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  const inhalt = V.sessionSubKeys.get(e.depotUUID).inhalt;
  assert.equal(inhalt.vertretungsGrundlage, 'gesetzliche_betreuung');
  assert.equal(inhalt.beziehungZu, 'CHILD');
});

test('[Versionstor] neuere Fassung, nur an der Karte geöffnet: kein Schreiben, der Umschlag bleibt', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  await V.subKontextVerlassen();
  V.subDepotVollmachtSetzen(e.depotUUID, VOLLMACHT.id);
  const inhalt = V.sessionSubKeys.get(e.depotUUID).inhalt;
  inhalt.schemaVersion = 99999;
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, 'general'), false);
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, ''), false);
  assert.equal(V.subDepotVollmachtSetzen(e.depotUUID, ''), false);
  assert.equal(V.subDepotBeziehungSetzen(e.depotUUID, 'CHILD'), false);
  assert.equal(inhalt.vertretungsGrundlage, 'vorsorge');
  assert.equal(V._delExportGrundlageHTML(e.depotUUID, null), '', 'keine Auswahl im Export');
});

test('[Versionstor] neuere Fassung nach dem Betreten und ein nicht gehobenes Sub-Depot: kein Schreiben', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  await V.subKontextVerlassen();
  V._subMigrationFehler.set(e.depotUUID, { ok: false });
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, 'general'), false);
  V._subMigrationFehler.delete(e.depotUUID);
  V.sessionSubKeys.get(e.depotUUID).inhalt.schemaVersion = 99999;
  V.subKontextBetreten(e.depotUUID);
  await V.subKontextVerlassen();
  assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, 'general'), false);
  assert.equal(V.sessionSubKeys.get(e.depotUUID).inhalt.vertretungsGrundlage, 'vorsorge');
});

test('[Karte·Sichern] scheitert das Versiegeln, gilt wieder der Stand von vorher', async () => {
  const { V } = ladeKern();
  const e = await sub(V, 'vorsorge');
  await V.subKontextVerlassen();
  const stand = V._karteSubStand(e.depotUUID);
  V.subDepotGrundlageSetzen(e.depotUUID, 'general');
  e.umschlag = Object.assign({}, e.umschlag, { pbkdf2: null });
  assert.equal(await V._karteSubAenderungSichern(e.depotUUID, stand), false);
  assert.equal(V.sessionSubKeys.get(e.depotUUID).inhalt.vertretungsGrundlage, 'vorsorge');
});

test('[Karte·Wächter] jede Auswahl der Karte, die das Sub-Depot ändert, sichert in den Umschlag', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const i = kern.indexOf('\nfunction renderVerwalteteDepots(');
  assert.ok(i > 0);
  const rumpf = kern.slice(i, kern.indexOf('\n}\n', i));
  assert.equal((rumpf.match(/subDepot(Vollmacht|Grundlage)Setzen\(/g) || []).length, 2);
  assert.equal((rumpf.match(/_karteSubAenderungSichern\(e\.depotUUID, stand\)/g) || []).length, 2);
  assert.doesNotMatch(rumpf, /subDepot(Vollmacht|Grundlage)Setzen\([^\n]*speichernOderFehlschlagMarkieren/);
});

test('[Rot] ohne Neu-Versiegeln ist die Änderung an der Karte nach dem Schließen weg', () => mitKern(
  ['  try { await subDepotNeuVersiegeln(depotUUID); }\n  catch (_) { Object.assign(sessionSubKeys.get(depotUUID).inhalt, stand); markiereSpeichernFehlgeschlagen(_); return false; }\n  return speichernOderFehlschlagMarkieren();', '  return speichernOderFehlschlagMarkieren();'],
  async (V) => {
    const e = await sub(V, 'vorsorge');
    await V.subKontextVerlassen();
    V.subDepotGrundlageSetzen(e.depotUUID, 'general');
    await V._karteSubAenderungSichern(e.depotUUID, {});
    V.subDepotVertrauenSchliessen(e.depotUUID);
    await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
    assert.equal(V.sessionSubKeys.get(e.depotUUID).inhalt.vertretungsGrundlage, 'vorsorge');
  },
));

test('[Rot] ohne Passt-Prüfung nennt die Angabe die Vollmacht auch bei elterlicher Sorge', () => mitKern(
  ['\n    .filter((z) => _vollmachtPasstZurGrundlage(z, inhalt.vertretungsGrundlage));', ';'],
  async (V) => {
    const e = await sub(V, 'vorsorge');
    V.subDepotVollmachtSetzen(e.depotUUID, VOLLMACHT.id);
    V.subDepotGrundlageSetzen(e.depotUUID, 'elterliche_sorge');
    assert.match(V.anlassVertretung().eigenschaftText, DATUM_V);
  },
));

test('[Rot] ohne die Prüfung von Platz und Master schreibt auch ein Fach-Zugang', () => mitKern(
  ['!!(sitz && sitz.inhalt && sitz.platz === 0 && sitz.master)', '!!(sitz && sitz.inhalt)'],
  async (V) => {
    const e = await sub(V, 'vorsorge');
    V.sessionSubKeys.get(e.depotUUID).platz = 1;
    assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, 'elterliche_sorge'), true);
  },
));

test('[Rot] ohne den Zweig für leer lässt sich eine Grundlage nicht zurücknehmen', () => mitKern(
  ["    if (!bisher || !bisher.grundlageWaehlbar) return false;\n    sitz.inhalt.vertretungsGrundlage = null;", '    return false;'],
  async (V) => {
    const e = await sub(V, 'vorsorge');
    assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, ''), false);
    assert.equal(V._delegationsRecht().grundlage, 'vorsorge');
  },
));

test('[Rot] ohne Versionstor im Setzer schreibt die Karte in ein neueres Sub-Depot', () => mitKern(
  ['sitz.master) && !_istNeuereFassung(sitz.inhalt) &&', 'sitz.master) &&'],
  async (V) => {
    const e = await sub(V, 'vorsorge');
    await V.subKontextVerlassen();
    V.sessionSubKeys.get(e.depotUUID).inhalt.schemaVersion = 99999;
    assert.equal(V.subDepotGrundlageSetzen(e.depotUUID, 'general'), true);
  },
));

test('[Rot] ohne Rücknahme bleibt nach gescheitertem Versiegeln der ungesicherte Wert stehen', () => mitKern(
  ['catch (_) { Object.assign(sessionSubKeys.get(depotUUID).inhalt, stand); markiereSpeichernFehlgeschlagen(_); return false; }', 'catch (_) { markiereSpeichernFehlgeschlagen(_); return false; }'],
  async (V) => {
    const e = await sub(V, 'vorsorge');
    await V.subKontextVerlassen();
    const stand = V._karteSubStand(e.depotUUID);
    V.subDepotGrundlageSetzen(e.depotUUID, 'general');
    e.umschlag = Object.assign({}, e.umschlag, { pbkdf2: null });
    await V._karteSubAenderungSichern(e.depotUUID, stand);
    assert.equal(V.sessionSubKeys.get(e.depotUUID).inhalt.vertretungsGrundlage, 'general');
  },
));
