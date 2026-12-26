'use strict';
/* Ruhezone und Beschreibung jedes QR-Bilds (Design-Prüfung 19.12.2026, Notfall-QR echt erzeugt).
   Die Bibliothek nimmt den Rand in Pixeln, nicht in Modulen: createImgTag(5, 8) gab 1,6 Module statt der vier aus ISO/IEC 18004.
   Jede QR-Ausgabe im Kern, im Studio und in der Lese-App rechnet ihren Rand aus QR_RUHEZONE_MODULE (Kern: qrRandPx; Studio und
   Lese-App: KERN_QR_TEILE.RUHEZONE_MODULE, erzeugt von tools/build-qr-teile.js). Ein QR-Bild auf dem Bildschirm trägt eine
   Beschreibung für Bildschirmleser, und die kommt aus dem Textsatz (STRINGS), nicht aus dem Kern. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { kernBibliotheken } = require('../tools/lib/feldregister-sssom.js');

const REPO = path.join(__dirname, '..');
const lesen = (d) => fs.readFileSync(path.join(REPO, d), 'utf8');
const OBERFLAECHEN = ['vivodepot.html', 'vivodepot-studio.html', 'vivodepot-lesen.html'];

/* Jeder Aufruf createImgTag/createDataURL/createSvgTag außerhalb der eingebetteten Bibliothek, dessen Rand-Argument nicht aus der
   Ruhezone gerechnet ist. Die Bibliothek selbst zählt nicht: ihre Definitionen (`_this.createX = function`) und ihre inneren
   Aufrufe, die die Argumente `cellSize, margin` nur weiterreichen. */
function randOhneRuhezone(text) {
  const funde = [];
  const re = /\.create(?:ImgTag|DataURL|SvgTag)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const args = m[1];
    if (/^cellSize, margin$/.test(args)) continue;
    if (!/qrRandPx\(|RUHEZONE_MODULE/.test(args)) funde.push(m[0]);
  }
  return funde;
}

test('[QR·Ruhezone] jede QR-Ausgabe aller Oberflächen rechnet ihren Rand aus der Ruhezone', () => {
  for (const d of OBERFLAECHEN) assert.deepEqual(randOhneRuhezone(lesen(d)), [], d);
  assert.match(lesen('vivodepot.html'), /\nconst QR_RUHEZONE_MODULE = 4;\n/);
  for (const d of ['vivodepot-studio.html', 'vivodepot-lesen.html']) assert.match(lesen(d), /RUHEZONE_MODULE: QR_RUHEZONE_MODULE/, d + ': über KERN_QR_TEILE');
});

test('[QR·Ruhezone·Rot-Beweis] ein Rand in Pixeln ohne Ruhezone fällt auf', () => {
  assert.deepEqual(randOhneRuhezone('const t = qr.createImgTag(5, 8);'), ['.createImgTag(5, 8)']);
  assert.deepEqual(randOhneRuhezone('x = q.createDataURL(4, 0);'), ['.createDataURL(4, 0)']);
  assert.deepEqual(randOhneRuhezone('x = q.createDataURL(4, qrRandPx(4));'), []);
});

test('[QR·Ruhezone] das Bild aus qrBildTag hat vier Module Rand und die Beschreibung aus dem Aufruf', () => {
  const { V } = ladeKern();
  const q = kernBibliotheken().qrcode(0, 'M'); q.addData('BEGIN:VCARD'); q.make();
  const n = q.getModuleCount();
  const tag = V.qrBildTag(q, 'qrCellCard', 'Notfallkontakte als QR-Code');
  assert.match(tag, new RegExp('width="' + ((n + 2 * V.QR_RUHEZONE_MODULE) * 5) + '"'), 'Breite = (Module + 2 × Ruhezone) × Zelle');
  assert.match(tag, /alt="Notfallkontakte als QR-Code"/);
  // Rot-Beweis: der frühere Aufruf gab nur 8 Pixel Rand.
  assert.doesNotMatch(q.createImgTag(5, 8), new RegExp('width="' + ((n + 8) * 5) + '"'));
});

test('[QR·Beschreibung] jedes QR-Bild des Kerns auf dem Bildschirm geht über qrBildTag, mit Text aus dem Textsatz', () => {
  const k = lesen('vivodepot.html');
  const tags = k.match(/\.createImgTag\(/g) || [];
  assert.equal(tags.length, 1, 'allein qrBildTag ruft createImgTag (die Bibliothek definiert es nur)');
  const aufrufe = [...k.matchAll(/(?<!function )qrBildTag\(\w+, '\w+', ([\w.]+)\)/g)].map((m) => m[1]);
  assert.equal(aufrufe.length, 4, 'Notfall, Vereinbarung, Empfänger-QR, QR-Teile');
  assert.equal(aufrufe.length, (k.match(/(?<!function )qrBildTag\(\w/g) || []).length, 'kein Aufruf in anderer Form');
  // Die Teile tragen ihre Nummer, ein Satz des Textsatzes mit den zwei Zahlen.
  assert.deepEqual(aufrufe.filter((a) => !/^STRINGS\.\w+$/.test(a)), ['nummer']);
  assert.match(k.slice(k.indexOf('function qrTeileBilderHTML('), k.indexOf("qrBildTag(qr, 'qrCell', nummer)")), /const nummer = satzMit\(STRINGS\.exportBereichQrTeilVon, /);
  assert.deepEqual(k.match(/qrBildTag\(\w+, \d+/g), null, 'keine feste Zellgröße im Kern');
});

test('[QR·Ruhezone] im PDF gezeichnete Module lassen vier Module Rand in der Fläche', () => {
  const { V } = ladeKern();
  const rects = [];
  const doc = { setFillColor() {}, rect(x, y, w) { rects.push({ x, y, w }); } };
  const module = Array.from({ length: 21 }, () => Array.from({ length: 21 }, () => true));
  V.pdfQrModuleZeichnen(doc, module, 10, 20, 29);
  const k = rects[0].w;
  assert.ok(Math.abs(k - 29 / (21 + 8)) < 1e-9, 'Modulgröße mit Ruhezone');
  assert.ok(Math.min(...rects.map((r) => r.x)) >= 10 + 4 * k - 1e-9 && Math.min(...rects.map((r) => r.y)) >= 20 + 4 * k - 1e-9, 'vier Module Rand links und oben');
  assert.ok(Math.max(...rects.map((r) => r.x + r.w)) <= 10 + 29 - 4 * k + 1e-9, 'vier Module Rand rechts');
});
