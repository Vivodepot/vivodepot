'use strict';
/* Die Lese-App nennt einen Bereich in Seitenleiste und Seitenkopf mit demselben Namen, aus derselben Stelle (`bereichNameLesen`):
   erst der Textsatz der aktiven Sprache, sonst die Beschriftung der Bereichsdefinition. Vorher las nur der Seitenkopf den Textsatz
   (U2-ADR-349), die Seitenleiste schrieb die eingebaute deutsche Beschriftung roh — ein englisches Depot zeigte links „Identität & Person“,
   rechts „Identity & person“. Dazu folgt `<html lang>` der aktiven Textsatz-Sprache (`spracheAttributSetzen`), nicht mehr nur der Wahl am
   Umschalter vor dem Öffnen. Seit 02.12.2026 ist `lang` die Sprachkennung aus den Regeln des Moduls (en-GB), aus einer Quelle
   (textsatzSprachkennungAnwenden) für das Laden und jede Ansicht; vorher setzte jede Ansicht wieder das bloße Sprachkürzel „en“.
   Proben am echten Weg einer Datei: Rezept konfektioniert, Kern schreibt das Depot, Lese-App liest es.
     1. privat-en und pro-en: jeder Knopf der Seitenleiste trägt den Namen des Seitenkopfs, die Kern-Bereiche englisch; lang = en-GB.
     2. privat-de und pro-de: unverändert deutsch, Seitenleiste und Kopf gleich; lang = de-DE.
     3. Rot-Beweis: mit der alten Zeile (roh `s.label`) trägt die Seitenleiste in pro-en wieder „Identität & Person“.
     4. lang bleibt nach jedem Ansichtswechsel die Sprachkennung des Moduls; Rot-Beweis mit der früheren Zeile („en“). */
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

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lese-sprache-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const EN = (() => { const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8')); return j.texte || j; })();
const DE = (() => { const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-de-modul.json'), 'utf8')); return j.texte || j; })();

// Die Sprachkennung je Sprache, wie sie die Regeln des Moduls tragen (de: eingebauter Satz).
const SPRACHKENNUNG = { de: 'de-DE', en: ((() => { const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8')); return j.regeln && j.regeln.sprachkennung; })()) };

function depotFuer(produkt) {
  const r = konfektionieren({
    ziel: path.join(TMP, produkt.slug), slug: produkt.slug, modulauswahl: [],
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n',
    unsignierteModulDateien: L.modulDateienFuer(produkt),
  });
  const vorher = process.env.KERN_HTML_PATH;
  process.env.KERN_HTML_PATH = path.join(r.ordner, 'vivodepot.html');
  delete require.cache[LOAD_KERN];
  try {
    const K = require(LOAD_KERN).ladeKern({ blank: true }).V;
    const d = K.leeresDepot();
    K._abWerkStrukturInsDepot(d);
    return d;
  } finally {
    if (vorher === undefined) delete process.env.KERN_HTML_PATH; else process.env.KERN_HTML_PATH = vorher;
    delete require.cache[LOAD_KERN];
  }
}

function lesen(produkt, depot, leseDatei) {
  const kopie = JSON.parse(JSON.stringify(depot));
  if (produkt.sprache !== 'de') kopie.textsprache = produkt.sprache;
  const vorher = process.env.LESEN_HTML_PATH;
  if (leseDatei) process.env.LESEN_HTML_PATH = leseDatei;
  delete require.cache[LOAD_LESEN];
  let geladen;
  try { geladen = require(LOAD_LESEN).ladeLesen(); } finally {
    if (vorher === undefined) delete process.env.LESEN_HTML_PATH; else process.env.LESEN_HTML_PATH = vorher;
    delete require.cache[LOAD_LESEN];
  }
  const V = geladen.V;
  V._bereichsDefinitionenPruefenSynchronLesen(kopie);
  V.setData(kopie);
  V._textsatzModuleAusDepotAnmelden(V.getData());
  V._bereichsModuleAusDepotAnmeldenLesen(V.getData());
  return geladen;
}

/* Knöpfe der Seitenleiste: data-sektor → Name; Seitenkopf: der Text im h1 von sektorHTML. */
function knoepfe(html) {
  const aus = {};
  for (const m of html.matchAll(/<button class="nav-item[^"]*"[^>]*data-sektor="([^"]+)">([^<]*)<\/button>/g)) aus[m[1]] = m[2];
  return aus;
}
function kopf(V, id) {
  const m = /<h1 class="vd-h1">([^<]*)<\/h1>/.exec(V.sektorHTML(id));
  return m ? m[1] : null;
}

for (const slug of ['privat-en', 'pro-en', 'privat-de', 'pro-de']) {
  test('[Lese-App·Sprache·' + slug + '] Seitenleiste und Seitenkopf nennen jeden Bereich gleich, Kern-Bereiche in der Sprache des Depots; lang folgt', () => {
    const produkt = L.PRODUKTE.find((p) => p.slug === slug);   // im Test gelesen: öffentlich fehlt Pro in der Liste
    const sprache = produkt.sprache;
    const { V, document } = lesen(produkt, depotFuer(produkt));
    const k = knoepfe(V.sidebarHTML());
    assert.ok(Object.keys(k).length >= 7, slug + ': Testaufbau, die Seitenleiste trägt Bereiche: ' + Object.keys(k).length);
    const abweichend = Object.entries(k).filter(([id, name]) => kopf(V, id) !== name).map(([id, name]) => id + ': links „' + name + '“, Kopf „' + kopf(V, id) + '“');
    assert.deepEqual(abweichend, [], slug + ': Seitenleiste und Kopf weichen ab');
    const satz = sprache === 'en' ? EN : DE;
    assert.equal(k.identity, V.escapeHTML(satz['identity.label']), slug + ': identity in der Sprache des Depots');
    const attribute = {};
    document.documentElement.setAttribute = (k, v) => { attribute[k] = String(v); };   // der Stub merkt sich Attribute nicht
    V.renderVollExport();
    assert.equal(attribute.lang, SPRACHKENNUNG[sprache], slug + ': lang');
  });
}

test('[Lese-App·Sprache·Rot-Beweis] mit der alten Zeile (roh s.label) nennt die Seitenleiste in pro-en „Identität & Person“', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  const neu = '      escapeHTML(bereichNameLesen(s)) +\n';
  assert.equal(html.split(neu).length, 2, 'die Zeile steht genau einmal in der Lese-App');
  const datei = path.join(TMP, 'lesen-alt.html');
  fs.writeFileSync(datei, html.replace(neu, '      escapeHTML(s.label) +\n'));
  const produkt = L.PRODUKTE.find((p) => p.slug === 'pro-en');
  const { V } = lesen(produkt, depotFuer(produkt), datei);
  const k = knoepfe(V.sidebarHTML());
  assert.equal(k.identity, V.escapeHTML(DE['identity.label']), 'die Mutation trägt den alten Fehler');
  assert.notEqual(k.identity, kopf(V, 'identity'), 'die Probe für pro-en wäre rot');
});

/* 4 · lang aus einer Quelle: das Laden des Depots und jede Ansicht setzen dieselbe Sprachkennung. */
function langNachAnsichten(V, document) {
  const folge = [];
  document.documentElement.setAttribute = (k, v) => { if (k === 'lang') folge.push(String(v)); };
  V.textsatzSprachkennungAnwenden();
  for (const ansicht of [() => V.renderVollExport(), () => V.renderSituationOnly('x'), () => V.renderVollExport()]) {
    try { ansicht(); } catch (_) { /* der Stub trägt nicht jede Ansicht ganz; lang setzt sie als Erstes */ }
  }
  return folge;
}
test('[Lese-App·Sprache·lang] nach jedem Ansichtswechsel bleibt lang die Sprachkennung des Moduls (en-GB)', () => {
  assert.equal(SPRACHKENNUNG.en, 'en-GB', 'das EN-Modul trägt en-GB');
  const produkt = L.PRODUKTE.find((p) => p.slug === 'privat-en');
  const { V, document } = lesen(produkt, depotFuer(produkt));
  const folge = langNachAnsichten(V, document);
  assert.ok(folge.length >= 4, 'Laden und drei Ansichten setzen lang: ' + folge.join(', '));
  assert.deepEqual([...new Set(folge)], ['en-GB']);
});
test('[Lese-App·Sprache·lang·Rot-Beweis] mit der früheren Zeile setzt jede Ansicht lang wieder auf „en“', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  const neu = "    document.documentElement.setAttribute('lang', (sprache !== _textsatzSpracheEingebaut() && kennung === TEXTSATZ_REGELN_EINGEBAUT.sprachkennung) ? sprache : kennung);";
  assert.equal(html.split(neu).length, 2, 'die Zeile steht genau einmal in der Lese-App');
  const datei = path.join(TMP, 'lesen-lang-alt.html');
  fs.writeFileSync(datei, html.replace(neu, "    document.documentElement.setAttribute('lang', sprache);"));
  const produkt = L.PRODUKTE.find((p) => p.slug === 'privat-en');
  const { V, document } = lesen(produkt, depotFuer(produkt), datei);
  const folge = langNachAnsichten(V, document);
  assert.ok(folge.includes('en'), 'die alte Zeile setzt „en“: ' + folge.join(', '));
  assert.ok(folge.includes('en-GB'), 'das Laden setzt en-GB — zwei Quellen');
});
