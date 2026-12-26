'use strict';
/* Probe zu tools/lib/vorlage-aufloesen.js: der Ersatz greift nur im öffentlichen Zuschnitt, im Kanon wird eine fehlende
   Vorlage rot (Auflage 09.10.2026, fail-open verhindern). Rot-Beweis in Wegwerf-Bäumen, nie im echten. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { vorlageAufloesen, sammelAufloesen, SAMMEL_BEREICHE, ersatzPfad } = require('../tools/lib/vorlage-aufloesen.js');
const { WURZEL_KOPFZEILE, KOPF_BYTES, wurzelKopfzeileSetzen, wurzelKopfzeileOeffentlich, wurzelIstOeffentlich } = require('../tools/lib/wurzel-kopfzeile.js');

const KERN_KOPF = ['<!DOCTYPE html>', '<!--', WURZEL_KOPFZEILE.quellzeile, '-->', "<script>const BUILD_VERSION = 'v1.0'; const SCHALEN_STAND = 'v1';</script>", ''].join('\n');

function baum({ oeffentlich }) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vorlage-'));
  fs.writeFileSync(path.join(d, WURZEL_KOPFZEILE.datei), oeffentlich ? wurzelKopfzeileSetzen(KERN_KOPF) : KERN_KOPF);
  return d;
}
const abs = (d) => path.join(d, 'tools', 'vorlagen-beispiel', 'a.json');
function legeErsatzAn(d) {
  fs.mkdirSync(path.dirname(ersatzPfad(d, abs(d))), { recursive: true });
  fs.writeFileSync(ersatzPfad(d, abs(d)), '{}\n');
}

test('[Vorlage] das Merkmal: nur die vom Zuschnitt gesetzte Kopfzeile macht den Baum öffentlich', () => {
  const kanon = baum({ oeffentlich: false });
  const zuschnitt = baum({ oeffentlich: true });
  try {
    assert.equal(wurzelIstOeffentlich(kanon), false);
    assert.equal(wurzelIstOeffentlich(zuschnitt), true);
    assert.equal(wurzelIstOeffentlich(path.join(os.tmpdir(), 'gibt-es-nicht-' + process.pid)), false, 'ohne Wurzeldatei: kein Ersatz');
  } finally { fs.rmSync(kanon, { recursive: true, force: true }); fs.rmSync(zuschnitt, { recursive: true, force: true }); }
});

/* Das Merkmal ist die erste Zeile des Kopfkommentars. Die Weiche liest darum nur den Kopf der Wurzeldatei (KOPF_BYTES) und
   nicht die ganze Datei: im öffentlichen Baum fragt jeder Griff zu einer fehlenden Vorlage neu, je Produktbau Dutzende Male,
   und die Wurzeldatei ist mehrere Megabyte groß (gemessen: der größte Teil der Zeit eines Test-Backens). */
test('[Vorlage] das Merkmal zählt nur im Kopf der Wurzeldatei: dieselbe Zeile weiter hinten macht den Baum nicht öffentlich', () => {
  assert.ok(Number.isInteger(KOPF_BYTES) && KOPF_BYTES >= 1024, 'KOPF_BYTES ist keine ganze Zahl ab 1024: ' + KOPF_BYTES);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vorlage-'));
  try {
    const hinten = KERN_KOPF + '<!-- ' + 'x'.repeat(KOPF_BYTES) + ' -->\n' + wurzelKopfzeileOeffentlich('v1.0.1') + '\n';
    fs.writeFileSync(path.join(d, WURZEL_KOPFZEILE.datei), hinten);
    assert.equal(wurzelIstOeffentlich(d), false, 'wurzelIstOeffentlich fand die Zeile hinter dem Kopf');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('[Vorlage] die Weiche liest die Wurzeldatei nicht ganz: ein Ganzlesen der Datei kommt nicht vor', () => {
  const d = baum({ oeffentlich: true });
  const echt = fs.readFileSync;
  const ganzGelesen = [];
  fs.readFileSync = function readFileSync(ziel, ...a) {
    if (typeof ziel === 'string' && path.basename(ziel) === WURZEL_KOPFZEILE.datei) ganzGelesen.push(ziel);
    return echt.call(this, ziel, ...a);
  };
  let istOeffentlich;
  try {
    istOeffentlich = wurzelIstOeffentlich(d);
  } finally { fs.readFileSync = echt; fs.rmSync(d, { recursive: true, force: true }); }
  assert.equal(istOeffentlich, true);
  assert.deepEqual(ganzGelesen, [], 'die Weiche hat die Wurzeldatei ganz gelesen');
});

test('[Vorlage] die echte Wurzeldatei trägt ihre Kopfzeile innerhalb von KOPF_BYTES', () => {
  const kopf = fs.readFileSync(path.join(__dirname, '..', WURZEL_KOPFZEILE.datei)).subarray(0, KOPF_BYTES).toString('utf8');
  const quelle = kopf.split('\n').includes(WURZEL_KOPFZEILE.quellzeile);
  const oeffentlich = /^ {2}Vivodepot — Fassung v[0-9.]+\. Diese Datei im Wurzelverzeichnis des Repositorys .*$/m.test(kopf);
  assert.ok(quelle || oeffentlich, 'weder die Quellzeile noch die öffentliche Zeile steht in den ersten ' + KOPF_BYTES + ' Bytes von ' + WURZEL_KOPFZEILE.datei);
});

test('[Vorlage] der echte Kanon-Baum ist nicht öffentlich — sonst griffe der Ersatz auch dort', () => {
  const REPO = path.join(__dirname, '..');
  // Im Kanon trägt die Wurzeldatei die Quellzeile, im Zuschnitt die öffentliche; die bestehende Weiche der nur-privat-Proben sagt dasselbe.
  assert.equal(wurzelIstOeffentlich(REPO), require('./helfer/nur-privat.js').istOeffentlich(REPO), 'Wurzel-Kopfzeile und nur-privat-Weiche müssen dasselbe sagen');
});

test('[Vorlage] Rot-Beweis: im Kanon wirft die fehlende Vorlage, auch wenn ein Gegenstück daliegt', () => {
  const d = baum({ oeffentlich: false });
  try {
    legeErsatzAn(d);
    assert.throws(() => vorlageAufloesen(d, abs(d)), /Vorlage fehlt im Kanon/);
    process.env.VD_OEFFENTLICH = '1';   // eine Umgebungsvariable ändert daran nichts
    try { assert.throws(() => vorlageAufloesen(d, abs(d)), /Vorlage fehlt im Kanon/); } finally { delete process.env.VD_OEFFENTLICH; }
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('[Vorlage] im öffentlichen Baum greift das Gegenstück, und ohne Gegenstück wirft es', () => {
  const d = baum({ oeffentlich: true });
  try {
    assert.throws(() => vorlageAufloesen(d, abs(d)), /kein erfundenes Gegenstück/);
    legeErsatzAn(d);
    assert.equal(vorlageAufloesen(d, abs(d)), ersatzPfad(d, abs(d)));
    fs.mkdirSync(path.dirname(abs(d)), { recursive: true });
    fs.writeFileSync(abs(d), '{"echt":true}\n');
    assert.equal(vorlageAufloesen(d, abs(d)), abs(d), 'ist die Vorlage da, gilt sie');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('[Vorlage·Sammeldatei] eine Liste von Bereichsvorlagen: im Kanon die Originale oder ein Fehler, öffentlich die eine Sammeldatei', () => {
  for (const oeffentlich of [false, true]) {
    const d = baum({ oeffentlich });
    try {
      const ordner = path.join(d, 'tools', 'vorlagen-beispiel');
      const liste = ['a.json', 'b.json'].map((n) => path.join(ordner, n));
      const sammel = ersatzPfad(d, path.join(ordner, SAMMEL_BEREICHE));
      if (oeffentlich) assert.throws(() => sammelAufloesen(d, liste), /kein erfundenes Gegenstück/);
      fs.mkdirSync(path.dirname(sammel), { recursive: true });
      fs.writeFileSync(sammel, '{}\n');
      if (oeffentlich) assert.deepEqual(sammelAufloesen(d, liste), [sammel]);
      else assert.throws(() => sammelAufloesen(d, liste), /Vorlage fehlt im Kanon: .*a\.json/);
      fs.mkdirSync(ordner, { recursive: true });
      for (const p of liste) fs.writeFileSync(p, '{}\n');
      assert.deepEqual(sammelAufloesen(d, liste), liste, 'liegen die Originale da, gelten sie');
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  }
});

/* Der Produktbau kann einzelne Pfade umlenken (Wegwerf-Kopie des Sprachmoduls, der Ab-Werk-Dateien, der Standardvorlagen). Die
   Sammeldatei muss dabei weiter greifen: im öffentlichen Baum suchte modulDateienFuer sonst wieder die Einzeldateien. Läuft in
   beiden Fassungen, öffentlich ist es der eigentliche Beleg. */
test('[Vorlage·Sammeldatei·Umlenkung] jede Umlenkung ändert nur ihre eigenen Pfade, die Bereiche bleiben dieselben', () => {
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  const wegwerf = fs.mkdtempSync(path.join(os.tmpdir(), 'umlenkung-gibt-es-nicht-'));   // leer: keine der umgelenkten Dateien liegt da
  try {
    for (const slug of ['privat-de', 'privat-en']) {
      const p = PRODUKTE.find((x) => x.slug === slug);
      const ohne = modulDateienFuer(p);
      for (const opts of [{ textsatzDeModulPfad: path.join(wegwerf, 'textsatz.json') }, { abWerkFixtureVerzeichnis: wegwerf }, { standardVorlagenVerzeichnis: wegwerf }]) {
        const mit = modulDateienFuer(p, opts);
        const name = slug + ' ' + Object.keys(opts)[0];
        assert.equal(mit.length, ohne.length, name + ': gleich viele Moduldateien');
        const anders = mit.filter((pfad, i) => pfad !== ohne[i]);
        assert.deepEqual(anders.filter((pfad) => !pfad.startsWith(wegwerf)), [], name + ': nur umgelenkte Pfade ändern sich');
        if (slug === 'privat-de') assert.ok(anders.length > 0, name + ': die Umlenkung greift');
      }
    }
  } finally { fs.rmSync(wegwerf, { recursive: true, force: true }); }
});
