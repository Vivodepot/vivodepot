'use strict';
/* Befund HERKUNFT-NICHT-GEWAEHLT-KENNUNG (MITTEL, 08.11.2026; Nachtrag U2-ADR-258): ein nicht gewähltes Modul reist nach außen nur
   als Zahl.

   Ein mitgereistes Modul, das die Person nicht gewählt hat, hat kein Dokument geformt. Die Herkunftsangabe zählt es weiter als
   „ungeprüft“ (sie darf nur herabstufen), trug aber bis hierher auch seine Kennung nach außen: `modulHerkunft.module[].kennung` und
   `moduleStand.module[].kennung` im Datensatz und damit in der Antwort auf eine Anfrage. Eine Kennung sagt der empfangenden Stelle
   etwas über die Person, das zum Dokument nichts beiträgt.

   Gehalten wird über jeden Ausgabeweg, der `_datensatzAusEintraegen` nutzt (Anlass, Zusammenstellung, Gespräch, Anfrage-Antwort):
     - keine Kennung eines nicht gewählten Moduls; der Eintrag steht mit `kennung: null`, die Zahl in `nichtGewaehlt`;
     - die Zählung bleibt: `ungeprueft` wie vorher, `modulHerkunftGiltAlsGeprueft` urteilt gleich;
     - wählen lässt sich ein nicht geprüftes Modul seit Kopf c694c8c59f nicht mehr; die Kennung bleibt auch nach dem Versuch draußen
       (dass ein geprüftes, wirksames Modul mit Kennung reist, hält diese Datei nicht);
     - Rot-Beweis: ein Kern, der die Kennung wieder mitgibt, fällt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'probe-passwort-herkunft-nur-zahl-2026-11-08';
const KENNUNG = 'urn:herkunft-probe-partner:v1';
const MODUL = Object.freeze({ modulTyp: 'bereich', moduleVersion: 1, herkunft: KENNUNG, sprache: 'de',
  bereiche: { 'herkunft-probe-werkstatt': { id: 'herkunft-probe-werkstatt', icon: 'wrench', label: 'Werkstatt',
    sektionen: [{ id: 'lager', label: 'Lager', felder: [{ id: 'regal', typ: 'text', label: 'Regal' }] }] } } });
const FELD = 'health.bloodType';
const kopie = (x) => JSON.parse(JSON.stringify(x));

async function geoeffnet(htmlPfad) {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.setzeSitzungsAkteur({ personId: V.personSicherstellen('Probe'), eigenschaft: 'selbst' });
  const d = V.getData();
  d.bereichsModule = [kopie(MODUL)];
  d.sektoren['herkunft-probe-werkstatt'] = { regal: 'Regal 3' };
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  const umschlag = kopie(await V.depotSerialisieren());
  const W = ladeKern(htmlPfad ? { htmlPfad, backen: true } : undefined).V;
  await W.depotLaden(umschlag, PW);
  return W;
}
function anfrage() {
  return { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Probe-Stelle', zweck: 'Probe', grundlage: 'Probe', vorgang: 'H-1',
    gueltigBis: '2099-12-31', felder: [{ kennung: FELD, zweck: 'Probe', pflicht: true }], antwort: { art: 'einmalpasswort' } };
}
/* Jeder Ausgabeweg, der den Datensatz baut. Ein Weg, der nichts liefert, zählt als Fund: die Probe soll nicht still leer laufen. */
function wege(V) {
  const anlass = (V.anlaesseMitDaten() || []).map((a) => (a && a.id) || a).find(Boolean);
  return {
    zusammenstellung: V.zusammenstellungDatensatz([FELD], { id: 'z', titel: '' }, {}),
    anfrageAntwort: V.anfrageAntwortDatensatz(anfrage(), { sensibel: true }),
    ...(anlass ? { ['anlass:' + anlass]: V.anlassDatensatz(anlass, {}) } : {}),
  };
}

test('[Herkunft·nur Zahl] kein Ausgabeweg trägt die Kennung eines nicht gewählten Moduls, nur die Zahl', async () => {
  const V = await geoeffnet();
  assert.ok(V.nichtGewaehlteDepotModule().some((g) => g.kennung === KENNUNG), 'Vorbedingung: das Modul steht nicht gewählt');
  const funde = [];
  for (const [weg, ds] of Object.entries(wege(V))) {
    if (!ds || !ds.modulHerkunft) { funde.push(weg + ': liefert keinen Datensatz mit Herkunft'); continue; }
    if (JSON.stringify(ds).includes(KENNUNG)) funde.push(weg + ': trägt die Kennung');
    if (ds.modulHerkunft.nichtGewaehlt !== 1) funde.push(weg + ': modulHerkunft.nichtGewaehlt = ' + ds.modulHerkunft.nichtGewaehlt);
    if (ds.moduleStand.nichtGewaehlt !== 1) funde.push(weg + ': moduleStand.nichtGewaehlt = ' + ds.moduleStand.nichtGewaehlt);
    if (ds.modulHerkunft.ungeprueft < 1 || V.modulHerkunftGiltAlsGeprueft(ds.modulHerkunft)) funde.push(weg + ': die Zählung stuft nicht mehr herab');
    if (!ds.modulHerkunft.module.some((e) => e.typ === 'bereich' && e.kennung === null && e.stand === 'ungeprueft')) funde.push(weg + ': der Eintrag fehlt');
  }
  assert.deepEqual(funde, []);
});

test('[Herkunft·nur Zahl] im Gerät bleibt die Kennung sichtbar; wählen lässt sich das Modul nicht mehr, die Kennung bleibt draußen', async () => {
  /* Seit „Eingelassen wird nur, was geprüft, signiert und zertifiziert ist“ (Kopf c694c8c59f) entfällt die Wahl: ein nicht
     geprüftes Modul wird nicht wirksam, auch nicht auf Wunsch. Vorher prüfte diese Probe, dass ein GEWÄHLTES Modul mit Kennung reist. */
  const V = await geoeffnet();
  assert.ok(V.nichtGewaehlteDepotModule().some((g) => g.kennung === KENNUNG), 'im Gerät nennt die Liste die Kennung');
  assert.equal(V.depotModuleWaehlen(V.nichtGewaehlteDepotModule().map((g) => g.modul)), 0, 'die Wahl wirkt nicht');
  const ds = V.zusammenstellungDatensatz([FELD], { id: 'z', titel: '' }, {});
  assert.ok(!JSON.stringify(ds).includes(KENNUNG), 'nach dem Wahlversuch reist die Kennung weiter nicht mit');
  assert.equal(ds.modulHerkunft.nichtGewaehlt, 1, 'das Modul zählt weiter als nicht gewählt');
});

test('[Herkunft·nur Zahl] die Antwort bleibt im Schema', async () => {
  const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'template-generator', 'antwort-schema.json'), 'utf8'));
  for (const teil of ['modulHerkunft', 'moduleStand']) {
    const p = schema.properties[teil];
    assert.deepEqual(p.properties.nichtGewaehlt, { type: 'integer', minimum: 0 }, teil + ': das Feld steht im Schema');
    assert.ok(!p.required.includes('nichtGewaehlt'), teil + ': ein fremder Datensatz ohne die Zahl bleibt gültig');
  }
});

/* Rot-Beweis: ein Kern, der die Kennung eines nicht gewählten Moduls wieder mitgibt. */
const NEU = "        const kennungNachAussen = nichtGewaehlt ? null : kennung;\n";
const ALT = "        const kennungNachAussen = kennung;\n";
test('[Herkunft·nur Zahl·Rot-Beweis] gibt der Kern die Kennung wieder mit, fällt die Probe', async () => {
  const q = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(q.split(NEU).length - 1, 2, 'Vorbedingung: die Stelle steht in Herkunft und Stand');
  const tmp = path.join(os.tmpdir(), 'herkunft-nur-zahl-' + process.pid + '.html');
  fs.writeFileSync(tmp, q.split(NEU).join(ALT));
  try {
    const V = await geoeffnet(tmp);
    const ds = V.zusammenstellungDatensatz([FELD], { id: 'z', titel: '' }, {});
    assert.ok(JSON.stringify(ds).includes(KENNUNG), 'der alte Zustand trägt die Kennung: die erste Probe wäre rot');
  } finally { fs.rmSync(tmp, { force: true }); }
});

/* Rot-Beweis je Stelle: nur die zweite Stelle (moduleStandBerechnen) gibt die Kennung wieder mit; die Probe fängt auch das allein. */
test('[Herkunft·nur Zahl·Rot-Beweis] gibt nur der Stand die Kennung wieder mit, fällt die Probe ebenso', async () => {
  const q = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const teile = q.split(NEU);
  assert.equal(teile.length, 3, 'Vorbedingung: zwei Stellen');
  const tmp = path.join(os.tmpdir(), 'herkunft-nur-zahl-stand-' + process.pid + '.html');
  fs.writeFileSync(tmp, teile[0] + NEU + teile[1] + ALT + teile[2]);
  try {
    const V = await geoeffnet(tmp);
    const ds = V.zusammenstellungDatensatz([FELD], { id: 'z', titel: '' }, {});
    assert.ok(!JSON.stringify(ds.modulHerkunft).includes(KENNUNG), 'die Herkunft bleibt ohne Kennung');
    assert.ok(JSON.stringify(ds.moduleStand).includes(KENNUNG), 'der Stand allein trägt sie: die erste Probe wäre rot');
  } finally { fs.rmSync(tmp, { force: true }); }
});
