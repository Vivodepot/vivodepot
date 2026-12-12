<!--
  GOVERNANCE.md — Vivodepot
  The English text is the BINDING version. The German section at the end ("Deutsche Lesefassung")
  is a reading aid only; in case of doubt, the English wording governs.
-->

# Governance

[Contributing](CONTRIBUTING.md) · [Principles](PRINCIPLES.md)

## Who decides

- Vivodepot GmbH decides about the program, its modules and its releases.
- Basic questions are settled in [`PRINCIPLES.md`](PRINCIPLES.md) (it also says that Vivodepot is built so that others can adapt it without asking permission, Root 2). Decisions that concern the public project are published as decision records (ADRs) in [`docs/adr/`](docs/adr/), dated and reasoned. Vivodepot makes every change visible.
- A change to these rules starts as an issue with a reason, and is published with its date and version.
- Vivodepot GmbH approves register entries (U2-ADR-409).

## What a machine checks, what a person checks

**A machine checks** the schema of a module, the published check rules ([`docs/pruefregeln/pruefregeln.md`](docs/pruefregeln/pruefregeln.md), the same rules the app applies when it takes a module in), the source and licence statements the rules ask for, the signature, the certificate and the revocation list, and the limit per publisher. In your own copy, `node tools/vorlage-pruefen.js --dokument <file>` runs the check rules without a key and, after `npm ci`, without a network connection. For rules that depend on a product: `node tools/modul-ohne-signatur-erzeugen.js --pruefen <module.json>`.

**A person decides** about the activation of a publisher (who is it), about every submission the check does not pass (it goes to a person, or back to the submitter, with the rule and the place), about exceeding the limit per publisher, about pull requests to the core and to the tools, and about changes to the check rules.

The publisher stands for the content with their name; Vivodepot checks origin and form. Only translations of texts that carry a legal assurance need the signature of an auditor (`docs/modules/textsatz.md`). To reach someone else's app, a module needs a signature (`docs/modules/README.md`, “Take in”).

## How a module is taken in

0. **Your own product**: anyone can build a product with their own modules built in, without activation and without a signature ([`DEVELOPING.md`](DEVELOPING.md); `docs/modules/README.md`, “Built into a product”).
1. **A module for your own distribution**: one institution, one language, one legal system. You build it in the Studio or, for a language module, write it as JSON as described in [`docs/modules/`](docs/modules/README.md); the Studio checks it and signs it with your own key, it does not write a language module for you. Check it yourself, and submit it. The application as a publisher and the submission go by email to register@vivodepot.de; everything public goes as an issue. The signing service runs the published rules again itself and adds its signature only to what passes; anything else goes to a person or back to you, with the rule and, where it can be located, the place where it failed. You need to be activated as a publisher, with your own key and a certificate from Vivodepot.
2. **A contribution to the project itself**: core, tools, documentation, or a module that Vivodepot ships. You open a pull request. It is taken in when it passes the public checks and fits the basic structure: the core carries the structure, modules carry the content (Root 2 in `PRINCIPLES.md`). Vivodepot signs a module that it ships as its publisher; the person who built it is named if they agree.

Every refusal of a submission names the rule from [`docs/pruefregeln/pruefregeln.md`](docs/pruefregeln/pruefregeln.md) and, where it can be located, the place in the file where it failed; a refused pull request names its reason.

## Who looks after a module

- **The publisher** signs the version, owns the text and delivers the translations of their own modules. For the modules Vivodepot ships, this is Vivodepot GmbH.
- **The maintainer of a module** is a person or an institution who looks after one language or one legal system of a module that Vivodepot ships. They propose changes, answer questions and read contributions to their module first. They do not sign; the publisher signs. The role starts on your own application and with the publisher's agreement, and it ends at your wish or when there has been no answer for six months. Maintainers are listed by name only with their agreement.
- **The auditor** of a language signs translations of texts that carry a legal assurance, with a checksum of the reviewed original sentences (`docs/modules/textsatz.md`).
- **The signing service** judges by machine, never by its own discretion.

## How to disagree

- **Against a refusal:** open an issue with the template “Objection”. It names the rule and the version of the check rules. You get an answer within ten working days; an interim message extends the time.
- **Against a rule:** propose a change to the check rules. If it is accepted, a new version of the rules is published and refused submissions can be checked again.
- **Security problems** never go into an issue; see [`SECURITY.md`](SECURITY.md). **Conduct:** see [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

## Licences of contributions

The program is under [EUPL-1.2](LICENSE), translations of the interface included. The field register is under CC0 1.0 (U2-ADR-490; code lists of third parties such as SNOMED CT or LOINC are not covered, and the codes of such lists inside a mapping stay under their own licences). Vivodepot's templates, area and module definitions are under `LicenseRef-Vivodepot-Vorlagen`. A translation or adaptation of a Vivodepot template carries “© Vivodepot GmbH and contributors”; with a checkbox at submission you grant Vivodepot GmbH a non-exclusive, perpetual, irrevocable, transferable right of use for all known types of use, without territorial limitation, including the right to sublicense. Your own rights stay with you. This checkbox is the only consent for the right of use asked of contributors, and only for translations and adaptations of Vivodepot templates. Modules that publishers issue carry their own licence statement. Details: [`LICENSING.md`](LICENSING.md). Naming is separate from the right of use: beyond what GitHub shows by itself on your pull request or issue (your account and, for a pull request, the author line of its commits) and, for other pull requests that we merge, what Git shows in the history of the repository, we name you in credits or lists only if you agree, and you can withdraw that for future versions at any time. We take translations, adaptations of templates and mappings in as our own commit.

## Deutsche Lesefassung

**Wer entscheidet.** Die Vivodepot GmbH entscheidet über das Programm, seine Module und die Fassungen. Grundsätzliches steht in `PRINCIPLES.md`, Einzelentscheidungen als öffentliche, datierte und begründete ADRs in `docs/adr/`. Eine Änderung dieser Regeln beginnt als Issue mit Begründung und wird mit Datum und Fassung veröffentlicht. Die Vivodepot GmbH gibt Einträge im Feldregister frei (U2-ADR-409).

**Was die Maschine prüft, was ein Mensch.** Die Maschine prüft Schema, veröffentlichte Prüfregeln, Lizenzangabe, Signatur, Zertifikat, Sperrliste und die Obergrenze je Herausgeberin. Mit `node tools/vorlage-pruefen.js --dokument <Datei>` prüfen Sie in Ihrer Kopie ohne Schlüssel und ohne Netz. Ein Mensch entscheidet über die Freischaltung einer Herausgeberin, über jede Einreichung, die nicht besteht, über das Überschreiten der Obergrenze, über Pull Requests am Kern und an den Werkzeugen und über Änderungen der Prüfregeln. Den Inhalt eines Moduls prüft niemand auf Richtigkeit: Die Herausgeberin steht dafür mit ihrem Namen, Vivodepot prüft Herkunft und Form. Die App nimmt nur signierte Module an.

**Wie ein Modul aufgenommen wird.** Drei Wege: ein eigenes Produkt mit eingebauten Modulen (ohne Freischaltung und ohne Signatur), ein Modul für die eigene Verbreitung (im Studio bauen oder, beim Sprachmodul, als JSON schreiben; das Studio prüft und signiert mit Ihrem eigenen Schlüssel, es schreibt kein Sprachmodul; selbst prüfen, einreichen (Antrag als Herausgeberin und Einreichung per E-Mail an register@vivodepot.de, alles Öffentliche als Issue); die Signierstelle prüft die Regeln selbst noch einmal und signiert nur, was besteht, alles andere geht an einen Menschen oder zurück an Sie; nötig ist eine freigeschaltete Herausgeberin) und ein Beitrag zum Projekt selbst (Pull Request; aufgenommen wird, was die öffentliche Prüfung besteht und zur Grundstruktur passt). Jede Ablehnung einer Einreichung nennt die Regel und, wo sie sich bestimmen lässt, die Stelle in der Datei; ein abgelehnter Pull Request nennt seinen Grund.

**Wer ein Modul betreut.** Die Herausgeberin signiert und besitzt den Text. Betreuende eines Moduls schlagen Änderungen vor, beantworten Fragen und sehen Beiträge zuerst durch; sie signieren nicht. Die Rolle beginnt auf eigenen Antrag und mit Zusage der Herausgeberin und endet auf eigenen Wunsch oder nach einem halben Jahr ohne Antwort. Genannt werden sie nur mit ihrer Zustimmung.

**Wie man widerspricht.** Gegen eine Ablehnung: Issue mit der Vorlage „Objection“, Antwort binnen zehn Arbeitstagen. Gegen eine Regel: Vorschlag zur Änderung der Prüfregeln. Sicherheitslücken nie als Issue (`SECURITY.md`).

**Lizenz:** Programm EUPL-1.2, Übersetzungen der Oberfläche eingeschlossen. Feldregister CC0 1.0 (U2-ADR-490; Codelisten Dritter wie SNOMED CT oder LOINC ausgenommen, ihre Codes in einer Zuordnung bleiben unter eigener Lizenz). Vorlagen sowie Bereichs- und Moduldefinitionen von Vivodepot stehen unter `LicenseRef-Vivodepot-Vorlagen`. Eine Übersetzung oder Bearbeitung einer Vorlage von Vivodepot trägt „© Vivodepot GmbH und Beitragende“; mit einem Haken beim Einreichen räumen Sie der Vivodepot GmbH ein einfaches, unbefristetes, unwiderrufliches, räumlich unbeschränktes und übertragbares Nutzungsrecht für alle bekannten Nutzungsarten ein, auch zum Weiterlizenzieren. Ihre eigenen Rechte bleiben bei Ihnen. Dieser Haken ist die einzige Zustimmung zum Nutzungsrecht, um die wir Beitragende bitten, und nur für Übersetzungen und Bearbeitungen von Vorlagen von Vivodepot. Module von Herausgeberinnen tragen ihre eigene Lizenzangabe. Die Nennung ist vom Nutzungsrecht getrennt: Über das hinaus, was GitHub selbst an Ihrem Pull Request oder Issue zeigt (Konto und, beim Pull Request, Autorenzeile seiner Commits), und, bei anderen Pull Requests, die wir mergen, was Git im Verlauf des Repositorys zeigt, nennen wir Sie nur mit Zustimmung; Widerruf jederzeit, für künftige Fassungen. Übersetzungen, Bearbeitungen von Vorlagen und Zuordnungen nehmen wir als eigenen Commit auf.
