'use strict';
/* Das Test-Artefakt ist der Auslieferungs-Bau: derselbe Backschritt (produktTextErzeugen), dieselben
   Argumente wie tools/produkt-konfektionieren.js#konfektionieren für die vier Produkte — bis auf GENAU
   zwei benannte Test-Optionen: mitEntwicklerleiste:true und mitTestflaeche:true (U2-ADR-494, die Fläche
   window.__vdOeffentlich für Proben). Geteilt von tests/e2e/global-setup.js und tests/load-kern.js; die
   Gleichheit halten tests/e2e-artefakt-gleich-auslieferung.test.js und tests/kern-testflaeche.test.js. */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
let _vorDepotFn = null;

/* ZWISCHENSPEICHER JE PROZESS. ladeKern() bäckt bei jedem Aufruf ohne eigene Kern-Angabe, und die meisten Testdateien
   rufen es mehrfach. Das Backen ist eine reine Funktion seiner Eingaben (derselbe Text in zwei Läufen und in zwei
   Prozessen, geprüft am Hash), also wird je Eingabe einmal gebacken. Gemessen: ein Backen rund 110 ms, ein Treffer
   rund 3 ms. Als Eingabe zählt ALLES, was das Ergebnis bestimmt: der Kern-Text, das Produkt, die Optionen und der
   INHALT jeder Moduldatei, nicht ihr Pfad, denn Proben ändern Wegwerf-Kopien unter demselben Pfad. Verglichen werden
   die Texte selbst, Zeichen für Zeichen; das ist schneller als ein Hash über 10 MB und kennt keine Kollision. Der
   Zustand eines Kerns liegt nie hier: gespeichert ist nur der Text, jeder ladeKern()-Aufruf wertet ihn neu aus.
   Höchstens GEBACKEN_HOECHSTENS Einträge bleiben liegen (je der Kern-Text und der gebackene Text, zusammen rund
   20 MB), der am längsten ungenutzte geht zuerst. Probe: tests/produkt-test-backen-zwischenspeicher.test.js. */
const GEBACKEN_HOECHSTENS = 4;
let _gebacken = [];   // { wahl, html, inhalte, text }, der zuletzt genutzte Eintrag hinten
let _backZaehler = 0;
function backZaehler() { return _backZaehler; }
function zwischenspeicherLeeren() { _gebacken = []; _vorbereitet.clear(); }

/* DIE ZWEI SCHRITTE VOR DEM BACKEN (24.12.2026). ladeKern() setzt bei jedem Aufruf erst die Fremdbibliotheken samt Vorlagen-Hinweis,
   Lizenz-Wortlaut und Bildmarke ein und füllt dann die Ab-Werk-Listen; beides zusammen kostete je Aufruf mehr als alles Übrige. Auch das sind
   reine Funktionen ihrer Eingaben. Eingabe ist der Text und der INHALT jeder Datei, die der Schritt gelesen hat: beim Rechnen schreibt der Leser
   mit, was er liefert (auch „fehlt“), und ein Treffer gilt nur, wenn jede dieser Dateien jetzt dasselbe liefert. Verglichen wird wie oben Zeichen
   für Zeichen, nie der Pfad. Gerechnet wird mit denselben Funktionen wie im Bau; die merken sich selbst nichts.
   `wurzel` ist der Stand, dessen Dateien gelten (nur für Proben ein anderer als das Repo). */
const VORBEREITET_HOECHSTENS = 3;   // je Schritt
const _vorbereitet = new Map();     // Schritt → [{ wurzel, text, gelesen: [[pfad, inhalt]], ergebnis }], der zuletzt genutzte hinten
let _vorbereitungsZaehler = 0;
function vorbereitungsZaehler() { return _vorbereitungsZaehler; }
function _gleichGelesen(eintrag, lesen) {
  return eintrag.gelesen.every(([pfad, inhalt]) => lesen(pfad) === inhalt);
}
/* Aus der Ablage des Laufs (tests/product-store.js), oder null: dann rechnet dieser Prozess selbst und legt nichts ab. Nur ladeKern() fragt dort. */
function _ausAblage(schluessel) {
  const S = require('./product-store.js');
  const from = S.store();
  return from ? S.fetch(schluessel(S), { from }) : null;
}
function _gemerkt(schritt, text, wurzel, rechnen, ablage) {
  const lesen = (pfad) => { const p = path.join(wurzel, pfad); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
  if (!_vorbereitet.has(schritt)) _vorbereitet.set(schritt, []);
  const liste = _vorbereitet.get(schritt);
  const stelle = liste.findIndex((e) => e.wurzel === wurzel && e.text === text && _gleichGelesen(e, lesen));
  if (stelle >= 0) {
    const [eintrag] = liste.splice(stelle, 1);
    liste.push(eintrag);
    return eintrag.ergebnis;
  }
  const fertig = ablage && wurzel === REPO ? _ausAblage((S) => S.keyOf(schritt, [text])) : null;
  if (fertig) {
    liste.push({ wurzel, text, gelesen: fertig.read.map((pfad) => [pfad, lesen(pfad)]), ergebnis: fertig.text });
    if (liste.length > VORBEREITET_HOECHSTENS) liste.shift();
    return fertig.text;
  }
  const gelesen = [];
  const ergebnis = rechnen((pfad) => { const inhalt = lesen(pfad); gelesen.push([pfad, inhalt]); return inhalt; });
  _vorbereitungsZaehler++;
  liste.push({ wurzel, text, gelesen, ergebnis });
  if (liste.length > VORBEREITET_HOECHSTENS) liste.shift();
  return ergebnis;
}
function mitBibliothekenGemerkt(text, wurzel = REPO, ablage = false) {
  const { kernMitBibliotheken } = require(path.join(REPO, 'tools', 'lib', 'bibliotheken-einsetzen.js'));
  return _gemerkt('bibliotheken', text, wurzel, (lesen) => kernMitBibliotheken(text, { holen: Object.assign((name) => lesen('bibliotheken/' + name + '.js'), { datei: lesen }) }), ablage);
}
function listenFuellenGemerkt(text, wurzel = REPO, ablage = false) {
  const { listenFuellen, zustand, MODUL_REL } = require(path.join(REPO, 'tools', 'lib', 'ab-werk-listen.js'));
  return _gemerkt('listen', text, wurzel, (lesen) => {
    if (!zustand(text).leer.length) return text;   // schon gefüllt: der Schritt liest das Modul nicht
    const roh = lesen(MODUL_REL);
    return listenFuellen(text, roh === null ? { repo: wurzel } : { modul: JSON.parse(roh) });
  }, ablage);
}

function _gleicheEingabe(eintrag, wahl, html, inhalte) {
  if (eintrag.wahl !== wahl || eintrag.html !== html || eintrag.inhalte.length !== inhalte.length) return false;
  return eintrag.inhalte.every((inhalt, i) => inhalt === inhalte[i]);
}

// `entwicklerleiste: false` (31.10.2026): für Bildaufnahmen ohne die Leiste, sonst unverändert.
// `ohneFormatModule: true` (05.12.2026, U2-ADR-530): das Produkt ohne die Format-Module ab Werk, für Proben des Wegs ohne Modul.
// `ausAblage: true` (nur ladeKern): der Text darf aus der Ablage des Laufs kommen; gleiche Eingaben, gleicher Text.
function testProduktText(html, { slug = 'privat-de', ohneBereiche = false, entwicklerleiste = true, ohneFormatModule = false, ausAblage = false, ...modulOptionen } = {}) {
  const { PRODUKTE, modulDateienFuer } = require(path.join(REPO, 'tools', 'lib', 'vier-produkte.js'));
  const produkt = PRODUKTE.find((p) => p.slug === slug);
  if (!produkt) throw new Error('Test-Backen: unbekanntes Produkt „' + slug + '"');
  const dateien = modulDateienFuer(produkt, modulOptionen);
  const inhalte = dateien.map((pfad) => fs.readFileSync(pfad, 'utf8'));
  const wahl = JSON.stringify([slug, !!ohneBereiche, !!entwicklerleiste, !!ohneFormatModule, dateien.map((pfad) => path.basename(pfad))]);
  const stelle = _gebacken.findIndex((eintrag) => _gleicheEingabe(eintrag, wahl, html, inhalte));
  if (stelle >= 0) {
    const [eintrag] = _gebacken.splice(stelle, 1);
    _gebacken.push(eintrag);   // wieder der jüngste
    return eintrag.text;
  }
  const fertig = ausAblage ? _ausAblage((S) => S.keyOf('produkt', [html, ...inhalte], wahl)) : null;
  if (fertig) {
    _gebacken.push({ wahl, html, inhalte, text: fertig.text });
    if (_gebacken.length > GEBACKEN_HOECHSTENS) _gebacken.shift();
    return fertig.text;
  }
  const text = _backen(html, { ohneBereiche, entwicklerleiste, ohneFormatModule, dateien, inhalte });
  _backZaehler++;
  _gebacken.push({ wahl, html, inhalte, text });
  if (_gebacken.length > GEBACKEN_HOECHSTENS) _gebacken.shift();
  return text;
}

/* Der Backschritt selbst, unverändert; `inhalte[i]` ist der gelesene Text von `dateien[i]`. */
function _backen(html, { ohneBereiche, entwicklerleiste, ohneFormatModule, dateien, inhalte }) {
  html = require(path.join(REPO, 'tools', 'lib', 'ab-werk-listen.js')).listenFuellen(html);   // Ab-Werk-Listen wie im Auslieferungs-Bau; schon gefüllt bleibt gleich
  const { _unsigniertesModulKlassifizieren, produktTextErzeugen, erscheinungsbildSchriftenVorBacken } = require(path.join(REPO, 'tools', 'lib', 'produkt-text-erzeugen.js'));
  const { PRODUKT_DATEISATZ } = require(path.join(REPO, 'tools', 'produkt-konfektionieren.js'));
  let module = dateien.map((pfad, i) => _unsigniertesModulKlassifizieren(JSON.parse(inhalte[i]), path.basename(pfad)));
  if (ohneBereiche) module = module.filter((k) => !(k.region && (k.region.modulTyp === 'bereich' || k.region.modulTyp === 'bereicheBekannt')));
  // Ein Kern VOR v894 trägt seine Erscheinungswerte selbst und keine Region dafür — produktTextErzeugen würde das Modul
  // dann zu Recht abweisen. Für Vergleichsläufe gegen die Geschichte (tools/design-bildvergleich.js --basis <ref>) bleibt
  // es hier darum weg. Der Auslieferungsweg kennt diese Nachsicht nicht.
  if (!html.includes('/* AB_WERK_ERSCHEINUNGSBILD_PRODUKT:BEGIN */')) module = module.filter((k) => k.roh.modulTyp !== 'erscheinungsbild');
  // Dasselbe für einen Kern vor der Region der Format-Module ab Werk (U2-ADR-530, 05.12.2026), und auf Wunsch einer Probe.
  if (ohneFormatModule || !html.includes('/* AB_WERK_FORMATMODUL_QUELLEN:BEGIN */')) module = module.filter((k) => !(k.region && k.region.modulTyp === 'format'));
  if (!_vorDepotFn) _vorDepotFn = require(path.join(REPO, 'tests', 'load-issuer.js')).ladeIssuer().V.vorDepotKonfigurationDateiInhalt;
  html = require(path.join(REPO, 'tools', 'lib', 'bibliotheken-einsetzen.js')).kernMitBibliotheken(html);
  erscheinungsbildSchriftenVorBacken(html, module);   // v896 — wie konfektionieren, vor produktTextErzeugen
  // U2-ADR-470: wie im Auslieferungs-Bau zuletzt die CSP-Hashes der eingesetzten Blöcke (tools/lib/csp-nach-bau.js).
  const { cspNachBau } = require(path.join(REPO, 'tools', 'lib', 'csp-nach-bau.js'));
  return cspNachBau(produktTextErzeugen(html, {
    modulauswahl: [],
    vorDepotKonfigurationInhaltFn: _vorDepotFn,
    unsignierteModule: module,
    serviceWorkerVorhanden: PRODUKT_DATEISATZ.includes('sw.js'),
    mitEntwicklerleiste: entwicklerleiste,
    mitTestflaeche: true,
  }).text);
}

/* Die drei Schritte von ladeKern() für die vier Standardprodukte, gerechnet wie immer; `ablegen(schlüssel, text, gelesene Pfade)` je Ergebnis.
   Ruft der eigene Prozess, den der Start des Testlaufs für tests/product-store.js startet. */
function standardProduktSchritte(ablegen) {
  const { keyOf } = require('./product-store.js');
  const roh = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const gelesen = (schritt) => _vorbereitet.get(schritt).at(-1).gelesen.map(([pfad]) => pfad);
  const mitBibliotheken = mitBibliothekenGemerkt(roh);
  ablegen(keyOf('bibliotheken', [roh]), mitBibliotheken, gelesen('bibliotheken'));
  const gefuellt = listenFuellenGemerkt(mitBibliotheken);
  ablegen(keyOf('listen', [mitBibliotheken]), gefuellt, gelesen('listen'));
  for (const { slug } of require(path.join(REPO, 'tools', 'lib', 'vier-produkte.js')).PRODUKTE) {
    const text = testProduktText(gefuellt, { slug });
    const { wahl, inhalte } = _gebacken.at(-1);
    ablegen(keyOf('produkt', [gefuellt, ...inhalte], wahl), text, []);
  }
}

/* Das nackte Gerüst mit allein den Modulen ab Werk der genannten Arten (`modulTyp`), sonst nichts gebacken. Welche Dateien das sind und wo sie
   liegen, sagt derselbe Weg wie im Bau (modulDateienFuer): öffentlich tritt für eine zurückgehaltene Datei ihr erfundenes Gegenstück ein. */
function geruestMitModulArten(html, arten, slug = 'privat-de') {
  const { PRODUKTE, modulDateienFuer } = require(path.join(REPO, 'tools', 'lib', 'vier-produkte.js'));
  const { _unsigniertesModulKlassifizieren, _abWerkModuleAufText } = require(path.join(REPO, 'tools', 'lib', 'produkt-text-erzeugen.js'));
  const module = modulDateienFuer(PRODUKTE.find((p) => p.slug === slug))
    .map((pfad) => ({ pfad, modul: JSON.parse(fs.readFileSync(pfad, 'utf8')) }))
    .filter(({ modul }) => arten.includes(modul.modulTyp))
    .map(({ pfad, modul }) => _unsigniertesModulKlassifizieren(modul, path.basename(pfad)));
  for (const art of arten) if (!module.some((k) => k.region.modulTyp === art)) throw new Error('Test-Backen: kein Modul ab Werk der Art „' + art + '" in ' + slug);
  return _abWerkModuleAufText(html, module, 'vivodepot.html').quelle;
}

module.exports = { testProduktText, standardProduktSchritte, geruestMitModulArten, backZaehler, zwischenspeicherLeeren, GEBACKEN_HOECHSTENS,
  mitBibliothekenGemerkt, listenFuellenGemerkt, vorbereitungsZaehler, VORBEREITET_HOECHSTENS };
