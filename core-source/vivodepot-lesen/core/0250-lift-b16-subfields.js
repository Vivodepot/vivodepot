
/* Zwei Unterfelder, unter denen die Übernahme aus der Vorgänger-App bis 22.12.2026 mit der alten Kennung schrieb (Befund
   IMPORT-ALTBESTAND-VERLUST): der Text war gespeichert und nirgends sichtbar. Beim Öffnen zieht er auf das Unterfeld, das KENNUNG_MAPPING
   nennt (welche es sind, sagt `subfieldsKeptUnderFormerKey` im Modul `bereich-ablauf`): ein leeres Ziel wird gesetzt, ein gleiches bleibt, an ein anderes wird angehängt. Die alte Kennung fällt erst, wenn der Text am
   Ziel steht. Markierungen und Stempel an der alten Adresse ziehen mit, ein Schutz wird dabei nie schwächer. Ohne eigene Schemastufe:
   idempotent, und ein älterer Kern kennt die Ziel-Unterfelder. Probe: eine nicht öffentliche. */
function _b16UnterfelderHeben(d) {
  if (!d || !d.sektoren || typeof d.sektoren !== 'object') return d;
  for (const m of KENNUNG_MAPPING) {
    if (!m || !m.istUnterfeld || !(_BEREICH_ABLAUF_LESEN.subfieldsKeptUnderFormerKey || []).includes(m.kennungAlt)) continue;
    const alt = m.kennungAlt.split('/')[1], [adresse, neu] = m.kennungNeu.split('/'), [sektorId, listeId] = adresse.split('.');
    const zeilen = (d.sektoren[sektorId] || {})[listeId];
    for (const z of (Array.isArray(zeilen) ? zeilen : [])) {
      if (!z || typeof z !== 'object' || typeof z[alt] !== 'string') continue;
      const da = z[neu];
      if (da != null && typeof da !== 'string') continue;   // ein Verweis am Ziel: nichts anfassen
      if (!da || !da.trim()) z[neu] = z[alt];
      else if (z[alt].trim() && !da.split(' · ').concat(da).some((t) => t.trim() === z[alt].trim())) z[neu] = da + ' · ' + z[alt];
      delete z[alt];
    }
    for (const abl of NEBENABLAGEN_BEREICH_FELD) {
      const a = d[abl] && typeof d[abl] === 'object' ? d[abl][sektorId] : null;
      if (!a || typeof a !== 'object') continue;
      for (const k of Object.keys(a)) {
        if (k.indexOf('liste:' + listeId + ':') !== 0 || !k.endsWith(':' + alt)) continue;
        const kNeu = k.slice(0, -alt.length) + neu;
        if (!Object.prototype.hasOwnProperty.call(a, kNeu)) a[kNeu] = a[k];
        else if (abl === 'sensibelFelder' && a[k] === true) a[kNeu] = true;
        else if (Array.isArray(a[kNeu]) && Array.isArray(a[k])) a[kNeu] = a[k].concat(a[kNeu]);
        delete a[k];
      }
    }
  }
  return d;
}

/* ── B8 (23.09.2026): Dokumenttyp-Codes, Kern-Stufen 84 und 86 — BYTEGLEICHER Spiegel der zwei Tabellen ──
   Die Lese-App kannte `DOKUMENTTYP_ALT_ZU_NEU_84`/`_L4` nicht. Eine Datei von vor Schema 84 trug die
   deutschen Codes (z. B. `personalausweis`); die Situationsblätter filtern ihre Dokumente aber nach
   den NEUEN Codes (`si.dokumenttypen`, s. unten) — die Dokumente fielen dort still heraus, und eine
   Vorsorge-Zeile zeigte ihren Instrumenttyp unter altem Code. Beide Tabellen stehen im Modul
   `dokumenttypen-frueher`, das auch der Kern liest (Drift-Wächter: tests/lese-app-migrations-paritaet.test.js); die Anwendung spiegelt die Kern-
   Stufen samt Gate: 84 nur `dokumente[].typ`, 86 zusätzlich `provisionInstruments[].instrument`. */
const _DOKUMENTTYPEN_FRUEHER = inhaltAusModul('dokumenttypen-frueher', 'objekt');
const DOKUMENTTYP_ALT_ZU_NEU_84 = _DOKUMENTTYPEN_FRUEHER.schema84 || Object.freeze({});
const DOKUMENTTYP_ALT_ZU_NEU_L4 = _DOKUMENTTYPEN_FRUEHER.schema86 || Object.freeze({});
/* Kern-Stufe 84 → 85 (U2-ADR-424): der Freitext `vj_versicherungen` der Situation Volljährigkeit wird EIN
   Eintrag in finance.privateInsurancePolicies. Wörtlicher Spiegel inkl. Gate und Inhalts-Idempotenz; der
   alte Rohwert bleibt stehen wie im Kern. Läuft auf englischen Bereichen, also NACH der Umschreibung. */
const _SITUATIONSFELDER_FRUEHER = inhaltAusModul('situationsfelder-frueher', 'objekt');
/* Der Freitext eines früheren Situationsfelds wird EIN Eintrag einer Liste (Stufe 84 -> 85). Der alte Wert bleibt stehen; steht der Text
   schon in der Liste, kommt er nicht noch einmal dazu. Kern und Lese-App tragen dieselbe Funktion. */
function _situationstextInListe(ziel, u) {
  const sit = ziel.situationen && ziel.situationen[u.situationId];
  const alt = sit && sit[u.feldId];
  if (typeof alt !== 'string' || !alt.trim()) return;
  const text = alt.trim();
  if (!ziel.sektoren || typeof ziel.sektoren !== 'object') ziel.sektoren = {};
  if (!ziel.sektoren[u.sektorId] || typeof ziel.sektoren[u.sektorId] !== 'object') ziel.sektoren[u.sektorId] = {};
  const sek = ziel.sektoren[u.sektorId];
  const liste = Array.isArray(sek[u.liste]) ? sek[u.liste] : [];
  if (!liste.some((e) => e && e[u.unterfeld] === text)) liste.push({ [u.unterfeld]: text });
  sek[u.liste] = liste;
}
/* ── Kennungs-Umbau „Englisch vor v1" (15.09.2026): alte Dateien öffnen ──────────────
   Angehörige bekommen Dateien, die lange vor dem Umbau erzeugt wurden. Die Schritte aus migrations/reader-legacy.js
   arbeiten wie im Kern die Stufen vor Schema 81 auf den DEUTSCHEN Kennungen (sie spiegeln Migrationen, die
   in deutschen Dateien stattfanden); danach schreibt `_sektorenKennungenUmschreiben` — derselbe
   Code und dieselbe Tabelle wie Kern-Stufe 80→81, eingebacken aus EINER Quelle
   (tools/build-kennung-mapping-region.js) — auf die Kennungen um, die Katalog und Renderer der
   Lese-App kennen. Eine englische Datei läuft unverändert durch: diese Schritte finden keine
   deutschen Bereiche, die Umschreibung kennt die neuen Namen nicht als alt. Roter Beweis:
   die Altdatei-Probe der Lese-App (v515-Testdepot). */
/* AN ENTRY WITHOUT A PLACE. A file of an earlier version can hold an entry that no field of today shows: it differs from the one already there, or it has
   a form the field does not know. The app puts it into the note of the person, as sensitive. The reader changes nothing and says at the note that
   something is there, with the same line as for every entry that is held back. */
const _ENTRIES_WITHOUT_PLACE = new WeakSet();
function _hasContent(x) { return Array.isArray(x) ? x.some(_hasContent) : _isHolder(x) ? Object.values(x).some(_hasContent) : x != null && x !== false && String(x).trim() !== ''; }
const _ROW_KEYS_WITHOUT_FIELD = new Set(['id']);
function _formIsShown(def, value) {
  if (!_hasContent(value)) return true;
  if (def.typ === 'liste') {
    return typeof value === 'string' || Array.isArray(value) && value.every((row) => !_hasContent(row) || (_isHolder(row) && !Array.isArray(row)
      && Object.keys(row).every((id) => { const part = (def.unterFelder || []).find((u) => u.id === id); return part ? _formIsShown(part, row[id]) : _ROW_KEYS_WITHOUT_FIELD.has(id) || !_hasContent(row[id]); })));
  }
  if (Array.isArray(value)) return value.every((x) => _formIsShown(def, x));
  return !_isHolder(value) || istCodierterWert(value) || _hasContent(value.ref) || _hasContent(value.override);
}
function _everyFormIsShown(depot) {
  const docked = Array.isArray(depot.feldDefinitionen) ? depot.feldDefinitionen : [];
  const shown = ([areaId, values]) => !SEKTOR_BY_ID[areaId] || !_isHolder(values) || Object.entries(values).every(([fieldId, value]) => {
    const def = _feldDefLesen(areaId, fieldId);
    if (def && (def.sensibel || ((depot.sensibelFelder || {})[areaId] || {})[fieldId] === true) && feldEingetragen(def, value)) return true;   // its own line says that something is there
    return def ? _formIsShown(def, value) : !_hasContent(value) || docked.some((d) => d && d.sektorId === areaId && d.feldId === fieldId);
  });
  const answered = (values) => !_isHolder(values) || Object.values(values).every((x) => Array.isArray(x) || _formIsShown({}, x));
  return Object.entries(depot.sektoren || {}).every(shown) && Object.values(depot.situationen || {}).every(answered);
}
function _entryWithoutPlaceAt(areaId, fieldId) {
  const note = _LESE_ALTBESTAND.note || {};
  return !!data && _ENTRIES_WITHOUT_PLACE.has(data) && note.area === areaId && note.field === fieldId;
}
function _formerPartLabel(part) {
  const rule = _ALTBESTAND_STUFEN_LESEN.kiVerfuegung || {};
  const list = _feldDefLesen(rule.sektorId, rule.feldId), def = ((list && list.unterFelder) || []).find((u) => u.id === _eigenerWert(rule.unterfelder || {}, part));
  return (def && def.label) || part;
}
function _upgradeOpenedDepot(obj) {
  _registerDepotModules(obj);
  if (!_umzugsModuleDa()) return obj;   // Riegel, s. dort: die Datei bleibt, wie sie ist, und erscheint mit Kennung und Inhalt
  const earlier = { entries: _altbestandNamenLesen(), documentTypes84: DOKUMENTTYP_ALT_ZU_NEU_84, documentTypes86: DOKUMENTTYP_ALT_ZU_NEU_L4,
    label: _formerPartLabel, fill: satzMit, aside: () => { _ENTRIES_WITHOUT_PLACE.add(obj); } };
  READER_LEGACY.beforeRename(obj, earlier);
  // MIG3 (19.09.2026, U2-ADR-187): VOR der Kennungs-Umschreibung, wörtlicher Spiegel der
  // Reihenfolge in depotNormalisieren() (Kern-Stufe 64, vor Stufe 81) — _bereicheVerwaisteRetten
  // erkennt sowohl alte als auch neue Bereichs-Kennungen als „bekannt" (eigene Tabellen-Zeile
  // dafür im Kern-Kommentar), die Reihenfolge selbst ist darum nicht kritisch, bleibt aber
  // identisch zum Kern, damit „Soll ist Gleichheit" auch für den Ablauf gilt, nicht nur das
  // Ergebnis. Ein Bereich, den der Kern nach dem Umbau wieder erkennt und aus `bereicheVerwaist`
  // zurückholt, muss auch hier in `sektoren` erscheinen — sonst sehen Angehörige ihn nicht.
  if (typeof _proIdentitaetUebernehmen === 'function') _proIdentitaetUebernehmen(obj);
  if (typeof _bereicheVerwaisteRetten === 'function') _bereicheVerwaisteRetten(obj);
  if (obj && obj.sektoren && typeof obj.sektoren === 'object') {
    obj.sektoren = _sektorenKennungenUmschreiben(obj.sektoren, KENNUNG_MAPPING);
  }
  // Dieselbe Tabelle für Gültigkeit, Sensibel-Schalter, Codes & Co. — sonst zeigte eine alte Datei
  // ein zurückgehaltenes Feld, weil `sensibelFelder` noch unter dem alten Namen steht.
  /* Befund LESE-APP-MODULE-OHNE-WAHL: die Umschreibung der Logik-Module (hier und in `_nebenablagenKennungenUmschreiben`) liefert bei
     einer Änderung eine NEUE Kopie an derselben Stelle. Ohne Übertragung stünde die Kopie nicht in der Markierung und wirkte. */
  const _logikNichtAngewandt = (obj && Array.isArray(obj.logikModule)) ? obj.logikModule.map(_depotModulNichtAngewandtLesen) : [];
  _nebenablagenKennungenUmschreiben(obj, KENNUNG_MAPPING);
  /* U2-ADR-517 Nr. 5 (Nachtrag 23.12.2026): die Lese-App zieht nichts um. Eine Angabe steht, wo die Datei sie hat; die Umzugstabelle dient nur
     zum Nachschlagen des heutigen Schutzes (_umzugZielSchutzLesen). */
  /* Schema 95 (01.11.2026): ein Wert, der in einen Bereich zieht, den nur die dritte Quelle kennt (Pro teilt Betrieb), liegt erst jetzt dort.
     Wie im Kern (erst die Stufen, dann die Anmeldung der Bereiche) wird die Anmeldung nach dem Umzug noch einmal gemacht; sie ist wiederholbar. */
  try { _bereichsModuleAusDepotAnmeldenLesen(obj); } catch (e) { /* dito — ein fremdes Modul darf das Öffnen nie brechen */ }
  // B8: dieselbe Reihenfolge wie der Kern — Stufe 85 und Korb 1 laufen auf den englischen Kennungen.
  READER_LEGACY.documentTypes(obj, earlier);
  if (obj && typeof obj.schemaVersion === 'number' && obj.schemaVersion < 85) {
    const u = _eigenerWert(_SITUATIONSFELDER_FRUEHER, 'versicherungen'), there = ((obj.sektoren || {})[u.sektorId] || {})[u.liste];
    if (!Array.isArray(there) && _hasContent(there) && _hasContent(((obj.situationen || {})[u.situationId] || {})[u.feldId])) _ENTRIES_WITHOUT_PLACE.add(obj);   // the step puts a list in its place
    _situationstextInListe(obj, u);
  }
  _korb1MehrwertigMigrieren(obj);
  _b16UnterfelderHeben(obj);
  if (obj && Array.isArray(obj.logikModule)) {
    obj.logikModule = obj.logikModule.map((m) => _logikModulKennungenUmschreiben(m, KENNUNG_MAPPING));
  }
  if (obj && Array.isArray(obj.logikModule)) obj.logikModule.forEach((m, i) => { if (_logikNichtAngewandt[i] && m && typeof m === 'object') _DEPOT_NICHT_ANGEWANDT_LESEN.add(m); });
  if (obj && typeof obj.schemaVersion === 'number' && obj.schemaVersion < 90 && !_everyFormIsShown(obj)) _ENTRIES_WITHOUT_PLACE.add(obj);
  // Stage 115 of the app writes these into the note; the reader says that something is there.
  if (obj && obj.schemaVersion < 115
    && heldBackEntries(obj, PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88, _SITUATIONSFELDER_FRUEHER.personenstand).length) _ENTRIES_WITHOUT_PLACE.add(obj);
  return obj;
}
let data = null;                 // entschlüsseltes Depot (read-only)
let leseModus = 'anker';         // 'anker' | 'sub'
let subInfo = null;              // { inhaberin, bezeichnung } bei Sub-Depot
let klartextWarnung = false;     // unverschlüsselter JSON-Export
let scannedCard = null;        // { stand, zeilen } aus Notfall-Cache oder QR
let qrTeile = new Map();         // id → { n, stuecke: Map<i,payload> }  (Mehr-Teile-QR)

/* ── kleine Helfer (faithful zur Bürger-App) ──────────────────────────────── */
/* R4-1-Fund (17.09.2026): maskierte bis hierhin nur &, < und > — das reicht für
   Textknoten, nicht für Attribute (`data-anlass-feld="' + escapeHTML(f.label) + '"'` u. Ä.).
   Ein Label aus einer fremden, unverschlüsselten Datei konnte mit einem Anführungszeichen aus
   dem Attribut ausbrechen und ein zweites einschleusen (Zwilling des Kern-Fundes, dort am
   16.09.2026 in vivodepot.html behoben — hier war die eigene Kopie der Lese-App nie nachgezogen). */
function escapeHTML(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* U2-ADR-362-Interceptor, WÖRTLICH gespiegelt aus dem Kern (vivodepot.html: _markeName()) —
   Folgeauftrag (10.09.2026): „die Lese-App bekommt Branding", direkt gebaut auf
   dem eigenen Befund dieses Auftrags, dass ihr einziger `brandingModule`-Bezug (MODUL_SLOTS,
   modulHerkunftBerechnen) reine Provenienz-ZÄHLUNG war, nie ein Wert-Lesezugriff. DERSELBE
   Mechanismus wie der Kern (letztes Element von `data.brandingModule` gewinnt), KEIN zweiter
   Weg. Rückfall: seit der Lese-App je Rezept (04.12.2026) der Name aus AB_WERK_BRANDING_PRODUKT, den der
   Konfektionierer wie im Kern einbackt (_abWerkMarkeLesen unten); in der allgemeinen Lese-App ohne Produkt
   bleibt die Region null und der Rückfall der native Name. `data` ist die FREMDE, gerade
   geöffnete Depot-Datei — nie eine eingebackene Konstante dieser Datei selbst (sonst bliebe die
   Marke des vorigen Depots am nächsten hängen, s. _markeAnzeigeAnwenden()/entladen() unten). */
/* Lese-App je Rezept (04.12.2026): der Platz des Produkts, gefüllt vom Konfektionierer aus dem Branding-Modul des Rezepts
   (AB_WERK_REGIONEN, dateien), wie AB_WERK_BRANDING_PRODUKT im Kern. Die allgemeine Lese-App trägt null. Gelesen werden nur
   Name und Domain, als reiner Text. Probe: tests/lese-app-konfektion.test.js. */
/* AB_WERK_BRANDING_PRODUKT:BEGIN */
const AB_WERK_BRANDING_PRODUKT = null;
/* AB_WERK_BRANDING_PRODUKT:END */
function _abWerkMarkeLesen(feld) {
  const m = AB_WERK_BRANDING_PRODUKT;
  const w = (m && typeof m === 'object' && !Array.isArray(m) && typeof m[feld] === 'string') ? m[feld].trim() : '';
  return (w && w.length <= 200 && !_nichtReinerTextLesen(w)) ? w : null;
}
function _markeName() {
  try {
    const liste = _depotModuleWirksamLesen((data && Array.isArray(data.brandingModule)) ? data.brandingModule : []);   // LESE-APP-MODULE-OHNE-WAHL
    const letztes = liste.length ? liste[liste.length - 1] : null;
    if (letztes && typeof letztes.name === 'string' && letztes.name.trim()) return letztes.name.trim();
  } catch (e) { /* kein offenes Depot — Rueckfall gilt */ }
  return _abWerkMarkeLesen('name') || HERKUNFTSORT_ANGABEN.urheberin.marke;
}
/* Setzt den Tab-Titel — die Lese-App hatte dafür bislang KEINEN Aufrufort (anders als der Kern:
   `<title>` stand rein statisch im HTML-Kopf, nie von JS berührt). Wird sowohl beim Öffnen
   (renderVollExport()) als auch beim Schliessen (entladen()) gerufen: ein weißgelabeltes Depot
   darf seine Marke nicht am nächsten, unbeteiligten Depot (oder am leeren Eingangsschirm)
   hängen lassen — dieselbe Bluten-Sorge wie beim Kern-Reset (U2-ADR-182 Task 4). */
/* White Label Fall 2 (16.09.2026): wörtlicher Spiegel von `_markePlatzhalterAufloesen` im Kern.
   Seit U2-ADR-371/374 tragen Texte die handelnde Marke als {marke}; erreicht so ein Text die
   Lese-App (angedockter Textsatz, Bereichs-Hinweis), stand dort vorher wörtlich „{marke}".
   `_markeDomain` hat hier denselben Rückfall wie `_markeName`: den Platz des Produkts, sonst den nativen Wert. */
function _markeDomain() {
  try {
    const liste = _depotModuleWirksamLesen((data && Array.isArray(data.brandingModule)) ? data.brandingModule : []);   // LESE-APP-MODULE-OHNE-WAHL
    const letztes = liste.length ? liste[liste.length - 1] : null;
    if (letztes && typeof letztes.domain === 'string' && letztes.domain.trim()) return letztes.domain.trim();
  } catch (e) { /* kein offenes Depot — Rueckfall gilt */ }
  return _abWerkMarkeLesen('domain') || (HERKUNFTSORT_ADRESSEN ? new URL(HERKUNFTSORT_ADRESSEN.impressum).hostname : '');
}
function _markePlatzhalterAufloesen(text) {
  if (typeof text !== 'string') return text;
  if (text.indexOf('{marke_domain}') < 0 && text.indexOf('{marke}') < 0) return text;
  return text.split('{marke_domain}').join(_markeDomain()).split('{marke}').join(_markeName());
}
function _markeAnzeigeAnwenden() {
  try { document.title = _markeName() + ' · ' + STRINGS.topbarLesen; } catch (e) { /* defensiv */ }
}

/* Nachtrag 13.09.2026 (Auftrag) — derselbe Befund, eine Ebene weiter: U2-ADR-400 hatte
   den NAME/Titel-Teil dieser Lücke oben geschlossen und den Farb-Teil ausdrücklich REST-OFFEN
   geführt ("die Lese-App bleibt strukturell blind für Branding — kein CSS-Hook"). Genau das
   holt dieser Block nach: WÖRTLICH gespiegelt aus dem Kern (vivodepot.html: `_BRANDING_HEX_MUSTER`,
   `_brandingKontrastVerhaeltnisHex`, `_brandingTopbarKontrastText`, `_VD_BRANDING_TOPBAR_CSS_
   EIGENSCHAFTEN`, `_brandingProduktTopbarAnwenden`) — dieselbe WCAG-AA-Kontrastformel, dieselben
   CSS-Variablennamen, damit `.topbar` in dieser Datei dieselbe Fallback-Kette tragen kann wie im
   Kern. Die AA-Zusicherung muss zur Laufzeit hergestellt werden (Institutionsfarbe ist beliebiger,
   im FREMDEN Depot gespeicherter Hex, keine handgeprüfte Palette) — sonst wäre die Zusicherung
   für ein weißgelabeltes Depot leer. Weist die Farbe zurück (kein Text-Kandidat erreicht 4.5:1),
   statt einen Kandidaten unter dem AA-Maß durchzulassen: dieselbe Produktentscheidung wie im Kern. */
const _BRANDING_HEX_MUSTER = /^#[0-9a-fA-F]{6}$/;
function _brandingSrgbKanalLinear(kanal) {
  const c = kanal / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function _brandingRelativeLeuchtdichteHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = _brandingSrgbKanalLinear((n >> 16) & 255);
  const g = _brandingSrgbKanalLinear((n >> 8) & 255);
  const b = _brandingSrgbKanalLinear(n & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function _brandingKontrastVerhaeltnisHex(hexA, hexB) {
  const la = _brandingRelativeLeuchtdichteHex(hexA), lb = _brandingRelativeLeuchtdichteHex(hexB);
  const hell = Math.max(la, lb), dunkel = Math.min(la, lb);
  return (hell + 0.05) / (dunkel + 0.05);
}
const _VD_BRANDING_TOPBAR_TEXT_KANDIDATEN = _lesenGestaltungWert('topbarText', []);
// Der Mindestkontrast ist die Schutzregel des Kerns; der Bau verlangt im Modul dieselbe Zahl. Fehlt sie oder taugt sie nicht, trägt keine Farbe.
function _gestaltungsGrenze(wert) { return typeof wert === 'number' && isFinite(wert) && wert > 0 ? wert : Infinity; }
const _VD_BRANDING_TOPBAR_MIN_KONTRAST = _gestaltungsGrenze(_lesenGestaltungWert('kontrastMindest', null));
function _brandingTopbarKontrastText(farbePrimaerHex) {
  let bester = null, besterVerhaeltnis = 0;
  for (const kandidat of _VD_BRANDING_TOPBAR_TEXT_KANDIDATEN) {
    const v = _brandingKontrastVerhaeltnisHex(kandidat, farbePrimaerHex);
    if (v > besterVerhaeltnis) { besterVerhaeltnis = v; bester = kandidat; }
  }
  return besterVerhaeltnis >= _VD_BRANDING_TOPBAR_MIN_KONTRAST ? bester : null;
}
const _VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN = Object.freeze({
  primaer: '--vd-branding-topbar-primaer',
  sekundaer: '--vd-branding-topbar-sekundaer',
  text: '--vd-branding-topbar-text',
});
/* Wird sowohl beim Öffnen (renderVollExport()) als auch beim Schliessen (entladen()) gerufen —
   dieselben zwei Aufruforte wie _markeAnzeigeAnwenden() oben, aus demselben Grund: ein
   weißgelabeltes Depot darf seine Farbe nicht am nächsten, unbeteiligten Depot (oder am leeren
   Eingangsschirm) hängen lassen. Re-validiert die Form selbst (nie blind der FREMDEN Depot-Datei
   vertrauen), obwohl der Kern `farbePrimaer` beim Schreiben bereits gegen dasselbe Muster prüft —
   Verteidigung in der Tiefe, dieselbe Haltung wie `_verweisZielGeprueft` im Kern.

   TRÄGER DER CSS-VARIABLEN, geklärte Frage (13.09.2026): im Kern sind
   `--vd-branding-topbar-*` ausdrücklich FALL-2-EIGEN (U2-ADR-297) — nur die Vor-Depot-
   Konfiguration darf sie füllen, ein in einem Depot angedocktes Fall-1-Modul NIE, sonst könnte
   eine weniger vertrauenswürdige Quelle die Kopfzeile der vertrauenswürdigeren nachmachen. Diese
   Trennung braucht zwei tatsächlich verschiedene Quellen, um überhaupt etwas zu bedeuten. Die
   Lese-App hat nur EINE: sie öffnet immer eine FREMDE Depot-Datei, es gibt kein
   AB_WERK_BRANDING_PRODUKT- oder Vor-Depot-Konfiguration-Äquivalent hier (s. Kopf-Kommentar zu
   `_markeName()` oben) — dieselbe `data.brandingModule`-Liste trägt bereits Name UND Farbe, exakt
   wie von einem parallelen Strang für den Namen entschieden und akzeptiert. Fall 1/Fall 2 ist hier keine vergessene
   Trennung, sondern eine nicht anwendbare Kategorie: es gibt nur einen Aufrufort
   (renderVollExport()/entladen()), keinen zweiten, dem gegenüber abzugrenzen wäre. Die
   Variablennamen sind trotzdem dieselben wie im Kern — bewusst, für dieselbe CSS-Fallback-Form
   in beiden Dateien —, tragen hier aber NICHT dieselbe Fall-2-Exklusivitäts-Zusicherung. */
function _markeFarbeAnwenden() {
  const r = (typeof document !== 'undefined') ? document.documentElement : null;
  if (!r || !r.style) return;
  try {
    const liste = _depotModuleWirksamLesen((data && Array.isArray(data.brandingModule)) ? data.brandingModule : []);   // LESE-APP-MODULE-OHNE-WAHL
    const letztes = liste.length ? liste[liste.length - 1] : null;
    const primaerRoh = (letztes && typeof letztes.farbePrimaer === 'string') ? letztes.farbePrimaer : null;
    const primaer = (primaerRoh && _BRANDING_HEX_MUSTER.test(primaerRoh)) ? primaerRoh : null;
    const text = primaer ? _brandingTopbarKontrastText(primaer) : null;
    if (primaer && text) {
      r.style.setProperty(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN.primaer, primaer);
      r.style.setProperty(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN.text, text);
      const sekundaerRoh = (letztes && typeof letztes.farbeSekundaer === 'string') ? letztes.farbeSekundaer : null;
      const sekundaer = (sekundaerRoh && _BRANDING_HEX_MUSTER.test(sekundaerRoh)) ? sekundaerRoh : null;
      if (sekundaer) {
        r.style.setProperty(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN.sekundaer, sekundaer);
      } else if (typeof r.style.removeProperty === 'function') {
        r.style.removeProperty(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN.sekundaer);
      }
    } else {
      for (const eigenschaft of Object.values(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN)) {
        if (typeof r.style.removeProperty === 'function') r.style.removeProperty(eigenschaft);
      }
    }
  } catch (e) { /* defensiv, gleiche Kategorie wie _markeAnzeigeAnwenden */ }
}

/* Nachtrag 13.09.2026 (Fund, direkt im Anschluss an U2-ADR-408) — „die Lese-App färbt
   jetzt ihre Kopfzeile, aber ihre Palette ist weiter Vivodepot": ohne diesen Block stünde
   grüner Text auf warmem Grund unter einer partnerfarbenen Kopfzeile. WÖRTLICH aus dem Kern
   gespiegelt (`_hexZuRgb`, `_brandingHexZuHsl`, `_brandingHslZuHex`,
   `_brandingMarkentonTragfaehig`) — reine Farb-Mathematik ohne Bindungs-Annahme, trägt keinen
   Unterschied zwischen Fall 1/2 in sich. NICHT gespiegelt: `_brandingPaletteAbleiten` selbst —
   ihr Rumpf braucht `palette['--salbei-dunkel']` für `--auf-akzent` (Text AUF der Marken-
   Fläche), und die Lese-App hat dafür keine Rolle: `--akzent` trägt hier MODUS-Bedeutung
   (anker/sub/notfall, s. `setModusFarbe()`, auf jedem Render neu gesetzt) statt Marken-
   Erscheinung — dieselbe Ausschluss-Klasse wie `--modus-notfall` & Co. im Kern (Bedeutung,
   nicht Marke), nicht ihretwegen vergessen. Bräuchte diese Rolle die Marke mit, würde
   `setModusFarbe()` sie auf jedem Render sofort wieder überschreiben — eine stumme Race, keine
   Zusicherung. Kein `--auf-akzent`-Bedarf ohne Akzent-Rolle, also entfällt der Schritt ganz.

   NACHGEMESSEN, nicht angenommen (Nachfrage, 13.09.2026): gibt es einen Render-Einstieg,
   der VOR `setModusFarbe()` zeichnet und darum kurz das statische `:root`-Literal (#4F6539)
   zeigt? Nein — `boot()` ruft ausschliesslich `renderWelcome()`/`renderEmpfaengerQrPasswort()`,
   und JEDE render*-Funktion dieser Datei ruft `setModusFarbe()` selbst, vor ihrem eigenen
   `wrap.innerHTML =`-Schreibzugriff (grep "setModusFarbe" gegen jede render*-Funktion bestätigt
   das). Da JS einläufig ist, gibt es zwischen den beiden Aufrufen keinen Frame, in dem der
   Browser malen könnte — kein Schirm zeigt je das Literal statt der Modusfarbe. Gilt nur für
   `--akzent`/`setModusFarbe()`; für die FÜNF Palette-Tokens hier oben stellt sich die Frage
   nicht, weil sie nichts Analoges zu einem "Modus-Ausgangswert" haben — ohne Branding-Modul
   bleibt schlicht der `:root`-Wert stehen, das ist kein Zwischenzustand, sondern der Ruhezustand
   selbst (s. `raeumen()` unten). */
function _hexZuRgb(hex) {
  if (typeof hex !== 'string' || typeof _BRANDING_HEX_MUSTER === 'undefined' || !_BRANDING_HEX_MUSTER.test(hex)) return null;
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function _brandingHexZuHsl(hex) {
  const rgb = _hexZuRgb(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((k) => k / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (d) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}
function _brandingHslZuHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const kanal = (n) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))));
  };
  const zwei = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return '#' + zwei(kanal(0)) + zwei(kanal(8)) + zwei(kanal(4));
}
function _brandingMarkentonTragfaehig(hex) {
  if (!_brandingHexZuHsl(hex)) return null;
  return _brandingTopbarKontrastText(hex) ? hex : null;
}
/* Eigene Rollen-Tabelle, nicht die des Kerns — s. Kopf-Kommentar oben, warum
   `_brandingPaletteAbleiten` nicht passt. Fünf statt sechzehn Rollen: nur die rein dekorativen
   Tokens, keine Akzent-Familie. Deckel/Zielhelligkeit sind trotzdem NICHT neu geschätzt, sondern
   vom Kern übernommen — der Datei-Kopf oben hält fest, dass diese fünf Tokens wertGLEICH zu
   Kern-Tokens sind (--tinte=--ink, --tinte-weich=--ink2, --leer=--ink3, --linie=--line,
   --flaeche-warm=--papier-bereich): dieselbe Herleitung gilt darum unverändert. `--flaeche`
   (#ffffff) bleibt aussen vor, wie `--white` im Kern — echte Neutrale, keine Marken-Rolle. Kein
   `--success`-Äquivalent in dieser App, also nichts zur vierten ADR-408-Klausel nachzuziehen. */
const _LESEN_BRANDING_PALETTE_ROLLEN = _tiefEingefroren(_lesenGestaltungWert('paletteRollen', []));
/* Dieselben Paare, an denen die eigene Palette dieser App heute gemessen ist (s. Datei-Kopf):
   15.01 · 6.99 · 4.91 · 4.75. Das Minimum liegt bei --leer/--flaeche-warm auf 4.75 — über dem
   WCAG-AA-Mass, nicht knapp darauf; die Latte selbst bleibt trotzdem die allgemeine WCAG-Zahl,
   nicht die eigene Bestmarke. --flaeche ist keine Rolle (s. oben) und wird darum als Literal
   geführt, nicht aus der abgeleiteten Palette gelesen. */
const _LESEN_BRANDING_PALETTE_PAARE = _tiefEingefroren(_lesenGestaltungWert('palettePaare', []));
const _LESEN_BRANDING_PALETTE_MIN_KONTRAST = _VD_BRANDING_TOPBAR_MIN_KONTRAST;
function _lesenPaletteAbleiten(farbePrimaerHex) {
  const primaer = _brandingMarkentonTragfaehig(farbePrimaerHex);
  if (!primaer || !_LESEN_ERSCHEINUNG_AB_WERK['--flaeche'] || !_LESEN_BRANDING_PALETTE_ROLLEN.length || !_LESEN_BRANDING_PALETTE_PAARE.length) return null;
  const [h, sMarke, lMarke] = _brandingHexZuHsl(primaer);
  const roh = {};
  for (const [token, deckel, zielHelligkeit] of _LESEN_BRANDING_PALETTE_ROLLEN) {
    roh[token] = [h, Math.min(sMarke, deckel), zielHelligkeit];
  }
  const hexVon = (token) => (token === '--flaeche') ? _LESEN_ERSCHEINUNG_AB_WERK['--flaeche'] : _brandingHslZuHex(roh[token][0], roh[token][1], roh[token][2]);
  for (const [vorne, hinten] of _LESEN_BRANDING_PALETTE_PAARE) {
    for (let i = 0; i < 100; i++) {
      if (_brandingKontrastVerhaeltnisHex(hexVon(vorne), hexVon(hinten)) >= _LESEN_BRANDING_PALETTE_MIN_KONTRAST) break;
      if (roh[vorne][2] <= 0) break;
      roh[vorne][2] = Math.max(0, roh[vorne][2] - 0.01);
    }
  }
  const palette = {};
  for (const [token] of _LESEN_BRANDING_PALETTE_ROLLEN) palette[token] = hexVon(token);
  for (const [vorne, hinten] of _LESEN_BRANDING_PALETTE_PAARE) {
    const hintenWert = (hinten === '--flaeche') ? _LESEN_ERSCHEINUNG_AB_WERK['--flaeche'] : palette[hinten];
    if (_brandingKontrastVerhaeltnisHex(palette[vorne], hintenWert) < _LESEN_BRANDING_PALETTE_MIN_KONTRAST) return null;
  }
  return palette;
}
/* Wird sowohl beim Öffnen (renderVollExport()) als auch beim Schliessen (entladen()) gerufen —
   dieselben Aufruforte wie _markeFarbeAnwenden() daneben, aus demselben Grund. Eigene Funktion,
   nicht in _markeFarbeAnwenden() gefaltet: derselbe Trennungsgrund wie im Kern
   (_brandingProduktTopbarAnwenden vs. _brandingPaletteAnwenden sind ebenfalls zwei Funktionen). */
function _markePaletteAnwenden() {
  const r = (typeof document !== 'undefined') ? document.documentElement : null;
  if (!r || !r.style) return;
  const raeumen = () => {
    for (const [token] of _LESEN_BRANDING_PALETTE_ROLLEN) {
      if (typeof r.style.removeProperty === 'function') r.style.removeProperty(token);
    }
  };
  try {
    const liste = _depotModuleWirksamLesen((data && Array.isArray(data.brandingModule)) ? data.brandingModule : []);   // LESE-APP-MODULE-OHNE-WAHL
    const letztes = liste.length ? liste[liste.length - 1] : null;
    const primaerRoh = (letztes && typeof letztes.farbePrimaer === 'string') ? letztes.farbePrimaer : null;
    if (!primaerRoh || !_BRANDING_HEX_MUSTER.test(primaerRoh)) { raeumen(); return; }
    const palette = _lesenPaletteAbleiten(primaerRoh);
    if (!palette) { raeumen(); return; }
    for (const [token, wert] of Object.entries(palette)) r.style.setProperty(token, wert);
  } catch (e) { /* defensiv, gleiche Kategorie wie _markeFarbeAnwenden */ }
}

/* U2-ADR-473 W2 — Branding v2: das Token-Profil (`erscheinung.tokens.basis`) erreicht die Lese-App. Übertragen werden NUR Farben,
   über die feste Zuordnung auf die Tokens dieser App (s. :root, jede Zeile mit ihrem Kern-Gegenstück); Schrift erst mit W4. Nur die
   Ebene `basis`: diese App hat weder Nacht noch Hochkontrast. Quelle wie bei Name und Palette: das letzte wirksame
   `data.brandingModule` des geöffneten Depots. Die Lese-App kennt kein Produkt und prüft keine Signatur dieses Felds; darum prüft
   sie hier selbst, was sie sehen kann, und lehnt das GANZE Profil ab: Fassung, Form, ungültiger Hex, ein gesperrter Bedeutungs-
   Token in irgendeiner Ebene oder ein Paar unter AA auf den Werten dieser App. Die Sperrliste ist eine byte-gleiche Kopie von
   `ERSCHEINUNG_PROFIL_GESPERRT` im Kern (tests/lese-app-branding-v2-erscheinung.test.js hält beide gleich). */
/* ERSCHEINUNG-GESPERRT-LESEN:BEGIN — in der Quelldatei leer; vom Bau gefüllt aus tools/ab-werk-listen-modul.json (erscheinungGesperrt) */
const _LESEN_ERSCHEINUNG_GESPERRT = Object.freeze([
]);
/* ERSCHEINUNG-GESPERRT-LESEN:END */
const _LESEN_ERSCHEINUNG_AB_WERK = _lesenGestaltungWert('abWerk', {});   // dieselben Werte wie LESEN-TAG im Stil des Moduls
const _LESEN_ERSCHEINUNG_PAARE = _tiefEingefroren(_lesenGestaltungWert('erscheinungPaare', []));
/* Liefert `{ gueltig, grund, werte }` — `werte` in den Namen DIESER App. */
function _lesenErscheinungPruefen(modul) {
  const nein = (grund) => ({ gueltig: false, grund, werte: null });
  const e = modul && typeof modul === 'object' ? modul.erscheinung : null;
  if (e == null) return { gueltig: true, grund: null, werte: null };
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 2) return nein('erscheinung-erst-ab-fassung-2');
  if (typeof e !== 'object' || Array.isArray(e)) return nein('erscheinung-kein-objekt');
  const ebenen = e.tokens;
  if (ebenen == null) return { gueltig: true, grund: null, werte: null };
  if (!_LESEN_ERSCHEINUNG_AB_WERK['--flaeche']) return nein('erscheinung-ohne-ab-werk');   // ohne Ab-Werk-Werte kein Kontrastmaß
  if (!_LESEN_ERSCHEINUNG_GESPERRT.length || !_LESEN_ERSCHEINUNG_PAARE.length) return nein('erscheinung-ohne-regeln');   // ohne Sperrliste und Kontrastpaare kein Profil
  if (typeof ebenen !== 'object' || Array.isArray(ebenen)) return nein('erscheinung-tokens-kein-objekt');
  for (const ebene of Object.keys(ebenen)) {
    const te = ebenen[ebene];
    if (!te || typeof te !== 'object' || Array.isArray(te)) return nein('erscheinung-ebene-kein-objekt');
    if (Object.keys(te).some((n) => _LESEN_ERSCHEINUNG_GESPERRT.indexOf(n) >= 0)) return nein('erscheinung-token-gesperrt');
  }
  const t = ebenen.basis || {};
  const zuordnung = _lesenGestaltungWert('zuordnung', {});   // Token-Name des Profils -> Name dieser App, aus dem Modul
  const werte = {};
  for (const [name, wert] of Object.entries(t)) {
    const ziel = Object.prototype.hasOwnProperty.call(zuordnung, name) ? zuordnung[name] : null;
    if (!ziel) continue;   // Längen, Schatten, übrige Farben: nicht Teil dieser App
    if (typeof wert !== 'string' || !_BRANDING_HEX_MUSTER.test(wert)) return nein('erscheinung-token-verworfen');
    werte[ziel] = wert;
  }
  const wirksam = (n) => (Object.prototype.hasOwnProperty.call(werte, n) ? werte[n] : _LESEN_ERSCHEINUNG_AB_WERK[n]);
  for (const [vorne, hinten] of _LESEN_ERSCHEINUNG_PAARE) {
    if (_brandingKontrastVerhaeltnisHex(wirksam(vorne), wirksam(hinten)) < _LESEN_BRANDING_PALETTE_MIN_KONTRAST) return nein('erscheinung-kontrast');
  }
  return { gueltig: true, grund: null, werte: Object.keys(werte).length ? werte : null };
}
let _lesenErscheinungGesetzt = [];
/* Räumen und Setzen sind getrennt, weil die Palette DAZWISCHEN läuft (renderVollExport/entladen): räumen → Palette → setzen.
   So überschreibt das Profil die Palette, und das Räumen nimmt nie einen Wert weg, den die Palette gerade erst gesetzt hat. */
function _markeErscheinungRaeumen() {
  const r = (typeof document !== 'undefined') ? document.documentElement : null;
  if (!r || !r.style || typeof r.style.removeProperty !== 'function') { _lesenErscheinungGesetzt = []; return; }
  for (const name of _lesenErscheinungGesetzt) r.style.removeProperty(name);
  _lesenErscheinungGesetzt = [];
}
function _markeErscheinungAnwenden() {
  const r = (typeof document !== 'undefined') ? document.documentElement : null;
  if (!r || !r.style) return null;
  try {
    const liste = _depotModuleWirksamLesen((data && Array.isArray(data.brandingModule)) ? data.brandingModule : []);   // LESE-APP-MODULE-OHNE-WAHL
    const letztes = liste.length ? liste[liste.length - 1] : null;
    const p = _lesenErscheinungPruefen(letztes);
    if (!p.gueltig || !p.werte) return p;
    for (const [name, wert] of Object.entries(p.werte)) { r.style.setProperty(name, wert); _lesenErscheinungGesetzt.push(name); }
    return p;
  } catch (e) { return null; }
}
function tiefKopie(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
// Spiegel des Kerns: über die Formatstelle (kurz), Format nach der Regel der Datei.
function datumKurz(iso) {
  const raus = datumAnzeigen(iso, { kurz: true });
  return raus == null ? '' : raus;
}

// standKurz — nur fuer das Stand-Feld der Notfall-Sicht: Datum UND Uhrzeit.
// Der Cache wird mehrmals taeglich geschrieben; die Vertrauensperson liest das Feld
// fuer genau eine Frage — wie frisch ist das hier. Ein Tagesdatum beantwortet sie
// nicht. Bewusst ABSOLUT, keine relative Angabe („vor 2 Stunden"): die wird falsch,
// sobald die Seite liegen bleibt, und verlangt eine Rechnung im unguenstigsten Moment.
function standKurz(iso) {
  const s = String(iso || '');
  // Ein reiner Kalendertag traegt keine Uhrzeit — dann auch keine erfinden.
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return datumKurz(s);
  const d = new Date(s);
  if (isNaN(d.getTime())) return datumKurz(s);
  return _datumMitUhrzeit(datumKurz(s), d);
}

/* ── feldRohwert — DIESELBE AUSSAGE wie im Kern, nicht derselbe Code ─────────────────
   M1 Zug 5 / Zug 5 (18.08.2026), A322 Befund 2 / Registerposten A328.

   DER BEFUND: Der Kern hat seit Zug 3 EINE Auflösung „gib mir den geltenden Rohwert dieses
   Feldes". Sie erreicht die Lese-App nicht — eine zweite Datei ist kein Aufrufer. Die
   Lese-App las `daten[f.id]` und kannte `feldGueltigkeit` an keiner Stelle. Nach dem Umzug
   (Zug 1/Zug 2) liegen die vierzehn Ablaufdaten dort; sechs davon sind nicht sensibel und
   gehen im Klartext-Export mit. Ohne diese Auflösung erschienen sie in der Lese-App als
   NICHTS — nicht zu unterscheiden von „nichts hinterlegt", und das ist die Sicht, die eine
   Bürgerin einer Institution vorlegt.

   DAS KRITERIUM IST DIE MARKE, wie im Kern. Sie steht darum auch hier an den vierzehn
   Felddeklarationen; die Paritäts-Probe Kern/Lese-App hält beide Seiten deckungsgleich,
   damit aus dem Spiegel keine Nachpflege-Stelle wird.

   OHNE MARKE ÄNDERT SICH NICHTS: jedes andere Feld liest genau seinen Bereichswert.

   Nachtrag 23.08.2026 (Auftrag „Die Feld-Remarkierung"): derselbe Zwilling `giltAb` wie im
   Kern (dort seit A445) — `finance.companyPensionAgreedStartDate` trägt ihn jetzt, und ohne diesen Zweig
   wäre sein Wert hier verschwunden, nicht falsch angezeigt. Dieselbe Aussage wie im Kern,
   nicht derselbe Code: `laeuftAb` liest `.bis`, `giltAb` liest `.von`. */
function feldHatMarke(feld, marke) {
  return !!(feld && Array.isArray(feld.marken) && feld.marken.indexOf(marke) !== -1);
}
function feldRohwert(sektorId, feld, sektorDaten) {
  try {
    const sd = (sektorDaten && typeof sektorDaten === 'object') ? sektorDaten : {};
    const imBereich = sd[feld && feld.id];
    const endet = feldHatMarke(feld, 'laeuftAb');
    const beginnt = feldHatMarke(feld, 'giltAb');
    if (!endet && !beginnt) return imBereich;
    const proBereich = data && data.feldGueltigkeit && data.feldGueltigkeit[sektorId];
    const e = proBereich && proBereich[feld.id];
    if (endet) {
      const bis = (e && typeof e === 'object' && typeof e.bis === 'string') ? e.bis : null;
      return bis || imBereich;
    }
    const von = (e && typeof e === 'object' && typeof e.von === 'string') ? e.von : null;
    return von || imBereich;
  } catch (err) { return undefined; }
}

/* ── feldEingetragen — generische Leer-Prüfung (faithful) ──────────────────── */
function feldEingetragen(feld, wert) {
  // `verweis` (12.09.2026, Kern-Spiegel): „eingetragen" heißt „die Definition trägt ein Ziel" —
  // die externe Adresse ist ein fixer Definitions-Wert, kein Bürgerin-Eintrag (wert bleibt für
  // diesen Typ immer leer). VOR dem `wert == null`-Kurzschluss, s. wortgleiche Stelle im Kern.
  if (feld && feld.typ === 'verweis') return typeof feld.ziel === 'string' && feld.ziel.trim() !== '';
  if (wert == null) return false;
  if (feld && feld.typ === 'refMehrfach') {
    return Array.isArray(wert) && wert.some(e => e && ((typeof e.ref === 'string' && e.ref !== '') || (typeof e.override === 'string' && e.override.trim() !== '')));
  }
  if (typeof wert === 'string') return wert.trim() !== '';
  if (typeof wert === 'number') return Number.isFinite(wert);
  if (typeof wert === 'boolean') return wert === true;
  if (Array.isArray(wert)) {
    if (feld && Array.isArray(feld.unterFelder) && feld.unterFelder.length) {
      return wert.some(eintrag =>
        feld.unterFelder.some(uf => feldEingetragen(uf, eintrag && eintrag[uf.id])));
    }
    return wert.length > 0;
  }
  if (typeof wert === 'object') {
    if ('ref' in wert || 'override' in wert) {
      const refOk = typeof wert.ref === 'string' && wert.ref !== '';
      const ovOk  = typeof wert.override === 'string' && wert.override !== '';
      return refOk || ovOk;
    }
    return Object.keys(wert).length > 0;
  }
  return false;
}

/* ── Sensibel-Zurückhaltung (faithful, read-only) ──────────────────────────
   „Die Lese-App wird nirgends mitgemessen", Befund 2 (12./13.08.2026):
   Die Lese-App prüfte `sensibel` nirgends — weder das Schema-Flag noch die Bürger-
   Überschreibung (`data.sensibelFelder`). Wer ein fremdes Depot liest, sah jedes Feld,
   das der Kern in seinen eigenen Exportwegen zurückhält. Wortgleicher Spiegel des Kerns
   (`feldSensibelUeberschreibung`/`feldIstSensibel`/`unterfeldIstSensibel`,
   vivodepot.html) — OHNE das `inklSensibel`-Gegenstück: die Lese-App hat keine „eigene
   Ansicht der Bürgerin" (das ist der Kern), jede Sicht hier ist eine dritte Person. Die
   Zurückhaltung gilt darum unbedingt, kein Umschalt-Pfad. */
function feldSensibelUeberschreibung(sektorId, feldId) {
  const m = (data && data.sensibelFelder) || {};
  const sekt = m[sektorId];
  if (!sekt || !Object.prototype.hasOwnProperty.call(sekt, feldId)) return undefined;
  return !!sekt[feldId];
}
