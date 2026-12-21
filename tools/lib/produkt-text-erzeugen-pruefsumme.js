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
// 01.10.2026 (U2-ADR-458): eine neue Region in AB_WERK_REGIONEN, modulTyp 'ips-begleittext' → AB_WERK_IPS_BEGLEITTEXT (genau ein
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
// Die Gateway-Kopie zieht Kopie und Pin nach, abgestimmt am Zugkopf.
const PRODUKT_TEXT_ERZEUGEN_PRUEFSUMME = '024be4d3cbf4a31cd3edab5152a75ea3722278b5b65c2e8cb3e458a41d7cba16';

const PRODUKT_TEXT_ERZEUGEN_PFAD = path.join(__dirname, 'produkt-text-erzeugen.js');

module.exports = {
  BEGIN, ENDE, kopierterAbschnitt, codePruefsumme,
  PRODUKT_TEXT_ERZEUGEN_PRUEFSUMME, PRODUKT_TEXT_ERZEUGEN_PFAD,
};
