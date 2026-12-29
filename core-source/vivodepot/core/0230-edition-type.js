
/* ── Versions-Check: die signierte Fassungsdatei (U2-ADR-097 §1, Ausnahme der gehosteten Fassung; 09.12.2026) ─────────
   Die Datei ist ein JWS (ES256 aus der Secure Enclave), `typ` vivodepot/fassung, mit `fassung`, `datum`, `sha256`, `iat`,
   `exp` und dem Ausgabestellen-Zertifikat `ausstellerZertifikatJws` in der Nutzlast (Muster tools/lib/rezept-signatur-pruefen.js).
   Kette: ANKER_SATZ → Ausgabestelle mit `rolle` fassung → Signatur. Es gibt keinen zweiten Anker; weil Rezepte mit demselben
   Schlüssel signiert sind, trägt die Trennung allein `rolle` und `typ` (Entscheidung Krypto 09.12.2026): eine Fassung mit
   Rezept-Zertifikat oder ein Rezept wird hier abgewiesen.
   Das Urteil fällt nur hier, in der Seite; der Service Worker reicht nur den Text weiter. Ohne gültige Signatur heißt es
   nie „neueste“: Ergebnis 'neuer' | 'neueste' | 'nicht-pruefbar'. Wirft nie.
   Probe: tests/fassungspruefung.test.js. */
const FASSUNG_TYP = 'vivodepot/fassung';
const FASSUNG_ROLLE = 'fassung';
const FASSUNG_MAX_BYTES = 4096;                      // größer: verworfen, nicht abgeschnitten
// Die Zahlenteile einer Fassung („v1.0.1083“) zum Vergleich; null, wenn die Form nicht stimmt.
function _fassungTeile(f) {
  const m = /^v(\d{1,6})\.(\d{1,6})\.(\d{1,9})$/.exec(String(f || ''));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function _fassungVergleich(a, b) {
  for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; }
  return 0;
}
async function fassungJwsPruefen(text, opts) {
  const o = opts || {};
  const nein = (grund) => ({ ergebnis: 'nicht-pruefbar', grund, fassung: null, datum: null });
  try {
    if (typeof text !== 'string' || !text) return nein('leer');
    if (new TextEncoder().encode(text).length > FASSUNG_MAX_BYTES) return nein('zu-gross');
    const jws = text.trim();
    const teile = jws.split('.');
    if (teile.length !== 3) return nein('kein-jws');
    let nutzlast = null;
    try { nutzlast = JSON.parse(_jwsB64uToString(teile[1])); } catch (e) { return nein('kein-jws'); }
    if (!nutzlast || typeof nutzlast !== 'object' || typeof nutzlast.ausstellerZertifikatJws !== 'string') return nein('kein-zertifikat');
    const jetzt = o.jetzt ? new Date(o.jetzt) : new Date();
    // opts ist app-kontrolliert (Proben setzen ihren Anker darüber); weitergereicht wie bei den anderen Aufrufern, nie aus der Datei.
    const zert = await verifiziereProviderCredential(nutzlast.ausstellerZertifikatJws, Object.assign({}, o, { jetzt }));
    const cs = zert && zert.nutzlast && zert.nutzlast.credentialSubject;
    if (!zert || !zert.gueltig || !cs || !cs.publicKeyJwk) return nein('zertifikat');
    if (cs.anbieterTyp !== AUSGABESTELLE_ANBIETERTYP || cs.rolle !== FASSUNG_ROLLE) return nein('rolle');
    const selbst = await _verifyJWS(jws, await _jwsImportVerifyKey(cs.publicKeyJwk), { jetzt });
    if (!selbst.gueltig) return nein('signatur');
    const n = selbst.nutzlast;
    if (n.typ !== FASSUNG_TYP) return nein('typ');
    if (typeof n.iat !== 'number' || typeof n.exp !== 'number' || !(n.exp - n.iat <= productLimit('versionStatementMostDays') * 86400)) return nein('laufzeit');
    const ihre = _fassungTeile(n.fassung);
    const eigene = _fassungTeile(o.eigeneFassung || fassungAnzeige());
    if (!ihre || !eigene) return nein('fassung');
    const v = _fassungVergleich(ihre, eigene);
    if (v < 0) return nein('fassung-aelter');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(n.datum || ''))) return nein('datum');
    const datum = n.datum;
    return { ergebnis: v > 0 ? 'neuer' : 'neueste', grund: null, fassung: n.fassung, datum };
  } catch (e) { return nein('fehler'); }
}

/* ── STRINGS — zentrale Sprach-Schicht (4.6): kein sichtbarer UI-String inline ── */
/* ══ STRINGS IST SEIT 17.08.2026 EINE LESE-SICHT (Lokalisierbarkeit, Zug 2) ═══
   Die Tabelle bleibt, was sie war — eingefroren, 930 Schluessel, jede Fundstelle
   liest weiter `STRINGS.x`. Davor liegt nur ein Lese-Umweg, der zuerst den Satz
   fragt.

   WARUM EIN PROXY UND NICHT DER FUELL-LAUF WIE UEBERALL SONST: `STRINGS` ist keine
   Baumstruktur, sondern eine flache Tabelle, und sie steht im Quelltext WEIT VOR dem
   Textsatz-Block. Ein Fuell-Lauf braucht beides — den Baum und den Satz — und haette
   entweder den Umzug der halben Datei verlangt oder eine zweite, nachgefuehrte
   Tabelle. Der Umweg kostet einen Zugriff und keine Zeile an den 930 Fundstellen.

   DIE KENNUNG IST DARUM FLACH: `strings:<schluessel>.text`. Kein Baumweg, weil es
   keinen Baum gibt — und ein erfundener waere eine Kennung, die nichts beschreibt.

   DAS `try` IST NICHT VORSICHT, SONDERN NOTWENDIGKEIT: `AB_WERK_TEXTSATZ_DE` ist ein
   `const` und steht zur Zeit dieser Zeile in der temporalen Totzone. Gemessen: heute
   liest kein Aufrufer `STRINGS` vor dem Textsatz-Block (nur ein Kommentar nennt ihn) —
   aber ein spaeterer koennte es, und dann faellt hier ein TDZ-Wurf an einer Stelle an,
   die mit dem Textsatz nichts zu tun hat. Dieselbe Bauform wie `textsatzSpracheAktiv`. */
const _STRINGS_EINGEBAUT = Object.create(null);
/* U2-ADR-363 (Zug 2, 07.09.2026): geleert. Diese Konstante trug bis heute 1176 Schluessel,
   ALLE mit dem Wert null (A360, 19.08.2026, per Migrationswerkzeug - vollstaendig migriert
   nach AB_WERK_TEXTSATZ_DE.texte, gemessen zeilenweise vor diesem Umbau: kein einziger nicht-null-Wert
   im ganzen Block). Sie war bereits inert, bevor Zug 2 begann; der STRINGS-Proxy braucht sie nur
   noch als (leeres) Ziel-Objekt fuer die Falle-Semantik von Proxy - s. dort. */

/* ── Lucide-Icons (4.6) — echte Lucide-Pfaddaten, inline eingebettet (kein CDN) ── */
/* Lookup in einer Konstanten-Map mit einem Schlüssel, der von außen kommen kann: nur eigene Einträge,
   nie geerbte (`constructor`, `toString`, `__proto__`). Befund LOGIK-BLOCKTYP-PROTOTYP (26.09.2026) —
   der Blocktyp-Lookup in logikModulPruefen nahm `constructor` an. Wächter über den ganzen Kern:
   tools/konstanten-lookup-pruefen.js, Probe tests/konstanten-lookup-eigen.test.js. */
function _eigenerWert(map, schluessel) {
  return Object.prototype.hasOwnProperty.call(map, schluessel) ? map[schluessel] : undefined;
}
/* Ein Bereichs- oder Feldname als Schlüssel in Depotdaten: kein Name aus Object.prototype und nicht `prototype`. Sonst landete
   ein Wert, den der Setter unter diesem Namen ablegt, im Prototyp aller Objekte oder an der Funktion Object
   (LOGIKMODUL-ZIELBEREICH-PROTOTYP). */
function _datenSchluesselErlaubt(n) {
  return typeof n === 'string' && n !== '' && n !== 'prototype' && !(n in Object.prototype);
}
/* Die Dauer-Grammatik einer Feld-Frist (`fristRegel.dauer`): P<n>D, P<n>W, P<n>M, P<n>Y, P<n>WERKTAGE, n von 1 bis 99. Steht vor
   jedem Aufruf beim Laden (die Ab-Werk-Saat prüft Rechtsraum-Module, RR-FRIST-KERNSTART); die Rechnung `_fristPlus*` wird gehoben.
   Erläuterung bei `_fristDauerRechner`. */
const FELD_FRIST_DAUER_FORM = /^P([1-9][0-9]?)(D|W|M|Y|WERKTAGE)$/;
const _FRIST_EINHEIT_RECHNER = Object.freeze({
  D: _fristPlusTage, W: _fristPlusWochen, M: _fristPlusMonate, Y: _fristPlusJahre, WERKTAGE: _fristPlusWerktage,
});
/* SYMBOLS, GLYPHS AND MEASURES come from the appearance module (sections `symbols`, `glyphs`, `measures`). The core keeps the names and the
   drawing. Shapes go into the page as markup, so only empty SVG basic shapes with geometry attributes pass; anything else is dropped.
   Without a module nothing is drawn and the labels stay. `mirrored` names the symbol or character that takes over in right-to-left documents.
   Test: tests/ui-symbols-from-module.test.js. */
const UI_SHAPE_FORM = /^(?:<(?:path|circle|ellipse|rect|line|polyline|polygon)(?: (?:d|points|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height)="[-A-Za-z0-9 .,]*")+\/>)+$/;
function uiSection(name) { return (typeof ERSCHEINUNGSBILD !== 'undefined' && ERSCHEINUNGSBILD && ERSCHEINUNGSBILD[name]) || {}; }
function _uiOwn(table, name) { return table && Object.prototype.hasOwnProperty.call(table, name) ? table[name] : undefined; }
function _uiRightToLeft() { return typeof document !== 'undefined' && !!document.documentElement && document.documentElement.dir === 'rtl'; }
function uiGlyph(name) {
  const g = uiSection('glyphs');
  const w = _uiOwn(g, (_uiRightToLeft() && _uiOwn(g.mirrored, name)) || name);
  return typeof w === 'string' ? w : '';
}
// A path in one line: area, field, entry, with the character that points on.
function uiPath(parts) { return parts.join(' ' + uiGlyph('next') + ' '); }
function uiMeasure(name) { const w = _uiOwn(uiSection('measures'), name); return typeof w === 'number' && isFinite(w) ? w : 0; }
// The size of a picture as attributes, from two named measures; without them the picture keeps its own size.
function uiSizeAttrs(width, height) { const w = uiMeasure(width), h = uiMeasure(height); return w > 0 && h > 0 ? ' width="' + escapeAttr(w) + '" height="' + escapeAttr(h) + '"' : ''; }
// The line to write on in a printed document: the character of the appearance module, as often as the named measure says.
function uiWritingLine(name) { return uiGlyph('writingLine').repeat(Math.max(0, Math.min(200, Math.round(uiMeasure(name))))); }
// The window widths at which the style sheet changes; without a module there is none, and the wide form stays.
function uiWidthUpTo(name) { const px = uiMeasure(name); return px > 0 && typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(max-width:' + px + 'px)').matches; }
function uiWidthFrom(name) { const px = uiMeasure(name); return px > 0 && typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(min-width:' + px + 'px)').matches; }
function uiFrame(name) {
  const s = uiSection('symbols');
  return Object.assign({}, s.frame, _uiOwn(s.frames, name));
}
// Glyphs in fixed markup: <… data-glyph="name"></…>.
function uiGlyphsFill(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  for (const el of Array.from(root.querySelectorAll('[data-glyph]') || [])) el.textContent = uiGlyph(el.getAttribute('data-glyph'));
}
const ICONS = Object.freeze(Object.fromEntries(Object.entries(uiSection('symbols').shapes || {}).filter(([, shape]) => typeof shape === 'string' && UI_SHAPE_FORM.test(shape))));
const _ICONS_MIRRORED = new Map(Object.entries(uiSection('symbols').mirrored || {}).map((pair) => pair.map((name) => _uiOwn(ICONS, name))).filter(([shape, other]) => shape && other));
function _iconForDirection(shape) { return (_uiRightToLeft() && _ICONS_MIRRORED.get(shape)) || shape; }
if (typeof document !== 'undefined') uiGlyphsFill(document);

/* Paket-Zeichen (29.11.2026): das Zeichen für Vorlagen und Erweiterungen von außen steht in der Gestaltungsdefinition
   (--zeichen-herkunft-vorlage) und wird als Maske gezeichnet; Regal und Gruppe der weiteren Bereiche lesen es von hier. */
const ZEICHEN_VORLAGE_HTML = '<span class="zeichen-vorlage" aria-hidden="true"></span>';
function _uiFrameAttrs(f) {
  return ' viewBox="0 0 ' + escapeAttr(f.grid) + ' ' + escapeAttr(f.grid) + '" fill="none" stroke="currentColor" stroke-width="' + escapeAttr(f.stroke) + '" ' +
    'stroke-linecap="' + escapeAttr(f.cap) + '" stroke-linejoin="' + escapeAttr(f.join) + '"';
}
// `measure` names a size in the section `measures`; without it the symbol has the size of its frame.
function svgIcon(pfad, measure) {
  if (!pfad) return '';
  const f = uiFrame(''), s = uiMeasure(measure) || f.size, form = _iconForDirection(pfad);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + escapeAttr(s) + '" height="' + escapeAttr(s) + '"' + _uiFrameAttrs(f) + '>' + form + '</svg>';
}
// A decorative symbol with its own frame and class, e.g. the magnifier in the search field.
function svgSymbol(name, cssClass, measure) {
  const shape = _uiOwn(ICONS, name), size = uiMeasure(measure);
  if (!shape) return '';
  return '<svg class="' + escapeAttr(cssClass) + '" width="' + escapeAttr(size) + '" height="' + escapeAttr(size) + '"' + _uiFrameAttrs(uiFrame(name)) + ' aria-hidden="true" focusable="false">' + shape + '</svg>';
}
/* A picture made of several shapes (section `symbols.pictures`): each shape is drawn at the places the module names. Its shapes pass the same check as
   the symbols, plus paint from the variables of the appearance. A picture that is incomplete or unsafe is not drawn at all. */
const UI_PICTURE_FORM = /^(?:<(?:path|circle|ellipse|rect|line|polyline|polygon)(?: (?:(?:d|points|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|stroke-width)="[-A-Za-z0-9 .,]*"|(?:fill|stroke)="(?:none|var\(--[a-z0-9-]+\))"))+\/>)+$/;
const UI_PLACE_FORM = /^translate\(-?[0-9.]+,-?[0-9.]+\)$/;
function uiPicture(name, cssClass) {
  const p = _uiOwn(uiSection('symbols').pictures, name), number = (n) => typeof n === 'number' && isFinite(n);
  if (!p || !number(p.width) || !number(p.height) || !Array.isArray(p.places)) return '';
  let inner = '';
  for (const o of p.places) {
    const shape = o && _uiOwn(p.shapes, o.shape);
    if (typeof shape !== 'string' || !UI_PICTURE_FORM.test(shape) || typeof o.transform !== 'string' || !UI_PLACE_FORM.test(o.transform)) return '';
    const g = '<g transform="' + escapeAttr(o.transform) + '">' + shape + '</g>';
    inner += number(o.opacity) ? '<g opacity="' + escapeAttr(o.opacity) + '">' + g + '</g>' : g;
  }
  return '<svg class="' + escapeAttr(cssClass) + '" viewBox="0 0 ' + p.width + ' ' + p.height + '" aria-hidden="true" focusable="false">' + inner + '</svg>';
}
function icon(name, measure) {
  const pfad = _eigenerWert(ICONS, name);
  if (!pfad) { console.warn('icon-fehlt', name); return svgIcon(ICONS.fileText, measure); }
  return svgIcon(pfad, measure);
}

/* ── Datenmodell (4.4) — die Sektoren ─────────────────────────────────── */
// Frühere Kürzel (XOEV für den Verwaltungs-, EDCI für den Bildungsbereich), die Studio-Vorlagen und Depot-Mitschriften noch tragen,
// werden unverändert angenommen und nicht umgeschrieben; geschrieben wird nur das neue. Angezeigt wird seit 07.10.2026 gar kein
// Format-Kürzel mehr (Entscheidung „keine technischen Markierungen in der Benutzersicht“), darum gibt es keine Lese-Zuordnung mehr.

/* ════════════════════════════════════════════════════════════════════════════
   DER TEXTSATZ (U2-ADR-141, 17.08.2026) — Anzeigetexte liegen in einem Satz,
   nicht in der Felddefinition.
   ────────────────────────────────────────────────────────────────────────────
   DIE ENTSCHEIDUNG, GEGEN DIE HIER GEBAUT WIRD, IST NICHT U2-ADR-112. Jener ADR
   sagt in §2, Feld-Beschriftungen gehörten NICHT in die STRINGS-Schicht — und
   dabei bleibt es: hier wird kein `label` nach `STRINGS` gezogen. §4 desselben
   ADR lässt ausdrücklich offen, ob Beschriftungen je in eine EIGENE Schicht
   sollen, und verlangt dafür einen eigenen ADR. Das ist U2-ADR-141.

   DAS VORBILD IST DAS RECHTSRAUM-MODUL, nicht STRINGS. Dort trägt das Modul
   seinen `wortlaut` selbst, der Kern hält keinen Rechtstext stellvertretend.
   Dieselbe Form: eingebauter Satz + Registry für angedockte Sätze,
   Versionsregel (höher gewinnt), Namensraum-Regel, reservierter Code für den
   eingebauten Satz, Ablehnung einzelner Einträge ohne den Rest zu verwerfen.

   DIE KENNUNG IST DIE STRUKTUR, KEIN ZWEITES FELD. Ein Feld bekommt KEINE neue
   Eigenschaft `textKennung` — sein Weg im Baum IST seine Kennung:
     mobilitaet                          Sektor
     mobilitaet#fahrzeuge-fuehrerschein  Sektion
     mobility.vehicles                Feld
     mobility.vehicles/registrationPlate    Unterfeld
   dazu die Art als Endung: `.label`, `.hint`, `.beispiel`, `.platzhalter`,
   `.einfuehrungstext`. Eine zweite, gepflegte Kennung wäre ein zweiter Ort, der
   auseinanderläuft — genau der Einwand, den U2-ADR-112 §2 gegen STRINGS erhebt
   und der hier zutrifft.

   DIE MIGRATION IST FELDWEISE UND STILL: trägt ein Knoten seinen Text noch
   inline, bleibt er unangetastet. Nur wo der Text FEHLT, wird er aus dem Satz
   geholt. So kann ein Sektor nach dem anderen umziehen, ohne dass ein Zwischen-
   zustand halb kaputt ist.

   DER ROT-BELEG IST EINGEBAUT, NICHT NACHGEREICHT: ein Feld ohne `label` und
   ohne Eintrag im Satz bleibt NICHT still leer — es landet in
   `TEXTSATZ_FEHLSTELLEN`, und `tests/textsatz-mechanismus.test.js` macht daraus
   einen roten Lauf. Die Gegenrichtung ebenso: ein Eintrag im Satz, den kein
   Knoten abholt, ist ein Tippfehler und fällt auf.

   NICHT GEBAUT, UND DAS IST ABSICHT: kein zweiter Sprachsatz, kein Umschalter
   in der Oberfläche. `textsatzSpracheAktiv()` liest `data.textsprache` und
   fällt auf `'de'` zurück; wie eine Sprache gewählt würde, ist in
   `docs/JURISDICTIONS.md` als offene Frage geführt und bleibt es.
   ════════════════════════════════════════════════════════════════════════════ */
// Welche Sprache das ist, sagt das Inhalts-Modul `sprach-rahmen` (TEXTSATZ_SPRACHE_EINGEBAUT, hinter dem Steckplatz der Inhalts-Module).

/* ════════════════════════════════════════════════════════════════════════════
   STELLENSATZ — U2-ADR-284 (05.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   Auslöser: Anforderungspapier „Neutrales Gerüst und Baukasten" (04.09.2026),
   §5 — drei Beispiele für Erklärtext im Bürgerdepot („wenn Sie
   getrennt leben, müssen Sie innerhalb von X die Behörde Y informieren" u. a.).
   Gemessen (Bericht `erklaertext-als-ein-andockbarer-eintrag-2026-09-05.md,
   nicht im Repo, s. ADR): Bedingung (`sichtbarWenn`), Frist (`fristRegel`) und
   übersetzbarer Text (Feld-Kennung) docken bereits an — eine Bezugsstelle als
   STRUKTURIERTER Wert, der mit einer Regel reist, fehlte. Eine Behörde stand
   bisher nur als (a) von der Bürgerin selbst eingetragenes Freitextfeld,
   (b) `institutionsArt`-Katalogwert (eigene Achse: klassifiziert einen
   Kontakt, nicht eine Regel — und ist selbst deutsch, s. Kommentar dort),
   (c) Wort in einem Hinweistext, nie als eigener Datenwert.

   WARUM EINE ZWEITE ACHSE, NICHT `AB_WERK_RECHTSRAUM_DE`: der Katalog ist nach
   Instrument-`typ` geschlüsselt (enduring-power-of-attorney, testament, …) — ein
   gewöhnliches Sektor-Feld wie `trennungsdatum` ist kein Instrument und trägt
   keinen eigenen gestempelten Rechtsraum (U2-ADR-121 Punkt 2 bindet Rechtsraum
   an INSTRUMENTE, nicht an beliebige Felder). Stellensatz spiegelt darum
   TEXTSATZ (Modul-Registrierung, Kennungs-Form, Unbekannt-Skip), schaltet aber
   nach RECHTSRAUM statt SPRACHE — dieselbe Trennung, die man selbst
   zieht: „Sprache und Rechtsraum sind zwei Achsen, nicht eine." Eine
   Stellen-Bezeichnung ist wie ein Eigenname zu behandeln (vgl. „Familienkasse"):
   sie wechselt mit dem Rechtsraum, nicht mit der UI-Sprache — darum KEINE
   Sprache-Ebene in der Registry, anders als bei Textsatz.

   Reserviert ist der Code jedes Rechtsraum-Moduls, das AB WERK in diesem Produkt steckt
   (`_rechtsraumCodeAbWerk`, R1 „Rechtsraum als Modul im Kern“, 09.10.2026) — nie ein fester Code im Gerüst.

   STRUKTUR VOR INHALT (PRINCIPLES.md, zitiert in U2-ADR-121): `STELLENSATZ_EINGEBAUT`
   bleibt hier bewusst LEER. Welche reale Frist/Stelle für `trennungsdatum` oder
   ein Kindergeld-Feld inhaltlich zutrifft, ist eine Rechtsinhalt-Entscheidung,
   die dieser Bau nicht trifft (dieselbe Zurückhaltung wie bei U2-ADR-121:
   Struktur zuerst, Inhalt fließt separat). Geprüft wird der Mechanismus über
   Fixtures (`tests/u2-adr-284-stellensatz.test.js`), nicht über erfundene
   Rechtsinhalte am echten Feld.

   NEBENBEFUND, MITBEHOBEN (nicht nur benannt): `_fristHinweisFuerFeld` (die
   generische Frist-Anzeige) las bisher an KEINER Stelle aus `AB_WERK_RECHTSRAUM_DE`
   — die Dauer eines `fristRegel` ist für jede Bürgerin gleich, unabhängig vom
   Rechtsraum. Nur die von Hand geschriebene `representationExpiryText`
   (Ehegattennotvertretungsfrist) fragte den Katalog ab, bespoke. Mit `stelleLesen()` wird der generische
   Weg zum ERSTEN MAL selbst rechtsraum-verzweigend — für die STELLE, nicht für
   die Dauer. Die Dauer bleibt rechtsraum-blind; das ist eine bewusst NICHT
   gelöste, hier benannte Grenze, kein stiller Rest (s. ADR, Abschnitt „Was
   Stellensatz nicht kann"). */
/* Befund STELLENSATZ-DE-RESERVIERUNG (HOCH, 26.09.2026): die Reservierung verglich den ROHEN Wert
   (`=== 'DE'`), gespeichert und nachgeschlagen wurde der getrimmte. Ein Modul mit `rechtsraum: ' DE'`
   kam durch und setzte im deutschen Depot fremde Stellen. Regel für die ganze Klasse: ein Code wird
   EINMAL normalisiert, und Reservierung, Speicherung und Nachschlagen benutzen denselben Wert.
   Rechtsraum-Codes groß, Sprach-Codes klein. Wächter: tests/reserviert-normalisiert.test.js. */
function rechtsraumCodeNormalisieren(r) { return (typeof r === 'string') ? r.trim().toUpperCase() : ''; }
/* INHALTE KOMMEN AUS MODULEN (Entscheidung 19.12.2026, „Alles raus aus dem Kern“). Welche Felder auf welcher Karte stehen, welche
   Felder an der Ereignis-Achse hängen, welche ein Bereich aus einem anderen mit anzeigt, welches Leitfeld ein Dokument erkennt und
   welche Altfelder je Gruppe umziehen, steht in Inhalts-Modulen: modulTyp `inhalt`, `inhalt` = Kennung der Tabelle, `eintraege` = die
   Daten (tools/inhalt-module/). Der Produktbau setzt sie in den Steckplatz unten; das Gerüst trägt keines, und einen Rückfall im Kern
   gibt es nicht. Eine Regel nennt ein Modul mit Namen (`{ wandler: '<name>@1' }`), nie als Code; der Kern hält je Name eine Funktion.
   Mehrere Module derselben Kennung ergänzen einander (Liste: angehängt; Objekt: neue Schlüssel). Ein Modul mit unbekannter Regel,
   falscher Form oder belegtem Schlüssel fällt ganz und steht in INHALT_MODUL_VERWORFEN.
   Der Steckplatz füllt sich nur beim Produktbau; aus einem Depot führt kein Weg hierher.
   Der Platz steht so früh, weil rechtsraumKennung ihre Aliase schon beim Laden der Textsätze ab Werk liest.
   Probe: tests/kern-raus-inhalt-modul-probe.test.js. */
/* AB_WERK_INHALT_QUELLEN:BEGIN */
const AB_WERK_INHALT_QUELLEN = Object.freeze([]);
/* AB_WERK_INHALT_QUELLEN:END */
const INHALT_MODUL_VERWORFEN = [];
const INHALT_MECHANIK = Object.freeze({
  'ist-ja@1': (w) => w === 'ja',
  'ist-datum@1': (w) => _erParseIso(w) != null,
});
// Daten eines Moduls → Wert im Kern. `fehlt` sammelt Regeln, die der Kern nicht kennt.
function _inhaltDatenWert(d, fehlt) {
  if (Array.isArray(d)) return d.map((x) => _inhaltDatenWert(x, fehlt));
  if (!d || typeof d !== 'object') return d;
  const schluessel = Object.keys(d);
  if (schluessel.length === 1 && typeof d.wandler === 'string') {
    const f = _eigenerWert(INHALT_MECHANIK, d.wandler);
    if (typeof f !== 'function') fehlt.push(d.wandler);
    return f;
  }
  const o = {};
  for (const k of schluessel) o[k] = _inhaltDatenWert(d[k], fehlt);
  return o;
}
