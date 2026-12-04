'use strict';
/* Die Lese-App zeigt die Bereiche des Produkts, das die Datei schrieb. Ein Pro-Produkt trägt die zwölf privaten eingebauten Bereiche
   nicht (`_BEREICH_IDS_ERSETZT`, U2-ADR-348); der Kern blendet sie aus, die Lese-App zeigte sie bisher leer daneben.
   Gebaut an der Quelle: Der Kern schreibt die ersetzte MENGE in die Mitschrift (`bereichsErsatz.ersetzt`, nur Kennungen, `neu` leer,
   also keine neue Definition und kein neuer Abdruck). Die Lese-App blendet einen solchen Bereich aus, solange er keinen Wert trägt;
   ein Bereich mit Wert bleibt immer sichtbar. Der Kern wendet `ersetzt` aus einer Datei weiter nicht an (Stufe 4 der Mitschrift).
   Proben am echten Weg einer Datei (Rezept konfektioniert, Kern schreibt, Lese-App liest):
     1. pro-de und pro-en: die Mitschrift trägt die zwölf Kennungen; die Lese-App zeigt identity und die Pro-Bereiche, keinen privaten.
     2. privat-de: kein Ersatz in der Mitschrift, die Lese-App zeigt alle dreizehn wie bisher.
     3. Ein Pro-Depot mit Tierwert zeigt Tiere.
     4. Eine Altdatei ohne die Angabe zeigt wie bisher alle Bereiche; fremde Kennungen in `ersetzt` blenden nichts aus.
     5. Rot-Beweis: ohne die Ruhe-Prüfung in der Lese-App stehen die zwölf privaten Bereiche wieder in der Seitenleiste. */
const { after } = require('node:test');
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: s. tests/helfer/nur-privat.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
const L = require('../tools/lib/vier-produkte.js');
const LOAD_KERN = require.resolve('./load-kern.js');
const LOAD_LESEN = require.resolve('./load-lesen.js');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lese-ersetzt-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const EINGEBAUT = ['identity', 'people', 'mobility', 'finance', 'health', 'education', 'socialInsurance', 'advanceCare', 'administration',
  'housing', 'emergencyPreparedness', 'pets', 'personal'];

const kerne = new Map();
function kernFuer(slug) {
  if (kerne.has(slug)) return kerne.get(slug);
  const produkt = L.PRODUKTE.find((p) => p.slug === slug);
  const r = konfektionieren({
    ziel: path.join(TMP, slug), slug, modulauswahl: [],
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n',
    unsignierteModulDateien: L.modulDateienFuer(produkt),
  });
  const vorher = process.env.KERN_HTML_PATH;
  process.env.KERN_HTML_PATH = path.join(r.ordner, 'vivodepot.html');
  delete require.cache[LOAD_KERN];
  try {
    const K = require(LOAD_KERN).ladeKern({ blank: true }).V;
    kerne.set(slug, { K, produkt });
    return kerne.get(slug);
  } finally {
    if (vorher === undefined) delete process.env.KERN_HTML_PATH; else process.env.KERN_HTML_PATH = vorher;
    delete require.cache[LOAD_KERN];
  }
}
function depotFuer(slug) {
  const { K } = kernFuer(slug);
  const d = K.leeresDepot();
  K._abWerkStrukturInsDepot(d);
  return d;
}

function lesen(slug, depot, leseDatei) {
  const { produkt } = kernFuer(slug);
  const kopie = JSON.parse(JSON.stringify(depot));
  if (produkt.sprache !== 'de') kopie.textsprache = produkt.sprache;
  const vorher = process.env.LESEN_HTML_PATH;
  if (leseDatei) process.env.LESEN_HTML_PATH = leseDatei;
  delete require.cache[LOAD_LESEN];
  let V;
  try { V = require(LOAD_LESEN).ladeLesen().V; } finally {
    if (vorher === undefined) delete process.env.LESEN_HTML_PATH; else process.env.LESEN_HTML_PATH = vorher;
    delete require.cache[LOAD_LESEN];
  }
  V._bereichsDefinitionenPruefenSynchronLesen(kopie);
  V.setData(kopie);
  V._textsatzModuleAusDepotAnmelden(V.getData());
  V._bereichsModuleAusDepotAnmeldenLesen(V.getData());
  return V;
}
function seitenleiste(V) {
  return [...V.sidebarHTML().matchAll(/<button class="nav-item[^"]*"[^>]*data-sektor="([^"]+)">/g)].map((m) => m[1]);
}
const privat = (ids) => ids.filter((id) => EINGEBAUT.includes(id) && id !== 'identity');

for (const slug of ['pro-de', 'pro-en']) {
  test('[Lese-App·Ersetzt·' + slug + '] die Mitschrift trägt die ersetzte Menge, die Lese-App zeigt identity und die Pro-Bereiche', () => {
    const { K } = kernFuer(slug);
    const d = depotFuer(slug);
    const e = d.abWerkMitschrift.bereichsErsatz;
    assert.deepEqual([...e.ersetzt].sort(), [...K._BEREICH_IDS_ERSETZT].sort(), slug + ': die Menge des Produkts');
    assert.deepEqual([...e.ersetzt].sort(), EINGEBAUT.filter((id) => id !== 'identity').sort(), slug + ': die zwölf privaten');
    assert.deepEqual(e.neu, {}, slug + ': keine Definition im Ersatz, kein neuer Abdruck');
    const ids = seitenleiste(lesen(slug, d));
    assert.deepEqual(privat(ids), [], slug + ': kein privater Bereich in der Seitenleiste');
    assert.ok(ids.includes('identity'), slug + ': identity steht');
    assert.ok(ids.filter((id) => id.startsWith('pro-')).length >= 12, slug + ': die Pro-Bereiche stehen: ' + ids.join(','));
  });
}

test('[Lese-App·Ersetzt·privat-de] kein Ersatz in der Mitschrift, alle dreizehn wie bisher', () => {
  const d = depotFuer('privat-de');
  assert.equal(d.abWerkMitschrift.bereichsErsatz, null);
  const ids = seitenleiste(lesen('privat-de', d));
  assert.deepEqual(EINGEBAUT.filter((id) => !ids.includes(id)), [], 'alle dreizehn: ' + ids.join(','));
});

test('[Lese-App·Ersetzt] ein Bereich mit Wert bleibt sichtbar: ein Pro-Depot mit Tierwert zeigt Tiere', () => {
  const d = depotFuer('pro-de');
  d.sektoren = d.sektoren || {};
  d.sektoren.pets = { pets: [{ id: 't1', petNameSpecies: 'Felix, Katze' }] };
  const ids = seitenleiste(lesen('pro-de', d));
  assert.ok(ids.includes('pets'), 'Tiere stehen: ' + ids.join(','));
  assert.deepEqual(privat(ids), ['pets'], 'nur der Bereich mit Wert kommt dazu');
});

test('[Lese-App·Ersetzt] ein Wert ohne Feld der Definition hält den Bereich sichtbar', () => {
  const d = depotFuer('pro-de');
  d.sektoren = d.sektoren || {};
  d.sektoren.pets = { eigenesFeldOhneDefinition: 'Futter morgens' };
  const ids = seitenleiste(lesen('pro-de', d));
  assert.deepEqual(privat(ids), ['pets'], 'Tiere stehen: ' + ids.join(','));
});

test('[Lese-App·Ersetzt] eine Altdatei ohne die Angabe zeigt alle Bereiche; fremde Kennungen blenden nichts aus', () => {
  const alt = depotFuer('pro-de');
  alt.abWerkMitschrift.bereichsErsatz = null;
  const idsAlt = seitenleiste(lesen('pro-de', alt));
  assert.deepEqual(EINGEBAUT.filter((id) => !idsAlt.includes(id)), [], 'Altdatei: alle dreizehn');
  const fremd = depotFuer('pro-de');
  fremd.abWerkMitschrift.bereichsErsatz = { modulTyp: 'bereichsErsatz', ersetzt: ['pro-finanzen-verbindlichkeiten', 'gibtsnicht', 42], neu: {} };
  const idsFremd = seitenleiste(lesen('pro-de', fremd));
  assert.ok(idsFremd.includes('pro-finanzen-verbindlichkeiten'), 'ein Pro-Bereich lässt sich nicht ausblenden');
  assert.deepEqual(EINGEBAUT.filter((id) => !idsFremd.includes(id)), [], 'ohne eingebaute Kennung bleibt alles');
});

test('[Lese-App·Ersetzt·Rot-Beweis] ohne die Ruhe-Prüfung stehen die zwölf privaten Bereiche wieder in der Seitenleiste', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  const zeile = '  return _ersetzteBereicheLesen().indexOf(s.id) >= 0 && !_bereichTraegtWerteLesen(s);\n';
  assert.equal(html.split(zeile).length, 2, 'die Zeile steht genau einmal in der Lese-App');
  const datei = path.join(TMP, 'lesen-ohne-ruhe.html');
  fs.writeFileSync(datei, html.replace(zeile, '  return false;\n'));
  const ids = seitenleiste(lesen('pro-de', depotFuer('pro-de'), datei));
  assert.equal(privat(ids).length, 12, 'die Mutation trägt den alten Fehler: ' + ids.join(','));
});
