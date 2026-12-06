'use strict';
/* Lese-App: Englisch vor dem Entschlüsseln als Modul mit Regeln (04.12.2026). Die englische Oberfläche der Lese-App stand bis hierher in
   einer Tabelle im Code, ohne Regeln; vor dem Entschlüsseln trug die Seite darum nur `lang="en"`. Jetzt kommt sie aus einem Lese-Modul
   (tools/lese-textsatz-en-modul.json), gebacken von tools/build-lese-textsatz.js in die Region LESE-TEXTSATZ, und ihre Regeln
   (sprachkennung en-GB, Datumsformat …) aus dem Kern-Modul derselben Sprache. Geprüft:
     (1) vor dem Entschlüsseln setzt Englisch die Kennung aus den Regeln des Moduls;
     (2) ein weiteres Lese-Modul (hier fr) erscheint im Angebot und setzt seine Kennung und seine Texte, ohne Eingriff in den Code;
     (3) im Code der Lese-App steht keine feste Kennung en-GB (nur in der gebackenen Region);
     (4) die Region ist frisch gebacken.
   Rot-Beweis: eine Fassung, die den eingebauten Satz nicht liest, setzt wieder nur `en`. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeLesen } = require('./load-lesen.js');
const B = require('../tools/build-lese-textsatz.js');

const REPO = path.join(__dirname, '..');
const kernRegelnEn = () => JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-en-modul.json'), 'utf8')).regeln;

function lese(opts) {
  const L = ladeLesen(opts);
  const x = (code) => vm.runInContext(code, L.sandbox);
  const attr = {};
  L.sandbox.document = { documentElement: { setAttribute: (k, v) => { attr[k] = v; } } };
  return { L, x, attr };
}
function vorSprache(s, k) {
  s.L.V.setVorSprache(k);
  s.x('spracheAttributSetzen')();
  return s.attr.lang;
}

test('[Lese-App·EN-Modul·Kennung] vor dem Entschlüsseln setzt Englisch die Kennung aus den Regeln des Moduls', () => {
  const s = lese();
  const soll = kernRegelnEn().sprachkennung;
  assert.ok(soll && soll !== 'en', 'das Kern-EN-Modul trägt eine Kennung mit Region');
  assert.deepEqual(Array.from(s.x('_vorSprachenAngebot')()).slice(0, 2), ['de', 'en']);
  assert.equal(vorSprache(s, 'en'), soll);
  assert.equal(s.x('textsatzRegeln')().datumsformat, kernRegelnEn().datumsformat, 'auch die übrigen Regeln kommen aus dem Modul');
  assert.equal(s.L.V.STRINGS.appName, s.L.V.LESE_TEXTE_EN.appName, 'die Texte bleiben dieselben');
  assert.equal(vorSprache(s, 'de'), s.x('TEXTSATZ_REGELN_EINGEBAUT').sprachkennung);
});

test('[Lese-App·EN-Modul·Neue Sprache] ein weiteres Lese-Modul erscheint im Angebot und setzt Kennung und Texte, ohne Eingriff in den Code', () => {
  const fr = { modulTyp: 'textsatz', sprache: 'fr', moduleVersion: 1, anbieterId: 'probe', texte: { appName: 'Vivodepot — vue de lecture' },
    regeln: { sprachkennung: 'fr-FR', datumsformat: 'TT/MM/JJJJ', dezimaltrenner: ',', tausendertrenner: ' ' } };
  const html = fs.readFileSync(path.join(REPO, 'vivodepot-lesen.html'), 'utf8');
  const s = lese({ html: B.regionErsetzen(html, B.region(B.leseModule().concat([fr]))) });
  assert.ok(Array.from(s.x('_vorSprachenAngebot')()).includes('fr'));
  assert.equal(vorSprache(s, 'fr'), 'fr-FR');
  assert.equal(s.L.V.STRINGS.appName, 'Vivodepot — vue de lecture');
});

test('[Lese-App·EN-Modul·Ohne Literal] im Code der Lese-App steht keine feste Kennung en-GB, nur in der gebackenen Region', () => {
  const html = require('../tools/lib/html-senken.js').ohneFremdbloecke(fs.readFileSync(path.join(REPO, 'vivodepot-lesen.html'), 'utf8'));
  const a = html.indexOf(B.BEGIN), e = html.indexOf(B.ENDE);
  assert.ok(a >= 0 && e > a);
  const code = html.slice(0, a) + html.slice(e + B.ENDE.length);
  assert.deepEqual(code.match(/['"`]en-GB['"`]/g) || [], []);
  assert.match(html.slice(a, e), /"sprachkennung":"en-GB"/, 'die Kennung steht in der Region, aus dem Modul');
});

test('[Lese-App·EN-Modul·Frisch] die Region LESE-TEXTSATZ ist aus den Lese-Modulen gebacken', () => {
  const html = fs.readFileSync(path.join(REPO, 'vivodepot-lesen.html'), 'utf8');
  assert.equal(B.regionErsetzen(html, B.region()), html, 'Abhilfe: node tools/build-lese-textsatz.js');
});

test('[Lese-App·EN-Modul·Rot-Beweis] eine Fassung, die den eingebauten Satz nicht liest, setzt wieder nur en', () => {
  const html = fs.readFileSync(path.join(REPO, 'vivodepot-lesen.html'), 'utf8');
  const alt = '  return _leseSatzEingebaut(sprache);\n';
  assert.ok(html.includes(alt));
  const s = lese({ html: html.replace(alt, '  return null;\n') });
  assert.equal(vorSprache(s, 'en'), 'en', 'ohne das Modul bliebe die Kennung aus: die erste Probe trägt');
});
