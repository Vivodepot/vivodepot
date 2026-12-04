#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   musterseite-erzeugen.js — die Musterseite aus der Gestaltungsdefinition (Plan Gestaltung, Schritt 3, 25.11.2026)
   ────────────────────────────────────────────────────────────────────────────
   Eine Seite zeigt jede Elementart der Definition (tools/erscheinung/definition.json, vorlagen.arten und vorlagen.elemente)
   einmal, hell, dunkel und schmal (390 px, als eingebettete Seite, damit die Handy-Fassung der Vorlagen greift). Die Form kommt
   allein aus dem Block VD-FORMATE (formateErzeugen, dieselbe Funktion wie Studio und Lese-App); die Seite setzt nur Lage und
   Beschriftung. Fehlt für eine Elementart ein Muster, bricht der Erzeuger ab, statt still eine Art auszulassen.

     node tools/musterseite-erzeugen.js --ziel <pfad.html>
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { formateErzeugen } = require('./studio-erscheinung-backen.js');
const { definitionLaden } = require('./gestaltung-definition.js');

/* Je Elementart ein Muster: das Element mit seiner Klasse .vd-* und neutralem Inhalt. Abwandlungen (basis) zeigen den Zustand. */
const MUSTER = Object.freeze({
  'feld-eingabe': '<input class="vd-feld" type="text" value="Anna Beispiel" aria-label="Name">',
  'feld-mehrzeilig': '<textarea class="vd-feld--mehrzeilig" rows="2" aria-label="Notiz">Zwei Zeilen Text</textarea>',
  'feld-auswahl': '<select class="vd-feld--auswahl" aria-label="Auswahl"><option>Erste Wahl</option></select>',
  'ueberschrift-1': '<h1 class="vd-h1">Gesundheit</h1>',
  'ueberschrift-2': '<h2 class="vd-h2">Übersicht</h2>',
  'ueberschrift-3': '<h3 class="vd-h3">Kontaktdaten</h3>',
  'seitenleiste-gruppe': '<div class="vd-nav-gruppe">Persönliches</div>',
  'fliesstext': '<p class="vd-text">Ein Absatz Fließtext.</p>',
  'hinweis': '<p class="vd-hinweis">Hinweis unter einem Feld.</p>',
  'fehlermeldung': '<p class="vd-fehler">Bitte ein Datum eingeben.</p>',
  'feldbeschriftung': '<label class="vd-beschriftung">Geburtsdatum</label>',
  'knopf-haupt': '<button type="button" class="vd-knopf--haupt">Speichern</button>',
  'knopf-neben': '<button type="button" class="vd-knopf--neben">Abbrechen</button>',
  'knopf-text': '<button type="button" class="vd-knopf--text">Mehr anzeigen</button>',
  'stand-marke': '<span class="vd-stand">4/10</span>',
  'karte': '<div class="vd-karte">Karte</div>',
  'menue': '<div class="vd-menue">Menü</div>',
  'dialog-rahmen': '<div class="vd-dialog">Dialog</div>',
  'meldung': '<div class="vd-meldung">Gespeichert</div>',
  'hinweisbox': '<div class="vd-hinweisbox">Hinweisbox</div>',
  'tab-leiste': '<nav class="vd-tab-leiste"><span class="vd-tab">Start</span><span class="vd-tab vd-tab--aktiv">Depot</span></nav>',
  'tab': '<span class="vd-tab">Start</span>',
  'tab-aktiv': '<span class="vd-tab vd-tab--aktiv">Depot</span>',
  'kopfleiste': '<header class="vd-kopfleiste">Kopfleiste</header>',
  'seitenleiste': '<nav class="vd-seitenleiste">Seitenleiste</nav>',
  'seitenleisten-zeile-aktiv': '<div class="vd-seitenleisten-zeile--aktiv">Gesundheit</div>',
  'segment': '<div class="vd-segment"><button type="button" class="vd-segment-knopf" aria-pressed="true">DE</button><button type="button" class="vd-segment-knopf" aria-pressed="false">EN</button></div>',
  'segment-knopf': '<button type="button" class="vd-segment-knopf" aria-pressed="false">EN</button>',
  'segment-knopf-letzter': '<div class="vd-segment"><button type="button" class="vd-segment-knopf">A</button><button type="button" class="vd-segment-knopf">B</button></div>',
  'segment-knopf-gewaehlt': '<button type="button" class="vd-segment-knopf" aria-pressed="true">DE</button>',
  'status-marke': '<span class="vd-marke">Entwurf</span>',
  'status-marke-ok': '<span class="vd-marke vd-marke--ok">vollständig</span>',
  'status-marke-warten': '<span class="vd-marke vd-marke--warten">offen</span>',
  'status-marke-fehlt': '<span class="vd-marke vd-marke--fehlt">fehlt</span>',
  'wahlkarte': '<label class="vd-wahlkarte"><input type="radio" name="w-{{F}}"> Wahl</label>',
  'wahlkarte-gewaehlt': '<label class="vd-wahlkarte"><input type="radio" name="wg-{{F}}" checked> Gewählt</label>',
  'link': '<a class="vd-link" href="#muster">Verweis</a>',
  'kachel': '<div class="vd-kachel">Kachel</div>',
  'kachel-darueber': '<div class="vd-kachel">Kachel, Zeiger darüber</div>',
  'fortschritt': '<div class="vd-fortschritt"><div class="vd-fortschritt-balken" style="width:40%"></div></div>',
  'fortschritt-balken': '<div class="vd-fortschritt"><div class="vd-fortschritt-balken" style="width:70%"></div></div>',
  'schleier': '<div class="vd-schleier" style="position:relative;height:40px"></div>',
  'ablage': '<div class="vd-ablage">Dateien hier ablegen</div>',
  'tabelle-kopf': '<table><tr><th class="vd-tabelle-kopf">Spalte</th></tr></table>',
  'tabelle-zelle': '<table><tr><td class="vd-tabelle-zelle">Zelle</td></tr></table>',
  'leerzustand': '<p class="vd-leerzustand">Noch keine Einträge</p>',
  'symbolknopf': '<button type="button" class="vd-symbolknopf" aria-label="Schließen">×</button>',
  'aufklapper': '<details><summary class="vd-aufklapper">Mehr</summary>Inhalt</details>',
  'weg': '<nav class="vd-weg">Start › Gesundheit</nav>',
  'blaettern': '<nav class="vd-blaettern">‹ 1 2 3 ›</nav>',
  'ankreuz': '<input type="checkbox" class="vd-ankreuz" checked aria-label="Ankreuzen">',
  'schalter': '<span class="vd-schalter" role="switch" aria-checked="false" aria-label="Aus"></span>',
  'schalter-an': '<span class="vd-schalter" role="switch" aria-checked="true" aria-label="An"></span>',
  'eintrag': '<div class="vd-eintrag">Eintrag</div>',
  'hinzufuegen': '<button type="button" class="vd-plus">Hinzufügen</button>',
  'abschnitt-zeile': '<div class="vd-abschnitt-zeile">Abschnitt</div>',
  'abschnitt-zeile-aktiv': '<div class="vd-abschnitt-zeile" aria-current="true">Abschnitt, gewählt</div>',
  'handy-liste-zeile': '<div class="vd-bliste-zeile">Zeile der Handy-Liste</div>',
  'suchfeld': '<input type="search" class="vd-suche" value="Suche" aria-label="Suche">',
  'vorschlagsliste': '<div class="vd-vorschlaege">Vorschlag</div>',
  'depot-pille': '<span class="vd-depot-pille">Depot</span>',
  'suchpalette': '<div class="vd-palette">Suchpalette</div>',
  'raster': '<div class="vd-felder"><div>Feld 1</div><div>Feld 2</div></div>',
  'raster-voll': '<div class="vd-felder"><div class="vd-ganze-zeile">ganze Zeile</div></div>',
  'wiederholgruppe': '<div class="vd-liste">Wiederholgruppe</div>',
  'datum-teil': '<input class="vd-feld vd-datum-teil" value="24" aria-label="Tag">',
  'datum-jahr': '<input class="vd-feld vd-datum-jahr" value="1980" aria-label="Jahr">',
});

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function arten(def) {
  return [...def.vorlagen.arten.map((a) => a.art), ...(def.vorlagen.elemente || []).map((e) => e.art)];
}

function fehlendeMuster(def) { return arten(def).filter((a) => !Object.prototype.hasOwnProperty.call(MUSTER, a)); }

function spalte(def, fassung) {
  return arten(def).map((a) => '<div class="m-zeile"><div class="m-name">' + esc(a) + '</div><div class="m-muster">'
    + MUSTER[a].replace(/\{\{F\}\}/g, fassung) + '</div></div>').join('\n');
}

function seiteErzeugen(def = definitionLaden()) {
  const fehlt = fehlendeMuster(def);
  if (fehlt.length) throw new Error('Elementart ohne Muster: ' + fehlt.join(', '));
  const css = formateErzeugen();
  const lage = '.m-zeile{display:grid;grid-template-columns:180px 1fr;gap:12px;align-items:center;padding:8px 0;border-bottom:1px solid rgba(127,127,127,.2)}'
    + '.m-name{font:12px/1.3 ui-monospace,monospace;opacity:.7}.m-spalte{padding:16px;background:var(--cream,#f7f6f2);color:var(--ink)}'
    + '.vd-dunkel.m-spalte{background:var(--cream)}body{margin:0;font-family:var(--font-inter)}';
  const einzeln = (klasse, fassung) => '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<style>' + css + lage + '</style></head><body class="vd-formate"><div class="m-spalte ' + klasse + '">' + spalte(def, fassung) + '</div></body></html>';
  return '<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Musterseite der Gestaltungsdefinition</title>'
    + '<style>' + css + lage + '.m-raster{display:grid;grid-template-columns:1fr 1fr 410px;gap:16px;padding:16px}'
    + 'iframe{width:390px;height:6000px;border:1px solid #ccc}h1.m-titel{font:600 18px/1.3 sans-serif;margin:16px}</style></head>'
    + '<body class="vd-formate"><h1 class="m-titel">Musterseite der Gestaltungsdefinition (Fassung ' + esc(def.version) + '): '
    + arten(def).length + ' Elementarten, hell, dunkel, schmal</h1><div class="m-raster">'
    + '<section class="m-spalte" aria-label="hell">' + spalte(def, 'h') + '</section>'
    + '<section class="m-spalte vd-formate vd-dunkel" aria-label="dunkel">' + spalte(def, 'd') + '</section>'
    + '<iframe title="schmal" srcdoc="' + esc(einzeln('', 's')) + '"></iframe></div></body></html>\n';
}

function main() {
  const a = process.argv.slice(2); const i = a.indexOf('--ziel');
  if (i < 0 || !a[i + 1]) { console.error('Aufruf: node tools/musterseite-erzeugen.js --ziel <pfad.html>'); process.exit(2); }
  const ziel = path.resolve(a[i + 1]);
  fs.writeFileSync(ziel, seiteErzeugen());
  console.log('geschrieben: ' + ziel);
}

module.exports = { seiteErzeugen, fehlendeMuster, arten, MUSTER };
if (require.main === module) main();
