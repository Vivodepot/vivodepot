'use strict';
/* Druck bei Nacht (22.12.2026, Befund APP-DRUCK-NACHT-DUNKEL): Bei eingeschalteter Nacht druckte die App helle Schrift auf dunklem Grund.
   Gedruckt wird immer dunkle Schrift auf Weiß. Der Kern weiß davon nichts: Der Bau des Erscheinungsbild-Moduls (tools/erscheinungsbild-modul.js)
   stellt jede Nachtregel unter „@media not print“ und legt den Stilteil „druck“ ans Ende. Im Browser gemessen: tests/e2e/druck-und-frage-durchgang-v1073.spec.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../tools/erscheinungsbild-modul.js');

const PROFILE = [['heute', E.ZIEL_HEUTE], ['salbei-glas', E.PROFIL_SALBEI_GLAS.ziel], ['dummy', E.PROFIL_DUMMY.ziel]];
const modul = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
/* Der Stil ohne die Blöcke „@media not print { … }“; Klammern in Anführungszeichen zählen nicht. */
function aufDemBlatt(css) {
  let aus = '', i = 0;
  for (;;) {
    const a = css.indexOf('@media not print {', i);
    if (a < 0) return aus + css.slice(i);
    aus += css.slice(i, a);
    let t = 0, z = null, j = css.indexOf('{', a);
    for (; j < css.length; j++) { const c = css[j]; if (z) { if (c === z) z = null; } else if (c === '"' || c === "'") z = c; else if (c === '{') t++; else if (c === '}' && --t === 0) break; }
    i = j + 1;
  }
}
/* Regeln, die bei Nacht auf dem Blatt gelten, ohne für den Druck geschrieben zu sein. */
const nachtAufDemBlatt = (stil) => Object.entries(stil).filter(([teil]) => ![E.TEIL_DOPPELMODUS, E.TEIL_DRUCK].includes(teil))
  .flatMap(([teil, css]) => aufDemBlatt(css).split('\n').filter((z) => z.includes('.dark-mode') && !z.includes(':not(.dark-mode)') && !z.startsWith('@media print { ')).map((z) => teil + ': ' + z.trim().slice(0, 90)));

for (const [name, ziel] of PROFILE) {
  test('[Druck·Nacht·' + name + '] keine Nachtregel des Stils gilt auf dem Blatt', () => {
    assert.deepEqual(nachtAufDemBlatt(modul(ziel).stil), []);
  });
  test('[Druck·Nacht·' + name + '] der letzte Stilteil setzt jedes Nacht-Token auf den Tageswert zurück, der Seitengrund ist weiß', () => {
    const m = modul(ziel), druck = m.stil[E.TEIL_DRUCK];
    assert.equal(Object.keys(m.stil).at(-1), E.TEIL_DRUCK, 'nach dem Teil für beide Modi, sonst gewänne der');
    assert.equal(druck, E.druckTeil(m, E.doppelmodusLesen(m)));
    const block = (sel) => druck.split('\n').find((z) => z.startsWith(sel + ' {'));
    for (const n of new Set([...Object.keys(m.dunkel), ...Object.keys(E.doppelmodusLesen(m))])) {
      assert.ok(block('html.dark-mode:root').includes(' ' + n + ': ' + m.basis[n] + ';'), n);
      if (m.hochkontrast[n] !== undefined) assert.ok(block('html.high-contrast.dark-mode:root').includes(' ' + n + ': ' + m.hochkontrast[n] + ';'), n);
    }
    assert.match(m.basis['--dok-papier'], /^#fff(fff)?$/i);
    assert.match(druck, /html:root:root body \{ background: var\(--dok-papier\); \}/);
  });
}

/* Der Grundstil geht an jedem Profil vorbei: seine Nachtregeln stehen schon in der Quelle unter „@media not print“. */
test('[Druck·Nacht·Grundstil] keine Nachtregel des Grundstils gilt auf dem Blatt', () => {
  const m = JSON.parse(require('../tools/grundstil-modul.js').grundstilBauen());
  const stil = { designSystem: m.designSystem, schutz: m.schutz };
  assert.deepEqual(nachtAufDemBlatt(stil), []);
  const ohne = m.schutz.split('@media not print {').join('@media all {');
  assert.ok(nachtAufDemBlatt({ schutz: ohne }).length > 0, 'Rot-Beweis: ohne die Einschränkung gälten sie auf dem Blatt');
});

test('[Druck·Nacht·Rot-Beweis] der Stil ohne die Umstellung druckte die Nacht', () => {
  const quelle = E.stilBauen({ reihenfolge: E.PROFIL_DUMMY.stilReihenfolge });
  assert.ok(nachtAufDemBlatt(quelle).length > 50);
});

test('[Druck·Nacht] die Fassung am Schirm ist die Quelle: ausgepackt trägt das Modul dieselben Regeln wie vor der Umstellung', () => {
  const kurz = (stil) => Object.fromEntries(Object.entries(stil).map(([t, c]) => [t, c.replace(/\s+/g, ' ').trim()]));
  const quelle = { a: '.x { color: red; }\nhtml.dark-mode .x { color: blue; }\n@media (max-width: 9px) { html.dark-mode .y { color: blue; } }\nhtml:not(.dark-mode) .z { color: red; }' };
  assert.deepEqual(kurz(E.amSchirm({ a: E.nachtNurAmSchirm(quelle.a), [E.TEIL_DRUCK]: '@media print { }' })), kurz(quelle));
});

test('[Druck·Nacht] eine gemischte Selektorliste wird geteilt, Verschachtelung und Reihenfolge bleiben', () => {
  const u = E.nachtNurAmSchirm;
  assert.equal(u('.a { color: red; }'), '.a { color: red; }');
  assert.equal(u('html.dark-mode .a, .b { color: red; }'), '.b { color: red; }\n@media not print { html.dark-mode .a { color: red; } }');
  assert.equal(u('@media (max-width: 9px) { html.dark-mode .a { color: red; } }'), '@media (max-width: 9px) { @media not print { html.dark-mode .a { color: red; } } }');
  assert.equal(u('html:not(.dark-mode) .a { color: red; }'), 'html:not(.dark-mode) .a { color: red; }\n@media print { html.dark-mode .a { color: red; } }');
  assert.equal(u('html:not(.dark-mode) .a, html.dark-mode .a { color: red; }'),
    'html:not(.dark-mode) .a { color: red; }\n@media not print { html.dark-mode .a { color: red; } }\n@media print { html.dark-mode .a { color: red; } }', 'auch in der gemischten Liste gilt die Tagregel auf dem Blatt');
  assert.equal(u('html.dark-mode :is(.a, .b) { background: url("x}y"); }'), '@media not print { html.dark-mode :is(.a, .b) { background: url("x}y"); } }');
  assert.throws(() => u('html.dark-mode .a { color: red;'), /Klammer nicht geschlossen/);
});
