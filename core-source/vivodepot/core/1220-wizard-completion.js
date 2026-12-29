
// Abschluss-Aktion: Wizard schließen, die Ziel-Sicht öffnen (damit die Person ihre
// gefüllten Felder sieht), Bestätigung toasten.
function wizardAbschluss() {
  const def = wizardDefAktiv();
  const ziel = def ? def.ziel : null;
  // Einheit 4: still einen Dokument-Datensatz registrieren (nur vvwiz/pvwiz/erbwiz;
  // Dedup-by-typ + idempotent). VOR dem Schließen, solange def.id bekannt ist.
  if (def && def.id) wizardDokumentRegistrieren(def.id, new Date());
  // pvwiz-Zug-1 (10.08.2026): legt bei ECHTEM Abschluss die Instrument-Zeile an — nur wenn die
  // Bürgerin tatsächlich etwas eingetragen hat (wizardHatDaten), damit ein sofortiges „Fertig"
  // ohne jede Eingabe keine leere „vorhanden"-Behauptung erzeugt.
  if (def && def.id && ziel && ziel.liste && wizardHatDaten(def.id)) {
    _wizardZielZeileSicherstellen(ziel, { eingabeArt: 'wizard', wizardId: def.id });
  }
  // „Gebwiz Kind und Sub-Depot" (11.08.2026): NUR gebwiz, s. Kommentar an
  // _gebwizKindEintragErstellen. Vor dem generischen Toast berechnet, damit der passende der
  // beiden neuen Sätze läuft statt des generischen Wizard-Toasts.
  let _gebwizKindIdx = null;
  let _gebwizToast = null;
  if (def && def.id && def.id === (_BEREICH_ABLAUF.geburt || {}).assistent) {
    const ergebnis = _gebwizKindEintragErstellen();
    _gebwizKindIdx = ergebnis ? ergebnis.idx : null;
    _gebwizToast = ergebnis ? STRINGS.gebwizKindAngelegtToast : STRINGS.gebwizKindOffenToast;
    /* Auslöser 4 (A255, 16.08.2026): NUR wenn wirklich ein Kind entstanden ist.
       Ein abgebrochener Assistent oder einer ohne Kindesnamen ist keine Geburt —
       ein Prüfanlass, der auf ein Vielleicht feuert, ist schlechter als keiner. */
    if (ergebnis) ereignisGeburtMarkieren(new Date());
  }
  /* REIHENFOLGE IST TRAGEND, keine Kosmetik (1b + 4. Fund, 22.07.2026):
     `aktiverWizardId` wird hier gelöscht, `aktiveAnsicht` bleibt aber bis in oeffneSektor hinein auf
     'wizard' stehen. Beides zusammen ist Absicht und trägt zwei Mechanismen:
       · `aktiveAnsicht === 'wizard'` ist der Guard in bearbeitungSpeichern, den oeffneSektor gleich
         als Erstes auslöst. Zöge jemand `aktiveAnsicht = 'sektor'` VOR diesen Aufruf (naheliegende
         Aufräum-Kosmetik, weil der else-Zweig unten es direkt setzt), liefe bearbeitungSpeichern
         ungeguardet, während aktiverSektorId noch der STARTsektor ist — das im #content stehende
         Wizard-Feld landete als Streu-Kopie dort. Das ist exakt der 1b-Fehler.
       · `aktiverWizardId === null` sorgt dafür, dass die Delegation (_wizardSchrittFalten) hier zum
         No-op wird — der Schritt wurde in wizardWeiter schon gesichert, ein zweiter Write wäre falsch.
     ABGESICHERT durch tests/e2e/09-wizard-override-sektor.spec.js: der Test fährt genau diesen Pfad
     (Override-Schritt → „Fertig") und prüft über den entschlüsselten Datensatz, dass der Wert im
     Ziel-Bereich UND in keinem anderen steht. Die vorgezogene Zuweisung wurde probeweise eingebaut —
     der Test schlägt dann an. Wer hier umbaut, lässt ihn laufen. */
  aktiverWizardId = null;
  wizardSchrittIndex = 0;
  wizardFehlerGrund = null;
  wizardZeilenFehler = {};
  wizardZeilenEingabe = {};
  if (ziel && ziel.sektor && SEKTOR_BY_ID[ziel.sektor]) { oeffneSektor(ziel.sektor); }
  else if (ziel && ziel.sektor) { oeffneEintragenUebersicht(); }   // PRO-ASSISTENT-ZIEL-OHNE-BEREICH: nie eine leere Seite ohne Markierung
  else if (ziel && ziel.situation) { oeffneSituation(ziel.situation); }
  else { aktiveAnsicht = 'sektor'; renderSidebar(); renderContent(true); }   // N5: Navigation — Sicht beginnt oben
  stillGesichertMelden(_gebwizToast || (def && def.abschluss && def.abschluss.toast) || STRINGS.wizFertigToast, 'ok');
  // K8 (K8/S9, 09.08.2026): registry-geführt statt zweier hartkodierter Zweige ('pv'/
  // 'ki'). `def.abschluss.dokument` trägt jetzt die volle Modul-id; wirkt nur, wenn diese Modul-id
  // existiert UND einen Generator trägt — bleibt so automatisch abwärtskompatibel für jedes künftige
  // Modul, das einen Wizard bekommt (heute: nur PV/KI haben überhaupt einen wizardId).
  const abschlussModul = def && def.abschluss && VORSORGE_MODUL_BY_ID[def.abschluss.dokument];
  if (abschlussModul && abschlussModul.generator) {
    dokumentOeffnen(abschlussModul.id);
  }
  // Zug 3: Sub-Depot-Vorschlag NACH dem Toast — nur wenn ein Kind-Eintrag entstand (Name genannt).
  if (_gebwizKindIdx != null) _gebwizSubDepotVorschlagen(_gebwizKindIdx);
}

/* ── PV-Dokument-Generator (BMJ-Zusammensteller, PV-Bau 10.07.) ───────────────────────────
   Setzt AUSSCHLIESSLICH die vom Bürger gewählten Bausteine in amtlicher BMJ-Reihenfolge
   zusammen — kein freier Text, keine erfundenen Überleitungen (BMJ warnt: falsch zusammen-
   gesetzte Bausteine ergeben Widerspruch → Unwirksamkeit). Wortlaut-Quelle ist der Schrittsatz, derselbe
   wie die Wizard-Schritte → Wizard und erzeugtes Dokument sind per Konstruktion 1:1. Liest aus
   data.sektoren.advanceCare (dieselben Felder wie die manuelle/geführte Eingabe). */
function _engineArea() {
  return (data && data.sektoren && data.sektoren[_VORSORGE_ORTE.bereich]) || {};
}
/* DOCUMENT ENGINES (23.12.2026): one register instead of four fixed variables. What an engine reads and how its document opens stands in the
   module `vorsorge-ablauf` (motoren.<name>); the kernel keeps the kinds:
     source      area (the whole area), row (the one row of the instrument type), rowById (the row the caller names)
     fields      only these fields of the row; `asList` hands a single reference over as a list of one
     opening     sentence (with `sentence` and, if it has its own, `particulars`), lines (see _ENGINE_OPENINGS)
     sentinel    an option label starting with this character carries no text for the document
     hidesSteps  a step whose gate applies is never read, unless the module says false; stepReferences: a step names its reference; formerFields: older field names that count
   An engine the module does not describe reads nothing. */
function _engineRow(name, rowId) {
  const def = _vorsorgeMotor(name);
  return _vorsorgeZeilen().find((r) => r && instrumentTypeOf(r) === def.typ && (def.source !== 'rowById' || r.id === rowId)) || {};
}
function _engineSource(name, rowId) {
  const def = _vorsorgeMotor(name);
  if (def.source === 'area') return _engineArea();
  if (!def.source) return {};
  const row = _engineRow(name, rowId);
  if (!def.fields) return row;
  return Object.fromEntries(def.fields.map((f) => [f.field, f.asList ? (row[f.field] ? [row[f.field]] : []) : row[f.field]]));
}
function _engineSteps(name) { return (_eigenerWert(STEP_SETS, name) || { steps: [] }).steps; }
/* Was das Dokument liest: die Daten ohne die Felder, deren Tor greift (31.10.2026, v1000). Das Tor steht als `verborgenWenn` am Feld
   des Bauplans (TOR-IN-DER-DEFINITION); der Assistent fragt ein solches Feld nicht, und ein früher gespeicherter Wert kommt so auch
   nicht ins Dokument. Anlass: nach „Versuche der Wiederbelebung“ standen Notarzt-Zusatz und Ablehnung in allen Fällen daneben. */
function _engineData(name, rowId) {
  const d = _engineSource(name, rowId);
  if (_vorsorgeMotor(name).hidesSteps === false) return d;
  const hidden = _engineSteps(name).filter((s) => s.feld && s.feld.verborgenWenn && verborgenWennTrifft(s.feld.verborgenWenn, d)).map((s) => s.feld.id);
  if (!hidden.length) return d;
  const out = Object.assign({}, d);
  for (const id of hidden) delete out[id];
  return out;
}
// Does the instrument carry any answer at all? This decides whether its document button is shown.
function _engineHasData(name, rowId) {
  const def = _vorsorgeMotor(name);
  const d = _engineSource(name, rowId);
  const valid = def.schrittsatz ? new Set(_engineSteps(name).map((s) => s.feld.id)) : null;
  if (valid && def.formerFields) {
    for (const z of KENNUNG_MAPPING) {
      if (!z.istUnterfeld && z.kennungAlt.indexOf(def.formerFields) === 0) valid.add(z.kennungNeu.slice(z.bereichNeu.length + 1));
    }
  }
  return Object.keys(d).some((k) => (!valid || valid.has(k)) && d[k] != null &&
    (Array.isArray(d[k]) ? d[k].length : String(d[k]).trim().length));
}
function _engineOptionLabel(name, feldId, wert) {
  const st = _engineSteps(name).find((s) => s.feld.id === feldId);
  if (!st || !st.feld.optionen) return '';
  const o = st.feld.optionen.find((x) => x.wert === wert);
  return o ? o.label : '';
}
// Sentinel-Optionen („(kein Zusatz)", „(kein Wunsch)", „(kein Verzicht)") tragen keinen Baustein.

function _pvRefmNamen(arr) { return (Array.isArray(arr) ? arr : []).map(e => personName(e)).filter(Boolean); }
// Volle-Personalie-Pendant zu _pvRefmNamen (F8 Zug1) — je Person ein vollständiger Satz.
// U2-ADR-459: die Angaben einer referenzierten Person für die BMJ-Angabezeilen (Name, Anschrift, Telefon, E-Mail).
function _pvPersonAngaben(refObj) {
  if (!refObj) return null;
  if (typeof refObj === 'string') return { name: refObj };
  if (typeof refObj.override === 'string' && refObj.override.trim()) return { name: refObj.override.trim() };
  const p = (data && Array.isArray(data.menschen) ? data.menschen : []).find(m => m.id === refObj.ref);
  return p ? { name: p.name, adresse: p.adresse, tel: p.tel, email: p.email } : null;
}
function _pvRefmPersonalien(arr) { return (Array.isArray(arr) ? arr : []).map(e => personVollzeile(e)).filter(Boolean); }
// pv_reichweite_person / pv_widerruf_person → amtlicher Options-Text (bei der Rolle `otherRole` des Motors der eingetragene Name).
function _engineRoleLabel(name, wert, andereText) {
  const t = _dokumentModulTexte(name);
  if (!t.rollen) return '';
  if (wert && wert === _vorsorgeMotor(name).otherRole) { const n = (andereText || '').trim(); return n ? String(t.rolleAndere || '{name}').replace('{name}', () => n) : ''; }
  return _eigenerWert(t.rollen, wert) || '';
}
// Geburtsdatum lesbar, im Format des Rechtsraums (05.10.2026; vorher fest TT.MM.JJJJ) — ein Rechtstext folgt
// seinem Dokument, nicht der Oberfläche. Nicht-ISO (z. B. nur Jahr) unverändert durchreichen.
function _pvDatumLesbar(wert) {
  const t = _datumTeile(wert);
  if (!t) return String(wert == null ? '' : wert).trim();
  return rechtstextDatumAnzeigen(String(wert).slice(0, 10));
}
/* Opening sentence: the placeholder of the wording is replaced by the particulars of the person (name, birth, address), as far as they are there.
   Without any of them the placeholder stays; nobody is forced to fill anything in. The module names the sentence of the engine (`sentence`) and may name
   its own wording for the particulars (`particulars`, texts of the interface); without it the wording of the legal area applies. Read at every
   call, so that the language of the start never sticks. */
function _engineOpeningSentence(name) {
  const def = _vorsorgeMotor(name), own = def.particulars;
  const legal = _VORSORGE_TEXTE.personalien || {};
  const piece = (key, value) => {
    if (own) return _vorsorgeText(own[key]) + ' ' + value;
    return key === 'livingAt' ? _personalienStueck('wohnhaft', value) : _personalienStueck('geboren', key === 'born' ? _personalienStueck('am', value) : value);
  };
  const id = _vorsorgePerson();
  const roh = (v) => (typeof v === 'string' ? v.trim() : (v == null ? '' : String(v).trim()));
  // A461 (22.08.2026): Rückfall aufs Geburtsjahr, dieselbe Bedingung wie _identitaetLuecken/_identitaetKernVollstaendig.
  const geb = roh(personValue(id, 'born')) ? piece('born', _pvDatumLesbar(personValue(id, 'born')))
    : (/^\d{4}$/.test(roh(personValue(id, 'bornYear'))) ? piece('bornYear', roh(personValue(id, 'bornYear'))) : '');
  const wohnort = anschriftFuerAusgabe(_VORSORGE_ORTE.person, { sektoren: { [_VORSORGE_ORTE.person]: id } }).zeile;   // U2-ADR-467
  const teile = [identitaetAnzeigename(id), geb, wohnort ? piece('livingAt', wohnort) : ''].filter(Boolean);
  const platzhalter = own ? _vorsorgeText(own.placeholder) : (legal.platzhalter || '');
  const formel = _vorsorgeText(def.sentence);
  return platzhalter && teile.length ? formel.replace(platzhalter, () => listedInDocument(teile)) : formel;
}
/* ── Geteilter Dokument-Generator (Modul-Vertrag, U2-ADR-068 · Teil 2) ─────────────────────
   Typ-getriebener Zusammensteller: ein Modul deklariert `abschnitte` aus `bloecke`
   (auswahl / mehrfachauswahl / immer / freitext / freitextSatz / refMehrfach / rollePerson /
   auswahlFest / crossRef); die Engine setzt sie in amtlicher Reihenfolge zusammen und liefert
   nur nicht-leere Abschnitte. Erste Instanz: documentEngine('pv') (Patientenverfügung) — der frühere
   PV-Inline-Assembler ist 1:1 in Blöcke überführt. BYTE-IDENTITÄT der PV-Ausgabe ist hart
   per Golden-Fixture (pv-golden (intern)) über 42 Zweig-Fälle abgesichert.
   Wortlaut-Quelle bleibt der Schrittsatz (Labels/Bezug/feste Texte über die gewireten Modul-Accessoren).
   Kein freier Text, keine erfundenen Überleitungen — reiner Zusammensteller. */

/* Platzhalter in der Anzeigesprache (Befund DOKUMENT-PLATZHALTER-SPRACHE, 11.11.2026). `fuellByWert`/`refByWert` nennen den
   Platzhalter deutsch („(Zeitangabe)"), die Option kommt aber in der Anzeigesprache („(period of time)"). Fand das deutsche
   Suchwort nichts, fehlte der Wert der Person still im Dokument. Darum: steht der genannte Platzhalter in der Option, wird er
   ersetzt; sonst die eine Klammergruppe der Option, denn jede Option mit Füllung trägt in jeder Sprache genau eine
   (Wächter: tests/dokument-platzhalter-sprache.test.js, über alle Dokumente, Produkte und Sprachen). Zwei oder keine
   Klammergruppe: unverändert, der Wächter meldet es. */
function _dokPlatzhalterErsetzen(label, platzhalter, wert) {
  if (typeof label !== 'string') return label;
  if (platzhalter && label.includes(platzhalter)) return label.replace(platzhalter, () => wert);
  const gruppen = label.match(/\([^()]*\)/g);
  return (gruppen && gruppen.length === 1) ? label.replace(gruppen[0], () => wert) : label;
}

// Blocktyp-Handler: (blk, ctx) → Array<string> (Zeilen; leere/falsy werden am Ende gefiltert).
/* The box of a yes/no line in a printed declaration. It carries the decision of the person, so it comes from pdfBoxes() and never from the
   appearance module: an appearance that swaps, mirrors or lacks a character must not change what is declared. The crossed box marks the chosen
   answer, whichever it is. Without the checked signs nothing stands in for them: the document stops (_documentBoxesMissing). */
function _documentBox(crossed) {
  const sign = pdfBoxes().signs[crossed ? 'cross' : 'empty'];
  if (!sign) throw Object.assign(new Error('boxes-missing'), { vdNoBoxes: true });
  return sign;
}
// Both boxes of a yes/no line. The two words are part of the form and stand in the texts of the document module (`answers`), in the language of the
// document, never the words of the questions in the assistant. Without them the document stops like one without its boxes. `ja`, `nein`: stored answers.
function _documentPair(ctx, yes, no) {
  const words = (ctx.texte || {}).answers || {};
  const word = (answer) => {
    const w = _eigenerWert(words, answer);
    if (typeof w !== 'string' || !w.trim()) throw Object.assign(new Error('answer-words-missing'), { vdNoBoxes: true });
    return w;
  };
  return '  ' + yes + ' ' + word('ja') + '  ' + no + ' ' + word('nein');
}
// A document that needs a box or the word beside it and has none is neither shown nor printed; any other error goes on.
function _documentBoxesMissing(e) {
  if (!e || !e.vdNoBoxes) throw e;
  if (typeof ui !== 'undefined' && ui && ui.toast) ui.toast(STRINGS.exportGesamtPdfFehlt, 'info');
  return 'no-boxes';
}
const MODUL_BLOCK_HANDLER = {
  // Mehrfachauswahl mit gemeinsamer Einleitung + je Zeile Aufzählungs-Prefix; optionaler Freitext-Anhang.
  // `abschluss` (optional, additiv — Vollmacht/Betreuung-Generatoren, 01.08.2026): eine
  // feste Schlusszeile NUR, wenn mindestens eine Option gewählt wurde (z. B. Vollmacht §1 „Solange
  // es erforderlich ist, darf sie [gewählte Punkte] entscheiden." — Einleitung und Schlusswort
  // stehen im BMJ-Wortlaut getrennt von den vier Ankreuz-Punkten, keiner der drei Texte darf den
  // anderen enthalten, sonst bricht die Konsistenzprüfung gegen den Wortlaut). Ohne `abschluss`
  // unverändertes Verhalten (PV/KI setzen es nicht).
  mehrfachauswahl(blk, ctx) {
    const roh = Array.isArray(ctx.d[blk.feldId]) ? ctx.d[blk.feldId] : [];
    const texte = roh.map(w => ctx.optLabel(blk.feldId, w)).filter(Boolean);
    if (blk.freitextFeld) { const f = ctx.d[blk.freitextFeld]; if (f && f.trim()) texte.push(f.trim()); }
    if (!texte.length) return [];
    const bp = blk.bulletPrefix || '';
    const zeilen = [blk.einleitung].concat(texte.map(t => bp + t));
    if (blk.abschluss) zeilen.push(blk.abschluss);
    return zeilen;
  },
  // Einzelauswahl → gewählter Baustein. Optionen: Step-Bezug-Prefix, fester Prefix, Sentinel-Skip,
  // per-Option-Füllung (Freitext/Frist via fuellByWert bzw. Personen-Namen via refByWert).
  // (sichtbarWenn wird zentral in der Engine-Schleife geprüft — gilt für alle Blocktypen.)
  auswahl(blk, ctx) {
    const w = ctx.d[blk.feldId]; if (!w) return [];
    let label = ctx.optLabel(blk.feldId, w);
    if (blk.sentinelSkip && ctx.istSentinel(label)) return [];
    if (!label) return [];
    // Per-Option-Füllung: Freitext/Frist in einen Platzhalter der GEWÄHLTEN Option …
    if (blk.fuellByWert && blk.fuellByWert[w]) {
      const f = blk.fuellByWert[w], v = ctx.d[f.feld];
      // Ein Kalendertag (KI-Verfügung „(Zeitpunkt)") steht im Format des Rechtsraums, nicht roh als ISO (05.10.2026).
      if (v && v.trim()) label = _dokPlatzhalterErsetzen(label, f.platzhalter, /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? rechtstextDatumAnzeigen(v.trim()) : v.trim());
    }
    // … bzw. Personen-Namen (refMehrfach) in einen Platzhalter der gewählten Option.
    if (blk.refByWert && blk.refByWert[w]) {
      const r = blk.refByWert[w], namen = ctx.refmNamen(ctx.d[r.feld]);
      if (namen.length) label = _dokPlatzhalterErsetzen(label, r.platzhalter, listedInDocument(namen));
    }
    const bezug = (blk.bezugAusStep && ctx.bezugFuer) ? ctx.bezugFuer(blk.feldId) : (blk.bezug || '');
    return [(bezug ? bezug + ' ' : '') + (blk.prefix || '') + label];
  },
  // Fester Satz genau dann, wenn ein Feld einen bestimmten Wert trägt.
  auswahlFest(blk, ctx) { return ctx.d[blk.feldId] === blk.wert ? [blk.text] : []; },
  // F8 Zug3 (Auftrag 09.08.2026): wie auswahlFest, aber druckt BEIDE Kästchen mit dem gesetzten
  // Zustand — das amtliche VM-Formular zeigt ein Kästchen für ja und eines für nein an jeder dieser Zeilen. Ein nicht
  // angekreuztes Ja („nicht geregelt") und ein angekreuztes Nein („ausdrücklich nicht gewollt")
  // sind rechtlich verschiedene Aussagen, bisher auf dem Blatt ununterscheidbar (nein == unsichtbar
  // == unset). Ungesetzte Felder bleiben weiterhin unsichtbar — nur ja/nein macht die Zeile sichtbar.
  auswahlPaar(blk, ctx) {
    const w = ctx.d[blk.feldId];
    if (w !== 'ja' && w !== 'nein') return [];
    const ja = _documentBox(w === 'ja'), nein = _documentBox(w === 'nein');
    return [blk.text + _documentPair(ctx, ja, nein)];
  },
  // „Nachlese F8/M1" (11.08.2026): wie mehrfachauswahl+abschluss, aber für eine GRUPPE
  // eigenständiger auswahlPaar-Punkte (Kästchen ja/nein je Punkt) statt eines mehrfachauswahl-Arrays —
  // „nicht angekreuzt" und „ausdrücklich nein" bleiben je Punkt unterscheidbar (F8 Zug3s Anliegen,
  // hier auf eine Gruppe erweitert). Gemeinsame Einleitung/Schlusswort nur, wenn mindestens ein
  // Punkt der Gruppe gesetzt ist (ja ODER nein) — dieselbe Regel wie beim mehrfachauswahl-Geschwister.
  auswahlPaarGruppe(blk, ctx) {
    const zeilen = [];
    for (const p of blk.punkte) {
      const w = ctx.d[p.feldId];
      if (w !== 'ja' && w !== 'nein') continue;
      const ja = _documentBox(w === 'ja'), nein = _documentBox(w === 'nein');
      zeilen.push(p.text + _documentPair(ctx, ja, nein));
    }
    if (!zeilen.length) return [];
    const ergebnis = blk.einleitung ? [blk.einleitung].concat(zeilen) : zeilen.slice();
    if (blk.abschluss) ergebnis.push(blk.abschluss);
    return ergebnis;
  },
  // Immer gesetzte feste Klauseln (Kopie, damit die Quelle unberührt bleibt).
  immer(blk) { return (blk.texte || []).slice(); },
  // Freitext unverändert (getrimmt).
  freitext(blk, ctx) { const t = ctx.d[blk.feldId]; return (t && t.trim()) ? [t.trim()] : []; },
  // Freitext in einen festen Satz eingesetzt (Platzhalter {text}).
  freitextSatz(blk, ctx) {
    const t = ctx.d[blk.feldId];
    // U2-ADR-459: ein BMJ-Baustein mit zwei Lücken (2.12 „informiert bei/durch … und beraten lassen durch …“). Steht
    // mindestens eine Angabe, erscheint der Satz; jede leere Lücke trägt die Auslassung des amtlichen Formulars.
    if (blk.feldId2) {
      const roh = (v) => (typeof v === 'string' ? v.trim() : '');
      const a = roh(t), b = roh(ctx.d[blk.feldId2]);
      if (!a && !b) return [];
      return [blk.satz.replace('{text}', a || blk.luecke).replace('{text2}', b || blk.luecke)];
    }
    return (t && t.trim()) ? [blk.satz.replace('{text}', t.trim())] : [];
  },
  // Personen-Mehrfachreferenz → Namen in einen festen Satz (Platzhalter {namen}).
  refMehrfach(blk, ctx) {
    const namen = ctx.refmNamen(ctx.d[blk.feldId]);
    return namen.length ? [blk.satz.replace('{namen}', listedInDocument(namen))] : [];
  },
  // F8 Zug1 (die Freigabe 10.08.2026): wie refMehrfach, aber mit VOLLER Personalie je Person
  // statt bloßem Namen — für Stellen, an denen der Wortlaut Name/Geburtsdatum/Adresse/Telefon
  // verlangt (Betreuungsverfügung: Betreuer/Ersatzperson/Ausschluss-Person).
  refMehrfachVoll(blk, ctx) {
    const personalien = _pvRefmPersonalien(ctx.d[blk.feldId]);
    return personalien.length ? [blk.satz.replace('{namen}', listedGroupsInDocument(personalien))] : [];
  },
  // Rollen-Person (Bevollmächtigte/Betreuer/Arzt/andere) → Einleitung + Aufzählungszeile.
  rollePerson(blk, ctx) {
    const rl = ctx.rolleLabel(ctx.d[blk.feldId], ctx.d[blk.andereFeld]);
    return rl ? [blk.einleitung, (blk.bulletPrefix || '') + rl] : [];
  },
  // Verweis auf ein anderes Instrument (KEINE Duplikation) — Bedingung als Prädikat über den Daten.
  // Siebtes Register, Zug 1 (27.08.2026): `blk.pruef` (Funktion) bleibt für die sechs internen
  // Bestandsmodule byte-gleich bestehen — ein Logik-Modul-BUNDLE kann keine Funktion mitbringen
  // (Daten, kein Code, U2-ADR-181), darum `blk.bedingung` (Schema) als zweiter, gleichwertiger
  // Weg über denselben Interpreter (`bedingungAuswerten`).
  crossRef(blk, ctx) {
    const wahr = blk.pruef ? blk.pruef(ctx.d) : bedingungAuswerten(blk.bedingung, ctx.d);
    return wahr ? [blk.text] : [];
  },
  // Erbschein-Vorbereitungsauszug (27.08.2026): anders als jeder Block oben verschwindet
  // eine unbeantwortete Frage NICHT — sie bleibt als sichtbare Lücke stehen. Amtlicher Wortlaut
  // schweigt bei Nichtbeantwortung (richtig für ein Dokument, das man unterschreibt); ein
  // Wegweiser-Auszug muss laut Auftrag "offene Lücken sichtbar als Lücke" zeigen, nicht auslassen.
  // Siebtes Register, Zug 1 (27.08.2026): `blk.formatWert` (Funktion) bleibt bestehen, `blk.format`
  // (Schema) ist der deklarative Weg für ein Bundle, über denselben Interpreter (`formatSchemaAnwenden`).
  frageAntwortOderLuecke(blk, ctx) {
    const w = ctx.d[blk.feldId];
    // 26.10.2026: ein gespeicherter Wert, den seine Zeile nicht (mehr) anbietet (`_NICHT_VORGESEHEN`), wird nie als Tatsache
    // gedruckt; der Block nennt seinen Prüfhinweis, sonst steht die Lücke.
    const pruefen = _istNichtVorgesehen(w) && typeof blk.pruefen === 'string' && blk.pruefen;
    const leer = _istNichtVorgesehen(w) || w == null || w === '' || (Array.isArray(w) && w.length === 0);
    // P06 (04.11.2026): sammelt das Dokument leere Fragen (ctx.offen), steht hier keine Lücke; die Frage kommt in die Zeile
    // „Noch offen“ unter dem Auszug. Ein Prüfhinweis ist keine leere Frage.
    if (ctx.offen && leer && !pruefen) { ctx.offen.push(blk.frage); return []; }
    if (ctx.offen) ctx.beantwortet += 1;
    const antwort = pruefen ? ((blk.format && typeof blk.format.praefix === 'string') ? blk.format.praefix : '') + pruefen
      : !leer
      ? (blk.formatWert ? blk.formatWert(w, ctx) : (blk.format ? formatSchemaAnwenden(blk.format, w) : String(w)))
      : (blk.luecke || '—');
    // P05 (04.11.2026): `jeEintragEineZeile` am Format `zeilen` druckt die Frage als eigene Zeile und je Eintrag eine Zeile
    // darunter („Aufgabe · Person · Erreichbarkeit · ab …“), statt alle Einträge in einen Satz zu reihen.
    if (!pruefen && !leer && blk.format && blk.format.typ === 'zeilen' && blk.format.jeEintragEineZeile === true && Array.isArray(w)) {
      return [blk.frage].concat(w.map((z) => _zeilenFormatieren(blk.format, [z])));
    }
    return [blk.frage + ' ' + antwort];
  },
  // F8 Zug1 (die Freigabe 10.08.2026, PV Ziffer 2.7) — abgeleiteter Verweis auf eine andere
  // Vorsorge-Instrument-Zeile (Vollmacht/Betreuungsverfügung), OHNE eigenes Schema-Feld: die
  // Aussage steht schon im Depot (existiert die Zeile, mit wem). Erscheint nur, wenn die Zeile
  // UND mindestens eine referenzierte Person mit auflösbarem Namen existiert.
  instrumentPersonVerweis(blk, ctx) {
    const zeilen = Array.isArray(ctx.d[_VORSORGE_ORTE.liste]) ? ctx.d[_VORSORGE_ORTE.liste] : [];
    const zeile = zeilen.find(r => r && instrumentTypeOf(r) === blk.instrumentTyp);
    // U2-ADR-459: die BMJ-Struktur der Ziffer 2.7 — Baustein, Kopfzeile (rollenLabel) und je Angabe eine Zeile (texte,
    // gefüllt aus angabenAus). Fehlt eine Angabe, steht die Auslassung des amtlichen Formulars; erfunden wird nichts.
    // Der Baustein erscheint, wenn das Instrument besteht (Zeile oder blk.bedingung); mit nurWennBesprochen nur, wenn die
    // Besprechung bejaht ist (der Baustein der Vollmacht behauptet sie).
    if (Array.isArray(blk.angabenAus)) {
      if (!zeile && !(blk.bedingung && bedingungAuswerten(blk.bedingung, ctx.d))) return [];
      const besprochenJa = !!blk.besprochenFeldId && ctx.d[blk.besprochenFeldId] === 'ja';
      if (blk.nurWennBesprochen && !besprochenJa) return [];
      const kopf = (besprochenJa && blk.besprochenEinleitung) ? blk.besprochenEinleitung : blk.einleitung;
      const wert = zeile ? zeile[blk.feldId] : null;
      const refs = Array.isArray(wert) ? wert : (wert ? [wert] : []);
      const personen = refs.map(_pvPersonAngaben).filter(Boolean);
      if (!personen.length) personen.push({});
      const raus = [kopf];
      for (const p of personen) {
        raus.push(blk.rollenLabel);
        blk.angabenAus.forEach((aus, i) => {
          const w = listedInDocument((Array.isArray(aus) ? aus : [aus]).map((k) => (typeof p[k] === 'string' ? p[k].trim() : '')).filter(Boolean));
          raus.push((blk.texte || [])[i] + ' ' + (w || blk.luecke));
        });
      }
      return raus;
    }
    if (!zeile) return [];
    const wert = zeile[blk.feldId];
    const personalien = _pvRefmPersonalien(Array.isArray(wert) ? wert : (wert ? [wert] : []));
    if (!personalien.length) return [];
    // Nachlese F8/M1 Zug 2 (11.08.2026): je Verweis eine eigene, optionale „besprochen"-Klausel
    // (BMJ Ziffer 2.7, ggf.-Zusatz) — nicht eine gemeinsame für beide Verweise.
    const besprochen = blk.besprochenFeldId && ctx.d[blk.besprochenFeldId] === 'ja';
    const einleitung = (besprochen && blk.besprochenEinleitung) ? blk.besprochenEinleitung : blk.einleitung;
    return [einleitung, blk.rollenLabel + listedGroupsInDocument(personalien)];
  },
};

// {feld, wert}: wert Skalar oder Array (…includes) — gespiegelt zu feldSichtbar.
function modulSichtbar(d, bed) {
  const ist = d[bed.feld];
  return Array.isArray(bed.wert) ? bed.wert.includes(ist) : ist === bed.wert;
}

// Engine: läuft die Abschnitte, baut je Abschnitt die Zeilen aus den Blöcken, liefert nicht-leere.
// `zeilenId` (optional, additiv — Vollmacht/Betreuung-Generatoren, 01.08.2026): für
// mehrfach:true-Module (heute nur Vollmacht) die Record-id der EINEN vorsorge_instrumente-Zeile,
// für die das Dokument erzeugt wird — dieselbe id, die auch als `rec-<id>`-Anker in der
// Regal-Navigation dient (modulKarteStatus()/modulKarteZiel()), keine neue Adressierung.
// documentEngine('pv')/documentEngine('ki') sind mehrfach:false und ignorieren den Parameter (ihre datenLesen()/
// eingangsformel() nehmen weiterhin keine Argumente an) — abwärtskompatibel, kein Verhaltenswechsel.
/* ══ WAS NICHT UEBERSETZT IST, STEHT DA — UND SAGT ES (U2-ADR-333) ══════════
   Die Wortlaute der Vorsorge-Dokumente sind seit U2-ADR-333 ueberschreibbar,
   aber nicht uebersetzt: es sind Rechtstexte, und eine englische Fassung, die
   kein Jurist gesehen hat, waere schlimmer als keine — sie saehe amtlich aus.

   PRODUKTENTSCHEIDUNG (06.09.2026): der deutsche Wortlaut STEHT DA, und
   daneben steht, dass er deutsch ist und warum. Keine leere Stelle in einer
   Vorsorgevollmacht. Dieselbe Antwort wie U2-ADR-263 fuer nicht darstellbare
   Zeichen im PDF: "ein stiller Ersatz ist in keinem Fall zulaessig".

   EIN Hinweis am Kopf, nicht einer je Passage — gemessen, nicht geschaetzt:
   kein Dokument liegt unter sechs betroffenen Stellen, die Vorsorgevollmacht bei
   33. Bei 33 waere der Hinweis laenger als der Text, den er erklaert.

   DIE ZAHL WIRD GEMESSEN, NICHT GEFUEHRT. Sie kommt nicht aus einer Liste, die
   gepflegt werden muesste, sondern aus dem Vergleich: was liefert der aktive
   Satz, und was steht eingebaut? Sind beide gleich, waehrend eine fremde Sprache
   aktiv ist, hat das Sprachmodul diese Kennung nicht — dann ist die Passage
   unuebersetzt. Wer eine Passage uebersetzt, sieht die Zahl von selbst sinken;
   eine gefuehrte Zahl driftete an genau dieser Stelle. */
/* ══ AMTLICHE_UEBERSETZUNG_FESTSTELLUNG — U2-ADR-363, Anlage Vermerk (07.09.2026) ═══════════
   Wörtlich: „Die dt. Version muss dann mit einem Vermerk gekennzeichnet sein.
   Und natuerlich ist es besser, wenn eine amtliche Uebersetzung vorliegt. Deren Vorhandensein
   muss also ausgeschlossen sein." Fuer die vier Dokumente, deren amtlicher Wortlaut auf Englisch
   NUR das deutsche Original zeigt (OFFEN_JURISTISCH, s. textsatz-en-juristisch-offen (intern)),
   erscheint ein sichtbarer Vermerk NUR, wenn diese drei Felder GESETZT sind — nicht schon, weil
   das Dokument amtlichen Wortlaut traegt.

   ALLE VIER STEHEN HEUTE OFFEN. Die eigentliche Recherche (BMJ/BZgA: liegt wirklich keine
   amtliche englische Uebersetzung vor?) ist AUSDRUECKLICH NICHT Gegenstand dieses Baus — eine
   eigene, spaeter beauftragte Erhebung. Diese Struktur modelliert nur die FORM der Feststellung,
   mit leeren Belegen; sie zu befuellen ist nicht dieselbe Aufgabe wie sie anzulegen.

   `let`, NICHT `const` — die spaetere Landung dieser Erhebung ersetzt den GESAMTEN Bestand mit
   einer neuen, ebenso eingefrorenen Fassung (dieselbe Bauart wie modulFassungEntscheiden fuer
   andere Register: Definition wird ersetzt, kein Eintrag wird an Ort und Stelle verändert).
   Jedes einzelne Feststellungs-Objekt bleibt Object.freeze — nur die Bindung selbst ist
   austauschbar. */
/* AUFLAGE (07.09.2026, nach Fund im Geschaeftsstrang — BMJ gibt Vorsorgevollmacht UND
   Patientenverfuegung SELBST zweisprachig heraus, neun Sprachpaare): OHNE FESTSTELLUNG KEIN
   VERMERK. Kein Vorbelegen mit "nicht vorhanden", KEIN Vorgabewert, kein "vermutlich keine".
   Fehlt der Beleg, erscheint gar nichts — die vier Eintraege bleiben darum NULL, nicht etwa
   ein geratenes 'keine-amtliche-uebersetzung'. Ein Vermerk "keine amtliche Uebersetzung"
   waere fuer mindestens zwei der vier Dokumente FALSCH gewesen, haette man ihn vorbelegt —
   und zwar an der Stelle, an der eine Buergerin ihm glaubt. Wer hier einen Default eintraegt,
   um die Luecke zu fuellen, bricht genau diese Auflage. */
// Die Einträge stehen im Inhalts-Modul `vorsorge-regeln` (uebersetzungFeststellung). Die Auflage oben gilt dort weiter: ohne Beleg bleibt null.
let AMTLICHE_UEBERSETZUNG_FESTSTELLUNG = _VORSORGE_REGELN.uebersetzungFeststellung || Object.freeze({});
/* Liefert wahr NUR, wenn (a) eine Feststellung fuer diesen Dokumenttyp VOLLSTAENDIG auf Record
   steht (quelle UND datum UND ergebnis==='keine-amtliche-uebersetzung' — ein teilweise
   ausgefuelltes Feld zaehlt nicht, das waere eine Behauptung ohne Beleg) UND (b) gerade
   tatsaechlich eine fremde (nicht-deutsche) Sprache aktiv ist. Kein `else`-Zweig, der bei
   fehlendem Beleg irgendetwas ANDERES behauptet — `false` heisst hier ausschliesslich "gar
   kein Vermerk", nie "amtliche Uebersetzung liegt vor". ROT-BEWEIS: ein Test entfernt die
   Feststellung eines Dokuments testweise -> der Vermerk fuer GENAU dieses Dokument verschwindet. */
function amtlicheUebersetzungVermerkNoetig(dokumentTyp) {
  const f = _eigenerWert(AMTLICHE_UEBERSETZUNG_FESTSTELLUNG, dokumentTyp);
  if (!f || !f.quelle || !f.datum || f.ergebnis !== 'keine-amtliche-uebersetzung') return false;
  return textsatzSpracheAktiv() !== TEXTSATZ_SPRACHE_EINGEBAUT;
}
/* U2-ADR-363 (Zug 2, Fund 07.09.2026): VOR diesem Fund zaehlte diese Funktion
   "unuebersetzt" allein ueber `textLesen(k) === eingebaut` — ein Signal, das nur deshalb
   funktionierte, weil `textLesen()` bei fehlender Uebersetzung frueher auf AB_WERK_TEXTSATZ_DE
   zurueckfiel und so GENAU den deutschen Wert zurückgab. Seit der Rueckfall entfernt ist,
   liefert eine fehlende Uebersetzung `null`, nicht mehr den deutschen Text — die alte Bedingung
   traf nie mehr zu, die Funktion meldete unbedingt 0. Ein fremdsprachiges Rechtsdokument haette
   damit "keine unuebersetzten Passagen" behauptet, waehrend sichtbare Kennungen im Dokument
   standen — genau die falsche Zusicherung, gegen die der sichtbare Vermerk (s. oben) gebaut ist.
   `null` zaehlt jetzt ausdruecklich MIT als offen — die Bedeutung ("dieser Text kommt nicht vom
   aktiven Modul") ist dieselbe wie vorher, nur der Signalwert hat sich geaendert. */
function _dokumentUnuebersetzteStellen(modul) {
  if (textsatzSpracheAktiv() === _sprachBasisSprache()) return 0;   // die Sprache, in der das Produkt gebaut ist, hat keine unübersetzten Stellen
  let offen = 0;
  const zaehle = (knoten, kennung) => {
    for (const art of TEXTSATZ_ARTEN_DOKUMENT) {
      const k = kennung + '.' + art;
      const eingebaut = _sprachBasis()[k];
      if (typeof eingebaut !== 'string') continue;
      const aktiv = textLesen(k);
      if (aktiv === null || aktiv === eingebaut) offen++;
    }
    if (Array.isArray(knoten && knoten.texte)) {
      for (let i = 0; i < knoten.texte.length; i++) {
        const k = kennung + '.texte[' + i + ']';
        const eingebaut = _sprachBasis()[k];
        if (typeof eingebaut !== 'string') continue;
        const aktiv = textLesen(k);
        if (aktiv === null || aktiv === eingebaut) offen++;
      }
    }
  };
  _textsatzAufDokumentModulAnwenden(modul, zaehle);
  return offen;
}

function modulDokumentAbschnitte(modul, zeilenId) {
  const d = modul.datenLesen(zeilenId);
  const ab = [];
  const push = (titel, zeilen) => { const z = (zeilen || []).filter(Boolean); if (z.length) ab.push({ titel, zeilen: z }); };
  const ctx = {
    d,
    texte: modul.texte, optLabel: modul.optLabel, bezugFuer: modul.bezugFuer, istSentinel: modul.istSentinel,
    refmNamen: modul.refmNamen, rolleLabel: modul.rolleLabel,
    sichtbar: (bed) => modulSichtbar(d, bed),
    // P06: nur bei `leereFragen: 'sammeln'` (Pro-Auszüge) — sonst null, und jede leere Frage steht als Lücke.
    offen: modul.leereFragen === 'sammeln' ? [] : null, beantwortet: 0,
  };
  /* Der Hinweis steht VOR dem amtlichen Dokumentkopf, weil er das ganze Dokument
     betrifft und nicht einen seiner Abschnitte. Er erscheint nur, wenn eine fremde
     Sprache aktiv ist UND wirklich etwas unuebersetzt blieb — bei vollstaendiger
     Uebersetzung verschwindet er von selbst. */
  const _offen = _dokumentUnuebersetzteStellen(modul);
  if (_offen > 0) {
    const _hinweis = nachZahl(_offen, textLesen('dokument.uebersetzungOffenEinzahl'), textLesen('dokument.uebersetzungOffen'));
    if (_hinweis) ab.push({ titel: '', zeilen: [_hinweis.replace('{anzahl}', String(_offen))] });
  }
  // U2-ADR-363: der Vermerk ist NICHT an _offen gekoppelt — er sagt nicht "unvollstaendig
  // uebersetzt", sondern "amtliche Uebersetzung ausgeschlossen". modul.id traegt bei JEDEM ueber
  // _dokumentModulAusBuendelErzeugen gebauten Dokumentmodul dieselbe stabile Kennung
  // (living-will/enduring-power-of-attorney/custodianship-declaration/ki-verfuegung) — kein
  // Aufrufer-spezifischer Sonderfall noetig.
  if (modul.id && amtlicheUebersetzungVermerkNoetig(_typFuerModulId(modul.id))) {
    const _vermerk = textLesen('strings:amtlicherWortlautVermerk.text');
    if (_vermerk) ab.push({ titel: '', zeilen: [_vermerk] });
  }

  for (const abschnitt of modul.abschnitte) {
    // Eingangsformel: fixer Kopf-Abschnitt (Titel leer, immer gesetzt — wie der amtliche Dokumentkopf).
    if (abschnitt.eingangsformel) { ab.push({ titel: '', zeilen: [modul.eingangsformel(zeilenId)] }); continue; }
    let zeilen = [];
    for (const blk of abschnitt.bloecke) {
      // sichtbarWenn zentral — gilt für ALLE Blocktypen (auch immer): so kann Feld 1 als Eingang
      // die Blöcke der Felder 2–5 komplett unterdrücken (KI-Verfügung: Untersagung → nur Kopf).
      if (blk.sichtbarWenn && !ctx.sichtbar(blk.sichtbarWenn)) continue;
      const h = _eigenerWert(MODUL_BLOCK_HANDLER, blk.typ);
      if (!h) throw _kennungsFehler('dokument-blocktyp-unbekannt', '', blk.typ);
      zeilen = zeilen.concat(h(blk, ctx));
    }
    push(abschnitt.titel, zeilen);
  }
  // P06 (04.11.2026): ein Auszug ohne eine einzige Angabe sagt das in einem Satz; sonst nennt eine Zeile, was noch offen ist.
  if (ctx.offen) {
    const namen = ctx.offen.map((f) => _labelOpen(String(f || ''))).filter(Boolean);
    if (!ctx.beantwortet && namen.length) ab.push({ titel: '', zeilen: [STRINGS.auszugKeineAngaben] });
    else if (namen.length) ab.push({ titel: '', zeilen: [STRINGS.auszugNochOffen.replace('{liste}', listed(namen))] });
  }
  return ab;
}

// Erste Instanz des Modul-Vertrags: die Patientenverfügung. Rein deklarativ — die Wortlaut-
// Bausteine kommen aus dem Schrittsatz (über die Accessoren), die festen Sätze/Übergänge stehen als
// Block-Texte (sie standen schon zuvor generator-seitig, nicht im Schrittsatz).

/* ── KI-Verfügungs-Dokument („Verfügung zur digitalen Nachbildung", U2-ADR-069) ─────────────────────────
   Zweite Instanz des geteilten Generators. Liest die ki_*-Unterfelder der `vorsorge_instrumente`-Zeile
   (typ='ki-verfuegung'), in die kiwiz schreibt (ziel, U2-ADR-096 Block E). Wortlaut-Quelle ist ihr Schrittsatz.
   Ausgabe = Testament-Anlage (kopfseitig gekennzeichnet), Herkunftsanzeige durchgängig, Schluss
   verweist auf § 2247 BGB. Nachlassverwalter über den Personen-Mechanismus (refMehrfach, wie
   Erben/Bevollmächtigte). Feld 1 (Grundentscheidung) ist der Eingang: „Untersagung" → die Bedingungs-
   Bausteine der Felder 2–5 sind gated auf 'erlaubnis' und entfallen. */
/* ════════════════════════════════════════════════════════════════════════════════
   Vorlagen-Sprache — Interpreter-Bausteine für Logik-Module (Siebtes Register, 
   „Siebtes Register — deklarative Vorlagen-Sprache für Logik-Module", 27.08.2026, Zug 1)

   Drei geschlossene, deklarative Schemas ersetzen die drei Stellen, an denen die bestehenden
   VORSORGE_MODULE JS-Code statt Daten trugen (Zug-0-Befund: nur diese drei, alles andere in
   MODUL_BLOCK_HANDLER war schon vorher reine Daten). Jedes Schema ist ein fester `typ`-Enum,
   von einem Interpreter HIER im Kern gelesen — ein Bundle liefert NIE Code, NIE einen
   Funktionsnamen, NIE einen Pfad in den Kern hinein. Dieselbe Sicherheitsgrenze wie die
   bestehenden EINLASS_REGISTER-Typen: ein `logikModul`-Bundle ist Daten, kein Code
   (U2-ADR-181 bleibt unverändert zuständig für die Vertrauensstufe, nicht für die Format-Frage).

   BAUKASTEN, NICHT ABSCHLUSS (ausdrückliche Vorgabe, 27.08.2026): jedes der drei
   Schemas ist ein offener `switch`, kein geschlossenes System — ein neuer `typ`-Zweig lässt
   sich anfügen, ohne bestehende Module zu brechen (derselbe Bauplan wie MODUL_BLOCK_HANDLER
   selbst, das seit K8 genau so wächst). Ein unbekannter `typ` wirft NIE — er liefert einen
   sicheren Leerwert (false/String(wert)/[]) und wird von `logikModulPruefen` schon beim
   Einlass zurückgewiesen, bevor er hier ankommt. */

/* Bedingungs-Schema — ersetzt `crossRef.pruef` (bislang `(d) => …`, beliebiges Prädikat).
   Deckt jeden heute beobachteten Fall verlustfrei: `feldGleich` (PV/VOLLMACHT: „hat den Wert
   X"), `feldIn` (Wert in einer erlaubten Menge — deckt denselben Array-Fall wie `sichtbarWenn`
   ab), `listeEnthaeltTyp` (Array-Feld, Diskriminante, Zielwert — „gibt es einen Datensatz mit
   diesem typ"), `und`/`oder`/`nicht` als Kombinatoren (PV kombiniert `listeEnthaeltTyp` ODER
   `feldGleich`, VOLLMACHT kombiniert sechs `feldGleich` mit ODER). */
function bedingungAuswerten(bed, d) {
  if (!bed || typeof bed !== 'object') return false;
  switch (bed.typ) {
    case 'feldGleich': return d[bed.feld] === bed.wert;
    case 'feldIn': return Array.isArray(bed.werte) && bed.werte.includes(d[bed.feld]);
    case 'listeEnthaeltTyp': {
      const liste = Array.isArray(d[bed.feld]) ? d[bed.feld] : [];
      return liste.some((r) => r && r[bed.wertFeld] === bed.wert);
    }
    case 'und': return Array.isArray(bed.bedingungen) && bed.bedingungen.every((b) => bedingungAuswerten(b, d));
    case 'oder': return Array.isArray(bed.bedingungen) && bed.bedingungen.some((b) => bedingungAuswerten(b, d));
    case 'nicht': return !bedingungAuswerten(bed.bedingung, d);
    default: return false;   // unbekannter typ: sicherer Leerwert, kein Wurf (Baukasten-Prinzip)
  }
}

/* Formatierungs-Schema — ersetzt `frageAntwortOderLuecke.formatWert` (bislang `(w) => …`).
   `liste` deckt jeden beobachteten Array-Join-Fall (Kinder-/Bedachten-/Erben-Namen). `codeListeLabel`
   deckt die Codeliste-Auflösung (Testament-Form, Familienstand) über den bestehenden, jetzt
   generischen `_codeListeLabelLesen` — dieselbe Funktion, die auch intern schon Optionen-Labels
   aus der kanonischen Felddefinition liest, kein zweiter Mechanismus. `praefix` (optional, nur bei
   `codeListeLabel`) deckt den einen beobachteten Fall, der reine Label-Auflösung nicht abdeckt:
   Erbschein-Testament-Form formatiert nicht nur das Label, sondern stellt "Testament, " davor
   (`formatWert: (w) => 'Testament, ' + …`) — ein zusätzliches Attribut am selben Schema-typ statt
   ein neuer typ, denselben Baukasten-Grundsatz angewandt: die kleinste Erweiterung, die den Fall
   deckt, nicht die naheliegendste neue Kategorie. */
function formatSchemaAnwenden(schema, wert) {
  if (!schema || typeof schema !== 'object') return String(wert);
  switch (schema.typ) {
    case 'liste': return Array.isArray(wert) ? wert.join(schema.trenner || ', ') : String(wert);
    case 'codeListeLabel': return (schema.praefix || '') + _codeListeLabelLesen(schema.sektor, schema.feld, schema.unterfeld || null, wert);
    case 'zeilen': return _zeilenFormatieren(schema, wert);
    default: return String(wert);   // unbekannter typ: Rohwert als Text, kein Wurf
  }
}

/* Datenlesen-Schema — ersetzt die frühere eigene Aggregation des Erbschein-Auszugs
   (bislang eine ganze bespoke Funktion: Feld-Kombination, Datensatz-Suche, Personen-Auflösung).
   Sechs Primitive, geprüft (dazu seit 24.10.2026 `listenfeldAlleVerbunden`): sie decken jedes Feld, das der Erbschein-Auszug heute liest, PLUS
   den einen Fall, den er nicht kannte (s. `listenfeldAlle` unten, U2-ADR-287).
     feld              — ein einzelnes Sektor-Feld, unverändert.
     verbinden         — mehrere Sektor-Felder zusammengefügt (leere übersprungen), z. B.
                         Straße + PLZ/Ort → „Lebensmittelpunkt".
     listenfeld        — ein Datensatz in einer Liste per Diskriminante gefunden, ein Unterfeld
                         daraus gelesen (z. B. der Testament-Datensatz in `vorsorge_instrumente`,
                         dessen `form`).
     personenNamen     — ein Array von Personen-Verweisen zu Namen aufgelöst (`erben` direkt,
                         `kinder` über ein Unterfeld `.person` je Eintrag).
     listenfeldPersonenNamen — Kombination der letzten beiden: Datensatz per Diskriminante
                         gefunden, DESSEN Personen-Array zu Namen aufgelöst (Testament-Bedachte).
     listenfeldAlle    — U2-ADR-287 (Pro-Notar-Kanzleivertretung): wie `listenfeld`, aber OHNE
                         Diskriminante — es gibt kein unterscheidendes Merkmal, das GENAU EINE
                         Zeile trifft (z. B. „Vertretungsplan": jede Zeile zählt, keine ist die
                         eine gesuchte). Liest EIN Unterfeld aus JEDER Zeile, in Zeilen-Reihenfolge,
                         leere/fehlende Werte übersprungen. Dieselbe Form wie `personenNamen` ohne
                         Diskriminante (Zeile → Wert je Eintrag), nur ohne die Namens-Auflösung —
                         der gelesene Wert ist ein roher Feldwert, kein Personen-Verweis.
     listenfeldAlleVerbunden — Pro E3 (24.10.2026, U2-ADR-287 §6): mehrere Unterfelder JEDER Zeile zu
                         EINEM Eintrag. Mehrere `listenfeldAlle` auf dieselbe Liste druckten getrennte
                         Listen, und weil jede Leeres überspringt, rückten die Werte nach: die
                         Kontovollmacht von Konto 2 stand neben Konto 1. Hier bleibt eine leere Angabe
                         als Lücke stehen (null); eine Zeile ohne jede Angabe entfällt. Je Zeile ein
                         Array der Werte in der Folge von `unterfelder`, ein Datum geformt (datumKurz),
                         eine Auswahl mit ihrer Beschriftung. Die Wörter je Unterfeld trägt der Block
                         (Format `zeilen`, `beschriftungen`): das Datenschema bleibt sprachunabhängig. */
function _unterfelderGueltig(unterfelder) {
  return Array.isArray(unterfelder) && unterfelder.length > 0 && unterfelder.every((u) => typeof u === 'string' && !!u);
}
/* Option je Zeile im Blatt (26.10.2026, Formangabe beim Testament): ein gespeicherter Auswahlwert, den diese Zeile nicht
   (mehr) anbietet, druckt keine Beschriftung. Das Formular sagt dazu „hier nicht vorgesehen“ und nennt den Hinweis des Unterfelds;
   ein Blatt für Gericht oder Notar darf die alte Formangabe nicht als Tatsache weitergeben. Der Einzelwert (`listenfeld`) trägt
   dafür die Marke `_NICHT_VORGESEHEN`, die der Block in seinen Prüfhinweis übersetzt; in Listen bleibt eine Lücke. Der Wert in der
   Datei bleibt unverändert stehen, keine Migration. */
const _NICHT_VORGESEHEN = Object.freeze({ nichtVorgesehen: true });
function _istNichtVorgesehen(w) { return !!(w && typeof w === 'object' && !Array.isArray(w) && w.nichtVorgesehen === true); }
function _wertInZeileVorgesehen(sektorId, listeId, unterfeldId, zeile, roh) {
  const uf = _listenUnterfeldDef(sektorId, listeId, unterfeldId);
  if (!uf || uf.typ !== 'auswahl') return true;
  const o = (uf.optionen || []).find((x) => x && x.wert === roh);
  return !o || optionSichtbar(o, zeile);
}
function _zeileVerbinden(def, zeile, zurueckgehalten) {
  if (!zeile || typeof zeile !== 'object') return null;
  let gefuellt = false;
  const werte = def.unterfelder.map((u) => {
    const uf = _listenUnterfeldDef(def.sektor, def.feld, u);
    const roh0 = zurueckgehalten(uf) ? null : zeile[u];
    const roh = _wertInZeileVorgesehen(def.sektor, def.feld, u, zeile, roh0) ? roh0 : null;
    if (roh === undefined || roh === null || roh === '') return null;
    gefuellt = true;
    // `datumFormat: 'sprachregel'` (P05-DATUM): ein Schreiben an Dritte nennt das Datum ganz, nach der Regel `datumsformat` des
    // Textsatzes (DE „01.12.2026“, EN „01/12/2026“). DE- und EN-Vorlage tragen denselben Wert; ohne bleibt tt.mm.jj.
    if (uf && uf.typ === 'datum') return (def.datumFormat === 'sprachregel' && datumKurzAnzeige(roh, { jahrVoll: true })) || datumKurz(roh) || String(roh);
    if (uf && uf.typ === 'auswahl') return _codeListeLabelLesen(def.sektor, def.feld, u, roh);
    return String(roh);
  });
  return gefuellt ? werte : null;
}
// Format `zeilen` (Pro E3): je Zeile die Werte mit der Beschriftung aus dem Block, eine Lücke als „—“.
function _zeilenFormatieren(schema, wert) {
  if (!Array.isArray(wert)) return String(wert);
  const b = Array.isArray(schema.beschriftungen) ? schema.beschriftungen : [];
  const rows = wert.map((z) => (Array.isArray(z)
    // `beschriftungDavor` (P05): die Beschriftung steht wie ein Wort vor dem Wert („ab 12.11.2026“), nicht als „ab: …“.
    // `leereWeglassen` (P05): ein fehlender Teil entfällt samt Beschriftung (im Schreiben an Dritte), statt als „—“ zu stehen.
    // `spaltenLuecken` (P05-ERREICHBAR): ein Teil, der im Schreiben nicht fehlen darf, nennt statt dessen seine Lücke
    // („— vor dem Versenden ergänzen —“), ohne Beschriftung; das geht dem Weglassen vor.
    ? z.map((w, i) => (w == null && Array.isArray(schema.spaltenLuecken) && typeof schema.spaltenLuecken[i] === 'string') ? schema.spaltenLuecken[i]
      : (w == null && schema.leereWeglassen === true) ? null
      : typeof b[i] === 'string' && b[i] ? (schema.beschriftungDavor === true ? b[i] + ' ' + (w == null ? '—' : w) : labelledInDocument(b[i], w == null ? '—' : w)) : (w == null ? '—' : String(w)))
      .filter((t) => t !== null).join(' · ')
    : String(z)));
  return typeof schema.trenner === 'string' ? rows.join(schema.trenner) : listedGroupsInDocument(rows);
}
/* Was das Formular verbirgt, nennt auch kein Dokument (U2-ADR-102 §1): jede Angabe kommt über `_wertNachTor`, auch die Unterfelder einer
   Zeile. Gespeichert bleibt sie. Probe: tests/dokument-verborgene-angabe.test.js. */
function _datenPrimitivLesen(def, data) {
  const nachTor = (sektorId, feldId) => _wertNachTor(sektorId, feldId, ((data && data.sektoren && data.sektoren[sektorId]) || {})[feldId], data);
  const eintraege = () => { const w = nachTor(def.sektor, def.feld); return Array.isArray(w) ? w : []; };
  switch (def.typ) {
    case 'feld': return nachTor(def.sektor, def.feld);
    case 'verbinden': {
      const teile = (def.teile || []).map((t) => nachTor(t.sektor, t.feld) || null);
      const zusammen = teile.filter(Boolean).join(def.trenner || ', ');
      return zusammen || undefined;
    }
    case 'listenfeld': {
      const liste = eintraege();
      const treffer = liste.find((r) => r && r[def.diskriminante.feld] === def.diskriminante.wert);
      if (!treffer) return undefined;
      return _wertInZeileVorgesehen(def.sektor, def.feld, def.unterfeld, treffer, treffer[def.unterfeld]) ? treffer[def.unterfeld] : _NICHT_VORGESEHEN;
    }
    case 'personenNamen': {
      const liste = eintraege();
      if (def.unterfeld) return liste.map((e) => e && e[def.unterfeld] && personName(e[def.unterfeld], true)).filter(Boolean);
      return _pvRefmNamen(liste);
    }
    case 'listenfeldPersonenNamen': {
      const liste = eintraege();
      const treffer = liste.find((r) => r && r[def.diskriminante.feld] === def.diskriminante.wert);
      return treffer ? _pvRefmNamen(treffer[def.unterfeld]) : [];
    }
    case 'listenfeldAlle': {
      const liste = eintraege();
      return liste.map((r) => (r && _wertInZeileVorgesehen(def.sektor, def.feld, def.unterfeld, r, r[def.unterfeld]) ? r[def.unterfeld] : undefined))
        .filter((w) => w !== undefined && w !== null && w !== '');
    }
    case 'listenfeldAlleVerbunden': {
      if (!_unterfelderGueltig(def.unterfelder)) return undefined;
      const liste = eintraege();
      return liste.map((r) => _zeileVerbinden(def, r, () => false)).filter(Boolean);
    }
    default: return undefined;   // unbekannter typ: Feld bleibt unbesetzt, kein Wurf
  }
}
function datenSchemaLesen(schema, data) {
  const out = {};
  for (const [key, def] of Object.entries(schema || {})) {
    const wert = _datenPrimitivLesen(def, data);
    if (Array.isArray(wert) || (wert !== undefined && wert !== '')) out[key] = wert;
  }
  return out;
}

/* ── U2-ADR-366, Teil 1: die Ausgabe wird zur Antwort auf ein benanntes Template ────────────
   „genau die Schlüssel von X" ist der Wächter — aber OB ein Schlüssel einen Wert trägt, ist eine
   von VIER Fragen, nicht zwei: hat die Bürgerin einen Wert · kennt sie das Feld, es ist leer ·
   kennt Vivodepot dieses Feld bei ihr gar nicht · hat sie es zurückgehalten. Stehende Regel: „eine Aussage über das Nichtvorhandensein wird ausgesagt" — hier auf vier Fälle
   angewendet, weil zwei (leer/unbekannt) sonst ununterscheidbar blieben und der vierte
   (zurückgehalten) sonst als Schweigen missverstanden würde, das etwas nahelegt.

   „FELD KENNE ICH NICHT" WIRD STRUKTURELL GEPRÜFT, NICHT AUS DEM WERT GERATEN: `datenSchemaLesen`
   allein kann leer/unbekannt nicht unterscheiden — beide liefern `undefined`. `feldDefFuer`
   (bestehend, kein Nachbau) sagt, ob ein sektor.feld-Paar überhaupt in der Felddefinition der
   Bürgerin existiert. Für `verbinden` müssen ALLE Teile existieren, sonst ist der zusammengesetzte
   Wert nicht sinnvoll erzeugbar — ein Teil unbekannt macht den ganzen Schlüssel `unbekannt`. */
function _datenSchemaFelderBekannt(def) {
  if (!def || typeof def !== 'object') return false;
  if (def.typ === 'verbinden') {
    const teile = Array.isArray(def.teile) ? def.teile : [];
    return teile.length > 0 && teile.every((t) => t && feldDefFuer(t.sektor, t.feld));
  }
  if (def.typ === 'listenfeldAlleVerbunden') {   // jedes Unterfeld muss es geben, sonst ist die Zeile nicht zu bilden
    return !!(def.sektor && def.feld && feldDefFuer(def.sektor, def.feld)) && _unterfelderGueltig(def.unterfelder)
      && def.unterfelder.every((u) => _listenUnterfeldDef(def.sektor, def.feld, u));
  }
  return !!(def.sektor && def.feld && feldDefFuer(def.sektor, def.feld));
}

const ANTWORT_ZUSTAND = Object.freeze(['wert', 'leer', 'unbekannt', 'zurueckgehalten']);

// Ein Schlüssel, EINE Antwortzeile — die vier Zustände sind einander AUSSCHLIESSEND, nie zwei
// zugleich wahr (Reihenfolge der Prüfung entscheidet: zurückgehalten geht vor jeder Datenfrage,
// weil eine Bürgerin, die nicht antworten will, das unabhängig davon darf, ob das Feld existiert).
function _antwortZeileFuerSchluessel(def, data, freigegeben, feldBekannt) {
  if (!freigegeben) return { zustand: 'zurueckgehalten' };
  if (!(feldBekannt || _datenSchemaFelderBekannt)(def)) return { zustand: 'unbekannt' };
  const wert = _datenPrimitivLesen(def, data);
  // Ein in seiner Zeile nicht vorgesehener Wert geht nicht als Antwort hinaus (26.10.2026, `_NICHT_VORGESEHEN`).
  if (_istNichtVorgesehen(wert)) return { zustand: 'leer' };
  const hatWert = Array.isArray(wert) ? wert.length > 0 : (wert !== undefined && wert !== '');
  return hatWert ? { zustand: 'wert', wert } : { zustand: 'leer' };
}

/* `freigabeSchluessel` ist PFLICHT und trägt genau die Schlüssel, die die Bürgerin freigegeben
   hat — kein stiller "alles freigeben"-Standard. Ein Aufrufer, der freigeben will, muss es sagen;
   sonst ist jeder Schlüssel `zurueckgehalten`. Genau das macht „die Bürgerin entscheidet, was
   hinausgeht" zur Eigenschaft der Funktion, nicht zu einer Vereinbarung, die ein Aufrufer
   vergessen kann. */
function antwortAufTemplateErzeugen(logikModul, data, freigabeSchluessel, opts) {
  const o = opts || {};
  if (!logikModul || typeof logikModul !== 'object' || !logikModul.datenSchema) {
    throw _kennungsFehler('logikmodul-ohne-datenschema');
  }
  const freigabe = freigabeSchluessel instanceof Set ? freigabeSchluessel : new Set(freigabeSchluessel || []);
  const antworten = {};
  for (const [key, def] of Object.entries(logikModul.datenSchema)) {
    antworten[key] = _antwortZeileFuerSchluessel(def, data, freigabe.has(key), typeof o.feldBekannt === 'function' ? o.feldBekannt : null);
  }
  return {
    templateId: logikModul.id,
    templateVersion: Number.isInteger(logikModul.moduleVersion) ? logikModul.moduleVersion : null,
    anfrageId: (typeof o.anfrageId === 'string' && o.anfrageId) ? o.anfrageId : null,
    herkunft: (typeof logikModul.herkunft === 'string' && logikModul.herkunft) || null,
    erzeugtAm: (typeof o.jetzt === 'string' && o.jetzt) || new Date().toISOString(),
    antworten,
  };
}

/* DER WÄCHTER (U2-ADR-366): „genau die Schlüssel von X — keinen mehr, keinen weniger." Prüft NUR
   die Struktur (welche Schlüssel vorkommen), nie den Inhalt einer Zeile — ein zurückgehaltener
   Schlüssel ist STRUKTURELL vollständig (er muss vorkommen, mit `zustand:'zurueckgehalten'`),
   nur sein Zustand bleibt unausgefüllt. Zwei Richtungen, beide gleich ernst: `fehlend` (ein
   angefragter Schlüssel fehlt in der Antwort) und `zusaetzlich` (die Antwort trägt einen
   Schlüssel, den das Template nie genannt hat) — LETZTERES ist die gefährlichere Richtung, weil
   sie unangefordert Daten preisgäbe, die niemand angefragt hat. */
function antwortPasstZuTemplate(antwort, logikModul) {
  const sollSchluessel = new Set(Object.keys((logikModul && logikModul.datenSchema) || {}));
  const istSchluessel = new Set(Object.keys((antwort && antwort.antworten) || {}));
  const fehlend = [...sollSchluessel].filter((k) => !istSchluessel.has(k));
  const zusaetzlich = [...istSchluessel].filter((k) => !sollSchluessel.has(k));
  return { passt: fehlend.length === 0 && zusaetzlich.length === 0, fehlend, zusaetzlich };
}

/* The data of an extract, by the description `quellen` of its line in the format module: per key where the value stands, in the primitives of the
   data schema (_datenPrimitivLesen). Only what is entered in structured fields is read, nothing is derived from free text; without a value there is
   no key, lists always stand. Beside the primitives an extract knows: `anschrift` the address as every output writes it (U2-ADR-467); names of
   persons in the form released for output; `rechtsraumListe` the official name of a code from a list of the jurisdiction, never the raw value
   (U2-ADR-482), an older free text stays as entered; `pruefen` the key that is set when a stored value is not offered for its row (26.10.2026):
   the extract then says that something is entered without passing on the value. What the person has taken back herself is missing, as if it had never been
   entered (U2-ADR-245, addendum); what the template marks as sensitive and the module may read goes out. */
function extractData(line) {
  const out = {}, source = _withoutTakenBack();
  for (const [key, def] of Object.entries(line.quellen || {})) {
    const value = _extractValue(def, source);
    if (_istNichtVorgesehen(value)) { if (def.pruefen) out[def.pruefen] = true; } else if (value) out[key] = value;
  }
  return out;
}
/* What every extract from a logic module reads: the areas without the fields and the parts of rows that the person
   has taken back. An earlier line that holds such a field too (`ersetztDurch`) stays out. */
function _withoutTakenBack() {
  const back = (area, f) => angabeZurueckgenommen(area, f) || ((feldDefFuer(area, f) || {}).ersetztDurch || []).some((k) => angabeZurueckgenommen(area, k));
  const { sektoren } = _depotFuerVorbereitung(data) || {};   // a part of the name that is held back is missing too
  return { sektoren: Object.fromEntries(Object.entries(sektoren || {}).map(([area, held]) => [area,
    Object.fromEntries(Object.entries(held || {}).filter(([f]) => !back(area, f)).map(([f, raw]) => [f, _wertOhneZurueckgenommene(area, f, raw)]))])) };
}
function _extractValue(def, source) {
  if (def.typ === 'anschrift') return anschriftFuerAusgabe(def.sektor, source).zeile;
  if (def.typ === 'personenNamen' && def.unterfeld) {
    const rows = (source.sektoren[def.sektor] || {})[def.feld];
    return (Array.isArray(rows) ? rows : []).map((z) => z && z[def.unterfeld] && personName(z[def.unterfeld])).filter(Boolean);
  }
  const value = _datenPrimitivLesen(def, source);
  if (!def.rechtsraumListe) return value;
  if (rechtsraumCodeWertIst(value)) return listedAsData(value.map((w) => (rechtsraumListenEintrag(w.liste, w.code) || {}).anzeigeName).filter(Boolean));
  return typeof value === 'string' && value.trim() ? value : '';
}
// Label eines Auswahl-Werts aus der KANONISCHEN Felddefinition lesen (kein zweiter Text daneben,
// Vorbild `_rowOptionLabel`) — sektorId+feldId(+unterfeldId) adressieren die Optionen-Liste.
// Umbenannt von `_erbscheinFeldLabel` (27.08.2026, Siebtes-Register Zug 1): war schon vorher
// generisch (kein Erbschein-Bezug im Code), heisst jetzt auch so — Formatierungs-Schema
// `codeListeLabel` ruft dieselbe Funktion, egal ob intern oder aus einem Logik-Modul-Bundle.
function _codeListeLabelLesen(sektorId, feldId, unterfeldId, wert) {
  try {
    const sek = SEKTOR_BY_ID[sektorId];
    for (const sektion of (sek.sektionen || [])) {
      const feld = (sektion.felder || []).find(f => f.id === feldId);
      if (!feld) continue;
      const uf = unterfeldId ? (feld.unterFelder || []).find(u => u.id === unterfeldId) : feld;
      const o = uf && (uf.optionen || []).find(x => x.wert === wert);
      if (o) return o.label || wert;
    }
  } catch (e) { /* fällt auf den Rohwert zurück */ }
  return wert;
}
// Siebtes-Register-Auftrag, Zug 1 (27.08.2026): die frühere feste `ERBSCHEIN_MODUL`-Verdrahtung
// (JS-Objekt mit abschnitte/formatWert-Closures, s. Historie) ist ENTFERNT, nicht daneben
// weitergeführt — Erbschein läuft seither ausschließlich über das echte, eingelassene
// .json-Bundle (die Erbschein-Vorlage), interpretiert über
// datenSchemaLesen/MODUL_BLOCK_HANDLER wie jedes andere logikModul (ausdrückliche
// Vorgabe: "Erbschein ist ein Fremdmodul — das wollen wir doch gerade testen", nicht "kein
// Kern-Feature mit Modul-Kostüm"). Byte-Gleichheit zum vorherigen fest verdrahteten Stand
// bewiesen in einer nicht öffentlichen Probe (Fixtures in
// tests/fixtures/siebtes-register-vorher/, vor der Entfernung eingefroren).
// Eigener Renderer statt Feld (SEKTION_OHNE_FELDER_OK-Muster, Vorbild menschenRegisterHTML/
// schutzbefohleneRollupHTML) — der Knopf trägt data-erbschein-dokument; die geteilte K8-Schleife
// (moduleMitGenerator) verdrahtet ihn bereits generisch, kein eigener Klick-Handler nötig. Die
// Karte selbst rendert nur noch, wenn das Bundle eingelassen wurde (s. Rendersstelle, `_modulOderVorlage`).
/* U2-ADR-326 — EIN Kaertchen JE eingelassenem, GEPRUEFTEM Auszug dieses Bereichs.
   Vorher stand hier `erbscheinAuszugSektionHTML()` ohne Argument, und im Torwaechter daneben die
   Modul-KENNUNG 'erbschein-vorbereitung' als Zeichenkette. Damit konnte der Kern genau EINEN
   Auszug zeigen; ein zweiter haette eine zweite hartkodierte Zeile gebraucht — genau das
   Statische, das „wir bauen Geruest und Modul" ausschliesst. Die Lese-App ging den generischen
   Weg (`logikModulAbschnitteHTML`) laengst; der Kern hinkte hinterher, nicht umgekehrt.

   NUR GEPRUEFTE MODULE. Eingelassen heisst: Fremdstoff aus einer Depot-Datei. Bis hierhin schuetzte
   die hartkodierte Kennung nebenbei mit — jetzt traegt allein `logikModulPruefen`. Ein Modul mit
   passendem `sektor`, dessen Pruefung fehlschlaegt, rendert NICHTS: kein Kaertchen, keine leere
   Huelle, keine halbe. Rot bewiesen in tests/logikmodul-auszug-tor.test.js.

   DIE TEXTE KOMMEN AUS DEM TEXTSATZ, nicht aus dem Buendel: das Buendel nennt nur die KENNUNG
   (`karte.hinweisKennung`/`knopfKennung`). Klartext im Buendel waere ein Wortlaut, den kein
   Sprachmodul mehr erreichen kann — dieselbe Trennung wie ueberall (Struktur im Modul, Text im
   Satz). Eine Kennung, die der Satz nicht fuehrt, liefert Leerstring und kann nichts anderes
   erreichen als STRINGS-eigene Schluessel (hasOwnProperty-Wache). */
function _logikKarteText(kennung) {
  if (!kennung || typeof STRINGS !== 'object' || !STRINGS) return '';
  if (!Object.prototype.hasOwnProperty.call(STRINGS, kennung)) return '';
  return (typeof STRINGS[kennung] === 'string') ? STRINGS[kennung] : '';
}
/* VORLAGEN ERGÄNZEN (26.10.2026, Befund PRO-VORLAGEN-UNERREICHBAR; Produktentscheidung: es öffnen sich nur die Felder, die die
   Vorlage liest). Ein Produkt, das eingebaute Bereiche ersetzt (heute Pro), trägt Vorlagen, die aus diesen Bereichen lesen
   (Erbschein, Zugang zum Recht). Drei Stücke, keine Bereichs- oder Vorlagenkennung hier:
   · Heimat: die Karte einer Vorlage, deren eigener Bereich ersetzt ist, steht im ersten angezeigten Bereich mit der Rolle
     `auszugSektion`, dessen eigene Vorlagen nicht ersetzt sind (`_vorlagenHeimatBereich`); in Privat gibt es keine solche Vorlage.
   · Ergänzen: an der Karte je ersetztem Bereich, aus dem sie liest, ein Knopf; er weckt den Bereich für die Sitzung und öffnet ihn.
   · Feldfilter: ein ersetzter Bereich zeigt nur Felder, die eine Vorlage des Produkts liest oder die einen Wert tragen — nach dem
     Ergänzen, nach dem Wiederöffnen und bei einer Datei aus Privat gleich (`_feldImRuhendenBereichAngeboten`).
   · Private Felder geführter Bereiche (29.10.2026, Befund REZEPT-SICHT-LESEN-OHNE-EINGABEWEG; Regel: was ein Modul eines Rezepts
     liest, hat im Produkt einen Eingabeweg): liest eine Vorlage ein Feld, das das Produkt nicht anbietet (`feldNichtAngeboten`),
     steht auch für dessen Bereich ein Knopf; er öffnet dort genau diese Felder für die Sitzung. Mit Wert bleiben sie sichtbar.
   Probe: eine nicht öffentliche Probe baut pro-de und pro-en (Karte, Knöpfe, Felder, Rundlauf, Gegenprobe Privat, Rot-Beweis). */
function _vorlagenLeseFelder(id) {
  const felder = new Set();
  let saat = [];
  try { saat = _logikModulAbWerkSeed(); } catch (_) { saat = []; }
  for (const m of saat) {
    for (const d of Object.values((m && m.datenSchema) || {})) {
      if (d && d.sektor === id && typeof d.feld === 'string') felder.add(d.feld);
      for (const t of (d && Array.isArray(d.teile)) ? d.teile : []) if (t && t.sektor === id && typeof t.feld === 'string') felder.add(t.feld);
    }
  }
  return felder;
}
function _feldImRuhendenBereichAngeboten(id, feld, daten) {
  if (!feld || !_BEREICH_IDS_ERSETZT.includes(id)) return true;
  return _vorlagenLeseFelder(id).has(feld.id) || feldEingetragen(feld, daten ? daten[feld.id] : undefined);
}
// Die nicht angebotenen Felder geführter Bereiche, die eine Vorlage liest: [{ sektor, feld }].
function _vorlagePrivatFelder(logik) {
  const aus = [];
  for (const d of Object.values((logik && logik.datenSchema) || {})) {
    for (const q of [d].concat((d && Array.isArray(d.teile)) ? d.teile : [])) {
      if (!q || !q.sektor || !q.feld || _BEREICH_IDS_ERSETZT.includes(q.sektor)) continue;
      const def = feldDefFuer(q.sektor, q.feld);
      if (def && def.privat === true && _BEREICH_IDS_ERSETZT.length && !aus.some((x) => x.sektor === q.sektor && x.feld === q.feld)) aus.push({ sektor: q.sektor, feld: q.feld });
    }
  }
  return aus;
}
function _vorlagenHeimatBereich() {
  for (const b of bereicheAlle()) {
    if (_BEREICH_IDS_ERSETZT.includes(b.id)) continue;
    const r = bereichRolle(b.id, 'auszugSektion');
    if (typeof r === 'string' && r) return b.id;
  }
  return null;
}
function _vorlageErgaenzenHTML(logik) {
  if (!_BEREICH_IDS_ERSETZT.includes(logik.sektor)) return '';
  const bereiche = [];
  for (const d of Object.values(logik.datenSchema || {})) {
    for (const q of [d].concat((d && Array.isArray(d.teile)) ? d.teile : [])) {
      if (q && _BEREICH_IDS_ERSETZT.includes(q.sektor) && !bereiche.includes(q.sektor)) bereiche.push(q.sektor);
    }
  }
  for (const x of _vorlagePrivatFelder(logik)) if (!bereiche.includes(x.sektor)) bereiche.push(x.sektor);
  if (!bereiche.length) return '';
  // P03 (04.11.2026): EIN Knopf je Auszug, ohne die Namen der Privat-Bereiche, die das Produkt nicht führt. Er öffnet alle Bereiche,
  // aus denen der Auszug liest (nur die Felder, die er braucht), und zeigt den ersten.
  // P03-HINWEIS / P03-KNOPF-1440 (04.11.2026): kein Hinweissatz mehr, der Knopf sagt es selbst. Er steht in der Karte links unter
  // ihren Knöpfen, nicht in der rechtsbündigen Leiste .bereich-aktionen.
  return '<div class="auszug-karte-ergaenzen">' +
    '<button type="button" class="btn btn-sek" data-vorlage-ergaenzen="' + escapeAttr(bereiche.sort().join(',')) + '" data-vorlage="' + escapeAttr(logik.id) + '">'
      + escapeHTML(STRINGS.vorlageErgaenzenEinKnopf) + '</button></div>';
}
function vorlageAngabenErgaenzen(vorlageId, sektorIds) {
  // Mehrere Bereiche (durch Komma getrennt, P03; Bereichskennungen tragen kein Komma): jeden vorbereiten, den ersten zeigen.
  const ids = String(sektorIds || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (ids.length > 1) {
    let ok = false;
    for (const id of ids.slice(1).reverse()) ok = _vorlageAngabenEinBereich(vorlageId, id, false) || ok;
    return _vorlageAngabenEinBereich(vorlageId, ids[0], true) || ok;
  }
  return _vorlageAngabenEinBereich(vorlageId, ids[0], true);
}
function _vorlageAngabenEinBereich(vorlageId, sektorId, zeigen) {
  if (!_BEREICH_IDS_ERSETZT.includes(sektorId)) {
    // Geführter Bereich: die privaten Felder öffnen, die die Vorlage dort liest.
    let logik = null;
    for (const roh of _logikModuleAlle(data)) {
      const g = logikModulPruefen(roh);
      if (g.gueltig && g.logik.id === vorlageId) { logik = g.logik; break; }
    }
    const felder = _vorlagePrivatFelder(logik).filter((x) => x.sektor === sektorId).map((x) => x.feld);
    if (!felder.length) return false;
    _FELDER_GEOEFFNET_SITZUNG = Object.freeze([...new Set(_FELDER_GEOEFFNET_SITZUNG.concat(felder))]);
    if (zeigen) oeffneSektor(sektorId);
    return true;
  }
  if (!_sektorAusKatalog(sektorId)) return false;
  if (!_BEREICH_IDS_RUHEND_SITZUNG.includes(sektorId)) {
    _BEREICH_IDS_RUHEND_SITZUNG = Object.freeze(_BEREICH_IDS_RUHEND_SITZUNG.concat([sektorId]));
    _sektorIndexNeuBauen();
  }
  try { if (typeof renderSidebar === 'function') renderSidebar(); } catch (_) { /* Seitenleiste darf das Öffnen nie brechen */ }
  if (zeigen) oeffneSektor(sektorId);
  return true;
}
function logikModulAuszugKartenHTML(sektorId) {
  const liste = _logikModuleAlle(data);
  /* N TEMPLATES, NICHT ZWEI, UND IN BESTIMMTER REIHENFOLGE. Mehrere Templates gleichzeitig auf
     demselben Produkt sind der Normalfall (Krise UND/ODER Justiz UND/ODER Genossenschaft) — und
     zwei koennen denselben Anker teilen. Beide bekommen ihr Kaertchen; keines gewinnt.
     Sortiert wird nach der KENNUNG, nicht nach der Einlass-Reihenfolge: sonst saehe dieselbe
     Buergerin nach einem erneuten Einlass eine andere Seite, ohne dass sich etwas geaendert hat. */
  const auszuege = [];
  const heimatlosHier = _vorlagenHeimatBereich() === sektorId;
  for (const roh of liste) {
    const geprueft = logikModulPruefen(roh);
    if (!geprueft.gueltig) continue;                       // abgewiesenes Modul rendert NICHTS
    const logik = geprueft.logik;
    // VORLAGEN OHNE HEIMAT (26.10.2026): führt das Produkt den eigenen Bereich einer Vorlage nicht (ersetzt, höchstens ruhend
    // geweckt), steht ihre Karte im Bereich, der die Heimatlosen aufnimmt — und nur dort, auch wenn der eigene Bereich geweckt ist.
    const heimatlos = _BEREICH_IDS_ERSETZT.includes(logik.sektor);
    if (heimatlos ? !heimatlosHier : logik.sektor !== sektorId) continue;
    if (!logik.dokAusgabe.karte) continue;                  // ein Auszug ohne Kaertchen ist kein Fehler
    if (!LOGIK_KENNUNG_MUSTER.test(logik.dokAusgabe.knopfAttr)) continue;   // ein Attributname lässt sich nicht maskieren: nur im Muster, sonst keine Karte
    auszuege.push(logik);
  }
  auszuege.sort((a, b) => (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)));
  // P03 (04.11.2026): Auszüge ohne Heimat im Produkt (in Pro: Erbschein, Beratungshilfe) betreffen die Person, nicht den Betrieb.
  // Sie stehen nach den eigenen unter „Für Sie persönlich“, mit einem Satz, wofür sie da sind. Reihenfolge sonst unverändert.
  const persoenlich = (l) => _BEREICH_IDS_ERSETZT.includes(l.sektor);
  const eigene = auszuege.filter((l) => !persoenlich(l)), fremde = auszuege.filter(persoenlich);
  let html = '';
  for (const logik of eigene.concat(fremde)) {
    if (fremde.length && logik === fremde[0]) {
      html += textElement('h4', 'class="auszug-persoenlich-titel"', STRINGS.bereichPersoenlichTitel) +
        textElement('p', 'class="sektion-hint"', STRINGS.auszuegePersoenlichHinweis);
    }
    const karte = logik.dokAusgabe.karte;
    const hinweis = _logikKarteText(karte.hinweisKennung);
    // Wozu der Auszug gehört (11.10.2026): eine Zeile aus dem Textsatz der Vorlage (`dokument.<id>.gruppe`), etwa der
    // Name des Vorhabens, unter dem sie außen bekannt ist. Führt der Textsatz keine, steht dort nichts.
    const gruppe = _dokumentTextsatzText(_typFuerModulId(logik.id), 'gruppe', '');
    // P03-ABSTAND (04.11.2026): `auszug-karte` trägt den Abstand zwischen zwei Karten, die Klasse der Vorlage bleibt daneben.
    html += '<div class="' + escapeAttr(['auszug-karte', karte.klasse].join(' ')) + '">' +
      (gruppe ? '<p class="sektion-hint auszug-karte-gruppe"><strong>' + escapeHTML(gruppe) + '</strong></p>' : '') +
      (hinweis ? '<p class="sektion-hint">' + escapeHTML(hinweis) + '</p>' : '') +
      '<button type="button" class="btn" data-' + logik.dokAusgabe.knopfAttr + '>'
        + escapeHTML(_logikKarteText(karte.knopfKennung)) + '</button>';
    for (const z of karte.zusatzKnoepfe) {
      html += ' <button type="button" class="btn' + (z.klasse ? ' ' + z.klasse : '') + '" data-' + z.attr + '>'
        + escapeHTML(_logikKarteText(z.kennung)) + '</button>';
    }
    html += _vorlageErgaenzenHTML(logik);
    html += '</div>';
  }
  return html;
}
// Zug 1b (-Nachtrag 27.08.2026, Freigabe nach geklärtem Auftragswiderspruch):
// lokale, schema-inspirierte XML-Struktur — KEINE feste Kopplung an das externe XJustiz-Schema,
// keine Netzwerk-Anfrage, kein Anspruch auf amtliche Konformität (s. Erhebung, Abschnitt 4). Die
// Bürgerin gibt die Datei selbst weiter, Vivodepot übermittelt nichts. U2-ADR-248-Korrektur
// (04.09.2026): DIES IST EIN ZWEITER LESEPFAD, nicht derselbe — der PDF-/HTML-Auszug liest
// über datenSchemaLesen (das eingelassene Bundle selbst), diese XML-Ausgabe über extractData()
// nach den `quellen` der Zeile im Format-Modul. Beide waren bis 04.09.2026 an derselben
// Stelle falsch (Sektor 'identitaet' statt 'meine-menschen' für `kinder`) und stimmten darum
// zufällig überein — kein Beleg für „ein Lesepfad". Ein eigener Test hält beide seither explizit
// gleich: die Probe des Interpreters prüft [Daten], das volle Erbschein-Schema. Rohwerte (Codes), nicht die
// deutschen PDF-Labels — die Datei ist für maschinelle Weiterverarbeitung gedacht, nicht zum Lesen.
// Das Attribut `erfasst` (urn:vivodepot:erbschein-vorbereitung:v1) trägt drei Werte: „ja“ (der Wert steht im Element), „nein“
// (nichts eingetragen) und, seit 26.10.2026 nur an testamentForm, „pruefen“: Ein Testament ist eingetragen, seine gespeicherte
// Form ist für das Testament aber nicht vorgesehen; das Element bleibt leer, weil keine gültige Formangabe vorliegt.
/* An extract as XML by the description in the format module (format-angaben, `auszug-xml`): root, namespace, note and the order of the elements.
   `quellen` say where the data stand (extractData), `quelle` names the key of the data; an element without a value is written as not recorded, `pruefen` names the key that marks it as to be checked,
   `eintrag` makes it a list. */
function extractXml(d, A) {
  const mark = (name, state, text) => '<' + name + ' ' + A.erfasst.attribut + '="' + A.erfasst[state] + '">' + text + '</' + name + '>';
  const field = (name, value) => ((value != null && value !== '') ? mark(name, 'ja', _xmlEscape(value)) : mark(name, 'nein', ''));
  const list = (name, item, values) => ((Array.isArray(values) && values.length) ? '<' + name + '>' + values.map((v) => '<' + item + '>' + _xmlEscape(v) + '</' + item + '>').join('') + '</' + name + '>' : '<' + name + '/>');
  const element = (e) => (e.pruefen && d[e.pruefen]) ? mark(e.element, 'pruefen', '') : e.eintrag ? list(e.element, e.eintrag, d[e.quelle]) : field(e.element, e.quelle ? d[e.quelle] : undefined);
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<' + A.wurzel + ' xmlns="' + escapeAttr(A.namensraum) + '">'
    + '<hinweis>' + _xmlEscape(A.hinweis) + '</hinweis>'
    + A.gruppen.map((g) => '<' + g.element + '>' + g.elemente.map(element).join('') + '</' + g.element + '>').join('')
    + '</' + A.wurzel + '>';
}
// The extracts as XML that the format module describes. Their button comes from the template and carries the name of the format.
function extractLines() { return Object.values(formatZuordnung('format-angaben')).filter((line) => line && line.wurzel && Array.isArray(line.gruppen)); }
async function flowExtractXml(line = extractLines()[0]) {
  const A = line;
  if (!A) return null;
  const vb = await vereinbarungFreigabeHolen(A.format);   // MyTerms Teil D
  if (vb === false) return 'abgebrochen';
  const blob = new Blob([extractXml(extractData(A), A)], { type: 'application/xml' });
  const weg = await dateiAusgeben(blob, _dokumentDateiname(A.dokument, 'xml'), 'application/xml');
  if (weg !== 'abgebrochen' && weg !== 'vorschau' && typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.exportFertig, 'ok');
  _nachWeitergabeNachfragen(A.format, weg, vb);   // Herausgegeben (25.10.2026)
  return weg;
}
// U2-ADR-288 (05.09.2026): der Ab-Werk-Einlass des Erbschein-Vorbereitungsauszugs, minifiziert,
// inhaltsgleich zur Erbschein-Vorlage UND tools/erbschein-
// vorbereitung-modul.json (EINE Quelle, dreifach bewacht — tests/erbschein-modul-tools-byte-
// gleichheit.test.js hält alle drei zusammen). Vivodepots eigenes, unsigniertes Modul
// (`herkunft:"vivodepot"`) — kein Fremdmodul, keine Zertifikatskette, kein Schlüsselmaterial.
/* Ab-Werk-Auszüge des Kerns: keine mehr. Der Zugang-Auszug (S5) und der Erbschein-Auszug (Schema 87) sind Templates, die das
   Rezept des Produkts trägt (templatePfade, U2-ADR-427); ein Gerüst startet ohne sie. Die Region bleibt als Andockpunkt mit
   ihrem Leerwert stehen, damit ein neuer Kern-Auszug an dieser Stelle rot wird (tools/auszuege-register-pruefen.js). */
/* AB_WERK_LOGIK_MODUL_AUSZUEGE_QUELLEN:BEGIN — generierter Bereich (tools/ab-werk-logikmodul-auszuege-kern-schreiben.js) */
const AB_WERK_LOGIK_MODUL_AUSZUEGE_QUELLEN = Object.freeze(
[]
);
/* AB_WERK_LOGIK_MODUL_AUSZUEGE_QUELLEN:END */
/* DIE KENNUNGEN DES AB WERK EINGEBACKENEN (Code-Review 17.09.2026, B2 und B3).
   Ab Werk ist, was in der ausgelieferten Datei selbst steht: die Auszüge aus dem Bündel und die
   Logikmodule aus `AB_WERK_LOGIK_MODUL_QUELLEN`. Nicht die Mitschrift einer Depot-Datei und nicht
   das Merkmal `abWerk` am gespeicherten Modul — beides kommt von außen.
   GERÜST-SCHNITT S5: Die Sperre gilt damit PRO PRODUKT. Ein Modul, das ein Produkt als Template trägt (etwa
   `zugang-zum-recht-beratungshilfe`), steht nur in der Liste dieses Produkts. In einem Produkt ohne dieses Template
   wird ein fremdes Modul mit derselben Kennung nicht abgewiesen, denn dort ist nichts Eingebackenes zu schützen. */
function _abWerkModulKennungen() {
  const ids = new Set();
  // Die Konstante steht als `const` im Skript; ein Aufruf vor ihrer Zeile (Boot) liefe in die
  // TDZ. Dann gibt es noch nichts Eingebackenes zu schützen, die Liste bleibt leer.
  try {
    for (const m of (Array.isArray(AB_WERK_LOGIK_MODUL_QUELLEN) ? AB_WERK_LOGIK_MODUL_QUELLEN : [])) {
      if (m && typeof m.id === 'string' && m.id) ids.add(m.id);
    }
  } catch (_) { /* noch nicht initialisiert */ }
  return ids;
}
// Gleicher Inhalt wie das eingebackene Modul derselben Kennung, unabhängig von der Schlüsselfolge.
function _istAbWerkModulInhalt(modul) {
  const kanon = (w) => (Array.isArray(w) ? '[' + w.map(kanon).join(',') + ']'
    : (w && typeof w === 'object') ? '{' + Object.keys(w).sort().map((k) => JSON.stringify(k) + ':' + kanon(w[k])).join(',') + '}'
      : JSON.stringify(w));
  if (!modul || typeof modul !== 'object' || typeof modul.id !== 'string') return false;
  const soll = kanon(modul);
  try {
    for (const m of (Array.isArray(AB_WERK_LOGIK_MODUL_QUELLEN) ? AB_WERK_LOGIK_MODUL_QUELLEN : [])) {
      if (!m || m.id !== modul.id) continue;
      if (kanon(m) === soll) return true;
      // Die Saat des Produkts ist die geprüfte Form (`_logikModulAbWerkSeed`); auch sie ist der eingebackene Inhalt.
      const geprueft = logikModulPruefen(m);
      if (geprueft && geprueft.gueltig && kanon(geprueft.logik) === soll) return true;
    }
  } catch (_) { /* noch nicht initialisiert */ }
  return false;
}
/* B2: Das Merkmal `abWerk` wird beim Laden aus der eingebackenen Kennungsliste neu gesetzt, nie aus
   der Datei übernommen. Eine Datei kann es damit weder entfernen noch einem selbst geladenen Modul
   anheften. Wiederholbar.
   Herkunft nur über den Fingerabdruck (04.10.2026, mit „Pro trägt Erbschein und Zugang ab Werk“): die Kennung
   allein ist eine Selbstauskunft der Datei. Ab Werk ist ein Modul nur, wenn sein Inhalt dem eingebackenen
   derselben Kennung Zeichen für Zeichen gleicht (`_istAbWerkModulInhalt`). Probe:
   tests/pro-traegt-erbschein-zugang-ab-werk.test.js [Fingerabdruck]. */
function _abWerkMerkmalNeuSetzen(ziel) {
  // Geschrieben wird an den Einträgen DES DEPOTS, nicht an `_logikModuleAlle`: die Ab-Werk-Saat des
  // Produkts steht nie in der Datei und trägt ihr Merkmal nicht.
  const eigeneImDepot = (ziel && typeof ziel === 'object' && Array.isArray(ziel.logikModule)) ? ziel.logikModule : null;
  if (!eigeneImDepot) return ziel;
  let ids;
  try { ids = _abWerkModulKennungen(); } catch (_) { return ziel; }
  for (const m of eigeneImDepot) {
    if (!m || typeof m !== 'object') continue;
    if (typeof m.id === 'string' && ids.has(m.id) && _istAbWerkModulInhalt(m)) m.abWerk = true;
    else delete m.abWerk;
  }
  return ziel;
}


// documentEngine('ki') — Generator-Instanz. Die Bedingungs-Bausteine (Felder 2–5 + Zweck/Ausschluss) sind auf
// 'erlaubnis' gated; bei Untersagung bleibt nur Eingangsformel + Grundentscheidung + Schlussformel.

/* ── Vollmacht-Dokument (Vollmacht/Betreuung-Generatoren, 01.08.2026) ────────────────────
   Dritte Instanz des geteilten Dokument-Generators — erste ZEILENSCHARFE Instanz: Vollmacht ist
   laut U2-ADR-070 das einzige `mehrfach:true`-Modul (mehrere Vollmacht-Datensätze möglich, z. B.
   verschiedene Bevollmächtigte für Gesundheit vs. Vermögen). `datenLesen`/`eingangsformel` nehmen
   darum `zeilenId` entgegen (Record-`id` aus `vorsorge_instrumente`, dieselbe Adressierung wie der
   `rec-<id>`-Anker der Regal-Navigation) — Engine-Erweiterung s. modulDokumentAbschnitte(). */

// Der Wortlaut eines Dokuments, den kein Block trägt (Eingangsformel, Rollen), steht im Dokument-Modul unter `texte`.
function _dokumentModulTexte(motor) {
  return documentEngine(motor).texte;
}
// Die Zeilen einer Eingangsformel; eine Zeile, die nur aus einem Platzhalter besteht, trägt die Angabe.
function _eingangsZeilen(zeilen, angaben) {
  return (Array.isArray(zeilen) ? zeilen : []).map((z) => { const w = _eigenerWert(angaben, z); return w === undefined ? z : w; });
}
// Opening lines: the full particulars of the person and, where the module names a field for them, of the persons who act, plus how several act
// together. A missing part drops out of the sentence; the placeholder stays only when nothing is there.
function _engineOpeningLines(name, rowId) {
  const def = _vorsorgeMotor(name);
  const t = _dokumentModulTexte(name);
  const own = _identitaetPersonalienSatz() || t.platzhalterPerson || '';
  const row = def.personsField ? _engineRow(name, rowId) : {};
  const persons = _pvRefmPersonalien(row[def.personsField]);
  const together = persons.length >= 2 ? (_eigenerWert(t.vertretung || {}, row[def.togetherField]) || '') : '';
  return _eingangsZeilen(t.eingang, { '{eigene}': own, '{bevollmaechtigte}': listedGroupsInDocument(persons) || t.platzhalterPerson || '' })
    .concat(together ? ['', together] : []).join('\n');
}
