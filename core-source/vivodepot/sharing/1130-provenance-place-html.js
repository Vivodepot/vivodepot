/* Der Herkunftsort (U2-ADR-400): EIN Ort trägt die Herkunft, `data-herkunftsort` ist sein stabiler Anker für tools/herkunftsort-pruefen.js — nicht
   umbenennen, ohne die Probe nachzuziehen. Er stand in den Einstellungen und steht seit dem Umzug hier. Die Zeile „Bereitgestellt mit“ nimmt der
   Schalter im signierten Branding v2 (`_herkunftHinweisAppAus`, U2-ADR-473 W2) mit; sie wird vorab gebaut, weil der Block selbst keine Aufrufe trägt. */
function herkunftsortHTML() {
  const powered = _herkunftHinweisAppAus() ? ''
    : '<p class="herkunft-powered" data-herkunft-hinweis="app">' + escapeHTML(_herkunftsortAusgabe('herkunftPoweredBy', STRINGS.herkunftPoweredBy)) + '</p>';
  return '<div class="herkunftsort" data-herkunftsort="1">' +
    powered +
    '<p class="einst-anbieter">' + escapeHTML(STRINGS.einstAnbieter) + '</p>' +
    '<p class="einst-zeile"><a href="' + escapeHTML('mailto:' + STRINGS.fussKontakt) + '">' + escapeHTML(STRINGS.fussKontakt) + '</a></p>' +
    '<p class="herkunft-lizenz">' + escapeHTML(_herkunftsortAusgabe('herkunftLizenzhinweis', STRINGS.herkunftLizenzhinweis)) + '</p>' +
    (HERKUNFT_LINK ? '<p class="einst-zeile"><a class="herkunft-impressum-link" href="' + escapeHTML(HERKUNFT_LINK) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(STRINGS.herkunftImpressumLink) + '</a></p>' : '') +
    (DATENSCHUTZ_LINK ? '<p class="einst-zeile"><a class="herkunft-datenschutz-link" href="' + escapeHTML(_eigenerWert(DATENSCHUTZ_LINK, textsatzSpracheAktiv()) || Object.values(DATENSCHUTZ_LINK)[0]) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(STRINGS.herkunftDatenschutzLink) + '</a></p>' : '') +
    '</div>';
}
/* STANDARDS-SEITE:BEGIN — ERZEUGT aus tools/standards-register (node tools/standards-seite-erzeugen.js), nicht von Hand ändern. */
/* Je Standard: Kennung, Name, Herausgeber, Fassung, Richtung, Wege (Kennungen aus formatListe('export') und
   formatListe('import')); je Nachweis: Kennung, Datum, Schlüssel des Satzes im Textsatz; je Richtung der Schlüssel ihres Worts. Die Tabellen stehen im Inhalts-Modul
   standards-seite. Die Seite: _ueberStandardsHTML, _ueberNachweiseHTML. */
const _STANDARDS_SEITE_MODUL = _tiefEingefroren(inhaltAusModul('standards-seite', 'objekt'));
const STANDARDS_SEITE = _STANDARDS_SEITE_MODUL.standards || Object.freeze([]);
const NACHWEISE_SEITE = _STANDARDS_SEITE_MODUL.nachweise || Object.freeze([]);
const STANDARDS_DIRECTIONS = _STANDARDS_SEITE_MODUL.directions || Object.freeze({});
/* STANDARDS-SEITE:END */
/* Standards und Vereinbarungen (U-ST, 16.11.2026): die Standards kommen aus dem Block STANDARDS_SEITE, den tools/standards-seite-erzeugen.js aus
   tools/standards-register schreibt; ein neuer Eintrag im Register erscheint hier ohne Änderung am Code. Gestaltet mit den Bausteinen der
   Regal-Zeilen und Listen-Einträge, also nach dem Erscheinungsbild und der Marke. Einleitung, Verschlüsselung und Bedingung bleiben im
   Wortlaut der Rechtsprüfung vom 01.11.2026 (Fassung 3); der Markenname steht dort als {marke}. Probe: tests/standards-seite-erzeugt.test.js. */
function _ueberStandardKarteHTML(e) {
  const formatLabel = (f) => (f && f.label ? String(f.label) : '');
  const wege = [...new Set(e.export.map((w) => formatLabel(exportFormatFuerId(w))).concat(e.import.map((w) => formatLabel(importFormatFuerId(w)))).filter(Boolean))];
  const richtung = e.richtung.map((r) => STRINGS[_eigenerWert(STANDARDS_DIRECTIONS, r)]).filter(Boolean).join(' · ');
  // `{marke}` im Register (eigene Formate) wird hier zur aktiven Marke, damit eine Partnermarke nie den Herstellernamen zeigt.
  const name = _markePlatzhalterAufloesen(e.name);
  const unterzeile = [_markePlatzhalterAufloesen(e.herausgeber)].concat(wege).filter(Boolean).join(' · ');
  return '<div class="regal-karte" data-standard="' + escapeAttr(e.id) + '"><div class="regal-karte-titel"><span class="liste-eintrag-feld">' +
    '<span class="liste-eintrag-wert">' + escapeHTML(e.fassung ? name + ' · ' + e.fassung : name) + '</span>' +
    '<span class="liste-eintrag-label">' + escapeHTML(unterzeile) + '</span></span></div>' +
    '<div class="regal-karte-meta">' + escapeHTML(richtung) + '</div></div>';
}
function _ueberStandardsHTML() {
  let html = '<p>' + escapeHTML(STRINGS.ueberStdEinleitung) + '</p><div class="regal-karten">';
  for (const e of STANDARDS_SEITE) html += _ueberStandardKarteHTML(e);
  html += '</div><p>' + escapeHTML(STRINGS.ueberStdVerschluesselung) + '</p><p>' + escapeHTML(STRINGS.ueberStdBedingung) + '</p>';
  return html;
}
/* Nachweise (29.11.2026): Labels und Urkunden aus dem Block NACHWEISE_SEITE (tools/nachweise-register, erzeugt von
   tools/standards-seite-erzeugen.js). Je Nachweis ein Absatz mit seinem Satz aus dem Textsatz, in der aktiven Sprache (der Schlüssel
   ist im Register geprüft, tools/standards-seite-erzeugen.js nachweisFehler). Der Satz nennt die Urheberin über {marke}, nie als Klartext im Sprachmodul; er steht nur unter der
   eigenen Marke (eigeneMarke), unter einer Partnermarke entfällt der Abschnitt. Ohne Nachweis entfällt er auch. Logos nur als Text, kein Bild. */
function _ueberNachweiseHTML() {
  return NACHWEISE_SEITE.map((n) => textElement('p', 'data-nachweis="' + escapeAttr(n.id) + '"', String(STRINGS[n.text] || ''))).join('');
}
/* Der Inhalt der Seite, ohne Kopf: im Inhaltsbereich (renderUeberHinweise) und vor dem Depot (ueberHinweiseVorDepotZeigen) derselbe. */
function _ueberHinweiseAbschnitteHTML() {
  const eigeneMarke = _markeIstEingebaut(_markeName());
  const kontakt = _markeKontakt();
  const zeile = (label, wertHtml) => '<div class="einst-zeile"><span class="einst-label">' + escapeHTML(label) + '</span><span class="einst-wert">' + wertHtml + '</span></div>';
  const aktualisierungen = _markeAktualisierungen();
  // Eine eigene Kontakt-Sektion nur dann, wenn die Adresse eine andere ist als die im Herkunftsort (Partnermarke mit eigener Adresse).
  const kontaktAbschnitt = (kontakt && kontakt !== STRINGS.fussKontakt)
    ? _ueberAbschnittHTML('ueber-kontakt', STRINGS.ueberKontaktTitel, '<p class="einst-zeile"><a href="' + escapeHTML('mailto:' + kontakt) + '">' + escapeHTML(kontakt) + '</a></p>')
    : '';
  // Quellcode (U2-ADR-260, Nachtrag 30.10.2026): Link auf QUELLCODE_LINK; unter einer Partnermarke bleibt die Aussage als Text (Vivodepot nur am Herkunftsort).
  const quellcode = eigeneMarke && QUELLCODE_LINK
    ? '<a class="ueber-quellcode" href="' + escapeHTML(QUELLCODE_LINK) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(STRINGS.fussQuellcode) + '</a>'
    : textElement('span', 'class="ueber-quellcode"', STRINGS.fussQuellcode);
  // Pflichthinweise der Codelisten mit lizenzSichtbar, 04.10.2026: sichtbar und wörtlich, in der Sprache des Lizenzgebers.
  // Probe: tests/fremdquellen-hinweis-sichtbar.test.js.
  // Die Sprache steht bei der Liste oder im Prüfmodul (WCAG 3.1.2); ohne Angabe fehlt das Attribut.
  const sprachAttribut = (sprache) => (typeof sprache === 'string' && sprache ? ' lang="' + escapeAttr(sprache) + '"' : '');
  const fremdquellen = Object.values(CODE_LISTEN).filter((l) => l.lizenzSichtbar && l.lizenz)
    .map((l) => '<p class="einst-hint herkunft-fremdquelle"' + sprachAttribut(l.lizenzSprache) + ' data-fremdquelle="' + escapeHTML(l.systemId) + '">' + escapeHTML(l.lizenz) + '</p>').join('')
    // Prüfmodule mit Lizenzhinweis (13.12.2026, etwa die Einheitentabelle): der Hinweis steht im Modul, wörtlich, mit der Adresse der Lizenz.
    + pruefmoduleMitLizenz()
      .map((m) => '<p class="einst-hint herkunft-fremdquelle"' + sprachAttribut(m.lizenz.sprache) + ' data-fremdquelle="' + escapeHTML(String(m.kennung || '')) + '">' + escapeHTML(m.lizenz.hinweis) + '</p>').join('');
  return _ueberAbschnittHTML('ueber-herausgeberin', STRINGS.ueberHerausgeberTitel, herkunftsortHTML()) +
    kontaktAbschnitt +
    _ueberAbschnittHTML('ueber-lizenz', STRINGS.einstLizenz,
      textElement('p', 'class="ueber-lizenz"', STRINGS.fussLizenz) +
      '<p class="einst-hint">' + escapeHTML(STRINGS.ueberLizenzVolltext) + '</p>' + fremdquellen) +
    _ueberAbschnittHTML('ueber-quellcode', STRINGS.ueberQuellcodeTitel, '<p>' + quellcode + '</p>') +
    // F2 (30.07.2026): die vorlesbare Support-Kennung, „Oma Erna muss es finden“: Version (mit der Build-Nummer, SCHALEN_STAND ohne „v“) und Stand, rein
    // lokal aus BUILD_VERSION/BUILD_DATUM/SCHALEN_STAND (kein Abruf, auch offline und unter file://). Die Prüfsumme steht nicht in der Datei (sie kann ihren
    // eigenen Hash nicht tragen), sondern je Fassung in SECURITY.md (Befund BUILD-SHA256-LEERVERSPRECHEN, 10.10.2026); die Seite nennt den Ort. Nur unter der
    // eigenen Marke: das Register der Fassungen kennt die vier Vivodepot-Produkte, ein Partnerprodukt hat andere Bytes.
    _ueberAbschnittHTML('ueber-fassung', STRINGS.ueberFassungTitel,
      zeile(STRINGS.fussVersionLabel, '<span class="ueber-version">' + escapeHTML(fassungAnzeige()) + '</span>') +
      zeile(STRINGS.fussStandLabel, '<span class="ueber-stand">' + escapeHTML(datumAnzeigen(BUILD_DATUM) || BUILD_DATUM) + '</span>') +   // Formatstelle (U2-ADR-484): die Form der Sprachregel
      (eigeneMarke ? zeile(STRINGS.fussHashLabel, '<span class="ueber-pruefsumme">' + escapeHTML(STRINGS.fussPruefsummeOrt) + '</span>') : '') +
      // Die Aktualisierungs-Adresse kommt aus der Marke (White Label bringt den eigenen Bezugs-Link); ohne Adresse der Marke gibt es keinen Link.
      (aktualisierungen ? zeile(STRINGS.fussAktualisierungenLabel, '<a href="' + escapeHTML(aktualisierungen) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(STRINGS.fussAktualisierungenLabel) + '</a>') : '')) +
    // Nachweise gehören der Urheberin: nur unter der eigenen Marke, dort ist {marke} ihr Name; unter einer Partnermarke steht der Abschnitt nicht.
    (eigeneMarke && _ueberNachweiseHTML() ? _ueberAbschnittHTML('ueber-nachweise', STRINGS.ueberNachweiseTitel, _ueberNachweiseHTML()) : '') +
    _ueberAbschnittHTML('ueber-standards', STRINGS.ueberStandardsTitel, _ueberStandardsHTML()) +
    _ueberAbschnittHTML('ueber-hilfe', STRINGS.navHilfe, '<p><button type="button" class="btn-dezent" data-ueber-hilfe="1">' + escapeHTML(STRINGS.ueberHilfeLink) + '</button></p>');
}
function _ueberHinweiseVerdrahten(wurzel) {
  wurzel.querySelectorAll('[data-ueber-hilfe]').forEach((b) => { b.onclick = () => hilfeOeffnen(); });
}
function renderUeberHinweise() {
  const c = document.getElementById('content');
  if (!c) return;
  c.innerHTML = '<div class="content-narrow ueber-hinweise" data-ansicht="ueber-hinweise">' +
    '<div class="bereich-kopf"><h1>' + escapeHTML(STRINGS.ueberHinweiseTitel) + '</h1></div>' +
    // Der Haftungshinweis in ganzen Sätzen (U2-ADR-025, Nachtrag 01.11.2026): wortgleich der erste Satz der Seite; die Kurzform B bleibt auf dem Startschirm.
    textElement('p', 'class="sektor-intro ueber-haftung"', STRINGS.ueberHaftungSaetze) +
    _ueberHinweiseAbschnitteHTML() + '</div>';
  _ueberHinweiseVerdrahten(c);
}
/* Trefferseite der Suche (14.11.2026: mehr als fünf Treffer). Alle Treffer, nach Bereich bzw. Art gruppiert, in der
   Rangfolge der Liste; jeder Treffer mit seiner Quellenzeile und demselben Ziel wie in der Liste. Kein Index, nichts gespeichert:
   die Seite liest bei jedem Öffnen neu. */
let _suchtrefferText = '';
let _suchtrefferListe = [];
function oeffneSuchtreffer(text) {
  leaveQuickViewIfOpen();
  bearbeitungSpeichern();
  _suchtrefferText = String(text || '').trim();
  aktiveAnsicht = 'suchtreffer';
  renderSidebar();
  renderContent(true);
}
function renderSuchtreffer() {
  const c = document.getElementById('content');
  if (!c) return;
  _suchtrefferListe = _sucheAlleTreffer(_suchtrefferText);
  const gruppen = new Map();
  _suchtrefferListe.forEach((e, i) => {
    const g = (e.quelle === 'angabe' || e.quelle === 'feld') ? (e.bereich || '') : _sucheQuelleText(e);
    if (!gruppen.has(g)) gruppen.set(g, []);
    gruppen.get(g).push({ e, i });
  });
  let html = '<div class="content-narrow suchtreffer" data-ansicht="suchtreffer">' +
    '<div class="bereich-kopf"><h1>' + escapeHTML(STRINGS.sucheTrefferSeiteTitel.replace('%s', _suchtrefferText)) + '</h1></div>';
  if (!_suchtrefferListe.length) {
    html += '<p class="suche-leer" role="status">' + escapeHTML(STRINGS.sucheKeineTreffer.replace('%s', _suchtrefferText)) + '</p>';
  }
  for (const [titel, eintraege] of gruppen) {
    html += '<section class="suchtreffer-gruppe"><h2>' + escapeHTML(titel) + '</h2><ul class="suchtreffer-liste">';
    for (const { e, i } of eintraege) {
      html += '<li><button type="button" class="suchtreffer-eintrag" data-suchtreffer="' + escapeAttr(i) + '">';
      html += '<span class="suche-treffer-label">' + escapeHTML(e.label) + '</span>';
      if (e.quelle === 'angabe' && e.herkunftZeile) html += '<span class="suche-treffer-quelle">' + escapeHTML(e.herkunftZeile || '') + '</span>';
      html += svgIcon(ICONS.chevronRight, 'iconText');
      html += '</button></li>';
    }
    html += '</ul></section>';
  }
  html += '</div>';
  c.innerHTML = html;
  c.querySelectorAll('[data-suchtreffer]').forEach((b) => {
    b.onclick = () => {
      const e = _suchtrefferListe[Number(b.getAttribute('data-suchtreffer'))];
      try { if (e) e.ziel(); } catch (_) { try { ui.toast(STRINGS.anlegenFehler, 'fehler'); } catch (__) {} }
    };
  });
}
function oeffneUeberHinweise() {
  leaveQuickViewIfOpen();   // sonst bliebe die Lesesicht stehen
  bearbeitungSpeichern();                                  // offene Edits vor dem Wechsel sichern (U2-ADR-011)
  aktiveAnsicht = 'ueber-hinweise';
  renderSidebar();
  renderContent(true);                                     // Navigation: die Seite beginnt oben
}
/* Vor dem Depot (Start- und Entsperrschirm) gibt es noch keinen Inhaltsbereich: die Seite öffnet dann als Dialog über dem Schirm, der darunter unverändert
   bleibt (eine schon gewählte Datei geht nicht verloren). */
function ueberHinweiseVorDepotZeigen() {
  ui.modal({
    titel: STRINGS.ueberHinweiseTitel,
    koerperHTML: '<p class="ueber-haftung">' + escapeHTML(STRINGS.ueberHaftungSaetze) + '</p>' + _ueberHinweiseAbschnitteHTML(),
    primaerLabel: STRINGS.btnSchliessen,
    onPrimaer: (schliessen) => schliessen(),
    ohneAbbrechen: true,
  });
  _ueberHinweiseVerdrahten(document.getElementById('modal-inhalt'));
}
/* Die leise Haftungszeile unter Start- und Entsperrschirm (U2-ADR-025, Nachtrag 30.10.2026): Fassung B und der Textlink auf die Seite. */
function ueberHinweiseVorDepotZeileHTML() {
  return '<p class="welcome-haftung">' + escapeHTML(STRINGS.fussHaftung) + ' · <button type="button" class="btn-dezent" data-ueber-vor-depot="1">' + escapeHTML(STRINGS.ueberHinweiseTitel) + '</button></p>';
}
function ueberHinweiseVorDepotVerdrahten() {
  const wurzel = document.getElementById('overlay-inhalt');
  const b = wurzel && wurzel.querySelector('[data-ueber-vor-depot]');
  if (b) b.onclick = () => ueberHinweiseVorDepotZeigen();
}

/* A70 (31.07.2026) — proaktive Stale-Cache-Warnung. Kern von `_swCacheStandFuellen` (F2 hatte die
   reine ANZEIGE entfernt, nicht wiedererfunden): `caches.keys()` liefert die Namen aller lokal
   gehaltenen App-Schalen (`vivodepot-shell-vNN`). `sw.js` legt beim `install`-Event bereits die NEUE
   Schale an, VOR jeder Aktivierung (kein `skipWaiting` — der Versions-Wechsel bleibt ein bewusster
   Schnitt) — solange die neue Schale nur wartet, stehen ALT und NEU gleichzeitig in `caches.keys()`.
   Die höchste gefundene Generation gegen die geladene (SCHALEN_STAND) zu halten, zeigt also
   zuverlässig, ob eine neuere Schale bereits installiert ist.

   WICHTIGE PRÄZISIERUNG (die Rückfrage): der Browser prüft von sich aus nur gelegentlich (~24 h)
   auf eine neue `sw.js`. `registration.update()` erzwingt die Prüfung SOFORT — braucht aber eine
   bestehende Netzverbindung, sonst findet sie nichts (kein Fehler, einfach kein Fund). Die Cache-API
   selbst (das Auslesen) braucht KEIN Netz. Darum der Text „bei der letzten Verbindung" statt einer
   Dauerüberwachungs-Zusage — es ist tatsächlich keine. */
function _staleCacheGeneration(keys) {
  const gen = (keys || [])
    .map((k) => (String(k).match(/vivodepot-shell-(v\d+)/) || [])[1])
    .filter(Boolean)
    .sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10));
  return gen.length ? gen[gen.length - 1] : null;
}
async function _staleCacheWarnungPruefen() {
  if (!(typeof caches !== 'undefined' && caches && caches.keys)) return false;   // keine Cache-API (älterer Browser)
  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.update) { try { await reg.update(); } catch (_) { /* offline — kein Fund, kein Fehler */ } }
    }
    const gen = _staleCacheGeneration(await caches.keys());
    return gen != null && gen !== SCHALEN_STAND;
  } catch (_) { return false; }
}
/* Das Band „veraltete Fassung“ (vormals ein Anhang der Fußzeile): eigener Ort im Banner-Stapel, in jeder Sicht sichtbar. Im Notfall-Modus und in der
   Vorführung steht es nicht. Der Aufruf kommt dorthin, wo die Oberfläche neu gezeichnet wird (Moduswechsel, Sprachwechsel, Modul-Einlass). */
function staleBandAktualisieren() { return _staleCacheWarnungAnzeigen(); }
async function _staleCacheWarnungAnzeigen() {
  const el = document.getElementById('stale-band');
  if (!el) return;
  const weg = () => { el.hidden = true; el.innerHTML = ''; };
  // Eine Vorführung zeigt keinen Versions-Hinweis (01.10.2026, Befund aus der Live-Demo): wer zuschaut, hat kein Depot, das er
  // aktualisieren müsste, und der Worker schaltet ohnehin still um (U2-ADR-190).
  if (vorfuehrungGebacken() || quickViewOpen()) { weg(); return; }
  if (!(await _staleCacheWarnungPruefen())) { weg(); return; }
  // Der Modus könnte sich während der Prüfung geändert haben (Vollbild-Modus Notfall) — frisch nachschauen.
  if (quickViewOpen()) { weg(); return; }
  el.innerHTML = '<span class="stale-warnung">' + svgIcon(ICONS.alertTriangle, 'iconNote') + ' ' + escapeHTML(STRINGS.fussStaleCacheWarnung) + '</span>';
  el.hidden = false;
}

// Bruch B — Einstellungen-Dialog (Topbar-Zahnrad). Vier Abschnitte; die Barrierefreiheits-
// Schalter nutzen DIESELBEN Funktionen wie die Topbar-Schnellschalter (eine Quelle).
// Kein Angehörigenpasswort (Stufe-2-Krypto noch nicht gebaut — keine tote Hülse).
/* F5 Zug 2 (21.08.2026): `vertrauenspersonAktiv` / `…Einrichten` / `…Entfernen` SIND ENTFALLEN.
   Sie schrieben und löschten die Abschrift. Was an ihre Stelle tritt, steht direkt darunter: ein
   Empfängerkreis mit einem FACH — dieselbe Handlung der Bürgerin (ein zweites Passwort setzen und
   physisch hinterlegen), nur ohne Schnappschuss. Der Ort-Hinweis wird seit Zug 1 im Fach-Dialog
   geschrieben (`empfaengerkreisFachEinrichten`). */
/* ══ EMPFÄNGERKREISE — Verwaltung und Bedienung (U2-ADR-156) ══════════════════════════
   Faktisch ist es eine Rechteverwaltung. Sie darf nur nicht wie eine aussehen — sondern wie
   eine Liste von Menschen mit Häkchen daneben. Kein Baukasten, keine Feldwahl, keine Matrix.

   DAS PASSWORT WIRD NIE GESPEICHERT. Es entsteht beim Erzeugen der Datei, verschlüsselt sie
   und ist danach fort; im Depot steht nur, WANN zuletzt eine Datei entstand. Ein gespeichertes
   Empfänger-Passwort wäre ein zweites Geheimnis im Depot, dessen Verlust niemandem auffiele. */
function empfaengerkreiseListe() {
  return (data && Array.isArray(data.empfaengerkreise)) ? data.empfaengerkreise : [];
}
function empfaengerkreisFinden(id) {
  return empfaengerkreiseListe().find(k => k && k.id === id) || null;
}
async function empfaengerkreisSetzen(kreis) {
  if (!data) throw _keinDepotFehler();
  if (!Array.isArray(data.empfaengerkreise)) data.empfaengerkreise = [];
  const name = String((kreis && kreis.name) || '').trim().slice(0, 120);
  if (!name) throw _kennungsFehler('kreis-ohne-namen');
  const bausteine = ((kreis && Array.isArray(kreis.bausteine)) ? kreis.bausteine : [])
    .filter(id => !!_empfaengerBausteinById(id));
  const vorhanden = kreis.id ? empfaengerkreisFinden(kreis.id) : null;
  if (vorhanden) _kreisUmfangPruefen(bausteine, vorhanden.vertretung);   // ein Kreis unter der Notvertretung bleibt bei Gesundheit
  if (vorhanden) {
    vorhanden.name = name;
    vorhanden.bausteine = bausteine;
    if (Array.isArray(kreis.ausnahmen)) vorhanden.ausnahmen = kreis.ausnahmen.slice();
    if (Array.isArray(kreis.freigaben)) vorhanden.freigaben = kreis.freigaben.filter((a) => typeof a === 'string');
    if (Array.isArray(kreis.verengt)) vorhanden.verengt = kreis.verengt.map((e) => Object.assign({}, e));
  } else {
    data.empfaengerkreise.push({
      id: kreis.id || uuidV4(), name, bausteine,
      ausnahmen: (kreis && Array.isArray(kreis.ausnahmen)) ? kreis.ausnahmen.slice() : [],
      // Ein Kreis ohne Freigabe trägt das Feld nicht (Stufe 100 ändert keinen Wert).
      ...((kreis && Array.isArray(kreis.freigaben) && kreis.freigaben.length) ? { freigaben: kreis.freigaben.filter((a) => typeof a === 'string') } : {}),
      stand: new Date().toISOString(), letzteAusgabe: null,
    });
  }
  markiereUngespeichert(1);
  return speichernOderFehlschlagMarkieren();
}
/* Verengung (Schema 95): ein Feld ist in einen Bereich gezogen, den der Kreis nicht hat; `verengt` hält fest, welche Felder, und die Zeile des
   Kreises sagt es einmal. „Verstanden" setzt `gesehen` und speichert über denselben Weg wie jede Änderung am Kreis. */
async function empfaengerkreisVerengtGesehen(id) {
  const k = empfaengerkreisFinden(id);
  if (!k || !Array.isArray(k.verengt)) return;
  await empfaengerkreisSetzen({ id: k.id, name: k.name, bausteine: k.bausteine, ausnahmen: k.ausnahmen,
    verengt: k.verengt.map((e) => Object.assign({}, e, { gesehen: true })) });
}
async function empfaengerkreisEntfernen(id) {
  if (!data || !Array.isArray(data.empfaengerkreise)) return;
  // Mit dem Kreis geht sein Fach. Kommt das nicht in der Datei an, öffnet das Fach weiter; dann steht auch der Kreis wieder da.
  const depot = data, vorher = data.empfaengerkreise;
  data.empfaengerkreise = vorher.filter(k => !k || k.id !== id);
  return (await zugangsAenderungSpeichern(() => { depot.empfaengerkreise = vorher; })) === 'gespeichert';
}
