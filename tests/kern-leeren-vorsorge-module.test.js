'use strict';
/* Kern leeren, W07 (22.12.2026; Entscheidung 19.12.2026 „Alles raus aus dem Kern“): Vorsorge und Dokumente kommen aus Inhalts-Modulen
   (vorsorge-dokumente, vorsorge-ablauf, vorsorge-regeln, vorsorge-texte, ausgabe-zwecke) und der Wortlaut aus den Dokument-Modulen.
   Abnahme: ein Vorsorge-Dokument eines anderen Rechtsraums entsteht allein durch Module, ohne Kern-Änderung. Ohne die Module bleibt ein
   Depot, wie es ist, und ein Dokument-Datensatz wird benannt abgewiesen. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
const tempOrdner = [];
after(() => { for (const d of tempOrdner) fs.rmSync(d, { recursive: true, force: true }); });

const QUELLE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const GEBACKEN = /\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = (.*);\n\/\* AB_WERK_INHALT_QUELLEN:END \*\//;
const TABELLEN = ['VORSORGE_MODULE', 'VORSORGE_EINZIGARTIG', 'WIZARD_DOKUMENT_MAP', 'LISTEN_AUSWAHLFORM', 'HERAUSGABE_ZWECK_WEGE', '_MODUL_KARTE',
  'REPRESENTATION_PROOFS', '_VORSORGE_TEXTE'];
const anzahl = (w) => (Array.isArray(w) ? w.length : Object.keys(w).length);
const kopie = (w) => JSON.parse(JSON.stringify(w));

function laden(text) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-raus-w07-'));
  tempOrdner.push(ordner);
  const p = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(p, text);
  return ladeKern({ htmlPfad: p, zusatzBindungen: TABELLEN.concat(['vorsorgeRegalHTML', '_instrumentVorhanden', 'dokumentModulDatensatzUebernehmen']) }).V;
}
// Das Produkt mit umgebauten Inhalts-Modulen; `umbauen` bekommt die gebackene Liste und gibt die neue zurück.
function produktMit(slug, umbauen) {
  const text = testProduktText(QUELLE, { slug });
  const m = GEBACKEN.exec(text);
  assert.ok(m, 'der Produktbau setzt den Steckplatz');
  return text.replace(GEBACKEN, (z) => z.replace(m[1], () => JSON.stringify(umbauen(JSON.parse(m[1])))));
}
const VORSORGE = (m) => /^vorsorge-/.test(m.inhalt);

// Ein Vorsorge-Dokument eines erfundenen Rechtsraums: Eintrag im Regal, Regel der Einzigartigkeit, Auswahlform, Nachweis einer Vertretung. Kein Name davon steht im Kern.
const FREMD = [
  { modulTyp: 'inhalt', inhalt: 'vorsorge-dokumente', moduleVersion: 1, eintraege: [{ id: 'xx-vorsorgeblatt', titel: 'Vorsorgeblatt XX', mehrfach: false,
    herkunft: 'amtlich', karte: { herkunft: 'amtlich' }, form: null, sektor: 'advanceCare', wizardId: null, dokumentTyp: 'xx-care-sheet', istAnlage: false,
    generator: null, listeId: 'provisionInstruments', instrumentTyp: 'xx-care-sheet' }] },
  { modulTyp: 'inhalt', inhalt: 'vorsorge-regeln', moduleVersion: 1, eintraege: { einzigartig: { 'xx-care-sheet': true }, auswahlform: { 'xx-care-sheet': 'neueste' } } },
  { modulTyp: 'inhalt', inhalt: 'representation-proofs', moduleVersion: 1, eintraege: { 'xx-care-sheet': { kinds: ['vollmacht'], dateField: 'dateOfLastChange' } } },
];

test('[Kern leeren W07] der Kern trägt die Tabellen der Vorsorge nicht mehr als Literal', () => {
  for (const n of ['VORSORGE_MODULE', 'VORSORGE_EINZIGARTIG', 'WIZARD_DOKUMENT_MAP', 'HERAUSGABE_ZWECK_WEGE', 'HERAUSGABE_ZWECK_VORSATZ',
    '_MODUL_KARTE']) {
    const zeile = QUELLE.split('\n').filter((z) => z.startsWith('const ' + n + ' = '));
    assert.equal(zeile.length, 1, n);
    assert.doesNotMatch(zeile[0], /'[^']*'/, n);
  }
});

test('[Kern leeren W07] ein Vorsorge-Dokument eines anderen Rechtsraums entsteht allein durch Module', async () => {
  const wirkung = async (umbauen) => {
    const V = laden(produktMit('privat-de', umbauen));
    await V.depotAnlegen('kern-leeren-w07-pw');
    V.akteurSelbstErklaeren('Maria Mustermann');
    const d = V.getData();
    d.sektoren.advanceCare = { provisionInstruments: [{ id: 'xx-1', instrument: 'xx-care-sheet' }] };
    V.setData(d);
    return { karte: V.__zusatz.vorsorgeRegalHTML('advanceCare').includes('Vorsorgeblatt XX'), einzig: V.__zusatz.VORSORGE_EINZIGARTIG['xx-care-sheet'],
      form: V.__zusatz.LISTEN_AUSWAHLFORM.provisionInstruments['xx-care-sheet'], vertretung: 'xx-care-sheet' in V.__zusatz.REPRESENTATION_PROOFS };
  };
  const ersetzt = await wirkung((ab) => ab.filter((m) => !['vorsorge-dokumente', 'vorsorge-regeln', 'representation-proofs'].includes(m.inhalt)).concat(FREMD));
  assert.deepEqual(ersetzt, { karte: true, einzig: true, form: 'neueste', vertretung: true });
  // Rot-Beweis: ohne die drei Module kennt derselbe Kern das Dokument nicht.
  const ohne = await wirkung((ab) => ab);
  assert.deepEqual(ohne, { karte: false, einzig: undefined, form: undefined, vertretung: false });
});

test('[Kern leeren W07] neben dem deutschen Regal steht ein weiteres Dokument, die deutschen bleiben unverändert', () => {
  const basis = laden(testProduktText(QUELLE, { slug: 'privat-de' }));
  const V = laden(produktMit('privat-de', (ab) => ab.concat([FREMD[0]])));
  assert.deepEqual(V.__zusatz.VORSORGE_MODULE.map((m) => m.id), basis.__zusatz.VORSORGE_MODULE.map((m) => m.id).concat(['xx-vorsorgeblatt']));
  assert.deepEqual(V.INHALT_MODUL_VERWORFEN, []);
});

test('[Kern leeren W07] ohne die Vorsorge-Module bleibt ein Depot unverändert, das Regal ist leer, ein Datensatz wird benannt abgewiesen', async () => {
  const V = laden(produktMit('privat-de', (ab) => ab.filter((m) => !VORSORGE(m))));
  assert.equal(V.__zusatz.VORSORGE_MODULE.length, 0);
  await V.depotAnlegen('kern-leeren-w07-pw');
  V.akteurSelbstErklaeren('Maria Mustermann');
  const d = V.getData();
  d.sektoren.advanceCare = { applicableSituations: ['sterbeprozess'], provisionInstruments: [
    { id: 'vm-1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank', representationInCourt: 'ja' },
    { id: 'w-1', instrument: 'will', storageLocation: 'Beispielordner' }] };
  V.setData(d);
  const vorher = kopie(V.getData().sektoren.advanceCare);
  V.renderContent && V.renderContent();
  assert.equal(V.__zusatz._instrumentVorhanden('will'), false, 'ohne Ort findet der Leser nichts');
  const r = V.__zusatz.dokumentModulDatensatzUebernehmen('patientenverfuegung', { applicableSituations: [] }, {});
  assert.equal(r && r.grund, 'modul-unbekannt', JSON.stringify(r));
  assert.deepEqual(kopie(V.getData().sektoren.advanceCare), vorher, 'nichts geht verloren, nichts kommt dazu');
});

for (const { slug } of PRODUKTE) {
  test('[Kern leeren W07] ' + slug + ' trägt alle Tabellen der Vorsorge und den Satz, dass eine Datei keine wirksame Verfügung ist', () => {
    const V = laden(testProduktText(QUELLE, { slug }));
    for (const n of TABELLEN) {
      assert.ok(anzahl(V.__zusatz[n]) > 0, n);
      assert.ok(Object.isFrozen(V.__zusatz[n]), n);
    }
    assert.equal(V.__zusatz._VORSORGE_TEXTE.kopieHinweis, 'Diese Datei ist eine Kopie des Entwurfs, keine wirksame Verfügung.');
    assert.deepEqual(V.INHALT_MODUL_VERWORFEN, []);
  });
}
