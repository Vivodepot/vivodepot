'use strict';
/* Die Notfallkarte bettet ihre Angaben ein (30.11.2026, Einbetten-Frage vor jeder PDF-Ausgabe). Bedingung: die eingebettete
   Datei folgt GENAU der Freigabe der Karte. Was die Person unter „Was auf der Karte steht“ abgeschaltet hat, steht nicht darin;
   nur die Kartenzeilen (notfallKernModell). Gelesen wird die echte Ausgabe: jsPDF erzeugt die Karte, der Anhang-Leser
   (tools/pdf-anhang-datenfassung-lesen.js) holt die eingebettete Datei heraus. Rot-Beweis: derselbe Wert erscheint, sobald der
   Schalter an ist — die Probe sieht ihn also, wenn er hineingeriete. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');

const GEHEIM = 'Zurueckgehaltenes-Medikament-7Q';
const SICHTBAR = 'Sichtbare-Allergie-3K';

async function eingebettet(medikationAn) {
  const k = ladeMitAusgabe();
  const V = k.V;
  await V.depotAnlegen('pw-notfall-einbettung-2026');
  V.akteurSelbstErklaeren('Ilse');
  V.sektorFeldSetzen('identity', 'givenName', 'Ilse');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: SICHTBAR }]);
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: GEHEIM }]);
  await V.notfallKarteSchalten('medication', medikationAn);
  const vorher = k.gefangen.length;   // was das Anlegen schon ausgegeben hat, zählt nicht mit
  V.flowNotfallkartePdf({ trotzdem: true, zweck: 'aufbewahren' });
  assert.equal(await warteAufDateien(k, vorher + 1, 8000), vorher + 1, 'die Karte wurde ausgegeben');
  assert.match(k.gefangen[vorher].name, /Notfallkarte\.pdf$/);
  const text = datenfassungAusPdfLesen(await k.bytes(vorher));
  assert.ok(text, 'die Karte trägt eine eingebettete Datei');
  return { text, karte: JSON.stringify(V.notfallKernModell()) };
}

test('[Notfallkarte·Einbettung] die eingebettete Datei trägt nur die Kartenzeilen; ein abgeschaltetes Feld fehlt', async () => {
  const { text, karte } = await eingebettet(false);
  assert.ok(text.includes(SICHTBAR), 'eine Kartenzeile steht in der Datei');
  assert.ok(!text.includes(GEHEIM), 'die abgeschaltete Medikation steht in der eingebetteten Datei');
  // Rückfall der Registry (30.11.2026): die Datei ist der Datensatz genau der Kartenzeilen, in der Hülle des Anlasses.
  const ds = JSON.parse(text);
  assert.equal(ds.format, 'vivodepot-anlass');
  const felder = (ds.felder || []).map((f) => f.bereich + '/' + f.feld).sort();
  const zeilen = JSON.parse(karte).map((z) => z.sektor + '/' + z.feld).sort();
  assert.deepEqual(felder, zeilen, 'die Datei trägt genau die Zeilen der Karte');
});

test('[Notfallkarte·Einbettung·Rot-Beweis] mit eingeschaltetem Schalter erscheint derselbe Wert', async () => {
  const { text } = await eingebettet(true);
  assert.ok(text.includes(GEHEIM), 'die Probe sähe den Wert, wenn er in die Datei geriete');
});
