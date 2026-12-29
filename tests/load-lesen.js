'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Lade-Hilfe für vivodepot-lesen.html (Komponente 2 — Lese-App)
   ────────────────────────────────────────────────────────────────────────
   Analog zu load-kern.js / load-issuer.js: extrahiert die beiden <script>-Blöcke
   (Script 1 = VdCrypto-Block byte-identisch zum Kern; Script 2 = JWS-Block +
   Test-Sentinel + Daten-Definitionen + Lese-Logik) und lädt sie in einen Node-
   Kontext mit echtem WebCrypto und einem DOM-Stub. Die HTML wird NUR GELESEN;
   der Export-Hook wird an die im Speicher zusammengefügte Quelle gehängt, nie an
   die Datei. boot() läuft nicht (Stub-document.addEventListener ist no-op).
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { webcrypto } = crypto;

const REPO = path.join(__dirname, '..');
const LESEN_PATH = process.env.LESEN_HTML_PATH
  ? path.resolve(process.env.LESEN_HTML_PATH)
  : path.join(REPO, 'vivodepot-lesen.html');

// Erwarteter VdCrypto-Block-Hash (== Kern == PORT-VERBATIM.js). Umbau „Englisch vor v1"
// (14.09.2026): zwei Kennung-Beispiele im Kopf-Kommentar mitgezogen, s. load-kern.js.
const BLOCK_HASH_ERWARTET = 'e0d980652592cb2347c4f2b2e94db05d1e1b9c475cec2dfab7fa35001becd835';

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
  const store = { innerHTML: '', textContent: '', value: '', checked: false, className: '', hidden: false, files: [] };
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
      if (prop === 'querySelector') return () => makeEl();
      if (prop === 'querySelectorAll') return () => [];
      if (prop === 'appendChild' || prop === 'removeChild') return (x) => x;
      if (prop === 'addEventListener' || prop === 'removeEventListener') return noop;
      // CSS-Custom-Properties aufzeichnen, damit Tests gesetzte Variablen lesen können
      // (Vorbild: tests/load-kern.js, dieselbe Begründung — Branding-CSS-Hook, 13.09.2026).
      if (prop === 'setProperty') return (k, v) => { t['__sp__' + k] = String(v); };
      if (prop === 'removeProperty') return (k) => { delete t['__sp__' + k]; };
      if (prop === 'getPropertyValue') return (k) =>
        (Object.prototype.hasOwnProperty.call(t, '__sp__' + k) ? t['__sp__' + k] : '');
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
   Positivkontrolle 16.08.: Menge geleert → 2 Fehlschlaege, die Messung greift also wirklich; mit der vollen Menge fallen NULL. */
const _VORHANDENE_IDS = new Set(
  (fs.readFileSync(LESEN_PATH, 'utf8').match(/\sid="[A-Za-z0-9_-]+"/g) || [])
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
    querySelector: () => makeEl(),
    querySelectorAll: () => [],
    addEventListener: () => {},
    get documentElement() { return doc.getElementById('__html'); },
    get body() { return doc.getElementById('__body'); },
  };
  return doc;
}

const EXPORT_HOOK = `
function __bereichsDefinitionenPruefenSynchron(d) {
  try {
    const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    const ms = d && d.abWerkMitschrift;
    if (!obj(ms)) return;
    const paare = [];
    for (const m of (Array.isArray(ms.bereich) ? ms.bereich : [])) if (obj(m) && obj(m.bereiche)) for (const id of Object.keys(m.bereiche)) paare.push([id, m.bereiche[id]]);
    if (obj(ms.bereichsErsatz) && obj(ms.bereichsErsatz.neu)) for (const id of Object.keys(ms.bereichsErsatz.neu)) paare.push([id, ms.bereichsErsatz.neu[id]]);
    for (const [id, definition] of paare) {
      if (!obj(definition) || _BEREICHSDEFINITION_AUSGELIEFERT_LESEN.has(definition)) continue;
      const f = _bereichsDefinitionFormen(id, definition);
      if (_bereichsDefinitionUrteil(BEREICHSSTRUKTUREN_AUSGELIEFERT_LESEN, BEREICHSTEXTE_AUSGELIEFERT_LESEN, __probeSha256(f.struktur), f.texte.map(__probeSha256))) _BEREICHSDEFINITION_AUSGELIEFERT_LESEN.add(definition);
    }
  } catch (_) { /* nicht pruefbar: nicht ausgeliefert */ }
}
;globalThis.__LESEN__ = {
  // Feld-Umzüge (18.12.2026): die Tabelle und das Anwenden, für die Datenverlust-Probe je gebautem Produkt.
  FELD_UMZUEGE, _feldUmzuegeAnwenden,
  // VdCrypto-Surface (Script 1)
  VdCrypto, deriveDepotKeyV2, deriveMasterBits, importMasterHkdfKey,
  bytesToBase64, base64ToBytes, _AAD_DEPOT_V2, CRYPTO_VERSION_AKTUELL, PBKDF2_ITERATIONS,
  /* Fund 18.09.2026, Krypto-Kapselung Weg A: dieser Getter exportierte den LEBENDEN
     Sitzungsschlüssel als lesbare Eigenschaft — genau der Zugriff, den Weg A ausschließen
     soll, auch für Tests (s. Kopf-Kommentar an tests/vdcrypto-sitzungsschluessel-
     unerreichbar.test.js). Ungenutzt (kein Aufrufer im ganzen Repo, gemessen) und seit der
     Kapselung ohnehin defekt — sessionHkdfKey liegt closure-privat in VdCrypto, ein Aufruf
     hätte ReferenceError: sessionHkdfKey is not defined geworfen. Entfernt statt repariert:
     kein Ersatz gebaut, weil kein Aufrufer eine Zusicherung dafür braucht — wer Sitzungs-
     zustand prüfen will, nimmt VdCrypto.sitzungOffen() (Ja/Nein, s. dort). KEINE Backticks
     in diesem Kommentar — EXPORT_HOOK ist selbst ein Template-Literal. */
  // Gemeinsamer JWS-Block + Test-Sentinel
  JWS_TYP, _signJWS, _verifyJWS, _jwsImportVerifyKey, _jwsImportSignKey,
  // A359 Zug 0: die Render-Typen der Lese-App gegen die des Kerns — messbar statt behauptet.
  _TPL_RENDER_TYPEN, _tplAbschnitte, sektorHTML,
  TEST_SENTINEL_PUBLIC_JWK, TEST_SENTINEL_ISSUER,
  verifiziereProviderCredentialGegenSentinel, istTestSentinelKey,
  // A318 Zug 2 (20.08.2026): die VC-Lese-Schicht ist wach — Anker, Kette, Pruefstand.
  TRUST_AUTHORITY_PUBLIC_JWK, verifiziereProviderCredential, verifiziereTemplateKette,
  _verifiziereTemplateSignatur, vorlagenPruefstandBerechnen, vorlagenMarkeHTML,
  _modulPruefstufeAusZertifikat,
  vorlagenStandZuruecksetzen,
  // Der Stand ist eine let-Bindung — ein Wert-Export waere der Schnappschuss „noch nicht
  // gerechnet". Setzer statt Getter, weil die Anzeige-Probe ihn STELLEN muss, ohne die
  // asynchrone Kette zu fahren (sie prueft das Markup, nicht die Krypto).
  _vorlagenStandSetzen: (k) => { _vorlagenStand = k; _vorlagenStandFuer = k ? data : null; },
  // Daten-Definitionen
  /* U2-ADR-323: SEKTOR_BY_ID ist seit der Bereichs-Anmeldung eine let-Bindung. Als Wert
     exportiert waere es der Schnappschuss VOR dem Anmelden — eine Probe saehe die
     angedockten Bereiche nie, egal wie richtig der Code ist. Getter statt Wert. */
  STRINGS, SEKTOREN, CARD_FIELDS,
  // SIT2a: die Situationen kommen aus der Datei und sind let-Bindungen — Getter statt Wert.
  get SITUATIONEN() { return SITUATIONEN; }, get SITUATION_BY_ID() { return SITUATION_BY_ID; },
  situationenAlleLesen, situationByIdLesen, _situationenAusDepotAnmeldenLesen, SITUATIONEN_VERWORFEN_LESEN,
  situationAufgeloestLesen, situationenAufgeloestLesen, _situationKennungenLesen, _istSituationKennungLesen,
  // L4 (20.09.2026, Glied-9-Umbau): dieselbe Textarten-Tabelle, die die Lese-App selbst beim
  // Auflösen benutzt — exportiert, damit tools/lokalisierbarkeit-erheben.js den Template-/
  // Mitschrift-Kanal gegen die LEBENDE Quelle zählt, keine zweite, abgeschriebene Fassung.
  _SITUATION_TEXTARTEN_LESEN,
  TEXTSATZ_EINGEBAUT_LESEN, _textsatzKennungEingebautLesen, feldZeileHTML,
  get SEKTOR_BY_ID() { return SEKTOR_BY_ID; },
  // Lese-Logik (DOM-frei testbar) — U2-ADR-078: notfallCacheAusUmschlag entfernt
  erkenneFormat, leseDepotUmschlag,
  pwWoerterKanon: (typeof pwWoerterKanon === 'function' ? pwWoerterKanon : undefined),   // PASSWORT-TRENNZEICHEN
  subBannerHTML,   // U2-ADR-156: trägt den Empfänger-Ausschnitt-Satz
  magicStrippen,
  parseCardText, qrTeilAufnehmen, _qrRahmenParsen,
  verarbeiteQrText, verarbeiteDatei,   // U2-ADR-082: QR-Kette Ende-zu-Ende testbar
  // Kette, Auftrag 8 (20.08.2026) — der verschlüsselte Rückweg
  ANTWORT_FORMAT_ID, ANTWORT_FORMAT_VERSION, ANTWORT_VERFAHREN, ANTWORT_ECDH_KURVE,
  ANTWORT_HKDF_INFO, ANG_PBKDF2_ITERATIONEN, _angDeriveKey, _antwortAad,
  antwortEntschluesselnPasswort, antwortEntschluesselnSchluessel, istAntwortUmschlag,
  antwortMitSchluesseldateiOeffnen, schuetzeSchluesselJwk, entschluesseleSchluesselJwk, istGeschuetzteSchluesseldatei,
  empfaengerJweOeffnen, empfaengerJweKopf, _empfaengerPasswortFormenLesen, _leseDateiArt,
  antwortJweOeffnen, antwortJweKopf, antwortJweAlsUmschlag, _jweConcatKdf, ANTWORT_JWE_STUFEN, ANTWORT_JWE_P2C, ANTWORT_JWE_MAX_ZEICHEN,
  // U2-ADR-501: die signierte Antwort lesen (tests/lese-app-signierte-antwort.test.js)
  antwortOeffnenMitSignatur, antwortSignaturPruefen, _antwortErwartetAusKopf, schluesselAnfrageBindung, empfangAnfrageAbdruck, _anfrageZertifikatZumTag, antwortSignaturHTML, antwortSchluesselVermerken, antwortOeffnenFehlerText,
  antwortJweTraegtJws, ANTWORT_JWS_TYP, ANTWORT_JWS_ALGS, _jwkThumbprint, stellenKennung, stellenKennungTeile,
  // PDF-Anhang-Leser, zeichengleich mit dem Kern (tests/pdf-anhaenge-lesen.test.js)
  pdfAnhaengeLesen: (typeof pdfAnhaengeLesen !== 'undefined' ? pdfAnhaengeLesen : undefined),
  PDF_ANHANG_MAX_BYTES: (typeof PDF_ANHANG_MAX_BYTES !== 'undefined' ? PDF_ANHANG_MAX_BYTES : undefined),
  // Signierstelle unter v3 (12.12.2026, tests/signierstelle-v3.test.js)
  _signierstelleVermerkPruefen: (typeof _signierstelleVermerkPruefen !== 'undefined' ? _signierstelleVermerkPruefen : undefined),
  _cidSchluesselLesen: (typeof _cidSchluesselLesen !== 'undefined' ? _cidSchluesselLesen : undefined),
  antwortAnzeigeModell, antwortAngabeHerkunft, antwortHerkunftAbweichung, antwortHerkunftZeileHTML, qrTeileZusammensetzen,
  renderAntwortOeffnen, renderAntwort, antwortWeitergeben, anlassAnzeigeModell, renderAnlass,
  antwortZieldateiModell: (typeof antwortZieldateiModell !== 'undefined' ? antwortZieldateiModell : undefined),   // W2, Zieldatei der Antwort
  renderKamera, kameraStoppen, kameraMoeglich, kameraLeserMoeglich,
  feldEingetragen, feldWertText, listenEintragZusammenfassung, _unterfeldLabelLesen, entitaetAnzeige,
  // Eintragszeile am Bildschirm (Nachtrag U2-ADR-497, 01.11.2026)
  listenEintragTeile: (typeof listenEintragTeile === 'function' ? listenEintragTeile : undefined),
  listenEintragZeileHTML: (typeof listenEintragZeileHTML === 'function' ? listenEintragZeileHTML : undefined),
  // Angedockte Template-Felder (U2-ADR-037) — Adapter und Gruppierung, seit 17.08.2026
  // mit Code- und Optionen-Aufloesung (Zug 1 „Die Empfaengerseite").
  _tplDefAlsFeld, _tplAbschnitte,
  feldSensibelUeberschreibung, feldIstSensibel, unterfeldIstSensibel,
  personName, institutionName, mappeName, mappeEintrag, _mappeInhaltAlsQuelleLesen, entitaetAnzeige, _wertTextMenschlich, _datumDeutsch, situationModell, cardModel, cardRowLabel, cardRowsInOrder,
  _rowReferenceRows, rowReferenceText, _kiHatDatenLesen, _bereichLabelTextLesen,
  liesUrheberschaft, stempelName, urheberschaftZeileHTML, aktuellerAnkerName,
  /* U2-ADR-325: die Datenlesen-Schicht der Logik-Module. Eine Probe ueber sektorHTML allein
     kann NICHT zeigen, WELCHE Zeile zurueckgehalten wurde — sie sieht nur, was am Ende dasteht.
     Fuer die Sensibel-Pruefung je Zeile braucht es das Primitiv selbst. Der Praefix kommt aus
     derselben Instanz, nicht als abgeschriebene Zeichenkette: eine Kopie wuerde die Probe
     gruen lassen, wenn das Produkt seinen Schluesselraum aendert.
     (Keine Backticks hier — dieser Block ist selbst ein Template-Literal, s. Hinweis oben.) */
  /* U2-ADR-331: die erzeugte Sperrliste und ihr Praedikat. Die Probe vergleicht sie gegen die
     Erhebung — eine abgeschriebene Liste im Test verglichen zwei Kopien miteinander. */
  ZUSICHERUNGS_SCHLUESSEL_LESEN: (typeof ZUSICHERUNGS_SCHLUESSEL_LESEN !== 'undefined' ? ZUSICHERUNGS_SCHLUESSEL_LESEN : undefined),
  // Kein Text im Kern: der Kennungsraum und die Ab-Werk-Sätze aus dem Platz AB_WERK_TEXTSATZ_LESE_APP.
  LESE_TEXT_SCHLUESSEL: (typeof LESE_TEXT_SCHLUESSEL !== 'undefined' ? LESE_TEXT_SCHLUESSEL : undefined),
  _abWerkTextsaetzeLesen: (typeof _abWerkTextsaetzeLesen !== 'undefined' ? _abWerkTextsaetzeLesen : undefined),
  _abWerkTextLesen: (typeof _abWerkTextLesen !== 'undefined' ? _abWerkTextLesen : undefined),
  antwortBeschriftung: (typeof antwortBeschriftung === 'function' ? antwortBeschriftung : undefined),
  antwortWertText: (typeof antwortWertText === 'function' ? antwortWertText : undefined),
  _textsatzModuleBelegPruefen: (typeof _textsatzModuleBelegPruefen !== 'undefined' ? _textsatzModuleBelegPruefen : undefined),
  bereicheSichtbarLesen: (typeof bereicheSichtbarLesen !== 'undefined' ? bereicheSichtbarLesen : undefined),
  HILFE_LESEN_FRAGEN: (typeof HILFE_LESEN_FRAGEN !== 'undefined' ? HILFE_LESEN_FRAGEN : undefined),
  hilfeEmpfaengerinModell: (typeof hilfeEmpfaengerinModell !== 'undefined' ? hilfeEmpfaengerinModell : undefined),
  hilfeEmpfaengerinHTML: (typeof hilfeEmpfaengerinHTML !== 'undefined' ? hilfeEmpfaengerinHTML : undefined),
  herkunftsortHTML: (typeof herkunftsortHTML !== 'undefined' ? herkunftsortHTML : undefined),
  leseFassungHTML: (typeof leseFassungHTML !== 'undefined' ? leseFassungHTML : undefined),
  // Benutzbarkeit zum Launch (22.11.2026, tests/lese-app-benutzbarkeit-launch.test.js): Fehlerwahl, Passwortfeld, Fassung.
  _pwFehlerText: (typeof _pwFehlerText !== 'undefined' ? _pwFehlerText : undefined),
  _umschlagFormPruefen: (typeof _umschlagFormPruefen !== 'undefined' ? _umschlagFormPruefen : undefined),
  _pwFeldHTML: (typeof _pwFeldHTML !== 'undefined' ? _pwFeldHTML : undefined),
  LESE_FASSUNG: (typeof LESE_FASSUNG !== 'undefined' ? LESE_FASSUNG : undefined),
  HERKUNFT_LINK: (typeof HERKUNFT_LINK !== 'undefined' ? HERKUNFT_LINK : undefined),
  bereichUebersetztLesen: (typeof bereichUebersetztLesen !== 'undefined' ? bereichUebersetztLesen : undefined),
  nichtUebersetzteZeigenSetzenLesen: (typeof nichtUebersetzteZeigenSetzenLesen !== 'undefined' ? nichtUebersetzteZeigenSetzenLesen : undefined),
  _depotUebernehmenGeprueft: (typeof _depotUebernehmenGeprueft !== 'undefined' ? _depotUebernehmenGeprueft : undefined),
  _abWerkGleichLesen: (typeof _abWerkGleichLesen !== 'undefined' ? _abWerkGleichLesen : undefined),
  // Ab Werk über das Release-Manifest (19.12.2026): die Prüfung beim Öffnen und die eigenen Module, je mit typeof-Schutz.
  _depotModuleAbWerkPruefenLesen: (typeof _depotModuleAbWerkPruefenLesen === 'function' ? _depotModuleAbWerkPruefenLesen : undefined),
  abWerkBereit: (typeof abWerkBereit === 'function' ? abWerkBereit : undefined),
  _releaseManifestPruefen: (typeof _releaseManifestPruefen === 'function' ? _releaseManifestPruefen : undefined),
  abWerkModule: (typeof abWerkModule === 'function' ? abWerkModule : undefined),
  /* Befund LESE-APP-MODULE-OHNE-WAHL (17.10.2026): Module der Datei wirken nur nach den Ausnahmen des Kerns. */
  MODUL_SLOT_TYP_LESEN: (typeof MODUL_SLOT_TYP_LESEN !== 'undefined' ? MODUL_SLOT_TYP_LESEN : undefined),
  _depotModuleBelegPruefenLesen: (typeof _depotModuleBelegPruefenLesen !== 'undefined' ? _depotModuleBelegPruefenLesen : undefined),
  modulBelegGeprueftLesen: (typeof modulBelegGeprueftLesen !== 'undefined' ? modulBelegGeprueftLesen : undefined),
  _depotModuleNichtAngewandtMarkierenLesen: (typeof _depotModuleNichtAngewandtMarkierenLesen !== 'undefined' ? _depotModuleNichtAngewandtMarkierenLesen : undefined),
  _depotModulNichtAngewandtLesen: (typeof _depotModulNichtAngewandtLesen !== 'undefined' ? _depotModulNichtAngewandtLesen : undefined),
  _depotModuleWirksamLesen: (typeof _depotModuleWirksamLesen !== 'undefined' ? _depotModuleWirksamLesen : undefined),
  _modulAnzeigeNameLesen: (typeof _modulAnzeigeNameLesen !== 'undefined' ? _modulAnzeigeNameLesen : undefined),
  rechtsraumTextAusDateiLesen: (typeof rechtsraumTextAusDateiLesen !== 'undefined' ? rechtsraumTextAusDateiLesen : undefined),
  _modulWirkungLesen: (typeof _modulWirkungLesen !== 'undefined' ? _modulWirkungLesen : undefined),
  moduleNichtAngewandtLesen: (typeof moduleNichtAngewandtLesen !== 'undefined' ? moduleNichtAngewandtLesen : undefined),
  moduleNichtAngewandtZeileHTML: (typeof moduleNichtAngewandtZeileHTML !== 'undefined' ? moduleNichtAngewandtZeileHTML : undefined),
  _abWerkHerkunftLesen: (typeof _abWerkHerkunftLesen !== 'undefined' ? _abWerkHerkunftLesen : undefined),
  _modulRezeptFingerabdruck: (typeof _modulRezeptFingerabdruck !== 'undefined' ? _modulRezeptFingerabdruck : undefined),
  _istSchutzKennung: (typeof _istSchutzKennung !== 'undefined' ? _istSchutzKennung : undefined),
  _textsatzSchutzVertraut: (typeof _textsatzSchutzVertraut !== 'undefined' ? _textsatzSchutzVertraut : undefined),
  /* Nur für Proben: ein Modul als „nach Inhalt ab Werk festgestellt“ merken, ohne den asynchronen Öffnungsweg. Steht für das Ergebnis
     von _depotModuleAbWerkPruefenLesen; wer die Prüfung selbst proben will, nimmt _depotUebernehmenGeprueft. */
  _alsAbWerkFestgestelltLesen: (m) => { if (m && typeof m === 'object') _ABWERK_BELEGT_LESEN.add(m); return m; },
  _textsatzModulBelegtInfo: (typeof _textsatzModulBelegtInfo !== 'undefined' ? _textsatzModulBelegtInfo : undefined),
  // Geltung der Prüfstelle und Summen der Originalsätze (12.10.2026): Spiegel des Kerns, je mit typeof-Schutz.
  _prueferGeltung: (typeof _prueferGeltung === 'function' ? _prueferGeltung : undefined),
  _geltungPasst: (typeof _geltungPasst === 'function' ? _geltungPasst : undefined),
  _pruefstufeFuerModul: (typeof _pruefstufeFuerModul === 'function' ? _pruefstufeFuerModul : undefined),
  _originaleSummeLesen: (typeof _originaleSummeLesen === 'function' ? _originaleSummeLesen : undefined),
  _originaleSummenLesen: (typeof _originaleSummenLesen === 'function' ? _originaleSummenLesen : undefined),
  get ORIGINALE_SPRACHEN_LESEN() { return (typeof _originaleSprachenLesen === 'function' ? Object.freeze(_originaleSprachenLesen()) : undefined); },
  _TEXTSATZ_BELEGT: (typeof _TEXTSATZ_BELEGT !== 'undefined' ? _TEXTSATZ_BELEGT : undefined),
  sprachfassungLueckenAnzahl: (typeof sprachfassungLueckenAnzahl !== 'undefined' ? sprachfassungLueckenAnzahl : undefined),
  sprachfassungHinweisHTML: (typeof sprachfassungHinweisHTML !== 'undefined' ? sprachfassungHinweisHTML : undefined),
  TEXTSATZ_RUECKFALL_SPRACHE: (typeof TEXTSATZ_RUECKFALL_SPRACHE !== 'undefined' ? TEXTSATZ_RUECKFALL_SPRACHE : undefined),
  _textsatzZusicherungFormOk: (typeof _textsatzZusicherungFormOk !== 'undefined' ? _textsatzZusicherungFormOk : undefined),
  _istZusicherungsKennung: (typeof _istZusicherungsKennung !== 'undefined' ? _istZusicherungsKennung : undefined),
  _istBereichLabelKennungLesen: (typeof _istBereichLabelKennungLesen !== 'undefined' ? _istBereichLabelKennungLesen : undefined),
  LISTEN_UNTERFELD_PRAEFIX: (typeof LISTEN_UNTERFELD_PRAEFIX !== 'undefined' ? LISTEN_UNTERFELD_PRAEFIX : undefined),
  LOGIK_DATEN_TYPEN_LESEN: (typeof LOGIK_DATEN_TYPEN_LESEN !== 'undefined' ? LOGIK_DATEN_TYPEN_LESEN : undefined),
  _datenPrimitivLesenLesen: (typeof _datenPrimitivLesenLesen !== 'undefined' ? _datenPrimitivLesenLesen : undefined),
  datenSchemaLesenLesen: (typeof datenSchemaLesenLesen !== 'undefined' ? datenSchemaLesenLesen : undefined),
  logikModulPruefenLesen: (typeof logikModulPruefenLesen !== 'undefined' ? logikModulPruefenLesen : undefined),
  formatSchemaAnwendenLesen: (typeof formatSchemaAnwendenLesen !== 'undefined' ? formatSchemaAnwendenLesen : undefined),
  // C1 (06.09.2026, "Der Beleg bleibt im Depot") — derselbe Prüfstand wie oben (vorlagen*),
  // für logikModule. _logikModulStandSetzen spiegelt _vorlagenStandSetzen (s. dort): der
  // Stand ist eine let-Bindung, ein Setzer stellt ihn ohne die asynchrone Kette zu fahren.
  logikModulPruefstandBerechnen: (typeof logikModulPruefstandBerechnen !== 'undefined' ? logikModulPruefstandBerechnen : undefined),
  logikModulMarkeHTML: (typeof logikModulMarkeHTML !== 'undefined' ? logikModulMarkeHTML : undefined),
  logikModulStandZuruecksetzen: (typeof logikModulStandZuruecksetzen !== 'undefined' ? logikModulStandZuruecksetzen : undefined),
  logikModulAbschnitteHTML: (typeof logikModulAbschnitteHTML !== 'undefined' ? logikModulAbschnitteHTML : undefined),
  _logikModuleAlleLesen: (typeof _logikModuleAlleLesen !== 'undefined' ? _logikModuleAlleLesen : undefined),
  _logikModulStandSetzen: (k) => { _logikModulStand = k; _logikModulStandFuer = k ? data : null; },
  // Render (Zeichenketten-Erzeuger, DOM-frei)
  sektorHTML, situationContentHTML, sidebarHTML,
  angehoerigenVorlagePruefenLesen, _angehoerigenVorlagenAusDepotAnmeldenLesen, angehoerigenSituationenAlleLesen, angehoerigenBlattHTML,
  ANGEHOERIGEN_VORLAGEN_VERWORFEN_LESEN,
  // Der Fold-Einstieg des OEFFNEN-Pfads. Muss exportiert sein, damit Tests den echten Weg gehen
  // koennen: setData weist nur zu und laeuft an allen Lese-Spiegeln vorbei — ein Test darueber
  // prueft die Folds NICHT, sondern nur, was ohnehin schon in der Datei stand.
  // (Keine Backticks in diesem Block: die Exportliste wird als Template-Literal ausgewertet.)
  instrumentZeileModellLesen,
  /* Befund MITSCHRIFT-AB-WERK-NACH-POSITION (11.10.2026): Bereiche aus der Mitschrift gelten nur nach Inhalt. Beim echten Oeffnen
     misst das der eine Einstieg (_depotUebernehmenGeprueft, asynchron) VOR der Anmeldung. Die meisten Proben falten und melden
     synchron an; damit sie dieselbe Entscheidung sehen wie die Anwendung, laeuft hier vor dem Falten und vor der Bereichs-Anmeldung
     derselbe Vergleich in synchroner Form. Der Lader ruft dafuer die Funktionen der Lese-App selbst (_bereichsDefinitionFormen fuer
     Zerlegung und Formen, _bereichsDefinitionUrteil fuer das Urteil, dem er die zwei Mengen der Lese-App uebergibt) und ersetzt allein den SHA-256 (Node
     statt WebCrypto); er traegt keine eigene Kopie der Prueflogik. Nichts wird pauschal als ausgeliefert gemerkt: eine erfundene Definition bleibt
     verworfen. Dass beide Wege gleich urteilen, haelt eine nicht oeffentliche Probe. */
  _bereichsDefinitionenPruefenSynchronLesen: __bereichsDefinitionenPruefenSynchron,
  _bereichsDefinitionAusgeliefertLesen: (typeof _bereichsDefinitionAusgeliefertLesen !== 'undefined' ? _bereichsDefinitionAusgeliefertLesen : undefined),
  // The step is called _upgradeOpenedDepot in the reader since 23.12.2026; the probes keep its earlier name. typeof: an older reader still has that one.
  _foldVollmachtenLesen: (d) => { __bereichsDefinitionenPruefenSynchron(d); return (typeof _upgradeOpenedDepot === 'function' ? _upgradeOpenedDepot : _foldVollmachtenLesen)(d); },
  READER_LEGACY: (typeof READER_LEGACY !== 'undefined' ? READER_LEGACY : undefined),
  /* U2-ADR-323 (06.09.2026): angedockte Bereiche erreichen den Empfaenger. Mit
     typeof-Absicherung — parallele Zweige tragen diese Fassung der Lese-App noch nicht, und ein
     fehlender Name beendete hier nicht diese eine Probe, sondern JEDE Probe der Lese-App mit
     einem ReferenceError. SEKTOR_BY_ID ist seit dieser Aenderung eine let-Bindung: als Getter
     exportiert, sonst waere der Export der Schnappschuss VOR der Anmeldung. */
  bereichsModulPruefenLesen: (typeof bereichsModulPruefenLesen !== 'undefined' ? bereichsModulPruefenLesen : undefined),
  _zerfallZusammensetzen: (typeof _zerfallZusammensetzen !== 'undefined' ? _zerfallZusammensetzen : undefined),
  _situationAusModulLesen: (typeof _situationAusModulLesen !== 'undefined' ? _situationAusModulLesen : undefined),
  _BEREICH_ID_FORM_LESEN: (typeof _BEREICH_ID_FORM_LESEN !== 'undefined' ? _BEREICH_ID_FORM_LESEN : undefined),
  _SITUATION_ID_FORM_LESEN: (typeof _SITUATION_ID_FORM_LESEN !== 'undefined' ? _SITUATION_ID_FORM_LESEN : undefined),
  _bereichsModuleAusDepotAnmeldenLesen: (d) => { __bereichsDefinitionenPruefenSynchron(d || (typeof data !== 'undefined' ? data : null)); return _bereichsModuleAusDepotAnmeldenLesen(d); },
  bereicheAlleLesen: (typeof bereicheAlleLesen !== 'undefined' ? bereicheAlleLesen : undefined),
  // LA1 (19.09.2026) — der Hinweis auf nicht Darstellbares (DoD-Schlußmessung Punkt 4).
  _darstellungsLuecken: (typeof _darstellungsLuecken !== 'undefined' ? _darstellungsLuecken : undefined),
  _verwuerfeLesen: (typeof _verwuerfeLesen !== 'undefined' ? _verwuerfeLesen : undefined),
  get MODUL_VERWURF_SPUR_LESEN() { return (typeof MODUL_VERWURF_SPUR_LESEN !== 'undefined' ? MODUL_VERWURF_SPUR_LESEN : undefined); },
  _lueckenBlockHTML: (typeof _lueckenBlockHTML !== 'undefined' ? _lueckenBlockHTML : undefined),
  get BEREICHS_MODUL_VERWORFEN_LESEN() { return (typeof BEREICHS_MODUL_VERWORFEN_LESEN !== 'undefined' ? BEREICHS_MODUL_VERWORFEN_LESEN : undefined); },
  // Glied 8 (18.08.2026): die uebrigen Andockschluessel erreichen den Empfaenger
  pdfWertEinheitGeschuetzt: (typeof pdfWertEinheitGeschuetzt === 'function' ? pdfWertEinheitGeschuetzt : undefined),
  get TEXTSATZ_SPRACHE_EINGEBAUT() { return _textsatzSpracheEingebaut(); }, textsatzModulPruefen, _textsatzModuleAusDepotAnmelden,
  textsatzSpracheAktiv, textLesen, _textsatzKennungBekannt,
  vorSpracheAktiv, sprachUmschalterHTML, setVorSprache: (k) => { _vorSprache = k; },
  // Sprachmodule vor dem Entschlüsseln aus dem Vor-Depot-Bündel (30.10.2026)
  vorDepotTextsatzPruefenLesen, _vorDepotBuendelLesen,
  // Die geöffnete Datei wieder ausgeben (U2-ADR-535; tests/lese-app-druck.test.js)
  vorDepotAusgabePruefenLesen, leseAusgabeModulPruefen, leseAusgabeWege, geoeffneteDateiSetzen, ausgabeMoeglich,
  geoeffneteDateiAusgeben, ausgabePdfModell, ausgabeQrModell, ausgabeKnoepfeHTML, _ausgabeDateiname, entladen,
  get _geoeffneteDatei() { return _geoeffneteDatei; },
  // Die Zeile eines Medikaments (U2-ADR-524, Nachtrag 30.11.; tests/lese-app-dosis.test.js)
  chipAusgabeZeile, chipsListed,
  get _VOR_DEPOT_TEXTSATZ_LESEN() { return _VOR_DEPOT_TEXTSATZ_LESEN; },
  get _TEXTSATZ_MODUL_REGISTRY() { return _TEXTSATZ_MODUL_REGISTRY; }, set _TEXTSATZ_MODUL_REGISTRY(v) { _TEXTSATZ_MODUL_REGISTRY = v; },
  AB_WERK_TEXTSATZ_EN: (typeof AB_WERK_TEXTSATZ_EN !== 'undefined' ? AB_WERK_TEXTSATZ_EN : undefined),
  // A479 — die Regeln; seit 05.10.2026 wirken Datumsformat und Trenner über die Formatstelle
  textsatzRegeln, textsatzSchreibrichtungAnwenden, textsatzSprachkennungAnwenden,
  TEXTSATZ_REGELN_EINGEBAUT, TEXTSATZ_REGELN_ERLAUBT, _textsatzRegelnPruefen, datumKurz,
  datumAnzeigen: (typeof datumAnzeigen !== 'undefined' ? datumAnzeigen : undefined),
  uhrzeitAnzeigen: (typeof uhrzeitAnzeigen !== 'undefined' ? uhrzeitAnzeigen : undefined),
  zahlAnzeigen: (typeof zahlAnzeigen !== 'undefined' ? zahlAnzeigen : undefined),
  standKurz: (typeof standKurz !== 'undefined' ? standKurz : undefined),
  _rechtsraumModuleAusDepotAnmelden, rechtsraumModulFuer, rechtsraumModuleAlle,
  // U2-ADR-258 (04.09.2026) — die Herkunft eines Moduls erreicht den Empfaenger
  MODUL_SLOTS, modulHerkunftStand, modulHerkunftBerechnen, modulHerkunftGiltAlsGeprueft,
  modulHerkunftOhnePruefung, modulHerkunftAnzahl, modulHerkunftSatz, herkunftBlockHTML,
  // U2-ADR-259 (04.09.2026) — die zweite Angabe auf demselben Weg (Stand statt Herkunft)
  moduleStandBerechnen, moduleStandAnzahl, moduleStandSatz, standBlockHTML,
  antwortAnzeigeModell, renderAntwort, renderVollExport, renderSituationOnly, renderQuickView,
  renderQrPdf, renderQrBereich,   // U2-ADR-082 — schreiben in document.getElementById('app')
  _sektorDatenFuerLesen,   // Schema 89 (U2-ADR-439): liest die Urkunden-Ablageorte auch aus einem Stand bis Schema 88
  // QR-Übergabe empfangen (b16-Wiedereinbau, Krisenvorsorge-Auftrag 24.08.2026, Zug 3c)
  EMPFAENGER_QR_HASH_PRAEFIX, _empfaengerQrHashLesen, _empfaengerQrEntschluesseln, _openRecipientQr: (typeof _openRecipientQr === 'function' ? _openRecipientQr : undefined),
  EMPFAENGER_QR_AAD: (typeof EMPFAENGER_QR_AAD !== 'undefined' ? EMPFAENGER_QR_AAD : undefined),
  renderEmpfaengerQrPasswort, boot,
  // (10.09.2026) — Branding erreicht die Lese-App, U2-ADR-362-Interceptor gespiegelt
  _markeName, _markeDomain, _markePlatzhalterAufloesen, _markeAnzeigeAnwenden, escapeHTML, topbarHTML,
  // Nachtrag 13.09.2026 — derselbe Zug für die Topbar-FARBE (U2-ADR-400, vormals REST-OFFEN)
  _markeFarbeAnwenden, _brandingKontrastVerhaeltnisHex, _brandingTopbarKontrastText,
  // U2-ADR-473 W2 — Branding v2: das Token-Profil in der Lese-App (tests/lese-app-branding-v2-erscheinung.test.js)
  _lesenErscheinungPruefen, _markeErscheinungAnwenden, _markeErscheinungRaeumen,
  _lesenGestaltungWert, _LESEN_ERSCHEINUNG_GESPERRT, _LESEN_ERSCHEINUNG_AB_WERK,
  _VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN,
  // Nachtrag 13.09.2026 — die fünf Palette-Tokens (Fund, direkt im Anschluss an U2-ADR-408)
  _markePaletteAnwenden, _lesenPaletteAbleiten, _brandingHexZuHsl, _brandingHslZuHex,
  _brandingMarkentonTragfaehig, _hexZuRgb, _LESEN_BRANDING_PALETTE_ROLLEN,
  _LESEN_BRANDING_PALETTE_PAARE, _LESEN_BRANDING_PALETTE_MIN_KONTRAST,
  // Zustand
  getData: () => data,
  setData: (v) => { data = v; _situationenAusDepotAnmeldenLesen(v); },
  getLeseModus: () => leseModus,
  setLeseModus: (v) => { leseModus = v; },
  getSubInfo: () => subInfo,
  setSubInfo: (v) => { subInfo = v; },
  setNotfallStufe1: (v) => { scannedCard = v; },
  setKlartextWarnung: (v) => { klartextWarnung = v; },
  entladen,
};
`;

/* SIT2a: die Situationen kommen aus der Datei (`abWerkMitschrift.situationen`). Ein Test, der ein Depot ohne
   diese Mitschrift setzt, bekommt die Saat des Standard-Produkts (aus dem gebackenen Kern) hineingelegt — so wie
   ein echtes, von einem Produkt angelegtes Depot sie trägt. `ladeLesen({ ohneSaat: true })` schaltet das ab. */
let _situationenSaatGemerkt = null;
function _situationenSaat() {
  if (!_situationenSaatGemerkt) _situationenSaatGemerkt = JSON.stringify(require('./load-kern.js').ladeKern().V.AB_WERK_SITUATIONEN_QUELLEN);
  return JSON.parse(_situationenSaatGemerkt);
}

/* Feld-Umzüge (16.12.2026, Kern ohne Inhalte): die Tabelle steht nicht mehr in der Lese-App, sondern im Modul des Rezepts; der
   Produktbau setzt sie in den Platz AB_WERK_FELD_UMZUEGE (tools/lib/produkt-text-erzeugen.js, leseTextErzeugen). Wie ladeKern das
   Standard-Produkt bäckt, setzt ladeLesen beim Standard-Pfad die Umzugsmodule des Produkts ein (Vorgabe privat-de, `opts.produkt`
   oder VD_TEST_PRODUKT); nur diesen einen Platz, alles andere bleibt wie die Datei. `opts.html`/LESEN_HTML_PATH meinen genau den Text.
   Ebenso seit 18.12.2026 die bekannten Bereiche (Platz AB_WERK_BEREICHE_BEKANNT, ein Modul je Produkt): die Lese-App-Quelle trägt sie nicht
   mehr, der Bau setzt sie aus dem Rezept ein. Und seit 19.12.2026 die Fragen der Hilfe (Platz AB_WERK_HILFE_THEMEN),
   seit 23.12.2026 die Notfallkarte (Platz AB_WERK_CARD). Die Inhaltstabellen der Lese-App setzt _eigeneModuleEinsetzen ein. */
function _feldUmzuegeEinsetzen(html, produkt) {
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  const { AB_WERK_REGIONEN, _regionNutzlastSetzen, _appAngabenAufText } = require('../tools/lib/produkt-text-erzeugen.js');
  const p = PRODUKTE.find((x) => x.slug === produkt);
  if (!p) throw new Error('ladeLesen: unbekanntes Produkt ' + produkt);
  const module = modulDateienFuer(p).map((d) => JSON.parse(fs.readFileSync(d, 'utf8')));
  for (const [modulTyp, liste] of [['feldUmzuege', true], ['hilfeThemen', true], ['bereicheBekannt', false], ['inhaltNotfallKarte', true]]) {
    const region = AB_WERK_REGIONEN.find((r) => r.modulTyp === modulTyp);
    if (!region || html.indexOf(region.begin) < 0) continue;
    const notfall = (m) => m.modulTyp === 'inhalt' && String(m.inhalt).startsWith('card-');
    const treffer = module.filter((m) => m && (modulTyp === 'inhaltNotfallKarte' ? notfall(m) : m.modulTyp === modulTyp));
    if (!liste && !treffer.length) continue;
    html = _regionNutzlastSetzen(html, region, liste ? treffer : treffer[0], 'vivodepot-lesen.html');
  }
  // Und seit 23.12.2026 Impressum und Datenschutzerklärung am Herkunftsort (Modul appAngaben, derselbe Schritt wie im Bau).
  return _appAngabenAufText(html, module, 'vivodepot-lesen.html');
}

/* Die Textsätze der Lese-App (23.12.2026): im Repo steht der Platz leer, der Bau setzt sie ein (tools/lib/lese-fertigen.js). Jede Probe
   bekommt sie wie ausgeliefert, auch mit `opts.html`; ein schon gefüllter oder fehlender Platz (gebaute oder ältere Datei) bleibt.
   `opts.abWerkTextsatz`, `opts.abWerkInhalt`, `opts.abWerkFormat`: eigene Liste der Probe (leer = ohne Ab-Werk-Modul). */
function _eigeneModuleEinsetzen(html, opts) {
  const { AB_WERK_REGIONEN, _regionNutzlastSetzen, erscheinungsbildNurSchriften } = require('../tools/lib/produkt-text-erzeugen.js');
  const { eigeneModule, leerePlaetze, EIGENE_TYPEN } = require('../tools/lib/lese-fertigen.js');
  const bild = eigeneModule().find((m) => m.roh.modulTyp === 'erscheinungsbild');
  const eigene = { erscheinungsbild: bild && !opts.ohneAbWerkErscheinung ? [erscheinungsbildNurSchriften(bild.roh, bild.basisname)] : [], 'textsatz-lese-app': opts.abWerkTextsatz, 'erscheinungsbild-lese-app': opts.abWerkErscheinung, inhalt: opts.abWerkInhalt, formatZuordnung: opts.abWerkFormat };
  for (const region of leerePlaetze(html).filter((r) => EIGENE_TYPEN.includes(r.modulTyp))) {
    const module = Array.isArray(eigene[region.modulTyp]) ? eigene[region.modulTyp]
      : eigeneModule().map((m) => m.roh).filter((m) => m.modulTyp === region.modulTyp && !String(m.inhalt).startsWith('card-'));
    const liste = region.modulTyp === 'textsatz-lese-app' || region.modulTyp === 'inhalt' || region.modulTyp === 'formatZuordnung';
    if (module.length) html = _regionNutzlastSetzen(html, AB_WERK_REGIONEN.find((r) => r.modulTyp === region.modulTyp), liste ? module : module[0], 'vivodepot-lesen.html');
  }
  return html;
}

function ladeLesen(opts) {
  opts = opts || {};
  let html = require('../tools/lib/bibliotheken-einsetzen.js').kernMitBibliotheken(opts.html || fs.readFileSync(LESEN_PATH, 'utf8'));
  // Wie in load-kern.js: die Ab-Werk-Listen wie beim Bau eingesetzt; `opts.ohneAbWerkListen` lädt die ungefüllte Lese-App.
  if (!opts.ohneAbWerkListen) html = require('../tools/lib/ab-werk-listen.js').listenFuellen(html);
  if (!opts.html && !process.env.LESEN_HTML_PATH && !opts.ohneUmzuege) html = _feldUmzuegeEinsetzen(html, opts.produkt || process.env.VD_TEST_PRODUKT || 'privat-de');
  html = _eigeneModuleEinsetzen(html, opts);
  const { script1, script2 } = extrahiereScripts(html);

  const documentStub = makeDocument();
  // Ein einziges, GETEILTES location-Objekt (window.location UND das bare globale `location`,
  // wie im echten Browser dieselbe Sache) — nötig, damit ein Test einen QR-Fragment-Hash setzen
  // kann, bevor `_empfaengerQrHashLesen()`/`boot()` laufen (Krisenvorsorge-Auftrag, Zug 3c).
  const locationStub = { href: '', hash: '', pathname: '', search: '' };
  // PBKDF2-Hülle wie in load-kern.js (Abschalten: ladeLesen({ echteIterationen: true }) oder VD_PBKDF2_ECHT=1). Die Lese-App liest damit
  // Dateien, die ein gehüllter Kern im selben Prozess geschrieben hat; fremde Dateien laufen mit dem echten Wert.
  const leseCrypto = require('./lib/pbkdf2-testabsenkung.js').kernCrypto(opts);
  const windowStub = { crypto: leseCrypto, addEventListener: () => {}, location: locationStub };
  const sandbox = {
    crypto: leseCrypto,
    TextEncoder, TextDecoder,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (b) => Buffer.from(b, 'base64').toString('binary'),
    console, setTimeout, clearTimeout,
    window: windowStub, document: documentStub, location: locationStub,
    history: { replaceState: () => {} },
    // `opts.FileReader`: eine Probe, die den echten Lese-Weg einer Datei fährt (z. B. die Schlüsseldatei), reicht einen eigenen herein.
    FileReader: opts.FileReader || function () {}, Blob: function () {},
    // Vorher ein reines Capability-Objekt ({createObjectURL, revokeObjectURL}) OHNE die echte
    // URL-Klasse — im Browser ist `URL` beides zugleich. Fund (12.09.2026, `verweis`-Feldtyp,
    // s. dieselbe Korrektur in load-kern.js): `new URL(...)` schlug im Sandkasten fehl, obwohl
    // derselbe Aufruf im echten Browser eine gültige URL parst. Jetzt die echte Node-`URL`-
    // Klasse, erweitert um die beiden Blob-Methoden.
    URL: Object.assign(class extends URL {}, { createObjectURL: () => 'blob:stub', revokeObjectURL: () => {} }),
    navigator: {},
    // Der PDF-Anhang-Leser entpackt /FlateDecode mit den Strom-Klassen des Browsers; hier die echten aus Node (dasselbe WHATWG-Interface, wie in load-kern.js).
    ReadableStream, DecompressionStream,
  };
  sandbox.__probeSha256 = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');   // fuer die synchrone Inhaltspruefung der Proben (s. Exportliste)
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  /* `opts.exportHook`: eine eigene Exportliste für eine ÄLTERE ausgelieferte Fassung (die Sicherbarkeits-Probe gegen die Lese-App
     v929): die volle Liste nennt Namen, die es dort noch nicht gibt, und bräche beim Laden ab. */
  const source = script1 + '\n' + script2 + '\n' + (opts.exportHook || EXPORT_HOOK);
  vm.runInContext(source, sandbox, { filename: path.basename(LESEN_PATH) + '(concat)' });

  /* Die englischen Tabellen stehen seit 23.12.2026 nicht mehr im Kern. Für die Proben, die die englische Fassung der Lese-App prüfen,
     zwei Sichten auf den englischen Ab-Werk-Satz, den die Lese-App selbst liest (_abWerkTextsaetzeLesen): ZUSICHERUNG_TEXTE_EN = die
     Zusicherungssätze (ZUSICHERUNGS_SCHLUESSEL_LESEN), LESE_TEXTE_EN = die übrigen. Keine Kopie: beide lesen das Modul, das die Lese-App liest. */
  if (!opts.exportHook && typeof sandbox.__LESEN__._abWerkTextsaetzeLesen === 'function') {
    const V = sandbox.__LESEN__;
    const enSicht = (zusicherung) => {
      const satz = V._abWerkTextsaetzeLesen().saetze.en;
      const raus = {};
      if (satz) for (const k of Object.keys(satz.texte)) if (V.ZUSICHERUNGS_SCHLUESSEL_LESEN.includes(k) === zusicherung) raus[k] = satz.texte[k];
      return Object.freeze(raus);
    };
    Object.defineProperty(V, 'ZUSICHERUNG_TEXTE_EN', { get: () => enSicht(true), enumerable: true });
    Object.defineProperty(V, 'LESE_TEXTE_EN', { get: () => enSicht(false), enumerable: true });
  }
  if (!opts.ohneSaat && !opts.exportHook) {
    const V = sandbox.__LESEN__;
    const setDataRoh = V.setData;
    V.setData = (v) => {
      if (v && typeof v === 'object' && !Object.isFrozen(v) && !(v.abWerkMitschrift && Array.isArray(v.abWerkMitschrift.situationen))) {
        v.abWerkMitschrift = Object.assign({}, v.abWerkMitschrift, { situationen: _situationenSaat() });
        // Die Saat ist die Nutzlast des Standard-Produkts — beim echten Öffnen erkennt sie der Fingerabdruck als ab Werk.
        for (const m of v.abWerkMitschrift.situationen) V._alsAbWerkFestgestelltLesen(m);
      }
      return setDataRoh(v);
    };
  }
  return { V: opts.exportHook ? sandbox.__ALT__ : sandbox.__LESEN__, document: documentStub, html, script1, script2, location: locationStub, sandbox };
}

module.exports = {
  _feldUmzuegeEinsetzen,
  ladeLesen, extrahiereScripts, kryptoBlock, sha256,
  LESEN_PATH, BLOCK_HASH_ERWARTET, webcrypto,
};
