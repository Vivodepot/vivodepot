'use strict';
/* kampagnen-links-kanon.test.js — jeder vivodepot-Link in den Dateien, die Menschen im Repository lesen, trägt ?von=github (06.10.2026)
   Ohne Kennung zählt das Download-Gateway einen Abruf als „ohne“ Herkunft. Die Website hängt ihre Kennungen beim Bau an
   (eigener Wächter dort); README und die übrigen Wurzeldateien liegen außerhalb davon — diese Probe hält sie.
   Ausgenommen sind feste, maschinell gelesene Adressen (tools/lib/kampagnen-kennung.js, AUSGENOMMEN). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const K = require('../tools/lib/kampagnen-kennung.js');

const WURZEL = path.join(__dirname, '..');

test('[Kampagnen-Kennung] jeder vivodepot-Link in den Menschen-Dateien trägt ?von=github', () => {
  const funde = [];
  for (const datei of K.DATEIEN) {
    const p = path.join(WURZEL, datei);
    if (!fs.existsSync(p)) continue;
    for (const f of K.linksOhneKennung(fs.readFileSync(p, 'utf8'))) funde.push(`${datei}:${f.zeile} ${f.url}`);
  }
  assert.deepEqual(funde, []);
});

test('[Kampagnen-Kennung] die Dateiliste trifft Bestand: die Wurzeldateien mit Anwendungslinks sind dabei', () => {
  for (const d of ['README.md', 'README_en.md', 'QUICKSTART.md', 'DOCS.md', 'publiccode.yml', 'funding.json']) {
    assert.ok(K.DATEIEN.includes(d) && fs.existsSync(path.join(WURZEL, d)), d);
  }
});

test('[Kampagnen-Kennung·Rot-Beweis] nackter Link und fremde Kennung fallen auf; well-known, $id, did: und Mail bleiben still', () => {
  const text = [
    'Öffnen: https://privat-de.vivodepot.org/',
    'Demo: https://vivodepot.de/demo/x/de/vivodepot.html?von=zenodo',
    'Gut: https://privat-en.vivodepot.org/?von=github',
    'curl -s https://vivodepot.de/.well-known/vivodepot-allowed-signers',
    '  "$id": "https://vivodepot.de/schema/x.json",',
    'did:web:vivodepot.de',
    'Mail: security@vivodepot.de',
    '[https://privat-de.vivodepot.org/](https://privat-de.vivodepot.org/?von=github)',
    '[https://privat-de.vivodepot.org/](https://privat-de.vivodepot.org/)',
  ].join('\n');
  // Zeile 8: der Linktext zählt nicht, das Ziel trägt die Kennung; Zeile 9: das Ziel ist nackt.
  assert.deepEqual(K.linksOhneKennung(text).map((f) => f.zeile), [1, 2, 9]);
});

test('[Kampagnen-Kennung] mitKennung hängt an, lässt Vorhandenes, Anker und Ausnahmen stehen', () => {
  assert.equal(K.mitKennung('https://vivodepot.de/demo/a.html'), 'https://vivodepot.de/demo/a.html?von=github');
  assert.equal(K.mitKennung('https://vivodepot.de/a?x=1#t'), 'https://vivodepot.de/a?x=1&von=github#t');
  assert.equal(K.mitKennung('https://privat-de.vivodepot.org/?von=github'), 'https://privat-de.vivodepot.org/?von=github');
  assert.equal(K.mitKennung('https://vivodepot.de/.well-known/funding-manifest-urls'), 'https://vivodepot.de/.well-known/funding-manifest-urls');
  assert.equal(K.mitKennung('https://example.org/a'), 'https://example.org/a');
});

