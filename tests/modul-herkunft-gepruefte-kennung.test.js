'use strict';
/* Ein geprüftes, wirksames Modul reist mit seiner Kennung in `modulHerkunft` (U2-ADR-258).

   Bis zum Einlass „nur signiert“ (c694c8c59f, 29.11.2026) hielt die Probe zum nicht gewählten Modul auch die Gegenseite fest: nach
   der Wahl reiste die Kennung im Datensatz mit. Seitdem ist die Wahl eine Tür, die zu ist (`depotModuleWaehlen` gibt 0), und jene
   Probe prüft nur noch die Seite ohne Kennung. Diese Datei hält die andere Seite über den Weg, auf dem ein Modul heute allein
   wirkt: signiert eingelassen (tests/helfer/modul-signiert-einlassen.js), im Datensatz einer Zusammenstellung.

   Gehalten wird:
     - gleich nach dem Einlass: der Eintrag in `modulHerkunft.module` trägt die Kennung und den Stand „geprüft“;
     - nach Speichern und erneutem Öffnen mit der Ladeprüfung: das Modul wirkt, der Eintrag trägt weiter Kennung und Stand;
     - Rot-Beweis: ein Kern, der die Kennung in der Herkunft nicht mehr mitgibt, fällt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { einlassenSigniert, probeOpts } = require('./helfer/modul-signiert-einlassen.js');

const PW = 'probe-passwort-herkunft-kennung-2026-11-30';
const KENNUNG = 'urn:herkunft-probe-partner:v1';
const MODUL = Object.freeze({ modulTyp: 'bereich', moduleVersion: 1, herkunft: KENNUNG, sprache: 'de',
  bereiche: { 'herkunft-probe-werkstatt': { id: 'herkunft-probe-werkstatt', icon: 'wrench', label: 'Werkstatt',
    sektionen: [{ id: 'lager', label: 'Lager', felder: [{ id: 'regal', typ: 'text', label: 'Regal' }] }] } } });
const FELD = 'health.bloodType';
const kopie = (x) => JSON.parse(JSON.stringify(x));

async function eingelassen(htmlPfad) {
  const { V } = ladeKern(htmlPfad ? { htmlPfad, backen: true } : undefined);
  await V.depotAnlegen(PW);
  V.setzeSitzungsAkteur({ personId: V.personSicherstellen('Probe'), eigenschaft: 'selbst' });
  const r = await einlassenSigniert(V, kopie(MODUL), V.getData());
  assert.equal(r && r.angenommen, true, 'Vorbedingung: das signierte Modul wird eingelassen (' + JSON.stringify(r && r.grund) + ')');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  return V;
}
function eintrag(ds) {
  assert.ok(ds && ds.modulHerkunft && Array.isArray(ds.modulHerkunft.module), 'der Datensatz trägt eine Herkunft');
  return ds.modulHerkunft.module.find((e) => e.typ === 'bereich');
}

test('[Herkunft·Kennung] ein signiert eingelassenes Modul steht mit Kennung und „geprüft“ in modulHerkunft', async () => {
  const V = await eingelassen();
  const e = eintrag(V.zusammenstellungDatensatz([FELD], { id: 'z', titel: '' }, {}));
  assert.ok(e, 'der Eintrag des Moduls fehlt');
  assert.equal(e.kennung, KENNUNG, 'die Kennung reist mit');
  assert.equal(e.stand, 'geprueft', 'der Stand kommt aus der Ladeprüfung');
});

test('[Herkunft·Kennung] nach Speichern und Öffnen mit Ladeprüfung wirkt das Modul und reist weiter mit Kennung', async () => {
  const A = await eingelassen();
  const umschlag = kopie(await A.depotSerialisieren());
  const { V } = ladeKern();
  await V.depotLaden(umschlag, PW, await probeOpts());
  assert.deepEqual(V.nichtGewaehlteDepotModule().map((g) => g.kennung), [], 'das Modul wirkt, keine Wahl offen');
  const e = eintrag(V.zusammenstellungDatensatz([FELD], { id: 'z', titel: '' }, {}));
  assert.ok(e, 'der Eintrag des Moduls fehlt');
  assert.equal(e.kennung, KENNUNG, 'die Kennung reist mit');
  assert.equal(e.stand, 'geprueft', 'der Stand kommt aus der Ladeprüfung');
});

/* Rot-Beweis: ein Kern, der die Kennung in der Herkunft nicht mehr mitgibt. */
const NEU = 'raus.module.push({ typ: reg.typ, kennung: kennungNachAussen == null ? null : String(kennungNachAussen), stand: stand,';
const ALT = 'raus.module.push({ typ: reg.typ, kennung: null, stand: stand,';
test('[Herkunft·Kennung·Rot-Beweis] gibt der Kern die Kennung nicht mehr mit, fällt die Probe', async () => {
  const q = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(q.split(NEU).length - 1, 1, 'Vorbedingung: die Stelle steht genau einmal in modulHerkunftBerechnen');
  const tmp = path.join(os.tmpdir(), 'herkunft-kennung-' + process.pid + '.html');
  fs.writeFileSync(tmp, q.split(NEU).join(ALT));
  try {
    const V = await eingelassen(tmp);
    const e = eintrag(V.zusammenstellungDatensatz([FELD], { id: 'z', titel: '' }, {}));
    assert.ok(e && e.kennung !== KENNUNG, 'der gepflanzte Kern trägt die Kennung nicht: die erste Probe wäre rot');
  } finally { fs.rmSync(tmp, { force: true }); }
});
