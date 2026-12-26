'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════
   Halte-Motor aus Daten (U2-ADR-533, B1, 12.12.2026)
   ─────────────────────────────────────────────────────────────────────────────────────────────
   Ein Format-Modul mit `ablage: { art: 'original', … }` legt eine fremd ausgestellte Datei verbatim in der Mappe ab
   (rohe Bytes nach U2-ADR-233, autoritativ, nur lesbar), auf demselben Weg wie EDC und Open Badges. Welche Typen
   abgelegt werden, sagt das Modul, nicht der Kern.
   Zusicherungen:
     · ein Typ-Modul aus der Fixture legt ab, byte-gleich auch nach Speichern und Öffnen;
     · ein zweites Typ-Modul wirkt mit demselben Kern, ohne Eingriff (die Prüffrage des Grundkonzepts als Probe);
     · Rot-Beweise: ein selbst eingelassenes Modul ohne belegte Signatur wirkt nicht; beim Ablegen wird nichts in
       Felder geflacht; eine falsche Ablage-Beschreibung verwirft das Modul.
   Die Fixture ist erfunden (kein echter Nachweis, kein echter Aussteller).
   ═════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const NACHWEIS = JSON.stringify({
  vct: 'urn:probe:nachweis:1',
  iss: 'https://aussteller.example',
  name: 'Probe-Nachweis',
  issuer: { name: 'Probe-Ausstellerin' },
  credentialSubject: { vorname: 'Ann' },
});
const MODUL = Object.freeze({
  modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-nachweis-halten', richtung: 'import', leser: 'json@1',
  sektor: 'identity', label: 'Probe-Nachweis', akzeptiert: '.json,application/json',
  erkennen: [{ pfad: 'vct', gleich: 'urn:probe:nachweis:1' }],
  zuordnung: [{ feld: 'givenName', ziel: 'credentialSubject.vorname' }],
  ablage: { art: 'original', bereich: 'identity', mime: 'application/json', endung: '.json', titel: 'name', aussteller: 'issuer.name',
    ig: 'urn:probe:nachweis:1' },
});
const ZWEITER = JSON.stringify({ typ: 'zweiter', titel: 'Zweiter Nachweis', stelle: 'Zweite Stelle' });
const MODUL_ZWEI = Object.freeze({
  modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-zweiter-halten', richtung: 'import', leser: 'json@1',
  sektor: 'education', label: 'Zweiter Nachweis', erkennen: [{ pfad: 'typ', gleich: 'zweiter' }],
  zuordnung: [{ feld: 'qualifications', ziel: 'titel' }],
  ablage: { art: 'original', bereich: 'education', mime: 'application/vc+ld+json', endung: '.jsonld', titel: 'titel', aussteller: 'stelle' },
});
const bytes = (t) => new TextEncoder().encode(t);
const PW = 'pw';

async function depot(module) {
  const k = ladeKern();
  const { V } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Tester');
  V.getData().formatModule = module;
  return k;
}
const abWerk = (V, m) => V._alsAbWerkFestgestellt(JSON.parse(JSON.stringify(m)));
function mappeBytes(eintrag) {
  const b64 = String(eintrag.inhalt).split(',')[1];
  return Buffer.from(b64, 'base64');
}

test('[EUDI·Halten·B1] ein Ablage-Modul ab Werk ergibt einen Ablage-Kanal und legt das Original verbatim ab', async () => {
  const { V } = await depot([]);
  const m = abWerk(V, MODUL);
  V.getData().formatModule = [m];
  const kanal = V.importFormatFuerId('probe-nachweis-halten');
  assert.ok(kanal, 'Kanal aus dem Modul fehlt');
  assert.equal(kanal.autoritativDoc, true);
  assert.equal(typeof kanal.ablegen, 'function');
  assert.equal(V.importFormatErkennen(NACHWEIS, 'identity'), 'probe-nachweis-halten');
  const id = kanal.ablegen(NACHWEIS, bytes(NACHWEIS));
  assert.ok(id, 'nichts abgelegt');
  const e = V.mappeEintrag(id);
  assert.equal(e.autoritativ, true);
  assert.equal(e.bereich, 'identity');
  assert.equal(e.mime, 'application/json');
  assert.equal(e.beschriftung, 'Probe-Nachweis');
  assert.equal(e.aussteller, 'Probe-Ausstellerin');
  assert.equal(e.gepruefteIG, 'urn:probe:nachweis:1');
  assert.match(e.dateiname, /\.json$/);
  assert.equal(mappeBytes(e).toString('utf8'), NACHWEIS, 'nicht byte-gleich');
});

test('[EUDI·Halten·B1] der Einleseweg (flowImportAutoritativ) nimmt den Ablage-Kanal des Moduls', async () => {
  const { V } = await depot([]);
  V.getData().formatModule = [abWerk(V, MODUL)];
  const vorher = (V.getData().mappe || []).length;
  const id = V.flowImportAutoritativ('probe-nachweis-halten', NACHWEIS, bytes(NACHWEIS));
  assert.ok(id, 'flowImportAutoritativ legte nichts ab');
  assert.equal(V.getData().mappe.length, vorher + 1);
  assert.equal(V.mappeEintrag(id).gepruefteIG, 'urn:probe:nachweis:1');
});

test('[EUDI·Halten·B1] Rundweg: das Original übersteht Speichern und Öffnen byte-gleich', async () => {
  const { V } = await depot([]);
  V.getData().formatModule = [abWerk(V, MODUL)];
  const id = V.importFormatFuerId('probe-nachweis-halten').ablegen(NACHWEIS, bytes(NACHWEIS));
  const umschlag = await V.depotSerialisieren();
  await V.depotLaden(umschlag, PW);
  const d = V.getData();
  const e = (d.mappe || []).find((x) => x.id === id);
  assert.ok(e, 'Eintrag nach dem Öffnen nicht da');
  assert.equal(e.autoritativ, true);
  assert.equal(mappeBytes(e).toString('utf8'), NACHWEIS);
});

test('[EUDI·Halten·B1] ein zweites Typ-Modul wirkt mit demselben Kern, ohne Eingriff', async () => {
  const { V } = await depot([]);
  V.getData().formatModule = [abWerk(V, MODUL), abWerk(V, MODUL_ZWEI)];
  const a = V.importFormatFuerId('probe-nachweis-halten').ablegen(NACHWEIS, bytes(NACHWEIS));
  const b = V.importFormatFuerId('probe-zweiter-halten').ablegen(ZWEITER, bytes(ZWEITER));
  assert.ok(a && b);
  const eb = V.mappeEintrag(b);
  assert.equal(eb.bereich, 'education');
  assert.equal(eb.mime, 'application/vc+ld+json');
  assert.equal(eb.beschriftung, 'Zweiter Nachweis');
  assert.equal(eb.aussteller, 'Zweite Stelle');
  assert.match(eb.dateiname, /\.jsonld$/);
  assert.equal(V.importFormatErkennen(ZWEITER, 'education'), 'probe-zweiter-halten');
});

test('[EUDI·Halten·B1·Rot-Beweis] ein selbst eingelassenes Ablage-Modul ohne belegte Signatur wirkt nicht', async () => {
  const { V } = await depot([JSON.parse(JSON.stringify(MODUL))]);
  assert.equal(V.importFormatFuerId('probe-nachweis-halten'), undefined, 'ein unbelegtes Ablage-Modul ergab einen Kanal');
  assert.notEqual(V.importFormatErkennen(NACHWEIS, 'identity'), 'probe-nachweis-halten');
  // Ohne `ablage` ergibt dieselbe Beschreibung weiter einen gewöhnlichen Kanal: gesperrt ist nur die Ablage.
  const ohne = JSON.parse(JSON.stringify(MODUL)); delete ohne.ablage;
  assert.ok(V.formatModulZuImportKanal(ohne));
  assert.equal(V.formatModulZuImportKanal(ohne).ablegen, undefined);
});

test('[EUDI·Halten·B1·Rot-Beweis] beim Ablegen wird nichts in Felder geflacht', async () => {
  const { V } = await depot([]);
  V.getData().formatModule = [abWerk(V, MODUL)];
  const vorher = JSON.stringify(V.getData().identity || {});
  V.importFormatFuerId('probe-nachweis-halten').ablegen(NACHWEIS, bytes(NACHWEIS));
  assert.equal(JSON.stringify(V.getData().identity || {}), vorher, 'das Ablegen hat Felder gesetzt');
  // Gegenprobe: `parse` (Werte übernehmen) läse den Vornamen, das Ablegen tut es nicht.
  const plan = V.importFormatFuerId('probe-nachweis-halten').parse(NACHWEIS);
  assert.ok(plan && plan.felder.some((f) => f.feldId === 'givenName'));
});

test('[EUDI·Halten·B1·Rot-Beweis] der Dateiname trägt nie „/“ oder „..“, auch nicht aus der Format-Kennung', async () => {
  const { V } = await depot([]);
  // Titel und Beschriftung ergeben nach dem Filter nichts; der Rückfall ist die Format-Kennung, und auch sie geht durch den Filter.
  const boese = Object.assign(JSON.parse(JSON.stringify(MODUL)), { format: 'a/../b', label: '/../', ablage: Object.assign({}, MODUL.ablage, { titel: 'gibt.es.nicht' }) });
  const m = abWerk(V, boese);
  V.getData().formatModule = [m];
  const kanal = V.importFormatFuerId('a/../b');
  assert.ok(kanal && typeof kanal.ablegen === 'function', 'Vorbedingung: das Modul ergibt einen Ablage-Kanal');
  const e = V.mappeEintrag(kanal.ablegen(NACHWEIS, bytes(NACHWEIS)));
  assert.ok(e, 'nichts abgelegt');
  assert.ok(!/[\/]|\.\./.test(e.dateiname.slice(0, -'.json'.length)), 'Dateiname mit Pfadteil: ' + e.dateiname);
  assert.equal(e.dateiname, 'a-b.json');
});

test('[EUDI·Halten·B1·Rot-Beweis] eine falsche Ablage-Beschreibung verwirft das Modul, benannt', () => {
  const { V } = ladeKern();
  const mit = (ablage, richtung) => V.formatModulPruefen(Object.assign(JSON.parse(JSON.stringify(MODUL)), { ablage }, richtung ? { richtung, schreiber: 'json@1' } : {}));
  assert.equal(mit(Object.assign({}, MODUL.ablage)).gueltig, true);
  assert.equal(mit(Object.assign({}, MODUL.ablage, { art: 'kopie' })).grund, 'ablage');
  assert.equal(mit(Object.assign({}, MODUL.ablage, { bereich: 'gibt-es-nicht' })).grund, 'ablage-bereich');
  assert.equal(mit(Object.assign({}, MODUL.ablage, { mime: 'text/html; x' })).grund, 'ablage-mime');
  assert.equal(mit(Object.assign({}, MODUL.ablage, { endung: 'json' })).grund, 'ablage-endung');
  assert.equal(mit(Object.assign({}, MODUL.ablage, { titel: '__proto__' })).grund, 'ablage-titel');
  assert.equal(mit(Object.assign({}, MODUL.ablage, { ig: '<b>x</b>' })).grund, 'ablage-kennung');
  // Eine eingebaute Kennung des Kerns gibt sich kein Modul: Labor-Paket und ein Bildungstyp werden abgewiesen.
  assert.equal(mit(Object.assign({}, MODUL.ablage, { ig: V.FHIR_LAB_DOC_IG })).grund, 'ablage-kennung');
  assert.equal(mit(Object.assign({}, MODUL.ablage, { ig: V.HELD_ORIGINALS[0].package })).grund, 'ablage-kennung');
  assert.equal(mit(Object.assign({}, MODUL.ablage, { fremd: 1 })).grund, 'ablage');
  assert.equal(mit(Object.assign({}, MODUL.ablage), 'export').grund, 'ablage-ohne-import');
});
