'use strict';
/* Fassungen einer Datei lassen sich nicht mehr mischen (14.12.2026, Kryptogutachten v1070 K-02 / freier Umfang K1,
   Befund K02-FASSUNGEN-MISCHBAR, Datenverlust und Rücknahme eines Widerrufs)
   Die AAD einer Einheit ist nur (depotUUID, Adresse), ohne Fassung. Wer zwei Fassungen derselben Datei hat, setzte Einheiten
   samt Umschlag aus der älteren in die neuere; der Geheimteil prüfte nur, dass zu jeder Adresse ein Paar da ist. So lebte ein
   widerrufenes Fach wieder auf: die ältere Einheit `empfaengerkreise` trägt es noch, und das nächste Speichern der Inhaberin
   schreibt es neu in die Datei. Jetzt trägt jeder Geheimteil `inhaltHash`, SHA-256 über die Einheiten und Umschläge seines
   Verzeichnisses; weicht eines ab, öffnet der Eintrag nicht (Strukturfehler, kein „falsches Passwort“). Ein Geheimteil ohne
   `inhaltHash` stammt von vorher und öffnet wie bisher. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'Inhaberin-K02-2026!';
const PW_TANTE = 'Renate-K02-2026!';
const kopie = (o) => JSON.parse(JSON.stringify(o));

/* A: Fach der Tante eingerichtet. B: dieselbe Sitzung, Fach widerrufen. */
async function zweiFassungen(V0) {
  const V = V0 || ladeKern().V;
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.sektoren.health = { bloodType: 'MARKER-K02-BLUT' };
  V.setData(d);
  await V.empfaengerkreisSetzen({ name: 'Tante Renate', bausteine: ['notfall'] });
  const [tante] = V.empfaengerkreiseListe();
  await V.empfaengerkreisFachEinrichten(tante, PW_TANTE);
  const A = kopie(await V.depotSerialisierenV4());
  await V.empfaengerkreisFachEntfernen(tante.id);
  const B = kopie(await V.depotSerialisierenV4());
  return { A, B, tanteId: tante.id };
}
function gemischt(A, B) {
  const M = kopie(B);
  M.einheiten = kopie(A.einheiten);
  M.umschlagTabelle[0].umschlaege = kopie(A.umschlagTabelle[0].umschlaege);
  return M;
}

test('[K02·Manifest] Einheiten einer älteren Fassung unter dem Geheimteil der neueren öffnen nicht', async () => {
  const { A, B } = await zweiFassungen();
  assert.deepEqual(Object.keys(A.einheiten).sort(), Object.keys(B.einheiten).sort(), 'Vorbedingung: dieselben Adressen');
  const O = ladeKern().V;
  await assert.rejects(() => O.depotLaden(gemischt(A, B), PW), (e) => e && e.__vdStruktur === true && !/Passwort/i.test(String(e.message)), 'ein Strukturfehler, nicht „Passwort falsch“');
});

test('[K02·Manifest] eine einzelne ausgetauschte Einheit samt Umschlag öffnet nicht', async () => {
  const { A, B } = await zweiFassungen();
  const M = kopie(B);
  const a = Object.keys(B.einheiten).pop();   // die letzte: vorn stehen die eigenen Listen der Fächer, die das Verzeichnis der Inhaberin nicht führt
  M.einheiten[a] = kopie(A.einheiten[a]);
  M.umschlagTabelle[0].umschlaege[a] = kopie(A.umschlagTabelle[0].umschlaege[a]);
  await assert.rejects(() => ladeKern().V.depotLaden(M, PW));
});

test('[K02·Manifest·Gegenprobe] beide Fassungen öffnen je für sich; im neueren Stand ist das Fach widerrufen', async () => {
  const { A, B, tanteId } = await zweiFassungen();
  const OA = ladeKern().V; await OA.depotLaden(kopie(A), PW);
  assert.equal(OA.empfaengerkreisHatFach(OA.empfaengerkreisFinden(tanteId)), true);
  const OB = ladeKern().V; await OB.depotLaden(kopie(B), PW);
  assert.equal(OB.empfaengerkreisHatFach(OB.empfaengerkreisFinden(tanteId)), false);
});

test('[K02·Manifest·Rot-Beweis] ohne die Prüfung lebt das widerrufene Fach in der gemischten Datei wieder auf', async () => {
  const KERN = ladeKern().html;   // das Produkt mit seinen Modulen: ohne die Liste verbreiteter Passwörter weist der Kern das Fach-Passwort ab
  const STELLE = "    if (!Array.isArray(geheim.adressen) || (await _zerfallInhaltHash(geheim.adressen, umschlag.einheiten, eintrag.umschlaege)) !== geheim.inhaltHash) {\n";
  assert.equal(KERN.split(STELLE).length, 2, 'Vorbedingung: die Prüfung steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'k02-'));
  const p = path.join(dir, 'kern.html');
  try {
    fs.writeFileSync(p, KERN.replace(STELLE, '    if (false) {\n'));
    const { A, B, tanteId } = await zweiFassungen(ladeKern({ htmlPfad: p }).V);
    const O = ladeKern({ htmlPfad: p }).V;
    await O.depotLaden(gemischt(A, B), PW);
    assert.equal(O.empfaengerkreisHatFach(O.empfaengerkreisFinden(tanteId)), true, 'das widerrufene Fach ist wieder da');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
