'use strict';
/* Die Lese-App trägt keine Inhalte im Quelltext (Entscheidung 19.12.2026 „Alles raus aus dem Kern“): Bereiche, Kennungen und die Tabellen für
   ältere Dateien kommen aus Inhalts-Modulen, die der Bau in den Platz AB_WERK_INHALT_QUELLEN setzt.
   (a) kein Bereich, Abschnitt oder Feld als Literal, der Platz ist leer · (b) gebaut trägt sie genau die Module · (c) fehlt eines, wird sie
   nicht gebaut · (d) ohne Module zeigt sie jeden Bereich und jedes Feld einer Datei mit Kennung; der Inhalt ist als hinterlegt gekennzeichnet,
   weil dann niemand sagen kann, ob das Feld sensibel ist · (e) fehlt eine Umzugstabelle, bleibt eine ältere Datei, wie sie ist, und jedes
   Feld steht da, mit Inhalt oder gekennzeichnet, statt halb umgestellt zu werden · (f) ein anderes Modul ergibt andere Bereiche. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');
const L = require('../tools/lib/lese-fertigen.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
const { imOeffentlichenZuschnitt } = require('../tools/lib/wurzel-kopfzeile.js');
const { kernMitBibliotheken } = require('../tools/lib/bibliotheken-einsetzen.js');

const QUELLE = fs.readFileSync(LESEN_PATH, 'utf8');
const PLATZ = /\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = (.*);\n\/\* AB_WERK_INHALT_QUELLEN:END \*\//;
const flach = (x) => JSON.parse(JSON.stringify(x));
const REPO = path.join(__dirname, '..');
const OEFFENTLICH = imOeffentlichenZuschnitt(REPO);
/* Die Module der Lese-App: im Kanon das interne Rezept, im öffentlichen Zuschnitt das öffentliche mit den Gegenstücken der Vorlagen. */
const REZEPT_MODULE = OEFFENTLICH
  ? JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'lib', 'lese-rezept-oeffentlich.json'), 'utf8')).module
    .map((n) => ({ basisname: path.basename(n), roh: JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, path.join(REPO, 'tools', n)), 'utf8')) }))
  : L.leseRezeptLesen(path.join(REPO, 'tools')).module;
const INHALTE = REZEPT_MODULE.map((m) => m.roh).filter((m) => m.modulTyp === 'inhalt' && !m.inhalt.startsWith('card-'));
const modul = (k) => INHALTE.find((m) => m.inhalt === k);
const GELESEN = [...new Set([...QUELLE.matchAll(/\binhaltAusModul\('([a-z0-9-]+)'/g)].map((m) => m[1]))].sort();
const lade = (abWerkInhalt) => ladeLesen({ html: QUELLE, abWerkInhalt }).V;

// Erfundene ältere Datei: Bereiche und Felder unter den früheren Kennungen, keine Angabe als sensibel geführt.
const ALT = Object.freeze({ schemaVersion: 40, menschen: [], sektoren: {
  identitaet: { vorname: 'Hedwig', nachname: 'Muster' },
  finanzen: { konto_haupt_bank: 'Beispielbank' },
  vorsorge: { testament_vorhanden: 'ja', testament_ort: 'Schreibtisch' } } });
/* Every field of an unconverted file is named, with its content or with the mark that it is held back; nothing is missing without a word. */
const heldBack = (V) => (alleSichten(V).match(/zurueckgehalten-marke/g) || []).length;
function everyFieldStands(V, sektoren, where) {
  const h = alleSichten(V);
  const fields = Object.values(sektoren).flatMap((b) => Object.entries(b));
  for (const [id] of fields) assert.ok(h.includes('>' + id + '<'), where + ': ' + id + ' ist nicht zu sehen');
  assert.equal(heldBack(V), fields.filter(([, v]) => !h.includes('>' + v + '<')).length, where + ': wo der Inhalt fehlt, steht die Kennzeichnung');
  return h;
}

test('[Lese-App·Inhalte] (a) im Quelltext steht kein Bereich und kein Feld, der Platz ist leer', () => {
  assert.equal(PLATZ.exec(QUELLE)[1], 'Object.freeze([])');
  const bereiche = modul('lese-bereiche').eintraege;
  assert.ok(bereiche.length > 10, 'Vorbedingung: das Modul trägt die Bereiche');
  const saetze = bereiche.flatMap((b) => [b.einfuehrungstext, ...(b.sektionen || []).flatMap((s) => (s.felder || []).map((f) => f.hint))]).filter((t) => t && t.length > 30);
  assert.ok(saetze.length > 20, 'Vorbedingung: Sätze zum Suchen');
  assert.deepEqual(saetze.filter((t) => QUELLE.includes(t)), []);
  assert.ok(!/"id": "(identity|health|advanceCare)"/.test(QUELLE));
});

const APP_ANGABEN = require('../tools/lib/app-angaben.js').angabenModule().map((roh, i) => ({ roh, basisname: 'app-angaben-' + i + '.json' }));
const gebautAus = (module) => P.leseTextErzeugen(kernMitBibliotheken(listenFuellen(QUELLE)), { unsignierteModule: module.concat(APP_ANGABEN) }).text;

test('[Lese-App·Inhalte] (b) gebaut trägt sie genau die Module, die sie liest, wortgleich', () => {
  assert.deepEqual(INHALTE.map((m) => m.inhalt).sort(), GELESEN, 'das Rezept nennt genau die gelesenen Tabellen');
  const gebaut = OEFFENTLICH ? gebautAus(REZEPT_MODULE) : L.leseGefertigtLesen(null, { pflicht: true });
  const { V } = ladeLesen({ html: gebaut });
  assert.deepEqual(flach(V.SEKTOREN), modul('lese-bereiche').eintraege);
  assert.deepEqual(flach(V.TEXTSATZ_EINGEBAUT_LESEN), modul('lese-kennungen').eintraege);
  // Die Lese-App je Produkt: das Rezept bringt die Tabellen des Kerns mit, die der Lese-App kommen dazu.
  if (OEFFENTLICH) return;   // die Vorlagen der vier Produkte gehen nicht hinaus
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  for (const p of PRODUKTE) {
    const liste = L.mitEigenenModulen(modulDateienFuer(p).map((d) => ({ basisname: path.basename(d), roh: JSON.parse(fs.readFileSync(d, 'utf8')) })));
    const text = P.leseTextErzeugen(kernMitBibliotheken(listenFuellen(QUELLE)), { unsignierteModule: liste }).text;
    assert.deepEqual(JSON.parse(PLATZ.exec(text)[1]).map((m) => m.inhalt).sort(), GELESEN, p.slug);
    assert.deepEqual(flach(ladeLesen({ html: text }).V.SEKTOREN), modul('lese-bereiche').eintraege, p.slug);
  }
});

test('[Lese-App·Inhalte] (c) fehlt eine gelesene Tabelle, wird die Lese-App nicht gebaut und die Meldung nennt sie', () => {
  const module = REZEPT_MODULE.concat(APP_ANGABEN);
  const text = kernMitBibliotheken(listenFuellen(QUELLE));
  P.leseTextErzeugen(text, { unsignierteModule: module });   // Gegenprobe: vollständig baut sie
  for (const k of GELESEN) {
    assert.throws(() => P.leseTextErzeugen(text, { unsignierteModule: module.filter((m) => m.roh.inhalt !== k) }), new RegExp('vivodepot-lesen\\.html: dem Rezept fehlen Inhalts-Module, nicht gebaut: ' + k + '$'), k);
  }
});

function alleSichten(V) {
  const ids = [...new Set([...V.SEKTOREN.map((s) => s.id), ...Object.keys(V.getData().sektoren || {})])];
  return ids.map((id) => String(V.sektorHTML(id) || '')).join('\n');
}

test('[Lese-App·Inhalte] (d) ohne Module zeigt sie jeden Bereich und jedes Feld einer Datei mit Kennung, nie eine leere Sicht', () => {
  const V = lade([]);
  assert.equal(V.SEKTOREN.length, 0, 'Vorbedingung: ohne Module kein eingebauter Bereich');
  const datei = { schemaVersion: 113, menschen: [], sektoren: { identity: { givenName: 'Hedwig' }, housing: { rentalContract: 'Mappe grün' } } };
  V.setData(V._foldVollmachtenLesen(flach(datei)));
  assert.deepEqual(flach(V.getData().sektoren), datei.sektoren, 'die Datei selbst bleibt, wie sie ist');
  const h = everyFieldStands(V, datei.sektoren, 'ohne Module');
  for (const t of ['identity', 'housing']) assert.ok(h.includes('>' + t + '<'), t);
  // Welche Felder sensibel sind, steht in den Modulen. Ohne sie ist es von keinem Feld bekannt, darum erscheint kein Inhalt.
  for (const t of ['Hedwig', 'Mappe grün']) assert.ok(!h.includes(t), t + ' erscheint, obwohl nicht bekannt ist, ob das Feld sensibel ist');
  assert.ok(V.sidebarHTML().includes('housing'), 'der Bereich steht in der Navigation');
});

/* Tables that move nothing: names, labels, display and the layout of sheets. Without one of them the file is converted exactly as with all. */
const MOVES_NOTHING = ['acting-person', 'card', 'entry-kinds', 'lese-kennungen', 'list-row-filters', 'quick-view', 'row-references', 'sheet-reader', 'sprach-rahmen'];

test('[Lese-App·Inhalte] (e) fehlt eine Umzugstabelle, bleibt eine ältere Datei unverändert und jedes Feld steht da', () => {
  const dateien = [flach(ALT), flach(require('./fixtures/referenzdepot-schema19.js').baueDepotSchema19())];
  const heben = (V, d) => flach(V._foldVollmachtenLesen(flach(d)));
  const mit = lade(INHALTE);
  const gehoben = dateien.map((d) => heben(mit, d));
  assert.equal(gehoben[0].sektoren.identity.givenName, 'Hedwig', 'Gegenprobe: mit allen Tabellen wird sie umgestellt');
  gehoben.forEach((g, i) => assert.notDeepEqual(g, dateien[i], 'Gegenprobe: die Umstellung ändert Datei ' + i));
  assert.deepEqual(MOVES_NOTHING.filter((k) => !GELESEN.includes(k)), [], 'jede genannte Tabelle wird gelesen');
  for (const k of GELESEN) {
    const V = lade(INHALTE.filter((m) => m.inhalt !== k));
    if (MOVES_NOTHING.includes(k)) {
      dateien.forEach((d, i) => assert.deepEqual(heben(V, d), gehoben[i], k + ': Datei ' + i + ' wird genauso umgestellt wie mit allen Tabellen'));
      continue;
    }
    dateien.forEach((d, i) => assert.deepEqual(heben(V, d), d, k + ': Datei ' + i + ' bleibt, wie sie ist'));
    V.setData(V._foldVollmachtenLesen(flach(ALT)));
    const h = everyFieldStands(V, ALT.sektoren, k);
    assert.ok(!h.includes('Schreibtisch'), k + ': der Aufbewahrungsort ist sensibel und bleibt es auch unter dem früheren Namen');
    // Is the present name of a field known, and is it not sensitive, its content is there.
    if (!['kennungs-zuordnung', 'lese-bereiche'].includes(k)) for (const t of ['Hedwig', 'Muster']) assert.ok(h.includes(t), k + ': ' + t + ' ist nicht zu sehen');
  }
});

test('[Lese-App·Inhalte·Rot-Beweis] ohne den Riegel stellte sie eine ältere Datei halb um', () => {
  const zeile = '  if (!_umzugsModuleDa()) return obj;';
  assert.ok(QUELLE.split(zeile).length > 1, 'Vorbedingung: der Riegel steht im Code');
  const { V } = ladeLesen({ html: QUELLE.split(zeile).join('  '), abWerkInhalt: INHALTE.filter((m) => m.inhalt !== 'lese-altbestand') });
  let gleich = false;
  try { gleich = JSON.stringify(V._foldVollmachtenLesen(flach(ALT)).sektoren) === JSON.stringify(ALT.sektoren); } catch { gleich = false; }
  assert.equal(gleich, false, 'ROT ERWARTET: ohne Riegel ist die Datei verändert oder die Umstellung bricht ab');
});

test('[Lese-App·Inhalte] (f) ein anderes Modul ergibt andere Bereiche, ohne Eingriff in die Lese-App', () => {
  const eigen = { ...modul('lese-bereiche'), eintraege: [{ id: 'zork', label: 'Zork', icon: 'folder', sektionen: [{ id: 'a', label: 'Quax', felder: [{ id: 'eins', label: 'Eins', typ: 'text' }] }] }] };
  const V = lade(INHALTE.map((m) => (m.inhalt === 'lese-bereiche' ? eigen : m)));
  V.setData({ menschen: [], sektoren: { zork: { eins: 'Wert' } } });
  const h = V.sektorHTML('zork');
  for (const t of ['Zork', 'Quax', 'Eins', 'Wert']) assert.ok(h.includes(t), t);
});
