'use strict';
/* ═════════════════════════════════════════════════════════════════
   Teil „ausgabewerte“ am Format-Modul (17.12.2026; U2-ADR-465/530)
   ─────────────────────────────────────────────────────────────────
   Die festen Werte eines Ausgabeformats (Zeichensatz, Ersatz, Grenzen, weitere Werte) stehen als Teil `ausgabewerte` im
   Format-Modul, nicht im Kern und nicht in einem zweiten Modultyp (Entscheidung 17.12.2026: der Modultyp „ausgabeformat“ aus 0d2f0c555
   wird in den Format-Modul-Weg eingehängt). Geprüft wird: die Prüfung (gültig, jede Ablehnung, einzeln verworfene Einträge), die
   Lesestelle `ausgabeformat(kennung)` über Depot und ab Werk mit derselben Signaturbedingung wie der Ausgabe-Kanal, die Wirkung im
   Ausgabe-Kanal mit Zuordnung (Ersatz, Vorprüfung statt Kürzung) und die Prüffrage: ein anderes Format entsteht allein durch ein
   neues Modul. Die Module der Probe sind erfunden und stehen unten in der Probe.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');

// Zwei erfundene Ausgabeformate: eins ohne Standard (iso-8859-1, mit Ersatz) und eins mit Standard aus dem Register (utf-8).
const ZETTEL = Object.freeze({
  modulTyp: 'format', moduleVersion: 1, format: 'probe-zettel@1', richtung: 'export',
  label: 'Probe-Zettel (erfundenes Format für Proben)', sprache: 'de', standard: { keiner: 'probe-zettel' },
  ausgabewerte: { zeichensatz: 'iso-8859-1', zeichenersatz: { '→': '->', '€': 'EUR' }, grenzen: { name: 20, zeile: 40 },
    werte: { kopf: 'PZ', seiteBreiteMm: 148 } },
});
const KARTE = Object.freeze({
  modulTyp: 'format', moduleVersion: 1, format: 'probe-karte@2.1', richtung: 'export',
  label: 'Probe-Karte (erfundenes Format für Proben)', sprache: 'de', standard: { register: 'probe-karte', fassung: '2.1' },
  ausgabewerte: { zeichensatz: 'utf-8', grenzen: { name: 60 }, werte: { seiteBreiteMm: 85, fassungKennung: 'K21' } },
});
const KERN_PFAD = path.join(__dirname, '..', 'vivodepot.html');
const PW = 'format-ausgabewerte-2026!';
const kopie = (o) => JSON.parse(JSON.stringify(o));
const mitWerten = (aw) => Object.assign(kopie(ZETTEL), { ausgabewerte: Object.assign(kopie(ZETTEL.ausgabewerte), aw) });

test('[Ausgabewerte·Prüfen] ein Modul nur mit ausgabewerte ergibt einen Kanal der Art ausgabewerte, eingefroren', () => {
  const { V } = ladeKern();
  const r = V.formatModulPruefen(kopie(ZETTEL));
  assert.equal(r.gueltig, true, r.grund);
  assert.deepEqual(r.verworfene, []);
  assert.equal(r.kanal.art, 'ausgabewerte');
  assert.equal(r.kanal.format, 'probe-zettel@1');
  const a = r.kanal.ausgabewerte;
  assert.equal(a.zeichensatz, 'iso-8859-1');
  assert.equal(a.zeichenersatz['→'], '->');
  assert.equal(a.grenzen.name, 20);
  assert.equal(a.werte.seiteBreiteMm, 148);
  assert.ok(Object.isFrozen(a) && Object.isFrozen(a.zeichenersatz) && Object.isFrozen(a.grenzen) && Object.isFrozen(a.werte));
  assert.equal(V.formatModulZuExportKanal(kopie(ZETTEL)), null, 'ein Modul nur mit Werten ist kein Ausgabe-Kanal');
});

test('[Ausgabewerte·Prüfen·Rot-Beweis] ohne Ausgabe-Richtung, Fassung in der Kennung, Standard oder bekannten Zeichensatz kein Modul', () => {
  const { V } = ladeKern();
  const mit = (aend) => Object.assign(kopie(ZETTEL), aend);
  assert.equal(V.formatModulPruefen(mit({ richtung: 'import', leser: 'json@1' })).grund, 'ausgabewerte-ohne-export');
  assert.equal(V.formatModulPruefen(mit({ format: 'probe-zettel' })).grund, 'ausgabewerte-format');
  assert.equal(V.formatModulPruefen(mit({ format: 'Probe Zettel@1' })).grund, 'ausgabewerte-format');
  assert.equal(V.formatModulPruefen(mit({ ausgabewerte: [] })).grund, 'ausgabewerte');
  assert.equal(V.formatModulPruefen(mitWerten({ zeichensatz: 'cp1252' })).grund, 'ausgabewerte-zeichensatz');
  const ohneStandard = kopie(ZETTEL); delete ohneStandard.standard;
  assert.equal(V.formatModulPruefen(ohneStandard).grund, 'ausgabewerte-standard');
  assert.equal(V.formatModulPruefen(mit({ schreiber: 'json@1' })).grund, 'ausgabewerte-form');
  assert.equal(V.formatModulPruefen(mit({ sektor: 'identity' })).grund, 'ausgabewerte-form');
});

test('[Ausgabewerte·Prüfen] fehlerhafte Einträge fallen einzeln heraus und werden benannt, der Rest bleibt', () => {
  const { V } = ladeKern();
  const m = mitWerten({ zeichenersatz: { 'a': 'b', '→': '->', '…': '…', '—': '<b>', '–': '' },
    grenzen: { name: 20, null: 0, 'x y': 5 }, werte: { kopf: 'PZ', boese: '<script>', liste: [1] }, fremd: true });
  const r = V.formatModulPruefen(m);
  assert.equal(r.gueltig, true, r.grund);
  const a = r.kanal.ausgabewerte;
  assert.deepEqual(Object.keys(a.zeichenersatz), ['→']);
  assert.deepEqual(Object.keys(a.grenzen), ['name']);
  assert.deepEqual(Object.keys(a.werte), ['kopf']);
  assert.deepEqual(r.verworfene.map((v) => v.grund).sort(), ['ersatz', 'ersatz', 'ersatz', 'grenze', 'grenze', 'unbekannt', 'wert', 'wert', 'zeichen']);
});

test('[Ausgabewerte·Prüfen·Rot-Beweis] Steuer-, Richtungs- und Nichtzeichen, einzelne Surrogate fallen heraus; ein gerades Anführungszeichen als Ersatz bleibt', () => {
  const { V } = ladeKern();
  const m = mitWerten({ zeichenersatz: { '“': '"', '”': 'x\u0085', '„': '‮-' },
    werte: { kopf: 'PZ', bidi: 'a‮b', isolat: 'a⁦b', surrogat: 'a\uD800b', nicht: 'a￾b', steuer: 'a\u0090b' } });
  const r = V.formatModulPruefen(m);
  assert.equal(r.gueltig, true, r.grund);
  assert.deepEqual(Object.keys(r.kanal.ausgabewerte.zeichenersatz), ['“']);
  assert.deepEqual(Object.keys(r.kanal.ausgabewerte.werte), ['kopf']);
  assert.deepEqual(r.verworfene.map((v) => v.grund).sort(), ['ersatz', 'ersatz', 'wert', 'wert', 'wert', 'wert', 'wert']);
});

/* Der Ersatz von „€“ wird ohne Ziffer daneben belegt: ein Betrag mit Währungszeichen ginge so in den öffentlichen Zuschnitt
   (Wächter [Zuschnitt·Beträge]). Ohne Ziffer belegt die Probe dasselbe, denn „€“ liegt nicht in ISO-8859-1. */
test('[Ausgabewerte·Zeichen] der Ersatz des Moduls bringt Text in den Zeichensatz; ein Zeichen ohne Ersatz wird benannt', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.getData().formatModule = [kopie(ZETTEL)];
  const a = V.ausgabeformat('probe-zettel');
  assert.deepEqual(V.ausgabeformatZeichenErsetzen(a, 'Größe → Währung €'), { ok: true, zeichen: null, text: 'Größe -> Währung EUR' });
  assert.deepEqual(V.ausgabeformatZeichenErsetzen(a, 'A ☃ B'), { ok: false, zeichen: '☃', text: '' });
  assert.equal(V.ausgabeformatZeichenErsetzen(null, 'x').ok, false);
});

test('[Ausgabewerte·Spur] ein Modul mit ungültigen ausgabewerte wird nicht gelesen und steht einmal mit Format und Grund in der Verwurfsliste', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const kaputt = Object.assign(kopie(ZETTEL), { ausgabewerte: Object.assign(kopie(ZETTEL.ausgabewerte), { zeichensatz: 'cp1252' }) });
  V.getData().formatModule = [kaputt];
  assert.equal(V.ausgabeformat('probe-zettel'), null);
  assert.equal(V.kernAPI.ausgabeformat('probe-zettel'), null, 'derselbe Weg über die Schnittstelle der Module');
  V.ausgabeformat('probe-zettel');
  const spur = V.AUSGABEWERTE_VERWORFEN.filter((v) => v.format === 'probe-zettel@1');
  assert.deepEqual(JSON.parse(JSON.stringify(spur)), [{ format: 'probe-zettel@1', grund: 'ausgabewerte-zeichensatz' }]);
});

test('[Ausgabewerte·Lesen] ausgabeformat() liest das Modul des Depots; ohne Modul null, kein erfundener Wert', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const d = V.getData();
  assert.equal(V.ausgabeformat('probe-zettel'), null);
  d.formatModule = [kopie(ZETTEL)];
  const a = V.ausgabeformat('probe-zettel');
  assert.equal(a.format, 'probe-zettel@1');
  assert.equal(a.kennung, 'probe-zettel');
  assert.equal(a.fassung, '1');
  assert.deepEqual(Object.assign({}, a.standard), { keiner: 'probe-zettel' });
  assert.equal(a.werte.kopf, 'PZ');
  assert.equal(V.ausgabeformat('probe-zettel@1'), null, 'gelesen wird die Kennung ohne Fassung');
});

test('[Ausgabewerte·Signatur·Rot-Beweis] ein Modul, das einen Standard des Registers behauptet, wirkt nur signiert', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.formatModule = [kopie(KARTE)];
  assert.equal(V.ausgabeformat('probe-karte'), null, 'unsigniert im Depot: keine Werte');
  d.formatModule = [];
  const e = await einlassenSigniert(V, kopie(KARTE), d);
  assert.equal(e.angenommen, true);
  assert.equal(e.typ, 'format');
  assert.equal(V.ausgabeformat('probe-karte').werte.fassungKennung, 'K21', 'signiert eingelassen: die Werte wirken');
});

test('[Ausgabewerte·Prüffrage] ein anderes Format entsteht allein durch ein neues Modul, ohne Eingriff in den Kern', async () => {
  const kern = fs.readFileSync(KERN_PFAD, 'utf8');
  assert.ok(!kern.includes('probe-zettel') && !kern.includes('probe-karte'), 'Vorbedingung: der Kern nennt keines der beiden Formate');
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const d = V.getData();
  assert.equal((await einlassenSigniert(V, kopie(ZETTEL), d)).angenommen, true);
  assert.equal((await einlassenSigniert(V, kopie(KARTE), d)).angenommen, true);
  const z = V.ausgabeformat('probe-zettel');
  const k = V.ausgabeformat('probe-karte');
  assert.equal(z.zeichensatz, 'iso-8859-1');
  assert.equal(k.zeichensatz, 'utf-8');
  assert.equal(k.fassung, '2.1');
  assert.equal(k.grenzen.name, 60);
  assert.equal(k.werte.seiteBreiteMm, 85);
  assert.equal(V.ausgabeformatZeichenErsetzen(k, 'A ☃ B').text, 'A ☃ B', 'utf-8 trägt jedes Zeichen');
});

test('[Ausgabewerte·Gerüst] der Kern trägt kein eingebautes Format-Modul und keine Ausgabewerte', () => {
  const { V } = ladeKern({ blank: true });
  assert.deepEqual(Array.from(V.AB_WERK_FORMATMODUL_QUELLEN || []), []);
  assert.equal(V.ausgabeformat('probe-zettel'), null);
});

/* Wirkung im Ausgabe-Kanal mit Zuordnung: dasselbe Modul trägt Zuordnung und Ausgabewerte. */
const KANAL = Object.freeze({
  modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-brief@1', richtung: 'export', schreiber: 'xml@1',
  sektor: 'identity', label: 'Probe Brief', wurzel: 'Brief',
  zuordnung: [{ feld: 'familyName', ziel: 'Person.name' }, { feld: 'givenName', ziel: 'Person.vorname' }],
  ausgabewerte: { zeichensatz: 'iso-8859-1', zeichenersatz: { '→': '->' }, grenzen: { name: 12 } },
});
async function depotMit(familyName, givenName) {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', familyName);
  V.sektorFeldSetzen('identity', 'givenName', givenName);
  return V;
}

test('[Ausgabewerte·Kanal] ein Text außerhalb des Zeichensatzes wird ersetzt; der Kanal sagt, dass er vorprüft', async () => {
  const V = await depotMit('Ab→Ba', 'Jürgen');
  const kanal = V.formatModulZuExportKanal(KANAL);
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  assert.equal(kanal.vorpruefung, true);
  const o = { _vorpruefung: null };
  const xml = kanal.baue(o);
  assert.equal(o._vorpruefung, null, 'keine Beanstandung');
  assert.match(xml, /<name>Ab-&gt;Ba<\/name>/);
  assert.match(xml, /<vorname>Jürgen<\/vorname>/, 'ein Zeichen im Zeichensatz bleibt');
});

test('[Ausgabewerte·Kanal·Rot-Beweis] ein Zeichen ohne Ersatz und ein zu langer Wert stehen in der Vorprüfung; ohne Vorprüfung keine Datei', async () => {
  const V = await depotMit('Schneemann ☃', 'Maximiliane-Friederike');
  const kanal = V.formatModulZuExportKanal(KANAL);
  const o = { _vorpruefung: null };
  kanal.baue(o);
  assert.deepEqual(o._vorpruefung.fehler.map((f) => [f.ziel, f.grund]), [['Person.name', 'zeichen']]);
  const V2 = await depotMit('Maximiliane-Friederike', 'Jo');
  const o2 = { _vorpruefung: null };
  V2.formatModulZuExportKanal(KANAL).baue(o2);
  assert.deepEqual(o2._vorpruefung.fehler.map((f) => [f.ziel, f.name, f.grund]), [['Person.name', 'name', 'laenge']], 'gekürzt wird nie');
  assert.equal(V.formatModulZuExportKanal(KANAL).baue({}), null, 'fragt der Aufrufer nicht nach der Vorprüfung, entsteht keine Datei');
});

test('[Ausgabewerte·Anwenden] Attribute und Text werden ersetzt, Namensraum und Wurzelname bleiben unberührt', () => {
  const { V } = ladeKern();
  const aw = V.formatModulPruefen(kopie(ZETTEL)).kanal.ausgabewerte;
  const baum = { '#name': 'Wurzel→', '@xmlns': 'urn:x→', Zeile: [{ '@art': 'a→b', '#text': 'in €' }] };
  assert.deepEqual(V._formatAusgabewerteAnwenden(baum, aw), []);
  assert.deepEqual(baum, { '#name': 'Wurzel→', '@xmlns': 'urn:x→', Zeile: [{ '@art': 'a->b', '#text': 'in EUR' }] });
});
