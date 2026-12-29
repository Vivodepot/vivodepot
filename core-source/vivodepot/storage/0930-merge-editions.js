// Schreibt das Ergebnis von fassungenVergleichen() in die AKTUELL geladene Fassung (immer
// `neu` von oben — der Aufrufer hat sie bereits über depotLaden gesetzt). `entscheidungen`
// (optional): { 'sektorId/feldId': 'alt'|'neu' } für konflikte/geloeschtVerliertGegenAendern
// — ohne Eintrag bleibt eine offene Zeile UNVERÄNDERT (neu-Wert bleibt stehen), die Bürgerin
// wird nicht überfahren. Jeder geschriebene Wert läuft über sektorFeldSetzen (derselbe
// gestempelte Weg wie importAnwenden) — braucht darum einen gesetzten Sitzungs-Akteur, also
// IMMER erst NACH betreteApp() aufrufen, nie davor.
function fassungenZusammenfuehren(vergleich, entscheidungen) {
  if (!data) throw _keinDepotFehler();
  const wahl = entscheidungen || {};
  const extra = { eingabeArt: 'fassungs-merge' };
  let uebernommen = 0;
  // Was etwas zurückhält oder zurücknimmt, zuerst: wirft danach die Übernahme eines Felds, gilt es trotzdem.
  const zeilen = vergleich.eintraege || [];
  uebernommen += eintraegeZusammenfuehren(zeilen.filter((z) => z.schutz), wahl);
  // Der Rest gilt ganz oder gar nicht: wirft eine Übernahme, steht der Stand von hier wieder da, und der Aufrufer meldet es.
  // Of these only the lists are copied, the entries stay the same objects: files never change here, and what opening the file found out
  // about a module (proof, "not chosen", revoked) lives in memory on the object; a copy would take effect without a choice.
  const keep = (d) => ({ mappe: d.mappe, posteingang: d.posteingang, importierteVorlagen: d.importierteVorlagen, abWerkMitschrift: d.abWerkMitschrift,
    ...Object.fromEntries(EINLASS_REGISTER.map((r) => [r.slot, d[r.slot]])) });
  const vorher = tiefKopie({ ...data, ...keep({}) });
  for (const [k, held] of Object.entries(keep(data))) { if (held === undefined) delete vorher[k]; else vorher[k] = Array.isArray(held) ? held.slice() : held; }
  // What stays the same object and is no list may be written in place (`bereichsErsatz` when the areas are announced): its content is noted, one level down too.
  const inPlace = Object.values(keep(data)).filter(_istTafel).flatMap((o) => [o, ...Object.values(o).filter(_istTafel)]).map((o) => [o, { ...o }]);
  try {
    uebernommen += _fassungenAnwenden(vergleich, zeilen.filter((z) => !z.schutz), wahl, extra);
  } catch (fehler) {
    for (const k of Object.keys(data)) delete data[k];
    Object.assign(data, vorher);
    for (const [o, was] of inPlace) {
      for (const k of Object.keys(o)) if (!(k in was)) delete o[k];
      for (const k of Object.keys(was)) if (o[k] !== was[k]) o[k] = was[k];   // only what differs: a frozen table cannot
    }
    try { _alleModulRegisterAusDepotAnmelden(data); } catch (_) { /* die Meldung über den Abbruch geht vor */ }
    throw fehler;
  }
  return { uebernommen };
}
function _fassungenAnwenden(vergleich, zeilen, wahl, extra) {
  let uebernommen = 0;
  const anwenden = (zeile) => { sektorFeldSetzen(zeile.sektorId, zeile.feldId, zeile.altWert, extra); uebernommen++; };
  for (const z of (vergleich.automatisch || [])) anwenden(z);
  // Löschen-verliert-gegen-Ändern hat eine VORBELEGTE Antwort (z.uebernehmen) — die Bürgerin
  // sieht sie im Dialog und kann sie umkehren; ohne ausdrückliche Wahl gilt die Vorbelegung
  // (der automatische Weg oben ruft mit leeren `entscheidungen` und trifft diese Zeilen nie,
  // s. fassungenHabenAbweichung — sie zählen zu „offen").
  for (const z of (vergleich.geloeschtVerliertGegenAendern || [])) {
    const key = z.sektorId + '/' + z.feldId;
    if ((key in wahl ? wahl[key] : z.uebernehmen) === 'alt') anwenden(z);
  }
  for (const z of (vergleich.konflikte || [])) {
    if (wahl[z.sektorId + '/' + z.feldId] === 'alt') anwenden(z);
    else if (z.supplement) anwenden(Object.assign({}, z, { altWert: z.supplement }));   // what does not contradict stays with either answer
  }
  uebernommen += eintraegeZusammenfuehren(zeilen, wahl);
  _ausdruecklichKeineNachZusammenfuehren();
  return uebernommen;
}
// Gibt es überhaupt etwas zu tun (Dialog zeigen oder still zusammenführen)? `gleich` zählt
// nicht — das ist der Normalfall bei jedem gewöhnlichen erneuten Öffnen derselben Fassung.
function fassungenHabenAbweichung(vergleich) {
  return !!(vergleich && (vergleich.automatisch.length || vergleich.geloeschtVerliertGegenAendern.length
    || vergleich.konflikte.length || (vergleich.eintraege || []).length));
}

/* ── U2-ADR-463 (2) — Zusammenführen auf Eintragsebene: Listen und Register ──────────────
   Die Grenze von A475 oben („Register-Listen tragen KEINE Kette je Eintrag") fällt hier für Listen: jeder Listen-
   Stempel nennt seit U2-ADR-463 den Eintrag (`eintragId`) und die Art (`listenAenderung`: neu, geaendert, entfernt;
   der Entfernt-Stempel trägt nur die Kennung, nie Inhalt). Gepaart wird über die `id` des Eintrags.

   Was seit der Gabelung geschah, steht im Rest der Kette hinter dem gemeinsamen Anfang (wie bei A475):
     - nur eine Seite hat die Liste angefasst  → ihre Liste gilt, ohne Rückfrage;
     - beide, und beide Reste nennen ihre Einträge → je Eintrag:
         nur eine Seite hat ihn angelegt oder geändert → ohne Rückfrage;
         eine Seite hat ihn entfernt, die andere nicht angefasst → er bleibt weg (kein Geister-Eintrag);
         eine Seite hat ihn entfernt, die andere geändert → Frage, vorbelegt „behalten";
         beide haben ihn verschieden geändert → Frage, beide Fassungen nebeneinander;
     - fehlt die Nennung (Altbestand vor U2-ADR-463) oder gibt es gar keine Kette (Register Menschen und Stellen):
       ein Eintrag nur auf einer Seite wird gefragt, vorbelegt „behalten"; verschiedene Fassungen werden gefragt.
   Nichts verschwindet ohne Rückfrage, und nichts Gelöschtes kehrt ohne Rückfrage zurück. */
/* KEIN OBERSTER SCHLÜSSEL GEHT STILL VERLOREN (22.12.2026, Befund ZUSAMMENFUEHREN-LAESST-REGISTER-AUS, HOCH, Datenverlust). Bis dahin
   kannte das Zusammenführen nur Bereiche, Menschen und Institutionen; ein Dokument, eine Weitergabe oder ein Widerspruch, der nur in
   `alt` stand, fehlte danach ohne Frage und ohne Meldung. Jetzt läuft JEDER Schlüssel beider Fassungen durch `eintraegeVergleichen`:
     - Register (Listen) mit dieser Tafel, ohne Zeile hier mit derselben Regel (Kennung `id`, sonst der Inhalt);
     - Tafeln je Feld (`_TAFELN_ZUSAMMENFUEHREN`), Module über EINLASS_REGISTER, alles Übrige als ganze Angabe;
     - ausgelassen ist nur, was `_ZUSAMMENFUEHREN_AUSGELASSEN` nennt. Ein neuer Schlüssel ist damit von selbst dabei.
   Je Zeile steht hier nur, wonach verglichen wird: `id` (Kennung des Eintrags), `immer` (ein Eintrag, der nur in einer Fassung steht, bleibt ohne
   Rückfrage), `vereint` (was unabhängig von der Wahl aus beiden Fassungen gilt), `felder` (die Felddefinitionen, deren Beschriftung im Dialog
   steht), `texte` (je Feld die Anzeige eines Codes; ohne lesbare Form steht der Wert nicht da, nie der Code), `zeige` (Kurzfassung).
   Was der Dialog nennt, sagt das Modul `merge-view` je Schlüssel: `name` (Beschriftung), `title` (das erste ausgefüllte Feld), `line` (alle
   ausgefüllten Felder), `labels` (Beschriftung eines Felds ohne Definition) und `shown`, die Felder, die der Dialog als Unterschied zweier Fassungen
   nennen darf: ohne sie steht nur die Kurzfassung da, und nie ein Feld aus _FACH_MATERIAL_FELDER, ein Umschlag, ein Code oder ein Dateiinhalt.
   Fehlt das Modul, wird genauso verglichen und gefragt, nur ohne Einzelheiten.
   Probe: tests/fassungen-jeder-schluessel-zusammenfuehren.test.js. */
const MERGE_VIEW = _tiefEingefroren(inhaltAusModul('merge-view', 'objekt'));
const _mergeView = (k) => _eigenerWert(MERGE_VIEW, k) || {};
const _MERGE_DIALOG = _mergeView('_dialog');   // how much of an entry one line of the dialog shows
const _mergeName = (k) => { const n = _mergeView(k).name; return n ? _satzanfang(STRINGS[n.satz]) : ''; };
const _REGISTER_ZUSAMMENFUEHREN = Object.freeze([
  { schluessel: 'menschen', felder: () => MENSCHEN_REGISTER_FELD.unterFelder, vereint: (a, b) => _markeVereinen(a, b, recordMarkField('withhold')) },
  { schluessel: 'institutionen', felder: () => _institutionFelder().unterFelder, texte: { art: institutionsArtLabel } },
  { schluessel: 'mappe', vereint: (a, b) => _markeVereinen(a, b, 'sensibel') },
  { schluessel: 'dokumente', vereint: (a, b) => _markeVereinen(a, b, 'sensibel') },
  { schluessel: 'anfragen', id: (e) => e.vorgang ? _stabilJSON([e.vorgang, e.anbieterId || '']) : null },   // dieselbe Anfrage, auf zwei Geräten eingelesen (wie anfrageMerken)
  { schluessel: 'empfaengerkreise', vereint: (a, b) => _circlesUnited(a, b) },
  { schluessel: 'verwalteteDepots', id: (e) => e.depotUUID,
    vereint: (a, b) => _listenVereinen(a, b, ['widersprueche', 'eigeneWiderspruecheSicht', 'eigeneWiderspruecheEntfernt', 'delegationsGeschichte']) },
  { schluessel: 'uebergabeProtokoll', id: (e) => e.kennung, immer: (e) => !!uebergabeAblageLesen(e), vereint: (a, b) => _uebergabeVereinen(a, b) },
  { schluessel: 'eigeneWidersprueche', immer: () => true },
  { schluessel: 'delegationsGeschichte', immer: () => true },
  // Messwerte lassen sich im Kern nicht einzeln löschen; ein Wert nur in einer Fassung ist darum immer ein neuer.
  { schluessel: 'messwerte', id: (e) => _messwertCode(e.code) ? _messwertSchluessel(e) : null,
    zeige: (e) => _messwertCode(e.code) ? _messwertText(e) : '', immer: () => true, vereint: (a, b) => _messwertVereinen(a, b) },
  { schluessel: 'feldDefinitionen', immer: () => true, id: (e) => e.sektorId + '/' + e.feldId },
  { schluessel: 'situationFeldDefinitionen', immer: () => true, id: (e) => e.situationId + '/' + e.feldId },
  { schluessel: 'feldDefinitionenVerwaist', immer: () => true, id: (e) => e.sektorId + '/' + e.feldId },
  { schluessel: 'codeListen', immer: () => true, id: (e) => e.systemId },
  // A revoked template stays revoked, whichever version is chosen.
  { schluessel: 'importierteVorlagen', immer: () => true,
    vereint: (a, b) => { const widerrufen = b.widerrufen || a.widerrufen; return [a, b].map((e) => (!widerrufen || e.widerrufen ? e : Object.assign({}, e, { widerrufen }))); } },
]);
// Tafeln: je Pfad eine Angabe. `kette` nennt die Urheberschafts-Kette der Angabe; mit ihr gilt die Regel von A475 (nur eine Seite → ohne Frage).
const _TAFELN_ZUSAMMENFUEHREN = Object.freeze([
  { schluessel: 'situationen', tiefe: 2, kette: (s, f) => [_sitNs(s), f], feld: (s, f) => situationsFeldDefFuer(s, f) },
  { schluessel: 'feldGueltigkeit', tiefe: 2, kette: (s, f) => [s, _gueltigkeitStempelSchluessel(f)], feld: (s, f) => feldDefFuer(s, f),
    zeige: (w) => periodOfDays([w.von, w.bis].filter(Boolean).map((t) => datumAnzeigen(t) || '')) },
  { schluessel: 'ausdruecklichKeine', tiefe: 2, feld: (s, f) => feldDefFuer(s, f),
    zeige: (w) => satzMit(STRINGS.ausdruecklichKeinePdfZeile, { datum: datumAnzeigen(w.datum) || '' }) },
  { schluessel: 'dokumentOrte', tiefe: 1 },
  { schluessel: 'bereicheVerwaist', tiefe: 2 },
  { schluessel: 'bereichsIdentitaeten', tiefe: 1, still: true },          // Name und Icon eines Bereichs: fehlt er, kommt er dazu
  { schluessel: 'bereicheVerwaistIdentitaet', tiefe: 1, still: true },
]);
/* Nicht verglichen, je mit Grund. Der Zielstand gilt; nichts davon ist eine Angabe, die nur in der anderen Fassung stünde.
   Die Probe verlangt für jeden Schlüssel aus `leeresDepot()` „verglichen“ oder eine Zeile hier mit Grund in der Probe. */
const _ZUSAMMENFUEHREN_AUSGELASSEN = Object.freeze([
  ...VOLLIMPORT_DRAUSSEN_SCHLUESSEL,                       // Eigenschaft oder Zustand DIESER Datei, je Schlüssel dort begründet
  'urheberschaft',                                         // jede Übernahme stempelt neu ('fassungs-merge', U2-ADR-165)
  'codes',                                                 // leere Andockpunkte, der Kern schreibt nur null
  'anschriftVorschlaege',                                  // offener Vorschlag aus einer Angabe, die selbst verglichen wird; fehlt er, ist er erledigt
  'inhaberPersonId',                                       // einmal beim Anlegen gesetzt; die Person selbst steht in menschen
  'sicherungsStand', 'textsprache', 'vorgeschlageneLage',  // Buchführung, Anzeigesprache und Hinweis dieses Geräts
]);
const _zusammenAusgelassen = (k) => _ZUSAMMENFUEHREN_AUSGELASSEN.includes(k) || (k[0] === '_' && !k.startsWith('_migrationSicherung'));
// Eine Marke, die etwas zurückhält („Privat“, „sensibel“): steht sie in einer Fassung, gilt sie danach.
function _markeVereinen(a, b, marke) {
  if (a[marke] !== true && b[marke] !== true) return [a, b];
  return [a, b].map((e) => (e[marke] === true ? e : Object.assign({}, e, { [marke]: true })));
}
/* Innere Listen, die immer aus beiden Fassungen gelten (Widersprüche, Zurückhaltungen, Verlauf). Dieselbe `id` zählt einmal; trägt eine
   Fassung daran mehr (etwa die Spur `entfernt`), gilt die mit der Spur: sie ist der spätere Stand, eine Spur wird nie zurückgenommen. */
function _listenVereinen(a, b, felder) {
  const na = Object.assign({}, a), nb = Object.assign({}, b);
  for (const f of felder) {
    const la = Array.isArray(a[f]) ? a[f] : null, lb = Array.isArray(b[f]) ? b[f] : null;
    if (!la && !lb) continue;
    const m = new Map();
    for (const e of (lb || []).concat(la || [])) {
      const k = _eintragSchluessel(e), da = m.get(k);
      if (!m.has(k) || (e && e.entfernt && !(da && da.entfernt))) m.set(k, e);
    }
    const liste = [...m.values()];
    if (liste.every((e) => e && typeof e.zeitpunkt === 'string')) liste.sort((x, y) => (x.zeitpunkt < y.zeitpunkt ? -1 : x.zeitpunkt > y.zeitpunkt ? 1 : 0));
    na[f] = liste; nb[f] = liste;
  }
  return [na, nb];
}
/* The access of a circle (its compartment) is one block and never a mixture: the material, the identifier its key is bound to, the end date and the
   ground of representation. It does not depend on the question about the circle, nor on which version was opened first; otherwise a removed access
   would come back, or a replaced password would hold again:
     - two different accesses: the one set up later; without a time to tell, the one that has a time, else the target's own;
     - one version has one, the other never had (no identifier): that one;
     - one version has one, the other only the identifier left behind: it was removed there and stays removed.
   The third value says that the two versions differed, so that the app names the circle. Test: tests/fassungen-kreis-zugang-zusammenfuehren.test.js. */
const _circleAccessFields = () => _FACH_MATERIAL_FELDER.concat(_CIRCLE_ACCESS_DETAILS);
function _circlesUnited(a, b) {
  const [na, nb] = _listenVereinen(a, b, ['ausnahmen', 'bereichOhne']);
  const [hasA, hasB] = [a, b].map(_kreisTraegtFachMaterial), since = (k) => (_isText(k.fachSeit) ? k.fachSeit : '');
  if (!hasA && !hasB || (hasA && hasB && _stabilJSON(a.fachSchluessel) === _stabilJSON(b.fachSchluessel))) return [na, nb];
  const fromA = hasA && hasB ? since(a) > since(b) : (hasA ? !b.kennung : !!a.kennung);
  const from = fromA ? a : b;
  for (const k of [na, nb]) {
    for (const f of _circleAccessFields()) { if (f in from) k[f] = from[f]; else delete k[f]; }
    if (Array.isArray(k.bausteine)) k.bausteine = k.bausteine.filter((id) => _kreisBausteinErlaubt(id, k.vertretung));   // the ground allows no more than its scope
  }
  return [na, nb, true];
}
/* Eine Weitergabe in beiden Fassungen: der Lösch-Code bleibt, gleich welche Fassung gewählt wird, ebenso der Vermerk „zurückgenommen“ und
   eine verbrauchte Freigabe (`ausgegebenAm`); sonst gälte eine Freigabe ein zweites Mal. Zwei verschiedene Codes: s. _uebergabeZweiterCode. */
function _uebergabeVereinen(a, b) {
  const aa = uebergabeAblageLesen(a), ab = uebergabeAblageLesen(b);
  let ablage = ab || aa;
  if (aa && ab && aa.loesch === ab.loesch) {
    ablage = Object.assign({}, aa, ab);
    const erg = [aa.ergebnis, ab.ergebnis].includes('zurueckgenommen') ? 'zurueckgenommen' : (ab.ergebnis || aa.ergebnis);
    if (erg) ablage.ergebnis = erg;
  }
  const verbraucht = (a.vereinbarung && a.vereinbarung.ausgegebenAm) || (b.vereinbarung && b.vereinbarung.ausgegebenAm) || null;
  return [a, b].map((e) => {
    const n = Object.assign({}, e);
    if (ablage) n.ablage = ablage;
    if (verbraucht && n.vereinbarung && !n.vereinbarung.ausgegebenAm) n.vereinbarung = Object.assign({}, n.vereinbarung, { ausgegebenAm: verbraucht });
    return n;
  });
}
// Dieselbe Weitergabe trägt zwei verschiedene Lösch-Codes: ein Eintrag hält nur einen, der andere bekommt einen eigenen Eintrag.
function _uebergabeZweiterCode(altListe, neuListe) {
  const lesbar = (l) => (Array.isArray(l) ? l : []).filter((e) => e && uebergabeAblageLesen(e));
  const da = new Set(lesbar(neuListe).map((e) => e.ablage.loesch));
  const imZiel = new Map(lesbar(neuListe).map((e) => [e.kennung, e]));
  return lesbar(altListe).filter((e) => imZiel.has(e.kennung) && !da.has(e.ablage.loesch))
    .map((e) => { const n = tiefKopie(e); n.kennung = uuidV4(); delete n.vereinbarung; return n; });
}
