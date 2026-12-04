'use strict';
/* Posten G (30.11.2026): Das Logikmodul im Studio entsteht aus Bausteinen, nicht aus JSON-Feldern.
   Gehalten:
     · das Studio hat für Datenschema, Abschnitte und Dokument-Ausgabe kein Textfeld mehr;
     · je Zeile mit Baustein aus dem Katalog entstehen ein Datenschema-Eintrag (typ feld) und ein Block frageAntwortOderLuecke;
       die Überschrift wird dokAusgabe.h1, ohne Eingabe der Titel; der Kern lässt das Modul signiert ein;
     · ein Entwurf als Datei (ein fertiges Logikmodul) geht unverändert durch;
     · ohne gewählten Baustein blockiert die Prüfung; eine Kennung außerhalb des Katalogs wird nicht übernommen.
   Rot-Beweis: die Fälle mit unbekannter Kennung und ohne Baustein. Die Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeGenerator, GEN_PATH } = require('./load-generator.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');

const REPO = path.join(__dirname, '..');
const rein = (x) => JSON.parse(JSON.stringify(x));
const zustand = (liste, extra) => ({ logikmodul: Object.assign({ id: 'mein-auszug', titel: 'Mein Auszug', sektor: 'identity',
  moduleVersion: 1, herkunft: 'fr-anbieter', sprache: '', abschnitteListe: liste, ueberschrift: '', entwurf: null }, extra || {}) });
function teile(g, st) {
  Object.assign(st.logikmodul, g.sandbox.logikmodulTeileAusBausteinen(st.logikmodul));
  return st;
}

test('[Studio·Logikmodul·Bausteine] kein JSON-Textfeld mehr für Datenschema, Abschnitte und Dokument-Ausgabe', () => {
  const html = fs.readFileSync(GEN_PATH, 'utf8');
  for (const id of ['lm-datenschema', 'lm-abschnitte', 'lm-dokausgabe']) assert.equal(html.indexOf('id="' + id + '"'), -1, id);
  for (const id of ['lm-abschnitte-liste', 'lm-abschnitt-hinzu', 'lm-ueberschrift', 'lm-entwurf-datei']) assert.ok(html.indexOf('id="' + id + '"') > 0, id);
  const lm = html.slice(html.indexOf('id="lm-block"'), html.indexOf('id="lm-ergebnis"'));
  assert.equal(/<textarea/.test(lm), false, 'im Logikmodul steht kein Textfeld');
});

test('[Studio·Logikmodul·Bausteine] aus Bausteinen entstehen Datenschema, Blöcke und Überschrift; der Kern lässt das Modul ein', async () => {
  const g = ladeGenerator();
  const st = teile(g, zustand([{ titel: 'Teil A', zeilen: [
    { kennung: 'identity.givenName', frage: 'Ihr Vorname?', luecke: '' },
    { kennung: '', frage: 'leer', luecke: '' },
  ] }]));
  assert.deepEqual(rein(g.V.pruefeLogikmodul(st).blocker), []);
  const modul = rein(g.V.baueLogikmodulModul(st));
  assert.deepEqual(modul.datenSchema, { identity_givenName: { typ: 'feld', sektor: 'identity', feld: 'givenName' } });
  assert.deepEqual(modul.abschnitte, [{ titel: 'Teil A', bloecke: [
    { typ: 'frageAntwortOderLuecke', feldId: 'identity_givenName', frage: 'Ihr Vorname?', luecke: '— nicht erfasst —' }] }]);
  assert.deepEqual(modul.dokAusgabe, { h1: 'Mein Auszug' }, 'ohne Überschrift gilt der Titel');
  const mitUeberschrift = teile(g, zustand(st.logikmodul.abschnitteListe, { ueberschrift: 'Übersicht' }));
  assert.deepEqual(rein(g.V.baueLogikmodulModul(mitUeberschrift)).dokAusgabe, { h1: 'Übersicht' });
  const { V: KERN } = require('./load-kern.js').ladeKern();
  await KERN.depotAnlegen('LM-Bausteine-2026!');
  KERN.akteurSelbstErklaeren('B');
  const r = await einlassenSigniert(KERN, JSON.stringify(modul));
  assert.equal(r.angenommen, true, 'der Kern nimmt das Modul an: ' + r.grund);
});

test('[Studio·Logikmodul·Bausteine·Rot-Beweis] ohne Baustein blockiert die Prüfung; eine Kennung außerhalb des Katalogs zählt nicht', () => {
  const g = ladeGenerator();
  const p = g.V.pruefeLogikmodul(teile(g, zustand([{ titel: 'Teil A', zeilen: [{ kennung: 'identity.gibtEsNicht', frage: 'x', luecke: '' }] }])));
  assert.ok(p.blocker.includes('Es ist noch kein Baustein gewählt.'), JSON.stringify(p.blocker));
  assert.equal(g.sandbox.logikmodulKatalogFeld('identity.gibtEsNicht'), null);
  assert.equal(g.sandbox.logikmodulKatalogFeld('identity.givenName').feld, 'givenName');
});

test('[Studio·Logikmodul·Bausteine·Entwurf] ein fertiges Logikmodul als Datei geht unverändert durch', () => {
  const g = ladeGenerator();
  const echt = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'erbschein-vorbereitung-logikmodul.json'), 'utf8'));
  const entwurf = g.sandbox.logikmodulEntwurfAusText(JSON.stringify(echt));
  assert.ok(entwurf);
  const st = teile(g, { logikmodul: { id: echt.id, titel: echt.titel, sektor: echt.sektor, moduleVersion: echt.moduleVersion,
    herkunft: echt.herkunft, sprache: '', abschnitteListe: [], ueberschrift: '', entwurf } });
  assert.deepEqual(rein(g.V.pruefeLogikmodul(st).blocker), []);
  const modul = rein(g.V.baueLogikmodulModul(st));
  assert.deepEqual([modul.datenSchema, modul.abschnitte, modul.dokAusgabe], rein([echt.datenSchema, echt.abschnitte, echt.dokAusgabe]));
  assert.equal(g.sandbox.logikmodulEntwurfAusText('{kein'), null);
  assert.equal(g.sandbox.logikmodulEntwurfAusText('{"abschnitte": 1}'), null);
});
