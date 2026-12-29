function feldHinweisHTML(text, opt) {
  const o = opt || {};
  const id = 'fh-' + (++_feldHinweisZaehler);
  const tag = o.tag || 'div';
  const teile = (o.aufklapper === true && typeof STRINGS.feldHinweisMehr === 'string') ? feldHinweisTeilen(text) : null;
  return { id, html: '<' + tag + ' class="feld-hint' + (o.klasse ? ' ' + o.klasse : '') + '" id="' + escapeAttr(id) + '"' + (o.attr ? ' ' + o.attr : '') + '>'
    + escapeHTML(teile ? teile.sichtbar : text) + '</' + tag + '>'
    + (teile ? '<details class="feld-hint feld-hint-mehr"><summary>' + escapeHTML(STRINGS.feldHinweisMehr) + '</summary><p>' + escapeHTML(teile.mehr) + '</p></details>' : '') };
}
/* Hängt die ids an jedes sichtbare <input>, <select> und <textarea> im Eingabe-HTML an, dazu an eine Knopfgruppe (role="group",
   etwa die Mehrfachauswahl), deren Knöpfe kein eigenes Eingabeelement sind. Ein vorhandenes aria-describedby bleibt, die ids kommen
   dazu. Mit `ungueltig` setzt es zugleich aria-invalid — nur über den Fehler-Helfer (feldFehlerMeldungHTML). */
function _eingabenBeschreiben(html, ids, ungueltig) {
  const liste = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
  if (!liste.length) return html;
  return String(html).replace(/<(input|select|textarea|div|fieldset)\b([^>]*)>/gi, (ganz, tag, attrs) => {
    if (/\btype=["']hidden["']/i.test(attrs)) return ganz;
    if (/^(div|fieldset)$/i.test(tag) && !/\srole="(radio)?group"/i.test(attrs)) return ganz;
    const inv = ungueltig ? ' aria-invalid="true"' : '';
    const m = /\saria-describedby="([^"]*)"/i.exec(attrs);
    if (m) return '<' + tag + inv + attrs.replace(m[0], ' aria-describedby="' + escapeAttr((m[1] + ' ' + liste.join(' ')).trim()) + '"') + '>';
    return '<' + tag + inv + ' aria-describedby="' + escapeAttr(liste.join(' ')) + '"' + attrs + '>';
  });
}
/* Inhalt der Umschau-Schaltfläche (Abnahme v998, Mängel M01–M04 der Gestaltungsleitung: die Größenverhältnisse stimmten nicht).
   Ein leeres Feld sagt es einmal und ordnet sich der Beschriftung unter: sichtbar nur „Eintragen“, kein „nicht hinterlegt“, keine
   wiederholte Beschriftung — „Wer übernimmt die Hauptpflege? eintragen“ war kein Satz. Der zugängliche Name nennt das Feld über einen
   Vorlesetext vor dem sichtbaren Wort („Vorname Eintragen“; WCAG 2.4.6, 2.5.3: das sichtbare Wort steht im Namen). Ein Ja/Nein-Feld
   steht als Kästchen wie im Depot, eine Auswahl mit wenigen Möglichkeiten zeigt sie als Wahl („ja · nein“); jede führt wie bisher zu
   „Depot anlegen“. Probe: tests/umschau-feld-leer-einmal.test.js */
const UMSCHAU_WAHL_HOECHSTENS = 4;
function _umschauKnopfInnenHTML(feld, roh) {
  const name = '<span class="sr-only">' + escapeHTML(feld.label) + ' </span>';
  if (feld.typ === 'checkbox') {
    return name + '<span class="' + escapeAttr(['feld-umschau-kaestchen'].concat(roh === true ? ['feld-umschau-kaestchen--an'] : []).join(' ')) + '" aria-hidden="true"></span>';
  }
  const optionen = Array.isArray(feld.optionen) ? feld.optionen : [];
  if (feld.typ === 'auswahl' && optionen.length && optionen.length <= UMSCHAU_WAHL_HOECHSTENS) {
    return name + '<span class="feld-umschau-wahl">' + optionen.map((o) => '<span class="' +
      escapeAttr(['feld-umschau-option'].concat(o.wert === roh ? ['feld-umschau-option--an'] : []).join(' ')) + '">' + escapeHTML(String(o.label)) + '</span>').join('') + '</span>';
  }
  const wert = feldEingetragen(feld, roh) ? feldWertHTML(feld, roh) + ' ' : '';
  return wert + name + textElement('span', 'class="feld-umschau-eintragen-hinweis"', STRINGS.gruppeEintragen);
}
function feldZeileHTML(feld, roh, sektorId, darf, schreibwegVerdrahtet) {
  const pflichtMarker = feld.pflicht
    ? ' <span class="feld-pflicht-marker" aria-label="' + escapeAttr(STRINGS.pflichtMarker) + '">*</span>'
    : '';
  // Leichtere Leerfelder (der Befund): in der LESE-Sicht (kein Eingabe-Modus) werden
  // unausgefüllte Felder visuell zurückgenommen — kompakter, gedämpfter (CSS .feld-zeile--leer),
  // damit ein leerer Bereich nicht von wuchtigen Zeilen dominiert wird. Ausgefüllte Felder und der
  // Eingabe-Modus bleiben unverändert gut lesbar.
  const _leerZeile = !darf && !feldEingetragen(feld, roh);
  // Finding 9: mehrzeilige Felder (textarea) richten das Label OBEN aus, nicht auf der Grundlinie
  // der (hohen) Eingabe — sonst „schwebt" das Label mittig neben dem Textfeld.
  const _mehrzeilig = (feld.typ === 'textarea');
  // Feldbreite (AP 2, 24.11.2026): ein Feld, dessen Beispiel in der halben Spalte abgeschnitten würde, nimmt die volle Breite
  // (halbe Spalte ab 900 px: rund 30 Zeichen Platzhalter). So bleibt kein Beispiel abgeschnitten; die Regel steht bei .feld-zeile--voll.
  const _voll = !_mehrzeilig && feld.beispiel != null && feld.beispiel !== '' && _beispielPlatzhalter(feld.beispiel).length > 30;
  let h = '<div class="feld-zeile' + (_leerZeile ? ' feld-zeile--leer' : '') + (_mehrzeilig ? ' feld-zeile--mehrzeilig' : '') + (_voll ? ' ' + 'feld-zeile--voll' : '') +
    '"><div class="feld-label">' + escapeHTML(feld.label) + pflichtMarker + '</div>';
  /* Bereichsgerüst: Info-Zeichen am Feld mit Erklärtext statt eines Paragraphen im Text (die Kopie des Felds trägt `geruestInfo`, s. bereichGeruestHTML). */
  if (typeof feld.geruestInfo === 'string' && feld.geruestInfo) {
    const _gi = geruestInfoKnopfHTML(feld.geruestInfo, feld.label);
    h = h.replace(/<\/div>$/, function () { return _gi.knopf + '</div>'; }) + _gi.text;
  }
  // „Dreizehn Reste aus den eigenen Durchgängen " (13.08.2026), Zug 3b: die
  // UX-Spec-V-Regel „Hint direkt unter dem Feld" (weiche Einladung) ist absichtlich global und
  // bleibt es — eine Warnung, vor der man tippt, muss aber VOR dem Feld stehen, nicht danach.
  // Bewusst als benannte Ausnahme genau EINES Feldes, nicht als zweite globale Regel: eine
  // Warnung ist der Sonderfall, kein neues Muster für jedes Feld.
  // BLEIBT eine namentliche Stelle, und das ist die Entscheidung, nicht ihr Versäumnis
  // (Nachtrag „Vier Häufungen", 17.08.2026): der Kommentar darüber begründet sie ausdrücklich
  // als Ausnahme genau EINES Feldes und nicht als Muster. Sie zu einer Bereichs-Eigenschaft zu
  // machen hiesse, aus der Ausnahme ein Muster zu machen — das Gegenteil dessen, was hier steht.
  // Seit 22.12.2026 nennt das Inhalts-Modul `bereich-ablauf` das Feld und den Text; dort steht genau ein Eintrag.
  const _hinweisIds = [];
  const _warnung = (_BEREICH_ABLAUF.feldWarnung || []).find((x) => x.bereich === sektorId && x.feld === feld.id);
  if (_warnung) {
    const w = feldHinweisHTML(STRINGS[_warnung.satz], { klasse: 'feld-warnung-vor' });
    _hinweisIds.push(w.id);
    h += w.html;
  }
  const _hinweis = feld.hint ? feldHinweisHTML(feld.hint, { aufklapper: feld.hinweisAufklapper === true }) : null;
  if (_hinweis) _hinweisIds.push(_hinweis.id);
  /* Pro E4 (25.10.2026): die Vorschrift hinter dem Feld, als Text unter dem Hinweis und in aria-describedby. `vorschrift` setzt
     nur das Einbau-Werkzeug aus einer Positivliste unabhängig geprüfter Paare; die interne `quelle` erscheint nie. Ein Bereich
     aus einer fremden Datei verliert die Eigenschaft beim Einlass. Die Norm bleibt deutsch. Wächter: die Pro-Probe zur Vorschrift am Feld. */
  const _vorschrift = (typeof feld.vorschrift === 'string' && feld.vorschrift.trim() && typeof STRINGS.feldVorschrift === 'string')
    ? feldHinweisHTML(STRINGS.feldVorschrift.replace('{norm}', feld.vorschrift.trim()), { klasse: 'feld-vorschrift' }) : null;
  if (_vorschrift) _hinweisIds.push(_vorschrift.id);
  // Fall 1 (Entscheidung 24.08.2026, Neugestaltung „Gültigkeit hinterlegen"): an einem
  // `laeuftAb`-Feld VERSCHMILZT die „gilt ab"-Eingabe MIT dem Feld — eine zusammengehörige
  // Eingabe im selben `.feld-wert`, keine zwei getrennten Widgets. Überall sonst (Fall 2/3/4)
  // bleibt die Zeile an ihrer alten Stelle, nach dem Feld.
  const _mitLaeuftAb = !!(sektorId && feldHatMarke(sektorId, feld.id, 'laeuftAb'));
  h += '<div class="feld-wert' + (_mitLaeuftAb ? ' feld-wert--gueltigkeit-verschmolzen' : '') + '" data-feld="' + escapeHTML(feld.id) + '">';
  // Immer-editierbar (Umbau „Lesemodus abschaffen"): das Schreibrecht-Gate ist allein darf
  // (= Modus.darfBearbeiten()). Wo darf gilt, rendert das Eingabefeld; wo nicht (Notfall),
  // bleibt feldWertHTML der reine Schreibschutz-Anzeigepfad.
  // `nurAnzeige` (U2-ADR-440): ein Feld, dessen Wert ein Assistent zusammensetzt (die Festlegungen der Patientenverfügung, im
  // amtlichen Wortlaut), wird auch mit Schreibrecht nur angezeigt — geändert wird im Assistenten, nicht an der Zeile.
  /* U2-ADR-482: ein Rechtsraum-Codefeld (identity.nationality) nur als Auswahl aus der Liste des Templates, nie als Freitext. In
     der Umschau ohne Schreibrecht bleibt es beim Weg darunter (Schaltfläche „Depot anlegen“), wie jedes andere Feld. */
  const _rrCodefeld = !!(sektorId && rechtsraumCodefeld(sektorId, feld.id));
  if (_rrCodefeld && (darf || !(imVorschau() && !imVorfuehrung() && !imBeispiel()))) {
    h += _eingabenBeschreiben(rechtsraumCodefeldHTML(sektorId, feld, roh, darf && feld.nurAnzeige !== true), _hinweisIds);
  } else if (darf && feld.nurAnzeige !== true) {
    h += _eingabenBeschreiben(feldInputHTML(feld, roh, undefined, sektorId), _hinweisIds);
  } else if (imVorschau() && !imVorfuehrung() && !imBeispiel() && feld.nurAnzeige !== true) {   // das Beispiel ist schreibgeschützt (U1, Variante A)
    // Umschau (06.10.2026, Rückmeldung „gar nichts eintragen“): ohne Depot gibt es kein Schreibrecht. Der Feldwert ist
    // darum eine Schaltfläche, die sofort „Depot anlegen“ öffnet und danach an genau dieses Feld zurückführt — nie ein
    // stiller Klick. Wächter: tests/umschau-eintragen-klasse.test.js, tests/e2e/umschau-eintragen-fuehrt-zum-einrichten.spec.js.
    // Der sichtbare Text nennt das Feld („Geburtsdatum eintragen“), und er ist der zugängliche Name — kein abweichendes aria-label
    // (Befund UMSCHAU-KNOPFTEXT-NICHT-EINDEUTIG, 08.10.2026; WCAG 2.4.6, 2.5.3). Wächter: tests/umschau-knopftext-eindeutig.test.js.
    h += '<button type="button" class="' + escapeAttr(['feld-umschau-eintragen'].concat(feld.typ === 'checkbox' ? ['feld-umschau-eintragen--kaestchen'] : []).join(' ')) +
      '" data-umschau-eintragen="1" data-umschau-sektor="' + escapeHTML(sektorId || '') + '" data-umschau-feld="' + escapeHTML(feld.id) + '">' +
      _umschauKnopfInnenHTML(feld, roh) + '</button>';
  } else {
    h += feldWertHTML(feld, roh);
  }
  /* Befund GILT-AB-VOR-BIS (MITTEL, Gestaltungsleitung 03.11.2026, Entscheidung A): die Eingabe „gilt ab“ ist eine eigene Feldzeile
     VOR dem Feld, mit Etikett „<Feld> — gilt ab“ parallel zu „<Feld> — gültig bis“; das kleine „gilt ab“ darin entfällt, die Gruppe
     heißt beim Vorlesen wie das Etikett. Die reine Anzeige (ohne Schreibrecht) bleibt im Feld. */
  let _giltAbZeile = '';
  if (_mitLaeuftAb) {
    const gz = _eingabenBeschreiben(feldGueltigkeitZeileHTML(sektorId, feld.id, feld, darf, schreibwegVerdrahtet), _hinweisIds);
    const vonSpan = textElement('span', '', STRINGS.gueltigkeitVon);
    if (gz && gz.indexOf(vonSpan) >= 0) {
      const etikett = String(feld.label || '').split(' — ')[0] + ' — ' + STRINGS.gueltigkeitVon;
      _giltAbZeile = '<div class="feld-zeile feld-zeile--gilt-ab"><div class="feld-label">' + escapeHTML(etikett) + '</div><div class="feld-wert">' +
        gz.replace(vonSpan, '').replace('aria-label="' + escapeAttr(STRINGS.gueltigkeitVon) + '"', 'aria-label="' + escapeAttr(etikett) + '"') + '</div></div>';
    } else h += gz;
  }
  h += '</div>';
  // UX-Spec V „weiche Einladungen": Feld-Hint direkt unter dem Feld.
  if (_hinweis) h += _hinweis.html;
  if (_vorschrift) h += _vorschrift.html;
  // U2-ADR-005: Urheberschafts-Beleg (Provenienz) immer dezent unter dem Feldwert.
  if (sektorId) h += urheberschaftZeileHTML(sektorId, feld.id);
  // U2-ADR-456, Nachtrag 07.10.2026 (Entscheidung „keine technischen Markierungen in der Benutzersicht“): der FIM-Bezug steht
  // nicht mehr unter dem Feld. Er bleibt in der Bezugstabelle des Format-Moduls, im Export und in der öffentlichen Zuordnungsliste.
  // „Ausdrücklich keine" (12.08.2026) — dritter Zustand, nur für die fünf IPS-
  // Pflichtbereiche in Gesundheit; die Funktion selbst gated auf sektorId/feldId und liefert
  // sonst '', ändert also an keiner anderen Feldzeile im Depot etwas (Präzedenzfall
  // urheberschaftZeileHTML direkt darüber, dieselbe Form).
  if (sektorId) h += _eingabenBeschreiben(ausdruecklichKeineZeileHTML(sektorId, feld.id, roh, darf), _hinweisIds);
  // M1 Zug 2/3 (18.08.2026): die Gültigkeits-Eingabe, in derselben Reihe und mit derselben
  // Grenze wie die Zeile darüber — die Funktion gated selbst und liefert sonst ''. Fall 1
  // (`laeuftAb`) ist bereits OBEN, im `.feld-wert`, verschmolzen — hier nicht doppelt.
  if (sektorId && !_mitLaeuftAb) h += _eingabenBeschreiben(feldGueltigkeitZeileHTML(sektorId, feld.id, feld, darf, schreibwegVerdrahtet), _hinweisIds);
  // U2-ADR-523: Fragen am Feld — gated in sich selbst (nur Felder aus QUESTION_TARGETS).
  if (sektorId) h += frageZeileHTML(sektorId, feld.id);
  // U2-ADR-167: die leise Prüf-Rhythmus-Änderung — gated in sich selbst, kein sektorId nötig.
  if (darf) h += scanButtonsHTML(feld.id, sektorId);
  h += feldPruefIntervallHinweisHTML(feld.id, feld);
  h += '</div>';
  return _giltAbZeile + h;
}

/* M1 Zug 2/3 (18.08.2026), NEUGESTALTET 24.08.2026 (Entscheidung „Gültigkeit hinterlegen —
   Neugestaltung, nicht nur Sichtbarkeitsfilter", Fundort CW-5/-8/-15/-16/-22/-30,
   interner Abgleichbericht vom 24.08.2026).

   VIER FÄLLE STATT EINES FILTERS — ein Sichtbarkeits-Filter allein hatte an vier von sechs
   Fundorten die Zeile an einem Feld ohne oder mit der FALSCHEN Marke gezeigt:

     Fall 1 `laeuftAb` (10 Felder): das Feld drückt „gültig bis" im eigenen Namen aus — die
       „gilt ab"-Eingabe VERSCHMILZT mit dem Feld (s. `feldZeileHTML`, dort injiziert), hier
       nur noch der Inhalt dieses einen Glieds, kein eigener Block.
     Fall 2 `giltAb` (5 Felder): das Feld selbst trägt seinen Wert bereits als `von`
       (`feldRohwertSetzen`-Umleitung, A445) — die optionale Zusatzangabe ist spiegelbildlich
       zu Fall 1 NUR NOCH `bis` (`nurBis`), eingebettet/eingerückt, nie freistehend.
     Fall 3 `frist` (9 Felder): KEINE Gültigkeits-Zeile mehr — eine Frist ist keine Gültigkeit
       (nimmt etwas weg, statt zu enden/beginnen). Die eigene, bereits bestehende Form ist
       `_fristHinweisFuerFeld` (eigener Absatz direkt am Feld, s. `renderSektor`) — hier nichts.
     Fall 4 keine Marke, nichts gesetzt: keine Zeile, kein Block, nichts. Löst CW-5/-8
       (Geburtsdatum, Trennungsdatum) — vorher erschien dort ein zugeklapptes Angebot ohne
       jeden Bezug.

   GESETZT BLEIBT SICHTBAR, UNABHÄNGIG VON DER MARKE — dieselbe Grenze wie zuvor: eine
   Angabe zu verstecken, die schon steht, wäre schlimmer als ein Bedienelement zuviel.

   Im Lesemodus (`darf=false`) erscheint sie nur, wenn eine Gültigkeit GESETZT ist — dieselbe
   Grenze wie bei „Ausdrücklich keine" darüber. */
function feldGueltigkeitZeileHTML(sektorId, feldId, feld, darf, schreibwegVerdrahtet) {
  if (!sektorId || !feldId || !feld) return '';
  // Fall 3: eine Frist ist keine Gültigkeit — eigene Form (_fristHinweisFuerFeld) trägt das,
  // hier ausdrücklich nichts, auch nicht zugeklappt.
  if (feldHatMarke(sektorId, feldId, 'frist')) return '';
  const mitLaeuftAb = feldHatMarke(sektorId, feldId, 'laeuftAb');
  const mitGiltAb = !mitLaeuftAb && feldHatMarke(sektorId, feldId, 'giltAb');
  const mitMarke = mitLaeuftAb || mitGiltAb;
  if (feld.typ !== 'datum' && !mitMarke) return '';
  const g = feldGueltigkeitLesen(sektorId, feldId) || { von: null, bis: null };
  const gesetzt = !!(g.von || g.bis);
  // Fall 4: keine Marke UND nichts gesetzt — nichts zu zeigen, auch nicht zugeklappt.
  if (!mitMarke && !gesetzt) return '';
  if (!darf && !gesetzt) return '';
  /* A320/N1: ohne erreichbaren Schreibweg keine EINGABE. Eine gesetzte Angabe wird weiterhin
     ANGEZEIGT — sie zu verstecken wäre schlimmer, und Text behauptet keinen Schreibweg. */
  const nurAnzeige = !darf || !schreibwegVerdrahtet;
  /* M1 Zug 5 / Zug 1 (18.08.2026) — KEIN ZWEITES „gültig bis" AN DERSELBEN ZEILE, UND
     NEUGESTALTUNG (24.08.2026): DASSELBE GILT SPIEGELBILDLICH FÜR `giltAb`. Bei `laeuftAb`
     IST das Feld selbst der Träger des `bis` (`feldRohwertSetzen`); bei `giltAb` ist es seit
     A445 der Träger des `von` — derselbe Mechanismus, das andere Ende. Eine zweite Eingabe
     für den Wert, den das Feld schon zeigt, wäre in beide Richtungen dieselbe Doppelung
     („welches gilt?"). Wo `laeuftAb` sitzt, bleibt nur `von` übrig; wo `giltAb` sitzt, nur
     `bis` — die Beschriftung des Feldes trägt die andere Hälfte der Aussage. */
  const nurVon = mitLaeuftAb;
  const nurBis = mitGiltAb;
  /* ── STATION 6 (A445, 21.08.2026) — DIE ANWENDUNG FRAGT ENDLICH ─────────────────────────
     GEMESSEN VOR DEM BAU (`tools/gueltigkeitsbeginn-messen.js`, sieben Stationen mit
     Positivkontrolle): Speicher, Schreibweg, Eingabefeld, Leseweg, Antwort und Export standen
     ALLE — `feldGiltAm` beantwortet „gilt das am Stichtag?" seit dem 18.08. und behandelt das
     `von` korrekt. **Es rief sie nur niemand.** Ein Vorkommen im Kern, und das war ihre eigene
     Definition; null in der Lese-App. Die Bürgerin konnte ein „gilt ab" in der Zukunft
     eintragen, und nichts sagte ihr, dass die Sache noch nicht gilt.

     DAMIT IST DIE PRÄMISSE DES AUFTRAGS ZUR HÄLFTE WIDERLEGT: die Lücke war nicht leer, sie
     war eine einzige fehlende Frage.

     EINE ENTSCHEIDUNGSSTELLE, NICHT ZWEI: ob etwas gilt, entscheidet `feldGiltAm` — hier wird
     nichts nachgerechnet. Abgelesen wird allein, WELCHES der beiden Enden der Grund ist, und
     zwar mit demselben Tages-Primitiv (`heuteLokal`), das `feldGiltAm` benutzt. Das Ende
     („abgelaufen") bekommt hier bewusst KEINEN zweiten Hinweis: dafür stehen das Prüfblatt und
     die Feld-Beschriftung, und ein zweiter Ablauf-Text wäre genau der doppelte Pfad. */
  const _nochNicht = gesetzt && !!g.von && heuteLokal() < g.von
    && feldGiltAm(sektorId, feldId, new Date()) === false;
  const _standHTML = _nochNicht
    ? textElement('span', 'class="gueltigkeit-stand"', STRINGS.gueltigkeitNochNicht) : '';
  if (nurAnzeige) {
    if (!gesetzt) return '';
    const teile0 = [];
    // Spiegelbildlich zur Eingabe: wo giltAb sitzt, zeigt das Feld selbst schon `von" — die
    // Anzeige nennt nur, was das Feld NICHT schon sagt.
    if (g.von && !nurBis) teile0.push(escapeHTML(satzMit(STRINGS.gueltigkeitVonDatum, { datum: datumAnzeigen(g.von) || g.von })));
    if (g.bis && !nurVon) teile0.push(escapeHTML(satzMit(STRINGS.gueltigkeitBisDatum, { datum: datumAnzeigen(g.bis) || g.bis })));
    if (!teile0.length) return '';
    return '<div class="gueltigkeit-zeile ist-gesetzt">' + teile0.join(' · ') + _standHTML + '</div>';
  }
  const bezug = escapeHTML(sektorId) + '.' + escapeHTML(feldId);
  /* Der Vorschlag steht NUR, wo die Marke sitzt, und er füllt nur das Eingabefeld — ohne
     Bestätigung entsteht kein Eintrag in `data.feldGueltigkeit`. Vorschlagen, nie setzen:
     dieselbe Linie wie die Erkennungstabelle, die nie automatisch anlegt. */
  const vorschlag = (mitMarke && !gesetzt) ? feldGueltigkeitVorschlag(sektorId, feldId) : '';
  const felderHTML =
    (nurBis ? '' :
      '<div class="gueltigkeit-feld"><span>' + escapeHTML(STRINGS.gueltigkeitVon) + '</span>'
      + _datumDreifeldHTML('data-gueltig-von="' + bezug + '"', ' aria-label="' + escapeAttr(STRINGS.gueltigkeitVon) + '"', DATUM_JAHR_MIN_WEIT + '-01-01', _datumJahrMaxZukunft() + '-12-31', String(g.von || ''), false) + '</div>')
    + (nurVon ? '' :
       '<div class="gueltigkeit-feld"><span>' + escapeHTML(STRINGS.gueltigkeitBis) + '</span>'
       + _datumDreifeldHTML('data-gueltig-bis="' + bezug + '"', ' aria-label="' + escapeAttr(STRINGS.gueltigkeitBis) + '"', DATUM_JAHR_MIN_WEIT + '-01-01', _datumJahrMaxZukunft() + '-12-31', String(g.bis || ''), false) + '</div>')
    + (vorschlag
        ? '<button type="button" class="btn-mini" data-gueltig-vorschlag="' + bezug + '" data-gueltig-vorschlag-wert="'
          + escapeHTML(vorschlag) + '">' + escapeHTML(STRINGS.gueltigkeitVorschlagKnopf) + '</button>'
        : '');
  // An diesem Punkt gilt immer mitMarke||gesetzt (der einzige Weg hierher ohne Marke ist
  // gesetzt=true, s. Fall-4-Ausstieg oben) — die frühere dritte, zugeklappte Form entfällt
  // damit ersatzlos: genau DAS war das an jedem Datumsfeld sichtbare, bezugslose Angebot,
  // das die Neugestaltung abschafft.
  // Fall 1/2 (Entscheidung 24.08.2026): eigene Modifikator-Klasse fürs CSS — verschmolzen
  // (Fall 1, wird von feldZeileHTML INS Feld selbst injiziert) bzw. eingebettet/eingerückt
  // (Fall 2, bleibt an ihrer Stelle nach dem Feld).
  const klasse = mitLaeuftAb ? ' gueltigkeit-zeile--verschmolzen'
    : (mitGiltAb ? ' gueltigkeit-zeile--eingebettet' : '');
  return '<div class="gueltigkeit-zeile ist-offen' + klasse + '">' + felderHTML + _standHTML + '</div>';
}

/* U2-ADR-167 (23.08.2026) — die leise Prüf-Rhythmus-Änderung an der Feldzeile selbst.
   „Drei Entscheidungen", Punkt 1: „kein Hinweis beim Öffnen, keine Sammelmeldung,
   kein Zähler. Eine Zeile an der Stelle, an der das Feld ohnehin steht. Wer die Stelle nicht
   aufsucht, wird nicht behelligt."

   GATED WIE `feldGueltigkeitZeileHTML` DANEBEN: die Funktion liest ihren eigenen Zustand
   (`feld._pruefIntervallVorherigerWert`, gesetzt beim Aktualisieren einer Modul-Definition,
   s. `plan.feldDefinitionen`-Übernahme) und liefert sonst ''. Kein Rendern verändert diesen
   Zustand — eine Anzeige-Funktion darf nie Daten schreiben (dieselbe Regel, die
   „zweimal rendern ergibt zweimal dasselbe" verlangt).

   WAS HIER BEWUSST FEHLT: ein Weg für die Bürgerin, einen EIGENEN Prüf-Rhythmus für ein
   Modul-Feld zu setzen (die Linie „vorschlagen, nie setzen" aus dem Auftrag). Der existiert
   für Dokumente (`dokumentSetzen(..., 'pruefIntervallMonate', …)`), für Modul-Felder an
   Sektoren aber nicht — das wäre ein eigener Bau. Ohne ihn bleibt diese Ansage dauerhaft
   sichtbar, bis eine künftige Erweiterung sie quittierbar macht; das ist eine benannte Lücke,
   keine stillschweigende. */
/* Import of a scanned document, interface: a button at the target field, a dialog with file choice, preview and apply. A picture of the code is
   read by the embedded Data Matrix extract (vdDataMatrix, @vd-lib zxing-library); without it the text file remains. The texts come from the
   language module under the names that the format module gives (`texts`). */
function _scanText(format, name) { return _textOr((format.line.texts || {})[name], ''); }
function scanButtonsHTML(fieldId, area) {
  return scanFormats().filter((f) => f.line.feld === fieldId && _areaOfField(fieldId) === area).map((f) => '<div class="field-scan"><button type="button" class="btn btn-sek btn-klein" data-scan-import="' + escapeAttr(f.id) + '">'
    + escapeHTML(_scanText(f, 'button')) + '</button></div>').join('');
}

// Reads a Data Matrix code from RGBA pixels; gives the text (ISO-8859-1) or null. Without the embedded extract null.
function dataMatrixRead(rgba, width, height) {
  if (typeof vdDataMatrix === 'undefined' || !vdDataMatrix) return null;
  const Z = vdDataMatrix;
  const lum = new Uint8ClampedArray(width * height);
  for (let i = 0; i < width * height; i++) {
    const a = rgba[4 * i + 3];
    lum[i] = a < 128 ? 255 : ((rgba[4 * i] * 299 + rgba[4 * i + 1] * 587 + rgba[4 * i + 2] * 114) / 1000);
  }
  const hints = new Map([[Z.DecodeHintType.TRY_HARDER, true], [Z.DecodeHintType.CHARACTER_SET, 'ISO-8859-1']]);
  try {
    const bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(lum, width, height)));
    return new Z.DataMatrixReader().decode(bitmap, hints).getText();
  } catch (_) { return null; }
}

function _scanFileText(buffer) {
  const bytes = new Uint8Array(buffer);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch (_) { return new TextDecoder('iso-8859-1').decode(bytes); }
}

async function _scanImageText(file) {
  if (typeof vdDataMatrix === 'undefined' || !vdDataMatrix) throw new Error('scan:no-image-reader');
  const image = _imageWithinLimit(await createImageBitmap(file));
  let pixels;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const cx = canvas.getContext('2d');
    cx.drawImage(image, 0, 0);
    pixels = cx.getImageData(0, 0, image.width, image.height);
  } finally { if (typeof image.close === 'function') image.close(); }
  const text = dataMatrixRead(pixels.data, pixels.width, pixels.height);
  if (typeof text !== 'string' || !text) throw new Error('scan:no-code');
  return text;
}

async function scanReadFiles(id, files) {
  const plans = [];
  for (const d of Array.from(files || [])) {
    const image = !!(d.type && d.type.startsWith('image/'));
    if (!(Number(d.size) <= (image ? SCAN_IMAGE_MAX_BYTES : SCAN_FILE_MAX_BYTES))) return { ok: false, failed: 'too-large' };
    const text = image ? await _scanImageText(d) : _scanFileText(await d.arrayBuffer());
    const r = scanRead(id, text);
    if (!r.ok) return r;
    plans.push(r.plan);
  }
  if (!plans.length) return { ok: false, failed: 'empty' };
  if (plans.length === 1 && plans[0].pages === 1) return { ok: true, plan: plans[0] };
  return scanJoin(id, plans);
}

// The lines of the preview, with the strength as in the output; if the import corrects an earlier entry, its amount so far stands beside it.
function scanPreviewLines(id, plan) {
  const line = formatAngaben(id);
  return _scanMatch(line, plan, _scanHeldList(line)).map((r) => {
    const plain = String(r.entry.text || ''), name = r.fields.name || '', suffix = ENTRY_SUFFIXES.map((f) => _chipFeldText(r.fields, f)).filter(Boolean).join(' ');
    const shown = r.text !== plain ? r.text : suffix && plain.startsWith(name) ? name + ' ' + suffix + plain.slice(name.length) : plain;
    return r.former ? labelledAddition(shown, labelled(STRINGS.importVorhanden, r.former)) : shown;
  });
}
// The sentence about everything that the document says and the import does not take; empty if there is nothing.
function scanNotImported(id, plan) {
  const open = (plan && Array.isArray(plan.notImported)) ? plan.notImported : [];
  return open.length ? _textOr((formatAngaben(id).texts || {}).notImported, STRINGS.importVerworfenZeile).replace('{liste}', () => listed(open)) : '';
}
// The preview is built as DOM with textContent, without an HTML sink: names and entries come from a file of somebody else.
function _scanPreviewSet(target, format, r) {
  const say = (name) => _scanText(format, name);
  const element = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
  const listOf = (className, texts) => { const ul = element('ul', className); for (const t of texts) ul.appendChild(element('li', '', t)); return ul; };
  if (!r.ok) {
    const text = r.failed === 'pages-missing' ? say('pagesMissing').replace('{seiten}', () => listed(r.missing)) : say(r.failed === 'no-image-reader' ? 'noImageReader' : 'failed');
    target.replaceChildren(element('p', 'scan-message', text));
    return;
  }
  const p = r.plan, parts = [];
  if (p.person && p.person.name) parts.push(element('p', 'scan-head', say('person').replace('{name}', () => p.person.name)));
  parts.push(element('p', 'scan-head', say('entries').replace('{n}', () => String(p.entries.length))), listOf('scan-list', scanPreviewLines(format.id, p)));
  const open = scanNotImported(format.id, p);
  if (open) parts.push(element('p', 'scan-head', open));
  target.replaceChildren(...parts);
}

function flowScanImport(id) {
  const format = scanFormat(id);
  if (!format) return;
  let result = null;
  ui.modal({
    titel: _scanText(format, 'button'),
    koerperHTML: '<label class="scan-file">' + escapeHTML(_scanText(format, 'file'))
      + ' <input type="file" multiple accept=".xml,.txt,text/xml,image/png,image/jpeg,image/webp,image/gif,image/heic" data-scan-file="1"></label>'
      + '<div class="scan-preview" data-scan-preview="1" aria-live="polite"></div>',
    primaerLabel: _scanText(format, 'apply'),
    onPrimaer: (close) => {
      if (!result || !result.ok) return;
      const r = scanApply(id, result.plan);
      if (typeof close === 'function') close();
      stillGesichertMelden(_scanText(format, 'applied').replace('{neu}', () => String(r.added)).replace('{schonDa}', () => String(r.present)));
      renderContent();
    },
  });
  const box = document.getElementById('modal-inhalt');
  const input = box && box.querySelector('[data-scan-file]');
  const preview = box && box.querySelector('[data-scan-preview]');
  if (!input || !preview) return;
  input.addEventListener('change', async () => {
    try { result = await scanReadFiles(id, input.files); } catch (e) { result = _scanFailed(e); }
    _scanPreviewSet(preview, format, result);
  });
}

if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', (ev) => {
    const target = ev.target && ev.target.closest ? ev.target.closest('[data-scan-import]') : null;
    if (target) { ev.preventDefault(); flowScanImport(target.getAttribute('data-scan-import')); }
  });
}
function feldPruefIntervallHinweisHTML(feldId, feld) {
  if (!feldId || !feld || !Number.isInteger(feld._pruefIntervallVorherigerWert)) return '';
  const neuGesetzt = Number.isInteger(feld.pruefIntervallMonate) && feld.pruefIntervallMonate > 0;
  const text = (neuGesetzt ? STRINGS.pruefIntervallGeaendertHinweis : STRINGS.pruefIntervallEntfallenHinweis)
    .replace('{alt}', String(feld._pruefIntervallVorherigerWert))
    .replace('{neu}', neuGesetzt ? String(feld.pruefIntervallMonate) : '');
  return '<p class="feld-hint feld-pruefintervall-hinweis">' + escapeHTML(text) + '</p>';
}

// „Ausdrücklich keine" (12.08.2026) — Bedienzeile für die fünf IPS-Pflichtbereiche
// in Gesundheit. Erscheint NUR, solange das Feld leer ist (ausgefüllt schließt den dritten
// Zustand aus — kein vierter Zustand, s. Auftrag Zug 1). Im Lesemodus (darf=false) bleibt nur
// die Aussage sichtbar, kein Knopf — dieselbe Read-only-Grenze wie beim Rest der Feld-Zeile.
function ausdruecklichKeineZeileHTML(sektorId, feldId, roh, darf) {
  if (!_ausdruecklichKeineErlaubt(sektorId, feldId)) return '';
  if (geruestKeineDeklariert(sektorId, feldId)) return '';   // im Gerüst steht der Chip „Keine“ unter der Liste (geruestKeineChipHTML), nicht diese Zeile
  if (_wertGiltAlsBefuellt(roh)) return '';
  const label = _noneSentence(sektorId, feldId);
  const gesetzt = ausdruecklichKeineGesetzt(sektorId, feldId);
  if (!gesetzt && !darf) return '';    // Lesemodus, nichts erklärt → keine Zeile (wie „leer" sonst auch)
  const bezug = escapeHTML(sektorId) + '.' + escapeHTML(feldId);
  if (gesetzt) {
    const datum = _datumDeutsch((ausdruecklichKeineDatum(sektorId, feldId) || '').slice(0, 10));
    return '<div class="ausdruecklich-keine-zeile ist-gesetzt">'
      + '<span>' + escapeHTML(label) + ' — ' + escapeHTML(satzMit(STRINGS.ausdruecklichKeineErklaertAm, { datum })) + '</span>'
      + (darf ? (' <button type="button" class="btn btn-sek btn-klein" data-ausdruecklich-keine-zuruecknehmen="' + bezug + '">'
          + escapeHTML(STRINGS.ausdruecklichKeineZuruecknehmen) + '</button>') : '')
      + '</div>';
  }
  return '<div class="ausdruecklich-keine-zeile">'
    + '<button type="button" class="btn btn-sek btn-klein" data-ausdruecklich-keine-setzen="' + bezug + '">' + escapeHTML(label) + '</button>'
    + '</div>';
}

/* Browser-Befund (Abnahme 12.08.2026): Chip-Felder (allergien/medikamente/krankheiten) und
   das einfache Textfeld (implantate) speichern über den Blur/Change-Autosave in
   `bearbeitungSpeichern()` OHNE vollen Re-Render („nur falten" — Kommentar an der Aufrufstelle,
   bewusst so, damit Fokus/Cursor beim Tippen erhalten bleiben). Der DATEN-Zustand war nach dem
   Auto-Löschen (s. `_ausdruecklichKeineAutoLoeschen`) korrekt — die Bürgerin sah aber „Allergie
   gegen Penicillin" UND „Ausdrücklich keine Allergien — erklärt am …" gleichzeitig auf dem
   Schirm, weil die einmal gerenderte Zeile stehen blieb. Dieselbe Fehlerklasse wie die
   ZUSTAND-Behauptungen dieses Auftrags (Zug 4 der Prüfebene, 12.08.2026) — nur diesmal am
   eigenen, frisch gebauten Feature gefunden statt an einem bestehenden. Chirurgischer DOM-
   Nachzug statt vollem Re-Render, damit die bewusste „nur falten"-Entscheidung an dieser
   Stelle nicht aufgehoben wird. */
function _ausdruecklichKeineDomNachziehen(t) {
  if (!t || !t.getAttribute) return;
  const feldId = t.getAttribute('data-edit') || t.getAttribute('data-chip-liste')
    || t.getAttribute('data-edit-override') || null;
  if (!feldId || !_ausdruecklichKeineErlaubt(aktiverSektorId, feldId)) return;
  const wert = document.querySelector('.feld-wert[data-feld="' + feldId + '"]');
  const zeile = wert && wert.closest ? wert.closest('.feld-zeile') : null;
  const block = zeile && zeile.querySelector ? zeile.querySelector('.ausdruecklich-keine-zeile') : null;
  if (block) block.remove();   // Auto-Löschen ist bereits erfolgt — dieser Block ist jetzt falsch
}

/* Kette Auftrag 1, Zug 3 — die Meldung. SAGEN, NICHT SPERREN: der Wert ist zu diesem Zeitpunkt
   bereits gespeichert; diese Funktion ändert nichts daran und kann nichts verhindern. Sie steht
   NACH dem Speichern und nicht davor, damit das auch im Code sichtbar bleibt. */
function _pruefzifferMelden(sektorId, feldId, wert, unterfeldId, label) {
  const h = pruefzifferHinweis(sektorId, feldId, wert, unterfeldId);
  if (!h) return null;
  if (typeof ui !== 'undefined' && ui.toast) {
    ui.toast((STRINGS.pruefzifferHinweis || '').replace('{feld}', label), 'warn');
  }
  return h;
}
// Sektor-Feld (Top-Level) aus dem Autosave-Pfad. Dieselbe Attribut-Allowlist wie
// `_ausdruecklichKeineDomNachziehen` — ein Feld mit Prüfziffer ist heute immer ein Textfeld.
function _pruefzifferAusDomMelden(t) {
  if (!t || !t.getAttribute) return null;
  const feldId = t.getAttribute('data-edit') || t.getAttribute('data-edit-override') || null;
  if (!feldId) return null;
  const def = (typeof feldDefFuer === 'function') ? feldDefFuer(aktiverSektorId, feldId) : null;
  return _pruefzifferMelden(aktiverSektorId, feldId, feldRohwert(aktiverSektorId, feldId), null, def && def.label);
}
// Listen-Eintrag: jedes Unterfeld mit Prüfziffer (heute genau eines — die IBAN in `konten`).
function _pruefzifferEintragMelden(sektorId, feld, eintrag) {
  for (const uf of ((feld && feld.unterFelder) || [])) {
    if (!pruefzifferArtFuer(sektorId, feld.id, uf.id)) continue;
    const h = _pruefzifferMelden(sektorId, feld.id, (eintrag || {})[uf.id], uf.id, uf.label);
    if (h) return h;   // eine Meldung je Eintrag genügt — zwei Toasts übereinander liest niemand
  }
  return null;
}

// U2-ADR-089 Teil A Block 1 (17.07.) — Speicher-Sperren für einen Listen-Eintrag, VOR der
// eigentlichen Mutation geprüft. Drei unabhängige Gründe:
// (1) Pflicht: `uf.pflicht` war bisher nur ein visueller Marker (listenEintragInputsHTML) ohne
//     echte Durchsetzung — kein bestehendes Unterfeld trug bisher pflicht:true, diese Prüfung
//     aktiviert die Markierung erstmals als echte Sperre, ohne Bestandsverhalten zu ändern.
// (2) Einzigartigkeit (nur `vorsorge_instrumente`): bei einzigartigem typ(+art) darf kein
//     zweiter Eintrag entstehen — ausgenommenIndex schließt den gerade bearbeiteten Eintrag
//     selbst von der Kollisionsprüfung aus (Bearbeiten bleibt uneingeschränkt möglich).
// (3) Datum-Plausibilität (Nachbesserung 20.07.2026, Geräte-Befund file://): `_datumPlausibel`
//     existierte schon, griff aber nirgends im Speicherpfad — ein natives Browser-Datumsfeld
//     (damals noch im Kern; heute drei Felder) kann beim Freitext-Tippen ins Jahres-Teilfeld einen unplausiblen Wert liefern (z. B. eine
//     fünfstellige Jahreszahl), min/max am Input verhindert das nicht zuverlässig. Hier blockt
//     die Prüfung VOR jeder Mutation — das Modal bleibt offen, der Eintrag wird nie mit dem
//     Fehlwert gespeichert, daher kann Anzeige/Datensatz hier nie auseinanderlaufen (anders als
//     im Sektorfeld-Pfad, s. bearbeitungSpeichern).
/* Das Unterfeld, das die genauere Art eines Eintrags trägt: Das Bereichsmodul nennt es am Oberbegriff (`unterdrueckeInZusammenfassungWennGesetzt`). */
function _genauereArtFeld(feld) {
  const ober = ((feld && feld.unterFelder) || []).find((u) => u && typeof u.unterdrueckeInZusammenfassungWennGesetzt === 'string');
  return ober ? ober.unterdrueckeInZusammenfassungWennGesetzt : null;
}
function _listenEintragPruefen(sektorId, feldId, feld, eintrag, ausgenommenIndex) {
  // F7 Zug1 (F7/K7, 09.08.2026): dritter Schreibweg neben Wizard und generischem
  // Sektor-Pfad — Listen-Unterfelder trugen bisher nur pflicht+datum. Hier liegt die ECHTE
  // Feld-Definition vor (anders als im Sektor-/Situations-Pfad), darum direkt feldValidieren(uf, …)
  // statt der DOM-Attribut-Variante. Ausgeblendete conditional-Felder bleiben ungeprüft — wie
  // liesEintragAusDOM sie nicht sammelt (U2-ADR-064).
  const bisher = ausgenommenIndex >= 0 ? (((data && data.sektoren && data.sektoren[sektorId]) || {})[feldId] || [])[ausgenommenIndex] || {} : {};
  for (const uf of (feld.unterFelder || [])) {
    if (!feldSichtbar(uf, eintrag, feld.unterFelder)) continue;
    const r = _auswahlPruefen(uf, eintrag[uf.id], bisher[uf.id]);
    if (!r.ok) return { ok: false, grund: r.grund, feldId: uf.id };
  }
  // U2-ADR-279: über die Rolle statt über den hartkodierten Feldnamen — additiv, sektorId
  // kommt hier bereits vom Aufrufer, `instrumenteListe` zeigt heute nur auf 'provisionInstruments'.
  const artFeld = _genauereArtFeld(feld), art = artFeld ? eintrag[artFeld] : null;
  if (bereichFeldHatRolle(sektorId, feldId, 'instrumenteListe') && instrumentTypeOf(eintrag) && _instrumentEinzigartig(instrumentTypeOf(eintrag), art)) {
    const liste = (data && data.sektoren && data.sektoren[sektorId] && data.sektoren[sektorId][feldId]) || [];
    const kollision = liste.some((r, i) => r && i !== ausgenommenIndex && instrumentTypeOf(r) === instrumentTypeOf(eintrag) &&
      (art == null || r[artFeld] === art));
    if (kollision) return { ok: false, grund: 'einzigartig' };
  }
  return { ok: true };
}
function _listenEintragFehlerToast(grund) {
  if (!ui || !ui.toast) return;
  // F7 Zug1: grund kann jetzt jeder feldValidieren-Wert sein (zahl/auswahl/laenge/min/max/…),
  // nicht mehr nur datum/pflicht — wizardFehlerText kennt bereits alle, kein neues Text-Mapping.
  const text = grund === 'einzigartig' ? STRINGS.instrumentEinzigartigHinweis : wizardFehlerText(grund);
  ui.toast(text, 'info');
}

/* ── Listen-Eintrag Modal-Flows (UI-Brücken) ────────────────────────────────
   Die Browser-UI öffnet ein Modal mit listenEintragInputsHTML als Body, liest die
   Sub-Werte zurück (liesEintragAusDOM) und ruft die Mutations-Funktionen aus
   sektor-frei. Inline-Anlage neuer Personen/Institutionen läuft über
   flowRefNeueEntitaet — bei „__neu__"-Auswahl im Dropdown. */

// Karteileiche-Rollback (keine tragende ADR, s. U2-ADR-091 „offener Verdachtsfall"). Der Inline-Editor im Eintrags-Modal
// (_refSubPickerVerdrahten, „+ neue Person") schreibt die Person SOFORT ins Register; committet
// wird der Eintrag aber erst mit dem Speichern-Klick. Wird der äußere Dialog abgebrochen, bliebe
// eine unreferenzierte Person zurück. Dieser Modul-Zustand merkt die in DER LAUFENDEN Modal-Sitzung
// provisorisch angelegten Personen-IDs; beide Eintrags-Flows setzen ihn beim Öffnen zurück, füllen
// ihn über den Inline-Editor und leeren ihn beim Speichern (dort ist die Person gewollt) bzw. rollen
// beim Abbruch zurück. Der Dialog hat genau einen Host, aber im Bereich stehen seit Oktober 2026 Zeilen mehrerer Listen zugleich
// offen (Befund NEUE-PERSON-VERSCHWINDET, 27.12.2026): jede gemerkte Person trägt darum die Liste, in deren Zeile sie entstand
// (`list`, im Dialog null), und Zurücknehmen und Vergessen gelten nur für die eigene. Probe: tests/new-person-stays-with-its-row.test.js.
let _eintragModalNeuePersonen = [];
function _keepNewPersons(list) { _eintragModalNeuePersonen = _eintragModalNeuePersonen.filter((p) => p.list !== list); }
// Steht die Person in einer offenen Auswahl außerhalb des verworfenen Eintrags, ist sie gewollt, auch wenn noch nichts gespeichert ist.
// Die Mehrfachauswahl hält ihre Wahl in einem verborgenen Feld (`data-edit-refm`), nicht in einem select.
function _chosenInAnOpenEntry(id, own) {
  return ['select', 'input[data-edit-refm]'].flatMap((s) => Array.from(document.querySelectorAll(s))).some((sel) => sel.value === id && !(own && own.contains && own.contains(sel)));
}
// Beim Abbruch: die in dieser Sitzung neu angelegten Personen entfernen, die von NICHTS referenziert
// werden. Vorbestehende Personen stehen nie in der Liste (nur der Inline-Editor füllt sie); eine
// irgendwo referenzierte wird verschont (die Grenze — schlimmer als eine Karteileiche wäre, eine
// anderswo verwendete Person aus dem Register zu tilgen). Liefert die Zahl der entfernten.
function _eintragModalAbbruchRollback(list, row) {
  const own = row || document.getElementById('modal-inhalt');   // der verworfene Eintrag: die Zeile oder der Dialog
  let entfernt = 0;
  for (const { id } of _eintragModalNeuePersonen.filter((p) => p.list === list)) {
    if (!_personIrgendwoReferenziert(id) && !_chosenInAnOpenEntry(id, own)) {
      try { personLoeschen(id); entfernt++; } catch (_) {}   // schon weg → tolerieren
    }
  }
  _keepNewPersons(list);
  return entfernt;
}

/* Der Dialog „Neuer Eintrag“/„Eintrag bearbeiten“ nahm den Fokus nicht, er blieb beim Auslöser (gemessen 07.10.2026 mit echtem
   Klick): wer per Tastatur oder Bildschirmleser arbeitet, stand hinter dem Dialog. Jetzt steht der Fokus im ersten Feld; beim
   Abbrechen kehrt er zum Auslöser zurück (nach dem Speichern übernimmt die Wiederherstellung der Sicht). */
function _eintragDialogErstesFeld() {
  const box = document.getElementById('modal-inhalt');
  const form = box && box.querySelector('.liste-eintrag-form');
  const bedienbar = new Set(['input', 'select', 'textarea', 'button']);
  const erstes = form && Array.prototype.find.call(form.querySelectorAll('*'), (el) =>
    bedienbar.has(el.tagName.toLowerCase()) && !el.disabled && el.type !== 'hidden' && !(el.closest && el.closest('[hidden]')));
  if (erstes && erstes.focus) { try { erstes.focus({ preventScroll: true }); } catch (_) { erstes.focus(); } }
}
function _eintragDialogFokusZurueck(ausloeser) {
  if (!ausloeser || !ausloeser.focus) return;
  setTimeout(() => { if (ausloeser.isConnected) { try { ausloeser.focus({ preventScroll: true }); } catch (_) { ausloeser.focus(); } } }, 0);
}
/* `schreiben` (Befund ANFRAGE-NACHTRAGEN-CODELISTE, 19.10.2026): derselbe Dialog für das Nachtragen in Anfrage und
   Zusammenstellen. Ist er gegeben, legt ER den Eintrag ab (über den gemeinsamen Nachtrage-Weg) und meldet {ok}; bei ok:false
   bleibt der Dialog offen — wie bei einer Prüfung, die nicht besteht. */
function flowListenEintragHinzufuegen(sektorId, feld, vorbelegt, schreiben, alleAngaben) {
  if (imVorschau()) { flowDepotAnlegen(); return; }   // Setup-first: kein Listen-Eintrag vor dem Akteur — erst einrichten
  const _ausloeser = document.activeElement;   // Fokus kehrt beim Abbrechen dorthin zurück (08.10.2026)
  // Muster B: VOR dem Modal-Öffnen merken — sonst überschreibt das Tippen IM Modal die Spur des
  // zuvor auf der Sicht offenen Eingabefelds, bevor onPrimaer das Rendern auslöst.
  const _zustandVorModal = _scrollUndFokusMerken();
  _keepNewPersons(null);   // 1a: Sitzung frisch starten
  const koerperHTML = listenEintragInputsHTML(feld, vorbelegt || {}, { alleAngaben: alleAngaben === true });
  ui.modal({
    titel: STRINGS.listenEintragTitelNeu,
    koerperHTML,
    primaerLabel: STRINGS.btnSpeichern,
    onPrimaer: (schliessen) => {
      const modalEl = document.getElementById('modal-inhalt');
      chipEingabenUebernehmen(modalEl);   // offener Chip-Text zählt: erst übernehmen, dann lesen
      const eintrag = liesEintragAusDOM(modalEl, feld);
      const pruef = _listenEintragPruefen(sektorId, feld.id, feld, eintrag, -1);
      if (!pruef.ok) { _listenEintragFehlerToast(pruef.grund); return; }   // Modal bleibt offen
      if (typeof schreiben === 'function') {
        const r = schreiben(eintrag);
        if (!r || !r.ok) return;                                            // Modal bleibt offen; gemeldet hat der Schreiber
      } else listenEintragHinzufuegen(sektorId, feld.id, eintrag);
      _pruefzifferEintragMelden(sektorId, feld, eintrag);   // Kette Auftrag 1, Zug 3 — nach dem Speichern
      // C7/U2-ADR-118 (Weg 3): ein Vorsorge-Instrument mit Datum registriert sein Standard-Dokument
      // (dieselbe Registrierung wie der Wizard-Abschluss). Ohne Datum entsteht nichts.
      if (bereichFeldHatRolle(sektorId, feld.id, 'instrumenteListe')) instrumentDokumentNachtragen(eintrag, new Date());
      _keepNewPersons(null);   // 1a: Speichern = gewollt, nichts zurückrollen
      if (typeof schliessen === 'function') schliessen();
      renderContent();   // N5: Default erhält bereits — die anschließende Wiederherstellung trägt trotzdem den Vor-Modal-Zustand
      _scrollUndFokusWiederherstellen(_zustandVorModal);
    },
    onAbbrechen: () => { _eintragModalAbbruchRollback(null); _eintragDialogFokusZurueck(_ausloeser); },   // 1a; Fokus zurück zum Auslöser
  });
  _refSubPickerVerdrahten(feld);
  _refMehrfachVerdrahten(document.getElementById('modal-inhalt'), (fid) => (feld.unterFelder || []).find(u => u.id === fid));
  _chipFelderVerdrahten(document.getElementById('modal-inhalt'));
  _listenEintragBedingungVerdrahten(feld);
  _eintragDialogErstesFeld();
}
