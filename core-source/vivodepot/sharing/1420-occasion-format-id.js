
/* ══ DER ANLASS BEKOMMT EINEN AUSGANG (Kette, Auftrag 3 — 20.08.2026) ══════════════════════
   Bis heute hängt jeder Ausgabeweg an EINEM Bereich. Die zwölf Angaben einer Heimaufnahme
   liegen in vier Bereichen; gemessen am 19.08.: vier getrennte Dateien, 23 Bedienschritte,
   zehn von zwölf Angaben — Krankenkasse und Versichertennummer in keinem maschinenlesbaren
   Datensatz. Dieser Block ist der Weg dazwischen. Er ERSETZT NICHTS: die Anlasslisten, die
   elf Ausgabeformate, die Sensibel-Prüfung, `feldRohwert` und die QR-Zerlegung stehen und
   werden benutzt, nicht nachgebaut.

   DIE FALLE, die der Auftrag benennt: ein Format ohne Bereichsbindung fällt heute in den
   Ganzes-Depot-Zweig und zeigt das ganze Depot als Kästchenliste — die am 12.08. abgeschaffte
   Bedienform. Dieser Zweig wird UMGANGEN, nicht benutzt: `flowExportUebersicht` bekommt eine
   Kennungs-Liste und fährt damit den Opt-out-Zweig, obwohl kein `sektorId` gesetzt ist. */
const ANLASS_FORMAT_ID = 'vivodepot-anlass';
const ANLASS_FORMAT_VERSION = 1;   // F2-Form: `vivodepot-anlass@1`

/* A1 (Durchtest v1052, 11.11.2026): je Anlass die geschützten Felder, für die er da ist. Wer „Vor einem Arzttermin“ wählt, hat
   für Diagnosen, Allergien und Medikamente entschieden; sie starten im Herausgabe-Dialog unter „geht mit“ (U2-ADR-137:
   Voreinstellung, keine Sperre). Die Zuordnung ist eine Eigenschaft des Anlasses im Katalog (`anlass.zweckFelder` der Situation
   im Bürgermodul), keine feste Liste im Kern. Ein Feld zählt nur, wenn der Anlass es auch führt. */
function anlassZweckFelder(anlassId) {
  const def = anlassDef(anlassId), a = def && def.anlass;
  const liste = (a && Array.isArray(a.zweckFelder)) ? a.zweckFelder.filter((x) => typeof x === 'string') : [];
  if (!liste.length) return [];
  const gefuehrt = new Set(anlassEintraege(anlassId).filter((e) => e.quelle && e.feld).map((e) => e.quelle + '/' + e.feld));
  return liste.filter((s) => gefuehrt.has(s));
}

/* Ein „Anlass" ist beides: ein Angehörigen-Blatt (aus einer Vorlage) UND ein Situationsblatt
   (`SITUATIONEN`) — sie haben denselben Bauplan (`bloecke[].eintraege[]`) und werden hier
   bewusst gleich behandelt. „Dieselbe Liste, einmal hinein, einmal hinaus": das Blatt, das man
   ausfüllt, ist das Blatt, das man herausgibt. Angehörigen-Blätter zuerst, weil ihre Kennungen
   spezifischer sind (`pflegeheimakut`). */
function anlassDef(anlassId) {
  return _angSituationen().find(s => s && s.id === anlassId) || SITUATION_BY_ID[anlassId] || null;
}

/* Die Einträge eines Anlasses, flach und in Reihenfolge — mit ihrer Kennung, wo es eine gibt.
   Abgeleitete Instrument-Zeilen (`instrument:<typ>`, U2-ADR-089 Block 2) haben KEIN Sektor-Feld
   und darum keine Kennung; sie tragen `abgeleitet: true` und gehen trotzdem mit. Ein Eintrag
   ohne Kennung stillschweigend wegzulassen wäre genau der Verlust, den Auftrag 3 abstellt. */
function anlassEintraege(anlassId) {
  const def = anlassDef(anlassId);
  if (!def) return [];
  const raus = [];
  for (const b of (def.bloecke || [])) {
    for (const e of (b.eintraege || [])) {
      /* Ein Situationsblatt trägt zwei Sorten Einträge: gezogene Bereichsfelder
         (`{quelle, feld}`) und BLATT-EIGENE Felder (`{feld: {…}}`), die in
         `data.situationen[<id>]` wohnen. Die zweite Sorte hat keinen Bereich und darum keine
         Kennung — sie geht trotzdem mit (`quelle: 'sit:<id>'`, dieselbe Auflösung wie im
         Angehörigen-Cache). Sie wegzulassen wäre der stille Verlust, den Auftrag 3 abstellt. */
      if (e && e.feld && typeof e.feld === 'object') {
        raus.push({ block: b.id, quelle: 'sit:' + def.id, feld: e.feld.id, abgeleitet: false, blattEigen: true, kennung: null });
        continue;
      }
      if (e && e.bereichsfeld) {
        raus.push({ block: b.id, quelle: e.bereichsfeld.quelle || e.quelle, feld: e.bereichsfeld.feld || e.feld,
          abgeleitet: false, kennung: kennungAusSelektor(e.bereichsfeld.quelle || e.quelle, e.bereichsfeld.feld || e.feld) });
        continue;
      }
      if (!e || typeof e.feld !== 'string') continue;
      const abgeleitet = e.feld.startsWith(INSTRUMENT_ZEILE_PRAEFIX);
      raus.push({ block: b.id, quelle: e.quelle, feld: e.feld, abgeleitet,
        kennung: abgeleitet ? null : kennungAusSelektor(e.quelle, e.feld) });
    }
  }
  return raus;
}
// Die Liste von Kennungen, an der der Ausgabeweg hängt (Zug 1). Ohne die abgeleiteten Zeilen —
// sie haben keine, und eine erfundene wäre schlimmer als keine.
function anlassKennungen(anlassId) {
  return anlassEintraege(anlassId).map(e => e.kennung).filter(Boolean);
}

/* Zug 4 — die Vertretung. Der Sub-Depot-Weg existiert; was fehlte, ist die Angabe IM ERGEBNIS.
   Ein Empfänger, der nicht weiß, ob der Mensch selbst geantwortet hat, weiß das Wesentliche
   nicht. Null im Anker-Modus — dort antwortet der Mensch selbst, und eine leere Vertretungs-
   Angabe wäre eine Aussage über nichts.
   `anker` ist die Antwort auf „Wie sollen Sie erscheinen?“ (flowDelegationsExportEntscheid, U2-ADR-079): ohne Namen
   steht die vertretende Person auch im Datensatz nicht mit Namen; die Grundlage bleibt (sie beschreibt das Recht). */
function anlassVertretung(frei, anker) {
  if (!imSubKontext()) return null;
  const ohneNamen = _ohneVertretungsNamen(anker);
  const akteur = aktuellerSitzungsAkteur();
  const eintrag = (data && data.__subEintrag) || _aktiverSubEintrag();
  const grundlage = eintrag ? _vertretungsGrundlageLesen(eintrag).key : null;
  return {
    handelnd: ohneNamen ? '' : ((akteur && akteurNameZurAusgabe(akteur.personId, frei)) || ''),
    fuer: subNameZurAusgabe(frei) || '',
    eigenschaft: grundlage || null,
    eigenschaftText: eintrag ? representationGroundWithProof(eintrag) : '',   // S2: mit der benannten Vollmacht
  };
}
function _aktiverSubEintrag() {
  if (!aktiverSubKontext) return null;
  const liste = (_ankerData && Array.isArray(_ankerData.verwalteteDepots)) ? _ankerData.verwalteteDepots
              : ((data && Array.isArray(data.verwalteteDepots)) ? data.verwalteteDepots : []);
  return liste.find(x => x && x.depotUUID === aktiverSubKontext) || null;
}

/* Zug 2 + 5 — das schlichte eigene Format. Feldkennung und Wert, für einen Anlass statt für
   das ganze Depot. KEIN Feld fällt heraus, weil kein Standard es kennt: FHIR kennt keine
   Vollmacht, keine Grabstelle, keinen Hinweis auf den Passwort-Tresor.

   Was MITREIST (Zug 5), weil ein Empfänger es sonst nicht wissen kann:
     · `gueltigBis` — sonst hält er eine drei Jahre alte Angabe für eine frische,
     · `herkunft` — selbst eingetragen oder aus einem geprüften Nachweis,
     · `fehlend[]` — die Teilantwort ist der Regelfall: wer fünf von neun Angaben gibt,
       dessen Datensatz sagt, dass vier fehlen,
     · `zurueckgehalten` — was die Sensibel-Prüfung zurückhält, wird GEZÄHLT, nicht verschwiegen. */
function anlassDatensatz(anlassId, optionen) {
  const def = anlassDef(anlassId);
  if (!def) return null;
  return _datensatzAusEintraegen(anlassEintraege(anlassId), { id: def.id, titel: anzeigeName(def.titel, STRINGS.anzeigeSammelAnlass) }, optionen);
}
/* Derselbe Datensatz aus einer FREIEN Liste von Kennungen — die Form, an der Auftrag 4 hängt
   („eine Zusammenstellung benennen und behalten") und die Auftrag 7 beantwortet („eine
   Institution beschreibt ihren Bedarf"). Eine unbekannte Kennung wird GESAGT, nicht
   stillschweigend weggelassen (U2-ADR-150, kennungPruefen). */
function zusammenstellungDatensatz(kennungen, meta, optionen) {
  const eintraege = [], unbekannt = [];
  for (const k of (Array.isArray(kennungen) ? kennungen : [])) {
    const p = kennungPruefen(k);
    if (!p.ok) { unbekannt.push({ kennung: String(k), grund: p.grund }); continue; }
    const sel = kennungZuSelektor(k);
    eintraege.push({ block: '', quelle: sel.sektorId, feld: sel.feldId, abgeleitet: false, kennung: k });
  }
  const ds = _datensatzAusEintraegen(eintraege, meta || { id: 'zusammenstellung', titel: '' }, optionen);
  if (ds && unbekannt.length) ds.unbekannt = unbekannt;
  return ds;
}
/* DATENSATZ-ROH (25.09.2026, HOCH): der Rohwert neben dem Anzeigetext. Bei einer Liste ist er die ganze Liste — und trug
   bis hierher, was die Anzeige zurückhält: die Bedingungen einer untersagten KI-Verfügung (dieselbe Klasse wie U2-ADR-508 vom
   17.09.2026, offener JSON-Vollexport entfernt) und sensible Unterfelder ohne Opt-in. Jetzt je Zeile:
   · ein Unterfeld nur, wenn es in dieser Zeile sichtbar ist (`feldSichtbar` gegen die Zeile, dazu das Tor des Assistenten),
     und — ohne Opt-in — nur, wenn es nicht sensibel ist (`unterfeldIstSensibel`, dieselbe Prüfung wie der Anzeigetext);
   · ein Schlüssel, den die Definition nicht kennt, nur, wenn er in `ROH_ZEILEN_METADATEN` steht (gemessen an allen Personas,
     25.09.2026: genau diese vier). Jeder andere bleibt zurück — die Tür ist nach „zu“ fehlertolerant, nicht nach „offen“.
   Gespeichert bleibt alles; hier entscheidet sich nur, was HINAUSGEHT. Probe: tests/datensatz-roh-zurueckhaltung.test.js. */
// Je Schlüssel der Grund:
//   id                    Zeilen-Kennung — Verweise anderer Zeilen zeigen darauf (Bankvollmacht, v797-Verweisziele)
//   rechtsraum            Rechtsraum des Instruments — sagt, welches Recht die Zeile meint
//   rechtsraumAngenommen  ob der Rechtsraum angenommen statt erklärt ist — gehört zur Aussage über den Rechtsraum
//   katalogStand          Fassung des Katalogs, gegen den die Zeile erfasst wurde
const ROH_ZEILEN_METADATEN = Object.freeze(new Set(['id', 'rechtsraum', 'rechtsraumAngenommen', 'katalogStand']));
// AUSGABE-LISTE-UNTERFELDER (19.10.2026): `feldFreigabe` — die Freigabe des Felds trägt die Unterfelder (`feldFreigabeTraegtUnterfelder`).
function _rohFuerAusgabe(fdef, roh, sektorId, inklSensibel, feldFreigabe) {
  if (!fdef || fdef.typ !== 'liste' || !Array.isArray(roh)) return roh;
  const unterfelder = new Map((fdef.unterFelder || []).map((u) => [u.id, u]));
  return roh.map((zeile) => {
    if (!zeile || typeof zeile !== 'object') return zeile;
    const aus = {};
    for (const [k, v] of Object.entries(zeile)) {
      const uf = unterfelder.get(k);
      if (!uf) { if (ROH_ZEILEN_METADATEN.has(k)) aus[k] = v; continue; }
      if (!feldSichtbar(uf, zeile, fdef.unterFelder)) continue;     // trägt seit TOR-IN-DER-DEFINITION auch die Tore der Assistenten
      if (!inklSensibel && unterfeldAusgabeSensibel(sektorId, fdef.id, zeile, uf, feldFreigabe)) continue;
      aus[k] = (uf.typ === 'liste') ? _rohFuerAusgabe(uf, v, sektorId, inklSensibel, feldFreigabe) : v;
    }
    return aus;
  });
}
/* Befund AUSGABE-VERBORGENE-WERTE (03.11.2026, U2-ADR-102 §1): der Wert eines Bereichsfelds, wie er eine Datei in fremder Hand
   erreichen darf. Verbirgt das Tor das Feld (`feldSichtbar` samt Geltungsbereich, transitiv), gibt es keinen Wert; einer Liste
   fehlen je Zeile die Unterfelder, die das Tor der Zeile verbirgt (wie `_rohFuerAusgabe`). Gilt auch, wenn nur eine fehlende
   Antwort verbirgt, und auch für den weiten Baustein (U2-ADR-156 §3, Nachtrag 03.11.2026). Gespeichert bleibt der Wert (§4). */
function _wertNachTor(sektorId, feldId, roh, quelle) {
  // Aus dem Katalog, nicht aus dem Anzeige-Index: ein ruhender oder ersetzter Bereich (Pro) verbirgt genauso (Daten-Antworten de/en gleich).
  const def = feldDefFuer(sektorId, feldId);
  if (!def || typeof roh === 'undefined') return roh;
  const q = quelle || data;
  if (!feldSichtbar(def, (q && q.sektoren && q.sektoren[sektorId]) || {}, bereichFelder(_sektorAusKatalog(sektorId)))) return undefined;
  return _listeNachTor(def, roh);
}
function _listeNachTor(fdef, roh) {
  if (!fdef || fdef.typ !== 'liste' || !Array.isArray(roh)) return roh;
  const unterfelder = new Map((fdef.unterFelder || []).map((u) => [u.id, u]));
  return roh.map((zeile) => {
    if (!zeile || typeof zeile !== 'object') return zeile;
    const aus = {};
    for (const [k, v] of Object.entries(zeile)) {
      const uf = unterfelder.get(k);
      if (uf && !feldSichtbar(uf, zeile, fdef.unterFelder)) continue;
      aus[k] = (uf && uf.typ === 'liste') ? _listeNachTor(uf, v) : v;
    }
    return aus;
  });
}
/* A field whose mere presence would give a withheld answer away: it hangs, directly or through other fields, on an answer that stays back
   (`sichtbarWenn`, `verborgenWenn`), or it stays back itself and is only there once it is filled. Its number or its name would tell what the
   withheld answer is, so both stay out of the record. `released`: addresses the person released on the sheet, or null.
   Probe: tests/anlass-pdf-missing-withheld.test.js. */
function _withheldSilently(fdef, areaId, released) {
  const fields = bereichFelder(areaId) || [], seen = new Set();
  const withheld = (f) => feldIstSensibel(f, areaId) && !(released && released.has(areaId + '.' + f.id));
  const tied = (f) => [f.sichtbarWenn, f.verborgenWenn].some((gate) => {
    const id = gate && gate.feld;
    if (!id || seen.has(id)) return false;
    seen.add(id);
    const g = fields.find((x) => x && x.id === id);
    return !!g && (withheld(g) || tied(g));
  });
  return tied(fdef) || (feldNurMitWert(fdef) && withheld(fdef));
}
function _datensatzAusEintraegen(eintraege, anlassMeta, optionen) {
  const opt = optionen || {};
  const inklSensibel = !!opt.sensibel;
  const felder = [], fehlend = [];
  let zurueckSensibel = 0;
  const zurueckSensibelKennungen = [];
  const released = opt.freigegeben instanceof Set ? opt.freigegeben : null;
  for (const e of eintraege) {
    let { feld: fdef, roh } = crossRefFeldUndRoh(e.quelle, e.feld);
    if (!fdef) {
      // D1: ein angedocktes Modul-Feld. `crossRefFeldUndRoh` kennt nur den eingebauten Katalog.
      const ang = _angedockteFeldDef(e.quelle, e.feld);
      if (ang) { fdef = ang; roh = ((data && data.sektoren && data.sektoren[e.quelle]) || {})[e.feld]; }
    }
    // Schnitt Glied 2/Etappe 2c — „Weglassen, nicht Umbelegen": ein Ziel ohne Felddefinition ist
    // kein „fehlend" (das behauptet ein füllbares Feld, das die Bürgerin nur nicht beantwortet
    // hat) — es entfällt ganz aus dem Datensatz, statt mit rohem feldId als Beschriftung dort zu
    // stehen. Ein blatt-eigenes Feld (`sit:`-Quelle) löst über crossRefFeldUndRoh immer auf, es
    // entstammt derselben Registry, die diese Liste hier speist — der Wächter trifft nur echte
    // tote Bereichs-Cross-Refs.
    if (!fdef) continue;
    if (bereichFeldHatRolle(e.quelle, e.feld, 'personenListe')) roh = _personenFuerDatensatz(e.quelle, inklSensibel);
    const label = (fdef && (fdef.label || fdef.id)) || e.feld;
    /* Befund LISTEN-UNTERFELD-ABFLUSS (26.09.2026): an einem Listen-Unterfeld trägt `fdef.id` den blanken Unterfeld-Namen,
       die Entscheidung der Person steht aber unter dem Listen-Selektor (`e.feld`) — dort schreibt sie der Freigabe-Dialog,
       dort liest sie `unterfeldIstSensibel`. Mit dem blanken Namen ging ein abgewähltes oder selbst markiertes Unterfeld
       trotzdem hinaus, und ein ausdrücklich freigegebenes blieb zurück. Probe: tests/listen-unterfeld-sensibel-selektor.test.js
       Beides prüft `angabeNachKennungSensibel`, dazu die Entscheidung an der ganzen Liste. */
    /* Befund DATENSATZ-VERBORGENE-WERTE (03.11.2026, U2-ADR-102 §1): ein Abschnittsfeld, das sein Tor verbirgt (`sichtbarWenn`,
       `verborgenWenn`, transitiv über verborgene Torfelder), geht nicht hinaus — weder in `felder` noch in `fehlend`, und es wird
       nicht gezählt (darum VOR der Sensibel-Zählung: die Zahl verriete das Feld). Dieselbe Prüfung wie die Übersicht vor dem
       Senden (`exportUebersichtModell`): was sie nicht nennt, geht nicht hinaus. Gespeichert bleibt der Wert (§4). Ein
       Listen-Unterfeld-Selektor wird je Zeile in `listenUnterfeldRoh` geprüft, gegen die Zeile, nicht gegen den Bereich. */
    /* Befund ANFRAGE-BISHERIGE-ZEILE-STILL (05.11.2026, U2-ADR-467): eine bisherige Zeile mit `ersetztDurch` antwortet nach der
       einen Leseregel für Anschriften — die bestätigten Teile, sonst die Zeile selbst (`anschriftFuerAusgabe`). `nurMitWert`
       blendet sie in der Ansicht aus, nicht aus einer Antwort, die nach ihr fragt; ist beides leer, steht sie als fehlend da.
 */
    const bisherigeZeile = _bisherigeZeileAusTeilen(e.quelle, fdef);
    if (bisherigeZeile !== null) roh = bisherigeZeile;
    if (opt.card) roh = _cardValue(e.quelle, e.feld, roh);
    const ownField = bisherigeZeile === null && !!fdef && !_listenSelektorZerlegen(e.feld) && !!SEKTOR_BY_ID[e.quelle];
    // Neither counted nor named, whatever the answer is; an answer to a request learns that a needed detail stayed back.
    const silent = ownField && !inklSensibel && _withheldSilently(fdef, e.quelle, released);
    if (ownField && !feldSichtbar(fdef, (data && data.sektoren && data.sektoren[e.quelle]) || {}, bereichFelder(e.quelle))) {
      if (silent) zurueckSensibelKennungen.push(e.kennung);
      continue;
    }
    // FREIGABE-PERSON-STUMM, Blatt: was die Person am Blatt mit „auch im Druck“ freigegeben hat (`opt.freigegeben`, Adressen
    // 'bereich.feld' | 'sit:<id>.feld'), geht wie im PDF-Text auch in die Datenfassung — PDF-Text und Datenfassung tragen dasselbe.
    const amBlattFrei = !!released && released.has(e.quelle + '.' + e.feld);
    if (!inklSensibel && fdef && angabeNachKennungSensibel(fdef, e.quelle, e.feld) && !amBlattFrei) { if (!silent) zurueckSensibel++; zurueckSensibelKennungen.push(e.kennung); continue; }
    if (typeof roh === 'undefined' || !feldEingetragen(fdef || { typ: 'text' }, roh)) {
      if (silent) { zurueckSensibelKennungen.push(e.kennung); continue; }
      fehlend.push({ kennung: e.kennung, feld: e.feld, bereich: e.quelle, label });
      continue;
    }
    // AUSGABE-LISTE-UNTERFELDER: die Freigabe des Felds trägt seine Unterfelder. Was zurückbleibt, sieht die Person in der
    // Übersicht vor dem Senden; hier wird es weder genannt noch gezählt (die Zahl verriete die Angabe).
    const feldFreigabe = feldFreigabeTraegtUnterfelder(fdef, e.quelle);
    // `privatNurMitRolle`: die Ansicht einer Anfrage zeigt sonst alles, hier aber, was die Antwort trägt.
    if (!inklSensibel || opt.privatNurMitRolle) roh = _ohnePrivateMitRolle(e.quelle, e.feld, roh);
    // Nothing left of any entry: the same as a field that stays back as a whole, never "not entered".
    const entries = _withoutEmptiedEntries(fdef, roh, e.quelle, inklSensibel, feldFreigabe);
    if (entries !== roh && !entries.length) { if (!silent) zurueckSensibel++; zurueckSensibelKennungen.push(e.kennung); continue; }
    roh = entries;
    const eintrag = { kennung: e.kennung, bereich: e.quelle, feld: e.feld, label,
      wert: _wertTextMenschlich(fdef, roh, { data: true, sektorId: e.quelle, inklSensibel, feldFreigabe }),
      roh: _rohFuerAusgabe(fdef, roh, e.quelle, inklSensibel, feldFreigabe) };
    /* ══ DER CODE-FALL (A378, 20.08.2026) ═══════════════════════════════════════════════════
       DER BEFUND, gemessen und nicht erschlossen: bis hierher trug der Datensatz NUR den
       Anzeigetext. Ein Chip mit einem Code aus geführtem System, ein Freitext-Chip und einer aus
       einem fremden System waren im Datensatz UNUNTERSCHEIDBAR — dreimal derselbe String, und
       nichts sagte, ob eine Codierung dahinterstand.

       Die Institution fragt nach einem codierten Feld und bekommt Text. Ihre Fachanwendung
       findet den Code nicht; ein Mensch liest den Text und hält ihn für die volle Auskunft.
       Es geht nichts FALSCHES hinaus — es geht WENIGER hinaus, als verlangt wurde, und nichts
       sagt es. Dieselbe Klasse wie die stille Teilantwort aus Auftrag 7, eine Ebene tiefer:
       nicht das Feld fehlt, sondern seine Form.

       DIE FORM WIRD GESAGT, NICHT GESPERRT (A367). Drei Werte, und die Dreiteilung ist
       dieselbe wie bei `kennungPruefen`:
         · `codiert`   — ein Code aus einem bei uns GEFÜHRTEN System reist mit
         · `freitext`  — die Bürgerin hat etwas eingetippt, das in keiner Liste stand. Das ist
                         der AUSDRÜCKLICH VORGESEHENE Fall (E1-a vom 13.07., Option C), kein
                         Mangel — und heute der Regelfall, weil die Kern-Listen zwölf Einträge
                         tragen.
         · `fremdes-system` — ein Code, dessen System wir nicht führen. Er SIEHT aus wie ein
                         Treffer und ist für den Empfänger keiner. Genau dieser Fall galt bis
                         heute still als Volltreffer.
       Ein Feld ohne jede Code-Dimension trägt gar keine Form-Angabe — ein Schlüssel, der immer
       da ist, sagt nichts. */
    const _cf = _codeFormLesen(roh);
    if (_cf) eintrag.codeForm = _cf;
    if (e.abgeleitet) eintrag.abgeleitet = true;
    const g = (typeof feldGueltigkeitLesen === 'function' && !e.abgeleitet) ? feldGueltigkeitLesen(e.quelle, e.feld) : null;
    if (g && g.bis) eintrag.gueltigBis = g.bis;
    const st = (typeof _letzterStempel === 'function' && !e.abgeleitet) ? _letzterStempel(e.quelle, e.feld) : null;
    if (st) eintrag.herkunft = { art: st.eingabeArt || 'eingetragen', verifiziert: st.verifiziert === true };
    felder.push(eintrag);
  }
  const jetzt = (opt.jetzt instanceof Date) ? opt.jetzt : new Date();
  const ds = {
    format: ANLASS_FORMAT_ID,
    formatKennung: ANLASS_FORMAT_ID + '@' + ANLASS_FORMAT_VERSION,   // F2, U2-ADR-151
    anlass: anlassMeta,
    erstelltAm: jetzt.toISOString(),
    vertretung: anlassVertretung(inklSensibel, opt.anker),
    felder,
    fehlend,
    zurueckgehalten: { sensibel: zurueckSensibel },
    /* U2-ADR-258: DIE HERKUNFT REIST MIT — ins Artefakt, nicht nur in die Anzeige. Der
       Empfangspunkt bewertet DOKUMENTE, keine Anwendungen; eine Kennzeichnung, die das Gerät
       nie verläßt, trägt dort nichts. Ohne `optionen`-Vorbehalt, ohne Schalter: `opt` wird hier
       bewusst NICHT gelesen. Fehlt der Schlüssel in einem fremden Datensatz, gilt der als
       ungeprüft (`modulHerkunftGiltAlsGeprueft`) — Schweigen ist selbst das Signal. */
    modulHerkunft: modulHerkunftBerechnen(),
    // U2-ADR-259 — dieselbe Leitung, zweite Angabe: der Stand (moduleVersion), ebenfalls
    // ohne `opt`-Vorbehalt. Ein fremder Datensatz ohne diesen Schlüssel kennt seinen Stand
    // schlicht nicht — kein Rückschluss auf „veraltet" oder „aktuell", nur „unbekannt".
    moduleStand: moduleStandBerechnen(),
    // Sprache und Schreibregeln des Depots (02.12.2026): damit ein Leser ohne Depot jedes Datum in der Form der Person zeigt.
    textsatz: _datensatzTextsatz(),
  };
  // Welche Kennungen die Sensibel-Prüfung zurückhielt — nur für die Antwort auf eine Anfrage, nie im Datensatz selbst (die
  // Antwort zählt sie, nennt sie aber nicht).
  _DATENSATZ_SENSIBEL_ZURUECK.set(ds, zurueckSensibelKennungen);
  /* Befund PDF-FALL-PERSONEN (30.11.2026, HOCH): ein Verweis in `roh` trägt nur die Kennung dieses Depots. Jeder Datensatz trägt darum
     den Block `personen` (und `institutionen`) mit den Namen, wie die Antwort auf eine Anfrage (antwort-schema.json); nur Verweise,
     die in `felder` stehen, also nichts, was die Freigabe zurückhielt. Der Leser (_datensatzPersonenNamen) nimmt die Namen daraus.
     Probe: tests/einlesen-datensatz-pdf-fall.test.js. */
  _antwortVerweiseAufloesen(ds, [], new Set(), inklSensibel);
  return ds;
}
const _DATENSATZ_SENSIBEL_ZURUECK = new WeakMap();
/* DIE SPRACHE DES DEPOTS REIST MIT (02.12.2026). Der Kern schreibt `wert` schon in der Form des Depots; die Daten, die ein Leser selbst
   aus ISO formatiert (gültig bis, erstellt am, das Geburtsdatum einer verwiesenen Person), formatierte er bisher nach seinen eigenen
   Regeln, ohne Depot also ISO (Entscheid F1). Jeder Datensatz trägt darum die geltenden Regeln des Depots: dieselben, die der Kern
   selbst anwendet (`textsatzRegeln`, aus dem Sprachmodul oder der Mitschrift; ohne Modul die eingebauten neutralen). Nur die
   Schlüssel der geschlossenen Liste. Schema: docs/template-generator/antwort-schema.json, Schlüssel `textsatz`.
   Probe: tests/lese-antwort-datum.test.js. */
function _datensatzTextsatz() {
  const geltend = textsatzRegeln();
  const regeln = {};
  for (const k of Object.keys(TEXTSATZ_REGELN_ERLAUBT)) if (typeof geltend[k] === 'string') regeln[k] = geltend[k];
  // Die Währung trägt das Template (Sprachmodul oder Rechtsraum, U2-ADR-480); gelesen wird sie an ihrer einen Lesestelle.
  const waehrung = textsatzWaehrung();
  if (typeof waehrung === 'string' && waehrung) regeln.waehrung = waehrung;
  const s = textsatzSpracheAktiv();
  return { sprache: (typeof s === 'string' && s.trim()) ? s.trim() : null, regeln };
}
