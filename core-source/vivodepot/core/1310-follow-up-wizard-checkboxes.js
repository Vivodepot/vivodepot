// Haken und Zählung ohne Neuaufbau nachziehen — die Eingabe behält den Fokus.
function _wizardHakenNachziehen(def) {
  const c = document.getElementById('content');
  if (!c || !c.querySelectorAll) return;
  c.querySelectorAll('[data-wiz-idx]').forEach((zeile) => {
    const ja = _wizardSchrittBeantwortet(def, Number(zeile.getAttribute('data-wiz-idx')));
    const h = zeile.querySelector('.haken');
    if (h) { h.classList.toggle('ja', ja); h.classList.toggle('nein', !ja); h.textContent = ja ? uiGlyph('check') : ''; }
  });
  const t = c.querySelector('.wizard-fortschritt-text');
  if (t) t.textContent = _wizardFortschrittText(def);
}
function _wizardZeileGeaendert(ev) {
  const def = wizardDefAktiv(); if (!def) return;
  // Ein Teil des Datums in drei Feldern meldet nicht selbst: gemeldet wird das versteckte ISO-Feld, sobald der Fokus das Datum
  // verlässt (sonst sicherte schon der Wechsel vom Tag zum Monat ein halbes Datum, und der Neuaufbau nähme die Eingabe mit).
  if (ev && ev.target && ev.target.getAttribute && ev.target.getAttribute('data-datum-teil')) return;
  const zeile = ev && ev.target && ev.target.closest ? ev.target.closest('[data-wiz-idx]') : null;
  if (!zeile) return;
  const i = Number(zeile.getAttribute('data-wiz-idx'));
  const r = _wizardZeileSpeichern(def, i);
  wizardSchrittIndex = i;   // die zuletzt bearbeitete Zeile: der Neuaufbau springt dann nicht nach oben
  const vorher = wizardZeilenFehler[i];
  if (r && r.ok === false && r.grund !== 'pflicht') { wizardZeilenFehler[i] = r.grund; wizardZeilenEingabe[i] = _feldWertAusEditor(zeile, def.schritte[i].feld); }
  else { delete wizardZeilenFehler[i]; delete wizardZeilenEingabe[i]; }
  const _rest = Object.keys(wizardZeilenFehler);
  wizardFehlerGrund = _rest.length ? wizardZeilenFehler[_rest[0]] : null;   // der Seitenzustand folgt den Zeilen
  const c = document.getElementById('content');
  // Neu aufgebaut wird nur, wenn sich die Menge der sichtbaren Fragen oder die Fehlermeldung dieser Zeile ändert.
  if (wizardSichtbareIndizes(def).join(',') !== (c && c.getAttribute('data-wiz-sichtbar')) || vorher !== wizardZeilenFehler[i]) { renderContent(); return; }
  _wizardHakenNachziehen(def);
}
// „Fertig“: alle sichtbaren Zeilen sichern; jede Pflichtfrage ohne Antwort und jede ungültige Eingabe bekommt ihre Meldung.
function wizardFertig() {
  const def = wizardDefAktiv(); if (!def) return;
  chipEingabenUebernehmen(document.getElementById('content'));   // offener Chip-Text zählt: erst übernehmen, dann lesen
  const fehler = {}, eingabe = {};
  for (const i of wizardSichtbareIndizes(def)) {
    const r = _wizardZeileSpeichern(def, i);
    if (r && r.ok === false) {
      fehler[i] = r.grund;
      const z = document.getElementById('content').querySelector('[data-wiz-idx="' + i + '"]');
      if (r.grund !== 'pflicht' && z) eingabe[i] = _feldWertAusEditor(z, def.schritte[i].feld);
    }
  }
  wizardZeilenFehler = fehler;
  wizardZeilenEingabe = eingabe;
  if (Object.keys(fehler).length) { wizardFehlerGrund = fehler[Object.keys(fehler)[0]]; renderContent(); return; }
  wizardFehlerGrund = null;
  wizardAbschluss();
}

/* Befund PRO-ASSISTENT-ZIEL-OHNE-BEREICH (07.10.2026): ein Assistent, dessen Zielbereich das Produkt nicht ZEIGT, wird gebaut
   (die Zusage aus tests/sektoren-leer-ueberlebt.test.js bleibt), aber weder angeboten noch gestartet — sonst schrieb er in einen
   Bereich, den das Produkt nicht anzeigt, und „Fertig“ führte auf eine leere Seite ohne Markierung (Pro: pvwiz/kiwiz →
   advanceCare). Gefragt ist die ANZEIGE (SEKTOR_BY_ID), nicht der Katalog. Probe: tests/produkt-verweise-aufloesen.test.js. */
/* Pro P2 (24.10.2026, U2-ADR-243 §9): ein Zielbereich, den das Produkt nicht führt und den nur eine Datei mit Werten ruhend geweckt
   hat, zählt nicht — geweckt wird zum Lesen, nicht zum Neu-Ausfüllen. Ohne Ersetzen (Privat) gibt es keinen ruhenden Bereich, dort
   ändert sich nichts. Eine nicht öffentliche Probe hält es fest (frisches Pro ohne Gesundheit). */
function _wizardZielImProdukt(def) {
  const sektor = def && def.ziel && def.ziel.sektor;
  if (sektor && _BEREICH_IDS_ERSETZT.length && _BEREICH_IDS_RUHEND.includes(sektor)) return false;
  return !sektor || !!SEKTOR_BY_ID[sektor];
}

// Schnitt 2.2 — datenlage-adaptiver Startknopf für einen Bereich (oder beliebigen Ort).
// Reine Funktion: liefert das Knopf-HTML, dessen Beschriftung „erstellen" (leer) oder
// „bearbeiten" (Daten vorhanden) ist — über wizardHatDaten(). '' bei unbekanntem Wizard.
function wizardStartHTML(wizardId, sekundaer) {
  const def = WIZARD_BY_ID[wizardId];
  if (!def) return '';
  if (!_wizardZielImProdukt(def)) return '';   // PRO-ASSISTENT-ZIEL-OHNE-BEREICH: kein Angebot ohne Zielbereich
  // Zustands-Label (leer → „erstellen", vorhanden → „bearbeiten").
  const zustand = wizardHatDaten(wizardId) ? STRINGS.wizStartBearbeiten : STRINGS.wizStartErstellen;
  // Pro-Wizard EINDEUTIGE Beschriftung: Bereiche mit mehreren echten Wizards (z. B. Vorsorge:
  // Vorsorgevollmacht + Patientenverfügung, oder Identität: Heirat + Umzug) zeigen sonst lauter
  // gleich beschriftete „Geführt ausfüllen"-Knöpfe, die wie Dubletten wirken. Der Wizard-Titel
  // führt, der Zustand folgt — so ist jeder Startknopf für sich sprechend und unterscheidbar.
  const label = def.titel ? (def.titel + ' — ' + zustand) : zustand;
  const klasse = sekundaer ? 'btn btn-sek' : 'btn';
  return '<div class="bereich-aktionen wizard-start">' +
    '<button class="' + escapeAttr(klasse) + '" data-wizard-start="' + escapeHTML(wizardId) + '">' +
    svgIcon(ICONS.fileText) + ' ' + escapeHTML(label) + '</button></div>';
}

// UX-Konzept §17 (25.08.2026): eine LISTE von Wizard-Startknöpfen darf nur EINEN vollen
// (.btn) tragen, sonst konkurrieren gleich schwere Knöpfe ohne erkennbare Reihenfolge —
// dasselbe Primär/Sekundär-Prinzip wie Herausgeben (voll) vs. Einlesen (Outline). Vorrang
// hat ein bereits begonnener Wizard („bearbeiten") — die unfertige Sache ist die
// dringlichere; ohne einen solchen bleibt der erste in der Liste voll. Jede Aufrufstelle in
// sektorRender ist eine eigene Liste — der `<details>`-Umbruch zwischen Instrument- und
// Anlass-Wizards im Vorsorge-Bereich ist bereits eine sichtbare Zäsur.
function wizardStartListeHTML(idListe) {
  if (idListe.length <= 1) return idListe.map((w) => wizardStartHTML(w)).join('');
  let primaerIndex = idListe.findIndex((w) => wizardHatDaten(w));
  if (primaerIndex === -1) primaerIndex = 0;
  return idListe.map((w, i) => wizardStartHTML(w, i !== primaerIndex)).join('');
}

/* Rubrik des Feldes öffnen (U-4): `zeile` ist ein Element im Detail eines Eintragebereichs (Feld, Feldzeile). Liegt es in einer Rubrik, die die Liste
   nicht gewählt hat, wählt die Funktion sie (Zeile der Karte, sonst des Abschnitts), zeichnet neu und gibt true zurück; sonst false. Wer true bekommt,
   sucht sein Element neu. Gewählt heißt aria-current an der Zeile, nicht data-rubrik-offen: der Abschnitt trägt das Attribut auch, wenn eine
   andere Karte desselben Abschnitts offen ist. */
function eintragRubrikDesFeldesOeffnen(zeile) {
  try {
    const eb = document.querySelector && document.querySelector('.eintragebereich');
    if (!eb || !zeile || !zeile.closest) return false;
    const attr = (v) => String(v).replace(/"/g, '');
    const karte = zeile.closest('[data-karte]');
    let knopf = karte && eb.querySelector('[data-rubrik="' + attr(karte.getAttribute('data-karte')) + '"]');
    if (!knopf) {
      const sek = zeile.closest('[id^="sek-"]');
      if (sek) knopf = eb.querySelector('[data-rubrik="sek:' + attr(sek.id.slice(4)) + '"]') || eb.querySelector('[data-rubrik-sektion="' + attr(sek.id.slice(4)) + '"]');
    }
    if (!knopf) return false;
    /* Am Handy (U-4, Liste zuerst) ist auch die gewählte Rubrik zu, solange das Detail nicht offen ist: dann öffnet derselbe Tipp das Detail.
       Sonst klebte die Notiz der Vorführung an einer Zeile ohne Fläche (Demo myhealth-vertretung, Schritt 1, Handy 375 und WebKit, 18.11.2026),
       und der Sprung aus einem Situationsblatt endete in der Liste. */
    if (knopf.getAttribute('aria-current') === 'true') {
      const detail = eb.querySelector('.bereich-detail');
      if (eb.hasAttribute('data-detail-offen') || !detail || getComputedStyle(detail).display !== 'none') return false;
    }
    knopf.click();
    return true;
  } catch (_) { return false; }
}

// Click-Through (U2-ADR-012): aus einem Situationsblatt zur Quelle springen — den Sektor öffnen
// und zum Feld scrollen. Beantwortet „wo trage ich das ein?". Der Feld-Anker ist data-feld="<id>".
function oeffneSektorFeld(sektorId, feldId) {
  oeffneSektor(sektorId);
  // Skalar-Felder tragen data-feld, Listen data-feld-liste (U2-ADR-089 Block 2: der Click-Through
  // einer Instrument-Zeile zielt auf die Liste vorsorge_instrumente). Beide Anker akzeptieren,
  // damit der Sprung auch dort landet, wo das Instrument wohnt.
  const _feldSuchen = () => document.querySelector &&
    (document.querySelector('[data-feld="' + feldId + '"]') ||
     document.querySelector('[data-feld-liste="' + feldId + '"]'));
  let el = _feldSuchen();
  if (!el) return;
  // U-4 (Liste | Detail): das Detail zeigt nur die offene Rubrik; liegt das Feld in einer anderen, wechselt die Liste dorthin und das Feld wird neu gesucht.
  if (eintragRubrikDesFeldesOeffnen(el)) el = _feldSuchen() || el;
  // ABN-B6 (11.11.2026): Das Feld kann in einer zugeklappten Karte (<details class="feldgruppen-karte">) wohnen; ein Sprung zu
  // einem verborgenen Element bleibt wirkungslos und die Person landet oben im Bereich. Darum zuerst die Karten um das Feld
  // öffnen, dann im nächsten Tick (das Ziel ist erst dann gelayoutet, vgl. prueftermineSpringeZuFeld) ins Blickfeld holen,
  // den Fokus ins Feld setzen und es sichtbar markieren.
  try {
    for (let k = el.closest && el.closest('details'); k; k = k.parentElement && k.parentElement.closest('details')) k.open = true;
  } catch (_) { /* weiter ohne Öffnen */ }
  const _tick = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (fn) => setTimeout(fn, 0);
  _tick(() => {
    try {
      if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'auto', block: 'center' });
      const ziel = (el.matches && el.matches('input,select,textarea,button')) ? el : (el.querySelector && el.querySelector('input,select,textarea,button'));
      if (ziel && typeof ziel.focus === 'function') ziel.focus({ preventScroll: true });
      if (el.classList) {
        el.classList.add('feld-hervorgehoben');
        _ohneProzessHalt(setTimeout(() => { try { el.classList.remove('feld-hervorgehoben'); } catch (_) { /* egal */ } }, 2600));
      }
    } catch (_) { /* der Sprung ist Komfort, kein Muss */ }
  });
}

/* Zielbild 04: die Erledigen-Seite aus der Seitenleiste öffnet die Seite im App-Rahmen (renderErledigen), neben der
   Seitenleiste und mit ihr als Rückweg (T14: kein Ende der Sitzung, die vorige Ansicht bleibt einen Klick entfernt). Offene
   Edits werden zuerst übernommen (U2-ADR-011). Eine Kachel öffnet ihr Situationsblatt (waehleAnlass). */
function oeffneErledigen() {
  leaveQuickViewIfOpen();
  bearbeitungSpeichern();
  aktiveAnsicht = 'erledigen';
  renderSidebar();
  renderContent();
  try { window.scrollTo(0, 0); } catch (_) {}
}

// EINE Render-Weiche: im Notfall die EINE Notfall-Sicht, sonst Verwaltung oder Sektor.
// U2-ADR-022: löst eine Cross-Ref/Situations-Quelle zu {feld, roh} auf. Sonderfälle: Bereich-2
// „Meine Menschen" zieht aus dem Register data.menschen[] (EIN Topf), nicht aus einem Sektor-Feld;
// eine Quelle 'sit:<id>' (ADR-061v3, Blatt 4) zieht ein inline-Anlass-Feld aus data.situationen[<id>]
// (z. B. der 23er erb_*-Satz aus 'erbfall') statt aus einem Sektor. Read-only, kein Schreibpfad.
/* ════════════════════════════════════════════════════════════════════════════
   U2-ADR-089 Block 2 — Instrument-Zeile („gibt es dieses Vorsorge-Instrument?")
   ────────────────────────────────────────────────────────────────────────────
   Bis Block 1 lasen die Querverweise das FLACHE Gate (vollmacht_vorhanden usw.)
   und beantworteten die Frage allein daraus. Seit der geteilten Instrument-Liste
   ist das die falsche Quelle: Wer ein Instrument als Record anlegt, ohne das alte
   Gate zu pflegen, verschwindet aus jedem Blatt — still, ohne Fehler.

   Die Zeile leitet daher generisch ab, über `instrumentTyp`, nicht über eine
   handgepflegte Liste: Record vorhanden ODER Gate gesetzt. Sie erzeugt KEINE neue
   Aufzählung — die Typ→Gate-Brücke steht bereits in ERKENNUNG_LEITFELDER, und sie
   ist von Natur aus geschlossen: die vier Gates sind historisch, die beiden neueren
   Instrumente (Sorgerechts- und KI-Verfügung) haben nie eines bekommen.

   Auch die Beschriftungen sind geliehen, nicht erfunden: der Instrument-Name kommt
   aus den `typ`-Optionen der Liste, die Wertetexte („ja" / „in Vorbereitung") aus
   den Optionen des jeweiligen Gate-Feldes. Kein neuer Bürgertext.

   ACHTUNG bei Suchen-und-Ersetzen: `custodianship-declaration` ist BEIDES — Gate-Feld-ID
   und Instrument-Typ-Wert. Hier ist der Typ gemeint. */
const INSTRUMENT_ZEILE_PRAEFIX = 'instrument:';

/* ── U2-ADR-096 · Unterfeld-Adressierung für typisierte Listen ──────────────────
   `instrument:<typ>` (oben) beantwortet die EXISTENZ-Frage („gibt es ein Testament?").
   Dieser Selektor beantwortet die FELD-Frage („wo liegt es?"): aus Liste X die Zeile(n)
   mit Diskriminante=Y, daraus Unterfeld Z. Zwei Fragen, zwei Mechanismen — keiner ersetzt
   den anderen.

   Bewusst GENERISCH: Liste, Diskriminante, Typwert und Unterfeld sind Parameter. Vivodepot
   trägt weitere typisierte Listen (Konten über `art`, später die Merkliste); ein vorsorge-
   spezifischer Selektor müsste dort neu gebaut werden — mit der bekannten Folge, dass die
   zweite Fassung von der ersten abweicht.

   Selektor-Schreibweise für Querverweise:  liste:<listeId>:<typwert>:<unterfeldId>
   Die AUSWAHLFORM steht NICHT im Selektor, sondern in der Registry unten — sonst könnte
   dieselbe Zeile von zwei Aufrufstellen verschieden ausgewählt werden. */
// Die Form je Instrument-Typ steht im Inhalts-Modul `vorsorge-regeln` (auswahlform), pro Typ einmal entschieden (U2-ADR-096):
// „neueste" = ein neues Dokument löst das vorige rechtlich ab; „alle" = mehrere können gleichzeitig gelten, im Zweifel „alle".
// Das Testament liest seine Form aus dem Rechtsraum-Katalog (U2-ADR-121). Was fehlt, fällt auf LISTEN_AUSWAHLFORM_STANDARD.
const LISTEN_AUSWAHLFORM = Object.freeze(_VORSORGE_ORTE.liste ? {
  [_VORSORGE_ORTE.liste]: Object.freeze(Object.fromEntries(Object.entries(_VORSORGE_REGELN.auswahlform || {}).map(([typ, w]) => [typ, _vorsorgeKatalogwert(typ, w)]))),
} : {});
const LISTEN_AUSWAHLFORM_STANDARD = 'alle';   // unbekannter Typ → im Zweifel alle zeigen

// Wählt die Zeilen einer typisierten Liste. Liefert IMMER ein Array (auch `neueste` liefert
// höchstens ein Element) — so kann der Datums-Rückfall unten den Rückgabetyp nicht verändern
// und jede Konsumenten-Stelle behandelt einen und mehrere Treffer über denselben Pfad.
function listenZeilenWaehlen(sektorId, listeId, typWert, opt) {
  const o = opt || {};
  // Which subfield holds the kind of the row says the role of the area; without the role only `*` selects a row.
  const disk = o.diskriminante || instrumentTypeField();
  const alle = ((data && data.sektoren && data.sektoren[sektorId]) || {})[listeId];
  if (!Array.isArray(alle)) return [];
  // `nur` (17.10.2026, NOTFALLKARTE-VOLLMACHTART): ein benannter Filter aus LIST_ROW_FILTERS, angewandt VOR jeder
  // Auswahl — sonst gewänne eine jüngere Zeile, die gar nicht gefragt ist (eine Bankvollmacht als Vorsorgevollmacht).
  const filter = o.nur && _eigenerWert(LIST_ROW_FILTERS, o.nur) ? (r) => _rowFilterPasses(o.nur, r) : null;
  if (o.nur && !filter) throw new Error('listen-filter-unbekannt:' + o.nur);   // Kennung statt Satz (Träger-Grundlinie)
  // Nachtrag 02.12.2026: `*` wählt jede Zeile, gleich welchen Typs (Listen ohne Typ, etwa Rentenversicherungsnummern).
  const treffer = alle.filter(r => r && (typWert === '*' || r[disk] === typWert) && (!filter || filter(r)));
  if (treffer.length <= 1) return treffer;                 // 0 oder 1 → nichts zu wählen
  // §5a: Der Notfall-Pfad erzwingt GENAU EINE Zeile — unabhaengig von der Registry-Form. Die
  // Klartext-Menge darf nicht mit der Zahl der Instrument-Zeilen wachsen.
  const form = o.genauEine ? 'neueste'
    : ((_eigenerWert(_eigenerWert(LISTEN_AUSWAHLFORM, listeId) || {}, typWert)) || LISTEN_AUSWAHLFORM_STANDARD);
  if (form !== 'neueste') return treffer;
  // „neueste" hängt am Unterfeld `datum` (ISO). Es ist bewusst KEIN Pflichtfeld — die Auswahl
  // kann also unentscheidbar sein. Dann fällt sie auf „alle" zurück (U2-ADR-096 §3.2): Die
  // Anlagereihenfolge wäre verfügbar, aber sie ist eine ERFASSUNGS-Tatsache, die als RECHTS-
  // Aussage gelesen würde („zuletzt eingetippt = gültig"). Ein sichtbares „hier stimmt etwas
  // nicht" ist einem unsichtbaren Fehlgriff vorzuziehen.
  // Which subfield holds the date says the module `vorsorge-ablauf` (`orte.standFeld`). With a wrong name no row would count as dated, and
  // `genauEine` would take the first row instead of the latest; so the build refuses a recipe without it.
  const datumFeld = o.datumFeld || _VORSORGE_ORTE.standFeld;
  const datiert = treffer.filter(r => typeof r[datumFeld] === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r[datumFeld]));
  // §5a: Im Notfall-Pfad ist der „alle"-Rueckfall GESPERRT (er hoebe die Klartext-Grenze auf).
  // Dann entscheidet die erste gespeicherte Zeile — deterministisch, stabil ueber die Record-id.
  // Das ist genau die Anlagereihenfolge, die §3.2 sonst verwirft; hier ist sie zulaessig, weil die
  // Alternative nicht „mehr zeigen", sondern „die Grenze aufgeben" waere. Nicht wegraeumen.
  if (!datiert.length) return o.genauEine ? [treffer[0]] : treffer;
  let best = datiert[0];
  for (const r of datiert) if (String(r[datumFeld]) > String(best[datumFeld])) best = r;
  return [best];
}

// Rohwerte eines Unterfelds über die gewählten Zeilen. Leere Liste, wenn es den Typ nicht gibt
// oder die gewählte Zeile das Unterfeld nicht trägt — kein Wurf, kein Platzhalter.
// Befund DATENSATZ-VERBORGENE-WERTE (03.11.2026): eine Zeile, in der das Tor des Unterfelds es verbirgt, liefert keinen Wert —
// geprüft gegen die Zeile, Geltungsbereich die Unterfelder der Liste (wie `_rohFuerAusgabe`). Gewählt wird vorher; eine
// verborgene neueste Zeile lässt also keine ältere nachrücken.
function listenUnterfeldRoh(sektorId, listeId, typWert, unterfeldId, opt) {
  const ufs = ((_listenFeldDef(sektorId, listeId) || {}).unterFelder) || [];
  const uf = ufs.find(u => u && u.id === unterfeldId);
  return listenZeilenWaehlen(sektorId, listeId, typWert, opt)
    .filter(r => !uf || feldSichtbar(uf, r, ufs))
    .map(r => r[unterfeldId])
    .filter(v => v != null && v !== '');
}

// Zerlegt `liste:<listeId>:<typwert>:<unterfeldId>`. Liefert null, wenn die Form nicht passt.
const LISTEN_UNTERFELD_PRAEFIX = 'liste:';
/* KATALOG, NICHT ANZEIGE-INDEX (16.09.2026) — der Zwilling von `_listenUnterfeldDef`, beim
   Katalog-Schnitt übersehen. Seine einzige Aufrufstelle ist die KI-Stufe in `depotNormalisieren`,
   und die läuft VOR dem späten Index-Neubau: In Pro ruht `advanceCare` dort, der Anzeige-Index
   kennt die Instrumenten-Liste nicht, und die ki_*-Werte einer alten Datei zogen nicht um. */
function _listenFeldDef(sektorId, listeId) {
  return ((_sektorAusKatalog(sektorId) || { sektionen: [] }).sektionen || [])
    .flatMap(s => s.felder || []).find(f => f.id === listeId);
}
// KATALOG, NICHT ANZEIGE-INDEX (Katalog-Schnitt K2) — sonst wäre `feldDefFuer` halb umgestellt:
// das flache Feld käme aus dem Katalog, das Listen-Unterfeld weiter aus der Anzeige.
function _listenUnterfeldDef(sektorId, listeId, unterfeldId) {
  const l = ((_sektorAusKatalog(sektorId) || {}).sektionen || [])
    .flatMap(s => s.felder || []).find(f => f.id === listeId);
  return ((l && l.unterFelder) || []).find(u => u.id === unterfeldId);
}
/* EINE Auflösung „Feld-Kennung → Felddefinition", die BEIDE Formen kennt: das flache
   Sektorfeld und den Listen-Unterfeld-Selektor (U2-ADR-096). Vorher stand dieselbe
   if(sel)/else-Verzweigung an fünf Stellen inline — Notfall-Kern, Situations-Renderer,
   Lese-App und zwei Tests. Fünf Kopien einer Regel sind fünf Gelegenheiten, dass eine
   davon den Selektor NICHT kennt; genau das war der Grund, warum vier Konsumenten-Tests
   nach dem Umbau „Feld existiert nicht" meldeten, obwohl das Feld existierte.
   Liefert undefined, wenn es die Kennung wirklich nirgends gibt — das bleibt ein Befund. */
/* ══ DIE KENNUNGSFORM (Kette, Auftrag 2, Zug 1 — 20.08.2026) ═══════════════════════════════
   EINE Schreibweise für „welches Feld ist gemeint", über Kern- und Modul-Felder hinweg:

     Kern-Feld            identity.givenName
     Listen-Unterfeld     finance.accounts[girokonto].iban
     Modul-Feld           gesundheit.kammer/aerztekammer-berlin:mrt_kontraindikation

   WARUM SIE HIER GEBRAUCHT WIRD: Die Aufträge 3 bis 6 bauen Zusammenstellungen — Listen von
   Feldern, die zusammen hinausgehen. Ohne eine gemeinsame Form müsste jede Zusammenstellung
   zwei Sorten Kennung führen (Paar `{sektor, feld}` für Kern-Felder, irgendetwas anderes für
   Modul-Felder) und jede Stelle, die sie liest, beide Fälle kennen.

   WARUM DER ANBIETER IM NAMENSRAUM STEHT: Zwei Kammern, die beide ein Feld `patientennummer`
   liefern, kollidieren sonst. Der Namensraum ist der ANBIETER-BEZEICHNER aus dem Zertifikat
   (`anbieterId`, z. B. `kammer/aerztekammer-berlin`) — nicht sein Anzeigename. Ein Anbieter,
   der sich umbenennt, bräche sonst jede Bürgerdatei, in der sein Modul steckt (F3).

   WAS SIE HEUTE NICHT TUT, ausdrücklich: sie schreibt KEIN gespeichertes Depot um. Gemessen
   vor dem Bau: `ebene: 'modul'` tragen ausschliesslich EINGEBAUTE Felder (Assistenten-Felder
   im Kern-Katalog); ein von aussen eingelassenes Modul kann heute kein Feld erfinden
   (`formatModulPruefen`: „Ein Modul ERFINDET KEIN FELD"). Es gibt also nichts zu migrieren —
   die Form entsteht, BEVOR das erste fremde Feld existiert, nicht danach.

   Getrennt vom bestehenden Listen-Selektor `liste:<liste>:<typ>:<unterfeld>` (U2-ADR-096):
   der bleibt die INTERNE Form (er steht in Anlasslisten und in `feldDefFuer`), die Kennung
   ist die Form, die NACH AUSSEN geht und in Depots gespeichert wird. `kennungAusSelektor`
   und `kennungZuSelektor` sind die zwei Brücken dazwischen — keine dritte Form. */
const KENNUNG_ANBIETER_TRENNER = ':';
function kennungBauen(teile) {
  const t = teile || {};
  if (typeof t.sektor !== 'string' || !t.sektor.trim()) return null;
  if (typeof t.feld !== 'string' || !t.feld.trim()) return null;
  const feldTeil = (typeof t.anbieter === 'string' && t.anbieter.trim())
    ? (t.anbieter.trim() + KENNUNG_ANBIETER_TRENNER + t.feld.trim())
    : t.feld.trim();
  if (t.eintrag != null || t.unterfeld != null) {
    if (typeof t.eintrag !== 'string' || !t.eintrag.trim()) return null;
    if (typeof t.unterfeld !== 'string' || !t.unterfeld.trim()) return null;
    return t.sektor.trim() + '.' + feldTeil + '[' + t.eintrag.trim() + '].' + t.unterfeld.trim();
  }
  return t.sektor.trim() + '.' + feldTeil;
}
/* Zerlegt eine Kennung. Liefert null, wenn die Form nicht trägt — KEINE stille Angleichung
   an einen bekannten Fall (Fehlerklasse 4 des Testkonzepts). */
function kennungZerlegen(kennung) {
  if (typeof kennung !== 'string') return null;
  const k = kennung.trim();
  if (!k) return null;
  // Kennungs-Umbau: Bereiche sind lowerCamelCase (`socialInsurance`) — Großbuchstaben erst NACH
  // dem ersten Zeichen; `Identity.givenName` bleibt eine Form, die nicht trägt (Kette 02, Gegenprobe).
  const m = /^([a-z][a-zA-Z0-9-]*)\.([^.[\]]+)(?:\[([^\][]+)\]\.([^.[\]]+))?$/.exec(k);
  if (!m) return null;
  const [, sektor, feldTeil, eintrag, unterfeld] = m;
  let anbieter = null, feld = feldTeil;
  const i = feldTeil.indexOf(KENNUNG_ANBIETER_TRENNER);
  if (i > 0) { anbieter = feldTeil.slice(0, i); feld = feldTeil.slice(i + 1); }
  if (!feld) return null;
  if ((eintrag == null) !== (unterfeld == null)) return null;
  return { sektor, feld, anbieter, eintrag: eintrag || null, unterfeld: unterfeld || null };
}
// Die Brücke IN die interne Form: aus (sektorId, feldId-oder-Listen-Selektor) eine Kennung.
function kennungAusSelektor(sektorId, feldId) {
  const sel = _listenSelektorZerlegen(feldId);
  if (sel) return kennungBauen({ sektor: sektorId, feld: sel.listeId, eintrag: sel.typWert, unterfeld: sel.unterfeldId });
  /* Ein Doppelpunkt im Feld-Namen, der KEIN Listen-Selektor ist, gehört einer abgeleiteten Zeile
     (`instrument:<typ>`, U2-ADR-089 Block 2). Sie hat kein Sektor-Feld — und der Doppelpunkt wäre
     in der Kennung der Anbieter-Trenner. Eine erfundene Kennung wäre schlimmer als keine. */
  if (typeof feldId === 'string' && feldId.indexOf(KENNUNG_ANBIETER_TRENNER) >= 0) return null;
  return kennungBauen({ sektor: sektorId, feld: feldId });
}
// Die Brücke ZURÜCK: aus einer Kennung die interne Form `{sektorId, feldId}`; null bei
// Modul-Feldern, denn die haben (noch) keine interne Entsprechung — und ein erfundener
// Selektor wäre schlimmer als ein ehrliches null.
function kennungZuSelektor(kennung) {
  const z = kennungZerlegen(kennung);
  if (!z || z.anbieter) return null;
  return {
    sektorId: z.sektor,
    feldId: z.unterfeld ? (LISTEN_UNTERFELD_PRAEFIX + z.feld + ':' + z.eintrag + ':' + z.unterfeld) : z.feld,
  };
}
// Feld-Definition zu einer Kennung — über denselben Weg wie `feldDefFuer`, damit es keine
// zweite Auflösung gibt. Modul-Felder liefern undefined, solange keins existiert.
/* Ein ANGEDOCKTES Feld (`data.feldDefinitionen[]`, U2-ADR-037) ist ein Feld seines Bereichs —
   nur eines, das der eingebaute Katalog nicht kennt. Ohne diesen Weg könnte eine Bürgerin ein
   Feld, das ihr eine Institution mitgebracht hat, in KEINE Zusammenstellung aufnehmen: die
   Kennung liefe auf „unbekannt". Das ist D1 („Modul-Felder in den reduzierten Sichten") an der
   Stelle, an der die Kette sie braucht. */
function _angedockteFeldDef(sektorId, feldId, d) {
  const q = (d && typeof d === 'object') ? d : (typeof data !== 'undefined' ? data : null);
  const defs = (q && Array.isArray(q.feldDefinitionen)) ? q.feldDefinitionen : [];
  const def = defs.find(x => x && x.sektorId === sektorId && x.feldId === feldId);
  return def ? _templateDefAlsFeld(def) : undefined;
}
function kennungFeldDef(kennung) {
  const s = kennungZuSelektor(kennung);
  if (!s) return undefined;
  const direkt = feldDefFuer(s.sektorId, s.feldId);
  if (direkt) return direkt;
  const angedockt = _angedockteFeldDef(s.sektorId, s.feldId);
  if (angedockt) return angedockt;
  /* Rollen-Felder (das Personenregister als Feld eines Bereichs) haben keine Definition in
     `SEKTOR_BY_ID` — sie werden über `crossRefFeldUndRoh` aufgelöst, dieselbe EINE Auflösung,
     die Anlassblätter und Situations-PDF benutzen. Ohne diesen Rückfall hielte `kennungPruefen`
     ein Feld für unbekannt, das jeder Anlass mitführt. */
  try { const r = crossRefFeldUndRoh(s.sektorId, s.feldId); return (r && r.feld) || undefined; }
  catch (e) { return undefined; }
}
/* Trägt diese Kennung auf etwas, das es GIBT? Genau die Frage, die Auftrag 7 („unbekannte
   Kennung wird gesagt") stellen wird — sie steht hier, damit dort keine zweite Lesart
   entsteht. Drei Antworten, nicht zwei: `form` (die Schreibweise trägt nicht), `unbekannt`
   (Form gut, Feld gibt es nicht), `ok`. */
function kennungPruefen(kennung) {
  const z = kennungZerlegen(kennung);
  if (!z) return { ok: false, grund: 'form', kennung: String(kennung == null ? '' : kennung) };
  if (z.anbieter) return { ok: false, grund: 'unbekannt', kennung, anbieter: z.anbieter };
  if (!_bereichGefuehrt(z.sektor)) return { ok: false, grund: 'unbekannt', kennung, teil: 'bereich' };
  if (!kennungFeldDef(kennung)) return { ok: false, grund: 'unbekannt', kennung, teil: 'feld' };
  return { ok: true, grund: null, kennung };
}

// KATALOG, NICHT ANZEIGE-INDEX — Begründung am Zwilling `_feldDef` (Katalog-Schnitt K2).
function feldDefFuer(sektorId, feldId) {
  const sel = _listenSelektorZerlegen(feldId);
  if (sel) return _listenUnterfeldDef(sektorId, sel.listeId, sel.unterfeldId);
  const sek = _sektorAusKatalog(sektorId);
  return sek && (sek.sektionen || []).flatMap(s => s.felder || []).find(f => f.id === feldId);
}
// F4 Zug 1 (11.08.2026) — dasselbe Nachschlagen wie feldDefFuer, nur für situationslokale
// Felder (SITUATIONEN[].bloecke[].eintraege[].feld), die keinen SEKTOR_BY_ID-Eintrag haben.
function situationsFeldDefFuer(situationId, feldId) {
  const sit = SITUATION_BY_ID[situationId];
  if (!sit) return undefined;
  for (const block of sit.bloecke || []) {
    for (const eintrag of block.eintraege || []) {
      if (eintrag.feld && eintrag.feld.id === feldId) return eintrag.feld;
    }
  }
  return undefined;
}
// Nr. 8 (Wortlaute zur Freigabe, 09.08.2026) — das Label der `typ`-Auswahl einer Listen-Zeile
// (z. B. 'living-will' → "Patientenverfügung"), damit ein generisches Unterfeld-Label wie
// "Ablageort" auf der Karte mit dem Instrument benannt werden kann. Liefert '' wenn unbekannt.
function _listenTypLabel(sektorId, listeId, typWert) {
  // Kennungs-Umbau (15.09.2026): das Typ-Unterfeld heißt nicht mehr `typ` — über die Rolle, wie
  // `_instrumentTypLabel`. Das literale 'typ' traf nach Stufe 81 nichts, die Karte zeigte „Ablageort".
  // Katalog, nicht Anzeige (Schranke 2): sonst trägt die Karte in Pro den Ablageort
  // eines Instruments ohne dessen Namen.
  const l = ((_sektorAusKatalog(sektorId) || {}).sektionen || [])
    .flatMap(s => s.felder || []).find(f => f.id === listeId);
  const unter = (l && l.unterFelder) || [];
  const typDef = unter.find(u => bereichListenUnterfeldHatRolle(sektorId, u.id, 'instrumentTypUnterfeld'));
  const opt = ((typDef && typDef.optionen) || []).find(o => o.wert === typWert);
  return (opt && opt.label) || '';
}
function _listenSelektorZerlegen(feldId) {
  if (typeof feldId !== 'string' || !feldId.startsWith(LISTEN_UNTERFELD_PRAEFIX)) return null;
  const t = feldId.slice(LISTEN_UNTERFELD_PRAEFIX.length).split(':');
  if (t.length !== 3 || t.some(x => !x)) return null;
  return { listeId: t[0], typWert: t[1], unterfeldId: t[2] };
}

// KATALOG, NICHT ANZEIGE-INDEX (Katalog-Schnitt K2) — derselbe Grund wie bei `_feldDef`, hier mit
// sichtbarer Folge: `_instrumentTypLabel` liest über diesen Weg den Namen eines Vorsorge-
// Instruments. In Pro ruht `advanceCare`, und die Beschriftung fiel auf den rohen Schlüssel
// zurück („living-will" statt „Patientenverfügung") — an jeder Stelle, die ein
// Instrument aus der geöffneten Datei benennt.
function _vorsorgeFeldDef(feldId) {
  const s = _sektorAusKatalog(_VORSORGE_ORTE.bereich);
  return s && (s.sektionen || []).flatMap(x => x.felder || []).find(f => f.id === feldId);
}
/* Ein Name für die Benutzersicht: der Name, sonst ein Sammelname aus dem Textsatz — nie die Kennung (KENNUNG-RUECKFALL-BREITER).
   Für Bereiche, Felder und Lebenslagen hält die Namenswache der Suite, dass der Name da ist; der Sammelname greift für
   Fremdes und Entferntes (ein Feld, das es nicht mehr gibt, eine Vorlage ohne Titel). */
function anzeigeName(name, sammel) {
  return (typeof name === 'string' && name.trim()) ? name : sammel;
}
/* Mehrere Namen in EINER Ansicht (30.11.2026): fehlen zwei oder mehr, trägt jeder Sammelname eine laufende Nummer
   („Angabe 1“, „Angabe 2“), damit die Zeilen unterscheidbar bleiben. Fehlt nur einer, steht der Sammelname allein. */
function anzeigeNamenListe(namen, sammel) {
  const da = (n) => typeof n === 'string' && !!n.trim();
  const mehrere = (namen || []).filter((n) => !da(n)).length > 1;
  let nr = 0;
  return (namen || []).map((n) => (da(n) ? n
    : (mehrere ? STRINGS.anzeigeSammelNummer.replace('{sammel}', () => sammel).replace('{nr}', () => String(++nr)) : sammel)));
}
// Instrument-Name aus den `typ`-Optionen der geteilten Liste (eine Quelle, kein Duplikat).
// U2-ADR-269: 'typ' kommt jetzt über die Rolle statt literal — bit-identisch, da die Rolle
// exakt auf 'typ' zeigt (s. Rot-Beweis in tests/rollen-vokabular-u2-adr-269.test.js).
function _instrumentTypLabel(typ) {
  const liste = _vorsorgeFeldDef(_VORSORGE_ORTE.liste);
  const typFeld = liste && (liste.unterFelder || []).find(f => bereichListenUnterfeldHatRolle(_VORSORGE_ORTE.bereich, f.id, 'instrumentTypUnterfeld'));
  const opt = typFeld && (typFeld.optionen || []).find(o => o.wert === typ);
  return anzeigeName(opt && opt.label, STRINGS.anzeigeSammelVorsorge);
}
// Das historische Flachfeld-Gate dieses Typs — oder null, wenn der Typ nie eines hatte.
function _instrumentGateFeldId(typ) {
  const e = _eigenerWert(ERKENNUNG_LEITFELDER, typ);
  return (e && e.leitfeld && e.leitfeld.feldId) || null;
}
// {feld, roh} für eine Instrument-Zeile. Record schlägt Gate: liegt ein Record vor, ist die
// Antwort „ja", auch wenn das alte Gate nie gepflegt wurde. Ohne Record zählt das Gate weiter
// — es trägt den Zustand „in Vorbereitung", den ein Record nicht ausdrücken kann.
/* Die Antwort auf „gibt es dieses Instrument?" kommt AUSSCHLIESSLICH aus dem Record.

   Bis U2-ADR-096 gab es einen zweiten Weg: das alte Flachfeld-Gate. Es trug den Zustand „in
   Vorbereitung", den ein Record nicht ausdruecken kann. Mit den Gates ist dieser Zustand
   entfallen (E2, bewusst und dokumentiert) — und mit ihm der Gate-Zweig. Er zeigte sonst
   weiter auf Felder, die es nicht mehr gibt: eine Anzeige, die an etwas haengt, das die
   Buergerin nirgends mehr aendern kann.

   Die Optionen kamen frueher aus der Gate-Definition. Ohne Gate waren sie LEER — und ein
   auswahl-Feld ohne Optionen zeigt seinen Rohwert. Auf dem Situationsblatt stand deshalb
   schlicht „ja". Technisch richtig, fuer eine Institution nichtssagend; dieselbe Klasse wie
   ein Optionscode ohne Label. Die Optionen stehen darum jetzt hier, wo die Aussage entsteht. */
// FUNKTION statt gefrorenes Array-Literal (16.09.2026, Sprachleck-Behebung): ein
// Top-Level-Literal wertet STRINGS.instrumentVorhanden beim Skript-Parsen aus — VOR jedem
// geladenen Depot, also bevor `data.textsprache` ueberhaupt existiert (s. textsatzSpracheAktiv()).
// Eingefroren waere das Label auf den Rueckfall-Zustand ohne aktives Modul festgenagelt, nie auf
// die tatsaechliche Sprache. Als Funktion loest instrumentZeileModell() es bei jedem Aufruf neu auf,
// zu dem Zeitpunkt, zu dem `data`/die Sprache laengst feststehen.
function instrumentZeileOptionen() {
  return [{ wert: 'ja', label: STRINGS.instrumentVorhanden }];
}
function instrumentZeileModell(typ) {
  const feld = {
    id: INSTRUMENT_ZEILE_PRAEFIX + typ,
    label: _instrumentTypLabel(typ),
    typ: 'auswahl',
    optionen: instrumentZeileOptionen(),
  };
  // Kein Record → KEINE Aussage. Angezeigt wird „nicht hinterlegt", nicht „nein": Die Buergerin
  // hat nicht gesagt, dass es keines gibt — sie hat nichts gesagt. Der Unterschied zaehlt.
  return { feld, roh: _instrumentZeileVorhanden(typ) ? 'ja' : undefined };
}
/* Die Zeile trägt die Beschriftung des Instruments („Vorsorgevollmacht“). Eine Bankvollmacht ist derselbe Typ, beantwortet die
   Frage aber nicht — NOTFALLKARTE-VOLLMACHTART (17.10.2026), dasselbe Kriterium wie die IPS. */
function _instrumentZeileVorhanden(typ) {
  if (!_representation().typ) return false;
  if (typ !== _representation().typ) return _instrumentVorhanden(typ);
  return _vorsorgeZeilen().some((r) => _decidesOnTreatment(r) && !!r.id);
}
// Welche echten Felder eine Instrument-Zeile speist — für den Angehörigen-Cache, der einen
// data-Subset schneidet und daraus später dieselbe Ableitung rechnen muss.
function instrumentZeileQuellFelder(typ) {
  const gateId = _instrumentGateFeldId(typ);
  return [_VORSORGE_ORTE.liste, gateId].filter(Boolean);
}

function crossRefFeldUndRoh(quelle, feldId, depot = data) {
  // Virtuelle Instrument-Zeile (U2-ADR-089 Block 2) — abgeleitet, kein Sektor-Feld.
  if (bereichKann(quelle, 'vorsorgeRegal') && typeof feldId === 'string' && feldId.startsWith(INSTRUMENT_ZEILE_PRAEFIX)) {
    return instrumentZeileModell(feldId.slice(INSTRUMENT_ZEILE_PRAEFIX.length));
  }
  // U2-ADR-096: `liste:<listeId>:<typwert>:<unterfeldId>` — Zeile(n) wählen, Unterfeld lesen.
  {
    const sel = _listenSelektorZerlegen(feldId);
    if (sel) {
      const listeDef = ((_bereichGefuehrt(quelle) && _sektorAusKatalog(quelle)) || { sektionen: [] }).sektionen
        .flatMap(s2 => s2.felder || []).find(f => f.id === sel.listeId);
      const ufDef = ((listeDef && listeDef.unterFelder) || []).find(u => u.id === sel.unterfeldId);
      const werte = listenUnterfeldRoh(quelle, sel.listeId, sel.typWert, sel.unterfeldId);
      if (!werte.length) return { feld: ufDef, roh: undefined };   // Leerverhalten: nichts zeigen
      if (werte.length === 1) return { feld: ufDef, roh: werte[0] };
      // Mehrere gültige Zeilen (Form „alle", oder „neueste" ohne jedes Datum): alle zeigen. Die
      // typisierte Einzel-Darstellung trägt nur EINEN Wert, darum hier als Text zusammengefasst —
      // sichtbar bleibt, dass es mehrere sind (U2-ADR-096: lieber eins zu viel als still verloren).
      return { feld: Object.assign({}, ufDef, { typ: 'text' }), roh: werte.map(v => feldWertText(ufDef, v, { data: true })).join(' · ') };
    }
  }
  if (bereichFeldHatRolle(quelle, feldId, 'personenListe')) {
    // The definition carries the id of its place, not of the register: there stands what the person has taken back or unticked (feldIstSensibel).
    return { feld: Object.assign({}, MENSCHEN_REGISTER_FELD, { id: feldId }), roh: (depot && Array.isArray(depot.menschen) ? depot.menschen : []) };
  }
  if (typeof quelle === 'string' && quelle.startsWith('sit:')) {
    const sitId = quelle.slice(4);
    const sit = SITUATION_BY_ID[sitId];
    const feld = sit && (sit.bloecke || [])
      .flatMap(b => (b.eintraege || []))
      .map(e => e.feld)
      .find(f => f && typeof f === 'object' && f.id === feldId);
    const roh = ((depot && depot.situationen && depot.situationen[sitId]) || {})[feldId];
    return { feld, roh };
  }
  const qS = _bereichGefuehrt(quelle) ? _sektorAusKatalog(quelle) : undefined;   // abgewählt: U2-ADR-160-Nachtrag Punkt 5
  /* DER RÜCKFALL AUF DIE ANGEDOCKTE DEFINITION (21.08.2026, Auftrag „Ein Modul schlägt vor").
     Gemessen VOR dem Bau: ohne ihn kam der WERT durch und die BESCHRIFTUNG nicht — die
     Vertrauensperson las `tpl_ernaehrungsform` statt „Ernährungsform". Und nicht nur der Name
     fehlte: ohne Definition rendert `akutZeileHTML` mit `{typ:'text'}`, ein Datum stand also
     als `2026-12-01` da statt als `01.12.2026`. **Der Rückfall ist der eigentliche Bauteil,
     nicht das Heben.**
     ÜBER `_angedockteFeldDef`, also über dieselbe EINE Auflösung, die `kennungFeldDef` schon
     benutzt — eine zweite wäre die Stelle, an der die zwei später auseinanderlaufen. */
  const feld = (qS && qS.sektionen.flatMap(s2 => s2.felder || []).find(f => f.id === feldId))
    || _angedockteFeldDef(quelle, feldId, depot);
  const roh = feldRohwert(quelle, feldId, undefined, depot);   // M1 Zug 5/Zug 1 — die EINE Auflösung
  return { feld, roh };
}

// Eine read-only Lese-Zeile eines gezogenen Feldes (kein Click-Through, kein Schreiben).
// `kinds`: the kinds of row that the sheet names (`arten`), the same rows as in the file for the circle.
function akutZeileHTML(quelleSektorId, feldId, kinds) {
  const sek = SEKTOR_BY_ID[quelleSektorId];
  const { feld, roh: everyRow } = crossRefFeldUndRoh(quelleSektorId, feldId);
  const roh = _rowsOfKinds(everyRow, kinds);
  // Schnitt Glied 2/Etappe 2c — „Weglassen, nicht Umbelegen" (Lese-Seite, Spiegel von
  // _b16ZielExistiert): ein Ziel ohne Felddefinition zeigt keine Zeile mit rohem feldId als
  // Beschriftung, sondern entfällt sauber. Heute lösen alle Ziele der Angehörigen-Blätter auf (W-9,
  // Grundlinie leer) — der Wächter ist vorbeugend, wie bei B16.
  if (!feld) return '';
  // „Die Sensibel-Architektur", Zug 2 (09.08.2026) — NUR situations-eigene Felder
  // (`sit:`-Quelle, z. B. erb_* im Behörden-&-Nachlass-Blatt): die las das Schema-Flag bislang
  // GAR NICHT (die eigentliche Lücke, Auftrag: „sieben Felder im Erbfall- und im Notar-Blatt
  // ungeschützt"). SEKTOR-Felder bleiben bewusst UNGEFILTERT — Reise 3/4 (echte UI-Probe) belegt
  // „Blutgruppe" (schema-sensibel) MUSS auf dem Krankenhaus-Blatt stehen: die AUFNAHME in
  // Das Blatt selbst ist für Sektor-Felder die Vertrauensgrenze, nicht das Flag.
  const label = feld && feld.label;
  const quelle = (typeof quelleSektorId === 'string' && quelleSektorId.startsWith('sit:'))
    ? (SITUATION_BY_ID[quelleSektorId.slice(4)] || {}).titel
    : (sek && sek.label);
  /* Hinterlegt, aber zurückgehalten ist etwas anderes als „nicht hinterlegt": ein gefülltes sensibles
     Feld steht mit Namen und dem Satz `zurueckgehaltenVorhanden` da, nie mit dem Wert; ein leeres
     bleibt still. Derselbe Satz wie in PDF, DOCX und Lese-App. */
  if (typeof quelleSektorId === 'string' && quelleSektorId.startsWith('sit:') && feldIstSensibel(feld, quelleSektorId)) {
    if (!feldEingetragen(feld, roh)) return '';
    return '<div class="feld-zeile"><div class="feld-label">' + escapeHTML(label) + ' <span class="quelle-tag">(' + escapeHTML(quelle) + ')</span></div>' +
      '<div class="zurueckgehalten-marke feld-wert">' + escapeHTML(STRINGS.zurueckgehaltenVorhanden) + '</div></div>';
  }
  return '<div class="feld-zeile">' +
    '<div class="feld-label">' + escapeHTML(label) + ' <span class="quelle-tag">(' + escapeHTML(quelle) + ')</span></div>' +
    '<div class="feld-wert">' + feldWertHTML(feld || { typ: 'text' }, roh) + '</div></div>';
}

/* ANG1 (19.09.2026): ein Angehörigen-Blatt aus einer geladenen Vorlage als GEWÖHNLICHE Ansicht
   (`aktiveAnsicht === 'angehoerigen-blatt'`), kein Modus. Lesend, mit Zurück-Knopf; die Herkunft der
   Vorlage (Rechtsraum, Berufsstand) steht als reiner Wert unter dem Titel. Was die Bürgerin selbst
   auf das Blatt gehoben hat (U2-ADR-157), steht wie zuvor am Ende. */
let aktiverAngBlattId = null;
/* SIT1: die Dokumente, die ein Blatt zeigt. Welche Typen es sind, steht im Blatt der Vorlage
   (`dokumenttypen`), nicht hier — der Kern kennt keine Zuordnung Typ → Blatt. Ein sensibles Dokument
   erscheint mit Namen und dem Freigabe-Satz, nie mit seinen Angaben. */
function blattDokumentZeilen(blatt) {
  const typen = blatt && blatt.dokumenttypen;
  if (!Array.isArray(typen) || !typen.length) return [];
  return (data && Array.isArray(data.dokumente) ? data.dokumente : [])
    .filter((d) => d && typen.indexOf(d.typ) >= 0 && d.quelle !== 'erkannt-abgelehnt')
    .map((d) => {
      const label = d.name || STRINGS.prueftermineNamenlos;
      if (d.sensibel) return { label, wert: STRINGS.zurueckgehaltenVorhanden, zurueckgehalten: true };
      return { label, wert: d.gueltigAb ? labelled(STRINGS.dokumentDatumLabel, datumKurzAnzeige(d.gueltigAb)) : STRINGS.prueftermineOhneZeile };
    });
}
function blattDokumenteTitel(blatt) {
  return STRINGS.dokumentPanelTitel + (blatt && blatt.dokumenttypenVorschlag === true ? ' (' + STRINGS.vorschlagMarke + ')' : '');
}
function renderAngehoerigenBlatt(blatt) {
  const c = document.getElementById('content');
  let html = '<div class="content-narrow ang-sicht">' +
    '<div class="bereich-aktionen"><button class="btn btn-sek" id="ang-zurueck">' + escapeHTML(uiGlyph('previous')) + ' ' + escapeHTML(STRINGS.angZurueck) + '</button></div>' +
    '<div class="bereich-kopf"><span class="ico">' + icon(blatt.icon || 'alertTriangle', 'iconHeading') + '</span><h2>' + escapeHTML(blatt.titel) + '</h2></div>';
  // „Gilt für: Deutschland" — der Name kommt aus der Vorlage (Rechtsraum-/Berufsstand-Name), nicht aus dem Code;
  // fehlt er, steht der Wert der Vorlage unverändert da.
  const herkunft = [blatt.rechtsraumName, blatt.berufsstandName].filter(Boolean).join(' · ');   // nie der rohe Code (07.10.2026)
  if (herkunft) html += '<p class="sektor-intro ang-herkunft">' + escapeHTML(STRINGS.angehoerigenGiltFuer.replace('%s', herkunft)) + '</p>';
  if (blatt.ungeprueft === true) html += '<p class="sektor-intro ang-ungeprueft">' + escapeHTML(STRINGS.angehoerigenUngeprueft) + '</p>';
  if (blatt.einfuehrung) html += '<p class="sektor-intro">' + escapeHTML(blatt.einfuehrung) + '</p>';
  for (const block of (blatt.bloecke || [])) {
    html += '<div class="sektion"><h3 class="sektion-titel">' + escapeHTML(block.titel || '') + '</h3>';
    for (const e of (block.eintraege || [])) html += akutZeileHTML(e.quelle, e.feld, e.arten);
    html += '</div>';
  }
  const dokZeilen = blattDokumentZeilen(blatt);
  if (dokZeilen.length) {
    html += '<div class="sektion ang-dokumente"><h3 class="sektion-titel">' + escapeHTML(blattDokumenteTitel(blatt)) + '</h3>';
    for (const z of dokZeilen) {
      html += '<div class="feld-zeile"><div class="feld-label">' + escapeHTML(z.label) + '</div><div class="feld-wert' +
        (z.zurueckgehalten ? ' zurueckgehalten-marke' : '') + '">' + escapeHTML(z.wert) + '</div></div>';
    }
    html += '</div>';
  }
  const gehoben = blattGehobeneEintraege(blatt.id);
  if (gehoben.length) {
    html += '<div class="sektion"><h3 class="sektion-titel">' + escapeHTML(STRINGS.blattGehobenTitel) + '</h3>';
    for (const e of gehoben) html += akutZeileHTML(e.quelle, e.feld);
    html += '</div>';
  }
  html += '</div>';
  c.innerHTML = html;
  const z = document.getElementById('ang-zurueck'); if (z) z.onclick = angehoerigenBlattZurueck;
}
function oeffneAngehoerigenBlatt(blattId) {
  if (!_angSituationById(blattId)) return false;
  bearbeitungSpeichern();   // offene Edits vor dem Wechsel sichern
  aktiverAngBlattId = blattId;
  aktiveAnsicht = 'angehoerigen-blatt';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
  return true;
}
function angehoerigenBlattZurueck() {
  aktiverAngBlattId = null;
  aktiveAnsicht = 'sektor';
  renderSidebar();
  renderContent(true);
}

// Eine frisch geöffnete/gewechselte Sicht beginnt OBEN am Titel — nicht mitten auf der Seite
// (der Befund: beim Öffnen eines Bereichs landet die Scroll-Position in der Mitte). Wir
// setzen sowohl den internen Inhalts-Scroll (Desktop: .content scrollt innen) als auch das
// Fensterscrollen (Handy: das ganze Dokument scrollt) zurück. Gilt für Anker- UND Sub-Modus.
function inhaltNachObenScrollen() {
  // Komfort-Funktion (Sicht beginnt oben am Titel) — NIE kritisch. Vollständig defensiv:
  // ein fehlendes #content oder ein Scroll-Fehler darf renderContent/betreteApp niemals
  // abbrechen (sonst bliebe man nach dem Anlegen außerhalb der App hängen).
  //
  // Der Befund (Anlass→„Umschauen"-Weg am Handy): die Sicht landete trotz dieses Resets
  // MITTEN auf der Seite. Zwei Ursachen, beide hier behandelt:
  //   (a) Falscher Scroll-Container am Handy. Je nach Browser scrollt nicht #content, sondern
  //       das Dokument selbst — und dessen Container ist mal document.scrollingElement, mal
  //       documentElement, mal body. Wir setzen ALLE plausiblen Container (plus #app) auf 0.
  //   (b) Zu früh. Auf dem Demo-Weg betritt betreteApp() die App (Welcome→App-Übergang) und
  //       rendert SOFORT; der erste Reset läuft dann u. U. VOR dem finalen Layout und greift
  //       ins Leere. Darum führen wir den Reset nach dem Layout ERNEUT aus (requestAnimationFrame,
  //       Fallback setTimeout(…,0)).
  const einmalReset = () => {
    try {
      const c = document.getElementById('content');
      if (c && typeof c.scrollTop !== 'undefined') c.scrollTop = 0;
      const appEl = document.getElementById('app');
      if (appEl && typeof appEl.scrollTop !== 'undefined') appEl.scrollTop = 0;
      if (typeof document !== 'undefined' && document) {
        const se = document.scrollingElement;
        if (se && typeof se.scrollTop !== 'undefined') se.scrollTop = 0;
        const de = document.documentElement;
        if (de && typeof de.scrollTop !== 'undefined') de.scrollTop = 0;
        const bd = document.body;
        if (bd && typeof bd.scrollTop !== 'undefined') bd.scrollTop = 0;
      }
      if (typeof window !== 'undefined' && window && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
    } catch (e) { /* Scroll-Reset ist reiner Komfort — Fehler bewusst schlucken */ }
  };
  // 1) Sofort — greift auf Desktop, wo #content synchron innen scrollt.
  einmalReset();
  // 2) Nach dem Layout erneut — fängt den Welcome→App-Übergang am Handy ab.
  try {
    if (typeof window !== 'undefined' && window && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(einmalReset);
    } else if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(einmalReset);
    } else if (typeof setTimeout === 'function') {
      setTimeout(einmalReset, 0);
    }
  } catch (e) { /* Re-Scheduling ist reiner Komfort — Fehler bewusst schlucken */ }
}
// ── Overlay-Scroll-Reset (Scrollfix2, iPhone) ────────────────────────────
// Analog zu inhaltNachObenScrollen() für #content — aber für das Welcome/Anlass-OVERLAY,
// das jener NICHT abdeckt. Der scrollende Container ist hier #overlay (overflow-y:auto,
// position:fixed; inset:0). Der Befund: trotz CSS-Fix (flex-start) startet die
// Anlass-Liste am iPhone weiterhin nicht oben — das Overlay landet mit scrollTop>0 (Ende
// sichtbar, Anfang weggescrollt). Dieser Helfer garantiert hart scrollTop==0 nach jedem
// (Re-)Render. Vollständig defensiv: ein fehlendes Element oder ein Scroll-Fehler darf
// renderWelcome() NIE abbrechen. Setzt NUR Scroll — KEIN .focus()
// (Fokus nicht klauen, A11y unverändert).
function overlayNachObenScrollen() {
  const einmalReset = () => {
    try {
      // (a) Der eigentliche Scroll-Container: #overlay (overflow-y:auto).
      const ov = document.getElementById('overlay');
      if (ov && typeof ov.scrollTop !== 'undefined') ov.scrollTop = 0;
      // (b) Sicherheitshalber auch der Karten-Container und (selten) das Dokument selbst,
      //     falls ein Browser den Scroll am Inhalt/Viewport statt am Overlay führt.
      const inhalt = document.getElementById('overlay-inhalt');
      if (inhalt && typeof inhalt.scrollTop !== 'undefined') inhalt.scrollTop = 0;
      if (typeof document !== 'undefined' && document) {
        const se = document.scrollingElement;
        if (se && typeof se.scrollTop !== 'undefined') se.scrollTop = 0;
        const de = document.documentElement;
        if (de && typeof de.scrollTop !== 'undefined') de.scrollTop = 0;
        const bd = document.body;
        if (bd && typeof bd.scrollTop !== 'undefined') bd.scrollTop = 0;
      }
      if (typeof window !== 'undefined' && window && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
    } catch (e) { /* Scroll-Reset ist reiner Komfort — Fehler bewusst schlucken */ }
  };
  // 1) Sofort — greift synchron, wo das Overlay schon final gelayoutet ist.
  einmalReset();
  // 2) Nach dem Layout erneut (requestAnimationFrame) — fängt iOS Safari ab, wo der erste
  //    Reset VOR dem finalen Layout der hohen Anlass-Karte laufen kann. Ein zweiter rAF
  //    (verschachtelt) greift nach dem nächsten Paint, falls die erste rAF noch zu früh war.
  try {
    const raf = (typeof window !== 'undefined' && window && typeof window.requestAnimationFrame === 'function')
      ? window.requestAnimationFrame.bind(window)
      : (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
    if (raf) {
      raf(() => { einmalReset(); raf(einmalReset); });
    } else if (typeof setTimeout === 'function') {
      setTimeout(einmalReset, 0);
    }
  } catch (e) { /* Re-Scheduling ist reiner Komfort — Fehler bewusst schlucken */ }
}
/* ── D37 — Namenlos-Hinweis (nach name-losem Schnell-Pfad) ────────────────────────
   Wer über D1-Topbar/D2-Schließen/D3-Toast/Vorschau-Übernahme ein Anker-Passwort gesetzt
   hat, hat ein Depot OHNE Vorname/Nachname (depotDateiname fällt auf „<Vorsatz>-Vivodepot…"
   zurück). Einmal pro Sitzung, beim ersten Erreichen der Hauptansicht (Bereichs-Sicht im
   eigenen Anker), erscheint ein freundlicher, NICHT-blockierender, wegklickbarer Hinweis.
   Erscheint NICHT nach dem expliziten „Depot anlegen"/Sub-Wunsch-Weg (dort werden Vorname/
   Nachname abgefragt → depotHatNamen() true). Eigener Show-once-State, kein D4-Bruch. */
let _d37HinweisGezeigt = false;
function depotHatNamen() {
  const id = _personDaten();
  const v = id[_BEREICH_ORTE.vorname], n = id[_BEREICH_ORTE.nachname];
  return !!((typeof v === 'string' && v.trim()) || (typeof n === 'string' && n.trim()));
}
// IPS-Pflicht (Patient.birthDate 1..1): hat das Anker-Depot ein plausibles Geburtsdatum?
// Identisches Gate wie der Schreiber der Kurzakte — wahr ⟺ das Bundle trägt birthDate.
// CC-02: Format allein reichte nicht durch (Befund 13.07.: "0111-01-01" bestand die alte Regex-
// Prüfung anstandslos) — jetzt Jahresbereich mit, keine Zukunft (Geburtsdatum).
function depotHatGeburtsdatum() {
  const id = _personDaten();
  return _datumPlausibel(id[_BEREICH_ORTE.geburtsdatum] || '', true, DATUM_JAHR_MIN_GEBURT);
}
function _d37HinweisFaellig() {
  return !!(data && !imVorschau() && VdCrypto.sitzungOffen() && !imSubKontext()
    && Modus.aktuell() === 'anker' && aktiveAnsicht === 'sektor'
    && !depotHatNamen() && !_d37HinweisGezeigt);
}
/* Sprachfassung unvollständig (19.09.2026): fehlen der aktiven Sprache Texte und kam Ersatz aus einer anderen Sprache (Rückfall-Reihenfolge Modulsprache →
   Englisch → Deutsch), steht einmal je Ansicht oben ein Hinweis — kein Marker an jedem Satz. Zusicherungssätze tragen ihre Ersatzsprache selbst. */
function sprachfassungHinweisHTML() {
  return '<div class="sprach-luecke" id="sprach-luecke" role="note">' + escapeHTML(STRINGS.sprachfassungUnvollstaendigHinweis) + '</div>';
}
function sprachfassungHinweisAnzeigen() {
  const c = document.getElementById('content');
  if (!c) return;
  const alt = c.querySelector && c.querySelector('#sprach-luecke');
  if (alt && alt.remove) alt.remove();
  if (sprachfassungLueckenAnzahl() > 0) c.insertAdjacentHTML('afterbegin', sprachfassungHinweisHTML());
}
function namenlosHinweisHTML() {
  return '<div class="d37-namensbanner" id="d37-banner" role="status">'
    + '<span class="d37-text">' + escapeHTML(STRINGS.d37NamenlosText) + '</span>'
    + '<button type="button" class="d37-cta" id="d37-ergaenzen">' + escapeHTML(STRINGS.d37NamenlosCta) + '</button>'
    + '<button type="button" class="d37-weg" id="d37-weg" aria-label="' + escapeHTML(STRINGS.d37NamenlosWeg) + '">' + escapeHTML(uiGlyph('close')) + '</button>'
    + '</div>';
}
function entferneD37Hinweis() {
  const el = document.getElementById('d37-banner');
  if (el && el.remove) el.remove();
}
function flowD37NamenErgaenzen() {
  entferneD37Hinweis();
  oeffneSektor(_VORSORGE_ORTE.person);   // Bereich „Identität & Person": Vorname/Nachname ergänzen
}
// Brücke „Geburtsdatum ergänzen" (FHIR-Export-Pflicht, IPS) — dieselbe Navigation wie D37,
// dieselbe Stelle wie die Provenienz-Namens-Brücke (U2-ADR-017): Identitäts-Bereich.
// Trägt seit U2-ADR-107 BEIDE Fälle (Name und/oder Geburtsdatum) — der Name blieb, weil das Ziel
// dasselbe ist: der Bereich Identität, in dem beide Felder nebeneinander stehen. Ein zweiter Flow
// mit identischem Rumpf wäre ein zweiter Mechanismus für dieselbe Sache.
function flowCompletePerson() {
  oeffneSektor(_VORSORGE_ORTE.person);
}

// N5 (09.08.2026, U2-ADR-127) — DER DEFAULT IST GEDREHT. Vorher musste ein Aufrufer den
// Scroll-Reset ausdrücklich ABWÄHLEN (`erhalteScrollUndFokus=true`); von 46 vermessenen
// Aufrufstellen waren 30 Re-Render an Ort und Stelle (kein Bereichswechsel) und trotzdem
// „naked" — jede sprang beim nächsten Feld-Speichern/Listen-Eintrag/Sensibel-Umschalten an
// den Seitenanfang, bis jemand sie einzeln korrigierte. Jetzt ERHÄLT renderContent() Scroll
// UND Fokus per Default; wer wirklich navigiert (Bereich/Sicht wechselt), ruft ausdrücklich
// `renderContent(true)`. Volle Klassifikation aller Aufrufstellen: Bericht N5.
/* Verlauf je Ansicht (11.11.2026): Jeder Wechsel der Ansicht ist ein Schritt im Verlauf des Browsers. Zurück zeigt die
   Ansicht davor und führt nicht aus dem offenen Depot; vorher verließ Zurück die Seite, und das Depot war geschlossen.
   Der Eintrag trägt nur Kennungen der Ansicht, keine Angabe der Person, und ändert die Adresse nicht (`#anfrage=` bleibt).
   Vor der ersten Ansicht liegt ein Boden-Eintrag: Zurück an dieser Stelle bleibt in der Anwendung, das Depot schließt
   nur über Sperren. Assistent und Anfrage vermerken sich nicht; Zurück führt dort in die Ansicht davor.
   Probe: tests/e2e/browser-zurueck-bleibt-im-depot.spec.js; Wächter: tests/ansicht-im-verlauf-vermerkt.test.js. */
const VERLAUF_ANSICHTEN = ['sektor', 'verwaltung', 'kartenraster', 'situation', 'lebenslage', 'angehoerigen-blatt', 'mappe', 'dokumente',
  'prueftermine', 'erledigen', 'zusammenstellen', 'uebergabe-protokoll', 'ueber-hinweise', 'subdepot-konzept', 'suchtreffer', 'einlesen',
  'auszuege'];
const VERLAUF_OHNE_EINTRAG = ['wizard', 'anfrage'];
let _verlaufSchluessel = null;     // Kennung der zuletzt vermerkten Ansicht; null = noch kein Boden gelegt
let _verlaufAusBrowser = false;    // wahr, solange ein Eintrag aus dem Verlauf geöffnet wird
function _verlaufBild() {
  return { ansicht: aktiveAnsicht, sektor: aktiverSektorId, situation: aktiveSituationId, lage: aktiveLageId,
    blatt: aktiverAngBlattId, sub: aktiverSubKontext };
}
function _verlaufBereit() {
  if (typeof history === 'undefined' || !history || typeof history.pushState !== 'function') return false;
  const app = document.getElementById('app');
  return !!(app && app.classList && app.classList.contains('an'));
}
function ansichtImVerlaufVermerken() {
  if (_verlaufAusBrowser || !_verlaufBereit()) return;
  if (VERLAUF_ANSICHTEN.indexOf(aktiveAnsicht) < 0) return;
  const bild = _verlaufBild(), schluessel = JSON.stringify(bild);
  if (schluessel === _verlaufSchluessel) return;
  if (_verlaufSchluessel === null) history.replaceState({ vdBoden: true }, '');
  history.pushState({ vdAnsicht: bild }, '');
  _verlaufSchluessel = schluessel;
}
function _verlaufStandHalten() {
  history.pushState({ vdAnsicht: _verlaufBild() }, '');
}
function ansichtAusVerlaufOeffnen(stand) {
  _listeInlineOffeneUebernehmen();   // E3: Zurück übernimmt offene Eingaben eines Eintrags, bevor die Ansicht wechselt
  if (!_verlaufBereit()) return;
  // Ein offenes Fenster oder das Menü schließt zuerst; die Ansicht bleibt.
  if (_modalBelegt()) { _verlaufStandHalten(); if (_modalEscHoerer) _modalEscHoerer({ key: 'Escape', preventDefault() {} }); return; }
  if (menueOffen()) { _verlaufStandHalten(); schliesseMenue(); return; }
  const bild = stand && stand.vdAnsicht;
  const gueltig = bild && VERLAUF_ANSICHTEN.indexOf(bild.ansicht) >= 0 && bild.sub === aktiverSubKontext
    && (bild.ansicht !== 'sektor' || bereicheAlle().some((b) => b.id === bild.sektor));
  if (!gueltig) { _verlaufStandHalten(); return; }   // Boden oder fremder Eintrag: in der Anwendung bleiben
  bearbeitungSpeichern();   // wie jeder Wechsel über die Navigation
  leaveQuickViewIfOpen();
  aktiveAnsicht = bild.ansicht; aktiverSektorId = bild.sektor; aktiveSituationId = bild.situation;
  aktiveLageId = bild.lage; aktiverAngBlattId = bild.blatt;
  _verlaufAusBrowser = true;
  try { renderSidebar(); renderContent(true); } finally { _verlaufAusBrowser = false; }
  _verlaufSchluessel = JSON.stringify(_verlaufBild());
}
/* MELDUNG-NACH-SEITENWECHSEL (23.11.2026): eine Meldung gehört zu der Seite, auf der sie entstand. Beim Wechsel der Seite verschwindet sie,
   statt über der neuen Seite stehen zu bleiben. Eine Meldung, die eben erst entstand (der Weg, der sie auslöste, wechselt gleich danach die
   Seite, etwa „gespeichert“ und zurück zur Übersicht), und eine bleibende Meldung mit Knopf stehen weiter. Probe:
   tests/meldung-seitenwechsel.test.js. */
const MELDUNG_SEITENWECHSEL_FRISCH_MS = 600;
function _meldungenBeimSeitenwechsel(hostArg, jetzt) {
  const host = hostArg || (typeof document !== 'undefined' ? document.getElementById('toast-host') : null);
  if (!host || typeof host.querySelectorAll !== 'function') return 0;
  const t = typeof jetzt === 'number' ? jetzt : Date.now();
  let weg = 0;
  for (const el of Array.from(host.querySelectorAll('.toast'))) {
    if (el.classList.contains('toast-bleibt')) continue;
    const zeit = Number(el.getAttribute('data-toast-zeit')) || 0;
    if (t - zeit < MELDUNG_SEITENWECHSEL_FRISCH_MS) continue;
    el.remove(); weg++;
  }
  return weg;
}
function renderContent(springeNachOben) {
  if (springeNachOben) { try { _meldungenBeimSeitenwechsel(); } catch (_) {} }
  const zustand = springeNachOben ? null : _scrollUndFokusMerken();
  schliesseMenue();        // jede Navigation schließt den Mobil-Drawer (auf Desktop wirkungslos)
  vorleseStoppen();        // beim Navigieren/Re-Render stoppt eine laufende Sprachausgabe
  _seitenleisteRubriken = null;   // AP 3: setzt eintragebereichHTML, wenn der Inhalt ein Bereich ist
  _anlegenKarteImInhalt = false;
  renderContentInner();
  try { _pwHinweisStellen(); } catch (_) {}   // Karte im Inhalt ↔ oberer Hinweis: genau eine Anlege-Aufforderung
  beispielStreifenStellen(_anlegenKarteImInhalt);   // Befund U1: über jeder Ansicht des Beispiels steht, dass es erfunden ist
  try { _seitenleisteRubrikenZeichnen(); } catch (_) {}
  try { ansichtImVerlaufVermerken(); } catch (_) {}   // Verlauf je Ansicht: Zurück im Browser führt eine Ansicht zurück
  try { sprachfassungHinweisAnzeigen(); } catch (_) {}
  try { sitzungEtablieren(); } catch (_) {}   // Stück 4: persist() früh + iOS-Install-Hinweis (einmal, gegated)
  // Vollmacht-Sicht (Durchbau T1): Dauer-Banner über dem Inhalt, solange ein Sub-Kontext aktiv ist.
  // WICHTIG: per insertAdjacentHTML einfügen, NICHT innerHTML neu setzen — sonst würden die im
  // Inhalts-Renderer verdrahteten Klick-Handler (Bearbeiten/Fertig/Inputs) zerstört.
  /* Der Dauer-Banner über dem Inhalt ist seit dem Umbau (13.11.2026) die Kontextzeile unter der Kopfzeile (#sub-kontextzeile, renderTopbar). */
  // D37: Namenlos-Hinweis EINMAL pro Sitzung beim ersten Erreichen der Hauptansicht (eigener
  // Anker, ohne Vorname/Nachname). Per insertAdjacentHTML wie die anderen Banner — Inhalts-
  // Handler bleiben unberührt. Schließt sich nie von selbst über den Inhalt (nur weg-Klick).
  if (_d37HinweisFaellig()) {
    _d37HinweisGezeigt = true;   // Show-once: nach dem ersten Zeigen nicht erneut auto-einblenden
    const c = document.getElementById('content');
    c.insertAdjacentHTML('afterbegin', namenlosHinweisHTML());
    const erg = document.getElementById('d37-ergaenzen'); if (erg) erg.onclick = flowD37NamenErgaenzen;
    const weg = document.getElementById('d37-weg'); if (weg) weg.onclick = entferneD37Hinweis;
  }
  // Vorschau-„Jetzt sichern"-Banner im Inhalt ENTFERNT (Strang 2 / Commit B): der persistente
  // D1-Topbar-Hinweis „… noch nicht dauerhaft gespeichert. [Passwort setzen →]" ist jetzt die EINE
  // Quelle der Sicher-Aufforderung (Doppelung vermeiden, B-i). vorschauBannerHTML()
  // bleibt definiert (ungenutzt), falls die Entscheidung revidiert werden soll.
  // Warmes Papier NUR in der Eingabe-/Bearbeitungs-Sicht (Bereichs-Sicht), und nur im eigenen Depot
  // (kein Sub-Kontext/Vollmacht — die behält ihre Modus-Fläche). Toggle räumt die Markierung in allen
  // anderen Sichten (Mappe/Prüftermine/Situation/Wizard/Verwaltung/Notfall) wieder ab.
  {
    const cP = document.getElementById('content');
    if (cP && cP.classList) cP.classList.toggle('sicht-bereich', aktiveAnsicht === 'sektor' && !imSubKontext());
  }
  // Bug 2 (iOS-Test 05.07.): Der Wizard managt seine Sicht selbst. Der aggressive Mehrfach-Reset
  // (inhaltNachObenScrollen mit rAF/setTimeout-Wiederholungen) riss auf den Folge-Schritten die
  // Sicht + Tastatur nach ganz oben, sobald ein Schritt mit leerem Feld (z. B. PLZ/Ort) gerendert
  // wurde. Nur beim EINSTIEG (Schritt 1) von oben zeigen (Titel + Einleitung); danach bleibt die
  // Sicht am Schritt — renderWizard fokussiert das Eingabefeld.
  // N5: der Wizard managt seine Sicht selbst (renderWizard fokussiert das Eingabefeld) — unser
  // generischer Zustand wird für ihn bewusst NICHT wiederhergestellt, das würde ihm ins Handwerk
  // pfuschen.
  if (aktiveAnsicht === 'wizard') {
    if (wizardSchrittIndex === 0) inhaltNachObenScrollen();
  } else if (springeNachOben) {
    inhaltNachObenScrollen();   // Sicht beginnt oben am Titel — echte Navigation
  } else if (zustand) {
    _scrollUndFokusWiederherstellen(zustand);
  }
  _dokumentTitelNachziehen();   // Glied 9 (16.08.2026) — s. dort, letzter Schritt jedes Renders
  bottomTabsAktivSpiegeln();    // Task 5 (25.08.2026) — s. Kommentar an der Definition (oben bei
                                 // renderTopbar()): der eigentliche Aufrufer für Tab-Navigation,
                                 // NICHT renderTopbar() selbst (das läuft nach oeffne*() nicht mehr).
}

/* Glied 9 (Auftragskette Nacht Andockbarkeit, 16.08.2026) — der Dokumenttitel folgt der Sicht.
   ────────────────────────────────────────────────────────────────────────────────────────
   GEMESSEN, NICHT ANGENOMMEN: `document.title` wurde bis heute NIRGENDS im Kern gesetzt (null
   Zuweisungen ausserhalb des eingebetteten jsPDF-Bundles); der Titel stand in allen 14 Sichten
   auf dem statischen `<title>` aus dem `<head>`. Nach einem Grund dafür wurde gesucht (Entscheidungs-
   Sucher über ADRs, Entscheidungen und Codekommentare, `git log -S` auf die `<title>`-Zeile) —
   es gibt keinen: die Zeile ist seit der Umbenennung der Datei unverändert, nie Gegenstand einer
   Festlegung gewesen.

   WARUM ES TROTZDEM KEIN VERSTOSS WAR: WCAG 2.4.2 zählt dieses Dokument als EINE Seite — eine
   Single-File-Anwendung ohne Navigation im Wortsinn. Das Nachziehen bei Sichtwechsel ist die
   WAI-Empfehlung für Einzelseiten-Anwendungen, nicht AA-Pflicht. Sie hilft dort, wo der Titel
   das einzige Unterscheidungsmerkmal ist: Tab-Leiste, Fensterliste, Verlauf, und die Ansage
   mancher Screenreader nach einem Sichtwechsel.

   DER BASISTITEL WIRD GELESEN, NICHT NACHGEBAUT: er trägt die Build-Version, und ein zweites
   Vorkommen desselben Textes im Code wäre die Doppelung, die auseinanderläuft (Regel 10). Die
   Quelle des Sichtnamens ist die `h1` der gerenderten Sicht — dieselbe Überschrift, die die
   Bürgerin sieht; es gibt genau eine je Sicht (gemessen, A256/Bilanz 52). Fehlt sie, bleibt
   der Basistitel stehen statt eines erfundenen Namens. */
let _titelBasis = null;
function _dokumentTitelNachziehen() {
  try {
    if (_titelBasis === null) _titelBasis = String(document.title || '').trim();
    const c = document.getElementById('content');
    const h1 = c ? c.querySelector('h1') : null;
    const name = h1 ? String(h1.textContent || '').replace(/\s+/g, ' ').trim() : '';
    document.title = (name && name !== _titelBasis) ? (name + ' · ' + _titelBasis) : _titelBasis;
  } catch (_) { /* defensiv: ein Titel bricht keinen Render */ }
}
// N5 (09.08.2026): vormals ein eigener Wrapper (`_renderContentNachListenCrud`) für Listen-CRUD-
// Aufrufer, die Scroll/Fokus selbst erhalten wollten — seit dem Default-Dreh oben leistet
// `renderContent()` das bereits ohne Argument. Die drei ehemaligen Aufrufstellen rufen jetzt
// direkt `renderContent()`.
//
// Was ERHALTEN wird, über die reine Position hinaus (Befund, „nichts vertagen": Scroll,
// Fokus UND Vorschlagslisten): ein voller innerHTML-Rebuild würde sonst IMMER Scrollposition,
// Fokus UND eine offene ref-Widget-/Chip-Vorschlagsliste an einer GANZ ANDEREN Stelle der Seite
// mitreißen — auch wenn die Anlage selbst mit dieser Stelle nichts zu tun hat.
// Merkt vor dem Rebuild Scroll-Position + ein ggf. fokussiertes ref-Override-/Chip-Eingabefeld
// samt unbestätigtem Tippwert; nach dem Rebuild wird beides wiederhergestellt und ein
// synthetisches 'input'-Event gefeuert — das reaktiviert die vorhandene Live-Filter-Verdrahtung
// des Widgets von selbst, ohne eigene Vorschlagslisten-Logik.
// Muster B: das zuletzt fokussierte ref-Override-/Chip-Eingabefeld global mitverfolgen — NÖTIG,
// weil ein Klick auf einen ANDEREN Knopf (Entfernen/Verschieben/Modal-Öffnen) den Fokus per
// mousedown SCHON verschiebt, BEVOR dessen onclick-Handler läuft. document.activeElement wäre zum
// Zeitpunkt des Merkens also bereits der geklickte Knopf, nicht mehr das zuvor offene Eingabefeld
// — dessen eigener onblur-Handler löscht unbestätigten Text zudem erst nach 150ms (setTimeout),
// greift zum Merk-Zeitpunkt also noch nicht. Nur das Tracken hält die Steckstelle fest.
//
// Weg 1 (20.07.2026, Nachbesserung): Die ursprüngliche Fassung nullte die Spur bei JEDEM
// `focusin` auf einem nicht markierten Element — also auch dann, wenn der Fokus nur deshalb
// verschwand, WEIL die Nutzerin genau jetzt auf „Hinzufügen"/„Bearbeiten"/„Entfernen"/↑/↓ klickte
// (diese Knöpfe erhalten beim Klick selbst den Fokus). Der Klick, den der Fix behandeln soll,
// löschte damit zuerst die Spur, die er braucht. Ersetzt durch `focusout` auf dem getrackten
// Feld SELBST mit Prüfung des `relatedTarget`: Verlässt der Fokus in Richtung eines Buttons
// (jede Listen-Aktion — bewusst am Element-Typ geprüft, nicht an einzelnen Knopf-Attributen,
// damit kein zweites Allowlist-Muster entsteht), bleibt die Spur erhalten; jedes andere Ziel
// (ein anderes Feld, Verlassen des Fensters) räumt sie ab. iOS Safari fokussiert Buttons per
// Tap historisch nicht immer wie Desktop-Browser — Geräte-Abnahme prüft das gezielt.
let _zuletztFokussiertesEingabefeld = null;
if (typeof document !== 'undefined' && document.addEventListener) {
  const _istGetracktesFeld = (a) => !!(a && a.hasAttribute &&
    (a.hasAttribute('data-edit-refm-override') || a.hasAttribute('data-chip-eingabe')));
  document.addEventListener('focusin', (e) => {
    const a = e.target;
    if (!_istGetracktesFeld(a)) return;   // NICHT mehr nullen — nur bei Treffer setzen
    const attr = a.hasAttribute('data-edit-refm-override') ? 'data-edit-refm-override' : 'data-chip-eingabe';
    _zuletztFokussiertesEingabefeld = { el: a, attr };
  }, true);
  document.addEventListener('focusout', (e) => {
    const a = e.target;
    if (!_istGetracktesFeld(a)) return;   // nur reagieren, wenn das VERLASSENE Feld selbst getrackt war
    const ziel = e.relatedTarget;
    if (ziel && ziel.tagName === 'BUTTON') return;   // Richtung Listen-Aktion — Spur bleibt
    _zuletztFokussiertesEingabefeld = null;
  }, true);
}
function _scrollUndFokusMerken() {
  const zustand = { scroll: [], feld: null };
  try {
    ['content', 'app'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && typeof el.scrollTop === 'number') zustand.scroll.push({ id, top: el.scrollTop });
    });
    const se = document.scrollingElement;
    if (se) zustand.scroll.push({ se: true, top: se.scrollTop });
    zustand.fensterY = (typeof window !== 'undefined' && window.scrollY) || 0;

    const spur = _zuletztFokussiertesEingabefeld;
    const a = spur && spur.el && spur.el.isConnected ? spur.el : null;
    if (a) {
      const attr = spur.attr;
      const attrWert = a.getAttribute(attr);
      // Mehrere Zeilen desselben Feldes tragen denselben Attributwert — Unterscheidung nur über
      // die DOM-Reihenfolge, darum zusätzlich den Positions-Index unter Gleichwertigen merken.
      const alle = Array.from(document.querySelectorAll('[' + attr + '="' + String(attrWert).replace(/"/g, '\\"') + '"]'));
      zustand.feld = { attr, attrWert, idx: alle.indexOf(a), wert: a.value, selStart: a.selectionStart, selEnd: a.selectionEnd };
    }
  } catch (_) {}
  return zustand;
}
function _scrollUndFokusWiederherstellen(zustand) {
  try {
    (zustand.scroll || []).forEach((s) => {
      if (s.se) { const se = document.scrollingElement; if (se) se.scrollTop = s.top; }
      else { const el = document.getElementById(s.id); if (el) el.scrollTop = s.top; }
    });
    if (typeof window !== 'undefined' && window.scrollTo) window.scrollTo(0, zustand.fensterY || 0);

    if (zustand.feld) {
      const { attr, attrWert, idx, wert, selStart, selEnd } = zustand.feld;
      const alle = Array.from(document.querySelectorAll('[' + attr + '="' + String(attrWert).replace(/"/g, '\\"') + '"]'));
      const ziel = alle[idx];
      if (ziel) {
        ziel.value = wert;
        ziel.focus({ preventScroll: true });
        if (typeof selStart === 'number' && typeof ziel.setSelectionRange === 'function') {
          try { ziel.setSelectionRange(selStart, selEnd); } catch (_) {}
        }
        ziel.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  } catch (_) {}
}
function renderContentInner() {
  if (quickViewOpen()) { renderQuickView(); return; }
  if (aktiveAnsicht === 'verwaltung') { renderVerwalteteDepots(); return; }
  if (aktiveAnsicht === 'kartenraster') { renderEintragenUebersicht(); return; }   // U2-ADR-174 Teilprojekt 2, Task 4
  if (aktiveAnsicht === 'erledigen') { renderErledigen(); return; }   // Zielbild S3/S4, Abnahme v979 Nr. 4
  if (aktiveAnsicht === 'ueber-hinweise') { renderUeberHinweise(); return; }   // Zielbild 30.10.2026: die Seite statt der Fußzeile
  if (aktiveAnsicht === 'suchtreffer') { renderSuchtreffer(); return; }   // 14.11.2026: alle Treffer der Suche
  if (aktiveAnsicht === 'einlesen') { renderEinlesen(); return; }             // Umbau U-6: Einlesen als Seite
  if (aktiveAnsicht === 'mappe') { renderMappe(); return; }                   // U2-ADR-013 (FINDEN)
  if (aktiveAnsicht === 'dokumente') { renderDokumente(); return; }           // Wagen D2: Liste „Dokumente“ (Tafel 4)
  if (aktiveAnsicht === 'auszuege') { renderAuszuege(); return; }               // Auszüge und Vorlagen (Befund P11)
  if (aktiveAnsicht === 'prueftermine') { renderPrueftermine(); return; }      // Ampel-Übersicht (b16 „Prüftermine")
  if (aktiveAnsicht === 'uebergabe-protokoll') { renderUebergabeProtokoll(); return; }   // U2-ADR-120
  if (aktiveAnsicht === 'subdepot-konzept') { renderSubDepotKonzept(); return; }   // U2-ADR-124 Zug 2
  if (aktiveAnsicht === 'wizard') { renderWizard(); return; }                 // Teil 2 — geführte Eingabe
  if (aktiveAnsicht === 'lebenslage') { renderSituation(lebenslageAlsBlatt(aktiveLageId)); return; }   // U2-ADR-117 — EIN Blatt, Bereichsfelder editierbar an Ort und Stelle
  if (aktiveAnsicht === 'zusammenstellen') { renderZusammenstellen(); return; }   // Kette Auftrag 4, Zug 2
  if (aktiveAnsicht === 'anfrage') { renderAnfrage(); return; }                 // Kette Auftrag 7, Zug 6
  if (aktiveAnsicht === 'situation') { renderSituation(aktiveSituationId); return; }
  if (aktiveAnsicht === 'angehoerigen-blatt') {   // ANG1
    const blatt = _angSituationById(aktiverAngBlattId);
    if (blatt) { renderAngehoerigenBlatt(blatt); return; }
  }
  renderSektor(aktiverSektorId);
}

/* ══ A58 — DER GENERISCHE AUSFÜHRER ══════════════════════════════════════════════════════
   die Vorgabe: „keine Sonderbauten, sondern Mechanismen, die aktualisiert und ergänzt
   werden können. kein hard coding." EIN Ausführer für alle 23 Lagen, kein Assistent je Lage.
   Eine neue Lage ist ein Eintrag in `BAUSTEINE` (weiter oben in dieser Datei), kein Bau — seit
   A58/T5 (29.07.2026) lebt der Katalog im Kern, nicht mehr als eigene Datei in `tools/` (Grund:
   zwei Kopien hätten genau die Drift erlaubt, die dieser Wächter verhindern soll,
   die Probe des Lebenslagen-Katalogs).

   DER ENTSCHEIDENDE ENTWURFSPUNKT: Er RENDERT NICHTS SELBST. `feldZeileHTML` kann alle
   Feldformen bereits — Chips, Verweise, Listen, Optionsmengen — und `feldSichtbar` wertet
   beide Gate-Formen aus. Ein eigener Renderer wäre eine zweite Vorrichtung für denselben
   Gegenstand (Regel 10) und würde bei jeder neuen Feldform auseinanderlaufen. Der Ausführer
   ist eine ZUORDNUNG: Lage → Felder → vorhandene Renderer.

   Gemessen vor dem Bau ⟦M⟧: 122 Katalogfelder, 43 Formen aus 9 Grundtypen und 7 Zusatzformen,
   keine Drift. Und der Grund, warum Gates hier nicht optional sind: von den 36 Unterfeldern
   des größten Listenfelds (`vorsorge_instrumente`) sind **35 gegatet**. Ohne Gate-Auswertung
   zeigte die Lage `eigene-vorsorge` bei „Testament" alle 36 Felder — das wäre der Sonderbau
   in Tarnung, nur mit mehr Feldern. */
/* Headless und ohne DOM — das ist die prüfbare Hälfte. Liefert je Katalogfeld die
   Felddefinition, den Sektor und ob das Gate es gerade zeigt. Ein Feld, das der Katalog nennt
   und das Modell nicht kennt, wird NICHT verschwiegen, sondern als `fehlt` gemeldet: still zu
   überspringen hiesse, eine Lücke im Katalog als vollständige Lage darzustellen. */
function lebenslageFelder(lageId) {
  const lage = BAUSTEIN_BY_ID[lageId];
  if (!lage) return null;
  const raus = [];
  for (const pfad of lage.felder) {
    const i = pfad.indexOf('.');
    const sektorId = pfad.slice(0, i), feldId = pfad.slice(i + 1);
    const def = feldDefFuer(sektorId, feldId);
    if (!def) { raus.push({ pfad, sektorId, feldId, fehlt: true }); continue; }
    const sektorDaten = (data && data.sektoren && data.sektoren[sektorId]) || {};
    raus.push({ pfad, sektorId, feldId, def, sichtbar: feldSichtbar(def, sektorDaten, bereichFelder(sektorId)) });
  }
  return { lage, felder: raus };
}

/* ══ A58/A68 — DIE ANSICHTS-HÄLFTE, GEBAUT (30.07.2026, U2-ADR-117) ═══════════════════════
   die Produktentscheidung: EIN Blatt. Der Ausführer ist KEIN neuer Ansichts-Modus — `renderSituation`
   ist verallgemeinert und trägt jetzt eine dritte Eintragsart: ein EDITIERBARES Bereichsfeld, das
   an Ort und Stelle bearbeitet und in seinen HEIMAT-Bereich (`data.sektoren[quelle][feld]`)
   gespeichert wird. Kein eigener Topf (kein `data.lebenslagen`), kein neues Schema, keine Migration
   — „ein Heim pro Datum".

   DIE VERDRAHTUNG kommt aus A62 unverändert: `renderSituation` gruppiert die Lage-Felder JE
   HEIMAT-BEREICH in einen Block (`data-lage-sektor`) und ruft `verdrahteSektorAktionen`/
   `verdrahteSektorEingaben` je Block mit dessen Bereich. Weil diese Funktionen seit A62
   container-gebunden sind, verdrahtet jeder Block genau die Felder seines Bereichs — Sensibel-Knopf,
   Ref-Picker, Listen-Editor, refMehrfach, Chips, alle korrekt an ihren Heimat-Bereich (gemessen:
   nur EINE der 15 verdrahtungstragenden Lagen streut über zwei Bereiche, `ausst-pflegekasse-dienst`;
   `eigene-vorsorge`/A50 ist einsektorig verdrahtet).

   DER SCHREIBWEG (A68): `bearbeitungSpeichern` faltete ALLES in EINEN Namensraum — der Streufehler.
   Für ein Lage-Blatt faltet `_lageBlattSpeichern` jeden `[data-lage-sektor]`-Block einzeln über
   `_faltContainer` in SEINEN Bereich. So landet jedes Feld in seiner Heimat, nicht im aktiven Topf.

   Listenfelder self-routen weiter über `listenEintrag*()` an ihren Bereich (der Listen-Editor ist je
   Block mit dem richtigen Bereich verdrahtet) — ausserhalb des flachen Falt-Wegs, nicht angefasst. */
function lebenslageAlsBlatt(lageId) {
  const erg = lebenslageFelder(lageId);
  if (!erg) return null;
  const lage = erg.lage;
  // Nach Heimat-Bereich gruppieren, in Reihenfolge des ersten Vorkommens. Gate: nur sichtbare,
  // auflösbare Felder (feldSichtbar wurde in lebenslageFelder je Heimat-Bereich ausgewertet).
  const bloecke = [];
  const byId = {};
  for (const f of erg.felder) {
    if (f.fehlt || !f.sichtbar) continue;
    if (!byId[f.sektorId]) {
      byId[f.sektorId] = { titel: anzeigeName((SEKTOR_BY_ID[f.sektorId] || {}).label, STRINGS.anzeigeSammelBereich),
        _lageSektor: f.sektorId, eintraege: [] };
      bloecke.push(byId[f.sektorId]);
    }
    byId[f.sektorId].eintraege.push({ bereichsfeld: true, quelle: f.sektorId, feld: f.def });
  }
  return { id: '__lage__' + lageId, _lageId: lageId, titel: anzeigeName(lage.name, STRINGS.anzeigeSammelLebenslage), icon: 'star',
    einfuehrung: lage.unterlagen ? satzMit(STRINGS.lebenslageUnterlagen, { unterlagen: lage.unterlagen }) : '',
    // Auftragskette 14.08.2026, Glied 3: reine Rechtslage-Auskünfte (Fristen, Gesetzestext-Kern),
    // KEINE Empfehlung (U2-ADR-025) — additiv, 13 Bestands-Lagen tragen die Eigenschaft nicht.
    hinweise: lage.hinweise || [],
    // Lebenslage-Hinweise (16.10.2026): Rechtslage aus dem Rechtsraum-Modul, je mit Norm und Link (s. _lebenslageHinweiseAusModulen).
    rechtsraumHinweise: _rechtsraumLebenslageHinweise(lageId),
    // Zug 2: additiv wie hinweise — nur bei verwitwung gesetzt, undefined bleibt undefined.
    verwandteSituation: lage.verwandteSituation,
    bloecke };
}
function oeffneLebenslage(lageId) {
  if (!BAUSTEIN_BY_ID[lageId]) return;
  bearbeitungSpeichern();       // offene Edits sichern (U2-ADR-011)
  aktiveLageId = lageId;
  aktiveAnsicht = 'lebenslage';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
}
