# Vivodepot

Die `vivodepot.html` in diesem Verzeichnis ist das Gerüst, kein fertiges Produkt: die gemeinsame Grundlage ohne Sprach- und
Bereichsmodule. Produkte: [vivodepot.de](https://vivodepot.de/?von=github). Die Prüfsummen der ausgelieferten Produkte je Fassung stehen in
[`SECURITY.md`, Abschnitt 8](SECURITY.md#8--fingerabdruck-je-fassung); [`vivodepot.html.sha256`](vivodepot.html.sha256) gilt für die
veröffentlichte `vivodepot.html`.

Vivodepot ist ein verschlüsseltes Dokumentendepot für das eigene Leben — Identität, Gesundheit,
Finanzen, Vorsorge und mehr, unter der eigenen Kontrolle. Die Anwendung ist eine
einzelne HTML-Datei, die vollständig im Browser läuft.

## Zielgruppen

Für Bürgerinnen und Bürger, die ihre eigenen Unterlagen und Erklärungen halten
wollen — ohne dass ein Anbieter mitliest. Für Institutionen und Entwicklerinnen, die eigene
Themenbereiche über eigene Vorlagen ergänzen wollen: der Kern kennt kein einzelnes Thema, Module tragen den Inhalt.

## Kosten

Für Bürgerinnen und Bürger ist Vivodepot Privat kostenlos.

## Funktionsweise

- **Offline.** Die Depot-Datei liegt bei der Nutzerin, verschlüsselt. Kein Server von Vivodepot hält
  sie, keine Cloud sichert sie im Hintergrund. Wenn die Nutzerin die Datei weitergibt, verschickt oder
  hochlädt, etwa in ihren eigenen Solid-Pod, bleibt die Datei verschlüsselt. Das gilt auch für die
  Depot-Dateien, die sie daraus für ein Kind oder für ausgewählte Personen erzeugt.
- **Ohne Konto.** Nichts steht zwischen der Nutzerin und ihrer Datei.
- **Passwörter gehören in den Passwortmanager.** Vivodepot hält fest, wo sie liegen und wer Zugang hat.
- **EUPL-1.2.** Offener Quelltext, europäisches Recht.
- **Fünf Jahre Sicherheitsaktualisierungen je Fassung**, ab dem Tag, an dem sie herauskommt; jede
  Aktualisierung bleibt danach mindestens zehn Jahre abrufbar (s. [`SECURITY.md`](SECURITY.md)).

## Einstieg

[https://privat-de.vivodepot.org/](https://privat-de.vivodepot.org/?von=github) (englisch:
[https://privat-en.vivodepot.org/](https://privat-en.vivodepot.org/?von=github)) in einem aktuellen Browser öffnen —
keine Installation, keine Registrierung. Wer mag, legt die Seite auf den Startbildschirm oder
installiert sie; dann läuft sie auch offline. Die Anwendung legt beim ersten Start ein neues,
passwortgeschütztes Depot an und speichert es als eigene Datei. Schritt für Schritt:
[`QUICKSTART.md`](QUICKSTART.md).

Die Prüfebene liegt zum größten Teil bei: Proben in `tests/`, Werkzeuge in `tools/`, Workflows
in `.github/`. Zurück bleiben Proben, die interne Abläufe oder zurückgehaltene Testdaten nennen;
[`docs/pruefebene.md`](docs/pruefebene.md) beschreibt, wie geprüft wird und nach welcher Regel
eine Datei veröffentlicht wird.

## Überprüfung

Jede Zahl in [`STANDARDS.md`](STANDARDS.md) stammt aus [`docs/faktenbasis.md`](docs/faktenbasis.md)
— einer Datei, die `tools/faktenbasis-erzeugen.js` mechanisch aus dem geladenen Kern und dem
ADR-Bestand erzeugt, nicht von Hand pflegt. Die Prüfebene selbst — wie geprüft wird, in wie vielen
Node-Proben und Browser-Reisen, mit welchen Wächtern und welchen Grenzen — ist in
[`docs/pruefebene.md`](docs/pruefebene.md) offen beschrieben. `vivodepot.html` selbst ist eine
einzige Datei und lässt sich lesen; die
Prüfsumme ([`vivodepot.html.sha256`](vivodepot.html.sha256)) und die
[SBOM](vivodepot.sbom.cdx.json) liegen bei. Architekturentscheidungen stehen einzeln
nachvollziehbar unter [`docs/adr/`](docs/adr/).

## Entstehung mit KI-Assistenz

Code, Tests und Dokumentation von Vivodepot entstehen mit KI-Assistenten. Anforderungen, Architektur und Entscheidungen legt die Vivodepot GmbH fest; die Entscheidungen stehen als ADRs unter `docs/adr/`.

Verantwortung, Prüfung und Freigabe jeder Änderung liegen bei der Vivodepot GmbH.

## Lizenz

[EUPL-1.2](LICENSE). Was das heißt, was ausgenommen ist und was heute öffentlich liegt: [`LICENSING.md`](LICENSING.md).

## LOINC

This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief Institute, Inc.

## SNOMED CT

Contains content from the SNOMED CT Global Patient Set (GPS), © 2026 SNOMED International, licensed under the Creative Commons Attribution-NoDerivatives 4.0 International License (https://creativecommons.org/licenses/by-nd/4.0/), obtained from https://www.snomed.org/gps, International Edition 20260101. SNOMED® and SNOMED CT® are registered trademarks of the International Health Terminology Standards Development Organisation. SNOMED CT® was originally created by the College of American Pathologists.

## Weiterführende Dokumente

- [`PRINCIPLES.md`](PRINCIPLES.md) — die Grundsätze, an denen jeder Beitrag gemessen wird
- [`SECURITY.md`](SECURITY.md) — Sicherheitsmeldungen, Verifikation der kryptografischen Kette
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — wie man beiträgt
- [`docs/adr/`](docs/adr/) — die einzelnen Architekturentscheidungen
- [`docs/pruefebene.md`](docs/pruefebene.md) — wie geprüft wird, und was öffentlich nicht mitkommt
- [`docs/JURISDICTIONS.md`](docs/JURISDICTIONS.md) — Vivodepot für einen anderen Rechtsraum oder
  eine andere Sprache anpassen: eine Karte dessen, was es gibt, was es nicht gibt und wo die
  Grenzen liegen (englisch)

## Stand

Fassung v1079.
