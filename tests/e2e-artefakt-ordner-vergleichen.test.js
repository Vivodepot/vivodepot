'use strict';
/* tools/e2e-artefakt-ordner-vergleichen.js: das Test-Artefakt der Playwright-Proben gegen einen Ordner „wie ausgeliefert“.
   Erwartet ist genau eine benannte Abweichung (der Service-Worker-Schalter); jede andere ist rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const W = require('../tools/e2e-artefakt-ordner-vergleichen.js');

const REPO = path.join(__dirname, '..');
const WERKZEUG = require.resolve('../tools/e2e-artefakt-ordner-vergleichen.js');
const QUELLE = fs.readFileSync(WERKZEUG, 'utf8');

const gleich = (s) => s;   // Ersatz für cspNachBau im reinen Teil: ohne CSP-Kopf ändert der Bau nichts

test('[E2E-Artefakt·Ordner·rein] gleich, nur Service-Worker-Schalter, abweichend', () => {
  const t = '<html>' + W.SW_FALSCH + '</html>';
  assert.equal(W.urteil(t, t, gleich), 'gleich');
  assert.equal(W.urteil(t, t.replace(W.SW_FALSCH, W.SW_WAHR), gleich), 'nur-sw-schalter');
  assert.equal(W.urteil(t, t.replace('<html>', '<html >'), gleich), 'abweichend');
  // Schalter UND eine zweite Änderung: bleibt abweichend (der Schalter verdeckt nichts)
  assert.equal(W.urteil(t, t.replace(W.SW_FALSCH, W.SW_WAHR).replace('</html>', '</html >'), gleich), 'abweichend');
});

test('[E2E-Artefakt·Zutatenliste] übernommen wird nur der Inhalt der Region, ein Byte daneben bleibt eine Abweichung', () => {
  const B = '/* AB_WERK_ZUTATENLISTE:BEGIN */', E = '/* AB_WERK_ZUTATENLISTE:END */';
  const test = 'a' + B + 'null' + E + 'z';
  const ordner = 'a' + B + '{"geruest":1}' + E + 'z';
  assert.equal(W.zutatenlisteUebernehmen(test, ordner), ordner);
  assert.notEqual(W.zutatenlisteUebernehmen(test, 'b' + B + '{"geruest":1}' + E + 'z'), 'b' + B + '{"geruest":1}' + E + 'z');
  assert.equal(W.zutatenlisteUebernehmen('ohne Region', ordner), 'ohne Region');
});

test('[E2E-Artefakt·Ordner] ein Ordner wie ausgeliefert weicht vom Test-Artefakt nur im Service-Worker-Schalter ab', () => {
  const ordner = W.ordnerWieAusgeliefertBauen('privat-de');
  try {
    assert.ok(fs.existsSync(path.join(ordner, 'privat-de', 'sw.js')), 'Vorbedingung: sw.js liegt daneben');
    const r = W.vergleichen(ordner, { produkte: ['privat-de'] });
    assert.deepEqual(r.zeilen, [{ was: 'privat-de', urteil: 'nur-sw-schalter' }]);
    assert.equal(r.ok, true);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[E2E-Artefakt·Ordner·Rot] ein geändertes Byte im Produkt und eine andere Lese-App werden gefunden', () => {
  const ordner = W.ordnerWieAusgeliefertBauen('privat-de');
  try {
    const datei = path.join(ordner, 'privat-de', 'vivodepot.html');
    const text = fs.readFileSync(datei, 'utf8');
    const stelle = text.indexOf('</title>');
    assert.ok(stelle > 0, 'Vorbedingung: Titel gefunden');
    fs.writeFileSync(datei, text.slice(0, stelle) + ' ' + text.slice(stelle));
    assert.deepEqual(W.vergleichen(ordner, { produkte: ['privat-de'] }).zeilen, [{ was: 'privat-de', urteil: 'abweichend' }]);
    fs.writeFileSync(datei, text);
    fs.writeFileSync(path.join(ordner, 'vivodepot-lesen.html'), 'andere Lese-App');
    const r = W.vergleichen(ordner, { produkte: ['privat-de'] });
    assert.deepEqual(r.zeilen, [{ was: 'privat-de', urteil: 'nur-sw-schalter' }, { was: 'vivodepot-lesen.html', urteil: 'abweichend' }]);
    assert.equal(r.ok, false);
    fs.rmSync(path.join(ordner, 'privat-de', 'vivodepot.html'));
    assert.equal(W.vergleichen(ordner, { produkte: ['privat-de'] }).zeilen[0].urteil, 'fehlt');
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[E2E-Artefakt·Ordner·Lese-App] gleich ist die gefertigte Lese-App mit ihren Icons; die rohe Quelldatei weicht ab', () => {
  const { gefertigtKopieren } = require('../tools/lib/app-angaben.js');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-artefakt-lesen-'));
  const quelle = path.join(REPO, 'vivodepot-lesen.html');
  const ziel = path.join(ordner, 'vivodepot-lesen.html');
  const lesen = () => W.vergleichen(ordner, { produkte: [] });
  try {
    gefertigtKopieren(quelle, ziel);
    assert.ok(fs.readFileSync(ziel, 'utf8').includes('rel="apple-touch-icon"'), 'Vorbedingung: die gefertigte Datei trägt die Icons');
    assert.deepEqual(lesen(), { zeilen: [{ was: 'vivodepot-lesen.html', urteil: 'gleich' }], ok: true });
    fs.copyFileSync(quelle, ziel);
    assert.deepEqual(lesen(), { zeilen: [{ was: 'vivodepot-lesen.html', urteil: 'abweichend' }], ok: false }, 'Rot-Beweis: ohne Icons');
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

/* Nur lesen und vergleichen: das Werkzeug schreibt nichts in den Kern, die Lese-App oder Erzeugnisse. Geprüft zweifach:
   statisch an den Schreibaufrufen der Quelle (erlaubt sind nur das eigene Temp-Verzeichnis und sein Aufräumen) und im Lauf an
   jedem Schreibzugriff über node:fs, den der Bau und der Vergleich auslösen. */
const SCHREIB = ['writeFileSync', 'appendFileSync', 'mkdirSync', 'mkdtempSync', 'rmSync', 'rmdirSync', 'unlinkSync', 'renameSync',
  'copyFileSync', 'cpSync', 'symlinkSync', 'linkSync', 'truncateSync', 'openSync', 'createWriteStream', 'utimesSync', 'chmodSync'];
const ZIEL_ARGUMENT = { renameSync: 1, copyFileSync: 1, cpSync: 1, symlinkSync: 1, linkSync: 1 };

// Statisch: je Schreibaufruf der Quelle der Methodenname mit dem Anfang seines ersten Arguments.
function schreibAufrufe(quelle) {
  const re = new RegExp('\\b(' + SCHREIB.join('|') + ')\\s*\\(([^,)]*)', 'g');
  return [...quelle.matchAll(re)].map((m) => m[1] + '(' + m[2].trim());
}

// Im Lauf: zeichnet jeden Schreibzugriff über node:fs auf. Mit durchlassen:false wird er nicht ausgeführt, nur gemeldet.
function schreibenAufzeichnen(fn, { durchlassen }) {
  const alt = {};
  const ziele = [];
  for (const n of SCHREIB) {
    if (typeof fs[n] !== 'function') continue;
    alt[n] = fs[n];
    fs[n] = function (...a) {
      if (n === 'openSync' && !/[wa+]/.test(String(a[1] === undefined ? 'r' : a[1]))) return alt[n].apply(this, a);
      ziele.push(n + ' ' + path.resolve(String(a[ZIEL_ARGUMENT[n] || 0])));
      return durchlassen ? alt[n].apply(this, a) : undefined;
    };
  }
  try { return { ergebnis: fn(), ziele }; } finally { for (const n of Object.keys(alt)) fs[n] = alt[n]; }
}

function werkzeugAusQuelle(quelle) {
  const m = new Module(WERKZEUG, module);
  m.filename = WERKZEUG;
  m.paths = Module._nodeModulePaths(path.dirname(WERKZEUG));
  m._compile(quelle, WERKZEUG);
  return m.exports;
}

const abdruck = () => ['vivodepot.html', 'vivodepot-lesen.html', 'sw.js']
  .map((f) => f + ' ' + crypto.createHash('sha256').update(fs.readFileSync(path.join(REPO, f))).digest('hex'));

test('[E2E-Artefakt·Ordner·Nur-Lesen] der Vergleich schreibt nichts, der Bau nur ins Temp-Verzeichnis; Kern und Lese-App bleiben gleich', () => {
  assert.deepEqual(schreibAufrufe(QUELLE), ['mkdtempSync(path.join(os.tmpdir(', 'rmSync(ziel', 'rmSync(temp'],
    'die Quelle schreibt nur ihr Temp-Verzeichnis und räumt es auf');
  const vorher = abdruck();
  const temp = path.resolve(os.tmpdir()) + path.sep;
  const bau = schreibenAufzeichnen(() => W.ordnerWieAusgeliefertBauen('privat-de'), { durchlassen: true });
  const ordner = bau.ergebnis;
  try {
    assert.ok(bau.ziele.length > 0, 'Vorbedingung: die Aufzeichnung sieht, wie der Bau den Ordner schreibt');
    assert.deepEqual(bau.ziele.filter((z) => !z.slice(z.indexOf(' ') + 1).startsWith(temp)), [], 'der Bau schreibt nur ins Temp-Verzeichnis');
    const vergleich = schreibenAufzeichnen(() => W.vergleichen(ordner, { produkte: ['privat-de'] }), { durchlassen: false });
    assert.deepEqual(vergleich.ziele, [], 'der Vergleich schreibt nichts');
    assert.equal(vergleich.ergebnis.ok, true);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
  assert.deepEqual(abdruck(), vorher, 'Kern, Lese-App und sw.js sind byte-gleich');
});

test('[E2E-Artefakt·Ordner·Nur-Lesen·Rot-Beweis] ein Vergleich, der in den Kern schreibt, wird statisch und im Lauf gefunden', () => {
  /* Der Einschub schreibt den Kern mit seinen eigenen Bytes zurück: auch wenn die Aufzeichnung versagte, bliebe er gleich.
     Der Aufrufname ist zusammengesetzt, sonst fände die Prüfung auf Schreiben in den Repo-Baum diese Datei selbst. */
  const SCHREIBEN = 'write' + 'FileSync';
  const boese = QUELLE.replace('const zeilen = [];',
    'const zeilen = []; fs.' + SCHREIBEN + "(path.join(REPO, 'vivodepot.html'), fs.readFileSync(path.join(REPO, 'vivodepot.html')));");
  assert.notEqual(boese, QUELLE, 'Vorbedingung: der Einschub sitzt im Vergleich');
  assert.ok(schreibAufrufe(boese).includes(SCHREIBEN + '(path.join(REPO'), 'statisch gefunden');
  const W2 = werkzeugAusQuelle(boese);
  const leer = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-artefakt-leer-'));
  try {
    const r = schreibenAufzeichnen(() => W2.vergleichen(leer, { produkte: ['privat-de'] }), { durchlassen: false });
    assert.deepEqual(r.ziele, ['writeFileSync ' + path.join(REPO, 'vivodepot.html')], 'im Lauf gefunden und nicht ausgeführt');
  } finally { fs.rmSync(leer, { recursive: true, force: true }); }
});
