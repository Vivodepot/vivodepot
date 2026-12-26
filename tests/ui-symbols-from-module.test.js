'use strict';
/* Symbols, characters used as symbols and placement distances live in the appearance modules, not in the core (23.12.2026).
   The core, the reading app and the studio keep the names and the drawing. This probe checks the shipped files against the
   modules: every name the scripts use exists, no shape and no such character is left in the scripts, a foreign module changes
   the picture without touching the core, and unsafe shapes never reach the page.
   Rot-Beweis: the cases named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const present = (p) => fs.existsSync(path.join(REPO, p));
const PAIRS = [
  { page: 'vivodepot.html', module: 'tools/erscheinung/erscheinungsbild-heute-modul.json', sections: (m) => m },
  { page: 'vivodepot-lesen.html', module: 'tools/lese-erscheinungsbild-modul.json', sections: (m) => m.werte },
  { page: 'vivodepot-studio.html', module: 'tools/erscheinung/erscheinungsbild-studio-modul.json', sections: (m) => m },
].filter((p) => present(p.page) && present(p.module));

// Scripts and markup without comments; good enough for characters and shapes, which never contain comment marks.
const code = (html) => html.replace(/<!--[^]*?-->/g, '').replace(/(^|[\s;{}(,])\/\*[^]*?\*\//g, '$1').replace(/(^|[^:"'\\])\/\/[^\n]*/gm, '$1');
const GLYPHS = /[\u2190-\u2193\u2197\u2713\u2715\u270E\u25BE\u25CB\u2610-\u2612]/;

function leftovers(html) {
  const found = [];
  code(html).split('\n').forEach((line) => {
    // The PDF writer draws checkboxes itself and reads the standard characters from any text; it names them by number.
    // `ohneRegel` joins a path for the check report of a format module (key, not a symbol).
    if (GLYPHS.test(line) && !/ohneRegel\.add\(/.test(line)) found.push('glyph: ' + line.trim().slice(0, 90));
    if (/<path d="[Mm][^"]*"\s*\/?>/.test(line) && !/logo|sig-|<symbol|<use/.test(line)) found.push('shape: ' + line.trim().slice(0, 90));
  });
  return found;
}
function missingNames(html, sections) {
  const src = code(html), miss = [];
  const need = (section, re) => { for (const m of src.matchAll(re)) if (!Object.prototype.hasOwnProperty.call(sections[section] || {}, m[1])) miss.push(section + ': ' + m[1]); };
  need('glyphs', /uiGlyph\('([A-Za-z]+)'\)/g);
  need('glyphs', /data-glyph="([A-Za-z]+)"/g);
  need('measures', /uiMeasure\('([A-Za-z]+)'\)/g);
  need('measures', /'(icon[A-Z][A-Za-z]*)'\)/g); need('measures', /uiWritingLine\('([A-Za-z]+)'\)/g);
  need('measures', /uiSizeAttrs\('([A-Za-z]+)', '[A-Za-z]+'\)/g); need('measures', /uiSizeAttrs\('[A-Za-z]+', '([A-Za-z]+)'\)/g);
  const shapes = { shapes: (sections.symbols || {}).shapes || {} };
  const needShape = (re) => { for (const m of src.matchAll(re)) if (!Object.prototype.hasOwnProperty.call(shapes.shapes, m[1])) miss.push('symbols: ' + m[1]); };
  needShape(/\bICONS\.([A-Za-z0-9]+)/g); needShape(/svgSymbol\('([A-Za-z]+)'/g); needShape(/uiSymbolHTML\('([A-Za-z]+)'/g); needShape(/data-symbol="([A-Za-z]+)"/g);
  return miss;
}

for (const pair of PAIRS) {
  test('[Symbols] ' + pair.page + ': no shape and no symbol character in the page, every name is in the module', () => {
    const html = read(pair.page), sections = pair.sections(JSON.parse(read(pair.module)));
    assert.deepEqual(leftovers(html), []);
    assert.deepEqual(missingNames(html, sections), []);
  });
}

const fixedSizes = (html) => [...code(html).matchAll(/<svg [^>]*data-symbol[^>]* (?:width|height)=|\b(?:width|height): *'[0-9]+'/g)].map((m) => m[0]);
test('[Symbols] the studio gives symbols and QR images no size; the style sheet of the appearance module carries the same sizes', () => {
  const html = read('vivodepot-studio.html'), css = Object.values(JSON.parse(read('tools/erscheinung/erscheinungsbild-studio-modul.json')).stil).join('\n');
  assert.deepEqual(fixedSizes(html), []);
  assert.equal(fixedSizes(html.replace('<svg data-symbol="tileNew">', '<svg data-symbol="tileNew" width="26" height="26">')).length, 1, 'red proof');
  for (const rule of ['.kachel-icon > svg[data-symbol] { width: 26px; height: 26px; }', '.ek-glyph > svg[data-symbol] { width: 18px; height: 18px; }',
    '.knopf-reihe > .anfrage-qr-bild { width: 240px; }', '.ns-qr { display: block; width: 168px; height: 168px;']) assert.ok(css.includes(rule), rule);
  // Every symbol in the markup stands in one of the two boxes that give the size.
  const boxed = html.match(/<span class="(?:kachel-icon|ek-glyph)" aria-hidden="true"><svg data-symbol="/g) || [];
  assert.equal(boxed.length, (code(html).match(/<svg data-symbol="[A-Za-z]+">/g) || []).length);
});

test('[Symbols · red proof] a character, a shape and an unknown name are found', () => {
  assert.equal(leftovers("x.textContent = '\u2713';").length, 1);
  assert.equal(leftovers('<svg><path d="M1 2h3"/></svg>').length, 1);
  assert.deepEqual(missingNames("uiGlyph('nope'); svgIcon(ICONS.nope); uiMeasure('nope')", { glyphs: {}, symbols: { shapes: {} }, measures: {} }), ['glyphs: nope', 'measures: nope', 'symbols: nope']);
});

const HEUTE = JSON.parse(read('tools/erscheinung/erscheinungsbild-heute-modul.json'));   // part of the public cut as well
const copy = (o) => JSON.parse(JSON.stringify(o));

test('[Symbols] the markup of a symbol is the one from before the move, byte by byte', () => {
  const { V } = ladeKern();
  assert.equal(V.svgIcon(V.ICONS.x, 'iconText'), '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
    + 'stroke-linecap="round" stroke-linejoin="round">' + HEUTE.symbols.shapes.x + '</svg>');
  assert.match(V.svgIcon(V.ICONS.lock), / width="18" height="18" /);
  assert.equal(V.uiGlyph('close'), '\u00d7');
});

test('[Symbols] a foreign module brings its own drawing, line width and characters; unsafe shapes are dropped', () => {
  const m = copy(HEUTE);
  m.symbols.frame.stroke = 1.5; m.symbols.shapes.lock = '<circle cx="12" cy="12" r="9"/>';
  m.symbols.shapes.user = '<path d="M1 1" onload="x()"/>'; m.symbols.shapes.search = '<script>x</script>';
  m.glyphs.check = '\u2714';
  const { V } = ladeKern({ erscheinungsbildModul: m });
  assert.match(V.svgIcon(V.ICONS.lock, 'iconNote'), /stroke-width="1\.5".*<circle cx="12" cy="12" r="9"\/><\/svg>$/);
  assert.equal(V.uiGlyph('check'), '\u2714');
  assert.equal(V.ICONS.user, undefined, 'an attribute outside geometry');
  assert.equal(V.ICONS.search, undefined, 'an element outside the basic shapes');
  assert.equal(V.svgIcon(V.ICONS.user, 'iconNote'), '', 'nothing is drawn for a dropped shape');
});

test('[Symbols] in a right-to-left document the drawing named under `mirrored` takes over; the core holds no drawing for it', () => {
  const { chevronRight, chevronLeft, x } = HEUTE.symbols.shapes;
  assert.equal(HEUTE.symbols.mirrored.chevronRight, 'chevronLeft');
  const { V, document } = ladeKern();
  const drawn = (shape) => V.svgIcon(shape, 'iconText');
  assert.ok(drawn(chevronRight).includes(chevronRight));
  document.documentElement.dir = 'rtl';
  assert.ok(drawn(chevronRight).includes(chevronLeft) && !drawn(chevronRight).includes(chevronRight));
  assert.ok(drawn(x).includes(x), 'a symbol without a counterpart stays');
  assert.doesNotMatch(read('vivodepot.html'), /matrix\(-1/);
});

test('[Symbols] a path and the buttons that lead on and back take their character from the module, turned in a right-to-left document', () => {
  const { V, document } = ladeKern({ zusatzBindungen: ['uiPath'] });
  assert.equal(V.__zusatz.uiPath(['A', 'B', 'C']), 'A \u203A B \u203A C');
  assert.deepEqual([V.uiGlyph('previous'), V.uiGlyph('next')], ['\u2039', '\u203A']);
  document.documentElement.dir = 'rtl';
  assert.equal(V.__zusatz.uiPath(['A', 'B']), 'A \u2039 B');
  assert.deepEqual([V.uiGlyph('previous'), V.uiGlyph('next')], ['\u203A', '\u2039']);
  // Red proof: no page writes the character itself (comments and the character table of the PDF aside).
  const own = (text) => text.split('\n').filter((z) => /^(?!\s*(?:\/\/|\/\*|\*|„))[^/]*'[^'\n]*[\u2039\u203A][^'\n]*'/.test(z));
  assert.equal(own("  a.textContent = '\u2039';\n  // '\u203A'\n  h = x + ' \u203A</button>';").length, 2);
  for (const page of PAIRS.map((p) => p.page)) assert.deepEqual(own(read(page)), [], page);
});

/* A shape goes into the page as markup. Each page has its own copy of the check, so each copy is tried. */
const HARMFUL = Object.freeze(['<script>x()</script>', '<path d="M1 1" onload="x()"/>', '<path onload="x()" d="M1 1"/>', '<path d="M1 1"/><img src="x" onerror="x()"/>',
  '<path d="M1 1"/><script>x()</script>', '<path d="M1 1"/>\n<svg onload="x()"/>', '<path d="M1 1"><set attributeName="href" to="x"/></path>', '<path d="M1 1"/>\u2028<b>',
  '<use href="#a"/>', '<image href="x"/>', '<foreignObject/>', '<a href="x"/>', '<style/>', '<path style="x" d="M1 1"/>', '<path d="url(#x)"/>', '<path d="&quot; onload="/>',
  "<path d='M1 1'/>", '<path/onload=x() d="M1 1"/>', '<g><path d="M1 1"/></g>', '<path d="M1 1">']);
for (const pair of PAIRS) {
  test('[Symbols] ' + pair.page + ': no harmful shape passes the check of the page', () => {
    const own = /^const UI_SHAPE_FORM = \/(.*)\/;$/m.exec(read(pair.page));
    assert.ok(own, 'the page has the check');
    const form = new RegExp(own[1]);
    assert.equal(form.test('<path d="M1 1"/><circle cx="1" cy="1" r="1"/>'), true, 'precondition: a harmless shape passes');
    assert.deepEqual(HARMFUL.filter((shape) => form.test(shape)), []);
  });
}

test('[Symbols] harmful shapes and frame values of a foreign module never become markup', () => {
  const m = copy(HEUTE), names = Object.keys(m.symbols.shapes), quote = '"><img src=x onerror=x()>';
  HARMFUL.forEach((shape, i) => { m.symbols.shapes[names[i]] = shape; });
  Object.assign(m.symbols.shapes, { lock: '<path d="M1 1"/>', commandKey: '<path d="M2 2"/>', list: ['<path d="M1 1"/>'] });
  m.symbols.frame = { grid: quote, stroke: quote, cap: quote, join: quote, size: quote };
  m.symbols.frames = { commandKey: { stroke: quote } };
  const { V } = ladeKern({ erscheinungsbildModul: m });
  assert.deepEqual(Object.values(V.ICONS).filter((shape) => HARMFUL.includes(shape) || typeof shape !== 'string'), []);
  for (const markup of [V.svgIcon(V.ICONS.lock), V.svgSymbol('commandKey', 'x', 'iconKey')]) {
    assert.match(markup, /<path d="M[12] [12]"\/><\/svg>$/, 'precondition: the symbol is drawn');
    assert.doesNotMatch(markup, /<img|<script/);
    assert.equal((markup.match(/</g) || []).length, 3, 'only svg, path and the end of svg');
  }
});

test('[Symbols] a picture of several shapes comes from the module; an unsafe or incomplete one is not drawn', () => {
  const picture = (change) => { const m = copy(HEUTE); change(m.symbols.pictures.subDepotStages); return ladeKern({ erscheinungsbildModul: m }).V.subKonzeptGrafikSVG(); };
  const plain = picture(() => {});
  assert.match(plain, /^<svg class="sub-konzept-grafik" viewBox="0 0 760 124" aria-hidden="true" focusable="false"><g /);
  assert.equal((plain.match(/<g transform=/g) || []).length, HEUTE.symbols.pictures.subDepotStages.places.length);
  assert.match(picture((p) => { p.shapes.depot = '<circle cx="1" cy="1" r="9" fill="var(--ink)"/>'; }), /<circle cx="1" cy="1" r="9" fill="var\(--ink\)"\/>/, 'another module draws another picture');
  const quote = '"><img src=x onerror=x()>';
  for (const shape of [...HARMFUL, '<path fill="url(#x)" d="M1 1"/>', '<path fill="var(--a);x" d="M1 1"/>', '<path stroke="red" d="M1 1"/>']) assert.equal(picture((p) => { p.shapes.depot = shape; }), '', shape);
  for (const change of [(p) => { p.width = quote; }, (p) => { p.places[0].transform = quote; }, (p) => { p.places[0].transform = 'url(#x)'; }, (p) => { p.places[0].shape = 'constructor'; }, (p) => { p.places = null; }]) assert.equal(picture(change), '');
  assert.equal(picture((p) => { p.places[0].opacity = quote; }).includes('<img'), false);
});

test('[Symbols] the mark of a sensitive line is never empty: no build without its character, words without a valid appearance', () => {
  const mark = (change) => { const m = copy(HEUTE); change(m); const { V } = ladeKern({ erscheinungsbildModul: m }); return [/>([^<]*)<\/span>/.exec(V._blattDruckMarkerHTML())[1], V.STRINGS.situationSensibel]; };
  assert.equal(mark(() => {})[0], HEUTE.glyphs.sensitive);
  const P = require('../tools/lib/produkt-text-erzeugen.js'), VP = require('../tools/lib/vier-produkte.js');
  const files = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de'));
  const check = (change) => () => P._inhaltModulePruefen(read('vivodepot.html'), files.map((p) => {
    const roh = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (roh.modulTyp === 'erscheinungsbild') change(roh);
    return P._unsigniertesModulKlassifizieren(roh, path.basename(p));
  }), 'vivodepot.html');
  assert.doesNotThrow(check(() => {}));
  for (const change of [(m) => { delete m.glyphs.sensitive; }, (m) => { m.glyphs.sensitive = ' '; }, (m) => { m.glyphs.sensitive = 7; }, (m) => { m.glyphs.sensitive = m.glyphs.check; }, (m) => { delete m.glyphs; }]) {
    assert.throws(check(change), /glyphs\.sensitive/);
  }
  const [shown, words] = mark((m) => { m.basis = {}; });
  assert.ok(words.trim() && shown === words, 'an invalid appearance leaves the words: ' + shown);
});

test('[Symbols] the boxes of a printed declaration do not depend on the appearance', () => {
  const line = (V, w) => V.MODUL_BLOCK_HANDLER.auswahlPaar({ feldId: 'a', text: 'T' }, { texte: { answers: { ja: 'ja', nein: 'nein' } }, d: { a: w } })[0]
    + V.MODUL_BLOCK_HANDLER.auswahlPaarGruppe({ punkte: [{ feldId: 'a', text: 'P' }] }, { texte: { answers: { ja: 'ja', nein: 'nein' } }, d: { a: w } })[0];
  const yes = 'T  \u2612 ja  \u2610 neinP  \u2612 ja  \u2610 nein', no = 'T  \u2610 ja  \u2612 neinP  \u2610 ja  \u2612 nein';
  const swapped = copy(HEUTE); Object.assign(swapped.glyphs, { boxEmpty: '\u2612', boxCrossed: '\u2610' });
  const invalid = copy(HEUTE); invalid.basis = {};
  for (const m of [HEUTE, swapped, invalid]) {
    const { V } = ladeKern({ erscheinungsbildModul: m });
    assert.equal(line(V, 'ja'), yes); assert.equal(line(V, 'nein'), no);
  }
});

/* Characters that state something in a document (box, check, cross, direction) never come from the appearance module. The places that write
   documents: the block handlers of the core and the head, sections and lines of the reports of the studio. */
const documentParts = (page, text) => (page === 'vivodepot-studio.html'
  ? [...text.matchAll(/\b(?:kopf|abschnitte|zeilen): .*$/gm)].map((m) => m[0])
  : [text.slice(text.indexOf('const MODUL_BLOCK_HANDLER = {'), text.indexOf('\n};\n', text.indexOf('const MODUL_BLOCK_HANDLER = {')))]);
const fromAppearance = (page, text) => documentParts(page, text).filter((part) => /\b(?:uiGlyph|svgIcon|svgSymbol|uiSymbolHTML)\(/.test(part)).length;
test('[Symbols] no document of the core or the studio takes a stating character from the appearance; red proof with the old lines', () => {
  const core = read('vivodepot.html'), studio = read('vivodepot-studio.html');
  assert.ok(documentParts('vivodepot.html', core)[0].includes('auswahlPaarGruppe') && documentParts('vivodepot-studio.html', studio).length > 3, 'precondition: the places are found');
  assert.deepEqual([fromAppearance('vivodepot.html', core), fromAppearance('vivodepot-studio.html', studio)], [0, 0]);
  assert.equal(fromAppearance('vivodepot.html', core.replace("_documentBox(w === 'ja')", "uiGlyph('boxCrossed')")), 1);
  assert.equal(fromAppearance('vivodepot-studio.html', studio.replace('kopf: [_documentDirection(st.quelleSprache, st.ziel)]', "kopf: [st.quelleSprache + uiGlyph('to') + st.ziel]")), 1);
});

test('[Symbols] the check at the end of a status text and the arrow between two languages stand in the texts, not in the core', () => {
  const { V } = ladeKern({ zusatzBindungen: ['_withoutTrailingSymbol'] });
  const cut = V.__zusatz._withoutTrailingSymbol;
  assert.equal(cut('Auf diesem Ger\u00e4t aktuell \u2713'), 'Auf diesem Ger\u00e4t aktuell');
  assert.equal(cut('Up to date \u2714 '), 'Up to date', 'another module may use another check');
  for (const text of ['Ready.', 'Is it saved?', 'a \u2713 b', '100 %', '']) assert.equal(cut(text), text);
  const { ladeGenerator } = require('./load-generator.js');
  const { sandbox } = ladeGenerator();
  assert.equal(sandbox._documentDirection('de', 'fr'), 'de \u2192 fr');
});

test('[Symbols · build] a text of a module cannot end the script of the product', () => {
  const { produktTextErzeugen } = require('../tools/lib/produkt-text-erzeugen.js');
  const VP = require('../tools/lib/vier-produkte.js');
  const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
  const core = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));
  const build = (change) => {
    const module = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
    change(module.find((m) => m.roh.modulTyp === 'erscheinungsbild').roh.symbols.shapes);
    const r = produktTextErzeugen(core, { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: module });
    return typeof r === 'string' ? r : r.text;
  };
  const ends = (text) => (text.match(/<\/script/gi) || []).length;
  const plain = build(() => {}), harmful = build((shapes) => { shapes.lock = '<path d="M1 1"/></script><script>x()</script><!--'; });
  assert.ok(ends(plain) > 5 && harmful !== plain, 'precondition: the product is built');
  assert.equal(ends(harmful), ends(plain));
  assert.ok(harmful.includes('\\u003c/script>'), 'the text stays in the module, written differently');
});
