'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Lade-Hilfe für vivodepot-studio.html (Komponente 4)
   ────────────────────────────────────────────────────────────────────────
   Analog zu load-issuer.js / load-kern.js: extrahiert die beiden <script>-
   Blöcke des Generators (Script 1 = VdCrypto-Block byte-identisch zum Kern;
   Script 2 = gemeinsamer JWS-Block + Submission-Schema + Validator +
   Generator-Logik + DOM-Schicht) und lädt sie in einen Node-Kontext mit echtem
   WebCrypto und einem DOM-Stub. Die HTML wird NUR GELESEN; der Export-Hook
   wird an die im Speicher zusammengefügte Quelle gehängt, nie an die Datei.
   boot() läuft nicht (Stub-document.addEventListener ist no-op).
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { webcrypto } = crypto;
const { studioFertigen } = require('../tools/lib/studio-fertigen.js');

const REPO = path.join(__dirname, '..');
const GEN_PATH = process.env.GENERATOR_HTML_PATH
  ? path.resolve(process.env.GENERATOR_HTML_PATH)
  : path.join(REPO, 'vivodepot-studio.html');

// Erwarteter VdCrypto-Block-Hash (== Kern == Issuer == PORT-VERBATIM.js). Umbau „Englisch vor
// v1" (14.09.2026): zwei Kennung-Beispiele im Kopf-Kommentar mitgezogen, s. load-kern.js --
// per Block-Vertrag (tools/krypto-block-propagation-pruefen.js) auf ALLE Träger (auch Issuer/
// Teiler) durchgezogen, nicht nur die vier Umbau-Dateien.
const BLOCK_HASH_ERWARTET = '4cd539cd564738e3f7d165235708bde0ea1253328fd5317e144a80b9a1d4fd98';

function extrahiereScripts(html) {
  const OPEN = '<script>', CLOSE = '</script>';
  const o1 = html.indexOf(OPEN), o1e = o1 + OPEN.length;
  const c1 = html.indexOf(CLOSE, o1e);
  const o2 = html.indexOf(OPEN, c1), o2e = o2 + OPEN.length;
  const c2 = html.indexOf(CLOSE, o2e);
  if (o1 < 0 || c1 < 0 || o2 < 0 || c2 < 0) throw new Error('Konnte die beiden <script>-Blöcke nicht finden.');
  return { script1: html.slice(o1e, c1), script2: html.slice(o2e, c2) };
}
function kryptoBlock(script1) { return script1.startsWith('\n') ? script1.slice(1) : script1; }
function sha256(s) { return crypto.createHash('sha256').update(s, 'utf8').digest('hex'); }

/* ── DOM-Stub (universelles Element via Proxy) — wie load-issuer.js ───────── */
function makeEl() {
  const store = { innerHTML: '', textContent: '', value: '', checked: false, className: '', files: [], hidden: false };
  let styleObj = null, classListObj = null;
  const noop = () => undefined;
  return new Proxy(store, {
    get(t, prop) {
      if (prop in t) return t[prop];
      if (prop === 'style') { if (!styleObj) styleObj = makeEl(); return styleObj; }
      if (prop === 'classList') {
        if (!classListObj) classListObj = { add: noop, remove: noop, toggle: noop, contains: () => false };
        return classListObj;
      }
      // Ein Stub-Element hat keine Kinder. Lieferte firstChild den Standard (eine Funktion, also wahr), liefe jedes
      // leeren() (`while (node.firstChild) …`) endlos — so hing eine Probe am 30.09.2026 drei Stunden bei 99 % CPU.
      if (prop === 'firstChild' || prop === 'lastChild') return null;
      if (prop === 'querySelector') return () => makeEl();
      if (prop === 'querySelectorAll') return () => [];
      if (prop === 'appendChild' || prop === 'removeChild') return (x) => x;
      if (prop === 'addEventListener' || prop === 'removeEventListener') return noop;
      if (prop === 'setProperty' || prop === 'removeProperty') return noop;
      if (prop === 'setAttribute' || prop === 'removeAttribute') return noop;
      if (prop === 'getAttribute') return () => null;
      if (prop === 'focus' || prop === 'click') return noop;
      return noop;
    },
    set(t, prop, val) { t[prop] = val; return true; },
  });
}
/* ── `getElementById` liefert `null`, wenn es die ID nicht gibt (A248, 16.08.2026) ──
   Dieselbe Schaerfung wie in `tests/load-kern.js`; die Begruendung steht dort
   ausfuehrlich. Kurz: ein Stub, der fuer JEDE ID ein Phantom liefert, macht jede
   Probe blind gegen die haeufigste DOM-Fehlerklasse, ohne dass eine davon rot wird.
   Die zwei Sentinel `__html`/`__body` bleiben ausgenommen — `documentElement` und
   `body` sind im Browser nie `null`, sie tragen nur kein id-Attribut. Genau dieser
   Punkt hat zwei fruehere Messungen (378 und 261 „blinde Proben") verdorben.
   Positivkontrolle 16.08.: Menge geleert → 0 Fehlschlaege. Die Proben dieses Harnischs schlagen KEIN Element ueber eine ID nach; die Schaerfung ist hier reine Vorsorge und aendert heute nichts. Das steht hier, damit die Null nicht als gemessene Deckung gelesen wird. */
const _VORHANDENE_IDS = new Set(
  (fs.readFileSync(GEN_PATH, 'utf8').match(/\sid="[A-Za-z0-9_-]+"/g) || [])
    .map((treffer) => treffer.slice(5, -1))
    .concat(['__html', '__body']));

function makeDocument() {
  const cache = new Map();
  const doc = {
    getElementById: (id) => {
      if (!cache.has(id)) {
        if (!_VORHANDENE_IDS.has(id)) return null;
        cache.set(id, makeEl());
      }
      return cache.get(id);
    },
    createElement: () => makeEl(),
    createTextNode: (t) => ({ nodeValue: t }),
    querySelector: () => makeEl(),
    querySelectorAll: () => [],
    addEventListener: () => {},
    get documentElement() { return doc.getElementById('__html'); },
    get body() { return doc.getElementById('__body'); },
  };
  return doc;
}

const EXPORT_HOOK = `
;globalThis.__GEN__ = {
  // Glied 10 (18.08.2026): der Textsatz erreicht auch dieses Werkzeug
  TEXTSATZ_SPRACHE_EINGEBAUT, TEXTSATZ_TEXTE_EINGEBAUT, TEXTSATZ_MARKUP_ORTE,
  textsatzModulPruefen, textsatzModulAnwenden, textsatzSpracheAktiv, textLesen,
  textsatzAufMarkupAnwenden,
  // Gemeinsamer JWS-Block
  JWS_TYP, JWS_ALG_PRIMAER, JWS_ALG_FALLBACK,
  _signJWS, _verifyJWS, _jwsImportSignKey, _jwsImportVerifyKey,
  _jwsAlgFuerKey, _jwsWebCryptoParams,
  _jwsB64uFromBytes, _jwsB64uToBytes, _jwsB64uFromString, _jwsB64uToString,
  // Schema + Validator (geteilt mit VC-Issuer)
  SUBMISSION_SCHEMA, _validateSchema,
  // Kette, Auftrag 7, Zug 5 (20.08.2026) — die zweite Ausgabeart: eine Anfrage
  ANFRAGE_SCHEMA, FELDKATALOG, anfrageFelderSuchen, anfrageFeldkatalogKennt,
  // A5 (20.08.2026): der erzeugte Torwaechter des Empfaengers und die Auskunft darueber.
  KERN_TORWAECHTER, fehlstellenAuskunft, fehlstellenSaetze,
  baueAnfrage, validiereAnfrage, pruefeAnfrage, baueAnfrageSigniert,
  anfrageAlsText, anfrageAlsLink, anfrageDateiname, ANFRAGE_LINK_ZIELE,
  anfrageStateLesen, anfrageRendern, anfrageTrefferRendern, anfrageGewaehltRendern, anfrageErzeugen,
  // Kette, Auftrag 8, Zug 1 (20.08.2026) — das Empfangs-Schlüsselpaar (ECDH P-256)
  erzeugeEmpfangsSchluesselpaar, anfrageSchluesselErzeugen, empfangDateiname, empfangAnfrageAbdruck, anfrageSchluesselBlockZeigen, anfrageSchluesselLaden,
  // Generator-Kern (DOM-frei)
  GENERATOR_WERKZEUG, GENERATOR_VERSION, BEREICHE, FELDTYPEN, FELDTYP_IDS,
  PRO_BEREICHE, FELD_ZIEL_BEREICHE,   // Nachtrag U2-ADR-289 (16.09.2026): Pro-Bereiche als benannte Feld-Ziele
  // Kennungs-Umbau (15.09.2026): alte Beschriftungen führen auf heutige Bereichs-IDs
  normBereich, bereichLabel, BEREICH_ALT_LABEL,
  // GEN1 (19.09.2026) — die Arbeitsfläche: Zweisprachigkeit, Rechtstexte, Modul-Kacheln
  meldungL, MELDUNG_MUSTER, FELD_MELDUNG_MUSTER, BEREICH_LABEL_SPRACHEN, RECHTSTEXTE, RECHT_REIHENFOLGE, rechtstextWortlaut, rechtstextSprachen, textIn, MODUL_KACHELN, MODUL_GRUPPEN, katalogLabel,
  spracheFuerProbeSetzen: (s) => { LANG = s; },
  // Studio-Sprache aus den Modulen (02.12.2026): welche Sprachen, welche gilt, wie der Schalter aussieht
  SPRACH_KENNUNG, SITUATION_TITEL_QUELLE, situationLabel, spracheWaehlen, studioSprachen, studioSpracheAus, studioSpracheBestimmen,
  studioSprachKennung, oberflaechenSprache, sprachSchalterEintraege, markupTexteSetzen, get LANG() { return LANG; },
  // GEN1 (19.09.2026) — der Schlüssel-Tresor und der Zustand, gegen den seine Zusicherungen gemessen werden
  SCHLUESSEL_TRESOR, SCHLUESSEL_LIMIT_MS, SCHLUESSEL_KLICK_FRIST_MS, SCHLUESSEL_PASSWORT_MINDESTLAENGE,
  schuetzeSchluesselJwk, entschluesseleSchluesselJwk, istGeschuetzteSchluesseldatei, passwortAusFeldern,
  sicherungPruefen, aktualisiereSchluesselWeiter, einreichungFrei, ladePrivate, fsStandAktualisieren,
  schluesselErzeugen, schluesselDateiLaden, schluesselDateiNeuSpeichern, _istSignierSchluessel, STATE, submissionErzeugen, gen1Binden, EMPFANGS_TRESOR, entwurfBauen, signiereMitTresor, paletteEintraege,
  // GEN3 — Angehörigen-Blätter
  BLATT_ICONS, BLATT_MODULTYP, BLATT_FORMAT, blattNeu, blattModulBauen, blattModulPruefen, pruefeBlatt, baueBlattSigniert, blattDateiname, blattSonderzeiger, blattZeigerBekannt, blattErzeugen,
  STUDIO_RECHTSRAEUME, rechtsraumEintrag, rechtsraumAnzeige, rechtsformenFuer, rechtsformFuerArt, VD_CODE_LISTEN, BEREICH_CODESYSTEME, // Vor dem Studio ohne Inhalte (Wagen 1, 13.12.2026) waren die Beispiele Konstanten; Getter tragen beide Fassungen (Rot-Beweise laden ältere).
  get BEISPIEL_TEMPLATES() { return typeof beispielVorlagen === 'function' ? beispielVorlagen() : BEISPIEL_TEMPLATES; },
  get beispielVorlagen() { return typeof beispielVorlagen === 'function' ? beispielVorlagen : undefined; },
  get beispielKachelnBauen() { return typeof beispielKachelnBauen === 'function' ? beispielKachelnBauen : undefined; },
  get STUDIO_INHALT() { return typeof STUDIO_INHALT === 'undefined' ? undefined : STUDIO_INHALT; },
  codeSystemeFuerBereich, uuidV4, isoJetzt, slug, landKuerzel,
  erzeugeSchluesselpaarRoh, publicJwkFuerSubmission,
  // 16.10.2026 — die Antragsdatei des Herausgeber-Diensts mit Besitznachweis /2 (wortgleicher Block der gemeinsamen Rechenregeln)
  ANGABEN_KENNUNG, NACHWEIS_KENNUNG, FORM, FormFehler, kontoAus, angabenZeilen, nachweisZeilen, sha256Hex, istKalendertag,
  ANTRAGSDATEI_FORMAT, baueAntragsdatei, antragsdateiMitNachweis, antragsdateiErstellen, antragsdateiDateiname,
  modulAntragVorbereiten, modulAntragsdatei, modulAntragAusgeben,
  SCHLUESSEL_NACHWEIS_KNOPF, SCHLUESSEL_NACHWEIS_EINGABE,
  csvZuFelder, normalisiereFeld, baueAnbieter,
  // A351 (19.08.2026) — die Meldepflicht. Die Befund-Fassungen sind mit ausgegeben,
  // damit die Probe die MELDUNG prueft und nicht eine zweite, danebenlaufende Fassung
  // davon: NICHT_ABBILDBARE_EIGENSCHAFTEN ist der Gegenstand, nicht eine Kopie.
  // (Dieser Block steht IN einem Template-Literal — kein Backtick, kein Dollar.)
  normFeldtyp, normFeldtypBefund, normalisiereFeldBefund, parseCodeWerte, NICHT_ABBILDBARE_EIGENSCHAFTEN,
  felderAngleichungen, angleichSatz, FELD_BEKANNTE_SCHLUESSEL,
  // Befund TPLSLUG-LABEL (08.11.2026): die einmal vergebene feldKennung.
  feldKennungAusName, feldKennungVergeben,
  // Nachtrag 16.09.2026 (alle Feld-Eigenschaften): Kern-Liste plus benannte Eigene
  GENERATOR_EIGENE_FELD_SCHLUESSEL, FELD_NICHT_DURCHGEREICHT, FELD_OHNE_KERN_VERBRAUCHER, feldnameText,
  validiereStammdaten, pruefeKonformitaet, baueSubmission,
  validiereSubmission, submissionDateiname,
  // S4 (10.11.2026) — Dateinamen der Einreichung
  dateinameTeil, dateinameName, dateinameDatum, dateinameVorsatz, einrichtungsNameFuerDatei, sicherungDateiname, fertigDateienZeigen, fertigDateiListe, absendenMailtext,
  // Trust-1B Schritt 2a — Anbieter signiert das Template
  templateJwsErzeugen, baueSubmissionSigniert,
  // Schnitt 24.08.2026 (A523/Sammelvorlagen) — mehrere Vorlagen in einer Einreichung
  baueTemplateObjekt, VORLAGE_FORMAT_FASSUNG, VORLAGE_NUTZLAST_TYP, baueSammelSubmission, baueSammelSubmissionSigniert, einreichungNutzlast, rechtstextAngabe, rechtstextHash, _kanonisch, RECHTSTEXTE,
  // 1E Basistemplate-Treuhand-Signatur (U2-ADR-040)
  basistemplateTreuhandSignieren, _basisInhalt, _pubAusPriv,
  // Code-Review-Fund 27./28.08.2026: zentrale Sign-dann-selbst-verifizieren-Sequenz
  _modulJwsMitSelbstpruefung,
  // EINLASS_REGISTER-Ausbau, institutionsArt (27.08.2026) — dritte Ausgabeart
  INSTITUTION_ART_EINGEBAUT, institutionsArtModulPruefen,
  baueInstitutionsArtModul, pruefeInstitutionsArt, baueInstitutionsArtSigniert,
  institutionsArtAlsText, institutionsArtDateiname,
  institutionsArtStateLesen, institutionsArtZeilenRendern, institutionsArtErzeugen,
  // 22.09.2026 — achte Ausgabeart, Sprachmodul (textsatz): der Generator prüft und gibt aus
  sprachmodulPruefen, baueSprachmodulModul, pruefeSprachmodul, baueSprachmodulSigniert, sprachmodulAlsText, sprachmodulDateiname,
  sprachmodulBerichtRendern, sprachmodulErzeugen, SPRACHMODUL_GRENZE, STUDIO_TEXTE, T,
  _SPRACHMODUL_MAX_BYTES, _SPRACHMODUL_MAX_TIEFE, _SPRACHMODUL_TAG_ODER_REFERENZ, _SPRACHMODUL_SCHLUESSEL,
  // 07.12.2026 — Neue Sprache übersetzen: die Übersetzungsmaske der Sprachmodul-Kachel
  UEBERSETZUNG_SEITE, UEBERSETZUNG_ZWISCHENSTAND, UEBERSETZUNG, uebersetzungStart, uebersetzungSetzen, uebersetzungFortschritt,
  uebersetzungFunde, uebersetzungZeilen, uebersetzungModul, uebersetzungZwischenstand, uebersetzungLaden, xliffAusStand, standAusXliff,
  uebersetzungDateistamm, uebersetzungAusgeben, uebersetzungZeilenRendern,
  // 07.12.2026 — Haken beim Einreichen (eine Komponente für Beitrag und Einreichung)
  BEITRAG_HAKEN, BEITRAG_OBERFLAECHE, BEITRAG_FORMAT, BEITRAG_LIZENZTEXT, beitragHakenArten, beitragHakenErfuellt, beitragHakenWortlaut,
  beitragLizenzAngaben, beitragNameGueltig, beitragOrcidGueltig, beitragNennungZeile, beitragHuelle, einreichungVorlagenKennungen,
  // EINLASS_REGISTER-Ausbau, bereich (27.08.2026) — vierte Ausgabeart
  bereichsModulPruefen,
  baueBereichModul, pruefeBereich, baueBereichSigniert,
  bereichAlsText, bereichDateiname,
  bereichStateLesen, bereichZeilenRendern, bereichErzeugen,
  // Strang D (17.09.2026) — sechste Ausgabeart, wizard
  WIZARD_IDS_EINGEBAUT, wizardsModulPruefen,
  baueWizardModul, pruefeWizard, baueWizardSigniert,
  wizardAlsText, wizardDateiname,
  wizardStateLesen, wizardZeilenRendern, wizardErzeugen,
  // Strang D (17.09.2026) — siebte Ausgabeart, logikModul
  logikModulPruefen,
  baueLogikmodulModul, pruefeLogikmodul, baueLogikmodulSigniert,
  logikmodulAlsText, logikmodulDateiname,
  logikmodulStateLesen, logikmodulSektorOptionenRendern, logikmodulErzeugen,
  // EINLASS_REGISTER-Ausbau, rechtsraum (27.08.2026) — fünfte Ausgabeart
  RECHTSRAUM_TYPEN_BEKANNT, rechtsraumModulPruefen,
  baueRechtsraumModul, pruefeRechtsraum, baueRechtsraumSigniert,
  rechtsraumAlsText, rechtsraumDateiname,
  rechtsraumStateLesen, rechtsraumZeilenRendern, rechtsraumErzeugen,
  // EINLASS_REGISTER-Ausbau, format (27.08.2026) — fünfter Register-Typ
  FORMAT_LESER_BEKANNT, formatModulPruefen, KERN_FORMATPRUEFER,
  baueFormatModul, pruefeFormat, baueFormatSigniert,
  formatModulAlsText, formatModulDateiname,
  formatStateLesen, formatZeilenRendern, formatErzeugen,
  // EINLASS_REGISTER-Ausbau, branding (27.08.2026)
  brandingModulPruefen, baueBrandingModul, pruefeBranding, baueBrandingSigniert,
  brandingModulAlsText, brandingModulDateiname,
  brandingStateLesen, brandingErzeugen,
  // U2-ADR-409 Punkt 3/5 (13.09.2026) — eine fehlende Kennung vorschlagen
  _kennungNameSlug, baueKennungVorschlagPaket, kennungVorschlagAlsText, kennungVorschlagDateiname,
  kennungVorschlagMailtoText, kennungVorschlagMailtoLink, KENNUNG_VORSCHLAG_MAILTO_GRENZE,
  kvKennungAktuell, kvZeileHinzufuegen, kvZeilenRendern, kvVorschauAktualisieren, kennungVorschlagErzeugen,
  // MyTerms v1-Schnitt, Teil D (16.09.2026) — ein Angebot beantworten
  VEREINBARUNG_PRAEFIX, vereinbarungAusText, vereinbarungAlsText, vereinbarungAngebotAnzeigen, baueVereinbarungsAntwort, baueVereinbarungsAntwortSigniert,
  // U2-ADR-460 (v851) — kompakte Transportform und QR zum Kurzlink
  ANFRAGE_KOMPAKT_PRAEFIX, KURZLINK_MAX_ZEICHEN, anfrageKompakt, kurzlinkGueltig, kurzlinkQrDataUrl, anfrageQrTeilAnhaengen,
  // U2-ADR-460 Nachtrag (22.11.2026) — die Anfrage als QR-Serie, Zerleger aus dem Kern (Bereich QR-TEILE)
  KERN_QR_TEILE, anfrageQrSerie, anfrageQrTeilBild, anfrageAushangPdf, anfrageAushangModell,
  // E1 (05.10.2026) — Vorprüfung in Klartext
  STUDIO_EINLASS_PRUEFEN, einlassUrteil, einlassZeileText, vorabUrteilVorlage,
  // Start der einen Arbeitsfläche (14.11.2026): Angaben der Stelle und einfache Beispiele
  ASSISTENT, get ASSISTENT_BEISPIELE() { return typeof assistentBeispiele === 'function' ? assistentBeispiele() : ASSISTENT_BEISPIELE; }, ASSISTENT_REGISTER, beispielFelder, startBeispielLaden, startAngabenUebernehmen, feldAusBasisBauen, feldAusKatalog,
  vorhandenesRegisterfeld,
  // W1 (09.10.2026) — der Assistent Anfrage
  ANF_AS, get ANF_AS_BEISPIELE() { return typeof anfrageBeispiele === 'function' ? anfrageBeispiele() : ANF_AS_BEISPIELE; }, anfrageUmschlag, anfrageAssistentNeu, anfrageAssistentBeispiel, anfrageAssistentHinzu, anfrageAssistentState, anfrageAssistentLuecken,
  // W2 (09.10.2026) — Einmalpasswort und Brief
  EINMALPASSWORT_ZEICHEN, einmalpasswortErzeugen, anfrageBriefText, anfragePasswortZettel,
  // W4 (09.10.2026) — eingegangene Antworten öffnen
  antwortJweOeffnen, ANTWORT_JWE_MAX_ZEICHEN, antwortStudioModell, antwortFehlerText, antwortenOeffnen, antwortSignaturPruefen, _antwortErwartetAusKopf, antwortJweTraegtJws, antwortSignaturZeile, stellenKennung, _jwkThumbprint,
  // Antwort auf Klick speichern (27.11.2026): Datei im Standard, PDF, QR-Serie
  antwortQuestionnaireResponse, antwortQrSerie, antwortKarte,
  // Befund STUDIO-EMPFEHLUNG-OHNE-WEG (10.10.2026) — jede Meldung der Prüfung hat ein Ziel, Schritt 3 einen Knopf „Beheben“
  MELDUNG_ZIEL, meldungZiel, meldungBeheben, pruefZeile, STAMMDATEN_FEHLER_FELD,
  // Anordnung nach Bereichen (15.10.2026)
  FELD_BEREICH_REIHENFOLGE, feldKatalogIndex, feldRang, einordnungsIndex, felderNachBereichen, felderOrdnen, feldEinfuegen,
  // Studio auf dem Weg der Vorführung (14.10.2026): Zeichen als Vorschlag, Listen unter „Ausprobieren“, Kennungen eingeklappt, Erscheinungsbild-Satz
  anfrageVorgang, listeUnterfelder, paletteKennungKlein, modulOhneSchluesselSatz,
  paletteKennungenSetzen: (w) => { paletteKennungenZeigen = !!w; }, paletteKennungenAbWerk: () => paletteKennungenZeigen,
  feldUebernehmen, editorIndexSetzen: (i) => { editorIndex = i; },
  // Studio per Ziehen und Ablegen (12.11.2026)
  dndAblegen, verschiebe, loescheFeld, assistentFrageName,
  // Hauptweg der Anfrage mit dem Zertifikat der Stelle (18.10.2026): Ladeweg, Vorauswahl beim Erstellen, Bindung beim Öffnen.
  ANF_STELLE, zertifikatAusText, stelleZertifikatPruefen, anfrageAssistentHauptweg, anfrageAssistentWegZeigen, anfrageBriefTextOhnePasswort,
  verifiziereProviderCredential, schluesselAnfrageBindung,
  // Signierstelle unter v3 (12.12.2026, tests/signierstelle-v3.test.js)
  _signierstelleVermerkPruefen: (typeof _signierstelleVermerkPruefen !== 'undefined' ? _signierstelleVermerkPruefen : undefined),
  _cidSchluesselLesen: (typeof _cidSchluesselLesen !== 'undefined' ? _cidSchluesselLesen : undefined),
  // S-2 Bausteine nach Anlass (16.11.2026)
  STUDIO_GRUPPEN, studioGruppeVon, ANSCHRIFT_KENNUNGEN, FREIWILLIGE_KENNUNGEN, EIGENE_BAUSTEINE, anschriftEinfuegen, feldAusTyp, paletteZiehDaten,
};
`;

/* Die PDF-Bibliothek des Studios in einem eigenen Kontext, wie tests/pdf-namen-nicht-latein.test.js es für den Kern tut: der
   jsPDF-Block (@vd-lib name="jspdf") und danach der Block studio-pdf-schrift, der die Inter-Schnitte registriert. Je Quelltext
   einmal geladen. Fehlt der Block, ist window.jspdf undefined — wie im Browser ohne Bibliothek. */
const _JSPDF_CACHE = new Map();
function studioJsPdf(html) {
  if (_JSPDF_CACHE.has(html)) return _JSPDF_CACHE.get(html);
  let lib;
  const m = html.indexOf('@vd-lib name="jspdf"');
  if (m >= 0) {
    const auf = html.indexOf('<script>', m), zu = html.indexOf('</script>', auf);
    const fenster = { atob: (b) => Buffer.from(b, 'base64').toString('binary'), btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
      TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, console, navigator: { userAgent: 'node' }, document: undefined };
    fenster.window = fenster; fenster.self = fenster; fenster.globalThis = fenster;
    vm.runInNewContext(html.slice(auf + '<script>'.length, zu), fenster);
    const schrift = /<script id="studio-pdf-schrift">([\s\S]*?)<\/script>/.exec(html);
    if (schrift) vm.runInContext(schrift[1], fenster);
    lib = fenster.jspdf;
  }
  _JSPDF_CACHE.set(html, lib);
  return lib;
}

function ladeGenerator(optionen) {
  // `optionen.html`: ein Quelltext statt der Datei — für die Rot-Beweise (eine absichtlich verschlechterte Fassung).
  /* Das Studio wird gefertigt geladen (tools/lib/studio-fertigen.js): die Region STUDIO-INHALTE der Quelle ist leer, die Inhalte kommen
     aus den Modulen. Ein Quelltext mit gefüllter Region oder ohne sie (älterer Stand) geht unverändert durch. */
  const html = studioFertigen((optionen && typeof optionen.html === 'string') ? optionen.html : fs.readFileSync(GEN_PATH, 'utf8'),
    optionen && optionen.modulOrdner ? { modulOrdner: optionen.modulOrdner } : undefined);
  const { script1, script2 } = extrahiereScripts(html);

  const documentStub = makeDocument();
  // PBKDF2-Hülle wie in load-kern.js (Abschalten: echteIterationen oder VD_PBKDF2_ECHT=1); so öffnet das Studio Dateien eines gehüllten Kerns aus demselben Prozess.
  const studioCrypto = require('./lib/pbkdf2-testabsenkung.js').kernCrypto(optionen);
  const windowStub = { crypto: studioCrypto, addEventListener: () => {}, location: { href: '' }, scrollTo: () => {} };
  // Studio-Schritt 5 (12.11.2026): window.jspdf ist die echte Bibliothek des Studios (jsPDF-Block samt Block studio-pdf-schrift),
  // erst beim ersten Zugriff geladen — die übrigen Proben zahlen nichts dafür.
  Object.defineProperty(windowStub, 'jspdf', { configurable: true, enumerable: true, get: () => studioJsPdf(html) });
  const sandbox = {
    crypto: studioCrypto,
    TextEncoder, TextDecoder,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (b) => Buffer.from(b, 'base64').toString('binary'),
    console, setTimeout, clearTimeout, performance,
    window: windowStub, document: documentStub,
    // Reine URL()-Konstruktor-Faehigkeit noetig seit dem `verweis`-Feldtyp (12.09.2026) —
    // dieselbe Korrektur wie in load-kern.js/load-lesen.js: vorher ein Capability-Objekt
    // ohne die echte Klasse, jetzt echtes Node-`URL`, erweitert um die Blob-Methoden.
    URL: Object.assign(class extends URL {}, { createObjectURL: () => 'blob:stub', revokeObjectURL: () => {} }),
    Blob: function () {},
    FileReader: function () {},
    // U2-ADR-460: die kompakte Anfrage packt das Studio mit den Strom-Klassen des Browsers — hier die echten aus Node.
    ReadableStream, CompressionStream,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  /* Das Studio hat kein L() mehr; seine Texte stehen im Studio-Textsatz (T()). Proben, die einen erwarteten Wortlaut je Sprache
     wählen (V.L) oder eine umgebaute Lesefassung laden (tests/studio-lesefassung.js, dort steht wieder `L('…', '…')`), bekommen
     hier die frühere Wahl: die zweite Sprache bei LANG en, sonst die Quellsprache. */
  sandbox.L = (de, en) => (sandbox.LANG === 'en' ? en : de);
  const source = script1 + '\n' + script2 + '\n' + EXPORT_HOOK;
  vm.runInContext(source, sandbox, { filename: path.basename(GEN_PATH) + '(concat)' });

  if (sandbox.__GEN__ && !sandbox.__GEN__.L) sandbox.__GEN__.L = sandbox.L;
  return { V: sandbox.__GEN__, document: documentStub, html, script1, script2, sandbox, windowStub };
}

module.exports = {
  ladeGenerator, extrahiereScripts, kryptoBlock, sha256,
  GEN_PATH, BLOCK_HASH_ERWARTET, webcrypto,
};
