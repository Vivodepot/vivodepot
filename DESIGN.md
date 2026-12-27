---
name: "Vivodepot"
language: "en"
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

<!-- Generated by tools/design-md-erzeugen.js from tools/erscheinung/definition.json, tools/groessenleiter.json and the house style. Do not edit by hand: change the definition or the text in tools/erscheinung/design-md/, then run the generator with --schreiben. -->

# Vivodepot — Design

## What Vivodepot stands for

**Your life. Your data. Your decision.**

Vivodepot is a personal depot that brings everything important in a life together in one place – family, finances, home, work,
health – encrypted and kept by people themselves. The documents are stored encrypted with the person themselves, and they decide
what goes where.

What applies:

- The app sends no data from your depot to any server.
- Free · one encrypted file · open core.
- We do not sell data.
- No tracking cookies, no analytics tools and no advertising technologies.
- Vivodepot is a tool. We broker no insurance, no financial products and no advice.

This document describes how Vivodepot looks and why. The values in the header and in the tables are generated from the design
definition (`tools/erscheinung/definition.json`), the type scale (`tools/groessenleiter.json`) and the baked VD-FORMATE block
(`tools/erscheinung/vd-formate.css`). The same values are available in machine-readable form, in the format of the W3C Design Tokens
Community Group, in `docs/design-tokens.tokens.json`. To change a value, change the definition, not this document. A German version
is in `docs/DESIGN_de.md`.

## 1. Overview

Vivodepot is a personal depot for everything important in life, and it should feel like a well-kept folder on a quiet desk: warm
paper, a single accent colour, clear lines, nothing that begs for attention. The decision comes first, the details on request.
Whoever opens the depot sees where they are and what comes next; everything else unfolds when it is needed.

The hallmarks:

- **One accent colour.** Sage, derived from the green in the shield of the logo, means action and place. No second brand colour in the
  interface; the gold stays in the logo.
- **Surface, not line.** Areas are set apart by surfaces in two or three warm tones. Lines are hairlines at edges; cards carry a
  hairline, fields a stronger edge, so you can see where to write.
- **Flat.** Cards have no shadow. Only things that float above the page have one: menu, suggestion list, dialog.
- **Calm type.** Inter in a few steps; the title of a page is the only large line.
- **Light, night and high contrast with the same meaning.** A colour means the same in every mode; only its value changes.
- **The reference is the approved mock-up of 13 November 2026**, desktop and mobile; its deviations were decided on 25 November
  2026. Each value the mock-up uses has one name in the definition (U2-ADR-525).

## 2. Colours

Every colour has exactly one meaning. A colour that means warning appears nowhere else; a colour that means action is never
decoration. That is why the table gives every colour its sentence. Light is the default. Night darkens the surfaces and lightens
the ink; the accent surfaces stay, and the text on them stays light. High contrast sets ink and lines to black, the page to white
and deepens the sage to 7:1 against white.

| Name | Light | Night | High contrast | Meaning |
|---|---|---|---|---|
| `--ink` | #1d211e | #f0f3ee | #000000 | Ink means content: text, values and titles. Calm anthracite rather than black. |
| `--ink2` | #4a524b | #b9c3b9 | #161616 | Quiet ink means secondary text: labels, hints at a field, table headers. |
| `--ink3` | #626a63 | #98a498 | #262626 | Quietest ink means state and rest: status labels, inactive tabs, minor details. |
| `--line` | #e3e1d9 | #3a3d41 | #000000 | Line means the edge of a surface: top bar, sidebar, card, table. A hairline, never decoration. |
| `--line-feiner` | #ecebe5 | #2f3236 | #ecebe5 | Fine line means a division inside one group, such as between table rows. |
| `--cream` | #f7f6f2 | #151719 | #ffffff | Plaster means page: the warm, almost white ground beneath everything. |
| `--white` | #ffffff | #1e2023 | #ffffff | White means card and paper: the place for what you read and edit. At night it turns dark. |
| `--papier-bereich` | #f7f6f2 | #151719 | #ffffff | Paper means editing: the ground of the input view of a section. |
| `--salbei-dunkel` | #4F6539 | #4F6539 | #4a5f3a | Sage means action and place: primary button, current location, link. The one accent colour, taken from the green of the logo. |
| `--salbei-mid` | #7B9A6A | #7B9A6A | #576d4a | Mid sage means edges and large marks; it is too light for text. |
| `--salbei-light` | #eaefe3 | #26292c | #e9f0e3 | Light sage means selected: the chosen segment button, the chosen option card, the “present” label. |
| `--salbei-rand` | #cfdbc2 | #3c4a35 | #576d4a | Sage edge means hint and drop zone: the border of hint boxes and of the file drop area. |
| `--logo-gold-1` | #AE9363 | #AE9363 | #AE9363 | Logo gold means the brand and nothing else: only in the logo gradient, never in the interface. |
| `--logo-gold-2` | #F7E3A3 | #F7E3A3 | #F7E3A3 | Light logo gold, the highlight in the logo gradient; nowhere else. |
| `--logo-gold-3` | #9A7B46 | #9A7B46 | #9A7B46 | Deep logo gold, the shadow edge of the logo gradient; nowhere else. |
| `--logo-gruen-1` | #696E4A | #696E4A | #696E4A | Olive of the logo shield, only in the logo. |
| `--logo-gruen-2` | #45593F | #45593F | #45593F | Middle green of the logo shield, only in the logo. |
| `--logo-gruen-3` | #234731 | #234731 | #234731 | Deep green of the logo shield, only in the logo. |
| `--flaeche-neutral` | #f0efe9 | #151719 | #ffffff | Neutral surface means surroundings: sidebar, progress track, grey label. |
| `--flaeche-warnung` | #fbf1e2 | #2a2418 | #f3ead4 | Amber surface means waiting or attention: unsaved, announced, about to expire. Nowhere else. |
| `--warten-text` | #8a5216 | #e0b878 | #5a3a00 | Amber text means the same waiting, as text on the amber surface. |
| `--flaeche-hinweis` | #eaefe3 | #26292c | #e9f0e3 | Hint surface means: something to know here, nothing to fear. |
| `--feld-kante` | #73856a | #7f8c78 | #000000 | Field edge means you can write here: the border around every field, at least 3:1 against every surface. |
| `--auf-akzent` | #ffffff | #e9ede7 | #ffffff | Text on accent means lettering on sage: on the primary button and on a branded top bar. It stays light at night. |
| `--auf-warnung` | #1c2a1e | #1c2a1e | #1c2a1e | Text on warning means lettering on the amber warning colour. |
| `--btn-hover` | #3d4f2c | #3d4f2c | #3d4f2c | Deep sage means the pointer rests on the primary button. |
| `--link` | #4F6539 | #8eab77 | #4a5f3a | Link colour means this leads elsewhere. Always underlined, never colour alone. |
| `--warning` | #c4a558 | #c4a558 | #c4a558 | Amber means warning and nothing else: the edge and icon of a warning, never decoration and never brand. |
| `--error` | #a33a2a | #a33a2a | #a33a2a | Brick red means error: a field that does not work this way, or something that is missing. |
| `--success` | #4F6539 | #d4d7d1 | #4a5f3a | Success wears the sage of action: done looks like done. |
| `--info` | #3d5878 | #3d5878 | #3d5878 | Slate blue means origin: read in from an institution, not entered by yourself. |

On top of the colours sit the roles of the second layer. A place in the interface names a role, not a colour; another appearance
changes the colour behind the role, never the role itself.

| Role | Uses | Meaning |
|---|---|---|
| `--bedeutung-flaeche` | `--flaeche-neutral` | The surface of the surroundings. |
| `--bedeutung-flaeche-karte` | `--white` | The surface that carries content. |
| `--bedeutung-text` | `--ink` | The text of the content. |
| `--bedeutung-text-leise` | `--ink2` | The text that accompanies. |
| `--bedeutung-linie` | `--line` | The edge of a surface. |
| `--bedeutung-aktion` | `--salbei-dunkel` | The one colour for action. |
| `--bedeutung-aktion-text` | `--auf-akzent` | The text on that colour. |
| `--bedeutung-warnung` | `--warning` | The mark of a warning. |
| `--bedeutung-warnung-flaeche` | `--flaeche-warnung` | The surface of a warning. |
| `--bedeutung-herkunft` | `--info` | The colour of origin from outside. |

The person in a sub-depot shows in their own tone, one of eight named tones, but only in the depot switcher, in the 3 px strip at
the top and in the context line. The interface stays sage, so nobody thinks they are in a different application.

## 3. Typography

The typeface is Inter, shipped with the package and never loaded from the network; PDFs carry their own subset of the same face.
Every font size in the application points to a step of the type scale; there are no free sizes. On a phone (up to
767 px wide) body text, labels and input rise by one step, so they stay readable in the hand and iOS
does not zoom in while typing.

| Step | Token | Desktop | Mobile | Weight | Purpose |
|---|---|---|---|---|---|
| anzeige | `--fs-role-anzeige` | 22 px | 20 px | 650 | The one large line of the start page. |
| titel | `--fs-role-titel` | 22 px | 20 px | 650 | The title of a page, once per page. |
| abschnitt | `--fs-role-abschnitt` | 16 px | 17 px | 600 | A section of a page, also the question of a guided step. |
| gruppe | `--fs-role-gruppe` | 15 px | 16 px | 600 | Title of a card or field group; one step larger than a label. |
| einleitung | `--fs-role-einleitung` | 14 px | 15 px | 400 | The first sentence below a title. |
| text | `--fs-role-text` | 14 px | 15 px | 400 | Body text. |
| wert | `--fs-role-wert` | 14 px | 16 px | 400 | What the person entered, inside the field. |
| label | `--fs-role-label` | 14 px | 15 px | 500 | The label above a field. |
| knopf | `--fs-role-knopf` | 14 px | 15 px | 550 | Buttons and chips. |
| nav | `--fs-role-nav` | 14 px | 15 px | 400 | Sidebar and tabs; the current place in semibold. |
| hilfe | `--fs-role-hilfe` | 14 px | 14 px | 400 | Hint, error, status and small print; never smaller than 14 px. |

Weights: regular for text, medium for buttons, semibold for the current place and section titles, 650 for the page title. Line
height is 1.45 for text and 1.25 for titles. Hints, errors and small print are never smaller than 14 px; what is too small to read
does not belong on the screen.

## 4. Layout and grid

Spacing comes from a series of seven steps in increments of 4 and 8 px, with in-between values where the mock-up shows them. They
are set in rem, so the person's font size setting scales the spacing too.

| Token | Value |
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

On a computer the sidebar is on the left and the content on the right; from 1100 px wide a side
panel sits next to it. Fields sit in a grid of 2 columns; each field is half or full width. The wide view applies
from 768 px; below that the grid has one column; on a phone-sized screen the sidebar becomes a menu
and a bar with four destinations appears at the bottom. The narrow view is tested at 375 px.

On a phone and with a finger, targets are at least 44px high and wide; with a mouse a button measures 34 px and a
sidebar row 32 px, as in the mock-up. The font size can be raised in two steps to 112.5 % and 125 %, on top of browser zoom. Because
font sizes and spacing are in rem, the page stays usable up to 200 % zoom: columns reflow, nothing needs sideways scrolling, no text is cut off.

Named layout sizes:

| Token | Value |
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

## 5. Depth, shape and radius

Vivodepot is flat. The page, the sidebar and the cards lie on one level and differ by their surface. Depth is shown only by what
lies above the page and goes away again: a menu and a suggestion list with a light shadow, a dialog and the search palette with a
deep shadow and a scrim behind. A band of colour at the top of a surface shows where you are: sage for the active tab, the person's
tone in a sub-depot.

| Token | Value |
|---|---|
| `--schatten-ebene` | `0 1px 2px rgba(20,30,20,.06), 0 4px 16px rgba(20,30,20,.06)` |
| `--schatten-dialog` | `0 20px 60px rgba(0,0,0,.2)` |
| `--schatten-ring` | `0 0 0 1px var(--line)` |
| `--schatten-band` | `inset 0 3px 0 var(--person)` |
| `--schatten-band-aktiv` | `inset 0 3px 0 var(--salbei-dunkel)` |

Corners are soft but not round: 6 px for fields, 7 px for buttons, 8 px for cards and messages, 10 px for menus, 12 px for dialogs.
Only pills (labels, depot choice) and circles (the person's mark) are round. The larger a surface, the larger its radius.

| Token | Value |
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

## 6. Building blocks by surface

Every element type has exactly one template, like a paragraph style in a word processor. The templates are the third layer of the
definition; from them the VD-FORMATE block is baked, one rule per type under a `.vd-` class. A place uses its template instead of
carrying values of its own.

| Element | Class | Rules |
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

- **Core (the application).** Sidebar on a neutral surface, white top bar with a hairline, content on paper, fields in the grid. The
  core carries its appearance through the house appearance module.
- **Studio.** The same templates, baked into the studio; a workspace with sidebar, canvas and side panel, three columns from
  1100 px.
- **Reader app.** Uses the VD-FORMATE block and has its own night values. It only shows and never changes, so it has no fields, but
  the same titles, cards, labels and messages.
- **Website.** The website uses the same typeface, the same colours and the same type scale. The website explains; the application
  acts. Where the website differs: consecutive sections alternate between white (--white) and the neutral surface (--flaeche-neutral), without lines or gradients; dark bands stay and the footer stays green. Diagrams and tables may show the areas in their colours (--s-gesundheit to --s-vorsorge), with ink text on them at 4.5:1 or more. From 768 px width larger steps apply: page title 28 px, section 20 px, group 17 px, body text 16 px with line height 1.55, main button 44 px high; drawings keep the application steps. Nothing is centred; from 1280 px the content starts 90 px from the edge, below that 24 px.
- **Output as PDF.** Text in near black, Inter as an embedded font, the wordmark of the brand in force at the top only if it is
  readable on white, otherwise dark. Every output carries the line “Created with Vivodepot”. The emergency card is exactly one card
  in A6, not a sheet.
- **Output as QR.** Black on white with a wide quiet zone, error correction M, as an image with a description for screen readers. If
  the content does not fit in one code, Vivodepot splits it into numbered parts.

## 7. Modes

Vivodepot has three application modes and a view for relatives. Each mode has a colour that only the house sets; no brand may change
it.

- **Anchor (your own depot).** The default. Sage, no marking.
- **Power of attorney (for another person).** Whoever works in another person's depot should see it at all times without the
  interface turning foreign. So the surface stays sage; the person shows in their tone in the strip at the top, in the circle of the
  depot switcher and in the context line below the top bar.
- **Relatives.** The planned view for trusted people: a few sheets with what is needed if the worst happens. Its colour is a muted
  amber.
- **Emergency.** Red and read-only: nothing can be edited, nothing distracts. A red “Emergency” label, a red band on the emergency
  card, notices about new versions disappear. The emergency surface and its text have their own values for light and night.

## 8. Low threshold

Vivodepot should work without expert knowledge and without a manual. The aids for this are not hidden in a menu; they are the first,
always open section of the settings and buttons in the top bar. Both show the same state.

- **Magnifier means larger text.** There is no separate magnifier any more; font size is the only enlargement, in three steps, and
  everything grows with it, including spacing and fields. The magnifier icon in the top bar is search.
- **Contrast.** A switch for high contrast: black ink and lines, white surface, deeper sage, a border on every field.
- **Night.** Dark surfaces, light ink, the same meanings. Without a choice of its own Vivodepot follows the device, for night and for
  contrast; whoever switches keeps their choice for the session.
- **Pauses.** Nobody has to finish anything in one go. Vivodepot saves by itself and says that stopping is fine at any time. Motion
  stays small and short.

## 9. Language in the interface

The interface speaks in an adult, matter-of-fact way. Steps, headings and buttons are named after the thing, not as a question to
the person and not as a let's-do-it sentence: “Will”, not “Do you have a will?”; “Save”, not “Save now!”.

Where a sentence would have to explain, a pattern does it better: an arrow that shows where it goes; a disclosure instead of a
paragraph; a label instead of a notice; a correctly typed word is underlined in sage instead of a sentence confirming it. What is
obvious is not announced: no “Click here”, no “Tap the button to continue”. When a button is named in text, its real label appears
there, from the same source as the button.

What you enter yourself and what is read in are taken equally seriously. What the person enters carries no mark and no addition.
What is read in carries a small mark followed by the institution it comes from; document and date appear on tap.

## 10. Accessibility

The standard is WCAG 2.2 at level AA.

- **Contrast.** In light and high contrast, text at least 4.5:1 on its surface, large text and marks 3:1; the edge of a field 3:1
  against every surface it sits on, also at night.
- **Focus.** Every operable element shows a visible focus in ink, 2 px wide and offset; fields show it as a heavier edge. The first
  tab stop is “Skip to content”.
- **Announcements.** Messages and saving are announced to screen readers without stealing focus.
- **Target size.** At least 44px on a phone and with a finger; protected elements never below 24 × 24 px.
- **Zoom.** Up to 200 % without loss of content or function; no sideways scrolling at 375 px.
- **Never meaning by colour alone.** Links are underlined, states carry a word, errors appear as a sentence at the field.
- **Motion.** Short transitions (.1s to .18s). Whoever asks the device for less motion
  sees saving, highlighting, waiting and read-aloud without animation.

## 11. Other brands

Vivodepot is infrastructure: an institution can bring its own appearance as a module, without changing the core. An appearance
swaps values, not rules. It may set the colours of the brand (accent, surfaces, lines, ink), but only the hue; Vivodepot controls
the lightness so every brand stays readable. If no version of a brand colour can carry readability, the colour is rejected, not
darkened. An institution may show its logo instead of the Vivodepot logo; the application shows “Powered by Vivodepot”
unless a signed module switches the notice off; everything that leaves the application always says “Created with Vivodepot”.

A brand may not change what carries meaning: warning, error, origin, emergency, the colours of the modes and of the traffic light. A
module that sets any of these names is rejected as a whole: meaning is not branding. The house also keeps the minimum font size, the
“larger text” setting, focus, the backup indicator and everything that shows checks and signatures. These places sit in a
protective style sheet that is applied last. If an appearance pushes a protected element out of sight, it is dropped and the
application shows its basic form. An appearance is applied only before a depot is opened and only from a signed module; a depot
file never recolours the application.

## 12. Do's and don'ts

**Do**

- Name a role or a token of the definition; never write a number or a colour value into a rule.
- Add a new element type as a template to the definition and bake it; then every surface uses it.
- Separate with surfaces, draw lines only at edges, a stronger edge only around fields.
- Name the title after the thing; one page, one title.
- Show the decision first, details on demand.
- Check in light, night and high contrast, on a computer and at 375 px.

**Don't**

- No second accent colour, no gold in the interface, no amber except for warnings.
- No shadow on cards; no borders around sections.
- No text below 14 px, no size outside the scale.
- No explanatory sentences where a pattern will do, and no instructions for obvious buttons.
- No marks or additions on what the person entered themselves.
- No module that touches warning, emergency, origin or mode colours.
- Never write values into this document by hand; it is generated.
