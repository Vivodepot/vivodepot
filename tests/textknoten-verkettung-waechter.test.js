'use strict';
/* Klassenwächter „Textknoten-Verkettung in innerHTML“ (05.10.2026): ein Wert, der ohne Maskierung als Textknoten in eine
   HTML-Zeichenkette verkettet wird, ist rot, sobald er neu ist. Die Grundlinie darf nur sinken. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const W = require('../tools/textknoten-verkettung-pruefen.js');

const REPO = path.join(__dirname, '..');
const GRUNDLINIE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textknoten-verkettung-grundlinie.json'), 'utf8'));

const { sourceTexts, textsWithPlanted } = require('./helfer/source-functions.js');
function mitZusatz(zusatz) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'textknoten-probe-'));
  try {
    const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
    fs.writeFileSync(path.join(dir, 'vivodepot.html'), zusatz + '\n' + kern);
    fs.copyFileSync(path.join(REPO, 'vivodepot-lesen.html'), path.join(dir, 'vivodepot-lesen.html'));
    return W.vergleichen(W.zaehlen(W.messen(dir, W.DATEIEN, sourceTexts())), GRUNDLINIE);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('[Textknoten] der Bestand entspricht der Grundlinie', () => {
  assert.deepEqual(W.vergleichen(W.zaehlen(W.messen(REPO, W.DATEIEN)), GRUNDLINIE), []);
});

test('[Textknoten·Rot-Beweis] eine neue Verkettung ohne Maskierung ist rot, in beiden Formen', () => {
  assert.ok(mitZusatz("h += '<li>' + fremdWertProbe;").some((x) => /NEU: vivodepot\.html\|fremdWertProbe/.test(x)));
  assert.ok(mitZusatz("h += a + fremdWertProbe + '</li>';").some((x) => /NEU: vivodepot\.html\|fremdWertProbe/.test(x)));
});

test('[Textknoten·Quelldatei·Rot-Beweis] eine Verkettung in einer Quelldatei ist rot; `escaped` gilt nur mit seiner Definition', () => {
  const neu = (texte) => W.vergleichen(W.zaehlen(W.messen(REPO, W.DATEIEN, texte)), GRUNDLINIE);
  const f = neu(textsWithPlanted('formats/fhir-ips.js', "function added(v) { return '<li>' + v.name; }"));
  assert.equal(f.length, 1, f.join('\n'));
  assert.ok(f[0].startsWith('NEU: formats/fhir-ips.js|v.name'), f[0]);
  const andere = neu(textsWithPlanted('formats/vcard.js', "function added(escaped, v) { return '<li>' + escaped(v); }"));
  assert.ok(andere.some((x) => x.startsWith('NEU: formats/vcard.js|escaped(v)')), andere.join('\n'));
  const { ESCAPED, definesEscaped } = require('../tools/lib/source-files.js');
  assert.equal(new Function(ESCAPED + ' return escaped;')()('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(definesEscaped(sourceTexts()['formats/fhir-ips.js']), true);
  for (const code of ['function escaped(x) { return x; }', 'function added(escaped, v) { return v; }', 'const added = (escaped) => 1;', 'const escaped = String;']) {
    assert.equal(definesEscaped('  ' + ESCAPED + '\n  ' + code), false, code);
  }
  // Ein Parameter dieses Namens in der Datei mit der Definition verdeckt sie: dort gilt dann nichts mehr als maskiert.
  const verdeckt = neu(textsWithPlanted('formats/fhir-ips.js', "function added(escaped, v) { return '<li>' + escaped(v); }"));
  assert.ok(verdeckt.some((x) => x.startsWith('NEU: formats/fhir-ips.js|escaped(v)')), verdeckt.join('\n'));
});

test('[Textknoten·Rot-Beweis] ein neuer HTML-Bauer zählt mit — eine Namensregel ließe ihn still durch', () => {
  assert.ok(mitZusatz("h += '<div>' + fremdeZeileProbeHTML(x) + '</div>';").some((x) => /NEU: vivodepot\.html\|fremdeZeileProbeHTML\(x\)/.test(x)));
});

test('[Textknoten·Gegenprobe] maskiert oder als Textsatz-Wert bleibt grün', () => {
  assert.deepEqual(mitZusatz("h += '<li>' + escapeHTML(fremdWertProbe) + '</li>';"), []);
  assert.deepEqual(mitZusatz("h += '<li>' + STRINGS.leerZustandProbe + '</li>';"), []);
});

test('[Textknoten·Rot-Beweis] eine verschwundene Stelle ist rot — die Grundlinie wird nachgezogen', () => {
  const k = Object.keys(GRUNDLINIE).find((x) => x.startsWith('vivodepot.html|'));
  const weniger = Object.assign({}, GRUNDLINIE, { [k]: GRUNDLINIE[k] + 1 });
  assert.ok(W.vergleichen(W.zaehlen(W.messen(REPO, W.DATEIEN)), weniger).some((x) => x.startsWith('VERSCHWUNDEN: ' + k)));
});
