'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   app-angaben.js — Name, Farben, Icons und Manifeste der installierten Anwendung kommen aus Modulen (22.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Die Quelldateien tragen leere Plätze: der Kopf des Kerns, der Bereich NAVICON der übrigen Seiten, manifest.webmanifest und das
   Manifest der Firefox-Erweiterung. Dieser Schritt füllt sie aus den Modulen modulTyp appAngaben:
     Markenteil   Name, Farben, Bilder, Impressum und Datenschutz am Herkunftsort, Kennung der Erweiterung     (tools/marken/…-app-angaben-modul.json)
     Sprachteil   Sprache, Schreibrichtung, Beschreibung, Texte der Erweiterung   (tools/app-beschreibung-<sprache>-modul.json)
   Eine andere Marke oder Sprache ist ein anderes Modul, keine Änderung an den Quelldateien.

   Das Produkt und die Lese-App eines Rezepts füllt der Backschritt selbst (tools/lib/produkt-text-erzeugen.js); von dort kommen
   auch die Regeln, hier steht nur das Lesen der Dateien. Fehlt ein Modul, bricht jeder Weg ab. Eine Datei ohne leeren Platz
   (ein älterer Stand) geht unverändert durch, ohne dass ein Modul gelesen wird.
   Probe: tests/app-angaben-aus-modulen.test.js
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..', '..');
const TOOLS = path.join(REPO, 'tools');
// Die Module ab Werk, relativ zu tools/. tools/lib/vier-produkte.js nimmt dieselbe Liste in jedes Rezept.
const APP_ANGABEN_DATEIEN = Object.freeze(['marken/vivodepot-app-angaben-modul.json', 'app-beschreibung-de-modul.json']);
const WEB_MANIFEST = 'manifest.webmanifest';
const ERWEITERUNG = 'firefox-erweiterung';
const LEERER_BEREICH = /<!-- NAVICON:BEGIN\b[^\n]*-->\n<!-- NAVICON:END -->/;

// Erst beim Gebrauch geladen: navicon.js wird auch in ältere Stände kopiert, die diese Regeln nicht haben und nicht brauchen.
const regeln = () => require('./produkt-text-erzeugen.js');

function angabenModule(toolsOrdner = TOOLS) {
  return APP_ANGABEN_DATEIEN.map((d) => {
    const pfad = path.join(toolsOrdner, d);
    if (!fs.existsSync(pfad)) throw new Error('app-angaben: das Modul ' + d + ' fehlt in ' + toolsOrdner + ' — ohne Namen, Farben und Icons wird nichts ausgeliefert.');
    return JSON.parse(fs.readFileSync(pfad, 'utf8'));
  });
}
function angabenAbWerk(toolsOrdner) { return regeln().appAngabenLesen(angabenModule(toolsOrdner)); }

/** Eine Seite (Lese-App, Studio, Aussteller, Schlüssel teilen) mit ihren Icons; ohne leeren Bereich unverändert. */
function seiteFertigen(text, { toolsOrdner, module, datei = 'die Seite' } = {}) {
  if (!LEERER_BEREICH.test(text)) return text;
  const fertig = regeln()._appAngabenAufText(text, module || angabenModule(toolsOrdner), datei);
  // Die Adressen am Herkunftsort stehen im Skript (Lese-App): dann folgt die CSP dem geänderten Block.
  return regeln().appAngabenPlaetze(text).adressen ? require('./csp-nach-bau.js').cspNachBau(fertig) : fertig;
}

/** manifest.webmanifest; ein schon gefülltes geht unverändert durch. */
function webManifestFertigen(text, { toolsOrdner, module } = {}) {
  const o = JSON.parse(text);
  if (!regeln().webManifestLeer(o)) return text;
  return JSON.stringify(regeln().webManifestFuellen(o, regeln().appAngabenLesen(module || angabenModule(toolsOrdner))), null, 2) + '\n';
}

// Die Icon-Datei der Firefox-Erweiterung (Bild 512 aus den App-Angaben) und die Größen, für die das Manifest sie nennt.
const ERWEITERUNG_ICON = 'icons/icon.png';
const ERWEITERUNG_ICON_GROESSEN = Object.freeze(['16', '32', '48', '128']);

/** Das Manifest der Firefox-Erweiterung. Ersetzt werden nur die leeren Felder, die Schreibweise der Datei bleibt. */
function erweiterungFertigen(text, { toolsOrdner, module } = {}) {
  if (JSON.parse(text).name !== '') return text;
  const a = regeln().appAngabenLesen(module || angabenModule(toolsOrdner));
  const e = a.erweiterung || {};
  const mitMarke = (s) => String(s || '').split('{marke}').join(a.name);
  const werte = { name: mitMarke(e.name), short_name: mitMarke(e.kurzname), description: mitMarke(e.beschreibung), id: a.erweiterungKennung };
  for (const [feld, wert] of Object.entries(werte)) {
    const stelle = '"' + feld + '": ""';
    if (typeof wert !== 'string' || !wert) throw new Error('app-angaben: die Firefox-Erweiterung hat kein Feld ' + feld + ' in den Modulen.');
    if (text.split(stelle).length !== 2) throw new Error('app-angaben: ' + feld + ' steht im Manifest der Erweiterung nicht genau einmal leer.');
    text = text.replace(stelle, () => '"' + feld + '": ' + JSON.stringify(wert));
  }
  if (text.split('"icons": {}').length !== 2) throw new Error('app-angaben: icons steht im Manifest der Erweiterung nicht genau einmal leer.');
  text = text.replace('"icons": {}', () => '"icons": {\n' + ERWEITERUNG_ICON_GROESSEN.map((g) => '    "' + g + '": ' + JSON.stringify(ERWEITERUNG_ICON)).join(',\n') + '\n  }');
  return text;
}

/** Eine Seite aus einem Commit, gefertigt mit den Modulen desselben Commits. `zeigen(pfad)` liefert die Bytes einer Datei dort. */
function seiteAusCommit(bytes, datei, zeigen) {
  const text = Buffer.from(bytes).toString('utf8');
  if (!LEERER_BEREICH.test(text)) return bytes;
  const module = APP_ANGABEN_DATEIEN.map((d) => {
    const roh = zeigen('tools/' + d);
    if (!roh) throw new Error('app-angaben: tools/' + d + ' ist im Stand nicht lesbar.');
    return JSON.parse(Buffer.from(roh).toString('utf8'));
  });
  return Buffer.from(seiteFertigen(text, { module, datei }), 'utf8');
}

/** Für den Vergleich zweier Erzeugnisse: die gefüllten Plätze wieder leer (Gegenstück zu produktTextErzeugen). */
function plaetzeLeeren(text) {
  return text.replace(/(<meta name="(?:apple-mobile-web-app-title|application-name|theme-color)" content=")[^"]*(">)/g, '$1$2')
    .replace(/(<link rel="manifest" href="data:application\/manifest\+json;base64,)([^"]*)(">)/, (_, a, b64, e) => {
      const o = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
      for (const f of ['name', 'short_name', 'description', 'lang', 'dir', 'theme_color', 'background_color']) o[f] = '';
      o.icons = [];
      return a + Buffer.from(JSON.stringify(o), 'utf8').toString('base64') + e;
    })
    .replace(/(<!-- NAVICON:BEGIN\b[^\n]*-->\n)(?:<link\b[^\n]*\n)*(<!-- NAVICON:END -->)/, '$1$2')
    .replace(/(\/\* HERKUNFTSORT-ADRESSEN:BEGIN\b[^\n]*\*\/\nconst HERKUNFTSORT_ADRESSEN = )[^\n]*(;\n\/\* HERKUNFTSORT-ADRESSEN:END \*\/)/, '$1null$2')
    .replace(/(\/\* WORTMARKE:BEGIN\b[^\n]*\*\/\nconst WORTMARKE = )[^\n]*(;\n\/\* WORTMARKE:END \*\/)/, '$1null$2')
    .replace(/(<span class="logo-wort" data-ab-werk-wortmarke>)(?:<span class="lw-[a-z]+">[^<]*<\/span>)*(<\/span>)/, '$1$2')
    .replace(/^(const (?:PDF_SCHUTZLISTE_SOLL|PDF_BOXES_EXPECTED) = )[^\n]*;$/gm, '$1null;');
}

/** Der Text einer Quelldatei, wie sie ausgeliefert wird: Seiten und Web-Manifest gefüllt, alles andere wie es liegt. */
function fertigText(text, datei, opt = {}) {
  if (path.basename(datei) === WEB_MANIFEST) return webManifestFertigen(text, opt);
  if (datei.endsWith('.html')) {
    // Fremdbibliotheken in ihre Plätze (U2-ADR-536), auch im Kern; ohne Platz unverändert.
    const B = require('./bibliotheken-einsetzen.js');
    text = B.kernMitBibliotheken(text, { ordner: B.ordnerNebenModulen(opt.toolsOrdner) });
  }
  // Module bekommt der Kern nur als Produkt, im Backschritt.
  if (datei.endsWith('.html') && path.basename(datei) !== 'vivodepot.html') return seiteFertigen(text, { ...opt, datei: path.basename(datei) });
  return text;
}
/** Liest eine Quelldatei gefertigt; die Module kommen aus `toolsOrdner` (Vorgabe: dieser Baum). */
function gefertigtLesen(pfad, opt) { return fertigText(fs.readFileSync(pfad, 'utf8'), pfad, opt); }
/** Wie fs.copyFileSync, nur gefertigt. */
function gefertigtKopieren(quelle, ziel, opt) { fs.writeFileSync(ziel, gefertigtLesen(quelle, opt), 'utf8'); }

/** Der ladbare Ordner der Firefox-Erweiterung. */
function erweiterungSchreiben(ziel, { repo = REPO, ...opt } = {}) {
  const quelle = path.join(repo, ERWEITERUNG);
  const manifest = erweiterungFertigen(fs.readFileSync(path.join(quelle, 'manifest.json'), 'utf8'), opt);
  const bild = Buffer.from(regeln().appAngabenLesen(opt.module || angabenModule(opt.toolsOrdner)).bilder['512'], 'base64');
  fs.mkdirSync(path.join(ziel, path.dirname(ERWEITERUNG_ICON)), { recursive: true });
  fs.writeFileSync(path.join(ziel, 'manifest.json'), manifest, 'utf8');
  fs.writeFileSync(path.join(ziel, ERWEITERUNG_ICON), bild);
  fs.copyFileSync(path.join(quelle, 'background.js'), path.join(ziel, 'background.js'));
}

/* Die Schreibrichtung aus den Regeln eines Sprachmoduls (`regeln.schreibrichtung`), wie in der App: ohne Angabe von links nach rechts. */
function writingDirection(modul) {
  const w = modul.regeln && modul.regeln.schreibrichtung;
  if (w === undefined) return 'ltr';
  if (!/^(?:ltr|rtl)$/.test(w)) throw new Error('Sprachmodul ' + modul.sprache + ': regeln.schreibrichtung ist weder ltr noch rtl');
  return w;
}
module.exports = { writingDirection,
  APP_ANGABEN_DATEIEN, WEB_MANIFEST, angabenModule, angabenAbWerk, seiteFertigen, webManifestFertigen, erweiterungFertigen,
  seiteAusCommit, plaetzeLeeren, fertigText, gefertigtLesen, gefertigtKopieren, erweiterungSchreiben,
};
