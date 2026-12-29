// Status-Zeile der Regal-Karte: Anzahl (mehrfach) bzw. vorhanden/in Vorbereitung/keine (Gate).
function modulKarteStatus(m) {
  const d = (data && data.sektoren && data.sektoren[m.sektor]) || {};
  // Erbschein-Vorbereitungsauszug (27.08.2026): ein Auszug ist kein Instrument, das man
  // "hat" oder "nicht hat" — er ist immer erzeugbar. Ohne diesen Zweig fiele er auf `hatRecord:false`
  // → "keine" durch, eine Falschaussage (es fehlt nichts, es gibt nur noch nichts zum Ansehen).
  // Nachtrag 29.08.2026 (generische Andockstelle): STRINGS statt Literal — jetzt sprachbewusst,
  // gilt für JEDES `immerVerfuegbar`-Modul, nicht nur Erbschein, das denselben Text zuvor als
  // eigener Knopf trug (STRINGS.erbscheinAuszugKnopf, der Knopf bleibt daneben bestehen).
  // 11.10.2026: eigener, allgemeiner Text. Die Knöpfe der Vorlagen sagen seither, was sie öffnen („Erbschein-Auszug
  // ansehen“); als Status JEDER Vorlage im Regal stünde der Text einer einzelnen sonst an der falschen Karte.
  if (m.immerVerfuegbar) return STRINGS.modulKarteAuszugAnsehen;
  if (m.mehrfach && m.listeId) {
    // U2-ADR-089 Teil A Block 1 (17.07.): seit die Liste von allen sechs Modulen geteilt wird, zählt
    // nicht mehr die Array-Länge (das wären alle Instrumente zusammen), sondern nur die Einträge mit
    // passendem instrumentTyp. Vorher unkritisch, weil `vollmachten` exklusiv Vollmacht gehörte.
    const liste = Array.isArray(d[m.listeId]) ? d[m.listeId] : [];
    const n = m.instrumentTyp ? liste.filter(r => r && instrumentTypeOf(r) === m.instrumentTyp).length : liste.length;
    return n > 0 ? (STRINGS.instrumentErteilt || '').replace('{n}', String(n)) : '';   // ohne Eintrag steht nichts (Depot freiwillig, 09.10.2026)
  }
  // Record-only (U2-ADR-100 §3): Kein Record heisst nichts — nicht „nein" und seit 09.10.2026 auch nicht „keine": die Buergerin hat
  // nicht gesagt, dass es keines gibt; sie hat nichts gesagt, und ein Depot ist freiwillig (keine Lücken-Anzeige). Ohne Eintrag steht dort nichts.
  const hatRecord = m.instrumentTyp ? _instrumentVorhanden(m.instrumentTyp) : false;
  if (m.festgelegtStattVorhanden) return hatRecord ? STRINGS.instrumentFestgelegt : '';
  return hatRecord ? STRINGS.instrumentVorhanden : '';
}
// The label of a chosen option in a row of the instrument list, read from the definition of the field.
// U2-ADR-089 Teil A Block 1 (17.07.): Pfad umgestellt von der alten `vollmachten`-Liste (Sektion
// 'enduring-power-of-attorney') auf die geteilte `vorsorge_instrumente`-Liste (Sektion 'meine-vorsorge').
function _rowOptionLabel(fieldId, wert) {
  try {
    // Katalog, nicht Anzeige (16.09.2026): in Pro ruht advanceCare ohne Werte, und der Anzeige-Index kennt ihn nicht — der Wurf wurde hier vom try geschluckt, und die Vollmachtsart erschien als roher Schlüssel. Probe: tests/pro-ruhende-bereiche-werfen-nicht.test.js.
    const feld = _vorsorgeFeldDef(_VORSORGE_ORTE.liste);
    const uf = feld && (feld.unterFelder || []).find(u => u.id === fieldId);
    const o = uf && (uf.optionen || []).find(x => x.wert === wert);
    return o ? o.label : '';
  } catch (e) { return ''; }
}

/* Sprungziel einer Regal-Karte — der EINE Ort (Block H).

   Bis zum Umbau sprang jede Karte auf `sek-<modul.id>`: Jedes Instrument hatte eine eigene
   Sektion. Die sind in `vorsorge_instrumente` aufgegangen, die Anker blieben stehen — fuenf
   Karten zeigten ins Leere. Antippen tat nichts: kein Fehler, keine Meldung, nur Stillstand.

   Zwei Ziele, je nach Datenlage:
     · Ein Record des Typs liegt vor → Feinsprung auf SEINE Zeile (`rec-<id>`, der Anker, den
       feldZeileHTML an Listen-Eintraegen rendert).
     · Kein Record → die Sektion, in der die Liste WOHNT. Genau dann ist der Sprung am
       wichtigsten: Die Karte steht auf „keine", und die Buergerin will dorthin, wo man es anlegt.

   Die Sektion wird aus dem Modell gesucht, nicht hingeschrieben: Wandert die Liste, wandert das
   Ziel mit. Eine hartkodierte Sektions-id waere derselbe Fehler noch einmal, nur juenger. */
function _listenSektionId(sektorId, listeId) {
  // Katalog, nicht Anzeige — B2, 16.09.2026: in Pro ruht ein Bürger-Bereich ohne Werte; die Frage hier ist eine Datenfrage (tests/privat-pro-daten-antworten.test.js).
  const s = _sektorAusKatalog(sektorId);
  const sek = s && (s.sektionen || []).find(x => (x.felder || []).some(f => f.id === listeId));
  return sek ? sek.id : null;
}
function modulKarteZiel(m) {
  const d = (data && data.sektoren && data.sektoren[m.sektor]) || {};
  const liste = Array.isArray(d[m.listeId]) ? d[m.listeId] : [];
  const rec = m.instrumentTyp ? liste.find(r => r && instrumentTypeOf(r) === m.instrumentTyp && r.id) : null;
  if (rec) return { sektor: m.sektor, anker: 'rec-' + rec.id };
  const sekId = _listenSektionId(m.sektor, m.listeId) || m.id;
  return { sektor: m.sektor, anker: 'sek-' + sekId };
}

/* Generische Regal-Karten für eingelassene logikModule ("Generische Andockstelle für
   Fremdmodule", 29.08.2026 — Fund beim Bau des Erbschein-EN-Mechanik-Belegs: ein ZWEITES
   logikModul, andere id, hatte KEINEN Klickweg — nur `window.dokumentOeffnen` von Hand).
   `titel`/`sektor` kommen aus dem ROHEN Bundle (LOGIK_MODUL_SCHLUESSEL) — `_modulOderVorlage`
   liefert sie nicht mit. `immerVerfuegbar:true`: ein Wegweiser-Auszug ist kein Instrument mit
   hat/hat-nicht (dieselbe Ausnahme, die modulKarteStatus für Erbschein bereits kennt — jetzt für
   jedes logikModul, nicht nur dieses). KEINE Gruppierung nach Sprache/Familie (Produktentscheidung, 29.08.2026, „zwei Karten jetzt, Gruppierung später bei Bedarf"): zwei Bundles
   desselben Inhalts in zwei Sprachen sind heute zwei Karten, s.
   eine nicht öffentliche Probe.
   Die Karte trägt bewusst NICHT `data-` + `dokAusgabe.knopfAttr` — Erbscheins eigenes Bundle
   setzt `knopfAttr` explizit auf `erbschein-dokument`, um SEINEN eigenen, bestehenden Knopf
   (erbscheinAuszugSektionHTML) zu treffen; dieselbe Kennung auf der Karte ergäbe ZWEI Elemente
   mit demselben Selektor (gemessen: bricht `locator(...).toBeVisible()` unter Playwright, „strict
   mode violation: resolved to 2 elements"). Die Karte wird darum über ihre EIGENE, bereits
   vorhandene Kennung (`data-modul-karte`) verdrahtet — eigener kleiner Loop unten, s.
   verdrahteSektorAktionen. */
/* U2-ADR-332 (06.09.2026) — HIER STAND EIN BEREICHSFILTER, UND ER MUSS HIER NIE WIEDER STEHEN.
   U2-ADR-326 zog `.filter((roh) => roh.sektor === sektorId)` ein, mit der Begruendung, die Karte
   gehoere „in das Regal ihres eigenen Bereichs". Dieses Regal gibt es nicht: `vorsorgeRegalHTML`
   hat genau EINEN Aufrufer, hinter `bereichKann(sektorId, 'vorsorgeRegal')`, und dieses Merkmal
   traegt nur `vorsorge`. Ein angedockter Fremd-Bereich kann es nie tragen — `merkmale` ist nicht
   Teil von BEREICH_MODUL_SCHLUESSEL. Der Filter hat die Karte darum nicht verschoben, sondern
   GELOESCHT: die Geschaeftsfuehrerinnen-Notfallmappe (sektor `pro-vertretung-vollmachten`) war
   danach nirgends mehr erreichbar.
   Das Regal ist der eine Ort fuer Logikmodul-Karten, unabhaengig vom `sektor`-Feld. Wer das
   aendern will, braucht vorher einen zweiten Ort — der wird als „Weitere Bereiche" gerade
   entworfen. Bis dahin: kein Filter. Der Waechter dazu steht in
   tests/regal-zeigt-jedes-logikmodul-u2-adr-332.test.js. */
function logikModuleAlsKarten() {
  const abWerkIds = new Set((_abWerkLogikModule || []).map((m) => m && m.id));
  return _logikModuleAlle(data)
    .map((roh) => {
      if (!roh || typeof roh.id !== 'string' || !roh.id) return null;
      const reg = _modulOderVorlage(roh.id);
      if (!reg || !reg.generator || !reg.dokAusgabe) return null;
      if (roh.sektor && _BEREICH_IDS_ERSETZT.indexOf(roh.sektor) >= 0) return null;   // P3 (17.09.2026): Bereich im Produkt ersetzt
      return { id: roh.id, titel: _logikModulTitel(roh), sektor: roh.sektor, immerVerfuegbar: true, _logikModulKarte: true,
        selbstEingelassen: _logikModulSelbstEingelassen(roh, abWerkIds), herausgeber: (typeof roh.herkunft === 'string' && roh.herkunft) || '' };
    })
    .filter(Boolean);
}
/* Entscheidung 17.09.2026: „Wenn die Datei im Auslieferungszustand ist, macht es keinen Sinn,
   zusätzliche Templates in einen eigenen Bereich zu laden — für den Kunden ist das ein Produkt.
   Es macht nur Sinn, wenn man als Kunde weitere Templates selber lädt." Selbst geladen heißt:
   über den Einlass gekommen (`eingelassenAm`), nicht ab Werk markiert (`abWerk`, gesetzt allein von
   der Ab-Werk-Einlass) und nicht Teil der eingebackenen Logikmodule des Produkts. Kein
   zweites Verzeichnis — gelesen wird der Herkunftsvermerk, den der Einlass ohnehin schreibt. */
function _logikModulSelbstEingelassen(roh, abWerkIds) {
  if (!roh || _abWerkHerkunft(roh)) return false;   // Schutz-Wagen S2: ab Werk nach Inhalt, nicht nach dem Feld `abWerk`
  if (abWerkIds && abWerkIds.has(roh.id)) return false;
  return typeof roh.eingelassenAm === 'string' && roh.eingelassenAm.trim() !== '';
}

// Schritt 1 — das Vorsorge-Regal: je Modul EINE gleichrangige Karte (Titel · Herkunft · Status).
// „Verfügung zur digitalen Nachbildung" ist gleichrangig (keine Sonderabsetzung, Herkunft „eigenhändig").
// Die Karten sind zugleich Sprungmarken (ersetzen die TOC, U2-ADR-071-Nachtrag): eine HEIMAT-Karte
// (m.sektor == 'vorsorge') springt als Anker auf ihren Abschnitt (Sektion-id == Modul-id); eine Karte,
// deren Heimat ein FREMDER Sektor ist (KI → Verwaltung), springt IN den Heimatsektor (mit Rückweg) —
// zwei Sprünge, dieselbe Kartenform. Das ist getrennt von der Verweis-Karte im Fremdsektor
// (sichtbarkeitsKartenHTML, per-Record-Projektion).
/* `sektorId` seit dem Nachtrag „Vier Häufungen" (17.08.2026) ein Argument: die Karten
   unterscheiden Heimat- und Fremd-Heimat, und das ist ein Vergleich mit dem Bereich, der
   GERADE rendert — nicht mit dem Namen `vorsorge`. Voreinstellung erhält den alten Aufruf. */
function vorsorgeRegalHTML(sektorId) {
  let h = '<nav class="regal" aria-label="' + escapeHTML(STRINGS.regalTitel) + '">' +
    '<div class="regal-titel">' + escapeHTML(STRINGS.regalTitel) + '</div><div class="regal-karten">';
  /* Anzeigeregeln (U2-ADR-496 Nr. 4, docs/pruefregeln/anzeigeregeln.json): die Dokumente eines Moduls stehen in der
     Reihenfolge, die das Modul trägt (eine Angabe `reihenfolge`, sonst die Folge seiner Liste); was keine trägt (eingelesene
     Logikmodule), steht dahinter nach Anlass (Dokument der Karte), dann nach Herausgeber. */
  const _regalKarten = vorlagenAnzeigeOrdnen(VORSORGE_MODULE.concat(logikModuleAlsKarten()),
    (m) => _dokumentTextsatzText(_typFuerModulId(m.id), 'name', m.titel),
    (m) => (m && m.herausgeber) || (m && !m._logikModulKarte ? String(_markeName() || '') : ''),   // Produktmodule: Herausgeber ist die Marke
    (m) => (m && Number.isFinite(m.reihenfolge)) ? m.reihenfolge : (m && !m._logikModulKarte ? VORSORGE_MODULE.indexOf(m) : null));
  for (const m of _regalKarten) {
    /* Pro P2 (24.10.2026, U2-ADR-243 §9): eine Karte, deren Heimat das Produkt nicht anbietet (nicht geführt oder nur ruhend
       geweckt), steht nicht im Regal — sonst zeigte Pro unter „Vollmachten“ die Patientenverfügung. Dieselbe Frage wie beim
       Assistenten (`_wizardZielImProdukt`). Eine nicht öffentliche Probe hält es fest (frisches Pro ohne Gesundheit). */
    if (!m._logikModulKarte && !_wizardZielImProdukt({ ziel: { sektor: m.sektor } })) continue;
    // Nutzer-Rückmeldung v501 (12.09.2026), „eine Sprache, zwei Gewichte": Herkunft und Status
    // waren zwei Spans nebeneinander (`regal-herkunft`/`regal-status`) — jetzt EIN kompakter Text
    // rechts, „<Herkunft> · <Status>" (Beispiel: „amtlich · keine"). Ein Vorbereitungsauszug
    // (`immerVerfuegbar`) nennt keine Herkunft im Text — er trägt stattdessen das Paket-Symbol
    // vor dem Titel (dieselbe Markierung wie „Weitere Bereiche" in der Seitenleiste) und zeigt
    // rechts nur den Status („Ansehen"). Bleibt die Herkunft leer (Rückfall-Loch, U2-ADR-332),
    // fällt der Text still auf den Status zurück statt eine leere Hälfte zu zeigen.
    const herkunft = modulKarteHerkunft(m);
    const statusText = modulKarteStatus(m);
    const kompakt = (!m.immerVerfuegbar && herkunft) ? (statusText ? herkunft + ' · ' + statusText : herkunft) : statusText;
    const titelIcon = (m._logikModulKarte && m.selbstEingelassen) ? ('<span class="ico">' + ZEICHEN_VORLAGE_HTML + '</span>') : '';   // ab Werk wie eingebaut (17.09.2026)
    const inner =
      '<div class="regal-karte-titel">' + titelIcon + escapeHTML(_dokumentTextsatzText(_typFuerModulId(m.id), 'name', m.titel)) + '</div>' +
      '<div class="regal-karte-meta"><span class="regal-status">' + escapeHTML(kompakt) + '</span></div>';
    if (m._logikModulKarte) {
      // Kein Sprung — die Karte OEFFNET direkt (kein eigenes „Sektions-Zuhause" wie bei einem
      // Instrument). Verdrahtet über `data-modul-karte` selbst, s. Kommentar an
      // logikModuleAlsKarten() — NICHT über dokAusgabe.knopfAttr (Kollisionsgefahr mit einem
      // bundle-eigenen Knopf, der dieselbe Kennung trägt, wie bei Erbschein).
      h += '<button type="button" class="regal-karte" data-modul-karte="' + escapeHTML(m.id) + '">' + inner + '</button>';
      continue;
    }
    const ziel = modulKarteZiel(m);
    // Heimat heisst: das Modul wohnt in DEM Bereich, der das Regal gerade zeigt.
    if (ziel.sektor === (sektorId || _VORSORGE_ORTE.bereich)) {
      // Heimat-Karte → Anker-Sprung im eigenen Sektor (TOC-Funktion).
      h += '<a class="regal-karte" href="#' + escapeHTML(ziel.anker) + '" data-modul-karte="' + escapeHTML(m.id) + '">' + inner + '</a>';
    } else {
      // Fremd-Heimat-Karte → Sprung IN den Heimatsektor, mit Rückweg. Seit die KI-Verfügung am
      // gemeinsamen Ort wohnt, wohnt KEIN Modul mehr fremd; der Zweig bleibt für ein künftiges.
      h += '<button type="button" class="regal-karte regal-karte-fremd" data-modul-karte="' + escapeHTML(m.id) + '" ' +
        'data-regal-sprung-sektor="' + escapeHTML(ziel.sektor) + '" data-regal-sprung-anker="' + escapeHTML(ziel.anker) + '">' +
        inner + '</button>';
    }
  }
  return h + '</div></nav>';
}

// Nicht-Instrument-Sektionen (keine Regal-Karte) bekommen unter dem Regal eine SCHMALE Sprungliste —
// so ersetzt das Regal die TOC vollständig, ohne dass eine Sektion ihre Sprungmarke verliert (U2-ADR-071-
// Nachtrag). GENERISCH: welche Sektionen abgedeckt sind, ergibt sich aus den Regal-Karten (Instrument-Module
// mit Heimat in diesem Sektor); jede künftige Nicht-Instrument-Sektion (z. B. Pflegewünsche) trägt sich
// ohne Umbau ein. Das Regal bleibt reine Instrument-Übersicht.
function nichtInstrumentSprunglisteHTML(sektorId) {
  const s = SEKTOR_BY_ID[sektorId];
  if (!s) return '';
  /* Abgedeckt ist jede Sektion, die schon eine Karte im Regal trägt: die eingebauten Module und die Karten der Logikmodule
     dieses Bereichs (Sektion-id == Modul-id). Vorher fehlten die Logikmodule, und ihr Auszug stand zweimal auf der Seite,
     als Karte im Regal und noch einmal in der Sprungliste darunter (Entscheid 02.12.2026). */
  const abgedeckt = new Set(VORSORGE_MODULE.concat(logikModuleAlsKarten()).filter(m => m && m.sektor === sektorId).map(m => m.id));
  const rest = (s.sektionen || []).filter(sek => sek && sek.id && !abgedeckt.has(sek.id));
  const tpl = _templateAbschnitte(sektorId);          // eingewanderte Template-Abschnitte (heute leer in Vorsorge)
  if (!rest.length && !tpl.length) return '';
  let h = '<nav class="regal-sprungliste" aria-label="' + escapeHTML(STRINGS.tocTitel) + '"><ul class="toc-liste">';
  for (const sek of rest) h += '<li><a href="#sek-' + escapeHTML(sek.id) + '">' + escapeHTML(sek.label) + '</a></li>';
  for (const g of tpl) h += '<li><a href="#' + escapeHTML(g.ankerId) + '">' + escapeHTML(g.label) + '</a></li>';
  return h + '</ul></nav>';
}

// Schritt 2 — Liste-Projektion (Weg β). Verweis-Karten, die in zielSektor erscheinen. Liest die
// LISTE-Records (dort lebt `art`), NICHT dokumente[]. Home-Sektor-Guard: keine Dopplung im Heimat-
// sektor. Rein lesend: legt keinen dokumente-Record an, verschiebt keinen Heimatort. Records sind
// heute positionsbasiert (keine id) → Verweis nutzt den Index (stabile id = spätere Ergänzung).
function modulSichtbarkeitsKarten(zielSektor) {
  const karten = [];
  for (const m of VORSORGE_MODULE) {
    const ziele = m.referenzZiele && m.referenzZiele.sichtbarkeit;
    if (!Array.isArray(ziele) || !m.listeId) continue;
    for (const z of ziele) {
      if (!z || z.sektor !== zielSektor) continue;
      if (m.sektor === zielSektor) continue;                 // Home-Sektor-Guard
      const b = z.bedingung || {};
      const heim = (data && data.sektoren && data.sektoren[m.sektor]) || {};
      const records = Array.isArray(heim[m.listeId]) ? heim[m.listeId] : [];
      records.forEach((rec, index) => {
        if (!rec) return;
        // U2-ADR-089 Teil A Block 1 (17.07.): Besitz-Filter ZUERST — die Liste ist jetzt zwischen
        // sechs Modulen geteilt, `bedingung` allein (z. B. art==='bank') reicht nicht mehr, um
        // Fremd-Typ-Einträge auszuschließen.
        if (m.instrumentTyp && instrumentTypeOf(rec) !== m.instrumentTyp) return;
        if (b.feld != null && rec[b.feld] !== b.wert) return;
        // Verweis über die STABILE id (überlebt Umsortieren); index bleibt als Fallback für Alt-Records ohne id.
        karten.push({ modul: m, record: rec, verweisAuf: { sektor: m.sektor, listeId: m.listeId, id: rec.id || null, index: index } });
      });
    }
  }
  return karten;
}
// Render der Projektion-Karten (Verweis, bearbeitbar → Weg 2). Leer → '' (nichts rendern).
function sichtbarkeitsKartenHTML(zielSektor) {
  const karten = modulSichtbarkeitsKarten(zielSektor);
  if (!karten.length) return '';
  let h = '<div class="regal regal-verweise" aria-label="' + escapeHTML(STRINGS.regalVerweiseTitel) + '">' +
    '<div class="regal-titel">' + escapeHTML(STRINGS.regalVerweiseTitel) + '</div><div class="regal-karten">';
  for (const k of karten) {
    // Block-1-Nachtrag (17.07.2026, Geräte-Befund): dieselbe Sammelbegriff+genauere-Art-Dopplung
    // wie in listenEintragZusammenfassung — bei gesetzter `art` führt sie ALLEIN, der Modul-Titel
    // (Typ-Oberbegriff, z. B. „Vorsorgevollmacht") entfällt, statt vorangestellt zu werden.
    const chosen = k.record && k.modul.titleField ? k.record[k.modul.titleField] : '';   // the module names the field that leads the title
    const art = chosen ? (_rowOptionLabel(k.modul.titleField, chosen) || chosen) : '';
    const titel = art || _dokumentTextsatzText(_typFuerModulId(k.modul.id), 'name', k.modul.titel);
    // Feinsprung-Anker: rec-<id> wenn die stabile id vorliegt, sonst der Instrument-Abschnitt (Alt-Records).
    const anker = k.verweisAuf.id ? ('rec-' + k.verweisAuf.id) : ('sek-' + k.modul.id);
    h += '<button type="button" class="regal-karte regal-karte-verweis" ' +
      'data-verweis-sektor="' + escapeHTML(k.verweisAuf.sektor) + '" ' +
      'data-verweis-anker="' + escapeHTML(anker) + '" ' +
      'data-verweis-von="' + escapeHTML(zielSektor) + '">' +
      '<div class="regal-karte-titel">' + escapeHTML(titel) + '</div>' +
      '<div class="regal-karte-meta"><span class="regal-verweis-hin">' + escapeHTML(STRINGS.regalVerweisHin) + '</span></div>' +
      '</button>';
  }
  return h + '</div></div>';
}

// Schritt 3 — Weg-2-Navigation: die Verweis-Karte ist bearbeitbar. Antippen springt zum Heimat-
// sektor (zum Record-Abschnitt), ein „zurück zu <Herkunft>" bringt zurück. EIN Record (single
// source) — nichts zu synchronisieren. `_verweisRueckweg` merkt sich den Herkunfts-Sektor.
let _verweisRueckweg = null;   // { von, ziel } — gesetzt beim Sprung über eine Verweis-/Fremd-Karte
function flowVerweisOeffnen(zielSektor, vonSektor, ankerId) {
  _verweisRueckweg = { von: vonSektor, ziel: zielSektor };
  oeffneSektor(zielSektor);
  // Zum Ziel-Anker scrollen. Beide Aufrufer nennen ihn: Record-Feinsprung (rec-<id>), wenn vorhanden, sonst der Abschnitt (sek-<id>).
  try {
    const el = document.getElementById(ankerId);
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) { /* defensiv */ }
}
function flowVerweisZurueck() {
  const von = _verweisRueckweg && _verweisRueckweg.von;
  _verweisRueckweg = null;
  if (von) oeffneSektor(von);
}

/* U-AS (Entwurf A, 21.11.2026): der Assistent ist EINE Seite wie ein Anlass. Je sichtbarer Frage eine Zeile mit Haken und
   Eingabe, oben „n von m vorhanden“; kein „Weiter“, kein „Schritt n von m“. Was bleibt: die Sichtbarkeit (U2-ADR-102,
   `wizardSichtbareIndizes`), die Prüfung je Frage (`wizardSchrittSetzen`), das Speichern bei jeder Eingabe, „Fertig“ löst
   `wizardAbschluss` aus, Schließen kehrt über `wizardRueckkehr` zurück (U2-ADR-054). Eine Zeile trägt `data-wiz-idx` = Index
   in `def.schritte`; gelesen wird je Zeile mit `_feldWertAusEditor(zeile, feld)`. */
function _wizWertBelegt(v) {
  if (v === undefined || v === null || v === false) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return istCodierterWert(v) || !!v.ref || !!(v.override && String(v.override).trim());
  return true;
}
function _wizardSchrittBeantwortet(def, i) {
  const s = def.schritte[i];
  return _wizWertBelegt((wizardTascheLesen(wizardSchrittZiel(def, s)) || {})[s.feld.id]);
}
function _wizardZeileHTML(def, i) {
  const schritt = def.schritte[i];
  const roh = (wizardTascheLesen(wizardSchrittZiel(def, schritt)) || {})[schritt.feld.id];
  const ja = _wizWertBelegt(roh);
  let h = '<div class="aufgabe wizard-zeile" data-wiz-idx="' + escapeAttr(String(i)) + '">';
  h += '<span class="' + escapeAttr('haken' + (ja ? ' ja' : ' nein')) + '" aria-hidden="true">' + escapeHTML(ja ? uiGlyph('check') : '') + '</span>';
  h += '<div class="wizard-zeile-inhalt">';
  h += '<div class="wizard-zeile-frage">' + escapeHTML(schritt.frage) + '</div>';
  const hilfe = schritt.hilfetext ? feldHinweisHTML(schritt.hilfetext, { tag: 'p', klasse: 'wizard-hilfe' }) : null;
  if (hilfe) h += hilfe.html;
  // Verweis auf den amtlichen Baustein als leiseste Zeile unter dem Hinweis; die Ziffer kommt aus dem Bauplan (31.10.2026, v1000).
  if (schritt.bmjBaustein && STRINGS.wizBmjBaustein) h += '<p class="wizard-baustein">' + escapeHTML(STRINGS.wizBmjBaustein.replace('{z}', schritt.bmjBaustein)) + '</p>';
  const anzeige = Object.prototype.hasOwnProperty.call(wizardZeilenEingabe, i) ? wizardZeilenEingabe[i] : roh;
  const eingabe = _eingabenBeschreiben(feldInputHTML(schritt.feld, anzeige), hilfe && hilfe.id);
  const grund = wizardZeilenFehler[i];
  const wizEingabe = eingabe;
  const wizFehler = grund ? feldFehlerMeldungHTML(wizEingabe, wizardFehlerText(grund)) : null;
  h += '<div class="feld-wert wizard-eingabe">' + (wizFehler ? wizFehler.eingabe : wizEingabe) + '</div>';
  if (wizFehler) h += wizFehler.meldung;
  h += '</div></div>';
  return h;
}
function _wizardFortschrittText(def) {
  const sichtbar = wizardSichtbareIndizes(def);
  const n = sichtbar.filter((i) => _wizardSchrittBeantwortet(def, i)).length;
  return String(STRINGS.anlassInhaltZahl || '{n} / {m}').replace('{n}', n).replace('{m}', sichtbar.length);
}
function renderWizard() {
  const c = document.getElementById('content');
  const def = wizardDefAktiv();
  if (!def) { c.innerHTML = '<div class="content-narrow"><div class="hinweis-box">' + STRINGS.bereichLeer + '</div></div>'; return; }
  const sichtbar = wizardSichtbareIndizes(def);

  let html = '<div class="content-narrow wizard-sicht">';
  html += '<div class="bereich-kopf"><span class="ico">' + icon(def.icon || 'fileText', 'iconHeading') + '</span><h2 class="wizard-frage">' + escapeHTML(def.titel) + '</h2></div>';
  html += '<div class="wizard-fortschritt"><span class="wizard-fortschritt-text" role="status">' + escapeHTML(_wizardFortschrittText(def)) + '</span></div>';
  if (def.einleitung) html += '<p class="sektor-intro">' + escapeHTML(def.einleitung) + '</p>';
  /* ASSISTENT-ALT-UND-ABBRUCHSATZ (Entscheidung 21.11.2026): die Aussage über das Speichern steht einmal, mit der Einleitung.
     Probe: tests/assistent-ohne-abbruchsatz.test.js. */
  html += '<p class="pause-erlaubnis">' + escapeHTML(speicherSatz('assistentPause')) + '</p>';
  // Finding 13/15 (Transparenz): die Zielbereiche vorab nennen — ein bereichsübergreifender Assistent trägt an feste Ziele ein.
  const _ziele = wizardZielBereichNamen(def);
  if (_ziele.length) html += '<p class="wizard-ziele">' + escapeHTML(satzMit(STRINGS.wizZieleVorspann, { ziele: aufzaehlung(_ziele) })) + '</p>';
  html += '<div class="wizard-liste">';
  for (const i of sichtbar) html += _wizardZeileHTML(def, i);
  html += '</div>';
  html += '<div class="wizard-aktionen">' +
    '<button class="btn btn-sek" id="wiz-abbr">' + escapeHTML(STRINGS.btnSchliessen) + '</button>' +
    '<span class="wizard-aktionen-rechts"><button class="btn" id="wiz-fertig">' + escapeHTML(STRINGS.wizFertig) + '</button></span></div>';
  html += '</div>';
  c.innerHTML = html;
  c.setAttribute('data-wiz-sichtbar', sichtbar.join(','));

  const ab = document.getElementById('wiz-abbr');   if (ab) ab.onclick = wizardAbbrechen;
  const fe = document.getElementById('wiz-fertig'); if (fe) fe.onclick = wizardFertig;
  const liste = c.querySelector ? c.querySelector('.wizard-liste') : null;
  if (liste && liste.addEventListener) {
    liste.addEventListener('change', _wizardZeileGeaendert);
    // Pillen der Mehrfachauswahl sind Knöpfe (aria-pressed) und lösen kein change aus: nach dem Umschalten gilt dieselbe Zeilenlogik.
    liste.addEventListener('click', (ev) => {
      const pille = ev && ev.target && ev.target.closest ? ev.target.closest('[data-edit-multi]') : null;
      if (pille) setTimeout(() => _wizardZeileGeaendert({ target: pille }), 0);
    });
  }

  if (!c.querySelector) return;
  for (const i of sichtbar) {
    const schritt = def.schritte[i];
    const zeile = c.querySelector('[data-wiz-idx="' + i + '"]');
    if (!zeile) continue;
    // Ref-Frage: Inline-Anlage „+ Neue Person/Institution" wie im Sektor-Edit-Modus.
    if (schritt.feld.typ === 'ref') {
      const sel = zeile.querySelector('[data-edit-ref="' + schritt.feld.id + '"]');
      if (sel) sel.onchange = (ev) => {
        const sZiel = wizardSchrittZiel(def, schritt);
        if (sel.getAttribute('data-entitaet') === 'mappe') {
          if (sel.value !== '__upload__') return;
          if (ev && ev.stopPropagation) ev.stopPropagation();
          sel.value = '';
          flowMappeUpload((sZiel && sZiel.sektor) || null, (neuId) => {
            wizardZielSetzen(def, schritt.feld.id, { ref: neuId, override: '' }, schritt);
            renderContent();
          });
          return;
        }
        if (sel.value !== '__neu__') return;
        if (ev && ev.stopPropagation) ev.stopPropagation();
        sel.value = '';
        flowRefNeueEntitaet(schritt.feld, (newId) => {
          wizardZielSetzen(def, schritt.feld.id, { ref: newId, override: '' }, schritt);
          renderContent();
        }, true);   // UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): Verweisfeld
      };
    }
  }
  // refMehrfach (PV-Assistent Beistand/Schweigepflicht): das Personen-Widget wie im Sektor-Edit verdrahten.
  const refm = {};
  for (const i of sichtbar) { const f = def.schritte[i].feld; if (f.typ === 'refMehrfach') refm[f.id] = f; }
  if (Object.keys(refm).length) _refMehrfachVerdrahten(c, (fid) => refm[fid] || null);
  // Chip-Mechanik (Anamnese-Assistent: krankheiten/allergien/medikamente tragen codeListe).
  if (sichtbar.some((i) => def.schritte[i].feld.codeListe)) _chipFelderVerdrahten(c);
}
