'use strict';
/* Die Schlüssel der Zeichenketten werden je Sprachbasis einmal gebaut (11.12.2026).
   Befund: `Object.keys(STRINGS)` fragte die Proxy-Falle getOwnPropertyDescriptor für jeden Schlüssel, und jede Frage zählte die ganze
   Sprachbasis neu auf. Beim Suchen des Dialogtitels (_dialogSpurSchluessel) kostete das quadratisch viel, gemessen 1,4 s je Dialog
   auf einem langsamen Gerät. Die Probe baut ein kleines Produkt, dessen Sprachbasis jede Aufzählung ihrer Schlüssel zählt, und hält:
   ein Dialogtitel wird mit höchstens einer Aufzählung gesucht, und das Ergebnis bleibt gleich (Schlüssel gefunden, sonst „(frei)“).
   Rot-Beweis: am Kern vor dem Fix wächst die Zahl mit der Zahl der Schlüssel (hier über 40).
   Die gemerkte Liste veraltet nicht: eine Änderung der Basis an Ort und Stelle ist im nächsten Schritt sichtbar, und nach einem
   Sprachwechsel mit eingelassenem Sprachmodul folgen die Werte der neuen Sprache, die Schlüssel bleiben die der Basis. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { produktHtml, kernAus, depotImProduktAnlegen, depotImProduktLaden } = require('./produkt-html-erzeugen.js');

const ANZAHL = 40;
function kernMitZaehlenderBasis() {
  const html = fs.readFileSync(produktHtml('privat-de'), 'utf8');
  const echt = require('../tools/textsatz-de-modul.json').texte;
  const texte = Object.fromEntries(Object.entries(echt).filter(([k]) => k.startsWith('wizard:')));
  for (let i = 0; i < ANZAHL; i++) texte['strings:probeText' + i + '.text'] = 'Probetext ' + i;
  const modul = { modulTyp: 'textsatz', sprache: 'de', moduleVersion: 1, anbieterId: 'probe',
    regeln: { datumsformat: 'TT.MM.JJJJ', dezimaltrenner: ',', tausendertrenner: '.', sprachkennung: 'de-DE' } };
  const region = '/* AB_WERK_SPRACHE_PRODUKT:BEGIN */\n'
    + 'let _probeAufzaehlungen = 0;\n'
    + 'function _probeAufzaehlungenLesen() { return _probeAufzaehlungen; }\n'
    + 'const _probeTexte = ' + JSON.stringify(texte) + ';\n'
    + 'function _probeBasisAendern(kennung, text) { _probeTexte[kennung] = text; }\n'
    + 'const AB_WERK_SPRACHE_PRODUKT = Object.assign(' + JSON.stringify(modul) + ', { texte: new Proxy(_probeTexte, {\n'
    + '  ownKeys(ziel) { _probeAufzaehlungen += 1; return Reflect.ownKeys(ziel); } }) });\n'
    + '/* AB_WERK_SPRACHE_PRODUKT:END */';
  const neu = html.replace(/\/\* AB_WERK_SPRACHE_PRODUKT:BEGIN \*\/[\s\S]*?\/\* AB_WERK_SPRACHE_PRODUKT:END \*\//, () => region);
  assert.notEqual(neu, html, 'Vorbedingung: die Region wurde ersetzt');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'strings-schluessel-'));
  const datei = path.join(dir, 'vivodepot.html');
  let V;
  try {
    fs.writeFileSync(datei, neu);
    V = kernAus(datei, { zusatzBindungen: ['_probeAufzaehlungenLesen', '_probeBasisAendern', '_dialogSpurSchluessel', '_STRINGS_EINGEBAUT', '_sprachBasis'] }).V;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return Object.assign(Object.create(V), V.__zusatz);
}

test('[STRINGS·einmal je Basis] ein Dialogtitel wird mit höchstens einer Aufzählung der Sprachbasis gesucht, mit gleichem Ergebnis', () => {
  const V = kernMitZaehlenderBasis();
  // Vorbedingung: die Probe-Schlüssel stehen im Satz und in STRINGS.
  assert.equal(V.STRINGS.probeText7, 'Probetext 7');
  assert.ok(Object.keys(V.STRINGS).includes('probeText39'));
  const vorher = V._probeAufzaehlungenLesen();
  assert.equal(V._dialogSpurSchluessel(null, 'Probetext 39'), 'probeText39', 'der Schlüssel zum Titel wird gefunden');
  assert.equal(V._dialogSpurSchluessel(null, 'kein solcher Titel'), '(frei)', 'ein freier Titel bleibt „(frei)“');
  const zuwachs = V._probeAufzaehlungenLesen() - vorher;
  assert.ok(zuwachs <= 1, 'zwei Titelsuchen über ' + ANZAHL + ' Schlüssel zählen die Sprachbasis ' + zuwachs + '-mal auf (erwartet höchstens 1)');
});

test('[STRINGS·einmal je Basis] in, Object.keys und der Wert bleiben wie vor dem Merken', () => {
  const V = kernMitZaehlenderBasis();
  assert.equal('probeText0' in V.STRINGS, true);
  assert.equal('gibtEsNicht' in V.STRINGS, false);
  const schluessel = Object.keys(V.STRINGS);
  assert.equal(new Set(schluessel).size, schluessel.length, 'kein Schlüssel doppelt');
  assert.equal(Object.getOwnPropertyDescriptor(V.STRINGS, 'probeText3').value, 'Probetext 3');
  assert.deepEqual(V._stringsAusSatz().filter((k) => k.startsWith('probeText')).length, ANZAHL);
});

/* Menge und Reihenfolge wie vor dem Merken: zuerst die eingebauten Schlüssel in ihrer Reihenfolge, dann die des Satzes in der Reihenfolge
   der Sprachbasis, jeder einmal. Die Erwartung wird hier aus Ziel und Basis gerechnet, nicht über die Fallen. Rot-Beweis: eine andere
   Reihenfolge (etwa sortiert) oder ein fehlender Satz-Schlüssel weicht von ihr ab. */
test('[STRINGS·einmal je Basis] Object.keys liefert dieselbe Menge in derselben Reihenfolge wie die Rechnung aus Ziel und Basis; mit Rot-Beweis', () => {
  const V = kernMitZaehlenderBasis();
  const eigen = Reflect.ownKeys(V._STRINGS_EINGEBAUT).filter((k) => typeof k === 'string');
  const schon = new Set(eigen);
  const erwartet = eigen.slice();
  for (const kennung of Object.keys(V._sprachBasis())) {
    if (!kennung.startsWith('strings:') || !kennung.endsWith('.text')) continue;
    const k = kennung.slice('strings:'.length, -'.text'.length);
    if (!schon.has(k)) { schon.add(k); erwartet.push(k); }
  }
  assert.ok(erwartet.includes('probeText0') && erwartet.includes('probeText' + (ANZAHL - 1)), 'Vorbedingung: die Satz-Schlüssel stehen in der Erwartung');
  assert.deepEqual(Object.keys(V.STRINGS), erwartet);
  assert.deepEqual(Object.keys(V.STRINGS), erwartet, 'zweimal im selben Schritt gleich');
  // Rot-Beweis: die Probe sieht eine andere Reihenfolge und einen fehlenden Schlüssel.
  assert.notDeepEqual(erwartet.slice().sort(), erwartet, 'eine sortierte Liste wiche ab');
  assert.notDeepEqual(erwartet.filter((k) => k !== 'probeText0'), erwartet, 'ein fehlender Satz-Schlüssel wiche ab');
});

test('[STRINGS·nicht veraltet] eine Änderung der Sprachbasis an Ort und Stelle ist im nächsten Schritt sichtbar, neue und alte Schlüssel', async () => {
  const V = kernMitZaehlenderBasis();
  assert.equal('neuNachAenderung' in V.STRINGS, false, 'Vorbedingung: der Schlüssel fehlt');
  assert.ok(!Object.keys(V.STRINGS).includes('neuNachAenderung'));
  V._probeBasisAendern('strings:neuNachAenderung.text', 'Neu nach der Änderung');
  await Promise.resolve();
  assert.equal('neuNachAenderung' in V.STRINGS, true, 'nach dem Schritt kennt STRINGS den neuen Schlüssel');
  assert.ok(Object.keys(V.STRINGS).includes('neuNachAenderung'));
  assert.equal(Object.getOwnPropertyDescriptor(V.STRINGS, 'neuNachAenderung').enumerable, true);
  assert.equal(V._dialogSpurSchluessel(null, 'Probetext 5'), 'probeText5', 'die alten Schlüssel bleiben');
});

test('[STRINGS·nicht veraltet] nach dem Einlass eines englischen Sprachmoduls und dem Sprachwechsel folgen die Werte, die Schlüssel bleiben die der Basis', async () => {
  const PW = 'Probe-Passwort-strings-1';
  const { umschlag } = await depotImProduktAnlegen('privat-en', PW, (V) => { V.akteurSelbstErklaeren('Amina'); });
  const { V } = await depotImProduktLaden('privat-de', umschlag, PW);
  V.akteurSelbstErklaeren('Amina');
  V.betreteApp();
  const schluesselVorher = Object.keys(V.STRINGS).slice().sort();
  assert.equal(V.STRINGS.navHauptLabel, 'Main navigation');
  assert.equal(Object.getOwnPropertyDescriptor(V.STRINGS, 'navHauptLabel').value, 'Main navigation');
  assert.equal(V.textsatzSpracheWaehlen('de'), true);
  await Promise.resolve();
  assert.equal(V.STRINGS.navHauptLabel, 'Hauptnavigation', 'der Wert folgt der gewählten Sprache');
  assert.equal(Object.getOwnPropertyDescriptor(V.STRINGS, 'navHauptLabel').value, 'Hauptnavigation');
  assert.deepEqual(Object.keys(V.STRINGS).slice().sort(), schluesselVorher, 'die Schlüssel sind die der Basis, vor und nach dem Wechsel');
  for (const k of V._stringsAusSatz()) assert.ok(schluesselVorher.includes(k), 'jeder Schlüssel der Basis steht in STRINGS: ' + k);
});
