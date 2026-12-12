'use strict';
/* Die Sprache eines Logikmoduls kommt aus dem Textsatz (05.12.2026, Grundkonzept: eine neue Sprache entsteht allein durch ein
   Textsatz-Modul). Je Sprache eine eigene Moduldatei hieß: jede neue Sprache braucht ein neues Template. Der Kern liest darum
   auch Titel, Beschriftungen, Spaltenlücken und Dateibasis unter `dok:<id>…`; die Form der Schlüssel steht an einer Stelle
   (tools/lib/logikmodul-textsatz.js). Geprüft mit einem erfundenen Modul und einer erfundenen dritten Sprache XA.
   Rot-Beweis: ohne die Schlüssel zeigt XA den deutschen Text. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeKern } = require('./load-kern.js');
const { logikModulTexte } = require('../tools/lib/logikmodul-textsatz.js');

const PW = 'probe-logikmodul-textsatz-2026-12-05';
const ID = 'probe-auszug-textsatz';
const MODUL = Object.freeze({
  modulTyp: 'logikModul', id: ID, titel: 'Probe-Auszug', sektor: 'advanceCare', moduleVersion: 1, herkunft: 'Probe',
  datenSchema: { instrumente: { typ: 'listenfeldAlleVerbunden', sektor: 'advanceCare', feld: 'provisionInstruments', unterfelder: ['instrument', 'form'], sensibelErlaubt: true } },
  abschnitte: [{ titel: 'Teil eins', bloecke: [
    { typ: 'immer', texte: ['Ein fester Satz.'] },
    { typ: 'frageAntwortOderLuecke', feldId: 'instrumente', frage: 'Welche Verfügungen?', luecke: '— nichts erfasst —',
      format: { typ: 'zeilen', beschriftungen: [null, 'in der Form'], spaltenLuecken: [null, '— Form ergänzen —'], trenner: '; ' } },
  ] }],
  dokAusgabe: { h1: 'Probe-Auszug Kopf', herkunftText: 'Aus dem Depot.', fussText: ' · Probe', toolbarHinweis: 'Zur Probe.',
    unterschrift: false, unterschriftErsatzHinweis: 'Ersetzt nichts.', dateiBasis: 'Probe-Auszug', knopfAttr: 'probe-auszug-dokument' },
});
const DE = logikModulTexte(MODUL);
const XA = Object.fromEntries(Object.entries(DE).map(([k, v]) => [k, k.endsWith('.dateiBasis') ? 'XA-Sample' : 'XA ' + v.trim()]));

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'logikmodul-textsatz-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

/* Der Kern kennt eine Kennung, wenn das Sprachmodul des Produkts sie führt: die Probe legt die deutschen Schlüssel in eine Kopie. */
function kern() {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-de-modul.json'), 'utf8'));
  Object.assign(m.texte, DE);
  const pfad = path.join(TMP, 'textsatz-de-modul.json');
  fs.writeFileSync(pfad, JSON.stringify(m));
  return ladeKern({ textsatzDeModulPfad: pfad, backen: true }).V; // `backen`: auch ein Kern über KERN_HTML_PATH bekommt das Produkt
}
const ZEILEN = [{ id: 'z-1', instrument: 'will', form: 'eigenhaendig' }, { id: 'z-2', instrument: 'contract-of-inheritance' }];
async function depot(sprache, xaTexte, zeilen = ZEILEN) {
  const V = kern();
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.logikModule = [JSON.parse(JSON.stringify(MODUL))];
  d.sektoren.advanceCare = { provisionInstruments: JSON.parse(JSON.stringify(zeilen)) };
  if (sprache) { d.textsprache = sprache; d.textsatzModule = [{ id: 'xa', sprache, moduleVersion: 1, texte: xaTexte }]; }
  V.setData(d);
  if (sprache) {
    assert.equal(V._textsatzModuleAusDepotAnmelden(V.getData()), 1, 'Vorbedingung: das dritte Modul ist angemeldet');
    V.textsatzNeuAnwenden();
  }
  return V;
}
const druck = (V) => String(V.dokumentHTML(ID)).replace(/<[^>]+>/g, '|');
const karte = (V) => V.logikModuleAlsKarten().find((k) => k.id === ID);

test('[Form] die Schlüssel eines Logikmoduls', () => {
  assert.deepEqual(Object.keys(DE), [
    'dok:' + ID + '.titel',
    'dok:' + ID + '#0.titel',
    'dok:' + ID + '#0/0.texte[0]',
    'dok:' + ID + '#0/instrumente.frage',
    'dok:' + ID + '#0/instrumente.luecke',
    'dok:' + ID + '#0/instrumente.beschriftungen[1]',
    'dok:' + ID + '#0/instrumente.spaltenLuecken[1]',
    'dok:' + ID + '.h1',
    'dok:' + ID + '.herkunftText',
    'dok:' + ID + '.unterschriftErsatzHinweis',
    'dok:' + ID + '.fussText',
    'dok:' + ID + '.toolbarHinweis',
    'dok:' + ID + '.dateiBasis',
  ]);
});

test('[Deutsch] ohne drittes Modul stehen Titel, Beschriftung, Lücke und Dateiname deutsch', async () => {
  const V = await depot();
  const t = druck(V);
  for (const s of ['Probe-Auszug Kopf', 'Welche Verfügungen?', 'in der Form: ', '— Form ergänzen —']) assert.ok(t.includes(s), s);
  assert.equal(karte(V).titel, 'Probe-Auszug');
  assert.match(V._dokumentDateiname(ID, 'pdf'), /Probe-Auszug/);
});

test('[Dritte Sprache] ein eingeschobenes Textsatz-Modul liefert Titel, Beschriftungen, Spaltenlücke und Dateiname ohne Eingriff', async () => {
  const V = await depot('xa', XA);
  const t = druck(V);
  // Titel und Dateibasis stehen nicht im Druck (unten geprüft); der Hinweis der Werkzeugleiste gehört nicht zum Dokument.
  // Die Lücke druckt nur ohne Zeilen (zweites Depot).
  const lueckeK = 'dok:' + ID + '#0/instrumente.luecke';
  assert.ok(druck(await depot('xa', XA, [])).includes(XA[lueckeK]), 'die Lücke steht in der dritten Sprache');
  const nichtImDruck = ['dok:' + ID + '.titel', 'dok:' + ID + '.dateiBasis', 'dok:' + ID + '.toolbarHinweis', lueckeK];
  for (const k of Object.keys(XA).filter((x) => !nichtImDruck.includes(x))) assert.ok(t.includes(XA[k]), k + ' fehlt im Druck');
  assert.ok(t.includes('XA in der Form: '), 'die Beschriftung steht vor dem Wert');
  assert.equal(karte(V).titel, 'XA Probe-Auszug');
  assert.match(V._dokumentDateiname(ID, 'pdf'), /XA-Sample/);
});

test('[Rot-Beweis] fehlen Titel, Beschriftung und Dateibasis im dritten Modul, steht dort der deutsche Text', async () => {
  const ohne = Object.assign({}, XA);
  for (const k of ['.titel', '#0/instrumente.beschriftungen[1]', '.dateiBasis']) delete ohne['dok:' + ID + k];
  const V = await depot('xa', ohne);
  assert.equal(karte(V).titel, 'Probe-Auszug');
  assert.ok(!druck(V).includes('XA in der Form'));
  assert.match(V._dokumentDateiname(ID, 'pdf'), /Probe-Auszug/);
});

/* ── Der Erzeuger: aus einem de/en-Paar wird ein Template plus englische Schlüssel ── */
function paar(name, aendern) {
  const dir = fs.mkdtempSync(path.join(TMP, name + '-'));
  const en = JSON.parse(JSON.stringify(MODUL));
  en.titel = 'Sample extract'; en.abschnitte[0].bloecke[1].format.beschriftungen[1] = 'as'; en.dokAusgabe.dateiBasis = 'Sample-extract';
  if (aendern) aendern(en);
  fs.writeFileSync(path.join(dir, 'vivodepot-' + ID + '-logikmodul.json'), JSON.stringify(MODUL));
  fs.writeFileSync(path.join(dir, 'vivodepot-' + ID + '-logikmodul-en.json'), JSON.stringify(en));
  const daten = path.join(dir, 'daten.js');
  const backen = () => execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'pro-dok-textsatz-backen.js'), ID, '--vorlagen', dir, '--daten', daten],
    { stdio: 'pipe' });
  return { dir, daten, backen, enPfad: path.join(dir, 'vivodepot-' + ID + '-logikmodul-en.json') };
}

test('[Erzeuger] schreibt die englischen Schlüssel und entfernt die -en-Datei', () => {
  const p = paar('gut');
  p.backen();
  const t = require(p.daten).TEXTSATZ_EN_PRO_DOK;
  assert.deepEqual(Object.keys(t), Object.keys(DE));
  assert.equal(t['dok:' + ID + '.titel'], 'Sample extract');
  assert.equal(t['dok:' + ID + '#0/instrumente.beschriftungen[1]'], 'as');
  assert.equal(fs.existsSync(p.enPfad), false);
});

test('[Erzeuger] unterscheidet sich das Paar in mehr als den Texten, bricht er ab und lässt alles stehen', () => {
  const p = paar('struktur', (en) => { en.datenSchema.instrumente.unterfelder = ['instrument']; });
  assert.throws(() => p.backen(), /unterscheiden sich nicht nur in den Texten/);
  assert.equal(fs.existsSync(p.daten), false);
  assert.equal(fs.existsSync(p.enPfad), true);
});
