'use strict';
/* Rückweg zum Register data.dokumentOrte (Bauplan Dokumente einfach, Wagen L1, Bedingung 3 der Entscheidung E1, 07.11.2026):
   Eine ältere Fassung (Schema 104) öffnet eine Datei dieses Kerns. Sie zeigt sie nur lesend, schreibt nichts, und die
   Ablageorte bleiben im Depot. Ihr enger Zuschnitt trägt keinen Ort.
   Die ältere Fassung ist nachgebildet: dieser Kern mit SCHEMA_VERSION_AKTUELL = 104. Das genügt, weil das Versionstor nur an
   dieser Konstante hängt und der enge Zuschnitt der Dokumente (empfaengerBereichsDokumente) gegenüber Schema 104 unverändert
   ist; er kopiert die Datensätze aus data.dokumente und kennt das Register nicht.
   Rot-Beweis: dieselbe Datei mit der alten Stufe 104 hält das Versionstor nicht auf, die ältere Fassung schreibt sie neu. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const KONSTANTE = /const SCHEMA_VERSION_AKTUELL = (\d+);/;

function alterKern() {
  const html = fs.readFileSync(KERN, 'utf8');
  const m = html.match(KONSTANTE);
  assert.ok(m && Number(m[1]) >= 105, 'Vorbedingung: dieser Kern steht mindestens auf Schema 105');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-schema-104-'));
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, html.replace(KONSTANTE, 'const SCHEMA_VERSION_AKTUELL = 104;'));
  try { return ladeKern({ htmlPfad: datei, backen: true }).V; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const PW = 'Dokument-Rueckweg-2026!';
const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 MIET').toString('base64');

async function neueDatei(stufe) {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.sektoren.housing = { ownedOrRented: 'miete' };
  d.mappe = [{ id: 'm-miet', beschriftung: 'Mietvertrag', bereich: 'housing', mime: 'application/pdf', inhalt: pdf, sensibel: false }];
  V.setData(d);
  V.dokumenteVerwaisteAufnehmen(V.getData());
  const miet = V.getData().dokumente.find((x) => x.name === 'Mietvertrag');
  V.dokumentOrtSetzen(miet.id, 'MARKER-ORT-KELLER');
  if (stufe) V.getData().schemaVersion = stufe;
  return { umschlag: await V.depotSerialisieren(), dokId: miet.id };
}

test('[Gegenstand·Rückweg] eine Fassung auf Schema 104 öffnet die neue Datei nur lesend, verliert nichts und gibt keinen Ort heraus', async () => {
  const { umschlag, dokId } = await neueDatei();
  const alt = alterKern();
  await alt.depotLaden(umschlag, PW);
  assert.equal(alt.neuereFassungNurLesen(), true, 'die alte Fassung weiß, dass sie nur liest');
  assert.equal(alt.getData().dokumentOrte[dokId], 'MARKER-ORT-KELLER', 'das Register ist nach dem Öffnen da');
  await assert.rejects(() => alt.depotSerialisieren(), (e) => e && e.code === 'neuere-fassung-nur-lesen', 'nichts wird neu geschrieben');
  const eng = alt.empfaengerZuschnittModell({ id: 'k-wohn', name: 'Vermieterin', bausteine: ['bereich:housing'] });
  assert.ok((eng.dokumente || []).some((x) => x.id === dokId), 'Vorbedingung: das Dokument geht im engen Zuschnitt mit');
  assert.ok(!JSON.stringify(eng).includes('MARKER-ORT-KELLER'), 'die alte Fassung gibt den Ort im engen Zuschnitt nicht heraus');
});

test('[Gegenstand·Rückweg·Rot-Beweis] ohne die neue Stufe schreibt die alte Fassung die Datei neu', async () => {
  const { umschlag } = await neueDatei(104);
  const alt = alterKern();
  await alt.depotLaden(umschlag, PW);
  assert.equal(alt.neuereFassungNurLesen(), false, 'mit Stufe 104 hält das Versionstor die alte Fassung nicht auf');
  const neu = await alt.depotSerialisieren();
  assert.ok(neu, 'die alte Fassung schreibt eine Datei, die sie nicht ganz kennt — die Stufe 105 verhindert genau das');
});
