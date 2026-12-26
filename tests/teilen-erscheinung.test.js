'use strict';
/* Die Teilen-Seiten (share/anfrage.html, share/empfangen.html) tragen die Token der App (30.11.2026): Farben aus dem
   Ab-Werk-Erscheinungsbild samt dunkel und hohem Kontrast, Abstände, Radien und Gewichte aus der Gestaltungsdefinition,
   gebaut von tools/teilen-erscheinung-backen.js in den Bereich TEILEN-ERSCHEINUNG beider Stilblätter. Gelesen werden die Seiten, wie
   sie ausgeliefert werden (tools/lib/seiten-fertigen.js). Gehalten wird:
   1. der Bereich ist der, den der Erzeuger aus Modul und Definition baut; ein anderer Wert im Modul kommt im Stilblatt an;
   2. außerhalb des Bereichs steht in den Regeln keine Farbe als Wert, nur Verweise;
   3. die Seiten laden weiter genau ein eigenes Stilblatt;
   4. die Formatvorlagen VD-FORMATE stehen Zeichen für Zeichen aus tools/erscheinung/vd-formate.css im Bereich, ihr Block „dunkel“
      zusätzlich unter prefers-color-scheme; die Seiten tragen die Wurzel .vd-formate und die Klassen .vd-*, das Hand-CSS nur Anordnung. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const T = require('../tools/teilen-erscheinung-backen.js');
const F = require('../tools/lib/seiten-fertigen.js');

const WURZEL = path.join(__dirname, '..');
const lesen = (p) => fs.readFileSync(path.join(F.fertigerOrdner(), p), 'utf8');
const MODUL = JSON.parse(fs.readFileSync(path.resolve(T.MODUL), 'utf8'));

test('[Teilen·Erscheinung] beide Stilblätter tragen den Bereich, den der Erzeuger aus Modul und Definition baut', () => {
  const soll = T.regionErzeugen(MODUL);
  for (const f of ['anfrage.css', 'empfangen.css', 'style.css']) {
    assert.equal(T.regionLesen(lesen(f)), soll, f);
    assert.match(soll, /--ink: /);
    assert.match(soll, /@media \(prefers-color-scheme: dark\)/);
    assert.match(soll, /--abstand-4: /);
  }
});

test('[Teilen·Erscheinung·Rot-Beweis] ein anderer Wert im Modul steht im Stilblatt, ein fremder Wert im Bereich fällt auf', () => {
  const m = F.moduleLesen();
  m.erscheinung = Object.assign({}, m.erscheinung, { basis: Object.assign({}, m.erscheinung.basis, { '--ink': '#123456' }) });
  const css = F.seitenFertigen(m)['anfrage.css'];
  assert.equal(T.regionLesen(css), T.regionErzeugen(m.erscheinung));
  assert.notEqual(T.regionLesen(css), T.regionErzeugen(MODUL), 'der Vergleich oben wäre mit fremdem Wert rot');
});

test('[Teilen·Erscheinung·Verweise] außerhalb des Bereichs keine Farbe als Wert', () => {
  for (const f of ['anfrage.css', 'empfangen.css', 'style.css']) {
    const t = lesen(f);
    const rest = t.replace(T.regionLesen(t), '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("data:[^"]*"\)/g, '');
    assert.deepEqual(rest.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) || [], [], f);
  }
});

test('[Teilen·Erscheinung·Ein Stilblatt] jede Seite lädt genau ihr eigenes Stilblatt', () => {
  for (const [html, css] of [['anfrage.html', 'anfrage.css'], ['empfangen.html', 'empfangen.css'], ['index.html', 'style.css'], ['zuruecknehmen.html', 'style.css']]) {
    assert.deepEqual([...lesen(html).matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]), [css]);
  }
});

const SEITEN = ['anfrage.html', 'empfangen.html', 'index.html', 'zuruecknehmen.html'];
const STILE = ['anfrage.css', 'empfangen.css', 'style.css'];

test('[Teilen·Formate] der Bereich trägt VD-FORMATE wörtlich, dazu dunkel nach der Einstellung des Geräts', () => {
  const quelle = fs.readFileSync(T.VD_FORMATE, 'utf8').trimEnd();
  const dunkel = /^[^{\n]*\.vd-dunkel[^{\n]*\{([^}]*)\}/m.exec(quelle)[1].trim();
  for (const f of STILE) {
    const region = T.regionLesen(lesen(f));
    assert.ok(region.includes(quelle), f + ': VD-FORMATE nicht wörtlich im Bereich');
    assert.ok(region.includes('@media (prefers-color-scheme: dark) { .vd-formate { ' + dunkel + ' } }'), f + ': dunkel nicht unter prefers-color-scheme');
    assert.match(region, /@media \(prefers-contrast: more\) \{ \.vd-formate \{ --ink: /, f);
  }
});

test('[Teilen·Formate] die Seiten tragen die Wurzel .vd-formate und die Klassen der Formatvorlagen, keine eigenen mehr', () => {
  for (const f of SEITEN) {
    const h = lesen(f);
    assert.match(h, /<body class="vd-formate">/, f);
    assert.deepEqual([...h.matchAll(/<button\b[^>]*>/g)].filter((m) => !/class="vd-knopf--(haupt|neben)"/.test(m[0])).map((m) => m[0]), [], f + ': Knopf ohne Formatvorlage');
    assert.deepEqual(h.match(/class="(kasten|hinweis|fehler)"/g) || [], [], f + ': alte Klasse');
  }
});

test('[Teilen·Formate] das Hand-CSS gestaltet keine Elemente, die eine Formatvorlage haben', () => {
  for (const f of STILE) {
    const t = lesen(f);
    const rest = t.replace(T.regionLesen(t), '').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.deepEqual(rest.match(/^\s*(h1|\.kasten|\.hinweis|\.fehler|\.sprachwahl button)\b[^{]*\{/gm) || [], [], f);
    assert.doesNotMatch(rest, /^\s*button[^{]*\{[^}]*background/m, f + ': Knopf mit eigener Fläche');
  }
});

test('[Teilen·Formate·Rot-Beweis] ohne Block „dunkel“ in VD-FORMATE bricht der Erzeuger ab; ein fremder Bereich fällt auf', () => {
  assert.throws(() => T.regionErzeugen(MODUL, () => '.vd-formate { --ink: #000; }'), /dunkel/);
  const t = lesen('empfangen.css');
  const fremd = t.replace('.vd-formate .vd-hinweis {', '.vd-formate .vd-hinweis { color: red;');
  assert.notEqual(fremd, t, 'Vorbedingung: die Formatvorlage steht im Bereich');
  assert.notEqual(T.regionLesen(fremd), T.regionErzeugen(MODUL));
});

test('[Teilen·Marke] share/marke.json ist aus dem Marken-Modul gebacken; Rot-Beweis: ein anderes Modul ist Drift', () => {
  const marke = JSON.parse(fs.readFileSync(path.resolve(T.MARKE_MODUL), 'utf8'));
  assert.equal(fs.readFileSync(T.MARKE_ZIEL, 'utf8'), T.markeErzeugen(marke));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'teilen-marke-'));
  const fremd = path.join(tmp, 'marke.json');
  fs.writeFileSync(fremd, JSON.stringify(Object.assign({}, marke, { name: 'Stadtbank Depot' })));
  let rot = false;
  try { execFileSync(process.execPath, [path.join(WURZEL, 'tools', 'teilen-erscheinung-backen.js'), '--check', '--marke', fremd], { stdio: 'pipe' }); }
  catch (e) { rot = e.status === 1; }
  fs.rmSync(tmp, { recursive: true, force: true });
  assert.ok(rot, 'eine Marke, die nicht dem Modul entspricht, muss rot sein');
  assert.throws(() => T.markeErzeugen({ modulTyp: 'branding', name: 'X', adressen: {} }), /shlAblage/);
  assert.equal(JSON.parse(T.markeErzeugen(marke)).adressenNachRolle.takeBack, marke.adressen.shlZuruecknehmen, 'die Rolle führt zur Adresse der Marke');
  for (const falsch of ['', 'http://a.example/z.html', 'https://a.example/z.html#x', 'javascript:alert(1)']) {
    assert.throws(() => T.markeErzeugen(Object.assign({}, marke, { adressen: Object.assign({}, marke.adressen, { shlZuruecknehmen: falsch }) })), /Zurücknehmen/, falsch);
  }
});
