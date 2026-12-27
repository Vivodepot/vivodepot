'use strict';
/* startkonflikt-eigenes-depot.test.js — die Frage beim Öffnen einer Datei gilt dem Depot in der Datei, nicht dem neuesten auf dem Gerät
   (Nachtrag zu U2-ADR-015).

   STARTKONFLIKT-ANDERES-DEPOT (HOCH, Datenverlust möglich): liegen auf einem Gerät zwei Depots, verglich das Öffnen die Datei mit dem zuletzt
   gespeicherten, auch wenn es das andere war. Die Frage nannte dessen Zeit, kam auch ohne Unterschied, und „Vom Gerät“ öffnete bei gleichem
   Passwort das andere Depot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

const PW = 'startkonflikt-probe-2026', PW_ANDERES = 'anderes-depot-probe-2026';
const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const ZEIT = { eigenes: '2026-01-02T10:00:00.000Z', anderes: '2026-03-04T12:00:00.000Z' };
const FELD = 'heightCm';
const hosted = (db) => ladeKern({ Blob, indexedDB: db, location: HOSTED });
const kurz = (ms) => new Promise((r) => setTimeout(r, ms));
const dialog = (k) => String((k.document.getElementById('modal-inhalt') || {}).innerHTML || '');
const groesse = (V) => ((V.getData() || {}).sektoren.health || {})[FELD];

async function depot(db, pw, wert) {
  const k = hosted(db);
  await k.V.depotAnlegen(pw);
  k.V.akteurSelbstErklaeren('Erika');
  k.V.sektorFeldSetzen('health', FELD, wert);
  await k.V._internAutoSpeichernAbschluss();
  assert.equal(await k.V.depotInternSichern(), 'intern');
  await kurz(100);
  return k;
}
async function zeitSetzen(V, id, zeit) {
  const r = await V.VdStore.holen(id);
  await V.VdStore.setzen(Object.assign({}, r, { gespeichert_am: zeit }));
}
// Was liegt auf dem Gerät unter dieser Kennung? Gelesen in einer frischen Sitzung.
async function vomGeraet(db, id, pw) {
  const k = hosted(db);
  await k.V.depotLaden(JSON.parse((await k.V.VdStore.holen(id)).cipherBlob), pw);
  return groesse(k.V);
}
/* Ein Gerät mit dem eigenen Depot (Größe 170 in der Datei) und, zuletzt gespeichert, einem anderen (Größe 199). `lage`: 'gleich' (Gerät und Datei
   tragen denselben Stand), 'neuer' (auf dem Gerät steht 180) oder 'fehlt' (das eigene Depot liegt nicht auf dem Gerät). */
async function geraet(lage, pwAnderes) {
  const db = createIdbMock();
  const eigen = await depot(db, PW, '170');
  const id = (await eigen.V.internerStandMeta()).id;
  const marke = await eigen.V.standMarkeFuer((await eigen.V.internerStandMeta()).gespeichert_am);
  assert.ok(marke, 'Vorbedingung: die Datei trägt die Marke ihres Stands');
  const datei = JSON.stringify({ ...await eigen.V.depotSerialisieren(eigen.V.getData()), stand_marke: marke });
  if (lage === 'neuer') {
    eigen.V.sektorFeldSetzen('health', FELD, '180');
    await eigen.V._internAutoSpeichernAbschluss();
    assert.equal(await eigen.V.depotInternSichern(), 'intern');
    await zeitSetzen(eigen.V, id, ZEIT.eigenes);
  }
  if (lage === 'fehlt') await eigen.V.VdStore.loeschen(id);
  const anderes = await depot(db, pwAnderes, '199');
  const idAnderes = (await anderes.V.internerStandMeta()).id;
  assert.notEqual(idAnderes, id);
  await zeitSetzen(anderes.V, idAnderes, lage === 'neuer' ? ZEIT.anderes : '2099-01-01T00:00:00.000Z');
  const k = hosted(db);
  k.V.renderCryptoOverlay(null, false, false);
  k.document.getElementById('co-datei').files = [{ name: 'Mein-Vivodepot.vivodepot', size: datei.length, text: async () => datei }];
  k.document.getElementById('co-pw').value = PW;
  await k.V.cryptoOverlayOeffnen();
  assert.equal(groesse(k.V), '170', 'Vorbedingung: die Datei ist geöffnet');
  return { k, db, id, gefragt: dialog(k).includes(k.V.escapeHTML(k.V.STRINGS.konfliktText.split('{')[0])),
    aufGeraet: async () => JSON.stringify(await k.V.VdStore.holen(id)), anderesAufGeraet: async () => JSON.stringify(await k.V.VdStore.holen(idAnderes)) };
}

for (const lage of ['gleich', 'fehlt']) {
  test(`[Startkonflikt] das eigene Depot: ${lage}; ein anderes ist neuer: es wird nicht gefragt`, async () => {
    const { gefragt } = await geraet(lage, PW_ANDERES);
    assert.equal(gefragt, false);
  });
}

test('[Startkonflikt] auf dem Gerät steht ein neuerer Stand dieses Depots: die Frage nennt seine Zeit, nicht die des anderen', async () => {
  const { k, gefragt } = await geraet('neuer', PW_ANDERES);
  assert.equal(gefragt, true);
  assert.ok(dialog(k).includes(k.V._konfliktZeitLesbar(ZEIT.eigenes)), dialog(k).slice(0, 400));
  assert.ok(!dialog(k).includes(k.V._konfliktZeitLesbar(ZEIT.anderes)));
});

for (const [name, pwAnderes] of [['anderem Passwort', PW_ANDERES], ['demselben Passwort', PW]]) {
  test(`[Startkonflikt] „Vom Gerät“ neben einem Depot mit ${name}: geöffnet wird dieses Depot, keines der beiden ändert sich`, async () => {
    const { k, aufGeraet, anderesAufGeraet } = await geraet('neuer', pwAnderes);
    const vorher = [await aufGeraet(), await anderesAufGeraet()];
    await k.document.getElementById('m-ok').onclick();
    assert.equal(groesse(k.V), '180');
    assert.deepEqual([await aufGeraet(), await anderesAufGeraet()], vorher);
  });
}

for (const [name, pwAnderes] of [['anderem Passwort', PW_ANDERES], ['demselben Passwort', PW]]) {
  test(`[Startkonflikt] „Aus der Datei“ neben einem Depot mit ${name}: ersetzt wird nur der Stand dieses Depots`, async () => {
    const { k, db, id, anderesAufGeraet } = await geraet('neuer', pwAnderes);
    const vorher = await anderesAufGeraet();
    await k.document.getElementById('m-zweit').onclick();
    assert.equal(groesse(k.V), '170');
    assert.equal(await anderesAufGeraet(), vorher);
    assert.equal(await vomGeraet(db, id, PW), '170');
  });
  test(`[Startkonflikt] „Beide zusammenführen“ neben einem Depot mit ${name}: zusammengeführt wird mit dem Stand dieses Depots`, async () => {
    const { k, anderesAufGeraet } = await geraet('neuer', pwAnderes);
    const vorher = await anderesAufGeraet(), t = [];
    k.V.ui.toast = (text) => { t.push(String(text)); };
    await k.document.getElementById('m-dritt').onclick();
    assert.ok(!t.includes(k.V.STRINGS.konfliktZusammenAnderesDepot), JSON.stringify(t));
    assert.equal(groesse(k.V), '180', 'die spätere Eingabe vom Gerät bleibt');
    assert.equal(await anderesAufGeraet(), vorher);
  });
}

test('[Startkonflikt·Gegenprobe] am Sperrschirm öffnet das Passwort weiter jedes Depot auf dem Gerät', async () => {
  const { k } = await geraet('neuer', PW_ANDERES);
  await k.V.depotAusIdbLaden(PW_ANDERES);
  assert.equal(groesse(k.V), '199');
  await k.V.depotAusIdbLaden(PW);
  assert.equal(groesse(k.V), '180');
});
