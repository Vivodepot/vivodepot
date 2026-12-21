'use strict';
/* ═══════════════════════════════════════════════════════
   Ausgabewege ↔ Proben am erzeugten Artefakt (AUS1, 19.09.2026)
   ───────────────────────────────────────────────────────
   Das INVENTAR der Wege steht in tools/lib/ausgabewege-einordnung.js (jede Stelle im Kern, an der etwas
   das Gerät verlassen kann; Wächter tools/ausgabewege-pruefen.js). Diese Datei bindet jeden Weg an seine
   PROBE AM ARTEFAKT: eine Probe, die die herausgegebene Datei/das Blatt liest — mit einem Fremdwerkzeug
   oder einer Struktur- und Inhaltsprüfung gegen das Depot —, nicht bloß „die Funktion läuft".

   Je Weg GENAU EINES von:
     proben: [{ datei, titel }]   Test und Titelanfang (der Wächter findet den Titel im Quelltext der Datei)
     luecke: 'Grund'              benannt, gezählt, darf nur sinken (Deckel im Wächter)
   und immer `fremd`: womit das Artefakt gelesen wird („poppler", „xmllint", „vcard-parser + ical.js",
   „eigener Umschlag-Rundlauf" …) — oder warum kein Fremdwerkzeug existiert.

   Für die Registry-Formate (EXPORT_FORMATE) steht die Bindung unten in FORMATE.
   ═══════════════════════════════════════════════════════ */
const PDF = 'tests/ausgabewege-artefakte-pdf.test.js';
const DATEI = 'tests/ausgabewege-artefakte-dateien.test.js';

const WEGE = Object.freeze({
  flowVollDepotPdf: { fremd: 'poppler (pdfinfo, pdftotext)', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·flowVollDepotPdf]' }] },
  flowPlanAusFormatModulAusgeben: { fremd: 'pdfAnhaengeLesen (Anhänge des PDF), Data-Matrix-Leser des Auszugs', proben: [{ datei: 'tests/plan-ausgabe-blatt.test.js', titel: '[Plan·PDF]' }, { datei: 'tests/datamatrix-schreiben.test.js', titel: '[DM·Schreiben·Rundweg]' }] },
  flowBereichPdf: { fremd: 'poppler (pdfinfo, pdftotext)', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·flowBereichPdf]' }] },
  antwortKopiePdfAusgeben: { fremd: 'poppler (pdftotext); der Anhang, gelesen mit tools/pdf-anhang-datenfassung-lesen.js', proben: [{ datei: 'tests/anfrage-antwort-kopie-pdf.test.js', titel: '[L8·Kopie]' }, { datei: 'tests/anfrage-antwort-kopie-pdf.test.js', titel: '[L8·Anhang]' }] },
  flowSituationJson: { fremd: 'JSON.parse der Datei; der Anhang des PDF, gelesen mit tools/pdf-anhang-datenfassung-lesen.js', proben: [{ datei: 'tests/situation-json.test.js', titel: '[L6·Datei]' }, { datei: 'tests/situation-json.test.js', titel: '[L6·Gleich]' }] },
  flowSituationPdf: { fremd: 'poppler (pdfinfo, pdftotext)', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·flowSituationPdf]' }] },
  flowNotfallkartePdf: { fremd: 'poppler (pdfinfo, pdftotext)', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·flowNotfallkartePdf]' }] },
  flowNotfallAusgeben: { fremd: 'JSON-Parser (FHIR IPS der Kartenfelder), der PDF-Anhang gelesen über dasselbe Bündel, vCard-Text der Kontakte', proben: [{ datei: 'tests/notfall-ausgabe-drei-wege.test.js', titel: '[Notfall-Ausgabe·(a)] die Datei trägt genau die Angaben der Karte' }, { datei: 'tests/notfall-ausgabe-drei-wege.test.js', titel: '[Notfall-Ausgabe·(a)] das PDF trägt dasselbe Notfall-IPS als Anhang' }, { datei: 'tests/notfall-ausgabe-drei-wege.test.js', titel: '[Notfall-Ausgabe·(b)] der QR bleibt die vCard der Kontakte' }] },
  flowDokumentDateiSichern: { fremd: 'poppler (pdfinfo, pdftotext)', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·flowDokumentDateiSichern]' }] },
  anlassPdfAusgeben: { fremd: 'poppler (pdfinfo, pdftotext)', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·anlassPdfAusgeben]' }] },
  uebergabeWiderrufPdfErzeugen: { fremd: 'poppler (pdfinfo, pdftotext, pdfimages für den QR)', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·uebergabeWiderrufPdfErzeugen]' }, { datei: 'tests/widerruf-drei-wege.test.js', titel: '[Widerruf · PDF]' }] },
  uebergabeWiderrufHerausgeben: { fremd: 'JSON-Parser, Felder des W3C-DPV-Leitfadens zu ISO/IEC TS 27560', proben: [{ datei: 'tests/widerruf-drei-wege.test.js', titel: '[Widerruf · Datei]' }, { datei: 'tests/widerruf-drei-wege.test.js', titel: '[Widerruf · drei Wege]' }] },
  flowAnlassExport: { fremd: 'JSON-Parser (die Datei), poppler (das PDF daneben)', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·anlassPdfAusgeben]' }] },
  _formatExportDownload: { fremd: 'siehe FORMATE je Format (JSON-Parser, xmllint/vcard-parser/ical.js je nach Art)', proben: [{ datei: DATEI, titel: '[Ausgabeweg·Datei·_formatExportDownload]' }] },
  flowGesundheitFhirExport: { fremd: 'JSON-Parser + Verweis-Auflösung; HL7-Validator in tests/konformitaet/externe-validatoren.mjs', proben: [{ datei: DATEI, titel: '[Ausgabeweg·Datei·flowGesundheitFhirExport]' }] },
  ipsPdfAusgeben: { fremd: 'poppler (pdfinfo, pdftotext); der Anhang mit tools/pdf-anhang-datenfassung-lesen.js', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·ipsPdfAusgeben]' }] },
  flowGespraechsblatt: { fremd: 'HTML-Text des Blatts (gespraechsblattHTML), den der Browser druckt', proben: [{ datei: 'tests/eintrag-fragen.test.js', titel: '[Fragen·c] das Blatt für Adressat A trägt keine Frage an Adressat B' }] },
  gespraechsblattHerausgeben: { fremd: 'JSON-Parser, Regel que-1 des FHIR R4 Questionnaire', proben: [{ datei: 'tests/gespraechsblatt-drei-wege.test.js', titel: '[Gesprächsblatt · Datei] ein FHIR R4 Questionnaire mit den offenen Fragen und den Angaben, ohne leere Gruppe, ohne IBAN' }] },
  gespraechsblattPdfAusgeben: { fremd: 'der Anhang mit tools/pdf-anhang-datenfassung-lesen.js', proben: [{ datei: 'tests/gespraechsblatt-drei-wege.test.js', titel: '[Gesprächsblatt · PDF] das PDF trägt als ersten Anhang die Antwort zum Questionnaire der Datei, ohne IBAN' }] },
  flowErbscheinXmlSichern: { fremd: 'xmllint (Wohlgeformtheit, Wurzel)', proben: [{ datei: DATEI, titel: '[Ausgabeweg·Datei·flowErbscheinXmlSichern]' }] },
  notfallblattOeffnen: { fremd: 'keiner (HTML-Druckblatt, Struktur- und Geheimnisprüfung)', proben: [{ datei: DATEI, titel: '[Ausgabeweg·Druck·notfallblattOeffnen]' }] },
  _codeblattOeffnen: { fremd: 'keiner (HTML-Druckblatt, Struktur- und Geheimnisprüfung)', proben: [{ datei: DATEI, titel: '[Ausgabeweg·Druck·_codeblattOeffnen]' }] },
  dokumentOeffnen: { fremd: 'keiner (HTML-Druckansicht; der Wortlaut einer erfundenen, signierten Vorlage steht im erzeugten Blatt)', proben: [{ datei: 'tests/k9-fremde-vorlage-dokument.test.js', titel: '[K9·Regel18] Vorlage MIT gültiger Signatur → dokumentHTML erzeugt ein Blatt' }] },
  _shlDialogZeigen: { fremd: 'eigener Rundlauf: JWE (dir/A256GCM) wird entschlüsselt und ist byte-gleich zum Original', proben: [{ datei: 'tests/shl-provider.test.js', titel: '[U2-ADR-047] JWE round-trip' }] },
  _shlLinkKopierenUndQr: { fremd: 'derselbe Link wie im Dialog; der Link trägt genau die Bytes der Datei, entschlüsselt byte-gleich', proben: [{ datei: 'tests/link-senden-auszug.test.js', titel: '[Link senden·Auszug] eine JSON-Datei: als Binary mit contentType' }] },
  _eudiwAusgeben: { fremd: 'eigener Rundlauf: SD-JWT-VC-Disclosures dekodieren, Digests gegen Referenz-SHA-256', proben: [{ datei: 'tests/eudiw-uebergabe.test.js', titel: '4) Disclosures dekodieren' }] },
  _anfrageAntwortSchreiben: { fremd: 'die Lese-App entschlüsselt (Umschlag-Rundlauf, Einmalpasswort und Schlüsselpaar)', proben: [{ datei: 'tests/kette-08-der-rueckweg.test.js', titel: '[Kette 08 · Zug 1 · tragend] Einmalpasswort' }] },
  // G2 (TOR-IN-DER-DEFINITION, 26.09.2026): die drei Wege, die mit QR-Code als Senke ins Inventar kamen.
  _empfaengerQrErgebnisModal: { fremd: 'eigener Rundlauf: die Lese-App entschlüsselt die Nutzlast der URL mit dem Passwort', proben: [{ datei: 'tests/empfaenger-qr-uebergabe.test.js', titel: '[QR-Empfang] Lese-App entschlüsselt dieselbe Nutzlast' }] },
  flowNotfallQR: { fremd: 'keiner (vCard-Text; Inhaltsprüfung: ein Block, FN, TEL je Kontakt, kein NOTE und kein Gesundheitsdatum)', proben: [{ datei: 'tests/export-qr.test.js', titel: '5) QR-vCard: EIN Block' }] },
  _vereinbarungAngebotZeigen: { fremd: 'keiner (eigenes Text-Format; derselbe Text wie _vereinbarungAngebotSichern)', proben: [{ datei: 'tests/vereinbarung-angebot-antwort.test.js', titel: '[Angebot] Text-Hin-und-Rückweg' }] },
  empfaengerDateiHerausgeben: { fremd: 'zweite Umsetzung mit node:crypto (RFC 7518 §4.8 und §5.3): öffnet die JWE des Kerns, schreibt eine, die der Kern öffnet; dazu der Rundlauf beim Empfänger', proben: [{ datei: 'tests/empfaenger-datei-jwe.test.js', titel: '[Empfänger-JWE·Zweite Umsetzung]' }, { datei: 'tests/empfaengerkreise-fach-in-der-datei.test.js', titel: '[Fach·Datei] ein Empfänger öffnet DIE DATEI' }] },
  empfaengerPdfHerausgeben: { fremd: 'keiner (PDF des Zuschnitts; das Modell liest allein empfaengerZuschnittModell)', proben: [{ datei: 'tests/empfaenger-datei-jwe.test.js', titel: '[Empfänger-JWE·PDF·Modell]' }] },
  blackboxHerunterladen: { fremd: 'eigener Rundlauf: die Datei öffnet mit dem Passwort der Inhaberin, ohne Sub-Schlüssel', proben: [{ datei: 'tests/blackbox-export.test.js', titel: '[Klasse-A] Empfänger-Roundtrip' }] },
  _depotBlobSpeichern: { fremd: 'eigener Rundlauf: verschlüsseln, entschlüsseln, vollständiges Depot; Magic-Kopf und nur Chiffrat an der geschriebenen Datei', proben: [{ datei: 'tests/golden-master-ausgabewege.test.js', titel: '[Golden-Master · Vorpruefung] der Datei-Rundlauf' }, { datei: DATEI, titel: '[Ausgabeweg·Datei·_dateizielFuerAnlegenSichern]' }] },
  flowIsikExport: { fremd: 'HL7-FHIR-Validator gegen ISiK 6.0.0 mit den amtlichen Texten zur Laufzeit (tools/isik-validieren.js, Sammelaufruf in tests/konformitaet/externe-validatoren.mjs); die Probe hält das Tor und dass ohne Erlaubnis nie eine Datei entsteht', proben: [{ datei: 'tests/isik-dokumente.test.js', titel: '[ISiK·Tor] ohne eingelesene KDL' }] },
  flowKbvPkaExport: { fremd: 'HL7-FHIR-Validator gegen kbv.mio.patientenkurzakte#1.0.0 (tools/kbv-pka-validieren.js, Sammelaufruf in tests/konformitaet/externe-validatoren.mjs); die Probe hält eine Datei je Bundle und keine bei geschlossenem Tor', proben: [{ datei: 'tests/kbv-pka-vollmacht.test.js', titel: '[PKA·Ausgabeweg] eine Datei je Bundle' }] },
  flowMappeVerwahrungHerunterladen: { fremd: 'HL7-FHIR-Validator (tests/konformitaet/externe-validatoren.mjs, gültig und ein kaputtes Gegenstück); das Original byte-gleich (SHA-256) im Binary', proben: [{ datei: 'tests/verwahrungsnachweis-huelle.test.js', titel: '[Verwahrung·Hülle] Laborbefund und Entlassbrief' }] },
  flowMappeEuLabDerPersonHerunterladen: { fremd: 'HL7-FHIR-Validator gegen Bundle-eu-lab 2.0.0 (tests/konformitaet/externe-validatoren.mjs, gültig und ein kaputtes Gegenstück); das Original byte-gleich (SHA-256) im Anhang', proben: [{ datei: 'tests/eu-lab-dokument-der-person.test.js', titel: '[EU-Lab·Person] neues Dokument, Original byte-gleich im Anhang' }] },
  flowMappeOriginalHerunterladen: { fremd: 'Byte-Vergleich (SHA-256) gegen die Originaldatei', proben: [{ datei: 'tests/original-byte-treu-bom.test.js', titel: '[U2-ADR-233] BOM-behaftete eu-lab-Datei: Original-Download' }] },
  _vereinbarungAngebotSichern: { fremd: 'keiner (eigenes Text-Format; Inhaltsprüfung: nur Kennungen, Quellen, Prüfsummen)', proben: [{ datei: 'tests/vereinbarung-angebot-antwort.test.js', titel: '[Angebot] Text-Hin-und-Rückweg' }] },
  _vereinbarungBegleitdateiSichern: { fremd: 'keiner (eigenes Format; Prüfsumme gegen das Protokoll, kein Depot-Feld)', proben: [{ datei: 'tests/vereinbarung-bedingung-reist-mit.test.js', titel: '[Begleitdaten] dieselbe Prüfsumme' }] },
  _dateizielFuerAnlegenSichern: { fremd: 'eigener Rundlauf: die geschriebene Datei wird mit dem Passwort geöffnet (Magic-Kopf, nur Chiffrat, falsches Passwort scheitert)', proben: [{ datei: DATEI, titel: '[Ausgabeweg·Datei·_dateizielFuerAnlegenSichern]' }] },
  migrationFehlerBeschreibungSpeichern: { fremd: 'JSON.parse der gespeicherten Datei: nur die bekannten Felder, kein Inhalt aus dem Depot', proben: [{ datei: 'tests/migration-fehlerbeschreibung.test.js', titel: '[A6·Fehlerbeschreibung·Felder]' }] },
  _subSelbstDateiSichern: { fremd: 'eigener Rundlauf: die Datei öffnet mit dem (neuen) Passwort; unverändert bzw. neu verschlüsselt; nur Chiffrat', proben: [{ datei: DATEI, titel: '[Ausgabeweg·Datei·_subSelbstDateiSichern]' }] },
  _kindDateiOrtWaehlen: { fremd: 'eigener Rundlauf: die Kind-Datei öffnet in einem Kern ohne Sitzung der Eltern mit dem Passwort der vertretenen Person; der Umschlag verbatim, nur Chiffrat', proben: [{ datei: 'tests/kind-datei-uebernahme.test.js', titel: '[Kind-Datei·1] einmal eingerichtet, öffnet das Kind die Datei allein als eigenes Depot' }] },
  flowMappeEigenesHerunterladen: { fremd: 'Byte-Vergleich gegen die hochgeladene Datei', proben: [{ datei: DATEI, titel: '[Ausgabeweg·Datei·flowMappeEigenesHerunterladen]' }] },
  flowZusammenstellungHerausgeben: { fremd: 'JSON-Parser (die Datei) + poppler (das PDF daneben)', proben: [{ datei: PDF, titel: '[Ausgabeweg·PDF·flowZusammenstellungHerausgeben]' }] },
});

/* Die Registry-Formate (EXPORT_FORMATE): die Probe am Inhalt jedes Formats, plus wie es gelesen wird. */
const FORMAT_DATEI = 'tests/ausgabewege-artefakte.test.js';
const FORMATE = Object.freeze({
  'fhir-ips': { fremd: 'JSON-Parser + Verweis-Auflösung; HL7-Validator (tests/konformitaet/externe-validatoren.mjs)', titel: '[Ausgabeweg·Format·fhir-ips]' },
  'isik': { fremd: 'JSON-Parser; HL7-Validator gegen ISiK 6.0.0 mit den amtlichen Texten zur Laufzeit (tools/isik-validieren.js, tests/konformitaet/externe-validatoren.mjs)', titel: '[Ausgabeweg·Format·isik]' },
  'kbv-pka': { fremd: 'JSON-Parser; HL7-Validator gegen kbv.mio.patientenkurzakte#1.0.0 (tools/kbv-pka-validieren.js)', titel: '[Ausgabeweg·Format·kbv-pka]' },
  'sd-jwt-vc-identitaet': { fremd: 'JSON-Parser; Struktur (vct/iss/iat/claims)', titel: '[Ausgabeweg·Format·sd-jwt-vc-identitaet]' },
  'sd-jwt-vc-finanzen': { fremd: 'JSON-Parser; _sd_felder gegen claims', titel: '[Ausgabeweg·Format·sd-jwt-vc-finanzen]' },
  'sd-jwt-vc-sozialversicherung': { fremd: 'JSON-Parser; mit/ohne Freigabe', titel: '[Ausgabeweg·Format·sd-jwt-vc-sozialversicherung]' },
  'xoev-verwaltung': { fremd: 'JSON-Parser (das Format ist JSON, kein XML)', titel: '[Ausgabeweg·Format·xoev-verwaltung]' },
  'fim-json': { fremd: 'JSON-Parser', titel: '[Ausgabeweg·Format·fim-json]' },
  'bildungsangaben': { fremd: 'JSON-Parser', titel: '[Ausgabeweg·Format·bildungsangaben]' },
  'vcard-identitaet': { fremd: 'vcard-parser (tests/mit-modul/ausgaenge-fremdparser-pruefen.test.js) + RFC-6350-Struktur', titel: '[Ausgabeweg·Format·vcard-identitaet]' },
  'vcard-menschen': { fremd: 'vcard-parser (tests/mit-modul/ausgaenge-fremdparser-pruefen.test.js) + Karten je Person', titel: '[Ausgabeweg·Format·vcard-menschen]' },
  'ics-vorsorge': { fremd: 'ical.js (tests/mit-modul/ausgaenge-fremdparser-pruefen.test.js) + RFC-5545-Struktur', titel: '[Ausgabeweg·Format·ics-vorsorge]' },
  'fhir-messwerte': { fremd: 'JSON-Parser + Verweis-Auflösung; Elemente der R4-Observation (tests/messwerte-ausgabe.test.js)', titel: '[Ausgabeweg·Format·fhir-messwerte]' },
});

module.exports = { WEGE, FORMATE, FORMAT_DATEI };
