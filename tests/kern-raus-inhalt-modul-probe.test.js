'use strict';
/* Kern leeren, W04 (22.12.2026; Entscheidung 19.12.2026 „Alles raus aus dem Kern“): Statuskarten, Ereignis-Achse, Lese-Sichten zwischen
   Bereichen, Leitfelder der Erkennung und Umzugsgruppen kommen aus Inhalts-Modulen (modulTyp `inhalt`, tools/inhalt-module/).
   Abnahme: eine neue Statuskarte und ein neues Ereignis an einem Feld entstehen allein durch ein Modul, ohne Kern-Änderung.
   Der Kern trägt keine dieser Tabellen als Literal, ein Modul mit unbekannter Regel wird verworfen, alle vier Produkte tragen alle Inhalte. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { PRODUKTE, INHALT_MODUL_PFADE } = require('../tools/lib/vier-produkte.js');
const tempOrdner = [];
after(() => { for (const d of tempOrdner) fs.rmSync(d, { recursive: true, force: true }); });

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const QUELLE = fs.readFileSync(KERN, 'utf8');
const PROBE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'kern-raus', 'probe-inhalt-modul.json'), 'utf8'));
const NAMEN = ['SEKTION_STATUSKARTEN_CLUSTER', 'EREIGNIS_ACHSE_FELDER', 'ERKENNUNG_LEITFELDER', '_KORB1_GRUPPEN'];
// Das nackte Gerüst und die Tabelle der Lese-Sichten: sie füllt sich beim Laden aus dem Modul, darum steht sie nicht in NAMEN.
const ALLE = NAMEN.concat(['CROSS_SEKTOR_FELDER', 'EREIGNIS_ACHSE_TRIPEL_EINGEBAUT']);
const anzahl = (w) => (Array.isArray(w) ? w.length : Object.keys(w).length);
const REGION = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\n)[\s\S]*?(\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;
const GEBACKEN = /\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = (.*);\n\/\* AB_WERK_INHALT_QUELLEN:END \*\//;
const NOTFALL_KARTE = /\/\* AB_WERK_CARD:BEGIN \*\/\nconst AB_WERK_CARD = (.*);\n\/\* AB_WERK_CARD:END \*\//;

function laden(text, wahl) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-raus-k4-'));
  tempOrdner.push(ordner);
  const p = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(p, text);
  return ladeKern({ htmlPfad: p, ...wahl }).V;
}
// Ein Text mit genau diesen Inhalts-Modulen im Steckplatz; der Kern selbst bleibt, wie er ist.
function mitModulen(text, module) {
  return text.replace(REGION, (_, a, e) => a + 'const AB_WERK_INHALT_QUELLEN = ' + JSON.stringify(module) + ';\n' + e);
}
const PETS = { id: 'pets', label: 'Haustiere', felder: [{ id: 'pets' }] };

// Die Namen, deren Inhalt in einem Kern-Text wieder als Literal steht (oder die nicht genau einmal aus dem Modul kommen).
function literaleImKern(text) {
  const funde = NAMEN.filter((n) => {
    const zeilen = text.split('\n').filter((z) => z.startsWith('const ' + n + ' = '));
    return zeilen.length !== 1 || !/^const [\w$]+ = inhaltAusModul\('[a-z0-9-]+', '(liste|objekt)'\);$/.test(zeilen[0]);
  });
  if (!/\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = Object\.freeze\(\[\]\);\n\/\* AB_WERK_INHALT_QUELLEN:END \*\//.test(text)) funde.push('AB_WERK_INHALT_QUELLEN');
  if (/crossSektorAnmelden\(\{/.test(text)) funde.push('CROSS_SEKTOR_FELDER');
  return funde;
}
test('[Kern leeren W04] der Kern trägt keine Inhaltstabelle mehr als Literal', () => {
  assert.deepEqual(literaleImKern(QUELLE), []);
});

test('[Kern leeren W04·Rot-Beweis] eine Tabelle, ein gefüllter Steckplatz oder eine Lese-Sicht im Kern wird gefunden', () => {
  for (const n of NAMEN) {
    const text = QUELLE.replace(new RegExp('^const ' + n.replace('$', '\\$') + ' = .*$', 'm'), () => 'const ' + n + " = Object.freeze([{ sektorId: 'pets' }]);");
    assert.notEqual(text, QUELLE, n);
    assert.deepEqual(literaleImKern(text), [n]);
  }
  assert.deepEqual(literaleImKern(mitModulen(QUELLE, PROBE)), ['AB_WERK_INHALT_QUELLEN']);
  assert.deepEqual(literaleImKern(QUELLE + "\ncrossSektorAnmelden({ quelle: 'pets', feld: 'pets', ziel: 'people' });\n"), ['CROSS_SEKTOR_FELDER']);
});

test('[Kern leeren W04] das nackte Gerüst trägt keine Inhalte; das Probe-Modul allein wirkt, ohne Kern-Änderung', () => {
  const leer = laden(mitModulen(QUELLE, []));
  for (const n of ALLE) assert.equal(anzahl(leer[n]), 0, n);
  assert.deepEqual(leer._sektionKartenListe(PETS).map((k) => k.name), ['Haustiere']);

  const V = laden(mitModulen(QUELLE, PROBE));
  assert.deepEqual(V._sektionKartenListe(PETS).map((k) => k.id), ['fg-probe-haustiere']);
  assert.ok(V.ereignisAchseFelderAlle().some((e) => e.sektorId === 'pets' && e.unterFeldId === 'probeBetreuung'));
  assert.deepEqual(V.INHALT_MODUL_VERWORFEN, []);
});

test('[Kern leeren W04] im Produkt ergänzt ein zusätzliches Inhalts-Modul die Tabellen (Statuskarte, Ereignis-Achse)', () => {
  const produkt = testProduktText(QUELLE, { slug: 'privat-de' });
  const m = GEBACKEN.exec(produkt);
  assert.ok(m, 'der Produktbau setzt den Steckplatz');
  const ab = JSON.parse(m[1]);
  const basis = laden(produkt);
  const V = laden(produkt.replace(GEBACKEN, (z) => z.replace(m[1], JSON.stringify(ab.concat(PROBE)))));
  assert.deepEqual(V._sektionKartenListe(PETS).map((k) => k.id), ['fg-probe-haustiere']);
  assert.deepEqual(basis._sektionKartenListe(PETS).map((k) => k.name), ['Haustiere']);
  assert.equal(V.EREIGNIS_ACHSE_FELDER.length, basis.EREIGNIS_ACHSE_FELDER.length + 1);
  assert.deepEqual(Object.keys(V.SEKTION_STATUSKARTEN_CLUSTER), Object.keys(basis.SEKTION_STATUSKARTEN_CLUSTER).concat(['pets']));
  assert.deepEqual(V.INHALT_MODUL_VERWORFEN, []);
});

test('[Kern leeren W04] ein neues Ereignis an einem Feld wirkt allein durch ein Modul: der Eintrag wird zum Prüfen vorgemerkt', async () => {
  const produkt = testProduktText(QUELLE, { slug: 'privat-de' });
  const m = GEBACKEN.exec(produkt);
  const ab = JSON.parse(m[1]);
  const wirkung = async (module) => {
    const V = laden(produkt.replace(GEBACKEN, (z) => z.replace(m[1], JSON.stringify(module))), { kennungsPruefungAus: true });   // das Unterfeld ist erfunden
    await V.depotAnlegen('kern-leeren-w04-pw');
    V.akteurSelbstErklaeren('Maria Mustermann');
    const personId = V.personHinzufuegen({ name: 'Paul Beispiel' });
    V.listenEintragHinzufuegen('pets', 'pets', { probeBetreuung: { ref: personId } });
    return V.ereignisMarkieren('tod', personId, new Date()).length;
  };
  assert.equal(await wirkung(ab), 0, 'ohne das Modul kennt die Achse das Feld nicht');
  assert.equal(await wirkung(ab.concat(PROBE)), 1);
});

test('[Kern leeren·Sprachrahmen] Quellsprache, Rückfall-Reihe und Anführungszeichen kommen aus dem Modul; ohne es bleibt die Sprache des Produkts reserviert', () => {
  const pfad = INHALT_MODUL_PFADE.find((p) => p.endsWith('sprach-rahmen-inhalt-modul.json'));
  const rahmen = JSON.parse(fs.readFileSync(pfad, 'utf8'));
  const modul = (sprache) => ({ modulTyp: 'textsatz', sprache, moduleVersion: 1, texte: {} });
  const mit = laden(mitModulen(QUELLE, [rahmen]));
  assert.equal(mit.TEXTSATZ_SPRACHE_EINGEBAUT, 'de');
  assert.equal(mit.textsatzModulPruefen(modul('de')).grund, 'reserviert');
  assert.notEqual(mit.textsatzModulPruefen(modul('hu')).grund, 'reserviert', 'Gegenprobe: eine andere Sprache ist nicht reserviert');
  assert.deepEqual([...mit.anfuehrungszeichen('de')], ['„', '“']);
  assert.deepEqual([...mit.anfuehrungszeichen('fr')], ['«\u202F', '\u202F»']);
  assert.deepEqual([...mit.anfuehrungszeichen('en')], ['“', '”']);
  const anders = laden(mitModulen(QUELLE, [Object.assign({}, rahmen, { eintraege: Object.assign({}, rahmen.eintraege, { quellsprache: 'es' }) })]));
  assert.equal(anders.TEXTSATZ_SPRACHE_EINGEBAUT, 'es', 'eine andere Quellsprache allein durch das Modul');
  assert.equal(anders.textsatzModulPruefen(modul('es')).grund, 'reserviert');
  const gross = laden(mitModulen(QUELLE, [Object.assign({}, rahmen, { eintraege: Object.assign({}, rahmen.eintraege, { quellsprache: 'DE' }) })]));
  assert.equal(gross.textsatzModulPruefen(modul('de')).grund, 'reserviert', 'eine groß geschriebene Quellsprache bleibt reserviert');
  const ohne = laden(mitModulen(QUELLE, []));
  assert.equal(ohne.TEXTSATZ_SPRACHE_EINGEBAUT, '');
  assert.notEqual(ohne.textsatzModulPruefen(modul('hu')).grund, 'reserviert', 'das nackte Gerüst nimmt jede Sprache an');
  // Ein gebautes Produkt, dem allein der Sprachrahmen fehlt: seine eigene Sprache bleibt gesperrt.
  for (const [slug, sprache] of [['privat-de', 'de'], ['privat-en', 'en']]) {
    const text = testProduktText(QUELLE, { slug });
    const uebrige = JSON.parse(GEBACKEN.exec(text)[1]).filter((m) => m.inhalt !== 'sprach-rahmen');
    const P = laden(mitModulen(text, uebrige));
    assert.equal(P.TEXTSATZ_SPRACHE_EINGEBAUT, '', slug);
    assert.equal(P.textsatzModulPruefen(modul(sprache)).grund, 'reserviert', slug + ': die Sprache des Produkts');
  }
});

test('[Kern leeren W04] unbekannte Regel, falsche Form und belegte Schlüssel werden verworfen, nicht geraten', () => {
  const fremd = { modulTyp: 'inhalt', inhalt: 'erkennung-leitfelder', moduleVersion: 1,
    eintraege: { probe: { sektorId: 'pets', feldId: 'pets', erfuellt: { wandler: 'gibt-es-nicht@1' } } } };
  const falscheForm = { modulTyp: 'inhalt', inhalt: 'korb1-gruppen', moduleVersion: 1, eintraege: {} };
  const V = laden(mitModulen(QUELLE, [PROBE[0], JSON.parse(JSON.stringify(PROBE[0])), fremd, falscheForm]));
  assert.equal(anzahl(V.ERKENNUNG_LEITFELDER), 0);
  assert.equal(V._KORB1_GRUPPEN.length, 0);
  assert.ok(V.INHALT_MODUL_VERWORFEN.some((v) => v.inhalt === 'erkennung-leitfelder' && v.grund === 'mechanik' && v.fehlt.includes('gibt-es-nicht@1')));
  assert.ok(V.INHALT_MODUL_VERWORFEN.some((v) => v.inhalt === 'korb1-gruppen' && v.grund === 'art'));
  assert.ok(V.INHALT_MODUL_VERWORFEN.some((v) => v.inhalt === 'statuskarten' && v.grund === 'doppelt'));
  assert.deepEqual(Object.keys(V.SEKTION_STATUSKARTEN_CLUSTER), ['pets']);
});

// Die Umzugsgruppen gehören dazu: ohne sie bliebe beim Öffnen eines älteren Depots ein flaches Altfeld liegen.
for (const { slug } of PRODUKTE) {
  test('[Kern leeren W04] ' + slug + ' trägt alle Inhalts-Module, nichts verworfen, Tabellen eingefroren', () => {
    const text = testProduktText(QUELLE, { slug });
    // Die Module der Notfallkarte stehen in ihrer eigenen Region (tests/notfall-karte-module.test.js); beide Regionen zusammen tragen alle.
    const gebacken = JSON.parse(GEBACKEN.exec(text)[1]).concat(JSON.parse(NOTFALL_KARTE.exec(text)[1])).map((m) => m.inhalt).sort();
    assert.deepEqual(gebacken, INHALT_MODUL_PFADE.map((p) => JSON.parse(fs.readFileSync(p, 'utf8')).inhalt).sort());
    const V = laden(text);
    for (const n of NAMEN) assert.ok(Object.isFrozen(V[n]), n);
    for (const n of ALLE) assert.ok(anzahl(V[n]) > 0, n);
    assert.deepEqual(V.INHALT_MODUL_VERWORFEN, []);
    for (const pfad of INHALT_MODUL_PFADE) {
      const m = JSON.parse(fs.readFileSync(pfad, 'utf8'));
      if (Array.isArray(m.eintraege) && NAMEN.includes(m.name)) assert.deepEqual(JSON.parse(JSON.stringify(V[m.name])), m.eintraege, m.name);
    }
  });
}
