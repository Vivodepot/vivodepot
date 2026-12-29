function _bereichRegisterAusDateiLesen(roh, sektionen, eintrag) {
  const merkmale = (Array.isArray(roh.merkmale) ? roh.merkmale : []).filter((m) => _BEREICH_AUS_DATEI_MERKMALE_LESEN.indexOf(m) >= 0);
  if (merkmale.length) eintrag.merkmale = Object.freeze(merkmale);
  const r = (roh.rollen && typeof roh.rollen === 'object' && !Array.isArray(roh.rollen)) ? roh.rollen : {};
  const eigene = (Array.isArray(sektionen) ? sektionen : []).map((s) => s && s.id).filter((x) => typeof x === 'string');
  const rollen = {};
  for (const k of _BEREICH_AUS_DATEI_SEKTIONS_ROLLEN_LESEN) if (typeof r[k] === 'string' && eigene.indexOf(r[k]) >= 0) rollen[k] = r[k];
  for (const k of Object.keys(_BEREICH_AUS_DATEI_SPEICHER_LESEN)) if (r[k] === _BEREICH_AUS_DATEI_SPEICHER_LESEN[k]) rollen[k] = r[k];
  if (Object.keys(rollen).length) eintrag.rollen = Object.freeze(rollen);
}
/* Die Zeilen des Stellen-Registers an der Stelle seiner Sektion, nur lesend — Spiegel von `stellenRegisterHTML` im Kern ohne Knöpfe.
   Die Art einer Stelle löst die Lese-App nicht auf (sie hat keine Arten-Leseregel); sie zeigt den Namen.
   IN EINER DATEI AN ANGEHÖRIGE (`empfaengerAusschnitt`) NUR BEI FREIGEGEBENEM BEREICH: die Definitionen aller Bereichsmodule gehen
   immer mit, und eine Stelle steht schon dann in der Datei, wenn ein freigegebenes Feld eines anderen Bereichs auf sie verweist
   (verweisZieleNachziehen im Kern). Ohne diese Grenze zeigte ein Bereich, den der Kreis nicht bekommt, ihre Zeile. Freigegeben ist
   ein Bereich, aus dem der Ausschnitt Angaben trägt. */
function _stellenRegisterZeilenLesen(sektorId, sektionId) {
  if (bereichRolle(sektorId, 'stellenSektion') !== sektionId) return [];
  if (data && data.empfaengerAusschnitt) {
    const werte = data.sektoren && data.sektoren[sektorId];
    if (!werte || typeof werte !== 'object' || !Object.keys(werte).length) return [];
  }
  const speicher = bereichRolle(sektorId, 'stellenListe');
  const liste = (speicher && data && Array.isArray(data[speicher])) ? data[speicher] : [];
  return liste.filter((st) => st && st.id).map((st) => ((typeof st.name === 'string' && st.name.trim()) ? st.name : STRINGS.leerZustand));
}
function bereichsModulPruefenLesen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', bereiche: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (BEREICH_MODUL_SCHLUESSEL_LESEN.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', bereiche: null, verworfene };
  }
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) {
    return { gueltig: false, grund: 'herkunft', bereiche: null, verworfene };
  }
  if (!modul.bereiche || typeof modul.bereiche !== 'object' || Array.isArray(modul.bereiche)) {
    return { gueltig: false, grund: 'bereiche', bereiche: null, verworfene };
  }
  if (_bereichsModulTraegtBeschriftungLesen(modul)) {
    const s = (typeof modul.sprache === 'string') ? modul.sprache.trim() : '';
    if (!s) return { gueltig: false, grund: 'sprache', bereiche: null, verworfene };
    if (!_MODUL_SPRACHE_FORM_LESEN.test(s)) return { gueltig: false, grund: 'sprache-form', bereiche: null, verworfene };
  }
  const bereiche = [];
  for (const id of Object.keys(modul.bereiche)) {
    const roh = modul.bereiche[id];
    if (!roh || typeof roh !== 'object') { verworfene.push({ id, grund: 'kein-objekt' }); continue; }
    if (!_BEREICH_ID_FORM_LESEN.test(id)) { verworfene.push({ id, grund: 'id' }); continue; }
    if (BEREICH_IDS_EINGEBAUT_LESEN.indexOf(id) >= 0) { verworfene.push({ id, grund: 'reserviert' }); continue; }
    /* DAS LABEL DARF AUS DEM TEXTSATZ KOMMEN (19.09.2026, Golden-Master-Fund — der Kern bekam
       diesen Fallback schon am 08.09.2026, s. dessen bereichsModulPruefen: „die Eintraege des
       eingebetteten Buendels tragen GAR KEIN Label — jede Beschriftung kommt aus dem Textsatz").
       Dieser Spiegel blieb stehen und verlangte weiter ein Inline-Label — GEMESSEN: jedes der
       sechs Pro-Firmenbereiche-Module (AB_WERK_BEREICH_QUELLEN, ohne roh.label, Label kommt aus
       AB_WERK_TEXTSATZ_DE/EN über <id>.label) fiel damit VOLLSTAENDIG durch diese Pruefung —
       nicht nur ohne Beschriftung, sondern gar nicht erst registriert (`bereiche.length === 0`
       → `grund: 'leer'`). Eine Buergerin, die ihre Pro-Datei einer Angehörigen zum Lesen gibt,
       sah ihre kompletten Firmenbereiche nicht — kein Absturz, keine Meldung, nur Abwesenheit.
       Dieselbe Grenze wie im Kern: weggelassen werden darf das Label nur, wenn der Textsatz die
       Kennung `<id>.label` TATSAECHLICH kennt. */
    const label = typeof roh.label === 'string' ? roh.label.trim() : '';
    if (!label) {
      let ausSatz = null;
      try { ausSatz = textLesen(id + '.label'); } catch (_) { ausSatz = null; }
      if (!(typeof ausSatz === 'string' && ausSatz.trim())) {
        verworfene.push({ id, grund: 'kein-label' }); continue;
      }
    }
    /* SEKTIONEN REISEN MIT (Korrektur 16.09.2026, Code-Review M2). Hier stand
       `sektionen: []` mit der Begründung „wörtlich derselbe Weg wie im Kern". Das war es bis
       zum 08.09.2026 — dann zog der Kern um (`_templateSektionenPruefen` in `bereichsModulPruefen`:
       ein Bereichs-Modul trägt Bereich UND Felder, wie das eingebettete Bündel), und dieser
       Spiegel blieb stehen. Gemessen: ein pro-de-Depot zeigte in der Lese-App seine sieben
       Pro-Bereiche mit Namen, aber ohne ein einziges Feld — „nicht hinterlegt", obwohl zwei
       Werte in der Datei standen und die Definitionen in der Mitschrift. Ein Modul ohne
       `sektionen` bleibt beim leeren Array und damit bei der alten Aussage. */
    /* Die Einführung reist wie im Kern (`bereichsModulPruefen`): Satz zuerst, das Inline der Datei zuletzt. Ohne
       diesen Getter zeigte die Lese-App für keinen Bereich aus der Datei eine Einführung (LESE-APP-EINFUEHRUNG-MODULBEREICH). */
    const einfInline = (typeof roh.einfuehrungstext === 'string' && roh.einfuehrungstext.trim()) ? roh.einfuehrungstext : null;
    const eintrag = {
      id, sektionen: _templateSektionenPruefenLesen(id, roh.sektionen, verworfene), angedockt: true, herkunft: modul.herkunft,
      get label() { return _bereichLabelTextLesen(id, label); },
      get einfuehrungstext() {
        let t = null;
        try { t = textLesen(id + '.einfuehrungstext'); } catch (_) { t = null; }
        if (typeof t === 'string' && t.trim()) return t;
        return einfInline === null ? undefined : einfInline;
      },
    };
    _bereichRegisterAusDateiLesen(roh, eintrag.sektionen, eintrag);
    bereiche.push(Object.freeze(eintrag));
  }
  if (!bereiche.length) return { gueltig: false, grund: 'leer', bereiche: null, verworfene };
  return { gueltig: true, grund: null, bereiche, verworfene };
}
/* Spiegel von `_templateFeldMitTexten` im Kern (B3, 16.09.2026, U2-ADR-398): Feld, Unterfeld und
   Option eines angedockten, nicht eingebauten Bereichs lesen den Textsatz — als Kopie, damit
   kein Getter in die geöffnete Datei gerät. */
function _textGetterAnhaengenLesen(objekt, feldname, kennung) {
  const rueckfall = (typeof objekt[feldname] === 'string' && objekt[feldname].trim()) ? objekt[feldname] : undefined;
  Object.defineProperty(objekt, feldname, {
    get() { let t = null; try { t = textLesen(kennung); } catch (_) { t = null; }
      return (typeof t === 'string' && t.trim()) ? t : rueckfall; },
    enumerable: true, configurable: true,
  });
}
function _templateFeldMitTextenLesen(bereichId, feld) {
  if (!feld || typeof feld !== 'object' || typeof feld.id !== 'string') return feld;
  const kennung = bereichId + '.' + feld.id;
  const kopie = Object.assign({}, feld);
  _textGetterAnhaengenLesen(kopie, 'label', kennung + '.label');
  if (typeof feld.hint === 'string' && feld.hint.trim()) _textGetterAnhaengenLesen(kopie, 'hint', kennung + '.hint');
  if (Array.isArray(feld.unterFelder)) {
    kopie.unterFelder = feld.unterFelder.map((uf) => {
      if (!uf || typeof uf !== 'object' || typeof uf.id !== 'string') return uf;
      const u = Object.assign({}, uf);
      _textGetterAnhaengenLesen(u, 'label', kennung + '/' + uf.id + '.label');
      return u;
    });
  }
  if (Array.isArray(feld.optionen)) {
    kopie.optionen = feld.optionen.map((o) => {
      if (!o || typeof o !== 'object' || typeof o.wert !== 'string') return o;
      const k = Object.assign({}, o);
      _textGetterAnhaengenLesen(k, 'label', kennung + '/' + o.wert + '.label');
      return k;
    });
  }
  return kopie;
}

/* Wörtlicher Spiegel von `_templateSektionenPruefen` im Kern (16.09.2026, Code-Review M2) —
   dieselben Gründe für Verwurf, dieselbe Label- und Hint-Reihenfolge (Textsatz zuerst, dann das
   mitgelieferte Inline, dann die ID). Die Felder selbst prüft auch der Kern hier nicht; sie
   werden als Definitionen übernommen, wie sie in der Datei stehen. Ein zweiter, abweichender
   Weg wäre genau der Fehler, den diese Funktion behebt. */
function _templateSektionenPruefenLesen(bereichId, roh, verworfene) {
  const _eingebaut = BEREICH_IDS_EINGEBAUT_LESEN.includes(bereichId);
  const _vielleichtFrieren = (o) => (_eingebaut ? o : Object.freeze(o));
  if (roh === undefined || roh === null) return _vielleichtFrieren([]);
  if (!Array.isArray(roh)) { verworfene.push({ id: bereichId, grund: 'sektionen-keine-liste' }); return _vielleichtFrieren([]); }
  const raus = [];
  const gesehen = new Set();
  for (const sek of roh) {
    if (!sek || typeof sek !== 'object') { verworfene.push({ id: bereichId, grund: 'sektion-kein-objekt' }); continue; }
    const sid = (typeof sek.id === 'string') ? sek.id.trim() : '';
    if (!sid) { verworfene.push({ id: bereichId, grund: 'sektion-ohne-id' }); continue; }
    if (gesehen.has(sid)) { verworfene.push({ id: bereichId, grund: 'sektion-doppelt', was: sid }); continue; }
    gesehen.add(sid);
    const inline = (typeof sek.label === 'string' && sek.label.trim()) ? sek.label.trim() : null;
    const kennung = bereichId + '#' + sid;
    const hintInline = (typeof sek.hint === 'string' && sek.hint.trim()) ? sek.hint : null;
    raus.push(_vielleichtFrieren({
      id: sid,
      get hint() {
        let t = null;
        try { t = textLesen(kennung + '.hint'); } catch (_) { t = null; }
        if (typeof t === 'string' && t.trim()) return t;
        return hintInline === null ? undefined : _markePlatzhalterAufloesen(hintInline);
      },
      felder: _vielleichtFrieren(Array.isArray(sek.felder)
        ? (_eingebaut ? sek.felder.slice() : sek.felder.map((f) => _templateFeldMitTextenLesen(bereichId, f))) : []),
      get label() {
        let t = null;
        try { t = textLesen(kennung + '.label'); } catch (_) { t = null; }
        if (typeof t === 'string' && t.trim()) return t;
        return inline || sid;
      },
    }));
  }
  return _vielleichtFrieren(raus);
}

/* DIE AB-WERK-MITSCHRIFT ALS ZWEITE QUELLE (16.09.2026, U2-ADR-398).
   Ein Depot, das in einem Produkt angelegt wurde, traegt dessen eingebackene Struktur als
   Mitschrift mit sich: `abWerkMitschrift.bereich` (Bereichs-Module) und, seit 16.09.2026,
   `abWerkMitschrift.bereichsErsatz` (die Bereiche eines Pro-Produkts, die nicht ueber die
   Bereichs-Quellen kommen). Die Lese-App hat kein Produkt, aus dem sie die Struktur sonst
   nehmen koennte — fuer sie ist die Datei die EINZIGE Quelle. Las sie nur `bereichsModule`,
   sah sie die Pro-Werte einer Buergerin ohne die Definitionen, die ihnen ihre Namen geben.

   NUR `neu`, NIE `ersetzt` — woertlich dieselbe Grenze wie im Kern: die Mitschrift darf
   BENENNEN, was ein anderes Produkt anlegte, aber nichts verdraengen. */
function _mitschriftBereichsQuellenLesen(ziel) {
  const raus = [];
  /* SICHTBARKEIT UND RECHTE SIND ZWEI DINGE (Befund MITSCHRIFT-AB-WERK-NACH-POSITION, 11.10.2026; U2-ADR-160, U2-ADR-398): JEDE
     strukturell gültige Definition der Mitschrift wird angemeldet und gezeigt, gleich ob sie nach INHALT ausgeliefert ist
     (_bereichsDefinitionAusgeliefertLesen, beim Öffnen gemessen). Das Urteil entscheidet hier nur die Herkunft
     (modulHerkunftBerechnen zählt eine nicht erkannte als Erweiterung ohne geprüfte Herkunft). Eigenschaften mit Wirkung über das
     Anzeigen hinaus übernimmt der Prüfer der Lese-App aus keinem Datei-Bereich (nur Kennung, Beschriftung, Abschnitte). Eine
     eingebaute Kennung benennt der Prüfer als `reserviert`. */
  try {
    const m = ziel && ziel.abWerkMitschrift;
    if (!m || typeof m !== 'object') return raus;
    if (Array.isArray(m.bereich)) for (const b of m.bereich) if (b) raus.push(b);
    const e = m.bereichsErsatz;
    if (e && typeof e === 'object' && !Array.isArray(e) && e.neu && typeof e.neu === 'object'
        && !Array.isArray(e.neu) && Object.keys(e.neu).length) {
      /* `sprache` ist Pflicht, sobald ein Modul Beschriftungen traegt — sonst verwirft der
         Pruefer das ganze Modul (`grund: 'sprache'`, gemessen beim Bau). Die Sprache des
         Ersatzes ist die des Produkts, das ihn eingebacken hat. */
      let sprache = _textsatzSpracheEingebaut();
      const s = m.sprache;
      if (s && typeof s.sprache === 'string' && s.sprache.trim()) sprache = s.sprache.trim();
      raus.push({ modulTyp: 'bereich', moduleVersion: 1, herkunft: 'mitschrift/bereichsErsatz', sprache, bereiche: e.neu });
    }
  } catch (_) { /* Mitschrift nicht lesbar, bleibt leer */ }
  return raus;
}

/* Dritte Quelle nach den Depot-Modulen und der Mitschrift, wie im Kern (Stufe 5): nur ein Bereich, zu dem die Datei Werte trägt, den
   keine der beiden ersten Quellen schon bringt, und nie eine eingebaute Kennung. Der Platz AB_WERK_BEREICHE_BEKANNT wird beim Bau aus dem Rezept
   gefüllt (18.12.2026), nicht aus dem Depot; in der Quelle ist er leer. */
function _bekannteBereichsQuellenLesen(ziel, vorher) {
  const raus = [];
  try {
    const q = (typeof AB_WERK_BEREICHE_BEKANNT !== 'undefined') ? AB_WERK_BEREICHE_BEKANNT : null;
    if (!q || !q.neu || Object(q.neu) !== q.neu || !ziel || Object(ziel) !== ziel) return raus;
    const schon = new Set();
    for (const m of (vorher || [])) for (const id of Object.keys((m && m.bereiche) || {})) schon.add(id);
    const hatWert = (o) => !!o && Object(o) === o
      && Object.keys(o).some((k) => { const v = o[k]; return v != null && v !== '' && !(Array.isArray(v) && !v.length); });
    const bereiche = {};
    for (const id of Object.keys(q.neu)) {
      if (schon.has(id) || BEREICH_IDS_EINGEBAUT_LESEN.indexOf(id) >= 0) continue;
      if (!hatWert(ziel.sektoren && ziel.sektoren[id]) && !hatWert(ziel.bereicheVerwaist && ziel.bereicheVerwaist[id])) continue;
      bereiche[id] = q.neu[id];
    }
    if (Object.keys(bereiche).length) raus.push({ modulTyp: 'bereich', moduleVersion: 1, herkunft: 'vivodepot/bereiche-bekannt', sprache: _textsatzSpracheEingebaut(), bereiche });
  } catch (_) { /* Region nicht lesbar, bleibt leer */ }
  return raus;
}

/* Die Gruppe „Die Firma“ der Identität in Pro: die Identität ist ein eingebauter Bereich (ihre Fassung aus einer Datei wäre `reserviert`), die
   Zusatzfelder kommen darum als Ergänzung (Platz AB_WERK_BEREICHE_BEKANNT, Schlüssel `ergaenzung`). Wie die dritte Quelle oben nur, wo die Datei Werte
   zu diesen Feldern trägt; sonst bleibt die eingebaute Identität unverändert. */
let _IDENTITAET_ERGAENZT_LESEN = null;
/* Die Identität, über ihre Rolle gefunden (ankerNameFelder), nicht als Kennung — wie bereichMitRolle im Kern. */
function _identitaetIdLesen() {
  try {
    const s = (Array.isArray(SEKTOREN) ? SEKTOREN : []).find((x) => x && x.id && bereichRolle(x.id, 'ankerNameFelder') != null);
    return s ? s.id : null;
  } catch (e) { return null; }
}
function _identitaetErgaenzenLesen(ziel) {
  _IDENTITAET_ERGAENZT_LESEN = null;
  try {
    const idB = _identitaetIdLesen();
    if (!idB) return;
    const q = (typeof AB_WERK_BEREICHE_BEKANNT !== 'undefined') ? AB_WERK_BEREICHE_BEKANNT : null;
    const sek = q && q.ergaenzung && q.ergaenzung[idB] && q.ergaenzung[idB].sektionen;
    const werte = ziel && ziel.sektoren && ziel.sektoren[idB];
    if (!Array.isArray(sek) || !sek.length || !werte || Object(werte) !== werte) return;
    const hatWert = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length) && !(Object(v) === v && !Array.isArray(v) && !Object.keys(v).length);
    const gebraucht = sek.filter((se) => (se.felder || []).some((f) => hatWert(werte[f.id])));
    if (!gebraucht.length) return;
    const basis = SEKTOREN.find((x) => x.id === idB);
    if (!basis) return;
    const roh = gebraucht.map((se) => Object.assign({}, se, { felder: (se.felder || []).map((f) => _templateFeldMitTextenLesen(idB, f)) }));
    const vorhanden = new Set((basis.sektionen || []).map((x) => x.id));
    const neu = _templateSektionenPruefenLesen(idB, roh.filter((se) => !vorhanden.has(se.id)), []);
    if (!neu.length) return;
    _IDENTITAET_ERGAENZT_LESEN = Object.assign({}, basis, { sektionen: neu.concat(basis.sektionen || []) });
  } catch (_) { _IDENTITAET_ERGAENZT_LESEN = null; /* Region nicht lesbar: die eingebaute Identität bleibt */ }
}

/* FELDER FRÜHERER DATEIEN IN EINGEBAUTEN BEREICHEN (23.12.2026, Befund LESE-APP-FELD-FRUEHERER-DATEI-OHNE-ZEILE; U2-ADR-160: der Bereichssatz ist
   eine Eigenschaft der Datei). Trägt die Datei eine Angabe in einem eingebauten Bereich, die er nicht mehr kennt, zeigt die Lese-App sie an ihrem
   Ort mit der Definition der Datei, ohne diese mit der des Umzugsziels. Ergänzt wird nur, was fehlt; eine eingebaute Definition bleibt, wie sie ist.
   SCHUTZ: „ungeschützt“ aus der Datei zählt nur, wenn ihre Definition als ausgeliefert erkannt ist oder das heutige Ziel ungeschützt ist. Sonst
   ist die Angabe geschützt: ein Modul ohne geprüfte Herkunft darf ein Feld benennen und schützen, nie den Schutz aufheben. */
let _BEREICH_ERGAENZT_LESEN = Object.create(null);
let _FELDER_UNGEPRUEFT_LESEN = new Set();    // Adressen, deren Definition aus einem nicht erkannten Modul stammt
let _BEREICHE_GEPRUEFT_LESEN = new Set();    // angedockte Bereiche, deren Definition erkannt ist oder aus der Lese-App selbst kommt
function _bereicheAusDateiErgaenzenLesen(ziel, quellen) {
  const daten = (ziel && ziel.sektoren) || {};
  const eigen = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  const leer = (v) => v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
  const zurueck = (ziel && ziel.empfaengerAusschnitt && Array.isArray(ziel.empfaengerZurueckgehalten)) ? ziel.empfaengerZurueckgehalten : [];
  for (const id of Object.keys(SEKTOR_BY_ID)) {
    const basis = SEKTOR_BY_ID[id];
    const eingebaut = BEREICH_IDS_EINGEBAUT_LESEN.indexOf(id) >= 0;   // ein angedockter Bereich hat seine Definition schon; ihm fehlt höchstens ein umgezogenes Feld
    const gueltig = ziel && ziel.feldGueltigkeit && ziel.feldGueltigkeit[id];
    const gebraucht = (f) => (eigen(daten[id], f) && !leer(daten[id][f])) || (eigen(gueltig, f) && !leer(gueltig[f])) || zurueck.indexOf(id + '.' + f) >= 0;
    const bekannt = new Set((basis.sektionen || []).flatMap((x) => x.felder || []).map((f) => f.id));
    const funde = [];   // { sektion, feld, erkannt }: die erkannten Definitionen zuerst, bei gleichem Rang in der Reihenfolge der Quellen
    for (const m of (eingebaut ? quellen : [])) {
      const def = m && eigen(m.bereiche, id) ? m.bereiche[id] : null;
      for (const sektion of (def && Array.isArray(def.sektionen) ? def.sektionen : [])) {
        for (const feld of (sektion && Array.isArray(sektion.felder) ? sektion.felder : [])) {
          if (feld && typeof feld.id === 'string' && !bekannt.has(feld.id) && gebraucht(feld.id)) funde.push({ sektion, feld, erkannt: _bereichsDefinitionAusgeliefertLesen(def) });
        }
      }
    }
    for (const u of FELD_UMZUEGE) {
      const f = u.von.slice(id.length + 1);
      if (u.von !== id + '.' + f || bekannt.has(f) || !gebraucht(f)) continue;
      const feld = umzugQuelleDef(id, f);   // Beschriftung vom Ziel, sie steht als fertiger Text an der Definition
      if (feld && feld.typ) funde.push({ sektion: { id: 'umzugsziel' }, feld, erkannt: _umzugZielSchutzLesen(id, f).bekannt, rang: 1 });
    }
    const rang = (x) => (x.rang || 0) * 2 + (x.erkannt ? 0 : 1);
    funde.sort((a, b) => rang(a) - rang(b));
    const jeSektion = new Map();
    for (const { sektion, feld, erkannt } of funde) {
      if (bekannt.has(feld.id)) continue;
      bekannt.add(feld.id);
      const schutz = _umzugZielSchutzLesen(id, feld.id);
      const neu = _templateFeldMitTextenLesen(id, feld);
      if (!erkannt) {
        _FELDER_UNGEPRUEFT_LESEN.add(id + '.' + feld.id);
        if (!(schutz && schutz.bekannt && !schutz.geschuetzt)) neu.sensibel = true;
        if (Array.isArray(neu.unterFelder)) {
          neu.unterFelder = neu.unterFelder.filter((uf) => uf && typeof uf === 'object').map((uf) => {
            const us = _umzugZielSchutzLesen(id, feld.id, uf.id);
            return (us && us.bekannt && !us.geschuetzt) ? uf : Object.defineProperties({}, Object.assign(Object.getOwnPropertyDescriptors(uf),
              { sensibel: { value: true, enumerable: true, configurable: true, writable: true } }));
          });
        }
      }
      const sid = (typeof sektion.id === 'string' && sektion.id.trim()) || 'aus-datei';
      if (!jeSektion.has(sid)) jeSektion.set(sid, { sektion, felder: [] });
      jeSektion.get(sid).felder.push(neu);
    }
    if (!jeSektion.size) continue;
    const kopie = (se, felder, mehr) => Object.defineProperties({}, Object.assign(Object.getOwnPropertyDescriptors(se),
      { felder: { value: felder, enumerable: true, configurable: true, writable: true } }, mehr));
    const sektionen = (basis.sektionen || []).map((se) => {
      const t = jeSektion.get(se.id);
      if (!t) return se;
      jeSektion.delete(se.id);
      return kopie(se, (se.felder || []).concat(t.felder));
    });
    /* Eine Sektion, die der Bereich nicht mehr kennt, steht am Ende mit ihrer Beschriftung aus der Datei; ohne Beschriftung ohne Überschrift, nie
       mit ihrer Kennung. */
    for (const [sid, t] of jeSektion) {
      const [se] = _templateSektionenPruefenLesen(id, [{ id: sid, label: t.sektion.label, felder: t.felder }], []);
      sektionen.push(se.label === sid ? kopie(se, t.felder, { label: { value: '', enumerable: true, configurable: true } }) : se);
    }
    _BEREICH_ERGAENZT_LESEN[id] = Object.defineProperties({}, Object.assign(Object.getOwnPropertyDescriptors(basis),
      { sektionen: { value: sektionen, enumerable: true, configurable: true, writable: true } }));
  }
}
/* Ein aufgelöster Bereich (U2-ADR-517), den weder die Datei noch die Lese-App beschreibt: Dateien ohne Mitschrift. Seine Angaben stehen an ihrem Ort
   mit der Definition ihrer Umzugsziele, je Zielbereich ein Abschnitt; der Bereich heißt nach diesen Zielen. */
function _aufgeloesteBereicheAusZielenLesen(ziel) {
  const raus = [];
  const eigen = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
  for (const id of new Set(FELD_UMZUEGE.map((u) => u.von.split('.')[0]))) {
    if (SEKTOR_BY_ID[id]) continue;
    const jeZiel = new Map();
    for (const u of FELD_UMZUEGE) {
      const [b, f] = u.von.split('.');
      const zielBereich = SEKTOR_BY_ID[u.nach.split('.')[0]];
      const wert = eigen(eigen(ziel && ziel.sektoren, id), f), verwaist = eigen(eigen(ziel && ziel.bereicheVerwaist, id), f);
      if (b !== id || !zielBereich || (_leerImDokumentLesen(wert) && _leerImDokumentLesen(verwaist))) continue;
      const feld = umzugQuelleDef(id, f);
      if (!feld || !feld.typ) continue;
      if (!jeZiel.has(zielBereich)) jeZiel.set(zielBereich, []);
      jeZiel.get(zielBereich).push(feld);
    }
    if (!jeZiel.size) continue;
    const name = (z) => bereichNameLesen(z) || z.id;
    raus.push({ id, angedockt: true, herkunft: 'vivodepot/feld-umzuege', get label() { return listed([...jeZiel.keys()].map(name)); },
      sektionen: [...jeZiel].map(([z, felder]) => ({ id: z.id, get label() { return name(z); }, felder })) });
  }
  return raus;
}
/* Die Definition eines Umzugsziels: die geltende, sonst die eingebaute der bekannten Bereiche. Diese meldet die Lese-App nur an, wo die Datei Angaben
   trägt; am Ziel einer nicht umgezogenen Angabe steht keine. */
function _zielDefLesen(bereichId, feldId) {
  const da = _feldDefLesen(bereichId, feldId);
  if (da) return da;
  const q = (typeof AB_WERK_BEREICHE_BEKANNT !== 'undefined') ? AB_WERK_BEREICHE_BEKANNT : null;
  const sektionen = [q && q.neu, q && q.ergaenzung].flatMap((x) => { const b = x && Object.prototype.hasOwnProperty.call(x, bereichId) ? x[bereichId] : null; return (b && Array.isArray(b.sektionen)) ? b.sektionen : []; });
  const feld = sektionen.flatMap((x) => (x && Array.isArray(x.felder)) ? x.felder : []).find((f) => f && f.id === feldId);
  return feld ? _templateFeldMitTextenLesen(bereichId, feld) : undefined;
}
