'use strict';
/* Details that were still written in the kernel (24.12.2026) and now come from modules: quotation marks, endings of the search, units of a file size,
   the rule for supplies, the details of a person that a document needs, the first digits of a telephone number, the parts of an address, the own
   namespace, the licences of a template. For each: with the modules the product works as before; with other modules it follows them without a change
   to the kernel; without them it takes the stricter side. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const VP = require('../tools/lib/vier-produkte.js');
const { PRODUKTE } = VP;
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { wurzelIstOeffentlich } = require('../tools/lib/wurzel-kopfzeile.js');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const SLUG = PRODUKTE[0].slug;
const CONTENT = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;
const NAMES = ['anfuehrungszeichen', 'inQuotes', '_sucheStamm', 'groesseLesbar', '_suppliesHTML', '_identitaetLuecken', '_identitaetKernVollstaendig',
  'pdfTelefonGeschuetzt', '_rrZweiGruppenMusterFalsch', 'leserAufloesen', 'formatNamensraumFremd', 'VORLAGEN_LIZENZEN', '_brandingPaletteAbleiten'];
const folders = [];
after(() => { for (const d of folders) fs.rmSync(d, { recursive: true, force: true }); });
function load(text) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kernel-details-'));
  folders.push(d);
  fs.writeFileSync(path.join(d, 'vivodepot.html'), text);
  return ladeKern({ htmlPfad: path.join(d, 'vivodepot.html'), zusatzBindungen: NAMES }).V.__zusatz;
}
// The product with one content module changed by `change(entries)`.
function withContent(name, change) {
  const text = testProduktText(SOURCE, { slug: SLUG });
  return load(text.replace(CONTENT, (z, a, list, b) => {
    const modules = JSON.parse(list), one = modules.find((m) => m.inhalt === name);
    assert.ok(one, name + ' is in the recipe');
    change(one.eintraege);
    return a + JSON.stringify(modules).replace(/</g, '\\u003c') + b;
  }));
}
const today = ladeKern({ zusatzBindungen: NAMES }).V.__zusatz;

test('[Details] quotation marks: a language without an entry takes the general pair, a new language needs only the module', () => {
  assert.deepEqual([...today.anfuehrungszeichen('de')], ['„', '“']);
  assert.deepEqual([...today.anfuehrungszeichen('en')], ['“', '”']);
  assert.equal(today.inQuotes('Wert'), '„Wert“', 'the line of a comparison closes with the typographic mark');
  const other = withContent('sprach-rahmen', (e) => { e.anfuehrungszeichen.pl = '«…»'; delete e.anfuehrungszeichen.default; delete e.quotedInLine; });
  assert.deepEqual([...other.anfuehrungszeichen('pl')], ['«', '»']);
  assert.deepEqual([...other.anfuehrungszeichen('en')], ['"', '"'], 'nothing named: the neutral sign');
  assert.equal(other.inQuotes('Wert'), '„Wert“');
});

test('[Details] endings of the search and first digits of a telephone number come from the language module', () => {
  assert.equal(today._sucheStamm('allergies'), today._sucheStamm('allergy'));
  assert.equal(today.pdfTelefonGeschuetzt('0151 234 567'), '0151\u00a0234\u00a0567');
  assert.equal(today.pdfTelefonGeschuetzt('+49 151 234'), '+49\u00a0151\u00a0234');
  const other = withContent('sprach-rahmen', (e) => { e.searchEndings = ['ka']; e.phonePrefixes = ['8']; });
  assert.equal(other._sucheStamm('testyka'), 'testy');
  assert.equal(other.pdfTelefonGeschuetzt('8151 234 / 0151 234'), '8151\u00a0234 / 0151 234');
  const none = withContent('sprach-rahmen', (e) => { delete e.searchEndings; delete e.phonePrefixes; });
  assert.equal(none._sucheStamm('kinder'), 'kinder');
  assert.equal(none.pdfTelefonGeschuetzt('+49 151 234'), '+49\u00a0151\u00a0234', 'the plus is international');
});

test('[Details] a file size has its unit from the language module', () => {
  assert.equal(today.groesseLesbar(2048), '2 KB');
  assert.equal(today.groesseLesbar(3 * 1024 * 1024), '3,0 MB');
});

test('[Details] supplies: amount and days are the rule of a module; without a rule nothing is recommended', () => {
  assert.match(today._suppliesHTML({ numberOfPeopleForTheSupply: '3' }), /sind das 60 Liter/);
  assert.match(withContent('bereich-ablauf', (e) => { Object.assign(e.supplies[0], { perPersonAndDay: 3, days: 14 }); })._suppliesHTML({ numberOfPeopleForTheSupply: '3' }), /sind das 126 Liter/);
  // A second supply needs only a line in the module, with its own sentence and its own placeholder.
  const two = withContent('bereich-ablauf', (e) => { e.supplies.push({ perPersonAndDay: 1, days: 5, amountPlaceholder: 'liter', texts: { ...e.supplies[0].texts, title: 'mehr' } }); })._suppliesHTML({ numberOfPeopleForTheSupply: '3' });
  assert.deepEqual([...two.matchAll(/sind das (\d+) Liter/g)].map((m) => m[1]), ['60', '15']);
  for (const supplies of [undefined, [], [{}], [{ perPersonAndDay: 2 }], [{ perPersonAndDay: 0, days: 10 }], [{ perPersonAndDay: 2, days: 10 }]]) {
    assert.equal(withContent('bereich-ablauf', (e) => { e.supplies = supplies; })._suppliesHTML({ numberOfPeopleForTheSupply: '3' }), '');
  }
});

test('[Details] what a document needs of a person: a detail that no module names counts as missing', () => {
  const none = withContent('bereich-ablauf', (e) => { delete e.personGaps; });
  assert.deepEqual([...none._identitaetLuecken(['name'])], ['name']);
  assert.equal(none._identitaetKernVollstaendig(), false);
});

test('[Details] address: a country may name the parts in its own order; an unknown name is refused', () => {
  const wrong = today._rrZweiGruppenMusterFalsch;
  assert.equal(wrong('^(.+?) (\\d+)$'), false, 'two groups, as before');
  assert.equal(wrong('^(?<number>\\d+),? (?<street>.+)$'), false);
  assert.equal(wrong('^(?<number>\\d+) (?<planet>.+)$'), true);
  assert.equal(wrong('^(.+)$'), true);
});

test('[Details] text read in the wrong encoding is found by its bytes, in every script; real text is not', () => {
  // The reader of tables reports it (formats/csv.js); the text stands in one cell.
  const reported = (t) => today.leserAufloesen('csv@1').lies('a;b\n' + t + ';1\n')['#kodierungVerdacht'] === true;
  const asLatin = (t) => new TextDecoder('windows-1252').decode(new TextEncoder().encode(t));
  for (const t of ['Müller', 'Größe', 'Ärztin', 'Ökonom', 'Übung', 'François', 'niño']) assert.equal(reported(asLatin(t)), true, t);
  for (const t of ['Παπαδόπουλος', 'Łódź']) assert.equal(reported(Buffer.from(t, 'utf8').toString('latin1')), true, t);
  for (const t of ['', 'plain', 'Müller', 'KÖLN – Zentrum', 'Größe “x”', 'François', 'SÃO PAULO', 'Παπαδόπουλος', '„É“']) assert.equal(reported(t), false, t);
});

test('[Details] own namespace, licences and derived palette: filled by the build, empty in the source', () => {
  assert.equal(today.formatNamensraumFremd('urn:vivodepot:x'), false);
  assert.equal(today.formatNamensraumFremd('https://vivodepot.de/schemas/x'), false);
  assert.equal(today.formatNamensraumFremd('https://vivodepotxde/schemas/x'), true, 'the dot of the host is a dot');
  assert.equal(today.formatNamensraumFremd('urn:hl7-org:v3'), true);
  assert.ok(today.VORLAGEN_LIZENZEN.length > 1);
  assert.match(SOURCE, /\nconst VORLAGEN_LIZENZEN = Object\.freeze\(\[\]\);\n/);
  const bare = ladeKern({ blank: true, zusatzBindungen: NAMES }).V.__zusatz;
  assert.equal(bare.formatNamensraumFremd('urn:vivodepot:x'), true, 'without the module every namespace is foreign');
});

/* The two words beside the boxes of a declaration are part of the form: they stand in the document module and stay in its language, whatever the language
   of the app. The question of the assistant has its own words for the same answers ("not granted"); those never stand on the sheet. */
const yesNo = async (V) => {
  await V.depotAnlegen('Details-Vollmacht-2026!');
  V.akteurSelbstErklaeren('Erika Beispiel');
  const d = V.getData();
  d.sektoren.advanceCare = { provisionInstruments: [{ id: 'vm-1', instrument: 'enduring-power-of-attorney', healthCareGeneralDecision: 'ja', healthCareMedicalProcedures: 'nein',
    healthCarePlacementDepriving: 'nein' }] };
  V.setData(d);
  return V.vollmachtDokumentAbschnitte('vm-1').flatMap((a) => a.zeilen).filter((z) => /[\u2610\u2612]/.test(z)).map((z) => z.slice(z.search(/[\u2610\u2612]/)));
};
const recipe = (slug) => VP.modulDateienFuer(PRODUKTE.find((p) => p.slug === slug)).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
const withPower = PRODUKTE.map((p) => p.slug).filter((slug) => recipe(slug).some((m) => (m.roh.dokumentModule || {}).vorsorgevollmacht));

test('[Details] yes and no on a power of attorney are the words of the form, in every product and every language of the app', async () => {
  assert.ok(withPower.length > 1, 'precondition: more than one product carries the document');
  for (const slug of withPower) {
    // The words of the module of this product; in the public tree that is an invented counterpart with words of its own.
    const { ja, nein } = recipe(slug).find((m) => (m.roh.dokumentModule || {}).vorsorgevollmacht).roh.dokumentModule.vorsorgevollmacht.texte.answers;
    assert.ok(ja && nein && ja !== nein, slug);
    if (!wurzelIstOeffentlich(path.join(__dirname, '..'))) assert.deepEqual([ja, nein], ['ja', 'nein'], slug);
    assert.deepEqual(await yesNo(ladeKern({ produkt: slug }).V), [`\u2612 ${ja}  \u2610 ${nein}`, `\u2610 ${ja}  \u2612 ${nein}`, `\u2610 ${ja}  \u2612 ${nein}`], slug);
  }
});

const buildWith = (change) => {
  const whole = recipe(SLUG).map((m) => ({ ...m, roh: JSON.parse(JSON.stringify(m.roh)) }));
  change({ document: whole.find((m) => (m.roh.dokumentModule || {}).vorsorgevollmacht).roh.dokumentModule.vorsorgevollmacht,
    gaps: whole.find((m) => m.roh.inhalt === 'bereich-ablauf').roh.eintraege.personGaps,
    sheets: whole.find((m) => m.roh.inhalt === 'vorsorge-dokumente').roh.eintraege });
  return P.produktTextErzeugen(listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'))),
    { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: whole });
};
test('[Details · Rot-Beweis] a document without its words for yes and no is not built, and the kernel prints none', () => {
  for (const change of [(m) => { delete m.document.texte.answers; }, (m) => { delete m.document.texte.answers.nein; }, (m) => { m.document.texte.answers.ja = ' '; }]) {
    assert.throws(() => buildWith(change), /texte\.answers\.(ja|nein)/);
  }
  const { MODUL_BLOCK_HANDLER } = ladeKern().V;
  for (const texte of [undefined, {}, { answers: { ja: 'ja' } }]) {
    assert.throws(() => MODUL_BLOCK_HANDLER.auswahlPaar({ feldId: 'a', text: 'T' }, { d: { a: 'ja' }, texte, optLabel: () => 'other' }), (e) => e.vdNoBoxes === true);
  }
});
test('[Details · Rot-Beweis] a recipe without a core detail of the person, or with a document asking for a detail nobody describes, is not built', () => {
  assert.throws(() => buildWith((m) => { for (const g of Object.values(m.gaps)) delete g.core; }), /personGaps without a core detail/);
  assert.throws(() => buildWith((m) => { delete m.gaps.geburtsdatum; }), /personGaps\.geburtsdatum/);
  assert.throws(() => buildWith((m) => { delete m.gaps.adresse; }), /personGaps\.adresse/);
  assert.throws(() => buildWith((m) => { m.gaps.name.anyOf = []; }), /personGaps\.name/);
  assert.throws(() => buildWith((m) => { m.sheets.find((s) => s.dokAusgabe && s.dokAusgabe.kernGate).dokAusgabe.kernGate = true; }), /kernGate/);
  assert.doesNotThrow(() => buildWith(() => {}));
});
test('[Details] a product whose module lost the date of birth makes no declaration, instead of one with the name alone', () => {
  const lost = withContent('bereich-ablauf', (e) => { delete e.personGaps.geburtsdatum; });
  assert.ok(lost._identitaetLuecken(['geburtsdatum']).length === 1);
  assert.equal(lost._identitaetKernVollstaendig(['name', 'geburtsdatum']), false);
});
