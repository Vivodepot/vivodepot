'use strict';
/* Window widths, QR cell size and the other fixed measures of the pages come from the appearance module (23.12.2026).
   1. No page names a window width; the widths in the module are those of tools/erscheinung/definition.json and of the style sheet.
   2. Every QR image takes its cell size from the module, and the sizes are the ones from before: 4 px per module, in the Studio 8 for
      links and the poster, 4 for a part of a series, 6 for the checking data. Stored and printed images keep their size.
   3. Symbol sizes, the size of the logo and of the sign of a standard, and the lines to write on are named in the core and given by the module
      (24.12.2026); no page passes a number, and every size and every line is the one from before.
   Without the measure, or with one below the floor of 4 px per module, the QR code is drawn at the floor and keeps its quiet zone.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { ladeKern } = require('./load-kern.js');
const { kernBibliotheken } = require('../tools/lib/feldregister-sssom.js');
const { breakpointMeasures, abschnitteBauen, STUDIO_SECTION_SOURCES } = require('../tools/erscheinungsbild-modul.js');

const REPO = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
const PAGES = ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html'];
const widthsIn = (text) => [...text.matchAll(/\((?:min|max)-width: ?\d+px\)/g)].map((m) => m[0]);
const cellNumbers = (text) => [...text.matchAll(/\.createDataURL\((\d+)/g)].map((m) => m[0]);

test('[Measures] no page names a window width or a cell size of a QR image', () => {
  for (const p of PAGES) {
    assert.deepEqual(widthsIn(read(p)), [], p);
    assert.deepEqual(cellNumbers(read(p)), [], p);
  }
});
test('[Measures · red proof] a width and a cell size in a page are found', () => {
  assert.equal(widthsIn("window.matchMedia('(max-width:767px)')").length, 1);
  assert.equal(cellNumbers('q.createDataURL(4, qrRandPx(4))').length, 1);
});

test('[Measures] the widths of the modules are those of the definition, and the style sheets change there', () => {
  const b = breakpointMeasures();
  assert.ok(b.narrowTo > 0 && b.wideFrom === b.narrowTo + 1 && b.threeColumnsFrom > b.wideFrom);
  for (const m of [abschnitteBauen().measures, abschnitteBauen('erscheinungsbild-studio').measures, JSON.parse(read('tools/lese-erscheinungsbild-modul.json')).werte.measures]) {
    for (const [name, px] of Object.entries(b)) assert.equal(m[name], px, name);
  }
  const reader = JSON.parse(read('tools/lese-erscheinungsbild-modul.json'));
  assert.ok(reader.stil.join('\n').includes('max-width: ' + reader.werte.measures.menuTo + 'px'), 'the reader menu starts where its style sheet changes');
});

test('[Measures · QR] the cell sizes are the ones from before', () => {
  const studio = JSON.parse(fs.readFileSync(STUDIO_SECTION_SOURCES.measures, 'utf8'));
  assert.deepEqual([abschnitteBauen().measures.qrCell, abschnitteBauen().measures.qrCellCard], [4, 5]);
  assert.equal(JSON.parse(read('tools/lese-erscheinungsbild-modul.json')).werte.measures.qrCell, 4);
  assert.deepEqual([studio.qrCell, studio.qrCellPart, studio.qrCellCheck], [8, 4, 6]);
});

const widthOf = (gif) => Buffer.from(gif.split(',')[1], 'base64').readUInt16LE(6);
test('[Measures · QR] the image has the cell size of the module and four modules of quiet zone', () => {
  const { V } = ladeKern();
  const qr = kernBibliotheken().qrcode(0, 'M'); qr.addData('https://vivodepot.example/a'); qr.make();
  const modules = qr.getModuleCount() + 8, m = V.ERSCHEINUNGSBILD.measures;
  assert.equal(widthOf(V.qrImageAddress(qr)), modules * m.qrCell);
});
test('[Measures · QR · red proof] without the measure the code is still drawn, with its quiet zone', () => {
  const { V } = ladeKern({ ohneErscheinungsbild: true });
  const qr = kernBibliotheken().qrcode(0, 'M'); qr.addData('https://vivodepot.example/a'); qr.make();
  assert.equal(V.qrCell(), 4);
  assert.equal(widthOf(V.qrImageAddress(qr)), (qr.getModuleCount() + 8) * 4);
  assert.equal(V.uiWidthUpTo('narrowTo'), false);
});

test('[Measures · QR] no module brings a QR image below 4 px per module, in the core, the reader and the Studio', () => {
  for (const p of PAGES) {
    const source = /const QR_CELL_MIN = [^\n]*\nfunction qrCell\([^\n]*/.exec(read(p));
    assert.ok(source, p);
    const cellFor = (px, text = source[0]) => new Function('uiMeasure', text + '\nreturn qrCell();')(() => px);
    assert.deepEqual([0, 0.4, 0.6, 1, 2, 3.4, -5].map((px) => cellFor(px)), [4, 4, 4, 4, 4, 4, 4], p);
    assert.deepEqual([4, 5, 6, 8].map((px) => cellFor(px)), [4, 5, 6, 8], p);
    // Red proof: with a floor of 0 the size of 0.6 would be one pixel per module.
    assert.equal(cellFor(0.6, source[0].replace('QR_CELL_MIN = 4', 'QR_CELL_MIN = 0')), 1, p);
  }
});
test('[Measures · QR] the images on the screen have the size from before; no call in the core names a number', () => {
  const { V } = ladeKern();
  const qr = kernBibliotheken().qrcode(0, 'M'); qr.addData('https://vivodepot.example/a'); qr.make();
  const width = (name) => Number(/width="(\d+)"/.exec(V.qrBildTag(qr, name, 'x'))[1]), modules = qr.getModuleCount() + 8;
  assert.deepEqual([width('qrCell'), width('qrCellCard')], [modules * 4, modules * 5]);
  const calls = [...read('vivodepot.html').matchAll(/\bqrBildTag\((?!qr, mass,)\w+, ([^,]+), /g)].map((m) => m[1]).sort();
  assert.deepEqual(calls, ["'qrCell'", "'qrCell'", "'qrCell'", "'qrCellCard'"]);
});
const KERN = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(REPO, 'vivodepot.html')));
const build = (change) => {
  const module = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
  change(module.find((m) => m.roh.modulTyp === 'erscheinungsbild').roh);
  return P.produktTextErzeugen(KERN, { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: module });
};
test('[Measures · QR · build] no product is built when the appearance lacks the size of a QR image', () => {
  assert.doesNotThrow(() => build(() => {}));
  for (const f of [(m) => { delete m.measures.qrCellCard; }, (m) => { m.measures.qrCell = 0; }, (m) => { m.measures.qrCell = 0.6; }, (m) => { m.measures.qrCell = 1; }, (m) => { m.measures.qrCellCard = 2; }, (m) => { delete m.measures; }]) assert.throws(() => build(f), /lacks the size of a QR image/);
});

const numberedSizes = (text) => [...text.matchAll(/\b(?:svgIcon|icon|svgSymbol)\((?:[^()\n]|\([^()\n]*\))*, *\d+\)/g), ...text.matchAll(/\bwidth="\d+"/g), ...text.matchAll(/_{4,}/g)].map((m) => m[0]);
test('[Measures · Symbols] no page passes a number as a size or draws a line of its own', () => {
  for (const p of ['vivodepot.html', 'vivodepot-lesen.html']) assert.deepEqual(numberedSizes(read(p)), [], p);
});
test('[Measures · Symbols · red proof] a number as a size, a fixed width and a drawn line are found', () => {
  assert.equal(numberedSizes("svgIcon(ICONS.lock, 16); icon(s.icon || 'star', 24); icon(f(x), 18)").length, 3);
  assert.equal(numberedSizes('<img width="28" height="28"><p>______</p>').length, 2);
});
test('[Measures · Symbols] the sizes and the lines are the ones from before', () => {
  const { V } = ladeKern();
  const size = (name) => Number(/ width="(\d+)" /.exec(V.svgIcon(V.ICONS.lock, name))[1]);
  const names = ['iconKey', 'iconPlace', 'iconNote', 'iconLanguage', 'iconText', 'iconButton', 'iconRow', 'iconPhoto', 'iconHeading', 'iconAdd'];
  assert.deepEqual(names.map(size), [12, 13, 14, 15, 16, 18, 20, 22, 24, 26]);
  assert.equal(size(undefined), 18);
  assert.equal(V.uiSizeAttrs('brandMark', 'brandMark'), ' width="28" height="28"');
  assert.equal(V.uiSizeAttrs('standardSignWidth', 'standardSignHeight'), ' width="85" height="40"');
  assert.deepEqual(['writingLineFull', 'writingLinePlace', 'writingLineName'].map((n) => V.uiWritingLine(n)), ['_'.repeat(62), '_'.repeat(46), '_'.repeat(44)]);
});
test('[Measures · Symbols] a foreign module brings its own sizes and its own line; its character never becomes markup', () => {
  const m = JSON.parse(read('tools/erscheinung/erscheinungsbild-heute-modul.json'));
  Object.assign(m.measures, { iconText: 19, brandMark: 40, writingLineName: 3 });
  m.glyphs.writingLine = '<';
  const { V } = ladeKern({ erscheinungsbildModul: m });
  assert.match(V.svgIcon(V.ICONS.lock, 'iconText'), / width="19" height="19" /);
  assert.equal(V.uiSizeAttrs('brandMark', 'brandMark'), ' width="40" height="40"');
  const sheet = V.dokSignaturHTML({ unterschriftZeilen: ['X'] });
  assert.ok(sheet.includes('X:&nbsp; &lt;&lt;&lt;</p>'), sheet);
});
test('[Measures · Symbols · build] no product is built when the appearance lacks a size or the line to write on', () => {
  for (const f of [(m) => { delete m.measures.iconText; }, (m) => { m.measures.iconHeading = 0; }, (m) => { delete m.measures.brandMark; }, (m) => { delete m.measures.standardSignHeight; }, (m) => { delete m.measures.writingLineName; }]) assert.throws(() => build(f), /lacks measures/);
  assert.throws(() => build((m) => { delete m.glyphs.writingLine; }), /lacks the line to write on/);
  for (const n of ['previous', 'next']) assert.throws(() => build((m) => { delete m.glyphs[n]; }), new RegExp('lacks characters \\(glyphs: ' + n));
  for (const n of ['breitenzeichen', 'kaestchenBreite']) assert.throws(() => build((m) => { delete m.pdf.schrift[n]; }), new RegExp('pdf\\.schrift\\.' + n));
});
test('[Measures · Accent] the share of the accent colour in a text comes from the module; without it the text has the colour of text', () => {
  const shown = (change) => { const m = JSON.parse(read('tools/erscheinung/erscheinungsbild-heute-modul.json')); change(m.measures); return ladeKern({ erscheinungsbildModul: m }).V.subDepotAkzentStark('klematis'); };
  const mixed = (share) => new RegExp('^color-mix\\(in srgb, var\\(--[a-z-]+\\) ' + share + '%, var\\(--ink\\)\\)$');
  assert.match(shown(() => {}), mixed(45), 'the colour from before');
  assert.match(shown((m) => { m.accentShareInText = 60; }), mixed(60));
  assert.match(shown((m) => { m.accentShareInText = 150; }), mixed(100));
  assert.match(shown((m) => { delete m.accentShareInText; }), mixed(0), 'red proof: nothing in the core gives the 45');
});
