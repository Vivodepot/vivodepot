'use strict';
/* Der Anlege-Helfer der Reisen wartet nicht ins Leere (tests/e2e/helpers.js, depotAnlegen).
   Nach dem Bestätigen fragt die Anwendung nur dann nach einem Dateinamen (#datei-name), wenn der Browser keinen
   Datei-Dialog hat (hatDateiSpeichernPicker im Kern: 'showSaveFilePicker' in window). oeffneApp() richtet für jede Reise
   eine Attrappe dieses Dialogs ein; der Helfer wartete trotzdem bei jedem Anlegen 1,5 s auf den Namens-Dialog, der dann
   nie kommt. Bei rund 380 Anlegen je Lauf sind das gut neun Minuten Wartezeit ohne Gegenstand.
   Wächter: der Helfer stellt der Seite dieselbe Frage wie die Anwendung, und jedes Warten auf #datei-name steht im Zweig
   OHNE Datei-Dialog. Rot-Beweis an der Fassung, die bis dahin im Helfer stand. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const HELFER = path.join(__dirname, 'e2e', 'helpers.js');
const KERN = path.join(__dirname, '..', 'vivodepot.html');
const FRAGE = /const (\w+) = await page\.evaluate\(\(\) => 'showSaveFilePicker' in window\);/;

/* Der Rumpf von `async function <name>(` bis zur schließenden Klammer in Spalte 0, ohne Zeilenkommentare. */
function rumpf(text, name) {
  const start = text.indexOf('async function ' + name + '(');
  if (start < 0) return null;
  const ende = text.indexOf('\n}\n', start);
  return text.slice(start, ende < 0 ? undefined : ende + 2).replace(/\/\/[^\n]*/g, '');
}

/* Das Ende des Blocks, dessen öffnende Klammer bei `auf` steht. */
function blockEnde(text, auf) {
  let tiefe = 0;
  for (let i = auf; i < text.length; i++) {
    if (text[i] === '{') tiefe++;
    else if (text[i] === '}' && --tiefe === 0) return i;
  }
  return -1;
}

/* Die Befunde am Anlege-Helfer; leer heißt: er wartet nur dort auf den Namens-Dialog, wo er kommen kann. */
function leerlauf(helferText) {
  const r = rumpf(helferText, 'depotAnlegen');
  if (r === null) return ['depotAnlegen nicht gefunden'];
  const frage = FRAGE.exec(r);
  if (!frage) return ['der Helfer fragt die Seite nicht, ob der Browser einen Datei-Dialog hat'];
  const zweig = r.indexOf('if (!' + frage[1] + ') {');
  if (zweig < 0) return ['kein Zweig für den Fall ohne Datei-Dialog'];
  const von = r.indexOf('{', zweig);
  const bis = blockEnde(r, von);
  const befunde = [];
  for (let i = r.indexOf("'#datei-name'"); i >= 0; i = r.indexOf("'#datei-name'", i + 1)) {
    if (i < von || i > bis) befunde.push('wartet außerhalb des Zweigs ohne Datei-Dialog auf #datei-name');
  }
  if (frage.index > r.indexOf("page.click('#m-ok')")) befunde.push('die Frage steht nach dem Bestätigen; die Anwendung hat dann schon entschieden');
  return befunde;
}

/* Die Stelle, wie sie bis dahin im Helfer stand. */
const FASSUNG_VORHER = [
  'async function depotAnlegen(page) {',
  "  await page.click('#m-ok');",
  "  const dateiName = page.locator('#datei-name');",
  "  if (await dateiName.waitFor({ state: 'visible', timeout: 1500 }).then(() => true).catch(() => false)) {",
  "    await page.click('#m-ok');",
  '  }',
  '}',
  '',
].join('\n');

test('[Anlegen·Rot-Beweis] die bisherige Fassung, die bei jedem Anlegen 1,5 s auf den Namens-Dialog wartet, fällt auf', () => {
  assert.deepEqual(leerlauf(FASSUNG_VORHER), ['der Helfer fragt die Seite nicht, ob der Browser einen Datei-Dialog hat']);
});

test('[Anlegen·Rot-Beweis] eine Frage ohne Wirkung genügt nicht: das Warten muss im Zweig ohne Datei-Dialog stehen', () => {
  const nurGefragt = FASSUNG_VORHER.replace("  await page.click('#m-ok');\n",
    "  const mitDialog = await page.evaluate(() => 'showSaveFilePicker' in window);\n  await page.click('#m-ok');\n  if (!mitDialog) { await page.waitForTimeout(0); }\n");
  assert.deepEqual(leerlauf(nurGefragt), ['wartet außerhalb des Zweigs ohne Datei-Dialog auf #datei-name']);
});

test('[Anlegen] der Helfer wartet nur ohne Datei-Dialog des Browsers auf den Namens-Dialog', () => {
  assert.deepEqual(leerlauf(fs.readFileSync(HELFER, 'utf8')), []);
});

test('[Anlegen] die Frage des Helfers ist die der Anwendung (hatDateiSpeichernPicker im Kern)', () => {
  const kern = fs.readFileSync(KERN, 'utf8');
  const fn = /function hatDateiSpeichernPicker\(\) \{[^\n]*\n([^\n]*)\n\}/.exec(kern);
  assert.ok(fn, 'hatDateiSpeichernPicker steht nicht mehr so im Kern; die Probe misst dann nichts');
  assert.match(fn[1], /'showSaveFilePicker' in window/, 'der Kern entscheidet nicht mehr an \'showSaveFilePicker\' in window; der Helfer muss dieselbe Frage stellen');
});
