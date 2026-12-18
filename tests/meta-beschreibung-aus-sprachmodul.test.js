'use strict';
/* Seitenbeschreibung je Produkt (14.12.2026, Lighthouse „meta-description“): der Backschritt schreibt
   `<meta name="description">` aus dem Leitsatz des Sprachmoduls (strings:appTagline.text) in die leere Stelle des Kerns. Ein Kern
   ohne die Stelle (ausgelieferte Fassungen bis v1.0.1086) bleibt Byte für Byte gleich; ein Rezept ohne Sprachmodul lässt sie leer;
   Sprachen und Fassungen kommen nur über Module dazu. tools/lib/produkt-text-erzeugen.js, tools/altkern-nachbau-pruefen.js */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..');
const KOPF = '<!DOCTYPE html>\n<html lang="de">\n<head><meta charset="UTF-8">\n<meta name="viewport" content="width=device-width">\n<meta name="description" content="">\n<title>x</title>\n</head>\n';
const ALTKOPF = KOPF.replace('<meta name="description" content="">\n', '');
const textsatz = (satz) => ({ modulTyp: 'textsatz', sprache: 'de', texte: { [P.META_BESCHREIBUNG_KENNUNG]: satz } });
const beschreibungen = (html) => [...html.matchAll(/<meta name="description" content="([^"]*)">/g)].map((m) => m[1]);

test('[Seitenbeschreibung] das Produkt trägt genau eine Beschreibung aus dem Leitsatz seines Sprachmoduls', () => {
  const html = P._metaBeschreibungAufText(KOPF, [textsatz('Alles Wichtige an einem Ort: "offen" & <sicher>.')], 'vivodepot.html');
  assert.deepEqual(beschreibungen(html), ['Alles Wichtige an einem Ort: &quot;offen&quot; &amp; &lt;sicher&gt;.']);
  assert.ok(html.indexOf('name="description"') > html.indexOf('name="viewport"'), 'steht im Kopf nach viewport');
  assert.equal(P._metaBeschreibungAufText(html, [textsatz('Neu.')], 'vivodepot.html').split('name="description"').length, 2, 'ein zweiter Lauf ersetzt, verdoppelt nicht');
});

test('[Seitenbeschreibung·Altkern] ein Kern ohne die Stelle bleibt Byte für Byte gleich, auch mit Leitsatz', () => {
  assert.equal(P._metaBeschreibungAufText(ALTKOPF, [textsatz('Alles Wichtige an einem Ort.')], 'vivodepot.html'), ALTKOPF);
  assert.equal(P._metaBeschreibungAufText(ALTKOPF, [textsatz('A.'), textsatz('B.')], 'vivodepot.html'), ALTKOPF, 'auch der Abbruch greift nur bei einem neuen Kern');
});

test('[Seitenbeschreibung·Gegenprobe] ohne Sprachmodul, ohne Leitsatz oder mit Platzhalter keine Beschreibung; zwei verschiedene brechen ab', () => {
  assert.equal(P._metaBeschreibungAufText(KOPF, [], 'vivodepot.html'), KOPF);
  assert.equal(P._metaBeschreibungAufText(KOPF, [{ modulTyp: 'textsatz', sprache: 'de', texte: {} }, { modulTyp: 'bereich' }], 'vivodepot.html'), KOPF);
  assert.equal(P._metaBeschreibungAufText(KOPF, [textsatz('{marke} für Betrieb und Praxis')], 'vivodepot.html'), KOPF, 'ein Platzhalter bliebe roh im Kopf stehen');
  assert.throws(() => P._metaBeschreibungAufText(KOPF, [textsatz('A.'), textsatz('B.')], 'vivodepot.html'), /Mehr als ein Leitsatz/);
});

test('[Seitenbeschreibung] der Kern trägt genau die leere Stelle, die gemeinsamen Sprachmodule einen Leitsatz bis 160 Zeichen', () => {
  const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.deepEqual(beschreibungen(kern), [''], 'Kern ohne Inhalte, mit genau einer leeren Stelle');
  assert.ok(kern.indexOf('name="description"') > kern.indexOf('name="viewport"') && kern.indexOf('name="description"') < kern.indexOf('</head>'), 'die Stelle steht im Kopf nach viewport');
  // Abgeleitete Module ersetzen den Leitsatz nur durch einen nicht leeren (ihr Erzeuger bricht sonst ab); geprüft werden die gemeinsamen.
  for (const name of ['textsatz-de-modul.json', 'textsatz-en-modul.json']) {
    const modul = JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, path.join(REPO, 'tools', name)), 'utf8'));
    const satz = modul.texte[P.META_BESCHREIBUNG_KENNUNG];
    assert.ok(typeof satz === 'string' && satz.trim().length > 0 && satz.length <= 160, name + ': Leitsatz fehlt oder ist länger als 160 Zeichen');
  }
});
