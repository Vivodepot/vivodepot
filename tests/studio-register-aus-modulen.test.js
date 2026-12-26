'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   Bereiche, Felder, Sprachen und Rechtsräume des Studios kommen aus Modulen (22.12.2026)
   ───────────────────────────────────────────────────────────────────────────────────────────────
   vivodepot-studio.html trägt die Region STUDIO-REGISTER leer; tools/lib/studio-fertigen.js füllt sie aus den beiden Registerdateien
   (tools/lib/studio-register.js), die Bereiche aus Vorlagen kommen aus dem Modul studioFeldkatalog.
     1. Quelle: Region leer, die Konstanten lesen aus dem Register (mit Rot-Beweis).
     2. Ein erfundenes Bereichs-Template erscheint im Studio allein durch das Modul: Ziel, Name je Sprache, Baustein (mit Rot-Beweis).
     3. Fehlt eine Quelle, bricht das Fertigen ab und nennt sie.
     4. Ungefertigt startet das Studio und nennt, was fehlt.
   Alle Kennungen und Namen in den Modulen dieser Probe sind erfunden.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { ladeGenerator } = require('./load-generator.js');
const F = require('../tools/lib/studio-fertigen.js');
const SR = require('../tools/lib/studio-register.js');
const TABLES = require('../tools/lib/studio-register-tables.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..');
const QUELLE = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');
const nativ = (x) => JSON.parse(JSON.stringify(x));
function ordner(t) {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-studio-register-'));
  t.after(() => fs.rmSync(o, { recursive: true, force: true }));
  return o;
}

// Konstanten, die das Register trägt (Name → Schlüssel).
const AUS_REGISTER = Object.freeze({
  RECHTSRAUM_TYPEN_BEKANNT: 'rechtsraumTypen', RECHTSRAUM_BEKANNT: 'rechtsraumBekannt', _SEKTOREN_FELDER: 'pruefFelder', _ORIGINALS_BUILT_IN: 'pruefOriginals', RECHTSRAUM_ALIAS: 'rechtsraumAlias', SHEET_STUDIO: 'sheetStudio', COUNTRY_VALUES_BESIDE_ISO: 'pidSonderwerte', ERSCHEINUNGSBILD: 'einlassErscheinungsbild', EIGENE_BEREICHE: 'bereiche',
  BEREICH_ALT_LABEL: 'bereichAltNamen', SPRACH_KENNUNG: 'sprachKennung', SITUATION_TITEL_QUELLE: 'quellSprache', SITUATION_TITEL: 'situationTitel',
  FELDKATALOG: 'feldkatalog', list: 'pruefmodule', _FORMATE: 'pruefFormate', _SPRACH_RAHMEN: 'sprachRahmen',
  INSTITUTION_ART_EINGEBAUT: 'institutionsArten', _ROW_REFERENCE_KINDS: 'torwaechterRowReferences', CHECKED_IDS: 'checkedIds', OUTPUT_CHECK: 'outputCheck', PRE_CHECK_DETAILS: 'preCheckDetails', REQUEST_VALID_DAYS: 'requestValidDays', STUDIO_RECHTSRAEUME: 'rechtsraeume', TEXTSPALTEN: 'csvTextspalten',
  UEBERNAHME_MODULTYP_KACHEL: 'modulKacheln', STANDARD_BEREICH: 'standardBereich', BLATT_ZEIGER: 'blattZeiger',
  _GEFUEHRTE_URIS: 'torwaechterCodesysteme', _aliasUris: 'torwaechterAliasUris', _SITUATION_IDS: 'torwaechterSituationen', WIZARD_IDS_EINGEBAUT: 'reservedAssistants',
  ADDRESS_FIELDS: 'addressFields', LEGAL_FIELDS: 'legalFields', LABEL_LANGUAGES: 'labelLanguages', COLUMNS: 'csvColumns',
});
// Diese Listen liest das Studio nicht über eine Konstante mit ihrem Namen: der Bau schreibt sie ins Markup, die Wörter der Textdatei fasst es je Sprache zusammen. Die Teile der
// Anschrift (addressParts) liest nur der erzeugte Bereich der Einlass-Regeln, unter dem Namen aus dem Kern; dessen Probe vergleicht ihn mit dem Kern.
const OHNE_KONSTANTE = Object.freeze(['officeKinds', 'moduleReaders', 'glossary', 'footerTexts', 'footerLinks', 'sourceModules', 'csvWords', 'addressParts']);
function quelleBefunde(text) {
  const b = [];
  if (!SR.registerLeer(text)) b.push('Region STUDIO-REGISTER nicht leer');
  for (const [name, feld] of Object.entries(AUS_REGISTER)) {
    if (!new RegExp('^\\s*const ' + name + ' = (?:Object\\.freeze\\(+|new (?:Set|Map)\\(|Array\\.isArray\\(|\\()?STUDIO_REGISTER\\.' + feld + '(?: \\|\\| |\\) \\? STUDIO_REGISTER\\.' + feld + ' : )', 'm').test(text)) b.push(name + ' nicht aus dem Register');
  }
  return b;
}
test('[Studio·Register] die Quelle trägt keine Bereiche, Felder, Sprachen und Rechtsräume: Region leer, jede Konstante liest das Register', () => {
  assert.deepEqual(quelleBefunde(QUELLE), []);
  assert.deepEqual(Object.values(AUS_REGISTER).concat(OHNE_KONSTANTE).sort(), Object.keys(SR.TEILE).concat(SR.GRUND_FELDER).sort(), 'jeder Schlüssel des Registers hat seine Konstante');
});
test('[Studio·Register·Rot-Beweis] eine gefüllte Region und eine feste Liste in der Quelle fallen auf', () => {
  assert.deepEqual(quelleBefunde(SR.registerSetzen(QUELLE, { bereiche: [] })), ['Region STUDIO-REGISTER nicht leer']);
  const fest = QUELLE.replace('const RECHTSRAUM_BEKANNT = Object.freeze(STUDIO_REGISTER.rechtsraumBekannt || []);', "const RECHTSRAUM_BEKANNT = Object.freeze(['ZZ']);");
  assert.deepEqual(quelleBefunde(fest), ['RECHTSRAUM_BEKANNT nicht aus dem Register']);
});

test('[Studio·Register] die Schriften für die Einlass-Prüfung kommen aus dem Erscheinungsbild ab Werk; ohne Schrift oder Stapel bricht der Bau ab', (t) => {
  const e = TABLES.registerTabellen().einlassErscheinungsbild;
  assert.deepEqual(SR.registerLesen().einlassErscheinungsbild, e, 'das Register des Baums ist aktuell');
  const datei = path.join(ordner(t), 'm.json');
  const mit = (schriften, stapel) => { fs.writeFileSync(datei, JSON.stringify({ schriften, basis: { '--font-inter': stapel } })); return () => TABLES.erscheinungsbildFamilien(datei); };
  assert.deepEqual(mit([{ familie: 'Probe', woff2: 'AAAA' }, { familie: 'Probe', woff2: 'BBBB' }], '"Probe", serif')(),
    { gueltig: true, schriften: [{ familie: 'Probe', woff2: 'ab-werk' }], ebenen: { basis: { '--font-inter': '"Probe", serif' } } });
  assert.throws(mit([], '"Probe", serif'), /ohne Schrift/, 'Rot-Beweis: keine Schrift');
  assert.throws(mit([{ familie: 'Probe', woff2: 'AAAA' }], ''), /ohne Schrift/, 'Rot-Beweis: kein Stapel');
});

/* Das Modul, das ein Bereichs-Template beim Bau des Feldkatalogs ergibt: seine Felder je mit Vorgänger und sein Bereich. */
function vorlagenModul(nach) {
  return { modulTyp: 'studioFeldkatalog', moduleVersion: 1, felder: [],
    zeilen: [{ nach, zeile: ['imkerei.bienenstand', 'imkerei', 'Bienenstand (Probe)', { en: 'Apiary (sample)' }] }],
    bereiche: [{ id: 'imkerei', label: 'Imkerei (Probe)', namen: { de: 'Imkerei (Probe)', en: 'Beekeeping (sample)' } }] };
}
test('[Studio·Register·Modul] ein erfundenes Bereichs-Template erscheint im Studio allein durch sein Modul', (t) => {
  const o = ordner(t);
  const ohne = ladeGenerator({ html: QUELLE, modulOrdner: o }).V;
  const zustand = (V) => ({ ziel: V.FELD_ZIEL_BEREICHE.includes('imkerei'), eigener: V.BEREICHE.includes('imkerei'),
    baustein: V.paletteEintraege().some((e) => e.kennung === 'imkerei.bienenstand'), feld: V.FELDKATALOG.some((k) => k.bereich === 'imkerei') });
  assert.deepEqual(zustand(ohne), { ziel: false, eigener: false, baustein: false, feld: false }, 'Rot-Beweis: ohne das Modul kennt das Studio den Bereich nicht');
  const letztes = ohne.FELDKATALOG[ohne.FELDKATALOG.length - 1].kennung;
  fs.writeFileSync(path.join(o, 'studio-feldkatalog-modul.json'), JSON.stringify(vorlagenModul(letztes)));
  const { V } = ladeGenerator({ html: QUELLE, modulOrdner: o });
  assert.deepEqual(zustand(V), { ziel: true, eigener: false, baustein: true, feld: true });
  assert.equal(V.FELD_ZIEL_BEREICHE.length, ohne.FELD_ZIEL_BEREICHE.length + 1);
  V.spracheFuerProbeSetzen('de');
  assert.equal(V.bereichLabel('imkerei'), 'Imkerei (Probe)');
  assert.equal(V.normBereich('Imkerei (Probe)'), 'imkerei', 'auch die Beschriftung führt auf den Bereich');
  V.spracheFuerProbeSetzen('en');
  assert.equal(V.bereichLabel('imkerei'), 'Beekeeping (sample)');
});

/* Der Torwächter prüft gegen Codesysteme, frühere Adressen und Situationen aus dem Register. */
test('[Studio·Register·Torwächter] ein erfundenes Codesystem, seine frühere Adresse und eine Situation wirken allein durch das Register', () => {
  const { mitRegister } = require('./helfer/studio-register-probe.js');
  const tor = (aendern) => ladeGenerator({ html: mitRegister(QUELLE, aendern) }).V.KERN_TORWAECHTER;
  const urteil = (t, codeSystem) => t.validateTemplate({ felder: [{ feldname: 'Bienenrasse', feldtyp: 'text', bereich: 'bildung', gruppe: 'Probe' }],
    codeListen: [{ systemId: 'bienen', uri: codeSystem, eintraege: [{ code: 'k', anzeige: 'Kärntner Biene' }] }] });
  const ohne = tor(() => {});
  assert.equal(urteil(ohne, SR.registerLesen().torwaechterCodesysteme[0]), null, 'Gegenprobe: ein geführtes Codesystem geht durch');
  assert.match(String(urteil(ohne, 'urn:probe:bienen')), /^codeliste-herkunft/, 'Rot-Beweis: ohne den Eintrag wird die Adresse abgewiesen');
  assert.equal(ohne.SITUATION_IDS.includes('schwarmfang'), false);
  const mit = tor((r) => { r.torwaechterCodesysteme.push('urn:probe:bienen'); r.torwaechterAliasUris.push(['urn:probe:alt', 'urn:probe:bienen']); r.torwaechterSituationen.push('schwarmfang'); });
  assert.equal(urteil(mit, 'urn:probe:bienen'), null);
  assert.equal(urteil(mit, 'urn:probe:alt'), null, 'die frühere Adresse führt auf die heutige');
  assert.equal(mit.SITUATION_IDS.includes('schwarmfang'), true);
});

const MARKUP_UND_TEXTDATEI = Object.freeze(['officeKinds', 'addressFields', 'legalFields', 'labelLanguages', 'moduleReaders', 'glossary', 'footerTexts', 'footerLinks', 'csvColumns', 'csvWords']);
/* Ein kleiner erfundener Satz Registerdateien. */
function registerDateien(o) {
  // Jeder Schlüssel des Registers steht da, leer, wo diese Probe ihn nicht braucht: ein neuer Schlüssel ändert sie nicht.
  const leer = (felder) => Object.fromEntries(felder.map((k) => [k, []]));
  const m = { ...leer(Object.keys(SR.TEILE)), bereiche: [{ id: 'imkerei', label: 'Imkerei', namen: { xx: 'Zork' } }], bereichAltNamen: {}, sprachKennung: { xx: 'xx' }, quellSprache: 'xx', situationTitel: {},
    feldkatalog: [['imkerei.stand', 'imkerei', 'Stand', { xx: 'Zork' }]], rechtsraeume: [], rechtsraumTypen: [], rechtsraumBekannt: ['ZZ'], pruefFelder: [],
    pruefOriginals: { pakete: [] }, rechtsraumAlias: {}, sprachRahmen: {}, institutionsArten: [], pidSonderwerte: [], addressParts: {}, einlassErscheinungsbild: {}, sheetStudio: TABLES.registerTabellen().sheetStudio, pruefmodule: ['probe-pruefmodul.json'],
    torwaechterCodesysteme: ['urn:probe:liste'], torwaechterAliasUris: [['urn:probe:alt', 'urn:probe:liste']], torwaechterSituationen: ['schwarmfang'] };
  // Die Listen des Markups, die Wörter der Textdatei und die Rechtstexte dürfen nicht leer sein: hier die des Baums.
  const echt = SR.registerLesen(), gefuellt = Object.fromEntries(MARKUP_UND_TEXTDATEI.map((k) => [k, nativ(echt[k])]));
  fs.copyFileSync(path.join(REPO, 'tools', SR.LEGAL_FILE), path.join(o, SR.LEGAL_FILE));
  const g = { ...leer(SR.GRUND_FELDER), ...gefuellt, modulTyp: 'studioRegisterGrund', moduleVersion: 1, standardBereich: 'imkerei', blattZeiger: {}, csvTextspalten: {}, modulKacheln: {}, requestValidDays: 1,
    checkedIds: {}, preCheckDetails: {}, outputCheck: { medium: 'application/probe', texts: { checked: 'studio:a.text', noModule: 'studio:b.text', noRules: 'studio:c.text' } } };
  fs.writeFileSync(path.join(o, SR.DATEI), SR.registerText(m));
  fs.writeFileSync(path.join(o, SR.GRUND_DATEI), JSON.stringify(g));
  fs.writeFileSync(path.join(o, 'probe-pruefmodul.json'), JSON.stringify({ modulTyp: 'pruefmodul', kennung: 'probe' }));
  return { m, g };
}
test('[Studio·Register·Abbruch] fehlt eine Datei, ein Schlüssel oder ein genanntes Prüfmodul, bricht das Fertigen ab und nennt es', (t) => {
  const o = ordner(t);
  const fertigen = () => F.studioFertigen(QUELLE, { modulOrdner: o, registerOrdner: o });
  const { m, g } = registerDateien(o);
  const gefertigt = fertigen();
  assert.ok(gefertigt.includes('"kennung":"probe"'), 'Vorbedingung: vollständig wird eingesetzt');
  assert.equal(F.studioFertigen(gefertigt, { modulOrdner: o, registerOrdner: o }), gefertigt, 'ein gefertigtes Studio bleibt, wie es ist');
  fs.unlinkSync(path.join(o, 'probe-pruefmodul.json'));
  assert.throws(fertigen, /probe-pruefmodul\.json fehlt/);
  registerDateien(o);
  const { feldkatalog, ...ohneFelder } = m;
  assert.ok(feldkatalog.length);
  fs.writeFileSync(path.join(o, SR.DATEI), SR.registerText(ohneFelder));
  assert.throws(fertigen, /studio-register-modul\.json ohne feldkatalog/);
  registerDateien(o);
  fs.writeFileSync(path.join(o, SR.GRUND_DATEI), JSON.stringify(Object.assign({}, g, { standardBereich: undefined })));
  assert.throws(fertigen, /studio-register-grund-modul\.json ohne standardBereich/);
  for (const [tage, muster] of [[undefined, /ohne requestValidDays/], [0, /requestValidDays ist keine ganze Zahl/], ['30', /requestValidDays ist keine ganze Zahl/]]) {
    fs.writeFileSync(path.join(o, SR.GRUND_DATEI), JSON.stringify(Object.assign({}, g, { requestValidDays: tage })));
    assert.throws(fertigen, muster, 'Frist der Anfrage: ' + tage);
  }
  /* Without the medium no output would get a verdict; a kind of identifier without its rule or its texts would be refused without a word. */
  const rule = { form: '^x$', radix: 2, modulus: 11, digits: '0', length: 1, sample: 'x', label: 'studio:a.text', printed: 'studio:a.text', wrongForm: 'studio:a.text' };
  for (const [part, pattern] of [[{ outputCheck: { texts: g.outputCheck.texts } }, /outputCheck\.medium/], [{ outputCheck: { medium: 'x/y', texts: { checked: 'studio:a.text' } } }, /texts\.noModule, outputCheck\.texts\.noRules/],
    [{ preCheckDetails: { probe: [{ detail: 'a', text: 'studio:a.text', parts: [{ detail: 'b' }] }] } }, /preCheckDetails\.probe\.parts\.text/],
    [{ checkedIds: { probe: Object.assign({}, rule, { wrongForm: '' }) } }, /checkedIds\.probe\.wrongForm/], [{ checkedIds: { probe: Object.assign({}, rule, { modulus: '11' }) } }, /checkedIds\.probe\.modulus/]]) {
    fs.writeFileSync(path.join(o, SR.GRUND_DATEI), JSON.stringify(Object.assign({}, g, part)));
    assert.throws(fertigen, pattern);
  }
  fs.writeFileSync(path.join(o, SR.GRUND_DATEI), JSON.stringify(Object.assign({}, g, { checkedIds: { probe: rule } })));
  assert.doesNotThrow(fertigen, 'positive control: a complete rule builds');
  for (const k of MARKUP_UND_TEXTDATEI) {
    fs.writeFileSync(path.join(o, SR.GRUND_DATEI), JSON.stringify(Object.assign({}, g, { [k]: Array.isArray(g[k]) ? [] : {} })));
    assert.throws(fertigen, new RegExp(k), 'eine leere Angabe: ' + k);
  }
  fs.writeFileSync(path.join(o, SR.GRUND_DATEI), JSON.stringify(Object.assign({}, g, { sourceModules: [{ address: 'http://beispielhaus.example/x', text: 'studio:x.text' }] })));
  assert.throws(fertigen, /sourceModules\[0\]/, 'nur https');
  fs.writeFileSync(path.join(o, SR.GRUND_DATEI), JSON.stringify(Object.assign({}, g, { footerTexts: [{ id: 'unbekannt', text: 'studio:x.text' }] })));
  assert.throws(fertigen, /footerTexts: unbekannt is no legal text/);
  fs.writeFileSync(path.join(o, SR.GRUND_DATEI), JSON.stringify(g));
  const recht = JSON.parse(fs.readFileSync(path.join(o, SR.LEGAL_FILE), 'utf8'));
  for (const [aendern, muster] of [[(r) => { delete r.texte.einreichung; }, /texte\.einreichung/], [(r) => { r.texte.nutzung.stand = ''; }, /texte\.nutzung\.stand/],
    [(r) => { r.reihenfolge.pop(); }, /reihenfolge/], [(r) => { r.haken = {}; }, /gilt oberflaeche, haken: gilt vorlage/]]) {
    const r = nativ(recht); aendern(r);
    fs.writeFileSync(path.join(o, SR.LEGAL_FILE), JSON.stringify(r));
    assert.throws(fertigen, muster);
  }
  fs.unlinkSync(path.join(o, SR.LEGAL_FILE));
  assert.throws(fertigen, /studio-rechtstexte-modul\.json fehlt/);
  fs.unlinkSync(path.join(o, SR.GRUND_DATEI));
  assert.throws(fertigen, /studio-register-grund-modul\.json fehlt/);
  fs.unlinkSync(path.join(o, SR.DATEI));
  assert.throws(fertigen, /studio-register-modul\.json fehlt/);
});

test('[Studio·Register·Markup] die Listen im Markup kommen aus dem Register: eine weitere Zeile im Modul ist eine weitere Zeile auf der Seite; die Quelle trägt keine', () => {
  const { mitRegister } = require('./helfer/studio-register-probe.js');
  const { markupOffen } = require('../tools/lib/studio-register.js');
  assert.deepEqual([...new Set(markupOffen(QUELLE))].sort(), ['addressMaster', 'addressStart', 'footerLinks', 'footerTexts', 'glossary', 'labelLanguages', 'legalMaster', 'legalMore', 'legalStart', 'moduleReaders', 'officeKinds', 'sourceModules']);
  const wie = (html) => ({ arten: [...html.matchAll(/class="as-chip" data-art="([^"]+)"/g)].map((m) => m[1]), anschrift: [...html.matchAll(/ id="(?:as|sd)-([a-z]+)"[^>]* autocomplete="/g)].map((m) => m[1]),
    sprachen: [...html.matchAll(/ id="kv-label-([a-z]+)"/g)].map((m) => m[1]), leser: [...html.matchAll(/<option value="([^"]+)" data-t="studio:[^"]*"><\/option>/g)].map((m) => m[1]), glossar: [...html.matchAll(/<dt[^>]* data-t="([^"]+)"/g)].map((m) => m[1]) });
  const r = SR.registerLesen(), ab = wie(mitRegister(QUELLE));
  assert.deepEqual(wie(QUELLE).arten.concat(wie(QUELLE).sprachen), []);
  const fest = wie(QUELLE).glossar;   // die Fragen und Antworten daneben
  assert.ok(fest.every((k) => !SR.registerLesen().glossary.some((x) => x.term === k)));
  assert.deepEqual(ab.arten, r.officeKinds.map((k) => k.id));
  assert.deepEqual(ab.sprachen, r.labelLanguages.map((l) => l.language));
  assert.deepEqual(ab.glossar.filter((k) => !fest.includes(k)), r.glossary.map((x) => x.term));
  // Die Ausgangsmodule einer Übersetzung: Adresse und Name aus dem Register, ohne Eintrag kein Absatz.
  const links = (html) => [...html.matchAll(/<a href="([^"]+)" target="_blank" rel="noopener" data-t="(studio:ausgangsmodul[^"]+)"><\/a>/g)].map((z) => ({ address: z[1], text: z[2] }));
  assert.ok(r.sourceModules.length > 0);
  assert.deepEqual([links(QUELLE), links(mitRegister(QUELLE)), links(mitRegister(QUELLE, (x) => { x.sourceModules = []; }))], [[], r.sourceModules, []]);
  assert.ok(!mitRegister(QUELLE, (x) => { x.sourceModules = []; }).includes('data-t="studio:dieAusgangsmoduleLiegenVeroeffentlicht.text"'));
  for (const l of r.moduleReaders) assert.ok(ab.leser.includes(l.id), l.id);
  const mehr = wie(mitRegister(QUELLE, (x) => { x.officeKinds.push({ id: 'imkerei', text: 'studio:probe.text' }); x.labelLanguages.push({ ...x.labelLanguages[0], language: 'es' }); x.glossary.push({ term: 'studio:probe.wort', text: 'studio:probe.text' });
    x.moduleReaders.push({ id: 'probe', text: 'studio:probe.text' }); }));
  assert.deepEqual([mehr.arten.at(-1), mehr.sprachen.at(-1), mehr.glossar.includes('studio:probe.wort'), mehr.leser.includes('probe')], ['imkerei', 'es', true, true]);
});

test('[Studio·Register·Textdatei] Wörter und Spaltennamen einer Textdatei kommen aus dem Register', () => {
  const { mitRegister } = require('./helfer/studio-register-probe.js');
  const lies = (g) => nativ(vm.runInContext('[CSV_TYPE_WORDS, CSV_REQUIRED_WORDS]', g.sandbox));
  const [ab] = lies(ladeGenerator());
  assert.deepEqual([ab.freitext, ab.date, ab.bool, ab.person], ['text', 'datum', 'jaNein', 'ref']);
  const [mit, pflicht] = lies(ladeGenerator({ html: mitRegister(QUELLE, (x) => { x.csvWords.es = { types: { fecha: 'datum' }, required: ['si'] }; }) }));
  assert.deepEqual([mit.fecha, pflicht.includes('si'), ab.fecha], ['datum', true, undefined], 'eine weitere Sprache kommt allein durch ihre Zeile');
});

test('[Studio·Register·Anschrift] fehlt ein Teil der Anschrift, den der gezeichnete Antrag bindet, wird kein Studio gebaut; die Reihenfolge ist frei', () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'anschrift-'));
  try {
    for (const f of fs.readdirSync(path.join(REPO, 'tools')).filter((n) => n.endsWith('.json'))) fs.copyFileSync(path.join(REPO, 'tools', f), path.join(ordner, f));
    const datei = path.join(ordner, 'studio-register-grund-modul.json');
    const heil = JSON.parse(fs.readFileSync(datei, 'utf8'));
    const mit = (felder) => { fs.writeFileSync(datei, JSON.stringify({ ...heil, addressFields: felder })); return SR.registerLesen(ordner); };
    const f = heil.addressFields;
    assert.deepEqual(mit([...f].reverse()).addressFields.map((x) => x.id), ['land', 'ort', 'plz', 'strasse'], 'Gegenprobe: andere Reihenfolge');
    assert.throws(() => mit(f.filter((x) => x.id !== 'plz')), /addressFields: plz \(required\)/);
    assert.throws(() => mit(f.map((x) => (x.id === 'plz' ? { ...x, required: false } : x))), /addressFields: plz \(required\)/);
    assert.throws(() => mit([...f, { ...f[0], id: 'region' }]), /addressFields: region \(unknown\)/);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[Studio·Register·Fußzeile] welche Seiten die Fußzeile nennt, steht im Register: Zeilen wie zuvor; ohne Adresse im Marken-Modul oder ohne Text kein Studio', () => {
  const { mitRegister } = require('./helfer/studio-register-probe.js');
  const zeile = (id, brand, text) => `    <a class="link-knopf" id="fuss-${id}" href="#" data-marke-href="${brand}" target="_blank" rel="noopener noreferrer"><span data-t="studio:${text}.text"></span> <span data-glyph="external"></span></a>\n`;
  const vorher = zeile('register', 'register', 'register') + zeile('website', 'website', 'vivodepotDe') + zeile('impressum', 'impressum', 'impressum') + zeile('datenschutzerklaerung', 'datenschutz', 'datenschutzerklaerung');
  assert.ok(mitRegister(QUELLE).includes(vorher));
  assert.doesNotMatch(QUELLE, /data-marke-href="(?:impressum|datenschutz)"/);
  assert.match(mitRegister(QUELLE, (x) => { x.footerLinks = [{ id: 'kontakt', brand: 'kontaktseite', text: 'studio:probe.kontakt' }]; }), /<div class="fuss-links">[\s\S]*data-marke-href="kontaktseite"[\s\S]*<\/footer>/);
  const module = F.oberflaecheLesen(path.join(REPO, 'tools')), register = SR.registerLesen();
  assert.deepEqual(F.registerLuecken(register, module), []);
  assert.deepEqual(F.registerLuecken({ ...register, footerLinks: [{ id: 'kontakt', brand: 'kontaktseite', text: 'studio:probe.kontakt' }] }, module), ['studio:probe.kontakt', 'kontaktseite'], 'Rot-Beweis');
});
/* Die Zeilen der Rechtsangaben, wie sie bis 24.12.2026 fest im Markup standen. */
const LEGAL_BEFORE = Object.freeze([
  `          <div class="as-breit"><label class="as-feld" for="as-rechtsform"><span data-t="studio:rechtsform.text"></span></label>
            <input type="text" id="as-rechtsform" class="as-eingabe" list="as-rechtsform-liste" autocomplete="off" maxlength="120"><datalist id="as-rechtsform-liste"></datalist></div>
`, `            <div class="voll">
              <label for="sd-rechtsform" class="muss" data-t="studio:rechtsform.text"></label>
              <input type="text" id="sd-rechtsform" aria-required="true" list="sd-rechtsform-liste" autocomplete="off" maxlength="120">
              <datalist id="sd-rechtsform-liste"></datalist>
            </div>
`, `              <div>
                <label for="sd-ustid"><span class="nur-fach" data-t="studio:ustIdFallsVorhanden.text"></span><span class="nur-einfach" data-t="studio:umsatzsteuerNummerFallsVorhanden.text"></span></label>
                <input type="text" id="sd-ustid">
              </div>
`]);
test('[Studio·Register·Rechtsangaben] Rechtsform und Steuernummer: die Seite wie zuvor, die Quelle ohne sie, ein anderer Rechtsraum allein durch das Modul', () => {
  const { mitRegister } = require('./helfer/studio-register-probe.js');
  const ab = mitRegister(QUELLE);
  for (const zeilen of LEGAL_BEFORE) { assert.ok(ab.includes(zeilen), zeilen.trim().slice(0, 90)); assert.ok(!QUELLE.includes(zeilen)); }
  assert.doesNotMatch(QUELLE, /(?:as|sd)-(?:rechtsform|ustid)/);
  assert.doesNotMatch(QUELLE, /studio:(?:ustIdFallsVorhanden|umsatzsteuerNummerFallsVorhanden|dieUstIdnr|rechtsform)\.text/);
  // Ein anderer Rechtsraum: eine eigene Nummer, verlangt, mit eigener Beschriftung; dazu eine andere Beschriftung der Rechtsform.
  const anders = mitRegister(QUELLE, (x) => { x.legalFields = [{ ...x.legalFields[0], text: 'studio:probe.form' },
    { id: 'nummer', key: 'ustId', detail: 'taxId', text: 'studio:probe.nummer', named: 'studio:probe.dieNummer', required: true, maxLength: 9, invalid: 'studio:probe.falsch', shown: 'studio:probe.falschGezeigt' }]; });
  assert.match(anders, /<label for="sd-nummer" class="muss" data-t="studio:probe\.nummer"><\/label>\n\s*<input type="text" id="sd-nummer" aria-required="true" maxlength="9">/);
  assert.match(anders, /<label for="sd-rechtsform" class="muss" data-t="studio:probe\.form">/);
  assert.doesNotMatch(anders, /sd-ustid|studio:ustIdFallsVorhanden\.text"/);
  const { sandbox } = ladeGenerator({ html: anders });
  const lies = (ausdruck) => nativ(vm.runInContext(ausdruck, sandbox));
  assert.deepEqual(lies("[ANTRAG_FELD_EINGABE['herausgeberin.taxId'], ANTRAG_FELD_NAMEN['herausgeberin.taxId'], STAMMDATEN_FEHLER_FELD['studio:probe.falsch']]"), ['sd-nummer', 'studio:probe.dieNummer', 'sd-nummer']);
  const zahl = (nummer) => lies('validiereStammdaten(baueAnbieter({ anbieterName: "Imkerei", ustId: ' + JSON.stringify(nummer) + ' })).length');
  assert.equal(zahl('1234567890') - zahl('123456789'), 1, 'die Länge aus dem Modul gilt');
});
test('[Studio·Register·Rechtsangaben] die Datei zum Antrag trägt dieselben Namen wie zuvor; eine Zeile, die der gezeichnete Text nicht kennt, bricht den Bau ab', () => {
  const { sandbox } = ladeGenerator();
  assert.deepEqual(nativ(vm.runInContext('baueAnbieter({ anbieterName: "Imkerei", rechtsform: "e.V.", ustId: "DE123456789" })', sandbox)).rechtsform, 'e.V.');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'rechtsangaben-')), LAW = 'rechtsraum-de-studio-modul.json';
  try {
    for (const f of fs.readdirSync(path.join(REPO, 'tools')).filter((n) => n.endsWith('.json'))) fs.copyFileSync(path.join(REPO, 'tools', f), path.join(ordner, f));
    fs.copyFileSync(vorlageAufloesen(REPO, path.join(REPO, 'tools', LAW)), path.join(ordner, LAW));   // the public tree has the invented counterpart in its place
    const datei = path.join(ordner, 'studio-register-grund-modul.json'), heil = JSON.parse(fs.readFileSync(datei, 'utf8'));
    const mit = (felder) => { fs.writeFileSync(datei, JSON.stringify({ ...heil, legalFields: felder })); return SR.registerLesen(ordner).legalFields; };
    const [form] = heil.legalFields, raum = path.join(ordner, LAW), deutsch = JSON.parse(fs.readFileSync(raum, 'utf8')), [nummer] = deutsch.legalFields;
    assert.equal(heil.legalFields.length, 1, 'das Registermodul trägt nur die Rechtsform');
    assert.deepEqual(SR.registerLesen(ordner).legalFields, [form, nummer], 'die Steuernummer kommt aus dem Modul des Rechtsraums');
    const { legalFields, ...ohneNummer } = deutsch; fs.writeFileSync(raum, JSON.stringify(ohneNummer));
    assert.deepEqual(mit([form]).map((x) => x.id), ['rechtsform'], 'ohne Steuernummer');
    assert.throws(() => mit([nummer]), /legalFields: rechtsform \(required\)/);
    assert.throws(() => mit([{ ...form, required: false }]), /legalFields: rechtsform \(required\)/);
    assert.throws(() => mit([form, { ...nummer, key: 'steuernummer' }]), /legalFields: steuernummer \(unknown or twice\)/);
    assert.throws(() => mit([form, nummer, { ...nummer, id: 'zweite' }]), /legalFields: ustId \(unknown or twice\)/);
    assert.throws(() => mit([{ ...form, maxLength: 400 }]), /legalFields: rechtsform \(maxLength\)/);
    assert.throws(() => mit([{ ...form, shown: undefined }]), /legalFields: rechtsform \(invalid, shown, maxLength\)/);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[Studio·Register·Rechtsangaben] der Name der Steuernummer steht nur im Modul; Paket und Antragsdatei tragen dieselben Namen wie zuvor', async () => {
  const { mitRegister } = require('./helfer/studio-register-probe.js');
  assert.doesNotMatch(QUELLE, /\bustId\b|\btaxId = /);
  const angaben = { anbieterName: 'Imkerei', rechtsform: 'e.V.', ustId: ' DE123456789 ', strasse: 'Weg 1', plz: '10115', ort: 'Berlin', land: 'Deutschland', rechtsraum: 'DE', kontaktEmail: 'a@b.example' };
  const bauen = async (html) => {
    const { sandbox } = ladeGenerator(html ? { html } : undefined);
    const a = sandbox.baueAnbieter(angaben);
    const jwk = { kty: 'OKP', crv: 'Ed25519', x: 'A'.repeat(43) };
    const { datei } = await sandbox.baueAntragsdatei({ anbieter: a, antragId: 'a'.repeat(32), ausstelltag: '2026-12-24', publicJwk: jwk });
    return [nativ(a), nativ(datei.herausgeberin)];
  };
  const [paket, antrag] = await bauen();
  assert.equal(paket.ustId, 'DE123456789');
  assert.deepEqual(Object.keys(paket).slice(-3), ['ustId', 'rechtsform', 'rechtsraum'], 'die Folge im Paket bleibt');
  assert.deepEqual(antrag, { name: 'Imkerei', land: 'Deutschland', rechtsform: 'e.V.', strasse: 'Weg 1', plz: '10115', ort: 'Berlin', taxId: 'DE123456789', rechtsraum: 'DE' });
  assert.deepEqual(Object.keys(antrag), ['name', 'land', 'rechtsform', 'strasse', 'plz', 'ort', 'taxId', 'rechtsraum']);
  const [ohne] = await bauen(mitRegister(QUELLE, (x) => { x.legalFields = x.legalFields.slice(0, 1); }));
  assert.equal('ustId' in ohne, false, 'Rot-Beweis: ohne die Zeile des Moduls kennt das Studio die Nummer nicht');
});

test('[Studio·Register·Ungefertigt] die Quelldatei startet, kennt keinen Bereich und nennt, was fehlt', () => {
  const nackt = ladeGenerator({ nackt: true });
  const lies = (g, ausdruck) => nativ(vm.runInContext(ausdruck, g.sandbox));
  assert.deepEqual(lies(nackt, 'fertigungLuecken()'), ['studioRegister', 'SUBMISSION_SCHEMA', 'ANFRAGE_SCHEMA']);
  assert.deepEqual(lies(nackt, '[BEREICHE.length, FELDKATALOG.length, STUDIO_RECHTSRAEUME.length, RECHTSRAUM_BEKANNT.length]'), [0, 0, 0, 0]);
  assert.match(lies(nackt, "T('studio:studioUnvollstaendigEsFehlt.text', { p1: fertigungLuecken().join(', ') })"), /studioUnvollstaendigEsFehlt/, 'die Quelldatei trägt auch keinen Text, die Meldung zeigt die Kennung');
  vm.runInContext('boot()', nackt.sandbox);
  assert.deepEqual(lies(ladeGenerator(), 'fertigungLuecken()'), [], 'gefertigt fehlt nichts');
});
