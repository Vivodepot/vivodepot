
/* ── Betreuungsverfügungs-Dokument (Vollmacht/Betreuung-Generatoren, 01.08.2026, Zug 2)
   Vierte Modul-Vertrag-Instanz, zweite BMJ-amtliche (nach Vollmacht) — mehrfach:false wie PV/KI,
   liest die EINE Zeile mit typ='custodianship-declaration' aus vorsorge_instrumente (Muster:
   _engineSource('ki')). Kein Ankreuz-Baustein-Korpus (Zug-0-Befund bestätigt): drei Personen-/Text-
   Blöcke (Betreuer-Vorschlag, Ersatzperson, Ausschluss) + ein Freitext-Wunsch, alle bereits als
   Schema-Felder vorhanden. Wortlaut-Quelle STANDARD_VORLAGEN['betreuungsverfuegung'].wortlaut
   (signiert, § 5 UrhG) — dieselbe Ein-Quelle-Regel wie bei der Vollmacht, keine Zweitabschrift.

   Wortlaut-Eigenheit (gemessen, nicht angenommen): zwei Sätze sind im BMJ-PDF mitten im Satz
   umgebrochen („…nicht mehr\n\nselbst besorgen…", „…bestellt werden kann,\n\nsoll folgende…") —
   ein PDF-Zeilenumbruch-Artefakt, kein inhaltlicher Bruch. Der Generator setzt sie als EINEN
   lesbaren Satz zusammen; die Konsistenzprüfung (tests/betreuungsverfuegung-generator.test.js)
   vergleicht deshalb je Teilsatz getrennt gegen den Wortlaut, nicht den zusammengesetzten Satz als
   Ganzes — sonst würde der Test genau den PDF-Artefakt erzwingen, den er verhindern soll. */
/* ══ U2-ADR-345 (A4, vorläufig — Nummer beim Landen zu bestätigen) — documentEngine('pv')/documentEngine('ki')/
   documentEngine('vm')/documentEngine('bv')/STANDARD_VORLAGEN materialisieren sich aus
   `BUERGERMODUL_BUENDEL`, HINTER ihrer eigenen Definition ══════════════════════════════════════
   ANDERS ALS BEI SITUATIONEN (U2-ADR-341, vor der Bündel-Anwendung definiert): diese fünf
   Konstanten werden selbst erst NACH dem Bündel-Anwenden-Aufruf definiert (`vivodepot.html`,
   `buergermodulBuendelAnwenden(BUERGERMODUL_BUENDEL)` läuft weit VOR dieser Zeile). Der
   Materialisierungs-Schritt kann darum nicht am selben Ort wie bei Bereich/Situation andocken.

   UND ER MUSS VOR `_dokumenteAusBuendelMaterialisieren()` (U2-ADR-344, cb, direkt darunter)
   LAUFEN, nicht danach: jene Funktion liest `documentEngine('pv').abschnitte`/`documentEngine('ki').abschnitte` als
   BEREITS EXISTIERENDE Objekte (mutiert `blk.einleitung`/`blk.texte` über `einleitungAus`/
   `texteAus`-Marker in-place) — WÜRDEN `documentEngine('pv')`/`documentEngine('ki')` an dieser Stelle noch `null` sein
   (vor dieser Materialisierung hier), würfe U2-ADR-344 auf `null.abschnitte`. Die Reihenfolge
   ist darum: (1) diese Materialisierung — baut die vier Module + STANDARD_VORLAGEN echt auf,
   (2) U2-ADR-344 — mutiert die frisch gebauten `abschnitte` erneut (idempotent: derselbe
   `einleitungAus`/`texteAus`-Verweis, dieselbe Bündel-Quelle, dasselbe Ergebnis), (3)
   `VORSORGE_MODULE` — fängt beide Module endgültig beim WERT ein.

   U2-ADR-146 — THE MODULE CHOOSES BY NAME, IT DELIVERS NO CODE: a document module names its engine, the module `vorsorge-ablauf` describes the
   engine by kinds the kernel knows (23.12.2026, before: seven tables in the kernel). An engine that is not described there is refused by name,
   the whole module falls. */
const _ENGINE_OPENINGS = Object.freeze({
  sentence: (name) => _engineOpeningSentence(name),
  lines: (name, rowId) => _engineOpeningLines(name, rowId),
});
const _ENGINE_SOURCES = Object.freeze(['area', 'row', 'rowById']);
function _engineDescribed(name) {
  const def = _vorsorgeMotor(name);
  return _ENGINE_SOURCES.includes(def.source) && !!_eigenerWert(_ENGINE_OPENINGS, def.opening);
}

/* Baut ein Dokument-Modul aus einem Bündel-Eintrag `{ motor, abschnitte }`. Ein unbekannter Motor
   WIRFT — kein stilles Übergehen, das ein Modul „erfolgreich" ohne Wirkung ließe (dieselbe Klasse
   wie SITUATION_BEDINGUNGEN_ERLAUBT). `abschnitte` reist als WERT (JSON-Rundreise, defensiv gegen
   geteilte Referenzen, dieselbe Vorsicht wie `_situationAusBuendelErzeugen`). */
function _dokumentModulAusBuendelErzeugen(id, roh) {
  const motor = roh && roh.motor;
  if (!_engineDescribed(motor)) {
    throw _kennungsFehler('dokument-modul-motor-unbekannt', '', id + ':' + motor);
  }
  const def = _vorsorgeMotor(motor);
  const modul = {
    id,
    motor,
    datenLesen: (rowId) => _engineData(motor, rowId),
    optLabel: (feldId, wert) => _engineOptionLabel(motor, feldId, wert),
    istSentinel: def.sentinel ? (label) => !label || label.charAt(0) === def.sentinel : () => false,
    refmNamen: (arr) => _pvRefmNamen(arr),
    rolleLabel: (wert, andere) => _engineRoleLabel(motor, wert, andere),
    eingangsformel: (rowId) => _ENGINE_OPENINGS[def.opening](motor, rowId),
    abschnitte: JSON.parse(JSON.stringify(roh.abschnitte)),
    texte: _tiefEingefroren(JSON.parse(JSON.stringify(roh.texte || {}))),
  };
  if (def.stepReferences) modul.bezugFuer = (feldId) => { const st = _engineSteps(motor).find((s) => s.feld.id === feldId); return (st && st.bezug) || ''; };
  return Object.freeze(modul);
}

/* STANDARD_VORLAGEN trägt keinen Motor-Kontrakt — reine Daten (inklusive `templateJws`, der
   Signatur des amtlichen Formulars). Vertrauenswürdig, weil sie aus dem EINGEBETTETEN Bündel
   kommt — derselbe Vertrauens-Anker wie `vivodepot.html.sha256` für die Datei selbst. */
function _standardVorlageAusBuendelErzeugen(id, roh) {
  const neu = JSON.parse(JSON.stringify(roh));
  neu.id = id;
  return Object.freeze(neu);
}

/* AB_WERK_DOKUMENT_MODULE/AB_WERK_STANDARD_VORLAGEN (17.09.2026, DoD-Register-Umbau) — die
   Konfektionierer-Gegenstuecke zu AB_WERK_BEREICH_QUELLEN, fuer documentEngine('pv')/documentEngine('ki')/documentEngine('vm')/
   documentEngine('bv') + STANDARD_VORLAGEN (U2-ADR-345). LEER im nativen Geruest — ein konfektioniertes
   Produkt backt hier seine Modul-Dateien ein (tools/lib/produkt-text-erzeugen.js, modulTyp
   'dokumentModul'/'standardVorlage', LISTEN-Typ wie bereich/logikModul/vorlage: mehrere Dateien
   duerfen nebeneinander bestehen, s. _dokumentModuleUndVorlagenAbWerkSeed unten). Kein
   Fremdmodul-Einlassweg (EINLASS_REGISTER kennt beide Typen nicht) — reine Ab-Werk-Saat. */
/* AB_WERK_DOKUMENT_MODULE:BEGIN */
const AB_WERK_DOKUMENT_MODULE = Object.freeze([]);
/* AB_WERK_DOKUMENT_MODULE:END */
/* AB_WERK_STANDARD_VORLAGEN:BEGIN */
const AB_WERK_STANDARD_VORLAGEN = Object.freeze([]);
/* AB_WERK_STANDARD_VORLAGEN:END */

/* Merged mehrere AB_WERK-Dateien (je eine pro dokumentModul/standardVorlage-ID, s. Kopf oben) zu
   je EINEM flachen Namensraum — wortgleicher Spiegel des Situationen/Wizards-Musters (erste
   Kennung gewinnt, ein Zweittreffer derselben ID wird BENANNT verworfen, nicht still
   uebersprungen). Reine Vorbereitung, keine Materialisierung — das bleibt bei
   _dokumentModuleUndVorlagenAusBuendelMaterialisieren(), das entscheidet, ob das eingebettete
   Buendel oder diese Saat gilt. */
function _dokumentModuleUndVorlagenAbWerkSeed() {
  const dm = {};
  const gesehenDm = new Set();
  for (const datei of AB_WERK_DOKUMENT_MODULE) {
    const eintraege = (datei && typeof datei.dokumentModule === 'object' && datei.dokumentModule) || {};
    for (const id of Object.keys(eintraege)) {
      if (gesehenDm.has(id)) {
        console.error('doppelt-ab-werk:dokumentModul:' + id);
        continue;
      }
      gesehenDm.add(id);
      dm[id] = eintraege[id];
    }
  }
  const sv = {};
  const svSprache = {};
  const gesehenSv = new Set();
  for (const datei of AB_WERK_STANDARD_VORLAGEN) {
    const eintraege = (datei && typeof datei.standardVorlagen === 'object' && datei.standardVorlagen) || {};
    for (const id of Object.keys(eintraege)) {
      if (gesehenSv.has(id)) {
        console.error('doppelt-ab-werk:standardVorlage:' + id);
        continue;
      }
      gesehenSv.add(id);
      sv[id] = eintraege[id];
      if (datei && typeof datei.sprache === 'string' && datei.sprache.trim()) svSprache[id] = datei.sprache.trim();
    }
  }
  return { dm, sv, svSprache };
}

/* STANDARDVORLAGE-NUR-DE (23.09.2026): die Sprache einer Standardvorlage steht nur an ihrer Datei (`sprache`), und die ging beim
   Zusammenführen verloren — ein englisches Produkt zeigte die vier deutschen Vorlagen ohne Hinweis. Die Sprache lebt hier NEBEN den
   (signierten) Vorlagen-Objekten, nicht in ihnen: ein zusätzliches Feld am Objekt wäre ein anderer Inhalt als der signierte.
   Entscheidung 23.09.2026: der Rechtstext bleibt deutsch, das englische Produkt sagt es sichtbar (wortlautVorlageHTML). */
let _STANDARD_VORLAGE_SPRACHE = Object.freeze({});
function _standardVorlageSprache(id) { return _STANDARD_VORLAGE_SPRACHE[id] || null; }

/* Der Materialisierungs-Schritt selbst — läuft genau einmal, an dieser Stelle.
   GRACEFUL, NICHT HART (U2-ADR-304/310/312-Muster, s. `_wizardOptionenAusMaterialisieren` oben):
   ein FEHLENDES Bündel ist ein getragener Boot-Zustand, kein Fehler — die Zusicherung soll einen
   VERFEHLTEN ANKER fangen (z. B. ein unbekannter Motorname, s. `_dokumentModulAusBuendelErzeugen`
   — bleibt hart), nicht einen ABWESENDEN GEGENSTAND. Der Leer-Zustand ist darum ein leeres
   `abschnitte`-Array, NIE `null`: `_dokumenteAusBuendelMaterialisieren()` (U2-ADR-344) liest
   direkt danach `documentEngine('pv').abschnitte`/`documentEngine('ki').abschnitte` als bereits existierendes Array.
   SCHNITT (17.09.2026): `BUERGERMODUL_BUENDEL` entfernt, `dm`/`sv` kommen direkt aus der Saat. */
/* Befund PRO-VORSORGE-DOKUMENT-LEER (11.11.2026): welche Dokument-Module das Rezept dieses Produkts trägt. Pro trägt keines
   (U2-ADR-243 §9); dort stehen documentEngine('pv') usw. nur als leere Hülle. Ein Knopf, der ein solches Dokument öffnet, fragt
   `dokumentModulImRezept(id)`; ohne Modul erscheint er nicht, die Angaben bleiben im Bereich lesbar. */
let _DOKUMENT_MODUL_IM_REZEPT = new Set();
function dokumentModulImRezept(id) { return _DOKUMENT_MODUL_IM_REZEPT.has(id); }
function _dokumentModuleUndVorlagenAusBuendelMaterialisieren() {
  const abWerk = _dokumentModuleUndVorlagenAbWerkSeed();
  const dm = abWerk.dm;
  _DOKUMENT_MODUL_IM_REZEPT = new Set(Object.keys(dm));
  const sv = abWerk.sv;
  _STANDARD_VORLAGE_SPRACHE = Object.freeze(Object.assign({}, abWerk.svSprache || {}));
  // Welches Dokument-Modul ein Motor liest, sagt das Inhalts-Modul `vorsorge-ablauf`; ohne Dokument-Modul im Rezept bleibt die leere Hülle.
  const modulFuer = (motor) => {
    const id = _vorsorgeMotor(motor).modul || null;
    return _dokumentModulAusBuendelErzeugen(id, (id && dm[id]) || { motor, abschnitte: [] });
  };
  for (const name of Object.keys(_VORSORGE_ABLAUF.motoren || {})) DOCUMENT_ENGINES[name] = modulFuer(name);
  // Gerüst-Schnitt S4 (21.09.2026): das Gerüst trägt keine Standardvorlagen mehr. `sv` (AB_WERK_STANDARD_VORLAGEN) ist die Quelle: die
  // vier amtlichen Vorlagen stehen als Moduldateien im Rezept jedes Produkts, in fester Reihenfolge (die Listung folgt ihr).
  // U2-ADR-505 Nachtrag 29.10.2026: die leere Grundlage AB_WERK_BASISTEMPLATE_DE ist entfallen, kein Konfektionierer hat sie je gefüllt.
  STANDARD_VORLAGEN = Object.keys(sv).map((id) => _standardVorlageAusBuendelErzeugen(id, sv[id]));
  return { dokumentModule: Object.keys(dm).length, standardVorlagen: STANDARD_VORLAGEN.length };
}
const _DOKUMENT_MODULE_MATERIALISIERT = _dokumentModuleUndVorlagenAusBuendelMaterialisieren();

// U2-ADR-344 — muss HIER stehen, nicht bei den übrigen Bündel-Materialisierungs-Aufrufen weiter
// oben: liest documentEngine('pv')/documentEngine('ki'), die als `const` erst mit dieser Zeile vollständig initialisiert
// sind (Temporal Dead Zone davor, selbst gemessen).
const _DOKUMENTE_AUS_BUENDEL_MATERIALISIERT = _dokumenteAusBuendelMaterialisieren();

/* ── Instrument-Modul-Registry (U2-ADR-070) — die Dokument-Instrumente der Vorsorge ─────────────
   Die eine Stelle, über die Bild C das Regal + die Instrument-Abschnitte einheitlich rendert. Die Einträge stehen im Inhalts-Modul
   `vorsorge-dokumente` (Entscheidung 19.12.2026); hier entsteht aus jedem Eintrag das Objekt, das Regal und Ausgabeschicht lesen.
   Reihenfolge = Regal-/Abschnitt-Reihenfolge. Schema = Modul-Vertrag Teil 1 (abgenommen).

   Was ein Eintrag sagt: `generator` nennt den Motor (pv, ki, vm, bv) oder null (Karte ohne Dokument-Erzeugung: Testament, Sorgerecht);
   `listeId` + `instrumentTyp` (U2-ADR-089) ist die geteilte Liste und ihre Diskriminante, nicht immer gleich der Modul-Id
   ('testament-erbe' ist der Typ 'will'); `referenzZiele` ist Struktur { feld, wert }, kein geparster String (Produktentscheidung, 11.07.);
   `mehrfach` hat nur die Vollmacht (Modul-Vertrag §4); `kernGate`/`lueckenFelder` steuern, ob ohne Name und Geburtsdatum ein Dokument
   entsteht und welche Lücken es nennt — die KI-Verfügung trägt bewusst beides nicht (K8).
   Der Erbschein-Auszug steht nicht hier: er ist ein Logikmodul (siebtes EINLASS_REGISTER), `_modulOderVorlage` löst ihn dort auf.

   Texte nennt ein Eintrag mit ihrer Quelle: `{ satz }` ein Schlüssel in STRINGS, `{ dokument, teil }` ein Teil eines Dokuments aus AB_WERK_DOKUMENTE,
   `{ titel: true }` der Titel des Instruments. Gelesen wird beim Anzeigen, nicht beim Skriptstart: sonst fröre
   die Sprache des Starts ein (Durchklick-Befunde P-EN-8 und P-EN-9). Die Unterschriftszeilen werden wie bisher beim Start gelesen. */
function _vorsorgeText(q, titel) {
  if (!q) return '';
  if (q.titel) return titel();
  if (q.satz) return STRINGS[q.satz];
  if (q.dokument) return _eigenerWert(_eigenerWert(_BUENDEL_DOKUMENTE || {}, q.dokument) || {}, q.teil) || '';
  return '';
}
// Ein Wert, den der Rechtsraum-Katalog trägt (`{ katalog: [pfad] }`, U2-ADR-121), sonst der Wert selbst. Fehlt er im Katalog: undefined.
function _vorsorgeKatalogwert(typ, w) {
  return (w && Array.isArray(w.katalog)) ? _rechtsraumKatalogDerZusammenstellung(typ, ...w.katalog) : w;
}
// Der eigene Abschnitt am Ende eines Dokuments (ärztliche Bestätigung, Formhinweis), für den Bildschirm und für das PDF.
function _vorsorgeExtra(x) {
  return {
    extraHTML: () => '<section class="' + escapeHTML(['pv-dok-abschnitt', x.klasse].join(' ')) + '">'
      + (x.titel ? '<h2>' + escapeHTML(_vorsorgeText(x.titel)) + '</h2>' : '')
      + '<p>' + escapeHTML(_vorsorgeText(x.text)) + '</p>'
      + (x.unterschriftslinie ? '<p class="pv-line">' + escapeHTML(uiWritingLine('writingLineFull')) + '</p>' : '')
      + '</section>',
    extraAbschnitt: () => ({ titel: x.titel ? _vorsorgeText(x.titel) : null, zeilen: [_vorsorgeText(x.text)], unterschriftslinie: !!x.unterschriftslinie }),
  };
}
function _vorsorgeDokAusgabe(a, titel) {
  const { h1, herkunftText, fussText, toolbarHinweis, unterschriften, extra, ...fest } = a;
  const da = Object.assign({}, fest, {
    unterschriftZeilen: (unterschriften || []).map((q) => _vorsorgeText(q, titel)),
  }, extra ? _vorsorgeExtra(extra) : { extraHTML: null });
  for (const [k, q] of Object.entries({ h1, herkunftText, fussText, toolbarHinweisHTML: toolbarHinweis })) {
    Object.defineProperty(da, k, { enumerable: true, get: () => _vorsorgeText(q, titel) });
  }
  return da;
}
function _vorsorgeModulBauen(e) {
  const { titel: rueckfall, karte, form, generator, dokAusgabe, ...fest } = e;   // `karte` liest _MODUL_KARTE
  const titel = () => _dokumentTextsatzText(e.instrumentTyp, 'name', rueckfall);
  const m = Object.assign({}, fest, {
    form: form ? { paragraf: _vorsorgeKatalogwert(e.instrumentTyp, form.paragraf) } : null,
    generator: generator ? (_eigenerWert(DOCUMENT_ENGINES, generator) || null) : null,
  });
  Object.defineProperty(m, 'titel', { enumerable: true, get: titel });
  if (dokAusgabe) m.dokAusgabe = _vorsorgeDokAusgabe(dokAusgabe, titel);
  return m;
}
const VORSORGE_MODULE = Object.freeze(_VORSORGE_DOKUMENTE.map(_vorsorgeModulBauen));
const VORSORGE_MODUL_BY_ID = Object.freeze(
  VORSORGE_MODULE.reduce((m, x) => { m[x.id] = x; return m; }, {}));
// Ist ein Modul strukturell eingehängt, aber (noch) ohne Dokument-Generator? („leer")
function modulIstLeer(m) { return !m || !m.generator; }

/* ── K9 („K9 — fremde Vorlagen, Weg C", 10.08.2026) ────────────────────────────
   Eine externe, zweistufig signierte Vorlage mit `wortlaut` erfüllt den dokAusgabe-Datenvertrag
   und läuft durch DIESELBE Ausgabeschicht wie PV/Vollmacht/Betreuung/KI — „derselbe Weg, kein
   zweiter". Sie hat aber KEIN `steps[]`-Generator-Modul (das ist die BMJ-Bausteinsystematik der
   vier eingebauten Korpora) — `dokumentHTML`/`dokumentOeffnen`/`drawDocumentSheet` überspringen
   darum `modulDokumentAbschnitte` für sie (kein `reg.generator`) und lesen stattdessen
   `dokAusgabe.abschnitte` direkt — DIESELBE Form ({titel, zeilen}[]), die `modulDokumentAbschnitte`
   sonst liefert, damit HTML- UND PDF-Pfad (beide iterieren über `abschnitte`) sie gleich behandeln.
   Ein separates `extraHTML` hätte den PDF-Pfad leer gelassen — der zeichnet nur `abschnitte` und
   die festen Kopf-/Fußzeilen, kein HTML-Rendering (geprüft, nicht angenommen). */
/* Kette, Auftrag 6, Zug 4 — DIE GÜLTIGKEIT: die Untergrenze, ohne jede Rückverbindung. Sie
   wirkt auch dann, wenn nie wieder eine Aktualisierung ankommt (das ist der Regelfall offline).
   Ohne Datum: unbefristet — eine erfundene Frist wäre schlimmer als keine. */
function _vorlageAbgelaufen(eintrag, jetzt) {
  const bis = eintrag && eintrag.gueltigBis;
  if (!bis) return false;
  const d = new Date(String(bis).slice(0, 10) + 'T23:59:59');
  if (isNaN(d.getTime())) return false;
  return d.getTime() < ((jetzt instanceof Date) ? jetzt : new Date()).getTime();
}
/* Der Satz, mit dem die Anwendung über den ZUSTAND einer eingelassenen Vorlage spricht: widerrufen
   oder abgelaufen (null, solange sie gilt). Eine eigene Funktion, damit die Sperrliste der
   Zusicherungs-Sätze sie ableiten kann (`ZUSTAND_FUNKTIONEN_KERN`, U2-ADR-331) — die beiden Sätze
   sagen „zurückgezogen"/„abgelaufen" über etwas, das der Empfänger nicht selbst prüfen kann, und
   dürfen darum aus keinem Modul kommen. */
function vorlageZustandsSatz(eintrag) {
  const _wr = vorlageWiderruf(eintrag);
  if (_wr) return STRINGS.vorlageWiderrufenHinweis.replace('{grund}', _wr.grund || '—');
  if (_vorlageAbgelaufen(eintrag)) return STRINGS.vorlageAbgelaufenHinweis.replace('{datum}', _datumDeutsch(String(eintrag.gueltigBis).slice(0, 10)));
  return null;
}
function _vorlageDokAusgabe(eintrag) {
  // Eine Vorlage mit Rechtsraum ist ein Rechtstext: ihre Daten folgen der Regel des Rechtsraums, nicht der Oberfläche
  // (05.10.2026). Ohne Rechtsraum (ein Arztbogen) bleibt die Regel des Produkts.
  const _rechtstextRegeln = (eintrag && typeof eintrag.rechtsraum === 'string' && eintrag.rechtsraum) ? rechtsraumRegeln(eintrag.rechtsraum) : null;
  const anbieter = eintrag.anbieterName || (eintrag.wortlautQuelle && eintrag.wortlautQuelle.behoerde) || '';
  const sektorDaten = (data && data.sektoren && data.sektoren[eintrag.sektorId]) || {};
  const defs = (Array.isArray(data.feldDefinitionen) ? data.feldDefinitionen : [])
    .filter(d => d && Array.isArray(eintrag.feldIds) && eintrag.feldIds.indexOf(d.feldId) !== -1);
  // Wortlaut in Absätze zerlegt (Leerzeile trennt) — dieselbe Granularität, mit der abschnitte[].zeilen
  // sonst amtliche Baustein-Sätze tragen. Einzelne Zeilenumbrüche innerhalb eines Absatzes werden zu
  // Leerzeichen geglättet (kein bullet-genauer Renderer — wie der PDF-Zeichner selbst vermerkt, „kein
  // Vorbild im Haus" für fließenden mehrseitigen Absatztext).
  const wortlautAbsaetze = String(eintrag.wortlaut || '').split(/\n\s*\n/)
    .map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const angabenZeilen = defs.map(d => {
    const wert = feldRohwert(eintrag.sektorId, d.feldId, sektorDaten);   // M1 Zug 5/Zug 1
    if (wert == null || wert === '') return null;
    // Ein Datum nicht roh als ISO (05.10.2026), eine Zahl nicht nach der Oberfläche (30.10.2026): nach der Regel des
    // Rechtsraums, sonst des Produkts. Andere Typen unverändert.
    const feld = _templateDefAlsFeld(d);
    const text = (feld && (feld.typ === 'datum' || feld.typ === 'zahl')) ? _wertTextMenschlich(feld, wert, { sektorId: eintrag.sektorId, inklSensibel: true, datumsRegeln: _rechtstextRegeln }) : String(wert);
    return labelled(d.label || d.feldId, text);
  }).filter(Boolean);
  /* ══ KETTE, AUFTRAG 6, ZUG 1 — DAS AUSGABEDOKUMENT (20.08.2026) ══════════════════════
     Bis heute konnte ein Modul nur EINGABEFELDER beschreiben; das fertige Blatt war eine
     flache Liste „Label: Wert" unter der Überschrift „Ihre Angaben". Für einen Arztbogen mit
     vierzig Feldern in acht Abschnitten ist das kein Dokument, sondern ein Ausdruck.

     `dokument.abschnitte[]` beschreibt jetzt, WELCHE Felder in WELCHER Anordnung ein Dokument
     trägt — mit Überschriften, Reihenfolge und erklärendem Text. AN DIESEM EINEN ZUG HÄNGEN
     FÜNFZEHN DER DREISSIG herausgenommenen Inhalte.

     Es ERFINDET KEIN FORMAT (Abbruchklausel des Auftrags): die Abschnitte gehen in DIESELBE
     Ausgabeschicht wie PV, Vollmacht und Betreuungsverfügung — `{titel, zeilen}[]`, gelesen
     von HTML- UND PDF-Pfad. Ohne `dokument` bleibt alles wie zuvor. */
  const abschnitte = [{ titel: null, zeilen: wortlautAbsaetze }];
  const dok = eintrag.dokument;
  if (dok && Array.isArray(dok.abschnitte) && dok.abschnitte.length) {
    const wertFuer = (bezug) => {
      const d = defs.find(x => x && (x.sourceFieldId || x.feldId) === bezug) || defs.find(x => x && (x.feldId === bezug || x.label === bezug))
        || (Array.isArray(data.feldDefinitionen) ? data.feldDefinitionen : [])
             .find(x => x && x.sektorId === eintrag.sektorId && (x.feldId === bezug || x.label === bezug));
      /* Ein Abschnitt darf KERN-Felder nennen — ein Arztbogen beginnt mit Name, Geburtsdatum
         und Blutgruppe, und die gehören dem Depot, nicht dem Modul. Bezug über die Kennung
         (Auftrag 2) oder über Bereich+Feld; ohne diesen Zweig könnte ein Dokument nur die
         Felder zeigen, die sein eigener Anbieter mitgebracht hat. */
      if (!d) {
        const sel = kennungZuSelektor(bezug) || { sektorId: eintrag.sektorId, feldId: bezug };
        const kf = feldDefFuer(sel.sektorId, sel.feldId);
        if (!kf) return null;
        const kw = feldRohwert(sel.sektorId, sel.feldId);
        if (!feldEingetragen(kf, kw)) return labelled(kf.label || sel.feldId, STRINGS.dokumentFeldFehlt);
        return labelled(kf.label || sel.feldId, _wertTextMenschlich(kf, kw, { sektorId: sel.sektorId, inklSensibel: true, datumsRegeln: _rechtstextRegeln }));
      }
      const w = feldRohwert(eintrag.sektorId, d.feldId, sektorDaten);
      const feld = _templateDefAlsFeld(d);
      if (!feldEingetragen(feld, w)) {
        // Ein FEHLENDES Feld wird gekennzeichnet, nicht weggelassen: ein Bogen, der die Lücke
        // verschweigt, sieht vollständig aus und ist es nicht.
        return labelled(d.label || d.feldId, STRINGS.dokumentFeldFehlt);
      }
      let text = _wertTextMenschlich(feld, w, { sektorId: eintrag.sektorId, inklSensibel: true, datumsRegeln: _rechtstextRegeln });
      if (feld.einheit) text += ' ' + feld.einheit;
      if (feld.referenzbereich) text += ' (' + satzMit(STRINGS.dokumentReferenzbereich, { spanne: feld.referenzbereich }) + ')';
      if (feld.warnWennJa && String(w).toLowerCase() === 'ja') text += ' — ' + STRINGS.dokumentWarnung;
      return labelled(d.label || d.feldId, text);
    };
    for (const a2 of dok.abschnitte) {
      if (!a2 || typeof a2 !== 'object') continue;
      const zeilen = [];
      if (a2.text) zeilen.push(String(a2.text));
      for (const bezug of (Array.isArray(a2.felder) ? a2.felder : [])) {
        const z = wertFuer(String(bezug));
        if (z) zeilen.push(z);
      }
      if (zeilen.length) abschnitte.push({ titel: a2.titel ? String(a2.titel) : null, zeilen });
    }
  } else if (angabenZeilen.length) {
    abschnitte.push({ titel: _VORSORGE_TEXTE.ihreAngaben || null, zeilen: angabenZeilen });
  }
  return {
    h1: (dok && dok.titel) ? String(dok.titel)
      : ((eintrag.wortlautQuelle && eintrag.wortlautQuelle.titel) || STRINGS.k9VorlageDokKnopf),
    klasse: '',
    /* Kette, Auftrag 6, Zug 4: Ein Widerruf und ein Ablauf STEHEN AM DOKUMENT. Eine Vorlage,
       die stillschweigend weiter aussieht wie gültig, ist schlimmer als eine, die fehlt —
       und die eingetragenen Angaben bleiben in beiden Fällen erhalten. */
    herkunftText: vorlageZustandsSatz(eintrag) || STRINGS.k9VorlageHerkunftText.replace('{anbieter}', anbieter),
    unterschriftZeilen: [STRINGS.unterschriftLabel],
    abschnitte, extraHTML: null,
    fussText: STRINGS.k9VorlageFussText.replace('{anbieter}', anbieter),
    kernGate: true, lueckenFelder: null,
    knopfAttr: 'k9-vorlage-dokument', dateiname: 'dateinameVorlage', dateiZusatz: eintrag.id.slice(0, 8),
    mappeBereich: eintrag.sektorId || _VORSORGE_ORTE.bereich,
    toolbarHinweisHTML: STRINGS.k9VorlageToolbarHinweis,
  };
}
// Löst modulId ENTWEDER als eingebautes VORSORGE_MODUL (kernGate/steps[]-Generator) ODER als
// importierteVorlagen-Eintrag (K9) auf — dieselbe Rückgabeform ({ generator, dokAusgabe }) für
// beide, damit dokumentHTML/dokumentOeffnen/drawDocumentSheet nicht zwischen ihnen unterscheiden
// müssen. `generator: null` bei einer Vorlage ist das Signal, `modulDokumentAbschnitte` zu
// überspringen und stattdessen `dokAusgabe.abschnitte` direkt zu lesen (s. dort).
/* Siebtes Register, Zug 1 (27.08.2026): ein `logikModul`-Bundle bringt `abschnitte` (dieselbe
   Form wie documentEngine('pv')/ERBSCHEIN_MODUL — Blöcke, die MODUL_BLOCK_HANDLER schon versteht) UND
   `datenSchema` (das Datenlesen-Schema, s. `datenSchemaLesen`) statt einer `datenLesen`-Funktion
   mit. Dieser Adapter baut daraus dieselbe Generator-Form, die `modulDokumentAbschnitte` von
   documentEngine('pv') & Co. erwartet — die Engine selbst bleibt unverändert, sie sieht keinen Unterschied
   zwischen einem internen Modul und einem eingelassenen Bundle. */
/* U2-ADR-353 (07.09.2026) — lokale Textsatz-Auflösung für logikModul-Dokumente.

   KEIN PRÄZEDENZFALL FÜR WEITERE logikModule: heute betrifft dies ausschließlich die zwei
   Ab-Werk-Vorlagen (erbschein-vorbereitung, zugang-zum-recht-beratungshilfe), deren Frage-/
   Abschnittstexte hartcodiertes Deutsch waren — kein Sprachmodul konnte sie erreichen (a5,
   06.09., beim Bündel-Umzug sichtbar geworden). Ein generischer Läufer über ALLE logikModule
   (wörtliches Vorbild: `_textsatzAufDokumentModulAnwenden` für die eingebauten Dokument-Module)
   ist eine Architekturentscheidung und bleibt eine Produktentscheidung — sobald ein zweiter
   Fall auftritt, gehört der Läufer erweitert (Weg A, 07.09.2026). Bis dahin:
   lokal, hier, für genau diese zwei.

   KENNUNGSSCHEMA IDENTISCH zu `dok:<id>#<abschnittIndex>/<blockAnker>.<art>` (s.
   `_textsatzAufDokumentModulAnwenden`/`_textsatzBlockAnker`) — derselbe Namensraum, damit eine
   spätere Verallgemeinerung keine zweite Kennungswelt erzeugt.

   MUTIERT `bundle` NICHT — das wäre die geprüfte, aber pro Aufruf neu abgeleitete Form
   (`logikModulPruefen`, s. Kommentar an `_modulOderVorlage`); eine Kopie mit aufgelösten
   Werten ist trotzdem die richtige Vorsicht, keine Annahme über Aufrufer-Stabilität.

   SEIT 05.12.2026 gilt der Läufer jedem Logikmodul, dessen Kennungen im Satz stehen: eine Sprache kommt als Textsatz-Modul,
   nicht als zweite Moduldatei. Dazu gehören Titel, Beschriftungen, Spaltenlücken und Dateibasis; die Form der Kennungen
   steht für die Werkzeuge in tools/lib/logikmodul-textsatz.js.

   NICHT AUFGELÖST: `format.praefix` (ein einziges Vorkommen, `"Testament, "` im
   Erbschein-Bundle) — sitzt eine Ebene tiefer als dieser Läufer greift (block.format.praefix,
   nicht block[art]). Bleibt bewusst inline, benannt statt stillschweigend übergangen. */
function _logikModulTexteAufloesen(bundle) {
  if (!bundle || typeof bundle.id !== 'string' || !Array.isArray(bundle.abschnitte)) return bundle;
  const wurzel = 'dok:' + bundle.id;
  const anker = (blk, i) => (blk && typeof blk.feldId === 'string' && blk.feldId) ? blk.feldId : String(i);
  const abschnitte = bundle.abschnitte.map((ab, ai) => {
    if (!ab || typeof ab !== 'object') return ab;
    const aK = wurzel + '#' + ai;
    const titel = (typeof ab.titel === 'string') ? (_textLesenOderRueckfall(aK + '.titel', ab.titel)) : ab.titel;
    const bloecke = (Array.isArray(ab.bloecke) ? ab.bloecke : []).map((blk, bi) => {
      if (!blk || typeof blk !== 'object') return blk;
      const bK = aK + '/' + anker(blk, bi);
      const patch = {};
      if (typeof blk.frage === 'string') patch.frage = _textLesenOderRueckfall(bK + '.frage', blk.frage);
      if (typeof blk.luecke === 'string') patch.luecke = _textLesenOderRueckfall(bK + '.luecke', blk.luecke);
      if (typeof blk.pruefen === 'string') patch.pruefen = _textLesenOderRueckfall(bK + '.pruefen', blk.pruefen);
      if (Array.isArray(blk.texte)) patch.texte = _logikTextListe(bK + '.texte', blk.texte);
      // Die Wörter im Format `zeilen` stehen je Block: Beschriftungen vor einem Wert und die Lücke einer fehlenden Spalte.
      if (blk.format && typeof blk.format === 'object') {
        const woerter = {};
        for (const art of ['beschriftungen', 'spaltenLuecken']) if (Array.isArray(blk.format[art])) woerter[art] = _logikTextListe(bK + '.' + art, blk.format[art]);
        if (Object.keys(woerter).length) patch.format = Object.assign({}, blk.format, woerter);
      }
      return Object.keys(patch).length ? Object.assign({}, blk, patch) : blk;
    });
    return Object.assign({}, ab, { titel, bloecke });
  });
  const da = bundle.dokAusgabe;
  const dokAusgabe = (da && typeof da === 'object') ? Object.assign({}, da, {
    h1: (typeof da.h1 === 'string') ? (_textLesenOderRueckfall(wurzel + '.h1', da.h1)) : da.h1,
    herkunftText: (typeof da.herkunftText === 'string') ? (_textLesenOderRueckfall(wurzel + '.herkunftText', da.herkunftText)) : da.herkunftText,
    unterschriftErsatzHinweis: (typeof da.unterschriftErsatzHinweis === 'string') ? (_textLesenOderRueckfall(wurzel + '.unterschriftErsatzHinweis', da.unterschriftErsatzHinweis)) : da.unterschriftErsatzHinweis,
    fussText: (typeof da.fussText === 'string') ? (_textLesenOderRueckfall(wurzel + '.fussText', da.fussText)) : da.fussText,
    toolbarHinweis: (typeof da.toolbarHinweis === 'string') ? (_textLesenOderRueckfall(wurzel + '.toolbarHinweis', da.toolbarHinweis)) : da.toolbarHinweis,
    dateiBasis: (typeof da.dateiBasis === 'string') ? (_textLesenOderRueckfall(wurzel + '.dateiBasis', da.dateiBasis)) : da.dateiBasis,
  }) : da;
  return Object.assign({}, bundle, { titel: _logikModulTitel(bundle), abschnitte, dokAusgabe });
}
function _logikTextListe(kennung, liste) {
  return liste.map((t, i) => (typeof t === 'string' && t !== '') ? _textLesenOderRueckfall(kennung + '[' + i + ']', t) : t);
}
/* Der Titel eines Logikmoduls in der aktiven Sprache, auch für Karte, Modulliste und Suche, die das rohe Bündel lesen. */
function _logikModulTitel(modul) {
  return (modul && typeof modul.id === 'string' && typeof modul.titel === 'string') ? _textLesenOderRueckfall('dok:' + modul.id + '.titel', modul.titel) : (modul && modul.titel);
}
/* Was ein Logikmodul liest, geht an eine Stelle: ein zurückgehaltener Namensteil fehlt dort wie in jeder Ausgabe, im Blatt steht seine
   Lücke. Die eigenen Erklärungen (Patientenverfügung und Verwandte) lesen über ihre Motoren und behalten den Namen, ebenso ein Dokument,
   das die Person selbst unterschreibt (`signed`).
   Probe: tests/vorbereitung-zurueckgehaltener-name.test.js. */
function _depotFuerVorbereitung(depot) {
  const b = bereichMitRolle('ankerNameFelder');
  if (!b || !nameZurueckgehalten(depot)) return depot;
  return Object.assign({}, depot, { sektoren: Object.assign({}, depot.sektoren, { [b]: identitaetOhneZurueckgehaltenenNamen(depot) }) });
}
/* `signed`: a document the person signs herself (`dokAusgabe.signedByPerson`) reads what is entered, also what she holds back in outputs: a power of attorney
   or a letter that silently lacks a detail can be void. Everything else is an extract and reads without what she has taken back (U2-ADR-245, addendum). */
function _logikModulGenerator(bundle, signed) {
  const source = () => (signed ? { sektoren: (data && data.sektoren) || {} } : _withoutTakenBack());
  return {
    source,   // the rows embedded in the PDF come from the same place (_dokumentDatenfassung)
    signed: !!signed,
    datenLesen: () => (signed ? datenSchemaLesen(bundle.datenSchema, source())   // sheet, PDF and embedded data; the XML extract reads _withoutTakenBack too
      : _mitGefiltertenNamen(() => datenSchemaLesen(bundle.datenSchema, source()))),
    optLabel: () => '',
    istSentinel: () => false,
    refmNamen: (arr) => (Array.isArray(arr) ? arr : []),
    rolleLabel: () => '',
    eingangsformel: () => '',
    abschnitte: bundle.abschnitte,
    datenSchema: bundle.datenSchema,   // die Einbettung liest daraus die Zeilen der Listenfelder (_dokumentDatenfassung, _zeilen)
    leereFragen: (bundle.dokAusgabe && bundle.dokAusgabe.leereFragen) || '',
  };
}
/* Befund MODUL-HERKUNFT-UNSIGNIERT-OHNE-KENNZEICHEN (31.10.2026): der Herkunftstext eines Moduls ist eine Selbstauskunft.
   Ohne geprüfte Signatur schrieb ein Modul ihn wörtlich ins Dokument, auch „geprüft von …“, und nichts sagte, dass niemand
   das geprüft hat. Jetzt steht in jedem Dokument aus einem Modul ohne geprüfte Signatur der Satz modulDokUnsigniert VOR dem
   Herkunftstext, auch wenn das Modul keinen mitbringt. Ausgenommen sind nur, was der Kern selbst ausliefert (Ab Werk), und
   ein Modul, dessen Kette die Ladeprüfung beim Öffnen bestätigt hat. Kein Feld im Modul schaltet das ab. */
function _logikModulDokAusgabeKennzeichnen(roh, da) {
  if (!da || typeof da !== 'object') return da;
  if (_abWerkLogikModule.indexOf(roh) >= 0 || _abWerkHerkunft(roh) || modulBelegGeprueft(roh)) return da;
  const eigen = (typeof da.herkunftText === 'string' && da.herkunftText) ? ' ' + da.herkunftText : '';
  return Object.assign({}, da, { herkunftText: STRINGS.modulDokUnsigniert + eigen });
}
function _modulOderVorlage(id) {
  if (VORSORGE_MODUL_BY_ID[id]) return VORSORGE_MODUL_BY_ID[id];
  // Gespeichert wird der ROHE Bundle-Datensatz (wie bei jedem anderen Register — s.
  // _bereichsModuleAusDepotAnmelden), nicht die geprüfte/mit Defaults gefüllte Form. Re-Prüfung
  // bei jedem Lesen ist dasselbe Muster wie überall sonst: EINE Prüf-Logik, keine zweite, die
  // stillschweigend auseinanderdriften könnte.
  const roh = _logikModuleAlle(data).find(m => m && m.id === id);
  if (roh) {
    /* U2-ADR-353: Textsatz-Auflösung VOR dem Generator/dokAusgabe-Export — betrifft nur Bundles, deren Kennungen im Satz
       stehen; ein fremdes Bundle ohne registrierte Kennungen läuft unverändert durch (textLesen liefert dort überall null,
       der `||`-Rückfall greift auf den Bundle-Text selbst zurück). Befund AUSZUG-HINWEIS-VERLOREN (05.11.2026): aufgelöst
       wird das ROHE Bündel, VOR der Prüfung — nur so baut `logikModulPruefen` `toolbarHinweisHTML` aus dem übersetzten
       Hinweis; danach fehlte der geprüften Form der Klartext, und der Hinweis blieb deutsch oder leer. */
    const geprueft = logikModulPruefen(_logikModulTexteAufloesen(roh));
    if (geprueft.gueltig) {
      const aufgeloest = geprueft.logik;
      const own = _abWerkLogikModule.indexOf(roh) >= 0 || _abWerkHerkunft(roh);   // the mark counts only for a module of the product itself
      return { id: aufgeloest.id, generator: _logikModulGenerator(aufgeloest, aufgeloest.dokAusgabe.signedByPerson && own), dokAusgabe: _logikModulDokAusgabeKennzeichnen(roh, aufgeloest.dokAusgabe) };
    }
  }
  const eintrag = (data && Array.isArray(data.importierteVorlagen))
    ? data.importierteVorlagen.find(v => v && v.id === id) : null;
  // Ein Dokument nur aus einem Wortlaut: ein Eintrag ohne ihn dient allein dem Rückweg (22.10.2026).
  if (!eintrag || !eintrag.wortlaut) return null;
  return { id: eintrag.id, generator: null, dokAusgabe: _vorlageDokAusgabe(eintrag) };
}

/* ══ RÜCKNAHME, STUFE A — SEHEN (23.08.2026) ═══════════════════════════════════════════
   Erhebung vorab (kein Bau): `importierteVorlagen[]` erschien bisher nur EINZELN, an der
   Stelle im jeweiligen Bereich, an der ihr Dokument-Knopf sitzt (s. dort) — nirgends als
   Gesamtübersicht "was in diesem Depot kam von wem", und ein Widerruf war NUR im erzeugten
   Dokument selbst sichtbar, nicht auf der Bereichsseite. Diese Funktion ist reiner Lesezugriff,
   ändert nichts. */
/* Anzeigeregeln für Vorlagen (U2-ADR-496 Nr. 4, docs/pruefregeln/anzeigeregeln.json): Vorlagen verschiedener Herausgeber stehen
   nach Anlass geordnet, innerhalb eines Anlasses alphabetisch nach dem Namen des Herausgebers; kein Vorrang für ab Werk oder einen
   Partner. Nur die Anzeige: Register und Speicher behalten ihre Reihenfolge, dort gilt „erste gewinnt“. Bei Gleichstand bleibt die
   bisherige Reihenfolge (stabil). */
function vorlagenAnzeigeOrdnen(liste, anlassVon, herausgeberVon, reihenfolgeVon) {
  const vergleich = (a, b) => compareTexts(a, b, { sensitivity: 'base' });
  /* Trägt ein Modul eine Reihenfolge für seine eigenen Dokumente (reihenfolgeVon gibt eine Zahl), stehen diese vorn in dieser
     Reihenfolge; die Ordnung nach Anlass und Herausgeber gilt für alles ohne Reihenfolge (anzeige.nach-anlass, 28.11.2026). */
  const rang = (x) => { const r = typeof reihenfolgeVon === 'function' ? reihenfolgeVon(x) : null; return Number.isFinite(r) ? r : null; };
  return (Array.isArray(liste) ? liste : []).map((x, i) => ({ x, i, r: rang(x) }))
    .sort((a, b) => {
      if (a.r !== null || b.r !== null) {
        if (a.r === null) return 1;
        if (b.r === null) return -1;
        return (a.r - b.r) || (a.i - b.i);
      }
      return vergleich(anlassVon(a.x), anlassVon(b.x)) || vergleich(herausgeberVon(a.x), herausgeberVon(b.x)) || (a.i - b.i);
    })
    .map((e) => e.x);
}
function importierteVorlagenUebersicht() {
  const liste = (data && Array.isArray(data.importierteVorlagen)) ? data.importierteVorlagen : [];
  const anlassVon = (v) => (v && v.sektorId && SEKTOR_BY_ID[v.sektorId] && SEKTOR_BY_ID[v.sektorId].label) || (v && v.sektorId) || '';
  return vorlagenAnzeigeOrdnen(liste, anlassVon,
    (v) => (v && (v.anbieterName || v.anbieterId)) || '').map((v) => ({
    id: v.id,
    // Wer nach Anlass ordnet, zeigt den Anlass (anzeige.nach-anlass): die Bezeichnung des Bereichs, den die Vorlage trägt.
    anlass: anlassVon(v),
    titel: anzeigeName((v.wortlautQuelle && v.wortlautQuelle.titel) || v.anbieterName, STRINGS.anzeigeSammelVorlage),
    anbieterName: v.anbieterName || v.anbieterId || '',
    sektorId: v.sektorId || null,
    angelegtAm: v.angelegtAm || null,
    feldAnzahl: Array.isArray(v.feldIds) ? v.feldIds.length : 0,
    widerrufen: vorlageWiderruf(v),
    /* Nachtrag zu U2-ADR-168 (27.08.2026) — dieselbe „sehen"-Stufe A, jetzt auch für Ablauf.
       Reuse von `_vorlageAbgelaufen` (Kette Auftrag 6 Zug 4, bislang nur am erzeugten
       Dokument sichtbar) — kein neuer Zustand, kein zweiter Prüfweg. Bewusst NICHT in
       `widerrufen` verschmolzen: der Dokument-Pfad prüft `widerrufen` zuerst und würde bei
       einem geschriebenen `widerrufen`-Grund seinen eigenen, genaueren Ablauf-Text (mit
       Datum) verlieren. */
    abgelaufen: _vorlageAbgelaufen(v) ? { gueltigBis: v.gueltigBis || null } : null,
  }));
}

/* ══ RÜCKNAHME, STUFE B — WERTE LEEREN, STRUKTUR BEHALTEN (23.08.2026, U2-ADR-168) ══════
   Eine Handlung der Bürgerin, nie eine Folge eines Anbieter-Widerrufs (der bleibt unverändert:
   er SETZT NUR DEN ZUSTAND, s. `widerrufen`-Kommentar an seiner Setzstelle). Räumt JEDEN Wert
   weg, der über `feldIds` dieser Vorlage zugeordnet ist — über denselben Schreibweg, den auch
   ein von Hand geleertes Eingabefeld nimmt (`sektorFeldSetzen`, dieselbe Funktion, die
   `feldWertHTML`/`feldInputHTML` beim Speichern aufrufen). Die FELD-DEFINITION und der
   `importierteVorlagen`-Eintrag selbst bleiben unangetastet — nur der Wert-Slot leert sich.
   Das ist ausdrücklich NICHT Stufe C: die Definition steht weiter, das Feld bleibt sichtbar,
   nur leer. Gibt die Zahl der tatsächlich geleerten Felder zurück (Werte, die schon leer
   waren, zählen nicht doppelt). */
function vorlageWerteLeeren(vorlageId) {
  const eintrag = (data && Array.isArray(data.importierteVorlagen))
    ? data.importierteVorlagen.find(v => v && v.id === vorlageId) : null;
  if (!eintrag || !eintrag.sektorId || !Array.isArray(eintrag.feldIds)) return 0;
  let n = 0;
  for (const feldId of eintrag.feldIds) {
    const roh = feldRohwert(eintrag.sektorId, feldId);
    if (roh === '' || roh == null || (Array.isArray(roh) && !roh.length)) continue;
    sektorFeldSetzen(eintrag.sektorId, feldId, '');
    n++;
  }
  return n;
}
/* ══ RÜCKNAHME, STUFE C — EINE ERWEITERUNG ENTFERNEN, DIE ANGABEN BLEIBEN (14.12.2026, U2-ADR-168 Nachtrag 14.12.2026) ══════
   Entscheidung 14.12.2026 nach dem Maßstab Person, aus den Entscheidungen vom 23.08.2026 (Verwaiste Werte; Rückgabe: „das
   Bündel geht“) und 27.08.2026 (U2-ADR-168 Nachtrag: keine Werte löschen): Die Erweiterung geht mit ihren Bereichen, Texten und
   Regeln aus dem Depot. Was die Person eingetragen hat, bleibt mit Herkunft stehen. Für einen Bereich trägt das der bestehende
   Rettungsweg (`_bereicheVerwaisteRetten`): die Werte wandern nach `bereicheVerwaist`, die Identität nach
   `bereicheVerwaistIdentitaet`. Weil die Feldnamen im Modul standen und mit ihm gehen, hält die Identität hier zusätzlich die
   Feldnamen, die Herausgeberin aus der Ladeprüfung, das Datum und den Anlass fest. Liest die Person die Erweiterung erneut ein,
   wandern die Werte zurück (ZURÜCK-Weg dort, vorhandene Werte gewinnen). Ab Werk Eingebautes bleibt. Gibt die Zahl der
   entfernten Module zurück. Probe: tests/ruecknahme-stufe-c.test.js. */
// Die Module mit dieser Kennung, die die Person entfernen kann: alles außer ab Werk (nach Inhalt festgestellt, `_abWerkHerkunft`).
function _entfernbareModule(typ, kennung) {
  const reg = _einlassRegisterFuer(typ);
  const liste = (reg && data && Array.isArray(data[reg.slot])) ? data[reg.slot] : [];
  const gleich = (k) => String(k == null ? '' : k) === String(kennung == null ? '' : kennung);
  return { reg, liste, raus: liste.filter((m) => m && !_abWerkHerkunft(m) && gleich(reg.kennung(m))) };
}
function erweiterungEntfernen(typ, kennung, anlass) {
  const { reg, liste, raus } = _entfernbareModule(typ, kennung);
  if (!raus.length) return 0;
  const merken = {};
  for (const m of raus) {
    const beleg = modulBelegGeprueft(m);
    const geprueft = typ === 'bereich' ? reg.pruefen(m) : null;   // nur ein Bereichsmodul bringt Bereiche mit Feldern
    for (const b of ((geprueft && geprueft.gueltig) ? geprueft.bereiche : [])) {
      const felder = {};
      for (const se of ((SEKTOR_BY_ID[b.id] || b).sektionen || [])) for (const f of (se.felder || [])) felder[f.id] = String(f.label);
      merken[b.id] = { felder, herausgeberName: (beleg && beleg.herausgeberName) || null, entferntAm: heuteLokal(), anlass: anlass || null };
    }
  }
  data[reg.slot] = liste.filter((m) => raus.indexOf(m) < 0);
  for (const m of raus) _herausnahmeVermerken(data, reg.typ, reg.kennung(m));   // sonst bettete der Weg vor dem Depot es wieder ein
  _moduleWirkenLassen();
  _bereicheVerwaisteRetten(data, _upgradeKeep);
  for (const id of Object.keys(merken)) {
    if (data.bereicheVerwaist[id]) data.bereicheVerwaistIdentitaet[id] = Object.assign({}, data.bereicheVerwaistIdentitaet[id], merken[id]);
  }
  return raus.length;
}
