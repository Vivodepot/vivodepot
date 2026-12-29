
/* Reaktion auf das Ergebnis eines Modul-Einlasses (Einstellungen → Erweiterung) — herausgelöst
   aus dem `onchange`-Handler, weil dieser Teil rein ist (nimmt nur `r`, keine Datei/kein
   FileReader) und darum ohne Browser-Datei-API testbar.
    (29.08.2026, xShare-Beleg): Depot-Pille und Fußzeile blieben nach einem
   IN EIN BEREITS OFFENES DEPOT eingelassenen Sprachmodul auf Deutsch stehen, obwohl STRINGS
   längst aktualisiert war — kein Async-Problem wie beim Vor-Depot-Weg (s.
   vor-depot-konfiguration-spaete-ankunft.test.js), sondern schlicht: `renderTopbar()`/
   `renderFooter()` fehlten hier, `renderSidebar()`/`renderContent()` liefen schon. */
function _moduleEinlassWirken(r) {
  if (r.angenommen) {
    markiereUngespeichert();
    if (typeof ui !== 'undefined' && ui.toast) {
      // B3 (Kette Auftrag 3, Zug 6): angenommen, aber mit Verlust — das ist keine
      // Erfolgsmeldung, sondern eine Meldung mit Zahl.
      // v929: was ein Prüfer aus dem Modul verworfen hat, wird gesagt — in EINER Meldung mit der Zahl, nicht als zweite.
      // Ein Textsatz verwirft Textkennungen; die sind technisch und bleiben aus dem Satz, die Zahl nennt den Verlust.
      const _zahl = r.unvollstaendig ? nachZahl(r.verloreneZuordnungen || 0, STRINGS.moduleEinlassenUnvollstaendigEinzahl, STRINGS.moduleEinlassenUnvollstaendig).replace('{n}', String(r.verloreneZuordnungen || 0)) : '';
      const _verworfenText = (r.typ === 'textsatz') ? '' : importAnzeigeText(importAnzeigeModell('modul', r));
      if (_verworfenText) importAnzeigeZeigen([_zahl, _verworfenText].filter(Boolean).join(' '));
      else if (_zahl) ui.toast(_zahl, 'warn');
      else stillGesichertMelden(STRINGS.moduleEinlassenOk, 'ok');
    }
    // Ein eingelassenes Modul wirkt SOFORT — sonst sähe der Erfolg wie einer aus und wäre keiner.
    /* (29.08.2026, ZWEITER Durchgang, eigener Screenshot-Test): der
       ERSTE Fix (renderTopbar()/renderFooter() ergänzt) reichte nicht — Kopfzeile, Fußzeile,
       Sidebar-Bereichsnamen, Feld-Hinweise UND ein Feld-Label in einem ganz anderen Lesepfad
       (der Ausschluss-Dialog, exportUebersichtModell) blieben ALLE deutsch. Grund: JEDE dieser
       Stellen liest über `textLesen()` → `textsatzSpracheAktiv()` → `data.textsprache` — und
       DIESES Feld hatte im ganzen Kern noch NIE einen Schreiber (U2-ADR-141, offene Frage 1).
       `_textsatzModuleAusDepotAnmelden` befüllt nur die REGISTRY; ohne diese eine Zeile bleibt
       jeder einzelne Konsument korrekt UND trotzdem deutsch, weil er korrekt das (weiterhin
       deutsche) `textsatzSpracheAktiv()` liest — kein Render-Pfad-Fehler, ein fehlender Schalter.
       Genau der Schalter, den `vorDepotKonfigurationAnwenden()` für den Vor-Depot-Weg längst
       setzt (`_vorDepotSpracheAktiv`, „letztes Modul gewinnt") — hier derselbe Griff für den
       In-Depot-Weg, EIN Schreiber statt eines Nachtrags je Render-Funktion. */
    try {
      if (r.typ === 'textsatz' && typeof r.kennung === 'string' && r.kennung && data) data.textsprache = r.kennung;
    } catch (e) { /* Aktivierung ist Komfort, das Modul bleibt trotzdem im Depot */ }
    _moduleWirkenLassen();
    /* ZWEITER FUND IM SELBEN DURCHGANG: das offene Einstellungen-MODAL selbst blieb auf dem
       Stand VOR dem Einlass — der Ungeprüft-Hinweis (`einstellungenHTML()`s Modul-Abschnitt)
       erschien erst nach Schließen und erneutem Öffnen. `flowEinstellungen()` baut den
       Modal-Körper neu auf UND verdrahtet neu (inkl. eines frischen Datei-Inputs) — derselbe
       Weg, den ein Schließen-und-wieder-Öffnen genommen hätte, nur ohne den Umweg. */
    flowEinstellungen();
  } else if (typeof ui !== 'undefined' && ui.toast) {
    // F5: „app-zu-alt" ist der eine Grund, den die Bürgerin verstehen und beheben kann —
    // er bekommt darum einen eigenen Satz mit beiden Zahlen statt des technischen Tokens.
    const text = (r.grund === 'app-zu-alt')
      ? STRINGS.moduleEinlassenZuAlt.replace('{verlangt}', String(r.verlangtAppVersion))
                                    .replace('{vorhanden}', String(r.appVersion))
      : STRINGS.moduleEinlassenFehler.replace('{grund}', () => pruefGrundText(r.grund) || '—');
    ui.toast(text, 'warn');
  }
}
/* Nach einem Einlass oder einer Wahl: alle Register neu aus dem Depot anmelden und die Anzeige nachziehen. Ein
   eingelassenes oder gewähltes Modul wirkt SOFORT — sonst sähe der Erfolg wie einer aus und wäre keiner. */
function _moduleWirkenLassen() {
  try { _textsatzModuleAusDepotAnmelden(data); textsatzNeuAnwenden(); } catch (e) { /* Anzeige ist Komfort */ }
  try { _rechtsraumModuleAusDepotAnmelden(data); } catch (e) { /* dito */ }
  try { _stellensatzModuleAusDepotAnmelden(data); } catch (e) { /* dito */ }
  try { _institutionsArtenAusDepotAnmelden(data); } catch (e) { /* dito */ }
  try { _blattformatModuleAusDepotAnmelden(data); } catch (e) { /* dito */ }
  try { _bedingungskatalogModuleAusDepotAnmelden(data); } catch (e) { /* dito */ }
  try { _bereichsModuleAusDepotAnmelden(data); } catch (e) { /* dito */ }
  _bereicheVerwaisteRetten(data, _upgradeKeep);   // what was kept when the extension went comes back at once, not at the next opening (U2-ADR-168)
  try { _situationsModuleAusDepotAnmelden(data); } catch (e) { /* dito — U2-ADR-246 */ }
  try { _angehoerigenVorlagenAusDepotAnmelden(data); } catch (e) { /* dito — U2-ADR-435 */ }
  try { _wizardsModuleAusDepotAnmelden(data); } catch (e) { /* dito — U2-ADR-250 */ }
  try { _ereignisAchseModuleAusDepotAnmelden(data); } catch (e) { /* dito — U2-ADR-251 */ }
  // U2-ADR-182 Task 4: schließt dieselbe Lücke wie beim Vor-Depot-Weg — ein normal ins
  // Depot eingelassenes Branding-Modul wirkte bislang NIE als CSS (brandingModulPruefen
  // validierte, niemand wendete an). Derselbe Anwendungsort (brandingAnwenden), keine
  // zweite Funktion für den Depot-Fall.
  // „White Label bis ins PDF" (10.09.2026): derselbe Ab-Werk-Rückfall wie am
  // Vor-Depot-Weg (_letztesBrandingOderAbWerk) — ohne ihn hätte JEDES Docken eines beliebigen
  // ANDEREN Moduls (Fall 1, dieser Andockweg) das CSS eines White-Label-Produkts auf den
  // nativen Look zurückgesetzt, sobald das geöffnete Depot selbst kein Branding-Modul trägt.
  try {
    const letztesBranding = _letztesBrandingOderAbWerk(_depotModuleWirksam(data.brandingModule, 'brandingModule'));
    brandingAnwenden(letztesBranding);
    _markeAnzeigeAnwenden(letztesBranding);
  } catch (e) { /* dito */ }
  // C3 Zug 2 (07.09.2026) — derselbe Anwendungsort, dieselbe "letztes gewinnt"-Regel wie beim
  // Branding zwei Zeilen darüber, keine zweite Funktion für den Depot-Fall.
  try {
    const _erscheinungWirksam = _depotModuleWirksam(data.erscheinungsModule, 'erscheinungsModule');
    const letzteErscheinung = _erscheinungWirksam.length ? _erscheinungWirksam[_erscheinungWirksam.length - 1] : null;
    erscheinungAnwenden(letzteErscheinung);
  } catch (e) { /* dito */ }
  /* Nachtrag 23.08.2026 (Auftrag „Ein Pro-Modul zum Ansehen, Einlassen und Ausprobieren",
     Zug 1 — echter Browser-Durchgang gefunden): ein neu eingelassener BEREICH erscheint
     nur in der Sidebar, nicht in `#content` — `renderContent()` allein liess ihn bis zur
     nächsten, unabhängigen Navigation unsichtbar. Derselbe Grund, aus dem `subKontextBetreten`
     & Co. (s. u.) immer BEIDE rufen. */
  renderSidebar();
  renderContent();
  // s. o.: Depot-Pille (Kopfzeile) UND Fußzeile tragen ebenfalls Textsatz-Werte
  // (depotPilleEigen, fussHaftung u. a.) — ohne diese beiden blieben sie bis zur nächsten
  // Moduswechsel-/Boot-Gelegenheit auf dem alten Stand hängen.
  renderTopbar();
  staleBandAktualisieren();
}

function flowEinstellungen() {
  ui.modal({
    titel: STRINGS.einstTitel,
    koerperHTML: einstellungenHTML(),
    primaerLabel: STRINGS.btnSchliessen,
    onPrimaer: (schliessen) => schliessen(),
    ohneAbbrechen: true, wendetLiveAn: true,
  });
  verdrahteEinstellungen();   // Schalter nach dem (synchronen) Render verdrahten
}

// U2-ADR-171 (25.08.2026) — fünf feste Themen-Cluster für die EINTRAGEN-Liste, kollabierbar.
// Anlass: ein angedocktes Pro-Modul machte aus den zwölf eingebauten Bereichen einen 13.,
// gleich gewichteten Flach-Eintrag — "überwältigend, nicht ruhig" (Screenshot-Befund). Jede
// `bereicheAlle()`-id, die zu KEINEM der fünf festen Cluster gehört (angedockte Pro-Module,
// auch künftige), fällt automatisch in den Auffang-Cluster 'module' — kein manuelles
// Nachpflegen bei jedem neuen Modul (verworfene Alternative, s. ADR).
// Korrektur 26.08.2026 (Klick-Dummy-Feedback): persoenliches gehört zu ich-mensch,
// nicht zu alltag — "Persönliches" fühlt sich wie eine Facette der eigenen Identität an, nicht
// wie Alltagsorganisation (Mobilität/Wohnen). Weicht vom ursprünglichen U2-ADR-171-Stand ab, s.
// Nachtrag im ADR-Dokument.
// „Bereichsschnitt und Unterzeilen" (09.09.2026, Vorlage
// navigations-unterzeilen-entwurf-2026-09-09.md, entschieden): `krisenvorsorge`
// und `sozialversicherung` hängen um. `krisenvorsorge` → `alltag` (Vorräte/Notfallplan stehen zu Hause, neben
// Wohnen und Mobilität). `sozialversicherung` → `gesundheit-krisen` (18 der 22 Felder
// sind Pflegekasse/Pflegegrad/-dienst/-heim/GdB/Schwerbehindertenausweis — derselbe
// Gegenstand wie Gesundheit, nicht wie Geld). Die Cluster-BEZEICHNER bleiben unverändert
// (`ich-mensch`/`geld-absicherung`/`gesundheit-krisen` sind interne Kennungen, keine
// Oberfläche, s. `gruppeModule`-Präzedenzfall oben) — nur `bereichClusterTitel()` und die
// Zuordnung selbst ändern sich.
//
// DIE KENNUNGEN SIND SEIT 09.09.2026 NICHT MEHR DECKUNGSGLEICH MIT IHREM INHALT (
// nach Prüfung des obigen Umhängens — Ungleichgewicht bewusst mitgetragen, nicht übersehen):
//   ich-mensch        zeigt „Zur Person"                 (Inhalt unverändert)
//   geld-absicherung  zeigt „Geld & Recht"               — sozialversicherung ist RAUS
//   gesundheit-krisen zeigt „Gesundheit & Absicherung"   — krisenvorsorge RAUS, sozialversicherung REIN
// Bewusst NICHT umbenannt (interne Kennungen, keine Oberfläche, Risiko am 09.09. abends
// unverhältnismäßig) — aber die Abweichung darf nicht stumm sein: wer nach dem Anzeigetext
// sucht, findet die Kennung sonst nicht, und `gesundheit-krisen` zu grepen findet eine
// Gruppe ohne Krise darin.
// Die Zuordnung (bis 23.12.2026 BEREICH_CLUSTER_ZUORDNUNG) steht im Inhalts-Modul `bereich-ablauf` unter `cluster`.
// BEREICH_CLUSTER_REIHENFOLGE steht jetzt vor bereichsModulPruefen (s. dort) — TDZ-Fund 17.09.2026.
function bereichClusterTitel(cluster, rueckfall) {
  if (BEREICH_CLUSTER_REIHENFOLGE.indexOf(cluster) < 0) {
    let t = null;
    try { t = textLesen('cluster:' + cluster + '.label'); } catch (_) { t = null; }
    if (typeof t === 'string' && t.trim()) return escapeHTML(t);
    return escapeHTML(rueckfall || cluster);
  }
  const group = (_BEREICH_ABLAUF.groups || []).find((g) => g.id === cluster);
  return group ? STRINGS[group.satz] : STRINGS.gruppeModule;
}
// Gruppiert `bereicheAlle()` nach Cluster, REIHENFOLGE-TREU (BEREICH_CLUSTER_REIHENFOLGE),
// unbekannte ids in 'module'. Reine Funktion — kein DOM-Zugriff, einzeln testbar.
/* DER CLUSTER KOMMT AUS DEM BEREICH (17.09.2026, Rückmeldung zu Pro v718: eine einzige Gruppe
   „Bereiche", sechsmal dasselbe Ordner-Icon). Die dreizehn eingebauten Bereiche stehen in der
   festen Tabelle; ein Bereich aus einem Modul oder Bereichsersatz bringt `cluster` und
   `clusterTitel` selbst mit — sonst bräuchte jedes neue Produkt eine Zeile im Kern. Die
   Überschrift liest den Textsatz (`cluster:<id>.label`), dann den mitgebrachten Titel.
   Reihenfolge: die eingebauten Cluster, dann die mitgebrachten in der Reihenfolge ihres ersten
   Bereichs, zuletzt das Auffangbecken. */
// _BEREICH_CLUSTER_FORM steht jetzt vor bereichsModulPruefen (s. dort) — TDZ-Fund 17.09.2026.
function _bereichClusterPruefen(roh) {
  if (!roh || typeof roh.cluster !== 'string' || !_BEREICH_CLUSTER_FORM.test(roh.cluster)) return null;
  if (BEREICH_CLUSTER_REIHENFOLGE.indexOf(roh.cluster) >= 0) return { cluster: roh.cluster, clusterTitel: null, clusterRang: null };
  const titel = (typeof roh.clusterTitel === 'string' && roh.clusterTitel.trim()) ? roh.clusterTitel.trim() : null;
  /* Fund 18.09.2026 (Bericht vom 17.09.2026, Z. 32-38 und nochmal Z. 68 — zweimal
     gemessene/bestätigte Navigations-Vorgabe): die
     Cluster-Reihenfolge in Pro ist ENTSCHIEDEN, der Code hielt sie vorher nicht — `mitgebracht`
     (s. bereicheNachCluster) wuchs in der Reihenfolge des JEWEILS ERSTEN Bereichs, und die kam
     wiederum aus der alphabetischen Datei-Reihenfolge in BEREICH_TEMPLATE_PFADE_PRO_6
     (tools/lib/vier-produkte.js) — ein Dateinamen-Zufall, keine Absicht.
     BEWUSST KEIN Kern-Wissen über Pro (weder Name noch feste Liste): der Rang kommt, wie
     cluster/clusterTitel selbst, aus dem MODUL — der Kern kennt nur das generische Feld
     `clusterRang` (Zahl, kleiner zuerst), keinen einzigen Cluster-Namen. Fehlt der Rang,
     bleibt es bei der bisherigen Reihenfolge (erster Bereich zuerst) — kein Absturz, keine
     Pflichtangabe. */
  const rang = (typeof roh.clusterRang === 'number' && Number.isFinite(roh.clusterRang)) ? roh.clusterRang : null;
  return { cluster: roh.cluster, clusterTitel: titel, clusterRang: rang };
}
function bereicheNachCluster() {
  const nach = {};
  const mitgebracht = [];
  const titelMitgebracht = {};
  const rangMitgebracht = {};
  for (const s of bereicheAlle()) {
    let c = _eigenerWert(_BEREICH_ABLAUF.cluster || {}, s.id);
    if (BEREICH_CLUSTER_REIHENFOLGE.indexOf(c) < 0) {   // no group, or one the module does not list: the area never disappears
      const eigen = _bereichClusterPruefen(s);
      c = eigen ? eigen.cluster : 'module';
      if (eigen && BEREICH_CLUSTER_REIHENFOLGE.indexOf(c) < 0 && mitgebracht.indexOf(c) < 0) mitgebracht.push(c);
      if (eigen && eigen.clusterTitel && !titelMitgebracht[c]) titelMitgebracht[c] = eigen.clusterTitel;
      /* Fund 18.09.2026 (s. Kommentar an _bereichClusterPruefen): der Rang gilt dem CLUSTER, aber
         jeder BEREICH darin kann ihn tragen — mehrere Bereiche desselben Clusters mit
         VERSCHIEDENEN Rängen sind ein Fehler, kein Fall für „der erste gewinnt" (das wäre
         derselbe Zufall wie vorher, nur schwerer zu finden, weil er jetzt aussieht wie Absicht).
         Ein Rang genügt für den ganzen Cluster — die übrigen Bereiche brauchen ihn nicht zu
         wiederholen, dürfen ihn aber, solange er zum bereits gesehenen passt. */
      if (eigen && eigen.clusterRang !== null) {
        if (Object.prototype.hasOwnProperty.call(rangMitgebracht, c) && rangMitgebracht[c] !== eigen.clusterRang) {
          throw new Error('cluster-rang-widerspruch: ' + c + ' (' + rangMitgebracht[c] + ' / ' + eigen.clusterRang + ')');
        }
        rangMitgebracht[c] = eigen.clusterRang;
      }
    }
    (nach[c] ||= []).push(s);
  }
  // Bekannte Ränge zuerst (aufsteigend), Cluster ohne Rang danach in der Reihenfolge ihres ersten
  // Bereichs (stabile Sortierung, ECMA-262) — unverändertes Verhalten, solange niemand einen Rang
  // mitbringt.
  mitgebracht.sort((a, b) => {
    const ra = Object.prototype.hasOwnProperty.call(rangMitgebracht, a) ? rangMitgebracht[a] : null;
    const rb = Object.prototype.hasOwnProperty.call(rangMitgebracht, b) ? rangMitgebracht[b] : null;
    if (ra === null && rb === null) return 0;
    if (ra === null) return 1;
    if (rb === null) return -1;
    return ra - rb;
  });
  const reihenfolge = BEREICH_CLUSTER_REIHENFOLGE.filter((c) => c !== 'module').concat(mitgebracht, ['module']);
  return reihenfolge
    .map((c) => ({ cluster: c, titel: bereichClusterTitel(c, titelMitgebracht[c]), bereiche: nach[c] || [] }))
    .filter((g) => g.bereiche.length > 0);
}

/* NICHT ÜBERSETZTE BEREICHE UND SITUATIONEN — AUSBLENDEN, NIE VERLIEREN (19.09.2026, U2-ADR-423).
   In einer Sprache, die nur teilweise übersetzt ist, verschwindet ein Bereich oder eine Situation aus den Wegen, auf denen man ihn ANWÄHLT
   (Navigation, Karten, Anlass-Kacheln, Suche), wenn seine BEZEICHNUNGEN nicht alle übersetzt sind UND nichts darin steht. Steht etwas darin, bleibt er
   sichtbar (mit Rückfall und Hinweis). Der Umschalter „Nicht übersetzte Bereiche zeigen" macht ihn wieder erreichbar. Export, Herausgabe, Notfall und
   Zusammenstellungen lesen weiter `bereicheAlle()`; hier wird nichts gelöscht. Hinweise und Beispiele zählen nicht (sie fallen zurück).
   „Übersetzt" wird bei jedem Zeichnen aus den Texten der aktiven Sprache gerechnet, nichts wird gespeichert. Deutsch und Englisch sind immer übersetzt. */
let _nichtUebersetzteZeigen = false;
let _bezeichnungenJePraefixCache = null;
function _kennungPraefix(k) { const m = /^(situation:[^.#\/]+|[^.#\/:]+)/.exec(k); return m ? m[1] : k; }
function _bezeichnungenJePraefix() {
  if (_bezeichnungenJePraefixCache) return _bezeichnungenJePraefixCache;
  const je = Object.create(null);
  for (const k of Object.keys(_sprachBasis())) {
    if (k.startsWith('strings:') || /\.(hint|beispiel)$/.test(k)) continue;
    // Name und Unterzeile eines EINGEBAUTEN Bereichs kann nur ein geprüftes Modul setzen (`_eingebauteBereichsBeschriftungVerwerfen`): sie gehören nicht in die Forderung.
    const art = _BEREICH_ARTEN_OHNE_MODUL.find((a) => k.endsWith('.' + a));
    if (art && BEREICH_IDS_EINGEBAUT.indexOf(k.slice(0, -(art.length + 1))) >= 0) continue;
    (je[_kennungPraefix(k)] || (je[_kennungPraefix(k)] = [])).push(k);
  }
  _bezeichnungenJePraefixCache = je;
  return je;
}
function _praefixUebersetzt(praefix) {
  const sprache = textsatzSpracheAktiv();
  if (_spracheMitgeliefert(sprache)) return true;
  const noetig = _bezeichnungenJePraefix()[praefix];
  if (!noetig) return true;   // ein Bereich, den das Modul selbst mitbringt, hat keinen Kern-Text: nichts zu übersetzen
  return noetig.every((k) => textLesen(k) !== null);
}
function nichtUebersetzteZeigenSetzen(an) { _nichtUebersetzteZeigen = !!an; }
function bereichUebersetzt(id) { return _praefixUebersetzt(id); }
function situationUebersetzt(id) { return _praefixUebersetzt('situation:' + id); }
function _bereichSichtbarInAuswahl(s) {
  if (_nichtUebersetzteZeigen || bereichUebersetzt(s.id)) return true;
  return sektorHatDaten(s, (data && data.sektoren && data.sektoren[s.id]) || {});
}
function _situationSichtbarInAuswahl(id) {
  if (_nichtUebersetzteZeigen || situationUebersetzt(id)) return true;
  const m = situationModell(id);   // die Zeilen stehen immer da; Inhalt heißt: mindestens ein Wert ist eingetragen
  return !!(m && m.bloecke && m.bloecke.some((b) => b.zeilen.some((z) => z.wert && z.wert !== STRINGS.leerZustand)));
}
/* Die Bereichsliste der Anwahl-Wege: wie bereicheNachCluster(), ohne die ausgeblendeten. */
function bereicheNachClusterSichtbar() {
  return bereicheNachCluster()
    .map((g) => Object.assign({}, g, { bereiche: g.bereiche.filter(_bereichSichtbarInAuswahl) }))
    .filter((g) => g.bereiche.length > 0);
}
function _nichtUebersetztesAusgeblendet() {
  return bereicheAlle().some((s) => !bereichUebersetzt(s.id) && !sektorHatDaten(s, (data && data.sektoren && data.sektoren[s.id]) || {}));
}

// U2-ADR-174 Teilprojekt 2 — Karten-Raster-Renderer für den Eintragen-Tab (Task 2 des Umsetzungsplans).
// Gibt dieselben fünf Cluster wie renderSidebar() als .bereich-karte-Kacheln statt Listenzeilen aus.
// Reine Render-Funktion, verdrahtet über renderEintragenUebersicht() (Task 4, direkt darunter).
function renderEintragenKartenraster() {
  let html = '';
  for (const gruppe of bereicheNachClusterSichtbar()) {
    html += '<div class="gruppe-titel-karten">' + gruppe.titel + '</div>';
    html += '<div class="karten-raster">';
    for (const s of gruppe.bereiche) {
      html += '<button type="button" class="bereich-karte" data-sektor="' + escapeAttr(s.id) + '">' +
        '<span class="bereich-karte-icon">' + icon(s.icon) + '</span>' +
        '<span class="bereich-karte-titel">' + escapeHTML(s.label) + '</span>' +
        '</button>';
    }
    html += '</div>';
  }
  return html;
}

// U2-ADR-174 Teilprojekt 2, Task 4 — Eintragen-Übersicht: Dispatch-Ziel für aktiveAnsicht === 'kartenraster'.
// Wie jeder andere Zweig in renderContentInner() (z.B. renderVerwalteteDepots()) baut die Zielfunktion
// ihr HTML und verdrahtet ihre eigenen Klicks selbst — der Dispatcher bleibt eine Einzeiler-Delegation.
/* Übersicht nach dem Desktop-Dummy (Umbau U-3, 17.11.2026): Titel mit Unterzeile, „Wartet auf Sie“ (offene Anfragen), Anlässe,
   „Zuletzt geändert“ mit Herkunft und die Notfall-Karte; darunter wie bisher die Bereiche. Ohne Zahlen der Angaben und ohne
   Fortschritt an den Anlässen (U2-ADR-097 12(c)). Probe: tests/umbau-uebersicht-seite.test.js. */
function uebersichtOffeneAnfragen(jetzt) {
  return anfragenListe().filter((a) => a && anfrageZustand(a, jetzt) === 'offen');
}
/* Die zuletzt geänderten Angaben: je Feld der letzte Stempel, die jüngsten zuerst. */
function uebersichtZuletztGeaendert(max) {
  const u = (data && data.urheberschaft) || {};
  const aus = [];
  for (const sektorId of Object.keys(u)) {
    const sek = _sektorAusKatalog(sektorId);   // der vorgesehene Leser (Katalog), nicht der Anzeige-Index direkt
    if (!sek || !u[sektorId]) continue;
    for (const feldId of Object.keys(u[sektorId])) {
      const st = _letzterStempel(sektorId, feldId);
      const feld = feldDefFuer(sektorId, feldId);
      if (!st || !feld || !st.zeitpunkt) continue;
      aus.push({ sektorId, feldId, stempel: st, feldLabel: feldAusgabeBeschriftung(feld) || feld.label, bereichLabel: sek.label });
    }
  }
  aus.sort((a, b) => String(b.stempel.zeitpunkt).localeCompare(String(a.stempel.zeitpunkt)));
  return aus.slice(0, max);
}
/* Herkunft einer Zeile: „eingelesen von <Stelle>“ oder „von <Name>“; dieselben Texte wie an der Angabe. Eine eigene Angabe trägt
   keinen Herkunftssatz (A2: eigene Angaben ohne Zeichen, Eingelesenes mit Zeichen und Stelle). */
/* Die Stelle hinter einer eingelesenen Angabe, ohne den Namen des Einlesewegs (Bildabgleich 375, M26): der Stempel trägt in
   `quelle` das Label des Wegs, bei bekannter Quelle „<Weg> · <Stelle>“. Der Weg ist keine Stelle; bleibt nichts übrig, ist die
   Stelle leer und die Zeile sagt nur „eingelesen“. Probe: tests/umbau-einlesen-seite.test.js [M26·Stelle]. */
function einleseStelleAusQuelle(quelle) {
  const q = String(quelle || '').trim();
  if (!q) return '';
  const wege = new Set();
  for (const d of formatListe('import')) { try { for (const w of [d.quelle, d.label]) if (typeof w === 'string' && w.trim()) wege.add(w.trim()); } catch (_) { /* Label noch ohne Textsatz */ } }
  const teile = q.split(' · ');
  if (teile.length > 1 && wege.has(teile[0].trim())) return teile.slice(1).join(' · ').trim();
  return wege.has(q) ? '' : q;
}
function uebersichtHerkunft(st) {
  if (st.eingabeArt === 'import') {
    const stelle = (st.bestaetigtVon && st.bestaetigtVon.anbieterName) || einleseStelleAusQuelle(st.quelle);
    return { text: stelle ? satzMit(STRINGS.urheberEingelesenVon, { stelle }) : STRINGS.urheberEingelesen, wer: stelle };
  }
  const name = stempelName(st);
  if (st.eigenschaft === 'selbst' || !name || name === aktuellerAnkerName()) return { text: '', wer: aktuellerAnkerName() };
  return { text: satzMit(STRINGS.urheberVon, { name }), wer: name };
}
