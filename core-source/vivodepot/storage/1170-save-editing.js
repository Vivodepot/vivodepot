
// Auto-Save (UX-Spec VII „Sie können jederzeit pausieren") — vor jeder Navigations-Aktion
// werden offene Edit-Eingaben wie ein „Fertig"-Klick übernommen: gestempelt, persistent in `data`.
// Sektor-agnostisch, liest die data-edit/data-edit-ref-Inputs des aktiven Sektors. Liefert true,
// wenn etwas gespeichert wurde; nop ohne Schreibrecht (!darfBearbeiten) oder ohne Render-Kontext.
function bearbeitungSpeichern() {
  if (!Modus.darfBearbeiten()) return false;
  // 1b-Fix (22.07.2026, Weg A — der CHOKEPOINT), erweitert um die Delegation (4. Fund, s. u.):
  // Im Wizard NIE ein Sektor-Save. Diese Funktion kennt keinen Wizard-Fall und schriebe über den
  // else-Zweig das im #content stehende Wizard-Feld nach `aktiverSektorId` (Startsektor), OHNE den
  // Schritt-eigenen `ziel`-Override zu respektieren. Der Guard sitzt bewusst HIER und nicht nur im
  // Autosave-Listener: `wizardAbschluss` ruft `oeffneSektor(ziel.sektor)`, das bearbeitungSpeichern()
  // DIREKT aufruft, während das Wizard-Feld noch gerendert ist (empirisch belegt: sonst blieb beim
  // „Fertig" eine Streu-Kopie im Startsektor, obwohl der Listener schon gegatet war). wizardLauf ruft
  // bearbeitungSpeichern() VOR `aktiveAnsicht='wizard'` — Vor-Wizard-Edits werden also weiter
  // geflusht. Berührt den Sektor-Kontext (data-refm-Autosave, 20.07.-Fix) nicht.
  //
  // 4. FUND (Erhebung 22.07.): Bloßes Verweigern war zu wenig. Der Wizard sichert seinen Schritt NUR
  // bei seinen EIGENEN Ausstiegen (Weiter/Zurück/Abbrechen) — kein fremder Ausstieg (Sidebar,
  // „Jetzt sichern", Schließen, Notfall, Modus) ruft wizardSchrittSpeichern. Bis hierher tauschte 1b
  // also einen Falsch-Write gegen einen Nicht-Write: der getippte Wert des OFFENEN Schritts ging
  // verloren (belegt über den entschlüsselten Datensatz). Darum wird jetzt DELEGIERT statt nur
  // verweigert — der Guard bleibt (kein Falsch-Write), der richtige Write kommt dazu.
  if (aktiveAnsicht === 'wizard') return _wizardSchrittFalten();
  // U2-ADR-117 (A68): Ein Lage-Blatt trägt gemischte Heimat — jeder Block hat SEINEN Bereich.
  // `_lageBlattSpeichern` faltet je Block einzeln in seinen Bereich, statt alles in einen Topf.
  if (aktiveAnsicht === 'lebenslage') return _lageBlattSpeichern();
  const c = document.getElementById('content');
  if (!c || !c.querySelectorAll) return false;
  /* Befund CHIP-TEXT-BEREICH (Weg zur Patientenkurzakte, Schritt 2): Auch im Bereich zählt ein getippter, noch nicht bestätigter
     Chip-Text (Allergie, Medikament). Er wird vor dem Lesen wie mit Enter zum Chip, derselbe Weg wie im Fenster und im Assistenten
     (chipEingabenUebernehmen). Probe: tests/e2e/weg-patientenkurzakte.spec.js. */
  chipEingabenUebernehmen(c);

  // Ziel-Namespace bestimmen — aktive Situation ODER aktiver Sektor. EIN generischer Pfad;
  // die Skalar-/Ref-Auswertung unten ist identisch, nur Ablage und Stempel-Namespace differieren.
  let vorherDaten, schreib, stempelNs;
  if (aktiveAnsicht === 'situation' && aktiveSituationId) {
    vorherDaten = (data && data.situationen[aktiveSituationId]) || {};
    stempelNs = _sitNs(aktiveSituationId);
    schreib = (neu) => { if (!data.situationen) data.situationen = {}; data.situationen[aktiveSituationId] = tiefKopie(neu); };
  } else {
    const sektorId = aktiverSektorId;
    if (!sektorId || !SEKTOR_BY_ID[sektorId]) return false;
    vorherDaten = (data && data.sektoren[sektorId]) || {};
    stempelNs = sektorId;
    schreib = (neu) => kernAPI.schreibBereich(sektorId, neu);
  }

  const geaendert = _faltContainer(c, vorherDaten, schreib, stempelNs);
  _zuletztGefalteteFelder = geaendert.slice();   // für die Ansage: welche Felder sich wirklich geändert haben (I5)
  if (geaendert.length > 0) markiereUngespeichert(geaendert.length);
  // Deckblatt-Name folgt dem Feld (13.11.2026): der Autosave faltet nur und baut den Bereich bewusst nicht neu auf (Fokus);
  // die Kopfzeile des Bereichs wird darum hier aus dem gespeicherten Stand nachgezogen. Probe: tests/e2e/deckblatt-name-folgt-dem-feld.spec.js.
  if (geaendert.length > 0 && aktiveAnsicht !== 'situation' && SEKTOR_BY_ID[stempelNs] && SEKTOR_BY_ID[stempelNs].deckblatt) {
    const kopf = c.querySelector('.deckblatt-name');
    if (kopf) deckblattNameNachziehen(kopf, SEKTOR_BY_ID[stempelNs], (data && data.sektoren[stempelNs]) || {});
  }
  return geaendert.length > 0;
}

/* ══ A68 (30.07.2026, U2-ADR-117) — der Fold EINES Containers in EINEN Namensraum ═══════════
   Aus `bearbeitungSpeichern` herausgelöst, damit das Lebenslage-Blatt ihn JE HEIMAT-BEREICH
   einzeln aufrufen kann — „ein Heim pro Datum". `bearbeitungSpeichern` ruft ihn mit dem ganzen
   #content + aktivem Namensraum; das Lage-Blatt (renderSituation) einmal pro `[data-lage-sektor]`-
   Block mit dem Bereich dieses Blocks. So landet jedes Feld in seinem Heimat-Bereich statt in
   einem gemeinsamen Topf — der A68-Streufehler.

   REINE VERSCHIEBUNG. Das gerenderte HTML und der Schreibweg für Sektor-/Situations-Sicht sind
   unverändert; die Render-Aufnahmen bleiben byte-gleich (bewiesen, nicht behauptet). Liefert die
   Liste der geänderten Feld-ids; `markiereUngespeichert` bleibt beim Aufrufer, damit er über
   mehrere Blöcke (Lage-Blatt) aggregieren kann. */
function _faltContainer(c, vorherDaten, schreib, stempelNs) {
  const neu = Object.assign({}, vorherDaten);
  const geaendert = [];
  // Hinzufügen (08.10.2026): Personen-Listen und Chips im ersten Eintrag einer leeren Liste gehören der Liste, nicht dem Bereich — der Fold
  // sieht sie nicht (_imErstenListeneintrag; die übrigen Eingaben dort tragen ohnehin den eigenen Namensraum).
  const _roh = c;
  const _ausserhalb = (el) => !_imErstenListeneintrag(el);
  c = {
    querySelectorAll: (sel) => Array.prototype.filter.call(_roh.querySelectorAll(sel), _ausserhalb),
    querySelector: (sel) => Array.prototype.find.call(_roh.querySelectorAll(sel), _ausserhalb) || null,
  };
  // a) Skalare Inputs (text/textarea/datum/zahl/auswahl).
  let _erstesAbgelehnt = null;   // das erste in diesem Lauf neu abgelehnte Feld bekommt den Fokus (s. u. „Abgelehnte Eingabe")
  c.querySelectorAll('[data-edit]').forEach(inp => {
    const fid = inp.getAttribute('data-edit');
    // U2-ADR-256 (04.09.2026): erstes checkbox-Feld, das durch diesen generischen Auto-Save-Pfad
    // läuft (identity.displayFamilyNameFirst) — deckte einen bislang latenten Fehler auf: inp.value
    // ist bei einer Checkbox IMMER der String "on" (HTML-Standardverhalten des value-Attributs),
    // unabhängig vom Häkchen. Ohne diese Weiche würde jedes künftige checkbox-Feld hier fälschlich
    // immer als gesetzt gespeichert, selbst unangeklickt. inp.checked ist die richtige Eigenschaft;
    // vorher (unten) bleibt aus demselben Grund boolean statt string-verglichen — sonst markierte
    // jede Speicherung eines Nachbarfeldes das unveränderte Häkchen als „geändert" und erzeugte
    // einen unbegründeten Provenienz-Stempel (s. urheberschaftAnhaengen weiter unten).
    const istCheckbox = inp.getAttribute('data-typ') === 'checkbox';
    let v = istCheckbox ? !!inp.checked : (inp.value != null ? String(inp.value) : '').trim();
    /* M1 Zug 5 / Zug 1 (18.08.2026) — der Umzug am Fold-Weg. Dieser Container faltet in EINEN
       Namensraum; ein Bereich ist einer, ein Situationsblatt auch. Der Umzug gilt nur für
       Bereiche — `feldGueltigkeit` ist nach `[sektorId][feldId]` geschlüsselt, und ein
       `sit:`-Namensraum ist kein Bereich. Die Prüfung fragt darum den Katalog, nicht den
       Präfix: Namenswissen im Kern ist genau die Häufung, die A294 aufgelöst hat. */
    // Schnitt Glied 1 (22.08.2026): derselbe fehlende Zwilling wie in sektorFeldSetzen — `giltAb`
    // ergänzt, sonst wandert ein Gültigkeitsbeginn über den Fold-Weg still am Umzug vorbei.
    const _umzieht = !!(SEKTOR_BY_ID[stempelNs]
      && (feldHatMarke(stempelNs, fid, 'laeuftAb') || feldHatMarke(stempelNs, fid, 'giltAb')));
    // Dieselbe Vorrang-Regel wie in feldRohwertSetzen: `laeuftAb` gewinnt, sonst `giltAb` → 'von'.
    const _endetHier = feldHatMarke(stempelNs, fid, 'laeuftAb');
    /* URHEBERSCHAFT-AENDERT-SICH-OHNE-EINGABE (19.11.2026): verglichen wird mit dem Wert, den das Feld ZEIGT. Das ist feldRohwert:
       zuerst der Gültigkeitsort, sonst ein noch nicht umgezogener Bestandswert im Bereich. Vorher las der Vergleich nur den
       Gültigkeitsort; ein Bestandswert galt darum beim Sichern ohne Eingabe als geändert, zog um und bekam einen Stempel
       „manuell“, als hätte die Person ihn eingetragen. Proben: tests/urheberschaft-ohne-eingabe.test.js und die Browser-Probe
       „[Bearbeiten ohne Änderung·Herkunft]“. */
    const _gezeigt = _umzieht ? feldRohwert(stempelNs, fid, vorherDaten) : undefined;
    const vorher = _umzieht
      ? ((_gezeigt != null && typeof _gezeigt !== 'object') ? String(_gezeigt) : '')
      : istCheckbox
        ? !!vorherDaten[fid]
        : ((vorherDaten[fid] != null && typeof vorherDaten[fid] !== 'object') ? String(vorherDaten[fid]) : '');
    // Abgelehnte Eingabe (Regel seit 23.10.2026, FELD-FEHLER-NICHT-ZUGEORDNET, WCAG 3.3.1 Stufe A): der ungültige Wert bleibt
    // SICHTBAR im Feld, das Feld ist markiert (aria-invalid und Verweis auf die Meldung darunter, feldFehlerSetzen) und der Fokus
    // geht dorthin. Gespeichert wird er NIE — v fällt auf den gespeicherten Stand zurück, der Datensatz, jeder Export und jeder Druck
    // behalten den alten Wert. Nach einer Korrektur (oder Rückkehr zum alten Wert) löst sich die Markierung; verlässt die Person die
    // Ansicht, zeigt das neu gerenderte Feld wieder den gespeicherten Wert. Ersetzt die Regel vom 20.07.2026 (Feld springt sofort
    // auf den alten Wert zurück, Meldung als kurzer Toast): ein Toast verschwindet, die Meldung muss stehen bleiben und dem Feld
    // zugeordnet sein. Nur bei TATSÄCHLICHER Änderung geprüft (v !== vorher) — unverändert übernommene Alt-Daten (auch falls
    // historisch unplausibel) werden nicht neu beanstandet.
    // Text statt eines Datums (IMPORT-DATUM, 27.12.2026) zeigen die drei Teile nicht. Wer dort etwas tippt und wieder löscht, hat ihn nicht
    // geleert: er bleibt, bis ein Datum an seine Stelle tritt.
    if (!v && vorher && inp.getAttribute('data-datum-iso') && !/^\d{4}-\d{2}-\d{2}$/.test(vorher)) v = vorher;
    let _abgelehnt = null;
    if (inp.getAttribute('data-typ') === 'datum'
        && ((v && v !== vorher && !_datumEingabePlausibel(inp, v)) || inp.getAttribute('data-datum-nichtziffern') === '1')) {
      _abgelehnt = _datumFehlerText(inp, v);
      v = vorher;
    }
    // F7 Zug1 (F7/K7, 09.08.2026): dieselbe Prüfung, die der Wizard-Pfad seit langem
    // hat (feldValidieren), jetzt auch hier — für zahl/auswahl/text-Länge (datum s. o., eigener,
    // bereits bewährter Zweig). Erst normalisieren (nur Telefon/E-Mail/IBAN, objektiv feststehendes
    // Format), dann prüfen; beides sichtbar im Feld, dasselbe Muster wie beim Datums-Zweig.
    if (v && v !== vorher) {
      const eingabetyp = inp.getAttribute('data-eingabetyp');
      if (eingabetyp) {
        const norm = _feldWertNormalisiert(eingabetyp, v);
        if (norm !== v) { inp.value = norm; v = norm; }
      }
      const urteil = _feldEingabePlausibel(inp, v);
      if (!urteil.ok) {
        v = vorher;
        _abgelehnt = wizardFehlerText(urteil.grund);
      }
    }
    if (_abgelehnt) {
      if (!inp.getAttribute('data-feld-fehler-meldung') && !_erstesAbgelehnt) _erstesAbgelehnt = inp;
      feldFehlerSetzen(inp, _abgelehnt);
    } else if (inp.getAttribute('data-feld-fehler-meldung')) {
      feldFehlerLoesen(inp);
    }
    if (_umzieht) {
      // Unverändert: kein Umzug und kein Stempel. Ein Bestandswert, der nur im Bereich steht, bleibt dort (feldRohwert liest ihn);
      // ein Rest im Bereich neben dem Wert am Gültigkeitsort wird wie bisher geräumt, ohne Stempel.
      if (v === vorher) {
        if ((feldGueltigkeitLesen(stempelNs, fid) || {})[_endetHier ? 'bis' : 'von']) delete neu[fid];
        return;
      }
      // Der Bereich bekommt den Wert NICHT — sonst stünde er nach dem Umzug an zwei Orten.
      delete neu[fid];
      feldRohwertSetzen(stempelNs, fid, v); geaendert.push(fid);
      return;
    }
    if (v) neu[fid] = v; else delete neu[fid];
    if (v !== vorher) geaendert.push(fid);
  });
  const _abgelehnteTeile = _erstesAbgelehnt ? _feldSichtbareTeile(_erstesAbgelehnt) : [];
  if (_abgelehnteTeile.length && typeof _abgelehnteTeile[0].focus === 'function' && _abgelehnteTeile.indexOf(document.activeElement) < 0) {
    try { _abgelehnteTeile[0].focus(); } catch (_) { /* Fokus ist Hilfe, nie kritisch */ }
  }
  // b) Ref-Felder.
  c.querySelectorAll('[data-edit-ref]').forEach(sel => {
    const fid = sel.getAttribute('data-edit-ref');
    const ref = (sel.value && sel.value !== '__neu__' && sel.value !== '__upload__') ? sel.value : '';
    const ovInp = c.querySelector('[data-edit-override="' + fid + '"]');
    const ov = ovInp ? (ovInp.value || '').trim() : '';
    const vorher = vorherDaten[fid] || {};
    if (ref || ov) {
      neu[fid] = { ref, override: ov };
      // Verglichen wird in derselben Form, die gespeichert wird: ein gespeicherter Verweis ohne `override` (oder ohne `ref`) ist
      // dasselbe wie einer mit leerem Text. Sonst galt er beim Sichern ohne Eingabe als geändert und bekam einen Herkunftsstempel
      // (URHEBERSCHAFT-AENDERT-SICH-OHNE-EINGABE, 19.11.2026).
      if (String(vorher.ref || '') !== ref || String(vorher.override || '') !== ov) geaendert.push(fid);
    } else {
      if (vorher.ref || vorher.override) geaendert.push(fid);
      delete neu[fid];
    }
  });
  // c) Chip-Listen-Felder (Code-Slots, E1 Option C): bestätigte Chips aus dem DOM lesen. Unbestätigter
  // Text im Eingabefeld erreicht diesen Pfad NIE — der Gate ist die Bestätigung selbst (Chip im DOM),
  // nicht diese Zeile (Muster K für diese drei Felder: derselbe Mechanismus wie beim Personen-Widget).
  c.querySelectorAll('[data-chip-liste]').forEach(feldEl => {
    const fid = feldEl.getAttribute('data-chip-liste');
    const chips = Array.prototype.map.call(feldEl.querySelectorAll('.chip[data-chip]'), (el) => chipDaten(el)).filter(Boolean);
    // U2-ADR-482: ein Codefeld (data-rr-liste) mit Altwert (Freitext vor der Liste) und noch ohne Wahl lässt den Altwert stehen —
    // er bleibt lesbar, bis die Person neu wählt (Bedingung B(2)); ein Speichern des Nachbarfelds darf ihn nicht löschen.
    if (!chips.length && feldEl.hasAttribute('data-rr-liste') && typeof vorherDaten[fid] === 'string' && vorherDaten[fid].trim()) return;
    const vorher = Array.isArray(vorherDaten[fid]) ? vorherDaten[fid] : [];
    if (chips.length) neu[fid] = chips; else delete neu[fid];
    if (JSON.stringify(vorher) !== JSON.stringify(chips)) geaendert.push(fid);
  });
  // d) Mehrfachauswahl (Pillen-Knöpfe, bis 27.08.2026 Checkboxen — s. feldInputHTML case
  // 'mehrfachauswahl'): data-edit-multi nach fid gruppieren → Array der aktiven Werte.
  // aria-pressed ist die EINE Quelle für „gewählt" (der Klick-Verdrahter hält class="aktiv"
  // und aria-pressed synchron, s. _pillMehrfachKlick) — kein .checked mehr, das gibt es auf
  // einem <button> nicht.
  const _multiFids = new Set();
  c.querySelectorAll('[data-edit-multi]').forEach(cb => _multiFids.add(cb.getAttribute('data-edit-multi')));
  _multiFids.forEach(fid => {
    const werte = [];
    c.querySelectorAll('[data-edit-multi="' + fid + '"]').forEach(cb => { if (cb.getAttribute('aria-pressed') === 'true') werte.push(cb.value); });
    const vorher = Array.isArray(vorherDaten[fid]) ? vorherDaten[fid] : (vorherDaten[fid] != null ? [String(vorherDaten[fid])] : []);
    if (werte.length) neu[fid] = werte; else delete neu[fid];
    if (JSON.stringify(vorher) !== JSON.stringify(werte)) geaendert.push(fid);
  });
  // e) refMehrfach (U2-ADR-065): Personen-Zeilen in DOM-Reihenfolge → Array {ref,override}, leere raus.
  c.querySelectorAll('[data-refm]').forEach(box => {
    const fid = box.getAttribute('data-refm');
    const werte = _refmInsRegister(_refmSammeln(c, fid)); // Bug 1: getippte Namen → Register-Personen
    const vorher = Array.isArray(vorherDaten[fid]) ? vorherDaten[fid] : [];
    if (werte.length) neu[fid] = werte; else delete neu[fid];
    if (JSON.stringify(vorher) !== JSON.stringify(werte)) geaendert.push(fid);
  });
  /* Befund PRO-AB-LEERE-RUHENDE-IDENTITY (24.10.2026): ein leerer Wert wird nicht gespeichert, auch nicht bei einem Feld, das gerade
     nicht angezeigt wird (ruhend oder verdeckt). Oben fällt ein angezeigtes leeres Feld weg; ohne diese Zeile blieb ein nicht
     angezeigtes mit leerem Wert stehen, und der Datensatz hing daran, was die Ansicht zeigt. Kein Wert geht verloren, keine Änderung. */
  for (const k of Object.keys(neu)) if (neu[k] === '') delete neu[k];
  schreib(neu);
  if (aktuellerSitzungsAkteur()) {
    geaendert.forEach(fid => { urheberschaftAnhaengen(stempelNs, fid); codeSlotSicherstellen(stempelNs, fid); });
  }
  if (geaendert.some(f => bereichFeldHatRolle(stempelNs, f, 'ankerNameFelder'))) ankerNameAusIdentitaetSpeisen();   // U2-ADR-017
  // Ereignis-Achse („Die Ereignis-Achse", 13.08.2026), Zug 3, Auslöser 1: derselbe Hook
  // wie in sektorFeldSetzen — hier NOCHMAL, weil dieser Weg (Bereichsseite bearbeiten/speichern)
  // NICHT über sektorFeldSetzen läuft, sondern über kernAPI.schreibBereich als Bulk-Write (dieselbe
  // Asymmetrie wie beim ankerName-Hook direkt oberhalb, U2-ADR-017 — zwei Schreibwege, zwei Hooks).
  // Echter Wechsel, nicht Erstbefüllung (s. Kommentar bei sektorFeldSetzen) — vorherDaten trägt
  // den Stand VOR diesem Fold, `neu` den nach der Zuweisung oben.
  // Kennungs-Umbau (15.09.2026): das Feld über die Rolle auflösen, nicht über den alten Namen
  // `familienstand` — sonst ist vorherDaten.familienstand stets leer und kein Wechsel markiert.
  const _fsFeld = geaendert.find(f => bereichFeldHatRolle(stempelNs, f, 'familienstandFeld'));
  if (_fsFeld && vorherDaten[_fsFeld] && vorherDaten[_fsFeld] !== neu[_fsFeld]) {
    const ehePersonId = _bereichOrtPartnerId();
    if (ehePersonId) ereignisMarkieren(_EVENT_ROLES.civilStatus, ehePersonId, new Date());
  }
  // D41: RAM-Mutation markiert „ungespeichert" — der Aufrufer ruft markiereUngespeichert (über
  // mehrere Blöcke aggregierbar). Diese Funktion liefert nur, WAS sich geändert hat.
  return geaendert;
}

/* ══ A68 (30.07.2026, U2-ADR-117) — der Schreibweg des Lage-Blatts ═══════════════════════════
   Das Blatt trägt Felder aus bis zu drei Bereichen, jeder Block (`data-lage-sektor`) EINEN. Statt
   alles in einen Namensraum zu falten (der A68-Streufehler), wird JEDER Block einzeln über
   `_faltContainer` in seinen HEIMAT-Bereich gefaltet — „ein Heim pro Datum". Listenfelder sind
   nicht dabei: sie self-routen über `listenEintrag*()` (je Block mit dem richtigen Bereich
   verdrahtet), ausserhalb des flachen Falt-Wegs. `markiereUngespeichert` einmal am Ende über alle
   Blöcke aggregiert. */
function _lageBlattSpeichern() {
  const c = document.getElementById('content');
  if (!c || !c.querySelectorAll) return false;
  let total = 0;
  c.querySelectorAll('[data-lage-sektor]').forEach(blk => {
    const sek = blk.getAttribute('data-lage-sektor');
    if (!sek || !SEKTOR_BY_ID[sek]) return;
    const vorher = (data && data.sektoren && data.sektoren[sek]) || {};
    const geaendert = _faltContainer(blk, vorher, (neu) => kernAPI.schreibBereich(sek, neu), sek);
    total += geaendert.length;
  });
  if (total > 0) markiereUngespeichert(total);
  return total > 0;
}
