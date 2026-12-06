'use strict';
/* Makefile: alle Prüfschichten mit einem Befehl.
   `make` in der Wurzel fährt Schicht 1 (npm test), Schicht 2 (npm run test:e2e) und Schicht 3
   (npm run test:konformitaet) nacheinander; jede Schicht hat ein eigenes Ziel. Gemessen wird am
   Trockenlauf (`make -n`): er nennt die Befehle, ohne sie zu starten.
   Rot-Beweis: ein Makefile, dessen Ziel `test` eine Schicht auslässt, fällt an derselben Messung durch. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = path.join(__dirname, '..');
const MAKEFILE = path.join(REPO, 'Makefile');

/* Die Schichten in der Reihenfolge, in der `make` sie fährt, je mit dem Befehl, den der Trockenlauf nennen muss. */
const SCHICHTEN = [
  { ziel: 'unit', befehl: /^npm test$/m },
  { ziel: 'e2e', befehl: /^npm run test:e2e$/m },
  { ziel: 'konformitaet', befehl: /^npm run test:konformitaet$/m },
];

/* Läuft die Suite selbst unter `make`, erbt die Probe dessen Schalter (etwa -k); der Trockenlauf misst ohne sie. */
function ohneMakeUmgebung() {
  const env = { ...process.env };
  for (const k of ['MAKEFLAGS', 'MFLAGS', 'MAKELEVEL', 'MAKEOVERRIDES']) delete env[k];
  return env;
}

/* Der Text des Makefiles; fehlt die Datei, ist das ein Befund der Probe und kein Lesefehler. */
function makefileText() {
  assert.ok(fs.existsSync(MAKEFILE), 'in der Wurzel liegt kein Makefile');
  return fs.readFileSync(MAKEFILE, 'utf8');
}

function trockenlauf(argumente, makefile = MAKEFILE) {
  const r = spawnSync('make', ['-n', '-f', makefile, ...argumente], { cwd: REPO, env: ohneMakeUmgebung(), encoding: 'utf8' });
  return { status: r.status, aus: r.stdout || '', fehler: r.stderr || '' };
}

/* Welche Schichten nennt der Trockenlauf eines Ziels NICHT, und stehen die genannten in der Reihenfolge der Liste? */
function schichtenBefund(aus) {
  const stellen = SCHICHTEN.map((s) => { const m = s.befehl.exec(aus); return m ? m.index : -1; });
  const fehlen = SCHICHTEN.filter((_, i) => stellen[i] < 0).map((s) => s.ziel);
  const da = stellen.filter((i) => i >= 0);
  const geordnet = da.every((i, n) => n === 0 || da[n - 1] < i);
  return { fehlen, geordnet };
}

test('[Makefile] `make` ohne Ziel fährt alle drei Schichten, in der Reihenfolge Schicht 1, 2, 3', () => {
  const r = trockenlauf([]);
  assert.equal(r.status, 0, 'make -n endet mit ' + r.status + ': ' + r.fehler);
  assert.deepEqual(schichtenBefund(r.aus), { fehlen: [], geordnet: true });
});

test('[Makefile] `make test` ist dasselbe wie `make` ohne Ziel', () => {
  const ohne = trockenlauf([]);
  const mit = trockenlauf(['test']);
  assert.equal(mit.status, 0, 'make -n test endet mit ' + mit.status + ': ' + mit.fehler);
  assert.equal(mit.aus, ohne.aus);
});

for (const schicht of SCHICHTEN) {
  test('[Makefile] `make ' + schicht.ziel + '` fährt genau seine Schicht und keine andere', () => {
    const r = trockenlauf([schicht.ziel]);
    assert.equal(r.status, 0, 'make -n ' + schicht.ziel + ' endet mit ' + r.status + ': ' + r.fehler);
    const andere = SCHICHTEN.filter((s) => s !== schicht).map((s) => s.ziel);
    assert.deepEqual(schichtenBefund(r.aus).fehlen, andere);
  });
}

test('[Makefile] geänderte Sperrdatei: jede Schicht installiert zuerst mit `npm ci`', () => {
  for (const schicht of SCHICHTEN) {
    const r = trockenlauf(['-W', 'package-lock.json', schicht.ziel]);
    assert.equal(r.status, 0, 'make -n -W package-lock.json ' + schicht.ziel + ' endet mit ' + r.status + ': ' + r.fehler);
    const ci = /^npm ci$/m.exec(r.aus);
    assert.ok(ci, schicht.ziel + ': der Trockenlauf nennt kein `npm ci`:\n' + r.aus);
    assert.ok(ci.index < schicht.befehl.exec(r.aus).index, schicht.ziel + ': `npm ci` steht nicht vor der Schicht');
  }
});

test('[Makefile] die Schichten laufen auch unter `make -j` nacheinander (.NOTPARALLEL)', () => {
  assert.match(makefileText(), /^\.NOTPARALLEL:\s*$/m);
});

test('[Makefile] `make help` nennt jedes Schicht-Ziel', () => {
  const r = spawnSync('make', ['-f', MAKEFILE, 'help'], { cwd: REPO, env: ohneMakeUmgebung(), encoding: 'utf8' });
  assert.equal(r.status, 0, 'make help endet mit ' + r.status + ': ' + (r.stderr || ''));
  for (const ziel of ['test', ...SCHICHTEN.map((s) => s.ziel)]) {
    assert.match(r.stdout, new RegExp('^\\s*make ' + ziel + '\\b', 'm'), '`make help` nennt `make ' + ziel + '` nicht');
  }
});

test('[Rot-Beweis] ein Makefile, dessen `test` die Schicht 2 auslässt, fällt an der Messung durch', () => {
  const text = makefileText();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'makefile-rot-'));
  try {
    const kaputt = path.join(dir, 'Makefile');
    const ohneE2e = text.replace(/^test: unit e2e konformitaet$/m, 'test: unit konformitaet');
    assert.notEqual(ohneE2e, text, 'die Zeile `test: unit e2e konformitaet` steht nicht im Makefile; der Rot-Beweis hätte nichts verändert');
    fs.writeFileSync(kaputt, ohneE2e);
    const r = trockenlauf([], kaputt);
    assert.equal(r.status, 0, 'make -n am veränderten Makefile endet mit ' + r.status + ': ' + r.fehler);
    assert.deepEqual(schichtenBefund(r.aus).fehlen, ['e2e']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
