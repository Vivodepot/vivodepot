<p align="center">
  <img src="logo.png" alt="Vivodepot-Logo" width="96">
</p>

<h1 align="center">Vivodepot</h1>

<p align="center">
  <strong>Ein verschlüsseltes Dokumentendepot für das eigene Leben,<br>
  an einem Ort, unter der eigenen Kontrolle.</strong>
</p>

<p align="center">
  <a href="https://privat-de.vivodepot.org/?von=github"><strong>Fertiges Produkt: Vivodepot Privat öffnen →</strong></a>
  &nbsp;·&nbsp; <a href="https://vivodepot.de/demo/?von=github">Demo des fertigen Produkts</a>
  &nbsp;·&nbsp; <a href="QUICKSTART_de.md">Schnellstart</a>
  &nbsp;·&nbsp; <a href="README.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/vivodepot/vivodepot/releases/latest"><img alt="Aktuelle Fassung" src="https://img.shields.io/github/v/release/vivodepot/vivodepot?label=Fassung"></a>
  <a href="LICENSE"><img alt="Lizenz: EUPL-1.2" src="https://img.shields.io/badge/Lizenz-EUPL--1.2-blue"></a>
  <a href="https://github.com/vivodepot/vivodepot/stargazers"><img alt="Sterne" src="https://img.shields.io/github/stars/vivodepot/vivodepot?label=Sterne"></a>
</p>

Die Anwendung ist eine einzelne HTML-Datei, die vollständig im Browser läuft. Die Angaben liegen in einer verschlüsselten Depot-Datei, die bei Ihnen bleibt.

## Inhalt des Repositorys

| Teil | Inhalt |
|---|---|
| Kern | Programmgerüst ohne Sprache und Inhalte ([`vivodepot.html`](vivodepot.html)) |
| Weitere Anwendungen | Lese-App ([`vivodepot-lesen.html`](vivodepot-lesen.html)) und Studio zum Erstellen von Modulen ([`vivodepot-studio.html`](vivodepot-studio.html)) |
| Module | Sprache und Rechtsraum, in `tools/`; Feldkatalog und Code-Listen, in `bereiche/` und `code-listen/` |
| Werkzeuge | Bauen und Prüfen, in `tools/` |
| Tests | Node-Tests und Browser-Tests, in `tests/` |
| Dokumentation | Architekturentscheidungen, Modul-Anleitungen und Standards, in `docs/` |

Die Vorlagen sind Teil der fertigen Produkte auf [vivodepot.de](https://vivodepot.de/?von=github). Der Bau aus dem Quelltext verwendet Ersatzvorlagen.

Die Anwendungsdateien im Wurzelordner, etwa `vivodepot.html`, sind Gerüste: Die Module mit ihren Oberflächentexten und ihrer
Gestaltung sind noch nicht eingebaut. Zum Benutzen die Anwendung mit `node tools/vier-produkte-erzeugen.js` bauen, dann
`produkte/privat-de/vivodepot.html` öffnen. Näheres: [`DEVELOPING.md`](DEVELOPING.md) (englisch).

### Aufbau

- **Kern:** Struktur
- **Module:** Sprache, Inhalt, Rechtsraum, Gestaltung
- **Rezepte:** Zusammenstellung der Produkte ([`docs/VERIFYING-SIGNATURES.md`, Abschnitt 4](docs/VERIFYING-SIGNATURES.md#4--a-product-recipe), englisch)

Anleitung für weitere Sprachen und Rechtsräume: [`docs/JURISDICTIONS.md`](docs/JURISDICTIONS.md) (englisch).

## Selbst bauen

| Ziel | Befehl | Ergebnis |
|---|---|---|
| Quelltext holen | `git clone https://github.com/vivodepot/vivodepot.git && cd vivodepot` | das Repository |
| Anwendung bauen | `node tools/vier-produkte-erzeugen.js` | `produkte/privat-de/vivodepot.html` und `produkte/privat-en/vivodepot.html`, mit Ersatzvorlagen |
| Tests ausführen | `npm ci && npm test` | die Node-Tests, offline |

Ausführliche Anleitung: [`DEVELOPING.md`](DEVELOPING.md) (englisch).

## Zielgruppen

- **Institutionen, Entwicklerinnen und Entwickler:** eigene Module, eigener Betrieb
- **Prüfende:** Verschlüsselung, Bau und Tests im Quelltext
- **Bürgerinnen und Bürger:** fertiges Produkt

## Kosten

Vivodepot Privat ist für Bürgerinnen und Bürger kostenlos.

## Funktionsweise

- **Verschlüsselung.** Die Angaben in der Depot-Datei sind mit dem eigenen Passwort verschlüsselt, auch bei Weitergabe und Upload.
- **Offline.** Die Anwendung läuft im Browser, auch ohne Internetverbindung.
- **Passwörter.** Das Depot verzeichnet Ablageort und Zugangsberechtigte; die Passwörter gehören in einen Passwortmanager.
- **Lizenz.** [EUPL-1.2](LICENSE).
- **Sicherheitsaktualisierungen.** Mindestens fünf Jahre je Fassung ab Veröffentlichung; jede Aktualisierung ist danach mindestens zehn Jahre abrufbar ([`SECURITY.md`](SECURITY.md)).

## Fertiges Produkt

- Deutsch: [https://privat-de.vivodepot.org/](https://privat-de.vivodepot.org/?von=github)
- Englisch: [https://privat-en.vivodepot.org/](https://privat-en.vivodepot.org/?von=github)
- Anleitung: [`QUICKSTART_de.md`](QUICKSTART_de.md)

## Prüfung

- Tests: [`tests/`](tests/)
- Prüfverfahren und Veröffentlichungsregeln: [`docs/pruefebene.md`](docs/pruefebene.md)
- Zahlen und Standards: [`docs/faktenbasis.md`](docs/faktenbasis.md), [`STANDARDS.md`](STANDARDS.md)
- Prüfsumme der `vivodepot.html` in diesem Repository: [`vivodepot.html.sha256`](vivodepot.html.sha256)
- Prüfsummen der Produkte je Fassung: [`SECURITY.md`, Abschnitt 8](SECURITY.md#8--fingerabdruck-je-fassung)
- Stückliste (SBOM): [`vivodepot.sbom.cdx.json`](vivodepot.sbom.cdx.json)
- Architekturentscheidungen: [`docs/adr/`](docs/adr/)

## Mitwirkung

Beiträge: [`CONTRIBUTING.md`](CONTRIBUTING.md). Fehlermeldungen und Vorschläge: [Formulare](../../issues/new/choose). Sicherheitslücken: [`SECURITY.md`](SECURITY.md).

## Entstehung mit KI-Assistenz

Code, Tests und Dokumentation von Vivodepot entstehen mit KI-Assistenten. Anforderungen, Architektur und Entscheidungen legt die Vivodepot GmbH fest; die Entscheidungen stehen als ADRs unter `docs/adr/`.

Verantwortung, Prüfung und Freigabe jeder Änderung liegen bei der Vivodepot GmbH.

## Lizenz

Programm: [EUPL-1.2](LICENSE). Vorlagen von Vivodepot und Komponenten Dritter: gesonderte Bedingungen, siehe [`LICENSING.md`](LICENSING.md).

## LOINC

This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief Institute, Inc.

## SNOMED CT

Contains content from the SNOMED CT Global Patient Set (GPS), © 2026 SNOMED International, licensed under the Creative Commons Attribution-NoDerivatives 4.0 International License (https://creativecommons.org/licenses/by-nd/4.0/), obtained from https://www.snomed.org/gps, International Edition 20260101. SNOMED® and SNOMED CT® are registered trademarks of the International Health Terminology Standards Development Organisation. SNOMED CT® was originally created by the College of American Pathologists.

## Weiterführende Dokumente

- [`PRINCIPLES.md`](PRINCIPLES.md): Grundsätze
- [`SECURITY.md`](SECURITY.md): Sicherheitsmeldungen und Signaturprüfung
- [`CONTRIBUTING.md`](CONTRIBUTING.md): Beiträge
- [`docs/JURISDICTIONS.md`](docs/JURISDICTIONS.md): Anpassung an Rechtsräume und Sprachen (englisch)

## Stand

Fassung v1117.
