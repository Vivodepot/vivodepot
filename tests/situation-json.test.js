'use strict';
/* L6 (11.11.2026): das Situationsblatt geht neben dem PDF auch als eigene JSON-Datei hinaus. Für eine Situation über mehrere
   Lebensbereiche ist kein Standard gefunden; die Datei ist der Datensatz der Situation in der Hülle `vivodepot-anlass@1`
   (30.11.2026, kein zweites Format: dieselbe Hülle, die das PDF einbettet und die einen Leser hat), und der Ausgabe-Grundsatz
   führt den Weg unter `keinStandard` statt als Lücke.
   Gehalten:
     · die Datei ist JSON und ist der Datensatz der Situation (anlassDatensatz, sensibel draußen), mit den Angaben des Blatts;
     · sie ist byte-gleich zur Datenfassung, die im PDF eingebettet steckt (ein Inhalt, zwei Formen);
     · ein schema-sensibles Feld steht nicht darin, so wenig wie im PDF;
     · das Blatt hat den Knopf neben „Als PDF“, und der Wächter kennt beide Wege.
   ROT-BEWEIS: ohne den Weg gäbe es keine Datei (erste Probe), ohne den Knopf keinen Einstieg (vierte); ein eigenes Format neben
   der Hülle fiele in der ersten Probe auf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');

/* Eigene Probedaten für das Blatt „einfach-so“: Name offen, Blutgruppe sensibel. */
async function referenzKern() {
  const k = ladeMitAusgabe();
  const V = k.V;
  await V.depotAnlegen('l6-situation-json-pw');
  V.akteurSelbstErklaeren('Tester');
  V.sektorFeldSetzen('identity', 'givenName', 'Elisabeth');
  V.sektorFeldSetzen('identity', 'familyName', 'Wredenhagen');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  return k;
}
const SIT = 'einfach-so';
// erstelltAm trägt Millisekunden; zwei Aufrufe unterscheiden sich darin und sonst in nichts.
const ohneZeit = (d) => { const o = Object.assign({}, d); assert.match(String(o.erstelltAm), /^\d{4}-\d{2}-\d{2}T/); delete o.erstelltAm; return o; };
async function dateiN(k, n) {
  await warteAufDateien(k, n + 1, 5000);
  assert.ok(k.gefangen.length > n, 'der Weg hat keine Datei herausgegeben (Datei ' + (n + 1) + ')');
  return k.bytes(n);
}

test('[L6·Datei] das Situationsblatt als JSON: der Datensatz der Situation in der Hülle vivodepot-anlass@1', async () => {
  const k = await referenzKern();
  assert.equal(typeof k.V.flowSituationJson, 'function', 'der Weg „Als Datei (JSON)“ fehlt');
  k.V.flowSituationJson(SIT);
  const bytes = await dateiN(k, 0);
  assert.match(k.gefangen[0].name, /^Vivodepot_.+_\d{8}\.json$/);
  const json = JSON.parse(bytes.toString('utf8'));
  assert.equal(json.formatKennung, 'vivodepot-anlass@1');
  const soll = JSON.parse(JSON.stringify(k.V.anlassDatensatz(SIT, { sensibel: false })));
  assert.deepEqual(ohneZeit(json), ohneZeit(soll), 'die Datei ist der Datensatz der Situation');
  assert.ok(JSON.stringify(json).includes('Wredenhagen'), 'Vorbedingung: die offene Angabe des Blatts steht darin');
});

test('[L6·Gleich] die Datei ist die Datenfassung im PDF (bis auf den Zeitpunkt der Erstellung)', async () => {
  // EIN Kern für beide Wege: zwei Kerne vergäben je eigene Kennungen (id) an dieselbe Person.
  const k = await referenzKern();
  k.V.flowSituationJson(SIT);
  const datei = await dateiN(k, 0);
  k.V.flowSituationPdf(SIT, { zweck: 'aufbewahren' });   // die Einbetten-Frage vorab beantwortet (PDF_ZWECK_AUFBEWAHREN)
  const pdf = await dateiN(k, 1);
  const eingebettet = datenfassungAusPdfLesen(pdf);
  assert.ok(eingebettet, 'das PDF trägt eine Datenfassung');
  // Die Datenfassung im PDF trägt zusätzlich die Angaben des Fußes (wer erstellt hat, _pdfFussAngaben); sonst ist sie die Datei.
  const imPdf = ohneZeit(JSON.parse(eingebettet));
  assert.ok(imPdf.erstelltVon, 'die Datenfassung im PDF nennt, wer sie erstellt hat');
  delete imPdf.erstelltVon; delete imPdf.unterVollmachtFuer;
  assert.deepEqual(imPdf, ohneZeit(JSON.parse(datei.toString('utf8'))));
});

test('[L6·Sensibel] ein sensibles Feld steht nicht in der Datei; der Datensatz zählt es als zurückgehalten', async () => {
  const k = await referenzKern();
  k.V.flowSituationJson(SIT);
  const text = (await dateiN(k, 0)).toString('utf8');
  assert.ok(text.includes('Wredenhagen'), 'Vorbedingung: das offene Feld steht darin');
  assert.ok(!text.includes('"A+"'), 'die Blutgruppe ist sensibel und bleibt draußen');
  assert.ok(JSON.parse(text).zurueckgehalten.sensibel >= 1, 'gezählt, nicht verschwiegen');
});

/* Finding ARZTTERMIN-DATEI-OHNE-DIAGNOSEN (2026-12-27): the sheet names diagnoses, allergies and medicines as going out, the PDF carried them, the
   file did not. A practice reading the file saw no allergies. Both ways now use one data record. Proof of red: the state before. */
test('[L6·Doctor] the file for the doctor carries diagnoses, allergies and medicines, the same as the PDF; what the person protects stays out of both', async () => {
  const HEALTH = { chronicConditionsDiagnoses: 'Invented diagnosis', allergiesMedicationFoodOther: 'Invented allergy', medicationOngoing: 'Invented medicine' };
  for (const own of [null, 'allergiesMedicationFoodOther']) {
    const k = await referenzKern();
    for (const [field, text] of Object.entries(HEALTH)) k.V.sektorFeldSetzen('health', field, [{ text, code: '' }]);
    if (own) k.V.sensibelFeldSetzen('health', own, true);
    k.V.flowSituationJson('arzt');
    const file = JSON.parse((await dateiN(k, 0)).toString('utf8'));
    k.V.flowSituationPdf('arzt', { zweck: 'aufbewahren' });
    const inPdf = JSON.parse(datenfassungAusPdfLesen(await dateiN(k, 1)));
    for (const [field, text] of Object.entries(HEALTH)) {
      assert.equal(JSON.stringify(file.felder).includes(text), field !== own, 'file: ' + field);
      assert.equal(JSON.stringify(inPdf.felder).includes(text), field !== own, 'PDF: ' + field);
    }
    assert.deepEqual(file.zurueckgehalten, inPdf.zurueckgehalten, 'both count the same as held back');
  }
});

test('[L6·Knopf] das Blatt trägt „Als Datei (JSON)“ neben „Als PDF“, der Wächter führt beide Wege ohne Lücke', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const pdf = kern.indexOf('id="b-pdf"');
  const json = kern.indexOf('id="b-situation-json"');
  assert.ok(pdf > 0 && json > pdf && json - pdf < 400, 'der JSON-Knopf steht direkt nach dem PDF-Knopf');
  assert.ok(kern.includes("getElementById('b-situation-json')") && kern.includes('flowSituationJson(sitId)'), 'der Knopf ruft den Weg');
  const { AUSGABEWEGE_EINORDNUNG } = require('../tools/lib/ausgabewege-einordnung.js');
  assert.equal(AUSGABEWEGE_EINORDNUNG.flowSituationJson.standard.keiner, 'vivodepot-anlass');
  assert.deepEqual(AUSGABEWEGE_EINORDNUNG.flowSituationPdf.standard.eigenes, { in: ['flowSituationJson'] });
  const gl = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'ausgabe-grundsatz-grundlinie.json'), 'utf8'));
  assert.equal(gl.luecken['weg:flowSituationPdf'], undefined, 'L6 ist keine Lücke mehr');
  assert.equal(gl.keinStandard['weg:flowSituationJson'].herkunft, 'vivodepot-anlass');
});
