'use strict';
/* allergie-art.test.js — Allergie oder Unverträglichkeit an einem Eintrag (25.12.2026)
   ─────────────────────────────────────────────────────────────────
   Belegt: die Angabe hat keine Vorauswahl; gewählt steht sie als AllergyIntolerance.type im Bündel und kommt beim Import zurück; nicht
   gewählt fehlt das Element, denn wer nichts wählt, sagt nichts aus.
   Rot-Beweis: ein Schreiber, der ohne Angabe „Allergie“ einsetzt, fällt auf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const JETZT = '2026-12-25T12:00:00Z';
const klar = (w) => JSON.parse(JSON.stringify(w));
async function frisch() {
  const { V } = ladeKern();
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  return V;
}
const buendel = (V) => klar(V.fhirIpsBundle(JETZT, { sensibel: true }));
const arten = (b, art) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === art);
const einlesen = (V, b) => { const plan = V.importPlan('fhir-ips', JSON.stringify(b)); V.importAnwenden(plan); return plan; };

const FELD = 'allergiesMedicationFoodOther';
const EINTRAEGE = [{ text: 'Penicillin', type: 'allergy' }, { text: 'Laktose', type: 'intolerance' }, { text: 'Haselnuss' }];

test('[Allergie·Art] das Feld bietet beide Arten mit Beschriftung an', () => {
  const { V } = ladeKern();
  const art = V.feldDefFuer('health', FELD).chipAngaben.find((a) => a.id === 'type');
  assert.ok(art, 'die Angabe steht am Feld');
  assert.deepEqual(klar(art.optionen).map((o) => [o.wert, o.label]), [['allergy', 'Allergie'], ['intolerance', 'Unverträglichkeit']]);
  assert.equal(art.label, 'Art');
});

const artenImBuendel = (V) => { V.sektorFeldSetzen('health', FELD, EINTRAEGE); return arten(buendel(V), 'AllergyIntolerance').map((r) => [r.code.text, r.type]); };
test('[Allergie·Art] gewählt steht sie im Bündel, nicht gewählt fehlt das Element', async () => {
  assert.deepEqual(artenImBuendel(await frisch()), [['Penicillin', 'allergy'], ['Laktose', 'intolerance'], ['Haselnuss', undefined]]);
});

test('[Allergie·Art·Rot-Beweis] ein Schreiber, der ohne Angabe „Allergie“ einsetzt, fällt auf', async () => {
  const kern = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'));   // mit dem Schreiber formats/fhir-ips.js
  const stelle = "meta: { profile: [b.fhir.profile('allergyIntolerance')] }, ...elementsOf(";
  assert.equal(kern.split(stelle).length, 2, 'Vorbedingung: der Schreiber setzt den Eintrag an einer Stelle zusammen');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'allergie-art-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, kern.replace(stelle, () => stelle.replace('...elementsOf(', "type: 'allergy', ...elementsOf(")));
    const V = ladeKern({ htmlPfad: datei, backen: true }).V;
    await V.depotAnlegen('pw');
    V.akteurSelbstErklaeren('Tester');
    assert.deepEqual(artenImBuendel(V)[2], ['Haselnuss', 'allergy']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Allergie·Art] beim Import kommt sie zurück, ohne Angabe bleibt sie leer', async () => {
  const A = await frisch(), B = await frisch();
  A.sektorFeldSetzen('health', FELD, EINTRAEGE);
  einlesen(B, buendel(A));
  assert.deepEqual(klar(B.feldRohwert('health', FELD)).map((c) => [c.text, c.type]), [['Penicillin', 'allergy'], ['Laktose', 'intolerance'], ['Haselnuss', undefined]]);
});
