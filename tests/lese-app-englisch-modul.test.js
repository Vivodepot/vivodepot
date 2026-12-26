'use strict';
/* Lese-App: Englisch vor dem Entschlüsseln als Modul mit Regeln (04.12.2026). Die englische Oberfläche der Lese-App stand bis hierher in
   einer Tabelle im Code, ohne Regeln; vor dem Entschlüsseln trug die Seite darum nur `lang="en"`. Jetzt kommt sie aus einem Lese-Modul
   (tools/lese-textsatz-en-modul.json), das der Bau in den Platz AB_WERK_TEXTSATZ_LESE_APP setzt (seit 23.12.2026), und ihre Regeln
   (sprachkennung en-GB, Datumsformat …) aus dem Kern-Modul derselben Sprache. Geprüft:
     (1) vor dem Entschlüsseln setzt Englisch die Kennung aus den Regeln des Moduls;
     (2) ein weiteres Lese-Modul (hier fr) erscheint im Angebot und setzt seine Kennung und seine Texte, ohne Eingriff in den Code;
     (3) im Code der Lese-App steht keine feste Kennung en-GB (nur im Modul);
     (4) die Regeln des Lese-Moduls sind die des Kern-Moduls derselben Sprache.
   Rot-Beweis: eine Fassung, die den eingebauten Satz nicht liest, setzt wieder nur `en`. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeLesen } = require('./load-lesen.js');
const LF = require('../tools/lib/lese-fertigen.js');
const abWerk = () => LF.eigeneModule().map((m) => m.roh).filter((m) => m.modulTyp === 'textsatz-lese-app');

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
  const fr = { modulTyp: 'textsatz-lese-app', sprache: 'fr', moduleVersion: 1, anbieterId: 'probe', texte: { appName: 'Vivodepot — vue de lecture' },
    regeln: { sprachkennung: 'fr-FR', datumsformat: 'TT/MM/JJJJ', dezimaltrenner: ',', tausendertrenner: ' ' } };
  const s = lese({ abWerkTextsatz: abWerk().concat([fr]) });
  assert.ok(Array.from(s.x('_vorSprachenAngebot')()).includes('fr'));
  assert.equal(vorSprache(s, 'fr'), 'fr-FR');
  assert.equal(s.L.V.STRINGS.appName, 'Vivodepot — vue de lecture');
});

test('[Lese-App·Schreibrichtung] der Sprachwechsel setzt die Richtung der gewählten Sprache und beim Zurückwechseln wieder die andere', () => {
  const rtl = { modulTyp: 'textsatz-lese-app', sprache: 'ar', moduleVersion: 1, anbieterId: 'probe', texte: { appName: 'Vivodepot' },
    regeln: { sprachkennung: 'ar', schreibrichtung: 'rtl' } };
  const s = lese({ abWerkTextsatz: abWerk().concat([rtl]) });
  assert.equal(vorSprache(s, 'ar'), 'ar');
  assert.equal(s.attr.dir, 'rtl');
  vorSprache(s, 'en');
  assert.equal(s.attr.dir, 'ltr');
});

test('[Lese-App·EN-Modul·Ohne Literal] im Code der Lese-App steht keine feste Kennung en-GB, nur in der gebackenen Region', () => {
  const html = require('../tools/lib/html-senken.js').ohneFremdbloecke(fs.readFileSync(path.join(REPO, 'vivodepot-lesen.html'), 'utf8'));
  assert.deepEqual(html.match(/['"`]en-GB['"`]/g) || [], []);
  assert.match(LF.leseGefertigtLesen(), /"sprachkennung":\s*"en-GB"/, 'die Kennung steht in der gebauten Lese-App, aus dem Modul');
});

test('[Lese-App·EN-Modul·Frisch] die Regeln der Lese-Module sind die der Kern-Module derselben Sprache', () => {
  for (const m of abWerk()) {
    const kern = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-' + m.sprache + '-modul.json'), 'utf8')).regeln || {};
    for (const [k, w] of Object.entries(m.regeln || {})) assert.deepEqual(w, kern[k], m.sprache + ': ' + k);
  }
  assert.ok(abWerk().find((m) => m.sprache === 'en').regeln.sprachkennung);
});

test('[Lese-App·EN-Modul·Rot-Beweis] eine Fassung, die den eingebauten Satz nicht liest, setzt wieder nur en', () => {
  const html = mitBibliothekenLesen(path.join(REPO, 'vivodepot-lesen.html'));
  const alt = '  return _leseSatzEingebaut(sprache);\n';
  assert.ok(html.includes(alt));
  const s = lese({ html: html.replace(alt, '  return null;\n') });
  assert.equal(vorSprache(s, 'en'), 'en', 'ohne das Modul bliebe die Kennung aus: die erste Probe trägt');
});
