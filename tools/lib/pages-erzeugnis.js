'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   pages-erzeugnis.js — was die Pages-Auslieferung als vivodepot.html legt (v894, 02.10.2026)
   ───────────────────────────────────────────────────────────────────────────────────────────────
   Vor v894 kopierten tools/testfassung-legen.js (WEG_ROH) und tools/modul-app-packen.js (WEG_B) die rohe
   vivodepot.html nach vivodepot-ios-test (GitHub Pages; Landkarte tools/lib/auslieferungsorte-register.js). Seit v894
   ist die rohe Datei das nackte Gerüst — ohne Erscheinungsbild (und seit S8 ohne Sprachsatz). Ein Nutzerweg darf das
   Gerüst nicht ausliefern (Auflage vom 02.10.2026: „Pages wird vor v894 auf den Konfektionierungsweg umgestellt").

   ZWEI ERZEUGNISSE, je nach Weg:
     produktFuerPages(slug)        WEG_ROH (die Wurzel, buerger-de): das konfektionierte Produkt, wie
                                   tools/vier-produkte-erzeugen.js es baut — derselbe produktTextErzeugen, dieselben
                                   Zutaten (modulDateienFuer), mit Service Worker, weil Pages sw.js mitliefert.
     geruestMitErscheinungsbild()  WEG_B (module-apps/*): das Gerüst plus Erscheinungsbild, Format-, Inhalts- und Umzugsmodule, die Dokumenttypen der Originale
                                   und den Rechtsraum eines Rezepts (Vorgabe privat-de). Weg B trägt sein
                                   Produkt zur Laufzeit in vorabkonfiguration.js (U2-ADR-182) — Sprache und Module
                                   kommen von dort, nicht eingebacken. Das Erscheinungsbild aber muss vor dem ersten
                                   Bild stehen und kann nicht nachgeladen werden; es wird darum mit DERSELBEN Prüfung
                                   gebacken, die produktTextErzeugen fährt (Regeln aus dem Kern, Verstoß wirft).
   Probe: die Probe der Auslieferungswege (Erzeugnis statt Gerüst).
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const P = require('./produkt-text-erzeugen.js');
const { cspNachBau } = require('./csp-nach-bau.js');
const { kernMitBibliotheken } = require('./bibliotheken-einsetzen.js');
const { vorlageAufloesen } = require('./vorlage-aufloesen.js');
const { PRODUKTE, modulDateienFuer, ERSCHEINUNGSBILD_AB_WERK_PFAD, FORMAT_EINTRAG_PFADE, INHALT_MODUL_PFADE, FELD_UMZUEGE_PFAD, DE_MODUL_PFAD, MARKE_VIVODEPOT_PFAD, BEDINGUNGSKATALOG_PFAD, ORIGINALE_GESUNDHEIT_PFAD } = require('./vier-produkte.js');

const REPO = path.join(__dirname, '..', '..');
const KERN_PFAD = path.join(REPO, 'vivodepot.html');

function _modulLesen(pfad) {
  return { roh: JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, pfad), 'utf8')), basisname: path.basename(pfad) };
}

function produktFuerPages(slug = 'privat-de', { kernText = require('./ab-werk-listen.js').gefuelltLesen(KERN_PFAD) } = {}) {
  const p = PRODUKTE.find((x) => x.slug === slug);
  if (!p) throw new Error('pages-erzeugnis: unbekanntes Produkt ' + slug);
  const { ladeIssuer } = require(path.join(REPO, 'tests', 'load-issuer.js'));
  const unsignierteModule = modulDateienFuer(p).map(_modulLesen);
  // Page, measures, signs and fonts of the PDFs, the same check as in produkt-konfektionieren.js.
  P.erscheinungsbildSchriftenVorBacken(kernText, unsignierteModule, 'pages ' + slug);
  const { text } = P.produktTextErzeugen(kernMitBibliotheken(kernText), {
    modulauswahl: [],
    vorDepotKonfigurationInhaltFn: ladeIssuer().V.vorDepotKonfigurationDateiInhalt,
    unsignierteModule,
    serviceWorkerVorhanden: true,
  });
  P.vorStartPlaetzeVerweigern(text, 'pages ' + slug);
  // U2-ADR-470: zuletzt die CSP-Hashes der eingesetzten Blöcke (tools/lib/csp-nach-bau.js).
  return cspNachBau(P.testflaecheVerweigern(text, 'pages ' + slug));   // U2-ADR-494
}

/* The legal area of a module app (2026-12-23): it comes from a recipe, `privat-de` unless another is named. Age of majority, retention of a child's file,
   the split of an address line, the form of an IBAN and renamed offices stand in the module of the legal area; the kernel reads them only from modules
   built in, never from the companion file. The modules are found by their own type, not by a list. */
const LEGAL_AREA_TYPES = Object.freeze(['rechtsraum', 'rechtsraumBauplan', 'rechtsraumTextsatz']);
function legalAreaOfRecipe(slug) {
  const recipe = PRODUKTE.find((x) => x.slug === slug);
  if (!recipe) throw new Error('pages-erzeugnis: unknown recipe ' + slug);
  return modulDateienFuer(recipe).map(_modulLesen).filter((m) => LEGAL_AREA_TYPES.includes(m.roh.modulTyp));
}
/* The legal areas that a built file carries, sorted; empty for a file from before this day. */
function legalAreasIn(text) {
  const region = P.AB_WERK_REGIONEN.find((r) => r.modulTyp === 'rechtsraum'), from = text.indexOf(region.begin), to = text.indexOf(region.ende);
  const list = from < 0 || to < from ? null : /=\s*(\[[\s\S]*\]);\s*$/.exec(text.slice(from, to));
  return list ? JSON.parse(list[1]).map((m) => m.rechtsraum).sort() : [];
}

function geruestMitErscheinungsbild({ kernText = require('./ab-werk-listen.js').gefuelltLesen(KERN_PFAD), modulPfad = ERSCHEINUNGSBILD_AB_WERK_PFAD, originalsPaths = [ORIGINALE_GESUNDHEIT_PFAD], recipe = 'privat-de', legalArea = legalAreaOfRecipe(recipe) } = {}) {
  kernText = kernMitBibliotheken(kernText);
  const modul = _modulLesen(modulPfad);
  P.erscheinungsbildSchriftenVorBacken(kernText, [modul], 'pages weg-b');
  const klassifiziert = [P._unsigniertesModulKlassifizieren(modul.roh, modul.basisname)];
  P._erscheinungsbildVorBacken(kernText, klassifiziert, 'vivodepot.html');
  const region = P.AB_WERK_REGIONEN.find((r) => r.modulTyp === 'erscheinungsbild');
  /* U2-ADR-494 (09.10.2026): auch Weg B ist ein ausgeliefertes Erzeugnis — Entwicklerleiste und Test-Fläche fallen wie in
     produktTextErzeugen, mit denselben Funktionen. Den Nachlade-Zweig der Vor-Depot-Konfiguration behält Weg B: er trägt sein
     Produkt zur Laufzeit in der Begleitdatei (U2-ADR-182). */
  const ohneTestteile = P._kernTestflaecheSchneiden(P._entwicklerleisteSchneiden(require('./grundstil.js').mitGrundstil(kernText), 'vivodepot.html'), 'vivodepot.html');
  /* Format-Module (22.12.2026): bis dahin Tabellen des Kerns. Die Begleitdatei trägt sie nicht; ohne sie böte die Modul-App kein Format
     an, auch nicht die eigene Sicherung, und ihre Kennungen wären für fremde Module frei. */
  /* Inhalts-Module (22.12.2026): bis dahin Tabellen des Kerns. Die Begleitdatei trägt sie nicht; ohne sie fehlten Statuskarten,
     Ereignis-Achse und die Umzugsgruppen, mit denen ein älteres Depot gehoben wird. */
  /* The types of the health originals (2026-12-23): until then a table of the kernel. The companion file does not carry them; without them a laboratory report
     or a discharge report would be read into fields and its original lost. The same check as in produktTextErzeugen refuses the build without them. */
  /* The catalogue of conditions (2026-12-23): it stood in the kernel as well; without it no condition can be set. */
  if (legalArea.filter((m) => m.roh.modulTyp === 'rechtsraum').length !== 1) throw new Error('vivodepot.html: a module app needs exactly one module of the legal area (rechtsraum), not built.');
  const abWerk = [...FORMAT_EINTRAG_PFADE, ...INHALT_MODUL_PFADE, FELD_UMZUEGE_PFAD, BEDINGUNGSKATALOG_PFAD, ...originalsPaths].map(_modulLesen)
    .concat(P._rechtsraumBauplanEinsetzen(legalArea).module).map((m) => P._unsigniertesModulKlassifizieren(m.roh, m.basisname));
  P._formatModulePruefen(ohneTestteile, abWerk, 'vivodepot.html');
  // Count and checksum of the PDF protection list, as in produktTextErzeugen: without them every PDF counts as active and none is given out.
  const mitSchutzliste = P._pdfBoxesIntoText(P._pdfSchutzlisteAufText(ohneTestteile, abWerk, 'vivodepot.html'), abWerk, 'vivodepot.html');   // the signs of the boxes likewise
  const mitModulen = P._abWerkModuleAufText(mitSchutzliste, abWerk, 'vivodepot.html').quelle;
  // Name, Farbe, Manifest und Icons stehen wie das Erscheinungsbild vor dem ersten Bild (22.12.2026, tools/lib/app-angaben.js).
  const mitBild = P._regionNutzlastSetzen(mitModulen, region, modul.roh, 'vivodepot.html');
  const fertig = P._appAngabenAufText(mitBild, require('./app-angaben.js').angabenModule(), 'vivodepot.html');
  // Die Texte vor dem Start (ohne JavaScript, gesicherte Kopie) stehen im Markup und können nicht nachgeladen werden: aus dem deutschen Modul.
  const mitTexten = P._vorStartTexteAufText(fertig,
    [DE_MODUL_PFAD, MARKE_VIVODEPOT_PFAD].map((pfad) => _modulLesen(pfad).roh), 'vivodepot.html');
  // The same check of the finished text as in produktTextErzeugen: every place carries the modules named, and no table that the kernel reads is empty.
  P._fertigenTextPruefen(mitTexten, abWerk, 'vivodepot.html');
  return cspNachBau(P.vorStartPlaetzeVerweigern(P.testflaecheVerweigern(mitTexten, 'pages weg-b'), 'pages weg-b'));   // U2-ADR-494, U2-ADR-470
}

module.exports = { produktFuerPages, geruestMitErscheinungsbild, legalAreaOfRecipe, legalAreasIn };
