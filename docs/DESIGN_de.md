---
name: "Vivodepot"
language: "de"
generated_by: "tools/design-md-erzeugen.js"
sources: ["tools/erscheinung/definition.json", "tools/groessenleiter.json", "tools/erscheinung/vd-formate.css"]
tokens: "docs/design-tokens.tokens.json"
colors:
  ink: { light: "#1d211e", dark: "#f0f3ee", contrast: "#000000" }
  ink2: { light: "#4a524b", dark: "#b9c3b9", contrast: "#161616" }
  ink3: { light: "#626a63", dark: "#98a498", contrast: "#262626" }
  line: { light: "#e3e1d9", dark: "#3a3d41", contrast: "#000000" }
  line-feiner: { light: "#ecebe5", dark: "#2f3236", contrast: "#ecebe5" }
  cream: { light: "#f7f6f2", dark: "#151719", contrast: "#ffffff" }
  white: { light: "#ffffff", dark: "#1e2023", contrast: "#ffffff" }
  papier-bereich: { light: "#f7f6f2", dark: "#151719", contrast: "#ffffff" }
  salbei-dunkel: { light: "#4F6539", dark: "#4F6539", contrast: "#4a5f3a" }
  salbei-mid: { light: "#7B9A6A", dark: "#7B9A6A", contrast: "#576d4a" }
  salbei-light: { light: "#eaefe3", dark: "#26292c", contrast: "#e9f0e3" }
  salbei-rand: { light: "#cfdbc2", dark: "#3c4a35", contrast: "#576d4a" }
  logo-gold-1: { light: "#AE9363", dark: "#AE9363", contrast: "#AE9363" }
  logo-gold-2: { light: "#F7E3A3", dark: "#F7E3A3", contrast: "#F7E3A3" }
  logo-gold-3: { light: "#9A7B46", dark: "#9A7B46", contrast: "#9A7B46" }
  logo-gruen-1: { light: "#696E4A", dark: "#696E4A", contrast: "#696E4A" }
  logo-gruen-2: { light: "#45593F", dark: "#45593F", contrast: "#45593F" }
  logo-gruen-3: { light: "#234731", dark: "#234731", contrast: "#234731" }
  flaeche-neutral: { light: "#f0efe9", dark: "#151719", contrast: "#ffffff" }
  flaeche-warnung: { light: "#fbf1e2", dark: "#2a2418", contrast: "#f3ead4" }
  warten-text: { light: "#8a5216", dark: "#e0b878", contrast: "#5a3a00" }
  flaeche-hinweis: { light: "#eaefe3", dark: "#26292c", contrast: "#e9f0e3" }
  feld-kante: { light: "#73856a", dark: "#7f8c78", contrast: "#000000" }
  auf-akzent: { light: "#ffffff", dark: "#e9ede7", contrast: "#ffffff" }
  auf-warnung: { light: "#1c2a1e", dark: "#1c2a1e", contrast: "#1c2a1e" }
  btn-hover: { light: "#3d4f2c", dark: "#3d4f2c", contrast: "#3d4f2c" }
  link: { light: "#4F6539", dark: "#8eab77", contrast: "#4a5f3a" }
  warning: { light: "#c4a558", dark: "#c4a558", contrast: "#c4a558" }
  error: { light: "#a33a2a", dark: "#a33a2a", contrast: "#a33a2a" }
  success: { light: "#4F6539", dark: "#d4d7d1", contrast: "#4a5f3a" }
  info: { light: "#3d5878", dark: "#3d5878", contrast: "#3d5878" }
roles:
  flaeche: "var(--flaeche-neutral)"
  flaeche-karte: "var(--white)"
  text: "var(--ink)"
  text-leise: "var(--ink2)"
  linie: "var(--line)"
  aktion: "var(--salbei-dunkel)"
  aktion-text: "var(--auf-akzent)"
  warnung: "var(--warning)"
  warnung-flaeche: "var(--flaeche-warnung)"
  herkunft: "var(--info)"
typography:
  family: "\"Inter\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif"
  weights: { regular: 400, medium: 500, semibold: 600, titel: 650, bold: 700 }
  line_heights: { eng: 1, titel: 1.25, text: 1.45 }
  scale:
    anzeige: { token: "--fs-role-anzeige", desktop: "22px", mobile: "20px", weight: 650 }
    titel: { token: "--fs-role-titel", desktop: "22px", mobile: "20px", weight: 650 }
    abschnitt: { token: "--fs-role-abschnitt", desktop: "16px", mobile: "17px", weight: 600 }
    gruppe: { token: "--fs-role-gruppe", desktop: "15px", mobile: "16px", weight: 600 }
    einleitung: { token: "--fs-role-einleitung", desktop: "14px", mobile: "15px", weight: 400 }
    text: { token: "--fs-role-text", desktop: "14px", mobile: "15px", weight: 400 }
    wert: { token: "--fs-role-wert", desktop: "14px", mobile: "16px", weight: 400 }
    label: { token: "--fs-role-label", desktop: "14px", mobile: "15px", weight: 500 }
    knopf: { token: "--fs-role-knopf", desktop: "14px", mobile: "15px", weight: 550 }
    nav: { token: "--fs-role-nav", desktop: "14px", mobile: "15px", weight: 400 }
    hilfe: { token: "--fs-role-hilfe", desktop: "14px", mobile: "14px", weight: 400 }
rounded: { 1: "2px", 2: "3px", 3: "4px", 4: "6px", 5: "7px", 6: "8px", 7: "10px", 8: "12px", 9: "14px", 10: "16px", rund: "999px", kreis: "50%" }
spacing: { 0-5: "2px", 1: "4px", 1-5: "6px", 2: "8px", 2-5: "10px", 3: "12px", 3-5: "14px", 4: "16px", 4-2: "18px", 4-5: "20px", 4-7: "22px", 5: "24px", 5-5: "28px", 5-7: "30px", 6: "32px", 7: "40px", 7-5: "60px" }
sizes:
  target: "44px"
  treffer-knopf: "34px"
  treffer-zeile: "32px"
  kopfleiste: "52px"
  seitenleiste: "248px"
  textspalte: "280px"
  inhalt-max: "1180px"
  marke: "224px"
  listenspalte: "300px"
  seitenkasten: "340px"
  notfallkarte: "360px"
  direktfeld: "420px"
  suche: "520px"
  dialog: "620px"
  palette: "640px"
  dialog-rumpf: "460px"
  zeile-klein: "36px"
  zeile-schmal: "48px"
  listenknopf-schmal: "56px"
  tabs: "60px"
  meldungsplatz: "88px"
  kachel: "96px"
  fortschritt: "4px"
  symbol: "16px"
  logo: "22px"
  avatar: "24px"
  wortmarke-einzug: "62px"
  kachel-zeichen: "66px"
  kachel-pfeil: "48px"
  kachel-etikett: "104px"
  werkzeugleiste: "196px"
  schalter-breite: "34px"
  schalter-hoehe: "20px"
  datum-teil: "56px"
  datum-jahr: "80px"
  breakpoints: { narrow_max: "767px", wide_min: "768px", three_columns_min: "1100px" }
  grid_columns: { wide: 2, narrow: 1 }
elevation: { ebene: "0 1px 2px rgba(20,30,20,.06), 0 4px 16px rgba(20,30,20,.06)", dialog: "0 20px 60px rgba(0,0,0,.2)", ring: "0 0 0 1px var(--line)", band: "inset 0 3px 0 var(--person)", band-aktiv: "inset 0 3px 0 var(--salbei-dunkel)" }
motion: { kurz: ".1s", mittel: ".15s", lang: ".18s" }
components:
  feld-eingabe:
    class: ".vd-feld"
    border: "var(--feld-rahmen)"
    border-radius: "var(--radius-feld)"
    background-color: "var(--feld-flaeche)"
    color: "var(--ink)"
  feld-mehrzeilig:
    class: ".vd-feld--mehrzeilig"
    border: "var(--feld-rahmen)"
    border-radius: "var(--radius-feld)"
    background-color: "var(--feld-flaeche)"
    color: "var(--ink)"
  feld-auswahl:
    class: ".vd-feld--auswahl"
    border: "var(--feld-rahmen)"
    border-radius: "var(--radius-feld)"
    background-color: "var(--feld-flaeche)"
    color: "var(--ink)"
  ueberschrift-1:
    class: ".vd-h1"
    font-family: "var(--font-inter)"
    font-weight: "var(--fw-titel)"
    line-height: "var(--zh-titel)"
    color: "var(--ink)"
    font-size: "var(--fs-role-titel)"
  ueberschrift-2:
    class: ".vd-h2"
    font-size: "var(--fs-role-abschnitt)"
    font-weight: "var(--fw-semibold)"
    color: "var(--ink)"
  ueberschrift-3:
    class: ".vd-h3"
    font-size: "var(--fs-role-gruppe)"
    font-weight: "var(--fw-semibold)"
    color: "var(--ink)"
  seitenleiste-gruppe:
    class: ".vd-nav-gruppe"
    font-size: "var(--fs-role-abschnitt)"
    font-weight: "var(--fw-bold)"
    color: "var(--ink)"
    text-transform: "none"
  fliesstext:
    class: ".vd-text"
    font-size: "var(--fs-role-text)"
    font-weight: "var(--fw-regular)"
    color: "var(--ink)"
    line-height: "var(--zh-text)"
  hinweis:
    class: ".vd-hinweis"
    color: "var(--ink2)"
    font-family: "var(--font-inter)"
    font-style: "normal"
    font-size: "var(--fs-role-hilfe)"
  fehlermeldung:
    class: ".vd-fehler"
    color: "var(--feld-fehler-schrift)"
    font-size: "var(--fs-role-hilfe)"
    font-weight: "var(--fw-semibold)"
  feldbeschriftung:
    class: ".vd-beschriftung"
    color: "var(--ink2)"
    font-size: "var(--fs-role-label)"
  knopf-haupt:
    class: ".vd-knopf--haupt"
    background: "var(--salbei-dunkel)"
    color: "var(--auf-akzent)"
    border: "1px solid var(--salbei-dunkel)"
    border-radius: "var(--radius-5)"
    padding: "var(--abstand-1-5) var(--abstand-3)"
    font-size: "var(--fs-role-text)"
    min-height: "var(--treffer-knopf)"
    font-weight: "var(--fw-medium)"
  knopf-neben:
    class: ".vd-knopf--neben"
    extends: "knopf-haupt"
    background: "var(--white)"
    color: "var(--ink)"
    border: "1px solid var(--line)"
  knopf-text:
    class: ".vd-knopf--text"
    background: "none"
    border: "none"
    padding: "0"
    font: "inherit"
    font-weight: "var(--fw-medium)"
    color: "var(--salbei-dunkel)"
    text-decoration: "none"
    cursor: "pointer"
  stand-marke:
    class: ".vd-stand"
    font-size: "var(--fs-role-hilfe)"
    color: "var(--ink3)"
  karte:
    class: ".vd-karte"
    background: "var(--white)"
    border: "var(--karte-rahmen)"
    border-radius: "var(--radius-6)"
    box-shadow: "none"
  menue:
    class: ".vd-menue"
    background: "var(--white)"
    border: "1px solid var(--line)"
    border-radius: "var(--radius-7)"
    box-shadow: "var(--schatten-ebene)"
  dialog-rahmen:
    class: ".vd-dialog"
    background: "var(--white)"
    border: "none"
    border-radius: "var(--radius-8)"
    box-shadow: "var(--schatten-dialog)"
  meldung:
    class: ".vd-meldung"
    background: "var(--ink)"
    color: "var(--white)"
    padding: "var(--abstand-2-5) var(--abstand-4)"
    border-radius: "var(--radius-6)"
    box-shadow: "none"
    font-size: "var(--fs-role-text)"
  hinweisbox:
    class: ".vd-hinweisbox"
    background: "var(--flaeche-hinweis)"
    border: "1px solid var(--salbei-rand)"
    border-radius: "var(--radius-6)"
  tab-leiste:
    class: ".vd-tab-leiste"
    background: "var(--white)"
    border-top: "1px solid var(--line)"
  tab:
    class: ".vd-tab"
    background: "none"
    border: "none"
    color: "var(--ink3)"
    font-size: "var(--fs-role-hilfe)"
  tab-aktiv:
    class: ".vd-tab--aktiv"
    extends: "tab"
    color: "var(--salbei-dunkel)"
    font-weight: "var(--fw-semibold)"
    box-shadow: "var(--schatten-band-aktiv)"
  kopfleiste:
    class: ".vd-kopfleiste"
    background: "var(--kopf-flaeche)"
    color: "var(--kopf-text)"
    border-bottom: "1px solid var(--line)"
    box-shadow: "none"
  seitenleiste:
    class: ".vd-seitenleiste"
    background: "var(--flaeche-neutral)"
    border-right: "1px solid var(--line)"
  seitenleisten-zeile-aktiv:
    class: ".vd-seitenleisten-zeile--aktiv"
    background: "var(--white)"
    color: "var(--ink)"
    box-shadow: "var(--schatten-ring)"
    border-left-color: "transparent"
    font-weight: "var(--fw-semibold)"
    border-radius: "var(--radius-md)"
  segment:
    class: ".vd-segment"
    border: "1px solid var(--line)"
    border-radius: "var(--radius-5)"
    overflow: "hidden"
  segment-knopf:
    class: ".vd-segment-knopf"
    background: "var(--white)"
    color: "var(--ink)"
    border: "none"
    border-right: "1px solid var(--line)"
    padding: "var(--abstand-1-5) var(--abstand-2-5)"
    font-size: "var(--fs-role-knopf)"
  segment-knopf-letzter:
    class: ".vd-segment-knopf:last-child"
    extends: "segment-knopf"
    border-right: "none"
  segment-knopf-gewaehlt:
    class: ".vd-segment-knopf[aria-pressed=\"true\"]"
    extends: "segment-knopf"
    background: "var(--salbei-light)"
    font-weight: "var(--fw-semibold)"
  status-marke:
    class: ".vd-marke"
    font-size: "var(--fs-role-hilfe)"
    border-radius: "var(--radius-rund)"
    padding: "var(--abstand-0-5) var(--abstand-2)"
    background: "var(--flaeche-neutral)"
    color: "var(--ink3)"
  status-marke-ok:
    class: ".vd-marke--ok"
    extends: "status-marke"
    background: "var(--salbei-light)"
    color: "var(--link)"
  status-marke-warten:
    class: ".vd-marke--warten"
    extends: "status-marke"
    background: "var(--flaeche-warnung)"
    color: "var(--warten-text)"
  status-marke-fehlt:
    class: ".vd-marke--fehlt"
    extends: "status-marke"
    background: "var(--fehler-flaeche)"
    color: "var(--error)"
  wahlkarte:
    class: ".vd-wahlkarte"
    border: "1px solid var(--line)"
    border-radius: "var(--radius-6)"
    padding: "var(--abstand-2-5) var(--abstand-3)"
    background: "var(--white)"
    cursor: "pointer"
  wahlkarte-gewaehlt:
    class: ".vd-wahlkarte:has(:checked)"
    extends: "wahlkarte"
    border-color: "var(--salbei-dunkel)"
    background: "var(--salbei-light)"
  link:
    class: ".vd-link"
    color: "var(--link)"
    text-decoration: "underline"
  kachel:
    class: ".vd-kachel"
    background: "var(--white)"
    border: "1px solid var(--line)"
    border-radius: "var(--radius-6)"
    padding: "var(--abstand-3-5)"
    min-height: "var(--mass-kachel)"
    cursor: "pointer"
  kachel-darueber:
    class: ".vd-kachel:hover"
    extends: "kachel"
    border-color: "var(--salbei-rand)"
    box-shadow: "var(--schatten-ebene)"
  fortschritt:
    class: ".vd-fortschritt"
    height: "var(--mass-fortschritt)"
    background: "var(--flaeche-neutral)"
    border-radius: "var(--radius-1)"
  fortschritt-balken:
    class: ".vd-fortschritt-balken"
    height: "var(--mass-fortschritt)"
    background: "var(--salbei-dunkel)"
    border-radius: "var(--radius-1)"
  schleier:
    class: ".vd-schleier"
    background: "var(--schleier-modal)"
  ablage:
    class: ".vd-ablage"
    border: "2px dashed var(--salbei-rand)"
    border-radius: "var(--radius-8)"
    background: "var(--white)"
    padding: "var(--abstand-5-5)"
    color: "var(--ink2)"
  tabelle-kopf:
    class: ".vd-tabelle-kopf"
    font-size: "var(--fs-role-hilfe)"
    font-weight: "var(--fw-semibold)"
    color: "var(--ink2)"
    padding: "var(--abstand-2-5) var(--abstand-4)"
    border-bottom: "1px solid var(--line)"
  tabelle-zelle:
    class: ".vd-tabelle-zelle"
    padding: "var(--abstand-2-5) var(--abstand-4)"
    border-bottom: "1px solid var(--line-feiner)"
  leerzustand:
    class: ".vd-leerzustand"
    background: "var(--white)"
    border: "1px dashed var(--feld-kante)"
    border-radius: "var(--radius-6)"
    padding: "var(--abstand-5)"
    color: "var(--ink2)"
  symbolknopf:
    class: ".vd-symbolknopf"
    min-width: "var(--treffer)"
    min-height: "var(--treffer)"
    border: "1px solid var(--feld-kante)"
    border-radius: "var(--radius-4)"
    background: "var(--white)"
    color: "var(--ink)"
  aufklapper:
    class: ".vd-aufklapper"
    color: "var(--link)"
    font-size: "var(--fs-role-knopf)"
    min-height: "var(--treffer)"
    cursor: "pointer"
  weg:
    class: ".vd-weg"
    font-size: "var(--fs-role-hilfe)"
    color: "var(--ink2)"
  blaettern:
    class: ".vd-blaettern"
    background: "none"
    border: "none"
    color: "var(--link)"
    font-weight: "var(--fw-semibold)"
    padding: "var(--abstand-1-5) 0"
  ankreuz:
    class: ".vd-ankreuz"
    accent-color: "var(--salbei-dunkel)"
    width: "var(--mass-symbol)"
    height: "var(--mass-symbol)"
    cursor: "pointer"
  schalter:
    class: ".vd-schalter"
    width: "var(--mass-schalter-breite)"
    height: "var(--mass-schalter-hoehe)"
    border-radius: "var(--radius-rund)"
    background: "var(--feld-kante)"
    cursor: "pointer"
  schalter-an:
    class: ".vd-schalter[aria-checked=\"true\"]"
    extends: "schalter"
    background: "var(--salbei-dunkel)"
  eintrag:
    class: ".vd-eintrag"
    background: "var(--white)"
    border: "1px solid var(--line)"
    border-radius: "var(--radius-4)"
    padding: "var(--abstand-3)"
  hinzufuegen:
    class: ".vd-plus"
    min-height: "var(--mass-zeile-klein)"
    border: "1px solid var(--feld-kante)"
    border-radius: "var(--radius-4)"
    color: "var(--salbei-dunkel)"
    font-weight: "var(--fw-semibold)"
    font-size: "var(--fs-role-label)"
    background: "var(--white)"
  abschnitt-zeile:
    class: ".vd-abschnitt-zeile"
    min-height: "var(--mass-zeile-klein)"
    font-size: "var(--fs-role-label)"
    color: "var(--ink)"
  abschnitt-zeile-aktiv:
    class: ".vd-abschnitt-zeile[aria-current=\"true\"]"
    extends: "abschnitt-zeile"
    background: "var(--white)"
    color: "var(--ink)"
    box-shadow: "var(--schatten-ring)"
    font-weight: "var(--fw-semibold)"
  handy-liste-zeile:
    class: ".vd-bliste-zeile"
    min-height: "var(--mass-zeile-schmal)"
    border-bottom: "1px solid var(--line)"
    padding: "0 var(--abstand-4)"
  suchfeld:
    class: ".vd-suche"
    min-height: "var(--feld-hoehe)"
    border: "1px solid var(--feld-kante)"
    border-radius: "var(--radius-4)"
    background: "var(--white)"
    font-size: "var(--fs-role-wert)"
  vorschlagsliste:
    class: ".vd-vorschlaege"
    background: "var(--white)"
    border-radius: "var(--radius-4)"
    box-shadow: "var(--schatten-ebene)"
  depot-pille:
    class: ".vd-depot-pille"
    min-height: "var(--feld-hoehe)"
    border: "1px solid var(--line)"
    border-radius: "var(--radius-rund)"
    padding: "0 var(--abstand-3)"
    background: "var(--white)"
  suchpalette:
    class: ".vd-palette"
    width: "var(--mass-palette)"
    background: "var(--white)"
    border-radius: "var(--radius-8)"
    box-shadow: "var(--schatten-dialog)"
  raster:
    class: ".vd-felder"
    display: "grid"
    grid-template-columns: "var(--raster-spalten)"
    gap: "var(--abstand-4)"
  raster-voll:
    class: ".vd-ganze-zeile"
    grid-column: "var(--raster-voll)"
  wiederholgruppe:
    class: ".vd-liste"
    display: "grid"
    gap: "var(--abstand-2)"
  datum-teil:
    class: ".vd-datum-teil"
    width: "var(--mass-datum-teil)"
    min-width: "var(--mass-datum-teil)"
  datum-jahr:
    class: ".vd-datum-jahr"
    width: "var(--mass-datum-jahr)"
    min-width: "var(--mass-datum-jahr)"
---

<!-- Erzeugt von tools/design-md-erzeugen.js aus tools/erscheinung/definition.json, tools/groessenleiter.json und dem Erscheinungsbild des Hauses. Nicht von Hand ändern: die Definition oder den Text in tools/erscheinung/design-md/ ändern, dann den Erzeuger mit --schreiben fahren. -->

# Vivodepot — Gestaltung

## Wofür Vivodepot steht

**Ihr Leben. Ihre Daten. Ihre Entscheidung.**

Vivodepot ist ein persönliches Depot, das alles Wichtige eines Lebens an einem Ort zusammenbringt – Familie, Finanzen, Wohnen,
Arbeit, Gesundheit –, verschlüsselt und bei den Menschen selbst. Die Unterlagen liegen verschlüsselt bei der Person selbst, und sie
entscheidet, was davon wohin geht.

Was dabei gilt:

- Die Anwendung sendet keine Daten aus Ihrem Depot an einen Server.
- Kostenlos · eine verschlüsselte Datei · offener Kern.
- Wir verkaufen keine Daten.
- Keine Tracking-Cookies, keine Analyse-Werkzeuge und keine Werbetechnologien.
- Vivodepot ist ein Werkzeug. Wir vermitteln keine Versicherungen, keine Finanzprodukte und keine Beratung.

Dieses Dokument beschreibt, wie Vivodepot aussieht und warum. Die Werte im Kopf und in den Tabellen sind erzeugt; sie kommen aus
der Gestaltungsdefinition (`tools/erscheinung/definition.json`), der Größenleiter (`tools/groessenleiter.json`) und dem
gebackenen Block VD-FORMATE (`tools/erscheinung/vd-formate.css`). Dieselben Werte stehen maschinenlesbar im Format der W3C Design
Tokens Community Group in `docs/design-tokens.tokens.json`. Wer einen Wert ändern will, ändert die Definition, nicht dieses Dokument.

## 1. Leitbild und Kennzeichen

Vivodepot ist ein persönliches Depot für alles Wichtige im Leben, und es soll sich anfühlen wie ein gut geführter Ordner auf einem
ruhigen Schreibtisch: warmes Papier, eine einzige Akzentfarbe, klare Linien, nichts, was um Aufmerksamkeit bittet. Zuerst steht die
Entscheidung, die Einzelheiten kommen auf Wunsch. Wer das Depot öffnet, sieht, wo er steht und was als Nächstes zu tun ist; alles
Weitere klappt auf, wenn man es braucht.

Die Kennzeichen:

- **Eine Akzentfarbe.** Salbei, das Grün aus dem Schild des Logos, heißt Handeln und Ort. Keine zweite Marke in der Oberfläche; das
  Gold bleibt im Logo.
- **Fläche statt Linie.** Bereiche trennen sich über Flächen in zwei, drei warmen Tönen. Linien sind Haarlinien an Grenzen; Karten
  tragen eine Haarlinie, Felder eine kräftigere Kante, damit man sieht, wo man schreiben kann.
- **Flach.** Karten tragen keinen Schatten. Schatten haben nur Dinge, die über der Seite schweben: Menü, Vorschlagsliste, Dialog.
- **Ruhige Schrift.** Inter in wenigen Stufen; der Titel einer Seite ist der einzige große Satz.
- **Hell, Nacht und hoher Kontrast mit derselben Bedeutung.** Eine Farbe heißt in jedem Modus dasselbe; nur ihr Wert ändert sich.
- **Maßstab ist der freigegebene Dummy vom 13.11.2026**, Rechner und Handy; seine Abweichungen sind am 25.11.2026 entschieden.
  Jeder Wert, den der Dummy nutzt, hat einen Namen in der Definition (U2-ADR-525).

## 2. Farben

Jede Farbe hat genau eine Bedeutung. Steht eine Farbe für Warnung, steht sie nirgends sonst; steht sie für Handeln, ist sie kein
Schmuck. Darum nennt die Tabelle zu jeder Farbe ihren Satz. Hell ist der Grundzustand. Nacht dunkelt die Flächen und hellt die
Tinte auf; die Akzentflächen bleiben, und die Schrift darauf bleibt hell. Hoher Kontrast setzt Tinte und Linie auf Schwarz, die
Seite auf Weiß und vertieft das Salbei auf 7:1 gegen Weiß.

| Name | Hell | Nacht | Hoher Kontrast | Bedeutung |
|---|---|---|---|---|
| `--ink` | #1d211e | #f0f3ee | #000000 | Tinte heißt Inhalt: Text, Werte und Titel. Ruhiges Anthrazit statt Schwarz. |
| `--ink2` | #4a524b | #b9c3b9 | #161616 | Leise Tinte heißt Beiwerk: Beschriftung, Hinweis am Feld, Tabellenkopf. |
| `--ink3` | #626a63 | #98a498 | #262626 | Leiseste Tinte heißt Stand und Ruhe: Stand-Marken, inaktive Reiter, Nebenangaben. |
| `--line` | #e3e1d9 | #3a3d41 | #000000 | Linie heißt Grenze einer Fläche: Kopfleiste, Seitenleiste, Karte, Tabelle. Eine Haarlinie, nie ein Schmuck. |
| `--line-feiner` | #ecebe5 | #2f3236 | #ecebe5 | Feine Linie heißt Trennung innerhalb einer Gruppe, etwa zwischen Tabellenzeilen. |
| `--cream` | #f7f6f2 | #151719 | #ffffff | Putz heißt Seite: die warme, fast weiße Fläche unter allem. |
| `--white` | #ffffff | #1e2023 | #ffffff | Weiß heißt Karte und Papier: hier steht, was man liest und bearbeitet. Nachts wird es dunkel. |
| `--papier-bereich` | #f7f6f2 | #151719 | #ffffff | Papier heißt Bearbeiten: die Fläche der Eingabe-Sicht eines Bereichs. |
| `--salbei-dunkel` | #4F6539 | #4F6539 | #4a5f3a | Salbei heißt Handeln und Ort: Hauptknopf, aktive Stelle, Link. Die eine Akzentfarbe, abgeleitet vom Grün des Logos. |
| `--salbei-mid` | #7B9A6A | #7B9A6A | #576d4a | Mittleres Salbei heißt Rand und großes Zeichen; für Text ist es zu hell. |
| `--salbei-light` | #eaefe3 | #26292c | #e9f0e3 | Helles Salbei heißt gewählt: der gewählte Knopf im Segment, die gewählte Wahlkarte, die Marke „vorhanden“. |
| `--salbei-rand` | #cfdbc2 | #3c4a35 | #576d4a | Salbei-Rand heißt Hinweis und Ablage: der Rand der Hinweisbox und der Ablagefläche für Dateien. |
| `--logo-gold-1` | #AE9363 | #AE9363 | #AE9363 | Logo-Gold heißt Marke, sonst nirgends: nur im Verlauf des Logos, nie in der Oberfläche. |
| `--logo-gold-2` | #F7E3A3 | #F7E3A3 | #F7E3A3 | Helles Logo-Gold, Lichtkante im Verlauf des Logos; sonst nirgends. |
| `--logo-gold-3` | #9A7B46 | #9A7B46 | #9A7B46 | Tiefes Logo-Gold, Schattenkante im Verlauf des Logos; sonst nirgends. |
| `--logo-gruen-1` | #696E4A | #696E4A | #696E4A | Oliv des Logo-Schilds, nur im Logo. |
| `--logo-gruen-2` | #45593F | #45593F | #45593F | Mittleres Grün des Logo-Schilds, nur im Logo. |
| `--logo-gruen-3` | #234731 | #234731 | #234731 | Tiefes Grün des Logo-Schilds, nur im Logo. |
| `--flaeche-neutral` | #f0efe9 | #151719 | #ffffff | Neutrale Fläche heißt Umgebung: Seitenleiste, Fortschrittsspur, graue Marke. |
| `--flaeche-warnung` | #fbf1e2 | #2a2418 | #f3ead4 | Bernsteinfläche heißt Warten oder Achtung: ungespeichert, angekündigt, läuft ab. Sonst nirgends. |
| `--warten-text` | #8a5216 | #e0b878 | #5a3a00 | Bernstein-Schrift heißt dasselbe Warten, als Text auf der Bernsteinfläche. |
| `--flaeche-hinweis` | #eaefe3 | #26292c | #e9f0e3 | Hinweisfläche heißt: hier gibt es etwas zu wissen, nicht zu fürchten. |
| `--feld-kante` | #73856a | #7f8c78 | #000000 | Feldkante heißt hier kann man schreiben: der Rahmen ringsum jedes Felds, gegen jede Fläche mindestens 3:1. |
| `--auf-akzent` | #ffffff | #e9ede7 | #ffffff | Schrift auf Akzent heißt Beschriftung auf Salbei: auf dem Hauptknopf und in der Kopfleiste einer Marke. Sie bleibt nachts hell. |
| `--auf-warnung` | #1c2a1e | #1c2a1e | #1c2a1e | Schrift auf Warnung heißt Beschriftung auf dem Bernstein der Warnfarbe. |
| `--btn-hover` | #3d4f2c | #3d4f2c | #3d4f2c | Tiefes Salbei heißt: der Zeiger liegt auf dem Hauptknopf. |
| `--link` | #4F6539 | #8eab77 | #4a5f3a | Linkfarbe heißt: das führt woanders hin. Immer unterstrichen, nie nur Farbe. |
| `--warning` | #c4a558 | #c4a558 | #c4a558 | Bernstein heißt Warnung, sonst nirgends: Rand und Zeichen einer Warnung, nie Schmuck und nie Marke. |
| `--error` | #a33a2a | #a33a2a | #a33a2a | Ziegelrot heißt Fehler: ein Feld, das so nicht geht, oder etwas, das fehlt. |
| `--success` | #4F6539 | #d4d7d1 | #4a5f3a | Erfolg trägt das Salbei der Aktion: gelungen sieht aus wie getan. |
| `--info` | #3d5878 | #3d5878 | #3d5878 | Schieferblau heißt Herkunft: importiert von einer Stelle, nicht selbst eingetragen. |

Über den Farben liegen die Rollen der zweiten Schicht. Eine Stelle der Oberfläche nennt eine Rolle, nicht eine Farbe; ein anderes
Erscheinungsbild ändert die Farbe hinter der Rolle, nie die Rolle selbst.

| Rolle | Verweist auf | Bedeutung |
|---|---|---|
| `--bedeutung-flaeche` | `--flaeche-neutral` | Die Fläche der Umgebung. |
| `--bedeutung-flaeche-karte` | `--white` | Die Fläche, auf der Inhalt steht. |
| `--bedeutung-text` | `--ink` | Der Text des Inhalts. |
| `--bedeutung-text-leise` | `--ink2` | Der Text, der begleitet. |
| `--bedeutung-linie` | `--line` | Die Grenze einer Fläche. |
| `--bedeutung-aktion` | `--salbei-dunkel` | Die eine Farbe für Handeln. |
| `--bedeutung-aktion-text` | `--auf-akzent` | Die Schrift auf dieser Farbe. |
| `--bedeutung-warnung` | `--warning` | Das Zeichen einer Warnung. |
| `--bedeutung-warnung-flaeche` | `--flaeche-warnung` | Die Fläche einer Warnung. |
| `--bedeutung-herkunft` | `--info` | Die Farbe der Herkunft von außen. |

Die Person in einem Sub-Depot zeigt sich in ihrem eigenen Ton aus acht benannten Tönen, aber nur im Depot-Wechsler, im 3 px
schmalen Streifen oben und in der Kontextzeile. Die Oberfläche bleibt Salbei, damit niemand meint, in einer anderen Anwendung zu
sein.

## 3. Schrift und Größenleiter

Die Schrift ist Inter, im Paket mitgeliefert und nicht aus dem Netz geladen; PDFs tragen eine eigene Teilmenge derselben Schrift.
Jede Schriftgröße der Anwendung zeigt auf eine Stufe der Größenleiter; freie Größen gibt es nicht. Am Handy (bis
767 px Breite) steigen Text, Beschriftung und Eingabe um eine Stufe, damit sie in der Hand lesbar
bleiben und iOS beim Tippen nicht heranzoomt.

| Stufe | Token | Rechner | Handy | Gewicht | Zweck |
|---|---|---|---|---|---|
| anzeige | `--fs-role-anzeige` | 22 px | 20 px | 650 | Der eine große Satz der Startseite. |
| titel | `--fs-role-titel` | 22 px | 20 px | 650 | Der Titel einer Seite, einmal je Seite. |
| abschnitt | `--fs-role-abschnitt` | 16 px | 17 px | 600 | Abschnitt einer Seite, auch die Frage eines Assistenten. |
| gruppe | `--fs-role-gruppe` | 15 px | 16 px | 600 | Titel einer Karte oder Feldgruppe; eine Stufe größer als die Beschriftung. |
| einleitung | `--fs-role-einleitung` | 14 px | 15 px | 400 | Der erste Satz unter einem Titel. |
| text | `--fs-role-text` | 14 px | 15 px | 400 | Fließtext. |
| wert | `--fs-role-wert` | 14 px | 16 px | 400 | Was die Person eingetragen hat, im Feld. |
| label | `--fs-role-label` | 14 px | 15 px | 500 | Die Beschriftung über einem Feld. |
| knopf | `--fs-role-knopf` | 14 px | 15 px | 550 | Knöpfe und Chips. |
| nav | `--fs-role-nav` | 14 px | 15 px | 400 | Seitenleiste und Reiter; die aktive Stelle halbfett. |
| hilfe | `--fs-role-hilfe` | 14 px | 14 px | 400 | Hinweis, Fehler, Stand und Kleingedrucktes; nie kleiner als 14 px. |

Gewichte: normal für Text, mittel für Knöpfe, halbfett für die aktive Stelle und Abschnittstitel, 650 für den Seitentitel. Die
Zeilenhöhe ist 1,45 für Text und 1,25 für Titel. Hinweise, Fehler und Kleingedrucktes werden nie kleiner als 14 px; was zu klein
ist, um gelesen zu werden, gehört nicht auf den Bildschirm.

## 4. Raster und Layout

Abstände kommen aus einer Reihe von sieben Stufen in Schritten von 4 und 8 px, mit Zwischenwerten für Stellen, die der Dummy so
zeigt. Sie stehen in rem, damit die Schriftgröße der Person die Abstände mitnimmt.

| Token | Wert |
|---|---|
| `--abstand-0-5` | 2 px |
| `--abstand-1` | 4 px |
| `--abstand-1-5` | 6 px |
| `--abstand-2` | 8 px |
| `--abstand-2-5` | 10 px |
| `--abstand-3` | 12 px |
| `--abstand-3-5` | 14 px |
| `--abstand-4` | 16 px |
| `--abstand-4-2` | 18 px |
| `--abstand-4-5` | 20 px |
| `--abstand-4-7` | 22 px |
| `--abstand-5` | 24 px |
| `--abstand-5-5` | 28 px |
| `--abstand-5-7` | 30 px |
| `--abstand-6` | 32 px |
| `--abstand-7` | 40 px |
| `--abstand-7-5` | 60 px |

Am Rechner steht links die Seitenleiste, rechts der Inhalt, ab 1100 px Breite daneben ein
Seitenkasten. Felder stehen in einem Raster aus 2 Spalten; jedes Feld ist halb oder ganz breit. Ab
768 px gilt die breite Ansicht; darunter wird das Raster einspaltig; auf Handybreite wird die Seitenleiste zum
Menü, und unten steht eine Leiste mit vier Zielen. Geprüft wird die schmale Ansicht bei 375 px Breite.

Die Trefferfläche ist am Handy und mit dem Finger mindestens 44px hoch und breit; am Rechner mit Maus misst ein
Knopf 34 px und eine Zeile der Seitenleiste 32 px, wie im Dummy. Die Schriftgröße lässt sich in zwei Schritten auf 112,5 % und 125 %
stellen; dazu kommt die Vergrößerung des Browsers. Weil Schriftgrößen und Abstände in rem stehen, bleibt die Seite bis 200 % Vergrößerung
benutzbar: Spalten brechen um, nichts muss seitwärts gerollt werden, kein Text wird abgeschnitten.

Benannte Maße des Aufbaus:

| Token | Wert |
|---|---|
| `--mass-kopfleiste` | 52px |
| `--mass-seitenleiste` | 248px |
| `--mass-textspalte` | 280px |
| `--mass-inhalt-max` | 1180px |
| `--mass-marke` | 224px |
| `--mass-listenspalte` | 300px |
| `--mass-seitenkasten` | 340px |
| `--mass-notfallkarte` | 360px |
| `--mass-direktfeld` | 420px |
| `--mass-suche` | 520px |
| `--mass-dialog` | 620px |
| `--mass-palette` | 640px |
| `--mass-dialog-rumpf` | 460px |
| `--mass-zeile-klein` | 36px |
| `--mass-zeile-schmal` | 48px |
| `--mass-listenknopf-schmal` | 56px |
| `--mass-tabs` | 60px |
| `--mass-meldungsplatz` | 88px |
| `--mass-kachel` | 96px |
| `--mass-fortschritt` | 4px |
| `--mass-symbol` | 16px |
| `--mass-logo` | 22px |
| `--mass-avatar` | 24px |
| `--mass-wortmarke-einzug` | 62px |
| `--mass-kachel-zeichen` | 66px |
| `--mass-kachel-pfeil` | 48px |
| `--mass-kachel-etikett` | 104px |
| `--mass-werkzeugleiste` | 196px |
| `--mass-schalter-breite` | 34px |
| `--mass-schalter-hoehe` | 20px |
| `--mass-datum-teil` | 56px |
| `--mass-datum-jahr` | 80px |

## 5. Tiefe, Formen und Radien

Vivodepot ist flach. Die Seite, die Seitenleiste und die Karten liegen auf einer Ebene und unterscheiden sich durch ihre Fläche.
Tiefe zeigt nur, was über der Seite liegt und wieder verschwindet: ein Menü und eine Vorschlagsliste mit leichtem Schatten, ein
Dialog und die Suchpalette mit tiefem Schatten und einem Schleier dahinter. Ein Band aus Farbe oben an einer Fläche zeigt, wo man
ist: Salbei für den aktiven Reiter, der Ton der Person im Sub-Depot.

| Token | Wert |
|---|---|
| `--schatten-ebene` | `0 1px 2px rgba(20,30,20,.06), 0 4px 16px rgba(20,30,20,.06)` |
| `--schatten-dialog` | `0 20px 60px rgba(0,0,0,.2)` |
| `--schatten-ring` | `0 0 0 1px var(--line)` |
| `--schatten-band` | `inset 0 3px 0 var(--person)` |
| `--schatten-band-aktiv` | `inset 0 3px 0 var(--salbei-dunkel)` |

Ecken sind weich, aber nicht rund: 6 px für Felder, 7 px für Knöpfe, 8 px für Karten und Meldungen, 10 px für Menüs, 12 px für
Dialoge. Rund sind nur Pillen (Marken, Depot-Wahl) und Kreise (Zeichen der Person). Je größer eine Fläche, desto größer der Radius.

| Token | Wert |
|---|---|
| `--radius-1` | 2px |
| `--radius-2` | 3px |
| `--radius-3` | 4px |
| `--radius-4` | 6px |
| `--radius-5` | 7px |
| `--radius-6` | 8px |
| `--radius-7` | 10px |
| `--radius-8` | 12px |
| `--radius-9` | 14px |
| `--radius-10` | 16px |
| `--radius-rund` | 999px |
| `--radius-kreis` | 50% |

## 6. Bausteine je Oberfläche

Jede Elementart hat genau eine Vorlage, wie eine Formatvorlage in einem Textdokument. Die Vorlagen stehen in der dritten Schicht
der Definition; daraus wird der Block VD-FORMATE gebacken, eine Regel je Art unter einer `.vd-`-Klasse. Eine Stelle bezieht ihre
Vorlage, statt eigene Werte zu tragen.

| Element | Klasse | Regeln |
|---|---|---|
| feld-eingabe | `.vd-feld` | border: var(--feld-rahmen); border-radius: var(--radius-feld); background-color: var(--feld-flaeche); color: var(--ink) |
| feld-mehrzeilig | `.vd-feld--mehrzeilig` | border: var(--feld-rahmen); border-radius: var(--radius-feld); background-color: var(--feld-flaeche); color: var(--ink) |
| feld-auswahl | `.vd-feld--auswahl` | border: var(--feld-rahmen); border-radius: var(--radius-feld); background-color: var(--feld-flaeche); color: var(--ink) |
| ueberschrift-1 | `.vd-h1` | font-family: var(--font-inter); font-weight: var(--fw-titel); line-height: var(--zh-titel); color: var(--ink); font-size: var(--fs-role-titel) |
| ueberschrift-2 | `.vd-h2` | font-size: var(--fs-role-abschnitt); font-weight: var(--fw-semibold); color: var(--ink) |
| ueberschrift-3 | `.vd-h3` | font-size: var(--fs-role-gruppe); font-weight: var(--fw-semibold); color: var(--ink) |
| seitenleiste-gruppe | `.vd-nav-gruppe` | font-size: var(--fs-role-abschnitt); font-weight: var(--fw-bold); color: var(--ink); text-transform: none |
| fliesstext | `.vd-text` | font-size: var(--fs-role-text); font-weight: var(--fw-regular); color: var(--ink); line-height: var(--zh-text) |
| hinweis | `.vd-hinweis` | color: var(--ink2); font-family: var(--font-inter); font-style: normal; font-size: var(--fs-role-hilfe) |
| fehlermeldung | `.vd-fehler` | color: var(--feld-fehler-schrift); font-size: var(--fs-role-hilfe); font-weight: var(--fw-semibold) |
| feldbeschriftung | `.vd-beschriftung` | color: var(--ink2); font-size: var(--fs-role-label) |
| knopf-haupt | `.vd-knopf--haupt` | background: var(--salbei-dunkel); color: var(--auf-akzent); border: 1px solid var(--salbei-dunkel); border-radius: var(--radius-5); padding: var(--abstand-1-5) var(--abstand-3); font-size: var(--fs-role-text); min-height: var(--treffer-knopf); font-weight: var(--fw-medium) |
| knopf-neben | `.vd-knopf--neben` | background: var(--white); color: var(--ink); border: 1px solid var(--line) |
| knopf-text | `.vd-knopf--text` | background: none; border: none; padding: 0; font: inherit; font-weight: var(--fw-medium); color: var(--salbei-dunkel); text-decoration: none; cursor: pointer |
| stand-marke | `.vd-stand` | font-size: var(--fs-role-hilfe); color: var(--ink3) |
| karte | `.vd-karte` | background: var(--white); border: var(--karte-rahmen); border-radius: var(--radius-6); box-shadow: none |
| menue | `.vd-menue` | background: var(--white); border: 1px solid var(--line); border-radius: var(--radius-7); box-shadow: var(--schatten-ebene) |
| dialog-rahmen | `.vd-dialog` | background: var(--white); border: none; border-radius: var(--radius-8); box-shadow: var(--schatten-dialog) |
| meldung | `.vd-meldung` | background: var(--ink); color: var(--white); padding: var(--abstand-2-5) var(--abstand-4); border-radius: var(--radius-6); box-shadow: none; font-size: var(--fs-role-text) |
| hinweisbox | `.vd-hinweisbox` | background: var(--flaeche-hinweis); border: 1px solid var(--salbei-rand); border-radius: var(--radius-6) |
| tab-leiste | `.vd-tab-leiste` | background: var(--white); border-top: 1px solid var(--line) |
| tab | `.vd-tab` | background: none; border: none; color: var(--ink3); font-size: var(--fs-role-hilfe) |
| tab-aktiv | `.vd-tab--aktiv` | color: var(--salbei-dunkel); font-weight: var(--fw-semibold); box-shadow: var(--schatten-band-aktiv) |
| kopfleiste | `.vd-kopfleiste` | background: var(--kopf-flaeche); color: var(--kopf-text); border-bottom: 1px solid var(--line); box-shadow: none |
| seitenleiste | `.vd-seitenleiste` | background: var(--flaeche-neutral); border-right: 1px solid var(--line) |
| seitenleisten-zeile-aktiv | `.vd-seitenleisten-zeile--aktiv` | background: var(--white); color: var(--ink); box-shadow: var(--schatten-ring); border-left-color: transparent; font-weight: var(--fw-semibold); border-radius: var(--radius-md) |
| segment | `.vd-segment` | border: 1px solid var(--line); border-radius: var(--radius-5); overflow: hidden |
| segment-knopf | `.vd-segment-knopf` | background: var(--white); color: var(--ink); border: none; border-right: 1px solid var(--line); padding: var(--abstand-1-5) var(--abstand-2-5); font-size: var(--fs-role-knopf) |
| segment-knopf-letzter | `.vd-segment-knopf:last-child` | border-right: none |
| segment-knopf-gewaehlt | `.vd-segment-knopf[aria-pressed="true"]` | background: var(--salbei-light); font-weight: var(--fw-semibold) |
| status-marke | `.vd-marke` | font-size: var(--fs-role-hilfe); border-radius: var(--radius-rund); padding: var(--abstand-0-5) var(--abstand-2); background: var(--flaeche-neutral); color: var(--ink3) |
| status-marke-ok | `.vd-marke--ok` | background: var(--salbei-light); color: var(--link) |
| status-marke-warten | `.vd-marke--warten` | background: var(--flaeche-warnung); color: var(--warten-text) |
| status-marke-fehlt | `.vd-marke--fehlt` | background: var(--fehler-flaeche); color: var(--error) |
| wahlkarte | `.vd-wahlkarte` | border: 1px solid var(--line); border-radius: var(--radius-6); padding: var(--abstand-2-5) var(--abstand-3); background: var(--white); cursor: pointer |
| wahlkarte-gewaehlt | `.vd-wahlkarte:has(:checked)` | border-color: var(--salbei-dunkel); background: var(--salbei-light) |
| link | `.vd-link` | color: var(--link); text-decoration: underline |
| kachel | `.vd-kachel` | background: var(--white); border: 1px solid var(--line); border-radius: var(--radius-6); padding: var(--abstand-3-5); min-height: var(--mass-kachel); cursor: pointer |
| kachel-darueber | `.vd-kachel:hover` | border-color: var(--salbei-rand); box-shadow: var(--schatten-ebene) |
| fortschritt | `.vd-fortschritt` | height: var(--mass-fortschritt); background: var(--flaeche-neutral); border-radius: var(--radius-1) |
| fortschritt-balken | `.vd-fortschritt-balken` | height: var(--mass-fortschritt); background: var(--salbei-dunkel); border-radius: var(--radius-1) |
| schleier | `.vd-schleier` | background: var(--schleier-modal) |
| ablage | `.vd-ablage` | border: 2px dashed var(--salbei-rand); border-radius: var(--radius-8); background: var(--white); padding: var(--abstand-5-5); color: var(--ink2) |
| tabelle-kopf | `.vd-tabelle-kopf` | font-size: var(--fs-role-hilfe); font-weight: var(--fw-semibold); color: var(--ink2); padding: var(--abstand-2-5) var(--abstand-4); border-bottom: 1px solid var(--line) |
| tabelle-zelle | `.vd-tabelle-zelle` | padding: var(--abstand-2-5) var(--abstand-4); border-bottom: 1px solid var(--line-feiner) |
| leerzustand | `.vd-leerzustand` | background: var(--white); border: 1px dashed var(--feld-kante); border-radius: var(--radius-6); padding: var(--abstand-5); color: var(--ink2) |
| symbolknopf | `.vd-symbolknopf` | min-width: var(--treffer); min-height: var(--treffer); border: 1px solid var(--feld-kante); border-radius: var(--radius-4); background: var(--white); color: var(--ink) |
| aufklapper | `.vd-aufklapper` | color: var(--link); font-size: var(--fs-role-knopf); min-height: var(--treffer); cursor: pointer |
| weg | `.vd-weg` | font-size: var(--fs-role-hilfe); color: var(--ink2) |
| blaettern | `.vd-blaettern` | background: none; border: none; color: var(--link); font-weight: var(--fw-semibold); padding: var(--abstand-1-5) 0 |
| ankreuz | `.vd-ankreuz` | accent-color: var(--salbei-dunkel); width: var(--mass-symbol); height: var(--mass-symbol); cursor: pointer |
| schalter | `.vd-schalter` | width: var(--mass-schalter-breite); height: var(--mass-schalter-hoehe); border-radius: var(--radius-rund); background: var(--feld-kante); cursor: pointer |
| schalter-an | `.vd-schalter[aria-checked="true"]` | background: var(--salbei-dunkel) |
| eintrag | `.vd-eintrag` | background: var(--white); border: 1px solid var(--line); border-radius: var(--radius-4); padding: var(--abstand-3) |
| hinzufuegen | `.vd-plus` | min-height: var(--mass-zeile-klein); border: 1px solid var(--feld-kante); border-radius: var(--radius-4); color: var(--salbei-dunkel); font-weight: var(--fw-semibold); font-size: var(--fs-role-label); background: var(--white) |
| abschnitt-zeile | `.vd-abschnitt-zeile` | min-height: var(--mass-zeile-klein); font-size: var(--fs-role-label); color: var(--ink) |
| abschnitt-zeile-aktiv | `.vd-abschnitt-zeile[aria-current="true"]` | background: var(--white); color: var(--ink); box-shadow: var(--schatten-ring); font-weight: var(--fw-semibold) |
| handy-liste-zeile | `.vd-bliste-zeile` | min-height: var(--mass-zeile-schmal); border-bottom: 1px solid var(--line); padding: 0 var(--abstand-4) |
| suchfeld | `.vd-suche` | min-height: var(--feld-hoehe); border: 1px solid var(--feld-kante); border-radius: var(--radius-4); background: var(--white); font-size: var(--fs-role-wert) |
| vorschlagsliste | `.vd-vorschlaege` | background: var(--white); border-radius: var(--radius-4); box-shadow: var(--schatten-ebene) |
| depot-pille | `.vd-depot-pille` | min-height: var(--feld-hoehe); border: 1px solid var(--line); border-radius: var(--radius-rund); padding: 0 var(--abstand-3); background: var(--white) |
| suchpalette | `.vd-palette` | width: var(--mass-palette); background: var(--white); border-radius: var(--radius-8); box-shadow: var(--schatten-dialog) |
| raster | `.vd-felder` | display: grid; grid-template-columns: var(--raster-spalten); gap: var(--abstand-4) |
| raster-voll | `.vd-ganze-zeile` | grid-column: var(--raster-voll) |
| wiederholgruppe | `.vd-liste` | display: grid; gap: var(--abstand-2) |
| datum-teil | `.vd-datum-teil` | width: var(--mass-datum-teil); min-width: var(--mass-datum-teil) |
| datum-jahr | `.vd-datum-jahr` | width: var(--mass-datum-jahr); min-width: var(--mass-datum-jahr) |

- **Kern (die Anwendung).** Seitenleiste auf neutraler Fläche, Kopfleiste weiß mit Haarlinie, Inhalt auf Papier, Felder im Raster.
  Der Kern trägt sein Erscheinungsbild über das Erscheinungsbild-Modul des Hauses.
- **Studio.** Dieselben Vorlagen, gebacken in das Studio; eine Arbeitsfläche mit Seitenleiste, Fläche und Seitenkasten,
  dreispaltig ab 1100 px.
- **Lese-App.** Bezieht den Block VD-FORMATE und kennt eigene Nachtwerte. Sie zeigt nur und ändert nichts, darum
  hat sie keine Felder, aber dieselben Titel, Karten, Marken und Meldungen.
- **Website.** Für die Website gelten dieselbe Schrift, dieselben Farben und dieselbe Größenleiter. Die Website erklärt; die
  Anwendung handelt. Abweichungen der Website: Aufeinanderfolgende Abschnitte wechseln zwischen Weiß (--white) und neutraler Fläche (--flaeche-neutral), ohne Linien und ohne Verlauf; dunkle Bänder bleiben, die Fußzeile bleibt grün. Schaubilder und Tabellen dürfen die Bereiche in ihren Farben zeigen (--s-gesundheit bis --s-vorsorge), Schrift darauf in Tinte mit mindestens 4,5:1. Ab 768 px Breite gelten größere Stufen: Seitentitel 28 px, Abschnitt 20 px, Gruppe 17 px, Fließtext 16 px mit Zeilenhöhe 1,55, Hauptknopf 44 px hoch; Zeichnungen behalten die Stufen der Anwendung. Nichts steht mittig; ab 1280 px beginnt der Inhalt 90 px vom Rand, darunter 24 px.
- **Ausgaben als PDF.** Text in fast Schwarz, Inter als eingebettete Schrift, der Wortzug der geltenden Marke oben nur, wenn er auf
  Weiß lesbar ist; sonst dunkel. Jede Ausgabe trägt den Satz „Erstellt mit Vivodepot“. Die Notfallkarte ist genau eine Karte im
  Format A6, kein Blatt.
- **Ausgaben als QR.** Schwarz auf Weiß mit breitem Rand, Fehlerkorrektur M, als Bild mit einer Beschreibung für Bildschirmleser.
  Passt der Inhalt nicht in einen Code, teilt Vivodepot ihn in nummerierte Teile.

## 7. Modi

Vivodepot kennt drei Modi der Anwendung und eine Sicht für Angehörige. Jeder Modus hat eine Farbe, die nur das Haus setzt; keine
Marke darf sie ändern.

- **Anker (eigenes Depot).** Der Grundzustand. Salbei, keine Markierung.
- **Vollmacht (für eine andere Person).** Wer im Depot einer anderen Person arbeitet, soll es jederzeit sehen, ohne dass die
  Oberfläche fremd wird. Darum bleibt die Fläche Salbei; die Person zeigt sich in ihrem Ton im Streifen oben, im Kreis des
  Depot-Wechslers und in der Kontextzeile unter der Kopfleiste.
- **Angehörige.** Die planbare Sicht für Vertraute: wenige Blätter mit dem, was im Fall der Fälle gebraucht wird. Ihre Farbe ist
  ein gedämpftes Bernstein.
- **Notfall.** Rot und nur zum Lesen: Nichts lässt sich bearbeiten, nichts lenkt ab. Eine rote Marke „Notfall“, ein rotes Band an
  der Notfallkarte, Hinweise auf neue Fassungen verschwinden. Die Notfallfläche und ihre Schrift haben eigene Werte für hell und
  Nacht.

## 8. Niedrigschwelligkeit

Vivodepot soll ohne Fachwissen und ohne Anleitung gehen. Die Hilfen dafür stehen nicht in einem Menü versteckt, sondern im ersten,
immer offenen Abschnitt der Einstellungen und als Knöpfe in der Kopfleiste. Beide zeigen denselben Zustand.

- **Lupe heißt Schrift größer.** Eine eigene Lupe gibt es nicht mehr; die Schriftgröße ist die einzige Vergrößerung, in drei
  Stufen, und alles wächst mit, auch Abstände und Felder. Die Lupe in der Kopfleiste ist die Suche.
- **Kontrast.** Ein Schalter für hohen Kontrast: schwarze Tinte und Linie, weiße Fläche, vertieftes Salbei, Rahmen an jedem Feld.
- **Nacht.** Dunkle Flächen, helle Tinte, dieselben Bedeutungen. Ohne eigene Wahl folgt Vivodepot dem Gerät, für Nacht und für
  Kontrast; wer selbst schaltet, behält seine Wahl für diese Sitzung.
- **Pausen.** Niemand muss etwas in einem Zug erledigen. Vivodepot speichert selbst und sagt, dass Aufhören jederzeit geht;
  Bewegung bleibt klein und kurz.

## 9. Sprache in der Oberfläche

Die Oberfläche spricht erwachsen und sachlich. Schritte, Überschriften und Knöpfe heißen nach der Sache, nicht nach einer Frage an
die Person und nicht als Mitmach-Satz: „Testament“, nicht „Haben Sie ein Testament?“; „Sichern“, nicht „Jetzt sichern!“.

Wo ein Satz erklären müsste, steht lieber ein Muster: ein Pfeil, der zeigt, wohin es geht; ein Aufklapper statt eines Absatzes;
eine Marke statt eines Hinweises; ein richtig getipptes Wort wird in Salbei unterstrichen, statt dass ein Satz es bestätigt. Was
offensichtlich ist, wird nicht angesagt: kein „Klicken Sie hier“, kein „Tippen Sie auf den Knopf, um fortzufahren“. Wird ein Knopf
im Text genannt, steht dort seine echte Beschriftung, aus derselben Quelle wie der Knopf.

Eigenes und Eingelesenes werden gleich ernst genommen. Was die Person selbst einträgt, trägt kein Zeichen und keinen Zusatz.
Eingelesenes trägt ein kleines Zeichen und dahinter die Stelle, von der es kommt; Dokument und Datum stehen beim Antippen.

## 10. Barrierefreiheit

Maßstab ist WCAG 2.2 in der Stufe AA.

- **Kontrast.** In hell und hohem Kontrast Text mindestens 4,5:1 auf seiner Fläche, große Schrift und Zeichen 3:1; die Kante eines
  Felds 3:1 gegen jede Fläche, auf der es steht, auch nachts.
- **Fokus.** Jede bedienbare Stelle zeigt einen sichtbaren Fokus aus Tinte, 2 px breit und mit Abstand; Felder zeigen ihn als
  kräftigere Kante. Der erste Tab führt zu „Zum Inhalt springen“.
- **Ansagen.** Meldungen und das Speichern werden für Bildschirmleser angesagt, ohne den Fokus zu stehlen.
- **Trefferfläche.** Am Handy und mit dem Finger mindestens 44px; geschützte Stellen nie unter 24 × 24 px.
- **Vergrößerung.** Bis 200 % ohne Verlust von Inhalt oder Bedienung; bei 375 px Breite kein seitliches Rollen.
- **Bedeutung nie nur über Farbe.** Links sind unterstrichen, Stände tragen ein Wort, Fehler stehen als Satz am Feld.
- **Bewegung.** Kurze Übergänge (.1s bis .18s). Wer im Gerät weniger Bewegung
  wünscht, sieht Speichern, Hervorhebung, Warten und Vorlesen ohne Animation.

## 11. Regeln für fremde Marken

Vivodepot ist Infrastruktur: Eine Einrichtung kann ihr eigenes Erscheinungsbild mitbringen, als Modul, ohne den Kern zu ändern.
Ein Erscheinungsbild tauscht Werte, keine Regeln. Es darf die Farben der Marke setzen (Akzent, Flächen, Linien, Tinte), aber nur
den Farbton; die Helligkeit regelt Vivodepot, damit jede Marke lesbar bleibt. Trägt keine Fassung einer Markenfarbe die
Lesbarkeit, wird die Farbe abgewiesen, nicht abgedunkelt. Eine Einrichtung darf ihr Logo statt des Vivodepot-Logos zeigen; die
Anwendung zeigt „Bereitgestellt mit Vivodepot“, außer ein signiertes Modul schaltet den Hinweis ab; auf allem, was die Anwendung
verlässt, steht immer „Erstellt mit Vivodepot“.

Nicht ändern darf eine Marke, was Bedeutung trägt: Warnung, Fehler, Herkunft, Notfall, die Farben der Modi und der Ampel. Ein
Modul, das einen dieser Namen setzt, wird als Ganzes abgewiesen: Bedeutung ist keine Marke. Ebenso bleiben dem Haus die Mindestgröße der
Schrift, die Einstellung „Schrift größer“, der Fokus, die Anzeige der Sicherung und alles, was Prüfungen und Signaturen zeigt. Diese
Stellen stehen in einem Schutzblatt, das als letztes gilt. Verdrängt ein Erscheinungsbild eine geschützte Anzeige, fällt es weg, und
die Anwendung zeigt sich in ihrer Grundform. Ein Erscheinungsbild wird nur vor dem Öffnen eines Depots angewandt und nur aus einem
signierten Modul; eine Depot-Datei färbt die Anwendung nie um.

## 12. Do's and Don'ts

**Do**

- Eine Rolle oder einen Token der Definition nennen, nie eine Zahl oder einen Farbwert in die Regel schreiben.
- Eine neue Elementart als Vorlage in die Definition aufnehmen und backen; dann bezieht jede Oberfläche sie.
- Mit Fläche trennen, Linien nur an Grenzen ziehen, eine kräftige Kante nur um Felder.
- Den Titel nach der Sache benennen; eine Seite, ein Titel.
- Zuerst die Entscheidung zeigen, Einzelheiten aufklappbar.
- In hell, Nacht und hohem Kontrast prüfen, am Rechner und bei 375 px Breite.

**Don't**

- Keine zweite Akzentfarbe, kein Gold in der Oberfläche, kein Bernstein außer für Warnung.
- Keinen Schatten auf Karten; keine Rahmen um Abschnitte.
- Keine Schrift unter 14 px, keine Größe außerhalb der Leiter.
- Keine erklärenden Sätze, wo ein Muster reicht, und keine Anleitung zu offensichtlichen Knöpfen.
- Keine Zeichen oder Zusätze an selbst Eingetragenem.
- Kein Modul, das Warnung, Notfall, Herkunft oder Modusfarben anfasst.
- Keine Werte von Hand in dieses Dokument schreiben; es wird erzeugt.
