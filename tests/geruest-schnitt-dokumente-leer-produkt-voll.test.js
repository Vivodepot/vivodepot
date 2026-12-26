'use strict';
/* Gerüst-Schnitt S2+S6 (20.09.2026): AB_WERK_DOKUMENT_MODULE und AB_WERK_DOKUMENTE sind im Gerüst leer,
   der Inhalt kommt aus den Moduldateien des Rezepts.

   Beide Regionen hängen zusammen: bei leerem DOKUMENT_MODULE und gefülltem DOKUMENTE_DE wirft
   _dokumenteAusBuendelMaterialisieren (gefunden === 0). Darum ist die Leerform von DOKUMENTE_DE `null`,
   nicht `{}`. Die Probe prüft am ERZEUGTEN Produkt (konfektioniert, dann gebootet), nicht am gestellten Zustand.
   Seit U2-ADR-507 (Nachtrag 29.10.2026) kommen die Schritte von Patientenverfügung und Vollmacht als Bauplan aus dem Rechtsraum-Modul
   (eingesetzt aus der Bauplan-Ergänzung) und der KI-Korpus aus einer eigenen Datei derselben Region AB_WERK_DOKUMENTE. */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: s. tests/helfer/nur-privat.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
const { PRODUKTE, modulDateienFuer, RECHTSRAUM_BAUPLAN_PFADE, KI_KORPUS_PFAD, DOKUMENTE_DE_PFAD } = require('../tools/lib/vier-produkte.js');
const { ladeIssuer } = require('./load-issuer.js');

const REPO = path.join(__dirname, '..');

function kernLaden(kernPfad, opts) {
  const vorher = process.env.KERN_HTML_PATH;
  if (kernPfad) process.env.KERN_HTML_PATH = kernPfad;
  delete require.cache[require.resolve(path.join(REPO, 'tests', 'load-kern.js'))];
  const { ladeKern } = require(path.join(REPO, 'tests', 'load-kern.js'));
  const { V } = ladeKern(opts || { blank: true });
  if (vorher === undefined) delete process.env.KERN_HTML_PATH; else process.env.KERN_HTML_PATH = vorher;
  delete require.cache[require.resolve(path.join(REPO, 'tests', 'load-kern.js'))];
  return V;
}

function produktKernLaden(slug, modulDateien) {
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'geruest-s2-s6-'));
  try {
    const r = konfektionieren({
      ziel, slug, modulauswahl: [],
      vorDepotKonfigurationInhaltFn: ladeIssuer().V.vorDepotKonfigurationDateiInhalt,
      unsignierteModulDateien: modulDateien,
    });
    return kernLaden(path.join(r.ordner, 'vivodepot.html'));
  } finally {
    fs.rmSync(ziel, { recursive: true, force: true });
  }
}

test('[Gerüst-Schnitt S2+S6] das Gerüst bootet mit leeren Regionen und trägt keinen Dokument-Inhalt', () => {
  const V = kernLaden(null, { blank: true });
  assert.deepEqual([...V.AB_WERK_DOKUMENTE], []);
  assert.deepEqual([...V.AB_WERK_DOKUMENT_MODULE], []);
  assert.equal(V.PV_BMJ.steps.length, 0);
  assert.equal(V.KI_KORPUS.steps.length, 0);
  assert.equal(V.VOLLMACHT_BMJ.steps.length, 0);
  assert.equal(V.PV_MODUL.abschnitte.length, 0);
});

/* Pro P2 (24.10.2026, U2-ADR-243 §9): Pro bietet keine Gesundheit an. Benannt, welche Produkte nur die Schritte der Patientenverfügung
   tragen (die Quelle der ruhenden Festlegungen) und sonst keinen Dokument-Inhalt; alle übrigen tragen alles wie bisher. */
const NUR_FESTLEGUNGEN = Object.freeze(['pro-de', 'pro-en']);

test('[Gerüst-Schnitt S2+S6] jedes Produkt außer Pro trägt die Dokument-Inhalte aus seinen Moduldateien', () => {
  for (const p of PRODUKTE.filter((x) => !NUR_FESTLEGUNGEN.includes(x.slug))) {
    const V = produktKernLaden(p.slug, modulDateienFuer(p));
    assert.equal(V.AB_WERK_DOKUMENT_MODULE.length, 4, p.slug + ': vier Dokumentmodule');
    assert.deepEqual(V.AB_WERK_DOKUMENTE.map((d) => Object.keys(d.dokumente)), [['pvBmj'], ['kiKorpus']],
      p.slug + ': die Textteile der Patientenverfügung und der KI-Korpus, je aus der eigenen Datei');
    assert.ok(!V.documentTextsAbWerk().pvBmj.steps, p.slug + ': die Schritte der Patientenverfügung stehen im Bauplan, nicht hier');
    assert.ok(V.PV_BMJ.steps.length > 0, p.slug + ': PV_BMJ.steps');
    assert.ok(V.KI_KORPUS.steps.length > 0, p.slug + ': KI_KORPUS.steps');
    assert.ok(V.VOLLMACHT_BMJ.steps.length > 0, p.slug + ': VOLLMACHT_BMJ.steps');
    assert.ok(V.PV_MODUL.abschnitte.length > 0, p.slug + ': PV_MODUL.abschnitte');
  }
});

test('[Gerüst-Schnitt S2+S6·Pro] Pro trägt nur die Schritte der Patientenverfügung, kein Dokumentmodul, keinen Korpus, keine Vollmacht', () => {
  const pro = PRODUKTE.filter((x) => NUR_FESTLEGUNGEN.includes(x.slug));
  assert.deepEqual(pro.map((x) => x.slug), [...NUR_FESTLEGUNGEN], 'Voraussetzung: beide Pro-Produkte sind gebaut');
  for (const p of pro) {
    const V = produktKernLaden(p.slug, modulDateienFuer(p));
    assert.equal(V.AB_WERK_DOKUMENT_MODULE.length, 0, p.slug + ': kein Dokumentmodul');
    assert.equal(V.documentTextsAbWerk(), null, p.slug + ': keine Textteile eines Dokuments, kein KI-Korpus');
    assert.ok(V.PV_BMJ.steps.length > 0, p.slug + ': PV_BMJ.steps');
    assert.equal(V.KI_KORPUS.steps.length, 0, p.slug + ': KI_KORPUS.steps');
    assert.equal(V.VOLLMACHT_BMJ.steps.length, 0, p.slug + ': VOLLMACHT_BMJ.steps');
    assert.equal(V.PV_MODUL.abschnitte.length, 0, p.slug + ': PV_MODUL.abschnitte');
  }
});

/* AN OFFERED DOCUMENT IS WHOLE (24.12.2026). Empty counts like missing: a text of a block, the opening sentence, the steps, the origin, the medical
   confirmation and the note on the form. The build refuses the recipe; a kernel that meets the gap all the same does not offer the document. */
const PV = 'patientenverfuegung', KI = 'ki-verfuegung', VM = 'vorsorgevollmacht', BV = 'betreuungsverfuegung', ALLE = [PV, VM, KI, BV];
const angeboten = (V) => ALLE.filter((id) => V.dokumentModulImRezept(id));
const texteVon = (m, name) => (m.find((x) => x.modulTyp === 'dokumente' && x.dokumente[name]) || {}).dokumente[name];
const zeile = (m, id) => m.find((x) => x.inhalt === 'vorsorge-dokumente').eintraege.find((x) => x.id === id);
const satzSetzen = (m, name, wert) => { let n = 0; for (const x of m) if (x.modulTyp === 'textsatz' && x.texte && Object.hasOwn(x.texte, 'strings:' + name + '.text')) { n++; if (wert === undefined) delete x.texte['strings:' + name + '.text']; else x.texte['strings:' + name + '.text'] = wert; } assert.ok(n, 'Vorbedingung: ' + name + ' steht im Textsatz'); };
const plaene = (m, typ) => { const mit = m.filter((x) => x.typen && x.typen[typ] && Array.isArray(x.typen[typ].bauplan)); assert.ok(mit.length, 'Vorbedingung: Bauplan ' + typ); return mit; };
// [case, change of the modules, what the build names, the document that is not offered; null: only the build looks at it]
const LUECKEN = [
  ['ein Text eines Blocks fehlt', (m) => { delete texteVon(m, 'kiKorpus').grundverbot; }, /ki-verfuegung texteAus grundverbot/, KI],
  ['ein Text eines Blocks ist leer', (m) => { texteVon(m, 'kiKorpus').grundverbot = ' '; }, /ki-verfuegung texteAus grundverbot/, KI],
  ['eine Liste von Sätzen ist leer', (m) => { texteVon(m, 'pvBmj').verbindlichkeitKlauseln = []; }, /patientenverfuegung texteAus verbindlichkeitKlauseln/, PV],
  ['ein Satz einer Liste ist leer', (m) => { texteVon(m, 'pvBmj').schlussbemerkungen[1] = ''; }, /patientenverfuegung texteAus schlussbemerkungen/, PV],
  ['eine Einleitung ist null', (m) => { texteVon(m, 'pvBmj').widerrufEinleitung = null; }, /patientenverfuegung einleitungAus widerrufEinleitung/, PV],
  ['die Eröffnung der Patientenverfügung ist leer', (m) => { texteVon(m, 'pvBmj').eingangsformel = ''; }, /patientenverfuegung\.sentence pvBmj\.eingangsformel/, PV],
  ['die ärztliche Bestätigung fehlt', (m) => { delete texteVon(m, 'pvBmj').aerztlicheBestaetigung; }, /patientenverfuegung\.extra\.text pvBmj\.aerztlicheBestaetigung/, PV],
  ['die ärztliche Bestätigung ist leer', (m) => { texteVon(m, 'pvBmj').aerztlicheBestaetigung = ''; }, /patientenverfuegung\.extra\.text pvBmj\.aerztlicheBestaetigung/, PV],
  ['die Quelle der Bestätigung ist falsch geschrieben', (m) => { zeile(m, PV).dokAusgabe.extra.text.teil = 'aerztlicheBestaetigungen'; }, /patientenverfuegung\.extra\.text pvBmj\.aerztlicheBestaetigungen/, PV],
  ['der Formhinweis ist leer', (m) => satzSetzen(m, 'kiFormhinweis', ''), /ki-verfuegung\.extra\.text kiFormhinweis/, KI],
  ['der Formhinweis fehlt', (m) => satzSetzen(m, 'kiFormhinweis'), /ki-verfuegung\.extra\.text kiFormhinweis/, KI],
  ['die Quelle des Formhinweises ist falsch geschrieben', (m) => { zeile(m, KI).dokAusgabe.extra.text.satz = 'kiFormhinweise'; }, /ki-verfuegung\.extra\.text kiFormhinweise/, KI],
  ['der Titel der KI-Verfügung ist leer', (m) => satzSetzen(m, 'kiAnlageTitel', ''), /ki-verfuegung\.h1 kiAnlageTitel/, KI],
  ['die Herkunft der KI-Verfügung ist leer', (m) => satzSetzen(m, 'kiHerkunft', ''), /ki-verfuegung\.herkunftText kiHerkunft/, KI],
  ['die Eröffnung der KI-Verfügung ist leer', (m) => satzSetzen(m, 'kiEingangsformel', ''), /ki-verfuegung\.sentence kiEingangsformel/, KI],
  ['die Eröffnung der Patientenverfügung ist eine Liste', (m) => { texteVon(m, 'pvBmj').eingangsformel = ['Ich']; }, /patientenverfuegung\.sentence pvBmj\.eingangsformel/, null],
  ['der Formhinweis ist eine Zahl', (m) => satzSetzen(m, 'kiFormhinweis', 4), /ki-verfuegung\.extra\.text kiFormhinweis/, null],
  ['ein Text eines Blocks ist ein Objekt', (m) => { texteVon(m, 'kiKorpus').grundverbot = { a: 'Text' }; }, /ki-verfuegung texteAus grundverbot/, KI],
  ...[['ein leeres Objekt', {}], ['null', null], ['ein verschriebener Schlüssel', { saz: 'kiFormhinweis' }], ['ein Schlüssel zu viel', { satz: 'kiFormhinweis', dokument: 'pvBmj' }], ['ein Text statt einer Stelle', 'kiFormhinweis'], ['der Titel', { titel: true }]]
    .map(([was, wert]) => ['die Stelle des Formhinweises ist ' + was, (m) => { zeile(m, KI).dokAusgabe.extra.text = wert; }, /ki-verfuegung\.extra\.text names no text/, null]),
  ...['h1', 'herkunftText', 'fussText', 'toolbarHinweis'].map((ort) => ['die Stelle ' + ort + ' fehlt', (m) => { delete zeile(m, KI).dokAusgabe[ort]; }, new RegExp('ki-verfuegung\\.' + ort + ' names no text'), null]),
  ['es unterschreibt niemand', (m) => { zeile(m, KI).dokAusgabe.unterschriften = []; }, /ki-verfuegung\.unterschriften/, null],
  ['die Schritte der KI-Verfügung sind leer', (m) => { texteVon(m, 'kiKorpus').steps = []; }, /ki-verfuegung steps/, KI],
  ['die Schritte der Patientenverfügung fehlen', (m) => { for (const x of plaene(m, 'living-will')) delete x.typen['living-will']; }, /patientenverfuegung steps/, PV],
  ['die Schritte der Vollmacht fehlen', (m) => { for (const x of plaene(m, 'enduring-power-of-attorney')) delete x.typen['enduring-power-of-attorney']; }, /vorsorgevollmacht steps/, VM],
];
const { produktTextErzeugen } = require('../tools/lib/produkt-text-erzeugen.js');
const KERN_GEFUELLT = require('../tools/lib/ab-werk-listen.js').listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(REPO, 'vivodepot.html')));
const moduleMit = (aendern) => { const l = modulDateienFuer(PRODUKTE[0]).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) })); aendern(l.map((x) => x.roh), l); return l; };
const bauen = (aendern, kern = KERN_GEFUELLT) => produktTextErzeugen(kern, { modulauswahl: [], vorDepotKonfigurationInhaltFn: ladeIssuer().V.vorDepotKonfigurationDateiInhalt, unsignierteModule: moduleMit(aendern) }).text;
// The same recipe in a kernel whose build does not look: the name of the check is gone from the text, the rest stays.
const OHNE_BAUPRUEFUNG = KERN_GEFUELLT.replaceAll('_documentFrameFilled', '_documentFrameIsFilled');
function kernAusText(text) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'geruest-dokument-'));
  try { fs.writeFileSync(path.join(ordner, 'vivodepot.html'), text); return kernLaden(path.join(ordner, 'vivodepot.html')); } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
}

test('[Dokument·Ganz·Bau] der Bau weist ein angebotenes Dokument mit einer Lücke ab und nennt sie; Gegenprobe: unverändert baut es', () => {
  assert.ok(bauen(() => {}).length > 0);
  for (const [fall, aendern, muster] of LUECKEN) assert.throws(() => bauen(aendern), muster, fall);
  assert.throws(() => bauen((m, l) => { l.push({ roh: JSON.parse(JSON.stringify(m.find((x) => x.modulTyp === 'dokumente' && x.dokumente.kiKorpus))), basisname: 'zweite.json' }); }), /document kiKorpus in two files/);
  assert.throws(() => bauen((m) => { for (const x of plaene(m, 'living-will')) x.typen['living-will'].bauplan = []; }), /„living-will" ohne Schritte/, 'leere Schritte im Bauplan');
  assert.throws(() => bauen((m, l) => { l.splice(l.findIndex((x) => x.roh.modulTyp === 'dokumente' && x.roh.dokumente.kiKorpus), 1); }), /ki-verfuegung steps/, 'die ganze Datei fehlt');
});

test('[Dokument·Ganz·Kern] der Kern bietet ein Dokument mit einer Lücke nicht an, kein halbes Blatt; die übrigen bleiben', () => {
  assert.deepEqual(angeboten(kernAusText(bauen(() => {}, OHNE_BAUPRUEFUNG))), ALLE, 'Vorbedingung: ohne Lücke alle vier');
  for (const [fall, aendern, , id] of LUECKEN) {
    if (!id) continue;
    const V = kernAusText(bauen(aendern, OHNE_BAUPRUEFUNG));
    assert.deepEqual(angeboten(V), ALLE.filter((x) => x !== id), fall);
    assert.equal(V.dokumentOeffnen(id), 'dokument-nicht-im-produkt', fall + ': auch über das Ende eines Assistenten nicht');
  }
});

test('[Gerüst-Schnitt S2+S6·Rot-Beweis] ein Produkt ohne Bauplan-Ergänzung und KI-Datei trägt die Dokument-Schritte nicht', () => {
  const p = PRODUKTE[0];
  const weg = [...RECHTSRAUM_BAUPLAN_PFADE, KI_KORPUS_PFAD];
  const ohneDateien = (dateien) => (m, l) => { for (const f of dateien) { const i = l.findIndex((x) => x.basisname === path.basename(f)); assert.ok(i >= 0, 'Voraussetzung: ' + path.basename(f) + ' war in der Liste'); l.splice(i, 1); } };
  assert.throws(() => produktKernLaden(p.slug, modulDateienFuer(p).filter((f) => !weg.includes(f))), /patientenverfuegung steps.*nicht gebaut/, 'der Bau hält vorher an');
  const V = kernAusText(bauen(ohneDateien(weg), OHNE_BAUPRUEFUNG));
  assert.deepEqual(Object.keys(V.documentTextsAbWerk()), ['pvBmj'], 'die Textteile kommen weiter aus der Dokumente-Datei, der KI-Korpus fehlt');
  assert.equal(V.PV_BMJ.steps.length, 0);
  assert.equal(V.VOLLMACHT_BMJ.steps.length, 0);
  assert.equal(V.KI_KORPUS.steps.length, 0);
  assert.ok(V.PV_MODUL.abschnitte.length > 0, 'die Dokumentmodule kommen weiter aus ihren eigenen Dateien');
  assert.deepEqual(angeboten(V), [BV], 'ein Dokument ohne Schritte oder Wortlaut wird nicht angeboten, kein halbes Blatt');
  assert.deepEqual(angeboten(kernAusText(bauen(ohneDateien([DOKUMENTE_DE_PFAD]), OHNE_BAUPRUEFUNG))), [VM, KI, BV], 'nur der Wortlaut der Patientenverfügung fehlt: nur sie fehlt');
});
