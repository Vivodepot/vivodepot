'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* Probe: Wer ein Sub-Depot selbst führt und dessen Grundlage nicht einer Art zuzuordnen ist, kann sie im Export wählen.
   Eine frühere Angabe bleibt sichtbar und unverändert, solange nichts gewählt wird. Nur wählbare Grundlagen werden angenommen.
   Rot-Beweis: [Rot] nimmt die Bedingungen aus dem Kern. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

async function sub(V, grundlage) {
  await V.depotAnlegen('testpasswort-lang-genug');
  V.akteurSelbstErklaeren('Berta Beispiel');
  const angabe = { bezeichnung: 'Depot von Anna', inhaberin: 'Anna Inhaber', verwaltungsTyp: 'verwaltet' };
  if (grundlage) angabe.vertretungsGrundlage = grundlage;
  const e = await V.subDepotAnlegen(angabe, 'subpw');
  await V.subDepotVertrauenOeffnen(e.depotUUID, 'subpw');
  V.subKontextBetreten(e.depotUUID);
  return e.depotUUID;
}

test('[Grundlage·Wählen] ohne Angabe: die Wahl gilt, die Art folgt', async () => {
  const { V } = ladeKern();
  const uuid = await sub(V, null);
  assert.equal(V._aktuelleVertretungsArt(), 'ohne');
  assert.equal(V.subDepotGrundlageSetzen(uuid, 'gesetzliche_betreuung'), true);
  assert.equal(V._aktuelleVertretungsArt(), 'gesetzlich');
  assert.equal(V._delegationsRecht().grundlage, 'gesetzliche_betreuung');
  assert.equal(V.subDepotGrundlageSetzen(uuid, 'gesetzliche_betreuung'), false, 'gleicher Wert schreibt nicht');
});

test('[Grundlage·Wählen] nicht wählbare und fremde Werte werden abgelehnt', async () => {
  const { V } = ladeKern();
  const uuid = await sub(V, null);
  for (const w of ['betreuung', 'erfunden', '__proto__', '']) assert.equal(V.subDepotGrundlageSetzen(uuid, w), false, w);
  assert.equal(V._delegationsRecht().grundlage, null);
});

test('[Grundlage·Wählen] die Auswahl steht nur, wo keine Art bekannt ist', async () => {
  const { V } = ladeKern();
  const uuid = await sub(V, 'vorsorge');
  assert.equal(V._delExportGrundlageHTML(uuid, 'vorsorge'), '');
  assert.match(V._delExportGrundlageHTML(uuid, null), /id="del-grund"/);
  assert.equal(V._delExportGrundlageHTML('unbekannt', null), '', 'ohne geöffneten Sitz keine Auswahl');
});

test('[Grundlage·Wählen] eine frühere Angabe steht sichtbar als erste Zeile und ist nicht auswählbar als Wert', async () => {
  const { V } = ladeKern();
  const uuid = await sub(V, null);
  const html = V._delExportGrundlageHTML(uuid, 'betreuung');
  assert.match(html, /<option value="">Betreuungsvollmacht<\/option>/);
  assert.doesNotMatch(html, /value="betreuung"/);
});

test('[Rot] ohne die Prüfung der Wählbarkeit wird der Altwert angenommen', async () => {
  const a = '!def.grundlageWaehlbar || sitz.inhalt.vertretungsGrundlage === key';
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(kern.split(a).length, 2, 'die Stelle steht im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-grundlage-w-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, kern.replace(a, 'sitz.inhalt.vertretungsGrundlage === key'));
    const { V } = ladeKern({ htmlPfad: kopie, backen: true });
    const uuid = await sub(V, null);
    assert.equal(V.subDepotGrundlageSetzen(uuid, 'betreuung'), true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
