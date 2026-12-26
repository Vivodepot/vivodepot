'use strict';
/* Probe: der Export `xoev-verwaltung` gibt FIM aus (18.12.2026).
   Die Kennung bleibt (gespeicherte Einstellungen, Rechtsraum-Modul, alte Dateien), der Inhalt ist der FIM-Export
   `fim-json`: FIM-Baukasten (XDatenfelder, Fassung je Baustein wie im Portal), je Feld Kennung und gepinnte Fassung (U2-ADR-456), Bezugsstand
   `stand` der Bezugstabelle. Das frühere eigene JSON (`vivodepot.verwaltung.0001`) wird nicht mehr geschrieben, aber weiter
   gelesen (tests/import-erkennung-xoev-fim.test.js). Das Standards-Register führt den Weg unter dem FIM-Eintrag, der
   Wächter der Ausgabewege meldet für ihn keine Lücke mehr; das PDF steht im selben Herausgabe-Fenster daneben.
   Gemessen am geladenen Kern und an den Register-Dateien. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

async function frisch() {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  k.V.sektorFeldSetzen('administration', 'bundidVerificationLevel', 'hoch');
  k.V.sektorFeldSetzen('administration', 'mainEmailAddress', 'maria@example.de');
  return k;
}
const ohneZeit = (o) => Object.assign({}, o, { erstelltAm: '<zeit>' });

test('[Verwaltung·FIM] der Export xoev-verwaltung ist der FIM-Export, mit Bezug je Feld', async () => {
  const { V } = await frisch();
  const x = V.kernAPI.exportiere('xoev-verwaltung', { sensibel: true });
  const f = V.kernAPI.exportiere('fim-json', { sensibel: true });
  assert.deepEqual(ohneZeit(x), ohneZeit(f), 'derselbe Inhalt wie fim-json');
  assert.equal(x.bezugsdatensatz, 'fim-baukasten');
  assert.match(String(x.bezugsstand), /^\d{4}-\d{2}-\d{2}$/, 'Bezugsstand des Baukastens');
  assert.equal(x.nachrichtentyp, undefined, 'kein eigenes Nachrichtenformat mehr');
  const stufe = x.felder.find((z) => z.kennung === 'administration.bundidVerificationLevel');
  assert.ok(stufe && stufe.fimFeld && /^F\d+$/.test(stufe.fimFeld.id) && stufe.fimFeld.fassung, 'Kennung und Fassung des Baukastens am Feld: ' + JSON.stringify(stufe));
  assert.equal(x.stammdaten.email, 'maria@example.de');
});

test('[Verwaltung·FIM·Rot-Beweis] das frühere eigene JSON fiele auf: es trägt weder Bezugsdatensatz noch Bezüge', () => {
  const frueher = { nachrichtentyp: 'vivodepot.verwaltung.0001', datensatz: { email: 'maria@example.de' } };
  assert.notEqual(frueher.bezugsdatensatz, 'fim-baukasten');
  assert.equal(Array.isArray(frueher.felder), false);
});

test('[Verwaltung·FIM·Register] der Weg steht unter FIM; der Eintrag des eigenen JSON nennt ihn nur noch beim Einlesen', () => {
  const reg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'standards-register', 'xml-xsd.json'), 'utf8'));
  const zeilen = Array.isArray(reg) ? reg : (reg.eintraege || reg.standards || Object.values(reg).find(Array.isArray));
  const fim = zeilen.find((r) => r.id === 'fim-baukasten-xdatenfelder');
  const eigen = zeilen.find((r) => r.id === 'verwaltungs-stammdaten');
  assert.ok(fim.exportwege.includes('xoev-verwaltung') && fim.importwege.includes('xoev-verwaltung'));
  assert.deepEqual(eigen.exportwege, [], 'das eigene JSON wird nicht mehr geschrieben');
  assert.ok(eigen.importwege.includes('xoev-verwaltung'), 'und weiter gelesen');
});

test('[Verwaltung·FIM·Lücke] die Grundlinie der Ausgabewege führt format:xoev-verwaltung nicht mehr', () => {
  const g = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'ausgabe-grundsatz-grundlinie.json'), 'utf8'));
  assert.equal(g.luecken['format:xoev-verwaltung'], undefined);
});

test('[Verwaltung·FIM·PDF] im Herausgabe-Fenster der Verwaltung steht das PDF neben dem Format', async () => {
  const { V } = await frisch();
  const formen = V._herausgabeFormen('administration').map((f) => f.id);
  assert.ok(formen.includes('pdf'), JSON.stringify(formen));
  assert.ok(formen.includes('xoev-verwaltung') || formen.includes('fim-json'), JSON.stringify(formen));
});

test('[Verwaltung·FIM·drei Wege] über die Oberfläche führt die Wahl Datei, „Als PDF“ und „Link senden“ mit QR', async () => {
  const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
  const k = ladeMitAusgabe();
  const { V } = k;
  await V.depotAnlegen('verwaltung-fim-drei-wege-2026!');
  V.akteurSelbstErklaeren('Testerin');
  V.betreteApp();
  V.sektorFeldSetzen('administration', 'bundidVerificationLevel', 'hoch');   // geht ohne Haken mit; eine E-Mail hielte die Übersicht als sensibel zurück
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  V.flowFormatExport('xoev-verwaltung');
  assert.equal(modale.length, 1, 'die Übersicht öffnet sich');
  await modale[0].onPrimaer(() => {});
  for (let i = 0; i < 200 && modale.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  const wahl = modale[modale.length - 1];
  assert.equal(wahl.primaerLabel, V.STRINGS.herunterladenKnopf, 'erster Knopf: die Datei');
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.antwortPdfKnopf, 'zweiter Knopf: das PDF');
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ mit QR steht daneben');
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  assert.match(k.gefangen[0].name, /\.pdf$/);
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'die Datei wurde ausgegeben');
  const x = JSON.parse((await k.bytes(1)).toString('utf8'));
  assert.equal(x.bezugsdatensatz, 'fim-baukasten', 'die Datei ist FIM');
});
