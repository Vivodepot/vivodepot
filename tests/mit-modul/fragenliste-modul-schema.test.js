'use strict';
/* Fragenlisten-Modul (U2-ADR-523, „Meine Fragen“): das Schema docs/fragenliste-modul/fragenliste-modul-schema.json an einer erfundenen
   Liste und an jeder Liste ab Werk. Eine weitere Liste entsteht allein durch eine Moduldatei, ohne Eingriff in den Kern.
   Liegt in tests/mit-modul/, weil ajv gebraucht wird. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv = require('ajv/dist/2020');
const { verweise } = require('../helfer/fragenliste-verweise.js');

const WURZEL = path.join(__dirname, '..', '..');
const lies = (p) => JSON.parse(fs.readFileSync(path.join(WURZEL, p), 'utf8'));
const pruefe = new Ajv({ allErrors: true, strict: false }).compile(lies('docs/fragenliste-modul/fragenliste-modul-schema.json'));
const klon = (x) => JSON.parse(JSON.stringify(x));

const erfunden = {
  modulTyp: 'fragenliste', moduleVersion: 1, id: 'probe-fragenliste', herkunft: 'probe', ziele: ['probe.feld'], bereich: 'probe', sprache: 'de', titel: 'Testliste', adressat: 'mensch',
  quellen: [{ id: 'quelle-a', titel: 'Erfundene Quelle', kennung: 'https://quelle.example/a', lizenz: 'CC-BY-4.0', wortlautUebernehmbar: true }],
  fragen: [
    { id: 'frage-a', text: 'Testfrage A?', quelle: 'quelle-a', bezug: 'befund', beleg: 'Abschnitt 1' },
    { id: 'frage-b', text: 'Testfrage B?', quelle: 'quelle-a', bezug: 'empfehlung', beleg: 'Abschnitt 2' },
    { id: 'frage-c', text: 'Testfrage C?', quelle: 'quelle-a', bezug: 'wortlaut', beleg: 'Abschnitt 3' },
  ],
};

test('[Fragenliste·Schema] eine erfundene Liste erfüllt Schema und Verweise', () => {
  assert.equal(pruefe(erfunden), true, JSON.stringify(pruefe.errors));
  assert.deepEqual(verweise(erfunden), []);
  assert.equal(pruefe(Object.assign(klon(erfunden), { ziele: [] })), true, 'ohne Bezug zu einer Angabe');
  assert.equal(pruefe(Object.assign(klon(erfunden), { appVersion: 1, kaufbelegPflicht: true })), true, 'Angaben des Autors');
});

test('[Fragenliste·Schema] jede Liste ab Werk erfüllt Schema und Verweise', () => {
  const listen = fs.readdirSync(path.join(WURZEL, 'tools')).filter((n) => /^fragenliste-[a-z0-9-]+-modul\.json$/.test(n));
  for (const n of listen) {
    const m = lies('tools/' + n);
    assert.equal(pruefe(m), true, n + ': ' + JSON.stringify(pruefe.errors));
    assert.deepEqual(verweise(m), [], n);
  }
});

test('[Fragenliste·Schema·Rot-Beweis] falscher Typ, fehlende Angaben und unbekannte Schlüssel fallen am Schema', () => {
  const faelle = {
    'ohne Quelle': (m) => { delete m.fragen[0].quelle; },
    'leerer Text': (m) => { m.fragen[0].text = '  '; },
    'falscher Typ': (m) => { m.modulTyp = 'bereich'; },
    'ohne Lizenz': (m) => { delete m.quellen[0].lizenz; },
    'fremder Bezug': (m) => { m.fragen[0].bezug = 'geraten'; },
    'ohne Kennung': (m) => { delete m.id; },
    'Ziel ohne Feld': (m) => { m.ziele = ['probe']; },
    'Kaufpflicht ohne Wert true': (m) => { m.kaufbelegPflicht = false; },
    'Mindestfassung als Text': (m) => { m.appVersion = '1'; },
    'unbekannter Schlüssel': (m) => { m.code = 'x'; },
  };
  for (const [name, aendern] of Object.entries(faelle)) {
    const m = klon(erfunden); aendern(m);
    assert.equal(pruefe(m), false, name);
  }
});

test('[Fragenliste·Verweise·Rot-Beweis] fremde Quelle, fehlender Beleg, unfreier Wortlaut und doppelte Kennung fallen auf', () => {
  const faelle = {
    'Quelle fehlt': [(m) => { m.fragen[0].quelle = 'gibt-es-nicht'; }, /Quelle gibt-es-nicht fehlt/],
    'ohne Beleg': [(m) => { delete m.fragen[0].beleg; }, /ohne Beleg/],
    'Wortlaut unfrei': [(m) => { m.quellen[0].wortlautUebernehmbar = false; }, /frage-c: Wortlaut nicht übernehmbar/],
    'doppelte Kennung': [(m) => { m.fragen.push(klon(m.fragen[0])); }, /Kennung frage-a doppelt/],
  };
  for (const [name, [aendern, muster]] of Object.entries(faelle)) {
    const m = klon(erfunden); aendern(m);
    assert.match(verweise(m).join('\n'), muster, name);
  }
});
