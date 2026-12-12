---
name: "Fixture"
language: "de"
generated_by: "tools/design-md-erzeugen.js"
sources: ["tools/erscheinung/definition.json", "tools/groessenleiter.json", "tools/erscheinung/vd-formate.css"]
tokens: "docs/design-tokens.tokens.json"
colors:
  ink: { light: "#1d211e", dark: "#f0f3ee", contrast: "#000000" }
  warning: { light: "#c4a558", dark: "#c4a558", contrast: "#c4a558" }
roles:
  text: "var(--ink)"
typography:
  family: "\"Inter\", sans-serif"
  weights: { regular: 400 }
  line_heights: { text: 1.45 }
  scale:
    text: { token: "--fs-role-text", desktop: "15px", mobile: "16px", weight: 400 }
rounded: { 1: "2px", rund: "999px" }
spacing: { 1: "4px", 2: "8px" }
sizes:
  target: "44px"
  treffer-knopf: "34px"
  kopfleiste: "52px"
  breakpoints: { narrow_max: "767px", wide_min: "768px", three_columns_min: "1100px" }
  grid_columns: { wide: 2, narrow: 1 }
elevation: { ebene: "0 1px 2px rgba(20,30,20,.06)", band: "inset 0 3px 0 var(--ink)" }
motion: { kurz: ".1s" }
components:
  feld-eingabe:
    class: ".vd-feld"
    color: "var(--ink)"
  text:
    class: ".vd-text"
    color: "var(--ink)"
---

<!-- Erzeugt; nicht von Hand ändern. -->

# Fixture

## 1. Farben

Dieser Abschnitt der Fixture trägt genug eigenen Text, damit die Prüfung ihn als geschriebenen Abschnitt zählt und nicht als bloßen Verweis auf ein anderes Dokument. Er nennt keine Werte von Hand; die Werte setzt der Erzeuger aus der Definition ein.

| Name | Hell | Nacht | Kontrast | Bedeutung |
|---|---|---|---|---|
| `--ink` | #1d211e | #f0f3ee | #000000 | Tinte heißt Inhalt. |
| `--warning` | #c4a558 | #c4a558 | #c4a558 | Bernstein heißt Warnung, sonst nirgends. |

| Rolle | Verweis | Bedeutung |
|---|---|---|
| `--bedeutung-text` | `--ink` | Der Text des Inhalts. |

## 2. Raster

Dieser Abschnitt der Fixture trägt genug eigenen Text, damit die Prüfung ihn als geschriebenen Abschnitt zählt und nicht als bloßen Verweis auf ein anderes Dokument. Er nennt keine Werte von Hand; die Werte setzt der Erzeuger aus der Definition ein. Umbruch bei 767 px.

| Stufe | Token | Rechner | Handy | Gewicht | Zweck |
|---|---|---|---|---|---|
| text | `--fs-role-text` | 15 px | 16 px | 400 | Fließtext. |
