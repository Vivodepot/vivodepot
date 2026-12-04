'use strict';
/* dialoge-als-blatt.test.js — Entscheid 17.11.2026 (Desktop-Dummy Z. 252–255): JEDES Fenster über ui.modal steht schmal (bis 767 px)
   als Blatt von unten, als Standard und nicht je Aufrufer. Die Klasse „modal-blatt“ setzt ui.modal selbst; nur `blatt: false` nähme sie weg.
   Die Ausnahmeliste ist LEER. Auch die Fenster mit Sperre, Kennwort und Wiederherstellungs-Code (whcCodeZeigen, anlegenCodeSchritt,
   flowSubDepotEntsiegeln, _depotIdentitaetUndPasswortAbfragen) stehen ohne Ausnahme als Blatt; für sie ändert sich nur das CSS, kein Schließweg.
   [a]   zwei verschiedene Dialoge (einer ohne `blatt`, einer ohne alles, dazu das echte Fenster des Wiederherstellungs-Codes) tragen die Klasse.
   [b]   statisch: kein Aufruf im Kern sagt `blatt: false`; die Ausnahmen sind eine leere Liste.
   [c]   Rot-Beweis: ein Kern mit dem alten `if (blatt)` lässt [a] rot werden.
   Die Höhen- und Leistenprobe am Handy (375 px) steht in tests/e2e/dialoge-als-blatt-375.spec.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const W = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(W, 'vivodepot.html'), 'utf8');

/* Jede Ausnahme braucht einen benannten Grund und einen eigenen Entscheid; Eintrag: { stelle, grund, entscheid }. Heute leer. */
const AUSNAHMEN = [];

const NEU = "if (blatt !== false) box.classList.add('modal-blatt')";
const ALT = 'if (blatt) box.classList.add(\'modal-blatt\')';

/* Die Test-DOM führt classList als Attrappe ohne Zustand; der Spion hält die Klassen des Fensterkastens mit. */
function mitSpion(k) {
  const box = k.document.getElementById('modal-inhalt');
  const klassen = new Set();
  box.classList.add = (c) => { klassen.add(c); };
  box.classList.remove = (c) => { klassen.delete(c); };
  return klassen;
}
const schliessen = (k) => { try { k.document.getElementById('m-abbr').onclick(); } catch (_) {} };

/* Öffnet drei Dialoge nacheinander und gibt je die Klassen zurück: ohne `blatt`, ohne Eingabe und ohne Hauptknopf-Besonderheit, dazu das echte Code-Fenster. */
async function oeffneDialoge(htmlPfad) {
  const k = ladeKern(htmlPfad ? { htmlPfad, backen: true } : {});
  const klassen = mitSpion(k);
  const ergebnis = {};
  k.V.ui.modal({ titel: 'Probe eins', koerperHTML: '<p>Ein Satz.</p>', primaerLabel: 'Weiter', onPrimaer: (s) => s() });
  ergebnis.einfach = klassen.has('modal-blatt');
  schliessen(k);
  k.V.ui.modal({ titel: 'Probe zwei', koerperHTML: '<label for="x">Name</label><input id="x" type="text">', primaerLabel: 'Speichern',
    onPrimaer: (s) => s(), ohneAbbrechen: true, zweitAktion: { label: 'Später', handler: (s) => s() } });
  ergebnis.mitEingabe = klassen.has('modal-blatt');
  schliessen(k);
  await k.V.depotAnlegen('dialoge-als-blatt-probe-passwort');
  k.V.whcCodeZeigen(undefined, () => {});
  ergebnis.codeFenster = klassen.has('modal-blatt');
  schliessen(k);
  return ergebnis;
}

test('[a] jeder Dialog über ui.modal trägt „modal-blatt“, ohne dass der Aufrufer etwas angibt', async () => {
  const r = await oeffneDialoge();
  assert.deepEqual(r, { einfach: true, mitEingabe: true, codeFenster: true });
});

test('[a2] ein Aufrufer, der ausdrücklich `blatt: false` sagt, nimmt die Klasse weg (der Weg bleibt, die Liste ist leer)', () => {
  const k = ladeKern();
  const klassen = mitSpion(k);
  k.V.ui.modal({ titel: 'Probe', koerperHTML: '<p>Satz</p>', primaerLabel: 'Weiter', onPrimaer: (s) => s(), blatt: false });
  assert.equal(klassen.has('modal-blatt'), false);
});

test('[b] statisch: kein Aufruf im Kern sagt `blatt: false`; die Ausnahmeliste ist leer', () => {
  assert.deepEqual(AUSNAHMEN, [], 'jeder Eintrag braucht einen Grund und einen eigenen Entscheid');
  const stellen = [];
  HTML.split('\n').forEach((z, i) => { if (/\bblatt\s*:\s*false\b/.test(z)) stellen.push(i + 1); });
  assert.deepEqual(stellen, [], 'Zeilen mit `blatt: false`: ' + stellen.join(', '));
  // Der Standard steht an der einen Stelle in ui.modal.
  assert.equal(HTML.split(NEU).length - 1, 1, 'ui.modal setzt die Klasse als Standard (`blatt !== false`)');
  assert.equal(HTML.split(ALT).length - 1, 0, 'der alte Wortlaut `if (blatt)` steht nicht mehr da');
});

test('[c] Rot-Beweis: ein Kern mit dem alten `if (blatt)` lässt [a] rot werden', async () => {
  assert.equal(HTML.split(NEU).length - 1, 1, 'Vorbedingung: die Stelle steht genau einmal da');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dialoge-als-blatt-'));
  try {
    const p = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(p, HTML.replace(NEU, () => ALT));
    const r = await oeffneDialoge(p);
    assert.deepEqual(r, { einfach: false, mitEingabe: false, codeFenster: false }, 'ohne den Standard trägt kein Fenster ohne `blatt: true` die Klasse');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
