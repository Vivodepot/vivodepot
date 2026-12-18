'use strict';
/* Die Hülle des Wiederherstellungs-Codes ist an die Datei gebunden (14.12.2026, Kryptogutachten v1070 K-12 / freier Umfang K2,
   Befund WHC-HUELLE-UNGEBUNDEN, Datenverlust)
   `wiederherstellung` stand in der Basismenge und war darum weder über `fremdHash` noch sonst im Geheimteil gebunden. Wer die Datei
   schreiben kann, setzte die Hülle einer älteren Fassung desselben Depots ein (gewickelt um den Schlüssel eines früheren Passworts)
   oder entfernte sie. Die Anwendung zeigte danach weiter „Code eingerichtet“; im Ernstfall scheiterte der Code (stiller
   Datenverlust). Jetzt steht der Hash der Hülle (oder null) in jedem Geheimteil, gebunden durch AES-GCM. Weicht die Hülle der Datei
   ab, übernimmt die Anwendung sie nicht, zeigt den Code als nicht eingerichtet und meldet die Abweichung wie jede andere
   unverschlüsselte Angabe. Eine Datei ohne den Hash (vor diesem Stand) öffnet wie bisher. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const P1 = 'erstes-passwort-2026';
const P2 = 'zweites-passwort-2026';
const kopie = (o) => JSON.parse(JSON.stringify(o));
const umschlag = (datei) => (typeof datei === 'string' ? JSON.parse(datei) : datei);

/* A: Depot unter P1 mit Hülle H1. B: dasselbe Depot nach Öffnen mit dem Code unter P2, mit Hülle H2. */
async function zweiFassungen() {
  const V = ladeKern().V;
  await V.depotAnlegen(P1);
  V.akteurSelbstErklaeren('Ida Probe');
  const code = V.whcCodeErzeugen();
  await V.whcHuelleWickeln(P1, V.whcCodeLesen(code));
  const A = umschlag(kopie(await V.depotSerialisieren()));
  const W = ladeKern().V;
  await W.depotMitCodeLaden(kopie(A), code, P2);
  const B = umschlag(kopie(await W.depotSerialisieren()));
  assert.ok(A.wiederherstellung && B.wiederherstellung, 'beide Fassungen tragen eine Hülle');
  assert.notDeepEqual(A.wiederherstellung, B.wiederherstellung);
  return { A, B, code };
}

test('[WHC·Bindung] die unveränderte Datei: Code eingerichtet, kein Hinweis', async () => {
  const { B } = await zweiFassungen();
  const O = ladeKern().V;
  await O.depotLaden(kopie(B), P2);
  assert.equal(O.whcHuelleVorhanden(), true);
  assert.equal(O.klartextBindungHinweisText(O._klartextBindungBefund()), '');
});

test('[WHC·Bindung] eine Hülle aus einer älteren Fassung wird nicht übernommen und gemeldet', async () => {
  const { A, B } = await zweiFassungen();
  const getauscht = kopie(B);
  getauscht.wiederherstellung = kopie(A.wiederherstellung);
  const O = ladeKern().V;
  await O.depotLaden(getauscht, P2);
  assert.equal(O.whcHuelleVorhanden(), false, 'die eingesetzte Hülle gilt nicht als eingerichteter Code');
  const befund = O._klartextBindungBefund();
  assert.ok(befund && befund.fremdFelder.includes('wiederherstellung'), 'die Abweichung wird gemeldet');
  // Beim nächsten Speichern trägt die Datei die eingesetzte Hülle nicht weiter.
  const neu = umschlag(kopie(await O.depotSerialisieren()));
  assert.equal(neu.wiederherstellung, undefined);
});

test('[WHC·Bindung] eine entfernte Hülle wird gemeldet', async () => {
  const { B } = await zweiFassungen();
  const ohne = kopie(B);
  delete ohne.wiederherstellung;
  const O = ladeKern().V;
  await O.depotLaden(ohne, P2);
  assert.equal(O.whcHuelleVorhanden(), false);
  const befund = O._klartextBindungBefund();
  assert.ok(befund && befund.fremdFelder.includes('wiederherstellung'), 'das Fehlen wird gemeldet');
});

test('[WHC·Bindung] eine Datei ohne Hülle und ohne Code bleibt ohne Hinweis', async () => {
  const V = ladeKern().V;
  await V.depotAnlegen(P1);
  const u = umschlag(kopie(await V.depotSerialisieren()));
  const O = ladeKern().V;
  await O.depotLaden(kopie(u), P1);
  assert.equal(O.whcHuelleVorhanden(), false);
  assert.equal(O._klartextBindungBefund(), null);
});

test('[WHC·Bindung] Öffnen mit dem Code nach einer eingesetzten Hülle: die Datei der Inhaberin bleibt öffenbar mit dem Passwort', async () => {
  const { A, B, code } = await zweiFassungen();
  const getauscht = kopie(B);
  getauscht.wiederherstellung = kopie(A.wiederherstellung);
  // Der Code öffnet die eingesetzte Hülle nicht zum richtigen Depot-Schlüssel (sie gehört zu P1): erwartet ist ein Fehler, kein falscher Inhalt.
  await assert.rejects(() => ladeKern().V.depotMitCodeLaden(kopie(getauscht), code, 'drittes-passwort-2026'));
  // Mit dem Passwort öffnet sie, und der Code gilt danach als nicht eingerichtet (s. o.).
  const O = ladeKern().V;
  await O.depotLaden(kopie(getauscht), P2);
  assert.equal(O.whcHuelleVorhanden(), false);
});

test('[WHC·Bindung·Rot-Beweis] ohne den Vergleich mit whcHash gilt die eingesetzte Hülle als eingerichteter Code', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const STELLE = '  const whcAbweichung = geheim.whcHash !== undefined';
  assert.equal(KERN.split(STELLE).length, 2, 'Vorbedingung: der Vergleich steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'k12-rot-'));
  const p = path.join(dir, 'kern.html');
  try {
    fs.writeFileSync(p, KERN.replace(STELLE, '  const whcAbweichung = false && geheim.whcHash !== undefined'));
    const { A, B } = await zweiFassungen();
    const getauscht = kopie(B);
    getauscht.wiederherstellung = kopie(A.wiederherstellung);
    const O = ladeKern({ htmlPfad: p }).V;
    await O.depotLaden(getauscht, P2);
    assert.equal(O.whcHuelleVorhanden(), true, 'genau die Lücke: die fremde Hülle wird still übernommen');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
