'use strict';
/* Befund QR-ZEICHEN-UEBER-FF-FALSCH (HOCH, 14.12.2026). Die eingebettete QR-Bibliothek (Skriptblock qrcode_VivodepotInline, in Kern,
   Lese-App und Studio byte-gleich) kodierte im Byte-Modus mit stringToBytesFuncs['default'] (charCodeAt & 0xff): jedes Zeichen über
   U+00FF kam falsch im QR an, etwa „€“, „ő“, Griechisch, Kyrillisch oder CJK. Abnahme: Der QR trägt UTF-8 im Byte-Modus mit
   ECI 26 (ISO/IEC 18004, ECI-Kennung 26 = UTF-8), ein unabhängiger Leser (jsQR) liest denselben Text zurück, in allen drei Anwendungen.
   Reiner ASCII-Text bleibt ohne ECI (gleicher QR wie bisher). */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const jsQR = require('jsqr');

const REPO = path.join(__dirname, '..', '..');   // tests/mit-modul/: braucht jsqr (devDependency), Schicht 2
const ANWENDUNGEN = ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html'];
const TEXT = '€ ő αβγ Жж 中 𠀋';

function qrAus(datei, umbau = (q) => q) {
  const html = umbau(mitBibliothekenLesen(path.join(REPO, datei)));
  const a = html.indexOf('<script id="qrcode_VivodepotInline">');
  assert.ok(a >= 0, datei + ': QR-Block gefunden');
  const b = html.indexOf('</script>', a);
  const kontext = vm.createContext({});
  vm.runInContext(html.slice(html.indexOf('>', a) + 1, b) + '\n;this.__qrcode = qrcode;', kontext);
  return kontext.__qrcode;
}

function lesen(qrcode, text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount(), rand = 4, s = 4, w = (n + 2 * rand) * s;
  const px = new Uint8ClampedArray(w * w * 4).fill(255);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!q.isDark(r, c)) continue;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const i = (((r + rand) * s + y) * w + (c + rand) * s + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = 0;
    }
  }
  const erg = jsQR(px, w, w);
  assert.ok(erg, 'jsQR liest den QR');
  return erg;
}

for (const datei of ANWENDUNGEN) {
  test('[QR·UTF-8·' + datei + '] Text mit Zeichen über U+00FF kommt unverändert zurück, mit ECI 26', () => {
    const erg = lesen(qrAus(datei), TEXT);
    assert.ok(erg.chunks.some((k) => k.type === 'eci' && k.assignmentNumber === 26), 'ECI 26 (UTF-8) im QR');
    assert.equal(Buffer.from(erg.binaryData).toString('utf8'), TEXT);
  });
  test('[QR·ASCII·' + datei + '] reiner ASCII-Text bleibt ohne ECI und unverändert', () => {
    const erg = lesen(qrAus(datei), 'https://vivodepot.de/#abc-123');
    assert.equal(erg.chunks.some((k) => k.type === 'eci'), false);
    assert.equal(erg.data, 'https://vivodepot.de/#abc-123');
  });
}

test('[QR·Gleich] der QR-Block ist in Kern, Lese-App und Studio byte-gleich (eine Stelle)', () => {
  const bloecke = ANWENDUNGEN.map((d) => {
    const html = mitBibliothekenLesen(path.join(REPO, d));
    const a = html.indexOf('<script id="qrcode_VivodepotInline">');
    return html.slice(a, html.indexOf('</script>', a));
  });
  assert.equal(bloecke[1], bloecke[0], 'Lese-App');
  assert.equal(bloecke[2], bloecke[0], 'Studio');
});

/* Rot-Beweis: derselbe Block mit der alten Kodierung (UTF-8-Weiche aus, also charCodeAt & 0xff ohne ECI) liefert über jsQR
   einen anderen Text und keinen ECI-Kopf. Die Probe oben fällt also, sobald der Fix fehlt. */
test('[QR·Rot-Beweis] ohne die UTF-8-Weiche kommt der Text verfälscht und ohne ECI zurück', () => {
  const WEICHE = 'var _utf8 = /[^\\x00-\\x7f]/.test(String(data));';
  const qrcode = qrAus('vivodepot.html', (html) => {
    assert.equal(html.split(WEICHE).length, 2, 'die Weiche steht genau einmal im Kern');
    return html.replace(WEICHE, 'var _utf8 = false;');
  });
  const erg = lesen(qrcode, TEXT);
  assert.equal(erg.chunks.some((k) => k.type === 'eci'), false, 'ohne Weiche kein ECI');
  assert.notEqual(Buffer.from(erg.binaryData).toString('utf8'), TEXT, 'ohne Weiche kommt der Text verfälscht an');
});
