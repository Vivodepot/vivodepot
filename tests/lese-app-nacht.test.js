'use strict';
/* Die Lese-App nachts (30.11.2026, Wagen hinter lese-v3). Vorher hatte sie keinen Nachtmodus: ein Bild mit
   prefers-color-scheme: dark glich dem hellen. Jetzt folgt sie der Systemeinstellung mit derselben Klasse wie der Kern
   (html.dark-mode); die Nachtwerte ihrer eigenen Tokens backt tools/lesen-formate-backen.js aus dem Ab-Werk-Erscheinungsbild
   (LESEN-NACHT), die Formatvorlagen (.vd-*) folgen über VD-FORMATE.
   Rot vor dem Bau: LESEN-NACHT fehlte, _nachtNachSystem gab es nicht. */
const { test } = require('node:test');
const { mitLeseStil } = require('../tools/lib/lese-fertigen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const K = require('../tools/lib/kontrast.js');
const NACHT = require('../tools/lesen-formate-backen.js');
const { ERSCHEINUNGSBILD_AB_WERK_PFAD } = require('../tools/lib/vier-produkte.js');
const { ladeLesen } = require('./load-lesen.js');

const LESEN = mitLeseStil(require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(__dirname, '..', 'vivodepot-lesen.html')));
const AB_WERK = JSON.parse(fs.readFileSync(ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8'));

const rgb = (hex) => { const h = hex.replace('#', ''); const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return 'rgb(' + [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)).join(', ') + ')'; };
const nachtWerte = (region) => { const m = /html\.dark-mode \{ color-scheme: dark; ([^}]*)\}/.exec(region); assert.ok(m, 'LESEN-NACHT fehlt');
  return Object.fromEntries(m[1].split(';').map((x) => x.trim()).filter(Boolean).map((x) => x.split(/:\s*/))); };

test('[Lese·Nacht] die gebackene Region trägt LESEN-NACHT und entspricht dem Erzeuger', () => {
  const region = NACHT.regionLesen(LESEN);
  assert.equal(region, NACHT.regionErzeugen(), 'node tools/lesen-formate-backen.js');
  assert.match(region, /LESEN-NACHT — Nachtwerte der Lese-App aus dem Ab-Werk-Erscheinungsbild, Feld dunkel/);
});

test('[Lese·Nacht] jeder Nachtwert stammt aus dem Ab-Werk-Erscheinungsbild der Produkte', () => {
  const w = nachtWerte(NACHT.regionLesen(LESEN));
  assert.equal(Object.keys(w).length, NACHT.NACHT_ZUORDNUNG.length);
  for (const [lesen, kern] of NACHT.NACHT_ZUORDNUNG) assert.equal(w[lesen], NACHT.nachtWert(AB_WERK, kern), lesen + ' ← ' + kern);
  assert.equal(w['--flaeche-warm'], NACHT.nachtWert(AB_WERK, '--cream'), 'var(--cream) ist aufgelöst');
});

test('[Lese·Nacht] Schrift auf Fläche hält nachts AA (4,5:1)', () => {
  const w = nachtWerte(NACHT.regionLesen(LESEN));
  const paare = [['--tinte', '--flaeche'], ['--tinte', '--flaeche-warm'], ['--tinte-weich', '--flaeche-warm'], ['--tinte-weich', '--flaeche'],
    ['--leer', '--flaeche'], ['--fehler', '--fehler-flaeche'], ['--warn-tinte', '--warn-bg'], ['--akzent-text', '--flaeche-warm'],
    ['--akzent-text', '--flaeche'], ['--notfall-tinte', '--flaeche']];
  for (const [vorne, hinten] of paare) {
    const k = K.kontrast(rgb(w[vorne]), [rgb(w[hinten])]);
    assert.ok(k && k.wert >= 4.5, vorne + ' auf ' + hinten + ': ' + (k && k.wert.toFixed(2)));
  }
});

test('[Lese·Nacht] Schrift in Akzent- und Notfallfarbe läuft über die Nacht-Tokens, nicht über die Fläche', () => {
  const stil = LESEN.slice(LESEN.indexOf('<style'), LESEN.indexOf('/* GESTALTUNG-DEFINITION:BEGIN'));
  assert.doesNotMatch(stil, /[^-]color: var\(--akzent\)/, 'Schrift in --akzent bleibt nachts dunkel auf dunkel');
  assert.doesNotMatch(stil, /\.weg-karte:hover \{[^}]*background: #fff/);
  assert.match(stil, /\.quick-frame \.bereich-kopf h2 \{ color: var\(--notfall-tinte\); \}/);
});

function bootMitSystem(dunkel) {
  const { sandbox, document } = ladeLesen();
  const klassen = new Set(); const hoerer = [];
  const cl = document.documentElement.classList;
  cl.toggle = (k, an) => { if (an) klassen.add(k); else klassen.delete(k); };
  const mq = { matches: dunkel, addEventListener: (t, f) => hoerer.push(f) };
  sandbox.window.matchMedia = (q) => { assert.equal(q, '(prefers-color-scheme: dark)'); return mq; };
  sandbox._nachtNachSystem();
  return { klassen, mq, hoerer };
}

test('[Lese·Nacht] die Systemeinstellung setzt html.dark-mode und folgt einem Wechsel', () => {
  const d = bootMitSystem(true);
  assert.ok(d.klassen.has('dark-mode'));
  d.mq.matches = false; d.hoerer.forEach((f) => f());
  assert.ok(!d.klassen.has('dark-mode'));
  assert.ok(!bootMitSystem(false).klassen.has('dark-mode'));
  assert.match(LESEN, /function boot\(\) \{\n  _nachtNachSystem\(\);/, 'boot ruft _nachtNachSystem zuerst');
});

test('[Lese·Nacht·Rot-Beweis] ohne LESEN-NACHT wiche die Region vom Erzeuger ab, und ein fremder Wert fiele auf', () => {
  const region = NACHT.regionLesen(LESEN);
  const ohne = region.replace(/\/\* LESEN-NACHT[\s\S]*?\}\n/, '');
  assert.notEqual(ohne, NACHT.regionErzeugen());
  assert.throws(() => nachtWerte(ohne));
  const fremd = { ...AB_WERK, dunkel: { ...AB_WERK.dunkel, '--ink': '#000000' } };
  assert.notEqual(NACHT.nachtErzeugen(fremd), NACHT.nachtErzeugen(AB_WERK));
  assert.throws(() => NACHT.nachtWert({ basis: {}, dunkel: {} }, '--ink'), /fehlt im Ab-Werk-Erscheinungsbild/);
});

/* Die Lese-App tags (30.11.2026): auch die Grundwerte kommen aus dem Ab-Werk-Erscheinungsbild
   (LESEN-TAG, Feld basis). Rot vor dem Bau: sie standen von Hand im :root, abgeschrieben vom Profil heute (--tinte #1c2a1e). */
const tagWerte = (region) => { const m = /LESEN-TAG[^\n]*\n:root \{ ([^}]*)\}/.exec(region); assert.ok(m, 'LESEN-TAG fehlt');
  return Object.fromEntries(m[1].split(';').map((x) => x.trim()).filter(Boolean).map((x) => x.split(/:\s*/))); };

test('[Lese·Tag] jeder Grundwert stammt aus dem Feld basis des Ab-Werk-Erscheinungsbilds', () => {
  const w = tagWerte(NACHT.regionLesen(LESEN));
  assert.equal(Object.keys(w).length, NACHT.TAG_ZUORDNUNG.length);
  for (const [lesen, kern] of NACHT.TAG_ZUORDNUNG) assert.equal(w[lesen], NACHT.tagWert(AB_WERK, kern), lesen + ' ← ' + kern);
});

test('[Lese·Tag] der Stil der Lese-App setzt diese Tokens nicht mehr von Hand', () => {
  const stil = LESEN.slice(LESEN.indexOf('<style'), LESEN.indexOf('/* GESTALTUNG-DEFINITION:BEGIN'));
  for (const [lesen] of NACHT.TAG_ZUORDNUNG) assert.doesNotMatch(stil, new RegExp('\\n\\s*' + lesen + ':\\s*#'), lesen + ' steht von Hand im :root');
});

test('[Lese·Tag] Schrift auf Fläche hält tags AA (4,5:1)', () => {
  const w = tagWerte(NACHT.regionLesen(LESEN));
  const paare = [['--tinte', '--flaeche'], ['--tinte', '--flaeche-warm'], ['--tinte-weich', '--flaeche-warm'], ['--tinte-weich', '--flaeche'],
    ['--leer', '--flaeche'], ['--fehler', '--fehler-flaeche'], ['--warn-tinte', '--warn-bg'], ['--akzent', '--flaeche-warm'], ['--notfall-tinte', '--flaeche']];
  for (const [vorne, hinten] of paare) {
    const k = K.kontrast(rgb(w[vorne]), [rgb(w[hinten])]);
    assert.ok(k && k.wert >= 4.5, vorne + ' auf ' + hinten + ': ' + (k && k.wert.toFixed(2)));
  }
});

test('[Lese·Tag·Rot-Beweis] der frühere Handwert fiele auf', () => {
  const frueher = LESEN.replace('      --akzent-text: var(--akzent);\n', '      --tinte: #1c2a1e;\n      --akzent-text: var(--akzent);\n');
  const stil = frueher.slice(frueher.indexOf('<style'), frueher.indexOf('/* GESTALTUNG-DEFINITION:BEGIN'));
  assert.match(stil, /\n\s*--tinte:\s*#/);
});

test('[Lese·Tag] die JS-Konstante _LESEN_ERSCHEINUNG_AB_WERK ist gebacken und gleich LESEN-TAG; der Wächter liest die gebackene Region', () => {
  const modul = JSON.parse(fs.readFileSync(NACHT.LESEN_MODUL, 'utf8'));
  assert.deepEqual(modul.werte, NACHT.werteErzeugen(), 'node tools/lesen-formate-backen.js');
  const { V } = ladeLesen();
  const w = tagWerte(NACHT.regionLesen(LESEN));
  for (const t of ['--akzent', '--tinte', '--tinte-weich', '--leer', '--linie', '--flaeche', '--flaeche-warm']) assert.equal(V._LESEN_ERSCHEINUNG_AB_WERK[t], w[t], t);
  const { PROBEN } = require('./lese-app-branding-v2-erscheinung.test.js');
  const waechter = PROBEN.find((p) => /Zuordnung und Ab-Werk-Werte/.test(p.fuer)).diskriminante;
  const K = { ERSCHEINUNGSBILD_REGELN: { token: Object.keys(V._lesenGestaltungWert('zuordnung', {})) } };
  assert.deepEqual(waechter(V, K), []);
  const verbogen = LESEN.replace(/(LESEN-TAG[^\n]*\n:root \{[^}]*--tinte: )#[0-9a-fA-F]{6}/, '$1#123456');
  assert.notEqual(verbogen, LESEN);
  assert.deepEqual(waechter(V, K, verbogen), ['--tinte: Ab-Werk-Wert weicht von :root ab'], 'Rot-Beweis');
});
