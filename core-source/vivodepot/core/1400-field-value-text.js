function feldWertText(feld, roh, opt) {
  // opt.leer (16.11.2026): was für „nichts anzuzeigen“ steht. Vorgabe ist der Platzhalter der Anzeige; wer nur wissen will, ob es
  // etwas zu zeigen gibt (die Suche), fragt mit { leer: '' } und vergleicht keinen Anzeigetext.
  const leer = (opt && typeof opt.leer === 'string') ? opt.leer : STRINGS.leerZustand;
  if (!feldEingetragen(feld, roh)) return leer;
  const join = opt && opt.data ? listedAsData : listed;   // `data`: the text goes into a field of a file
  if (rechtsraumCodeWertIst(roh)) return rechtsraumCodeWertText(roh, join);   // U2-ADR-482: Bezeichnungen aus der Liste, nie das rohe Array
  // Paket 3 (F-5): Klartext (Code bleibt aus PDF/QR); ein Einzelwert von vor der Chip-Mechanik geht durch dieselbe Stelle.
  if (istCodierterWert(roh)) return codeChipKlartext(roh.systemId ? liesCodeListe(roh.systemId) : null, { text: roh.anzeigeName, code: { code: roh.code } }) || roh.anzeigeName;
  if (feld.codeListe) {
    // Chip-Mechanik (E1 Option C): Chip-Array → Klartexte, „, "-getrennt (Code bleibt aus PDF/QR). Bei einer Liste mit
    // herkunftPflicht kommt der Text aus der Liste, nicht aus dem gespeicherten Chip (codeChipKlartext): PDF, QR und Karte
    // zeigen sonst bei älteren Depots den früheren eigenen Namen ungekennzeichnet (Befund ICD-TITEL-LIVE-VERAENDERT).
    const arr = Array.isArray(roh) ? roh : [];
    const liste = liesCodeListe(feld.codeListe);
    // opt.mitDosis setzt nur die Import-Vorschau mit allen Angaben. PDF, QR und Karte setzen die Einzelfelder samt Dosis, auch aus einem fremden IPS (chipAusgabeZeile, U2-ADR-524 Nachtrag).
    return chipsListed(arr, arr.map(c => {
      const klartext = codeChipKlartext(liste, c);
      // Unterangaben aus dem Template (02.12.2026) stehen in jeder lesbaren Ausgabe hinter der Zeile, mit ihren Beschriftungen.
      const unter = klartext ? chipUnterangabenAnzeige(c, feld.chipAngaben) : '';
      if (!(opt && opt.mitDosis)) { const z = chipAusgabeZeile(c, klartext); return z && unter ? z + ' · ' + unter : z; }
      const angaben = klartext ? chipAngabenAnzeige(c) : '';
      return angaben ? klartext + ' · ' + angaben : klartext;
    }).filter(Boolean), join) || leer;
  }
  if (feld.typ === 'ref') {
    if ((feld.entitaet || 'person') === 'mappe') {
      const e = mappeEintrag(roh && roh.ref);
      return (e && (e.beschriftung || e.dateiname)) || leer;
    }
    return entitaetAnzeige(roh, feld.entitaet || 'person', optFreigabe(opt)) || leer;
  }
  if (feld.typ === 'refMehrfach') {
    // U2-ADR-065: Array von {ref,override} → Namen, „, "-getrennt (Anzeige-Reihenfolge = Array-Reihenfolge).
    const arr = Array.isArray(roh) ? roh : [];
    return join(arr.map(e => entitaetAnzeige(e, feld.entitaet || 'person', optFreigabe(opt))).filter(Boolean)) || leer;
  }
  if (feld.typ === 'auswahl') {
    const opt = (Array.isArray(feld.optionen) ? feld.optionen : []).find(o => o.wert === roh);
    return (opt && opt.label) || String(roh);
  }
  if (feld.typ === 'mehrfachauswahl') {
    // Array gewählter Options-Werte → Labels, „, "-getrennt. NIE das rohe Array anzeigen (Auflage 1).
    const werte = Array.isArray(roh) ? roh : [roh];
    const opts = Array.isArray(feld.optionen) ? feld.optionen : [];
    // Ein Optionstext, der selbst auf ein Satzzeichen der Aufzählung endet (die amtlichen Situationen der Patientenverfügung:
    // „… befinde,"), bekäme sonst ein zweites: „befinde,, ich …" (gefunden 28.09.2026 an U2-ADR-440). Nur für die Aufzählung
    // gekürzt — der Wortlaut der Option bleibt unverändert.
    return _aufzaehlungVerbinden(werte.map(w => { const o = opts.find(x => x.wert === w); return (o && o.label) || String(w); }), join);
  }
  if (feld.typ === 'liste') {
    if (!Array.isArray(roh) || roh.length === 0) return leer;
    if (!Array.isArray(feld.unterFelder) || !feld.unterFelder.length) {
      return satzMit(nachZahl(roh.length, STRINGS.listenEintragSg, STRINGS.listenEintragPl), { n: roh.length });
    }
    return _groupsLike(join)(roh.map(e => listenEintragZusammenfassung(feld, e, opt)).filter(Boolean));
  }
  if (feld.typ === 'verweis') {
    // Klartext-Zwilling von feldWertHTML — auf einem gedruckten/exportierten Blatt reicht die
    // nackte Adresse, kein <a> nötig. Dieselbe Prüfung, dieselbe Fail-closed-Haltung.
    return _verweisZielGeprueft(feld.ziel) || leer;
  }
  return String(roh);   // text / textarea (Zeilenumbrüche bleiben erhalten)
}

// Reines Daten-Modell eines Situationsblatts: Titel + Blöcke mit Zeilen {label, wert, quelle}.
// sensibel-Felder fallen weg; leere Blöcke (alle Zeilen sensibel) werden ausgelassen. Spiegelt
// den renderSituation-Datenpfad (sektor-gezogen + eigene Felder + Brief-Anbindung).
// Menschlich lesbarer Klartext-Wert (Nachbesserung 20.07.2026): feldWertText bleibt UNVERÄNDERT
// für die maschinenlesbaren Export-Mapper (s. Kommentar bei _datumDeutsch) — hier zusätzlich
// Datum → deutsch, für jede Stelle, die für Menschen liest/vorliest, statt weiterverarbeitet
// (Situationsblätter, Notfall-Kern-QR/-Karte, Bereichs-/Gesamt-PDF, Import-Vorschau, Vorlese-Text).
// Leer-Fall bleibt bei feldWertText (STRINGS.leerZustand).
/* PDF-Listen als Block je Eintrag (GL B2, Punkte 4 und 5, 02.11.2026): eine Wiederholgruppe stand im PDF als ein Fließtext
   („…; …; …“). Die Zeile trägt jetzt zusätzlich ihre Einträge als Teile `{ label, text }` (listenEintragTeile, dieselben
   Unterfelder, Ausnahmen und Zurückhaltungen wie die Zusammenfassung), und _sheetRows setzt je Eintrag einen Block.
   Die Eigenschaft ist NICHT aufzählbar: die eingebettete Datenfassung serialisiert das Modell (WYSIWYG-Pflicht, s. dort) und
   bleibt so wortgleich; `wert` trägt weiter den Text. Probe: tests/pdf-listen-block-je-eintrag.test.js. */
function _pdfListenEintraegeAnhaengen(zeile, feld, roh, opt) {
  if (feld && feld.codeListe && entryKindOf(feld) && Array.isArray(roh)) return _pdfEntriesAnhaengen(zeile, feld, roh, opt);
  if (!feld || feld.typ !== 'liste' || !Array.isArray(feld.unterFelder) || !feld.unterFelder.length || !Array.isArray(roh)) return zeile;
  const eintraege = roh.map((e) => listenEintragTeile(feld, e, opt)).filter((t) => t.length);
  if (eintraege.length) Object.defineProperty(zeile, 'eintraege', { value: eintraege, enumerable: false, configurable: true });
  return zeile;
}
/* Die Einträge einer Art im PDF (D38/D39): je Eintrag ein Block mit dem Namen und den Zeilen aus `document` der Art, dieselben Regeln wie die
   Zeile für PDF, QR und Karte (chipAusgabeZeile): der Name aus der Liste oder der Person; `onlyNamed` nur bei einem eigenen Eintrag. */
/* Dazu (08.12.2026) die Unterangaben aus dem Template (Stand, Grund des Absetzens) mit ihren Beschriftungen und, wo der Eintrag
   nach dem Anlegen geändert wurde, der Tag der letzten Änderung aus seinem Stempel (ohne Namen: der Name geht nur mit Freigabe hinaus). */
function _pdfEntriesAnhaengen(zeile, feld, roh, opt) {
  const kind = entryKindOf(feld);
  const liste = liesCodeListe(feld.codeListe);
  const sektorId = opt && opt.sektorId;
  const defs = sektorId ? chipAngabenDef(sektorId, feld.id) : [];
  const eintraege = roh.map((c) => {
    const klartext = codeChipKlartext(liste, c);
    if (!klartext) return [];
    const bez = _chipFeldText(c, 'name');
    const teile = [{ label: STRINGS[kind.row[0].label], text: (bez && !c.code) ? bez : klartext }];
    for (const d of kind.document) {
      const w = d.onlyNamed && !bez ? '' : _chipFeldText(c, d.field);
      if (w) teile.push({ label: STRINGS[d.label], text: w });
    }
    for (const a of defs) {
      const w = _chipFeldText(c, a.id);
      if (!w) continue;
      const o = a.typ === 'auswahl' ? (Array.isArray(a.optionen) ? a.optionen : []).find((x) => x && x.wert === w) : null;
      if (a.typ === 'auswahl' && !(o && o.label)) continue;
      teile.push({ label: String(a.label || ''), text: o ? String(o.label) : w });
    }
    const st = (sektorId && c && typeof c.id === 'string') ? _eintragStempel(sektorId, feld.id, c.id) : null;
    if (st && st.listenAenderung === 'geaendert' && typeof st.zeitpunkt === 'string' && _kalenderDatum(st.zeitpunkt.slice(0, 10))) {
      teile.push({ label: STRINGS[kind.texts.changed], text: datumAnzeigen(st.zeitpunkt.slice(0, 10)) || st.zeitpunkt.slice(0, 10) });
    }
    return teile;
  }).filter((t) => t.length);
  if (eintraege.length) Object.defineProperty(zeile, 'eintraege', { value: eintraege, enumerable: false, configurable: true });
  return zeile;
}
/* Beschriftung im PDF: ein Doppelpunkt nur, wenn die Beschriftung nicht schon auf ein Satzzeichen endet — „Wohnungsschlüssel — wer
   hat einen?“ bekommt keinen (GL B2 Punkt 5). Die Unterbeschriftung eines Eintrags wiederholt den Namen der Gruppe nicht:
   „BundID — E-Mail-Adresse“ steht unter „BundID“ als „E-Mail-Adresse“. */
// The signs that close a label already come from the language module (Greek „;“, Arabic U+061F); the sign of a label itself always does.
function _labelClosed(label) {
  const last = label.trim().slice(-1);
  return !!last && (labelAlone('') + (STRINGS.beschriftungSchluss || '')).includes(last);
}
// A label inside a sentence stands without the sign that closes it.
function _labelOpen(label) { return (_labelClosed(label) ? label.trim().slice(0, -1) : label).trim(); }
function _pdfBeschriftung(label) {
  const l = String(label || '');
  return _labelClosed(l) ? l : labelAlone(l);
}
function _pdfUnterBeschriftung(gruppe, label) {
  const g = String(gruppe || ''), l = String(label || '');
  return (g && l.indexOf(g + ' — ') === 0) ? l.slice(g.length + 3) : l;
}
function _wertTextMenschlich(feld, roh, opt) {
  // `opt.datumsRegeln` (05.10.2026): ein Rechtstext reicht die Regel seines Rechtsraums durch (`rechtsraumRegeln`).
  if (feld && feld.typ === 'datum' && feldEingetragen(feld, roh) && opt && opt.datumsRegeln) {
    const t = datumAnzeigen(roh, { regeln: opt.datumsRegeln }); return t == null ? String(roh) : t;
  }
  if (feld && feld.typ === 'datum' && feldEingetragen(feld, roh)) return _datumDeutsch(roh);
  // B07: ein gesetztes Häkchen ist eine Aussage, kein Rohwert („true“). Wie bei den Listen-Häkchen
  // (listenEintragZusammenfassung) steht nur die Bejahung da; ein nicht gesetztes Häkchen ist nicht eingetragen.
  if (feld && feld.typ === 'checkbox' && feldEingetragen(feld, roh)) return STRINGS.jaHaekchen;
  // Eine Zahl nach den Trennern des Produkts (05.10.2026); feldWertText bleibt Maschinenform. In einem Rechtstext nach den
  // Trennern seines Rechtsraums wie das Datum (30.10.2026, Gegenlesung Rechtsraum): „1,000“ in einer deutschen Vollmacht
  // läse sich als eins.
  if (feld && feld.typ === 'zahl' && feldEingetragen(feld, roh)) {
    const z = (opt && opt.datumsRegeln) ? zahlAnzeigen(roh, { regeln: opt.datumsRegeln }) : zahlAnzeigen(roh); if (z != null) return z;
  }
  return feldWertText(feld, roh, opt);
}
// Befund 2 („Die Ausgabewege, an denen die Prüfung vorbeiläuft", 12.08.2026) — dieselben
// Bereichs-Felder, die `situationModell` fürs Blatt zieht (nur die ECHTEN Sektor-Cross-Refs,
// `eintrag.quelle` gesetzt), für die Unstimmigkeits-Ansage. Virtuelle Instrument-Zeilen
// (INSTRUMENT_ZEILE_PRAEFIX, s. crossRefFeldUndRoh) sind abgeleitet, kein Sektor-Feld —
// `_unstimmigeFelderAusPaaren` überspringt sie von selbst (feldDefFuer liefert nichts).
function _situationUnstimmigePaare(sitOrId) {
  const si = (typeof sitOrId === 'string') ? SITUATION_BY_ID[sitOrId] : sitOrId;
  if (!si) return [];
  const paare = [];
  for (const block of (si.bloecke || [])) {
    for (const eintrag of (block.eintraege || [])) {
      if (eintrag && eintrag.quelle) paare.push({ sektor: eintrag.quelle, feld: eintrag.feld });
    }
  }
  return paare;
}
function situationModell(sitOrId) {
  const si = (typeof sitOrId === 'string') ? SITUATION_BY_ID[sitOrId] : sitOrId;
  if (!si) return null;
  const sitId = si.id;
  const eigeneDaten = (data && data.situationen && data.situationen[sitId]) || {};
  const rohBloecke = (si.bloecke || []).slice();
  const briefExporte = SITUATION_FELD_EXPORT.filter(e => e.ziel === sitId);
  if (briefExporte.length) {
    rohBloecke.push({ titel: STRINGS.situationSektorBlock, eintraege: briefExporte.map(e => ({ quelle: e.quelle, feld: e.feld })) });
  }
  // U2-ADR-246: wörtlicher Spiegel der Injektion in renderSituation — dieselbe Quelle
  // (data.situationFeldDefinitionen), dieselbe id-statt-feldId-Anpassung.
  const eigeneAngedockteFelder = ((data && data.situationFeldDefinitionen) || []).filter(d => d.situationId === sitId);
  if (eigeneAngedockteFelder.length) {
    rohBloecke.push({ titel: STRINGS.situationEigeneFelderBlock, eintraege: eigeneAngedockteFelder.map(d => ({ feld: Object.assign({}, d, { id: d.feldId }) })) });
  }
  const bloecke = [];
  for (const block of rohBloecke) {
    const zeilen = [];
    for (const eintrag of (block.eintraege || [])) {
      if (eintrag && eintrag.quelle) {
        const qS = SEKTOR_BY_ID[eintrag.quelle];
        const _bezug = crossRefFeldUndRoh(eintrag.quelle, eintrag.feld);
        const qF = _bezug.feld, roh = bereichFeldHatRolle(eintrag.quelle, eintrag.feld, 'personenListe') ? personenListeZurAusgabe() : _ohnePrivateMitRolle(eintrag.quelle, eintrag.feld, _bezug.roh);
        // „Die Sensibel-Architektur", Zug 2 (09.08.2026): dieser Zweig zieht ein
        // ECHTES Sektorfeld in ein Situationsblatt (z. B. Erbfall/Notar). Bislang UNGEPRÜFT —
        // ein schema- oder nutzer-sensibles Sektorfeld ging über diesen Weg immer heraus, auch
        // wenn dieselbe Feld-id im eigenen Bereich zurückgehalten wurde. `eintrag.quelle` ist
        // hier eine ECHTE Bereichs-id (kein `sit:`-Namensraum) — derselbe Prüfpfad wie überall.
        // Schnitt Glied 2/Etappe 2c — „Weglassen, nicht Umbelegen": ein Ziel ohne Felddefinition
        // entfällt aus dem Blatt (PDF/JSON), statt mit rohem feldId als Beschriftung zu
        // erscheinen. Spiegel von situationSektorZeileHTML für den Ausgabeweg.
        if (!qF) continue;
        // Ein Listen-Unterfeld (`liste:<liste>:<art>:<unterfeld>`) über seinen Selektor — dort steht die Entscheidung der Person
        // (Befund LISTEN-UNTERFELD-ABFLUSS, wie in `_datensatzAusEintraegen`); mit der blanken Kennung galt eine Rücknahme nicht.
        if (qF && angabeNachKennungSensibel(qF, eintrag.quelle, eintrag.feld) && !blattDruckFrei(sitId, eintrag.quelle + '.' + eintrag.feld)) continue;   // außer nach der Regel der Herausgabe
        /* FHIR-IPS-UNTERFELD-RUECKNAHME-IGNORIERT, dieselbe Klasse (19.10.2026): das Blatt prüfte nur das Feld; eine Liste ging
           mit jedem Unterfeld hinaus, auch einem, das die Person am Unterfeld zurückgenommen hatte. Jetzt entscheidet je Unterfeld
           `unterfeldAusgabeSensibel`.
           SITUATIONSBLATT-IBAN-OHNE-FREIGABE (19.10.2026, HOCH): mit `feldFreigabe: true` galt jedes Listenfeld als freigegeben, und
           ein offenes Feld (Konten) trug die IBAN ins Blatt, ohne dass die Person sie je freigegeben hatte. Die Freigabe des Felds
           trägt die Unterfelder nur bei einem von sich aus geschützten Feld, das die Person freigegeben hat — wie in jedem anderen
           Ausweg (`feldFreigabeTraegtUnterfelder`); sonst gibt allein die Entscheidung am Unterfeld frei. */
        const feldFreigabe = feldFreigabeTraegtUnterfelder(qF, eintrag.quelle);
        const entries = _withoutEmptiedEntries(qF, roh, eintrag.quelle, false, feldFreigabe);
        if (entries !== roh && !entries.length) continue;   // nothing left of any entry: as a field that stays back as a whole
        zeilen.push({ label: (qF && qF.label) || eintrag.feld, wert: _wertTextMenschlich(qF || { typ: 'text' }, entries, { sektorId: eintrag.quelle, feldFreigabe }), quelle: (qS && qS.label) || eintrag.quelle });
      } else if (eintrag && eintrag.feld && typeof eintrag.feld === 'object') {
        const f = eintrag.feld;
        if (feldIstSensibel(f, _sitNs(sitId)) && !blattDruckFrei(sitId, _sitNs(sitId) + '.' + f.id)) continue;   // sensibel: nicht ins PDF, außer nach der Regel der Herausgabe
        zeilen.push({ label: f.label || f.id, wert: _wertTextMenschlich(f, eigeneDaten[f.id], { sektorId: _sitNs(sitId), feldFreigabe: feldFreigabeTraegtUnterfelder(f, _sitNs(sitId)) }), quelle: '' });
      }
    }
    if (zeilen.length) bloecke.push({ titel: block.titel || '', zeilen });
  }
  const dokZ = blattDokumentZeilen(si);
  if (dokZ.length) bloecke.push({ titel: blattDokumenteTitel(si), zeilen: dokZ.map((z) => ({ label: z.label, wert: z.wert, quelle: '' })) });
  return { id: sitId, titel: si.titel, einfuehrung: si.einfuehrung || '', bloecke };
}

// Kopf-/Fuß-Metadaten (rein/testbar). Generierer = handelnde Person (Sitzungs-Akteur), im Anker-
// Modus die Depot-Inhaberin; Fallback auf den Identitäts-Namen. Die Sub-Form „erstellt von
// [Bevollmächtigte] unter Vollmacht für [Inhaber]" gehört zu Block 4 (nicht gebaut) — hier NICHT
// erfunden, nur der Anker-Generierer.
// `anker` wie bei vollDepotPdfMeta.
function situationPdfMeta(sitOrId, anker) {
  const si = (typeof sitOrId === 'string') ? SITUATION_BY_ID[sitOrId] : sitOrId;
  const identName = inhaberNameFreigegeben();
  const akteur = aktuellerSitzungsAkteur();   // { personId, … } | null
  const generierer = _ohneVertretungsNamen(anker) ? '' : ((akteur && akteurNameZurAusgabe(akteur.personId)) || (imSubKontext() ? '' : identName) || '');
  const datum = datumAnzeigenAusDate(new Date());
  // Teil 5.3 — im Sub-Kontext trägt der Fuß die scharfe Provenienz: der Generierer ist die
  // Bevollmächtigte (handelnde Person), der Inhaber kommt aus der Verwaltungsliste (aktiverSubName).
  const forOther = imSubKontext();
  const inhaber = forOther ? subNameZurAusgabe() : '';
  return { anlass: (si && si.titel) || '', generierer, datum, copyright: '© ' + _markeName(), forOther, inhaber, vertretungsArt: _aktuelleVertretungsArt() };
}

/* White Label im Dokument-Fuß (Entscheidung 16.09.2026, U2-ADR-400 §2): bei White Label steht
   vorn der Partnername, sonst VIVODEPOT. Der Haftungstext dahinter bleibt wortgleich — Fassung C
   (U2-ADR-025) ist im Textsatz unverändert, getauscht wird hier am Verbrauchsort nur das
   führende Markenwort, in jeder Sprache, deren Satz mit „VIVODEPOT · " beginnt. */
function _dokFussHaftungMitMarke() {
  return _haftungMitMarke(STRINGS.dokFussHaftung);
}
/* Der Fuß der Datenausgaben (Bereichs-, Voll-Depot-, Situations-PDF, Patientenkurzakte) sagt nicht „Entwurf“: er gibt die Angaben der
   Person wieder, kein von ihr aufgesetztes Dokument (U2-ADR-025, Nachtrag 14.11.2026). Verfügungen und Erklärungen behalten Fassung C. */
function _datenFussHaftungMitMarke() {
  return _haftungMitMarke(STRINGS.datenFussHaftung);
}
function _haftungMitMarke(satz) {
  if (typeof satz !== 'string') return satz;
  const name = _markeName();
  if (_markeIstEingebaut(name)) return satz;
  // The sentence of the language module may write the mark in any case.
  const wortmarke = HERKUNFTSORT_ANGABEN.urheberin.marke + ' · ', anfang = satz.slice(0, wortmarke.length);
  return anfang.toLowerCase() === wortmarke.toLowerCase() ? name + ' · ' + satz.slice(wortmarke.length) : satz;
}
/* „Erstellt mit Vivodepot“ auf jeder Ausgabe (U2-ADR-496 Nr. 6, U2-ADR-400 Nachtrag 18.10.2026): ein Herkunftsort-Schlüssel,
   kein Markenwort — `{urheberin}` löst aus HERKUNFTSORT_ANGABEN auf, nie aus dem Branding; unter einer Partnermarke steht darum
   weiter die Software, nicht der Partner. Nicht abschaltbar. Jeder PDF-Fuß liest diese Funktion (tests/erstellt-mit-und-powered-by.test.js). */
function _ausgabeErstelltMit() {
  return _herkunftsortAusgabe('ausgabeErstelltMit', STRINGS.ausgabeErstelltMit);
}
function _aktuelleVertretungsArt() { return imSubKontext() ? _vertretungsArt(_delegationsRecht().grundlage) : null; }
// Reiner, testbarer Fuß-Text eines Export-PDFs. Im Sub-Kontext: „Erstellt von [Bevollmächtigte]
// unter Vollmacht für [Inhaber]"; sonst „Erstellt von [Name]". (Teil 5.3)
// The names a sheet description uses for the parts of the footer, in the order of the list in pdfFussText; the page number has its own column.
const PDF_FOOTER_PARTS = Object.freeze(['occasion', 'author', 'liability', 'date', 'moduleOrigin', 'moduleState', 'madeWith', 'version', 'withheld', 'pageNumber']);
function pdfFussText(meta, alsTeile, parts) {
  let erstellt = '';
  if (meta.generierer) {
    erstellt = meta.forOther && meta.inhaber
      ? satzMit(_actingText('footer', meta.vertretungsArt), { name: meta.generierer, inhaber: meta.inhaber })
      : satzMit(STRINGS.pdfFussErstelltVon, { name: meta.generierer });
  }
  // U2-ADR-025: Haftungshinweis Fassung C im Dokument-Fuß (verbatim) statt des bloßen ©; meta.datum = [Datum].
  // Greift über pdfFussText für ALLE PDF-Generatoren (Bereichs-, Voll-Depot-, Situations-PDF) konsistent.
  /* U2-ADR-258 — die Herkunft steht auf JEDER Seite JEDES PDFs, und sie kommt NICHT aus `meta`.
     Das ist der Punkt: die drei Meta-Bauer (`situationPdfMeta`, `vollDepotPdfMeta`, der
     Bereichs-Weg) könnten sie sonst je einzeln weglassen — versehentlich oder absichtlich.
     Hier gelesen, aus dem Depot selbst, gibt es dafür keine Stelle. Gibt es Erweiterungen, gibt
     `modulHerkunftFussText` immer einen Satz zurück. Ohne Erweiterung gibt es einen Leerstring, und
     der Filter unten lässt das Segment weg (Nachtrag U2-ADR-258 vom 25.11.2026). */
  // U2-ADR-259: dieselbe Begründung wie beim Herkunft-Segment direkt darüber — gelesen aus
  // dem Depot selbst, nicht aus `meta`, damit kein Meta-Bauer sie einzeln weglassen kann.
  // Die Software zuletzt, aus derselben Begründung nicht aus `meta` (U2-ADR-400 Nachtrag 18.10.2026).
  // Ohne Erweiterung nennt der Fuß weder Herkunft noch Stand (Nachtrag U2-ADR-258 vom 25.11.2026). Gleiche Angaben
  // stehen nur beim ersten Vorkommen (Nachtrag U2-ADR-259 vom 02.11.2026).
  // `alsTeile`: dieselben Angaben als Liste — für den Umbruch des PDF-Fußes, der nur an den Trennpunkten bricht (pdfFussZeichnen).
  const angaben = [meta.anlass, erstellt, _datenFussHaftungMitMarke(), meta.datum,
    modulHerkunftFussText(modulHerkunftBerechnen()),
    moduleStandFussText(moduleStandBerechnen()), _ausgabeErstelltMit(), meta.fassung,
    Array.isArray(meta.hinweise) ? meta.hinweise : []];
  const teile = (parts || PDF_FOOTER_PARTS).flatMap((n) => angaben[PDF_FOOTER_PARTS.indexOf(n)]).filter((t, i, alle) => t && alle.indexOf(t) === i);
  return alsTeile ? teile : teile.join(_pdfFooterSeparator());
}
function _pdfFooterSeparator() { return '   ' + _pdfSign('trenner') + '   '; }   // the sign of the design, as between two details
/* Bricht die Angaben des PDF-Fußes nur an den Trennpunkten um, jede Angabe bleibt in einer Zeile beisammen (GL B2-Wagen
   02.11.2026: vorher brach splitTextToSize über den ganzen Fuß und trennte „Entwurf | — kein Ersatz …“, „Erweiterungen: | keine“).
   Am Zeilenende steht kein Trennpunkt. Nur eine Angabe, die allein breiter als die Spalte ist, bricht in sich.
 */
function pdfFussZeilen(doc, teile, breite) {
  const zeilen = [];
  const weite = (typeof doc.getTextWidth === 'function') ? (t) => doc.getTextWidth(t) : () => 0;
  let akt = '';
  for (const teil of teile) {
    const probe = akt ? akt + _pdfFooterSeparator() + teil : teil;
    if (weite(probe) <= breite) { akt = probe; continue; }
    if (akt) zeilen.push(akt);
    if (weite(teil) <= breite) { akt = teil; continue; }
    const stuecke = doc.splitTextToSize(teil, breite);
    for (let i = 0; i < stuecke.length - 1; i++) zeilen.push(stuecke[i]);
    akt = stuecke.length ? stuecke[stuecke.length - 1] : '';
  }
  if (akt) zeilen.push(akt);
  return zeilen;
}

/* ── U2-ADR-263 — der PDF-Export verstümmelt Sonderzeichen lautlos ──────────────────────────
   Befund (04.09.2026, live gemessen gegen das gebündelte jsPDF): jede Standard-Schrift
   ('helvetica'/'times'/'courier') meldet `font.encoding === 'WinAnsiEncoding'` — eine
   EIN-BYTE-Kodierung. Für ein Zeichen, das WinAnsiEncoding nicht trägt, schreibt jsPDF trotzdem
   dessen vollen Unicode-Codepunkt als ZWEI Bytes (UTF-16BE) in den Tj-Operator, OHNE die
   Font-Kodierung im PDF selbst umzustellen — ein PDF-Betrachter, der EIN Byte je Zeichen liest
   (wie es die deklarierte Kodierung verlangt), zerlegt die zwei Bytes in zwei falsche
   Ein-Byte-Zeichen. Empirisch nachvollzogen: „żółć" (4 Zeichen, UTF-16BE 017C 00F3 0142 0107)
   ergibt im Tj-String die Bytes 01 7C 00 F3 01 42 01 07 — als WinAnsi gelesen genau
   „|óB" (0x7C='|', 0xF3='ó', 0x42='B', die drei 0x01/0x00/0x07-Steuerbytes unsichtbar) — exakt
   der gemeldete Befund, byte-genau erklärt.

   PDF_WINANSI_ZUSATZ ist KEINE angenommene CP1252-Tabelle, sondern empirisch gegen das echte
   gebündelte jsPDF gescannt (jeder Codepunkt einzeln durch `doc.text()` geschickt, Byte-Länge
   des resultierenden Tj-Strings gemessen: 1 Byte = getragen, 2 Byte = UTF-16BE-Rückfall = NICHT
   getragen). Ergebnis: durchgehend 0x20–0xFF (Basis-Latein + Latein-1, inkl. der cp1252-eigenen
   Belegung von 0x80–0x9F mit Anführungszeichen/Gedankenstrichen/€ statt der ursprünglichen
   C1-Steuerzeichen — ABER als BYTE-Position, nicht als Unicode-Codepunkt: der erste Scan prüfte
   nur Codepunkte 0x20–0x17F und verwechselte damit „cp1252-Byte 0x97" mit „Unicode-Codepunkt
   0x97" — der Gedankenstrich „—" selbst liegt bei Unicode-Codepunkt 0x2014, weit außerhalb
   dieses Bereichs, und fiel beim ersten Scan durch. GEFUNDEN über die eigene E2E-Suite: der
   Fuß-Text mehrerer PDF-Erzeuger (nicht Testdaten) trägt einen Gedankenstrich, vier von sechs
   frisch geschriebenen Proben meldeten ihn fälschlich als Lücke, mit Feld „(Feld unbekannt)" —
   erst der zweite, gezielte Scan der echten CP1252-Sonderzeichen-Codepunkte (0x2000er-Bereich:
   Anführungszeichen, Gedankenstriche, Aufzählungspunkt, Auslassungspunkte, Promille, Guillemets,
   €, ™ u. a., insgesamt 20 weitere) deckte die Lücke im Deckungs-Scan selbst auf, nicht nur eine
   im Kern) PLUS 27 einzelne Zusätze aus Windows-1252 (Latein-Erweiterung UND Typografie-Block).
   Das erklärt weiterhin, warum z. B. tschechisch „š"/„ž" durchkommen, aber „č"/„ř"/„ě" nicht:
   reiner Zufall der cp1252-Geschichte, nicht Systematik. `times`/`courier` melden dieselbe
   Kodierung (ebenfalls gemessen) — die Deckungsmenge gilt für alle drei Standardschriften gleich.

   ARCHITEKTUR: EIN Prüfpunkt statt sechs — aber JE `doc`-INSTANZ, nicht global. Browser-Messung:
   `.text` hängt bei diesem jsPDF-Bündel NICHT an `jsPDF.API`/dem Prototyp, sondern wird JEDER
   Instanz einzeln im Konstruktor zugewiesen — ein einmaliger Patch auf die Bibliothek (die erste
   Fassung dieser Zeile) griff darum NIE, ohne dass ein Syntaxfehler oder eine Exception das
   verraten hätte (`pdfZeichenOhneDeckung` maß korrekt, `_pdfSchriftPruefungInstallieren()` patchte
   nur ins Leere). `_pdfSchriftPruefungInstallieren(doc)` wrapt darum JEDE Instanz einzeln, direkt
   nach `new jsPDF(...)` — billig (eine Objektzuweisung je Instanz), `_pdfSchriftPruefungAktiv`
   verhindert doppeltes Wrappen. Jeder `doc.text(...)`-Aufruf sammelt seine nicht getragenen
   Zeichen in `doc._pdfSchriftLuecken`, bevor er wie gehabt zeichnet — kein Aufrufer kann das
   versehentlich auslassen, sofern er die Installation nach der Konstruktion nicht vergisst (alle
   sechs PDF-Erzeuger tun das, s. deren jeweilige `new jsPDF(...)`-Stelle). `doc._pdfFeldKontext`
   ist ein einfaches, von den Zeichnern gesetztes Beschriftungs-Feld („welches Feld wird gerade
   gezeichnet") — ohne es bleibt ein Fund auf „(Feld unbekannt)" stehen: ehrlich unpräzise ist
   besser als ein übersehener Fund.

   KEIN STILLER ERSATZ: anders als `_unstimmigWarnenMitFundenDannFortfahren` (die Schwesterfunktion
   für inhaltliche Unstimmigkeiten) bietet `_pdfSchriftlueckeWarnen` KEIN „Trotzdem erstellen".
   Eine Unstimmigkeit ist eine Frage an einen Wert, der trotzdem verbatim geschrieben werden
   KANN; eine Schriftlücke ist eine Frage an die Darstellbarkeit selbst — es gibt kein „trotzdem"
   ohne ein tatsächlich falsches Zeichen zu erzeugen. Das PDF wird in diesem Fall nicht erzeugt. */
const PDF_WINANSI_ZUSATZ = [
  0x152, 0x153, 0x160, 0x161, 0x178, 0x17D, 0x17E,   // Œ œ Š š Ÿ Ž ž (Latein-Erweiterung, cp1252)
  0x192, 0x2C6, 0x2DC,                               // ƒ ˆ ˜
  0x2013, 0x2014,                                    // – — (Gedankenstriche)
  0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E,    // ‘ ’ ‚ “ ” „ (Anführungszeichen)
  0x2020, 0x2021, 0x2022, 0x2026,                    // † ‡ • …
  0x2030, 0x2039, 0x203A,                            // ‰ ‹ › (Promille, Guillemets)
  0x20AC, 0x2122,                                    // € ™
];
/* ── U2-ADR-263 Teil 2, seit v896 aus dem Modul ─────────────────────────────────────────────────────────────────────────
   Bis v895 stand hier, welche Codepunkte die eingebettete PDF-Inter trägt (PDF_INTER_BEREICHE/_LUECKEN/_EINZELN, empirisch gegen die
   Schriftdateien gemessen). Seit die PDF-Schrift aus dem Erscheinungsbild kommt, liest der Kern die Deckung aus der cmap des
   Grundschnitts selbst (_PDF_CMAP). Die Menge, die die Ab-Werk-Inter tragen muss, steht als `pdfPflicht` in
   ERSCHEINUNGSBILD_REGELN und wird beim Bauen geprüft (tools/lib/produkt-text-erzeugen.js, erscheinungsbildSchriftenVorBacken); eine
   Profilschrift braucht dort nur die Latein-Grunddeckung, den Rest entscheidet die Rückfallkette (_pdfDruckProbe). */
function pdfZeichenUnterstuetzt(codePoint) {
  // Steuerzeichen, DEL/C1 und das weiche Trennzeichen trägt keine PDF-Schrift (U+00AD wird vor dem Zeichnen entfernt).
  if (codePoint < 0x20 || (codePoint >= 0x7F && codePoint <= 0x9F) || codePoint === 0xAD) return false;
  return !!_PDF_CMAP && _PDF_CMAP.has(codePoint);
}
/* SCHRIFT-LESER (v896): base64, TrueType-Tabellen, cmap Format 4/12, WOFF2-Kopf — rein, ohne atob und ohne DOM, damit der Bau
   (tools/lib/schriften-pruefen.js, vm) sie aus dem Kerntext fahren kann. Verbraucher: _ebSchriftenTiefePruefen, pdfSchriftPruefen. */
const _EB_B64_ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function _ebB64Bytes(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4) return null;
  const n = s.length / 4 * 3 - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0);
  const aus = new Uint8Array(n);
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const w = [0, 1, 2, 3].map(function (k) { const c = s[i + k]; return c === '=' ? 0 : _EB_B64_ZEICHEN.indexOf(c); });
    const v = (w[0] << 18) | (w[1] << 12) | (w[2] << 6) | w[3];
    if (o < n) aus[o++] = (v >> 16) & 255;
    if (o < n) aus[o++] = (v >> 8) & 255;
    if (o < n) aus[o++] = v & 255;
  }
  return aus;
}
function _ebTtfTabellen(bytes) {
  if (!bytes || bytes.length < 12) return null;
  const u16 = (o) => (bytes[o] << 8) | bytes[o + 1];
  const u32 = (o) => ((bytes[o] << 24) >>> 0) + (bytes[o + 1] << 16) + (bytes[o + 2] << 8) + bytes[o + 3];
  const sig = u32(0);
  if (sig !== 0x00010000 && sig !== 0x74727565) return null;   // TrueType oder Apple-TrueType; CFF und WOFF2 sind kein TTF
  const n = u16(4);
  if (12 + n * 16 > bytes.length) return null;
  const tab = {};
  for (let i = 0; i < n; i++) {
    const r = 12 + i * 16;
    const tag = String.fromCharCode(bytes[r], bytes[r + 1], bytes[r + 2], bytes[r + 3]);
    const off = u32(r + 8), len = u32(r + 12);
    if (off + len > bytes.length) return null;
    tab[tag] = { off, len };
  }
  return { tab, u16, u32 };
}
function _ebTtfCmap(t, bytes) {
  const c = t.tab.cmap;
  if (!c) return null;
  const { u16, u32 } = t;
  const n = u16(c.off + 2);
  let best = null, rang = -1;
  for (let i = 0; i < n; i++) {
    const r = c.off + 4 + i * 8;
    const pid = u16(r), eid = u16(r + 2), off = c.off + u32(r + 4);
    const fmt = u16(off);
    const g = (fmt === 12 && ((pid === 3 && eid === 10) || pid === 0)) ? 2 : (fmt === 4 && ((pid === 3 && eid === 1) || pid === 0)) ? 1 : 0;
    if (g > rang) { rang = g; best = { off, fmt }; }
  }
  if (!best || rang <= 0) return null;
  const menge = new Set();
  if (best.fmt === 4) {
    const segX2 = u16(best.off + 6);
    const ende = best.off + 14, start = ende + segX2 + 2, delta = start + segX2, rangeOff = delta + segX2;
    for (let s = 0; s < segX2 / 2; s++) {
      const e = u16(ende + 2 * s), a = u16(start + 2 * s), d = u16(delta + 2 * s), ro = u16(rangeOff + 2 * s);
      for (let cp = a; cp <= e && cp !== 0xFFFF; cp++) {
        let glyph;
        if (ro === 0) glyph = (cp + d) & 0xFFFF;
        else { const gi = u16(rangeOff + 2 * s + ro + 2 * (cp - a)); glyph = gi ? (gi + d) & 0xFFFF : 0; }
        if (glyph) menge.add(cp);
      }
    }
  } else {
    const gruppen = u32(best.off + 12);
    for (let i = 0; i < gruppen; i++) {
      const r = best.off + 16 + i * 12;
      const a = u32(r), e = u32(r + 4), g0 = u32(r + 8);
      if (e - a > 0x10FFFF) return null;
      for (let cp = a; cp <= e; cp++) if (g0 + (cp - a)) menge.add(cp);
    }
  }
  return menge;
}
/* WOFF2: Signatur `wOF2` und das Längenfeld des Kopfs (Byte 8–11) gleich der tatsächlichen Länge. */
function _ebWoff2Gueltig(bytes) {
  if (!bytes || bytes.length < 48) return false;
  if (bytes[0] !== 0x77 || bytes[1] !== 0x4F || bytes[2] !== 0x46 || bytes[3] !== 0x32) return false;
  return ((bytes[8] << 24) >>> 0) + (bytes[9] << 16) + (bytes[10] << 8) + bytes[11] === bytes.length;
}
/* Die TIEFE der Schriften-Prüfung (v896): die Bytes selbst. Die Form prüft _ebSchriftenFormPruefen im Kopf-Skript; der Bau fährt
   beide (tools/lib/schriften-pruefen.js). Liefert die Funde [{ schluessel, grund }] — leer = gültig. */
function _ebSchriftenTiefePruefen(liste) {
  const funde = [];
  (Array.isArray(liste) ? liste : []).forEach(function (e, i) {
    const f = function (g) { funde.push({ schluessel: i, grund: g }); };
    if (!e || typeof e !== 'object') return;
    const istTtf = e.ttf !== undefined;
    const bytes = _ebB64Bytes(istTtf ? e.ttf : e.woff2);
    if (!bytes) return f(istTtf ? 'schrift-kein-ttf' : 'schrift-kein-woff2');
    if (!istTtf) { if (!_ebWoff2Gueltig(bytes)) f('schrift-kein-woff2'); return; }
    const t = _ebTtfTabellen(bytes);
    if (!t || !t.tab['OS/2'] || !t.tab.glyf) return f('schrift-kein-ttf');
    if (t.u16(t.tab['OS/2'].off + 8) & 0x0302) return f('schrift-fstype');
    const cmap = _ebTtfCmap(t, bytes);
    if (!cmap || !cmap.size) return f('schrift-kein-ttf');
  });
  return funde;
}
/* PDF-SCHRIFT EINER MARKE PRÜFEN (v896, Befund BRANDING-NICHT-IM-PDF, 02.10.2026). Eine PDF-Schrift, die ein
   Branding- oder Erscheinungsbild-Modul mitbringt, wird nur verwendet, wenn sie
   · TrueType ist — jsPDF liest kein WOFF2/OTF-CFF (Grund „format“),
   · ihr fsType weder Bit 1 (Restricted License) noch Bit 8 (kein Subsetting) noch Bit 9 (nur Bitmap) trägt —
     jsPDF schneidet zu und bettet ein (Grund „fstype“; bitweise, nicht „== 2“, Auflage der Gegenlesung),
   · jedes Zeichen des übergebenen Texts trägt (Grund „deckung“, mit `fehlend`).
   Sonst gilt die Template-Schrift des Produkts. Kästchen zählen nicht, sie werden als Vektor gezeichnet
   (pdfBoxes), ebenso wenig Steuerzeichen und das weiche Trennzeichen, das vor dem Zeichnen entfällt.
   Reine Funktion: liest die Bytes selbst (Tabellenverzeichnis, OS/2, cmap Format 4/12), ohne jsPDF und ohne DOM. */
function pdfSchriftPruefen(b64, text) {
  const nein = (grund, extra) => Object.assign({ gueltig: false, grund, fsType: null, cmap: null, fehlend: [] }, extra || {});
  let bytes;
  try { bytes = (typeof b64 === 'string' && b64) ? _ebB64Bytes(b64) : null; } catch (_) { bytes = null; }
  const t = _ebTtfTabellen(bytes);
  if (!t || !t.tab['OS/2'] || !t.tab.glyf) return nein('format');
  const fsType = t.u16(t.tab['OS/2'].off + 8);
  if (fsType & 0x0302) return nein('fstype', { fsType: fsType & 0x0302 });
  const cmap = _ebTtfCmap(t, bytes);
  if (!cmap || !cmap.size) return nein('format', { fsType });
  const fehlend = [], boxes = pdfBoxes().kinds;
  for (const ch of String(text == null ? '' : text)) {
    const cp = ch.codePointAt(0);
    if (cp < 0x20 || cp === 0xAD || (cp >= 0x7F && cp <= 0x9F) || _eigenerWert(boxes, ch)) continue;
    if (!cmap.has(cp) && fehlend.indexOf(ch) < 0) fehlend.push(ch);
  }
  if (fehlend.length) return nein('deckung', { fsType, cmap, fehlend });
  return { gueltig: true, grund: null, fsType, cmap, fehlend: [] };
}
// Gibt die DISTINKTEN, nicht getragenen Zeichen eines Texts zurück (leeres Array = alles
// darstellbar). `[...text]` statt charCodeAt-Schleife — zerlegt nach Codepunkten, nicht nach
// UTF-16-Einheiten, damit ein Zeichen jenseits der BMP nicht als zwei falsche Treffer zählt.
function pdfZeichenOhneDeckung(text) {
  const s = String(text == null ? '' : text);
  const funde = [];
  for (const ch of s) {
    if (!pdfZeichenUnterstuetzt(ch.codePointAt(0)) && funde.indexOf(ch) === -1) funde.push(ch);
  }
  return funde;
}
/* EIN benannter Ort für die PDF-Schriftfamilie (13.09.2026, PDF-CI): die setFont(…)-Stellen lesen _PDF_MARKE_SCHRIFT, kein
   verstreutes Literal. Seit v896 kommt der Wert aus dem Erscheinungsbild statt aus einem vendorten Block (U2-ADR-097-Nachtrag). */
/* v896: die PDF-Schriften kommen aus dem geprüften Erscheinungsbild (Kopf-Skript, ERSCHEINUNGSBILD.schriften mit `pdf: true`);
   registriert werden sie im Block „pdf-schriften-registrieren“ nach jsPDF. _PDF_MARKE_SCHRIFT ist die Familie des Grundschnitts
   (stil normal, kleinstes Gewicht), null ohne PDF-Schrift (nacktes Gerüst) oder nach einem Registrier-Ausfall — dann lehnt
   jede PDF-Ausgabe ab (_pdfOhneSchriftWarnen), statt in einer nicht eingebetteten Standardschrift zu schreiben (PDF/A). */
/* Der Kern prüft die Bytes noch einmal selbst (_ebSchriftenTiefePruefen: TTF-Tabellen, fsType, cmap), bevor er eine PDF-Schrift
   in die Rückfallkette nimmt — der Bau hat es schon getan, aber ein Schnitt, der hier durchfällt, wird nie gewählt. */
const _PDF_SCHRIFTEN = Object.freeze((function () {
  const alle = (typeof ERSCHEINUNGSBILD !== 'undefined' && ERSCHEINUNGSBILD && ERSCHEINUNGSBILD.gueltig && Array.isArray(ERSCHEINUNGSBILD.schriften))
    ? ERSCHEINUNGSBILD.schriften.filter((s) => s && s.pdf === true) : [];
  const funde = new Set(_ebSchriftenTiefePruefen(alle).map((f) => f.schluessel));
  return alle.filter((_, i) => !funde.has(i));
})());
/* RÜCKFALLKETTE (U2-ADR-473 W4, Linie der Gegenlesung 05.10.2026), je PDF neu gewählt, in dieser Reihenfolge:
     1. die Schrift des Moduls — eine PDF-Schrift des Erscheinungsbilds, deren Familie nicht die der Stufe 2 ist (ein Profil), wenn sie
        registriert ist und nicht mehr Zeichen des Depots auslässt als die Stufe 2;
     2. die Ab-Werk-Inter — jedes Erscheinungsbild trägt sie (Bau-Pflicht, erscheinungsbildSchriftenVorBacken); fehlt ihr ein
        Zeichen, hält der Torwächter die Ausgabe an und nennt die Zeichen (_pdfSchriftlueckeWarnen);
     3. keine — kein PDF, keine Datei, ein Hinweis mit Ausweg zum Herausgeben als Datei (_pdfOhneSchriftWarnen).
   Gewählt wird beim Anlegen jedes Dokuments (_pdfSchriftPruefungInstallieren), denn das Depot ändert sich zwischen zwei PDFs.
   Die Probe ist der Text des ganzen Depots, nicht nur des Dokuments: das Dokument steht erst nach dem Zeichnen fest,
   und eine Obermenge kann nur zu früh auf Inter fallen, nie ein Zeichen verlieren. Dazu kommen die festen Texte, die ein PDF
   druckt (_pdfFesteTexte): seit dem Befund PDF-PROFILSCHRIFT-BAUPFLICHT-ZU-STRENG (05.10.2026) verlangt der Bau die volle
   pdfPflicht nur noch von der Ab-Werk-Inter; eine Profilschrift trägt dort nur die Latein-Grunddeckung, und „– „ “ … €“ der
   Oberflächen- und Schutztexte oder ein Markenname mit „ő“ stünden sonst erst am Torwächter fest — als angehaltenes PDF statt als
   Inter. Der Torwächter (_pdfSchriftDeckungPruefenUndFortfahren) bleibt das letzte Netz: ein Zeichen, das auch die gewählte Stufe
   nicht trägt, hält die Ausgabe an, kein Zeichen verschwindet. */
function _pdfGrundschnittAus(liste) {
  return liste.filter((s) => s.stil === 'normal')
    .sort((a, b) => parseInt(String(a.gewicht), 10) - parseInt(String(b.gewicht), 10))[0] || null;   // „400 700“: das kleinste Gewicht zählt
}
function _pdfCmapVon(schnitt) {
  if (!schnitt) return null;
  const b = _ebB64Bytes(schnitt.ttf);
  const t = b && _ebTtfTabellen(b);
  return (t && _ebTtfCmap(t, b)) || null;
}
/* ERGÄNZUNGSSCHRIFTEN (K10a, 17.12.2026): Ein Schnitt mit `ergaenzung: true` trägt ein weiteres Schriftsystem (Georgisch, Armenisch,
   Hebräisch …) und keine Latein-Grunddeckung; die Rolle legt das Modul fest, der Kern kennt keine Schriftkennung. Er wird nie die Schrift des ganzen Dokuments, sondern setzt die
   Textläufe, die die gewählte Stufe nicht trägt (_pdfLaeufe, im doc.text-Wrapper). Je Familie zählt der Grundschnitt für die Deckung;
   einen fetten Schnitt nimmt der Wrapper, wenn die Familie ihn registriert hat. */
function _pdfIstErgaenzung(s) {
  return !!s && s.ergaenzung === true;
}
/* Welche Familie die Ab-Werk-Schrift der Stufe 2 ist, sagt das Erscheinungsbild-Modul (`pdf.schrift.rueckfall`); der Kern nennt keine. Fehlt die
   Angabe, ist es die Familie mit den meisten Zeichen: an einer älteren Marke ohne die Angabe entsteht das PDF weiter. */
const _PDF_RUECKFALL_FAMILIE = (() => {
  const name = _pdfGestaltung('schrift', 'rueckfall');
  if (typeof name === 'string' && name) return name;
  const zeichen = (familie) => [...(_pdfCmapVon(_pdfGrundschnittAus(_PDF_SCHRIFTEN.filter((s) => s.familie === familie))) || [])].length;
  return [...new Set(_PDF_SCHRIFTEN.filter((s) => !_pdfIstErgaenzung(s)).map((s) => s.familie))]
    .map((familie) => ({ familie, n: zeichen(familie) })).sort((a, b) => b.n - a.n).map((f) => f.familie)[0] || null;
})();
const _PDF_SCHRIFT_RUECKFALL = _pdfGrundschnittAus(_PDF_SCHRIFTEN.filter((s) => s.familie === _PDF_RUECKFALL_FAMILIE));
const _PDF_SCHRIFT_MODUL = _pdfGrundschnittAus(_PDF_SCHRIFTEN.filter((s) => s.familie !== _PDF_RUECKFALL_FAMILIE && !_pdfIstErgaenzung(s)));
const _PDF_STUFEN = Object.freeze([_PDF_SCHRIFT_MODUL, _PDF_SCHRIFT_RUECKFALL].filter(Boolean)
  .map((s) => Object.freeze({ familie: s.familie, ttf: s.ttf, cmap: _pdfCmapVon(s), modul: s !== _PDF_SCHRIFT_RUECKFALL })));
const _PDF_ERGAENZUNGEN = Object.freeze([...new Set(_PDF_SCHRIFTEN.filter((s) => s.familie !== _PDF_RUECKFALL_FAMILIE && _pdfIstErgaenzung(s)).map((s) => s.familie))]
  .map((fam) => _pdfGrundschnittAus(_PDF_SCHRIFTEN.filter((s) => s.familie === fam)))
  .filter(Boolean)
  .map((s) => Object.freeze({ familie: s.familie, ttf: s.ttf, cmap: _pdfCmapVon(s) }))
  .filter((e) => e.cmap && e.cmap.size));
/* Die gewählte Familie und ihre Zeichen — jede setFont(…)-Stelle liest _PDF_MARKE_SCHRIFT, die Deckungsprüfung _PDF_CMAP. Vor
   dem ersten Dokument gilt die erste Stufe ohne Depot-Probe. */
let _PDF_MARKE_SCHRIFT = _PDF_STUFEN.length ? _PDF_STUFEN[0].familie : null;
let _PDF_CMAP = _PDF_STUFEN.length ? _PDF_STUFEN[0].cmap : null;
/* Die Ergänzungen, die für das aktuelle Dokument mitlaufen (je Dokument gewählt, _pdfSchriftWaehlen), und die cmap je Familie der
   Kette — der doc.text-Wrapper fragt damit, welche Schrift einen Lauf trägt. */
let _PDF_KETTE_ERGAENZUNGEN = [];
/* Ein Registrier-Ausfall gilt je Familie (Block „pdf-schriften-registrieren“); `true` heißt: alle. */
function _pdfSchriftAusgefallen(familie) {
  const a = typeof window !== 'undefined' ? window.__vdPdfSchriftAusfall : null;
  return a === true || !!(a && typeof a === 'object' && a[familie]);
}
/* Wählt die Stufe für das nächste Dokument und setzt _PDF_MARKE_SCHRIFT/_PDF_CMAP; liefert die Familie oder null (Stufe 3). */
function _pdfSchriftWaehlen(probe) {
  // Die Ergänzungen, die registriert sind und dieselbe Prüfung bestehen wie jede Marken-Schrift (Format, fsType; Deckung des
  // Depots verlangt keine, sie setzen nur Läufe).
  _PDF_KETTE_ERGAENZUNGEN = _PDF_ERGAENZUNGEN.filter((e) => !_pdfSchriftAusgefallen(e.familie) && pdfSchriftPruefen(e.ttf, '').gueltig);
  // Was eine Ergänzung trägt, muss die Stufe nicht tragen: Ein georgischer Name lässt die Profilschrift nicht auf Inter fallen.
  let rest = String(probe == null ? '' : probe);
  if (_PDF_KETTE_ERGAENZUNGEN.length) {
    rest = [...rest].filter((ch) => !_PDF_KETTE_ERGAENZUNGEN.some((e) => e.cmap.has(ch.codePointAt(0)))).join('');
  }
  // Die Stufe, der die wenigsten Zeichen fehlen, bei Gleichstand die frühere: registriert, mit Zeichen, und — für die Schrift des
  // Moduls — geprüft wie jede Marken-Schrift (Format, fsType). Ein Zeichen, das keine Stufe trägt, zählt bei allen und verwirft
  // darum keine; steht es im PDF, nennt es der Torwächter. Keine Stufe übrig → Stufe 3 (_pdfOhneSchriftWarnen zeigt es an).
  const wahl = _PDF_STUFEN.filter((s) => s.cmap && !_pdfSchriftAusgefallen(s.familie))
    .map((s) => ({ s, p: pdfSchriftPruefen(s.ttf, rest) }))
    .filter(({ s, p }) => !s.modul || p.gueltig || p.grund === 'deckung')
    .reduce((best, x) => (!best || x.p.fehlend.length < best.p.fehlend.length ? x : best), null);
  const st = wahl && wahl.s;
  _PDF_MARKE_SCHRIFT = st ? st.familie : null;
  if (!st) _PDF_KETTE_ERGAENZUNGEN = [];
  // Die Deckung des Dokuments ist die der Kette; ohne Ergänzung bleibt es die cmap der Stufe selbst.
  _PDF_CMAP = !st ? null : (!_PDF_KETTE_ERGAENZUNGEN.length ? st.cmap
    : Object.freeze({ has: (cp) => st.cmap.has(cp) || _PDF_KETTE_ERGAENZUNGEN.some((e) => e.cmap.has(cp)) }));
  return _PDF_MARKE_SCHRIFT;
}
/* Die cmap einer Familie der aktuellen Kette (Stufe oder Ergänzung), sonst null. */
function _pdfKetteCmap(familie) {
  if (familie == null) return null;
  const st = _PDF_STUFEN.find((s) => s.familie === familie);
  if (st) return st.cmap;
  const e = _PDF_KETTE_ERGAENZUNGEN.find((x) => x.familie === familie);
  return e ? e.cmap : null;
}
/* Zerlegt einen Text in Läufe je Schrift (K10a): ein Zeichen, das die aktive Schrift trägt, bleibt bei ihr; eines, das sie nicht
   trägt, geht an die erste Ergänzung der Kette, die es trägt. Liefert null, wenn alles bei der aktiven Schrift bleibt — dann geht
   der Text den alten Weg, und ein PDF ohne fremdes Schriftsystem bleibt byte-gleich. Ein Zeichen, das niemand trägt, bleibt bei der
   aktiven Schrift; der Torwächter hat es schon gemeldet. */
function _pdfLaeufe(familie, text) {
  if (!_PDF_KETTE_ERGAENZUNGEN.length || typeof text !== 'string' || !text) return null;
  const eigene = _pdfKetteCmap(familie);
  if (!eigene) return null;
  const laeufe = [];
  let fremd = false;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    let fam = familie;
    if (!eigene.has(cp)) {
      const e = _PDF_KETTE_ERGAENZUNGEN.find((x) => x.cmap.has(cp));
      if (e) { fam = e.familie; fremd = true; }
    }
    const letzter = laeufe[laeufe.length - 1];
    if (letzter && letzter.familie === fam) letzter.text += ch;
    else laeufe.push({ familie: fam, text: ch });
  }
  return fremd ? laeufe : null;
}
function _pdfDepotProbe() {
  try { return typeof data !== 'undefined' && data ? JSON.stringify(data) : ''; } catch (e) { return ''; }
}
/* Die festen Texte, aus denen ein PDF druckt — je Zeichen einmal (die Probe fragt nur nach Zeichen): die Textsätze der aktiven
   Sprache (alle Rechtsräume, Module und Rückfall), die Rechtsraum-Wortlaute, die Standardvorlagen, das Bündel des Produkts und der
   Markenname. Eine Quelle, die fehlt oder wirft, kostet nur sich; was hier nicht steht, fängt der Torwächter. */
function _pdfFesteTexte() {
  const zeichen = new Set();
  const dazu = (x) => {
    try {
      if (x == null) return;
      for (const ch of (typeof x === 'string' ? x : JSON.stringify(x))) zeichen.add(ch);
    } catch (e) { /* eine Quelle kostet nur sich */ }
  };
  try {
    const sprache = textsatzSpracheAktiv();
    for (const registry of [_TEXTSATZ_MODUL_REGISTRY, _TEXTSATZ_RUECKFALL_REGISTRY]) if (registry && sprache) dazu(registry[sprache]);
  } catch (e) { /* ohne Textsatz */ }
  try { dazu(_RECHTSRAUM_MODUL_REGISTRY); } catch (e) { /* vor der Saat */ }
  try { dazu(STANDARD_VORLAGEN); } catch (e) { /* vor der Saat */ }
  try { dazu(BUERGERMODUL_BUENDEL); } catch (e) { /* nacktes Gerüst */ }
  // The signs the appearance sets in front of an entry or between two stand in no text. The boxes are drawn as lines and need no font.
  try { for (const name of Object.keys(ERSCHEINUNGSBILD.pdf.satzzeichen)) dazu(_pdfSign(name)); } catch (e) { /* without an appearance */ }
  try { dazu(_markeName()); } catch (e) { /* ohne Marke */ }
  return [...zeichen].join('');
}
/* Die Probe der Stufe 1: Depot und feste Texte. */
function _pdfDruckProbe() {
  return _pdfDepotProbe() + '\n' + _pdfFesteTexte();
}
function _pdfSchriftVerfuegbar() {
  return !!_PDF_MARKE_SCHRIFT && !!_PDF_CMAP && !_pdfSchriftAusgefallen(_PDF_MARKE_SCHRIFT);
}
/* Die Einbettung selbst (das Registrieren bei jsPDF) läuft im Block „pdf-schriften-registrieren“ nach jsPDF — die eine benannte
   Ausnahme der Offline-Garantie; eigener Code tut es nicht (tests/helfer/pdf-schrift-tueren.js). */
// Browser-gemessen (04.09.2026): `.text` hängt NICHT an `jsPDF.API`/dem Prototyp — das
// gebündelte jsPDF weist es JEDER Instanz einzeln im Konstruktor zu (`doc.text` ist eine eigene
// Property, `jsPDF.API.text` existiert nicht als Funktion, die gesamte Prototyp-Kette trägt
// `text` nicht). Ein einmaliger Patch auf `jsPDF.API`/den Prototyp griffe darum NIE — erst diese
// Zwischenfassung patchte tatsächlich nichts (Rot-Beweis: reale `doc.text()`-Aufrufe erzeugten
// null Funde, obwohl `pdfZeichenOhneDeckung` selbst korrekt maß). Die Prüfung muss darum JE
// `doc`-Instanz laufen, nicht einmalig auf der Bibliothek — pro Instanz billig (eine
// Objektzuweisung), und `_pdfSchriftPruefungAktiv` verhindert doppeltes Wrappen derselben Instanz.
/* PDF-KÄSTCHEN ALS VEKTOR (Befund VOLLMACHT-PDF-KAESTCHEN, 25.09.2026, HOCH). Die Dokument-Generatoren schreiben
   Formular-Kästchen als Zeichen — auswahlPaar/auswahlPaarGruppe je eines für ja und nein, Wortlaute der Standardvorlagen —,
   und die PDF-Schrift trägt sie nicht (Inter 4.1 hat sie gar nicht; gemessen in InterVariable.ttf und
   -Italic.ttf). Das Vollmacht-PDF brach darum mit „schrift-luecke" ab, sobald die Gesundheitssorge beantwortet war.
   Produktentscheidung: echte Kästchen — ein Rahmen, angekreuzt mit Kreuz, das Haken-Zeichen mit Haken —, und zwar SCHRIFTUNABHÄNGIG
   („es muss auch funktionieren bei gebrandeten Versionen mit anderen Schriften"). Darum hier, an der einen Engstelle
   jedes PDFs, nicht in einem Generator:
   · Umbruch: splitTextToSize misst jedes Kästchen mit der Breite eines „M" der AKTIVEN Schrift (Stellvertreter);
     danach werden die Kästchen an ihre Stelle zurückgesetzt — der Umbruch ändert nur Leerraum, nie andere Zeichen.
     Das Leerzeichen hinter einem Kästchen wird dabei geschützt, damit Kästchen und Wort zusammenbleiben.
   · Zeichnen: doc.text zerlegt die Zeile in Textstücke und Kästchen. Seite = Versalhöhe der aktiven Schrift (aus
     ihrer OS/2-Tabelle, capHeight/unitsPerEm; Rückfall 0,7 Geviert, wenn die Schrift keine liefert), auf der
     Grundlinie stehend, mittig im Vorschub; Linienstärke folgt der Schriftgröße; Farbe = Textfarbe.
   · Prüfung: Kästchen zählen nicht als Schriftlücke — sie werden ja gezeichnet, nicht geschrieben.
   Klassenwächter: tests/pdf-kaestchen-vektor.test.js (alle Generatoren × alle Auswahlwerte × jede PDF-Schrift, auch
   eine Fixture-Schrift mit bewusst kleinem Zeichensatz). U2-ADR-263, Nachtrag 25.09.2026. */
/* The signs of the boxes stand in the format module (format-angaben, `pdf.boxes`: empty, check, cross). The core cannot tell a swapped pair from
   the right one by looking at it: the build compares the signs with their full version and leaves only number and checksum here, the same way as
   the protective list (_pdfSchutzlistePruefen). A table from another module, a missing, doubled, longer or swapped sign fails it, and then there
   are no boxes at all. Only valid signs are kept: a call during loading comes before the modules. Tests: tests/pdf-boxes-from-module.test.js. */
const PDF_BOXES_EXPECTED = null;
const _PDF_NO_BOXES = Object.freeze({ valid: false, signs: Object.freeze({}), kinds: Object.freeze({}), any: '(?!)' });
let _pdfBoxesRead = null;
function _pdfBoxesFrom(table, expected) {
  const read = _pdfSchutzlistePruefen(table, expected);
  const kinds = ['empty', 'check', 'cross'], signs = kinds.map((k) => (read && read.get(k)) || '');
  if (!read || read.size !== kinds.length || signs.some((s) => [...s].length !== 1) || new Set(signs).size !== kinds.length) return _PDF_NO_BOXES;
  return Object.freeze({ valid: true, signs: Object.freeze(Object.fromEntries(read)), kinds: Object.freeze(Object.fromEntries(kinds.map((k, i) => [signs[i], k]))),
    any: '[' + signs.join('') + ']' });
}
function pdfBoxes() {
  if (_pdfBoxesRead) return _pdfBoxesRead;
  let table = null;
  try { table = formatAngaben('pdf').boxes; } catch (_) { /* not readable: like missing */ }
  const boxes = _pdfBoxesFrom(table, PDF_BOXES_EXPECTED);
  if (boxes.valid) _pdfBoxesRead = boxes;
  return boxes;
}
function _pdfKaestchenMass(doc) {
  const k = (doc.internal && doc.internal.scaleFactor) || 1;
  const em = doc.getFontSize() / k;
  let versal = 0.7;   // Rückfall: Versalhöhe in Geviert, wenn die Schrift keine Metrik liefert (Standardschriften)
  try {
    const m = doc.getFont() && doc.getFont().metadata;
    const upm = m && m.head && m.head.unitsPerEm;
    if (upm && m.capHeight > 0) versal = m.capHeight / upm;
  } catch (_) { /* Rückfall bleibt */ }
  let vorschub = 0;
  try { vorschub = doc.getTextWidth(_pdfWidthSigns('kaestchenBreite').charAt(0)); } catch (_) { vorschub = 0; }
  if (!(vorschub > 0)) vorschub = 0.8 * em;
  const KA = _pdfBlattMasse(doc, 'kaestchen');
  const seite = Math.min(versal * em, vorschub * KA.anteil('seite'));
  return { vorschub, seite, strich: Math.max(KA.luft('strichMindest'), em * KA.luft('strich')), ecke: KA.luft('ecke'), hakenLinks: KA.anteil('hakenLinks'), hakenUnten: KA.anteil('hakenUnten') };
}
function _pdfKaestchenZeichnen(doc, art, x, grundlinie, mass) {
  const s = mass.seite, links = x + (mass.vorschub - s) / 2, oben = grundlinie - s;
  const alteStrich = typeof doc.getLineWidth === 'function' ? doc.getLineWidth() : null;
  const alteFarbe = typeof doc.getDrawColor === 'function' ? doc.getDrawColor() : null;
  if (mass.strich) doc.setLineWidth(mass.strich);
  doc.setDrawColor(typeof doc.getTextColor === 'function' ? doc.getTextColor() : 0);
  doc.rect(links, oben, s, s, 'S');
  const r = s * mass.ecke;
  if (art === 'cross') {
    doc.line(links + r, oben + r, links + s - r, oben + s - r);
    doc.line(links + s - r, oben + r, links + r, oben + s - r);
  } else if (art === 'check') {
    doc.line(links + r, oben + s * mass.hakenLinks, links + s * mass.hakenUnten, oben + s - r);
    doc.line(links + s * mass.hakenUnten, oben + s - r, links + s - r, oben + r);
  }
  if (alteStrich != null) doc.setLineWidth(alteStrich);
  if (alteFarbe != null) doc.setDrawColor(alteFarbe);
}
function _pdfSchriftPruefungInstallieren(doc) {
  if (!doc || typeof doc.text !== 'function' || doc._pdfSchriftPruefungAktiv) return;
  doc._pdfSchriftPruefungAktiv = true;
  _pdfSchriftWaehlen(_pdfDruckProbe());   // Rückfallkette: je Dokument neu, Depot und feste Texte (s. _pdfSchriftWaehlen)
  // Das weiche Trennzeichen (U+00AD) ist unsichtbar und ohne Inhalt, die Schrift trägt es nicht: es wird vor Prüfung,
  // Umbruchmessung und Zeichnen entfernt, statt als leeres Kästchen gedruckt oder als Lücke gemeldet zu werden.
  const ohneWeichesTrennzeichen = (t) => (typeof t === 'string' ? t.replace(/\u00AD/g, '') : (Array.isArray(t) ? t.map(ohneWeichesTrennzeichen) : t));
  const boxes = pdfBoxes(), oneBox = new RegExp(boxes.any), everyBox = new RegExp(boxes.any, 'g');
  const boxThenSpace = new RegExp('(' + boxes.any + ') ', 'g'), splitAtBoxes = new RegExp('(' + boxes.any + ')');
  const mitKaestchen = (t) => (typeof t === 'string' ? oneBox.test(t) : (Array.isArray(t) && t.some(mitKaestchen)));
  const alsStellvertreter = (t) => (typeof t === 'string' ? t.replace(everyBox, (box) => _pdfWidthSigns('kaestchenBreite').charAt(0) || box) : (Array.isArray(t) ? t.map(alsStellvertreter) : t));
  /* LÄUFE JE SCHRIFT (K10a, 17.12.2026). Trägt die aktive Schrift ein Zeichen nicht, aber eine Ergänzungsschrift der Kette
     (_PDF_KETTE_ERGAENZUNGEN), setzt der Wrapper diesen Lauf in der Ergänzung — beim Zeichnen, beim Messen und beim Umbruch — und
     stellt danach die aktive Schrift wieder her. Fett bleibt fett, wenn die Ergänzung einen fetten Schnitt registriert hat. */
  const aktiveSchrift = () => {
    try { const f = typeof doc.getFont === 'function' ? doc.getFont() : null; return f && f.fontName ? { familie: f.fontName, stil: f.fontStyle } : null; }
    catch (_) { return null; }
  };
  const laeufeVon = (t) => { const a = aktiveSchrift(); return a ? _pdfLaeufe(a.familie, t) : null; };
  const gemischt = (t) => (typeof t === 'string' ? !!laeufeVon(t) : (Array.isArray(t) && t.some(gemischt)));
  const imLauf = (lauf, a, fn) => {
    if (!a || lauf.familie === a.familie) return fn();
    let stil = 'normal';
    try { const l = doc.getFontList()[lauf.familie]; if (l && l.indexOf(a.stil) >= 0) stil = a.stil; } catch (_) { /* normal */ }
    doc.setFont(lauf.familie, stil);
    try { return fn(); } finally { doc.setFont(a.familie, a.stil); }
  };
  const originalBreite = typeof doc.getTextWidth === 'function' ? doc.getTextWidth.bind(doc) : null;
  // Breite eines Texts über alle Läufe; ohne fremden Lauf genau die Breite der aktiven Schrift.
  const breiteGemischt = (t) => {
    const a = aktiveSchrift();
    const l = a && typeof t === 'string' ? _pdfLaeufe(a.familie, t) : null;
    if (!l) return originalBreite(t);
    return l.reduce((summe, lauf) => summe + imLauf(lauf, a, () => originalBreite(lauf.text)), 0);
  };
  // Für den Umbruch misst jsPDF nur in der aktiven Schrift. Darum steht jedes Zeichen eines fremden Laufs dort durch ein Zeichen
  // der aktiven Schrift mit der nächstliegenden Breite; den Umbruch macht jsPDF selbst, danach werden die Zeichen zurückgesetzt
  // (wie bei den Kästchen). Leerraum bleibt, wie er ist. Welche Zeichen dafür stehen, sagt das Erscheinungsbild zu seiner Schrift
  // (`pdf.schrift.breitenzeichen`); eines, das die aktive Schrift nicht trägt, zählt nicht.
  const alsBreitenStellvertreter = (t) => {
    const a = aktiveSchrift();
    const l = a && typeof t === 'string' ? _pdfLaeufe(a.familie, t) : null;
    if (!l) return t;
    const kandidaten = [..._pdfWidthSigns('breitenzeichen')].filter((c) => !_pdfLaeufe(a.familie, c)).map((c) => ({ c, b: originalBreite(c) }));
    return l.map((lauf) => (lauf.familie === a.familie ? lauf.text : [...lauf.text].map((ch) => {
      if (/\s/.test(ch) || !kandidaten.length) return ch;
      const b = imLauf(lauf, a, () => originalBreite(ch));
      return kandidaten.reduce((best, k) => (Math.abs(k.b - b) < Math.abs(best.b - b) ? k : best)).c;
    }).join(''))).join('');
  };
  if (typeof doc.splitTextToSize === 'function') {
    const originalSplit = doc.splitTextToSize.bind(doc);
    doc.splitTextToSize = function (text, ...rest) {
      let ohne = ohneWeichesTrennzeichen(text);
      if (typeof ohne !== 'string') return originalSplit(ohne, ...rest);
      const kaestchen = mitKaestchen(ohne);
      const fremd = !!originalBreite && gemischt(ohne);
      if (!kaestchen && !fremd) return originalSplit(ohne, ...rest);
      // Kästchen und das folgende Wort bleiben zusammen: das Leerzeichen dahinter wird geschützt — sonst
      // stand ein Kästchen am Zeilenende und sein „nein" in der nächsten Zeile (Sichtbild 16 pt). Nur im PDF;
      // der Generator und damit HTML/DOCX bleiben byte-gleich.
      if (kaestchen) ohne = ohne.replace(boxThenSpace, '$1\u00A0');
      // Kästchen mit Stellvertreter-Breite messen, dann zurücksetzen: der Umbruch lässt jedes Nicht-Leerzeichen an
      // seinem Platz und in seiner Reihenfolge (er teilt, streicht oder ergänzt nur Leerraum).
      const stell = alsStellvertreter(ohne);
      const zeilen = originalSplit(fremd ? alsBreitenStellvertreter(stell) : stell, ...rest);
      const vorlage = [...ohne].filter((c) => !/\s/.test(c));
      let i = 0;
      return zeilen.map((z) => [...z].map((c) => (/\s/.test(c) ? c : (vorlage[i++] || c))).join(''));
    };
  }
  if (originalBreite) {
    doc.getTextWidth = function (text) { return breiteGemischt(alsStellvertreter(ohneWeichesTrennzeichen(text))); };
  }
  const originalText = doc.text.bind(doc);
  const lueckenMerken = (stueck) => {
    if (!doc._pdfSchriftLuecken) doc._pdfSchriftLuecken = [];
    const fehlend = pdfZeichenOhneDeckung(String(stueck == null ? '' : stueck).replace(everyBox, ''));
    if (fehlend.length) {
      doc._pdfSchriftLuecken.push({ feld: doc._pdfFeldKontext || STRINGS.pdfSchriftDeckungFeldUnbekannt, zeichen: fehlend });
    }
  };
  // Eine Zeile mit Kästchen oder fremden Läufen: Textstücke über den Original-Weg (je Lauf in seiner Schrift), Kästchen als
  // Vektor, von links nach rechts.
  const zeileMitKaestchen = (zeile, x, y, opts) => {
    const mass = _pdfKaestchenMass(doc);
    const a = aktiveSchrift();
    const teile = [];
    for (const t of String(zeile).split(splitAtBoxes).filter((t) => t !== '')) {
      const l = !_eigenerWert(boxes.kinds, t) && a ? _pdfLaeufe(a.familie, t) : null;
      if (l) l.forEach((lauf) => teile.push(lauf)); else teile.push(t);
    }
    const breite = (t) => (typeof t !== 'string' ? imLauf(t, a, () => originalBreite(t.text))
      : (_eigenerWert(boxes.kinds, t) ? mass.vorschub : doc.getTextWidth(t)));
    const gesamt = teile.reduce((summe, t) => summe + breite(t), 0);
    const ausrichtung = opts && opts.align;
    let lauf = ausrichtung === 'center' ? x - gesamt / 2 : (ausrichtung === 'right' ? x - gesamt : x);
    const textOpts = opts ? Object.assign({}, opts, { align: 'left', maxWidth: undefined }) : undefined;
    for (const t of teile) {
      const b = breite(t);
      if (typeof t !== 'string') { const hier = lauf; imLauf(t, a, () => originalText(t.text, hier, y, textOpts)); }
      else if (_eigenerWert(boxes.kinds, t)) _pdfKaestchenZeichnen(doc, _eigenerWert(boxes.kinds, t), lauf, y, mass);
      else originalText(t, lauf, y, textOpts);
      lauf += b;
    }
  };
  /* PDF/A verlangt für jede benutzte Schrift ein eingebettetes Programm (ISO 19005-2, 6.2.11.4.1). jsPDF fällt bei einer
     nicht registrierten Schrift still auf Helvetica zurück, eine der 14 Standardschriften ohne Programm: das PDF wäre kein
     PDF/A, und die Deckungstabelle beschriebe eine andere Schrift. Gilt für das Gerüst ohne Schriftmodul (Linie „Gerüst ohne
     Designinhalte“, W4/v896). jsPDF kennzeichnet jede Schrift mit `isStandardFont` (true für die 14 ohne Programm, false
     für eine registrierte TrueType; gemessen 02.10.2026 — `metadata` taugt nicht, es trägt auch bei Helvetica die Breiten).
     Ein Stellvertreter-Dokument ohne dieses Merkmal wird nicht gemessen. v908, abgestimmt mit W4, 02.10.2026.
     Neben der Rückfallkette (Stufe 3, _pdfSchriftVerfuegbar) das Netz am einzelnen Text: es fängt auch einen Weg, der ohne
     setFont schreibt. */
  const ohneEingebetteteSchrift = () => {
    if (typeof doc.getFont !== 'function') return false;
    try { const f = doc.getFont(); return !!f && f.isStandardFont === true; } catch (_) { return false; }
  };
  doc.text = function (text, x, y, opts) {
    text = ohneWeichesTrennzeichen(text);
    const stuecke = Array.isArray(text) ? text : [text];
    if (ohneEingebetteteSchrift() && stuecke.some((s) => String(s == null ? '' : s).trim())) {
      if (!doc._pdfSchriftLuecken) doc._pdfSchriftLuecken = [];
      doc._pdfSchriftLuecken.push({ feld: '', zeichen: [], ohneSchrift: true });
    }
    for (const stueck of stuecke) lueckenMerken(stueck);
    const fremd = !!originalBreite && gemischt(text);
    if (!mitKaestchen(text) && !fremd) return originalText(text, x, y, opts);
    // Zeilen wie jsPDF selbst: maxWidth umbrechen, Arrays mit Zeilenabstand Schriftgröße × Zeilenhöhenfaktor.
    let zeilen = fremd ? [].concat(...stuecke.map((s) => String(s == null ? '' : s).split(/\r?\n/))) : stuecke;
    if (opts && opts.maxWidth) zeilen = [].concat(...zeilen.map((s) => doc.splitTextToSize(s, opts.maxWidth)));
    const k = (doc.internal && doc.internal.scaleFactor) || 1;
    const faktor = (opts && opts.lineHeightFactor) || (typeof doc.getLineHeightFactor === 'function' ? doc.getLineHeightFactor() : 1.15);
    const abstand = doc.getFontSize() * faktor / k;
    zeilen.forEach((zeile, i) => zeileMitKaestchen(zeile, x, y + i * abstand, opts));
    return doc;
  };
}
// Bündelt Funde je Feld (mehrere Treffer im selben Feld → EINE Zeile, Zeichen vereinigt) —
// `doc._pdfSchriftLuecken` selbst trägt jeden `.text()`-Aufruf einzeln, das wäre für die Ansage
// selbst bei einem lang umgebrochenen Feld eine Wiederholung derselben Zeichen je Zeile.
function _pdfSchriftLueckenBuendeln(doc) {
  const roh = (doc && doc._pdfSchriftLuecken) || [];
  // Ohne eingebettete Schrift ist jede Zeichenlücke gegenstandslos: ein Fund, der für das ganze PDF gilt (v908).
  if (roh.some((f) => f.ohneSchrift)) return [{ feld: '', zeichen: [], ohneSchrift: true }];
  const byFeld = new Map();
  for (const f of roh) {
    const menge = byFeld.get(f.feld) || new Set();
    f.zeichen.forEach((z) => menge.add(z));
    byFeld.set(f.feld, menge);
  }
  return [...byFeld.entries()].map(([feld, menge]) => ({ feld, zeichen: [...menge] }));
}
function _pdfSchriftlueckeWarnen(funde) {
  if (typeof ui === 'undefined' || !ui.modal) return;   // Headless/Test: kein UI-Baustein zu zeigen
  // Ohne eingebettete Schrift (v908): derselbe Hinweis wie Stufe 3 der Rückfallkette, mit Ausweg zum Herausgeben als Datei.
  if (funde.some((f) => f.ohneSchrift)) { _pdfOhneSchriftWarnen(); return; }
  ui.modal({
    titel: STRINGS.pdfSchriftDeckungTitel,
    koerperHTML: '<p>' + escapeHTML(STRINGS.pdfSchriftDeckungHinweis) + '</p><ul>' +
      funde.map((f) => '<li><strong>' + escapeHTML(labelAlone(f.feld)) + '</strong> ' + escapeHTML(f.zeichen.join(' ')) + '</li>').join('') +
      '</ul>',
    primaerLabel: STRINGS.btnSchliessen, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true,
  });
}
// Gemeinsamer Torwächter für alle sechs PDF-Erzeuger: NACH dem Zeichnen aufrufen (das Zeichnen
// selbst lief bereits — die Bytes liegen im `doc`, werden bei einem Fund aber nie ausgegeben).
// true = keine Lücke, der Aufrufer fährt wie gehabt fort. false = Lücke gefunden, Warnung
// bereits gezeigt, der Aufrufer bricht ab (kein dateiAusgeben/output-Aufruf).
/* Stufe 3 der Rückfallkette: ohne PDF-Schrift (nacktes Gerüst, Registrier-Ausfall der Ab-Werk-Inter) kein PDF und keine Datei,
   ein Hinweis mit Ausweg: derselbe Dialog führt zum Herausgeben der Angaben als Datei (flowHerausgebenZentral). */
function _pdfOhneSchriftWarnen() {
  if (typeof ui === 'undefined' || !ui.modal) return;
  ui.modal({ titel: STRINGS.pdfSchriftDeckungTitel, koerperHTML: textElement('p', 'data-pdf-ohne-schrift', STRINGS.pdfOhneSchriftHinweis),
    primaerLabel: STRINGS.navWeitergeben,
    onPrimaer: (schliessen) => { schliessen(); if (typeof flowHerausgebenZentral === 'function') flowHerausgebenZentral(); } });
}
function _pdfSchriftDeckungPruefenUndFortfahren(doc, fortfahren) {
  if (!_pdfSchriftVerfuegbar()) { _pdfOhneSchriftWarnen(); return; }
  const funde = _pdfSchriftLueckenBuendeln(doc);
  if (!funde.length) { fortfahren(); return; }
  _pdfSchriftlueckeWarnen(funde);
}

// Zeichnet die Fuß-Zeile auf JEDE Seite: links Provenienz + VERBATIM-Haftung (U2-ADR-025, nie gekürzt),
// rechts „Seite X/Y". Fix (Kosmetik 06.07.): der linke Text ist auf die Breite VOR der Seitenzahl-Spalte
// begrenzt und bricht bei Bedarf nach oben um — so überlappt die lange Haftung die rechtsbündige
// Seitenzahl nicht mehr. Geteilt von allen PDF-Generatoren (Situations-, Bereichs-, Voll-Depot-PDF).
// A4 des Laufzettels Nacht 21./22.08.2026 · behebt Stresstest-Posten 4 (A470).
// DER FUND: alle PDF-Zeichenwege prüften den Seitenumbruch JE BLOCK — `seitenUmbruch(zeilen.length * h)`
// fragte, ob der GANZE Wert auf die Restseite paßt; paßte er nicht, begann eine neue Seite, und
// `doc.text(zeilen, …)` zeichnete danach ALLE Zeilen auf einmal ab dem Seitenanfang. Ein Feldwert
// über einer Seite (rund 56 Zeilen, ~3 300 Zeichen) lief über den unteren Rand hinaus — **alles
// danach war fort, ohne Hinweis und ohne Auslassungszeichen.** Betroffen waren Gesamt-/Bereichs-PDF,
// Situationsblatt, Karte und der Dokument-Ausgabeweg: dieselbe Ursache, vier Abschriften.
//
// DIE BEHEBUNG: der Umbruch JE ZEILE, an EINER Stelle. Kein zweiter Zeichenpfad — die vier
// Aufrufstellen rufen denselben Helfer und geben ihr `y` weiter.
//
// Die Regel dahinter ist die vom 20.08.2026: *alles was gespeichert wurde muss auch
// wieder aufrufbar sein.* Ein Papierweg, der still abschneidet, ist ein Verlustweg.
function pdfZeilenZeichnen(doc, zeilen, x, y, zeilenhoehe, grenzeUnten, obenY) {
  for (const zeile of (zeilen || [])) {
    if (y + zeilenhoehe > grenzeUnten) { doc.addPage(); y = obenY; }
    doc.text(zeile, x, y);
    y += zeilenhoehe;
  }
  return y;
}

/* MARKE IM PDF (v896, Befund BRANDING-NICHT-IM-PDF, 02.10.2026). EIN Ort für Logo, Wortmarke und Farbe der aktiven
   Marke in allen sieben PDF-Erzeugern, statt je Zeichenfunktion eine eigene Lesestelle.
   · KOPF (Situations-, Gesamt-, Anlass-, Bereichs-PDF): Logo, sonst Wortmarke, an der Stelle, an der vor v896 die
     Wortmarke stand. Die Wortmarke ist dieselbe wie vorher — Name in Versalien, fett 16, Sekundärfarbe —, darum bleiben
     diese PDFs ab Werk byte-gleich.
   · FUSS (Karte, Dokument-PDF, Übergabe-Widerruf): Diese Blätter sind Erklärungen der Bürgerin bzw. ihre
     Karte; die Marke steht dort nur klein im Fuß (Entscheidung 02.10.2026), und NUR, wenn die aktive Marke nicht die
     Vivodepot-Standardmarke ist — der Name Vivodepot gehört nicht auf die Erklärungen der Bürgerin. Erkannt an der
     Kennung (die Ab-Werk-Konstante selbst, ohne konfektionierte Produkt-Marke), nicht am Anzeigenamen: ein
     konfektioniertes Einrichtungs-Produkt trägt seine Marke im Fuß. Signalrot und QR der Karte gehen vor (Schutzregel vor Marke).
   · WORTMARKE STATT LOGO, wenn kein verwendbares Logo da ist (Produktentscheidung 02.10.2026). Ihre Farbe muss gegen Weiß tragen
     (Kopf: Großtext ≥ 3:1, Fuß: Kleintext ≥ 4,5:1, WCAG 2.2), sonst die dunkle Textfarbe.
   · LOGO: PNG (auch mit Alphakanal — wird in jsPDF zur SMask, unter PDF/A-2b/3b erlaubt) oder RGB-JPEG. Ein CMYK-JPEG
     zeichnet hier nicht; es wird beim Erstellen bzw. Einlassen nach RGB gewandelt (v896, Logo-Schritt). Die
     größte Höhe in Kopf und Fuß steht im Erscheinungsbild-Modul (pdf.masse), das Seitenverhältnis bleibt; ohne Angabe steht die Wortmarke. */
/* Breite/Höhe/Farbraum eines Logo-Data-URL, aus den Bytes gelesen (PNG: IHDR; JPEG: SOF-Segment). null, wenn sich das
   Bild nicht lesen lässt. `cmyk` ist true für ein JPEG mit vier Komponenten. */
function pdfLogoMasse(dataUrl) {
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/.exec(typeof dataUrl === 'string' ? dataUrl : '');
  if (!m) return null;
  let b;
  try { b = base64ToBytes(m[2]); } catch (_) { return null; }
  const u16 = (o) => (b[o] << 8) | b[o + 1];
  if (m[1] === 'png') {
    const sig = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
    if (b.length < 26 || sig.some((v, i) => b[i] !== v)) return null;
    const breite = (b[16] << 24 >>> 0) + (b[17] << 16) + u16(18), hoehe = (b[20] << 24 >>> 0) + (b[21] << 16) + u16(22);
    if (!breite || !hoehe) return null;
    return { typ: 'PNG', breite, hoehe, cmyk: false, alpha: b[25] === 4 || b[25] === 6 };
  }
  if (b.length < 4 || b[0] !== 0xFF || b[1] !== 0xD8) return null;
  for (let o = 2; o + 9 < b.length;) {
    if (b[o] !== 0xFF) return null;
    const marker = b[o + 1], laenge = u16(o + 2);
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
      const hoehe = u16(o + 5), breite = u16(o + 7), komponenten = b[o + 9];
      if (!breite || !hoehe) return null;
      return { typ: 'JPEG', breite, hoehe, cmyk: komponenten === 4, alpha: false };
    }
    o += 2 + laenge;
  }
  return null;
}
/* Die aktive Marke für das PDF: dieselbe Rangfolge wie _markeName/_markeFarbe* (Depot-Modul > Ab-Werk > Rückfall). */
function _pdfMarke() {
  let b = null;
  try { b = _letztesBrandingOderAbWerk(_brandingModulListeAktiv()); } catch (_) { b = _AB_WERK_BRANDING || null; }
  const logoRoh = b && typeof b.logo === 'string' ? b.logo : null;
  const masse = logoRoh ? pdfLogoMasse(logoRoh) : null;
  const name = _markeName();
  return {
    name,
    logo: (masse && !masse.cmyk) ? { dataUrl: logoRoh, masse } : null,
    // Standardmarke an der Kennung erkannt, nicht am Anzeigenamen (Auflage der Gegenlesung): die aktive Marke IST die
    // Vivodepot-eigene Marke ab Werk — kein Depot-Modul, keine konfektionierte Produkt-Marke (AB_WERK_BRANDING_PRODUKT).
    standard: !!b && b === _AB_WERK_BRANDING && !_abWerkPartnerBranding(),
    sekundaerHex: _markeFarbeSekundaerHex(),
  };
}
/* Farbe der Wortmarke: Sekundärfarbe der Marke (nativer Rückfall Gold), wenn sie gegen Weiß das Maß hält, sonst dunkel. */
function _pdfWortmarkeFarbe(minKontrast) {
  const blatt = _pdfFarbe('blatt'), rgb = blatt && _pdfSekundaerRgb('wortmarke');
  if (!rgb) return null;
  const hex = (f) => '#' + f.map((v) => v.toString(16).padStart(2, '0')).join('');
  return _brandingKontrastVerhaeltnisHex(hex(rgb), hex(blatt)) >= minKontrast ? rgb : _pdfFarbe('text');
}
/* Zeichnet die Marke in den KOPF bei (x, y = Grundlinie der Wortmarke). Liefert den Vorschub für `y`.
   Mit opt = { marke, hoehe } (Kopf des Zielbilds S6): nur das Bild, oben bei y, in der Höhe `hoehe`, links neben dem Titel;
   geliefert wird seine Breite, 0 ohne Bild. Das Bild kommt auch dann nur aus pdfLogoMasse (data:-URL). */
function pdfMarkeKopfZeichnen(doc, x, y, opt) {
  const MA = _pdfBlattMasse(doc, 'marke'), vorschub = MA.laenge('vorschub', 2);
  const neben = !!(opt && opt.hoehe);
  const marke = (opt && opt.marke) || _pdfMarke();
  const maxH = neben ? opt.hoehe : _pdfMass('masse', 'logoKopf');
  if (marke.logo && maxH) {
    const { breite, hoehe, typ } = marke.logo.masse;
    const h = neben ? maxH : Math.min(maxH, hoehe), w = breite * (h / hoehe);
    try { doc.addImage(marke.logo.dataUrl, typ, x, neben ? y : y - MA.laenge('logoHoch'), w, h); return neben ? w : Math.max(vorschub, h + MA.laenge('nachLogo')); } catch (_) { /* Wortmarke */ }
  }
  if (neben) return 0;
  const f = _pdfWortmarkeFarbe(_gestaltungsGrenze(ERSCHEINUNGSBILD_REGELN.kontrastMindestFlaeche));
  doc.setFont(_PDF_MARKE_SCHRIFT, 'bold'); _pdfGrad(doc, 'wortmarke'); _pdfTextFarbe(doc, f);
  doc.text(_pdfLetterCase('wortmarke', marke.name), x, y);
  return vorschub;
}
/* Zeichnet die Marke klein in den FUSS jeder Seite, links bei (x, y = Grundlinie), nur für eine Einrichtungsmarke.
   `einheit` ist die Einheit des Dokuments ('mm' oder 'pt'). Liefert die belegte Breite (0 = nichts gezeichnet). */
function pdfMarkeFussZeichnen(doc, x, y, einheit) {
  const marke = _pdfMarke();
  if (marke.standard) return 0;
  const MF = _pdfBlattMasse(doc, 'markeFuss');
  const mm = einheit === 'pt' ? 72 / 25.4 : 1;
  const maxH = (_pdfMass('masse', 'logoFussMm') || 0) * mm;
  if (marke.logo && maxH) {
    const { breite, hoehe, typ } = marke.logo.masse;
    const w = breite * (maxH / hoehe);
    try { doc.addImage(marke.logo.dataUrl, typ, x, y - maxH + MF.luft('logoTiefer') * mm, w, maxH); return w + MF.luft('nachMarke') * mm; } catch (_) { /* Wortmarke */ }
  }
  const f = _pdfWortmarkeFarbe(_gestaltungsGrenze(ERSCHEINUNGSBILD_REGELN.kontrastMindest));
  doc.setFont(_PDF_MARKE_SCHRIFT, 'bold'); _pdfGrad(doc, 'wortmarkeFuss'); _pdfTextFarbe(doc, f);
  doc.text(marke.name, x, y);
  return doc.getTextWidth(marke.name) + MF.luft('nachMarke') * mm;
}
/* Fuß-Marke auf JEDER Seite, in den unteren Rand (Grundlinie `abstandUnten` über dem Blattrand) — das Layout darüber
   bleibt unberührt. Aufruf am ENDE der Zeichenfunktion, wenn die Seitenzahl feststeht. */
function pdfMarkeFussAufAllenSeiten(doc, x, abstandUnten, einheit) {
  if (_pdfMarke().standard) return;
  const SH = doc.internal.pageSize.getHeight();
  const seiten = doc.internal.getNumberOfPages();
  for (let p = 1; p <= seiten; p++) { doc.setPage(p); pdfMarkeFussZeichnen(doc, x, SH - abstandUnten, einheit); }
}
/* ── Der Rahmen jeder Ausgabe (Zielbild S6, 31.10.2026) ─────────────────────────────────────────────────────────────────
   Eine Schrift, fünf Stufen, Text in Tinte. Die Akzentfarbe der Marke (Primärfarbe) steht nur als Linie, die Sekundärfarbe nur
   in Logo oder Wortmarke. Maße in pt; ein Dokument in mm rechnet über `_pdfPt` um. Kopf und Fuß zeichnen nur die Gestalt, den
   Inhalt des Fußes legt pdfFussText fest (U2-ADR-025, -258, -259, -400). */
/* Farben, Schriftstufen, Schriftgrade, Strichstärken, Maße und Spaltenbreiten stehen nicht im Kern, sondern im Abschnitt `pdf` des Erscheinungsbild-Moduls
   (Quelle tools/erscheinung/pdf.json; Form: docs/design-modul/erscheinungsbild-modul-schema.json). Fehlt der Abschnitt oder eine Angabe
   darin, entsteht das PDF trotzdem: ohne Farbe und ohne eigene Strichstärke (jsPDF zeichnet dann schwarz), die Schrift in einer
   Größe, die aus der Blattbreite folgt. Probe: tests/erscheinungsbild-pdf-gestaltung.test.js. */
function _pdfGestaltung(teil, name) {
  const p = (typeof ERSCHEINUNGSBILD !== 'undefined' && ERSCHEINUNGSBILD) ? ERSCHEINUNGSBILD.pdf : null;
  return (p && p[teil] && typeof p[teil] === 'object') ? _eigenerWert(p[teil], name) : undefined;
}
/* What a new document is created with (`pdf.blatt.<name>`); `format` goes before that of the appearance, `fallback` stands in
   where the appearance has none. The measures of a drawing are written for one unit, so each call names it. Without any format the PDF library uses its own, never its own unit. The build reads name and unit from the
   calls and holds the module to them, as it does for the measures. */
function _pdfPage(name, unit, format, fallback) {
  if (unit !== 'pt' && unit !== 'mm') throw new Error('pdf-page-unit');
  const size = format || (_pdfGestaltung('blatt', name) || {}).format || fallback;
  return Object.assign({ unit }, size ? { format: Array.isArray(size) ? size.map((mm) => (unit === 'pt' ? mm * 72 / 25.4 : mm)) : size } : {});
}
// Characters whose width stands in for others when lines are measured (`pdf.schrift.<name>`).
function _pdfWidthSigns(name) { const z = _pdfGestaltung('schrift', name); return typeof z === 'string' ? z.replace(/\s/g, '').slice(0, 200) : ''; }
// A character set by the design (`pdf.satzzeichen.<name>`): exactly one of PDF_SIGNS, otherwise none.
function _pdfSign(name) { const z = _pdfGestaltung('satzzeichen', name); return typeof z === 'string' && [...z].length === 1 && PDF_SIGNS.includes(z) ? z : ''; }
// Whether a word is set in capitals (`pdf.schreibung.<name>`: 'gross'); otherwise it stays as it is written.
function _pdfLetterCase(name, word) { return _pdfGestaltung('schreibung', name) === 'gross' ? word.toUpperCase() : word; }
// Eine Farbe des Abschnitts als [r, g, b], sonst null.
function _pdfFarbe(name) {
  const f = _pdfGestaltung('farben', name);
  return Array.isArray(f) && f.length === 3 && f.every((v) => Number.isInteger(v) && v >= 0 && v <= 255) ? f.slice() : null;
}
// `farbe` ist ein Name aus dem Abschnitt oder schon [r, g, b] (Farbe der Marke); ohne Farbe bleibt es bei der des Dokuments.
function _pdfRgb(farbe) { return typeof farbe === 'string' ? _pdfFarbe(farbe) : (farbe || null); }
function _pdfTextFarbe(doc, farbe) { const f = _pdfRgb(farbe); if (f) doc.setTextColor(f[0], f[1], f[2]); }
function _pdfFuellFarbe(doc, farbe) { const f = _pdfRgb(farbe); if (f) doc.setFillColor(f[0], f[1], f[2]); return !!f; }
// Farbe der Marke vor der des Abschnitts; ohne Abschnitt bleibt das PDF schwarz, auch wenn die Marke Farben trägt.
function _pdfPrimaerRgb(name) { const f = _pdfFarbe(name); return f && _pdfSubAkzentPrimaerRgb(_markeFarbePrimaerRgb(f)); }
function _pdfSekundaerRgb(name) { const f = _pdfFarbe(name); return f && _markeFarbeSekundaerRgb(f); }
function _pdfMass(teil, name) { const m = _pdfGestaltung(teil, name); return typeof m === 'number' && m > 0 ? m : null; }
/* Die Maße eines Blatts oder Bausteins (`pdf.masse.<gruppe>`): Ränder, Zeilen, Abstände, Bilder. Sie gelten in der Einheit des Dokuments, mit
   `inPt` in Punkt. Fehlt eine Angabe, wird das Blatt schlicht gesetzt und entsteht trotzdem:
   laenge → Schriftzeilen (`zeilen`, sonst eine) · jeGrad (Zeilenhöhe je Schriftgrad) → die der PDF-Bibliothek · block (Bild, feste Spalte) → zehn Schriftgrade · luft (Feinabstand) → keine · anteil → gleich breite Spalten. */
function _pdfBlattMasse(doc, gruppe, inPt) {
  const g = _pdfGestaltung('masse', gruppe);
  const lesen = (name) => { const m = g && typeof g === 'object' ? _eigenerWert(g, name) : null; return typeof m === 'number' && m >= 0 && isFinite(m) ? m : null; };
  const oder = (name, sonst) => { const m = lesen(name); return m === null ? sonst() : m; };
  const grad = () => (_pdfStufenGrad(doc, 'wert') || 0) * (inPt ? 1 : _pdfPt(doc));
  return {
    hat: (name) => lesen(name) !== null,
    laenge: (name, zeilen) => oder(name, () => grad() * _pdfZeileJeGrad(doc) * (zeilen || 1)),
    jeGrad: (name) => oder(name, () => _pdfZeileJeGrad(doc)),
    block: (name) => oder(name, () => grad() * 10),
    luft: (name) => oder(name, () => 0),
    anteil: (name) => oder(name, () => 1 / 2),
  };
}
// Zeilenhöhe je Schriftgrad; ohne Angabe des Moduls die der PDF-Bibliothek, sonst der Schriftgrad selbst.
function _pdfZeileJeGrad(doc) {
  const f = _pdfMass('masse', 'zeileJeGrad') || (typeof doc.getLineHeightFactor === 'function' ? doc.getLineHeightFactor() : null);
  return typeof f === 'number' && f > 0 ? f : 1;
}
// Strichfarbe und -stärke zusammen; die Stärke steht im Modul in pt und gilt in der Einheit des Dokuments.
function _pdfStrich(doc, farbe, staerke) {
  const f = _pdfRgb(farbe), s = _pdfMass('linien', staerke);
  if (f) doc.setDrawColor(f[0], f[1], f[2]);
  if (s) doc.setLineWidth(s * _pdfPt(doc));
}
// Ohne Angabe des Moduls ein Schriftgrad für alles: ein Fünfzigstel der Blattbreite, so passt er in die Zeilen von A4 und A6.
function _pdfGradSchlicht(doc) {
  const s = doc && doc.internal && doc.internal.pageSize;
  const w = s && (typeof s.getWidth === 'function' ? s.getWidth() : s.width);
  return w ? Math.round(w / _pdfPt(doc) / 5) / 10 : null;
}
// A sheet can set a smallest size for all its text (drawFlowSheet).
function _pdfMindestens(doc, pt) { return pt && doc._pdfMinPt > pt ? doc._pdfMinPt : pt; }
function _pdfGrad(doc, name) {
  const g = _pdfMindestens(doc, _pdfMass('groessen', name) || _pdfGradSchlicht(doc));
  if (g) doc.setFontSize(g);
  return g;
}
// pt in der Einheit des Dokuments (jsPDF: scaleFactor = pt je Einheit). Ein Node-Stub ohne scaleFactor wird an der Blattbreite
// erkannt: unter 400 Einheiten ist das Blatt in mm angelegt (A4 210, A6 105), sonst in pt (A4 595).
function _pdfPt(doc) {
  const i = doc && doc.internal;
  if (i && i.scaleFactor) return 1 / i.scaleFactor;
  const w = i && i.pageSize && (typeof i.pageSize.getWidth === 'function' ? i.pageSize.getWidth() : i.pageSize.width);
  return w && w < 400 ? 25.4 / 72 : 1;
}
// Seitenzahl; manche Stubs liefern internal bei jedem Zugriff neu und kennen getNumberOfPages nicht.
function _pdfSeitenZahl(doc) {
  const i = doc.internal;
  const n = i && typeof i.getNumberOfPages === 'function' ? i.getNumberOfPages()
    : typeof doc.getNumberOfPages === 'function' ? doc.getNumberOfPages() : null;
  return typeof n === 'number' ? n : (doc._pdfSeiten || 1);
}
/* Die leichten doc-Stubs der Node-Proben kennen nur einen Teil von jsPDF (Text, Schrift, Seiten). Was der Rahmen darüber
   hinaus ruft (Farben, Linien, Seitenwahl), bekommt dort einen leeren Rumpf; echtes jsPDF hat alles und bleibt unberührt. */
function _pdfDocErgaenzen(doc) {
  if (!doc || doc._pdfErgaenzt) return doc;
  for (const m of ['setTextColor', 'setDrawColor', 'setLineWidth', 'line', 'setPage']) {
    if (typeof doc[m] !== 'function') doc[m] = () => doc;
  }
  if (!(doc.internal && typeof doc.internal.getNumberOfPages === 'function')) {   // gezählt für _pdfSeitenZahl
    doc._pdfSeiten = 1;
    const neu = doc.addPage;
    if (typeof neu === 'function') doc.addPage = function (...a) { doc._pdfSeiten += 1; return neu.apply(doc, a); };
  }
  doc._pdfErgaenzt = true;
  return doc;
}
/* Eine gefüllte Fläche (Band, Kasten). Der leichte doc-Stub des Node-Testkernels kennt keine Flächen; dort bleibt sie weg, der
   Text darüber wird trotzdem gezeichnet und geprüft. */
function _pdfFlaeche(doc, farbe, zeichnen) {
  if (typeof doc.setFillColor !== 'function') return;
  if (_pdfFuellFarbe(doc, farbe)) zeichnen(doc);   // ohne Farbe keine Fläche: sie deckte sonst den Text schwarz zu
}
// Der Grad einer Stufe in pt; ohne Angabe der schlichte.
function _pdfStufenGrad(doc, name) {
  const s = _pdfGestaltung('stufen', name) || _pdfGestaltung('stufen', 'wert') || {};
  return _pdfMindestens(doc, (typeof s.pt === 'number' && s.pt > 0) ? s.pt : _pdfGradSchlicht(doc));
}
function pdfStufe(doc, name) {
  _pdfDocErgaenzen(doc);
  const s = _pdfGestaltung('stufen', name) || _pdfGestaltung('stufen', 'wert') || {};
  const pt = _pdfStufenGrad(doc, name);
  doc.setFont(_PDF_MARKE_SCHRIFT, s.art === 'bold' ? 'bold' : 'normal'); if (pt) doc.setFontSize(pt); _pdfTextFarbe(doc, s.farbe);
  return (pt || 0) * _pdfZeileJeGrad(doc) * _pdfPt(doc);   // Zeilenhöhe in der Einheit des Dokuments
}
function _pdfLinienfarbe() {
  return _pdfPrimaerRgb('akzent');
}
/* Das Bild der Ab-Werk-Marke: dasselbe Zeichen wie das App-Symbol (apple-touch-icon), nur wo die Seite es trägt. */
function _pdfAbWerkLogo() {
  try {
    const l = typeof document !== 'undefined' && document.querySelector && document.querySelector('link[rel="apple-touch-icon"]');
    const url = l && l.getAttribute && l.getAttribute('href');
    const masse = url ? pdfLogoMasse(url) : null;
    return masse && !masse.cmyk ? { dataUrl: url, masse } : null;
  } catch (_) { return null; }
}
/* Kopf: Logo (sonst Wortmarke), Titel, darunter die Person; rechts Stand und Art; Linie darunter in der Akzentfarbe.
   k = { titel, person, rechts: [Zeilen], RAND, y, marke }. Liefert y unter der Linie. Ab Werk steht das App-Zeichen links;
   die Marke einer Einrichtung zeichnet pdfMarkeKopfZeichnen, außer bei marke: false (Erklärungen und Dokumente der Person:
   die Einrichtung nur klein im Fuß, v896). */
function pdfKopfZeichnen(doc, k) {
  _pdfDocErgaenzen(doc);
  const pt = _pdfPt(doc), SB = doc.internal.pageSize.getWidth();
  const KO = _pdfBlattMasse(doc, 'kopf', true);
  const RAND = k.RAND, oben = k.y;
  const marke = _pdfMarke();
  const abWerk = marke.standard ? _pdfAbWerkLogo() : null;
  let x = RAND, y = oben + KO.laenge('titel') * pt;
  if (abWerk) {
    const w = pdfMarkeKopfZeichnen(doc, RAND, oben, { marke: Object.assign({}, marke, { logo: abWerk }), hoehe: KO.laenge('zeichen', 2) * pt });
    if (w) x = RAND + w + KO.laenge('nachZeichen') * pt;
  }
  if (x === RAND && (marke.standard || k.marke !== false)) {   // Wort- oder Einrichtungsmarke über dem Titel
    if (pt === 1) { const my = oben + KO.laenge('marke'); y = my + pdfMarkeKopfZeichnen(doc, RAND, my); }
    else {   // mm-Blatt ohne App-Zeichen: die Wortmarke klein, in der Einheit des Blatts
      const f = _pdfWortmarkeFarbe(_gestaltungsGrenze(ERSCHEINUNGSBILD_REGELN.kontrastMindestFlaeche));
      doc.setFont(_PDF_MARKE_SCHRIFT, 'bold'); _pdfGrad(doc, 'wortmarkeKlein'); _pdfTextFarbe(doc, f);
      doc.text(_pdfLetterCase('wortmarke', marke.name), RAND, oben + KO.laenge('markeKlein') * pt);
      y = oben + KO.laenge('nachMarkeKlein', 2) * pt;
    }
  }
  const rechtsBreite = KO.block('rechts') * pt, TITEL_ZEILE = KO.laenge('titelZeile'), UNTER_ZEILE = KO.laenge('unterZeile');
  pdfStufe(doc, 'titel');
  const tl = doc.splitTextToSize(String(k.titel || ''), SB - RAND - x - rechtsBreite);
  tl.forEach((z, i) => doc.text(z, x, y + i * TITEL_ZEILE * pt));
  y += (tl.length - 1) * TITEL_ZEILE * pt;
  // A name wider than the sheet goes on below instead of running off it.
  const under = (t) => { for (const line of doc.splitTextToSize(String(t), SB - RAND - x)) { y += UNTER_ZEILE * pt; doc.text(line, x, y); } };
  if (k.zusatz) { pdfStufe(doc, 'neben'); _pdfGrad(doc, 'zusatz'); under(k.zusatz); }   // eine Zeile unter dem Titel, etwa die Kurzform des Standards
  if (k.person) { pdfStufe(doc, 'neben'); _pdfGrad(doc, 'zusatz'); under(k.person); }
  doc.setFont(_PDF_MARKE_SCHRIFT, 'normal'); _pdfGrad(doc, 'klein'); _pdfTextFarbe(doc, 'tinte2');
  (k.rechts || []).filter(Boolean).forEach((z, i) => doc.text(String(z), SB - RAND, oben + KO.laenge('rechtsOben') * pt + i * KO.laenge('rechtsZeile') * pt, { align: 'right' }));
  y = Math.max(y, oben + KO.laenge('hoeheMindest', 2) * pt) + KO.laenge('vorLinie') * pt;
  const L = _pdfLinienfarbe();
  _pdfStrich(doc, L, 'kopf'); doc.line(RAND, y, SB - RAND, y);
  return y + KO.laenge('nachLinie') * pt;
}
function pdfSeiteText(p, n) {
  return satzMit(STRINGS.pdfSeite, { seite: p, seiten: n });   // dieselbe Form wie im Fuß jedes PDFs (pdfFussZeichnen)
}
// Der Platz, den der Fuß eines Blatts braucht: so viele Zeilen, wie seine Angaben füllen (pdfFussZeichnen), mit Luft darüber.
function _pdfFussRaum(doc, meta, SB, RAND, parts) {
  const FU = _pdfBlattMasse(doc, 'fuss');
  doc.setFont(_PDF_MARKE_SCHRIFT, 'normal'); _pdfGrad(doc, 'fuss');
  const zeilen = pdfFussZeilen(doc, pdfFussText(meta, true, parts), Math.max(FU.block('breiteMindest'), (SB - 2 * RAND) - FU.block('seitenSpalte'))).length;
  return FU.laenge('unten', 2) + (zeilen - 1) * FU.laenge('zeile') + FU.laenge('luft', 2);
}
/* Only for the line break of a footer: a suspended hyphen (a word ending in "-", the next one in lower case) keeps its following word on the line,
   or it would look like a broken word. `pdfFussText(meta)` itself, checked verbatim elsewhere (U2-ADR-025), stays unchanged. */
function _joinSuspendedHyphens(t) { return String(t).replace(/(\p{L}-) (?=\p{Ll})/gu, '$1\u00a0'); }
function pdfFussZeichnen(doc, meta, SB, SH, RAND, parts) {
  // Legt erst der QR-Block (pdfQrBlockZeichnen) eine Seite an, zählt der Fuß die Seiten danach (pdfAusgabeBlob).
  if (doc.__vdQrNeueSeite && !doc.__vdFussJetzt) { doc.__vdFussSpaeter = () => { doc.__vdFussJetzt = true; pdfFussZeichnen(doc, meta, SB, SH, RAND, parts); }; return; }
  const FU = _pdfBlattMasse(doc, 'fuss');
  const SEITE_SPALTE = FU.block('seitenSpalte');                 // feste rechte Spalte für „Seite X/Y" (reicht bis „Seite 999/999" @8pt)
  const seiten = doc.internal.getNumberOfPages();
  const fy = SH - FU.laenge('unten', 2), lh = FU.laenge('zeile');
  doc.setFont(_PDF_MARKE_SCHRIFT, 'normal'); _pdfGrad(doc, 'fuss');
  const linksBreite = Math.max(FU.block('breiteMindest'), (SB - 2 * RAND) - SEITE_SPALTE);   // linke Spalte endet vor der Seitenzahl
  const fussTeileUmbruchsicher = pdfFussText(meta, true, parts).map(_joinSuspendedHyphens);
  const ll = pdfFussZeilen(doc, fussTeileUmbruchsicher, linksBreite); // verbatim-Haftung bricht um, wird NIE gekürzt
  const topY = fy - (ll.length - 1) * lh;                             // mehrzeilig nach oben stapeln, letzte Zeile auf fy
  for (let p = 1; p <= seiten; p++) {
    doc.setPage(p);
    _pdfStrich(doc, 'grau', 'haar');
    const ly = topY - FU.laenge('linieHoch');
    doc.line(RAND, ly, SB - RAND, ly);
    _pdfTextFarbe(doc, 'grau');
    ll.forEach((zeile, i) => doc.text(zeile, RAND, topY + i * lh));   // linke Spalte
    doc.text(satzMit(STRINGS.pdfSeite, { seite: p, seiten }), SB - RAND, fy, { align: 'right' });   // Seitenzahl, eigene Spalte
  }
}
