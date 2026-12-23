'use strict';
/* Der Hinweis im Kreis-Dialog (Name als Kennzeichnung des Depots) steht in jedem Textsatz; der Kern zeigt ihn nur, wenn er da ist.
   Rot-Beweis: fehlt der Schlüssel in einem der Textsätze, nennt die Probe die Datei. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { istOeffentlich } = require('./helfer/nur-privat.js');

test('[Name·zurückgehalten·Textsatz] jeder Textsatz trägt den Hinweis zum Namen in Empfängerkreisen', () => {
  for (const d of ['textsatz-de-modul.json', 'textsatz-de-pro-modul.json', 'textsatz-en-vollabdeckung-daten.js', 'textsatz-fr-daten.js', 'textsatz-el-daten.js']) {
    const p = path.join(__dirname, '..', 'tools', d);
    if (istOeffentlich(path.join(__dirname, '..')) && !fs.existsSync(p)) continue;   // öffentlich liegen die Pro-Textsätze nicht bei
    const t = fs.readFileSync(p, 'utf8');
    assert.match(t, /"strings:kreiseNameBleibtHinweis\.text": "[^"]+/, d);
  }
});

test('[Name·zurückgehalten·Textsatz] der Kreis-Dialog zeigt den Satz, auch ohne zurückgehaltenen Namen', async () => {
  const { ladeKern } = require('./load-kern.js');
  const { V } = ladeKern();
  assert.ok(V.STRINGS.kreiseNameBleibtHinweis, 'ohne den Satz zeigt der Kern im Kreis-Dialog still nichts');
  await V.depotAnlegen('pw');
  const koerper = [];
  const echt = V.ui.modal;
  V.ui.modal = (opt) => { koerper.push(opt.koerperHTML); return () => {}; };
  try { V.flowEmpfaengerkreisBearbeiten(null); } finally { V.ui.modal = echt; }
  assert.ok(koerper[0].includes(V.STRINGS.kreiseNameBleibtHinweis), 'der Satz fehlt im Dialog');
});
