'use strict';
/* U2-ADR-465 Nachtrag (11.11.2026): `namensraeume` am XML-Ausgabe-Modul.
   Ein Fachschema kann Elemente aus mehreren Namensräumen verlangen. Der Schreiber setzt am genannten Element einen eigenen
   Standard-Namensraum; die Kinder erben ihn. Ein Präfix entsteht nicht, der Leser bleibt namensraum-agnostisch.
   Zusicherungen:
     · der Namensraum steht am genannten Element, die Elementfolge bleibt die Folge der Zuordnung;
     · ein Pfad ohne Wert erfindet kein Element;
     · ein fremder Namensraum je Pfad unterliegt derselben Signaturbedingung wie `namensraum`;
     · eine falsche Form verwirft das Modul, statt still übergangen zu werden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const KOPF = '<?xml version="1.0" encoding="UTF-8"?>\n';
const NS_A = 'urn:vivodepot:probe:a';
const NS_B = 'urn:vivodepot:probe:b';
const NS_FREMD = 'http://ws.example.org/fa/probe/v1';
const MODUL = Object.freeze({
  modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-mehrere-namensraeume', richtung: 'export', schreiber: 'xml@1',
  sektor: 'identity', label: 'Probe', wurzel: 'Dokument', namensraum: NS_A,
  zuordnung: [
    { fest: '1', ziel: 'Fassung' },
    { feld: 'familyName', ziel: 'Person.Nachname' },
    { feld: 'givenName', ziel: 'Person.Vorname' },
  ],
});
const mit = (zusatz) => Object.assign({}, MODUL, zusatz);

async function depot() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'givenName', 'Ann');
  V.sektorFeldSetzen('identity', 'familyName', 'Bö');
  return V;
}

test('[Namensräume·Pfad] das genannte Element trägt seinen Namensraum, die Kinder erben ihn, die Folge bleibt', async () => {
  const V = await depot();
  const xml = V.formatModulZuExportKanal(mit({ namensraeume: { 'Person': NS_B } })).baue({});
  assert.equal(xml, KOPF + '<Dokument xmlns="' + NS_A + '"><Fassung>1</Fassung><Person xmlns="' + NS_B + '">'
    + '<Nachname>Bö</Nachname><Vorname>Ann</Vorname></Person></Dokument>');
});

test('[Namensräume·Pfad] ein Element mit reinem Text behält seinen Text', async () => {
  const V = await depot();
  const xml = V.formatModulZuExportKanal(mit({ namensraeume: { 'Fassung': NS_B } })).baue({});
  assert.match(xml, new RegExp('<Fassung xmlns="' + NS_B + '">1</Fassung>'));
});

test('[Namensräume·Pfad] jedes Element einer Wiederholung trägt den Namensraum', async () => {
  const V = await depot();
  const m = mit({ zuordnung: [{ feld: 'givenName', ziel: 'Liste.Eintrag', alsListe: true }], namensraeume: { 'Liste.Eintrag': NS_B } });
  const xml = V.formatModulZuExportKanal(m).baue({});
  assert.match(xml, new RegExp('<Liste><Eintrag xmlns="' + NS_B + '">Ann</Eintrag></Liste>'));
});

test('[Namensräume·Pfad] ein Pfad ohne Wert erfindet kein Element', async () => {
  const V = await depot();
  const xml = V.formatModulZuExportKanal(mit({ namensraeume: { 'Gibt.Es.Nicht': NS_B, 'Fassung.Tiefer': NS_B } })).baue({});
  assert.doesNotMatch(xml, /Gibt|Tiefer/);
  assert.doesNotMatch(xml, new RegExp(NS_B));
});

test('[Namensräume·Pfad·Rot-Beweis] ein fremder Namensraum je Pfad braucht dieselbe Signatur wie an der Wurzel', async () => {
  const V = await depot();
  const fremd = mit({ namensraeume: { 'Person': NS_FREMD } });
  assert.ok(V.formatModulPruefen(fremd).gueltig, 'Vorbedingung: die Form stimmt');
  assert.equal(V.formatModulZuExportKanal(fremd), null, 'ohne Beleg kein Kanal');
  assert.equal(V.formatModulZuExportKanal(Object.assign({}, fremd, { ungeprueft: false })), null, 'die Selbstauskunft genügt nicht');
  const belegt = mit({ namensraeume: { 'Person': NS_FREMD } });
  V._modulBelegAlsGeprueftSetzen(belegt, { stufe: 'extern-ungeprueft', anbieterId: null });
  assert.match(V.formatModulZuExportKanal(belegt).baue({}), new RegExp('<Person xmlns="' + NS_FREMD.replace(/[.:/]/g, '\\$&') + '">'));
});

test('[Namensräume·Form·Rot-Beweis] eine falsche Form verwirft das Modul mit benanntem Grund', () => {
  const { V } = ladeKern();
  const grund = (z) => V.formatModulPruefen(mit(z)).grund;
  const e = (pfad, uri) => ({ [pfad]: uri || NS_B });
  assert.equal(grund({ namensraeume: 'kein Objekt' }), 'namensraeume');
  assert.equal(grund({ namensraeume: {} }), 'namensraeume');
  assert.equal(grund({ namensraeume: ['x'] }), 'namensraeume');
  assert.equal(grund({ namensraeume: e('Person', 'kein uri') }), 'namensraeume');
  assert.equal(grund({ namensraeume: { Person: 1 } }), 'namensraeume');
  assert.equal(grund({ namensraeume: e('Person.@attr') }), 'namensraeume');
  assert.equal(grund({ namensraeume: e('Person.#text') }), 'namensraeume');
  assert.equal(grund({ namensraeume: e('1Ziffer') }), 'namensraeume');
  assert.equal(grund({ namensraeume: Object.fromEntries(Array.from({ length: 65 }, (_, i) => ['E' + i, NS_B])) }), 'namensraeume', 'über der Obergrenze');
});

test('[Namensräume·Form·Rot-Beweis] nur am XML-Ausgabe-Modul mit benannter Wurzel', () => {
  const { V } = ladeKern();
  const ns = { Person: NS_B };
  assert.equal(V.formatModulPruefen(mit({ schreiber: 'json@1', namensraum: undefined, namensraeume: ns })).grund, 'namensraeume-ohne-xml');
  assert.equal(V.formatModulPruefen(mit({ wurzel: undefined, quelle: 'Dokument', namensraeume: ns })).grund, 'namensraeume-ohne-xml');
  assert.equal(V.formatModulPruefen(mit({ richtung: 'import', leser: 'xml@1', schreiber: undefined, namensraum: undefined, wurzel: undefined, namensraeume: ns })).grund, 'namensraeume-ohne-xml');
});

test('[Namensräume·Form·Rot-Beweis] ein Pfad über __proto__ oder constructor verwirft das Modul', () => {
  const { V } = ladeKern();
  for (const pfad of ['__proto__.x', 'Person.constructor', 'Person.__proto__']) {
    assert.equal(V.formatModulPruefen(mit({ namensraeume: JSON.parse('{"' + pfad + '":"' + NS_B + '"}') })).grund, 'namensraeume', pfad);
  }
  assert.equal({}['@xmlns'], undefined);
});

test('[Namensräume] ein Modul ohne den Schlüssel schreibt wie zuvor', async () => {
  const V = await depot();
  assert.equal(V.formatModulZuExportKanal(MODUL).baue({}), KOPF + '<Dokument xmlns="' + NS_A + '"><Fassung>1</Fassung><Person>'
    + '<Nachname>Bö</Nachname><Vorname>Ann</Vorname></Person></Dokument>');
});
