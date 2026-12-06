'use strict';
/* Die Zerlegung von tools/css-tote-html-regeln.js (deklarationen) läuft in linearer Zeit und liefert dasselbe wie vorher.
   Anlass: tests/mit-modul/css-spezifitaet-und-mobile-schrift.test.js gibt der Zerlegung die ganze Anwendung (rund 9 MB),
   nicht nur ihr Stylesheet. Zwei Stellen wuchsen dabei quadratisch:
     · das Muster `([^{}]+)\{([^{}]*)\}` setzt in jedem klammerfreien Lauf, der nicht auf `{` endet, an jedem Zeichen neu an
       (eingebettete Schriften und Bibliotheken sind solche Läufe, Hunderttausende Zeichen lang);
     · die Zeilennummer je Deklaration wurde aus dem ganzen Text davor neu gezählt.
   Gemessen: ein Durchgang rund 190 s, die Testdatei mit drei Durchgängen über eine halbe Stunde Rechenzeit auf einem Kern,
   mehr als jede andere Datei der Suite.
   Diese Probe hält zweierlei: die neue Zerlegung liefert Eintrag für Eintrag dasselbe wie die bisherige (REFERENZ, hier
   unverändert aufbewahrt), und ein Text, an dem die bisherige Minuten brauchte, ist in Sekundenbruchteilen zerlegt.
   Rot-Beweis: zwei gezielt verdorbene Fassungen der Zerlegung (die innere Regel einer Medienabfrage übersprungen, die
   Zeile nicht gezählt) fallen am Vergleich mit der Messlatte durch. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const WERKZEUG_PFAD = path.join(__dirname, '..', 'tools', 'css-tote-html-regeln.js');
const { deklarationen, funde } = require(WERKZEUG_PFAD);

/* Die Fassung bis dahin, Wort für Wort: die Messlatte der Gleichheit. */
function referenz(text) {
  const raus = [];
  const zeileVon = (pos) => text.slice(0, pos).split('\n').length;
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selektor = m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/\s+/g, ' ');
    if (!selektor || selektor.startsWith('@')) continue;
    for (const d of m[2].matchAll(/(^|;)\s*([a-zA-Z-][\w-]*)\s*:/g)) {
      raus.push({ selektor, eigenschaft: d[2], zeile: zeileVon(m.index + m[1].length + d.index) });
    }
  }
  return raus;
}

const FAELLE = {
  'einfache Regeln': ':root { --x: 1; --y: 2 }\nhtml { --x: 3; }\nbody{margin:0;padding:0}\n',
  'Kommentar vor dem Selektor': '/* Kopf */\n:root { --x: 1; }\n/* a */ html /* b */ { --x: 2; }\n',
  'Medienabfrage mit innerer Regel': '@media (max-width: 760px) {\n  html { --space-5: 1.1rem; }\n  .a, .b { color: red; }\n}\n',
  'zwei Ebenen geschachtelt': '@supports (x: y) { @media print { a { b: c } d { e: f; g: h } } }',
  'leerer Selektor und doppelte Klammern': '{ a: b }\n{{ c: d }}\nx {} y { z: 1 }',
  'schließende Klammer ohne öffnende': 'a: b; }\n} c { d: e }\n}}} f { g: h }',
  'öffnende Klammer ohne schließende': 'a { b: c }\nd { e: f',
  'nur Text, keine Klammer': 'kein Block weit und breit\nzweite Zeile: mit Doppelpunkt;',
  'leerer Text': '',
  'Selektor nur aus Leerraum oder Kommentar': '   { a: b }\n/* nur Kommentar */{ c: d }\nq { r: s }',
  'mehrzeilige Rümpfe, Zeilen zählen': 'a {\n  b: c;\n\n  d: e;\n}\n\n\nf\n{\n  g: h;\n  i: j\n}\n',
  'Leerraum im Selektor wird zusammengezogen': 'a\n   >\tb ,\n  c { d: e }',
  'Rumpf ohne Deklaration': 'a { nichts hier } b { 1x: 2; -y: 3; _z: 4 }',
  'Skript mit Objekten': 'function f() { const o = { a: 1, b: { c: 2 } }; if (x) { y: for (;;) { break y; } } return o; }',
  'Wagenrücklauf und Zeilenende': 'a {\r\n b: c;\r\n}\r\nd { e: f }',
};

test('[Zerlegung] dieselben Einträge wie die bisherige Fassung, an Grenzfällen der Klammerung', () => {
  for (const [name, text] of Object.entries(FAELLE)) {
    assert.deepEqual(deklarationen(text), referenz(text), name);
  }
});

test('[Zerlegung] dieselben Einträge wie die bisherige Fassung, an zufällig gebauten Texten', () => {
  // Fester Zufall (kleiner Kongruenzgenerator): jede Zeichenfolge aus dem Vorrat, der die Zerlegung überhaupt unterscheidet.
  let s = 20261202;
  const zufall = (n) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s % n; };
  const VORRAT = ['{', '}', '{', '}', ';', ':', '\n', ' ', 'a', 'html', ':root', '--x', '@media', '/*', '*/', ' b: c', ' d : e ;'];
  for (let i = 0; i < 400; i++) {
    let text = '';
    for (let j = zufall(60); j >= 0; j--) text += VORRAT[zufall(VORRAT.length)];
    assert.deepEqual(deklarationen(text), referenz(text), JSON.stringify(text));
  }
});

test('[Zerlegung] dieselben Einträge wie die bisherige Fassung, am echten Stylesheet des Kerns', () => {
  // Das Gerüst trägt seit v894 keine Erscheinungswerte; das Stylesheet, das die Werkzeuge lesen, ist „Gerüst + heute".
  const { kernMitHeute } = require('../tools/lib/kern-mit-erscheinungsbild.js');
  const html = kernMitHeute(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'));
  const blatt = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).sort((a, b) => b.length - a.length)[0];
  assert.ok(blatt && blatt.length > 100000, 'kein großes <style> im Kern mit Erscheinungsbild; die Probe misst dann nichts');
  const neu = deklarationen(blatt);
  assert.ok(neu.length > 1000, 'im Stylesheet des Kerns stehen kaum Deklarationen: ' + neu.length);
  assert.deepEqual(neu, referenz(blatt));
});

/* Ein Text der Art, an der die bisherige Fassung quadratisch lief: lange klammerfreie Läufe, die auf `}` enden, und viele
   Deklarationen weit hinten im Text. Die bisherige Fassung braucht dafür über eine Minute. */
function schwererText() {
  const lauf = 'A'.repeat(160000);
  let text = '';
  for (let i = 0; i < 6; i++) text += lauf + '}\n';
  for (let i = 0; i < 4000; i++) text += '.r' + i + ' {\n  farbe: ' + i + ';\n}\n';
  return text;
}
const FRIST_MS = 3000;

test('[Zerlegung] lange klammerfreie Läufe und viele Deklarationen: in linearer Zeit zerlegt', () => {
  const text = schwererText();
  const start = process.hrtime.bigint();
  const d = deklarationen(text);
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  assert.equal(d.length, 4000);
  assert.deepEqual(d[3999], { selektor: '.r3999', eigenschaft: 'farbe', zeile: 6 + 3 * 3999 + 1 });   // die Zeile der öffnenden Klammer, wie bisher
  assert.ok(ms < FRIST_MS, 'die Zerlegung brauchte ' + ms.toFixed(0) + ' ms (Frist ' + FRIST_MS + ' ms); sie wächst wieder quadratisch');
});

/* Das Werkzeug mit einer ersetzten Zeile, im Speicher übersetzt; die Datei auf der Platte bleibt, wie sie ist. */
function verdorbenesWerkzeug(alt, neu) {
  const text = fs.readFileSync(WERKZEUG_PFAD, 'utf8');
  const verdorben = text.replace(alt, neu);
  assert.notEqual(verdorben, text, 'die Zeile „' + alt + '“ steht nicht mehr so im Werkzeug; der Rot-Beweis hätte nichts verändert');
  const m = new Module(WERKZEUG_PFAD, module);
  m.filename = WERKZEUG_PFAD;
  m.paths = Module._nodeModulePaths(path.dirname(WERKZEUG_PFAD));
  m._compile(verdorben, WERKZEUG_PFAD);
  return m.exports;
}
const abweichendeFaelle = (zerlegung) => Object.entries(FAELLE)
  .filter(([, text]) => JSON.stringify(zerlegung(text)) !== JSON.stringify(referenz(text))).map(([name]) => name);

test('[Rot-Beweis] eine Zerlegung, die hinter einer Medienabfrage die innere Regel überspringt, fällt am Vergleich durch', () => {
  const kaputt = verdorbenesWerkzeug("if (text[zu] === '{') { anfang = auf + 1; continue; }", "if (text[zu] === '{') { anfang = zu + 1; continue; }");
  const rot = abweichendeFaelle(kaputt.deklarationen);
  assert.ok(rot.includes('Medienabfrage mit innerer Regel'), 'die verdorbene Fassung fiel nicht auf; abweichend nur: ' + rot.join(', '));
});

test('[Rot-Beweis] eine Zerlegung, die die Zeile nicht zählt, fällt am Vergleich durch', () => {
  const kaputt = verdorbenesWerkzeug('    return zeile;\n', '    return 1;\n');
  const rot = abweichendeFaelle(kaputt.deklarationen);
  assert.ok(rot.includes('mehrzeilige Rümpfe, Zeilen zählen'), 'die verdorbene Fassung fiel nicht auf; abweichend nur: ' + rot.join(', '));
});

test('[Zerlegung] funde() meldet die tote html-Regel wie bisher, mit ihrer Zeile', () => {
  const css = '/* Kopf */\n:root { --x: 1; }\n\nhtml {\n  --y: 0;\n  --x: 2;\n}\n';
  const g = funde(css);
  assert.equal(g.length, 1);
  assert.match(g[0], /:5 {2}html \{ --x \}/);
});
