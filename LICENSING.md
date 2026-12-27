# Vivodepot — Lizenzpolitik

Diese Seite erklärt das Lizenzmodell von Vivodepot in einfacher Sprache. Verbindlich ist für das Programm
der Lizenztext in [LICENSE](LICENSE): der amtliche Volltext der European Union Public Licence,
Fassung 1.2 (`SPDX-License-Identifier: EUPL-1.2`); für unsere Vorlagen ab Fassung v1.0.1075 der Hinweis unter
„Vorlagen von Vivodepot“. Die Europäische Kommission veröffentlicht die EUPL-1.2 in 23 Amtssprachen:
https://interoperable-europe.ec.europa.eu/collection/eupl/eupl-text-eupl-12

**Was unter EUPL-1.2 steht:** alles, was zum offenen Projekt gehört — Anwendung, Lese-Anwendung,
Studio, die Modul- und Vorlagen-Erzeuger, alles, womit man Signaturen und Nachweise prüft,
Werkzeuge, Proben und Dokumentation, also das Programm.
**Vorlagen:** Unsere Vorlagen und ihre Texte stehen ab Fassung v1.0.1075 unter einem eigenen kurzen Hinweis
(`LicenseRef-Vivodepot-Vorlagen`, Wortlaut unten unter „Vorlagen von Vivodepot“), soweit ihr Wortlaut von uns stammt. Was vor
Fassung v1.0.1075 unter der EUPL-1.2 veröffentlicht oder ausgeliefert wurde, bleibt unter der EUPL-1.2.
**Nicht Teil des offenen Projekts** ist der Signier- und Ausgabebetrieb: die Schlüssel und der
Ablauf, mit dem Vivodepot Zertifikate ausstellt und Module, Vorlagen und Rezepte signiert. Was
davon bereits unter EUPL-1.2 veröffentlicht wurde, bleibt unter EUPL-1.2. Was nicht unser ist, lizenzieren wir nicht:
amtlicher Wortlaut Dritter (Formulare und Textbausteine von Bundes- und Landesbehörden; die
maßgebliche Liste ist [docs/fremdquellen.md](docs/fremdquellen.md)), fremde Software, Schriften und
Code-Listen mit ihren eigenen Lizenzen ([NOTICE.md](NOTICE.md),
[THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)) und Inhaltsmodule, die Dritte erstellt und signiert
haben. Name und Logo sind Marke, keine Code-Lizenz ([TRADEMARK.md](TRADEMARK.md)).

**Lizenz und Verfügbarkeit sind zwei Fragen.** Welche Teile heute im öffentlichen Repository
liegen, steht unten unter „Was heute öffentlich liegt“, erzeugt aus dem Veröffentlichungsschnitt.

---

## Vivodepot — frei für Bürger, fair für Institutionen

Vivodepot ist eine souveräne, offline-fähige Architektur für Bürger-Datenhaltung. Sie wurde
gebaut, damit Menschen ihre Daten gegenüber Institutionen souverän verwalten können. Diese
Mission verlangt maximale Freiheit für Bürger, Forscher und Communities — deshalb steht
das Programm unter der **European Union Public Licence v1.2 (EUPL-1.2)**, ohne
Lizenzschwelle und ohne kommerzielle Sonderbedingung. Für unsere Vorlagen gilt ab Fassung v1.0.1075
ein eigener kurzer Hinweis (unten).

## Eine Lizenz für das Programm

Das Programm von Vivodepot ist Open Source unter der EUPL-1.2. Das schließt die
Hauptanwendung `vivodepot.html`, die Leseansicht `vivodepot-lesen.html`, das Studio
`vivodepot-studio.html`, die Modul- und Vorlagen-Erzeuger, die Prüfwerkzeuge, die Test-Suite,
die Werkzeuge und alle weiteren Code-Dateien des öffentlichen Repositories ein. Zum Programm gehört
der Textsatz der Oberfläche: in `tools/textsatz-de-modul.json` und `tools/textsatz-en-modul.json` die Schlüssel
`strings:*` und `hilfe:*`. Die übrigen Schlüssel dort sind Vorlagentext und stehen ab Fassung v1.0.1075 unter dem
Hinweis für Vorlagen. Zum Programm gehören auch die Oberflächentexte des Studios (`studio:*`), des Nachweis-Ausstellers
(`issuer:*`), des Schlüssel-Teilens (`teiler:*`) und der Lese-Anwendung. Welcher Teil einer Anwendungsdatei welcher
Lizenz folgt, sagt ihr Dateikopf.

Was das bedeutet:

- Bürger:innen, Forschungseinrichtungen, gemeinnützige Organisationen, Behörden, Unternehmen —
  alle dürfen das Programm sofort und ohne Lizenzgebühren nutzen, kopieren, verändern,
  weitergeben und kommerziell einsetzen; für die Vorlagen darin gilt ab Fassung v1.0.1075 der Hinweis
  unter „Vorlagen von Vivodepot“.
- Wer sein eigenes Leben führt, zahlt nie — das ist keine Werbung, das ist die Lizenz: die
  Nutzung durch eine natürliche Person für ihre eigenen Unterlagen ist und bleibt frei.
- Beiträge zum Programm (Pull Requests, Bug-Fixes, Übersetzungen der Oberfläche) werden ebenfalls unter
  EUPL-1.2 veröffentlicht; für Übersetzungen und Bearbeitungen von Vorlagen gilt der Absatz unter
  „Vorlagen von Vivodepot“.
- Die EUPL-1.2 ist reziprok — abgeleitete Werke müssen wieder unter EUPL-1.2 (oder einer
  kompatiblen Lizenz) verfügbar sein.

Wer Module oder eigene Vorlagen baut und prüft, findet die Werkzeuge dafür in diesem
Repository. Eine Signatur unter dem Vivodepot-Anker stellt der Ausgabebetrieb aus; er ist ein
Dienst, kein Teil der Software. Die Anwendung nimmt nur signierte Module an.

## Vorlagen von Vivodepot

Ab Fassung v1.0.1075 stehen unsere Vorlagen, Bereichs- und Moduldefinitionen samt ihren Texten unter einem eigenen
kurzen Hinweis statt unter der EUPL-1.2. Kennung: `LicenseRef-Vivodepot-Vorlagen`. Der Wortlaut:

> Vorlagen und ihre Texte: © Vivodepot GmbH, soweit ihr Wortlaut von Vivodepot GmbH stammt. Jede Person darf sie für ihre eigenen Unterlagen nutzen, ausfüllen und ausdrucken, sie ausgefüllt weitergeben und sie anderen Personen für deren eigene Unterlagen weitergeben, ohne weitere Kosten, unbefristet und unwiderruflich. Vorlagen, die beim Erhalt nur mit Vivodepot Pro erhältlich waren, dürfen anderen nur ausgefüllt weitergegeben werden. Jede andere Nutzung, etwa die Übernahme in ein eigenes Produkt oder Angebot, ist nur mit Zustimmung von Vivodepot GmbH erlaubt. Amtlicher Wortlaut und Vorlagen anderer Herausgeber tragen ihre eigene Angabe. Was vor Fassung v1.0.1075 unter der EUPL-1.2 veröffentlicht oder ausgeliefert wurde, bleibt unter der EUPL-1.2.

Eine Übersetzung oder Bearbeitung einer Vorlage von Vivodepot trägt die Form des Hinweises für Beiträge (unten). Wer sie einreicht, räumt beim Einreichen mit einem Haken der Vivodepot GmbH ein einfaches, unbefristetes, unwiderrufliches, räumlich unbeschränktes und übertragbares Nutzungsrecht für alle bekannten Nutzungsarten ein, auch zum Weiterlizenzieren. Die eigenen Rechte bleiben bei der Beitragenden. Genannt wird sie nur mit ihrer Zustimmung; die Nennung kann sie für künftige Fassungen jederzeit widerrufen.

Gibt eine andere Herausgeberin eine Vorlage unter derselben Kennung heraus, gilt die zweite Form des Hinweises mit ihrem
Namen. Alle drei Formen stehen in der Region VORLAGEN-HINWEIS der Anwendung, der Lese-Anwendung und des Studios.

## Amtlicher Wortlaut Dritter — was nicht unser ist

Vivodepot führt amtliche Wortlaute mit: Formulare und Textbausteine von Bundes- und
Landesbehörden, in der Fassung, in der die Behörde sie herausgegeben hat. Diesen Wortlaut
lizenzieren wir nicht — wir können es nicht, er ist nicht unser. Wir geben ihn unverändert
weiter und nennen die Herkunft in [docs/fremdquellen.md](docs/fremdquellen.md). Wer diesen
Wortlaut weiterverwendet, prüft selbst, was dafür gilt: amtliche Werke unterliegen in
Deutschland eigenen Regeln, darunter ein Änderungsverbot und eine Pflicht zur Quellenangabe.

## Signierte Inhaltsmodule Dritter

Ein Inhaltsmodul, das eine andere Stelle erstellt und signiert hat — etwa die Vorlage einer
Einrichtung —, ist nicht unser. Vivodepot lädt und prüft es, lizenziert seinen Inhalt aber nicht;
welche Bedingungen dafür gelten, bestimmt die Stelle, die es herausgibt.

## Was heute öffentlich liegt

<!-- VERFUEGBARKEIT:BEGIN de -->
Lizenz und Verfügbarkeit sind zwei Fragen. Unter EUPL-1.2 steht das Programm, alles, was zum offenen Projekt gehört; unsere Vorlagen stehen ab Fassung v1.0.1075 unter einem eigenen kurzen Hinweis. Nicht jeder Teil liegt derzeit im öffentlichen Repository; diese Liste wird aus dem Veröffentlichungsschnitt erzeugt, nicht von Hand geschrieben:

- Die Anwendung: im öffentlichen Repository
- Die Lese-Anwendung: im öffentlichen Repository
- Das Studio (Vorlagen-Generator): im öffentlichen Repository
- Der Nachweis-Aussteller (VC-Issuer): im öffentlichen Repository
- Das Schlüssel-Teilen: im öffentlichen Repository
- Der Konfektionierer: im öffentlichen Repository
- Die Signier- und Zertifikatswerkzeuge: teilweise im öffentlichen Repository (20 von 24 zurückgehalten)
- Die Modul- und Vorlagen-Erzeuger: im öffentlichen Repository
<!-- VERFUEGBARKEIT:END de -->

## Warum keine Lizenzschwelle

Eine Bürger-Datensouveränitäts-Plattform muss frei sein, weil Souveränität nicht hinter einer
Bezahlschranke leben kann.

**Eine Zusage, die wir geben:** Das Programm bleibt unter der EUPL-1.2 und wird nie restriktiver;
es kann nur freier werden.

## Fremde Software und Marke

Fremde Software, die Vivodepot mitbringt, steht mit ihren Lizenztexten in
[THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES), die Hinweise dazu in [NOTICE.md](NOTICE.md). Die
Markenrichtlinie zur Wortmarke „Vivodepot" steht in [TRADEMARK.md](TRADEMARK.md) und ist nicht
Teil der Code-Lizenz: Der Code ist frei, der Name nicht.

## Kontakt für Lizenzfragen

Lizenzgespräche und Klärungen: **[lizenz@vivodepot.de](mailto:lizenz@vivodepot.de)** oder
**[legal@vivodepot.de](mailto:legal@vivodepot.de)**.

---

## In English

The program is under the EUPL-1.2; from version v1.0.1075 our own templates carry a separate short notice; what is not ours we do not license. For the program, the binding
text is the EUPL-1.2 in [LICENSE](LICENSE); for our templates from version v1.0.1075, the notice under “Templates from Vivodepot”. Licence and availability are two questions: which parts
are in the public repository today is listed below, generated from the publication cut.

### Free software under the EUPL-1.2

Covered: everything that belongs to the open project — the application
itself, the reader application, the Studio, the module and template
builders, everything needed to verify signatures and credentials, the
tooling, the test suite and the documentation, that is the program.
The program includes the interface text: the keys `strings:*` and
`hilfe:*` in `tools/textsatz-de-modul.json` and
`tools/textsatz-en-modul.json`. The other keys there are template text.
The interface texts of the Studio (`studio:*`), the credential issuer
(`issuer:*`), key sharing (`teiler:*`) and the reader application also
belong to the program.

Templates: from version v1.0.1075 our templates and their texts, to the extent
that we wrote their wording, are covered by a separate short notice
(`LicenseRef-Vivodepot-Vorlagen`, wording below). Anything published or
shipped under the EUPL-1.2 before version v1.0.1075 remains under the EUPL-1.2.

Not part of the open project: the signing and issuing service, that is
the keys and the procedure by which Vivodepot issues certificates and
signs modules, templates and recipes. Anything from it that has already
been published under the EUPL-1.2 stays under the EUPL-1.2. The tools
for building and checking modules or your own templates are in this
repository. A signature under the Vivodepot anchor is issued by the
issuing service; it is a service, not part of the software. The
application takes in only signed modules.

License:     European Union Public Licence, version 1.2
Full text:   [LICENSE](LICENSE) (official text; published by the European Commission in 23 official
             languages at https://interoperable-europe.ec.europa.eu/collection/eupl/eupl-text-eupl-12)
Identifier:  SPDX-License-Identifier: EUPL-1.2

You may use, copy, modify and redistribute this part, commercially or
otherwise, under the terms of the EUPL-1.2.

The EUPL-1.2 is reciprocal: derivative works must again be available
under the EUPL-1.2 or a compatible licence. Contributions to the program,
including translations of the interface, are published under the EUPL-1.2
as well; for translations and adaptations of templates see “Templates from
Vivodepot”. There is no licence threshold and no
commercial special condition. The program stays under the EUPL-1.2 and
will never become more restrictive; it can only become freer.

Individuals never pay. That is not a marketing claim but a term of the
license: use by a natural person for their own records is free and stays
free.

### Templates from Vivodepot

From version v1.0.1075 our templates, area and module definitions and their
texts carry a separate short notice instead of the EUPL-1.2. Identifier:
`LicenseRef-Vivodepot-Vorlagen`. The wording:

> Templates and their texts: © Vivodepot GmbH, insofar as their wording originates from Vivodepot GmbH. Anyone may use, fill in and print them for their own records, share them once filled in, and pass them on to others for those others' own records, at no further charge, with no time limit and irrevocably. Templates that were available only with Vivodepot Pro when received may only be passed on to others once filled in. Any other use, such as including them in your own product or service, requires the consent of Vivodepot GmbH. Official wording and templates from other publishers carry their own notice. Anything published or shipped under the EUPL-1.2 before version v1.0.1075 remains under the EUPL-1.2.

A translation or adaptation of a Vivodepot template carries the contribution form of the notice (below). Whoever submits it grants, with a checkbox at submission, Vivodepot GmbH a non-exclusive, perpetual, irrevocable, transferable right of use for all known types of use, without territorial limitation, including the right to sublicense. The contributor keeps their own rights. They are named only with their consent; they can withdraw the naming for future versions at any time.

Where another publisher issues a template under the same identifier, the
second form of the notice applies, with that publisher's name. All three forms
are in the VORLAGEN-HINWEIS region of the application, the reader application and the Studio.

### What is not ours

Vivodepot carries official wording: forms and text modules issued by
German federal and state authorities, in the wording the authority
published.

We do not license that wording. We cannot — it is not ours. We pass it
on unchanged and name its source.

The authoritative list is docs/fremdquellen.md, giving for each entry
the authority, the document, its date and where to find it. Where
anything else in this repository disagrees, that list governs.

If you reuse this wording, check for yourself what applies to it.
Official works are subject to their own rules under German law,
including a prohibition on alteration and a duty to cite the source.

Third-party software, fonts and code lists carry their own licences
(NOTICE.md, THIRD_PARTY_LICENSES). A content module that another party
created and signed — for example an institution's template — is not
ours: Vivodepot loads and checks it but does not license its content;
the party that issues it sets the terms.

### What is in the public repository today

<!-- VERFUEGBARKEIT:BEGIN en -->
Licence and availability are two questions. The program, everything in the open project, is under the EUPL-1.2; from version v1.0.1075 our templates carry a separate short notice. Not every part is currently in the public repository; this list is generated from the publication cut, not written by hand:

- The application: in the public repository
- The reader application: in the public repository
- The studio (template generator): in the public repository
- The credential issuer (VC issuer): in the public repository
- Key sharing: in the public repository
- The product assembler: in the public repository
- The signing and certificate tools: partly in the public repository (20 of 24 held back)
- The module and template builders: in the public repository
<!-- VERFUEGBARKEIT:END en -->

Third-party software shipped with Vivodepot: [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES).
Trademark and name: [TRADEMARK.md](TRADEMARK.md) — the code is free, the name is not.
Licensing questions: lizenz@vivodepot.de · legal@vivodepot.de
