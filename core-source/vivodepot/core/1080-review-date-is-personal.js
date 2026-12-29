
/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-014 · Stufe 3 — Prüfblatt auf der DOKUMENT-Ebene.
   ────────────────────────────────────────────────────────────────────────
   Das Prüfblatt liest jetzt die Dokument-Liste (prueftermineDokumente) statt
   data.erinnerungen. Es reused die ruhige .ampel-*-Optik (44px-Tippflächen,
   AA-Kontrast, Grün-auf-Weiß) — keine neue zweite Tür (Konsequenz 9), nur eine
   Lese-Sicht. Pro Zeile: Farbpunkt (Ampel), Dokument-NAME, „zuletzt aktualisiert"
   (aktualisiertAm), „wieder fällig" (Rhythmus/Ablauf) und zwei Aktionen:
   „Ansehen/bearbeiten" springt via oeffneSektor(doc.sektorId) in den Heimat-
   Bereich UND zum konkreten Dokument über den data-dokument-id-Anker
   (Konsequenz 6); „Als geprüft markieren" setzt aktualisiertAm=heute über den
   Doku-Helfer (dokumentAlsGeprueft). Leerzustand wie gehabt. Die alte
   data.erinnerungen-Lesart ist abgelöst (Strang 1b, Folge-Schuld D1 erledigt). */
/* Gehört eine Prüfzeile der Inhaberin persönlich, nicht dem Betrieb? Nur in einem Produkt, das eingebaute Bereiche ersetzt (Pro): Fristen und
   Dokumente aus den privaten Bereichen (Vorsorge, Gesundheit, Sozialversicherung …) und ihre Ausweise. Das Produkt ohne Ersatz fragt gar
   nicht erst (B02, 01.11.2026). */
function prueftermineIstPersoenlich(r) {
  if (!r) return false;
  if (r.sektorId && _BEREICH_IDS_ERSETZT.includes(r.sektorId)) return true;
  /* Ein Dokument in einem eingebauten Bereich, den Pro behält (Ausweis, Aufenthaltstitel in identity), gehört ebenfalls der Inhaberin: die
     Unterlagen des Betriebs liegen in den eigenen Bereichen des Produkts (B02-Nachtrag, Abnahme am Bild 05.11.2026). Feld- und Listenzeilen
     tragen eine Kennung mit Doppelpunkt und fallen nicht darunter — in identity stehen in Pro auch Angaben des Betriebs. */
  if (r.sektorId && BEREICH_IDS_EINGEBAUT.includes(r.sektorId) && !String(r.id || '').includes(':')) return true;
  return (_BEREICH_ABLAUF.personalDeadlineFields || []).some((f) => String(r.id || '').startsWith('feld:' + _BEREICH_ORTE.person + ':' + f));
}
function prueftermineSektionHTML() {
  // Ohne offenes Depot gilt der Leer-Zustand: die Seite trägt sonst nur ihren Titel (Befund ANSICHT-OHNE-DEPOT-STUMM,
  // tests/ansicht-ohne-depot-nie-stumm.test.js).
  const liste = data ? prueftermineAlle(new Date()) : [];          // Gruppe 1: datiert, mit Ampel — Dokumente UND Felder
  const ohne = data ? prueftermineDokumenteOhneTermin() : [];      // Gruppe 2: undatiert, ruhig

  // ── Leer-Zustand: GAR KEIN Dokument (keine Gruppe) → ruhiger Einführungstext ──
  // (statt der alten „Sobald Sie ein Datum hinterlegen…"-Leerzeile ins Leere).
  if (!liste.length && !ohne.length) {
    return '<section class="ampel-sektion" id="ampel-sektion" aria-label="' + escapeHTML(STRINGS.ampelTitel) + '">' +
      textElement('h2', 'class="ampel-titel"', STRINGS.ampelTitel) +
      textElement('p', 'class="prueftermine-einfuehrung"', STRINGS.prueftermineEinfuehrung) +
      '</section>';
  }

  let h = '';
  // ── Gruppe 1: die eigentliche Prüfliste (nur rendern, wenn Einträge) ──
  if (liste.length) {
    h += '<section class="ampel-sektion" id="ampel-sektion" aria-label="' + escapeHTML(STRINGS.ampelTitel) + '">' +
      textElement('h2', 'class="ampel-titel"', STRINGS.ampelTitel) +
      textElement('p', 'class="ampel-hinweis"', STRINGS.ampelHinweis);
    const rotN = liste.filter(x => x.stufe === 'rot').length;
    const gelbN = liste.filter(x => x.stufe === 'gelb').length;
    if (rotN || gelbN) {
      h += '<p class="ampel-summe">' +
        escapeHTML(STRINGS.ampelZusammenfassung.replace('{rot}', String(rotN)).replace('{gelb}', String(gelbN))) +
        '</p>';
    }
    /* Pro (B02, 01.11.2026): die Fristen des Betriebs stehen vorn, die eigenen Verfügungen der Inhaberin als eigene Gruppe darunter.
       Ein Produkt, das eingebaute Bereiche ersetzt (`_BEREICH_IDS_ERSETZT`, heute Pro), teilt; Privat führt eine Liste wie bisher. */
    const zeileVon = (r) => {
      // Klartext-Kanal (WCAG 1.4.1): der Farbpunkt ist aria-hidden, DIESER Text trägt die
      // Aussage. Grün nennt den nächsten Termin, rot/gelb den Zustand. Praezisierung des
      // frueheren „Aktuell/Bald faellig/Ueberfaellig", nicht Verdopplung.
      let meta;
      if (r.ohneRhythmus) {
        // Datiert, aber kein Rhythmus: eine FESTSTELLUNG, kein Hinweis darauf, dass man einen
        // festlegen sollte. Kein Farbpunkt, kein Status, keine Fälligkeit.
        meta = escapeHTML(STRINGS.prueftermineOhneRhythmus);
      } else {
        let kern;
        /* EINE FRIST SAGT ETWAS ANDERES ALS EIN PRÜFTERMIN (Posten 3, 21.08.2026). „Überfällig"
           heisst bei einer Gültigkeit: erneuern. Bei einer Frist heisst es: vorbei. Der Wortlaut
           ist NICHT neu erfunden — er steht seit dem Erbfall-Blatt im Haus. */
        if (r.istKindDatei) kern = r.hinweis;
        else if (r.istUebergabe) kern = r.hinweis + ' · ' + datumKurzAnzeige(r.faelligAm);
        else if (r.istFrist) {
          kern = (r.tageBis != null && r.tageBis < 0)
            ? satzMit(STRINGS.fristAbgelaufen, { datum: datumKurzAnzeige(r.faelligAm) })
            : satzMit(STRINGS.fristFaelligAm, { datum: datumKurzAnzeige(r.faelligAm) });
        }
        else if (r.stufe === 'rot') kern = STRINGS.prueftermineZeileRot;
        else if (r.stufe === 'gelb') kern = STRINGS.prueftermineZeileGelb;
        else kern = r.faelligAm
          ? STRINGS.prueftermineZeileGruen.replace('{datum}', datumMonatJahr(r.faelligAm))
          : STRINGS.ampelStatusGruen;
        meta = escapeHTML(kern);
        if (r.aktualisiertAm) meta += ' · ' + escapeHTML(STRINGS.prueftermineAktualisiert.replace('{datum}', datumKurzAnzeige(r.aktualisiertAm)));
      }
      // Ereignis-Achse (Zug 2): der Anlass-Grund steht VOR der Zeit-Aussage, nicht statt ihr —
      // „zu prüfen, weil" ist der eigentliche Grund, „Aktuell"/„zuletzt aktualisiert" bleibt
      // sichtbar dazu.
      if (r.ereignisAnlaesse && r.ereignisAnlaesse.length) {
        meta = '<span class="ereignis-anlass">' + escapeHTML(satzMit(STRINGS.ereignisAnlassPraefix, { anlass: textFolge(...r.ereignisAnlaesse.map(a => a.text)) })) + '</span> · ' + meta;
      }
      /* M1 Zug 6 (18.08.2026): die HERKUNFT steht in der Zeile. Eine selbst eingetragene Frist
         erscheint — aber nicht als bestätigte Angabe einer ausstellenden Stelle. Sie steht am
         ENDE der Meta-Zeile, nach dem Zustand: die Frage „wann" kommt vor der Frage „von wem".
         Der Wortlaut ist ein VORSCHLAG und liegt im Satz; hier steht nur, WO er erscheint. */
      // Die Herkunftszeile gilt der GÜLTIGKEIT („selbst eingetragen, nicht von der Stelle
      // bestätigt"). An einer Frist sagt sie nichts: eine Frist ist immer die eigene Angabe.
      /* Herkunft A2 (13.11.2026, Entscheidung zur Anzeige 17.11.2026): eine selbst eingetragene Frist trägt keinen Zusatz; die Herkunft
         bleibt im Stempel, in den Daten und in der Ausgabe (Entscheidung 18.08.2026 „mitgeführt“). Eine eingelesene Frist trägt das
         Zeichen und die Stelle. Probe: tests/herkunft-zeichen-definition.test.js. */
      if (r.herkunftStelle && !r.istFrist) meta += ' · <span class="herkunft-stelle-kurz"><span class="herkunft-zeichen" role="img" aria-label="' +
        escapeAttr(STRINGS.urheberEingelesen) + '"></span>' + escapeHTML(r.herkunftStelle) + '</span>';
      // Ohne Rhythmus: KEIN Farbpunkt (nicht dot-green als „grün getarnt" — es ist kein Zustand).
      const punkt = r.ohneRhythmus ? '' : ('<span class="ampel-dot ' + _ampelDotKlasse(r.stufe) + '" aria-hidden="true"></span>');
      // K1 (K1/K2/K6, 09.08.2026): über _zeileHTML — byte-gleich zum bisherigen Markup
      // (Nachweis: Vorher-Aufnahme und Probe der Zeilenkomponente).
      return _zeileHTML({
        klasse: 'ampel-zeile' + (r.ohneRhythmus ? ' ampel-zeile-ohne-rhythmus' : ''),
        attrs: 'data-dokument-id="' + escapeHTML(r.id) + '"',
        teile: [
          punkt,
          '<div class="ampel-text"><span class="ampel-label">' + escapeHTML(r.name) + '</span>' +
            '<span class="ampel-meta">' + meta + '</span></div>',
          '<div class="ampel-aktionen">' +
            (r.sektorId ? '<button type="button" class="btn btn-sek btn-klein" data-prtm-bearb="' + escapeHTML(r.id) + '">' + escapeHTML(STRINGS.ampelAnsehen) + '</button>' : '') +
            ((r.ereignisAnlaesse && r.ereignisAnlaesse.length)
              ? '<button type="button" class="btn btn-sek btn-klein" data-prtm-ereignis-schliessen="' + escapeHTML(r.id) + '">' + escapeHTML(STRINGS.ereignisAnlassSchliessenKnopf) + '</button>'
              : '') +
            /* KEIN „geprüft" AN EINER FRIST (Posten 3, 21.08.2026). Ein Prüftermin wird
               abgehakt und kommt wieder; eine Frist verstreicht ein einziges Mal. Der Haken
               schriebe ausserdem nach `feldGueltigkeit` — und dort steht eine Frist nicht.
               Ein Knopf, der nichts bewirken kann, ist an dieser Stelle keine Kleinigkeit:
               die Bürgerin hakte ab und hielte die Sache für erledigt. */
            // Eine ältere Kind-Datei wird nicht abgehakt, sondern nachgezogen (U2-ADR-454).
            (r.istKindDatei ? '<button type="button" class="btn btn-sek btn-klein" data-prtm-kind-datei="' + escapeHTML(r.depotUUID) + '">' + escapeHTML(STRINGS.btnKindDateiAktualisieren) + '</button>' :
            (r.istFrist || r.ausZeile) ? '' :
              '<button type="button" class="btn btn-sek btn-klein" data-prtm-geprueft="' + escapeHTML(r.id) + '">' + escapeHTML(STRINGS.ampelGeprueft) + '</button>') +
          '</div>',
        ],
      });
    };
    const persoenlich = _BEREICH_IDS_ERSETZT.length > 0 ? liste.filter(prueftermineIstPersoenlich) : [];
    const betrieb = persoenlich.length ? liste.filter((r) => !persoenlich.includes(r)) : liste;
    if (!betrieb.length) h += textElement('p', 'class="prueftermine-einfuehrung"', STRINGS.prueftermineEinfuehrung);
    else {   // Fertiges, oben maskiertes Markup wird einzeln angehängt, nicht zwischen Tags verkettet.
      h += '<div class="ampel-liste">';
      h += betrieb.map(zeileVon).join('');
      h += '</div>';
    }
    h += '</section>';
    if (persoenlich.length) {
      h += '<section class="prueftermine-ohne" id="prueftermine-persoenlich" aria-label="' + escapeHTML(STRINGS.bereichPersoenlichTitel) + '">' +
        '<h2 class="ampel-titel">' + escapeHTML(STRINGS.bereichPersoenlichTitel) + '</h2><div class="ampel-liste">';
      h += persoenlich.map(zeileVon).join('');
      h += '</div></section>';
    }
  }

  // ── Gruppe 2: „ohne Prüftermin" — ruhige Sektion unter Gruppe 1 (nur, wenn Einträge) ──
  // KEIN Ampelpunkt, KEINE Farbe/Rot: pro Zeile nur Name + dezenter Hinweis + Sprung zum
  // Eintragen (gleicher data-dokument-id / data-prtm-bearb-Sprung wie Gruppe 1).
  if (ohne.length) {
    h += '<section class="prueftermine-ohne" aria-label="' + escapeHTML(STRINGS.prueftermineOhneTitel) + '">' +
      textElement('h2', 'class="ampel-titel"', STRINGS.prueftermineOhneTitel) +
      textElement('p', 'class="ampel-hinweis"', STRINGS.prueftermineOhneHinweis) +
      '<div class="ampel-liste">';
    for (const r of ohne) {
      // Ereignis-Achse (Zug 2): ein Anlass ohne Datum ersetzt die neutrale „kein Prüftermin
      // hinterlegt"-Aussage — der Grund IST hier informativer als die Abwesenheit eines Termins.
      const hatEreignis = r.ereignisAnlaesse && r.ereignisAnlaesse.length;
      const meta = hatEreignis
        ? '<span class="ereignis-anlass">' + escapeHTML(satzMit(STRINGS.ereignisAnlassPraefix, { anlass: textFolge(...r.ereignisAnlaesse.map(a => a.text)) })) + '</span>'
        : escapeHTML(STRINGS.prueftermineOhneZeile);
      h += _zeileHTML({
        klasse: 'ampel-zeile ohne-termin',
        attrs: 'data-dokument-id="' + escapeHTML(r.id) + '"',
        teile: [
          '<div class="ampel-text"><span class="ampel-label">' + escapeHTML(r.name) + '</span>' +
            '<span class="ampel-meta">' + meta + '</span></div>',
          '<div class="ampel-aktionen">' +
            (r.sektorId ? '<button type="button" class="btn btn-sek btn-klein" data-prtm-bearb="' + escapeHTML(r.id) + '">' + escapeHTML(STRINGS.prueftermineOhneEintragen) + '</button>' : '') +
            (hatEreignis ? '<button type="button" class="btn btn-sek btn-klein" data-prtm-ereignis-schliessen="' + escapeHTML(r.id) + '">' + escapeHTML(STRINGS.ereignisAnlassSchliessenKnopf) + '</button>' : '') +
          '</div>',
        ],
      });
    }
    h += '</div></section>';
  }
  return h;
}
// Sprung aus dem Prüfblatt in den Heimat-Bereich UND zum konkreten Dokument
// (data-dokument-id-Anker im Dokument-Panel, Konsequenz 6):
// App betreten (der Bereich inkl. Dokument-Panel ist sofort editierbar), dann scrollIntoView
// zum „dok-<id>"-Anker. Verwaiste/unbekannte id bricht nicht (defensiv).
/* Ein Feld-Termin springt in seinen Bereich und HEBT DAS FELD HERVOR (Produktentscheidung, 17.08.): in dieser Liste ist alles andere anklickbar, eine tote Zeile sähe aus
   wie ein Fehler. Der Anker ist Bereich plus Feld-Id, weil ein Feld keine Dokument-`id` hat. */
function prueftermineSpringeZuFeld(sektorId, feldId) {
  if (!sektorId) return;
  overlayModalSchliessen();
  const app = document.getElementById('app'); if (app && app.classList) app.classList.add('an');
  if (typeof schliesseMenue === 'function') schliesseMenue();
  if (typeof Modus !== 'undefined' && Modus._setzeIntern) Modus._setzeIntern('anker');
  oeffneSektor(sektorId);
  renderSidebar(); renderTopbar(); renderContent();
  // Derselbe rAF-Tick wie beim Dokument-Sprung (M4, 09.08.2026): synchron nach dem
  // `innerHTML=`-Ersatz ist das Ziel noch nicht layoutet, und scrollIntoView bleibt wirkungslos.
  const _naechsterTick = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (fn) => setTimeout(fn, 0);
  _naechsterTick(() => {
    try {
      const el = document.querySelector('[data-feld="' + feldId + '"]');
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (el && el.classList) {
        el.classList.add('feld-hervorgehoben');
        _ohneProzessHalt(setTimeout(() => { try { el.classList.remove('feld-hervorgehoben'); } catch (e) { /* egal */ } }, 2600));
      }
    } catch (e) { /* Sprung ist Komfort, kein Muss */ }
  });
}
function prueftermineSpringeZuDokument(id) {
  // Eine Listenzeile (`zeile:<Bereich>:<Feld>:<Zeile>:<Unterfeld>`) springt in ihren Bereich und hebt die Liste hervor (B02, 01.11.2026: vorher tot).
  const alsZeile = /^zeile:([^:]+):([^:]+):/.exec(String(id || ''));
  if (alsZeile) return prueftermineSpringeZuFeld(alsZeile[1], alsZeile[2]);
  // Feld-Termine tragen ihre Herkunft in der Kennung — hier gabelt der Weg.
  const alsFeld = _feldTerminZerlegen(id);
  if (alsFeld) return prueftermineSpringeZuFeld(alsFeld.sektorId, alsFeld.feldId);
  const doc = dokumentLesen(id);
  if (!doc || !doc.sektorId) return;
  overlayModalSchliessen();
  const app = document.getElementById('app'); if (app && app.classList) app.classList.add('an');
  if (typeof schliesseMenue === 'function') schliesseMenue();
  if (typeof Modus !== 'undefined' && Modus._setzeIntern) Modus._setzeIntern('anker');
  oeffneSektor(doc.sektorId);
  renderSidebar(); renderTopbar(); renderContent();
  // M4 (M3/M4, 09.08.2026, Befund gemessen — nicht nur behauptet): synchron direkt
  // nach dem `innerHTML=`-Ersatz von renderContentInner() hat der Browser das neu eingefügte
  // .doku-panel-Element noch nicht layoutet — scrollIntoView() berechnet dann „nichts zu tun" und
  // bleibt wirkungslos (per Playwright gemessen: #content.scrollTop blieb 0, obwohl das Ziel-
  // Element existierte). Ein requestAnimationFrame-Tick genügt, damit das Layout steht, bevor
  // gescrollt wird — dieselbe Fehlerklasse wie beim Wizard-Scroll (s. Kommentar bei
  // fokusAufBereichsUeberschrift), hier aber nur EIN Tick, kein Wiederholungs-Loop.
  // requestAnimationFrame existiert im Node-Testharness nicht (kein Browser-Fenster) — derselbe
  // Fallback wie an anderen Stellen dieser App für browser-exklusive APIs.
  const _naechsterTick = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (fn) => setTimeout(fn, 0);
  _naechsterTick(() => {
    try {
      const el = document.getElementById('dok-' + id);
      // UX-Befund 14.09.2026 (Nachtrag): der Eintrag ist jetzt selbst ein <details> mit
      // kompaktem Kopf (Ampel/Name/Gültig-ab/Unterzeile) VOR dem Körper — ein Einzeleintrag
      // rendert offen (dokumentPanelHTML, `mehrfach`), sein Körper kann bei vielen Bereichs-
      // Feldern höher sein als der Viewport. `block: 'center'` zentriert dann die MITTE des
      // Elements und schiebt den Kopf (das eigentliche Sprungziel) über den oberen Rand hinaus
      // — gemessen: Kopf bei top < 0, außerhalb des sichtbaren Bereichs. `block: 'start'`
      // bringt den Kopf zuverlässig an den oberen Rand, unabhängig von der Körper-Höhe.
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { /* Sprung ist Komfort, kein Muss */ }
  });
}
function verdrahtePrueftermine(host) {
  if (!host || !host.querySelectorAll) return;
  host.querySelectorAll('[data-prtm-kind-datei]').forEach(b => {
    b.onclick = () => flowKindDateiEinrichten(b.getAttribute('data-prtm-kind-datei'));
  });
  host.querySelectorAll('[data-prtm-bearb]').forEach(b => {
    b.onclick = () => prueftermineSpringeZuDokument(b.getAttribute('data-prtm-bearb'));
  });
  host.querySelectorAll('[data-prtm-geprueft]').forEach(b => {
    b.onclick = () => {
      const _id = b.getAttribute('data-prtm-geprueft');
      const _alsFeld = _feldTerminZerlegen(_id);
      if (_alsFeld) feldAlsGeprueft(_alsFeld.sektorId, _alsFeld.feldId, new Date());
      else dokumentAlsGeprueft(_id, new Date());
      // K2 (09.08.2026): der Schreibvorgang markiert das Depot, seit 22.12.2026 in feldAlsGeprueft und dokumentAlsGeprueft selbst.
      if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.ampelGeprueftToast, 'ok');
      renderContent();   // Prüfblatt frisch aufbauen (Eintrag rückt auf grün)
    };
  });
  // Ereignis-Achse (Zug 2): „Bleibt, wie es ist" — nimmt NUR den/die Ereignis-Anlässe, rührt
  // aktualisiertAm/ablaufDatum/pruefIntervallMonate nicht an (dokumentEreignisSchliessen).
  host.querySelectorAll('[data-prtm-ereignis-schliessen]').forEach(b => {
    b.onclick = () => {
      dokumentEreignisSchliessen(b.getAttribute('data-prtm-ereignis-schliessen'));
      if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.ereignisAnlassSchliessenToast, 'ok');
      renderContent();
    };
  });
}


/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-014 · Stufe 2, Einheit 3 — Eingabe-Panel für Dokumente PRO BEREICH.
   Lebt im Bearbeiten-Modus eines Bereichs (renderSektor), als Panel im Bereich —
   KEIN eigener Navigations-Ort, keine zweite Tür (ADR-014 Konsequenz 9). Nutzt die
   bestehenden Kern-Helfer aus Einheit 1 (dokumentAnlegen/Setzen/Loeschen/AlsGeprueft/
   Felder) und die Standard-Listen aus Einheit 2 (standardDokumenteFuer). Auto-Save-
   konform (mutiert `data` über die Helfer wie das Erinnerungs-Panel). KEIN window.
   confirm/prompt — Lösch-Bestätigung über ui.modal.
   Bewusst NICHT hier: Wizard-gueltigAb (E4), sensibel-Export (E5), Prüfblatt (Stufe 3).
   ════════════════════════════════════════════════════════════════════════ */

// Eintrag-Bezug (M3, 11.08.2026) — Zeilen-Auflösung NUR für vorsorge_instrumente:
// die einzige Liste, auf die heute ein standardDokumente-Katalog-Eintrag zeigt (Zug-0-Messung:
// alle sieben Listenfeld-Referenzen des Katalogs zielen hierauf, keine andere Liste betroffen).
// Der Diskriminant `typ` der Zeile deckt sich 1:1 mit dem standardDokumente-Katalog-`typ` —
// außer für die Arten, die das Modul vorsorge-ablauf unter `standardRows` nennt: dort steht, welches Instrument und welche Art
// (Feld orte.artFeld) die Zeile trägt.
function _vorsorgeInstrumentZeileFuerStandardTyp(standardTyp) {
  try {
    const liste = _vorsorgeZeilen();
    const special = _eigenerWert(_VORSORGE_ABLAUF.standardRows || {}, standardTyp);
    if (special) return liste.find(z => z && instrumentTypeOf(z) === special.instrument && _eigenerWert(z, _VORSORGE_ORTE.artFeld) === special.kind) || null;
    return liste.find(z => z && instrumentTypeOf(z) === standardTyp) || null;
  } catch (e) { return null; }
}

// Reichert eine Standard-Dokument-Feld-Vorverknüpfung (kat.felder) um zeilenId an, WO der
// Diskriminant sie eindeutig auflöst — sonst bleibt die Referenz feld-basiert wie bisher
// (Rettungsfeld-Muster, U2-ADR-050: kein Raten). Reine Funktion, wirft nie, defensiv bei
// fehlendem/leerem felder-Array.
function _standardDokumentFelderMitZeile(felder, standardTyp) {
  if (!Array.isArray(felder)) return [];
  return felder.map(f => {
    if (f && bereichFeldHatRolle(f.sektorId, f.feldId, 'instrumenteListe')) {
      const zeile = _vorsorgeInstrumentZeileFuerStandardTyp(standardTyp);
      if (zeile && zeile.id) return { sektorId: f.sektorId, feldId: f.feldId, zeilenId: zeile.id };
    }
    return { sektorId: f.sektorId, feldId: f.feldId };
  });
}

// Reiner Helfer (testbar): instanziiert ein Standard-Dokument des Bereichs in
// data.dokumente[] — Default-Name/Rhythmus/Feld-Vorverknüpfung aus dem Katalog,
// Heimat-sektorId = der aktuelle Bereich, istStandard:true, quelle:'standard'.
function dokumentAusStandard(typ, sektorId, jetzt) {
  const kat = standardDokumenteFuer(sektorId).find(s => s && s.typ === typ);
  if (!kat) return null;
  return dokumentAnlegen({
    typ: kat.typ,
    name: _dokumentTextsatzText(kat.typ, 'name', kat.name),   // der angelegte Name in der Sprache der Person (PV-DOKUMENTNAME-DE-IM-EN)
    sektorId: sektorId,
    pruefIntervallMonate: (parseInt(kat.empfRhythmusMonate, 10) > 0) ? kat.empfRhythmusMonate : undefined,
    felder: _standardDokumentFelderMitZeile(kat.felder, kat.typ),
    istStandard: true,
    quelle: 'standard',
  }, jetzt);
}

// Rhythmus-Optionen (gleiche Stufen + Strings wie das Erinnerungs-Panel, konsistente UX).
function _dokumentRhythmusOptionenHTML(iv) {
  const n = parseInt(iv, 10) || 0;
  const opt = (v, lbl) => '<option value="' + escapeAttr(v) + '"' + (n === v ? ' selected' : '') + '>' + escapeHTML(lbl) + '</option>';
  const choices = _reminderChoices('list');
  // An interval outside the list (from a module) stays selected until the person picks another one; its wording follows a listed one.
  const muster = choices.find((c) => c.months > 1 && String(c.label).includes(c.months));
  if (n > 0 && !choices.some((c) => c.months === n)) choices.push({ months: n, label: muster ? muster.label.replace(muster.months, n) : n });
  return choices.map((c) => opt(c.months, c.label)).join('');
}

// REINE Render-Funktion (testbar): das Dokument-Panel eines Bereichs als HTML-String.
// Liest data.dokumente[] (gefiltert auf diesen Bereich) + den Standard-Katalog; mutiert
// NICHTS. Niedrigschwellig: einfacher Fall zeigt nur Name/gültig-ab/Rhythmus; die Feld-
// Verknüpfung steckt hinter einem standardmäßig GESCHLOSSENEN <details> (Konsequenz: ADR-014
// Spez. Punkt 5). Verwaiste Verweise brechen nicht (dokumentFelder-Fallback, Konsequenz 8).
// Screenshot-Review Befund B (27.08.2026): für Karten-Leitmuster-Vereinheitlichung geprüft,
// bewusst NICHT auf .feldgruppen-karte umgestellt — dieses Panel (und sein Inhalt: doku-erkannt-
// karte, doku-eintrag, doku-mehr, doku-felder-block) rendert NACH der sek.-Schleife, auf
// Bereichs-Ebene, und ist ein Dokument-Verwaltungswerkzeug (Anlegen-Formular + Listen-Einträge
// mit eigenen Lösch-/Geprüft-Aktionen) — kein themenbezogenes Feld-Formular auf Sektions-Ebene.
/* D1 (30.11.2026): „Wo liegt es?“ mit der Stecknadel und den schon benutzten Orten als Chips (Konzept Tafel 7). Ein Chip
   setzt den Ort ins Feld; das Feld bleibt frei. Ohne benutzte Orte steht nur das Feld. */
function dokumentOrtFeldHTML(id, wert) {
  const orte = ablageorteBenutzt().slice(0, 6);
  return '<div class="doku-feld dok-hinzu-ortfeld"><label class="doku-label" for="' + escapeAttr(id) + '">' + svgIcon(ICONS.mapPin, 'iconText') + ' ' + escapeHTML(STRINGS.dokHinzuOrtFrage) + '</label>' +
    '<input type="text" id="' + escapeAttr(id) + '" class="doku-input" data-dok-hinzu-ort="1" value="' + escapeAttr(wert || '') + '" placeholder="' + escapeAttr(STRINGS.dokHinzuOrtPlatzhalter) + '">' +
    (orte.length ? '<div class="dok-hinzu-chips">' + orte.map((o) => '<button type="button" class="chip dok-hinzu-chip" data-dok-hinzu-ortchip="' + escapeAttr(o) + '">' + escapeHTML(o) + '</button>').join('') + '</div>' : '') +
    '</div>';
}
/* D1: „An Prüfung erinnern“ als Chips (Konzept Tafel 3) als Rhythmus; welche Abstände es gibt, nennt das Modul document-reminders. Der gewählte Abstand steht in einem
   versteckten Feld (Monate, 0 = keine Erinnerung); ein zweiter Klick auf denselben Chip nimmt die Wahl zurück. */
const _DOCUMENT_REMINDERS = _tiefEingefroren(inhaltAusModul('document-reminders', 'objekt'));
/* The intervals of one place (`chips` when a document is added, `list` in the panel) in months, each with its text. Test: tests/document-reminders-module.test.js. */
function _reminderChoices(place) { return (_eigenerWert(_DOCUMENT_REMINDERS, place) || []).map((c) => ({ months: c.months, label: STRINGS[c.text] })); }
function dokumentErinnernHTML(attr) {
  return '<div class="doku-feld dok-hinzu-erinnern" role="group" aria-label="' + escapeAttr(STRINGS.dokHinzuErinnern) + '"><div class="doku-label">' + escapeHTML(STRINGS.dokHinzuErinnern) + '</div>' +
    '<input type="hidden" ' + attr + ' value="0">' +
    '<div class="dok-hinzu-chips">' + _reminderChoices('chips').map((c) => '<button type="button" class="chip dok-hinzu-chip" aria-pressed="false" data-dok-hinzu-monate="' + escapeAttr(c.months) + '">' + escapeHTML(c.label) + '</button>').join('') + '</div></div>';
}
/* D1: das Blatt „Neues Dokument“ nach Foto oder Datei (Konzept Tafel 3). Oben die Datei mit dem Schloss: sie liegt verschlüsselt
   im Depot. Der Name kommt aus dem Dateinamen (ohne Endung). Der Bereich ist der, aus dem das Hinzufügen kam. */
function dokumentHinzufuegenBlattHTML(sektorId, vorschlag) {
  const v = vorschlag || {};
  const sek = SEKTOR_BY_ID[sektorId];
  const name = String(v.dateiname || '').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[_-]+/g, ' ').trim();
  return '<div class="dok-hinzu-blatt">' +
    '<p class="dok-hinzu-datei">' + svgIcon(ICONS.fileText, 'iconButton') + '<span class="dok-hinzu-dateiname">' + escapeHTML(v.dateiname || '') + '</span>' +
      '<span class="dok-hinzu-imdepot">' + svgIcon(ICONS.lock, 'iconNote') + ' ' + escapeHTML(STRINGS.dokHinzuImDepot) + ' · ' + escapeHTML(groesseLesbar(v.groesse || 0)) + '</span></p>' +
    '<div class="doku-feld"><label class="doku-label" for="dok-hinzu-name">' + escapeHTML(STRINGS.dokumentNameLabel) + '</label>' +
      '<input type="text" id="dok-hinzu-name" class="doku-input" data-dok-hinzu-name="1" value="' + escapeAttr(name) + '"></div>' +
    // „Allgemein“ hat keinen Bereich (D3)
    '<div class="doku-feld"><div class="doku-label">' + escapeHTML(STRINGS.dokHinzuBereich) + '</div><p class="dok-hinzu-bereich">' + escapeHTML((sek && sek.label) || mappeBereichLabel(sektorId)) + '</p></div>' +
    dokumentErinnernHTML('data-dok-hinzu-intervall="1"') +
    '<details class="doku-mehr"><summary>' + escapeHTML(STRINGS.dokHinzuWeitere) + '</summary>' +
      dokumentOrtFeldHTML('dok-hinzu-ort', '') +
      '<label class="mappe-sensibel-zeile"><input type="checkbox" data-dok-hinzu-sensibel="1"> ' + escapeHTML(STRINGS.mappeSensibelFrage) + '</label>' +
    '</details>' +
    '</div>';
}
