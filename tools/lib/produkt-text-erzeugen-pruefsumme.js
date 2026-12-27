'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   produkt-text-erzeugen-pruefsumme.js — U2-ADR-406 (12.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   EINE KOPIERTE FUNKTION, DIE STILL VOM ORIGINAL ABWEICHT, IST GEFÄHRLICHER ALS EINE
   KOPIERTE DATENLISTE (wörtlich) — sie baut Produkte, die niemand geprüft hat.
   `tools/lib/produkt-text-erzeugen.js` wird byte-für-byte in den Schwesterrepo kopiert
   (vivodepot-download-gateway, `src/produkt-text-erzeugen.js`); diese Datei bewacht, dass die
   Kopie nicht driftet — dieselbe Prüfsumme-Lösung wie U2-ADR-405, nur über CODE statt DATEN.

   Extrahiert GENAU den Abschnitt zwischen den `PRODUKT_TEXT_ERZEUGEN:BEGIN/END`-Markern (nicht
   die ganze Datei — Kopf-Kommentar und `module.exports`/`export` unterscheiden sich zwischen den
   Repositorien absichtlich: der eine sagt "Original", der andere "Kopie, hier nicht ändern") und
   bildet sha256 darüber. Derselbe gepinnte Wert steht wortgleich im Schwesterrepo
   (`tools/lib/produkt-text-erzeugen-pruefsumme.js` dort). */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const BEGIN = '/* ==PRODUKT_TEXT_ERZEUGEN:BEGIN== */';
const ENDE = '/* ==PRODUKT_TEXT_ERZEUGEN:END== */';

function kopierterAbschnitt(dateiPfad) {
  const quelle = fs.readFileSync(dateiPfad, 'utf8');
  const a = quelle.indexOf(BEGIN);
  const b = quelle.indexOf(ENDE);
  if (a < 0 || b < 0 || b < a) {
    throw new Error('PRODUKT_TEXT_ERZEUGEN-Marker fehlen/beschädigt in ' + dateiPfad + ' — nicht raten, nachsehen.');
  }
  return quelle.slice(a + BEGIN.length, b);
}

function codePruefsumme(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

// GEPINNT — wortgleich in tools/lib/produkt-text-erzeugen-pruefsumme.js im Schwesterrepo. Bei
// jeder bewussten Änderung an tools/lib/produkt-text-erzeugen.js HÄNDISCH hier UND dort
// nachzuziehen (inklusive der byte-für-byte-Kopie selbst), nie automatisch.
// 16.09.2026: neu gepinnt für die Region AB_WERK_BEREICHE_BEKANNT (modulTyp bereicheBekannt, U2-ADR-398).
// 17.09.2026 (Sammelzweig-Zusammenführung): zwei Zweige haben istListenTyp unabhängig um je zwei
// modulTyp-Werte erweitert (situation/wizard hier, dokumentModul/standardVorlage dort) — beide
// Erweiterungen zusammengeführt, Prüfsumme frisch über den ZUSAMMENGEFÜHRTEN Abschnitt gemessen
// (node -e mit kopierterAbschnitt/codePruefsumme dieser Datei), nicht aus einer der beiden
// Zwischenfassungen übernommen. Muss von Hand im Schwesterrepo nachgezogen werden (s. o.).
// 19.09.2026 (U2-ADR-435, „Angehörigen-Blätter sind Template, kein Gerüst") — neue Region
// AB_WERK_ANGEHOERIGEN_QUELLEN (modulTyp angehoerigenVorlage), istListenTyp erweitert. NOCH
// NICHT im Schwesterrepo nachgezogen (kein Zugriff aus dieser Sitzung) — offen ist,
// wer den Copy+Prüfsumme-Zug im Gateway-Repo übernimmt.
// 19.09.2026 (Kürzel-Bereinigung Achse K/A/B): ein Kommentar im Abschnitt wurde neutral umformuliert, dadurch neu gepinnt;
// der Schwesterrepo trägt Kopie und Pin auf dem Gateway-Zweig gateway-rezepte-l1-7c06559a-2026-09-19 (noch nicht auf main).
// 20.09.2026 (Gerüst-Schnitt S2/S6/S3): neue Region AB_WERK_DOKUMENTE_DE (modulTyp dokumente, Leerform null) und AB_WERK_RECHTSRAUM_PRODUKT
// als Listen-Typ (nativerWert [], 'rechtsraum' in istListenTyp). Frisch gemessen; die Kopie samt Pin im Schwesterrepo zieht die Sitzung mit dem Gateway-Auftrag nach.
// 21.09.2026 (Gerüst-Schnitt S7): neue Region BEREICHE_NATIV_KATALOG (modulTyp bereicheNativ, Leerform null, Einzel-Typ). Frisch gemessen; die Kopie samt Pin im Schwesterrepo
// zieht die Sitzung mit dem Gateway-Auftrag nach (Stand des Pins im Schwesterrepo bis dahin: der Pin vor diesem Schnitt, `git log -p -1 -- tools/lib/produkt-text-erzeugen-pruefsumme.js`).
// 21.09.2026 (Vor-Depot-Sprachangebot, U2-ADR-428): neue Region AB_WERK_SPRACHANGEBOT_QUELLEN (modulTyp sprachangebot, Listen-Typ). Frisch gemessen; das Gateway muss die Kopie samt Pin
// nachziehen; ob dessen Erzeuger die Region schon kennt, zeigt `grep -c sprachangebot src/produkt-text-erzeugen.js` im Schwesterrepo (Stand dort: der Pin vor diesem Schnitt, `git log -p -1 -- tools/lib/produkt-text-erzeugen-pruefsumme.js`).
// 21.09.2026 (Angaben am Herkunftsort, Spezifikation 34.7, U2-ADR-431): der Abschnitt weist ein Rezept, dessen Sprachmodul die Angabe der Urheberin nicht trägt, BEIM ERZEUGEN ab. Die Prüfung ist
// selbstenthalten (kein require, keine zweite Datei): der Worker bekommt sie mit der Kopie. Bewusst angehoben, weil der produktive Konfektionierer diese Kopie ist; ein Aufrufer-Riegel (B) ließe den Worker-Weg offen.
// Frisch gemessen; das Gateway muss die Kopie samt Pin nachziehen, gebündelt mit dem sprachangebot-Nachzug: ein Auftrag, zwei Stücke, keine neue Datei.
// 22.09.2026 (Gerüst-Schnitt S9): neue Region LEBENSLAGEN_KATALOG (modulTyp lebenslagen, kein Listen-Typ, dieselbe Bauart wie
// BEREICHE_NATIV_KATALOG direkt darüber) für den ausgelagerten Lebenslagen-Katalog. Frisch gemessen; das Gateway muss die Kopie
// samt Pin nachziehen (Stand dort: der Pin vor diesem Schnitt, `git log -p -1 -- tools/lib/produkt-text-erzeugen-pruefsumme.js`).
// 23.09.2026 (Entwicklerleiste raus aus dem Produkt): der Abschnitt schneidet die ENTWICKLERLEISTE-Spannen heraus, außer bei mitEntwicklerleiste:true. Frisch gemessen; das Gateway zieht Kopie und Pin nach.
// 23.09.2026 (statisches <html lang> je Produkt, WCAG 3.1.1): der Abschnitt schreibt die Sprachkennung des Sprachmoduls (regeln.sprachkennung, sonst sprache) ins <html lang>, nur ein gültiges Sprach-Tag. Frisch gemessen; das Gateway zieht Kopie und Pin nach.
// 25.09.2026: nur Kommentare im Abschnitt neutral formuliert (keine Personen- und Rollenwörter), Verhalten unverändert —
// die vier Produkte aus tools/vier-produkte-erzeugen.js sind vorher und nachher byte-gleich; Pin neu gehasht (vorher c08ed34b…).
// Das Schwesterrepo trägt HEUTE einen anderen Pin, weil seine Kopie ein älterer Stand des Abschnitts ist (eigener Befund,
// Probe folgt); „wortgleich“ oben gilt erst wieder nach dem Abgleich.
// 01.10.2026 (U2-ADR-458): eine neue Region in AB_WERK_REGIONEN, modulTyp 'ips-begleittext' → AB_WERK_BEGLEITTEXT (genau ein
// Modul, kein Listentyp). Pin neu gehasht (vorher a5d76c9e…); die Gateway-Kopie zieht mit der CSP-Vorleistung nach.
// 03.10.2026 (v894, U2-ADR-473 Nachtrag): eine neue Region AB_WERK_ERSCHEINUNGSBILD_PRODUKT (modulTyp 'erscheinungsbild') und die
// Prüfung des Erscheinungsbilds vor dem Backen (Regeln aus dem Kern, dieselben Fälle wie im Kern). Pin neu gehasht (vorher f81f1fa1…);
// die Gateway-Kopie hat nach der Landung nachgezogen (04.10.2026); die Brücke, die bis dahin Auslieferung und Rezept-Signatur
// anhielt, ist entfernt.
// 05.10.2026 (U2-ADR-473 W3): die Prüfung der Layout-Beschreibung (_ebLayoutPruefen, LAYOUT_PFLICHT) im Abschnitt. Pin neu gehasht
// (vorher d4ac166c…). Die Gateway-Kopie hat nach dem Release v920 nachgezogen (06.10.2026); die Layout-Brücke, die bis dahin nur
// Rezepte mit Layout-Modul anhielt, ist entfernt.
// 09.10.2026 (U2-ADR-494): der Abschnitt schneidet die Kern-Testfläche (KERN_TESTFLAECHE, außer bei mitTestflaeche:true) und den
// Nachlade-Zweig der Vor-Depot-Konfiguration (VOR_DEPOT_NACHLADEN) heraus; ein Produkt ohne eingebackene Konfiguration wird nicht
// gebaut. Ein Kern ganz ohne die Marken baut wie bisher (Rückwärtsregel wie beim Erscheinungsbild). Pin neu gehasht (vorher 98112d27…). Die Gateway-Kopie zieht Kopie und Pin nach, abgestimmt am Zugkopf.
// 16.10.2026 (AUSGABE-AKTIVE-INHALTE-UNGEPRUEFT): eine neue Region AB_WERK_AMTLICHE_VORLAGEN (modulTyp 'amtlicheVorlagen', genau ein
// Modul, kein Listentyp). Pin neu gehasht (vorher 0d9639c6…). Die Gateway-Kopie hat nachgezogen (Gateway-main, 17.10.2026);
// die Brücke, die bis dahin den Stand vorher hielt, ist entfernt.
// 29.10.2026 (U2-ADR-507 Nachtrag): eine neue Region AB_WERK_KI_KORPUS (modulTyp 'kiKorpus', genau ein Modul) und das Einsetzen der
// Bauplan-Ergänzungen (modulTyp 'rechtsraumBauplan') in das Rechtsraum-Modul ihres Codes vor dem Backen; der Bau meldet Typen ohne
// Bauplan als offen. Pin neu gehasht (vorher 26b3869e…). Die Gateway-Kopie zieht Kopie und Pin nach, abgestimmt am Zugkopf.
// 02.12.2026 (Neuschnitt FHIR-Prüfer): eine neue Region AB_WERK_PRUEFMODUL_QUELLEN (modulTyp 'pruefmodul', Listentyp) für die
// Prüfmodule je Standard und Fassung. Pin neu gehasht (vorher c54bba69…). Die Gateway-Kopie zieht Kopie und Pin nach, abgestimmt am Zugkopf.
// 04.12.2026 (Rechtsraum ohne Sprachfelder): eine neue Region AB_WERK_RECHTSRAUM_TEXTSATZ (modulTyp 'rechtsraumTextsatz', Listentyp)
// für die Texte je Rechtsraum und Sprache. Pin neu gehasht (vorher ee584336…). Die Gateway-Kopie zieht Kopie und Pin vorher nach.
// 04.12.2026 (Lese-App je Rezept): Regionen tragen ihre Zieldateien (`dateien`, Vorgabe nur der Kern); AB_WERK_BRANDING_PRODUKT
// backt auch in die Lese-App, leseTextErzeugen backt sie aus demselben Rezept. Pin neu gehasht (vorher 290f1170…). Die Gateway-Kopie
// zieht Kopie und Pin nach, gebündelt mit dem Gateway-Nachzug für die Rechtsraum-Texte.
// 05.12.2026 (U2-ADR-530): eine neue Region AB_WERK_FORMATMODUL_QUELLEN (modulTyp 'format', Listentyp) für Format-Module ab Werk.
// Pin neu gehasht (vorher bed3ed95…). Die Gateway-Kopie zieht Kopie und Pin nach, abgestimmt am Zugkopf.
// 09.12.2026 (Zutatenliste im Depot, Spezifikation 9.8 bis 9.11): die Region AB_WERK_ZUTATENLISTE mit Formprüfung (zutatenlisteFormFehler)
// und zutatenlisteAusRezept für beide Bauwege. Pin neu gehasht (vorher bed3ed95…). Die Gateway-Kopie zieht Kopie und Pin vorher nach.
// 12.12.2026 (Zug v1084): Format-Module ab Werk und Zutatenliste zusammengeführt; Pin frisch über den zusammengeführten Abschnitt gemessen.
// 14.12.2026 (Seitenbeschreibung): _metaBeschreibungAufText backt <meta name="description"> aus dem Leitsatz des Sprachmoduls.
// 15.12.2026: gefüllt wird nur die leere Stelle des Kerns; ein Kern ohne sie bleibt byte-gleich (Altkern-Nachbau, vorher 944264f6…).
// 16.12.2026: Platz AB_WERK_FELD_UMZUEGE (Feld-Umzüge aus dem Modul, in Kern und Lese-App); ein Altkern ohne Platz bleibt unverändert (vorher b114b11c…).
// 18.12.2026 (Open Core): Platz AB_WERK_BEREICHE_BEKANNT auch in der Lese-App; eine Lese-App ohne Platz bleibt unverändert (vorher 40d600da…).
// 19.12.2026: _erscheinungsbildPruefen prüft den Typ der Anwendung (regeln.modulTyp, ohne Angabe „erscheinungsbild“) (vorher e2175818…).
// 20.12.2026: Platz AB_WERK_HILFE_THEMEN (Hilfe-Themen aus dem Modul, in Kern und Lese-App); ein Altkern ohne Platz bleibt unverändert (vorher 33aadb75…).
// 22.12.2026: App-Angaben (modulTyp 'appAngaben') füllen Namen, Farbe, Web-Manifest und Icons im Kopf von Kern und Lese-App; leerer Platz
// ohne Modul wirft, eine Datei ohne leeren Platz bleibt unverändert (vorher 024be4d3…).
// 23.12.2026: _grundstilAufText setzt den Text der Stilelemente aus dem Grundstil-Modul ein; ein Kern mit gefüllten Stilelementen bleibt unverändert (vorher 28c14a17…).
// Die Gateway-Kopie zieht Kopie und Pin nach, abgestimmt am Zugkopf.
// 23.12.2026: die Lese-App bekommt aus dem Rezept die Inhalts-Module, die sie liest (Platz AB_WERK_INHALT_QUELLEN), und wird ohne sie nicht
// gebaut; eine Lese-App ohne Platz bleibt unverändert (vorher 7c3a570a…).
// 23.12.2026: _pdfSchutzlisteAufText vergleicht die Schutzliste der PDF-Prüfung und setzt Anzahl und Prüfsumme in den Kern; ein Kern ohne die
// Stelle bleibt unverändert (vorher 1cbcb936…). Die Gateway-Kopie zieht Kopie und Pin nach, abgestimmt am Zugkopf.
// 23.12.2026: die Lese-App bekommt auch die Zuordnungen der Formate, die sie liest (Platz AB_WERK_FORMAT_ZUORDNUNGEN); eine Lese-App ohne den
// Platz bleibt unverändert (vorher bfba9990…). Die Gateway-Kopie zieht Kopie und Pin nach, abgestimmt am Zugkopf.
// 23.12.2026: ein Kern mit leerer Region LIZENZ-WORTLAUT wird nicht gebaut; ein Kern mit eingesetztem Wortlaut bleibt unverändert (vorher f063dc6b…).
// 23.12.2026: die Entwicklerleiste wird auch aus dem eingesetzten Grundstil geschnitten (vorher d2a553cc…). Die Gateway-Kopie zieht
// Kopie und Pin nach, abgestimmt am Zugkopf.
// 23.12.2026: die Lese-App bekommt vom Erscheinungsbild auch die Maße ihres PDFs und wird ohne sie nicht gebaut (vorher 28a8950a…). Die Gateway-Kopie zieht
// Kopie und Pin nach, abgestimmt am Zugkopf.
// 2026-12-23: a recipe whose description of a PDF sheet leaves out a mandatory part is not built (before: b6c5aacd…). The gateway copy
// follows with copy and pin, agreed at the head of the train.
// 23.12.2026: ohne die Angabe umschrift im Modul sprach-rahmen wird kein Kern gebaut, der sie liest. Die Gateway-Kopie zieht
// Kopie und Pin nach, abgestimmt am Zugkopf.
// 23.12.2026 (U2-ADR-146, Nachtrag): ein Kern mit leerer Region FORMAT-CODE wird nicht gebaut, ebenso ein Rezept, dessen Format-Modul eine
// Funktion nennt, die weder Kern noch Format-Datei liefert (vorher de8326c6…). Die Gateway-Kopie zieht Kopie und Pin nach.
// 2026-12-23: a recipe whose sheets to fill in by hand (hand-sheets) leave a place or a text unanswered is not built (before: 68fb345a…).
// The gateway copy follows with copy and pin.
// 2026-12-23: a recipe whose module bereich-ablauf leaves a kind of input without its rule (`inputTypes`) is not built.
// 2026-12-23: a recipe whose module bereich-ablauf leaves out the years of a date (`dateYears`) is not built.
// 2026-12-23: a recipe with a gap in the module `question-sheet` or in the row question-sheet of format-angaben is not built (before: 3ab390d3…).
// The gateway copy follows with copy and pin.
// 23.12.2026 (Vertretung aus dem Kern): der Bau verlangt je Grundlage einen Umfang und je Zeilenfilter eine Positivliste. Pin neu gehasht; das Gateway zieht Kopie und Pin nach.
// acting-person geprüft
// row-references geprüft
// representation-rules geprüft
// vorsorge-ablauf Motoren geprüft
// expiry geprüft
// 2026-12-23: a recipe whose format module asks for a list of persons that is not allowed, or leaves out the emergency contacts, is not built (before: 632e0e01…).
// The gateway copy follows with copy and pin.
// 23.12.2026: der Bau verlangt die Tabellen, die ein Format-Modul nennt, und vollständige Arten gehaltener Nachweise (vorher 68fb345a…). Die Gateway-Kopie zieht
// Kopie und Pin nach.
// 23.12.2026: Dokument-Motoren geprüft
// 23.12.2026: die vier Dokument-Motoren sind Pflicht, die Art der Vollmacht passt zum Zeilenfilter
// 23.12.2026: gespeichertes Wort der handelnden Person geprüft
// 2026-12-23: a recipe whose appearance lacks its own character for a sensitive line (glyphs.sensitive) is not built (before: 3626a399…).
// 2026-12-23: a recipe whose module document-reminders leaves out an interval or a text is not built (before: 7aa098e1…). The gateway copy follows with copy and pin.
// 2026-12-23: the same holds for a document module that brings a sheet of its own (before: 1e786927…).
// 2026-12-23: the sheet of the emergency card must be complete (before: 62bda593…).
// 2026-12-23: the blocks inside a group are mandatory too (before: c1fc282c…).
// 2026-12-23: page, unit and signs of the PDFs are mandatory too (before: a57a3610…).
// 2026-12-23: sheets of the listed documents, and what stands first on them (before: 2cd3da9f…).
// 2026-12-23: sheets of the listed documents, and what stands first on them (before: 216f7a6b…).
// 2026-12-23: sheets of the listed documents, and what stands first on them, unit and signs of a page (before: ce86608b…).
// 2026-12-23: sheets of the listed documents, and what stands first on them, unit and signs of a page; joined with the other sheets (before: fbbadd8b…).
// 2026-12-23: sheets of the listed documents, and what stands first on them, unit and signs of a page; joined with the other sheets (before: 9b75a38b…).
// 23.12.2026: Tore der Patientenverfügung und Art je Motor geprüft
// 2026-12-23: what is no block, an unknown or doubled footer part and an appendix out of place stop the build (before: a4c2e5cf…).
// 2026-12-23: the signs of the boxes of a PDF are compared with their full version, missing or swapped ones stop the build (before: b4cb4a8c…).
// 2026-12-23: a recipe is not built when format-angaben leaves out exportDialog, textSeparator, the reason why a reader does not take a file, the title of a due date or the labels of an answer. The gateway copy follows with copy and pin.
// 23.12.2026 (U2-ADR-048, Nachtrag): ein Rezept ohne ein Modul mit den Dokumenttypen der Originale (dokumenttyp@1) wird nicht gebaut; ein Kern
// ohne `originalTypes` fragt nichts ab (vorher 68fb345a…). Die Gateway-Kopie zieht Kopie und Pin nach.
// 2026-12-23: the sheet of the card, with page, smallest type, footer and parts, is checked against the lists in the core (before: 6a9d408b…).
// 2026-12-23: a recipe is not built when the row for a cover, a declaration, a document view or a document with the person is missing or incomplete (before: eaa81594…).
// 2026-12-23: a delivered kernel without the format regions is built as before, also with the earlier name of a region; a kernel that reads the tables without its region is refused (before: d1a6b681…).
// 2026-12-23: the unit of a page stands in the call, and the card names type and colours of its drawing; the build asks for both (before: eaa81594…).
// 2026-12-23: a recipe without the certificates of its official templates is not built (before: eaa81594…).
// 2026-12-23 (U2-ADR-431, addendum): a kernel or reader with the empty place of the author is refused (before: 5db97cd0…).
// 2026-12-23: the card names the format of its page for a start without an appearance; the build holds it to the appearance (before: b6b8964b…).
// 2026-12-24: engines are held by their feature, reserved names must be named, a ground can belong to some jurisdictions only (before: 2347ac8c…).
// 2026-12-24: the tables for files of earlier versions are held to a fixed checksum (before: d04de5ca…). The gateway copy follows with copy and pin.
// 2026-12-24: each check procedure needs its lengths per country (before: b6023cfc…). The gateway copy follows with copy and pin.
// 2026-12-24: the words of common passwords are held to lower case (before: ef00de4c…). The gateway copy follows with copy and pin.
// 2026-12-24: the tones of the depots need a name each (before: 26584ae6…). The gateway copy follows with copy and pin.
// 2026-12-24: the kernel asks for a format by its role; a recipe that leaves a role without a format is not built (before: 25aec593…). The gateway copy follows with copy and pin.
// 2026-12-24: one region for the texts of the documents, an engine names its opening sentence (before: ccf83824…). The gateway copy follows with copy and pin.
// 2026-12-24: every task the kernel asks of a format role has to exist, and the details of the person each name their reason (before: c2d94ddd…). The gateway copy follows with copy and pin.
// 2026-12-24: a document the recipe offers is whole: steps, wording, opening, confirmation and note on the form (before: b83e3af1…). The gateway copy follows with copy and pin.
// 2026-12-24: a place of a text in a document names exactly one source, a reader names the readings it knows (before: 4f30a51f…). The gateway copy follows with copy and pin.
// 2026-12-24: the kernel asks for the parts of a document by the role as well (before: ef9332ae…). The gateway copy follows with copy and pin.
// 2026-12-24: the build asks for the optional tasks and checks what a remote station may name (before: 069b63d7…). The gateway copy follows with copy and pin.
// 2026-12-24: addresses of the publisher (sourceCode, namespace) from the app details module (before: 9821f3a2…). The gateway copy follows with copy and pin.
// 2026-12-24: files of other formats and the official list of currencies are named by modules (before: 0ffa4c64…). The gateway copy follows with copy and pin.
// 2026-12-24: the withdrawal of a hand-over names its format, guide and file type (before: ac5c647c…). The gateway copy follows with copy and pin.
// 2026-12-24: documents name the words beside their boxes; required details are checked per document (before: b6035d88…). The gateway copy follows with copy and pin.
// 2026-12-24: readers, writers and output kinds of modules are checked (before: 0f75420f…). The gateway copy follows with copy and pin.
// 2026-12-24: patterns of dates, paper sizes and country ranges come from modules (before: c8e13950…). The gateway copy follows with copy and pin.
// 2026-12-24: statements of the patient summary, kept credentials, calendar word (before: c430abcd…). The gateway copy follows with copy and pin.
// 2026-12-24: issuer of own credentials (before: cb5be53d…). The gateway copy follows with copy and pin.
// 2026-12-24: the parts put together (before: a3447d41…). The gateway copy follows with copy and pin.
// 2026-12-24: a recipe up to v1112 with the kind kiKorpus keeps building (before: 85467677…). The gateway copy follows with copy and pin.
// 2026-12-24: symbol sizes, sizes of the logo and the line to write on are asked of the appearance (before: 1cff2765…). The gateway copy follows with copy and pin.
// 2026-12-24: the note of a saved copy has as many languages as the language module names; pointing characters, characters for measuring, supplies and days off are asked of the modules (before: 68a0d3fe…). The gateway copy follows with copy and pin.
// 2026-12-24: signs of the stored note in the table altbestand-stufen (before: ccf443db…). The gateway copy follows with copy and pin.
// 2026-12-24: the separator of a written CSV table is demanded from the language module (before: dddf2645…). The gateway copy follows with copy and pin.
// 2026-12-24: plural, wordmark spelling, time and date order from the modules (before: 60815ee0…). The gateway copy follows with copy and pin.
// 2026-12-24: the earlier kind kiKorpus stays as delivered when a file is read twice (before: f9042b8c…). The gateway copy follows with copy and pin.
// 2026-12-24: the table lese-altbestand names the place, wording and signs of the note (before: 55f39141…). The gateway copy follows with copy and pin.
// 2026-12-26: the texts of the gate for the name and the date of birth are asked of the module (before: 6b2d36e5…). The gateway copy follows with copy and pin.
const PRODUKT_TEXT_ERZEUGEN_PRUEFSUMME = 'f1a361528be5364d6f8bcaa5fecdb005c4891e9e142cffc2591f8171df88b8a0';

const PRODUKT_TEXT_ERZEUGEN_PFAD = path.join(__dirname, 'produkt-text-erzeugen.js');

module.exports = {
  BEGIN, ENDE, kopierterAbschnitt, codePruefsumme,
  PRODUKT_TEXT_ERZEUGEN_PRUEFSUMME, PRODUKT_TEXT_ERZEUGEN_PFAD,
};
