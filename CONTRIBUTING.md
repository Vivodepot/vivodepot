<!--
  CONTRIBUTING.md — Vivodepot
  The English text is the BINDING version. The German section at the end is a reading aid only.
-->

# Contributing to Vivodepot

You are welcome: bug reports, improvements, and above all new modules. The core stays small on purpose. Topics belong in modules, so not every idea fits into the core, but almost every idea fits as a module. [Governance](GOVERNANCE.md)

## Check your change yourself

```bash
npm ci
npm test
```

The exit code decides: 0 is green. On red, the output contains a block “failing tests” with each failing test and its reason, and the exit code is not 0. You need no hooks and no key. `npm test` needs no browser; the browser tests (`npm run test:e2e`) need Chromium once: `npm run test:e2e:install`. Some tests run only in the private repository: some test files are not published, and some tests in published files are skipped here, with the reason in the output (see [`DEVELOPING.md`](DEVELOPING.md)). Before a contribution is taken in, further checks can run (see [`docs/pruefebene.md`](docs/pruefebene.md)); you get the result as plain text with the rule or the place that failed.

## Report a bug

Open an [issue](../../issues/new/choose) with the template “Fehlermeldung”. Browser, operating system and the steps to reproduce help most.

**Never attach a depot file or real data to an issue.** A depot is encrypted, but a public issue is the wrong place for it, even encrypted. **Security problems never go into a public issue**; see [`SECURITY.md`](SECURITY.md).

## Suggest something

Open an issue with the template “Vorschlag”. Describe the problem the suggestion solves, not only the solution.

## Open a pull request

A pull request needs a short description of what changes and why, and for a change of behaviour a description of how to follow it (steps, expected result). No pull request is refused for its size alone, but a small, reasoned change is easier to check than a big one. A refusal names its reason.

## Contribute a language, a legal system, a field

Vivodepot is built so that others can adapt it without asking permission (Root 2 in [`PRINCIPLES.md`](PRINCIPLES.md)): the project does not build content for every legal system itself, it makes it possible for others, without forking the core. Language, legal system, areas, appearance and templates are modules: JSON files against a schema, without a change to the core. Map: [`docs/JURISDICTIONS.md`](docs/JURISDICTIONS.md). Building guide per module type: [`docs/modules/`](docs/modules/README.md).

- **Translate a module.** Start with a good first issue labelled “Translate this module”, or open one.
- **Map a field.** For the field register, use “Map this field”; before a mapping is published, it is checked by machine (`tools/zuordnungen-pruefen.js`): required fields and values, duplicates, contradictions, and whether the target version of the standard is pinned.
- **Your own module for your own distribution.** Build it, check it with `node tools/vorlage-pruefen.js --dokument <file>`, and submit it as described in [`GOVERNANCE.md`](GOVERNANCE.md): the application as a publisher and the submission go by email to register@vivodepot.de; everything public goes as an issue. To reach someone else's app, a module needs a signature; your own product can have it built in.

Every good first issue names the one command that tells you green or red.

## Licence of contributions

The program is under [EUPL-1.2](LICENSE), translations of the interface included. The field register is under CC0 1.0 (U2-ADR-490; code lists of third parties such as SNOMED CT or LOINC are not covered, and the codes of such lists inside a mapping stay under their own licences). Vivodepot's templates, area and module definitions are under `LicenseRef-Vivodepot-Vorlagen`. A translation or adaptation of a Vivodepot template carries “© Vivodepot GmbH and contributors”; with a checkbox at submission you grant Vivodepot GmbH a non-exclusive, perpetual, irrevocable, transferable right of use for all known types of use, without territorial limitation, including the right to sublicense. Your own rights stay with you. This checkbox is the only consent for the right of use asked of contributors, and only for translations and adaptations of Vivodepot templates. A translation sent as a pull request carries the checkbox from the pull request template; a translation without the checkbox is not taken in. Modules that publishers issue carry their own licence statement. Details: [`LICENSING.md`](LICENSING.md). Naming is separate from the right of use: beyond what GitHub shows by itself on your pull request or issue (your account and, for a pull request, the author line of its commits) and, for other pull requests that we merge, what Git shows in the history of the repository, we name you in credits or lists only if you agree, and you can withdraw that for future versions at any time. We take translations, adaptations of templates and mappings in as our own commit.

## Deutsche Lesefassung

**Selbst prüfen:** `npm ci`, dann `npm test`. Der Exit-Code entscheidet: 0 ist grün; bei Rot enthält die Ausgabe einen Block „failing tests“ und der Exit-Code ist ungleich 0. Keine Hooks, kein Schlüssel; `npm test` braucht keinen Browser, die Browser-Proben (`npm run test:e2e`) brauchen einmal `npm run test:e2e:install`. Einige Tests laufen nur im privaten Repo: manche Testdateien sind nicht veröffentlicht, einzelne Tests werden hier mit Grund übersprungen (`DEVELOPING.md`). Vor der Aufnahme können weitere Prüfungen laufen; das Ergebnis kommt als Klartext mit Regel oder Fundstelle.
**Fehler melden:** Issue mit der Vorlage „Fehlermeldung“; nie eine Depot-Datei oder echte Daten anhängen; Sicherheitslücken nie als Issue (`SECURITY.md`).
**Vorschlag, Pull Request:** Issue mit der Vorlage „Vorschlag“, Pull Request mit kurzer Beschreibung von Änderung und Grund; keine Ablehnung allein wegen des Umfangs; jede Ablehnung nennt ihren Grund.
**Sprache, Rechtsraum, Feld:** Module sind JSON-Dateien gegen ein Schema, ohne Änderung am Kern. Einstieg über die Issues „Translate this module“ und „Map this field“. Eine Zuordnung wird vor der Veröffentlichung maschinell geprüft (`tools/zuordnungen-pruefen.js`): Pflichtangaben und Werte, Dubletten, Widersprüche und ob die Zielfassung des Standards festgelegt ist. Ein eigenes Modul: bauen, mit `node tools/vorlage-pruefen.js --dokument <Datei>` prüfen, einreichen (`GOVERNANCE.md`; Antrag und Einreichung per E-Mail an register@vivodepot.de, alles Öffentliche als Issue); die App nimmt nur signierte Module an.
**Lizenz:** Programm EUPL-1.2, Übersetzungen der Oberfläche eingeschlossen. Feldregister CC0 1.0 (U2-ADR-490; Codelisten Dritter wie SNOMED CT oder LOINC ausgenommen, ihre Codes in einer Zuordnung bleiben unter eigener Lizenz). Vorlagen sowie Bereichs- und Moduldefinitionen von Vivodepot stehen unter `LicenseRef-Vivodepot-Vorlagen`. Eine Übersetzung oder Bearbeitung einer Vorlage von Vivodepot trägt „© Vivodepot GmbH und Beitragende“; mit einem Haken beim Einreichen räumen Sie der Vivodepot GmbH ein einfaches, unbefristetes, unwiderrufliches, räumlich unbeschränktes und übertragbares Nutzungsrecht für alle bekannten Nutzungsarten ein, auch zum Weiterlizenzieren. Ihre eigenen Rechte bleiben bei Ihnen. Dieser Haken ist die einzige Zustimmung zum Nutzungsrecht, um die wir Beitragende bitten, und nur für Übersetzungen und Bearbeitungen von Vorlagen von Vivodepot. Eine Übersetzung als Pull Request trägt den Haken aus der Pull-Request-Vorlage; eine Übersetzung ohne den Haken nehmen wir nicht auf. Module von Herausgeberinnen tragen ihre eigene Lizenzangabe. Die Nennung ist vom Nutzungsrecht getrennt: Über das hinaus, was GitHub selbst an Ihrem Pull Request oder Issue zeigt (Konto und, beim Pull Request, Autorenzeile seiner Commits), und, bei anderen Pull Requests, die wir mergen, was Git im Verlauf des Repositorys zeigt, nennen wir Sie nur mit Zustimmung; Widerruf jederzeit, für künftige Fassungen. Übersetzungen, Bearbeitungen von Vorlagen und Zuordnungen nehmen wir als eigenen Commit auf.
