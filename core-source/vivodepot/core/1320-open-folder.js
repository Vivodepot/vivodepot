
/* ── Dokumenten-Mappe — Übersicht (U2-ADR-013 Schritt 2, FINDEN-Achse) ────────────
   Listet die abgelegten Dokumente und zeigt die Depot-Gesamtgröße („Ihr Depot: 14 MB").
   Der Upload-Flow folgt in Schritt 3; hier ist die Lese-/Übersichts-Schicht. */
function oeffneMappe() {
  leaveQuickViewIfOpen();   // T13: sonst bleibt die Lesesicht stehen
  bearbeitungSpeichern();                  // offene Edits vor dem Wechsel sichern (U2-ADR-011)
  aktiveAnsicht = 'mappe';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
}

/* ── Prüftermine — In-App-Sicht der Ampel-Übersicht (b16 „Prüftermine / Was wann erneuern") ──
   Echte Content-Sicht (NICHT das Welcome-Overlay): zeigt die volle Ampel-Liste (auch grün,
   sortiert rot→gelb→grün) mit „Ansehen / bearbeiten" + „Als geprüft markieren". Leerzustand
   wie gehabt. Navigation/Verlassen verhält sich wie oeffneMappe/oeffneSituation: offene
   Bearbeitung wird zuerst gesichert, Sidebar markiert den Eintrag aktiv, der Mobil-Drawer
   schließt über renderContent → schliesseMenue. */
/* AUSZÜGE UND VORLAGEN (01.11.2026, Befund P11). Die Karten der Auszüge und Vorlagen standen als Regal oben in „Vollmachten“, obwohl sie
   mit Vollmachten wenig zu tun haben. Das Regal steht im Bereich nur noch dort, wo der Bereich eigene Karten mit Heimat trägt (Privat:
   die Vorsorge-Instrumente); sonst stehen dieselben Karten, mit derselben Funktion, im Eintrag „Auszüge und Vorlagen“ unter „Austausch
   und Überblick“. Die Suche öffnet die Vorlage selbst (`_sucheOeffneVorlage`) und hängt nicht am Ort der Karte. */
function _regalImBereich(sektorId) {
  if (!bereichKann(sektorId, 'vorsorgeRegal')) return false;
  return VORSORGE_MODULE.some((m) => _wizardZielImProdukt({ ziel: { sektor: m.sektor } }) && modulKarteZiel(m).sektor === sektorId);
}
function auszuegeEintragAngezeigt() {
  if (!data || !logikModuleAlsKarten().length) return false;
  return !bereicheAlle().some((b) => _regalImBereich(b.id));
}
function oeffneAuszuege() {
  leaveQuickViewIfOpen();
  bearbeitungSpeichern();
  aktiveAnsicht = 'auszuege';
  renderSidebar();
  renderContent(true);
}
function renderAuszuege() {
  const c = document.getElementById('content');
  // Fertiges, oben maskiertes Markup wird einzeln angehängt, nicht zwischen Tags verkettet.
  let h = '<div class="content-narrow"><div class="bereich-kopf"><span class="ico">';
  h += icon('fileDown', 'iconHeading');
  h += '</span><h2>' + escapeHTML(STRINGS.navAuszuege) + '</h2></div>' +
    textElement('p', 'class="sektor-intro"', STRINGS.auszuegeEinleitung);
  h += vorsorgeRegalHTML('');
  h += '</div>';
  c.innerHTML = h;
  // Die Karte öffnet ihre Vorlage, wie im Regal (verdrahteSektorAktionen); die Kennung steht nur dort und in vorsorgeRegalHTML als Literal.
  c.querySelectorAll('[data-modul-karte]').forEach((karte) => {
    const id = karte.getAttribute('data-modul-karte');
    karte.onclick = () => dokumentOeffnen(id);
  });
}
function oeffnePrueftermine() {
  leaveQuickViewIfOpen();   // T13: sonst bleibt die Lesesicht stehen
  bearbeitungSpeichern();                  // offene Edits vor dem Wechsel sichern (U2-ADR-011)
  aktiveAnsicht = 'prueftermine';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
}
// Auftragskette 14.08.2026, Glied 3, Zug 5 — derselbe Ort, an dem die Ereignis-Achse schon
// Anlässe zeigt (Zug 2 dort), additiv: eine eigene, in sich geschlossene Zeile, kein Eingriff in
// prueftermineSektionHTML/prueftermineDokumente (die Fund-Historie dort zeigt zwei echte Bugs
// bei der ersten Fassung — kein Grund, dieselbe Stelle für einen andersartigen Vorschlag
// anzufassen). [] statt Leerstring, wenn kein Vorschlag steht.
/* ── Welche Themenbereiche eine Lebenslage berührt (Entscheidungsrunde 20.08.2026, Punkt 5) ──
   „Der Anstoß soll die Themenbereiche nennen, die von der Lebensänderung berührt sein können —
   nicht, was rechtlich gilt. Ein Wegweiser, keine Belehrung."

   GEMESSEN VOR DEM BAU, wie die Entscheidung es verlangt: der heutige Anstoß nennt KEINEN Bereich.
   Er nennt den Grund („Ihr Familienstand hat sich geändert") und einen Knopf zur Lage.

   DIE BEREICHE MUSSTEN NICHT ERFUNDEN WERDEN — sie stehen bereits in den Daten. `lage.felder`
   führt Kennungen der Form `bereich.feld`; der Bereich ist ihr erster Teil. Diese Funktion leitet
   ihn ab, sie erfindet nichts und pflegt keine zweite Liste.

   DAS IST AUSDRÜCKLICH KEINE RECHTSAUSKUNFT. U2-ADR-025 bleibt, wo sie ist: hier stehen
   Bereichsnamen, keine Aussage darüber, was gilt oder zu tun ist. */
function lageBerichteteBereiche(lage) {
  const gesehen = [];
  for (const kennung of ((lage && lage.felder) || [])) {
    const bereichId = String(kennung).split('.')[0];
    if (!bereichId || gesehen.indexOf(bereichId) >= 0) continue;
    if (!SEKTOR_BY_ID[bereichId]) continue;   // Drift fängt der Katalog-Wächter, nicht diese Anzeige
    gesehen.push(bereichId);
  }
  return gesehen.map(id => SEKTOR_BY_ID[id].label).filter(Boolean);
}

function vorgeschlageneLageBannerHTML() {
  const vor = data && data.vorgeschlageneLage;
  if (!vor || !vor.lageId) return '';
  const lage = BAUSTEIN_BY_ID[vor.lageId];
  if (!lage) return '';   // Drift fängt der Katalog-/A58-Wächter, nicht diese Anzeige
  /* Der Wegweiser steht NACH dem Grund und VOR den Knöpfen: erst was geschehen ist, dann was es
     berührt, dann was man tun kann. Kein Bereich gefunden heißt keine Zeile — ein leerer
     Wegweiser wäre schlechter als keiner. */
  const bereiche = lageBerichteteBereiche(lage);
  const wegweiser = bereiche.length
    ? '<p class="vorschlag-bereiche">' + escapeHTML(STRINGS.vorschlagLageBereiche.replace('{bereiche}', listed(bereiche))) + '</p>'
    : '';
  return '<div class="hinweis-box" data-vorschlag-lage="' + escapeHTML(vor.lageId) + '"><span>' +
    escapeHTML(STRINGS.vorschlagLagePraefix) + '</span> ' + wegweiser +
    '<button type="button" class="btn-mini" data-vorschlag-oeffnen="' + escapeHTML(vor.lageId) + '">' +
      escapeHTML(STRINGS.vorschlagLageKnopf.replace('{lage}', lage.name)) + '</button> ' +
    '<button type="button" class="btn-mini" data-vorschlag-schliessen>' + escapeHTML(STRINGS.ereignisAnlassSchliessenKnopf) + '</button>' +
    '</div>';
}
function renderPrueftermine() {
  const c = document.getElementById('content');
  c.innerHTML = '<div class="content-narrow">' +
    '<div class="bereich-kopf"><span class="ico">' + icon('clock', 'iconHeading') + '</span><h2>' + escapeHTML(STRINGS.prueftermineTitel) + '</h2></div>' +
    vorgeschlageneLageBannerHTML() +
    prueftermineSektionHTML() +
    '</div>';
  verdrahtePrueftermine(c);   // Ansehen/bearbeiten (Sprung zum Dokument) + Als geprüft markieren
  const oeffnenBtn = c.querySelector('[data-vorschlag-oeffnen]');
  if (oeffnenBtn) oeffnenBtn.onclick = () => oeffneLebenslage(oeffnenBtn.getAttribute('data-vorschlag-oeffnen'));
  const schliessenBtn = c.querySelector('[data-vorschlag-schliessen]');
  if (schliessenBtn) schliessenBtn.onclick = () => { vorgeschlageneLageSchliessen(); renderPrueftermine(); };
}
// Bürger-Label eines Mappen-Bereichs: Sektor-Label, sonst „Allgemein", sonst der rohe Wert.
function mappeBereichLabel(bereich) {
  if (!bereich || bereich === MAPPE_BEREICH_DEFAULT) return STRINGS.mappeBereichAllgemein;
  const s = SEKTOR_BY_ID[bereich];
  return (s && s.label) || bereich;
}
// Listen-HTML der (gefilterten) Mappen-Einträge. Bild-Einträge zeigen ein Thumbnail.
// Leere Liste → „kein Treffer"-Hinweis (Suche), die echte Leer-Mappe behandelt renderMappe.
// Screenshot-Review Befund B (27.08.2026): für Karten-Leitmuster-Vereinheitlichung geprüft,
// bewusst NICHT auf .feldgruppen-karte umgestellt — ein Mappen-Eintrag ist eine anklickbare
// Listen-Zeile (ein Dokument unter vielen, öffnet die Vorschau), kein Feld-Formular.
/* Ein Mappen-Inhalt als Quelle eines Bildes oder Rahmens (16.09.2026, v1-Blocker Sicherheit). `inhalt`
   kommt aus der Datei; vier Stellen setzten ihn in `src="…"`, drei davon roh — ein Anführungszeichen
   darin wurde zum Ereignis-Attribut und lief schon beim Öffnen der Datei (Liste, Verweis-Feld,
   Deckblatt). Zugelassen ist nur eine data:-URL mit erlaubtem Typ und reiner Base64-Zeichenmenge;
   alles andere ergibt null, und die Stelle zeigt ihr Symbol statt eines Bildes. Das Ergebnis enthält
   kein Zeichen, das ein Attribut verlassen kann; maskiert wird trotzdem, an jeder Stelle. SVG ist
   bewusst nicht dabei. */
const _MAPPE_BILD_DATA_URL = /^data:image\/(?:png|jpeg|gif|webp|bmp|avif|heic|heif);base64,[A-Za-z0-9+\/]*={0,2}$/;
const _MAPPE_PDF_DATA_URL = /^data:application\/pdf;base64,[A-Za-z0-9+\/]*={0,2}$/;
function _mappeInhaltAlsQuelle(inhalt, art) {
  if (typeof inhalt !== 'string') return null;
  const form = art === 'pdf' ? _MAPPE_PDF_DATA_URL : _MAPPE_BILD_DATA_URL;
  return form.test(inhalt) ? inhalt : null;
}
/* U-10 (16.11.2026, Dummy D47): „gültig bis …“ in der Dokumentliste. Quelle in dieser Reihenfolge: die Gültigkeit, die ein
   geprüfter Nachweis selbst trägt (mappeNachweisGueltigkeit), sonst das Ablaufdatum eines Dokument-Datensatzes, der auf diese
   Datei verweist (data.dokumente[].mappeRef). Ein abgelaufener Nachweis trägt schon seine Marke, darum hier nichts. */
function mappeGueltigBis(e) {
  const g = mappeNachweisGueltigkeit(e);
  if (g && g.abgelaufen) return '';
  if (g && g.bis) return String(g.bis).slice(0, 10);
  const doks = (data && Array.isArray(data.dokumente)) ? data.dokumente : [];
  const d = doks.find((x) => x && x.mappeRef && x.mappeRef.ref === e.id && x.ablaufDatum);
  return d ? String(d.ablaufDatum).slice(0, 10) : '';
}
function _gueltigBisText(e) {
  const bis = mappeGueltigBis(e);
  return bis ? satzMit(STRINGS.nachweisGueltigBis, { datum: _datumDeutsch(bis) }) : '';
}
// Die Teile der Meta-Zeile eines Eintrags in „Meine Dokumente“: Gültig bis, Aussteller eines Originals, Bereich, Größe, Datum.
// Bei einem Original steht das Einlese-Datum (importDatum), sonst der Tag des Hinzufügens. Probe: tests/mappe-herkunft-anzeige.test.js.
function _mappeMetaTeile(e) {
  const teile = [];
  if (_gueltigBisText(e)) teile.push(_gueltigBisText(e));
  if (e.autoritativ && e.aussteller) teile.push(e.aussteller);
  teile.push(mappeBereichLabel(e.bereich), groesseLesbar(e.groesse));
  const datum = (e.autoritativ && e.importDatum) || e.hinzugefuegtAm;
  if (datum) teile.push(datumKurz(datum));
  return teile;
}
function mappeListeHTML(liste) {
  if (!liste.length) return textElement('div', 'class="hinweis-box"', STRINGS.mappeKeinTreffer);
  // In der Umschau (imVorschau()) gibt es keine eigene Unterlage zu entfernen; der Knopf steht nur im eigenen Depot.
  const darf = Modus.darfBearbeiten() && !imVorschau();
  let html = '<div class="mappe-liste">';
  for (const e of liste) {
    const _q = /^image\//.test(e.mime || '') ? _mappeInhaltAlsQuelle(e.inhalt, 'bild') : null;
    const vorn = _q
      ? '<img class="mappe-liste-thumb" src="' + escapeHTML(_q) + '" alt="">'
      : '<span class="ico">' + icon('fileText', 'iconRow') + '</span>';
    // K1 (K1/K2/K6, 09.08.2026): über _zeileHTML — byte-gleich zum bisherigen Markup
    // (Nachweis: Vorher-Aufnahme und Probe der Zeilenkomponente).
    html += _zeileHTML({
      klasse: 'mappe-eintrag',
      attrs: 'role="button" tabindex="0" data-mappe-id="' + escapeHTML(e.id) + '"',
      teile: [
        vorn,
        '<div class="mappe-eintrag-text">' +
          '<div class="mappe-eintrag-titel">' + escapeHTML(e.beschriftung || e.dateiname || '—') +
            (e.sensibel ? ' <span class="sensibel-marker">' + escapeHTML(STRINGS.mappeSensibel) + '</span>' : '') +
            (e.autoritativ ? ' <span class="autoritativ-marker">' + escapeHTML(STRINGS.mappeAutoritativ) + '</span>' : '') +
            // v867: ein abgelaufener gehaltener Nachweis trägt es schon in der Liste (die vorhandene Marke, keine neue Gestalt).
            ((mappeNachweisGueltigkeit(e) || {}).abgelaufen ? ' <span class="sensibel-marker" data-nachweis-abgelaufen>' + escapeHTML(STRINGS.nachweisAbgelaufenMarke) + '</span>' : '') + '</div>' +
          // U-10 (Dummy D47): vorn steht, bis wann das Dokument gilt — sofern es das selbst trägt oder ein Datensatz es nennt.
          // 05.11.2026: ein Original nennt danach, wer es ausgestellt hat, und hinten den Tag des Einlesens (importDatum).
          // Der Aussteller ist eine Angabe aus der Datei, keine Prüfung; die ganze Zeile geht maskiert hinein.
          '<div class="mappe-eintrag-meta">' + escapeHTML(_mappeMetaTeile(e).join(' · ')) + '</div>' +
        '</div>',
      ].concat(darf ? [
        // UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): „Entfernen“ an jeder Zeile, nur mit Bearbeiten-Recht (wie im Register der
        // Menschen); dieselbe Rückfrage wie in der Vorschau (flowMappeEntfernen).
        '<span class="liste-eintrag-aktionen"><button type="button" class="btn-mini btn-mini-warnung" data-mappe-zeile-entfernen="' + escapeHTML(e.id) + '">' +
          escapeHTML(STRINGS.mappeEntfernenKnopf) + '</button></span>',
      ] : []),
    });
  }
  return html + '</div>';
}
// Reine Suche Stufe 1 (U2-ADR-013): Beschriftung / Dateiname / Bereich (id + Bürger-Label),
// case-insensitiv. Leere Anfrage → alle. PDF-Volltext ist eine spätere Stufe.
function mappeSuche(eintraege, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return (eintraege || []).slice();
  return (eintraege || []).filter(e =>
    [e.beschriftung, e.dateiname, e.bereich, mappeBereichLabel(e.bereich)]
      .some(f => String(f || '').toLowerCase().includes(q)));
}
function verdrahteMappeListe(host) {
  host.querySelectorAll('[data-mappe-id]').forEach(row => {
    row.onclick = () => flowMappeVorschau(row.getAttribute('data-mappe-id'));
  });
  // UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): der Knopf in der Zeile öffnet die Rückfrage, nicht die Vorschau der Zeile.
  host.querySelectorAll('[data-mappe-zeile-entfernen]').forEach(b => {
    b.onclick = (ev) => {
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      flowMappeEntfernen(b.getAttribute('data-mappe-zeile-entfernen'));
    };
  });
}
/* ── Liste „Dokumente“ (Bauplan Dokumente einfach, Wagen D2; Tafeln 4 und 9, 30.11.2026) ─────────────────────────────────
   Die Seite zeigt die Dokument-Datensätze (data.dokumente) über dokumenteListe: Suche über Name, Bereich und Ablageort, Chips
   je Bereich und „Prüftermine“ (nur Dokumente mit Erinnerung), dann die Gruppen „Bald fällig“ und „Zuletzt hinzugefügt“. Das
   Symbol zeigt die Art (Datei, Foto, Ablageort); Farbe trägt nur ein fälliger Termin. Eine Zeile mit Datei öffnet die
   Vorschau (data-mappe-id, derselbe Weg wie in der Mappe), eine ohne Datei springt zum Dokument in seinem Bereich.
   Die Bereichsseite zeigt dieselben Dokumente als Reihe (dokumenteKarteHTML), „Alle ›“ öffnet die Liste schon gefiltert.
   Das Hinzufügen-Blatt ist Wagen D1, die Mappe-Seite bleibt bis D3. Probe: tests/dokumente-liste-d2.test.js. */
let _dokListeFilter = { suche: '', bereich: '', mitErinnerung: false };
function oeffneDokumente(bereich) {
  leaveQuickViewIfOpen();
  bearbeitungSpeichern();
  _dokListeFilter = { suche: '', bereich: (typeof bereich === 'string') ? bereich : '', mitErinnerung: false };
  aktiveAnsicht = 'dokumente';
  renderSidebar();
  renderContent(true);
}
function _dokListeSymbolHTML(z, measure) {
  const art = z.art || {};
  const pfad = art.foto ? ICONS.camera : (art.datei ? ICONS.fileText : (art.ort ? ICONS.place : ICONS.fileText));
  return '<span class="dok-liste-symbol" aria-hidden="true">' + svgIcon(pfad, measure || 'iconRow') + '</span>';
}
// Die Unterzeile: fällig → Punkt und Datum; mit Ablageort und ohne Datei → Stecknadel und Ort; sonst Datum der Aufnahme. Dann der Bereich.
function _dokListeMetaHTML(z, inGruppeBald) {
  const teile = [];
  let vorn = '';
  if (inGruppeBald && z.faelligAm) {
    const doc = dokumentLesen(z.id);
    const satz = (doc && doc.ablaufDatum) ? STRINGS.dokListeLaeuftAb : STRINGS.dokListePruefenBis;
    vorn = '<span class="dok-liste-punkt dok-liste-punkt-' + escapeAttr(z.stufe || '') + '" aria-hidden="true"></span>';
    teile.push(String(satz || '').replace('{datum}', _datumDeutsch(String(z.faelligAm).slice(0, 10))));
  } else if (z.ort && !(z.art && (z.art.datei || z.art.foto))) {
    vorn = '<span class="dok-liste-ort-ico" aria-hidden="true">' + svgIcon(ICONS.place, 'iconPlace') + '</span>';
    teile.push(z.ort);
  } else if (z.erstelltAm) {
    teile.push(datumKurz(String(z.erstelltAm).slice(0, 10)));
  }
  if (z.bereichLabel) teile.push(z.bereichLabel);
  return '<div class="mappe-eintrag-meta dok-liste-meta">' + vorn + escapeHTML(teile.join(' · ')) + '</div>';
}
function _dokListeZeileHTML(z, inGruppeBald) {
  const ref = _dokListeRef(z);
  return _zeileHTML({
    klasse: 'mappe-eintrag dok-liste-zeile',
    attrs: 'role="button" tabindex="0" data-dok-liste-id="' + escapeAttr(z.id) + '"' + (ref ? ' data-mappe-id="' + escapeAttr(ref) + '"' : ''),
    teile: [
      _dokListeSymbolHTML(z, 'iconRow'),
      '<div class="mappe-eintrag-text"><div class="mappe-eintrag-titel">' + escapeHTML(z.name || '—') + '</div>' + _dokListeMetaHTML(z, inGruppeBald) + '</div>',
      '<span class="dok-liste-pfeil" aria-hidden="true">' + svgIcon(ICONS.chevronRight, 'iconButton') + '</span>',
    ],
  });
}
// Die Gruppen der Liste als HTML; rein über dokumenteListe, darum auch in der Probe ohne Seite prüfbar.
function dokumenteListeHTML(opt, jetzt) {
  const l = _dokListeGruppen(opt, jetzt);
  if (!l.anzahl) return textElement('div', 'class="hinweis-box" data-dok-liste-leer', STRINGS.dokListeKeinTreffer);
  let h = '';
  if (l.baldFaellig.length) {
    h += '<div class="dok-liste-gruppe" data-dok-liste-gruppe="bald">' + escapeHTML(STRINGS.dokListeBald) + '</div><div class="mappe-liste">' +
      l.baldFaellig.map((z) => _dokListeZeileHTML(z, true)).join('') + '</div>';
  }
  if (l.zuletzt.length) {
    h += '<div class="dok-liste-gruppe" data-dok-liste-gruppe="zuletzt">' + escapeHTML(STRINGS.dokListeZuletzt) + '</div><div class="mappe-liste">' +
      l.zuletzt.map((z) => _dokListeZeileHTML(z, false)).join('') + '</div>';
  }
  return h;
}
// Chips: „Alle“, je Bereich mit mindestens einem Dokument einer, dann „Prüftermine“. Gewählt ist, was der Filter trägt.
function _dokListeChipsHTML() {
  const f = _dokListeFilter;
  const reg = (data && Array.isArray(data.dokumente)) ? data.dokumente : [];
  const bereiche = [];
  for (const d of reg) if (d && d.sektorId && SEKTOR_BY_ID[d.sektorId] && bereiche.indexOf(d.sektorId) < 0 && d.quelle !== 'erkannt-abgelehnt') bereiche.push(d.sektorId);
  const chip = (attr, wert, text, an) => '<button type="button" class="chip dok-liste-chip' + (an ? ' an' : '') + '" ' + attr + '="' + escapeAttr(wert) + '" aria-pressed="' + escapeAttr(an ? 'true' : 'false') + '">' + escapeHTML(text) + '</button>';
  let h = '<div class="dok-liste-chips" role="group">';
  h += chip('data-dok-liste-bereich', '', STRINGS.dokListeAlle, !f.bereich && !f.mitErinnerung);
  for (const id of bereiche) h += chip('data-dok-liste-bereich', id, anzeigeName(SEKTOR_BY_ID[id].label, STRINGS.anzeigeSammelBereich), f.bereich === id);
  // „Prüftermine“ ist ein anderer Filter als die Bereiche: als letzter Chip, abgesetzt.
  h += '<span class="dok-liste-chip-trenner" aria-hidden="true"></span>' + chip('data-dok-liste-erinnerung', '1', STRINGS.dokListeMitErinnerung, !!f.mitErinnerung);
  return h + '</div>';
}
function renderDokumente() {
  const c = document.getElementById('content');
  const reg = (data && Array.isArray(data.dokumente)) ? data.dokumente.filter((d) => d && d.quelle !== 'erkannt-abgelehnt') : [];
  const leer = !reg.length && !_dokListeDateienOhneDatensatz({}).length;
  let html = '<div class="content-narrow dok-liste-seite" data-dok-liste-seite>' +
    '<div class="bereich-kopf"><span class="ico">' + icon('folder', 'iconHeading') + '</span><h2>' + escapeHTML(STRINGS.dokListeTitel) + '</h2></div>' +
    /* D3 (30.11.2026): die Seite ist der Einstieg aus der Navigation. Oben „+ Dokument“ (Blatt mit den drei Wegen aus D1 und der Wahl des
       Bereichs), der Verweis auf „Was hier hineingehört“ und der Weg zur Mappe der Dateien; unten der Speicherplatz. Dateien lassen sich auf
       die Seite ziehen wie auf die Mappe. Probe [D3·Mappe]. */
    ((Modus.darfBearbeiten() || imVorschau()) ? '<div class="bereich-aktionen"><button type="button" class="btn" data-dok-liste-neu><span class="ico">' + svgIcon(ICONS.plus, 'iconButton') + '</span> ' +
      escapeHTML(STRINGS.dokHinzuTitel) + '</button></div>' : '') +
    '<p class="sektor-intro">' + (bestandsAuswahlHatLagen() ? '<button type="button" class="btn-dezent" data-dok-liste-bestand>' + escapeHTML(STRINGS.navBestand) + '</button> <span class="dok-liste-trenner" aria-hidden="true">·</span> ' : '') +
      '<button type="button" class="btn-dezent" data-dok-liste-mappe>' + escapeHTML(STRINGS.dokListeZurMappe) + ' ' + escapeHTML(uiGlyph('next')) + '</button></p>';
  if (leer) {
    html += textElement('div', 'class="hinweis-box" data-dok-liste-leer', STRINGS.dokListeLeer);
  } else {
    html += '<input type="search" class="mappe-suche dok-liste-suche" id="dok-liste-suche" aria-label="' + escapeAttr(STRINGS.dokListeSuche) +
      '" placeholder="' + escapeAttr(STRINGS.dokListeSuche) + '" value="' + escapeAttr(_dokListeFilter.suche) + '">';
    html += '<div id="dok-liste-chips-host">' + _dokListeChipsHTML() + '</div>';
    html += '<div id="dok-liste-host">' + dokumenteListeHTML(_dokListeFilter) + '</div>';
  }
  html += dokListeSpeicherFussHTML();
  html += '</div>';
  c.innerHTML = html;
  verdrahteDokumente(c);
  _dokListeAblegenVerdrahten(c);
}
