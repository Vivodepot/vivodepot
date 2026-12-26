'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Das PDF des Antrags als Beilage neben der Datei im Standard, gebündelt (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Manche Fachstandards tragen den Antrag nicht in der Datei, sondern nennen ihn dort nur mit einer Kennung; die Datei des Antrags
   liegt daneben. `angabe: "beilage"` nennt den Pfad, an dem die Datei diese Kennung trägt. „Datei“ gibt dann ein Bündel aus
   (ZIP ohne Kompression): die Datei im Standard und die Beilage mit ihrer Kennung als Name. PDF und Link mit QR-Code bleiben für
   die Person einzeln erhältlich. Gehalten wird:
   · die Datei trägt die Kennung und keinen Inhalt; die Beilage trägt Kennung, Dateiname und die Bytes des PDF;
   · ohne gültige Kennung entsteht keine Datei (Grund `anhang-beilage-ohne-kennung`); Rot-Beweis: ohne `beilage` kein Bündel;
   · über die Oberfläche gibt „Datei“ ein ZIP mit Datei und `<kennung>.pdf` aus, „Als PDF“ ein PDF, und der Link steht daneben.
   Die Angaben sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const PDF = Buffer.from('%PDF-1.4\n% erfundene Probe-Beilage\n%%EOF\n');

function modul(kennung, ohneBeilage) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-beilage', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Beilage', wurzel: 'antrag',
    zuordnung: [
      { feld: 'familyName', ziel: 'person.name' },
      { fest: kennung || 'antrag-1', ziel: 'anlage.@dokumentid' },
      ohneBeilage ? { anhang: 'antrag-pdf', pflicht: true, ziel: 'anlage.inhalt' } : { anhang: 'antrag-pdf', angabe: 'beilage', pflicht: true, ziel: 'anlage.@dokumentid' },
      { anhang: 'antrag-pdf', angabe: 'dateiname', ziel: 'anlage.dateiname' },
    ],
  };
}
async function bereit() {
  const k = ladeMitAusgabe();
  const { V } = k;
  await V.depotAnlegen('format-beilage-2026!');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  return { k, V, modale };
}
// Die Einträge eines ZIP ohne Kompression (PKWARE APPNOTE 4.3.7, Verfahren 0): Name und Bytes je lokalem Kopf.
function zipEintraege(buf) {
  const raus = [];
  let i = 0;
  while (i + 30 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) {
    assert.equal(buf.readUInt16LE(i + 8), 0, 'ohne Kompression');
    const groesse = buf.readUInt32LE(i + 18);
    const nl = buf.readUInt16LE(i + 26);
    const xl = buf.readUInt16LE(i + 28);
    const name = buf.subarray(i + 30, i + 30 + nl).toString('utf8');
    const start = i + 30 + nl + xl;
    raus.push({ name, bytes: buf.subarray(start, start + groesse) });
    i = start + groesse;
  }
  return raus;
}

test('[Beilage] die Datei trägt die Kennung, nicht den Inhalt; die Beilage trägt Kennung, Dateiname und die Bytes', async () => {
  const { V } = await bereit();
  const kanal = V.formatModulZuExportKanal(modul());
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  assert.equal(kanal.beilagen, true);
  const o = { _antragPdf: { b64: PDF.toString('base64'), dateiname: 'Antrag.pdf' }, _beilagen: [], _anhangGruende: [] };
  const xml = kanal.baue(o);
  assert.match(xml, /<anlage dokumentid="antrag-1"><dateiname>Antrag\.pdf<\/dateiname><\/anlage>/);
  assert.doesNotMatch(xml, /<inhalt>/);
  assert.equal(o._beilagen.length, 1);
  assert.equal(o._beilagen[0].id, 'antrag-1');
  assert.equal(o._beilagen[0].dateiname, 'Antrag.pdf');
  assert.deepEqual(Buffer.from(o._beilagen[0].b64, 'base64'), PDF);
});

test('[Beilage·Rot-Beweis] ohne gültige Kennung keine Datei; ohne `beilage` kein Bündel', async () => {
  const { V } = await bereit();
  const o = { _antragPdf: { b64: PDF.toString('base64'), dateiname: 'Antrag.pdf' }, _beilagen: [], _anhangGruende: [] };
  assert.equal(V.formatModulZuExportKanal(modul('antrag 1')).baue(o), null);
  assert.deepEqual(o._anhangGruende, [{ rolle: 'antrag-pdf', grund: 'anhang-beilage-ohne-kennung' }]);
  assert.deepEqual(o._beilagen, []);
  // Ohne Dateinamen steht keine Anlage in der Datei; der Kern erfindet keinen Namen.
  const namenlos = { _antragPdf: { b64: PDF.toString('base64') }, _beilagen: [], _anhangGruende: [] };
  assert.equal(V.formatModulZuExportKanal(modul()).baue(namenlos), null);
  assert.deepEqual(namenlos._anhangGruende, [{ rolle: 'antrag-pdf', grund: 'anhang-antrag-pdf-fehlt' }]);
  const ohne = V.formatModulZuExportKanal(modul(null, true));
  assert.equal(ohne.beilagen, false);
});

test('[Beilage·Oberfläche] „Datei“ gibt das Bündel aus, „Als PDF“ das PDF einzeln, der Link steht daneben', async () => {
  const { k, V, modale } = await bereit();
  const kanal = V.formatModulZuExportKanal(modul());
  const lauf = V._formatExportDownload(kanal, { sensibel: true, _ausgabeWahl: true });
  for (let i = 0; i < 300 && !modale.length; i++) await tick(10);
  assert.ok(modale.length, 'die Ansicht „Was diese Datei enthält“ öffnet sich');
  modale[modale.length - 1].onPrimaer(() => {});
  for (let i = 0; i < 300 && modale.length < 2; i++) await tick(10);
  const wahl = modale[modale.length - 1];
  assert.equal(wahl.primaerLabel, V.STRINGS.herunterladenKnopf, 'erster Knopf: die Datei');
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.antwortPdfKnopf, 'zweiter Knopf: das PDF');
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ steht daneben');
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  assert.match(k.gefangen[0].name, /\.pdf$/);
  assert.equal((await k.bytes(0)).subarray(0, 5).toString('latin1'), '%PDF-');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'das Bündel wurde ausgegeben');
  await lauf;
  assert.match(k.gefangen[1].name, /\.zip$/, 'Bündel: ' + k.gefangen[1].name);
  const teile = zipEintraege(await k.bytes(1));
  assert.equal(teile.length, 2);
  assert.match(teile[0].name, /\.xml$/);
  assert.match(teile[0].bytes.toString('utf8'), /<anlage dokumentid="antrag-1">/);
  assert.equal(teile[1].name, 'antrag-1.pdf');
  assert.equal(teile[1].bytes.subarray(0, 5).toString('latin1'), '%PDF-', 'die Beilage ist ein PDF');
});
