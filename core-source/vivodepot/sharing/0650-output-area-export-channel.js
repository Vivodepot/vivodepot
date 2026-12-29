/* Ein Ausgabe-Modul auf dem Register `bereich` ist ein Exportweg seines Bereichs (15.12.2026): Datei, PDF des Bereichs und QR über
   denselben Weg wie jedes Format der Registry (flowFormatExport, `_ausgabeWahl`). Ein Standard mit Register wie jedes Format-Modul nur
   mit geprüfter Signatur oder ab Werk (U2-ADR-146 Nachtrag). */
function _ausgabeBereichExportKanal(modul, k) {
  if (formatStandardFremd(modul.standard) && !modulBelegGeprueft(modul) && !_abWerkGleich(modul)) return null;
  return {
    id: k.format, kategorie: 'sektor', sektor: k.bereich, label: k.label, nurExport: true, eingelassen: true,
    standard: modul.standard, mime: k.mime, endung: k.endung,
    baue: (opt) => bereichAusgabe(k, opt),
    kennungAngebote: () => ausgabeKennungAngebote(k), needsIdentity: k.needsIdentity,
    // Ein Plan (Seiten, Blatt, Träger) geht über seinen eigenen Weg: Wahlen, Code je Seite, PDF (18.12.2026).
    planAusgeben: k.seiten ? (opt) => flowPlanAusFormatModulAusgeben(k.format, opt) : undefined,
  };
}
function formatModulZuExportKanal(modul) {
  const g = formatModulPruefen(modul);
  if (g.gueltig && g.kanal.art === 'ausgabe' && g.kanal.register === 'bereich') return _ausgabeBereichExportKanal(modul, g.kanal);
  if (!g.gueltig || g.kanal.richtung !== 'export' || g.kanal.art === 'ausgabe' || g.kanal.art === 'ausgabewerte') return null;   // eine Ausgabe-Vorlage ist kein Bereichskanal, ein Modul nur mit Ausgabewerten auch nicht
  /* 22.12.2026: verworfene Pflichtfragen und Pflichtwerte der Stelle. Fehlt eine davon, entsteht keine Datei im Standard (sie wäre gegen
     das Schema ungültig), sondern Weg 2 mit PDF und Link (QR); der Satz nennt die Angabe in der Sprache des Depots. */
  const pflichtVerworfen = (g.verworfene || []).filter((v) => v && v.pflicht === true).map((v) => {
    const stelle = '#' + v.art + '.' + v.id + (v.art === 'antrag' ? '.frage' : '.beschriftung');
    const abZ = _formatKanalBeschriftet(modul, { label: '', zuordnung: [{ [v.art]: { id: v.id, frage: v.beschriftung, beschriftung: v.beschriftung } }] }).zuordnung[0];
    const b = abZ && abZ[v.art] ? (v.art === 'antrag' ? abZ[v.art].frage : abZ[v.art].beschriftung) : v.beschriftung;
    return { grund: 'pflicht-verworfen', ziel: v.ziel, beschriftung: b || v.beschriftung, stelle };
  });
  const k = _formatKanalBeschriftet(modul, g.kanal);   // Beschriftungen in der Sprache des Depots (22.12.2026)
  /* U2-ADR-257: der Schreiber wird HIER aufgelöst, aus dem Kern — das Modul hat nur den Namen
     genannt. Genau derselbe Schnitt wie beim Leser eine Funktion höher, und genau derselbe
     Grund: „ein Kanal ist BESCHREIBUNG, niemals Code." */
  const schreiber = schreiberAufloesen(k.schreiber);
  if (!schreiber) return null;          // ein Ausgabe-Kanal ohne Schreibart ist keiner
  /* U2-ADR-465: ein fremder Namensraum nur mit verifizierter Signatur — festgestellt von der Ladeprüfung bzw. dem Einlassweg
     (modulBelegGeprueft), oder für ein Modul, das nach Inhalt ab Werk ist. Nie aus einem Feld der Datei (Befund
     FORMAT-NAMENSRAUM-AUS-SELBSTAUSKUNFT, 05.10.2026: vorher genügte `ungeprueft: false` im Modul). Ein selbst angedocktes
     Modul, das XÖV, FIM oder XJustiz behauptet, bekommt keinen Kanal. */
  // U2-ADR-465 Nachtrag: eine fremde `schemaUri` behauptet ebenso einen fremden Standard — dieselbe Bedingung.
  // U2-ADR-465 Nachtrag (11.11.2026): ebenso ein fremder Namensraum an einem einzelnen Pfad.
  // U2-ADR-146 Nachtrag: `standard.register` ebenso. 09.12.2026: ein fremder `vct` (sd-jwt@1) behauptet einen fremden Credential-Typ, ebenso.
  if ((formatNamensraumFremd(k.namensraum) || formatNamensraumFremd(k.vct) || formatSchemaUriFremd(k.schemaUri) || (k.namensraeume || []).some((e) => formatNamensraumFremd(e.uri)) || formatStandardFremd(k.standard)) && !modulBelegGeprueft(modul) && !_abWerkGleich(modul)) return null;
  // U2-ADR-482: eine `codeliste`-Zeile bildet den gespeicherten Code ab (`ausRohwert`), über dieselbe Abbildung wie die PID.
  const codelisteZeile = (z) => ({ feld: z.feld, ziel: z.ziel, ausRohwert: true,
    transform: typeof z.codeliste === 'string' ? (roh) => formatRechtsraumForm((z.bereich || k.sektor) + '.' + z.feld, roh, z.codeliste)   // Nachtrag 02.12.2026 (K8)
      : _rechtsraumCodefeldAbbildung((z.bereich || k.sektor) + '.' + z.feld).fuer });
  const mapping = k.zuordnung.filter(z => z.feld).map(z => (z.codeliste ? codelisteZeile(z)
                                                   : z.alsListe ? { feld: z.feld, ziel: z.ziel, transform: _formatAlsListe }
                                                   : { feld: z.feld, ziel: z.ziel }));
  const mehrereBereiche = k.zuordnung.some(z => z.bereich || z.werte || z.teil || z.anhang || z.vertreter || z.abgeleitet || z.antrag || z.uebergabe || z.leer || z.liste || Object.prototype.hasOwnProperty.call(z, 'fest')
    || z.wenn || (_formatPfadTeile(z.ziel) || []).some((t) => _formatStufe(t).index !== null)   // Nachtrag 02.12.2026 (K10)
    || !!_listenSelektorZerlegen(z.feld));   // Nachtrag 02.12.2026: ein Listen-Unterfeld liest nur der Weg der Zuordnungsfolge
  // U2-ADR-465: Rohwert statt Beschriftung, wenn eine Werteabbildung oder ein Datumsteil verlangt ist.
  const umformung = (z) => {
    if (!z.werte && !z.teil) return z.alsListe ? _formatAlsListe : null;
    const bereich = z.bereich || k.sektor;
    return () => {
      const roh = feldRohwert(bereich, z.feld);
      // Nachtrag 02.12.2026 (K10): eine Mehrfachauswahl trägt eine Liste von Rohwerten; jeder geht einzeln durch `werte`.
      if (Array.isArray(roh) && z.werte) {
        const liste = roh.map((r) => (Object.prototype.hasOwnProperty.call(z.werte, String(r)) ? z.werte[String(r)] : undefined));
        return liste.length && liste.every((w) => w !== undefined) ? liste : undefined;
      }
      const w = z.teil ? _eigenerWert(FORMAT_TEILE, z.teil)(roh)
        : (Object.prototype.hasOwnProperty.call(z.werte, String(roh)) ? z.werte[String(roh)] : undefined);
      return (w !== undefined && z.alsListe) ? [w] : w;
    };
  };
  /* Was nicht abgebildet werden konnte, wird BENANNT statt geraten (U2-ADR-465, U2-ADR-150): ein vorhandener Rohwert ohne
     Eintrag in `werte` bzw. ohne den verlangten Datumsteil. Der Aufrufer zeigt es an (`optionen._unabgebildet`). */
  const unabgebildetMelden = (z, opt) => {
    if (!(z.werte || z.teil) || !opt || !Array.isArray(opt._unabgebildet)) return;
    const roh = feldRohwert(z.bereich || k.sektor, z.feld);
    if (roh === undefined || roh === null || roh === '') return;
    opt._unabgebildet.push({ bereich: z.bereich || k.sektor, feld: z.feld, ziel: z.ziel });
  };
  // U2-ADR-465 Nachtrag: die Rollen der Anhänge, für die Wahl beim Export (Reihenfolge der Zuordnung).
  // Nachtrag 02.12.2026 (K9): eine Rolle einmal, auch mit mehreren Angaben; eine eigene Rolle (das PDF des Antrags) wählt die Person nicht.
  const anhaenge = k.zuordnung.filter((z, i, alle) => z.anhang && !anhangRolle(z.anhang).eigen && alle.findIndex((y) => y.anhang === z.anhang) === i)
    .map((z) => ({ rolle: z.anhang, pflicht: k.zuordnung.some((y) => y.anhang === z.anhang && y.pflicht) }));
  /* U2-ADR-465 Nachtrag (04.11.2026): die Fragen für den Schritt „Angaben für diesen Antrag“, in der Folge der Zuordnung. */
  const antragsfragen = k.zuordnung.filter((z, i, alle) => z.antrag && alle.findIndex((y) => y.antrag && y.antrag.id === z.antrag.id) === i).map((z) => {
    const a = { id: z.antrag.id, frage: z.antrag.frage, typ: z.antrag.typ, pflicht: z.antrag.pflicht };
    if (z.antrag.werte && _FORMAT_ANTRAG_MIT_WERTEN.indexOf(z.antrag.typ) >= 0) a.werte = Object.assign({}, z.antrag.werte);   // Codes an ja/nein bleiben in der Datei
    return a;
  });
  /* Nachtrag 02.12.2026: die Werte der Stelle für denselben Schritt, in der Folge der Zuordnung. */
  const uebergabeFelder = k.zuordnung.filter((z, i, alle) => z.uebergabe && alle.findIndex((y) => y.uebergabe && y.uebergabe.id === z.uebergabe.id) === i).map((z) => {
    const u = { id: z.uebergabe.id, beschriftung: z.uebergabe.beschriftung, typ: z.uebergabe.typ, pflicht: z.uebergabe.pflicht };
    if (z.uebergabe.werte) u.werte = Object.assign({}, z.uebergabe.werte);
    return u;
  });
  /* U2-ADR-465 Nachtrag (05.11.2026): die Felder, die leer bleiben und bei der Stelle ausgefüllt werden — für den Hinweis im Schritt. */
  const leerFelder = k.zuordnung.filter((z) => z.leer).map((z) => ({ beschriftung: z.leer.beschriftung }));
  return {
    id: k.format, kategorie: 'sektor', sektor: k.sektor, label: k.label,
    nurExport: true, eingelassen: true, rechtsraum: k.rechtsraum,   // U2-ADR-255
    schemaUri: k.schemaUri,   // U2-ADR-465 Nachtrag: nur die Angabe, nie aufgelöst
    standard: k.standard,   // U2-ADR-146 Nachtrag: nur die Angabe
    anhaenge,
    antragPdf: k.zuordnung.some((z) => z.anhang && anhangRolle(z.anhang).eigen),   // Nachtrag 02.12.2026 (K9)
    beilagen: k.zuordnung.some((z) => z.anhang && z.angabe === 'beilage'),   // Nachtrag 02.12.2026: Datei und Beilagen als Bündel
    antragsfragen,
    uebergabeFelder,
    vorpruefung: !!k.pruefung || !!k.ausgabewerte,   // U2-ADR-465 Nachtrag (W6): der Kanal trägt Regeln für die Vorprüfung vor dem Speichern; auch Zeichensatz und Grenzen
    leerFelder,
    inhaltAnsicht: true,         // U2-ADR-465 Nachtrag (W6b): vor dem Speichern „Was diese Datei enthält“, aus `_herkunft`
    // Vorschläge aus dem Depot für die ja/nein-Fragen mit `vorschlag` (`undefined`, wo das Depot nichts sagt). Rein, speichert nichts.
    antragVorschlaege: (opt) => {
      const v = {};
      for (const z of k.zuordnung) if (z.antrag && z.antrag.vorschlag) v[z.antrag.id] = formatAbleitungRechnen(z.antrag.vorschlag, opt);
      // Nachtrag 02.12.2026 (K10): die Vorbelegung einer Auswahl, durch denselben einen Filter wie jedes Feld (sensibel nur mit Freigabe).
      for (const z of k.zuordnung) {
        const vb = z.antrag && z.antrag.vorbelegung;
        if (!vb || Object.prototype.hasOwnProperty.call(v, z.antrag.id)) continue;
        const roh = feldRohwert(vb.bereich, vb.feld);
        const code = (typeof roh === 'string' || typeof roh === 'number') && Object.prototype.hasOwnProperty.call(vb.werte, String(roh)) ? vb.werte[String(roh)] : undefined;
        if (code === undefined) continue;
        const durch = baueAusMapping(vb.bereich, [{ feld: vb.feld, ziel: 'w', ausRohwert: true, transform: () => code }], opt);
        if (durch.w !== undefined) v[z.antrag.id] = durch.w;
      }
      return v;
    },
    // W2: ein Vertreter-Feld liest Personalien am Filter `nurKennungen` vorbei — eine Antwort-Zieldatei nimmt so ein Modul nicht.
    vertreter: k.zuordnung.some((z) => z.vertreter),
    // U2-ADR-257: `mime`/`endung` folgen dem Schreiber statt fest JSON zu behaupten. Ohne
    // `schreiber` ist das derselbe Wert wie vorher — `json@1` trägt application/json + json.
    mime: schreiber.mime, endung: schreiber.endung,
    // sd-jwt@1 (09.12.2026): der Kanal liefert das Credential-Objekt; die kompakte Form schreibt formatAusgabeErzeugen beim Speichern.
    kompakt: schreiber.kompakt === true,
    dateibasis: _fileBasePrefix() + k.format.replace(/[^A-Za-z0-9_-]/g, '_'),
    baue: (opt) => {
      let claims;
      /* U2-ADR-465 Nachtrag: zuerst die Anhänge. Trägt einer nicht (Pflicht-Anhang ungewählt, Entwurf statt Urschrift …),
         entsteht KEINE Datei — `null`, die Gründe in `optionen._anhangGruende`. Kein stiller Platzhalter im Element. */
      const aw = k.zuordnung.some((z) => z.anhang) ? formatAnhaengeAufloesen(k.zuordnung, opt) : { jeRolle: {}, gruende: [] };
      let vertreter = null;
      const nachweis = Object.keys(aw.jeRolle).find((r) => anhangRolle(r).vertretung);
      if (k.zuordnung.some((z) => z.vertreter) && nachweis) {
        const v = formatVertreterAufloesen(!!(opt && opt.sensibel));
        if (v.grund) aw.gruende.push({ rolle: nachweis, grund: v.grund });
        else vertreter = v.person;
      }
      if (aw.gruende.length) {
        if (opt && Array.isArray(opt._anhangGruende)) opt._anhangGruende.push(...aw.gruende);
        return null;
      }
      /* U2-ADR-465 Nachtrag (04.11.2026): die Antworten dieses Antrags. Fehlt eine Pflichtantwort oder passt eine Antwort nicht
         zum Typ, entsteht keine Datei — die Gründe in `optionen._antragGruende`. Nichts davon geht ins Depot. */
      const antworten = Object.create(null);
      const antragGruende = [];
      const gegeben = (opt && opt.antrag && typeof opt.antrag === 'object') ? opt.antrag : {};
      for (const z of k.zuordnung) {
        if (!z.antrag || Object.prototype.hasOwnProperty.call(antworten, z.antrag.id) || antragGruende.some((g) => g.antrag === z.antrag.id)) continue;
        const roh = _eigenerWert(gegeben, z.antrag.id);
        const w = formatAntragAntwortPruefen(z.antrag, roh);
        if (w !== undefined) antworten[z.antrag.id] = w;
        else if (roh !== undefined && roh !== null && roh !== '') antragGruende.push({ antrag: z.antrag.id, grund: 'antrag-ungueltig' });
        else if (z.antrag.pflicht) antragGruende.push({ antrag: z.antrag.id, grund: 'antrag-fehlt' });
      }
      // Nachtrag 02.12.2026: die Werte der Stelle aus der Übergabe, dieselbe Form der Gründe.
      const uebergaben = Object.create(null);
      const uebergeben = (opt && opt.uebergabe && typeof opt.uebergabe === 'object') ? opt.uebergabe : {};
      for (const z of k.zuordnung) {
        if (!z.uebergabe || Object.prototype.hasOwnProperty.call(uebergaben, z.uebergabe.id) || antragGruende.some((g) => g.uebergabe === z.uebergabe.id)) continue;
        const roh = _eigenerWert(uebergeben, z.uebergabe.id);
        const w = formatUebergabeWertPruefen(z.uebergabe, roh);
        if (w !== undefined) uebergaben[z.uebergabe.id] = w;
        else if (roh !== undefined && roh !== null && roh !== '') antragGruende.push({ uebergabe: z.uebergabe.id, grund: 'uebergabe-ungueltig' });
        else if (z.uebergabe.pflicht) antragGruende.push({ uebergabe: z.uebergabe.id, grund: 'uebergabe-fehlt' });
      }
      for (const v of pflichtVerworfen) antragGruende.push({ grund: v.grund, beschriftung: v.beschriftung });
      /* Nachtrag 05.11.2026: ein leeres Feld nur, wenn die Person den Hinweis gesehen hat (`leerGesehen`) — nie still leer. */
      if (leerFelder.length && !(opt && opt.leerGesehen === true)) for (const f of leerFelder) antragGruende.push({ leer: f.beschriftung, grund: 'leer-ungesehen' });
      /* Nachtrag 02.12.2026 (PDF und QR auch ohne die Datei im Standard): fehlt etwas, entsteht keine Datei. Fragt der Aufrufer nach
         dem Inhalt (`_herkunft`), wird er trotzdem gesammelt, damit PDF und Link zeigen können, was vorliegt. */
      const ohneDatei = antragGruende.length > 0;
      if (ohneDatei) {
        if (opt && Array.isArray(opt._antragGruende)) opt._antragGruende.push(...antragGruende);
        if (!(opt && Array.isArray(opt._herkunft))) return null;
      }
      /* U2-ADR-465 Nachtrag (W6b): fragt der Aufrufer mit `_herkunft: []`, entsteht je geschriebenem Ziel eine Zeile
         { ziel, name, art, quelle, wert } — genau dort, wo der Wert in die Datei geht; was der Filter zurückhält, hat keine. */
      const inhaltZeilen = (opt && Array.isArray(opt._herkunft)) ? [] : null;
      const namen = new Map((k.pruefung || []).map((e) => [e.ziel, e.name]));
      const herkunftName = (z, bereich, feld) => namen.get(z.ziel)
        || (z.antrag && z.antrag.frage)
        || (z.uebergabe && z.uebergabe.beschriftung)
        || (feld && (_feldDef(bereich, feld) || {}).label)
        || z.ziel;
      let stumm = false;   // Nachtrag 02.12.2026 (K10): der erste Gang (Vorlage) schreibt keine Herkunftszeilen
      const schreiben = (z, art, quelle, w, anzeige, ziel) => {
        _formatPfadSchreiben(claims, ziel || z.ziel, w);
        if (inhaltZeilen && !stumm) {
          const feld = art === 'depot' ? z.feld : (art === 'abgeleitet' ? z.abgeleitet.feld : null);
          const bereich = art === 'depot' ? (z.bereich || k.sektor) : (art === 'abgeleitet' ? (z.abgeleitet.bereich || k.sektor) : null);
          const zz = ziel || z.ziel;   // die innere Form einer benannten Gruppe zeigt die Zeile ohne ihre Kennung (`name\u0001g[3]` → `name[3]`)
          inhaltZeilen.push({ ziel: Array.isArray(zz) ? zz.map((t) => String(t).replace(/\u0001[a-z0-9]*/, '')) : zz,
            name: String(herkunftName(z, bereich, feld)), art, quelle, wert: anzeige !== undefined ? anzeige : w });
        }
      };
      if (!mehrereBereiche) {
        claims = baueAusMapping(k.sektor, mapping, opt);
        if (inhaltZeilen) for (const z of k.zuordnung) {
          const w = z.feld ? _formatPfadLesen(claims, z.ziel) : undefined;
          if (w !== undefined) inhaltZeilen.push({ ziel: z.ziel, name: String(herkunftName(z, k.sektor, z.feld)), art: 'depot', quelle: k.sektor + '.' + z.feld, wert: w });
        }
      } else {
        /* U2-ADR-465: in der Reihenfolge der Zuordnung (ein XSD verlangt seine Elementfolge), jedes Feld durch denselben
           einen Filter (`baueAusMapping`: sensibel, verifiziert-stämmig) — kein zweiter Weg an ihm vorbei. */
        /* Nachtrag 02.12.2026 (K10): erst der Wert je Zuordnung (`wertVon`), dann das Schreiben an einem Ziel. So schreibt ein
           Wert an `name[*]` in jede Wiederholung (eine Liste je Wert eine), und eine Zuordnung mit `wenn` liest die Vorlage. */
        const optStumm = (opt && typeof opt === 'object')
          ? Object.assign({}, opt, { _uuids: opt._uuids || (opt._uuids = Object.create(null)), _herkunft: undefined, _unabgebildet: undefined, _zurueck: undefined, _antragPdfVorlauf: true })
          : opt;
        const melden = (e) => { if (!stumm && opt && Array.isArray(opt._unabgebildet)) opt._unabgebildet.push(e); };
        const wertVon = (z) => {
          const o = stumm ? optStumm : opt;
          if (Object.prototype.hasOwnProperty.call(z, 'fest')) return { art: 'fest', quelle: '', w: z.fest };
          // Beim Anhang steht in der Zeile nur der Dateiname, nie der Inhalt.
          if (z.anhang) {
            const a = aw.jeRolle[z.anhang];
            if (!a || z.angabe === 'beilage') return undefined;   // eine Beilage steht neben der Datei, nicht in ihr
            const w = !z.angabe || z.angabe === 'inhalt' ? a.b64 : z.angabe === 'mime' ? a.mime : a.dateiname;
            if (w === undefined || w === null || w === '') return undefined;
            return { art: 'anhang', quelle: z.anhang, w, anzeige: (!z.angabe || z.angabe === 'inhalt') ? String((a.datei && (a.datei.dateiname || a.datei.beschriftung)) || a.dateiname || z.anhang) : undefined };
          }
          if (z.vertreter) {
            const w = vertreter && (typeof vertreter[z.vertreter] === 'string') ? vertreter[z.vertreter].trim() : '';
            return w ? { art: 'vertreter', quelle: z.vertreter, w } : undefined;
          }
          if (z.leer) return { art: 'leer', quelle: '', w: '' };
          if (z.antrag) {
            if (!Object.prototype.hasOwnProperty.call(antworten, z.antrag.id)) return undefined;
            const a = antworten[z.antrag.id];
            return { art: 'antrag', quelle: z.antrag.id, w: (z.antrag.typ === 'janein' && z.antrag.werte) ? (a ? z.antrag.werte.ja : z.antrag.werte.nein) : a };
          }
          if (z.uebergabe) return Object.prototype.hasOwnProperty.call(uebergaben, z.uebergabe.id) ? { art: 'uebergabe', quelle: z.uebergabe.id, w: uebergaben[z.uebergabe.id] } : undefined;
          if (z.abgeleitet) {
            let w = formatAbleitungRechnen(z.abgeleitet, o);
            if (typeof w === 'boolean' && z.abgeleitet.werte) w = w ? z.abgeleitet.werte.ja : z.abgeleitet.werte.nein;
            if (w !== undefined) return { art: 'abgeleitet', quelle: (z.abgeleitet.bereich || k.sektor) + '.' + z.abgeleitet.feld, w };
            melden({ bereich: z.abgeleitet.bereich, feld: z.abgeleitet.feld, ziel: z.ziel });
            return undefined;
          }
          // Das Feld geht durch denselben einen Filter (`baueAusMapping`), an einem neutralen Ziel; geschrieben wird danach.
          const tf = umformung(z);
          const einzeln = baueAusMapping(z.bereich || k.sektor, [z.codeliste ? codelisteZeile(Object.assign({}, z, { ziel: 'w' })) : tf ? { feld: z.feld, ziel: 'w', transform: tf, listenwerte: true } : { feld: z.feld, ziel: 'w', listenwerte: true }], o);
          let w = einzeln.w;
          // Nachtrag 02.12.2026: nur die Zeilen, deren Wert die Kennungsform des Rechtsraum-Moduls trägt (Muster und Prüfziffer), in ihrer Form.
          if (w !== undefined && z.zeilen) {
            const form = rechtsraumKennungsform(z.zeilen.kennungsform);
            const treffer = (Array.isArray(w) ? w : [w]).map((x) => kennungsformNormal(form, String(x))).filter((x, i, alle) => x !== null && alle.indexOf(x) === i);   // dieselbe Kennung einmal
            w = !treffer.length ? undefined : Array.isArray(w) ? treffer : treffer[0];
          }
          if (w !== undefined) return { art: 'depot', quelle: (z.bereich || k.sektor) + '.' + z.feld, w };
          if (Object.keys(einzeln).length && !stumm) unabgebildetMelden(z, opt);   // das Feld kam durch den Filter, sein Wert nicht durch die Abbildung
          return undefined;
        };
        // Listenzuordnung (05.12.2026): je Zeile ein Objekt, angehängt an das, was unter demselben Ziel schon steht.
        const listeSchreiben = (z) => {
          const lb = z.bereich || k.sektor;
          const zeilen = _formatListenZeilen(lb, z, stumm ? optStumm : opt);
          if (!zeilen.length) return;
          const bisher = _formatPfadLesen(claims, z.ziel);
          _formatPfadSchreiben(claims, z.ziel, (Array.isArray(bisher) ? bisher : []).concat(zeilen));
          if (inhaltZeilen && !stumm) {
            const ufs = (_listenFeldDef(lb, z.liste) || {}).unterFelder || [];
            zeilen.forEach((o, i) => { for (const n of Object.keys(o)) {
              const uf = ufs.find((u) => u && u.id === z.zeile[n]);
              inhaltZeilen.push({ ziel: z.ziel + '.' + (i + 1) + '.' + n, name: feldAusgabeBeschriftung(uf) || n, art: 'depot', quelle: lb + '.' + z.liste + '.' + z.zeile[n], wert: o[n] });
            } });
          }
        };
        const setzen = (z, ziel, e, w) => {
          if (e.art === 'leer') { _formatPfadSchreiben(claims, ziel, ''); return; }
          schreiben(z, e.art, e.quelle, w, w === e.w ? e.anzeige : undefined, ziel);
        };
        /* Ein Wert der Person (Depot, Antwort, Angabe der Stelle, Vertretung) an `[*]` ist eine Liste, auch als einzelner Wert: er gibt
           eine Wiederholung und geht nie verloren, weil sonst keine da ist. Ein fester oder abgeleiteter Wert füllt die vorhandenen. */
        const jeWert = (e) => (Array.isArray(e.w) ? e.w : (_FORMAT_WERTE_DER_PERSON.indexOf(e.art) >= 0 ? [e.w] : null));
        // Nachtrag 02.12.2026: eine Kennung (`uuid`) an `[*]` bekommt je Wiederholung einen eigenen Wert; alles andere bleibt derselbe.
        const jeWiederholung = (z, e, i) => ((z.abgeleitet && z.abgeleitet.regel === 'uuid') ? formatAbleitungRechnen(z.abgeleitet, stumm ? optStumm : opt, _formatSternGruppen(z.ziel)[0] + '#' + i) : e.w);
        const zInnen = k.zuordnung.map(_formatGruppeInnen);   // benannte Gruppen: eigene Wiederholungen während des Baus
        const zweiGaenge = zInnen.some((z) => z.wenn || _formatPfadMitStern(z.ziel));
        let vorlage = null;
        if (zweiGaenge) {
          /* Gang 1: die Vorlage, alles ohne `wenn`, ohne Meldungen und ohne Herkunftszeilen. Eine Liste an `[*]` steht schon darin
             (sie bestimmt die Zahl der Wiederholungen), ebenso ein Wert der Person; ein fester oder abgeleiteter Wert an `[*]` noch nicht. */
          stumm = true;
          claims = {};
          for (const z of zInnen) {
            if (z.wenn) continue;
            if (z.liste) { listeSchreiben(z); continue; }
            const e = wertVon(z);
            if (!e) continue;
            if (!_formatPfadMitStern(z.ziel)) setzen(z, z.ziel, e, e.w);
            else if (jeWert(e)) jeWert(e).forEach((w, j) => setzen(z, _formatSternSetzen(z.ziel, j + 1), e, w));
          }
          vorlage = claims;
          stumm = false;
        }
        claims = {};
        for (const z of zInnen) {
          if (z.liste) { listeSchreiben(z); continue; }
          const e = wertVon(z);
          if (!e) continue;
          if (!_formatPfadMitStern(z.ziel)) { if (_formatWennErfuellt(z.wenn, vorlage, null)) setzen(z, z.ziel, e, e.w); continue; }
          if (jeWert(e)) {
            jeWert(e).forEach((w, j) => { if (_formatWennErfuellt(z.wenn, vorlage, j + 1)) setzen(z, _formatSternSetzen(z.ziel, j + 1), e, w); });
            continue;
          }
          const anzahl = Math.max(_formatSternAnzahl(vorlage, z.ziel), _formatSternAnzahl(claims, z.ziel));
          for (let i = 1; i <= anzahl; i++) if (_formatWennErfuellt(z.wenn, vorlage, i)) setzen(z, _formatSternSetzen(z.ziel, i), e, jeWiederholung(z, e, i));
        }
        _formatLeereWiederholungenEntfernen(claims);
        _formatGruppenZusammenfuehren(claims);
      }
      // 17.12.2026: Zeichensatz und Grenzen des Moduls, vor dem Umschlag (der übernimmt die Werte nur flach).
      const awFehler = k.ausgabewerte ? _formatAusgabewerteAnwenden(claims, k.ausgabewerte) : [];
      // U2-ADR-465: `wurzel` über den `#name`-Weg des Schreibers, sonst der Umschlag aus `quelle` wie bisher.
      const wert = k.wurzel ? Object.assign({ '#name': k.wurzel }, claims) : (k.quelle ? _formatUnterPfad(k.quelle, claims) : claims);
      // U2-ADR-465: der Namensraum des Moduls als Standard-Namensraum der Wurzel (qualifizierte Elemente ohne Präfix).
      if (k.namensraum && wert && typeof wert === 'object') {
        const wurzelObjekt = k.wurzel ? wert : (k.quelle ? wert[Object.keys(wert)[0]] : null);
        if (wurzelObjekt && typeof wurzelObjekt === 'object' && !Array.isArray(wurzelObjekt)) wurzelObjekt['@xmlns'] = k.namensraum;
      }
      // U2-ADR-465 Nachtrag (11.11.2026): `namensraeume` verlangt `wurzel`, `wert` ist also das Wurzelobjekt.
      for (const e of (k.namensraeume || [])) {
        const teile = _formatPfadTeile(e.pfad);
        _xmlNamensraumAmPfad(wert, teile[0], teile.slice(1), e.uri);
      }
      // U2-ADR-465 Nachtrag (W6): die Vorprüfung am Wertebaum, den der Schreiber gleich schreibt; das Ergebnis liest der Aufrufer.
      if (k.pruefung && opt && Object.prototype.hasOwnProperty.call(opt, '_vorpruefung')) opt._vorpruefung = formatVorpruefung(claims, k.pruefung);
      /* 17.12.2026: Zeichensatz und Grenzen des Moduls. Ein Fehler steht in der Vorprüfung (nichts wird gespeichert, die Liste nennt
         das Feld); fragt der Aufrufer nicht danach, entsteht keine Datei — nie eine mit Zeichen außerhalb des Zeichensatzes. */
      if (awFehler.length) {
        if (!(opt && Object.prototype.hasOwnProperty.call(opt, '_vorpruefung'))) return null;
        const vp = opt._vorpruefung || { fehler: [], nichtVorgeprueft: [] };
        for (const f of awFehler) if (!vp.fehler.some((e) => e.ziel === f.ziel && e.grund === f.grund)) vp.fehler.push(f);
        opt._vorpruefung = vp;
      }
      /* Nachtrag 02.12.2026: Beilagen. Die Kennung steht in der fertigen Datei am Pfad der Zuordnung; fehlt sie oder taugt sie nicht
         als Name, entsteht keine Datei (Grund `anhang-beilage-ohne-kennung`), denn die Stelle fände die Beilage sonst nicht. */
      const beilagen = [];
      for (const z of k.zuordnung) {
        if (!z.anhang || z.angabe !== 'beilage' || !aw.jeRolle[z.anhang]) continue;
        let id = _formatPfadLesen(claims, z.ziel);
        if (id && typeof id === 'object' && !Array.isArray(id)) id = id['#text'];
        const a = aw.jeRolle[z.anhang];
        if (typeof id !== 'string' || !_FORMAT_BEILAGE_KENNUNG.test(id)) {
          if (!(opt && opt._antragPdfVorlauf)) { if (opt && Array.isArray(opt._anhangGruende)) opt._anhangGruende.push({ rolle: z.anhang, grund: 'anhang-beilage-ohne-kennung' }); return null; }
          continue;
        }
        beilagen.push({ id, rolle: z.anhang, dateiname: a.dateiname, mime: a.mime, b64: a.b64 });
        if (inhaltZeilen) inhaltZeilen.push({ ziel: z.ziel, name: String(herkunftName(z, null, null)), art: 'anhang', quelle: z.anhang, wert: String(a.dateiname || z.anhang) });
      }
      if (opt && Array.isArray(opt._beilagen)) opt._beilagen.push(...beilagen);
      if (inhaltZeilen) opt._herkunft.push(...inhaltZeilen);
      if (ohneDatei) return null;   // der Inhalt ist gesammelt, die Datei entsteht nicht
            // csv@1: die Spaltenfolge ist die Folge der Zuordnung, auch für Ziele ohne Wert (eine Zeile, feste Spalten).
      // vcard@4/ical@1 (05.12.2026): die Beschriftung je Ziel (SUMMARY ohne eigenen Titel), die Formatkennung (UID) und der
      // Sammler für das, was die Schreibart nicht abbilden konnte (eine Karte ohne FN, ein Termin ohne Datum).
      const namenJeZiel = {};
      for (const z of k.zuordnung) {
        if (z.liste) namenJeZiel[z.ziel] = String(((_listenFeldDef(z.bereich || k.sektor, z.liste) || {}).label) || z.ziel);
        else namenJeZiel[z.ziel] = String(herkunftName(z, z.bereich || k.sektor, z.feld));
      }
      let text = schreiber.schreib(wert, { spalten: k.zuordnung.map((z) => z.ziel), namen: namenJeZiel, format: k.format, vct: k.vct,
        unabgebildet: (opt && Array.isArray(opt._unabgebildet)) ? opt._unabgebildet : null });
      // U2-ADR-465: der Hinweis des Moduls als Kommentar unmittelbar nach der XML-Deklaration, vor der Wurzel.
      // Ersetzung als Funktion: ein Hinweis mit „$'“, „$&“ oder „$1“ bleibt wörtlich (Gutachten v1070, V-05 Nebenbefund). Die Form
      // prüft der Einlass (_FORMAT_HINWEIS_FORM, U2-ADR-465 Punkt 9: abgewiesen, nicht umgeschrieben).
      if (k.hinweis && typeof text === 'string') text = text.replace(/^(<\?xml[^>]*\?>\n)/, (_, kopf) => kopf + '<!-- ' + k.hinweis + ' -->\n');
      /* ZUSICHERUNG, NICHT ABLAUF: `kanalGrund` hat beim Andocken schon abgewiesen, was hier
         scheitern könnte (bei `xml@1` die fehlende Wurzel). Bliebe je eine Lücke, ist ein
         sichtbarer Fehlschlag die richtige Antwort — eine Datei mit falschem Inhalt sähe für
         die Bürgerin wie ein gelungener Export aus, und genau das ist der Schaden. */
      // Ein `kompakt`-Schreiber (sd-jwt@1) liefert das Credential-Objekt, jeder andere Text.
      const traegt = schreiber.kompakt === true ? !!(text && typeof text === 'object' && !Array.isArray(text)) : typeof text === 'string';
      if (!traegt) throw new Error('format-schreiber-ohne-ergebnis: ' + k.format + ' / ' + k.schreiber);
      return text;
    },
  };
}

/* Aktualisieren-statt-Einfrieren, wörtlich wie bei Textsatz und Rechtsraum: ein Modul
   desselben Formats ersetzt den Bestand NUR bei höherer `moduleVersion`. Rein. */
function formatModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => _formatModulGleicheStelle(m, neu));
}
// Dasselbe Format in derselben Richtung (ohne Angabe: Einlesen).
function _formatModulGleicheStelle(a, b) {
  return !!a && !!b && a.format === b.format && (a.richtung || 'import') === (b.richtung || 'import');
}

/* Die eingelassenen Kanäle eines Depots, gebaut. Reihenfolge: der eingebaute Satz ZUERST —
   `importFormatErkennen` nimmt den ersten Treffer, und ein eingelassenes Modul darf einen
   eingebauten Kanal nicht verdrängen (die Kennung ist ohnehin reserviert, die Reihenfolge
   sichert den Fall, in dem zwei Erkenner dieselbe Datei beanspruchen). */
/* Die Format-Module ab Werk mit Zuordnung (Region AB_WERK_FORMATMODUL_QUELLEN, U2-ADR-530), ungeprüft; geprüft wird beim Bau des Kanals
   wie bei jedem Format-Modul. Ein Modul ohne `zuordnung` (Messreihe, Teil `ausgabe` auf einem anderen Register) hat seinen eigenen Weg
   (messreiheKanaele, ausgabeKanal) und kommt hier nicht in die Liste der Import- und Exportformate. Ein Ausgabe-Modul auf dem Register
   `bereich` (18.12.2026) ist ein Exportweg seines Bereichs wie ein eingelassenes (_ausgabeBereichExportKanal); ab Werk steht es darum in
   der Liste der Exportformate, für jedes solche Modul. Probe: tests/format-modul-ab-werk-bereich.test.js. */
function _formatModuleAbWerk(richtung) {
  let liste = [];
  try { liste = Array.isArray(AB_WERK_FORMATMODUL_QUELLEN) ? AB_WERK_FORMATMODUL_QUELLEN : []; } catch (_) { return []; }
  return liste.filter((m) => m && typeof m === 'object' && (m.richtung || 'import') === richtung
    && (Array.isArray(m.zuordnung) || (richtung === 'export' && m.ausgabe && typeof m.ausgabe === 'object' && m.ausgabe.register === 'bereich')));
}
function _formatModuleAusDepot(ziel, richtung) {
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  const eigene = _depotModuleWirksam((d && Array.isArray(d.formatModule)) ? d.formatModule : [], 'formatModule');
  // Rangfolge wie bei jedem Ab-Werk-Modul: trägt das Depot ein Modul für dasselbe Format und dieselbe Richtung, gilt das eigene.
  const liste = eigene.concat(_formatModuleAbWerk(richtung === 'export' ? 'export' : 'import').filter((m) => !eigene.some((e) => _formatModulGleicheStelle(e, m))));
  const out = [];
  for (const m of liste) {
    const k = (richtung === 'export') ? formatModulZuExportKanal(m) : formatModulZuImportKanal(m);
    if (k) out.push(k);
  }
  return out;
}
function alleImportFormate(ziel) { return formatListe('import').concat(_formatModuleAusDepot(ziel, 'import')); }
function alleExportFormate(ziel) { return formatListe('export').concat(_formatModuleAusDepot(ziel, 'export')); }
/* The import format of the factory with a role: 'whole-depot' (the full depot), 'earlier-app' (the file of an earlier app), 'template-certificate' (the
   signed certificate of a template), 'agreement-condition' (the condition of an agreement that travels with an extract; the core also writes it). The module says it (`role` of its import), the kernel never asks for the name of a format. No module or
   two with the same role: no format. A format from a depot has no role. Test: tests/format-roles.test.js. */
function importFormatWithRole(role) {
  const list = formatListe('import').filter((f) => f.role === role);
  return list.length === 1 ? list[0] : undefined;
}
function _importFormatHasRole(id, role) { const f = importFormatWithRole(role); return !!f && f.id === formatKennungLesen(id); }
function importFormatFuerId(id, ziel) {
  id = formatKennungLesen(id);
  if (Object.prototype.hasOwnProperty.call(IMPORT_FORMAT_BY_ID, id)) return IMPORT_FORMAT_BY_ID[id];
  return _formatModuleAusDepot(ziel, 'import').find(f => f.id === id) || undefined;
}
function exportFormatFuerId(id, ziel) {
  id = formatKennungLesen(id);
  if (Object.prototype.hasOwnProperty.call(EXPORT_FORMAT_BY_ID, id)) return EXPORT_FORMAT_BY_ID[id];
  return _formatModuleAusDepot(ziel, 'export').find(f => f.id === id) || undefined;
}
