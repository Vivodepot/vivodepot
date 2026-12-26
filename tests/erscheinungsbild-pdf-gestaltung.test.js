'use strict';
/* Die Gestaltung der PDF und die festen Farben kommen aus dem Erscheinungsbild-Modul (Abschnitte `pdf`, `farbwerte`, `zeichen`), nicht
   aus dem Kern. Hier: jeder Name, nach dem der Kern fragt, steht in der Quelle; die gebauten Module tragen genau die Quellen; und ohne
   den Abschnitt entsteht das PDF trotzdem, schwarz und in einer Schriftgröße, die in die Zeilen passt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { abschnitteBauen, ZIEL_HEUTE, PROFIL_SALBEI_GLAS, PROFIL_DUMMY } = require('../tools/erscheinungsbild-modul.js');
const { erscheinungsbildRegelnLesen, _erscheinungsbildPruefen, _pdfMasseGefragt, _pdfPagesAsked, erscheinungsbildSchriftenVorBacken, _pdfMassePflicht } = require('../tools/lib/produkt-text-erzeugen.js');

const KERN = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(__dirname, '..', 'vivodepot.html'));
const QUELLE = abschnitteBauen();
const MODUL = JSON.parse(fs.readFileSync(PROFIL_DUMMY.ziel, 'utf8'));
const BINDUNGEN = ['drawCardSheet', 'drawDocumentSheet', 'pdfStufe', '_pdfFarbe', '_pdfGrad', 'pdfQrModuleZeichnen', 'situationPdfMeta',
  'pdfMarkeKopfZeichnen', 'pdfMarkeFussZeichnen', '_pdfTabelleZeichnen', '_pdfTabelleSpalten', '_titelDateinameBasis', '_pdfBlattMasse', 'withdrawalSheetModel', 'drawFlowSheet', '_pdfKaestchenMass', '_planBlattZeilen', '_planBlattPassen'];

const CARD_SHEET = require('../tools/inhalt-module/card-inhalt-modul.json').eintraege.sheet;
// Die Namen, nach denen der Kern fragt: je Abschnittsteil aus den Aufrufen gelesen.
function gefragt(text) {
  const n = { farben: new Set(), groessen: new Set(), linien: new Set(), stufen: new Set(), masse: new Set(), tabelle: new Set(), schrift: new Set(), farbwerte: new Set() };
  const alle = (re, teil, gruppe = 1) => { for (const m of text.matchAll(re)) n[teil].add(m[gruppe]); };
  alle(/_pdf(?:Farbe|PrimaerRgb|SekundaerRgb)\('(\w+)'\)/g, 'farben'); alle(/_pdf(?:Text|Fuell)Farbe\(doc, '(\w+)'\)/g, 'farben'); alle(/_pdfFlaeche\(doc, '(\w+)'/g, 'farben');
  alle(/_pdfStrich\(doc, '(\w+)'/g, 'farben'); alle(/_pdfStrich\(doc, [^,]+, '(\w+)'\)/g, 'linien'); alle(/\blinie\([^,]+, '(\w+)'\)/g, 'linien');
  alle(/_pdfGrad\(doc, '(\w+)'\)/g, 'groessen'); alle(/absatz\([^;]*?, '(?:bold|normal)', '(\w+)'/g, 'groessen');
  // The sheet of surfaces (_sheetSurfaces): type and colours under the names the card gives them.
  alle(/\btype\('(?:value|small|number|footer|title)', '(\w+)'/g, 'farben');
  if (text.includes('function _sheetSurfaces(')) { for (const x of Object.values(CARD_SHEET.sizes)) n.groessen.add(x); for (const x of Object.values(CARD_SHEET.colours)) n.farben.add(x); }
  alle(/_pdfMass\('masse', '(\w+)'\)/g, 'masse'); alle(/_pdfGestaltung\('tabelle', '(\w+)'\)/g, 'tabelle'); alle(/_pdfGestaltung\('schrift', '(\w+)'\)/g, 'schrift');
  alle(/pdfStufe\(doc, '(\w+)'\)/g, 'stufen'); alle(/_farbwert\('(\w+)'\)/g, 'farbwerte');
  return n;
}
function fehlende(text, quelle) {
  const n = gefragt(text), aus = [];
  for (const teil of ['farben', 'groessen', 'linien', 'stufen', 'masse', 'tabelle', 'schrift']) for (const name of n[teil]) if (!(name in quelle.pdf[teil])) aus.push('pdf.' + teil + '.' + name);
  for (const name of n.farbwerte) if (!(name in quelle.farbwerte)) aus.push('farbwerte.' + name);
  return aus;
}

test('[PDF·Gestaltung] jeder Name, nach dem der Kern fragt, steht in der Quelle des Moduls', () => {
  const n = gefragt(KERN);
  for (const [teil, mindestens] of [['farben', 10], ['groessen', 14], ['linien', 5], ['stufen', 6], ['masse', 3], ['tabelle', 1], ['schrift', 1], ['farbwerte', 8]]) assert.ok(n[teil].size >= mindestens, 'Positivkontrolle ' + teil + ': ' + [...n[teil]].join(', '));
  assert.deepEqual(fehlende(KERN, QUELLE), []);
});
/* Die Maße je Blatt (`pdf.masse.<gruppe>`, _pdfBlattMasse): jede gefragte Angabe steht in der Quelle, und keine Angabe steht dort, die niemand liest.
   `leseblatt` und `studioblatt` liest nicht der Kern, sondern die Lese-App (tests/lese-antwort-pdf.test.js) und das Studio (tests/studio-ausgabewege-questionnaire.test.js). */
// Dieselbe Liste, nach der der Bau abbricht (tools/lib/produkt-text-erzeugen.js); hier nur die Angaben der Gruppen.
const gefragteMasse = (text) => new Set(_pdfMasseGefragt(text, CARD_SHEET).filter((n) => n.includes('.')));
const NICHT_IM_KERN = ['leseblatt', 'studioblatt'];
const masseNamen = (masse) => Object.entries(masse).flatMap(([g, w]) => (w && typeof w === 'object' && !NICHT_IM_KERN.includes(g) ? Object.keys(w).map((n) => g + '.' + n) : []));
test('[PDF·Maße] die Maße jedes Blatts stehen in der Quelle, vollständig und ohne ungelesene', () => {
  const n = gefragteMasse(KERN);
  assert.ok(n.size >= 100, 'Positivkontrolle: ' + n.size);
  assert.deepEqual([...n].sort(), masseNamen(QUELLE.pdf.masse).sort());
});
test('[PDF·Maße·Rot-Beweis] eine Angabe, die in der Quelle fehlt, fällt auf', () => {
  const n = gefragteMasse("const XX = _pdfBlattMasse(doc, 'fuss'); XX.laenge('zeile'); XX.luft('fehlt');");
  assert.deepEqual([...n].filter((x) => !masseNamen(QUELLE.pdf.masse).includes(x)), ['fuss.fehlt']);
});
/* Page and unit of every document, and the signs the design sets: only from the module. */
test('[PDF·Page] every document of the core takes its page from the module; a missing or wrong entry stops the build', () => {
  const made = KERN.split('\n').filter((l) => /new window\.jspdf\.jsPDF\(/.test(l));
  assert.ok(made.length >= 12, 'control: ' + made.length);
  // The blank of a format module brings its own format; its places are in mm by definition.
  assert.deepEqual(made.filter((l) => !/jsPDF\(_pdfPage\((?:'\w+'|_CARD_SHEET\.page), '(?:pt|mm)'/.test(l)).map((l) => /format: (\S+),/.exec(l)[1]), ['kanal.blatt.format']);
  const build = (change, core = KERN) => () => { const m = JSON.parse(JSON.stringify(MODUL)); change(m.pdf); erscheinungsbildSchriftenVorBacken(core, [{ roh: m }]); };
  assert.doesNotThrow(build(() => {}));
  assert.throws(build((p) => { delete p.blatt; }), /nicht gebaut: pdf\.blatt\.notfallkarte, pdf\.blatt\.seite, pdf\.blatt\.widerruf$/);
  assert.throws(build((p) => { p.blatt.seite.einheit = 'cm'; }), /nicht gebaut: pdf\.blatt\.seite$/);
  // The measures of a page are written for one unit: another valid unit is wrong too.
  assert.throws(build((p) => { p.blatt.seite.einheit = 'mm'; p.blatt.notfallkarte.einheit = 'pt'; }), /nicht gebaut: pdf\.blatt\.notfallkarte, pdf\.blatt\.seite$/);
  assert.throws(build((p) => { p.blatt.notfallkarte.format = 'karte'; }), /nicht gebaut: pdf\.blatt\.notfallkarte$/);
  // Red proof: a core that does not ask lets the same module through.
  const mute = KERN.replaceAll("_pdfPage('", "_pdfPageOld('").replace('_pdfPage(_CARD_SHEET', '_pdfPageOld(_CARD_SHEET');
  assert.doesNotThrow(build((p) => { delete p.blatt; }, mute));
  // The unit stands in the call. Without one, with one a drawing is never written for, or with two for the same page nothing is built.
  const swap = (a, b) => { const x = KERN.replace(a, b); assert.notEqual(x, KERN, a); return x; };
  for (const [a, b, page] of [["_pdfPage('widerruf', 'mm', ", "_pdfPage('widerruf', ", 'widerruf'], ["_pdfPage('widerruf', 'mm', ", "_pdfPage('widerruf', 'cm', ", 'widerruf'],
    ["_pdfPage('seite', 'pt', ", "_pdfPage('seite', 'mm', ", 'seite'], ["_pdfPage(_CARD_SHEET.page, 'mm', ", '_pdfPage(_CARD_SHEET.page, ', 'notfallkarte']]) {
    assert.throws(build(() => {}, swap(a, b)), new RegExp('nicht gebaut: pdf\\.blatt\\.' + page + '$'), b);
  }
  assert.deepEqual(_pdfPagesAsked("_pdfPage('a', 'mm') _pdfPage('b', 'pt', f()) _pdfPage('b', 'mm') _pdfPage('c', f()) _pdfPage(_CARD_SHEET.page, 'mm')", { page: 'd' }), { a: 'mm', b: false, c: false, d: 'mm' });
});
test('[PDF·Card] the type and colours the card names must be in the appearance, otherwise nothing is built', () => {
  const build = (change, card = CARD_SHEET, core = KERN) => () => { const m = JSON.parse(JSON.stringify(MODUL)); change(m.pdf); _pdfMassePflicht(core, m, 'probe', card); };
  assert.doesNotThrow(build(() => {}));
  for (const n of Object.values(CARD_SHEET.sizes)) assert.throws(build((p) => { delete p.groessen[n]; }), new RegExp('nicht gebaut: pdf\\.groessen\\.' + n + '$'));
  for (const n of Object.values(CARD_SHEET.colours)) assert.throws(build((p) => { delete p.farben[n]; }), new RegExp('nicht gebaut: pdf\\.farben\\.' + n + '$'));
  const other = JSON.parse(JSON.stringify(CARD_SHEET)); other.sizes.small = 'unknown';
  assert.throws(build(() => {}, other), /nicht gebaut: pdf\.groessen\.unknown$/);
  assert.doesNotThrow(build(() => {}, other, KERN.replace('function _sheetSurfaces(', 'function _sheetOther(')), 'red proof: it hangs on the drawing in the core');
  // The format for a start without an appearance is the one the appearance has.
  const page = JSON.parse(JSON.stringify(CARD_SHEET)); page.format = 'a5';
  assert.throws(build(() => {}, page), /nicht gebaut: pdf\.blatt\.notfallkarte\.format \(card, sheet\.format\)$/);
  assert.doesNotThrow(build((p) => { p.blatt.notfallkarte.format = 'a5'; }, page));
  assert.doesNotThrow(build(() => {}, page, KERN.replace(', _CARD_SHEET.format)', ')')), 'red proof: a core that has no such format does not ask');
});
test('[PDF·Signs] bullet and separator are one character each that every PDF font has, otherwise nothing is built', () => {
  const build = (change) => () => { const m = JSON.parse(JSON.stringify(MODUL)); change(m.pdf.satzzeichen); erscheinungsbildSchriftenVorBacken(KERN, [{ roh: m }]); };
  assert.doesNotThrow(build((z) => { z.listenpunkt = '–'; }), 'another sign the fonts have is fine');
  for (const wrong of [undefined, '', '••', ' ', '\u00a0']) assert.throws(build((z) => { z.listenpunkt = wrong; }), /nicht gebaut: pdf\.satzzeichen\.listenpunkt$/, JSON.stringify(wrong));
  assert.throws(build((z) => { delete z.trenner; }), /nicht gebaut: pdf\.satzzeichen\.trenner$/);
  // Nothing that reads as a mark or an answer in front of a line.
  for (const mark of ['X', 'x', '0', '+', '\u2713', '\u2611', '\u2610', '\u25a1', '\u25a0']) assert.throws(build((z) => { z.listenpunkt = mark; }), /nicht gebaut: pdf\.satzzeichen\.listenpunkt$/, mark);
  const open = KERN.replace("const PDF_SIGNS = '", "const PDF_SIGNS = 'X"), m = JSON.parse(JSON.stringify(MODUL));
  assert.notEqual(open, KERN);
  m.pdf.satzzeichen.listenpunkt = 'X';
  assert.doesNotThrow(() => erscheinungsbildSchriftenVorBacken(open, [{ roh: m }]), 'red proof: it hangs on the list in the core');
  assert.throws(build((z) => { z.listenpunkt = '\u25aa'; }), /trägt ein Zeichen der Gestaltung nicht, nicht gebaut: pdf\.satzzeichen\.listenpunkt \(/);
  assert.ok(!/_sheetWrite\([^\n]*(?:\\u2022|•)/.test(KERN), 'the core has no bullet of its own');
});
test('[PDF·Letter case] the appearance says whether the mark is set in capitals, otherwise nothing is built', () => {
  const build = (change) => () => { const m = JSON.parse(JSON.stringify(MODUL)); change(m.pdf); _pdfMassePflicht(KERN, m, 'probe', CARD_SHEET); };
  assert.doesNotThrow(build((p) => { p.schreibung.wortmarke = 'wie-angegeben'; }));
  for (const wrong of [undefined, '', 'klein', true]) assert.throws(build((p) => { p.schreibung.wortmarke = wrong; }), /nicht gebaut: pdf\.schreibung\.wortmarke$/, String(wrong));
  assert.throws(build((p) => { delete p.schreibung; }), /nicht gebaut: pdf\.schreibung\.wortmarke$/);
  const words = (form) => {
    const m = JSON.parse(JSON.stringify(MODUL)); if (form === null) delete m.pdf.schreibung; else if (form) m.pdf.schreibung.wortmarke = form;
    const head = mitschrift('pt'); ladeKern({ erscheinungsbildModul: m, zusatzBindungen: BINDUNGEN }).V.__zusatz.pdfMarkeKopfZeichnen(head.doc, 51, 60, { marke: { name: 'Muster eG', logo: null } });
    return head.von('text').map(([t]) => t);
  };
  assert.deepEqual([words(), words('wie-angegeben'), words(null)], [['MUSTER EG'], ['Muster eG'], ['Muster eG']], 'our sheets stay as they are, another appearance decides otherwise, a loaded one without the entry leaves the name as written');
  assert.ok(!/marke\.name\.toUpperCase|urheberin\.marke\.toUpperCase/.test(KERN), 'the core has no letter case of its own');
});
test('[PDF·Signs] core, reading app, studio and schema have the same list and the same units', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), list = /\nconst PDF_SIGNS = '([^']+)';\n/;
  const pages = ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html'].map(read), defs = JSON.parse(read('docs/design-modul/erscheinungsbild-modul-schema.json'));
  const signs = list.exec(pages[0])[1];
  for (const p of pages) assert.equal(list.exec(p)[1], signs);
  const found = {};
  JSON.stringify(defs, (k, v) => { if (k === 'pdfSatzzeichen') found.signs = v.enum; if (v && v.leseblatt && v.leseblatt.allOf) found.units = Object.fromEntries(Object.entries(v).map(([n, d]) => [n, d.allOf[1].properties.einheit.const])); return v; });
  assert.equal(found.signs.join(''), signs);
  assert.deepEqual(found.units, Object.assign({}, ...pages.map((p) => _pdfPagesAsked(p, CARD_SHEET))));
  // At runtime a sign that is not on the list is not drawn, and a page without an entry keeps the unit of its measures.
  const { V } = ladeKern({ zusatzBindungen: ['_pdfPage'] });
  for (const [name, unit] of Object.entries(found.units)) assert.equal(V.__zusatz._pdfPage(name, unit).unit, unit, name);
  for (const unit of [undefined, 'cm', 'constructor']) assert.throws(() => V.__zusatz._pdfPage('seite', unit), /pdf-page-unit/, 'never the unit of the library');
});
test('[PDF·Page] the sheet of reading app and studio must lie on its page', () => {
  const build = (change) => () => { const m = JSON.parse(JSON.stringify(MODUL)); if (change) change(m.pdf); _pdfMassePflicht(fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8'), m, 'lesen'); };
  assert.doesNotThrow(build());
  for (const change of [(p) => { p.blatt.leseblatt.format = 'a5'; }, (p) => { p.masse.leseblatt.breite = 195; }, (p) => { p.masse.leseblatt.unten = 300; }, (p) => { p.blatt.leseblatt.einheit = 'pt'; }])
    assert.throws(build(change), /pdf\.blatt\.leseblatt$/);
});
test('[PDF·Page] every way to a delivered product asks for the parts of the PDF design', () => {
  const pages = require('../tools/lib/pages-erzeugnis.js'), broken = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pdf-design-')), 'modul.json');
  const m = JSON.parse(JSON.stringify(MODUL));
  m.pdf.satzzeichen.listenpunkt = 'X';
  fs.writeFileSync(broken, JSON.stringify(m));
  assert.throws(() => pages.geruestMitErscheinungsbild({ modulPfad: broken }), /pages weg-b.*pdf\.satzzeichen\.listenpunkt$/);
  for (const f of ['tools/lib/pages-erzeugnis.js', 'tools/produkt-konfektionieren.js']) {
    const text = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), calls = [...text.matchAll(/(?<!const \{ )\b(?:P\.)?produktTextErzeugen\(/g)];
    assert.ok(calls.length >= 1, f);
    for (const c of calls) assert.ok(text.slice(0, c.index).lastIndexOf('erscheinungsbildSchriftenVorBacken(') > c.index - 900, f);
  }
});
// Beim Bauen gibt es keinen schlichten Satz: ein Rezept, dessen Erscheinungsbild ein Maß nicht trägt, wird nicht gebaut.
test('[PDF·Maße·Bau] fehlt dem Erscheinungsbild des Rezepts eine Gruppe oder eine Angabe, bricht der Bau ab und nennt sie', () => {
  const bauen = (aend) => () => { const m = JSON.parse(JSON.stringify(MODUL)); if (aend) aend(m); erscheinungsbildSchriftenVorBacken(KERN, [{ roh: m }]); };
  assert.doesNotThrow(bauen(), 'Gegenprobe: vollständig baut es');
  for (const datei of [ZIEL_HEUTE, PROFIL_SALBEI_GLAS.ziel]) assert.doesNotThrow(() => erscheinungsbildSchriftenVorBacken(KERN, [{ roh: JSON.parse(fs.readFileSync(datei, 'utf8')) }]), path.basename(datei));
  assert.throws(bauen((m) => { delete m.pdf.masse.fuss.zeile; }), /nicht gebaut: pdf\.masse\.fuss\.zeile$/);
  assert.throws(bauen((m) => { delete m.pdf.masse.zeileJeGrad; }), /nicht gebaut: pdf\.masse\.zeileJeGrad$/);
  assert.throws(bauen((m) => { m.pdf.masse.widerruf.rand = '18'; }), /nicht gebaut: pdf\.masse\.widerruf\.rand$/);
  assert.throws(bauen((m) => { delete m.pdf.masse.planblatt; }), /pdf\.masse\.planblatt\.einzug, pdf\.masse\.planblatt\.grundlinie, pdf\.masse\.planblatt\.zeileJeGrad$/);
  assert.throws(bauen((m) => { delete m.pdf; }), /pdf\.masse\.logoKopf/);
  // Rot-Beweis: ein Kern, der nach einem neuen Maß fragt, baut mit dem heutigen Modul nicht.
  const neu = KERN.replace("FU.laenge('zeile'", "FU.laenge('neuesMass'");
  assert.notEqual(neu, KERN);
  assert.throws(() => erscheinungsbildSchriftenVorBacken(neu, [{ roh: MODUL }]), /pdf\.masse\.fuss\.neuesMass$/);
});
test('[PDF·Maße] Zeilenhöhe der Schriftstufen und Zeilen im Blatt eines Format-Moduls folgen dem Modul; ohne Maße gilt die der PDF-Bibliothek', () => {
  const messen = (modul, faktor) => {
    const Z = ladeKern({ erscheinungsbildModul: modul, zusatzBindungen: BINDUNGEN }).V.__zusatz;
    const s = mitschrift('mm'); if (faktor) s.doc.getLineHeightFactor = () => faktor;
    const stufe = Z.pdfStufe(s.doc, 'wert') / (s.von('setFontSize').pop()[0] * 25.4 / 72);
    Z._planBlattZeilen(s.doc, { zeilen: ['A', 'B'], pt: 72 }, 10, 0, 50, 100, 'links', false);
    const [a, b] = s.von('text');
    return [stufe, (b[2] - a[2]) / 25.4, a[1] - 10, (a[2] - (50 - (b[2] - a[2]))) / (b[2] - a[2])].map((n) => Math.round(n * 1000) / 1000);
  };
  assert.deepEqual(messen(MODUL), [1.45, 1.18, 1, 0.8]);
  const anders = JSON.parse(JSON.stringify(MODUL)); anders.pdf.masse.zeileJeGrad = 1.6; anders.pdf.masse.planblatt = { zeileJeGrad: 1.3, grundlinie: 0.7, einzug: 2 };
  assert.deepEqual(messen(anders), [1.6, 1.3, 2, 0.7]);
  const ohne = Object.assign({}, MODUL); delete ohne.pdf;
  assert.deepEqual(messen(ohne, 1.15), [1.15, 1.15, 0, 1]);
});
test('[PDF·Gestaltung·Rot-Beweis] ein Name ohne Eintrag fällt auf', () => {
  assert.deepEqual(fehlende("_pdfGrad(doc, 'riesig'); _pdfMass('masse', 'breit'); _farbwert('lila');", QUELLE), ['pdf.groessen.riesig', 'pdf.masse.breit', 'farbwerte.lila']);
});

test('[PDF·Gestaltung] die drei gebauten Module tragen genau die Quellen und gelten im Kern und im Bauweg', () => {
  const R = erscheinungsbildRegelnLesen(KERN);
  for (const datei of [ZIEL_HEUTE, PROFIL_SALBEI_GLAS.ziel, PROFIL_DUMMY.ziel]) {
    const m = JSON.parse(fs.readFileSync(datei, 'utf8'));
    for (const [name, soll] of Object.entries(QUELLE)) assert.deepEqual(m[name], soll, path.basename(datei) + ' ' + name);
    assert.equal(_erscheinungsbildPruefen(m, R).gueltig, true, path.basename(datei));
  }
});

// Ein Dokument, das die Aufrufe mitschreibt.
function mitschrift(einheit) {
  const rufe = [];
  const breite = einheit === 'mm' ? 105 : 595, hoehe = einheit === 'mm' ? 148 : 842;
  const internal = { pageSize: { getWidth: () => breite, getHeight: () => hoehe }, scaleFactor: einheit === 'mm' ? 72 / 25.4 : 1, getNumberOfPages: () => 1 };
  const doc = new Proxy({ internal }, { get(t, k) {
    if (k in t || typeof k !== 'string') return t[k];
    if (k.startsWith('_') || k === 'then') return undefined;
    if (k === 'splitTextToSize') return (s) => [String(s == null ? '' : s)];
    if (k === 'getTextWidth' || k === 'getFontSize') return () => 10;
    return (...a) => { rufe.push([k, ...a]); return doc; };
  } });
  return { doc, rufe, von: (n) => rufe.filter((r) => r[0] === n).map((r) => r.slice(1)) };
}
const ZEILEN = [{ sektor: 'identity', feld: 'birthDate', wert: '14.03.1958' }, { sektor: 'contacts', feld: 'emergencyContacts', wert: 'Karl', kontakte: [{ name: 'Karl Beispiel', tel: '030 123456', adresse: 'Beispielweg 1' }] }];
const ANTWORT = { titel: 'Antwort', stand: 'Stand', kopf: [], felder: [{ label: 'Name', wert: 'Elisabeth', herkunftText: 'selbst eingetragen' }] };

test('[PDF·Gestaltung] mit dem Abschnitt zeichnet die Notfallkarte Band, Stufen und Strich aus dem Modul', () => {
  const Z = ladeKern({ zusatzBindungen: BINDUNGEN }).V.__zusatz;
  const s = mitschrift('mm');
  Z.drawCardSheet(s.doc, ZEILEN, { name: 'Elisabeth Beispiel', datum: '23.12.2026' }, null);
  assert.deepEqual(s.von('setFillColor')[0], QUELLE.pdf.farben.notfall);
  assert.ok(s.von('setFontSize').some(([g]) => g === QUELLE.pdf.groessen.notfallBand));
  assert.ok(s.von('setLineWidth').every(([w]) => Math.abs(w - QUELLE.pdf.linien.haar * 25.4 / 72) < 1e-9));
});

test('[PDF·Gestaltung] ohne den Abschnitt entsteht jedes Blatt trotzdem: Text da, keine Farbe, keine Fläche, Schrift passt in die Zeile', () => {
  const ohne = Object.assign({}, MODUL); delete ohne.pdf;
  const Z = ladeKern({ erscheinungsbildModul: ohne, zusatzBindungen: BINDUNGEN }).V.__zusatz;
  assert.equal(Z._pdfFarbe('tinte'), null);
  const karte = mitschrift('mm'); Z.drawCardSheet(karte.doc, ZEILEN, { name: 'Elisabeth Beispiel', datum: '23.12.2026' }, null);
  const antwort = mitschrift('pt'); Z.drawFlowSheet(antwort.doc, 'answer', ANTWORT, Z.situationPdfMeta({ titel: 'Antwort' }));
  const code = mitschrift('pt'); Z.pdfQrModuleZeichnen(code.doc, [[1, 0], [0, 1]], 0, 0, 90);
  for (const [name, s, wort] of [['Notfallkarte', karte, 'Elisabeth Beispiel'], ['Antwort', antwort, 'Elisabeth']]) {
    assert.ok(s.von('text').some(([t]) => String(t).includes(wort)), name + ': der Inhalt steht im PDF');
    assert.deepEqual(s.von('setTextColor').concat(s.von('setFillColor')), [], name + ': keine Farbe gesetzt');
  }
  assert.ok(karte.von('setFontSize').every(([g]) => g >= 5 && g <= 3.15 * 72 / 25.4), 'A6: der Grad passt in die Zeilenhöhe von 3,15 mm');
  assert.ok(antwort.von('setFontSize').every(([g]) => g >= 9 && g <= 13), 'A4: lesbar');
  assert.equal(code.von('rect').length, 2, 'der QR wird gezeichnet');
});

// Drei Blätter mit wenig Inhalt: Notfallkarte (mm), Widerruf (mm und pt), Situation (pt).
const BLATT = { titel: 'Titel', rechts: ['23.12.2026'], zeilen: [['Name', 'Elisabeth']], hinweis: 'Hinweis' };
const SITUATION = { titel: 'Situation', bloecke: [{ titel: 'Block', zeilen: [{ label: 'Name', wert: 'Elisabeth' }] }] };
function blaetter(modul) {
  const Z = ladeKern(modul ? { erscheinungsbildModul: modul, zusatzBindungen: BINDUNGEN } : { zusatzBindungen: BINDUNGEN }).V.__zusatz;
  const karte = mitschrift('mm'); Z.drawCardSheet(karte.doc, ZEILEN, { name: 'Elisabeth', datum: '23.12.2026' }, 'data:image/png;base64,AA');
  const widerruf = mitschrift('mm'); Z.drawFlowSheet(widerruf.doc, 'withdrawal', Z.withdrawalSheetModel(null, null, 'data:image/png;base64,AA', BLATT), {});
  const situation = mitschrift('pt'); Z.drawFlowSheet(situation.doc, 'situation', SITUATION, Z.situationPdfMeta({ titel: 'Situation' }));
  return { Z, karte, widerruf, situation };
}
const ort = (s, wort) => s.von('text').find(([t]) => String(t) === wort);
test('[PDF·Maße] die Blätter stehen an den Stellen, die das Modul nennt, so wie bisher', () => {
  const m = QUELLE.pdf.masse, { karte, widerruf, situation } = blaetter();
  assert.deepEqual(karte.von('addImage')[0].slice(2), [105 - 6 - 20, 11 + 1.5, 20, 20]);
  assert.deepEqual([m.notfallkarte.rand, m.notfallkarte.qr, m.widerruf.rand, m.widerruf.qr, m.auszug.rand, m.dokument.rand, m.antwort.rand], [6, 20, 18, 36, 51, 51, 56]);
  assert.deepEqual(widerruf.von('addImage').pop().slice(4), [36, 36]);
  assert.equal(ort(widerruf, 'Hinweis')[1], 18);
  assert.equal(ort(situation, 'Block')[1], 51);
  assert.equal(ort(situation, 'Elisabeth')[1], 51 + Math.round((595 - 102) * 0.42) + 12);
  assert.equal(ort(situation, 'Seite 1/1')[2], 842 - 28);
});
test('[PDF·Maße] ein anderes Maß im Modul verschiebt das Blatt, ohne Eingriff in den Kern', () => {
  const anders = JSON.parse(JSON.stringify(MODUL)); anders.pdf.masse.auszug.rand = 40; anders.pdf.masse.widerruf.qr = 30;
  const { widerruf, situation } = blaetter(anders);
  assert.equal(ort(situation, 'Block')[1], 40);
  assert.deepEqual(widerruf.von('addImage').pop().slice(4), [30, 30]);
});
test('[PDF·Maße] ohne die Maße entsteht jedes Blatt trotzdem: alles liegt auf dem Blatt, keine Zeile auf der anderen', () => {
  const ohneAbschnitt = Object.assign({}, MODUL); delete ohneAbschnitt.pdf;
  const ohneGruppen = JSON.parse(JSON.stringify(MODUL)); ohneGruppen.pdf.masse = { logoKopf: 34, logoFussMm: 4 };
  const krumm = JSON.parse(JSON.stringify(MODUL)); for (const g of Object.values(krumm.pdf.masse)) if (typeof g === 'object') for (const n of Object.keys(g)) g[n] = 'breit';
  for (const [name, modul] of [['ohne Abschnitt', ohneAbschnitt], ['ohne Gruppen', ohneGruppen], ['keine Zahlen', krumm]]) {
    const { karte, widerruf, situation } = blaetter(modul);
    for (const [blatt, s, b, h] of [['Notfallkarte', karte, 105, 148], ['Widerruf', widerruf, 105, 148], ['Situation', situation, 595, 842]]) {
      const texte = s.von('text').filter((a) => !(a[3] && a[3].renderingMode === 'invisible'));
      assert.ok(texte.some(([t]) => String(t).includes('Elisabeth')), name + ', ' + blatt + ': der Inhalt steht da');
      for (const [t, x, y] of texte) assert.ok(x > 0 && x < b && y > 0 && y < h, name + ', ' + blatt + ': „' + t + '“ bei ' + x + '/' + y);
    }
    const zeilen = situation.von('text').filter(([, x]) => x === ort(situation, 'Block')[1]).map(([, , y]) => y);
    assert.equal(new Set(zeilen).size, zeilen.length, name + ': je Zeile eine eigene Höhe');
  }
});

const kopieVon = (zeichen) => Object.assign({}, MODUL, { zeichen: JSON.parse(JSON.stringify(zeichen)) });
test('[PDF·Gestaltung] die Programmzeichen kommen aus dem Modul; ohne Abschnitt bleibt der Knopf ohne Bild', () => {
  assert.match(ladeKern().V.ybZeichenFuerQuelle('download', { sektor: 'health' }), /src="data:image\/png;base64,/);
  const ohne = Object.assign({}, MODUL); delete ohne.zeichen;
  assert.equal(ladeKern({ erscheinungsbildModul: ohne }).V.ybZeichenFuerQuelle('download', { sektor: 'health' }), '');
  // The name read out for the picture stands beside it (2026-12-24). Red proof: without a name there is no picture, never a picture without a name.
  const other = kopieVon({ ...MODUL.zeichen, alt: 'Zork "sign"' }), unnamed = kopieVon({ ...MODUL.zeichen, alt: undefined });
  assert.match(ladeKern().V.ybZeichenFuerQuelle('download', { sektor: 'health' }), / alt="xShare Yellow Button" /);
  assert.match(ladeKern({ erscheinungsbildModul: other }).V.ybZeichenFuerQuelle('download', { sektor: 'health' }), / alt="Zork &quot;sign&quot;" /);
  assert.equal(ladeKern({ erscheinungsbildModul: unnamed }).V.ybZeichenFuerQuelle('download', { sektor: 'health' }), '');
});

// Ein PNG-Kopf, 200 × 100 Pixel: mehr liest pdfLogoMasse nicht.
const LOGO = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 200, 0, 0, 0, 100, 8, 2, 0, 0, 0]).toString('base64');
const PARTNER = { name: 'Zork', standard: false, logo: { dataUrl: LOGO, masse: { typ: 'PNG', breite: 200, hoehe: 100 } } };
const TABELLE = { kopf: ['Angabe', 'Eintrag', 'Herkunft'], zeilen: [{ spalten: ['Name', 'Elisabeth', 'selbst eingetragen'] }] };
const RAHMEN = { SB: 595, SH: 842, RAND: 51, FUSS: 74, y: 100 };
const spaltenX = (s) => [...new Set(s.von('text').map(([, x]) => x))];

test('[PDF·Gestaltung] Logohöhe und Spaltenbreiten kommen aus dem Modul', () => {
  const Z = ladeKern({ zusatzBindungen: BINDUNGEN }).V.__zusatz;
  const kopf = mitschrift('pt'); Z.pdfMarkeKopfZeichnen(kopf.doc, 51, 60, { marke: PARTNER });
  assert.deepEqual(kopf.von('addImage').map((a) => a.slice(4)), [[68, QUELLE.pdf.masse.logoKopf]]);
  const tab = mitschrift('pt'); Z._pdfTabelleZeichnen(tab.doc, TABELLE, RAHMEN);
  assert.deepEqual(spaltenX(tab), [51, 51 + Math.round(493 * QUELLE.pdf.tabelle.spalten[0]), 51 + Math.round(493 * QUELLE.pdf.tabelle.spalten[0]) + Math.round(493 * QUELLE.pdf.tabelle.spalten[1])]);
});

test('[PDF·Gestaltung] ohne den Abschnitt steht die Wortmarke statt des Logos, die Tabelle hat gleich breite Spalten', () => {
  const ohne = Object.assign({}, MODUL); delete ohne.pdf;
  const Z = ladeKern({ erscheinungsbildModul: ohne, zusatzBindungen: BINDUNGEN }).V.__zusatz;
  const kopf = mitschrift('pt'); Z.pdfMarkeKopfZeichnen(kopf.doc, 51, 60, { marke: PARTNER });
  assert.deepEqual(kopf.von('addImage'), []);
  assert.deepEqual(kopf.von('text').map(([t]) => t), ['Zork'], 'without the section the name stays as the mark writes it');
  const tab = mitschrift('pt'); Z._pdfTabelleZeichnen(tab.doc, TABELLE, RAHMEN);
  assert.deepEqual(spaltenX(tab), [51, 51 + 164, 51 + 328]);
});

test('[PDF·Notfallkarte] die unvollständige Karte entsteht mit Hinweis, statt beim Zeichnen abzubrechen', () => {
  const unbelegt = KERN.replace("const CARD_COMPLETE = _CARD_MODULES !== null && CARD_STORE !== '';", 'const CARD_COMPLETE = false;');
  assert.notEqual(unbelegt, KERN, 'Vorbedingung: die Umstellung greift');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'notfallkarte-unbelegt-'));
  const datei = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(datei, unbelegt);
  let V;
  try { ({ V } = ladeKern({ htmlPfad: datei, backen: true, zusatzBindungen: BINDUNGEN })); } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
  const s = mitschrift('mm');
  assert.doesNotThrow(() => V.__zusatz.drawCardSheet(s.doc, ZEILEN, { name: 'Elisabeth Beispiel', datum: '23.12.2026' }, null));
  assert.ok(s.von('text').some(([t]) => String(t) === V.STRINGS.notfallKarteUnvollstaendig), 'der Hinweis steht auf der Karte');
});

test('[Dateiname] ohne Titel steht das Wort des Sprachmoduls, ohne Modul keins; der Kern trägt kein eigenes', () => {
  const { V } = ladeKern({ zusatzBindungen: BINDUNGEN });
  const f = V.__zusatz._titelDateinameBasis;
  assert.match(f('', V.STRINGS.bereichDateinameErsatz, '23.12.2026'), /_Bereich_23122026$/);
  assert.match(f('Arzt / Praxis', V.STRINGS.bereichDateinameErsatz, '23.12.2026'), /_Arzt-Praxis_23122026$/);
  assert.match(f('', undefined, '23.12.2026'), /__23122026$/);
  assert.doesNotMatch(KERN, /\|\| '(?:Anlass|Bereich|Titel)'/);
});

test('[PDF·Schrift] der Name der Rückfall-Familie kommt aus dem Modul; der Kern nennt keinen', () => {
  const stufen = (m) => [...ladeKern({ erscheinungsbildModul: m, zusatzBindungen: ['_PDF_STUFEN'] }).V.__zusatz._PDF_STUFEN].map((s) => [s.familie, s.modul]);
  const name = QUELLE.pdf.schrift.rueckfall;
  assert.ok(MODUL.schriften.some((s) => s.pdf === true && s.familie === name), 'Vorbedingung: das Modul trägt die genannte Familie');
  assert.deepEqual(stufen(MODUL), [[name, false]]);
  // Ohne die Angabe (ältere Marke) bleibt die Schrift des Moduls, kein Abbruch.
  const ohne = JSON.parse(JSON.stringify(MODUL)); delete ohne.pdf.schrift;
  assert.deepEqual(stufen(ohne), [[name, false]]);
  // Der Kern folgt der Angabe: nennt das Modul eine andere Familie, ist die eigene Schrift Stufe 1.
  const anders = JSON.parse(JSON.stringify(MODUL)); anders.pdf.schrift.rueckfall = 'Probeschrift';
  assert.deepEqual(stufen(anders), [[name, true]]);
  const spanne = KERN.slice(KERN.indexOf('const _PDF_RUECKFALL_FAMILIE'), KERN.indexOf('let _PDF_MARKE_SCHRIFT'));
  assert.ok(spanne.length > 500 && !spanne.includes("'" + name + "'"), 'kein fester Schriftname');
});
