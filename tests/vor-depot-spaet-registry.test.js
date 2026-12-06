'use strict';
/* vor-depot-spaet-registry.test.js — Eine spät eintreffende Vor-Depot-Konfiguration nimmt einem offenen Depot seine Module nicht (03.12.2026).
   ─────────────────────────────────────────────────────────────────
   booteEingang() startet vorDepotKonfigurationAnwenden() nebenher. Ohne eingebackene Konfiguration löst sie erst nach
   VOR_DEPOT_NACHLADEN_DECKEL_MS auf und meldete dann die Register aus ihrem leeren Ziel neu an, auch wenn inzwischen ein Depot
   geladen war. Gemessen: Ein Depot mit Rechtsraum-Modul „UK“ hatte GB gleich nach dem Laden angemeldet, nach dem Deckel nicht
   mehr. Unter Last fiel der Deckel zwischen Laden und Prüfung (Probe tests/rechtsraum-kennung-liste.test.js, einmal rot).
   Geprüft: GB bleibt nach dem Deckel angemeldet, und ein leerer Stapel bei offenem Depot (der Kern der Lage, ohne Zeitabhängigkeit)
   lässt ihn stehen. Rot-Beweis gegen eine verdorbene Kopie des Kerns: ohne die Grenze „leerer Stapel bei offenem Depot“ ist GB nach
   dem leeren Stapel weg. */
const { einlassenSigniert, probeOpts } = require('./helfer/modul-signiert-einlassen');
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN_PFAD = path.join(__dirname, '..', 'vivodepot.html');
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'vor-depot-spaet-registry-'));
after(() => { fs.rmSync(TEMP, { recursive: true, force: true }); });

const PW = 'vor-depot-spaet-2026';
const TYPEN = Object.freeze({ 'enduring-power-of-attorney': { katalogVersion: 1, fristenVorrang: { auswahlform: 'alle' } } });
const modul = (r, extra) => Object.assign({ modulTyp: 'rechtsraum', rechtsraum: r, moduleVersion: 1, typen: TYPEN }, extra || {});
const warten = (ms) => new Promise((r) => setTimeout(r, ms));
const GRENZE = 'if (durchlauf === 1 && !leerBeiOffenemDepot) {';
const DECKEL_MS = Number((fs.readFileSync(KERN_PFAD, 'utf8').match(/const VOR_DEPOT_NACHLADEN_DECKEL_MS = (\d+);/) || [])[1]);

function kernOhneGrenze() {
  const html = fs.readFileSync(KERN_PFAD, 'utf8');
  assert.equal(html.split(GRENZE).length - 1, 1, 'Rot-Beweis: die Grenze steht nicht genau einmal im Kern');
  const ziel = path.join(TEMP, 'ohne-grenze.html');
  fs.writeFileSync(ziel, html.replace(GRENZE, 'if (durchlauf === 1) {').replace('if (!leerBeiOffenemDepot) _textsatzModuleAusDepotAnmelden(ziel);', '_textsatzModuleAusDepotAnmelden(ziel);'));
  return (opts) => ladeKern(Object.assign({ htmlPfad: ziel, backen: true }, opts || {})).V;
}

/* Lädt ein UK-Depot in einen frischen Kern und liefert, ob GB gleich danach und nach Ablauf des Deckels angemeldet ist. */
async function gbNachDeckel(laden) {
  const a = ladeKern().V;
  await a.depotAnlegen(PW);
  const r = await einlassenSigniert(a, JSON.stringify(modul('UK', { sprache: 'en' })), a.getData());
  assert.equal(r.angenommen, true, r.grund || '');
  a.getData().rechtsraum = 'UK';
  const umschlag = await a.depotSerialisieren();
  const opts = await probeOpts();
  assert.ok(DECKEL_MS > 0, 'Vorbedingung: der Deckel steht im Kern');
  const t0 = Date.now();
  const b = laden();
  await b.depotLaden(umschlag, PW, opts);
  b.depotModuleWaehlen(b.nichtGewaehlteDepotModule().map((g) => g.modul));
  const sofort = !!b.getRechtsraumModulRegistry().GB;
  const ladeMs = Date.now() - t0;
  await warten(Math.max(0, DECKEL_MS + 300 - ladeMs));
  return { sofort, spaeter: !!b.getRechtsraumModulRegistry().GB, ladeMs };
}

test('[Vor-Depot·spät] ein offenes Depot behält seinen Rechtsraum, auch wenn die Vor-Depot-Konfiguration erst danach auflöst', async () => {
  const m = await gbNachDeckel(() => ladeKern().V);
  assert.equal(m.sofort, true, 'GB gleich nach dem Laden');
  assert.equal(m.spaeter, true, 'GB nach Ablauf des Vor-Depot-Deckels');
});

/* Der Kern der Lage ohne Zeitabhängigkeit: ein leerer Stapel (so löst die Konfiguration nach dem Deckel auf) trifft ein offenes Depot. */
async function gbNachLeeremStapel(laden) {
  const a = ladeKern().V;
  await a.depotAnlegen(PW);
  const r = await einlassenSigniert(a, JSON.stringify(modul('UK', { sprache: 'en' })), a.getData());
  assert.equal(r.angenommen, true, r.grund || '');
  a.getData().rechtsraum = 'UK';
  const umschlag = await a.depotSerialisieren();
  const opts = await probeOpts();
  const b = laden();
  await b.depotLaden(umschlag, PW, opts);
  b.depotModuleWaehlen(b.nichtGewaehlteDepotModule().map((g) => g.modul));
  const vorher = !!b.getRechtsraumModulRegistry().GB;
  await b.vorDepotKonfigurationAnwenden([], null, opts);
  return { vorher, nachher: !!b.getRechtsraumModulRegistry().GB };
}

test('[Vor-Depot·leer] ein leerer Vor-Depot-Stapel nimmt einem offenen Depot seinen Rechtsraum nicht', async () => {
  const m = await gbNachLeeremStapel(() => ladeKern().V);
  assert.equal(m.vorher, true, 'Vorbedingung: GB nach dem Laden');
  assert.equal(m.nachher, true, 'GB nach dem leeren Stapel');
});

test('[Vor-Depot·leer·Rot-Beweis] ohne die Grenze „leerer Stapel bei offenem Depot“ ist GB nach dem leeren Stapel weg', async () => {
  const m = await gbNachLeeremStapel(kernOhneGrenze());
  assert.equal(m.vorher, true, 'Vorbedingung: GB nach dem Laden');
  assert.equal(m.nachher, false, 'die verdorbene Kopie verliert GB');
});
