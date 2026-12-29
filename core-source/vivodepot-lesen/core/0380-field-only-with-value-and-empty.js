// Der Kern fragt hier auch die Felder, die nur mit Wert erscheinen; die Lese-App kennt davon das Kennzeichen der Definition.
function feldNurMitWertUndLeer(feld, wert) {
  return !!feld && feld.nurMitWert === true && !feldEingetragen(feld, wert);
}
/* Was das Formular verbirgt, nennt auch kein Dokument beim Empfänger (U2-ADR-102 §1), wie `_wertNachTor` im Kern: ein verborgenes Feld hat
   keinen Wert, einer Zeile fehlen ihre verborgenen Unterfelder. Probe: tests/dokument-verborgene-angabe.test.js. */
function _feldWertNachTorLesen(sektorId, feldId) {
  const daten = _sektorDatenFuerLesen(sektorId), roh = daten[feldId], def = _feldDefOderQuelleLesen(sektorId, feldId);
  if (!def || roh === undefined) return roh;
  const s = SEKTOR_BY_ID[sektorId];
  return feldSichtbar(def, daten, (s ? s.sektionen : []).flatMap((x) => x.felder || [])) ? _listeNachTor(def, roh) : undefined;
}
/* `zurueck()` meldet eine zurückgehaltene Angabe, damit das Dokument „Hinterlegt“ schreibt statt „nicht erfasst“. Der Wert selbst
   geht nie hinaus, und die Bedingungen der Blöcke sehen weiter nur, was gezeigt wird. */
function _datenPrimitivLesenLesen(def, zurueck) {
  const melden = (wert) => { if (typeof zurueck === 'function' && !_leerImDokumentLesen(wert)) zurueck(); };
  const eintraege = () => { const w = _feldWertNachTorLesen(def.sektor, def.feld); return Array.isArray(w) ? w : []; };
  switch (def.typ) {
    case 'feld': {
      const wert = _feldWertNachTorLesen(def.sektor, def.feld);
      if (_feldZurueckgehaltenLesen(def.sektor, def.feld)) { melden(wert); return undefined; }
      return wert;
    }
    case 'verbinden': {
      const teile = (def.teile || []).map((t) => {
        const wert = _feldWertNachTorLesen(t.sektor, t.feld);
        if (_feldZurueckgehaltenLesen(t.sektor, t.feld)) { melden(wert); return null; }
        return wert || null;
      });
      const zusammen = teile.filter(Boolean).join(def.trenner || ', ');
      return zusammen || undefined;
    }
    case 'listenfeld': {
      const liste = eintraege();
      const treffer = liste.find((r) => r && r[def.diskriminante.feld] === def.diskriminante.wert);
      if (!treffer) return undefined;
      const uf = _unterfeldDefOderQuelleLesen(def.sektor, def.feld, def.unterfeld);
      if (_unterfeldZurueckgehaltenLesen(def.sektor, def.feld, treffer, def.unterfeld)) { melden(treffer[def.unterfeld]); return undefined; }
      return _wertInUnterfeldVorgesehen(uf, treffer, treffer[def.unterfeld]) ? treffer[def.unterfeld] : _NICHT_VORGESEHEN;
    }
    case 'personenNamen': {
      if (_feldZurueckgehaltenLesen(def.sektor, def.feld)) { melden(_feldWertNachTorLesen(def.sektor, def.feld)); return []; }
      const liste = eintraege();
      // One column: its protection is asked in every row, as for every other type that reads a column (finding LESE-APP-PERSONENNAMEN-OHNE-UNTERFELD).
      if (def.unterfeld) {
        return liste.map((e) => {
          if (!e || !e[def.unterfeld]) return null;
          if (_unterfeldZurueckgehaltenLesen(def.sektor, def.feld, e, def.unterfeld)) { melden(e[def.unterfeld]); return null; }
          return personName(e[def.unterfeld]);
        }).filter(Boolean);
      }
      return _pvRefmNamenLesen(liste);
    }
    case 'listenfeldPersonenNamen': {
      const liste = eintraege();
      const treffer = liste.find((r) => r && r[def.diskriminante.feld] === def.diskriminante.wert);
      if (!treffer) return [];
      if (_unterfeldZurueckgehaltenLesen(def.sektor, def.feld, treffer, def.unterfeld)) { melden(treffer[def.unterfeld]); return []; }
      return _pvRefmNamenLesen(treffer[def.unterfeld]);
    }
    /* U2-ADR-325 · `listenfeldAlle` (U2-ADR-287 im Kern) — ein Unterfeld aus JEDER Zeile,
       ohne Diskriminante. Gebraucht von den Pro-Listen, die kein Feld-Wert-Paar haben, das
       genau eine Zeile trifft (etwa „Vertretungsplan").

       DIE SENSIBEL-PRÜFUNG LÄUFT JE ZEILE, und das ist der ganze Punkt dieses Falles.
       `unterfeldIstSensibel` nimmt die ZEILE als drittes Argument: dieselbe Spalte kann in
       der einen Zeile zurückgehalten sein und in der anderen nicht. Eine Prüfung, die einmal
       für die ganze Liste entschiede, wäre in beide Richtungen falsch — sie gäbe entweder ein
       zurückgehaltenes Unterfeld heraus oder nähme die unverdächtigen Zeilen mit weg.

       Der Kern zieht diesen Typ ausdrücklich in denselben Prüfzweig wie `listenfeld`
       (vivodepot.html: „liest einen ROHEN Feldwert je Zeile — dieselbe Gefahr wie
       `listenfeld`, darum dieselbe Prüfstelle, nicht die Namens-Ausnahme"). Hier steht
       dieselbe Entscheidung, nicht eine neue. */
    case 'listenfeldAlle': {
      const liste = eintraege();
      const uf = _unterfeldDefOderQuelleLesen(def.sektor, def.feld, def.unterfeld);
      return liste
        .filter((r) => {
          if (!_unterfeldZurueckgehaltenLesen(def.sektor, def.feld, r, def.unterfeld)) return true;
          melden(r && r[def.unterfeld]);
          return false;
        })
        .map((r) => (r && _wertInUnterfeldVorgesehen(uf, r, r[def.unterfeld]) ? r[def.unterfeld] : undefined))
        .filter((w) => w !== undefined && w !== null && w !== '');
    }
    /* Pro E3 · `listenfeldAlleVerbunden` — die Sensibel-Prüfung läuft wie bei `listenfeldAlle` JE ZEILE, aber eine
       zurückgehaltene Angabe nimmt nicht die Zeile weg, sondern steht als Lücke in ihr: sonst verlöre die Zeile ihre
       übrigen Angaben, oder (getrennt gelesen) rückten die Werte der nächsten Zeile nach. */
    case 'listenfeldAlleVerbunden': {
      if (!_unterfelderGueltig(def.unterfelder)) return undefined;
      const liste = eintraege();
      // Geschützte Angaben entfallen vor dem Verbinden; die Zelle sagt „Hinterlegt“, wenn die Zeile sonst etwas zeigt.
      return liste.map((r) => {
        const zu = def.unterfelder.map((u) => _unterfeldZurueckgehaltenLesen(def.sektor, def.feld, r, u) && !_leerImDokumentLesen(r && r[u]));
        def.unterfelder.forEach((u, i) => { if (zu[i]) melden(r[u]); });
        const offen = Object.fromEntries(Object.entries(r || {}).filter(([u]) => def.unterfelder.indexOf(u) < 0 || !_unterfeldZurueckgehaltenLesen(def.sektor, def.feld, r, u)));
        const zeile = _zeileVerbinden(def, offen, () => false);
        return zeile && zeile.map((w, i) => (zu[i] ? STRINGS.zurueckgehaltenVorhanden : w));
      }).filter(Boolean);
    }
    default: return undefined;
  }
}
function _leerImDokumentLesen(w) { return w === undefined || w === null || w === '' || (Array.isArray(w) && !w.length); }
/* `hinweise` (Map, auf Wunsch): je Schlüssel der Satz für eine Angabe, die zurückgehalten ist, wie in der Bereichsansicht. */
function datenSchemaLesenLesen(schema, hinweise) {
  const out = {};
  for (const [key, def] of Object.entries(schema || {})) {
    const wert = _datenPrimitivLesenLesen(def, () => { if (hinweise) hinweise.set(key, STRINGS.zurueckgehaltenVorhanden); });
    if (hinweise && !hinweise.has(key) && [def].concat((def && def.teile) || []).some((q) => q && _empfaengerListeHat('empfaengerZurueckgehalten', q.sektor + '.' + q.feld))) hinweise.set(key, _nichtFreigegebenSatzLesen());
    if (Array.isArray(wert) || (wert !== undefined && wert !== '')) out[key] = wert;
  }
  return out;
}
const LOGIK_BLOCK_HANDLER_LESEN = {
  immer(blk) { return (blk.texte || []).slice(); },
  crossRef(blk, d) { return bedingungAuswertenLesen(blk.bedingung, d) ? [blk.text] : []; },
  frageAntwortOderLuecke(blk, d, hinweise) {
    const w = d[blk.feldId];
    const pruefen = _istNichtVorgesehen(w) && typeof blk.pruefen === 'string' && blk.pruefen;
    const leer = _istNichtVorgesehen(w) || w == null || w === '' || (Array.isArray(w) && w.length === 0);
    const antwort = pruefen ? ((blk.format && typeof blk.format.praefix === 'string') ? blk.format.praefix : '') + pruefen
      : !leer
      ? (blk.format ? formatSchemaAnwendenLesen(blk.format, w) : String(w))
      : ((hinweise && hinweise.get(blk.feldId)) || blk.luecke || STRINGS.ersatzLuecke);
    return { frage: blk.frage, antwort };
  },
};
/* U2-ADR-357 (07.09.2026) — lokale Textsatz-Auflösung für die zwei Ab-Werk-Vorlagen, wörtlicher
   Spiegel von `_logikModulTexteAufloesen` im Kern (vivodepot.html). GESCHWISTER-Baustein, kein
   Teil des generischen Sektor-/Feld-Läufers oben — abgesprochen mit `0b`: „dieselbe Handschrift,
   zwei getrennte Bausteine." Mutiert `logik` nicht (baut eine flache Kopie). `textLesen()` hier
   hat KEINEN eingebauten Fallback (anders als im Kern) — liefert `null`, wenn kein Sprachmodul
   überschreibt; der `||`-Rückfall auf den Bundle-Text übernimmt dann, wortgleich zum Kern-Verhalten.
   KEIN PRÄZEDENZFALL für weitere logikModule — s. U2-ADR-357 Abschnitt 3, gespiegelt von U2-ADR-353. */
function _logikModulTexteAufloesenLesen(logik) {
  if (!logik || typeof logik.id !== 'string' || !Array.isArray(logik.abschnitte)) return logik;
  const wurzel = 'dok:' + logik.id;
  const anker = (blk, i) => (blk && typeof blk.feldId === 'string' && blk.feldId) ? blk.feldId : String(i);
  const abschnitte = logik.abschnitte.map((ab, ai) => {
    if (!ab || typeof ab !== 'object') return ab;
    const aK = wurzel + '#' + ai;
    const titel = (typeof ab.titel === 'string') ? (_textLesenOderRueckfall(aK + '.titel', ab.titel)) : ab.titel;
    const bloecke = (Array.isArray(ab.bloecke) ? ab.bloecke : []).map((blk, bi) => {
      if (!blk || typeof blk !== 'object') return blk;
      const bK = aK + '/' + anker(blk, bi);
      const patch = {};
      if (typeof blk.frage === 'string') patch.frage = _textLesenOderRueckfall(bK + '.frage', blk.frage);
      if (typeof blk.luecke === 'string') patch.luecke = _textLesenOderRueckfall(bK + '.luecke', blk.luecke);
      if (typeof blk.pruefen === 'string') patch.pruefen = _textLesenOderRueckfall(bK + '.pruefen', blk.pruefen);
      if (Array.isArray(blk.texte)) {
        patch.texte = blk.texte.map((t, ti) => (typeof t === 'string') ? (_textLesenOderRueckfall(bK + '.texte[' + ti + ']', t)) : t);
      }
      // Wie im Kern: die Wörter im Format `zeilen` (Beschriftungen vor einem Wert, Lücke einer fehlenden Spalte) je Block aus dem Textsatz.
      if (blk.format && typeof blk.format === 'object') {
        const woerter = {};
        for (const art of ['beschriftungen', 'spaltenLuecken']) {
          if (Array.isArray(blk.format[art])) woerter[art] = blk.format[art].map((t, i) => (typeof t === 'string' && t !== '') ? _textLesenOderRueckfall(bK + '.' + art + '[' + i + ']', t) : t);
        }
        if (Object.keys(woerter).length) patch.format = Object.assign({}, blk.format, woerter);
      }
      return Object.keys(patch).length ? Object.assign({}, blk, patch) : blk;
    });
    return Object.assign({}, ab, { titel, bloecke });
  });
  const da = logik.dokAusgabe;
  const dokAusgabe = (da && typeof da === 'object') ? Object.assign({}, da, {
    h1: (typeof da.h1 === 'string') ? (_textLesenOderRueckfall(wurzel + '.h1', da.h1)) : da.h1,
    herkunftText: (typeof da.herkunftText === 'string') ? (_textLesenOderRueckfall(wurzel + '.herkunftText', da.herkunftText)) : da.herkunftText,
  }) : da;
  return Object.assign({}, logik, { abschnitte, dokAusgabe });
}
// Render aller eingelassenen logikModule, die zu diesem Sektor gehören — als eigene Sektion(en),
// direkt an sektorHTML angedockt (additiv, wie _tplAbschnitte darunter). Zeilenform: "immer"/
// "crossRef" als Fließtext-Absatz (kein Label/Wert-Paar sinnvoll — reiner erklärender Satz),
// "frageAntwortOderLuecke" als Label/Wert-Zeile (dieselbe .feld-zeile-Form wie überall sonst in
// der Lese-App — besser lesbar als der Kern-eigene Fließtext-Zusammenzug, der fürs Druckbild
// gedacht ist, nicht für die Lese-App-Feldliste).
/* Wie bei den Bereichen: ein Pro-Produkt backt seine Logikmodule ein, und sie reisen als
   `abWerkMitschrift.logikModul` mit der Datei (U2-ADR-398). `data.logikModule` traegt nur, was
   die Buergerin SELBST angedockt hat — in einem Pro-Depot ist das leer, und die Lese-App zeigte
   darum von einem Pro-Depot keinen einzigen Modul-Abschnitt.

   NICHT im Pruefstand (`logikModulPruefstandBerechnen`): dort geht es um den signierten Beleg
   eines angedockten Fremdmoduls. Ein eingebackenes Modul hat keinen und wuerde dort als
   „nicht pruefbar" erscheinen — eine Meldung ueber eine Pruefung, die niemand verlangt hat.
   Sichtbarkeit und Beleg sind zwei Fragen; diese Zeile beantwortet nur die erste. */
function _logikModuleAlleLesen(d) {
  const ziel = d || (typeof data !== 'undefined' ? data : null);
  const eigene = _depotModuleWirksamLesen((ziel && Array.isArray(ziel.logikModule)) ? ziel.logikModule : []).filter((m) => !_ALTE_ABWERK_KOPIEN_LESEN.has(m));   // E4; LESE-APP-MODULE-OHNE-WAHL
  let ausMitschrift = [];
  try {
    const m = ziel && ziel.abWerkMitschrift;
    if (m && Array.isArray(m.logikModul)) ausMitschrift = m.logikModul.filter(Boolean);
  } catch (_) { ausMitschrift = []; }
  const raus = eigene.slice();
  const gesehen = Object.create(null);
  for (const m of raus) if (m && m.id) gesehen[m.id] = true;
  for (const m of ausMitschrift) {
    if (m && m.id && gesehen[m.id]) continue;   // das Depot-eigene Modul gewinnt
    if (m && m.id) gesehen[m.id] = true;
    raus.push(m);
  }
  return raus;
}

/* Die Spur der ungültigen Logik-Module gehört in den Trichter, nicht erst in den Renderweg: der Hinweis in der Seitenleiste
   steht VOR dem Zeichnen des ersten Bereichs. Läuft NACH der Anmeldung der Bereichs-Module, weil die Prüfung den
   Bereichsindex braucht. `logikModulAbschnitteHTML` schreibt dieselbe Zeile noch einmal (dedupliziert). */
function _logikModuleVerwuerfeErfassenLesen(d) {
  _verwurfSpurZuruecksetzenLesen(['logik']);
  for (const roh of _logikModuleAlleLesen(d)) {
    if (!roh) continue;
    const geprueft = logikModulPruefenLesen(roh);
    if (!geprueft.gueltig) _verwurfSpurLesen('logik', roh.id, geprueft.grund);
  }
}
function logikModulAbschnitteHTML(sektorId) {
  const module = _logikModuleAlleLesen(typeof data !== 'undefined' ? data : null);
  let html = '';
  for (const roh of module) {
    if (!roh || roh.sektor !== sektorId) continue;
    const geprueft = logikModulPruefenLesen(roh);
    if (!geprueft.gueltig) { _verwurfSpurLesen('logik', roh.id, geprueft.grund); continue; }
    const logik = _logikModulTexteAufloesenLesen(geprueft.logik);
    const hinweise = new Map();
    const daten = datenSchemaLesenLesen(logik.datenSchema, hinweise);
    let koerper = '';
    for (const abschnitt of logik.abschnitte) {
      let abschnittHTML = '';
      for (const blk of (abschnitt.bloecke || [])) {
        const handler = LOGIK_BLOCK_HANDLER_LESEN[blk.typ];
        if (!handler) continue;
        const ergebnis = handler(blk, daten, hinweise);
        if (Array.isArray(ergebnis)) {
          for (const zeile of ergebnis) abschnittHTML += '<p class="sektion-hint vd-hinweis">' + escapeHTML(zeile) + '</p>';
        } else if (ergebnis && ergebnis.frage) {
          abschnittHTML += '<div class="feld-zeile"><div class="feld-label vd-beschriftung">' + escapeHTML(ergebnis.frage) + '</div>'
            + '<div class="feld-wert">' + escapeHTML(ergebnis.antwort) + '</div></div>';
        }
      }
      if (abschnittHTML) koerper += '<h3 class="vd-h3">' + escapeHTML(abschnitt.titel || '') + '</h3>' + abschnittHTML;
    }
    if (!koerper) continue;
    html += '<div class="sektion"><h2 class="vd-h2 sektion-titel">' + escapeHTML(logik.dokAusgabe.h1) + '</h2>';
    if (logik.dokAusgabe.herkunftText) html += '<p class="bereich-intro">' + escapeHTML(logik.dokAusgabe.herkunftText) + '</p>';
    // C1 (06.09.2026): `roh` ist der RAW-Depot-Eintrag (trägt `beleg`) — `logik` reicht ihn
    // bewusst nicht durch (s. ADR-Begründung an logikModulMarkeHTML/logikModulPruefstandBerechnen).
    html += logikModulMarkeHTML(roh);
    html += koerper + '</div>';
  }
  return html;
}

// Ein Bereich, alle Sektionen/Felder read-only.
/* A527 (27.08.2026, sicherheitsrelevanter Fund): der Kern hat das Sektor-Listenfeld
   `sektoren['people'].menschen` bei der Personen-Vereinheitlichung abgeschafft
   (U2-ADR-022) und rendert seither `data.menschen[]` direkt (menschenRegisterHTML,
   vivodepot.html). Die Lese-App zog das nie mit — ihr Feldkatalog fragte weiterhin das
   seit Monaten tote Sektor-Feld ab, das nie befüllt wurde. "Meine Menschen" zeigte darum
   IMMER "nicht hinterlegt", unabhängig davon, wie viele Personen im Register standen.
   Fix: für diesen einen Sektor wird `daten.menschen` aus dem echten Register gespeist,
   statt aus dem toten Sektor-Feld — alles andere (Kinder-Liste etc.) bleibt unverändert
   der generische Pfad. Die Markierung „Privat“ wird HIER gefiltert, nicht erst in der
   Zusammenfassung: vollExportJSON filtert data.menschen nicht danach (geprüft, keine
   Fundstelle) — ohne diesen Filter würde ausgerechnet die "nicht weitergeben"-Markierung
   durch den Fix zum ersten Mal sichtbar. */
function _sektorDatenFuerLesen(sektorId) {
  const basis = (data && data.sektoren && data.sektoren[sektorId]) || {};
  if (sektorId === _VORSORGE_ORTE_LESEN.person) return _personenstandAusSituationLesen(basis);
  if (sektorId !== _VORSORGE_ORTE_LESEN.menschen) return basis;
  const register = (data && Array.isArray(data.menschen)) ? data.menschen : [];
  return Object.assign({}, basis, { menschen: register.filter((m) => m && !_personWithheldLesen(m)).map(_personSchluesselNeu) });
}
/* Schema 88: bis Schema 87 trug das Register die drei Geburtsangaben unter deutschen Namen. Die
   Lese-App migriert nicht, sie liest beide; steht der neue Name schon, gewinnt er (wie die Stufe im Kern). */
const PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88 = _PERSON_ENTRIES_LESEN.previousKeys || Object.freeze([]);
/* Schema 89 (U2-ADR-439): bis Schema 88 standen die Urkunden-Ablageorte als eigene Felder der Situation Erbfall. Die
   Lese-App migriert nicht, sie liest beide; ein gesetztes Identitätsfeld gewinnt (wie die Stufe im Kern, dieselbe Tabelle). */
function _personenstandAusSituationLesen(basis) {
  const u = _eigenerWert(_SITUATIONSFELDER_FRUEHER, 'personenstand');
  const sit = u && data && data.situationen && data.situationen[u.situationId];
  if (!sit || typeof sit !== 'object') return basis;
  const text = (v) => (typeof v === 'string' && v.trim()) ? v : '';
  let aus = basis;
  for (const [alt, neu] of u.felder) {
    const wert = text(sit[alt]);
    if (!wert) continue;
    for (const feld of neu) if (!text(aus[feld])) { if (aus === basis) aus = Object.assign({}, basis); aus[feld] = wert; }
  }
  return aus;
}
function _personSchluesselNeu(m) {
  if (!PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88.some(([alt]) => Object.prototype.hasOwnProperty.call(m, alt))) return m;
  const p = Object.assign({}, m);
  for (const [alt, neu] of PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88) {
    if (!Object.prototype.hasOwnProperty.call(p, alt)) continue;
    if (!Object.prototype.hasOwnProperty.call(p, neu)) p[neu] = p[alt];
    delete p[alt];
  }
  return p;
}
/* ══ LESEN JA, GELTEN NEIN (Befund LESE-APP-MODULE-OHNE-WAHL, Nachbau C, 17.10.2026) ═══════════════════════════════════
   Ein Bereich mit Werten, den nur ein NICHT angewandtes Bereichsmodul der Datei beschreibt, erscheint neutral: je Feld die Kennung
   und ihr Wert, so wie sie in der Datei stehen, gekennzeichnet als aus einer nicht angewandten Erweiterung. Die Erweiterung bestimmt
   dabei weder Label noch Typ noch Reihenfolge: Titel ist die Kennung des Bereichs, die Felder stehen in der Reihenfolge der Werte in
   der Datei, jeder Wert wird lesbar flach gezeigt (Listen und verschachtelte Werte vollständig) und nur HTML-sicher maskiert.
   EINE Ausnahme, und sie nimmt nur weg: ein Feld, das die Person (`sensibelFelder`) oder das Modul als sensibel führt, wird wie überall
   in der Lese-App zurückgehalten (Kennung und „hinterlegt“, nie der Wert). Ein Modul kann damit nichts zeigen, nur verbergen, was es
   ohnehin selbst beschreibt. */
function _bereicheNichtAngewandtLesen(depot) {
  const raus = [];
  try {
    const d = (depot && typeof depot === 'object') ? depot : (typeof data !== 'undefined' ? data : null);
    const sekt = d && d.sektoren;
    if (!sekt || typeof sekt !== 'object') return raus;
    const ohneModule = !_umzugsModuleDa();   // ohne die Inhalts-Module erscheint jeder unbekannte Bereich so, nie eine leere Sicht
    const beschrieben = Object.create(null);
    for (const m of (Array.isArray(d.bereichsModule) ? d.bereichsModule : [])) {
      if (!_depotModulNichtAngewandtLesen(m) || !m.bereiche || typeof m.bereiche !== 'object' || Array.isArray(m.bereiche)) continue;
      for (const id of Object.keys(m.bereiche)) {
        if (!beschrieben[id]) beschrieben[id] = new Set();
        const def = m.bereiche[id];
        for (const se of ((def && Array.isArray(def.sektionen)) ? def.sektionen : [])) {
          for (const f of ((se && Array.isArray(se.felder)) ? se.felder : [])) if (f && typeof f.id === 'string' && f.sensibel === true) beschrieben[id].add(f.id);
        }
      }
    }
    for (const id of Object.keys(sekt)) {
      if (!(beschrieben[id] || ohneModule) || SEKTOR_BY_ID[id]) continue;
      const werte = sekt[id];
      if (!werte || typeof werte !== 'object' || Array.isArray(werte) || !Object.keys(werte).length) continue;
      raus.push({ id, werte, sensibelAusModul: beschrieben[id] || new Set(), notConverted: !beschrieben[id] });
    }
  } catch (e) { /* defensiv — eine Ansicht darf dem Empfänger nie sein Depot nehmen */ }
  return raus;
}
/* Ein Wert lesbar und flach: Text, Zahl und Wahrheitswert wie sie sind; eine Liste Eintrag für Eintrag (`; `); ein Objekt als
   `Schlüssel: Wert` (`, `), verschachtelt in Klammern. Nichts wird weggelassen. */
function _wertFlachLesen(w) {
  if (w === null || w === undefined) return '';
  if (Array.isArray(w)) return listedGroups(w.map((x) => (x && typeof x === 'object') ? '(' + _wertFlachLesen(x) + ')' : _wertFlachLesen(x)));
  if (typeof w === 'object') {
    return listed(Object.keys(w).map((k) => {
      const v = w[k];
      return labelled(k, (v && typeof v === 'object') ? '(' + _wertFlachLesen(v) + ')' : _wertFlachLesen(v));
    }));
  }
  return String(w);
}
/* A file that was not converted carries earlier names. A field that is sensitive under its present name stays held back under the earlier one, and so
   does a field whose present name is not known. */
function _sensitiveUnderEarlierName(areaId, fieldId) {
  const renamed = KENNUNG_MAPPING.find((m) => m && !m.istUnterfeld && m.kennungAlt === areaId + '.' + fieldId);
  const field = renamed ? _feldDefLesen(...renamed.kennungNeu.split('.')) : null;
  return !field || (!!field.sensibel || (field.unterFelder || []).some((u) => u.sensibel));
}
function _bereichNichtAngewandtHTML(sektorId) {
  const b = _bereicheNichtAngewandtLesen(data).find((x) => x.id === sektorId);
  if (!b) return '';
  let html = '<div class="bereich bereich--nicht-angewandt"><div class="bereich-kopf"><h1 class="vd-h1">' + escapeHTML(b.id) + '</h1></div>' +
    '<p class="bereich-intro">' + escapeHTML(b.notConverted ? STRINGS.earlierFileNotConverted : STRINGS.bereichNichtAngewandtText) + '</p><div class="sektion">';
  const marke = b.notConverted ? '' : STRINGS.feldNichtAngewandtMarke;
  for (const k of Object.keys(b.werte)) {
    const sensibel = feldIstSensibel({ id: k, sensibel: b.sensibelAusModul.has(k) || (b.notConverted && _sensitiveUnderEarlierName(b.id, k)) }, b.id);
    if (sensibel) { html += zurueckgehaltenLabelZeileHTML(k, marke); continue; }
    html += '<div class="feld-zeile"><div class="feld-label vd-beschriftung">' + escapeHTML(k) + (marke ? '<span class="feld-quelle"> · ' + escapeHTML(marke) + '</span>' : '') + '</div>' +
      '<div class="feld-wert">' + escapeHTML(_wertFlachLesen(b.werte[k])) + '</div></div>';
  }
  html += '</div></div>';
  return html;
}
function sektorHTML(sektorId) {
  const sek = SEKTOR_BY_ID[sektorId];
  if (!sek) return _bereichNichtAngewandtHTML(sektorId);   // Nachbau C: lesen ja, gelten nein
  // U2-ADR-323: ein angedockter Bereich traegt seinen Rand und nennt seine Herkunft.
  const _angedockt = !!sek.angedockt;
  let html = '<div class="bereich' + (_angedockt ? ' bereich--angedockt' : '') + '">' +
    // Befund 1: <h1> statt <h2> — wortgleicher Spiegel des Kerns (vivodepot.html:27388, axe
    // page-has-heading-one). Genau eine Bereich-Sicht ersetzt je Render #app vollständig, nie
    // zwei bereich-kopf gleichzeitig — sicher als einziges h1 der Sicht.
    '<div class="bereich-kopf"><h1 class="vd-h1">' + escapeHTML(bereichNameLesen(sek)) + '</h1></div>';
  if (sek.einfuehrungstext) html += '<p class="bereich-intro">' + escapeHTML(_textLesenBekannt(sektorId + '.einfuehrungstext') || sek.einfuehrungstext) + '</p>';
  const daten = _sektorDatenFuerLesen(sektorId);
  for (const sektion of (sek.sektionen || [])) {
    const felder = sektion.felder || [];
    // Sektion auslassen, wenn kein Feld eingetragen ist (kompakte Lese-Sicht).
    // Sensibel-Zurückhaltung (Befund 2, 12./13.08.2026): schema- ODER nutzer-sensible
    // Felder erscheinen in der Lese-App nie, unbedingt (kein inklSensibel-Gegenstück).
    // M1 Zug 5/Zug 5: über die Auflösung — nach dem Umzug hat der Bereich den Schlüssel nicht mehr.
    const sichtbar = felder.filter(f => feldEingetragen(f, feldRohwert(sektorId, f, daten)) && !feldIstSensibel(f, sektorId));
    // Hinterlegt, aber zurückgehalten ist etwas anderes als „nicht hinterlegt": Name des Felds und
    // eigener Satz, nie der Wert (19.09.2026).
    const zurueck = felder.filter(f => (feldEingetragen(f, feldRohwert(sektorId, f, daten)) && feldIstSensibel(f, sektorId)) || _entryWithoutPlaceAt(sektorId, f.id));
    const nichtFrei = felder.filter(f => _empfaengerListeHat('empfaengerZurueckgehalten', sektorId + '.' + f.id));
    // Teil C (29.11.2026): an der Stelle seiner Sektion die Zeilen des Stellen-Registers, wie im Kern; die Sektion steht auch dann,
    // wenn nur das Register Zeilen hat.
    const stellen = _stellenRegisterZeilenLesen(sektorId, sektion.id);
    if (!sichtbar.length && !zurueck.length && !nichtFrei.length && !stellen.length) continue;
    // Befund 1: <h2> statt <h3> — die bereich-kopf-Überschrift darüber ist jetzt <h1>.
    const sektionLabel = _textLesenBekannt(sektorId + '#' + sektion.id + '.label') || sektion.label || '';
    html += '<div class="sektion"><h2 class="vd-h2 sektion-titel">' + escapeHTML(sektionLabel) + '</h2>';
    html += _sektionZeilenNachKartenHTML(sektorId, sektion, { sichtbar, zurueck, nichtFrei }, daten);
    if (stellen.length) {
      html += '<div class="feld-zeile feld-liste stellen-register"><div class="feld-wert"><ul class="liste-eintraege">';
      for (const name of stellen) html += '<li><span class="liste-eintrag-text">' + escapeHTML(name) + '</span></li>';
      html += '</ul></div></div>';
    }
    html += '</div>';
  }
  // U2-ADR-037: eingewanderte Template-Felder read-only ans Bereich-Ende spiegeln (gleicher Look
  // wie Kern-Felder; Wert aus dem geteilten Slot daten[feldId]; leere + unbekannte Typen übersprungen).
  for (const g of _templateGroupsByMark(sektorId)) {
    /* A359 Bauweg 3: dieselbe Sensibel-Zurückhaltung wie oben für die Katalog-Felder —
       schema- ODER nutzer-sensibel, unbedingt, ohne Opt-in-Gegenstück. Ein angedocktes Feld
       hier zu zeigen, während das Kern-Feld daneben zurückgehalten wird, wäre eine
       Offenlegung durch die Hintertür. */
    const sichtbar = g.felder.filter(d => {
      const f = _tplDefAlsFeld(d);
      return feldEingetragen(f, daten[d.feldId]) && !feldIstSensibel(f, sektorId);
    });
    const zurueckTpl = g.felder.filter(d => {
      const f = _tplDefAlsFeld(d);
      return feldEingetragen(f, daten[d.feldId]) && feldIstSensibel(f, sektorId);
    });
    if (!sichtbar.length && !zurueckTpl.length) continue;
    html += '<div class="sektion"><h2 class="vd-h2 sektion-titel">' + escapeHTML(g.label) + '</h2>';
    // A318 Zug 2c: die Herkunft dieser Felder, bevor sie gelesen werden — geprüft, abgelaufen,
    // nicht bestanden oder nicht prüfbar. Vor den Zeilen, weil sie sagt, wie sie zu lesen sind.
    html += vorlagenMarkeHTML(sichtbar);
    for (const d of sichtbar) html += feldZeileHTML(sektorId, _tplDefAlsFeld(d), daten[d.feldId]);
    for (const d of zurueckTpl) html += zurueckgehaltenZeileHTML(sektorId, _tplDefAlsFeld(d));
    html += '</div>';
  }
  // A528: eingelassene logikModule (Siebtes Register), die zu diesem Sektor gehören — additiv,
  // wie die angedockten Template-Felder oben.
  html += logikModulAbschnitteHTML(sektorId);
  // Falls gar nichts eingetragen ist. Prüft auch sektion-hint (logikModul-"immer"/"crossRef"-
  // Absätze tragen kein feld-zeile — ein Modul, das NUR aus solchen Absätzen besteht, darf nicht
  // fälschlich zusätzlich als "nicht hinterlegt" gelten).
  if (!html.includes('feld-zeile') && !html.includes('sektion-hint')) html += '<p class="leer-bereich">' + escapeHTML(STRINGS.leerZustand) + '</p>';
  html += '</div>';
  return html;
}

/* Karten eines Abschnitts (02.12.2026, wie im Kern _sektionKartenListe): trägt der Abschnitt `karten` aus dem Bereichs-Template
   (erzeugt in SEKTOREN, tools/build-sektoren-lesen.js), stehen seine Zeilen je Karte unter deren Titel, in der Reihenfolge des
   Templates. Der Titel kommt über die Anfrage (`feldgruppe.<id>.label`), sonst aus `label` der Karte; ohne Titel steht die Gruppe
   ohne Überschrift, nie mit ihrer Kennung. Ein Feld gehört zur ersten Karte, die es nennt; ein Feld ohne Karte steht danach, ohne
   Überschrift, damit nichts verloren geht. Zurückhaltung und Freigabe bleiben, wie sie sind: es wird nur gruppiert, nichts gezeigt,
   was vorher nicht gezeigt wurde. Ohne `karten` dieselbe Zeilenfolge wie vorher. Probe: tests/lese-app-feldgruppe-aus-template.test.js. */
function _sektionZeilenNachKartenHTML(sektorId, sektion, teile, daten) {
  const zeilen = (t) => {
    let h = '';
    for (const f of t.sichtbar) h += feldZeileHTML(sektorId, f, feldRohwert(sektorId, f, daten));
    for (const f of t.zurueck) h += zurueckgehaltenZeileHTML(sektorId, f);
    for (const f of t.nichtFrei) h += nichtFreigegebenZeileHTML(sektorId, f);
    return h;
  };
  const karten = (Array.isArray(sektion.karten) ? sektion.karten : []).filter((k) => k && typeof k.id === 'string' && Array.isArray(k.felder));
  if (!karten.length) return zeilen(teile);
  const karteVon = new Map();
  for (const k of karten) for (const id of k.felder) if (!karteVon.has(id)) karteVon.set(id, k.id);
  const nur = (kid) => ({
    sichtbar: teile.sichtbar.filter((f) => karteVon.get(f.id) === kid),
    zurueck: teile.zurueck.filter((f) => karteVon.get(f.id) === kid),
    nichtFrei: teile.nichtFrei.filter((f) => karteVon.get(f.id) === kid),
  });
  let html = '';
  for (const k of karten) {
    const inhalt = zeilen(nur(k.id));
    if (!inhalt) continue;
    const titel = _textLesenBekannt('feldgruppe.' + k.id + '.label') || k.label || '';
    html += '<div class="feldgruppe">';
    if (titel) html += '<h3 class="vd-h3 feldgruppe-titel">' + escapeHTML(titel) + '</h3>';
    html += inhalt;
    html += '</div>';
  }
  return html + zeilen(nur(undefined));
}
