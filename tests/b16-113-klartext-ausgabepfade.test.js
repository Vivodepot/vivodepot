'use strict';
/* ════════════════════════════════════════════════════════════════════════
   B16-113 — Kein Klartext außerhalb der erlaubten Ausschnitte (U2-ADR-097 §5).
   ────────────────────────────────────────────────────────────────────────
   Die Leck-Grenze ist die eine Ausgabefunktion `dateiAusgeben`. Statisch prüfbar
   über eine ERLAUBNISLISTE der Ausgabepfade: jeder `dateiAusgeben`-Aufrufer ist
   klassifiziert — entweder ein A2-entschiedener Klartext-Pfad (Feld-Grenze bzw.
   Two-Step) oder ein Nur-Chiffrat-Pfad. Ein NEUER, nicht registrierter Aufrufer
   bricht die Zahl → er muss zuerst klassifiziert werden. Damit kann kein Klartext-
   Ausgabepfad still hinzukommen.

   A2-als-Code (25.07.), gebunden über das Fundament (U2-ADR-098 + Nachtrag).
   Datenstruktur = diese Registry; die statische Prüfung ist die Zähl-/Marker-Grenze,
   nicht der inhaltliche Beweis je Pfad (der Feld-für-Feld-Beweis liegt an den
   pfad-eigenen Prüfungen: CARD_FIELDS, EXPORT_FORMATE, f.sensibel/Two-Step).
   ════════════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bindungPruefen } = require('./bindung-pruefen.js');

const ADR = 'U2-ADR-097';
const HERKUNFT = 'invariante';
const PRUEFUNGEN = ['b16-113-kein-unregistrierter-klartext-ausgeber'];

const HTML = path.join(__dirname, '..', 'vivodepot.html');

// ── Erlaubnisliste der Ausgabepfade (dateiAusgeben-Aufrufer), aus der A2-Entscheidung ──
// Nur-Chiffrat: was das Gerät verlässt, ist Chiffrat — nie lesbare Bürgerdaten (distinktive Marker).
const NUR_CHIFFRAT = [
  { marker: "'application/octet-stream'", pfad: '.vivodepot-Sicherung — nur Chiffrat (AES-GCM, depotHerunterladen)' },
  /* 10.09.2026 („White Label bis ins PDF"): der Marker war `'Vivodepot-Sub_'` — der
     Präfix ist seit Zug 2 über `_dateiNamePraefix()` markenabhängig (`_dateiNamePraefix() +
     '-Sub_' + ...`), das feste, verbleibende Suffix ist `'-Sub_'` allein. Drei Aufrufstellen,
     alle derselbe Sub-Depot-Blackbox — geprüft, kommt sonst nirgends im Kern vor. */
  { marker: "_dateinameWort('dateinameSub') + '_' + datum", pfad: 'Sub-Depot-Blackbox — versiegelter Umschlag verbatim' },
  { marker: "'application/jose'",          pfad: 'SHL-JWE — verschlüsselt, kein Auto-Upload' },
  /* Kette, Auftrag 8 (20.08.2026): die Antwort auf eine Anfrage. Der Marker ist der
     Dateiname-Präfix des EINEN Ausgabewegs (`_anfrageAntwortSchreiben`) — er kommt genau
     dort vor und nirgends sonst, und er verschwindet, wenn der Weg entfällt oder ersetzt
     wird. Der Umschlag selbst trägt jeden Feldwert in `ct` (AES-256-GCM).
     (10.09.2026): der Präfix ist seit Zug 2 über `_dateiNamePraefix()` markenabhängig
     (`_dateiNamePraefix() + '_' + _dateinameWort('dateinameAntwort') + ...`) — das feste, verbleibende Stück ist
     der Aufruf mit der Kurzkennung allein, geprüft einmalig im Kern. */
  { marker: "_dateinameWort('dateinameAntwort') + '_' + heuteLokal() + '_' + _antwortDateinameKennung(jwe)", pfad: 'Antwort auf eine Anfrage — AES-256-GCM, Feldwerte nur im ct' },
  /* Empfängerkreise (U2-ADR-156, 21.08.2026): der Ausschnitt für einen Empfänger. Der Marker ist
     der Dateiname-Präfix des EINEN Ausgabewegs (`empfaengerDateiname`). Die Datei ist eine
     REGULÄRE v4-Depot-Datei — jeder Feldwert liegt in einer eigenen AES-GCM-Einheit, im Klartext
     stehen nur Krypto-Parameter und die neutrale Fachkennung. Sie geht durch denselben
     Schreibweg (`_zerfallSchreiben`) wie das Depot selbst; ein Klartext-Feld gäbe es dort nur,
     wenn es das Depot selbst hätte. */
  { marker: "_dateiNamePraefix().toLowerCase() + '-' + _dateinameWort('dateinamefuer')", pfad: 'Empfänger-Ausschnitt — reguläre v4-Datei, Werte nur in den Einheiten' },
  /* Sub-Depot selbst (01.12.2026): `_subSelbstDateiSichern` gibt seit dem Sub-Depot-Wagen qr8 über die gemeinsame Senke aus (vorher ein
     eigener Download-Anker, darum nicht gezählt). Seine drei Aufrufer geben je eine Depot-Datei aus einem versiegelten Umschlag aus
     (`depotDateiAusUmschlag`: der geöffnete unverändert, nach Widerspruch oder Passwortwechsel neu verschlüsselt); die Werte liegen nur
     im Chiffrat. Der Marker ist die Definition des einen Ausgabewegs. */
  { marker: 'function _subSelbstDateiSichern(', pfad: 'Sub-Depot selbst — Depot-Datei aus dem versiegelten Umschlag' },
];
// Erlaubte Klartext-Pfade (A2 entschieden: Feld-Grenze bzw. Two-Step): FHIR-IPS, Registry-Export,
// Notfallkarte-PDF, DOCX, Bereichs-PDF, Voll-Depot-PDF, Situations-PDF, Mappe-Original-Durchreiche,
// EUDIW-SD-JWT + EUDIW-Abruf, Übergabe-Widerruf-PDF (U2-ADR-120 Zug 7 — trägt nur, was die Bürgerin
// selbst als Empfänger/Zweck eingetragen hat, plus Kennung/Datum; kein Geheimnis, kein Schlüssel),
// Mappe-EIGENE-Durchreiche (Zug 4b, Auftrag „Erfolg ohne Wirkung" 08.08.2026 — flowMappeEigenesHerunterladen:
// dieselbe Data-URL, die die Vorschau schon zeigt, geht unverändert als Datei heraus; kein Geheimnis,
// kein Schlüssel, dieselbe Klasse wie die bereits erlaubte Mappe-Original-Durchreiche).
// S9-Dokument-Datei-Sichern (Auftrag K8/S9, 09.08.2026, flowDokumentDateiSichern): PV/Vollmacht/
// Betreuungsverfügung/KI-Verfügung als PDF („Nur PDF", 10.08.2026: der frühere HTML-Weg
// ist entfallen, der dateiAusgeben-Aufrufer selbst blieb derselbe, s. dort) — trägt nur Bausteine,
// die die Bürgerin selbst im Wizard/Sektor angekreuzt/eingetragen hat, dieselbe Klasse wie
// Situations-PDF/Bereichs-PDF (ihr eigener, bereits im Overlay sichtbarer Text), kein Geheimnis,
// kein Schlüssel.
// Anlass-Ausgabe (Kette, Auftrag 3, 20.08.2026, flowAnlassExport): der Datensatz EINES Anlasses —
// genau die Felder, die die Bürgerin im Opt-out-Dialog vor sich gesehen und stehen gelassen hat,
// mit derselben Sensibel-Zurückhaltung wie jeder Bereichs-Export. Kein Geheimnis, kein Schlüssel;
// dieselbe Klasse wie Situations-PDF und Bereichs-PDF, nur bereichsübergreifend statt an EINEM
// Bereich. Die Feld-Grenze ist hier die Kennungs-Liste des Anlasses.
// Zahl gepinnt (die inhaltliche Grenze prüfen die pfad-eigenen Tests).
// Freie Zusammenstellung (Kette, Auftrag 4, flowZusammenstellungHerausgeben): dieselbe Klasse wie
// die Anlass-Ausgabe darüber — genau die Felder, die die Bürgerin selbst aufgenommen und im
// Opt-out-Dialog stehen gelassen hat. Die Feld-Grenze ist hier ihre eigene Auswahl.
// UMGESTELLT in Auftrag 8 (20.08.2026): die Antwort auf eine Anfrage ist KEIN Klartext-Pfad
// mehr. Sie geht als `vivodepot-antwort`-Umschlag hinaus, dessen Feldwerte sämtlich in `ct`
// liegen (AES-256-GCM); im Klartext stehen genau `verfahren`, `vorgang` und `anbieterId` —
// die drei Angaben, die der Empfänger VOR dem Entschlüsseln braucht, um Passwort oder
// Schlüssel zu wählen. Sie sind seine eigenen Angaben aus seiner eigenen Anfrage, und sie
// sind über die AAD gebunden: wer eine davon ändert, bekommt einen GCM-Fehlschlag.
// Der Eintrag steht darum unten in NUR_CHIFFRAT und die Zahl geht 16 → 15 zurück.
// DIE UMSTELLUNG GEHÖRT IN DENSELBEN ZUG wie der Bau (Nachtrag zu Auftrag 8, Punkt 2): ein
// Pfad, der als Klartext geführt wird und Chiffrat trägt, macht jede Prüfung darüber wertlos.
/* 15 → 14 am 21.08.2026: der Word-Export ist entfallen (Entscheidung 'Drei Zwecke, drei
   Ausgabewege'). Er war ein erlaubter Klartext-Pfad mit Two-Step-Auswahl; sein
   `dateiAusgeben`-Aufruf ist mit `flowDocxExport` fort. **Ein Pfad WENIGER ist hier nie
   ein Risiko** — die Probe wacht darüber, dass kein UNREGISTRIERTER dazukommt. Die Zahl
   wird darum nachgezogen und der Grund steht hier; wer sie erhöht, muss registrieren. */
// 14 → 15 am 27.08.2026 (Auftrag Erbschein-Vorbereitungsmodul, Zug 1b, Freigabe
// für die maschinenlesbare Zusatzausgabe): `flowExtractXml` — dieselbe Klasse
// wie S9-Dokument-Datei-Sichern (oben, 09.08.2026): die XML-Datei trägt AUSSCHLIESSLICH,
// was `extractData()` liest — dieselbe Datenquelle, dieselben Felder, die der
// PDF-Auszug desselben Moduls bereits im Klartext zeigt (Staatsangehörigkeit, Testament-Form,
// Familienstand, Namen aus Kinder/Erben/Bedachten-Listen). Kein Geheimnis, kein Schlüssel,
// keine Angabe, die die Bürgerin nicht ohnehin schon im Sektor selbst eingetragen und im
// Auszug-Overlay gesehen hat. Lokal erzeugt, geht nie automatisch hinaus (dateiAusgeben,
// kein Netzwerk-Aufruf) — dieselbe Feld-Grenze wie der bestehende PDF-Weg desselben Moduls.
// 15 → 16 am 14.09.2026 (Auftrag „Herausgabe-Vollständigkeit"): `anlassPdfAusgeben` — EIN
// neuer dateiAusgeben-Aufrufer, gemeinsam genutzt von flowAnlassExport UND
// flowZusammenstellungHerausgeben (beide oben bereits als erlaubt-Klartext registriert).
// Dieselbe Datenklasse, nur ein zweites Ausgabeformat (PDF statt JSON) DERSELBEN bereits
// geprüften Feld-Grenze (anlassPdfModell liest exakt datensatz.felder, keine zusätzlichen
// Felder) — kein neues Geheimnis, kein neuer Schlüssel, keine neue Feld-Grenze.
// 16 → 17 am 16.09.2026 (MyTerms v1-Schnitt, Teil D): `_vereinbarungAngebotSichern` — das Angebot an eine
// Stelle vor der Weitergabe. Es trägt AUSSCHLIESSLICH Kennungen, https-Quellen und Prüfsummen der von der
// Person festgelegten Bedingungen plus die Kennung des Übergabe-Eintrags — kein einziges Depot-Feld,
// kein Geheimnis, kein Schlüssel (belegt: tests/vereinbarung-angebot-antwort.test.js, „kein Depot-Inhalt").
// 17 → 18 am 16.09.2026 (MyTerms v1-Schnitt, Teil C): `_vereinbarungBegleitdateiSichern` — die Vereinbarung
// als Begleitdatei zum Auszug. Dieselbe Klasse wie das Angebot darüber: Kennungen, Quellen, Prüfsummen, Stand,
// Name der annehmenden Stelle — kein Depot-Feld (belegt: tests/vereinbarung-bedingung-reist-mit.test.js).
// 18 → 19 am 28.09.2026 (U2-ADR-444): `flowMappeVerwahrungHerunterladen` — das Original mit Verwahrungsnachweis.
// Das Original steht byte-gleich darin wie beim bestehenden Original-Download; dazu kommen allein Name, Geschlecht
// und Geburtsdatum der Person (derselbe Patient wie im FHIR-IPS-Auszug) und die Provenance. Kein Geheimnis, kein
// Schlüssel, keine neue Feld-Grenze. Eine Weitergabe: der Weg läuft durch `mitVereinbarung` (MyTerms Teil D).
// U2-ADR-468 (01.10.2026, v863): die ISiK-Ausgabe für das Krankenhaus (flowFormatBundleExport) — zwei DocumentReferences mit der
// Urschrift der Vollmacht und der IPS. Two-Step: das Tor (Erlaubnis der Anzeigetexte), die Freigabe der sensiblen Felder über die
// Übersicht des IPS-Exports, die Bestätigung der Urschrift und MyTerms Teil D (mitVereinbarung). Kein Geheimnis, kein Schlüssel.
// U2-ADR-471 (05.10.2026, TOP-Einzelwort mit vier Bedingungen): die KBV-PKA-Ausgabe für die Arztpraxis (flowDocumentSeriesExport) —
// ein DPE-Bundle je bevollmächtigter Person, eine Datei je Bundle, kein Sammel-Klartext. Two-Step wie flowFormatBundleExport: die
// Freigabe-Übersicht (sensible Angaben nicht vorgewählt), die Torgründe, MyTerms Teil D (mitVereinbarung) und vor dem Speichern
// der Hinweis „nicht verschlüsselt“ (klartextHinweisVorSpeichern). Kein Geheimnis, kein Schlüssel. Proben: tests/kbv-pka-vollmacht.test.js
// [PKA·Freigabe], [PKA·Klartext-Hinweis], [PKA·Klartext-Hinweis·Rot], [PKA·Ausgabeweg].
// 21 → 22 am 22.10.2026 (K18, Nachtrag U2-ADR-444): `flowPersonDocumentDownload` — der eingelesene EU-Laborbefund
// als neues Dokument der Person. Quelle ist allein das Original (byte-gleich als Binary daran, Einträge unverändert); kein
// Depot-Feld, kein Geheimnis, kein Schlüssel, keine neue Feld-Grenze. Eine Weitergabe: der Weg läuft durch `mitVereinbarung`.
// Probe: tests/eu-lab-dokument-der-person.test.js [EU-Lab·Person] „Quelle ist nur das Original“.
// 22 → 23 am 10.11.2026: `migrationFehlerBeschreibungSpeichern` — die Fehlerbeschreibung nach einem Migrationswurf. Sie trägt Fassung, Build, Schemanummern, Weg, Fehlerklasse und Funktionsnamen aus dem Stapel; kein Depot-Feld, kein Geheimnis, kein Schlüssel. Probe: die E2E-Strecke zum Hinweis nach dem Migrationswurf.
// 23 → 24 am 11.11.2026: `antwortKopiePdfAusgeben` — die Kopie der Person über ihre Antwort an eine Stelle. Sie trägt, was verschlüsselt hinausging,
// und bleibt bei der Person; die Stelle bekommt weiter nur die JWE. Der Name trägt das Datum, kein Aktenzeichen und keinen Zweck.
// 24 → 25 am 20.11.2026: `antwortPdfAusgeben` — die Antwort als PDF an die Stelle. Es trägt genau die Angaben der Antwort (ds.felder)
// und als Anhang den Klartext, der verschlüsselt hinausging; die Person wählt es ausdrücklich, die Wahl sagt „nicht verschlüsselt“.
// Probe: tests/mit-modul/antwort-sterbefall-pdf.test.js [Sterbefall-PDF·Anhang·Rot-Beweis], tests/anfrage-antwort-als-pdf.test.js.
// 25 → 26 am 27.11.2026 (U2-ADR-412, Patientenkurzakte auch als PDF; auf den Zug neu aufgesetzt, vorher 23 → 24 am 11.11.2026): `documentPdfOutput` — das PDF zum FHIR-IPS-Auszug, im selben
// Lauf wie die JSON-Datei. Dieselbe Feld-Grenze: das Modell liest allein das fertige Bündel (documentLinesModel), der Anhang ist dieses
// Bündel. Kein Geheimnis, kein Schlüssel, keine neue Feld-Grenze; eine Weitergabe über mitVereinbarung wie die JSON-Datei.
// Probe: tests/ips-pdf-zwilling.test.js.
// 26 → 28 am 28.11.2026 (Gesprächsblatt auf allen drei Wegen): `questionSheetHandOut` (der FHIR R4 Questionnaire) und
// `questionSheetPdf` (das PDF, der Questionnaire als Anhang). Dieselbe Feld-Grenze wie das gedruckte Blatt: beide lesen allein
// das Modell (questionSheetModel), eine sensible Angabe nur mit Freigabe für dieses Blatt. Kein Geheimnis, kein Schlüssel; eine
// Weitergabe über mitVereinbarung wie der Druck. Probe: tests/gespraechsblatt-drei-wege.test.js.
// 28 → 29 am 28.11.2026 (Widerruf auf allen drei Wegen, Wort der Abstimmung „Widerruf-Datensatz“): `uebergabeWiderrufHerausgeben` gibt
// den Einwilligungs-Datensatz (JSON-LD nach dem W3C-DPV-Leitfaden zu ISO/IEC TS 27560) als Datei aus; das PDF blieb ein Aufrufer
// (`uebergabeWiderrufPdfErzeugen`, der Weg „Als PDF“). Dieselben Angaben wie der bisherige Beleg: Empfänger, Zweck, Umfang, Kennung, Zeitpunkte;
// kein Geheimnis, kein Schlüssel. Probe: tests/widerruf-drei-wege.test.js.
// 29 → 30 am 30.11.2026 (Kontakte und Termine auf allen drei Wegen, auf den Kopf neu aufgesetzt): `_formatPdfAusgeben` — das PDF eines
// Registry-Formats (vCard der Menschen, ICS), die fertige Datei byte-gleich als Anhang. Dieselbe Feld-Grenze wie die Datei: dieselbe
// Auswahl (ohne „Privat“-Kontakte), gerufen aus der Ausgabewahl von _formatExportDownload innerhalb von mitVereinbarung. Kein Geheimnis,
// kein Schlüssel. Probe: tests/format-pdf-vcard-ics.test.js [vCard·PDF·Rot-Beweis].
// 30 → 31 am 30.11.2026 (Inventur-Nachzug, auf den Kopf neu aufgesetzt): `flowSituationJson` — das Situationsblatt als eigene Datei. Inhalt wie das PDF daneben (situationModell: sensible Felder nur mit
// Freigabe), unter derselben Vereinbarung `situation-pdf` und mit derselben Nachfrage; der Name trägt Titel und Datum, keinen Namen.
// 31 → 33 am 30.11.2026 (Notfall-Ausgabe auf allen drei Wegen): `flowCardHandOut` mit zwei Aufrufen — das FHIR-IPS der Notfallkarte
// (notfallIpsBundle) und die vCard 4.0 der Notfallkontakte. Dieselbe Feld-Grenze wie die Karte: das IPS trägt allein die Zeilen von
// cardModel (Schalter der Person, Vorgabe, Rücknahme), die vCard allein die Kontakte, die der offene QR schon zeigt. Kein Geheimnis,
// kein Schlüssel; lokal erzeugt, geht nie automatisch hinaus. Probe: tests/notfall-ausgabe-drei-wege.test.js und die Probe zur benannten Person der Organspende.
// 33 → 34 am 18.12.2026 (Plan aus einem Format-Modul): `flowPlanAusFormatModulAusgeben` — das PDF des Plans, je Seite das XML des
// Moduls als Anhang und als Code. Dieselbe Feld-Grenze wie das PDF eines Bereichs: die Vorlage liest allein bereichAusgabe (ohne Kennung,
// eine sensible Angabe nur mit Freigabe), gerufen innerhalb von mitVereinbarung, danach die Nachfrage. Kein Geheimnis, kein Schlüssel.
// Probe: tests/plan-ausgabe-blatt.test.js [Plan·PDF].
// 34 → 35 am 18.12.2026 (L9, Wort der Gegenlesung): `empfaengerPdfHerausgeben` — der Ausschnitt eines Empfängerkreises als PDF neben
// der Empfängerdatei (JWE). Dieselbe Feld-Grenze wie die Datei: das Modell liest allein empfaengerZuschnittModell(kreis), der Anhang ist
// dieser Zuschnitt. Ausdrücklich gewählt, am selben Rechteweg (vereinbarungFreigabeHolen, Vermerk); der Knopf zeigt das offene Schloss, der
// Satz an der Wahl sagt „nicht verschlüsselt“ (wie L8). Kein Passwort, keine Kennung der Datei. Probe: tests/empfaenger-datei-jwe.test.js [Empfänger-JWE·PDF].
const ERLAUBTE_KLARTEXT_ANZAHL = 35;

test('[Klausel] Bindung an ' + ADR + ' über das Fundament', () => {
  bindungPruefen(ADR, HERKUNFT, PRUEFUNGEN, __filename);
});

/* ── Die Diskriminante (eine Stelle, von Wächter UND Negativprobe genutzt) ──
   Nur echte Aufrufe: `dateiAusgeben(` OHNE Leerzeichen vor der Klammer (der Prosa-Kommentar
   „dateiAusgeben (Share/Download)" trägt ein Leerzeichen und zählt nicht); minus die Definition.
   Feuerbarkeit bewiesen (25.07., Sweep-Nachtrag) — paarweise: Aufrufer rein → Zahl steigt,
   raus → wieder Ausgangszahl. */
function aufruferZahl(src) {
  return (src.match(/dateiAusgeben\(/g) || []).length
       - (src.match(/function\s+dateiAusgeben\(/g) || []).length;
}

// Jeder Ausgabepfad steht im Kern. Eine Quelldatei (crypto/, formats/ …) ruft dateiAusgeben nicht; ein Aufruf dort wird mit der Datei genannt.
const { sourceTexts, textsWithPlanted } = require('./helfer/source-functions.js');
const ausgeberInQuelldateien = (texte) => Object.entries(texte).map(([datei, text]) => [datei, aufruferZahl(text)]).filter(([, n]) => n !== 0);

test('b16-113-kein-unregistrierter-klartext-ausgeber: jeder dateiAusgeben-Aufrufer ist registriert (erlaubt-Klartext oder nur-Chiffrat)', () => {
  const src = fs.readFileSync(HTML, 'utf8');
  const aufrufe = aufruferZahl(src);
  // Die drei Nur-Chiffrat-Pfade müssen (per distinktivem Marker) vorhanden sein — sonst wurde ein
  // Chiffrat-Pfad entfernt/ersetzt, während die Zahl gleich bleibt.
  for (const c of NUR_CHIFFRAT) {
    assert.ok(src.includes(c.marker), 'Nur-Chiffrat-Pfad nicht mehr auffindbar: ' + c.pfad + ' (Marker ' + c.marker + ')');
  }
  const erwartet = NUR_CHIFFRAT.length + ERLAUBTE_KLARTEXT_ANZAHL;
  assert.equal(aufrufe, erwartet,
    'Anzahl dateiAusgeben-Aufrufer (' + aufrufe + ') ≠ Registry (' + erwartet + '): ein NEUER Ausgabepfad ist '
    + 'nicht klassifiziert. Vor der Freigabe als erlaubt-Klartext (mit Feld-Grenze/Two-Step) ODER nur-Chiffrat '
    + 'registrieren — B16-113 / U2-ADR-097 §5.');
});

test('[Quelldateien] kein dateiAusgeben-Aufrufer steht in einer Quelldatei; ein gepflanzter wird mit der Datei genannt', () => {
  assert.deepEqual(ausgeberInQuelldateien(sourceTexts()), [], 'ein Ausgabepfad in einer Quelldatei ist nicht klassifiziert');
  const mit = textsWithPlanted('formats/icalendar.js', "async function added(dateiAusgeben, b) { return dateiAusgeben(b, 'x.txt', 'text/plain'); }");
  assert.deepEqual(ausgeberInQuelldateien(mit), [['formats/icalendar.js', 1]]);
});

test('[Negativprobe] b16-113 feuert auf die Mutation — und nur auf sie (rot ⇄ grün)', () => {
  const src = fs.readFileSync(HTML, 'utf8');
  const ist = aufruferZahl(src);
  const erwartet = NUR_CHIFFRAT.length + ERLAUBTE_KLARTEXT_ANZAHL;
  assert.equal(ist, erwartet, 'Ausgangslage weicht ab — die Probe misst gegen den falschen Stand');

  // (1) Einen NEUEN, unregistrierten Ausgabepfad einspeisen → die Zahl muss steigen (Wächter rot).
  const mutiert = src + '\n  async function neuerExport(b) { return dateiAusgeben(b, "x.txt", "text/plain"); }\n';
  assert.equal(aufruferZahl(mutiert), ist + 1,
    'Wächter blind: ein neuer dateiAusgeben-Aufrufer wurde NICHT mitgezählt');

  // (2) Mutation RAUS → wieder die Ausgangszahl (isoliert die Diskriminante).
  assert.equal(aufruferZahl(src), ist, 'nach Rücknahme der Mutation nicht wieder die Ausgangszahl');

  // Gegenrichtung: der Prosa-Kommentar mit Leerzeichen darf NICHT mitzählen.
  assert.equal(aufruferZahl(src + '\n// dateiAusgeben (Share/Download) erklärt nur\n'), ist,
    'Kommentar-Form „dateiAusgeben (" wird fälschlich als Aufruf gezählt');
});
