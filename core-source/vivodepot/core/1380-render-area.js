function renderSektor(sektorOrId) {
  const s = (typeof sektorOrId === 'string') ? SEKTOR_BY_ID[sektorOrId] : sektorOrId;
  const sektorId = s && s.id;
  const c = document.getElementById('content');
  // Null-/unbekannter Sektor: Leer-Sicht. Tritt auf, wenn der Katalog leer ist oder
  // ein nicht angemeldeter Sektor adressiert wird; kein Crash.
  if (!s) {
    const nichtWirksam = (typeof sektorOrId === 'string') ? _bereichNichtWirksamHTML(sektorOrId) : '';   // lesen ja, gelten nein
    c.innerHTML = nichtWirksam || ('<div class="content-narrow"><div class="hinweis-box">' + STRINGS.bereichLeer + '</div></div>');
    return;
  }
  const sektorDaten = (data && data.sektoren[sektorId]) || {};
  _feldgruppenRuhezustandZuruecksetzen();
  // UX-Spec V „Bürger-Wörter": das technische Andock-Format ist nicht sichtbar — seit 07.10.2026 auch nicht mehr als Tooltip oder
  // Vorlesetext (Entscheidung „keine technischen Markierungen in der Benutzersicht“).
  const darfFruh = Modus.darfBearbeiten();
  // Posten 52 (02.08.2026, die Produktentscheidung, Option A): die Bereichs-Überschrift ist die
  // einzige `<h1>` der App (axe `page-has-heading-one`, damals zehn Sektoren ohne Top-Überschrift).
  // NUR hier — die übrigen `.bereich-kopf h2` (Prüftermine, Mappe, Übergabe-Protokoll,
  // Angehörigen-/Notfall-Sichten u. a.) sind keine Bereichs-Sichten im Sinn des Befunds und
  // bleiben `<h2>`; die CSS-Regel unten deckt darum beide Ebenen, statt sie umzuwidmen.
  // U2-ADR-296 (05.09.2026): "Rand, nicht Fläche" (U2-ADR-236) auf Sektor-Ebene — nur wenn
  // DIESER Sektor aus einem fremden Marken-Modul stammt, sonst kein Rand (die dreizehn
  // eingebauten Sektoren gehören der Datei selbst, kein Modul rahmt sie ein).
  const _fremdeMarke = _bereichFremdeMarkeHerkunft(sektorId);
  let html = '<div class="content-narrow' + (_fremdeMarke ? ' marke-fremd' : '') + '" data-sektor-id="' + escapeHTML(sektorId) + '">' +
    // Kein Format-Hinweis am Kopf (07.10.2026, Entscheidung „keine technischen Markierungen in der Benutzersicht“): das Andock-Format
    // steht in der Bereichs-Definition und im Export, nicht als Tooltip oder Vorlesetext.
    '<div class="bereich-kopf"><span class="ico">' + icon(s.icon, 'iconHeading') + '</span>' +
    '<h1>' + escapeHTML(s.label) + '</h1></div>';
  html += umzugsResteHTML(sektorId, sektorDaten);   // F5: ein beim Umzug nicht übernommener abweichender Wert bleibt sichtbar
  // Bild C — Weg-2-Rückweg: nach einem Verweis-Sprung führt ein „zurück zu <Herkunft>" zurück. Manuelles
  // Wegnavigieren (ein anderer Sektor als das Sprungziel) räumt den Rückweg ab (kein stehender Knopf).
  if (_verweisRueckweg && sektorId !== _verweisRueckweg.ziel) _verweisRueckweg = null;
  if (_verweisRueckweg && sektorId === _verweisRueckweg.ziel) {
    const vonS = SEKTOR_BY_ID[_verweisRueckweg.von];
    html += '<div class="verweis-rueckweg"><button type="button" class="btn btn-sek" data-verweis-zurueck>' + escapeHTML(uiGlyph('back')) + ' ' +
      escapeHTML(STRINGS.verweisZurueck.replace('{von}', (vonS && vonS.label) || _verweisRueckweg.von)) + '</button></div>';
  }
  // IA-Reihenfolge (der Erstlauf-Befund): MIT DEN INHALTEN FÜHREN. Erst die Bürger-Stimme
  // (Einführungstext) und das Deckblatt, dann das Eintragen (Bearbeiten/Fertig + Felder). Die
  // Zusatz-Aktionen (geführte Wizards, Exporte) wandern in einen klar benannten Bereich UNTER
  // den Inhalt — siehe `zusatzHTML` weiter unten. Die Systematik bleibt vollständig erhalten;
  // nur die Reihenfolge führt jetzt mit den Daten.

  // U2-Spec V „Die Stimme": Einführungstext (Bürger-Stimme) direkt unter dem Bereichs-Kopf.
  // Optional; Sektoren ohne Intro überspringen ihn lautlos.
  const einfuehrung = bereichEinfuehrungImKontext(s);
  if (einfuehrung) html += '<p class="sektor-intro">' + escapeHTML(einfuehrung) + '</p>';
  // Deckblatt (Foto + Name) oben, wenn der Bereich es deklariert (data-driven, z. B. Identität).
  // Ein nicht angebotenes, leeres Foto-Feld (RUHENDE FELDER) nimmt das Deckblatt mit; der Name steht in den Feldern.
  const _dbFotoDef = s.deckblatt ? s.sektionen.flatMap((x) => x.felder || []).find((f) => f.id === s.deckblatt.fotoFeld) : null;
  if (s.deckblatt && !(feldNichtAngeboten(_dbFotoDef) && !feldEingetragen(_dbFotoDef, sektorDaten[s.deckblatt.fotoFeld]))) html += deckblattHTML(s, sektorDaten);
  // F6 Zug 3 (10.08.2026): Bedarfsrechnung direkt unter dem Einführungstext, vor den Feldern —
  // dieselbe Position wie B16s Infobox über dem Trinkwasser-Abschnitt.
  if (bereichKann(sektorId, 'bedarfsrechnung')) html += _suppliesHTML(sektorDaten);
  /* E2 — Empty-State. ÜBER den Feldern, nicht statt ihrer: die Leer-Phrase je Feld bleibt
     (Regel §7 der Erfassungs-Regeln), sie ist die wahre Auskunft. Was fehlte, war der Satz
     darüber.

     ZWEI FÄLLE, ZWEI WEGE — gemessen 29.07. ⟦M⟧, und die erste Fassung dieses Baus hatte es
     GENAU VERKEHRT herum. „Ich schaue mich erst einmal um" führt in die passwortlose Vorschau,
     und dort ist `darfBearbeiten()` per Konstruktion false. An `darfFruh` gebunden wäre die
     Karte im gemeinten Fall nie erschienen. Gemessen in Gesundheit: Vorschau 28-mal
     „nicht hinterlegt" bei NULL Eingabefeldern — echte Sitzung 0-mal bei 25.

     In der Vorschau ist der Weg das eigene Depot, nicht das Ausfüllen (es geht dort nicht).
     In der echten Sitzung sind die Eingabefelder selbst schon der Weg; die Karte ordnet ihn
     nur ein. Darum zwei Texte und nicht einer. */
  if (bereichOhneEintraege(s, sektorDaten)) {
    const _vorschau = imVorschau();
    /* Kein eigener CSS-Haken: `hinweis-box` trägt das Aussehen bereits, und eine neue Klasse
       ohne Regel wäre eine ungeprüfte Fläche für die Kontrast- und Trefferflächen-Ebenen. */
    // In der Vorführung ist ein leerer Bereich eine Aussage der Demo (nicht freigegeben), keine Einladung, ein Depot anzulegen.
    if (_vorschau && !imVorfuehrung() && !imBeispiel()) {
      _anlegenKarteImInhalt = true;   // die Karte ist der Weg: der obere Hinweis weicht (renderContent bewertet ihn danach neu)
      html += '<div class="hinweis-box" data-bereich-leer="vorschau">' +
        '<p><strong>' + escapeHTML(STRINGS.bereichOhneEintraegeVorschauTitel) + '</strong></p>' +
        textElement('p', '', STRINGS.bereichOhneEintraegeVorschauText) +
        '<p><button type="button" class="btn" data-umschau-eintragen="1" data-umschau-sektor="' + escapeHTML(sektorId) + '">' +
        escapeHTML(STRINGS.umschauAnlegenKnopf) + '</button></p></div>';
    }
    // Produktentscheidung (30.08.2026): der farbig getönte Erklärkasten für die
    // echte Sitzung ist ERSATZLOS entfallen — alle Bereiche sehen im leeren Zustand jetzt aus
    // wie Identität & Person (neutral, nur die leeren Feldzeilen), kein Salbei/Gold-Kasten mehr.
  }
  // Umbau „immer editierbar": kein „Bearbeiten"-Knopf mehr — die Felder sind dauerhaft
  // Eingabefelder (Schreibrecht = darfFruh). Die optionalen Türen (Erinnerung/Dokumente)
  // stehen NACH den Feldern; das Datei-Sichern läuft über das Topbar-Speichern-Symbol.

  // ── Zusatz-Aktionen (UNTER dem Inhalt) vorbereiten ─────────────────────────────────────────
  // Gebaut wird hier, eingefügt wird WEITER UNTEN (nach Feldern/Mappe, vor der Pausen-Zeile).
  // Inhalt: geführte Wizards („Geführt ausfüllen") + datenlage-adaptive Exporte. Erscheint nur,
  // wenn es wirklich etwas anzubieten gibt; sonst bleibt der Bereich aktionsfrei sauber.
  // „Startseite und Oberfläche" (12.08.2026, Zug 2, Posten 14 Entscheidung B): die
  // Assistenten kommen aus dem Sammelblock „Weitere Möglichkeiten" heraus und stehen jetzt
  // EIGENSTÄNDIG (kein Zwischenschritt mit Umbenennen) — ein Gerätetest hielt fest, dass
  // „Übergänge" innerhalb von „Weitere Möglichkeiten" wie eine Teilmenge davon wirkte. Der
  // verbleibende Sammelblock (Herausgeben/Einlesen/erzeugte Dokumente) trägt jetzt eine
  // Überschrift, die auch nennt, was darunter liegt.
  let assistentenHTML = '';
  {
    let assistentenInhalt = '';
    // Geführter Einstieg (Schnitt 2.2/2.4): Bereiche mit deklariertem Wizard zeigen einen
    // Startknopf, der sich der Datenlage anpasst (leer → erstellen, vorhanden → bearbeiten). Eine
    // primäre `wizardId` plus optionale weitere `wizards` (z. B. Bereich 8: Vollmacht + Patienten-
    // verfügung). Nur bei Schreibrecht und nur, wenn der jeweilige Wizard wirklich existiert.
    if (darfFruh) {
      const wizListe = [];
      if (s.wizardId) wizListe.push(s.wizardId);
      if (Array.isArray(s.wizards)) for (const w of s.wizards) wizListe.push(w);
      // U2-ADR-294: angedockte Assistenten mit `ziel.sektor === sektorId` waren zwar in
      // WIZARD_BY_ID erreichbar (wizardsAlle() lief bereits ein), aber KEIN Aufrufer holte sie
      // hierher — `wizListe` kannte nur die am Sektor-Objekt selbst hartkodierten `wizardId`/
      // `wizards`. Wörtlicher Spiegel dessen, wie bereicheAlle()/situationenAlle() ihre
      // angedockten Einträge an die echten Renderer ziehen.
      for (const w of wizardsAlle()) {
        if (w.angedockt && w.ziel && w.ziel.sektor === sektorId) wizListe.push(w.id);
      }
      // Entdoppeln: derselbe Wizard darf — etwa wenn er in `wizardId` UND `wizards` steht — pro
      // Bereich nur EINEN Startknopf erzeugen. (Unterschiedliche Wizards bleiben erhalten und werden
      // über wizardStartHTML eindeutig beschriftet.)
      const gesehen = new Set();
      const eindeutig = [];
      for (const wid of wizListe) {
        if (gesehen.has(wid) || !WIZARD_BY_ID[wid]) continue;
        gesehen.add(wid);
        eindeutig.push(wid);
      }
      // Knopf-Flut-Inventur 05.07.: ab ZWEI geführten Einstiegen die Startknöpfe hinter einer
      // Aufklapp-Zeile „Geführt ausfüllen" bündeln; ein einzelner Wizard bleibt als direkter Knopf.
      // Vorsorge-UX (Teil 1, 25.07.): im Vorsorge-Bereich werden Instrument-Wizards (Dokument-Zuordnung
      // in WIZARD_DOKUMENT_MAP, hier pvwiz) OHNE Sammel-Überschrift als direkte Knöpfe gezeigt — sie
      // gehören zum jeweiligen Instrument, nicht zu einer parallelen Kategorie; die Anlass-Wizards
      // (pflwiz, heirwiz — kein Instrument) sind unter der sichtbaren Kategorie „Übergänge" gebündelt.
      // Nur der Vorsorge-Sektor; alle anderen Sektoren behalten das bisherige „Geführt ausfüllen".
      if (bereichKann(sektorId, 'vorsorgeRegal')) {
        const instr = eindeutig.filter(w => _eigenerWert(WIZARD_DOKUMENT_MAP, w));
        const anlass = eindeutig.filter(w => !_eigenerWert(WIZARD_DOKUMENT_MAP, w));
        assistentenInhalt += wizardStartListeHTML(instr);
        if (anlass.length) {
          assistentenInhalt += '<details class="wizard-gruppe"><summary>' +
            svgIcon(ICONS.fileText) + ' ' + escapeHTML(STRINGS.wizardUebergaengeTitel) + '</summary>' +
            wizardStartListeHTML(anlass) + '</details>';
        }
      } else if (eindeutig.length >= 2) {
        assistentenInhalt += '<details class="wizard-gruppe"><summary>' +
          svgIcon(ICONS.fileText) + ' ' + escapeHTML(STRINGS.wizardGruppeTitel) + '</summary>' +
          wizardStartListeHTML(eindeutig) + '</details>';
      } else {
        assistentenInhalt += wizardStartListeHTML(eindeutig);
      }
    }
    if (assistentenInhalt) {
      assistentenHTML = '<div class="bereich-assistenten">' + assistentenInhalt + '</div>';
    }
  }

  let zusatzHTML = '';
  {
    let zusatzInhalt = '';
    // „Herausgeben"-Knopf pro Bereich (Export-Durchgang): ein Knopf, der einen kleinen Chooser
    // öffnet (PDF / maschinenlesbar / QR). DATENLAGE-ADAPTIV — erscheint erst, sobald der Bereich
    // Daten trägt (ein leerer Bereich hat nichts herauszugeben). PDF & QR gibt es für JEDEN Bereich;
    // „maschinenlesbar" nur dort, wo ein Format deklariert ist (s.exporte) — das entscheidet der Chooser.
    if (sektorHatDaten(s, sektorDaten)) {
      zusatzInhalt += '<div class="bereich-aktionen herausgeben-block">' +
        '<button class="btn btn-sek" data-herausgeben="' + escapeHTML(sektorId) + '">' +
        svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.herausgebenKnopf) + '</button>' +
        (summaryOccasionForArea(sektorId)
          ? '<button class="btn btn-sek" data-bereich-nur="' + escapeHTML(sektorId) + '">' + escapeHTML(STRINGS.herausgebenBereichNur) + '</button>' : '') +
        '</div>';
    }
    // Vorsorge: das aus den Angaben zusammengestellte Patientenverfügungs-Dokument auch AUSSERHALB
    // des Wizard-Abschlusses erreichbar machen — ansehen/drucken, sobald PV-Angaben vorliegen.
    const _dokKnoepfeInSektion = !!bereichRolle(sektorId, 'vorsorgeDokumenteSektion');   // Befund P25: PV und BV stehen dann in ihrer Sektion
    // Vorsorge (kiwiz-Umzug Schritt B, 25.07.): die aus den kiwiz-Angaben zusammengestellte
    // KI-Verfügung (Testament-Anlage) auch AUSSERHALB des Wizard-Abschlusses erreichbar machen —
    // ansehen/drucken, sobald ki_*-Angaben vorliegen. Wohnt jetzt neben dem PV-Dokument in Vorsorge
    // (kiwiz schreibt/liest die Instrument-Zeile, nicht mehr flach verwaltung).
    // Vorsorge (Vollmacht/Betreuung-Generatoren, Zug 2): die aus den betreuung_*-Angaben
    // zusammengestellte Betreuungsverfügung — ansehen/drucken, sobald Angaben vorliegen (mehrfach:false,
    // wie PV/KI ein einziger Knopf, kein zeilenscharfer wie bei der Vollmacht).
    if (bereichKann(sektorId, 'vorsorgeRegal')) zusatzInhalt += _engineButtonsHTML(_dokKnoepfeInSektion ? false : undefined);
    // Befund UX-DOKUMENT-ABLEGEN (30.10.2026): in jedem Bereich ein Weg, eine Datei (PDF, Foto) als Dokument abzulegen, mit
    // diesem Bereich vorgewählt; bisher ging das nur über „Meine Dokumente“. Wie das Einlesen nur in bearbeitbaren Modi.
    if (Modus.darfBearbeiten() || (imVorschau() && !imVorfuehrung())) {
      zusatzInhalt += '<div class="bereich-aktionen">' +
        '<button class="btn btn-sek" data-dokument-ablegen="' + escapeHTML(sektorId) + '">' +
        svgIcon(ICONS.plus) + ' ' + escapeHTML(STRINGS.bereichDokumentAblegen) + '</button></div>';
    }
    // „Daten einlesen"-Knopf pro Bereich (Import-Welle 1, Spiegelbild zum Herausgeben). NICHT
    // datenlage-adaptiv: gerade ein LEERER Bereich profitiert vom Einlesen (er soll gefüllt werden).
    // Nur in bearbeitbaren Modi (Anker/Sub) — read-only Sichten (Notfall) lesen nichts ein.
    // Einlese-Dichte-Inventur 05.07.: die bereichslokale Tür erscheint nur, wenn dieser Bereich ein
    // EIGENES (kategorie:'sektor') Einlese-Format trägt. Die depot-weiten Formate (json-Wiederher-
    // stellung, b16-Migration, geprüftes Provider-Dokument) sind KEIN Bereichs-Vorgang — sie bleiben
    // über die zentrale Tür + Inhalts-Erkennung erreichbar (importFormatErkennen filtert nicht nach
    // Bereich, jedes Format routet über seine eigene f.sektor-Zuordnung). Ohne diesen Guard verspräche
    // die Tür auf mobilitaet/wohnen/persoenliches „in diesen Bereich", böte aber nur Depot-Weites.
    if ((Modus.darfBearbeiten() || (imVorschau() && !imVorfuehrung())) && importFormateFuerSektor(sektorId).some(f => f.kategorie === 'sektor')) {
      zusatzInhalt += '<div class="bereich-aktionen einlesen-block">' +
        '<button class="btn btn-sek" data-einlesen="' + escapeHTML(sektorId) + '">' +
        svgIcon(ICONS.fileText) + ' ' + escapeHTML(STRINGS.einlesenBereichKnopf) + '</button></div>';   // Finding 3 (04.07.), zweiter Fund 12.09. (Nutzer-Rückmeldung): „In diesen Bereich einlesen" wurde als „mehr erfahren" gelesen, nicht als Hochladen — die Handlung fehlte im Wortlaut. Jetzt „Datei in diesen Bereich einlesen" (nennt die Handlung, nicht nur den Ort); zentrale Sidebar-Tür bleibt „Daten einlesen"
    }
    // Knopf-Flut-Inventur 05.07.: die freistehenden Sektor-Export-Knöpfe (s.exporte + docx) sind
    // ENTFALLEN — sie dupliziert der Herausgeben-Chooser (flowHerausgeben) bereits als
    // „Maschinenlesbar — <Label>" bzw. Word-Datei, mit derselben Klick-Route (flowSektorExport/
    // flowDocxExport). Ein Knopf („Daten herausgeben") führt in den Chooser; die Formate leben dort
    // an EINER Stelle statt zusätzlich als loser Stapel im Sammelblock.
    // Klar benannter Sammel-Bereich — nur wenn wirklich Aktionen vorliegen. Überschrift benennt
    // jetzt, was tatsächlich darunter liegt (Zug 2, s. o.) — die Assistenten stehen nicht mehr hier.
    // Zielbild 05: keine zweite dunkle Fläche am Seitenende. Der Sammelblock ist eine zugeklappte Zeile wie „Geführt ausfüllen“,
    // seine Knöpfe sind Zweitknöpfe; der Hauptknopf einer Ansicht bleibt der Inhalt.
    if (zusatzInhalt) {
      zusatzHTML = '<div class="zusatz-aktionen"><details class="wizard-gruppe"><summary class="zusatz-titel">' +
        svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.zusatzAktionenTitel) + '</summary>' + zusatzInhalt + '</details></div>';
    }
  }

  // Leerer Bereich: Hinweis-Box statt Felder. KEIN early-return mehr — der Fluss läuft weiter zur
  // gemeinsamen Zusammenstellung (zusatzHTML + Pausen-Zeile) UND zur Verdrahtung unten, damit auch
  // hier mögliche Wizard-Startknöpfe einen funktionierenden Klick erhalten.
  if (s.sektionen.length === 0) {
    html += '<div class="hinweis-box">' + STRINGS.bereichLeer + '</div>';
  }

  // U2-ADR-037 Stufe 3: eingewanderte Template-Abschnitte zaehlen + listen wie Kern-Abschnitte
  // („auffindbar, nicht versteckt"). Einmal berechnen — fuers Inhaltsverzeichnis UND fuers Render unten.
  const tplAbschnitte = _templateAbschnitte(sektorId);
  // UX-Spec VII: Inhaltsverzeichnis ab DREI Sektionen — knapp, dezent, ohne ich-Form.
  // Sonderfall Vorsorge (U2-ADR-071-Nachtrag): dort ersetzt das REGAL die generische TOC — jede Regal-
  // Karte ist selbst Sprungmarke auf ihren Abschnitt. Die übrigen TOC-Sektoren (meine-menschen, verwaltung)
  // behalten die generische TOC.
  const _sektionenAngeboten = s.sektionen.filter((sek) => !sektionNichtAngeboten(sek, sektorDaten)
    && !_abschnittIstVereint(s, sek.id)   // M07: von einer Karte aufgenommen, steht dort und nicht als eigener Abschnitt
    && !(_BEREICH_IDS_ERSETZT.includes(sektorId) && !(sek.felder || []).some((f) => _feldImRuhendenBereichAngeboten(sektorId, f, sektorDaten))));   // RUHENDE FELDER, VORLAGEN ERGÄNZEN
  // Ein Abschnitt, den eine Karte aufnimmt (M07), bleibt im Inhaltsverzeichnis: sein Link springt auf den Anker der Karte
  // (`anker` in SEKTION_STATUSKARTEN_CLUSTER). Sonst fiele Identität unter drei Einträge und verlöre den Sprung zu den
  // hinteren Abschnitten. Wächter: die Klassenprobe über alle Bereiche, die jeden Link des Verzeichnisses gegen sein Ziel prüft.
  const _tocSektionen = _sektionenAngeboten.flatMap((x) => [x].concat(_vereinteAbschnitte(s, x, sektorDaten)));
  if (!bereichKann(sektorId, 'vorsorgeRegal') && (_tocSektionen.length + tplAbschnitte.length >= 3)) {
    html += '<nav class="toc" aria-label="' + escapeAttr(STRINGS.tocTitel) + '">' +
      '<div class="toc-titel">' + STRINGS.tocTitel + '</div>' +
      '<ul class="toc-liste">';
    for (const sek of _tocSektionen) {
      html += '<li><a href="#sek-' + escapeHTML(sek.id) + '">' + escapeHTML(sek.label) + '</a></li>';
    }
    for (const g of tplAbschnitte) {
      html += '<li><a href="#' + escapeHTML(g.ankerId) + '">' + escapeHTML(g.label) + '</a></li>';
    }
    html += '</ul></nav>';
  }

  // Bild C — Regal (nur Vorsorge: die sechs gleichrangigen Instrument-Karten) + Cross-Sektor-Verweis-
  // Karten (jeder Sektor: Relevantes aus anderen Bereichen als Zeiger, Weg β). Additiv, über den
  // Detail-Abschnitten; rührt die zwei bestehenden Filter (dokumentPanel/erkennungsVorschlaege) nicht an.
  if (bereichKann(sektorId, 'vorsorgeRegal')) { if (_regalImBereich(sektorId)) html += vorsorgeRegalHTML(sektorId); html += nichtInstrumentSprunglisteHTML(sektorId); }
  html += sichtbarkeitsKartenHTML(sektorId);

  const darf = Modus.darfBearbeiten();
  /* Bereichsgerüst v2: trägt der Bereich eine Deklaration (BEREICH_GERUEST), ordnet bereichGeruestHTML alle sichtbaren Felder quer über
     die Sektionen in die Gerüst-Gruppen. Die Sektionen rendern dann keine eigenen Felder und keine Überschrift; die Einhängungen der
     Register unten laufen unverändert weiter. */
  const _geruest = bereichGeruestFuer(sektorId);
  let _geruestSchonGerendert = false;
  const _eintragStart = html.length;   // S.4c: ab hier stehen die Abschnitte, eintragebereichHTML legt Liste | Detail darum
  _eintragRubriken = [];
  for (const sek of _sektionenAngeboten) {
    _eintragSektionAktuell = sek.id;
    const _rubrikenVorher = _eintragRubriken.length;
    let _laengeNachKopf = -1;
    // Conditional fields per sichtbarWenn-Hook ausblenden (z. B. KI-Verfügung Fragen 2–4
    // nur, wenn Grundsatz = ja). Filter wirkt vor der Kern-/Modul-Trennung.
    const _vereinteSek = _vereinteAbschnitte(s, sek, sektorDaten);   // M07: Abschnitte, die eine Karte dieses Abschnitts aufnimmt
    const sichtbareFelder = (sek.felder || []).concat(_vereinteSek.flatMap(x => x.felder || []))
      .filter(f => feldSichtbar(f, sektorDaten, bereichFelder(s)) && _feldImRuhendenBereichAngeboten(sektorId, f, sektorDaten));
    const _dbFoto = s.deckblatt && s.deckblatt.fotoFeld;   // Foto-Feld oben als Deckblatt, nicht als Zeile

    // Posten 52 (Nachtrag): h2 statt h3, s. templateAbschnitteHTML weiter oben.
    const _htmlVorSektion = html;
    let _abschnittHinweisInKarte = '';
    if (_geruest) html = '';
    else {
      // Nr. 14: die Gruppe trägt den Titel, auch die eine Karte eines Abschnitts ohne eigenen Eintrag in der Tabelle (sie heißt wie er)
      const _sichtOhneFoto = sichtbareFelder.filter(f => f.id !== _dbFoto);
      const _titelDoppelt = _sichtOhneFoto.length > 0 && _abschnittTitelDoppelt(_sektionKartenListe(sek), _sichtOhneFoto, sek.label);
      html += '<div class="sektion sektion--eingabe" id="sek-' + escapeHTML(sek.id) + '"><h2 class="sektion-titel"' + (_titelDoppelt ? ' data-titel-doppelt="1"' : '') + '>' + escapeHTML(sek.label) + '</h2>';
      // Abschnitts-Hint (UX-Spec V „weiche Einladungen"): kurzer Hinweis über dem Abschnitt. Trägt die eine Karte den Titel, steht er
      // in ihr (wie der Hinweis eines aufgenommenen Abschnitts), sonst stünde er ohne Überschrift über der Karte.
      if (sek.hint && !_titelDoppelt) html += '<p class="sektion-hint">' + escapeHTML(sek.hint) + '</p>';
      _abschnittHinweisInKarte = (sek.hint && _titelDoppelt) ? sek.hint : '';
      _laengeNachKopf = html.length;
    }
    html += anschriftVorschlagKarteHTML(sektorId, sek, darf);   // U2-ADR-467: offener Anschrift-Vorschlag, sichtbar vor den Feldern

    /* M07: jede Gruppe mit sichtbaren Feldern steht als Karte; nur ein Abschnitt ohne ein sichtbares Feld (ein Register, ein Auszug)
       nimmt den Weg darunter, der dann keine Zeile trägt. Ein Bereich mit Gerüst ordnet seine Felder selbst. */
    const _kartenListe = (!_geruest && (sichtbareFelder.length || _sektionKartenAusTemplate(sek) || _eigenerWert(SEKTION_STATUSKARTEN_CLUSTER, sek.id))) ? _sektionKartenListe(sek) : null;
    if (_geruest) {
      if (!_geruestSchonGerendert) {
        _geruestSchonGerendert = true;
        // Das Gerüst ordnet alle Felder selbst: auch die eines Abschnitts, den eine Karte aufnimmt (M07), sonst fiele er still heraus.
        const _geruestSektionen = _sektionenAngeboten.flatMap((x) => [x].concat(_vereinteAbschnitte(s, x, sektorDaten)));
        html += bereichGeruestHTML(_geruest, _geruestSichtbareFelder(_geruestSektionen, sektorId, sektorDaten, _dbFoto), sektorId, sektorDaten, darf);
      }
    } else if (_kartenListe) {
      // Statuskarten-Pfad (Klick-Dummy-validiert, docs/spec/Vivodepot_Informationsarchitektur_
      // Statuskarten_2026-08-26.md): EINE gemeinsame Liste aus kern+modul; die Karten SIND die
      // Gliederung, einen zweiten Zuklapp-Mechanismus („mehr"-Block) gibt es nicht mehr. `profilfoto`
      // (das Deckblatt-Foto) wird herausgefiltert, es erscheint bereits oben im Deckblatt.
      const _kartenHinweise = {};   // der Hinweis eines aufgenommenen Abschnitts steht in der Karte, die ihn aufnimmt
      for (const c of _kartenListe) for (const x of _vereinteSek) if ((c.vereint || []).includes(x.id) && x.hint) _kartenHinweise[c.id || c.name] = x.hint;
      if (_abschnittHinweisInKarte && _kartenListe.length === 1) _kartenHinweise[_kartenListe[0].id || _kartenListe[0].name] = _abschnittHinweisInKarte;
      html += feldgruppenKarteHTML(_kartenListe, sichtbareFelder.filter(f => f.id !== _dbFoto), sektorId, sektorDaten, darf, _kartenHinweise);
      /* FOTO-ABSCHNITT-DOPPELT (20.11.2026, Entscheidung gegen Dummy Z. 458): das Foto steht nur oben am Kreis neben dem Namen, der Kreis
         öffnet das Hochladen; keine eigene Rubrik „Foto“ in der Liste. Das Feld steht damit in keiner Karte und nie im Bearbeiten-Formular
         (Befund FOTO-RUNDLAUF-VERLUST). Proben: tests/foto-nur-am-kreis.test.js, tests/foto-rubrik-nur-lesend.test.js. */
    }

    // U2-ADR-022 (Personen-Vereinheitlichung): Bereich-2 „Meine Menschen" rendert das Register
    // `data.menschen[]` direkt als editierbare Liste (EIN Topf) — das frühere Sektor-Listenfeld entfällt.
    if (bereichRolle(sektorId, 'personenSektion') === sek.id) html += menschenRegisterHTML(darf, sektorId);

    // U2-ADR-036 (C): Read-only Roll-up der gesetzlichen Vertretung in der Schutzbefohlene-Sektion —
    // abgeleitet aus den Kinder-Zeilen (sorgerecht_kind pro Kind), KEINE zweite Schreibquelle.
    // U2-ADR-109: der Roll-up hängt an `kinder-sek` — die Sektion, in der die Liste steht, aus der
    // er ableitet. Vorher hing er an der entfallenen `schutzbefohlene-sek`, also NEBEN seiner Quelle.
    if (bereichRolle(sektorId, 'schutzbefohleneSektion') === sek.id) html += schutzbefohleneRollupHTML();

    // Glied 2 (18.08.2026): dieselbe Einhängung für das Stellen-Register. Sie steht hier und
    // nicht in einer eigenen Schleife, weil ein Bereich beide Register führen könnte — die
    // Reihenfolge im Markup folgt dann der Reihenfolge dieser drei Zeilen und nicht dem Zufall.
    if (bereichRolle(sektorId, 'stellenSektion') === sek.id) html += stellenRegisterHTML(sektorId, darf);

    // Erbschein-Vorbereitungsauszug: über bereichRolle adressiert wie die drei Register oben —
    // KEINE hartkodierte sektorId-Prüfung (Häufung-4-Wächter, bereich-merkmale-vier-haeufungen.
    // test.js). Ein Depot-Kontext mit anderem Sektor-Zuschnitt (Pro-/Behörden-Depot) kann dieselbe
    // Rolle auf eine andere Sektion legen, ohne den Renderer anzufassen.
    // Siebtes-Register-Auftrag, Zug 1 (27.08.2026): Erbschein ist seither ein ECHTES Fremdmodul,
    // keine feste VORSORGE_MODULE-Verdrahtung mehr ("Erbschein ist ein Fremdmodul — das wollen wir
    // doch gerade testen", Produktentscheidung) — die Karte erscheint darum nur noch, wenn das Bundle wirklich
    // eingelassen wurde. `_modulOderVorlage` ist derselbe Auflösungsweg, den dokumentHTML/
    // dokumentOeffnen ohnehin nehmen — kein zweiter "ist es da"-Mechanismus daneben.
    if (bereichRolle(sektorId, 'auszugSektion') === sek.id)
      html += logikModulAuszugKartenHTML(sektorId);

    // Befund P25: die Dokument-Knöpfe zu Patienten- und Betreuungsverfügung stehen in der Sektion, die die Rolle nennt (nur wo Angaben vorliegen).
    if (bereichRolle(sektorId, 'vorsorgeDokumenteSektion') === sek.id && bereichKann(sektorId, 'vorsorgeRegal')) html += _engineButtonsHTML(true);

    if (_geruest) {
      const _innen = html;
      html = _htmlVorSektion;
      if (_innen.trim()) html += '<div class="sektion sektion--eingabe sektion--geruest" id="sek-' + escapeHTML(sek.id) + '">' + _innen + '</div>';
    } else {
      // Ein Abschnitt ohne Gruppenkarte, der etwas zeigt (ein Register, ein Auszug), ist selbst eine Rubrik.
      if (_eintragRubriken.length === _rubrikenVorher && _laengeNachKopf >= 0 && html.length > _laengeNachKopf) _eintragRubriken.push({ schluessel: 'sek:' + sek.id, titel: sek.label, inhalt: '', sektion: sek.id });
      html += '</div>';
    }
  }
  {
    const _rubriken = _eintragRubriken;
    _eintragRubriken = null;
    _eintragSektionAktuell = null;
    if (_rubriken.length) {
      html = html.slice(0, _eintragStart) + eintragebereichHTML(s, _rubriken, html.slice(_eintragStart));
    }
  }

  // U2-ADR-037 Stufe 3: eingewanderte Template-Felder als eigene, inhaltlich benannte, sichtbare
  // Abschnitte ans Bereich-Ende — Kern-Look (feldZeileHTML), NICHT im mehr-Block. Reihe mit
  // menschenRegister/Roll-up/Cross-Sektor, die ebenfalls nach den Katalog-Sektionen anhaengen.
  html += templateAbschnitteHTML(tplAbschnitte, sektorId, darf, true);   // renderSektor verdrahtet unten (verdrahteSektorEingaben)

  /* ══ DER MELDER BEKOMMT SEINEN AUFRUFER (A359, Bauweg 1 — 20.08.2026) ══════════════════
     `katalogFremdSatz` war seit A350 gebaut und unverdrahtet; die Grundlinie der nur vom Test
     erreichten Namen führte ihn mit dem Vermerk „MIT DEM ERSTEN BAUWEG GEHÖRT DIESER EINTRAG
     HERAUS". Das ist dieser Zug.

     GEMELDET WIRD NUR, WAS WIRKLICH NICHT ERSCHEINT. Nach A389 kommen angedockte Felder auf
     das Blatt und in die Bereich-Ansicht — der Satz „erscheint hier nicht" wäre für sie falsch
     geworden. **Was bleibt, sind die Felder mit einem Typ, den die Ansicht nicht rendert**
     (`renderbar: false`): sie tragen einen Wert, stehen im Depot und erscheinen auf keinem
     Bildschirm. Genau für die ist der Satz gebaut, und nur für die wird er gezeigt.

     Ein Melder, der bei jedem Depot etwas sagt, wird weggeklickt; einer, der schweigt, wenn
     eine Angabe verschwindet, ist keiner. */
  const _fremdNichtRenderbar = katalogFremdeFelder(sektorId).filter(e => e && e.renderbar === false);
  if (_fremdNichtRenderbar.length) {
    const _satz = katalogFremdSatz(_fremdNichtRenderbar, STRINGS.katalogFremdWoBereich);
    if (_satz) html += '<p class="hinweis hinweis--katalog-fremd">' + escapeHTML(_satz) + '</p>';
  }

  // K9 („K9 — fremde Vorlagen, Weg C", 10.08.2026) — für jede geprüft importierte
  // Vorlage dieses Sektors ein eigener, benannter Knopf: „Dokument erzeugen" öffnet DENSELBEN
  // Ausgabepfad wie PV/Vollmacht/Betreuung/KI (dokumentOeffnen(vorlage.id, null)), nur mit einer
  // importierteVorlagen-id statt einer Modul-id (s. _modulOderVorlage).
  const _k9Vorlagen = (data && Array.isArray(data.importierteVorlagen))
    ? vorlagenAnzeigeOrdnen(data.importierteVorlagen.filter(v => v && v.sektorId === sektorId && v.wortlaut),   // ohne Wortlaut kein Dokument
        () => sektorId, (v) => v.anbieterName || v.anbieterId || '') : [];   // Anzeigeregeln: ein Anlass, Herausgeber alphabetisch
  for (const v of _k9Vorlagen) {
    const titel = (v.wortlautQuelle && v.wortlautQuelle.titel) || STRINGS.k9VorlageDokKnopf;
    html += '<div class="sektion sektion--k9-vorlage"><h2 class="sektion-titel">' + escapeHTML(titel) + '</h2>'
      + '<p class="feld-hint">' + escapeHTML(STRINGS.k9VorlageHerkunftText.replace('{anbieter}', v.anbieterName || '')) + '</p>'
      + '<button class="btn btn-sek" data-k9-vorlage-dokument="' + escapeHTML(v.id) + '">'
      + escapeHTML(STRINGS.k9VorlageDokKnopf) + '</button></div>';
  }

  // Dokumente & Prüftermine (U2-ADR-014, Einheit 3) — Standard-Dokumente übernehmen oder eigene
  // anlegen. Lebt im Bereich (keine zweite Tür, Konsequenz 9). Ruhig zugeklappt, solange leer.
  const _dokuPanelHTML = darfFruh ? dokumentPanelHTML(sektorId) : '';   // steht unten in der Reihe der Wege (s. „bereich-wege“)

  // U2-ADR-008 Cross-Sektor-Sichtbarkeit: deklarierte Felder eines Quell-Sektors werden im
  // ziel-Sektor als reine Lese-Sicht mit angezeigt — Daten bleiben am Original-Ort, kein zweiter
  // Speicher.
  const fremd = CROSS_SEKTOR_FELDER.filter(e => e.ziel === sektorId);
  if (fremd.length) {
    // Posten 52 (Nachtrag): h2 statt h3, s. templateAbschnitteHTML weiter oben.
    html += '<div class="sektion sektion-fremd"><h2 class="sektion-titel">' + STRINGS.crossSektorTitel + '</h2>';
    for (const e of fremd) {
      const quelleSektor = SEKTOR_BY_ID[e.quelle];
      const quelleFeld = quelleSektor && quelleSektor.sektionen.flatMap(s2 => s2.felder).find(f => f.id === e.feld);
      // Schnitt Glied 2/Etappe 2e — „Weglassen, nicht Umbelegen" (Spiegel von 2c): ein
      // angemeldetes Ziel ohne Felddefinition entfällt, statt mit rohem feldId als Beschriftung
      // zu erscheinen. Vorbeugend — alle neun heutigen Einträge lösen auf.
      if (!quelleFeld) continue;
      const roh = feldRohwert(e.quelle, e.feld);   // M1 Zug 5/Zug 1 — die EINE Auflösung
      if (feldNurMitWertUndLeer(quelleFeld, roh)) continue;   // U2-ADR-467: ein abgelöstes Feld erscheint auch hier nur mit Wert
      // quelleFeld kommt aus quelleSektor: beide sind da, beide tragen einen Namen (die Namens-Wache hält das ab Werk) — nie die Kennung (07.10.2026).
      html += '<div class="feld-zeile"><div class="feld-label">' + escapeHTML(quelleFeld.label) +
        ' <span class="quelle-tag">(' + escapeHTML(quelleSektor.label) + ')</span></div>';
      html += '<div class="feld-wert">' + feldWertHTML(quelleFeld, roh) + '</div></div>';
    }
    html += '</div>';
  }

  // U2-ADR-013: Dokumente, die diesem Bereich zugeordnet sind — die Umkehrung der ref:mappe-
  // Verknüpfung (nicht „Feld zeigt auf Datei", sondern „Bereich zeigt seine Dateien"). Reine
  // Lese-Sicht über die bestehende Mappe-Liste, gefiltert nach bereich; Klick öffnet die Vorschau.
  // Wagen D2 (30.11.2026, Tafel 9): die Dokument-Datensätze des Bereichs als Reihe, auch ein Ablageort ohne Datei; „Alle ›“ öffnet die
  // Liste gefiltert. Eine Kachel mit Datei trägt data-mappe-id und öffnet dieselbe Vorschau wie bisher.
  html += dokumenteKarteHTML(sektorId, darf && !imVorschau());

  // (Bearbeiten/Fertig steht oben über dem Inhalt.) Assistenten EIGENSTÄNDIG (Zug 2, 12.08.2026),
  // dann der benannte Sammelblock (Herausgeben/Einlesen/erzeugte Dokumente) UNTER dem Inhalt.
  // Zielbild 05: die Wege unter dem Inhalt (Dokumente & Prüftermine, Geführt ausfüllen, Dokumente & Austausch) stehen zugeklappt
  // in einer Reihe; wer einen aufklappt, bekommt ihn über die ganze Breite.
  if (_dokuPanelHTML || assistentenHTML || zusatzHTML) {
    html += '<div class="bereich-wege">';
    html += _dokuPanelHTML;
    html += assistentenHTML;
    html += zusatzHTML;
    html += '</div>';
  }
  // Keine Schlusszeile unter einem Bereich (Zielbild 05, „keine Fußzeile“): dass alles von selbst gespeichert ist, sagt das
  // Etikett in der Kopfzeile. Die Pausen-Erlaubnis bleibt am Ende eines Situationsblatts (pausenZeileHTML).
  // Umbau „immer editierbar": kein „Fertig"-Knopf mehr — Auto-Save pro Feld (blur/change auf
  // #content) + Topbar-Speichern für die Datei. Es gibt nur noch eine Sicht.
  html += '</div>';
  c.innerHTML = html;

  verdrahteSektorAktionen(c, sektorId, s, darf);   // A62 Stufe 1 — s. dort

  verdrahteSektorEingaben(c, sektorId, s, darf);   // A62 Stufe 2 — s. dort
  eintragebereichVerdrahten(c, sektorId);          // S.4c — Liste | Detail
  connectTemplateFieldNames();
  blattVorschlagVerdrahten();                      // U2-ADR-157: der Ort, an dem die Bürgerin hebt
  c.querySelectorAll('[data-anschrift-vorschlag-uebernehmen]').forEach((b) => {   // U2-ADR-467
    b.onclick = () => { anschriftVorschlagUebernehmen(b.getAttribute('data-anschrift-vorschlag-uebernehmen')); renderContent(); };
  });
  c.querySelectorAll('[data-anschrift-vorschlag-ablehnen]').forEach((b) => {
    b.onclick = () => { anschriftVorschlagVerwerfen(b.getAttribute('data-anschrift-vorschlag-ablehnen')); renderContent(); };
  });
}

/* FREIGABE-PERSON-STUMM, Blatt: Eine geschützte Angabe auf einem Blatt fehlte in Druck und PDF, ohne dass die Person es sah.
   Ob sie mitgeht, entscheidet dieselbe Regel wie bei der Herausgabe (Entscheidung 17.11.2026, eine Stelle: herausgabeVorausgewaehlt):
   „Beim Arzttermin soll alles angehakt sein, was für eine Anamnese notwendig ist.“ — die Zweckfelder eines Anlasses in
   occasions.sensitivePreselected gehen mit, wenn sie von Haus aus geschützt sind; was die Person selbst geschützt hat, und
   jede andere geschützte Angabe bleibt am Bildschirm, mit Zeichen und dem Satz vor Druck und PDF. Kein Schalter je Zeile (Rückmeldung zum Blatt 17.12.2026: „hunderte von Kästchen“), nichts wird gespeichert. */
function blattDruckFrei(sitId, adresse) {
  const a = String(adresse || ''), i = a.lastIndexOf('.');
  if (i < 0) return false;
  const quelle = a.slice(0, i), feld = a.slice(i + 1);
  if (angabeZurueckgenommen(quelle, feld) || listeDerSpalteGeschuetzt(quelle, feld)) return false;   // was die Person selbst schützt, bleibt (U2-ADR-009: nur sie entscheidet)
  return herausgabeVorausgewaehlt(true, anlassZweckFelder(sitId).includes(quelle + '/' + feld), sitId);
}
// Der Satz vor Druck und PDF: wie viele der geschützten Zeilen dieses Blatts hierbleiben ('' bei keiner).
function blattNichtGedrucktSatz(sitId, adressen) {
  const n = (adressen || []).filter((a) => !blattDruckFrei(sitId, a)).length;
  if (!n) return '';
  return nachZahl(n, STRINGS.situationNichtGedrucktEinzahl, STRINGS.situationNichtGedruckt).replace('{n}', String(n));
}
/* Gegenrichtung (Gegenlesung 17.12.2026): was nach der Regel mitgeht, nennt der Satz vor Druck und PDF beim Namen — sonst sähe die
   Person nirgends, dass etwa Diagnosen beim Arzttermin mitgedruckt werden. Wortlaut wie bei der Zusammenstellung („Das geht mit“). */
function blattMitgehenSatz(sitId, adressen) {
  const namen = (adressen || []).filter((a) => blattDruckFrei(sitId, a)).map((a) => {
    const i = a.lastIndexOf('.'), f = crossRefFeldUndRoh(a.slice(0, i), a.slice(i + 1)).feld;
    return f && f.label ? anzeigeName(f.label) : '';
  }).filter(Boolean);
  return namen.length ? labelled(STRINGS.zusAufgenommen, listed(namen)) : '';
}
// Die geschützten Adressen, die mitgehen (für die Datenfassung am PDF): die Zweckfelder nach derselben Regel.
function blattDruckFreiAdressen(sitId) {
  return new Set(anlassZweckFelder(sitId).map((s) => s.replace('/', '.')).filter((a) => blattDruckFrei(sitId, a)));
}
/* DRUCK-BEREICHSZEILEN-OHNE-SCHUTZFILTER (17.12.2026): eine geschützte Zeile, die nicht mitgeht, trägt am Bildschirm
   data-nur-bildschirm; das Schutz-CSS blendet sie im Druck aus dem Browser (Strg+P) aus, wie das PDF sie weglässt.
   Probe: tests/blatt-druck-nur-bildschirm.test.js. */
function _nurBildschirm(zeileHTML, an) {
  return an ? String(zeileHTML).replace('<div class=', '<div data-nur-bildschirm="" class=') : zeileHTML;   // jede Zeile beginnt mit der Klasse feld-zeile
}
function _blattSektorZeileSensibel(quelle, feld) {
  const { feld: qF } = crossRefFeldUndRoh(quelle, feld);
  if (!qF) return false;
  return angabeNachKennungSensibel(qF, quelle, feld);
}
// The mark states that the line is not printed. No product is built without its character (tools/lib/produkt-text-erzeugen.js); without a valid
// appearance the words stand there, so the statement is never empty.
function _blattDruckMarkerHTML() {
  return ' <span class="sensibel-marker" title="' + escapeAttr(STRINGS.situationSensibel) + '" aria-label="' + escapeAttr(STRINGS.situationSensibel) + '">' + escapeHTML(uiGlyph('sensitive') || STRINGS.situationSensibel) + '</span></div>';   // ABN-B11: Symbol mit title statt Satz
}

// U2-ADR-012: eine sektor-gezogene Zeile in einem Situationsblatt — reine Lese-Sicht mit Quelle-Tag
// und Click-Through (data-klick-sektor/data-klick-feld). Daten bleiben am Original-Ort; hier nur Sicht.
function situationSektorZeileHTML(quelleSektorId, feldId, ohneBereich) {
  const quelleSektor = SEKTOR_BY_ID[quelleSektorId];
  const { feld: quelleFeld, roh } = crossRefFeldUndRoh(quelleSektorId, feldId);
  // Schnitt Glied 2/Etappe 2c — „Weglassen, nicht Umbelegen": ein Ziel ohne Felddefinition
  // entfällt, statt mit rohem feldId als Beschriftung zu erscheinen (Spiegel von akutZeileHTML,
  // s. dort). Vorbeugend — W-9 findet heute keine toten SITUATIONEN-Ziele.
  if (!quelleFeld) return '';
  // Pro mit der Struktur von Privat (17.09.2026): Ersetzt ein Produkt den Heimat-Bereich (etwa
  // `advanceCare` in Pro), gibt es keinen Bereich, auf den die Zeile zeigen könnte. Sie entfällt,
  // statt die Kennung in Klammern zu zeigen; die Werte bleiben in der Datei.
  if (!quelleSektor) return '';
  const label = quelleFeld.label;   // beide sind hier da und tragen einen Namen — nie die Kennung (07.10.2026)
  const quelleLabel = quelleSektor.label;
  // U2-ADR-089 Block 2: Eine Instrument-Zeile hat kein eigenes DOM-Feld — der Click-Through
  // zeigte sonst auf ein data-feld, das es nicht gibt (der Guard fängt es ab, aber der Klick
  // liefe ins Leere). Er landet stattdessen auf der Instrument-Liste, wo das Instrument wohnt.
  // U2-ADR-279: über die Rolle statt über den hartkodierten Feldnamen — quelleSektorId ist hier
  // immer 'vorsorge' (nur dieser Bereich vergibt INSTRUMENT_ZEILE_PRAEFIX-Zeilen), additiv.
  const klickFeld = (typeof feldId === 'string' && feldId.startsWith(INSTRUMENT_ZEILE_PRAEFIX))
    ? bereichRolle(quelleSektorId, 'instrumenteListe') : feldId;
  let h = '<div class="feld-zeile klick-durch" data-klick-sektor="' + escapeHTML(quelleSektorId) +
    '" data-klick-feld="' + escapeHTML(klickFeld) + '" title="' + escapeHTML(STRINGS.situationKlickHinweis) + '">';
  // Zusammenstellungen am Bildschirm (Befund P14, 01.11.2026): der Bereich steht als Zwischenüberschrift über den offenen Angaben, nicht in Klammern an jedem Feld.
  h += '<div class="feld-label">' + escapeHTML(label);
  if (!ohneBereich) h += ' <span class="quelle-tag">(' + escapeHTML(quelleLabel) + ')</span>';
  h += '</div>';
  h += '<div class="feld-wert">' + feldWertHTML(quelleFeld || { typ: 'text' }, roh) +
    ' <span class="klick-hinweis">' + escapeHTML(STRINGS.situationKlickHinweis) + ' ' + escapeHTML(uiGlyph('next')) + '</span></div>';
  h += '</div>';
  return h;
}

// U2-ADR-012: Render eines Situationsblatts. Akzeptiert eine situationId (Lookup in SITUATION_BY_ID)
// oder eine vollständige Situations-Definition (für Tests und den Akut-Render-Pfad, Schritt 3).
// Karte mit Blöcken: sektor-gezogene Zeilen sind Lese-Sicht + Click-Through; eigene Felder sind
// editierbar (Auto-Save, Stempel im Namespace 'sit:<id>'). optionen.druck blendet sensibel-Felder aus.
/* U-5 Schritt 1 (16.11.2026, Dummy des Anlasses, D55–D59): der Anlass als Aufgabenliste. Je Block eine Zeile mit Haken,
   „vorhanden“ (mindestens ein Eintrag hat einen Wert) oder „fehlt“ mit „Eintragen“ (Sprung ins Feld des Bereichs oder zum Block
   auf diesem Blatt). Rechts der Kasten „Herausgeben“: An (die Stelle der letzten Herausgabe dieses Anlasses, als Vorschlag), Inhalt,
   Format, der Knopf, und bei Fehlendem der Satz zum Nachreichen. Die Feldgruppen stehen unverändert darunter.
 */
function anlassLetzteStelle(si) {
  const titel = si ? anzeigeName(si.titel, STRINGS.anzeigeSammelAnlass) : '';
  const liste = ((typeof data !== 'undefined' && data && data.uebergabeProtokoll) || []).filter((e) => e && e.umfang === titel && e.empfaenger);
  return liste.length ? liste[liste.length - 1].empfaenger : '';
}
/* U-5 Rest (17.11.2026, D56): ein Feld erwartet ein Dokument, wenn es auf die Mappe verweist. Die fehlende Zeile trägt dann
   „Einlesen“ statt „Eintragen“ (RbB U-5 Schritt 1). */
function _feldErwartetDokument(sektorId, feldId) {
  const f = feldDefFuer(sektorId, feldId);
  return !!(f && f.typ === 'ref' && f.entitaet === 'mappe');
}
function anlassAufgabenHTML(si, aufgaben, darf) {
  const zeilen = aufgaben.filter((a) => a.gesamt > 0);
  /* Ohne zählbare Aufgabe bleibt der Kasten, wo bearbeitet werden darf: der Knopf stand vorher an jedem solchen Blatt. */
  if (!zeilen.length && !darf) return '';
  let liste = '<div class="anlass-aufgaben"><h3 class="sektion-titel anlass-teil-titel">' + escapeHTML(STRINGS.anlassAufgabenTitel) + '</h3>';
  for (const a of zeilen) {
    const da = a.eingetragen > 0;
    let knopf = '';
    if (!da && darf) {
      knopf = (a.ziel && a.ziel.dokument)
        ? '<button type="button" class="btn-mini" data-aufgabe-einlesen="' + escapeAttr(a.ziel.sektor) + '">' + escapeHTML(STRINGS.aufgabeEinlesen) + '</button>'
        : a.ziel
        ? '<button type="button" class="btn-mini" data-klick-sektor="' + escapeAttr(a.ziel.sektor) + '" data-klick-feld="' + escapeAttr(a.ziel.feld) + '">' + escapeHTML(STRINGS.aufgabeEintragen) + '</button>'
        : '<button type="button" class="btn-mini" data-aufgabe-block="' + escapeAttr(a.index) + '">' + escapeHTML(STRINGS.aufgabeEintragen) + '</button>';
    }
    let zeile = '<div class="aufgabe" data-aufgabe="' + escapeAttr(da ? 'vorhanden' : 'fehlt') + '"><span class="' + escapeAttr('haken' + (da ? ' ja' : '')) + '" aria-hidden="true">' + escapeHTML(da ? uiGlyph('check') : '') + '</span>' +
      '<span class="aufgabe-titel">' + escapeHTML(a.titel) + '</span>' +
      '<span class="aufgabe-stand">' + escapeHTML(da ? STRINGS.aufgabeVorhanden : STRINGS.aufgabeFehlt) + '</span>';
    zeile += knopf;   /* Knopf aus maskierten Teilen, oben */
    zeile += '</div>';
    liste += zeile;
  }
  liste += '</div>';
  let raster = '<div class="anlass-raster">';
  if (zeilen.length) raster += liste;
  if (!darf) { raster += '</div>'; return raster; }
  const vorhanden = zeilen.filter((a) => a.eingetragen > 0).length;
  const fehlend = zeilen.filter((a) => a.eingetragen === 0);
  const letzte = anlassLetzteStelle(si);
  let kasten = '<aside class="anlass-herausgeben"><h3 class="sektion-titel anlass-teil-titel">' + escapeHTML(STRINGS.herausgebenTitel) + '</h3><dl>' +
    /* B2 (Entscheidung 17.11.2026): „An“ nennt nur die Stelle, wie im Dummy; ohne frühere Herausgabe fehlt die Zeile. */
    (letzte ? '<dt>' + escapeHTML(STRINGS.anlassAnLabel) + '</dt><dd>' + escapeHTML(letzte) + '</dd>' : '') +
    (zeilen.length ? '<dt>' + escapeHTML(STRINGS.anlassInhaltLabel) + '</dt><dd>' + escapeHTML(STRINGS.anlassInhaltZahl.replace('{n}', String(vorhanden)).replace('{m}', String(zeilen.length))) + '</dd>' : '') +
    '<dt>' + escapeHTML(STRINGS.anlassFormatLabel) + '</dt><dd>' + escapeHTML(STRINGS.anlassFormatZeile) + '</dd></dl>' +
    '<button type="button" class="btn" id="b-anlass-herausgeben">';
  kasten += svgIcon(ICONS.fileDown);
  kasten += ' ' + escapeHTML(STRINGS.anlassHerausgebenKnopf) + '</button>';
  if (fehlend.length) {
    const nachreichen = nachZahl(fehlend.length, STRINGS.anlassNachreichenEins, STRINGS.anlassNachreichenMehr).replace('{titel}', () => fehlend[0].titel);
    kasten += '<p class="einst-hint">' + escapeHTML(nachreichen) + '</p>';
  }
  kasten += '</aside>';
  raster += kasten;
  raster += '</div>';
  return raster;   /* das Zeichen im Knopf setzt renderSituation beim Verdrahten */
}
function renderSituation(sitOrId, optionen) {
  const opt = optionen || {};
  const druck = !!opt.druck;
  const si = (typeof sitOrId === 'string') ? SITUATION_BY_ID[sitOrId] : sitOrId;
  const c = document.getElementById('content');
  if (!si) { c.innerHTML = '<div class="content-narrow"><div class="hinweis-box">' + STRINGS.bereichLeer + '</div></div>'; return; }
  const sitId = si.id;
  const eigeneDaten = (data && data.situationen && data.situationen[sitId]) || {};
  const darf = Modus.darfBearbeiten();
  // Reine Linse (z. B. „Einfach so") trägt keine eigenen Felder → kein Bearbeiten-Knopf,
  // sonst stünde eine Eintragen-Affordance ohne etwas zum Eintragen. Gefüllt wird per
  // Click-Through in den jeweiligen Bereich.
  const hatEigeneFelder = (si.bloecke || []).some(b => (b.eintraege || []).some(e => e && (e.bereichsfeld || (e.feld && typeof e.feld === 'object'))));

  // U-5 Schritt 1 (16.11.2026, D53): über dem Anlass die Brotkrumen „Anlässe ›“, derselbe Weg wie „Für einen Anlass“ der Seitenleiste.
  const _aufgabenSicht = !druck && !si._lageId;
  let html = '<div class="content-narrow">' +
    (_aufgabenSicht ? '<nav class="anlass-brotkrumen"><button type="button" class="btn-mini" data-anlass-uebersicht="1">' +
      escapeHTML(STRINGS.gruppeAnlaesse) + ' ' + escapeHTML(uiGlyph('next')) + '</button></nav>' : '') +
    '<div class="bereich-kopf"><span class="ico">' + icon(si.icon || 'star', 'iconHeading') + '</span>' +
    '<h2>' + escapeHTML(si.titel) + '</h2></div>';
  // Aktionsleiste (nicht in der Druck-Fassung): Umbau „immer editierbar" — kein Bearbeiten/Fertig
  // mehr; die eigenen Felder sind dauerhaft Eingabefelder (Auto-Save pro Feld). Geblieben ist das
  // Drucken für jedes Blatt — auch eine reine Linse darf man mitnehmen.
  let aktionen = '';
  const geschuetzteAdressen = [];   // FREIGABE-PERSON-STUMM, Blatt: die geschützten Zeilen dieses Blatts, für den Hinweis vor Druck und PDF
  if (!druck) {
    // U2-ADR-117: das Lage-Blatt ist ein EINGABE-Blatt, kein Brief — kein PDF-Knopf (der PDF-Pfad
    // `flowSituationPdf` erwartet eine echte Situation; die Felder stehen in ihren Bereichen und
    // werden dort gedruckt). Situationsblätter behalten das Drucken.
    if (!si._lageId) aktionen += '<button class="btn btn-sek" id="b-pdf">' + svgIcon(ICONS.fileDown) + ' ' + STRINGS.btnPdf + '</button>';
    if (!si._lageId) aktionen += '<button class="btn btn-sek" id="b-situation-json">' + svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.btnAlsDateiJson) + '</button>';
    /* Kette, Auftrag 4, Zug 1 (20.08.2026): der ZWEITE Knopf — dieselbe Liste, einmal hinein,
       einmal hinaus. Er steht am Blatt und NICHT in der Navigationsleiste: ein neuer Menüpunkt
       hätte diesen Zug nicht gelöst, sondern verschoben. Nicht am Lage-Blatt (dessen Felder
       wohnen in ihren Bereichen und gehen dort heraus) und nur, wo bearbeitet werden darf. */
    // U-5 Schritt 1: der Knopf steht jetzt im Kasten „Herausgeben“ neben der Aufgabenliste (anlassAufgabenHTML), nicht mehr unten.
    // ABN-B11 (11.11.2026): die Ausgabe-Knöpfe stehen am Ende des Blatts, nach den Angaben (s. unten, vor pausenZeileHTML).
    // Diktier-Hinweis (Tastatur-Mikrofon) — bei einem Blatt mit eigenen, editierbaren Feldern.
    if (darf && hatEigeneFelder) html += diktierHinweisHTML();
  }
  if (si.einfuehrung) html += '<p class="sektor-intro">' + escapeHTML(si.einfuehrung) + '</p>';
  // Auftragskette 14.08.2026, Glied 3: reine Rechtslage-Auskünfte, eine hinweis-box je Eintrag
  // (nicht zusammengefasst — jeder Satz bleibt für sich lesbar, wie an anderer Stelle im Projekt
  // schon üblich, z. B. modal-warnung). Additiv: si.hinweise ist bei bestehenden Situationen/
  // Lagen nie gesetzt, ändert also nichts an ihrem Rendering.
  if (Array.isArray(si.hinweise)) {
    for (const h of si.hinweise) html += '<div class="hinweis-box">' + escapeHTML(h) + '</div>';
  }
  // Lebenslage-Hinweise (16.10.2026): darüber klein, aus welcher Rechtslage die Sätze stammen; der Linktext ist die Norm.
  if (Array.isArray(si.rechtsraumHinweise) && si.rechtsraumHinweise.length) {
    html += '<p class="einst-hint">' + escapeHTML(STRINGS.lebenslageRechtslage.replace('{land}', () => si.rechtsraumHinweise[0].land)) + '</p>';
    for (const h of si.rechtsraumHinweise) html += '<div class="hinweis-box">' + escapeHTML(h.text) + ' <a href="' + escapeAttr(h.quelle) +
      '" target="_blank" rel="noopener noreferrer">' + escapeHTML(h.norm) + '</a></div>';
  }
  // Zug 2: Link zu einem verwandten, aber verschiedenen Blatt (nicht im Druck — dort führt kein
  // Klick). Additiv: si.verwandteSituation ist bei bestehenden Situationen/Lagen nie gesetzt.
  if (!druck && si.verwandteSituation && SITUATION_BY_ID[si.verwandteSituation]) {
    const verwandt = SITUATION_BY_ID[si.verwandteSituation];
    html += '<p class="fs-sm"><button type="button" class="btn-mini" data-klick-situation="' +
      escapeHTML(verwandt.id) + '">' +
      escapeHTML(STRINGS.situationVerwandteKnopf.replace('{titel}', verwandt.titel)) + '</button></p>';
  }
  // C14 (07.11.2026): ein Blatt verweist auf Bereiche, die sich mit der Lage ändern (Geburt → Krisenvorsorge, Personenzahl),
  // als Chip mit dem Namen des Bereichs, ohne eigenen Satz. Der Sprung läuft über data-klick-sektor/-feld (s. Verdrahtung unten).
  if (!druck && Array.isArray(si.verweisBereiche)) {
    const ziele = si.verweisBereiche.filter((v) => v && SEKTOR_BY_ID[v.sektor]);
    if (ziele.length) {
      html += '<p class="situation-verweise">';
      for (const v of ziele) {
        html += '<button type="button" class="chip" data-verweis-bereich="' + escapeAttr(v.sektor) + '" data-klick-sektor="' + escapeAttr(v.sektor) + '"' +
          (v.feld ? ' data-klick-feld="' + escapeAttr(v.feld) + '"' : '') + '>' + escapeHTML(SEKTOR_BY_ID[v.sektor].label) + ' ' + escapeHTML(uiGlyph('next')) + '</button> ';
      }
      html += '</p>';
    }
  }

  // Brief-Anbindung (SITUATION_FELD_EXPORT): zusätzliche sektor-gezogene Einträge mit Ziel = diese
  // Situation, als eigener Block angehängt (analog der Cross-Sektor-Lese-Sicht im Sektor).
  const briefExporte = SITUATION_FELD_EXPORT.filter(e => e.ziel === sitId);
  const bloecke = (si.bloecke || []).slice();
  if (briefExporte.length) {
    bloecke.push({ titel: STRINGS.situationSektorBlock, eintraege: briefExporte.map(e => ({ quelle: e.quelle, feld: e.feld })) });
  }
  // U2-ADR-246: angedockte, situationseigene Feld-Definitionen (aus einer geprüften Vorlage,
  // s. _templateFeldZuModell) — wörtlicher Spiegel des Brief-Anbindung-Blocks oben, auf einer
  // lokalen Kopie von `bloecke` (nie `si.bloecke` selbst), genau wie dort.
  const eigeneAngedockteFelder = ((data && data.situationFeldDefinitionen) || []).filter(d => d.situationId === sitId);
  if (eigeneAngedockteFelder.length) {
    // `id` statt `feldId`: die native Feld-Form (s. z. B. { feld: { id: 'geburt_klinik', … } }
    // oben in SITUATIONEN) erwartet `id` — die Übersetzungs-Schicht (_templateFeldZuModell)
    // liefert `feldId`, wie bei Bereichs-Feldern. Hier einmal auf die native Form gebracht.
    bloecke.push({ titel: STRINGS.situationEigeneFelderBlock, eintraege: eigeneAngedockteFelder.map(d => ({ feld: Object.assign({}, d, { id: d.feldId }) })) });
  }

  const offeneAngaben = [];   // Befund P14: die leeren Angaben der Zusammenstellung, gesammelt für den Block „Noch offen“
  const offenSammeln = !druck && _BEREICH_IDS_ERSETZT.length > 0;
  let blockHtml = '';
  const aufgaben = [];   // U-5 Schritt 1: je Block eine Aufgabe (Titel, vorhanden, Ziel des ersten fehlenden Eintrags)
  for (let bi = 0; bi < bloecke.length; bi++) {
    const block = bloecke[bi];
    const aufgabe = { titel: block.titel || '', index: bi, eingetragen: 0, gesamt: 0, ziel: null };
    aufgaben.push(aufgabe);
    // U2-ADR-117: ein Lage-Block trägt seinen Heimat-Bereich als data-lage-sektor — daran hängt
    // sowohl die Verdrahtung (verdrahteSektor*, container-gebunden) als auch der Schreibweg
    // (_lageBlattSpeichern faltet je Block in genau diesen Bereich).
    const lageSekAttr = block._lageSektor ? ' data-lage-sektor="' + escapeHTML(block._lageSektor) + '"' : '';
    // D.2 (Rest-Sichten, 26.08.2026): der Eintrags-Körper selbst ist für beide Darstellungen
    // (flache Sektion / klappbares <details>) identisch — nur die Hülle drumherum ändert sich.
    // Nebenbei zählt dieselbe Schleife mit, wie viele der Block-Felder gefüllt sind (für den
    // Klartext-Status in der summary, nur gebraucht wenn klappbar).
    let koerper = '';
    let feldZaehlungEingetragen = 0, feldZaehlungGesamt = 0;
    if (block.hint) koerper += '<p class="sektion-hint">' + escapeHTML(block.hint) + '</p>';
    for (const eintrag of (block.eintraege || [])) {
      if (eintrag && eintrag.bereichsfeld) {
        // U2-ADR-117: editierbares Bereichsfeld an Ort und Stelle. Gerendert wie im Sektor —
        // feldZeileHTML mit dem HEIMAT-Bereich als sektorId, gelesen aus data.sektoren[quelle],
        // gespeichert (über den blur/change-Autosave → _lageBlattSpeichern) in denselben Bereich.
        const def = eintrag.feld;
        const roh = feldRohwert(eintrag.quelle, def.id);   // M1 Zug 5/Zug 1 — die EINE Auflösung
        if (feldNurMitWertUndLeer(def, roh)) continue;      // G-6: Auffangfeld ohne Wert steht nicht im Blatt
        koerper += feldZeileHTML(def, roh, eintrag.quelle, darf && !druck, !!si._lageId);   // nur die Lage verdrahtet ihre Heimat-Blöcke (s. unten)
        feldZaehlungGesamt++;
        if (feldEingetragen(def, roh)) feldZaehlungEingetragen++;
        aufgabe.gesamt++;
        if (feldEingetragen(def, roh)) aufgabe.eingetragen++;
      } else if (eintrag && eintrag.quelle) {
        if (felderNurMitWert().has(eintrag.feld) && !feldEingetragen(null, feldRohwert(eintrag.quelle, eintrag.feld))) continue;   // G-6
        // Am Bildschirm (Befund P14, 01.11.2026): oben nur die gefüllten Angaben ohne Bereichsname in Klammern; die leeren sammelt der
        // aufklappbare Block „Noch offen“ am Ende, je Bereich unter einer Zwischenüberschrift. Im Druck bleibt jede Zeile wie bisher.
        // Nur in einem Produkt, das Bereiche ersetzt (Pro): dieselbe Funktion zeigt auch Privat, dessen Blätter Golden Master
        // Zeichen für Zeichen schützen; dort ändert sich nichts.
        if (!offenSammeln) {
          // DRUCK-BEREICHSZEILEN-OHNE-SCHUTZFILTER: eine geschützte Zeile, die nicht mitgeht, fehlt im Druck und trägt am Bildschirm das Zeichen.
          const _bleibt = _blattSektorZeileSensibel(eintrag.quelle, eintrag.feld) && !blattDruckFrei(sitId, eintrag.quelle + '.' + eintrag.feld);
          if (!(druck && _bleibt)) koerper += _nurBildschirm(situationSektorZeileHTML(eintrag.quelle, eintrag.feld), _bleibt);   // sektor-gezogen, Lese-Sicht
          if (!druck && _blattSektorZeileSensibel(eintrag.quelle, eintrag.feld)) {   // FREIGABE-PERSON-STUMM, Blatt
            if (feldEingetragen(null, feldRohwert(eintrag.quelle, eintrag.feld))) geschuetzteAdressen.push(eintrag.quelle + '.' + eintrag.feld);   // nur Zeilen MIT Wert zählen im Satz vor dem Druck
          }
        } else {
          const _qz = crossRefFeldUndRoh(eintrag.quelle, eintrag.feld);
          const _zeile = situationSektorZeileHTML(eintrag.quelle, eintrag.feld, true);
          if (_zeile) {
            if (_qz.feld && feldEingetragen(_qz.feld, _qz.roh)) {
              const _bleibt = _blattSektorZeileSensibel(eintrag.quelle, eintrag.feld) && !blattDruckFrei(sitId, eintrag.quelle + '.' + eintrag.feld);   // DRUCK-BEREICHSZEILEN-OHNE-SCHUTZFILTER
              if (!(druck && _bleibt)) koerper += _nurBildschirm(_zeile, _bleibt);
              if (!druck && _blattSektorZeileSensibel(eintrag.quelle, eintrag.feld)) geschuetzteAdressen.push(eintrag.quelle + '.' + eintrag.feld);   // FREIGABE-PERSON-STUMM, Blatt
            }
            else offeneAngaben.push({ sektor: eintrag.quelle, html: _zeile });
          }
        }
        aufgabe.gesamt++;
        if (feldEingetragen(null, feldRohwert(eintrag.quelle, eintrag.feld))) aufgabe.eingetragen++;
        else if (!aufgabe.ziel) aufgabe.ziel = { sektor: eintrag.quelle, feld: eintrag.feld, dokument: _feldErwartetDokument(eintrag.quelle, eintrag.feld) };
        // Ein sektor-gezogener Verweis ist kein eigenes Feld DIESES Blatts — zählt nicht mit
        // (kein Block der aktuell klappbaren Menge trägt eine solche Zeile, s. Kommentar oben
        // bei `klappbar: true`; falls doch einmal einer dazukäme, bliebe „gesamt" korrekt auf
        // die zählbaren Feld-Einträge beschränkt statt einen unzählbaren Verweis mitzuführen).
      } else if (eintrag && eintrag.feld && typeof eintrag.feld === 'object') {
        const f = eintrag.feld;                                           // eigenes Feld
        const eigeneAdr = _sitNs(sitId) + '.' + f.id;
        if (druck && feldIstSensibel(f, _sitNs(sitId)) && !blattDruckFrei(sitId, eigeneAdr)) continue;   // sensibel: nicht im Druck, außer nach der Regel der Herausgabe
        if (feldNurMitWertUndLeer(f, eigeneDaten[f.id])) continue;       // G-6: Auffangfeld ohne Wert
        let zeile = feldZeileHTML(f, eigeneDaten[f.id], druck ? null : _sitNs(sitId), darf && !druck, false);   // kein Schreibweg für data-gueltig-* auf diesem Pfad
        if (feldIstSensibel(f, _sitNs(sitId)) && !druck) {
          // Marker „nur am Bildschirm" hinter dem Label (erste </div> schließt das Label), wenn die Zeile nicht mitgedruckt wird.
          if (!blattDruckFrei(sitId, eigeneAdr)) zeile = _nurBildschirm(zeile.replace('</div>', () => _blattDruckMarkerHTML()), true);   // DRUCK-BEREICHSZEILEN-OHNE-SCHUTZFILTER
          if (feldEingetragen(f, eigeneDaten[f.id])) geschuetzteAdressen.push(eigeneAdr);   // nur Zeilen MIT Wert zählen im Satz vor dem Druck
        }
        koerper += zeile;
        feldZaehlungGesamt++;
        if (feldEingetragen(f, eigeneDaten[f.id])) feldZaehlungEingetragen++;
        aufgabe.gesamt++;
        if (feldEingetragen(f, eigeneDaten[f.id])) aufgabe.eingetragen++;
        // W-7, Zug 3: berechneter Fristhinweis direkt unter dem betroffenen Feld — nie im Druck
        // (dieselbe Zurückhaltung wie bei representationExpiryText, kein Papier-Datum, das veraltet).
        if (!druck) {
          const fristHinweis = _fristHinweisFuerFeld(f, eigeneDaten, null, new Date(), 'situation:' + sitId + '.' + f.id);   // A419 Weg 2: die Definition, nicht die Kennung
          if (fristHinweis) koerper += '<p class="vd-stand">' + escapeHTML(fristHinweis) + '</p>';
        }
      }
    }
    // D.2: klappbar NUR am Bildschirm — auf Papier gibt es keinen Klick, ein geschlossenes
    // <details> würde dort schweigend Inhalt verschlucken (dieselbe Zurückhaltung wie beim
    // Fristhinweis/sensibel-Feldern oben, die ebenfalls nie im Druck greifen).
    if (block.klappbar && !druck) {
      const status = feldgruppenStatusText(feldZaehlungEingetragen, feldZaehlungGesamt);
      blockHtml += '<details class="situation-block"' + ' data-anlass-block="' + escapeAttr(String(bi)) + '"' + (feldZaehlungEingetragen > 0 ? ' open' : '') + '>' +
        '<summary><span class="feldgruppen-karte-titel">' + escapeHTML(block.titel || '') + '</span>' +
        '<span class="feldgruppen-karte-status">' + escapeHTML(status) + '</span></summary>' +
        '<div class="feldgruppen-karte-koerper">' + koerper + '</div></details>';
    } else {
      blockHtml += '<div class="sektion"' + ' data-anlass-block="' + escapeAttr(String(bi)) + '"' + lageSekAttr + '><h3 class="sektion-titel">' + escapeHTML(block.titel || '') + '</h3>' + koerper + '</div>';
    }
  }
  if (_aufgabenSicht) html += anlassAufgabenHTML(si, aufgaben, darf);
  html += blockHtml;

  // Vor Druck und PDF, nur am Bildschirm: wie viele geschützte Angaben nicht mitgehen, und welche geschützten mitgehen. Auf dem Blatt selbst steht der Satz nie —
  // ein Blatt für Dritte sagt nicht, dass es geschützte Angaben gibt.
  if (!druck && geschuetzteAdressen.length) {
    const satz = [blattNichtGedrucktSatz(sitId, geschuetzteAdressen), blattMitgehenSatz(sitId, geschuetzteAdressen)].filter(Boolean).join(' ');
    html += '<p class="einst-hint" id="blatt-druck-hinweis" aria-live="polite"' + (satz ? '' : ' ' + 'hidden') + '>' + escapeHTML(satz) + '</p>';
  }
  if (!druck && offeneAngaben.length) {
    // Befund P14: aufklappbar, geschlossen; je Bereich eine Zwischenüberschrift, in der Reihenfolge, in der die Bereiche zuerst vorkommen.
    const jeBereich = new Map();
    for (const o of offeneAngaben) jeBereich.set(o.sektor, (jeBereich.get(o.sektor) || '') + o.html);
    let offenHTML = '';
    for (const [sektorId, zeilen] of jeBereich) {
      const bereich = SEKTOR_BY_ID[sektorId];
      offenHTML += '<h4 class="feldgruppen-karte-titel">' + escapeHTML((bereich && bereich.label) || '') + '</h4>';
      offenHTML += zeilen;
    }
    const offenTitel = nachZahl(offeneAngaben.length, STRINGS.situationOffenTitelEins, STRINGS.situationOffenTitel).replace('{n}', () => String(offeneAngaben.length));
    // Der Block ist fertiges, oben maskiertes Markup; er wird einzeln angehängt, nicht zwischen Tags verkettet.
    html += '<details class="situation-block" data-situation-offen="1"><summary>' + escapeHTML(offenTitel) +
      '</summary><div class="feldgruppen-karte-koerper">';
    html += offenHTML;
    html += '</div></details>';
  }
  if (aktionen) html += '<div class="bereich-aktionen">' + aktionen + '</div>';   // ABN-B11: erst die Angaben, dann die Ausgabe
  if (!druck) html += pausenZeileHTML();   // Bildschirm-Zusage, nicht aufs Papier
  html += '</div>';
  c.innerHTML = html;

  if (druck) return;
  // Click-Through auf sektor-gezogene Zeilen.
  c.querySelectorAll('[data-klick-sektor]').forEach(row => {
    row.onclick = () => oeffneSektorFeld(row.getAttribute('data-klick-sektor'), row.getAttribute('data-klick-feld'));
    if (row.tagName === 'BUTTON') return;
    // BITV 9.2.1.1 und 9.4.1.2: die Feldzeile ist ein Verweis ins Feld, auch mit der Tastatur. Nur am Bildschirm, nie im Druck.
    row.setAttribute('role', 'link');
    row.setAttribute('tabindex', '0');
    row.onkeydown = (ev) => {
      if (ev.key !== 'Enter' || ev.target !== row) return;   // ein Knopf oder Verweis im Wert behält seine eigene Taste
      ev.preventDefault();
      row.onclick();
    };
  });
  // Zug 2: Link zu einer verwandten Situation (z. B. Verwitwung → „Nach einem Todesfall").
  const verwandtBtn = c.querySelector('[data-klick-situation]');
  if (verwandtBtn) verwandtBtn.onclick = () => oeffneSituation(verwandtBtn.getAttribute('data-klick-situation'));
  // Als PDF — §5.4 Export-Modul: zeichnet das Situationsblatt mit jsPDF und lädt es herunter.
  const pdfBtn = document.getElementById('b-pdf');
  if (pdfBtn) pdfBtn.onclick = () => flowSituationPdf(sitId);
  const jsonBtn = document.getElementById('b-situation-json');
  if (jsonBtn) jsonBtn.onclick = () => flowSituationJson(sitId);
  // Kette, Auftrag 4, Zug 1: der Weg nach draußen, an dem Blatt, das man gerade ausfüllt.
  const herausBtn = document.getElementById('b-anlass-herausgeben');
  if (herausBtn) {
    herausBtn.onclick = () => flowAnlassExport(sitId);
  }
  // U-5 Schritt 1: Brotkrumen und „Eintragen“ an einer Aufgabe, deren Felder auf diesem Blatt stehen (Sprung zum Block).
  const brot = c.querySelector('[data-anlass-uebersicht]');
  if (brot) brot.onclick = () => oeffneErledigen();
  c.querySelectorAll('[data-aufgabe-einlesen]').forEach((b) => { b.onclick = () => flowEinlesen(b.getAttribute('data-aufgabe-einlesen')); });
  c.querySelectorAll('[data-aufgabe-block]').forEach((b) => {
    b.onclick = () => {
      const ziel = document.querySelector('[data-anlass-block="' + b.getAttribute('data-aufgabe-block') + '"]');
      if (!ziel) return;
      if (ziel.tagName === 'DETAILS') ziel.open = true;
      if (ziel.scrollIntoView) ziel.scrollIntoView({ block: 'start' });
    };
  });

  // U2-ADR-117: Lage-Blatt — jeden Heimat-Bereich-Block mit SEINEM Bereich verdrahten. Die A62-
  // Funktionen sind container-gebunden (`blk`), darum verdrahtet jeder Block genau die Felder
  // seines Bereichs: Sensibel-Knopf, Ref-Picker (+ „__neu__" → sektorFeldSetzen), Listen-Editor,
  // refMehrfach, Chips — alle an den richtigen Heimat-Bereich. Die eigene-Felder-Verdrahtung unten
  // (situationFeldSetzen) gilt NUR echten Situationen und wird für Lagen übersprungen.
  if (si._lageId) {
    c.querySelectorAll('[data-lage-sektor]').forEach(blk => {
      const sek = blk.getAttribute('data-lage-sektor');
      const sdef = SEKTOR_BY_ID[sek];
      if (!sdef) return;
      verdrahteSektorAktionen(blk, sek, sdef, darf);
      verdrahteSektorEingaben(blk, sek, sdef, darf);
    });
    return;
  }
  // Umbau „immer editierbar": kein Bearbeiten/Fertig mehr — die eigenen Felder sind dauerhaft
  // Eingabefelder; Auto-Save pro Feld läuft über den delegierten blur/change-Listener auf #content.

  // E2 D1 (15.07.2026, Stufe-1-Fund): Ref-Picker in Situationsblättern hatten KEINE „__neu__"-
  // Verdrahtung — der Sektor-Pfad (renderSektor) setzt sie hartcodiert auf sektorFeldSetzen. Ohne
  // diese Verdrahtung wäre „+ Neue Person anlegen" in geburt_hebamme/erb_notar ein toter Menüpunkt
  // (der globale Auto-Save-Listener behandelt „__neu__" nur sicher als leer, öffnet aber nichts).
  // Spiegelt den Sektor-Pfad, schreibt aber über situationFeldSetzen in data.situationen[sitId].
  const findeEigenesFeld = (fid) => {
    for (const block of (si.bloecke || [])) {
      for (const eintrag of (block.eintraege || [])) {
        if (eintrag && eintrag.feld && typeof eintrag.feld === 'object' && eintrag.feld.id === fid) return eintrag.feld;
      }
    }
    return null;
  };
  c.querySelectorAll('[data-edit-ref]').forEach(sel => {
    sel.onchange = () => {
      if (sel.value !== '__neu__') return;
      const fid = sel.getAttribute('data-edit-ref');
      const feld = findeEigenesFeld(fid);
      if (!feld) return;
      sel.value = '';   // Zurücksetzen, bis Inline-Anlage durch ist
      flowRefNeueEntitaet(feld, (newId) => {
        situationFeldSetzen(sitId, fid, { ref: newId, override: '' });
        renderContent();
      });
    };
  });
}

/* ════════════════════════════════════════════════════════════════════════
   §5.4 Export-Modul — Situationsblatt als PDF (jsPDF, inline 3. Skript-Block).
   Datenpfad = reine Lese-Sicht (sensibel-Felder raus, „nicht hinterlegt" wie am Bildschirm),
   kein Krypto. Modell + Meta sind rein/testbar; das Zeichnen lebt in drawFlowSheet und
   wird im Browser verifiziert (jsPDF läuft nicht im Node-Harness).
   ════════════════════════════════════════════════════════════════════════ */

// Datum vierstellig deutsch (Nachbesserung 20.07.2026, Geräte-Befund file://): feldWertText/
// feldWertHTML hatten KEINEN Fall für typ:'datum' und fielen auf String(roh) zurück — rohes ISO
// (z. B. „1999-07-20") in Situationsblatt/Notfall-/Angehörigen-Sicht, nicht nur in der Listenzeile.
// Anders als datumKurz() (zweistelliges Jahr, für kompakte Meta-Zeilen wie Build-Datum/Fußzeile)
// trägt diese Funktion das volle Jahr — bei Testament/Vollmacht rechtlich relevant.
// Nicht parsbar (z. B. historisch fehlerhaft gespeicherter Wert) → roher String, nie stumm leer.
// NICHT in feldWertText() selbst eingebaut (Versuch verworfen, s. u.) — die Funktion ist geteilt
// mit den maschinenlesbaren Export-Mappern (SD-JWT-VC/vCard/Sozialversicherung, ab Zeile 7869),
// die zwingend ISO brauchen (Round-Trip-Tests schlugen fehl). Der Aufruf sitzt gezielt hinter
// _wertTextMenschlich() (unten) — dem Wrapper für alle menschlich lesenden/vorlesenden Stellen.
// Seit 05.10.2026 nach der Regel des Produkts (`datumAnzeigen`), nicht mehr fest TT.MM.JJJJ — der Name
// ist geblieben, weil Ausgabewege und Proben ihn rufen. Ein gespeicherter Tag bleibt der Tag, ein
// Zeitstempel wird lokal gelesen, Unfug kommt unverändert zurück (ein Test hält das fest).
function _datumDeutsch(iso) {
  const raus = datumAnzeigen(iso);
  return raus == null ? String(iso || '') : raus;
}
// Klartext-Wert eines Feldes — Spiegel von feldWertHTML ohne HTML. Für PDF/Export.
// `opt` (Zug 1 Sensibel-Architektur) reicht bei typ:'liste' an listenEintragZusammenfassung
// durch — s. dort. Ohne `opt`: unverändertes Verhalten.
/* Die Aufzählung einer Mehrfachauswahl, EINE Stelle für Text und HTML (28.09.2026). Ein Optionstext, der selbst auf ein Satzzeichen der
   Aufzählung endet (die amtlichen Situationen der Patientenverfügung: „… befinde,"), bekäme sonst ein zweites: „befinde,, ich …".
   Gekürzt wird nur für die Aufzählung — der Wortlaut der Option bleibt. Anlass für die eine Stelle: der erste Fix (v818) saß nur in
   feldWertText; feldWertHTML trug eine eigene Kopie und zeigte in der Bereichsansicht weiter „,,". Wächter:
   tests/aufzaehlung-kein-doppeltes-satzzeichen.test.js (beide Wege, Kern und Lese-App). */
function _aufzaehlungVerbinden(texte, join = listed) {
  // Auch die Auslassung der BMJ-Bausteine („… befinde ...“, seit 01.10.2026 im amtlichen Wortlaut) zählt als Satzzeichen der Aufzählung.
  return join(texte.map(t => String(t).replace(/(?:\s*(?:\.\.\.|…))?[\s,;]*$/, '')).filter(Boolean));
}
