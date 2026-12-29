/* D1-Folge (Hinweise aus zwei Gegenlesungen, 30.11.2026): der Satz zu einem Fehler beim Speichern, für Blatt und Ablageort-Weg
   gleich. Nur der fehlende Name nennt den Namen; jeder andere Fehler (kein Depot) die Ablage. Probe: tests/dokument-hinzufuegen-d1.test.js. */
function dokumentHinzufuegenFehlerText(r) {
  return (r && r.fehler === 'name') ? STRINGS.dokumentNameFehlt : STRINGS.mappeFehler;
}
/* D1: Foto oder Datei wählen, dann das Blatt. Beide gehen über den gemeinsamen Dateiwähler der Mappe (_mappeDateiWaehlen). Der Weg
   „Foto aufnehmen“ öffnet die Kamera (capture): Er steht neben „Datei wählen“, die Wahl eines vorhandenen Fotos bleibt also offen
   (anders als beim einzelnen Upload-Knopf, s. flowMappeUpload). */
function flowDokumentHinzufuegen(sektorId, weg, nachher) {
  _mappeDateiWaehlen((vorschlag) => {
    ui.modal({
      titel: STRINGS.dokHinzuBlattTitel,
      koerperHTML: dokumentHinzufuegenBlattHTML(sektorId, vorschlag),
      primaerLabel: STRINGS.dokHinzuSpeichern,
      onPrimaer: (schliessen) => {
        const blatt = document.querySelector('.dok-hinzu-blatt');
        const wert = (sel) => { const el = blatt && blatt.querySelector(sel); return el ? el.value : ''; };
        const sens = blatt && blatt.querySelector('[data-dok-hinzu-sensibel]');
        let r;
        try {
          r = dokumentHinzufuegenSpeichern(sektorId, { name: wert('[data-dok-hinzu-name]'), monate: wert('[data-dok-hinzu-intervall]'),
            ort: wert('[data-dok-hinzu-ort]'), sensibel: !!(sens && sens.checked) }, vorschlag, new Date());
        } catch (e) { ui.toast((e && e.vdDepotZuGross) ? STRINGS.depotGesamtZuGross : STRINGS.mappeFehler, 'fehler'); return; }
        if (r.fehler) { ui.toast(dokumentHinzufuegenFehlerText(r), 'fehler'); return; }
        schliessen();
        ui.toast(STRINGS.dokumentAngelegtToast, 'ok');
        if (typeof nachher === 'function') nachher(r.doc); else _dokumentPanelNeuRenderUndSpringe(r.doc);   // D3: von der Seite „Dokumente“ steht danach die Liste neu
      },
    });
    const blatt = document.querySelector('.dok-hinzu-blatt');
    if (blatt) _dokumentHinzufuegenChipsVerdrahten(blatt, '[data-dok-hinzu-intervall]', '[data-dok-hinzu-ort]');
  }, null, weg === 'foto');
}
/* D1: Chips verdrahten. Ein Orts-Chip setzt den Ort ins Feld; ein Erinnern-Chip setzt die Monate und zeigt sich gedrückt. */
function _dokumentHinzufuegenChipsVerdrahten(host, monateSel, ortSel) {
  const monate = host.querySelector(monateSel);
  host.querySelectorAll('[data-dok-hinzu-monate]').forEach((b) => {
    b.onclick = () => {
      const an = b.getAttribute('aria-pressed') !== 'true';
      host.querySelectorAll('[data-dok-hinzu-monate]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', an ? 'true' : 'false');
      if (monate) monate.value = an ? b.getAttribute('data-dok-hinzu-monate') : '0';
    };
  });
  const ort = host.querySelector(ortSel);
  host.querySelectorAll('[data-dok-hinzu-ortchip]').forEach((b) => {
    b.onclick = () => { if (ort) { ort.value = b.getAttribute('data-dok-hinzu-ortchip'); try { ort.focus(); } catch (_) {} } };
  });
}

function dokumentPanelHTML(sektorId) {
  const docsAlle = (data && Array.isArray(data.dokumente) ? data.dokumente : []).filter(d => d && d.sektorId === sektorId);
  // Abgelehnte Erkennungs-Vorschläge (quelle:'erkannt-abgelehnt') sind KEINE normalen Dokumente:
  // sie werden aus der Liste ausgeblendet (Filter-Zeile am Ende), zählen aber bei Dedup/Standard mit.
  const docs = docsAlle.filter(d => d.quelle !== 'erkannt-abgelehnt');
  const abgelehnt = docsAlle.filter(d => d.quelle === 'erkannt-abgelehnt');
  const katalog = standardDokumenteFuer(sektorId);
  // Bereits als Standard übernommene Typen NICHT erneut zum Übernehmen anbieten (keine Trivial-Dubletten).
  // Über docsAlle, damit ein abgelehnter Typ auch nicht als Standard-Zeile wiederkehrt.
  const schonStandard = new Set(docsAlle.filter(d => d.istStandard && d.typ).map(d => d.typ));
  const offeneStandards = katalog.filter(s => s && s.typ && !schonStandard.has(s.typ));
  // Offene Erkennungs-Vorschläge dieses Bereichs (Leitfeld erfüllt + noch kein Datensatz).
  const erkVorschlaege = erkennungsVorschlaege(sektorId);
  // Felder dieses Bereichs (für die optionale Verknüpfung).
  const sek = SEKTOR_BY_ID[sektorId];
  const bereichsFelder = sek ? (sek.sektionen || []).flatMap(x => x.felder || []) : [];
  const bereichsFeldIds = new Set(bereichsFelder.map(f => f.id));

  // Ruhig zu, solange nichts angelegt ist — ABER ein offener Erkennungs-Vorschlag klappt das
  // Panel auf, sonst sieht der Nutzer den Hinweis im häufigsten Fall (noch keine Dokumente) nie.
  const panelOffen = docs.length > 0 || erkVorschlaege.length > 0;
  // Erklärtext (Tür entrümpeln, Decision D) aus der Anzeige genommen; Schlüssel am 14.08. aus
  // STRINGS entfernt (Wortlaute-und-B16-Auftrag, Zug 3).
  let h = '<details class="doku-panel"' + (panelOffen ? ' open' : '') + '>' +
    '<summary>' + svgIcon(ICONS.fileText, 'iconText') + ' ' + escapeHTML(STRINGS.dokumentPanelTitel) + '</summary>';

  // ── Erkennungs-Hinweis (dezent, nutzen-nah): erkanntes Bestands-Dokument anbieten ──
  if (erkVorschlaege.length) {
    h += '<div class="doku-gruppe doku-erkannt-gruppe"><div class="doku-gruppe-titel">' + escapeHTML(STRINGS.dokumentErkanntTitel) + '</div>';
    for (const def of erkVorschlaege) {
      const text = STRINGS[def.textKey] || STRINGS.dokumentErkanntTextDefault;
      h += '<div class="doku-erkannt-karte" role="note">' +
        '<p class="doku-erkannt-text">' + escapeHTML(text) + '</p>' +
        '<div class="doku-erkannt-aktionen">' +
          '<button type="button" class="btn doku-knopf" data-doku-erkannt-add="' + escapeHTML(def.typ) + '">' + escapeHTML(STRINGS.dokumentErkanntAnnehmen) + '</button>' +
          '<button type="button" class="btn btn-sek doku-knopf" data-doku-erkannt-ablehnen="' + escapeHTML(def.typ) + '">' + escapeHTML(STRINGS.dokumentErkanntAblehnen) + '</button>' +
        '</div></div>';
    }
    h += '</div>';
  }

  // ── A) Standard-Dokumente übernehmen ───────────────────────────────────
  if (offeneStandards.length) {
    // Erklärtext aus der Anzeige genommen — sichtbar bleibt nur Name/Badge + „Übernehmen".
    // Schlüssel am 14.08. aus STRINGS entfernt (Wortlaute-und-B16-Auftrag, Zug 3).
    h += '<div class="doku-gruppe"><div class="doku-gruppe-titel">' + escapeHTML(STRINGS.dokumentStandardTitel) + '</div>';
    for (const s of offeneStandards) {
      h += '<div class="doku-vorschlag-zeile"><div class="doku-std-text">' +
        '<span class="doku-std-name">' + escapeHTML(_dokumentTextsatzText(s.typ, 'name', s.name)) + '</span>' +
        // Abnahme 17.09.2026 (V-EN-3): ohne Trenner las sich „FührerscheinVorschlag" als ein Wort — für
        // Screenreader und im Text. Das Komma ist nur für Screenreader, das Badge behält seinen Abstand per CSS.
        '<span class="sr-only">, </span><span class="doku-std-badge">' + escapeHTML(STRINGS.dokumentStandardBadge) + '</span>' +
        (s.hinweis ? '<p class="doku-std-hinweis">' + escapeHTML(_dokumentTextsatzText(s.typ, 'hinweis', s.hinweis)) + '</p>' : '') +
        '</div>' +
        '<button type="button" class="btn btn-sek doku-knopf" data-doku-std-add="' + escapeHTML(s.typ) + '">' +
        escapeHTML(STRINGS.dokumentUebernehmen) + '</button></div>';
    }
    h += '</div>';
  }

  // ── A2) 1E: Amtliche Vorlagen mit signiertem Wortlaut (read-only, § 5 UrhG) ──
  // Vivodepot-eigene Standard-Vorlagen dieses Bereichs; der amtliche Wortlaut ist aufklappbar
  // und read-only (nicht bearbeitbar). Produktiv-Signatur via Anbieter-Key.
  const amtliche = (typeof STANDARD_VORLAGEN !== 'undefined' ? STANDARD_VORLAGEN : []).filter(v => v && v.sektor === sektorId && _basisVorlageSichtbar(v.id, _BASIS_VERIFY_SCHARF));
  if (amtliche.length) {
    h += '<div class="doku-gruppe"><div class="doku-gruppe-titel">' + escapeHTML(STRINGS.amtlicheVorlagenTitel) + '</div>';
    for (const v of amtliche) h += wortlautVorlageHTML(v, _veralteteBasisVorlagen.has(v.id));
    h += '</div>';
  }

  // ── B) Dokument hinzufügen (Bauplan Dokumente einfach, Wagen D1, 30.11.2026; Konzept dokumente-einfach-v4, Tafeln 2, 3, 7) ──
  // Drei Wege, ein Aussehen: Foto aufnehmen, Datei wählen, Ablageort notieren. Das Symbol zeigt den Weg; die Stecknadel heißt
  // überall „wo es liegt“. Foto und Datei öffnen das Blatt „Neues Dokument“ (dokumentHinzufuegenBlattHTML); der Ablageort klappt
  // hier die Angaben auf: Name, „Wo liegt es?“ mit den schon benutzten Orten als Chips (ablageorteBenutzt), An Prüfung erinnern,
  // Weitere Angaben. Der Ort steht im eigenen Register (dokumentOrtSetzen), nie am Datensatz. Probe: tests/dokument-hinzufuegen-d1.test.js.
  const ortId = 'dok-hinzu-ort-' + escapeAttr(sektorId);
  h += '<div class="doku-gruppe dok-hinzu" data-baustein="eintragebereich"><div class="doku-gruppe-titel">' + escapeHTML(STRINGS.dokHinzuTitel) + '</div>' +
    '<div class="dok-hinzu-wege">' +
      '<button type="button" class="btn btn-sek dok-hinzu-weg" data-dok-hinzu-weg="foto">' + svgIcon(ICONS.camera, 'iconRow') + '<span>' + escapeHTML(STRINGS.dokHinzuFoto) + '</span></button>' +
      '<button type="button" class="btn btn-sek dok-hinzu-weg" data-dok-hinzu-weg="datei">' + svgIcon(ICONS.fileText, 'iconRow') + '<span>' + escapeHTML(STRINGS.dokHinzuDatei) + '</span></button>' +
      '<button type="button" class="btn btn-sek dok-hinzu-weg" data-dok-hinzu-weg="ort" aria-expanded="false" aria-controls="' + escapeAttr(ortId) + '">' + svgIcon(ICONS.mapPin, 'iconRow') + '<span>' + escapeHTML(STRINGS.dokHinzuOrt) + '</span></button>' +
    '</div>' +
    '<div class="dok-hinzu-ort" id="' + escapeAttr(ortId) + '" hidden="">' +
      '<div class="doku-feld"><label class="doku-label" for="doku-neu-name">' + escapeHTML(STRINGS.dokumentNameLabel) + '</label>' +
        '<input type="text" id="doku-neu-name" class="doku-input" data-doku-neu-name="1" placeholder="' + escapeHTML(STRINGS.dokumentNamePlatzhalter) + '"></div>' +
      dokumentOrtFeldHTML('doku-neu-ort-' + escapeAttr(sektorId), '') +
      dokumentErinnernHTML('data-doku-neu-intervall="1"') +
      '<details class="doku-mehr"><summary>' + escapeHTML(STRINGS.dokHinzuWeitere) + '</summary>' +
        '<div class="doku-feld"><div class="doku-label">' + escapeHTML(STRINGS.dokumentDatumLabel) + '</div>' +
          _datumDreifeldHTML('id="doku-neu-datum" class="doku-input" data-doku-neu-datum="1"', ' aria-label="' + escapeAttr(STRINGS.dokumentDatumLabel) + '"', DATUM_JAHR_MIN_WEIT + '-01-01', _datumJahrMaxZukunft() + '-12-31', '', false) +
          '<p class="doku-felder-hinweis">' + escapeHTML(STRINGS.dokumentDatumHinweis) + '</p></div>' +
        '<div class="doku-feld"><label class="doku-label" for="doku-neu-adresse">' + escapeHTML(STRINGS.dokumentAdresseLabel) + '</label>' +
          '<input type="text" id="doku-neu-adresse" class="doku-input" data-doku-neu-adresse="1" placeholder="' + escapeHTML(STRINGS.dokumentAdressePlatzhalter) + '"></div>' +
        '<div class="doku-feld"><label class="doku-label" for="doku-neu-partei">' + escapeHTML(STRINGS.dokumentParteiLabel) + '</label>' +
          '<input type="text" id="doku-neu-partei" class="doku-input" data-doku-neu-partei="1" placeholder="' + escapeHTML(STRINGS.dokumentParteiPlatzhalter) + '"></div>' +
      '</details>' +
      '<button type="button" class="vd-knopf--haupt doku-knopf dok-hinzu-speichern" data-doku-neu-add="1">' + escapeHTML(STRINGS.dokHinzuSpeichern) + '</button>' +
    '</div>' +
    '</div>';

  // ── C) Liste der angelegten Dokumente dieses Bereichs ──────────────────
  h += '<div class="doku-gruppe"><div class="doku-gruppe-titel">' + escapeHTML(STRINGS.dokumentVorhandenTitel) + '</div>';
  if (!docs.length) {
    h += textElement('p', 'class="doku-leer"', STRINGS.dokumentVorhandenLeer);
  } else {
    // UX-Befund 14.09.2026 („Dokumente & Prüftermine unübersichtlich", Screenshot mit
    // zwei "Personalausweis"-Karten) — ab dem ZWEITEN Eintrag standardmäßig eingeklappt; bei
    // genau einem bleibt er offen (nichts zu vergleichen, kein Grund zu verstecken). Der Sprung
    // zu einem frisch angelegten Eintrag (_dokumentPanelNeuRenderUndSpringe) öffnet ihn danach
    // gezielt per DOM (details.open = true), unabhängig von dieser Vorgabe.
    const mehrfach = docs.length > 1;
    // Ampel-Punkt in der Kopfzeile — WIEDERVERWENDUNG des bestehenden Prüfblatt-Mechanismus
    // (dokumentAmpel/prueftermineDokumente, dieselbe Farbskala wie .ampel-sektion), kein neuer.
    const ampelProId = new Map(prueftermineDokumente(new Date()).map(r => [r.id, r]));
    for (const d of docs) {
      const idA = escapeHTML(d.id);
      const iv = d.pruefIntervallMonate || 0;
      const datum = d.gueltigAb ? escapeHTML(d.gueltigAb) : '';
      // Verknüpfte Felder dieses Bereichs (für die Checkbox-Markierung).
      const verknuepftHier = new Set((d.felder || []).filter(f => f && f.sektorId === sektorId).map(f => f.feldId));
      // „Weitere" = Verweise, die NICHT als Bereichs-Feld-Checkbox auftauchen (andere Bereiche
      // ODER verwaiste, aus der Registry entfernte Felder) — orphan-sicher gezählt (Konsequenz 8).
      const weitere = (d.felder || []).filter(f => !(f && f.sektorId === sektorId && bereichsFeldIds.has(f.feldId))).length;
      // Befund 2 („Drei Reste an der Listen- und Eintragsmechanik", 12.08.2026) — Adresse/Partei
      // unterscheiden zwei gleichnamige Dokumente. UX-Befund 14.09.2026: sie gehören jetzt in die
      // Kopfzeile (Summary), sichtbar OHNE Aufklappen — dieselbe Zusicherung, endlich am
      // Ort, an dem sie beim Scannen tatsächlich wirkt.
      const unterzeile = [d.adresse, d.partei].filter(Boolean).join(' · ');
      const r = ampelProId.get(d.id);
      const ampelPunkt = (r && !r.ohneRhythmus && r.stufe) ? ('<span class="ampel-dot ' + _ampelDotKlasse(r.stufe) + '" aria-hidden="true"></span>') : '';
      const kopfName = '<span class="doku-eintrag-name" data-doku-kopf-name="' + idA + '">' + escapeHTML(d.name || STRINGS.prueftermineNamenlos) + '</span>';
      const kopfDatum = '<span class="doku-eintrag-datum" data-doku-kopf-datum="' + idA + '">' + (datum ? escapeHTML(datumKurz(d.gueltigAb)) : '') + '</span>';
      const kopfUnterzeile = unterzeile ? ('<span class="doku-eintrag-unterzeile" data-doku-kopf-unterzeile="' + idA + '">' + escapeHTML(unterzeile) + '</span>') : '';
      // Kompakte Kopfzeile statt der bisherigen zwei Klapp-Ebenen (immer offene Name/Datum-
      // Felder + separates „Mehr"): EIN <details> je Eintrag, Kopf bleibt IMMER sichtbar
      // (auch geschlossen), Körper trägt alle Eingabefelder + Aktionen.
      h += '<details class="doku-eintrag" data-dokument-id="' + idA + '" id="dok-' + idA + '"' + (mehrfach ? '' : ' open') + '>' +
        '<summary><span class="doku-eintrag-kopf-haupt">' + ampelPunkt + kopfName + kopfDatum + '</span>' + kopfUnterzeile + '</summary>' +
        '<div class="doku-eintrag-koerper">' +
        '<div class="doku-feld"><label class="doku-label" for="doku-name-' + idA + '">' + escapeHTML(STRINGS.dokumentNameLabel) + '</label>' +
          '<input type="text" id="doku-name-' + idA + '" class="doku-input" data-doku-name="' + idA + '" value="' + escapeHTML(d.name || '') + '"></div>' +
        '<div class="doku-feld"><div class="doku-label">' + escapeHTML(STRINGS.dokumentDatumLabel) + '</div>' +
          _datumDreifeldHTML('id="doku-datum-' + idA + '" class="doku-input" data-doku-datum="' + idA + '"', ' aria-label="' + escapeAttr(STRINGS.dokumentDatumLabel) + '"', DATUM_JAHR_MIN_WEIT + '-01-01', _datumJahrMaxZukunft() + '-12-31', String(d.gueltigAb || ''), false) + '</div>' +
        '<div class="doku-feld"><label class="doku-label" for="doku-intervall-' + idA + '">' + escapeHTML(STRINGS.dokumentRhythmusSummary) + '</label>' +
          '<select id="doku-intervall-' + idA + '" class="doku-select" data-doku-intervall="' + idA + '" aria-label="' + escapeHTML(STRINGS.dokumentRhythmusSummary) + '">' +
          _dokumentRhythmusOptionenHTML(iv) + '</select></div>' +
        '<div class="doku-feld"><label class="doku-label" for="doku-adresse-' + idA + '">' + escapeHTML(STRINGS.dokumentAdresseLabel) + '</label>' +
          '<input type="text" id="doku-adresse-' + idA + '" class="doku-input" data-doku-adresse="' + idA + '" placeholder="' + escapeHTML(STRINGS.dokumentAdressePlatzhalter) + '" value="' + escapeHTML(d.adresse || '') + '"></div>' +
        '<div class="doku-feld"><label class="doku-label" for="doku-partei-' + idA + '">' + escapeHTML(STRINGS.dokumentParteiLabel) + '</label>' +
          '<input type="text" id="doku-partei-' + idA + '" class="doku-input" data-doku-partei="' + idA + '" placeholder="' + escapeHTML(STRINGS.dokumentParteiPlatzhalter) + '" value="' + escapeHTML(d.partei || '') + '"></div>' +
        '<div class="doku-felder-block"><div class="doku-felder-titel">' + escapeHTML(STRINGS.dokumentFelderSummary) + '</div>' +
          textElement('p', 'class="doku-felder-hinweis"', STRINGS.dokumentFelderHinweis);
      if (!bereichsFelder.length) {
        h += textElement('p', 'class="doku-mini"', STRINGS.dokumentFelderKeine);
      } else {
        for (const f of bereichsFelder) {
          const checked = verknuepftHier.has(f.id) ? ' checked' : '';
          h += '<label class="doku-feld-check"><input type="checkbox" data-doku-feld="' + idA + '" data-feldid="' + escapeHTML(f.id) + '"' + checked + '> ' +
            escapeHTML(f.label) + '</label>';
        }
      }
      if (weitere > 0) {
        h += '<p class="doku-felder-weitere">' + escapeHTML(STRINGS.dokumentFelderWeitere.replace('{anzahl}', String(weitere))) + '</p>';
      }
      h += '</div>';
      // Aktionen: als geprüft + löschen.
      h += '<div class="doku-eintrag-aktionen">' +
        '<button type="button" class="btn btn-sek doku-knopf" data-doku-geprueft="' + idA + '">' + escapeHTML(STRINGS.dokumentGeprueftKnopf) + '</button>' +
        '<button type="button" class="btn btn-sek doku-knopf" data-doku-loeschen="' + idA + '">' + escapeHTML(STRINGS.dokumentLoeschenKnopf) + '</button>' +
        '</div>';
      h += '</div></details>';
    }
  }
  h += '</div>';

  // ── Ausgeblendete (abgelehnte) Vorschläge — dezente Filter-Zeile, „doch anlegen" reversibel ──
  if (abgelehnt.length) {
    h += '<div class="doku-gruppe doku-erkannt-aus">' +
      textElement('p', 'class="doku-erkannt-aus-titel"', STRINGS.dokumentErkanntAusgeblendet) +
      textElement('p', 'class="doku-mini"', STRINGS.dokumentErkanntAusgeblendetHinweis);
    for (const d of abgelehnt) {
      h += '<div class="doku-vorschlag-zeile">' +
        '<span class="doku-erkannt-aus-name">' + escapeHTML(anzeigeName(d.name, STRINGS.prueftermineNamenlos)) + '</span>' +
        '<button type="button" class="btn btn-sek doku-knopf" data-doku-erkannt-doch="' + escapeHTML(d.typ) + '">' + escapeHTML(STRINGS.dokumentErkanntDochAnlegen) + '</button>' +
        '</div>';
    }
    h += '</div>';
  }

  h += '</details>';
  return h;
}

// Re-Render des Bereichs nach einer Dokument-Aktion (anlegen/übernehmen/löschen). Offene
// Sektor-Feld-Edits zuerst in `data` falten (wie oeffneSektor), dann neu rendern.
function _dokumentPanelNeuRender() {
  bearbeitungSpeichern();   // offene Feld-Eingaben sichern (U2-ADR-011)
  renderContent();
}

// Re-Render + Sprung zum frisch angelegten Dokument-Eintrag (data-dokument-id-Anker), damit der
// Nutzer Gültig-ab/Rhythmus ergänzen kann (Erkennung: „ins Eingabe-Panel führen"). Defensiv.
// Rückmeldung 4 (Screenshot-Runde, 26.08.2026): der Sprung lief lautlos — kein sichtbarer
// Unterschied zwischen Sprungziel und gewöhnlichem Inhalt, der Klick auf „Vermerken" wirkte wie
// er nichts täte. Dieselbe Klasse Fehlschlag wie 17.08. bei den Feld-Prüfterminen, dort per
// Entscheidung mit `.feld-hervorgehoben` behoben (s. `prueftermineSpringeZuFeld`) —
// hier derselbe etablierte Hervorhebungs-Ring statt einer neuen Lösung.
function _dokumentPanelNeuRenderUndSpringe(doc) {
  _dokumentPanelNeuRender();
  try {
    if (doc && doc.id) {
      const el = document.getElementById('dok-' + doc.id);
      // UX-Befund 14.09.2026: ab dem zweiten Eintrag rendert dokumentPanelHTML den Eintrag
      // standardmäßig geschlossen (s. `mehrfach` dort) — der Sprung-Zielort öffnet sich hier
      // gezielt, unabhängig davon, sonst zeigt der Ring auf einen leeren Kopf ohne Inhalt.
      if (el && 'open' in el) el.open = true;
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (el && el.classList) {
        el.classList.add('feld-hervorgehoben');
        _ohneProzessHalt(setTimeout(() => { try { el.classList.remove('feld-hervorgehoben'); } catch (e) { /* egal */ } }, 2600));
      }
    }
  } catch (e) { /* Sprung ist Komfort, kein Muss */ }
}

function verdrahteDokumentPanel(host, sektorId) {
  if (!host || !host.querySelectorAll) return;
  // A) Standard-Dokument übernehmen.
  host.querySelectorAll('[data-doku-std-add]').forEach(btn => {
    btn.onclick = () => {
      const d = dokumentAusStandard(btn.getAttribute('data-doku-std-add'), sektorId, new Date());
      if (d && ui && ui.toast) ui.toast(STRINGS.dokumentUebernommenToast, 'ok');
      _dokumentPanelNeuRender();
    };
  });
  // A2) Erkannten Vorschlag ANNEHMEN → Datensatz (quelle:'erkannt') + ins Eingabe-Panel führen.
  host.querySelectorAll('[data-doku-erkannt-add]').forEach(btn => {
    btn.onclick = () => {
      const d = dokumentAusErkennung(btn.getAttribute('data-doku-erkannt-add'), new Date());
      if (d && ui && ui.toast) ui.toast(STRINGS.dokumentErkanntAngelegtToast, 'ok');
      _dokumentPanelNeuRenderUndSpringe(d);
    };
  });
  // A3) Erkannten Vorschlag ABLEHNEN → dünner Datensatz (quelle:'erkannt-abgelehnt'), ausgeblendet.
  host.querySelectorAll('[data-doku-erkannt-ablehnen]').forEach(btn => {
    btn.onclick = () => {
      erkennungAblehnen(btn.getAttribute('data-doku-erkannt-ablehnen'), new Date());
      if (ui && ui.toast) ui.toast(STRINGS.dokumentErkanntAbgelehntToast, 'ok');
      _dokumentPanelNeuRender();
    };
  });
  // A4) Abgelehnten Vorschlag DOCH anlegen → quelle:'erkannt' + Vorbelegung (reversibel).
  host.querySelectorAll('[data-doku-erkannt-doch]').forEach(btn => {
    btn.onclick = () => {
      const d = erkennungReaktivieren(btn.getAttribute('data-doku-erkannt-doch'), new Date());
      if (d && ui && ui.toast) ui.toast(STRINGS.dokumentErkanntAngelegtToast, 'ok');
      _dokumentPanelNeuRenderUndSpringe(d);
    };
  });
  // B) D1: die drei Wege. Foto und Datei öffnen das Blatt, der Ablageort klappt die Angaben im Bereich auf.
  host.querySelectorAll('[data-dok-hinzu-weg]').forEach(btn => {
    btn.onclick = () => {
      const weg = btn.getAttribute('data-dok-hinzu-weg');
      if (weg !== 'ort') { flowDokumentHinzufuegen(sektorId, weg); return; }
      const ziel = document.getElementById(btn.getAttribute('aria-controls'));
      if (!ziel) return;
      const auf = ziel.hidden;
      ziel.hidden = !auf;
      btn.setAttribute('aria-expanded', auf ? 'true' : 'false');
      if (auf) { const n = ziel.querySelector('[data-doku-neu-name]'); if (n && n.focus) { try { n.focus(); } catch (_) {} } }
    };
  });
  host.querySelectorAll('.dok-hinzu-ort').forEach((o) => _dokumentHinzufuegenChipsVerdrahten(o, '[data-doku-neu-intervall]', '[data-dok-hinzu-ort]'));
  // Ablageort notieren — Pflicht nur Name.
  host.querySelectorAll('[data-doku-neu-add]').forEach(btn => {
    btn.onclick = () => {
      const nameInp = host.querySelector('[data-doku-neu-name]');
      const datumInp = host.querySelector('[data-doku-neu-datum]');
      const ivSel = host.querySelector('[data-doku-neu-intervall]');
      const adresseInp = host.querySelector('[data-doku-neu-adresse]');
      const parteiInp = host.querySelector('[data-doku-neu-partei]');
      const name = nameInp ? (nameInp.value || '').trim() : '';
      if (!name) {
        if (ui && ui.toast) ui.toast(STRINGS.dokumentNameFehlt, 'fehler');
        if (nameInp && nameInp.focus) { try { nameInp.focus(); } catch (_) {} }
        return;
      }
      const ortBox = host.querySelector('.dok-hinzu-ort');
      const ortInp = ortBox && ortBox.querySelector('[data-dok-hinzu-ort]');
      const erg = dokumentHinzufuegenSpeichern(sektorId, {
        name: name,
        gueltigAb: datumInp && datumInp.value ? datumInp.value : null,
        monate: ivSel ? ivSel.value : 0,
        adresse: adresseInp ? adresseInp.value : '',
        partei: parteiInp ? parteiInp.value : '',
        ort: ortInp ? ortInp.value : '',
      }, null, new Date());
      // Folgewagen D1 (Studio, 30.11.2026): ohne Depot kein „angelegt“.
      if (erg.fehler) { if (ui && ui.toast) ui.toast(dokumentHinzufuegenFehlerText(erg), 'fehler'); return; }
      const d = erg.doc;
      if (ui && ui.toast) ui.toast(STRINGS.dokumentAngelegtToast, 'ok');
      // N5 (09.08.2026): sprang bis hierher an den Seitenanfang statt zum neuen Eintrag — der
      // Sprung-Pfad existierte bereits (s. die erkannt-Vorschlag-Fälle oben), wurde hier nur
      // nicht gerufen.
      _dokumentPanelNeuRenderUndSpringe(d);
    };
  });
  // C) Vorhandene Dokumente: inline-Edit (mutiert direkt, kein Re-Render — Eingabe bleibt erhalten,
  // ein offenes <details> bleibt offen). UX-Befund 14.09.2026: Name/Gültig-ab/Adresse/Partei
  // stehen jetzt zusätzlich als Klartext im Kopf (Summary, IMMER sichtbar) — bei jeder Änderung
  // im Körper chirurgischer DOM-Nachzug des Kopfs, dasselbe Muster wie die schon bestehende
  // Unterzeile (`_ausdruecklichKeineDomNachziehen`, „Ausdrücklich keine", 12.08.2026): ein voller
  // Re-Render würde ein gerade geöffnetes <details> wieder zuklappen, während die Bürgerin tippt.
  const _dokuKopfSpanNachziehen = (id, attr, text) => {
    const eintrag = document.getElementById('dok-' + id);
    const span = eintrag && eintrag.querySelector ? eintrag.querySelector('[' + attr + '="' + id + '"]') : null;
    if (span) span.textContent = text;
  };
  host.querySelectorAll('[data-doku-name]').forEach(inp => {
    inp.onchange = () => {
      const id = inp.getAttribute('data-doku-name');
      dokumentSetzen(id, 'name', inp.value);
      _dokuKopfSpanNachziehen(id, 'data-doku-kopf-name', (inp.value || '').trim() || STRINGS.prueftermineNamenlos);
    };
  });
  host.querySelectorAll('[data-doku-datum]').forEach(inp => {
    inp.onchange = () => {
      const id = inp.getAttribute('data-doku-datum');
      dokumentSetzen(id, 'gueltigAb', inp.value);
      _dokuKopfSpanNachziehen(id, 'data-doku-kopf-datum', inp.value ? datumKurz(inp.value) : '');
    };
  });
  host.querySelectorAll('[data-doku-intervall]').forEach(sel => {
    sel.onchange = () => dokumentSetzen(sel.getAttribute('data-doku-intervall'), 'pruefIntervallMonate', sel.value);
  });
  // Adresse/Partei (Befund 2) — ihr sichtbarer Ort ist die Unterzeile im Kopf, die Eingabe selbst
  // liegt im Körper. „Ein-oder-kein-<span>" wie zuvor: die Unterzeile existiert im DOM nur, wenn
  // Text da ist (sonst kein leerer, stummer Absatz) — jetzt als Kind der <summary>, nicht mehr als
  // erstes Kind des Eintrags (der ist jetzt selbst das <details>, sein erstes Kind MUSS die
  // <summary> bleiben).
  const _dokuUnterzeileNachziehen = (id) => {
    const doc = dokumentLesen(id);
    const eintrag = document.getElementById('dok-' + id);
    const summary = eintrag && eintrag.querySelector ? eintrag.querySelector('summary') : null;
    if (!doc || !eintrag || !summary) return;
    const text = [doc.adresse, doc.partei].filter(Boolean).join(' · ');
    let span = summary.querySelector('.doku-eintrag-unterzeile');
    if (!text) { if (span && span.remove) span.remove(); return; }
    if (!span) {
      span = document.createElement('span');
      span.className = 'doku-eintrag-unterzeile';
      span.setAttribute('data-doku-kopf-unterzeile', id);
      summary.appendChild(span);
    }
    span.textContent = text;
  };
  host.querySelectorAll('[data-doku-adresse]').forEach(inp => {
    inp.onchange = () => { dokumentSetzen(inp.getAttribute('data-doku-adresse'), 'adresse', inp.value); _dokuUnterzeileNachziehen(inp.getAttribute('data-doku-adresse')); };
  });
  host.querySelectorAll('[data-doku-partei]').forEach(inp => {
    inp.onchange = () => { dokumentSetzen(inp.getAttribute('data-doku-partei'), 'partei', inp.value); _dokuUnterzeileNachziehen(inp.getAttribute('data-doku-partei')); };
  });
  // Feld-Verknüpfung: Checkbox-Stand neu berechnen. Cross-Sektor- UND verwaiste Verweise
  // (Felder, die NICHT als Bereichs-Checkbox erscheinen) bleiben erhalten (Konsequenz 8).
  host.querySelectorAll('[data-doku-feld]').forEach(cb => {
    cb.onchange = () => {
      const id = cb.getAttribute('data-doku-feld');
      const doc = dokumentLesen(id);
      if (!doc) return;
      const boxen = host.querySelectorAll('[data-doku-feld="' + id + '"]');
      const sichtbareIds = new Set([].map.call(boxen, b => b.getAttribute('data-feldid')));
      const angehakt = [].filter.call(boxen, b => b.checked).map(b => ({ sektorId: sektorId, feldId: b.getAttribute('data-feldid') }));
      const bewahrt = (doc.felder || []).filter(f => !(f && f.sektorId === sektorId && sichtbareIds.has(f.feldId)));
      dokumentSetzen(id, 'felder', bewahrt.concat(angehakt));
    };
  });
  // Als geprüft markieren.
  host.querySelectorAll('[data-doku-geprueft]').forEach(btn => {
    btn.onclick = () => {
      dokumentAlsGeprueft(btn.getAttribute('data-doku-geprueft'), new Date());
      // K2 (K1/K2/K6, 09.08.2026) — „Erfolg ohne Wirkung": ein Toast erschien, aber
      // weder markierte der Klick das Depot als ungespeichert (jetzt: dokumentAlsGeprueft), noch baute sich das Panel neu auf
      // (ein rhythmisches Dokument blieb im Prüfblatt auf seiner alten Ampel-Stufe stehen, bis
      // irgendetwas anderes ohnehin neu renderte). Beides nachgezogen.
      renderContent();
      if (ui && ui.toast) ui.toast(STRINGS.dokumentGeprueftToast, 'ok');
    };
  });
  // Löschen — Bestätigung über ui.modal (KEIN window.confirm).
  host.querySelectorAll('[data-doku-loeschen]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.getAttribute('data-doku-loeschen');
      const doc = dokumentLesen(id);
      const name = (doc && doc.name) || '';
      rueckfrageUnumkehrbar({
        titel: STRINGS.dokumentLoeschenTitel,
        koerperHTML: '<p>' + escapeHTML(STRINGS.dokumentLoeschenFrage.replace('{name}', name)) + '</p>',
        bestaetigenLabel: STRINGS.dokumentLoeschenBestaetigen,
        onBestaetigen: (schliessen) => {
          dokumentLoeschen(id);
          stillGesichertMelden(STRINGS.dokumentGeloeschtToast, 'ok');
          schliessen();
          _dokumentPanelNeuRender();
        },
      });
    };
  });
}
