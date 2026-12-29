
// Situationsblatt-Ziel braucht dieselbe Vorschau-Absicherung wie waehleAnlass/waehleLage — anders
// als diese ruft oeffneSituation() sie NICHT selbst auf (sie setzt nur aktive Ansicht/ID).
function _sucheOeffneSituation(situationId) {
  const weiter = () => { betreteApp(); oeffneSituation(situationId); };
  if (!data) { flowDepotAnlegen(weiter); } else { weiter(); }
}

// Ein Bereich oder einer seiner Abschnitte: den Bereich öffnen und den Abschnitt anspringen (Anker sek-<id>).
function _sucheOeffneBereich(sektorId, sektionId, elementId) {
  const weiter = () => {
    betreteApp(); oeffneSektor(sektorId);
    if (!(sektionId || elementId) || typeof setTimeout !== 'function') return;
    setTimeout(() => {
      const el = document.getElementById(elementId || ('sek-' + sektionId));
      try { if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); } catch (_) {}
    }, 60);
  };
  if (!data) { flowDepotAnlegen(weiter); } else { weiter(); }
}

// Ein Feld: den Bereich öffnen, zum Feld springen und den Fokus hineinsetzen (oeffneSektorFeld); findet sich das Feld nicht, bleibt der Abschnitt das Ziel.
function _sucheOeffneFeld(sektorId, feldId, sektionId) {
  const weiter = () => {
    betreteApp(); oeffneSektorFeld(sektorId, feldId);
    let da = false;
    try { da = !!(document.querySelector('[data-feld="' + feldId + '"]') || document.querySelector('[data-feld-liste="' + feldId + '"]')); } catch (_) { da = false; }
    if (!da && sektionId && typeof setTimeout === 'function') {
      setTimeout(() => { const el = document.getElementById('sek-' + sektionId); try { if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); } catch (_) {} }, 60);
    }
  };
  if (!data) { flowDepotAnlegen(weiter); } else { weiter(); }
}

function _sucheOeffneAngehoerigenBlatt(blattId) {
  const weiter = () => { betreteApp(); oeffneAngehoerigenBlatt(blattId); };
  if (!data) { flowDepotAnlegen(weiter); } else { weiter(); }
}

// Eine Vorlage ab Werk mit Karte (Vorbereitungsauszug): der Treffer öffnet den Auszug selbst, derselbe Weg wie ihr Knopf.
function _sucheOeffneVorlage(vorlageId) {
  const weiter = () => { betreteApp(); dokumentOeffnen(vorlageId); };
  if (!data) { flowDepotAnlegen(weiter); } else { weiter(); }
}
/* Die Vorlagen ab Werk als Suchziele (11.10.2026). Bis hierher kannte die Suche nur Anlässe, Bausteine und Blätter;
   ein Auszug, der in einem Abschnitt eines Bereichs hängt, war nur zu finden, wenn man den Abschnitt kannte.
   Gelesen wird die Saat des Produkts, nicht das Depot (der Katalog bleibt ohne `data` und ist vor und nach dem Öffnen
   eines Depots derselbe; `_abWerkLogikModule` taugt dafür nicht, es wird beim Öffnen aus dem Depot nachgesät). Titel und Suchwörter kommen
   aus dem Textsatz der Vorlage (`dokument.<id>.name`, `dokument.<id>.suchbegriffe`, durch „|“ getrennt); das Gerüst
   nennt keine Vorlage.
   Jede Vorlage mit Ausgabe ist ein Suchziel, nicht nur die mit Auszugskarte (28.10.2026, Befund PRO-SUCHE-OHNE-VORLAGEN): die
   Auszüge und Vorlagen von Pro stehen als Karte im Regal, nicht in einem Abschnitt, und waren darum nur dort zu finden. */
function _sucheVorlagenEintraege() {
  const eintraege = [];
  let saat = [];
  try { saat = _logikModulAbWerkSeed(); } catch (_) { saat = []; }
  for (const logik of saat) {
    if (!logik || !logik.dokAusgabe) continue;
    const typ = _typFuerModulId(logik.id);
    const woerter = String(_dokumentTextsatzText(typ, 'suchbegriffe', '')).split('|').map((w) => w.trim()).filter(Boolean);
    eintraege.push({ label: _dokumentTextsatzText(typ, 'name', _logikModulTitel(logik)), quelle: 'vorlage', vorlage: logik.id, alltag: woerter, ziel: () => _sucheOeffneVorlage(logik.id) });
  }
  return eintraege.sort((a, b) => (a.vorlage < b.vorlage ? -1 : (a.vorlage > b.vorlage ? 1 : 0)));
}

// Reine Katalog-Zusammenführung — KEIN `data`-Zugriff, nur die drei statischen/registrierten
// Register. `umsehen` (Demo-Einstieg) hat kein eigenes Thema und ist kein sinnvolles Suchziel.
function _sucheKatalogAufbauen() {
  const eintraege = [];
  for (const a of anlaesseAlle().concat(_dynamischeAnlaesse)) {
    if (a.id === 'umsehen') continue;
    eintraege.push({ label: a.label, quelle: 'anlass', alltag: _sucheAlltag(a.id) || [], ziel: () => waehleAnlass(a.id) });
  }
  for (const b of BAUSTEINE) {
    eintraege.push({ label: b.name, quelle: 'baustein', alltag: _sucheAlltag(b.id) || [], ziel: () => waehleLage(b.id) });
  }
  for (const s of situationenAlle().filter((x) => _situationSichtbarInAuswahl(x.id))) {
    eintraege.push({ label: s.titel, quelle: 'situation', alltag: _sucheAlltag(s.id) || [], ziel: () => _sucheOeffneSituation(s.id) });
  }
  // ANG1: die Angehörigen-Blätter der geladenen Vorlagen — ohne diesen Eintrag wären sie im Kern nicht erreichbar.
  for (const s of _angSituationenFuerAnzeige()) {
    eintraege.push({ label: s.titel, quelle: 'angehoerigenBlatt', alltag: [], ziel: () => _sucheOeffneAngehoerigenBlatt(s.id) });
  }
  for (const e of _sucheVorlagenEintraege()) eintraege.push(e);
  // Die Bereiche und ihre Abschnitte (UX-Durchsicht 03.10.2026): „Haustier“ fand den Abschnitt „Haustiere“ nicht.
  for (const s of bereicheAlle()) {
    if (!s || !s.id || !s.label) continue;
    eintraege.push({ label: s.label, quelle: 'bereich', alltag: _sucheAlltag(s.id) || [], ziel: () => _sucheOeffneBereich(s.id) });
    for (const sek of (s.sektionen || [])) {
      if (!sek || !sek.id || !sek.label || sek.label === s.label) continue;
      eintraege.push({ label: sek.label, quelle: 'abschnitt', alltag: _sucheAlltag(s.id + '#' + sek.id) || [],
        ziel: () => _sucheOeffneBereich(s.id, sek.id) });
    }
    /* Die Felder über ihren Namen (Befund EN-SUCHE-OHNE-TREFFER, 18.11.2026): „allergy“ fand im englischen Sub-Depot nichts, „Allergie“
       auf Deutsch ebenso wenig, weil der Katalog nur Bereichs- und Abschnittsnamen kannte. Der Name kommt aus der Felddefinition in der
       Anzeigesprache; der Treffer nennt Bereich und Feld und öffnet den Abschnitt. Wächter: tests/suche-feldnamen-je-sprache.test.js. */
    for (const sek of (s.sektionen || [])) {
      for (const f of ((sek && sek.felder) || [])) {
        if (!f || !f.id || !f.label) continue;
        // Ein Feld, das so heißt wie sein Abschnitt oder Bereich, ist kein zweiter Treffer (SUCHE-OHNE-FELDNAMEN, Entscheid 02.12.2026).
        const _fl = String(f.label).trim().toLowerCase();
        if (_fl === String(s.label).trim().toLowerCase() || (sek && sek.label && _fl === String(sek.label).trim().toLowerCase())) continue;
        // Das Deckblatt-Foto steht in keiner Karte, nur am Kreis oben (FOTO-ABSCHNITT-DOPPELT): der Treffer springt dorthin.
        const _fotoKreis = s.deckblatt && s.deckblatt.fotoFeld === f.id ? 'deckblatt-foto' : '';
        eintraege.push({ label: f.label, quelle: 'feld', bereichId: s.id, feldId: f.id, bereich: s.label, pfad: uiPath([s.label, f.label]),
          alltag: [], ziel: () => (_fotoKreis ? _sucheOeffneBereich(s.id, sek && sek.id, _fotoKreis) : _sucheOeffneFeld(s.id, f.id, sek && sek.id)) });
      }
    }
  }
  return eintraege;
}

/* Die eigenen Angaben der Person als Suchziele (Befund SUCHE-FINDET-EIGENE-ANGABE-NICHT, 13.11.2026). Der Katalog oben kennt nur,
   was das Produkt mitbringt; wer eine eingetragene Praxis über ihren Namen wiederfinden wollte, bekam „keine Treffer“. Gelesen wird
   bei jeder Eingabe aus dem offenen Depot (`data.sektoren`), Text über `feldWertText`, Listen je Eintrag und Unterfeld. Es entsteht
   kein Index, nichts wird gespeichert, nichts verlässt das Gerät. Ohne offenes Depot: keine Einträge.
   Noch nicht durchsucht: `data.situationen` und `data.feldGueltigkeit` (in der Probe als offen geführt). */
function _sucheAngabeZeile(text, t, st) {
  const zeilen = String(text || '').split('\n').map((z) => z.trim()).filter(Boolean);
  const z = zeilen.find((x) => { const l = x.toLowerCase(); return l.indexOf(t) !== -1 || l.indexOf(st) !== -1; }) || zeilen[0] || '';
  if (z.length <= 80) return z;
  const l = z.toLowerCase();
  const pos = Math.max(l.indexOf(t), 0);
  const von = Math.max(0, Math.min(pos - 20, z.length - 80));
  return (von > 0 ? '…' : '') + z.slice(von, von + 80).trim() + (von + 80 < z.length ? '…' : '');
}
function _sucheAngabenEintraege(passt, t, st) {
  if (!data || !data.sektoren || typeof data.sektoren !== 'object') return [];
  const raus = [];
  const nimm = (s, sek, feld, roh, feldId, feldLabel) => {
    if (!feld || !feldEingetragen(feld, roh)) return;
    let text = '';
    try { text = feldWertText(feld, roh, { leer: '' }); } catch (_) { return; }   // leer: nichts anzuzeigen, kein Treffer
    if (!text || !passt(text)) return;
    raus.push({ label: _sucheAngabeZeile(text, t, st), quelle: 'angabe', bereichId: s.id, bereich: s.label,
      pfad: uiPath([s.label, feldLabel].filter(Boolean)), ...sucheHerkunft(s.id, feldId), alltag: [], ziel: () => _sucheOeffneBereich(s.id, sek && sek.id) });
  };
  for (const s of bereicheAlle()) {
    const werte = s && s.id ? data.sektoren[s.id] : null;
    if (!werte || typeof werte !== 'object') continue;
    for (const sek of (s.sektionen || [])) {
      for (const f of ((sek && sek.felder) || [])) {
        const roh = werte[f.id];
        if (f.typ === 'liste' && Array.isArray(roh) && Array.isArray(f.unterFelder) && f.unterFelder.length) {
          for (const e of roh) for (const uf of f.unterFelder) nimm(s, sek, uf, e && e[uf.id], f.id, f.label);
        } else {
          nimm(s, sek, f, roh, f.id, f.label);
        }
      }
    }
  }
  return raus;
}

/* Die Dokumente des Depots als Suchziele (U-8, D97, 16.11.2026): nach Titel und Typ, aus `data.dokumente`, wie das Prüfblatt sie
   nennt (_pruefterminDokumentName). Der Treffer öffnet den Bereich des Dokuments. Dünne Ablehnungen der Erkennung zählen nicht. */
function _sucheDokumenteEintraege(passt) {
  const reg = (data && Array.isArray(data.dokumente)) ? data.dokumente : [];
  const raus = [];
  for (const doc of reg) {
    if (!doc || typeof doc !== 'object' || doc.quelle === 'erkannt-abgelehnt') continue;
    const kat = standardDokumenteFuer(doc.sektorId).find((k) => k && k.typ === doc.typ);
    const name = String(_pruefterminDokumentName(doc, kat) || '').trim();
    const typ = kat ? String(_dokumentTextsatzText(doc.typ, 'name', kat.name) || '') : '';
    if (!name || !(passt(name.toLowerCase()) || (typ && passt(typ.toLowerCase())))) continue;
    // Der Bereichsname im Pfad kommt wie bei den Angaben aus bereicheAlle(), nicht aus dem Anzeige-Index (tools/anzeige-index-leser.js).
    const sek = bereicheAlle().find((b) => b && b.id === doc.sektorId);
    raus.push({ label: name, quelle: 'dokument', pfad: uiPath([sek && sek.label, typ && typ !== name ? typ : ''].filter(Boolean)),
      alltag: [], ziel: () => _sucheOeffneBereich(doc.sektorId) });
  }
  return raus;
}
/* Befehle (U-8, D99): was man im Depot tut, ohne erst den Knopf zu suchen. Dieselben Wege und Namen wie die Knöpfe der Seitenleiste;
   nur bei offenem Depot. */
function _sucheBefehleEintraege() {
  if (!data) return [];
  const raus = [{ label: STRINGS.navWeitergeben, quelle: 'befehl', alltag: [], ziel: () => flowHerausgebenZentral() }];
  // Weg zur Patientenkurzakte: ein Treffer führt in das Herausgeben-Fenster des Anlasses mit IPS-Ausgabe (Suchtreffer, dann Herausgeben).
  // Die Suchwörter stehen im Textsatz der Sprache (suche:alltag.<id>), wie die jeder Kachel; das Template trägt keine Sprache.
  const kzId = summaryOccasionId();
  if (kzId) raus.push({ label: STRINGS.herausgebenKurzakteBefehl, quelle: 'befehl', kurzakte: kzId, alltag: _sucheAlltag(kzId) || [], ziel: () => flowAnlassExport(kzId) });
  if (_cardInProduct()) raus.push({ label: _quickText('title'), quelle: 'befehl', alltag: [], ziel: () => openQuickView() });
  return raus;
}
// Gruppen der Palette (U-8, Dummy „Angaben · Dokumente · Erledigen“): Bereiche und Abschnitte sind Orte der Angaben; Anlässe, Lebenslagen,
// Blätter, Auszüge und Befehle sind etwas zu erledigen. Eine leere Gruppe erscheint nicht.
const SUCHE_GRUPPEN = Object.freeze(['angaben', 'dokumente', 'erledigen']);
function _sucheGruppe(e) {
  const q = e && e.quelle;
  if (q === 'angabe' || q === 'feld' || q === 'bereich' || q === 'abschnitt') return 'angaben';
  return q === 'dokument' ? 'dokumente' : 'erledigen';
}
const SUCHE_GRUPPE_LABEL = Object.freeze({
  angaben: () => STRINGS.sucheGruppeAngaben,
  dokumente: () => STRINGS.sucheGruppeDokumente,
  erledigen: () => STRINGS.sucheGruppeErledigen,
});
// Der Pfad eines Treffers (D98): „Bereich › Feld“ bei Angaben, „Bereich › Abschnitt“ bei Abschnitten, sonst die Art des Ziels.
function _suchePfad(e) {
  if (!e) return '';
  if (e.pfad) return e.pfad;
  return _sucheQuelleText(e);
}
// Das Quellen-Icon (D98): die Initiale der Herkunft bei Angaben, ein Dokument bei Dokumenten, ein Pfeil bei allem, was man erledigt.
function _sucheQuelleIcon(e) {
  if (e && e.quelle === 'angabe') return e.initiale ? escapeHTML(e.initiale) : '';   // eigene Angabe: ohne Zeichen (17.11.2026)
  if (e && e.quelle === 'dokument') return svgIcon(ICONS.fileText, 'iconText');
  return svgIcon(ICONS.chevronRight, 'iconText');
}
// „Als neue Angabe eintragen“ (D100) führt in den zuletzt geöffneten Bereich, ohne einen den ersten.
function _sucheNeueAngabeZiel() {
  const alle = bereicheAlle();
  return (alle.find((b) => b && b.id === aktiverSektorId) || alle[0] || {}).id || null;
}

// Wortformen: ein einfacher Stamm, damit „Haustier“ „Haustiere“ findet und umgekehrt. Kein Wörterbuch: nur die
// häufigsten Endungen, und nur, wenn mindestens vier Zeichen bleiben.
const _SEARCH_ENDINGS = (_SPRACH_RAHMEN.searchEndings || []).filter((e) => /^\p{L}{1,8}$/u.test(e));
const _SEARCH_STEM = _SEARCH_ENDINGS.length ? new RegExp('^(.{4,}?)(?:' + _SEARCH_ENDINGS.join('|') + ')$', 'u') : null;
function _sucheStamm(w) {
  const t = String(w || '').toLowerCase();
  // Die Endungen nennt das Inhalts-Modul `sprach-rahmen` für alle Sprachen zusammen (EN-SUCHE-OHNE-TREFFER: ein Wort und seine Mehrzahl teilen den Stamm).
  const m = _SEARCH_STEM && _SEARCH_STEM.exec(t);
  return m ? m[1] : t;
}

// Treffer für einen getippten Text: Label ODER ein hinterlegter Alltagsbegriff enthält den
// getrimmten, kleingeschriebenen Suchtext — dasselbe Muster wie die Personen-Vorschläge
// (vorschlaegeFuer in _refMehrfachVerdrahten). Die Liste zeigt höchstens SUCHE_LISTE_MAX (14.11.2026: mehr als fünf);
// gibt es mehr, führt die letzte Zeile zur Trefferseite mit allen (_sucheAlleTreffer).
const SUCHE_LISTE_MAX = 8;
function _sucheTreffer(text) {
  // Die besten SUCHE_LISTE_MAX nach Rang, gezeigt nach Gruppen (stabil: innerhalb der Gruppe bleibt der Rang).
  const t = _sucheAlleTreffer(text).slice(0, SUCHE_LISTE_MAX).map((e, i) => ({ e, i, g: SUCHE_GRUPPEN.indexOf(_sucheGruppe(e)) }));
  return t.sort((a, b) => a.g - b.g || a.i - b.i).map((x) => x.e);
}
function _sucheAlleTreffer(text) {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return [];
  const st = _sucheStamm(t);
  const passt = (w) => { const x = String(w || '').toLowerCase(); return x.indexOf(t) !== -1 || x.indexOf(st) !== -1; };
  // Rang: ganzer Name gleich vor Namensanfang vor Name enthält vor Alltagswort — damit „Haustiere“ nicht hinter
  // fünf längeren Treffern verschwindet.
  const rang = (e) => {
    const l = String(e.label || '').toLowerCase();
    if (l === t || _sucheStamm(l) === st) return 0;
    if (l.indexOf(t) === 0 || l.indexOf(st) === 0) return 1;
    if (passt(l)) return 2;
    return (e.alltag || []).some(passt) ? 3 : 9;
  };
  // Eigene Angaben stehen nach den genauen Namenstreffern des Katalogs (Rang 0/1) und vor dem Rest; die wortgleiche zuerst.
  // Ein Feld (SUCHE-OHNE-FELDNAMEN) steht hinter den Namen und Alltagswörtern des Katalogs, damit seine vielen Treffer „Vorrat“ →
  // Krisenvorsorge nicht aus der kurzen Liste drängen; ein wortgleicher Feldname steht vorn.
  const rangKatalog = (e) => { const r = rang(e); return (e.quelle !== 'feld' || r >= 9) ? r : (r === 0 ? 1.1 : 3.5); };
  const katalog = _sucheKatalogAufbauen().map((e, i) => ({ e, i, r: rangKatalog(e) }));
  const eigene = _sucheAngabenEintraege(passt, t, st).concat(_sucheDokumenteEintraege(passt))
    .map((e, i) => ({ e, i: katalog.length + i, r: String(e.label).toLowerCase() === t ? 1.2 : 1.5 }));
  const befehle = _sucheBefehleEintraege().map((e, i) => ({ e, i: katalog.length + eigene.length + i, r: rang(e) }));
  return katalog.concat(eigene, befehle).filter((x) => x.r < 9)
    .sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.e);
}

// DOM-Verdrahtung — eigenständig, siehe Kommentar oben. Aufgerufen aus renderSidebar()
// (Nachtrag 02.08.2026, :19346) — stand ursprünglich in renderWelcome(), s. :15671.
function _sucheVerdrahten() {
  const eingabe = document.getElementById('suche-eingabe');
  const liste = document.getElementById('suche-vorschlaege');
  if (!eingabe || !liste) return;
  let aktivIdx = -1;
  let aktuelleTreffer = [];

  const verbergen = () => {
    liste.hidden = true; liste.innerHTML = ''; aktivIdx = -1; aktuelleTreffer = [];
    try { eingabe.setAttribute('aria-expanded', 'false'); } catch (_) {}
  };

  // Die Palette (U-8a) schließt mit dem Fokus: nach einer Wahl, nach „Als neue Angabe“ und mit Escape verlässt der Fokus das Feld.
  const schliessen = () => { verbergen(); eingabe.value = ''; try { eingabe.blur(); } catch (_) {} };

  const waehleTreffer = (treffer) => {
    schliessen();
    try { treffer.ziel(); }
    catch (e) { try { ui.toast((STRINGS && STRINGS.anlegenFehler) || 'aktion-fehlgeschlagen', 'fehler'); } catch (_) {} }
  };

  // D100: in den zuletzt geöffneten Bereich, dort trägt die Person die Angabe ein.
  const neueAngabe = () => {
    const ziel = _sucheNeueAngabeZiel();
    schliessen();
    if (ziel) _sucheOeffneBereich(ziel);
  };

  const zeigen = () => {
    const roh = String(eingabe.value || '');
    if (!roh.trim()) { verbergen(); return; }
    aktuelleTreffer = _sucheTreffer(roh);
    // Mehr Treffer als die Liste fasst: die letzte Zeile führt zur Trefferseite mit allen (ein Pfeil statt eines Satzes).
    const alle = aktuelleTreffer.length < SUCHE_LISTE_MAX ? aktuelleTreffer : _sucheAlleTreffer(roh);
    if (alle.length > SUCHE_LISTE_MAX) {
      const suchtext = roh.trim();
      aktuelleTreffer.push({ label: STRINGS.sucheAlleTreffer.replace('%s', String(alle.length)), quelle: 'alle', alle: true,
        ziel: () => oeffneSuchtreffer(suchtext) });
    }
    if (!aktuelleTreffer.length) {
      // Klare, ruhige Leermeldung — kein Fehlerton, kein Toast (Zug 3). Bei offenem Depot mit dem Weg zur neuen Angabe (U-8, D100).
      let leer = '<li class="suche-leer" role="status">';
      leer += escapeHTML(STRINGS.sucheKeineTreffer.replace('%s', roh.trim()));
      if (data && _sucheNeueAngabeZiel()) {
        leer += ' <button type="button" class="suche-leer-neu" data-suche-neu="1">';
        leer += escapeHTML(STRINGS.sucheAlsNeueAngabe);
        leer += '</button>';
      }
      leer += '</li>';
      liste.innerHTML = leer;
      liste.hidden = false; aktivIdx = -1;
      try { eingabe.setAttribute('aria-expanded', 'true'); } catch (_) {}
      const neu = liste.querySelector('[data-suche-neu]');
      if (neu) beimLoslassenAusfuehren(neu, neueAngabe);
      return;
    }
    // Gruppen mit Kopf (U-8, D99), je Treffer das Quellen-Icon und der Pfad (D98). Leere Gruppen erscheinen nicht.
    let html = '';
    let gruppe = null;
    aktuelleTreffer.forEach((e, i) => {
      const g = e.alle ? gruppe : _sucheGruppe(e);
      if (g !== gruppe) {
        gruppe = g;
        html += '<li class="suche-gruppe" role="presentation">';
        html += escapeHTML(_eigenerWert(SUCHE_GRUPPE_LABEL, g)());
        html += '</li>';
      }
      html += '<li role="option" data-idx="' + escapeAttr(i) + '">';
      if (e.alle) {
        html += '<span class="suche-treffer-label">' + escapeHTML(e.label) + '</span>';
        html += '<span class="suche-treffer-quelle suche-alle-pfeil" aria-hidden="true">';
        html += svgIcon(ICONS.chevronRight, 'iconText');
        html += '</span>';
      } else {
        html += '<span class="suche-quelle-i" aria-hidden="true">';
        html += _sucheQuelleIcon(e);
        html += '</span>';
        html += '<span class="suche-treffer-label">' + escapeHTML(e.label) + '</span>';
        if (e.herkunftZeile) html += '<span class="sr-only">' + escapeHTML(e.herkunftZeile) + '</span>';
        html += '<span class="suche-treffer-quelle">' + escapeHTML(_suchePfad(e)) + '</span>';
      }
      html += '</li>';
    });
    liste.innerHTML = html;
    liste.hidden = false; aktivIdx = -1;
    try { eingabe.setAttribute('aria-expanded', 'true'); } catch (_) {}
    liste.querySelectorAll('li[data-idx]').forEach((li, i) => {
      beimLoslassenAusfuehren(li, () => waehleTreffer(aktuelleTreffer[i]));
    });
  };

  eingabe.oninput = zeigen;
  // Palette (U-8a): solange das Feld den Fokus hat, trägt es die Klasse suche-offen; ab 768 px stellt das Erscheinungsbild es dann
  // als Palette über einem Schleier dar (grundlage.css). Am Handy sitzt das Feld in der Seitenleiste und bleibt dort.
  const feld = eingabe.parentElement;
  const offen = (an) => { try { if (feld && feld.classList) feld.classList.toggle('suche-offen', an); } catch (_) {} };
  eingabe.onfocus = () => { offen(true); if (String(eingabe.value || '').trim()) zeigen(); };
  eingabe.onblur = () => { offen(false); verbergen(); sucheLupeSchliessen(); };
  eingabe.onkeydown = (e) => {
    if (e.key === 'Escape') { if (!liste.hidden) e.preventDefault(); schliessen(); return; }
    const items = liste.hidden ? [] : Array.prototype.slice.call(liste.querySelectorAll('li[data-idx]'));
    if (e.key === 'ArrowDown') { if (!items.length) return; e.preventDefault(); aktivIdx = Math.min(aktivIdx + 1, items.length - 1); }
    else if (e.key === 'ArrowUp') { if (!items.length) return; e.preventDefault(); aktivIdx = Math.max(aktivIdx - 1, 0); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      // D101: ohne Pfeilwahl wählt Enter den ersten sichtbaren Treffer; ohne Treffer führt es zur neuen Angabe.
      if (liste.hidden) return;
      const wahl = aktuelleTreffer[aktivIdx >= 0 ? aktivIdx : 0];
      if (wahl) waehleTreffer(wahl);
      else if (liste.querySelector('[data-suche-neu]')) neueAngabe();
      return;
    }
    else return;
    items.forEach((li, i) => li.classList.toggle('suche-aktiv', i === aktivIdx));
  };
  // Umbau nach dem Desktop-Dummy (U-3, Schritt 3, 15.11.2026): Cmd K (Mac) bzw. Strg K springt in die Suche oben; einmal je Seite verdrahtet.
  if (!window.__vdSucheKurz) {
    window.__vdSucheKurz = true;
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && String(e.key).toLowerCase() === 'k') {
        const f = document.getElementById('suche-eingabe');
        if (f && f.offsetParent !== null) { e.preventDefault(); f.focus(); f.select(); }
      }
    });
  }
}

function renderWelcome() {
  // Vorführung: es gibt keinen Willkommensschirm — jeder Weg dorthin beginnt die Vorführung neu.
  if (vorfuehrungGebacken()) { vorfuehrungStarten(); return; }
  // Jeder Aufruf hier heißt: die App wird gerade verlassen oder neu betreten — der nächste
  // betreteApp()-Aufruf ist wieder ein ECHTER Ersteintritt (Nachtrag Suchfunktion, 02.08.2026).
  _appBereitsBetreten = false;
  // Weg 1 (Eingangsschirm, 20.07.2026): zentrale Aufräumung, statt sie den Aufrufern
  // zu überlassen (dieselbe Lehre wie die refMehrfach-Attribut-Allowlist — eine Regel, die an
  // jeder Aufrufstelle einzeln eingehalten werden muss, fällt still durch). Die bestehende
  // imVorschau()-Unterscheidung bleibt tragend, nicht neu erfunden: eine ECHTE, passwortgeschützte
  // Sitzung wird vollständig abgeräumt (data/Session + DOM); eine passwortlose VORSCHAU-Sitzung
  // bleibt bewusst erhalten — sonst ginge beim bloßen „zurück" aus der Anlass-Auswahl echte,
  // noch ungesicherte Vorschau-Eingabe verloren, die es vorher nicht gab. Kaltstart/Crypto-
  // Overlay: `data` ist ohnehin leer (oder schon zuvor genullt), kein Eingriff nötig — beides
  // idempotent, ein wiederholter Aufruf schadet nicht.
  if (data && !imVorschau()) {
    _depotSpeicherZuruecksetzen();
    _eingangsschirmDomAufraeumen();
  } else if (data) {   // Vorschau: ihre Eingaben bleiben, Vollbild und Stimme nicht
    try { vorleseStoppen(); } catch (_) {}
    _startGeruestHerstellen(true);
  }
  const el = document.getElementById('overlay-inhalt');
  // „Startseite und Oberfläche" (12.08.2026, Zug 3, Posten 15 Entscheidung C): eigener,
  // abgesetzter Block ZWISCHEN den Haupt-Eintritten und den zwei dezenten Links (Vertrauensperson-
  // Eintritt hier + die zwei Fußzeilen-Links darunter) — vorher Fuß-Block NACH sechs vorausgehenden
  // interaktiven Elementen, im Ton eines beiläufigen Tipps. Ton bleibt Empfehlung, nicht
  // Handlungsschritt: eigener Titel macht das ausdrücklich, `_installBlockHTML()` selbst bleibt
  // UNVERÄNDERT (dieselbe Quelle wie in den Einstellungen, die dort ihre eigene Überschrift trägt —
  // kein doppelter Titel dort). Fällt ganz weg (leerer Block), wenn nichts zu zeigen ist.
  const installBlockInhalt = _installBlockStartseiteHTML();   // P08: passiver Hinweis nur am Handgerät
  const installBlock = installBlockInhalt
    // Kein eigenes Icon am Titel: `installBlockInhalt` selbst traegt bereits eines
    // (Install-Knopf ODER .webapp-hinweis, s. `_installBlockHTML()`) — ein zweites daneben
    // waere blosse Verdopplung, kein zusaetzliches Signal.
    ? '<div class="install-empfehlung"><p class="install-empfehlung-titel">' +
        escapeHTML(vorDepotText('installEmpfehlungTitel')) + '</p>' +
        '<div class="vd-install-block-host" id="vd-install-block">' + installBlockInhalt + '</div></div>'
    : '<div class="vd-install-block-host" id="vd-install-block"></div>';
  // Vorlesen-Knopf der Einführung — nur, wenn die Sprachausgabe (Web Speech API) verfügbar ist.
  // Gestalt der Karte (btn-sek), nicht der Kopfzeile: `a11y-btn` trägt helle Schrift für die dunkle Kopfzeile und war auf der
  // weißen Startkarte unsichtbar, aber fokussierbar (Befund 03.10.2026, v894; Probe tests/e2e/knopf-kontrast.spec.js).
  const vorleseBlock = vorleseVerfuegbar()
    ? '<div class="vd-abstand-3"><button type="button" class="btn btn-sek btn-klein vorlese-knopf" id="vorlese-sicht" aria-pressed="false"' +
      ' aria-label="' + escapeHTML(vorDepotText('a11yVorlesen')) + '" title="' + escapeHTML(vorDepotText('a11yVorlesen')) + '">' +
      svgIcon(ICONS.volume2, 'iconButton') + ' <span class="vorlese-text">' + escapeHTML(vorDepotText('vorleseSichtKnopf')) + '</span></button></div>'
    : '';
  el.innerHTML =
    // Kopf: Logo/Markenzug moderat, zentriert; darunter ein ruhiger, einheitlicher Untertitel-Block.
    '<div class="welcome-kopf">' +
      // Vor-Depot-Sprachschalter (Strang 4, 27.08.2026): sprachneutrales Globus-Icon + fester
      // Anker „English/Deutsch" — dieselbe Form wie der Modul-Knopf-Anker in den Einstellungen
      // (Strang 1), damit ein Blick genügt, auch ohne den umgebenden Text zu lesen.
      vorDepotSprachKnopfHTML() +
      '<h1 class="welcome-brand" id="overlay-titel">' + _vdBildmarkeHTML('welcome-logo-mark') +
      '<span class="welcome-wort">' + _wortmarkeHTML('-d') + '</span></h1>' +
      '<p class="welcome-sub" id="w-leitsatz">' + escapeHTML(vorDepotText('welcomeLeitsatz')) + '</p>' +
      '<p class="welcome-sub">' + escapeHTML(vorDepotText('appTagline')) + '</p>' +
      '<p class="welcome-sub">' + escapeHTML(vorDepotText('welcomeUnterzeile')) + '</p>' +
    '</div>' +
    // Hinweis im Fluss: kein automatisches Speichern auf diesem Gerät (Funktionsprobe, s. internSpeicherProbeStarten). Immer im Dokument,
    // damit die Probe ihn nachträglich einblenden kann; role="status" meldet ihn Vorleseprogrammen, ohne zu unterbrechen.
    '<p class="welcome-hinweis" id="w-speicher-hinweis" role="status" hidden>' + escapeHTML(STRINGS.internSpeicherProbeFehlgeschlagen) + '</p>' +
    // Der Willkommens-/Eingangsschirm zeigt KEINEN Dokumenten-Stand mehr (Datenschutz + ruhiger
    // Eingang). Die Ampel-Übersicht lebt jetzt als eigene In-App-Sicht „Prüftermine" (renderPrueftermine).
    // Einführungs-Kasten (welcomeEinfuehrung) gestrichen — wBestand-Label-und-
    // Startseite-Text (03.08.2026), Zug 1: sein einziger nicht-redundanter Inhalt steckt jetzt
    // in welcomeUnterzeile oben, kürzeste Fassung ohne Ersatz-Kasten.
    vorleseBlock +
    // Navigations-Suche VERSCHOBEN in die Depot-Ansicht (Suchfunktion-Nachtrag,
    // 02.08.2026) — auf der Welcome-Seite deckten die vorhandenen Einstiege die Orientierung
    // schon ab (die Begründung: Erstbefüllung passiert einmal, das Ergänzen im eigenen
    // offenen Depot ständig — dort fehlte die Suche). Siehe renderSidebar() für den neuen Ort.
    // Knöpfe (Strang 2 / Commit A — Lage A, Erst-Eintritt mit leerer Datei): die DREI
    // ADR-Eingänge. KEIN „Depot anlegen"/Passwort-Zwang mehr auf dem Erst-Schirm — der
    // passwortlose Eintritt setzt auf den vorhandenen Vorschau-Zustand (data._vorschau) auf.
    vorDepotSpracheOhneModulHTML() +
    '<div class="welcome-aktionen">' +
      // PRIMÄR — „Depot anlegen" (Einstieg nach Zustand, Entscheidung vom 13.10.2026):
      // ohne Depot ist Anlegen die Hauptaktion. die Anlass-Liste ist der Einstieg erst im geöffneten
      // Depot und in der Umschau: Sidebar-Eintrag `data-anlass-auswahl` (renderSidebar, STRINGS.navFuerEinenAnlass).
      '<div class="welcome-primaer">' +
        '<button class="btn" id="w-anlegen">' + svgIcon(ICONS.shield, 'iconText') + ' ' + escapeHTML(vorDepotText('welcomeDepotAnlegen')) + '</button>' +
      '</div>' +
      // SEKUNDÄR — „Schon ein Depot? Datei öffnen" (Lage B, crypto-overlay); die Umschau (Erkunden, U2-ADR-035, „Erst umsehen,
      // ohne zu speichern") bleibt erreichbar, leise darunter.
      '<div class="welcome-sekundaer">' +
        '<button type="button" class="btn btn-sek" id="w-datei">' + svgIcon(ICONS.lock, 'iconText') + ' ' + escapeHTML(vorDepotText('welcomeDateiOeffnen')) + '</button>' +
      '</div>' +
      '<p class="welcome-umsehen"><button type="button" class="btn-dezent" id="w-anfangen">' + escapeHTML(vorDepotText('welcomeHierAnfangen')) + '</button></p>' +
      '<div class="welcome-sekundaer" id="w-ablageorte" hidden></div>' +   // U2-ADR-031 Nachtrag: gemerkte Orte
    '</div>' +
    // Install-Empfehlung (Zug 3, s. Kommentar an installBlock oben): eigener, abgesetzter Block
    // ZWISCHEN den Haupt-Eintritten und den zwei dezenten Links darunter — vorher ganz am Fuß,
    // nach dem Vertrauensperson-Eintritt.
    installBlock +
    ueberHinweiseVorDepotZeileHTML();   // Fassung B leise unter dem Eintritt, mit Textlink auf „Über und Hinweise“ (U2-ADR-025, Nachtrag 30.10.2026)
    /* F5 Zug 2 (21.08.2026): der eigene Startseiten-Eintritt „Als Angehörige öffnen" ist entfallen.
       U2-ADR-062 hatte ihn sichtbar gemacht, weil ein starker Zugang wertlos ist, wenn er versteckt
       ist — das Argument steht, nur der Zugang dahinter nicht mehr. Wer ein FACH eines
       Empfängerkreises hat, öffnet die Datei über den gewöhnlichen Datei-Einstieg („Datei öffnen")
       mit seinem eigenen Passwort; genau dort steht seit Zug 1 auch der Ort-Hinweis. Ein zweiter
       Knopf für denselben Weg wäre eine Tür, die neben die Tür führt. */
    // U2-ADR-078: die passwortlose „Für Sanitäter — Akut-Daten ohne Passwort"-Tür ist entfernt
    // (der Stufe-1-Klartext-Cache entfällt ersatzlos; Deckung = Papier-Karte ADR-097).
    // Zwei-Türen (Startseite_Zwei_Tueren, 12.08.2026): der eigenständige
    // Sub-Depot-Selbstbestimmung-Einstieg ('w-subselbst', U2-ADR 01.08.2026) ist entfernt —
    // eine Blackbox-Übergabe-Datei öffnet über denselben gewöhnlichen Datei-Einstieg ('w-datei')
    // wie eine Anker-Datei und landet in einer vollständig benutzbaren Sitzung, inklusive
    // Passwort-Ändern in den Einstellungen (Zug 0 dieses Auftrags, real gemessen — nicht nur
    // die Entschlüsselung). flowSubDepotSelbstbedienung() bleibt im Code (kein Löschen von
    // Funktionen in diesem Auftrag), ist aber ohne diesen Knopf nicht mehr erreichbar.
  // ── Härtung (Produktentscheidung): Eintritts-Buttons EINZELN und null-gesichert verdrahten ──
  // Jeder Handler in eigenem try/catch — weder ein fehlendes Element noch ein Fehler in
  // einem Knopf macht die anderen tot („passiert nichts"). Ein scheiternder Klick bleibt
  // nicht still, sondern meldet sich per Toast.
  const verdrahteEintritt = (id, handler) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.onclick = () => {
      try { handler(); }
      catch (e) {
        try { ui.toast(anlegenAbweisungText(e), 'fehler'); } catch (_) {}
      }
    };
  };
  // Vor-Depot-Sprachschalter: kein Depot-Bezug, darum ein einfacher Direkt-Aufruf statt
  // `verdrahteEintritt` (dessen Fehler-Toast selbst vom Schalter abhinge).
  const spracheKnopf = document.getElementById('vor-depot-sprache');
  if (spracheKnopf) spracheKnopf.onclick = () => { vorDepotSpracheUmschalten(); renderWelcome(); };
  // Lage A — primärer Wizard: passwortlos auf dem Vorschau-Zustand (kein Anlege-/Passwort-Dialog).
  // Ist noch kein Depot offen, wird das flüchtige Vorschau-Depot erzeugt; danach wählt der
  // Nutzer den Anlass und trägt OHNE Passwort ein (D4 bleibt unangetastet — keine Krypto/Datei).
  // A61, Achse „Bestand": w-bestand entfernt 04.08.2026 (
  // wBestand_Entfernen_Ansicht_Umziehen); seit 30.10.2026 (UX-DOKUMENT-ABLEGEN) ein Dialog aus „Meine Dokumente“, flowBestandDialog().
  { const sh = document.getElementById('w-speicher-hinweis'); if (sh) sh.hidden = !_internSpeicherHinweisSichtbar; }   // sichtbar nur, wenn die Speicherprobe es gemeldet hat
  verdrahteEintritt('w-anfangen', () => flowVorschauBetreten());   // „Erst umsehen" — Umschau, passwortlos (U2-ADR-035)
  // Die Beschriftung „…, ohne zu speichern" ist gemessen (13.10.2026): vorschauDepotErzeugen() setzt keine Sitzung, depotInIdbSichern() kehrt in der Vorschau zurück.
  // Weg zum Nachsehen: tests/d43-etappe3-vorschau-invariante.test.js („Vorschau mit Daten → IDB bleibt leer"). Bleibt die Probe rot, muss der Zusatz weg.
  verdrahteEintritt('w-anlegen', () => { flowVorschauBetreten(); flowDepotAnlegen(); });   // „Depot anlegen" — derselbe Dialog wie aus der Umschau
  verdrahteEintritt('w-datei',   () => renderCryptoOverlay());     // Lage A → Lage B (vorhandene Datei öffnen)
  { const fassung = document.getElementById('w-sprache-fassung'); if (fassung) fassung.onclick = () => _aktualisierungsSeiteOeffnen(); }   // 'w-sprache-fassung' → _aktualisierungsSeiteOeffnen
  // U2-ADR-078: kein 'w-notfall' mehr (passwortlose Sanitäter-Tür entfernt).
  // Zwei-Türen (12.08.2026): kein 'w-subselbst' mehr — s. Kommentar an der Startseiten-HTML oben.
  // Welcome-Vorlesen verdrahten (nur vorhanden, wenn die Sprachausgabe verfügbar ist).
  const wVor = document.getElementById('vorlese-sicht');
  if (wVor) wVor.onclick = () => vorleseToggle(vorleseTextWelcome());
  _installKnopfVerdrahten();   // PWA-Install-Knopf (nur vorhanden, wenn beforeinstallprompt gehalten)
  ueberHinweiseVorDepotVerdrahten();
  // Navigations-Suche VERSCHOBEN in die Depot-Ansicht (Nachtrag 02.08.2026) — _sucheVerdrahten()
  // läuft jetzt aus renderSidebar(), nicht mehr von hier aus.
  // (Keine Ampel mehr auf dem Eingangsschirm — sie lebt in der Prüftermine-Sicht.)
  // Sicht beginnt oben (iPhone): Overlay-Scroll hart auf 0, robust nach dem Layout.
  _internVorhandenHinweisZeigen();   // liegt schon ein Depot auf diesem Gerät? (Befund 19.09.2026)
  try { _ablageorteAufStartseiteZeigen(); } catch (_) {}   // U2-ADR-031 Nachtrag: gemerkte Speicherorte
  overlayNachObenScrollen();
}

/* Willkommensschirm: liegt auf diesem Gerät schon ein Depot (interner Speicher), sagt ein Satz, dass ein neues es nicht berührt
   und dass beim Entsperren das eigene Passwort das eigene Depot öffnet. Asynchron (IndexedDB) und best-effort: kein Hinweis darf
   den Schirm je stören; der Satz entsteht nur, solange die Willkommens-Sicht noch steht. */
function _internVorhandenHinweisZeigen() {
  try {
    if (!internerSpeicherModus()) return;
    internerStandMeta().then((m) => {
      const anker = document.querySelector('#overlay-inhalt .welcome-kopf');
      if (!m || !anker || !document.getElementById('w-anlegen') || document.getElementById('w-intern-hinweis')) return;
      const p = document.createElement('p');
      p.className = 'einst-hint';
      p.id = 'w-intern-hinweis';
      p.setAttribute('role', 'note');
      p.textContent = vorDepotText('welcomeInternVorhanden');
      anker.insertAdjacentElement('afterend', p);
      /* Befund A2 (11.11.2026): nach „Depot verlassen“ stand hier nur „Depot anlegen“, „Datei öffnen“, „Umsehen“ — das Passwortfeld zum
         vorhandenen Depot kam erst nach dem Neuladen. Der Weg zurück steht jetzt unter dem Satz, der ihn verspricht. */
      if (!document.getElementById('w-intern-oeffnen')) {
        const z = document.createElement('div');
        z.className = 'welcome-sekundaer';
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btn btn-sek'; b.id = 'w-intern-oeffnen';
        b.textContent = vorDepotText('btnDepotOeffnen');   /* Text statt innerHTML: keine neue HTML-Senke */
        b.addEventListener('click', () => { overlayModalOeffnen(); renderCryptoOverlay(null, true); });
        z.appendChild(b);
        p.insertAdjacentElement('afterend', z);
      }
    }).catch(() => {});
  } catch (_) { /* kein Hinweis ist besser als ein gestörter Schirm */ }
}
