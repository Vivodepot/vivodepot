// Without a stated ground nobody acts as a representative; the circle then carries what the person selected.
function _kreisBausteinErlaubt(bausteinId, vertretung) {
  if (vertretung == null || vertretung === '') return true;
  const ground = _eigenerWert(REPRESENTATION_GROUNDS, vertretung);
  const scope = ground && ground.scope;
  return scope === 'all' || (Array.isArray(scope) && scope.indexOf(bausteinId) >= 0);
}
function _kreisUmfangPruefen(bausteine, vertretung) {
  if ((bausteine || []).some((id) => !_kreisBausteinErlaubt(id, vertretung))) {
    const e = new Error('vertretung-umfang'); e.code = 'vertretung-umfang'; throw e;
  }
}
/* E1 (Kette Auftrag 2, Zug 3): Die Grundlage liegt im versiegelten Inhalt. Lesbar ist sie
   damit nur, solange das Sub-Depot in dieser Sitzung entsiegelt ist — oder aus dem
   Klartext-Rest eines Bestandsdepots, dessen Umzug noch aussteht (s. subDepotVertrauenOeffnen). */
function _vertretungsGrundlageLesen(eintrag) {
  if (!eintrag || typeof eintrag !== 'object') return { key: null, versiegelt: false };
  const sitz = eintrag.depotUUID ? sessionSubKeys.get(eintrag.depotUUID) : null;
  if (sitz && sitz.inhalt && typeof sitz.inhalt === 'object') {
    // Dieselbe Regel wie _delegationsRecht: die Grundlage im Sub-Inhalt geht vor, sonst die des Fachs, über das geöffnet wurde.
    // Sonst sagte die Karte „nicht hinterlegt“, während der Vertretungs-Export die Grundlage des Fachs nennt.
    return { key: sitz.inhalt.vertretungsGrundlage || sitz.vertretung || null, versiegelt: false };
  }
  if (Object.prototype.hasOwnProperty.call(eintrag, 'vertretungsGrundlage')) {
    return { key: eintrag.vertretungsGrundlage || null, versiegelt: false };   // Bestand, Umzug offen
  }
  return { key: null, versiegelt: true };
}
/* S2 · Verweis auf die bestimmte Vollmacht (05.11.2026). Vermerkt war nur die Art der Grundlage. Jetzt kann im geöffneten
   Sub-Depot eine Zeile aus dessen eigener Vollmachten-Liste (advanceCare.provisionInstruments: Vorsorgevollmacht oder
   Betreuerbestellung) als die Vollmacht benannt werden, auf der die Vertretung beruht. Gespeichert wird nur der Verweis
   `{ ref: <id der Zeile> }`, im versiegelten Inhalt neben der Grundlage (E1) — keine Abschrift von Art und Datum. Ist die
   Zeile nicht mehr da, bleibt es bei der Art; geraten wird nichts. Eine Zeile gilt nur, wenn sie zur Grundlage passt: Nach einer
   Korrektur der Grundlage nennt keine Ausgabe mehr eine unpassende Vollmacht, der Verweis bleibt für ein Zurückwechseln gespeichert. */
/* Which documents can prove a representation is named by the module `representation-proofs` (23.12.2026): per kind of document the grounds
   (`grounds`) or the kinds of representation (`kinds`, see _vertretungsArt) it fits, and the field holding its date. Without the entry no
   document can be named. */
const REPRESENTATION_PROOFS = _tiefEingefroren(inhaltAusModul('representation-proofs', 'objekt'));
const _PROOF_FIELD = (REPRESENTATION_RULES.proof || {}).field;
function _proofFitsGround(row, ground) {
  const kind = _vertretungsArt(ground), proof = _eigenerWert(REPRESENTATION_PROOFS, instrumentTypeOf(row));
  if (!proof) return false;
  return kind === 'ohne' || (proof.grounds || []).indexOf(ground) >= 0 || (proof.kinds || []).indexOf(kind) >= 0;
}
function _representationProofRows(inhalt) {
  return _vorsorgeZeilen((inhalt && inhalt.sektoren) || {})
    .filter((z) => z && typeof z.id === 'string' && z.id)
    .filter((z) => _proofFitsGround(z, inhalt.vertretungsGrundlage));
}
function _representationProofText(z) {
  const sektorId = bereichMitRolle('instrumenteListe');   // die Vorsorge, über ihre Rolle gefunden
  const art = (sektorId && _listenTypLabel(sektorId, bereichRolle(sektorId, 'instrumenteListe'), instrumentTypeOf(z))) || '';
  const roh = z[(_eigenerWert(REPRESENTATION_PROOFS, instrumentTypeOf(z)) || {}).dateField];
  const datum = (typeof roh === 'string' && roh.trim()) ? _pvDatumLesbar(roh) : '';
  const satz = datum && STRINGS[((REPRESENTATION_RULES.proof || {}).text || {}).satz];
  return satz ? satz.replace('{art}', art).replace('{datum}', datum) : art;
}
function _representationProofRead(eintrag) {
  const sitz = (eintrag && eintrag.depotUUID) ? sessionSubKeys.get(eintrag.depotUUID) : null;
  const inhalt = sitz && sitz.inhalt;
  const ref = ((inhalt && inhalt[_PROOF_FIELD]) || {}).ref;
  if (!ref) return null;
  const z = _representationProofRows(inhalt).find((x) => x.id === ref);
  return z ? { ref, text: _representationProofText(z) } : null;
}
function subDepotProofSet(depotUUID, ref) {
  const sitz = depotUUID ? sessionSubKeys.get(depotUUID) : null;
  if (!_PROOF_FIELD || !_subDarfSchreiben(depotUUID, sitz)) return false;
  if (ref && !_representationProofRows(sitz.inhalt).some((z) => z.id === ref)) return false;
  const neu = ref ? { ref } : null;
  const alt = sitz.inhalt[_PROOF_FIELD] || null;
  if ((alt && alt.ref) === (neu && neu.ref)) return false;
  sitz.inhalt[_PROOF_FIELD] = neu;
  markiereUngespeichert(1);
  return true;
}
// Die Grundlage mit der benannten Vollmacht, wo eine benannt ist: „Vorsorgevollmacht · Vorsorgevollmacht vom 01.03.2025“.
function representationGroundWithProof(eintrag) {
  const v = _representationProofRead(eintrag);
  return vertretungsGrundlageLabel(eintrag) + (v ? ' · ' + v.text : '');
}
// Die Auswahl an der geöffneten Karte wird über das DOM gefüllt (Texte als textContent), wie die Beziehung beim Anlegen.
function _proofSelectFill(sel, eintrag) {
  if (!sel || typeof document === 'undefined' || typeof document.createElement !== 'function') return;
  const sitz = sessionSubKeys.get(eintrag.depotUUID);
  const v = _representationProofRead(eintrag);
  const opt = (wert, text) => { const o = document.createElement('option'); o.value = wert; o.textContent = text; if (wert === ((v && v.ref) || '')) o.selected = true; sel.appendChild(o); };
  opt('', STRINGS.subGrundlageLeer);
  _representationProofRows(sitz && sitz.inhalt).forEach((z) => opt(z.id, _representationProofText(z)));
}
/* An der Karte steht man im eigenen Depot: Das Speichern dort versiegelt das Sub-Depot nicht neu. Darum zuerst in den Umschlag.
   Scheitert das, gilt wieder der Stand von vorher, sonst stünde auf dem Schirm, was nicht gesichert ist. */
function _karteSubStand(depotUUID) {
  const { vertretungsGrundlage, [_PROOF_FIELD]: proof } = sessionSubKeys.get(depotUUID).inhalt;
  return Object.assign({ vertretungsGrundlage }, _PROOF_FIELD ? { [_PROOF_FIELD]: proof } : {});
}
async function _karteSubAenderungSichern(depotUUID, stand) {
  try { await subDepotNeuVersiegeln(depotUUID); }
  catch (_) { Object.assign(sessionSubKeys.get(depotUUID).inhalt, stand); markiereSpeichernFehlgeschlagen(_); return false; }
  return speichernOderFehlschlagMarkieren();
}
// Die Auswahl der Grundlage an der geöffneten Karte: die wählbaren, die aktuelle vorgewählt. Eine nicht mehr wählbare steht als erste Zeile.
function _grundlageAuswahlFuellen(sel, eintrag) {
  if (!sel || typeof document === 'undefined' || typeof document.createElement !== 'function') return;
  const key = _vertretungsGrundlageLesen(eintrag).key;
  const bisher = _eigenerWert(REPRESENTATION_GROUNDS, key);
  const waehlbar = !!(bisher && bisher.asGround);
  const opt = (wert, text) => { const o = document.createElement('option'); o.value = wert; o.textContent = text; if (wert === (waehlbar ? key : '')) o.selected = true; sel.appendChild(o); };
  opt('', (bisher && !waehlbar) ? bisher.label : STRINGS.subGrundlageLeer);
  for (const k of Object.keys(REPRESENTATION_GROUNDS)) {
    const def = _eigenerWert(REPRESENTATION_GROUNDS, k);
    if (def.asGround) opt(k, def.label);
  }
}
function vertretungsGrundlageLabel(eintrag) {
  const { key, versiegelt } = _vertretungsGrundlageLesen(eintrag);
  if (key && Object.prototype.hasOwnProperty.call(REPRESENTATION_GROUNDS, key)) {
    return _eigenerWert(REPRESENTATION_GROUNDS, key).label;
  }
  /* „nicht hinterlegt" wäre hier eine BEHAUPTUNG: der Anker kann bei einem versiegelten
     Sub-Depot nicht wissen, ob eine Grundlage eingetragen ist. Genau das sagt der Satz. */
  if (versiegelt) return STRINGS.grundlageHinterPasswort;
  return STRINGS.grundlageNichtHinterlegt;   // gefüllt mit T2 (Vorsorge-Wizard)
}
// D35 Commit 4 — Options-Liste für das Grundlage-Wizard-Feld (aus der einen Quelle
// REPRESENTATION_GROUNDS, nur asGround-Einträge). Leer-Default zuerst;
// `gewaehlt` markiert die aktive Option.
function vertretungsGrundlageOptionenHTML(gewaehlt, ersteZeile) {
  let h = '<option value="">' + escapeHTML(ersteZeile || STRINGS.subGrundlageLeer) + '</option>';
  for (const key of Object.keys(REPRESENTATION_GROUNDS)) {
    if (!_eigenerWert(REPRESENTATION_GROUNDS, key).asGround) continue;
    h += '<option value="' + escapeHTML(key) + '"' + (key === gewaehlt ? ' selected' : '') + '>' +
      escapeHTML(_eigenerWert(REPRESENTATION_GROUNDS, key).label) + '</option>';
  }
  return h;
}
/* ── U2-ADR-124 Zug 2 (04.08.2026) — Konzeptseite Sub-Depots ─────────────────
   Die Grafik zeigt vier Stationen: Anlegen (allein) · Aufbewahren (eingehängt, mit Link) · Übergeben (getrennt, ohne Link) ·
   Allein (das eigenständige Depot und, gedämpft, die Kopie, die bei der bisher verwaltenden Person bleibt). Jedes Depot ist
   gleich groß; kein Sub-Depot ist ein kleineres Kästchen im größeren. Formen, Maße und Plätze stehen im Erscheinungsbild-Modul
   (symbols.pictures.subDepotStages). Rein dekorativ (aria-hidden), kein `<text>`; die Bedeutung trägt der HTML-Text daneben. */
function subKonzeptGrafikSVG() { return uiPicture('subDepotStages', 'sub-konzept-grafik'); }

function renderSubDepotKonzept() {
  const c = document.getElementById('content');
  const esc = escapeHTML;
  // Zug 4 (s. o.): dasselbe Gate wie renderVerwalteteDepots — Anlegen ist eine Eigentümer-
  // Handlung, im Modus „angehoerigen"/„notfall" nicht möglich; dort bleibt der Knopf weg statt
  // auf einen Weg zu zeigen, der sich gleich als Sackgasse erweist.
  const darfAnlegen = Modus.darfBearbeiten() || (imVorschau() && !imVorfuehrung());   // Umschau: der Weg zeigt aufs eigene Depot (D35)
  let html = '<div class="content-narrow">'
    + '<div class="bereich-kopf"><span class="ico">' + icon('users', 'iconHeading') + '</span>'
    + '<h2>' + esc(STRINGS.subKonzeptTitel) + '</h2></div>'
    + textElement('p', '', STRINGS.subKonzeptRahmensatz)
    + subKonzeptGrafikSVG()
    + '<div class="sd-bildzeile">'
    + textElement('span', 'class="vd-spalte-gleich"', STRINGS.subKonzeptBildAnlegen)
    + textElement('span', 'class="vd-spalte-gleich"', STRINGS.subKonzeptBildAufbewahren)
    + textElement('span', 'class="vd-spalte-gleich"', STRINGS.subKonzeptBildUebergeben)
    + textElement('span', 'class="vd-spalte-gleich"', STRINGS.subKonzeptBildAllein)
    + '</div>'
    + '<ol class="export-uebersicht-liste">'
    + '<li><strong>' + esc(sentenceEnd(STRINGS.subKonzeptStation1Titel)) + '</strong> ' + esc(STRINGS.subKonzeptStation1) + '</li>'
    + '<li><strong>' + esc(sentenceEnd(STRINGS.subKonzeptStation2Titel)) + '</strong> ' + esc(STRINGS.subKonzeptStation2) + '</li>'
    + '<li><strong>' + esc(sentenceEnd(STRINGS.subKonzeptStation3Titel)) + '</strong> ' + esc(STRINGS.subKonzeptStation3) + '</li>'
    + '<li><strong>' + esc(sentenceEnd(STRINGS.subKonzeptStation4Titel)) + '</strong> ' + esc(STRINGS.subKonzeptStation4) + '</li>'
    + '</ol>'
    + textElement('p', '', STRINGS.subKonzeptSchlusssatz)
    + textElement('p', '', STRINGS.subKonzeptVerallgemeinerung)
    + (darfAnlegen ? '<p><button type="button" class="btn" id="subkonzept-anlegen-knopf">'
        + esc(STRINGS.subKonzeptAnlegenKnopf) + '</button></p>' : '')
    + '</div>';
  c.innerHTML = html;
  const btn = document.getElementById('subkonzept-anlegen-knopf');
  if (btn) btn.onclick = oeffneVerwaltung;
}

function oeffneSubKonzept() {
  leaveQuickViewIfOpen();
  bearbeitungSpeichern();
  aktiveAnsicht = 'subdepot-konzept';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
}

function renderVerwalteteDepots() {
  const c = document.getElementById('content');
  const liste = (ankerDaten() && Array.isArray(ankerDaten().verwalteteDepots)) ? ankerDaten().verwalteteDepots : [];
  // Sub-Depots anlegen/verwalten ist eine Eigentümer-Handlung; im Modus „notfall" (und ohne
  // Sitzungs-Akteur) nicht möglich.
  // Umschau (06.10.2026): der Knopf erscheint, deaktiviert, mit dem Weg zum eigenen Depot (D35) — sonst fehlte er still.
  const darfAnlegen = Modus.darfBearbeiten() || (imVorschau() && !imVorfuehrung());

  let html = '<div class="content-narrow verwaltete-sicht">' +
    '<div class="bereich-kopf"><span class="ico">' + icon('users', 'iconHeading') + '</span>' +
    '<h2>' + STRINGS.verwalteteTitel + '</h2></div>' +
    '<p class="sektor-intro">' + STRINGS.verwalteteIntro + '</p>' +
    // „Seitenleiste" (10.08.2026), Zug 2: „Wofür eingehängte Depots da sind" verlässt
    // die Navigation und steht hier, am Kopf der Sicht, in der gehandelt wird (Sicht `subdepot-konzept` bleibt erreichbar,
    // nur nicht mehr als eigener Sidebar-Eintrag).
    // C04b (Abnahme der Gestaltungsleitung 31.10./02.11.2026): statt des unterstrichenen Verweises der Aufklapper „Was ein Sub-Depot ist“
    // (Muster 12, Designs Baustein weitereAngabenHTML). Darin der Rahmensatz der Erklärseite, der Satz zum eigenen Passwort (derselbe Text wie
    // am Schloss jeder Karte) und der Weg zur ganzen Seite. Probe: tests/sub-depot-ansicht-c04.test.js.
    weitereAngabenHTML('verwaltete-wofuer', STRINGS.navSubKonzept,
      '<p class="sektor-intro">' + escapeHTML(textFolge(STRINGS.subKonzeptRahmensatz, STRINGS.subKonzeptVerallgemeinerung)) + '</p>' +
      '<p class="sektor-intro" id="verwaltete-wofuer-passwort">' + escapeHTML(STRINGS.subSchlossEigenesPasswort) + '</p>' +
      '<p class="sektor-intro"><button type="button" class="btn btn-sek" id="verwaltete-subkonzept-link">' + escapeHTML(STRINGS.subKonzeptSeiteOeffnen) + '</button></p>',
      WEITERE_ANGABEN_OFFEN.has('verwaltete-wofuer'));

  /* Flaches Modell (B16-ADR-052, ADR-068v2 Klärung 4–7: keine Kaskade): Sub-Depots entstehen nur im eigenen Depot. Im
     betretenen Sub-Depot schrieben Anlegen und Einhängen in dessen Inhalt und erzeugten eine zweite Ebene, die die Liste
     (aus dem Anker) nie zeigte (15.10.2026, Befund SUB-DEPOT-ANLEGEN-IM-SUB-KONTEXT). Darum erscheinen beide dort nicht. */
  if (darfAnlegen && imSubKontext()) {
    html += '<p class="sektor-intro" id="sub-anlegen-nur-anker">' + escapeHTML(STRINGS.subAnlegenNurAnker) + '</p>';
  }
  if (darfAnlegen && !imSubKontext()) {
    const _vorschauA = imVorschau();   // D35: Lage A — eigenes Anker-Depot noch nicht gesichert
    // Rundgang Vorschau (31.10.2026), Frage nach dem Unterschied der beiden Wege: die beiden Wege stehen als
    // Zeilen einer Karte (Bedienmuster „Weiter zu einer Unterseite“): Name, darunter grau, wofür der Weg ist, › rechts.
    // Die ganze Zeile ist der Knopf; der Pfeil kommt aus dem Stil (.wegkarte-zeile::after), nicht aus dem Markup.
    html += '<div class="wegkarte">' +
      '<button type="button" class="wegkarte-zeile" id="sub-neu"' + (_vorschauA ? ' disabled aria-disabled="true"' : '') + '>' + svgIcon(ICONS.plus) +
        '<span class="wegkarte-tx"><span class="wegkarte-name">' + escapeHTML(STRINGS.btnSubAnlegen) + '</span>' +
        '<span class="wegkarte-wert" id="sub-neu-hint">' + escapeHTML(STRINGS.subAnlegenWegHint) + '</span></span></button>' +
      (_vorschauA ? '' : '<button type="button" class="wegkarte-zeile" id="sub-einhaengen">' + icon('fileText', 'iconNote') +
        '<span class="wegkarte-tx"><span class="wegkarte-name">' + escapeHTML(STRINGS.btnEinhaengen) + '</span>' +
        '<span class="wegkarte-wert" id="sub-einhaengen-hint">' + escapeHTML(STRINGS.einhaengenWegHint) + '</span></span></button>') +
      '</div>';
    if (_vorschauA) {
      // Sichtbar-aber-deaktiviert + Erklärtext + bewusster Link zum eigenen Anker-Depot
      // (KEIN stiller Redirect aus „Sub-Depot anlegen" mehr — D35).
      // Eine Anlege-Aufforderung je Ansicht (12.10.2026): dieser Knopf ist hier der Weg, mit demselben Wort wie Hinweis und Karte; der obere Hinweis weicht.
      _anlegenKarteImInhalt = true;
      html += textElement('p', 'class="sektor-intro"', STRINGS.subVorschauErklaer) +
        '<div class="vd-abstand-2"><button type="button" class="btn" id="sub-pw-link" data-anlegen-weg>' + escapeHTML(STRINGS.subVorschauPwLink) + '</button></div>';
    }
  }

  if (liste.length === 0) {
    // Gestaltungsleitung 31.10.2026 (C04): der Leerzustand zeigt ein Zeichen und den kurzen Satz; die Aussage zum eigenen
    // Passwort steht am Schloss jeder Karte, nicht mehr hier.
    html += '<div class="leer-platzhalter" id="verwaltete-leer">' + icon('users', 'iconHeading') + '<p>' + escapeHTML(STRINGS.verwalteteLeer) + '</p></div></div>';
    c.innerHTML = html;
    if (darfAnlegen) {
      const sn = document.getElementById('sub-neu'); if (sn && !imVorschau()) sn.onclick = flowSubDepotAnlegen;
      const be = document.getElementById('sub-einhaengen'); if (be) be.onclick = flowSubDepotEinhaengen;
      const pl = document.getElementById('sub-pw-link'); if (pl) pl.onclick = () => flowEigenesDepotAusSubWunsch();
    }
    const sk = document.getElementById('verwaltete-subkonzept-link'); if (sk) sk.onclick = oeffneSubKonzept;
    weitereAngabenVerdrahten(c);
    return;
  }

  for (const e of liste) {
    // Übergeben-archiviert: ausgegraut, aus dem aktiven, bedienbaren Teil genommen.
    // Nur „Wieder aufnehmen" ist möglich — kein Öffnen, kein Export, kein Aushängen.
    if (!verwaltungAktiv(e)) {
      // D47 (2026-06-09): Volle-Breite-Kopfleiste pro Sub — Fläche = rohes Akzent-Token (Safari-
      // sicher), Text = D28-AA-Token. Ersetzt 6px-Balken + Farbpunkt. Buttons bleiben einheitlich Schiefer.
      // Frischer-Blick-Fund 27.08.2026: opacity:.55 lag vorher auf der GESAMTEN Karte, inklusive
      // dem Reaktivieren-Knopf — dem einzigen tatsächlich aktiven Element hier (s. Kommentar oben).
      // opacity wirkt auf den ganzen Nachfahren-Baum und lässt sich an einem Kind nicht aufheben,
      // darum liegt die Dimmung jetzt an einer inneren Fläche, der Knopf strukturell davor/außerhalb.
      html += '<div class="sektion" data-sub="' + escapeAttr(e.depotUUID) + '"' + subDepotAkzentAttr(e.akzent) + '>';
      html += '<div class="sd-gedimmt">';
      html += '<div class="sd-kopf"><h3 class="sd-kopf-name">' + (e.bezeichnung ? escapeHTML(e.bezeichnung) : '<span class="leer">' + STRINGS.leerZustand + '</span>') + '</h3></div>';
      html += '<p class="sd-state sd-state--archived">' + svgIcon(ICONS.lock, 'iconNote') + ' ' + STRINGS.statusArchiviert + '</p>';
      html += metaZeile(STRINGS.subInhaberinLabel, e.inhaberin ? escapeHTML(e.inhaberin) : null);
      // Die vier Zeichen, die auch im Dateinamen der Übergabe-Datei stehen (DATEINAME-PERSON): so hält man die Dateien auseinander.
      if (e.empfaenger) html += metaZeile(STRINGS.empfaengerLabel, escapeHTML(e.empfaenger));
      if (e.archiviertAm) html += metaZeile(STRINGS.archiviertAmLabel, escapeHTML(_datumDeutsch(String(e.archiviertAm).slice(0, 10))));
      html += '<p class="vd-hinweis">' + STRINGS.archiviertHinweis + '</p>';
      html += '</div>';
      if (darfAnlegen) {
        html += '<button class="btn btn-sek vd-abstand-2" data-reaktivieren="' + escapeAttr(e.depotUUID) + '">' + STRINGS.btnReaktivieren + '</button>';
      }
      html += subDepotVerlaufHTML(e);
      html += '</div>';
      continue;
    }
    const offen = istEntsiegelt(e.depotUUID);
    // D47: Volle-Breite-Kopfleiste pro Sub (Fläche rohes Token, Text D28-AA-Token); 6px-Balken +
    // Punkt entfallen. Aktions-Buttons bleiben einheitlich Schiefer (Funktions-Konsistenz, Vorgabe).
    html += '<div class="sektion" data-sub="' + escapeAttr(e.depotUUID) + '"' + subDepotAkzentAttr(e.akzent) + '>';
    // Gesamtbild-UX-Konzept, Abschnitt C (27.08.2026): ein frisch eingehängtes, nie geöffnetes
    // Sub-Depot zeigt nur die Randlinie (--sd-akzent-linie, verdunkelte Fassung, ≥3:1) statt der
    // vollen Akzentfläche — die volle Fläche bleibt dem Moment des ersten echten Betretens
    // vorbehalten (subKontextBetreten).
    html += '<div class="sd-kopf"' + (subDepotNieBetreten(e.depotUUID, e) ? ' data-nie-betreten="true"' : '') + '><h3 class="sd-kopf-name">' + (e.bezeichnung ? escapeHTML(e.bezeichnung) : '<span class="leer">' + STRINGS.leerZustand + '</span>') + '</h3><span class="sd-schloss" role="img" aria-label="' + escapeAttr(STRINGS.subSchlossEigenesPasswort) + '" title="' + escapeAttr(STRINGS.subSchlossEigenesPasswort) + '">' + svgIcon(ICONS.lock, 'iconNote') + '</span></div>';
    html += metaZeile(STRINGS.subInhaberinLabel, e.inhaberin ? escapeHTML(e.inhaberin) : null);
    // Dateikennung (DATEINAME-PERSON, 28.09.2026): vier Zeichen, dieselben wie im Dateinamen der Übergabe-Datei — nicht die
    // ganze depotUUID (Bruch C bleibt), nur genug, um mehrere Übergabe-Dateien auseinanderzuhalten.
    // Bruch D: rechtliche Grundlage statt technischer Kategorie. Bruch C: keine depotUUID in der Bürger-Sicht.
    /* SUBDEPOT-KARTE-GRUNDLAGE-WIDERSPRUCH (03.11.2026): verschlossen steht keine Grundlage-Zeile, das Schloss sagt genug.
       Vorher stand dort „hinter dem Passwort dieses Depots“ und nach dem Öffnen „nicht hinterlegt“ — zwei Aussagen zur selben
       Grundlage. Geöffnet steht der Wert oder „nicht hinterlegt“ (E1 bleibt: die Grundlage liegt hinter dem Sub-Passwort). */
    if (!_vertretungsGrundlageLesen(e).versiegelt) html += metaZeile(STRINGS.grundlageLabel, escapeHTML(representationGroundWithProof(e)));
    // S2 (05.11.2026): geöffnet und selbst geführt — die Vollmacht wählen, auf der die Vertretung beruht. Nur wenn das Sub-Depot eine führt.
    const _sitzK = offen ? sessionSubKeys.get(e.depotUUID) : null;
    if (darfAnlegen && _subDarfSchreiben(e.depotUUID, _sitzK)) {
      html += '<div><select class="eingabe" data-grundlage-wahl="' + escapeAttr(e.depotUUID) + '" aria-label="' + escapeAttr(STRINGS.subGrundlageLabel) + '"></select></div>';
    }
    if (darfAnlegen && _subDarfSchreiben(e.depotUUID, _sitzK) && _representationProofRows(_sitzK.inhalt).length) {
      html += '<div><select class="eingabe" data-representation-choice="' + escapeAttr(e.depotUUID) + '" aria-label="' + escapeAttr(STRINGS.grundlageLabel) + '"></select></div>';
    }
    if (!offen) {
      // Versiegelt: nur Metadaten, kein Inhalt. Das Schloss trägt die Klasse des Schlosses an der Karte (sd-schloss):
      // eine Regel im Erscheinungsbild, eine Farbe; der Kern setzt keine (19.12.2026, Gold nur im Logo).
      html += '<p class="gesperrt sd-state"><span class="sd-schloss">' + svgIcon(ICONS.lock, 'iconNote') + '</span> ' + STRINGS.versiegelt + '</p>';
      html += '<p class="vd-hinweis">' + STRINGS.versiegeltHinweis + '</p>';
      html += '<button class="btn btn-vertretung" data-entsiegeln="' + escapeAttr(e.depotUUID) + '">' + svgIcon(ICONS.lock, 'iconNote') + ' ' + STRINGS.btnEntsiegeln + '</button>';
    } else {
      // Entsiegelt (Vertrauens-Modus): „ansehen" betritt den Sub-Kontext (Durchbau T1), die App
      // zeigt dann die Daten der Inhaberin in Schieferblau; „versiegeln" schließt den Zugang wieder.
      html += '<p class="sd-state sd-state--open">' + STRINGS.entsiegelt + '</p>';
      html += '<div class="sd-knopfreihe">' +
        '<button class="btn btn-vertretung" data-betreten="' + escapeAttr(e.depotUUID) + '">' + svgIcon(ICONS.chevronRight) + ' ' + STRINGS.btnSubBetreten + '</button>' +
        '<button class="btn btn-sek btn-klein" data-versiegeln="' + escapeAttr(e.depotUUID) + '">' + STRINGS.btnVersiegeln + '</button></div>';
    }
    // Blackbox-Übergabe: ohne Öffnen exportierbar — der versiegelte Umschlag genügt.
    // Aushängen ist ein GETRENNTER, bestätigter Akt (nie Nebenwirkung des Exports).
    if (darfAnlegen) {
      // Sekundär (Umriss, klein): Blackbox-Übergabe. Tertiär (dezenter Textlink): Aushängen.
      html += '<div class="vd-abstand-3"><button class="btn btn-sek btn-klein" data-blackbox="' + escapeAttr(e.depotUUID) + '">' +
        icon('fileText', 'iconNote') + ' ' + STRINGS.btnBlackboxExport + '</button></div>';
      html += _kindDateiKarteHTML(e);
      html += '<div class="vd-abstand-2"><button class="btn-dezent" data-aushaengen="' + escapeAttr(e.depotUUID) + '">' +
        STRINGS.btnAushaengen + '</button></div>';
    }
    // Vorsorge-Anweisung (31.10.2026): steht an der Karte wie im Ausgabe-Dialog; ändern nur, wer verwalten darf.
    html += _vorsorgeAnweisungHTML(e.depotUUID);
    if (darfAnlegen) {
      html += '<div><button class="btn-dezent" data-vorsorge="' + escapeAttr(e.depotUUID) + '">' +
        escapeHTML(e.vorsorgeAnweisung ? STRINGS.btnVorsorgeAnweisungAendern : STRINGS.btnVorsorgeAnweisungHinterlegen) + '</button></div>';
    }
    // Widerspruch der vertretenen Person (V3a): festgehalten, sichtbar, nie still gelöscht.
    html += _widerspruchListeHTML(e, darfAnlegen);
    if (darfAnlegen) {
      html += '<div class="vd-abstand-2"><button class="btn-dezent" data-widerspruch="' + escapeAttr(e.depotUUID) + '">' +
        escapeHTML(STRINGS.btnWiderspruchFesthalten) + '</button></div>';
    }
    html += subDepotVerlaufHTML(e);
    html += '</div>';
  }
  html += '</div>';
  c.innerHTML = html;
  subDepotHexAnwenden(c);

  if (darfAnlegen) {
    const b = document.getElementById('sub-neu'); if (b) b.onclick = flowSubDepotAnlegen;
    const be = document.getElementById('sub-einhaengen'); if (be) be.onclick = flowSubDepotEinhaengen;
  }
  const sk = document.getElementById('verwaltete-subkonzept-link'); if (sk) sk.onclick = oeffneSubKonzept;
  weitereAngabenVerdrahten(c);
  c.querySelectorAll('[data-entsiegeln]').forEach(b => {
    b.onclick = () => flowSubDepotEntsiegeln(b.getAttribute('data-entsiegeln'));
  });
  c.querySelectorAll('[data-betreten]').forEach(b => {
    b.onclick = () => flowSubKontextBetreten(b.getAttribute('data-betreten'));
  });
  c.querySelectorAll('[data-versiegeln]').forEach(b => {
    b.onclick = () => { subDepotVertrauenSchliessen(b.getAttribute('data-versiegeln')); ui.toast(STRINGS.subVersiegelt, 'ok'); renderContent(); };
  });
  c.querySelectorAll('[data-blackbox]').forEach(b => {
    b.onclick = () => flowSubDepotBlackboxExport(b.getAttribute('data-blackbox'));
  });
  c.querySelectorAll('[data-kind-datei]').forEach(b => {
    b.onclick = () => flowKindDateiEinrichten(b.getAttribute('data-kind-datei'));
  });
  c.querySelectorAll('[data-aushaengen]').forEach(b => {
    b.onclick = () => flowSubDepotAushaengen(b.getAttribute('data-aushaengen'));
  });
  c.querySelectorAll('[data-reaktivieren]').forEach(b => {
    b.onclick = () => flowSubDepotReaktivieren(b.getAttribute('data-reaktivieren'));
  });
  c.querySelectorAll('[data-vorsorge]').forEach(b => {
    b.onclick = () => flowSubDepotVorsorgeAnweisung(b.getAttribute('data-vorsorge'));
  });
  c.querySelectorAll('[data-grundlage-wahl]').forEach(sel => {
    const e = verwalteterEintrag(sel.getAttribute('data-grundlage-wahl'));
    if (!e) return;
    _grundlageAuswahlFuellen(sel, e);
    sel.onchange = async () => {
      const stand = _karteSubStand(e.depotUUID);
      if (subDepotGrundlageSetzen(e.depotUUID, sel.value || '')) { await _karteSubAenderungSichern(e.depotUUID, stand); renderContent(); }
    };
  });
  c.querySelectorAll('[data-representation-choice]').forEach(sel => {
    const e = verwalteterEintrag(sel.getAttribute('data-representation-choice'));
    if (!e) return;
    _proofSelectFill(sel, e);
    sel.onchange = async () => {
      const stand = _karteSubStand(e.depotUUID);
      if (subDepotProofSet(e.depotUUID, sel.value || '')) { await _karteSubAenderungSichern(e.depotUUID, stand); renderContent(); }
    };
  });
  c.querySelectorAll('[data-widerspruch]').forEach(b => {
    b.onclick = () => flowSubDepotWiderspruchFesthalten(b.getAttribute('data-widerspruch'));
  });
  c.querySelectorAll('[data-widerspruch-entfernen]').forEach(b => {
    b.onclick = () => flowSubDepotWiderspruchEntfernen(b.getAttribute('data-sub'), b.getAttribute('data-widerspruch-entfernen'));
  });
}

/* Widersprüche an der Karte (V3a): offene mit „Als erledigt entfernen", entfernte mit Vermerk — keiner verschwindet. */
/* VERLAUF EINES SUB-DEPOTS (25.10.2026): `delegationsGeschichte` hält jeden Vorgang am Anker fest, anhängend und nie gelöscht
   (subDepotAushaengen, subDepotReaktivieren, Einhängen, Widerspruch). Gezeigt wurde er nirgends. Jetzt steht er an jeder Karte,
   die neuesten zuerst, nur lesend: es gibt keinen Knopf, weil der Verlauf der Nachweis ist. Die zwei Vorgänge, bei denen etwas
   hinausgeht, stehen zusätzlich in „Herausgegeben“ (subDepotHerausgegebenModell), ohne Eintrag in data.uebergabeProtokoll: dessen
   Einträge kann die Person löschen (U2-ADR-120 §4), diese nicht. Probe: tests/sub-depot-verlauf-sichtbar.test.js. */
// Die Texte NAMENTLICH statt über einen zusammengesetzten Schlüssel (Tote-Schlüssel-Wächter, wie anfrageZustandText). Ein
// unbekannter Vorgang zeigt einen neutralen Text, nie seine interne Kennung.
function subDepotVorgangText(art) {
  if (art === 'eingehaengt') return STRINGS.subVerlaufEingehaengt;
  if (art === 'betreten') return STRINGS.subVerlaufBetreten;
  if (art === 'blackbox-export') return STRINGS.subVerlaufBlackboxExport;
  if (art === 'kind-datei-eingerichtet') return STRINGS.subVerlaufKindDatei;
  if (art === 'abgegeben') return STRINGS.subVerlaufAbgegeben;
  if (art === 'beiseitegelegt') return STRINGS.subVerlaufBeiseitegelegt;
  if (art === 'wieder-aufgenommen') return STRINGS.subVerlaufWiederAufgenommen;
  if (art === 'widerspruch-festgehalten') return STRINGS.subVerlaufWiderspruchFestgehalten;
  if (art === 'widerspruch-entfernt') return STRINGS.subVerlaufWiderspruchEntfernt;
  if (art === 'vorsorge-anweisung-gesetzt') return STRINGS.subVerlaufVorsorgeGesetzt;
  if (art === 'vorsorge-anweisung-entfernt') return STRINGS.subVerlaufVorsorgeEntfernt;
  return STRINGS.subVerlaufUnbekannt;
}
// Die handelnde Person steht als Verweis auf die Menschen des Ankers; im betretenen Sub-Depot ist `data` das Sub, darum ankerDaten().
function _subVerlaufAkteurName(ref) {
  if (!ref) return '';
  const a = ankerDaten();
  const p = (a && Array.isArray(a.menschen) ? a.menschen : []).find(m => m && m.id === ref);
  return (p && p.name) || '';
}
// Rein/testbar: die Zeilen des Verlaufs, die neuesten zuerst (die Liste wächst nur hinten an, also ist umgekehrt = neueste zuerst).
function subDepotVerlaufModell(eintrag) {
  const g = (eintrag && Array.isArray(eintrag.delegationsGeschichte)) ? eintrag.delegationsGeschichte : [];
  return g.filter(x => x && typeof x === 'object').map(x => ({
    art: String(x.art || ''),
    titel: subDepotVorgangText(x.art),
    zeitpunkt: typeof x.zeitpunkt === 'string' ? x.zeitpunkt : '',
    empfaenger: typeof x.empfaenger === 'string' ? x.empfaenger : '',
    von: _subVerlaufAkteurName(x.akteur),
  })).reverse();
}
function _subVerlaufMetaText(z, mitVorgang) {
  const teile = [];
  if (mitVorgang) teile.push(z.titel);
  if (z.empfaenger) teile.push(labelled(STRINGS.empfaengerLabel, z.empfaenger));
  if (z.von) teile.push(STRINGS.subVerlaufVon.replace('{name}', z.von));
  if (z.zeitpunkt) teile.push(datumKurz(z.zeitpunkt));
  return teile.join(' · ');
}
function _subVerlaufZeileHTML(titel, meta) {
  return '<div class="uebergabe-eintrag"><div class="uebergabe-eintrag-text">' +
    '<div class="uebergabe-eintrag-titel">' + escapeHTML(titel) + '</div>' +
    (meta ? '<div class="uebergabe-eintrag-meta">' + escapeHTML(meta) + '</div>' : '') +
    '</div></div>';
}
function subDepotVerlaufHTML(eintrag) {
  const zeilen = subDepotVerlaufModell(eintrag);
  if (!zeilen.length) return '';
  return '<details class="mehr-block" data-sub-verlauf="' + escapeAttr(eintrag.depotUUID || '') + '">' +
    '<summary>' + escapeHTML(STRINGS.subVerlaufTitel) + ' (' + zeilen.length + ')</summary>' +
    zeilen.map(z => _subVerlaufZeileHTML(z.titel, _subVerlaufMetaText(z, false))).join('') +
    '</details>';
}
// Rein/testbar: was aus Sub-Depots hinausging, über alle Sub-Depots des Ankers, die neuesten zuerst. Nur im eigenen Depot:
// im betretenen Sub-Depot zeigt „Herausgegeben“ dessen eigene Liste, und die Sub-Depots des Ankers gehören nicht hinein.
const SUB_VERLAUF_HINAUS = Object.freeze(['blackbox-export', 'abgegeben']);
function subDepotHerausgegebenModell() {
  if (imSubKontext()) return [];
  const a = ankerDaten();
  const liste = (a && Array.isArray(a.verwalteteDepots)) ? a.verwalteteDepots : [];
  const aus = [];
  for (const e of liste) {
    const name = (e && (e.bezeichnung || e.inhaberin)) || '';
    for (const z of subDepotVerlaufModell(e)) {
      if (SUB_VERLAUF_HINAUS.includes(z.art)) aus.push(Object.assign({ depot: name }, z));
    }
  }
  return aus.sort((x, y) => (x.zeitpunkt < y.zeitpunkt ? 1 : x.zeitpunkt > y.zeitpunkt ? -1 : 0));
}
function subDepotHerausgegebenHTML() {
  const aus = subDepotHerausgegebenModell();
  if (!aus.length) return '';
  return '<div id="uebergabe-aus-sub-depots"><h3>' + escapeHTML(STRINGS.uebergabeAusSubDepotsTitel) + '</h3>' +
    aus.map(z => _subVerlaufZeileHTML(z.depot || z.titel, _subVerlaufMetaText(z, true))).join('') + '</div>';
}
function _widerspruchListeHTML(e, darf) {
  const liste = (e && Array.isArray(e.widersprueche)) ? e.widersprueche : [];
  if (!liste.length) return '';
  const name = e.inhaberin || e.bezeichnung || '';
  let h = '';
  for (const w of liste) {
    const satz = STRINGS.widerspruchHinweis.replaceAll('{name}', name).replace('{gegenstand}', w.gegenstand).replace('{datum}', datumKurz(w.erklaertAm));
    if (w.entfernt) {
      h += '<p class="vd-hinweis"><s>' + escapeHTML(w.gegenstand) + '</s> · ' +
        escapeHTML(STRINGS.widerspruchEntferntVermerk.replace('{datum}', datumKurz(w.entfernt.am)).replace('{name}', personName({ ref: w.entfernt.von }, true) || '')) + '</p>';
      continue;
    }
    h += _WS_P + escapeHTML(satz) + '</p>';
    if (darf) h += '<div><button class="btn-dezent" data-sub="' + escapeAttr(e.depotUUID) + '" data-widerspruch-entfernen="' + escapeAttr(w.id) + '">' +
      escapeHTML(STRINGS.widerspruchEntfernen) + '</button></div>';
  }
  return h;
}
function flowSubDepotWiderspruchFesthalten(depotUUID) {
  const e = verwalteterEintrag(depotUUID);
  const name = (e && (e.inhaberin || e.bezeichnung)) || '';
  ui.modal({
    titel: STRINGS.widerspruchTitel.replaceAll('{name}', name),
    koerperHTML:
      '<label for="ws-gegenstand">' + escapeHTML(STRINGS.widerspruchGegenstandLabel) + '</label>' +
      '<textarea id="ws-gegenstand" rows="3"></textarea>' +
      '<fieldset><legend>' + escapeHTML(STRINGS.widerspruchErklaertVonLabel) + '</legend>' +
      '<label><input type="radio" name="ws-von" value="person-selbst" checked> ' + escapeHTML(STRINGS.widerspruchErklaertSelbst.replaceAll('{name}', name)) + '</label>' +
      '<label><input type="radio" name="ws-von" value="weitergegeben"> ' + escapeHTML(STRINGS.widerspruchErklaertWeitergegeben) + '</label>' +
      '<input id="ws-durch" type="text" aria-label="' + escapeAttr(STRINGS.widerspruchErklaertWeitergegeben) + '"></fieldset>' +
      '<label id="ws-wv-label">' + escapeHTML(STRINGS.widerspruchWiedervorlageLabel) + '</label>' +
      _datumDreifeldHTML('id="ws-wv"', ' aria-labelledby="ws-wv-label"', DATUM_JAHR_MIN_WEIT + '-01-01', _datumJahrMaxZukunft() + '-12-31', '', false),
    primaerLabel: STRINGS.btnWiderspruchFesthalten,
    onPrimaer: (schliessen) => {
      const wert = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
      const von = (document.querySelector('input[name="ws-von"]:checked') || {}).value;
      try {
        subDepotWiderspruchErfassen(depotUUID, { gegenstand: wert('ws-gegenstand'), erklaertVon: von, weitergegebenDurch: wert('ws-durch'), wiedervorlageAm: wert('ws-wv') });
        schliessen();
        stillGesichertMelden(STRINGS.widerspruchFestgehalten, 'ok');
        renderContent();
      } catch (err) { ui.toast(anzeigeSatz(err), 'fehler'); }
    },
  });
}
function flowSubDepotWiderspruchEntfernen(depotUUID, widerspruchId) {
  rueckfrageUnumkehrbar({
    titel: STRINGS.widerspruchEntfernen,
    koerperHTML: _widerspruchHinweisHTML(depotUUID),
    bestaetigenLabel: STRINGS.widerspruchEntfernen,
    onBestaetigen: (schliessen) => {
      try { subDepotWiderspruchEntfernen(depotUUID, widerspruchId); schliessen(); renderContent(); }
      catch (err) { ui.toast(anzeigeSatz(err), 'fehler'); }
    },
  });
}

// Die zwei Felder der Vorsorge-Anweisung — im Anlege-Dialog des Sub-Depots und im Bearbeiten-Dialog dieselben.
function _vorsorgeAnweisungFelderHTML(a) {
  return '<label for="sub-vorsorge">' + escapeHTML(textFolge(STRINGS.vorsorgeAnweisungLabel, STRINGS.optionalKlammer)) + '</label>' +
    '<textarea id="sub-vorsorge" rows="3">' + escapeHTML((a && a.text) || '') + '</textarea>' +
    textElement('p', 'class="einst-hint"', STRINGS.vorsorgeAnweisungHinweis) +
    '<label id="sub-vorsorge-pruefen-label">' + escapeHTML(textFolge(STRINGS.vorsorgeAnweisungPruefenLabel, STRINGS.optionalKlammer)) + '</label>' +
    _datumDreifeldHTML('id="sub-vorsorge-pruefen"', ' aria-labelledby="sub-vorsorge-pruefen-label"', DATUM_JAHR_MIN_WEIT + '-01-01', _datumJahrMaxZukunft() + '-12-31', String((a && a.pruefenAm) || ''), false);
}
function _vorsorgeAnweisungFelderLesen() {
  const wert = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
  return { text: wert('sub-vorsorge'), pruefenAm: wert('sub-vorsorge-pruefen') };
}
function flowSubDepotVorsorgeAnweisung(depotUUID) {
  const e = verwalteterEintrag(depotUUID);
  const name = (e && (e.inhaberin || e.bezeichnung)) || '';
  ui.modal({
    titel: STRINGS.vorsorgeAnweisungTitel.replaceAll('{name}', name),
    koerperHTML: _vorsorgeAnweisungFelderHTML(e && e.vorsorgeAnweisung),
    primaerLabel: STRINGS.btnSpeichern,
    onPrimaer: async (schliessen) => {
      try {
        subDepotVorsorgeAnweisungSetzen(depotUUID, _vorsorgeAnweisungFelderLesen());
        schliessen();
        markiereUngespeichert(1);
        if (await speichernOderFehlschlagMarkieren()) ui.toast(STRINGS.vorsorgeAnweisungGespeichert, 'ok');
        renderContent();
      } catch (err) { ui.toast(anzeigeSatz(err), 'fehler'); }
    },
  });
}

function flowSubDepotAnlegen(vorausfuellen) {
  if (imSubKontext()) { ui.toast(STRINGS.subAnlegenNurAnker, 'info'); return; }   // flaches Modell, s. renderVerwalteteDepots
  if (imVorfuehrung()) { vorfuehrungSperreMelden(); return; }   // Vorführung: kein Übergang
  // D35-Fix: KEIN stiller Redirect mehr. In Lage A (Vorschau) ist „Sub-Depot anlegen"
  // sichtbar-aber-deaktiviert; Erklärtext + Link „Passwort jetzt setzen →" führen bewusst
  // zum eigenen Anker-Depot (renderVerwalteteDepots). Hier nur noch defensiver Riegel:
  // sollte der Flow im Vorschau-Zustand doch erreicht werden, passiert NICHTS (kein Schreiben).
  if (imVorschau()) return;
  // Muster H (15.07.2026): optionaler Vorausfüll-/Verknüpfungs-Parameter, gesetzt vom Kind-
  // Zeilen-Knopf (flowKindSubDepotAnlegen). Ohne Aufrufer (normaler Sidebar-Weg) unverändert leer.
  const vf = vorausfuellen || {};
  // D36 (Strang 6): ausdrücklicher Sub-Anlege-Eintritt → gemeinsame Identitäts-Eingabe in der
  // Sub-Variante (Grundlage + Farbe DAVOR, dann Passwort). Vorname/Nachname der Inhaberin werden
  // als KLARTEXT-Metadaten im Eintrag abgelegt (Produktentscheidung). Min-8 greift über die Funktion.
  let gespeichert = false;
  _depotIdentitaetUndPasswortAbfragen({
    sub: true,
    titel: STRINGS.subAnlegenTitel,
    primaerLabel: STRINGS.btnAnlegen,
    akzentDefault: naechsterFreierAkzent((data && data.verwalteteDepots) || []),
    unterHinweis: STRINGS.subPwHinweis,
    vornameDefault: vf.vornameDefault || '',
    nachnameDefault: vf.nachnameDefault || '',
    // „F3", Zug 2 (09.08.2026): kommt der Aufruf von einer verlinkten
    // Schutzbefohlene-Zeile mit bekannter Vertretungsgrundlage (s. flowKindSubDepotAnlegen),
    // steht die Grundlage schon fest — die Bürgerin muss sie nicht doppelt eintragen (und
    // nicht raten). Änderbar wie Vor-/Nachname auch, nur vorbefüllt.
    grundlageDefault: vf.grundlageDefault || '',
    onFertig: async ({ vorname, nachname, grundlage, beziehung, akzent, passwort, vorsorgeAnweisung }) => {
      await subDepotAnlegen({ vorname, nachname, vertretungsGrundlage: grundlage, beziehungZu: beziehung, akzent, vertreteneRegisterId: vf.vertreteneRegisterId || null, vorsorgeAnweisung }, passwort);
      // D40-Behebung: Sub-Anlegen ist eine Struktur-Mutation → SOFORT in die Datei sichern.
      // (Genau das fehlte und kostete „Sophie Musterfrau".) markiere zuerst „ungespeichert",
      // damit ein abgebrochenes Teilen-Blatt korrekt als ungespeichert sichtbar bleibt.
      markiereUngespeichert(1);
      gespeichert = await speichernOderFehlschlagMarkieren();
    },
    nachher: () => { if (gespeichert) ui.toast(STRINGS.subAngelegt, 'ok'); renderSidebar(); renderContent(); },
  });
}

// Muster H (15.07.2026): echter Link von der kinder-Liste zum Sub-Depot-Anlegen-Flow — löst das
// Versprechen am `sorgerecht_kind`-Hint ein ("Diese Angabe ist die Grundlage, falls Sie später ein
// eigenes Depot für Ihr Kind anlegen"). Belegt Vorname/Nachname mit dem, was die Bürgerin bei der Register-Person
// GETRENNT eingetragen hat (U2-ADR-467: Familienname/Vornamen) — fehlt es, bleiben die Felder leer; aus dem Namen wird
// nichts geraten (früher: erstes Wort/Rest). Übergibt die Register-id zur Verknüpfung (`vertreteneRegisterId`, U2-ADR-109).
/* Welche Grundlage der Vertretung eine Zeile der Liste „Kinder und Schutzbefohlene“ schon trägt (F3 09.08.2026, Zug 3
   12.08.2026; seit 01.11.2026 als Tabelle, mit der Notvertretung durch Ehegatten und der elterlichen Sorge; seit 23.12.2026 im
   Modul `representation-rules`, prefill). Jeder Wert der beiden Auswahlfelder steht dort unter `grounds` oder unter `open`; tests/sub-depot-grundlage-vorbelegung.test.js hält das gegen
   den Katalog REPRESENTATION_GROUNDS. Die Grundlage der vertretenden Person geht vor dem Sorgerecht. */
const REPRESENTATION_PREFILL = REPRESENTATION_RULES.prefill || Object.freeze([]);
// `open` nennt die Werte ohne Vorbelegung, mit Grund: „Vormundschaft / Pflegschaft“ fasst zwei Grundlagen zusammen, eine Pflegschaft ist
// keine Vormundschaft (mehrdeutig); „andere Regelung“ nennt keine Grundlage (ohne-grundlage). Die Person wählt beim Anlegen selbst.
function grundlageAusSchutzbefohlenen(eintrag) {
  for (const rule of REPRESENTATION_PREFILL) {
    const ziel = _eigenerWert(rule.grounds, eintrag && eintrag[rule.field]);
    if (ziel) return ziel;
  }
  return '';
}

function flowKindSubDepotAnlegen(sektorId, feld, idx) {
  const liste = (data && data.sektoren && data.sektoren[sektorId] && data.sektoren[sektorId][feld.id]) || [];
  const eintrag = liste[idx] || null;
  if (!eintrag) return;
  const ref = eintrag.person && typeof eintrag.person === 'object' ? eintrag.person.ref : '';
  if (!ref) { ui.toast(STRINGS.kindSubDepotOhnePerson, 'fehler'); return; }
  const person = (data && Array.isArray(data.menschen) ? data.menschen : []).find((m) => m && m.id === ref) || {};
  const nameTeil = (w) => (typeof w === 'string' ? w.trim() : '');
  const vornameDefault = nameTeil(entryValue(person, 'first')), nachnameDefault = nameTeil(entryValue(person, 'last'));
  // Die Zeile sagt schon, worauf die Vertretung beruht; die Grundlage kommt vorbelegt mit, änderbar wie der Name.
  const grundlageDefault = grundlageAusSchutzbefohlenen(eintrag);
  flowSubDepotAnlegen({ vertreteneRegisterId: ref, vornameDefault, nachnameDefault, grundlageDefault });
}

function flowSubDepotEntsiegeln(depotUUID) {
  ui.modal({
    titel: STRINGS.entsiegelnTitel,
    koerperHTML: '<label for="sub-auf">' + STRINGS.entsiegelnPwLabel + '</label><input id="sub-auf" type="password" autocomplete="current-password">',
    primaerLabel: STRINGS.btnOeffnen,
    onPrimaer: async (schliessen) => {
      const pw = document.getElementById('sub-auf').value;
      if (!pw) return;
      try {
        await subDepotVertrauenOeffnen(depotUUID, pw);   // wirft bei Falschpasswort (GCM/AAD)
        schliessen();
        ui.toast(STRINGS.subGeoeffnet, 'ok');
        // UX-SUBDEPOT-RUECKWEG (30.10.2026): nach dem Passwort führt „Öffnen" ins Depot hinein. Vorher blieb man im
        // eigenen Depot und trug dort ein, was der anderen Person gehört; hinein ging es erst mit „Dieses Depot ansehen".
        await flowSubKontextBetreten(depotUUID);
      } catch (e) {
        ui.toast((e && e.code === 'fach-abgelaufen') ? _fachAbgelaufenText(e)
          : (e && e.vorStufe67) ? STRINGS.subVorStufe67 : STRINGS.subFalsch, 'fehler');   // U2-ADR-452; S11: Testfassung vor Stufe 67
      }
    },
  });
}

// Blackbox-Übergabe: exportiert das versiegelte Sub-Depot, OHNE es zu öffnen.
// Es wird kein Passwort abgefragt — die verwaltende Person reicht nur den
// versiegelten Umschlag weiter. Protokolliert wird ausschließlich im Anker.
function flowSubDepotBlackboxExport(depotUUID) {
  const e = verwalteterEintrag(depotUUID);
  const bez = (e && e.bezeichnung) ? e.bezeichnung : '';
  ui.modal({
    titel: STRINGS.blackboxTitel,
    koerperHTML:
      _vorsorgeAnweisungHTML(depotUUID) +
      (bez ? '<p><strong>' + escapeHTML(bez) + '</strong></p>' : '') +
      _widerspruchHinweisHTML(depotUUID) +
      '<p class="vd-hinweis">' + STRINGS.blackboxHinweis + '</p>' +
      // U2-ADR-430 Frage C: die Hülle reist mit keiner Kopie — gesagt, nicht nur getan.
      '<p class="vd-hinweis" id="blackbox-ohne-code">' + escapeHTML(STRINGS.whcKopieOhneCode) + '</p>',
    primaerLabel: STRINGS.btnBlackboxExportieren,
    onPrimaer: async (schliessen) => {
      const datei = subDepotBlackboxExportieren(depotUUID);   // synchron, keine Krypto
      schliessen();
      const weg = await blackboxHerunterladen(datei);
      if (weg !== 'abgebrochen') ui.toast(STRINGS.blackboxExportiert.replace('{name}', (e && (e.inhaberin || e.bezeichnung)) || '').replace('{datei}', blackboxDateiname(depotUUID)), 'ok');
      renderContent();
    },
  });
}

/* Kind-Datei nur, wo es Kinder gibt (04.11.2026, Befund P04-Pro): Die Kind-Datei gibt das Depot an die Person, die
   herangewachsen ist. Kinder stehen in der Liste `orte.kinder` des Moduls `bereich-ablauf`; der Bereich dazu kommt aus der Tabelle der Personenfelder. Ersetzt das Produkt diesen Bereich durch
   eigene (Pro: Teile des Betriebs), zeigt die Karte keine Kind-Datei. Abgeleitet wie _cardInProduct aus dem Bereichsersatz,
   nicht aus dem Namen des Produkts; im nackten Gerüst ohne eigene Bereiche bleibt sie. */
function _kindDateiImProdukt() {
  const eigeneBereiche = SEKTOREN.some((s) => !BEREICH_IDS_EINGEBAUT.includes(s.id));
  return !(eigeneBereiche && EREIGNIS_ACHSE_FELDER.some((e) => e.feldId === _BEREICH_ORTE.kinder && _BEREICH_IDS_ERSETZT.includes(e.sektorId)));
}

/* Kind-Datei an der Karte (U2-ADR-454): der Stand, und ein Knopf — „einrichten“, solange es keine gibt, sonst „aktualisieren“. */
// Eine Kind-Datei im Pod ohne Ablauf (eingerichtet vor dem Befund KIND-POD-OHNE-ABLAUF): ihr fehlt der Nachtrag.
function _kindPodNachtragFaellig(k) {
  return !!(k && !k.konflikt_am && k.ort === 'pod' && k.ziel && k.ziel.adresse && k.ziel.ablauf == null);
}
function _kindDateiKarteHTML(e) {
  if (!e || !verwaltungAktiv(e) || !_kindDateiImProdukt()) return '';
  const k = e.kindDatei;
  let zeile = '';
  if (k && (k.konflikt_am || k.geschrieben_am)) {
    const text = k.konflikt_am ? STRINGS.kindDateiKonfliktZeile.replaceAll('{name}', e.inhaberin || e.bezeichnung || '')
      : (kindDateiVeraltet(e) ? STRINGS.kindDateiAelterZeile : STRINGS.kindDateiStandZeile).replace('{datum}', datumKurz(String(k.geschrieben_am).slice(0, 10)));
    zeile = '<p class="vd-hinweis" data-kind-datei-stand="' + escapeAttr(e.depotUUID) + '">' +
      escapeHTML(text) + '</p>';
  }
  const vorbei = _kindPodZielVorbei(e) != null;             // Frist im Pod vorbei: neuen Ort wählen
  const knopf = _kindPodNachtragFaellig(k) && !vorbei ? STRINGS.btnKindDateiAblaufNachtragen
    : (k && !k.konflikt_am && !vorbei ? STRINGS.btnKindDateiAktualisieren : STRINGS.btnKindDateiEinrichten);
  return '<div class="vd-abstand-2">' + zeile + '<button class="btn btn-sek btn-klein" data-kind-datei="' + escapeAttr(e.depotUUID) + '">' +
    escapeHTML(knopf) + '</button></div>';
}

// Kind-Datei einrichten oder nachziehen — aus einer Geste, damit der Datei-Picker oder das Teilen-Blatt aufgehen darf.
// Kein Passwort: wie die Übergabe-Datei reicht der versiegelte Umschlag. Offene Widersprüche stehen davor (U2-ADR-444 §3).
function flowKindDateiEinrichten(depotUUID) {
  const e = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find(x => x.depotUUID === depotUUID);
  if (!e) return;
  const name = e.inhaberin || e.bezeichnung || '';
  const zielVorbei = _kindPodZielVorbei(e);
  // Nach einem Konflikt und nach dem Ende der Frist im Pod: neuen Ort wählen.
  const schon = !!e.kindDatei && !e.kindDatei.konflikt_am && zielVorbei == null;
  // Ohne Geburtsjahr hätte die Ablage im Pod kein Ende: der Pod-Schritt bleibt gesperrt. Die Auswahl „Person verknüpfen“
  // holt die Person aus Meine Menschen; danach steht der Dialog neu. Dasselbe gilt für den Nachtrag eines Ablaufs.
  // Nennt der Rechtsraum keine Frist, hilft auch kein Geburtsjahr: dann steht der eigene Grund da, ohne Auswahl der Person.
  const ohneFrist = _kindPodFristFehlt();
  const neuerAblauf = _kindPodAblauf(_kindPodGeburtsjahr(e));
  const ohneJahr = !ohneFrist && neuerAblauf == null;
  const vorbei = zielVorbei != null ? zielVorbei : !schon && _kindPodAblaufVorbei(neuerAblauf) ? neuerAblauf : null;
  const nachtragen = schon && _kindPodNachtragFaellig(e.kindDatei);
  const podGesperrt = !schon && (ohneJahr || ohneFrist || vorbei != null);
  const personWahl = vorbei == null && ohneJahr && (!schon || nachtragen);
  const zu = ui.modal({
    titel: STRINGS.kindDateiTitel.replaceAll('{name}', name),
    koerperHTML:
      _widerspruchHinweisHTML(depotUUID) +
      '<p class="vd-hinweis">' + escapeHTML(STRINGS.kindDateiHinweis.replaceAll('{name}', name)) + '</p>' +
      '<p class="vd-hinweis">' + escapeHTML(STRINGS.kindDateiGrenze.replaceAll('{name}', name)) + '</p>' +
      (vorbei == null && ohneFrist && (podGesperrt || nachtragen) ? '<div class="hinweis-box" role="note" data-kind-pod-ohne-frist>' + escapeHTML(STRINGS.kindDateiPodOhneFrist) + '</div>' : '') +
      (vorbei != null ? '<div class="hinweis-box" role="note" data-kind-pod-frist>' + escapeHTML(_kindPodAblaufVorbeiText(e, vorbei)) + '</div>' : '') +
      (personWahl ? '<div class="hinweis-box" role="note" data-kind-pod-gesperrt>' + escapeHTML(_kindPodOhneGeburtsjahrText(e)) + '</div>' +
          _kindPodPersonWahlHTML(e) : '') +
      (schon || podGesperrt ? '' : '<input id="kind-datei-webid" type="url" inputmode="url" autocomplete="off" spellcheck="false">'),
    primaerLabel: nachtragen ? STRINGS.btnKindDateiAblaufNachtragen : schon ? STRINGS.btnKindDateiAktualisieren : STRINGS.btnKindDateiEinrichten,
    onPrimaer: async (schliessen) => {
      schliessen();
      await _kindDateiSchrittAusfuehren(e, name, () => (schon ? kindDateiAktualisieren(depotUUID) : kindDateiEinrichten(depotUUID)));
    },
    // Der dritte Ort (Solid Pod): mit der WebID des Kindes, die die Person hier einträgt und mit dem Klick bestätigt.
    zweitAktion: (schon || podGesperrt) ? undefined : {
      label: STRINGS.btnKindDateiPod,
      handler: async (schliessen) => {
        const feld = document.getElementById('kind-datei-webid');
        const webid = _kindPodWebidPruefen(feld && feld.value);
        if (!webid) { ui.toast(STRINGS.kindDateiPodWebidFalsch, 'fehler'); return; }
        schliessen();
        await _kindDateiSchrittAusfuehren(e, name, () => kindDateiEinrichten(depotUUID, 'pod', { webid }));
      },
    },
  });
  const wahl = personWahl ? document.getElementById('kind-pod-person') : null;
  if (wahl) wahl.value = e.vertreteneRegisterId || '';
  if (wahl) wahl.onchange = () => _kindPodPersonVerknuepfen(depotUUID, wahl.value, zu);
  const feld = (schon || podGesperrt) ? null : document.getElementById('kind-datei-webid');
  if (feld) { feld.placeholder = 'https://'; feld.setAttribute('aria-label', STRINGS.kindDateiPodWebidLabel.replaceAll('{name}', name)); }
}
// Die Auswahl „Person verknüpfen“: alle Personen aus Meine Menschen; die verknüpfte wählt der Dialog nach dem Öffnen.
function _kindPodPersonWahlHTML(e) {
  const menschen = (ankerDaten() && Array.isArray(ankerDaten().menschen)) ? ankerDaten().menschen : [];
  return '<label>' + escapeHTML(STRINGS.kindDateiPodPersonLabel) + ' <select id="kind-pod-person"><option value="">' +
    escapeHTML(STRINGS.kindDateiPodPersonWaehlen) + '</option>' +
    menschen.filter((m) => m && m.id).map((m) => '<option value="' + escapeAttr(m.id) + '">' +
      escapeHTML(m.name || '') + '</option>').join('') + '</select></label>';
}
// Verknüpft das Sub-Depot mit der gewählten Person und stellt den Dialog neu: mit Geburtsjahr steht der Pod-Schritt offen.
function _kindPodPersonVerknuepfen(depotUUID, personId, schliessen) {
  const menschen = (ankerDaten() && Array.isArray(ankerDaten().menschen)) ? ankerDaten().menschen : [];
  if (!personId || !menschen.some((m) => m && m.id === personId)) return;
  const e = _kindDateiEintrag(depotUUID);
  if (e.vertreteneRegisterId !== personId) { e.vertreteneRegisterId = personId; markiereUngespeichert(1); }
  if (typeof schliessen === 'function') schliessen();
  flowKindDateiEinrichten(depotUUID);
}
async function _kindDateiSchrittAusfuehren(e, name, schritt) {
  let r;
  try { r = await schritt(); }
  catch (err) { ui.toast(anzeigeSatz(err), 'fehler'); return; }
  if (r === 'geschrieben') {
    ui.toast(STRINGS.kindDateiGeschrieben.replaceAll('{name}', name), 'ok');
    await speichernOderFehlschlagMarkieren();
  }
  if (r === 'konflikt') ui.toast(STRINGS.kindDateiKonfliktZeile.replaceAll('{name}', name), 'fehler');
  if (r === 'ohne-ablauf') ui.toast(STRINGS.kindDateiPodOhneGeburtsjahr.replaceAll('{name}', name), 'fehler');
  if (r === 'ablauf-vorbei') ui.toast(_kindPodAblaufVorbeiText(e, _kindPodAblaufVon(e, e.kindDatei && e.kindDatei.ziel)), 'fehler');
  if (r === 'nachtrag-fehler') ui.toast(STRINGS.kindDateiPodNachtragFehler.replaceAll('{name}', name), 'fehler');
  renderContent();
}

