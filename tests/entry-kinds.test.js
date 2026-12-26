'use strict';
/* Kinds of entries (23.12.2026): what an entry of a list carries besides text and code comes from the content module `entry-kinds`.
     (a) no file names a kind or a detail of it; the closed list for areas from a file names the marker and nothing else
     (b) a second, invented kind works by its module alone: row, sentence, separator, PDF block, output, input at the entry
     (c) a definition as earlier versions stored it keeps its kind
     (d) an amount stands as the person or the plan wrote it, in every readable place; without a named kind no field asks for one
     (e) without the module no product is built */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');
const PLATZ = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n)/;
const klar = (w) => JSON.parse(JSON.stringify(w));
const tempOrdner = [];
after(() => { for (const d of tempOrdner) fs.rmSync(d, { recursive: true, force: true }); });
function kernMit(waehlen, optionen) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-kinds-'));
  tempOrdner.push(dir);
  const p = path.join(dir, 'vivodepot.html');
  const voll = ladeKern().html;
  assert.match(voll, PLATZ, 'Vorbedingung: der Steckplatz steht im Produkt');
  fs.writeFileSync(p, voll.replace(PLATZ, (_, a, b, c) => a + JSON.stringify(waehlen(JSON.parse(b))) + c));
  return ladeKern({ htmlPfad: p, ...optionen });
}
const ZUSATZ = { zusatzBindungen: ['_pdfListenEintraegeAnhaengen', 'chipAusgabeZeile', '_ausgabeChipAngaben', 'chipsListed', 'chipListeMitNeuem'] };
/* Invented: a feeding plan for an animal. The texts are keys the text set carries anyway. */
const FUTTER = { marker: 'futterAmChip', register: 'pets.feeding', details: { menge: 'amount', anlass: 'occasion' }, amount: 'menge', rest: 'anlass', suffix: 'sorte',
  listFields: ['sorte', 'lager'], outputFields: ['sorte'], parts: { field: 'zutaten', keys: ['zutat'] },
  row: [{ field: 'name', label: 'btnSpeichern', example: 'btnAbbrechen' }, { field: 'menge', label: 'btnAbbrechen', example: 'btnSpeichern' }],
  document: [{ field: 'menge', label: 'btnAbbrechen' }], texts: { changed: 'btnSpeichern', saved: 'btnSpeichern' } };
const mitFutter = (m) => m.map((x) => (x.inhalt === 'entry-kinds' ? { ...x, eintraege: { ...x.eintraege, feeding: FUTTER } } : x));

test('[Entry kinds] der Kern, die Lese-App und das Studio nennen keine Art und keine ihrer Angaben', () => {
  for (const datei of ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html']) {
    const text = fs.readFileSync(path.join(REPO, datei), 'utf8');
    assert.equal(/CHIP_MEDIKATION|MEDIKATION_REGISTER|MEDIKATION_ZEILE|medikationListe|medikationChip|medikationAngabe/.test(text), false, datei);
    assert.equal(/STRINGS\.medikation(Spalte|Neu|Staerke|Beispiel|Gespeichert)/.test(text), false, datei + ': Texte nennt das Modul');
  }
  const kern = fs.readFileSync(KERN, 'utf8');
  assert.equal(kern.split('dosisAmChip').length - 1, 1, 'nur die geschlossene Liste für Bereiche aus einer Datei nennt das Merkmal');
});

test('[Entry kinds] eine zweite, erfundene Art wirkt allein durch ihr Modul', async () => {
  const k = kernMit(mitFutter, ZUSATZ), V = k.V, Z = V.__zusatz;
  await V.depotAnlegen('pw');
  const feld = { id: 'futter', label: 'Futter', codeListe: 'atc', futterAmChip: true };
  const art = V.entryKindOf(feld);
  assert.equal(art && art.marker, 'futterAmChip');
  const eintrag = { text: 'Heu', name: 'Heu', sorte: 'Bergwiese', menge: '1,5 kg', anlass: 'abends' };
  const html = V.feldInputHTML(feld, [eintrag], null, null);
  assert.match(html, /data-med-feld="menge" value="1,5 kg"/);
  assert.equal(/data-med-feld="dosis"/.test(html), false, 'nur die Felder der eigenen Zeile');
  assert.equal(Z.chipAusgabeZeile(eintrag, 'Heu'), 'Heu Bergwiese · 1,5 kg · abends');
  assert.equal(Z.chipsListed([eintrag], ['x', 'y']), 'x; y', 'ein Komma in der Menge macht das Semikolon zum Trenner');
  const zeile = Z._pdfListenEintraegeAnhaengen({ label: 'x', wert: 'y' }, feld, [eintrag]);
  assert.deepEqual(klar(zeile.eintraege), [[{ label: V.STRINGS.btnSpeichern, text: 'Heu' }, { label: V.STRINGS.btnAbbrechen, text: '1,5 kg' }]]);
  assert.deepEqual(klar(Z._ausgabeChipAngaben(feld, eintrag, null, {})), { name: 'Heu', menge: '1,5 kg', anlass: 'abends', sorte: 'Bergwiese' });
  assert.deepEqual(klar(Z.chipListeMitNeuem([], { ...eintrag, zutaten: [{ zutat: 'Gras' }] })[0]), { ...eintrag, zutaten: [{ zutat: 'Gras' }] }, 'gespeichert wird alles');
  assert.deepEqual(klar(V.entryWithAmount(eintrag, '', art)), { text: 'Heu', name: 'Heu', sorte: 'Bergwiese', anlass: 'abends' });
  // Gegenprobe: ohne das Modul kennt der Kern die Art nicht.
  const ohne = ladeKern();
  assert.equal(ohne.V.entryKindOf(feld), null);
  assert.equal(/data-med-feld="menge"/.test(ohne.V.feldInputHTML(feld, [eintrag], null, null)), false);
});

test('[Entry kinds] eine gespeicherte Definition mit dem Merkmal behält ihre Art, eine ohne Merkmal bekommt keine', () => {
  const { V } = ladeKern();
  const feld = klar(V.feldDefFuer('health', 'medicationOngoing'));
  assert.equal(feld.dosisAmChip, true, 'das Merkmal steht in der Definition, so tragen es auch ältere Dateien');
  assert.equal(V.entryKindOf(feld).register, 'health.medicationOngoing');
  for (const wert of [undefined, false, 'true', 1]) assert.equal(V.entryKindOf({ ...feld, dosisAmChip: wert }), null, String(wert));
});

test('[Entry kinds·Menge] eine Angabe zur Woche oder bei Bedarf steht wortgleich in Zeile, Satz und PDF', () => {
  const { V } = ladeKern(ZUSATZ);
  const feld = V.feldDefFuer('health', 'medicationOngoing');
  for (const dosis of ['1x wöchentlich, montags', 'bei Bedarf 1 Tablette']) {
    const e = { text: 'Beispielol', name: 'Beispielol', dosis };
    assert.ok(V.feldInputHTML(feld, [e], null, 'health').includes('data-med-feld="dosis" value="' + dosis + '"'));
    assert.equal(V.__zusatz.chipAusgabeZeile(e, 'Beispielol'), 'Beispielol · ' + dosis);
    const zeile = V.__zusatz._pdfListenEintraegeAnhaengen({ label: 'x', wert: 'y' }, feld, [e]);
    assert.equal(klar(zeile.eintraege)[0][1].text, dosis);
  }
});

test('[Entry kinds·Bau] ohne das Modul entsteht weder das Produkt noch die Lese-App', () => {
  const module = modulDateienFuer(PRODUKTE.find((x) => x.slug === 'privat-de')).map((p) => ({ basisname: path.basename(p), roh: JSON.parse(fs.readFileSync(p, 'utf8')) }));
  const ohne = module.filter((m) => m.roh.inhalt !== 'entry-kinds');
  assert.equal(ohne.length, module.length - 1, 'das Rezept trägt das Modul genau einmal');
  const lesen = mitBibliothekenLesen(path.join(REPO, 'vivodepot-lesen.html'));
  const bauen = (liste) => P.leseTextErzeugen(lesen, { unsignierteModule: require('../tools/lib/lese-fertigen.js').mitEigenenModulen(liste) }).text;
  assert.ok(bauen(module).includes('dosisAmChip'), 'Gegenprobe: mit dem Modul baut sie');
  assert.throws(() => bauen(ohne), /fehlen Inhalts-Module, nicht gebaut: .*entry-kinds/);
  assert.deepEqual(klar(kernMit((m) => m.filter((x) => x.inhalt !== 'entry-kinds')).V.ENTRY_DETAILS), [], 'der Kern trägt keinen Rückfall');
});
