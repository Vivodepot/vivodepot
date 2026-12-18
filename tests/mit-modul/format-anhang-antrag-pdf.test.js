'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Das PDF des Antrags als Anlage in der Datei im Standard (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Manche Fachstandards verlangen den Antrag selbst als Anlage, mit Inhalt, Dateiart und Dateiname in eigenen Elementen. Die Rolle
   `antrag-pdf` nennt das PDF, das der Kern aus den Angaben dieser Datei erzeugt; die Person wählt dafür keine Datei. `angabe`
   wählt, was eine Anhang-Zuordnung schreibt. Gehalten wird:
   · mit dem PDF stehen Base64, `application/pdf` und der Dateiname an ihren Zielen; die Rolle steht nicht in der Wahl der Person;
   · ohne das PDF und mit `pflicht` entsteht keine Datei (Grund `anhang-antrag-pdf-fehlt`), im Vorlauf entfällt die Anlage ohne Grund;
   · über die Oberfläche erzeugt der Kern das PDF selbst, und die Anlage ist ein PDF (Rot-Beweis: ohne Vorlauf kein PDF in der Datei);
   · `angabe` nur am Anhang, je Rolle jede Angabe einmal (Kern und Schema).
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
const PDF_B64 = Buffer.from('%PDF-1.4\n% erfundener Probe-Antrag\n%%EOF\n').toString('base64');

function modul(extra) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-antrag-pdf', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Antrag mit PDF', wurzel: 'antrag',
    zuordnung: [
      { feld: 'familyName', ziel: 'person.name' },
      { anhang: 'antrag-pdf', pflicht: true, ziel: 'anlage.inhalt' },
      { anhang: 'antrag-pdf', angabe: 'mime', ziel: 'anlage.mimeType' },
      { anhang: 'antrag-pdf', angabe: 'dateiname', ziel: 'anlage.dateiname' },
    ].concat(extra || []),
  };
}
async function bereit() {
  const k = ladeMitAusgabe();
  const { V } = k;
  await V.depotAnlegen('format-antrag-pdf-2026!');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  return { k, V, modale };
}

test('[Antrag-PDF] mit dem PDF stehen Inhalt, Dateiart und Dateiname an ihren Zielen; die Person wählt dafür keine Datei', async () => {
  const { V } = await bereit();
  const kanal = V.formatModulZuExportKanal(modul());
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  assert.equal(kanal.antragPdf, true);
  assert.deepEqual(kanal.anhaenge, [], 'keine Wahl der Person');
  const xml = kanal.baue({ _antragPdf: { b64: PDF_B64, dateiname: 'Antrag.pdf' }, _anhangGruende: [] });
  assert.match(xml, new RegExp('<anlage><inhalt>' + PDF_B64.replace(/[+/=]/g, '\\$&') + '</inhalt><mimeType>application/pdf</mimeType><dateiname>Antrag\\.pdf</dateiname></anlage>'));
});

test('[Antrag-PDF·Rot-Beweis] ohne PDF und mit Pflicht keine Datei; im Vorlauf entfällt die Anlage ohne Grund', async () => {
  const { V } = await bereit();
  const kanal = V.formatModulZuExportKanal(modul());
  const ohne = { _anhangGruende: [] };
  assert.equal(kanal.baue(ohne), null);
  assert.deepEqual(ohne._anhangGruende, [{ rolle: 'antrag-pdf', grund: 'anhang-antrag-pdf-fehlt' }]);
  const vor = { _antragPdfVorlauf: true, _anhangGruende: [] };
  const xml = kanal.baue(vor);
  assert.deepEqual(vor._anhangGruende, []);
  assert.doesNotMatch(xml, /<anlage>/);
});

test('[Antrag-PDF·Oberfläche] der Kern erzeugt das PDF aus den Angaben dieser Datei und legt es als Anlage in die Datei', async () => {
  const { k, V, modale } = await bereit();
  const kanal = V.formatModulZuExportKanal(modul());
  const lauf = V._formatExportDownload(kanal, { sensibel: true });
  for (let i = 0; i < 200 && !modale.length; i++) await tick(10);
  const ansicht = modale[modale.length - 1];
  assert.ok(ansicht, 'die Ansicht „Was diese Datei enthält“ öffnet sich');
  ansicht.onPrimaer(() => {});
  await lauf;
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'die Datei wurde ausgegeben');
  const xml = (await k.bytes(0)).toString('utf8');
  const b64 = /<inhalt>([^<]+)<\/inhalt>/.exec(xml);
  assert.ok(b64, 'die Anlage steht in der Datei');
  assert.equal(Buffer.from(b64[1], 'base64').subarray(0, 5).toString('latin1'), '%PDF-', 'die Anlage ist ein PDF');
  assert.match(xml, /<dateiname>[^<]+\.pdf<\/dateiname>/);
});

test('[Antrag-PDF·Schema] `angabe` nur am Anhang und je Rolle jede Angabe einmal, in Kern und Schema', async () => {
  const { V } = await bereit();
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  assert.ok(pruefe(modul()), JSON.stringify(pruefe.errors));
  assert.equal(V.formatModulPruefen(modul()).gueltig, true);
  const doppelt = modul([{ anhang: 'antrag-pdf', angabe: 'mime', ziel: 'anlage.art' }]);
  assert.equal(V.formatModulPruefen(doppelt).gueltig, false, 'Kern: dieselbe Angabe zweimal');
  for (const z of [{ fest: 'x', angabe: 'mime', ziel: 'p.x' }, { anhang: 'antrag-pdf', angabe: 'groesse', ziel: 'p.x' }]) {
    const m = modul([z]);
    assert.equal(pruefe(m), false, 'Schema: ' + JSON.stringify(z));
    const p = V.formatModulPruefen(m);
    assert.equal(p.gueltig && p.kanal.zuordnung.some((y) => y.ziel === 'p.x'), false, 'Kern: ' + JSON.stringify(z));
  }
});
