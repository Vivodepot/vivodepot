
/* ══ EMPFÄNGERKREISE — die Bausteine des Zuschnitts (U2-ADR-156) ══════════════════════
   Entschieden am 20.08.2026 („Die Bauform der Empfängerkreise"), gebaut am 21.08.

   EIN KREIS IST EIN EMPFÄNGER, KEIN ANLASS. Ein Mensch oder eine Gruppe mit EINEM
   Passwort, dauerhaft demselben. Der Einwand, der das festgelegt hat: „dann bräuchte
   Tante Renate 3 PW und die Tochter 12". Die Anlässe sind der ZUSCHNITT, nicht das
   Schloss — fertige Bausteine, aus denen die Bürgerin zusammenstellt.

   DER UMFANG JE BAUSTEIN IST DER HEUTIGE BLATTSCHNITT der fünf Angehörigen-Blätter, wie
   der Auftrag es verlangt — also die Blätter und NICHT `_ANG_CACHE_ERLAUBT`.
   GEMESSEN, damit die Differenz niemandem in den Rücken fällt: Der Blattschnitt trägt 80
   Tripel, die Cache-Liste 75; die Cache-Liste ist eine echte Teilmenge. Die fünf
   zusätzlichen stehen ALLE auf dem Pflege-Blatt und sind Vor-/Nachname, Geburtsdatum und
   die Krankenversicherung — genau das, was eine Heimaufnahme braucht. Ein Empfänger mit
   dem Pflege-Baustein sieht sie, eine Vertrauensperson über den alten Cache-Weg nicht.

   DAS FÜNFTE BLATT (`meine_menschen`) IST KEIN EIGENER BAUSTEIN. Sein einziger Eintrag
   (`meine-menschen|menschen`) steht bereits auf allen vier übrigen Blättern; ein fünfter
   Baustein wäre ein Häkchen ohne Zuwachs.

   DER ERBFALL IST AB WERK WEIT, die übrigen sind ab Werk eng. Die Asymmetrie trägt es:
   bei einem lebenden Menschen ist Zuviel der schlimmere Fehler — die Bürgerin lebt, sie
   hätte gefragt werden können. Im Todesfall ist Zuwenig der schlimmere, und er ist
   endgültig.

   WAS „WEIT" HEISST, und das ist die folgenreiche Lesart dieses Blocks: alle Bereichsfelder
   mit Wert, alle Situationsfelder, Menschen, Institutionen, Dokumente und Mappe — und
   AUSDRÜCKLICH OHNE den Sensibel-Filter, der die engen Bausteine bindet. Ein als sensibel
   markiertes Konto ist im Erbfall genau das Feld, dessen Fehlen niemand mehr nachfragen
   kann. Die Bürgerin macht den Baustein über AUSNAHMEN enger, nicht über die Markierung.

   WAS NIE IN EINEN EMPFÄNGER-AUSSCHNITT GEHT, steht in `EMPFAENGER_NIE` — eine WEISSE
   Liste hätte diese Sperre nicht gebraucht, aber der weite Baustein braucht sie: Ohne sie
   trüge die Datei einer Tante die Liste ALLER Empfängerkreise und damit, wer sonst noch
   etwas bekommt. */
/* DIE BAUSTEINE KOMMEN AUS DEN VORLAGEN (ANG1 Stufe f): jedes Blatt erklärt seinen Empfängerkreis selbst
   (`blatt.baustein = { id, label, hint, weit }`), das Gerüst hält nur diesen Mechanismus. Die vier ab Werk
   (notfall, pflege, bestattung, erbe) stehen in der Vorlage des Produkts; gespeicherte Kreise verweisen
   weiter über die Baustein-ID. Gleiche ID in zwei Vorlagen: die erste gewinnt, wie bei den Blättern. */
function empfaengerBausteineAlle() {
  const raus = [];
  const gesehen = Object.create(null);
  for (const s of angehoerigenSituationenAlle()) {
    const b = s.baustein;
    if (!b || gesehen[b.id]) continue;
    gesehen[b.id] = true;
    raus.push(Object.freeze({ id: b.id, blatt: s.id, weit: b.weit === true, label: b.label, hint: b.hint || '', ungeprueft: s.ungeprueft === true, abWerk: s.abWerk === true }));
  }
  // Jeder Bereich des Produkts ist ein Baustein (23.09.2026): das Fach trägt dann genau dessen Werte und Dokumente. In jedem Depot gleich —
  // abgeleitet aus bereicheAlle(), keine eigene Liste; die Probe dazu: tests/empfaenger-bereichsbausteine.test.js.
  for (const s of bereicheAlle()) {
    const id = 'bereich:' + s.id;
    if (gesehen[id]) continue;
    gesehen[id] = true;
    raus.push(Object.freeze({ id, bereich: s.id, weit: false, label: s.label, hint: '', ungeprueft: false }));
  }
  // Ein aufgelöster Bereich (BEREICHE_AUFGELOEST) bleibt ein Baustein, damit ein Kreis ihn mit seinem Namen behält. Er gibt nur die
  // Stellen frei, an die seine Werte zogen (`kreis.umzugFreigabe`, geschrieben vom Feld-Umzug); in einem neuen Kreis steht er nicht.
  for (const b of BEREICHE_AUFGELOEST) {
    const id = 'bereich:' + b;
    if (gesehen[id]) continue;
    gesehen[id] = true;
    raus.push(Object.freeze({ id, bereich: b, aufgeloest: true, weit: false, label: _dissolvedAreaName(b), hint: '', ungeprueft: false }));
  }
  return raus;
}
// The name of a dissolved area: the module `bereich-ablauf` names the text (`dissolvedAreas`).
function _dissolvedAreaName(id) {
  const area = _eigenerWert(_BEREICH_ABLAUF.dissolvedAreas || {}, id);
  return (area && _eigenerWert(STRINGS, area.satz)) || '';
}
function _empfaengerBausteinById(id) {
  return empfaengerBausteineAlle().find((b) => b.id === id);
}

/* ══ SENSIBEL-FILTER FÜR ENGE BAUSTEINE (Befund SENSIBEL-FILTER-BEREICHSBAUSTEIN, HOCH, 07.10.2026) ══════════════
   U2-ADR-156 §3: der Sensibel-Filter bindet die engen Bausteine eines Fachs. Die Bereichs-Bausteine (seit 23.09.2026)
   sind eng, gaben aber jedes Bereichsfeld frei, auch als sensibel markierte — in eine Datei in fremder Hand. Jetzt läuft
   JEDER enge Baustein durch den Filter, auch einer, den ein Modul künftig mitbringt. Ausgenommen sind allein die
   Ab-Werk-Blätter unten: dort ist die Aufnahme ins Blatt die Vertrauensgrenze (U2-ADR-128 Zug 2, U2-ADR-435), die Halterin
   gibt ihren Inhalt bewusst mit. Die Liste ist eine Positivliste mit Deckel 3; jede weitere Ausnahme ist eine Lockerung
   und braucht ein Wort der Gegenlesung. Sie befreit nur vom Sensibel-Filter, von keiner anderen Schutzregel der Fächer
   (EMPFAENGER_NIE, Ausnahmen je Feld, die situationslokalen Felder bleiben gefiltert).
   Freigeben kann die Halterin ein Feld wie überall: über die Markierung selbst (`data.sensibelFelder[…] = false`).
   Wächter: tests/empfaenger-sensibel-filter.test.js. */
// Die Liste steht im Modul card-recipient-sheet; der Grund je Eintrag ist eine Kennung, ausgeschrieben steht er im Nachtrag zu
// U2-ADR-156 §3. Die Kennung allein genügt nicht (BLATT-KENNUNG-HEBT-SENSIBEL-FILTER, 22.12.2026): Die Ausnahme gilt nur für ein Blatt, das
// selbst ab Werk ist (`abWerk` aus dem Register, nie aus dem Modul). Für ein signiertes fremdes Blatt mit derselben Kennung gilt der Filter,
// auch wenn es ein Blatt ab Werk ersetzt. Probe: tests/blatt-kennung-sensibel-filter.test.js.
function empfaengerSensibelFilterGilt(baustein) {
  if (!baustein || baustein.weit) return false;          // weit heisst weit (U2-ADR-156 §3)
  if (baustein.bereich) return true;                     // ein Bereich ist nie eine kuratierte Liste
  return !(baustein.abWerk === true && EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER.some((e) => e.kennung === baustein.id));
}
// Ein Sektorwert ohne seine sensiblen Teile: das ganze Feld, oder bei einer Liste die sensiblen Unterfelder jeder Zeile.
// Dieselbe EINE Prüfung wie jeder Ausgabeweg (`feldIstSensibel`), mit den Markierungen des Inhalts, der geschrieben wird —
// auch für ein angedocktes Feld (Definition aus `feldDefinitionen`). Ohne Definition entscheidet allein eine Markierung der
// Halterin, wie in den Formatwegen (`feldIstSensibel(undefined)` ist false).
// `freigaben`: die Freigaben DIESES Kreises (`kreis.freigaben`, Adressen wie `kreis.ausnahmen`; ein Unterfeld über den Selektor mit `*`
// als Art), oder `true` für „alles, was die Person nicht selbst zurückgenommen hat“ (das Angebot im Kreis-Dialog, `kreisSchutzAngebot`).
// Die Freigabe des Kreises gilt nur für seine Datei; die Markierung im Depot bleibt, eine eigene Rücknahme der Person gilt weiter.
function _empfaengerSektorWertOhneSensibel(sek, feldId, roh, quelle, freigaben) {
  const kreisFrei = (adresse) => freigaben === true || (freigaben instanceof Set && freigaben.has(sek + '.' + adresse));
  let def = feldDefFuer(sek, feldId);
  if (!def) {
    const ang = ((quelle && Array.isArray(quelle.feldDefinitionen)) ? quelle.feldDefinitionen : [])
      .find((x) => x && x.sektorId === sek && x.feldId === feldId);
    if (ang) { try { def = _templateDefAlsFeld(ang); } catch (e) { def = null; } }
    if (!def) def = umzugQuelleDef(sek, feldId, quelle);
  }
  const feldKreisFrei = kreisFrei(feldId) && !angabeZurueckgenommen(sek, feldId, quelle);
  if (feldIstSensibel(def || { id: feldId }, sek, quelle) && !feldKreisFrei) return undefined;
  if (!def) return tiefKopie(roh);
  const kopie = tiefKopie(roh);
  if (def.typ === 'liste' && Array.isArray(def.unterFelder) && Array.isArray(kopie)) {
    // AUSGABE-LISTE-UNTERFELDER, Teil C (07.11.2026): die Freigabe eines von sich aus geschützten Listenfelds trägt seine Unterfelder
    // auch in die Kreis-Datei; eine eigene Entscheidung am Unterfeld gilt weiter. Was zurückbleibt, nennt der Dialog vor dem Senden
    // (`empfaengerUnterfelderZurueck`), die Datei nicht. Dasselbe gilt für die Freigabe des Kreises am Feld.
    const feldFreigabe = feldFreigabeTraegtUnterfelder(def, sek, quelle) || (feldKreisFrei && feldIstSensibel(def));
    for (const [i, zeile] of kopie.entries()) {
      if (!zeile || typeof zeile !== 'object') continue;
      // Erst entscheiden, dann streichen (19.10.2026): die Entscheidung am Unterfeld hängt an der Instrument-Art der Zeile.
      const ufFrei = (u) => !instrumentKindUnknown(feldId) && kreisFrei(LISTEN_UNTERFELD_PRAEFIX + feldId + ':*:' + u.id) && !unterfeldZurueckgenommen(sek, feldId, zeile, u.id, quelle);
      for (const uf of def.unterFelder.filter((u) => Object.prototype.hasOwnProperty.call(zeile, u.id) && unterfeldAusgabeSensibel(sek, feldId, zeile, u, feldFreigabe, quelle) && !ufFrei(u))) {
        delete zeile[uf.id];
      }
      _cutOpensNoFilter(roh[i], zeile);
    }
  }
  return kopie;
}

/* Die harte Sperre. Sie ist KEINE Bequemlichkeit gegenüber einer weissen Liste, sondern
   die Bedingung dafür, dass es einen weiten Baustein überhaupt geben darf. Jeder Eintrag
   hier ist ein Schlüssel, dessen Anwesenheit in einer fremden Datei etwas über DRITTE
   sagt oder die Krypto-Verwaltung des Ankers betrifft. Der Wächter dazu:
   die Zuschnitt-Probe der Empfängerkreise. */
const EMPFAENGER_NIE = Object.freeze(new Set([
  'empfaengerkreise',            // WER SONST NOCH ETWAS BEKOMMT — der wichtigste Eintrag dieser Liste
  /* `angehoerigenCache` stand hier bis zum 21.08.2026 (F5 Zug 2, mit dem Feld entfallen). Eine
     Sperre für einen Schlüssel, den `leeresDepot()` nicht mehr kennt, ist keine Lücke — aber ein
     toter Eintrag, und die Liste lebt davon, dass jeder Eintrag etwas bedeutet. */
  'angehoerigen_passwort_ort',   // wo deren Passwort physisch liegt
  'verwalteteDepots',            // versiegelte Sub-Depots Dritter (Kinder, Betreute)
  'delegationsGeschichte',
  'uebergabeProtokoll',          // an wen die Bürgerin sonst etwas gegeben hat
  'anfragen', 'zusammenstellungen',
  'posteingang',                 // eingelesene Dateien vor der Zuordnung (U2-ADR-529) — gehen nie an einen Empfänger
  'messwerte',                   // Messreihe eines Geräts (Schema 110): an andere geht sie als FHIR, PDF oder QR, nicht im Ausschnitt eines Kreises
  'bevollmaechtigte', 'todUebergangsWege', 'ankerWechselEmpfehlung',
  'verwaltungsTyp', 'verselbststaendigungMoeglich',
  /* Die vier Ganz-Objekt-Register: sie bilden FELD → Angabe über ALLE Felder ab. Ein
     Empfänger, der sie bekäme, läse aus den Schlüsseln die Namen der Felder, die er
     gerade NICHT bekommen hat. Der Preis ist benannt und nicht klein: kein Stempel, kein
     Gültigkeitsdatum, keine Sensibel-Markierung auf dem Ausschnitt. */
  'urheberschaft', 'feldGueltigkeit', 'feldGueltigkeitGerettet', 'sensibelFelder',
  'bereicheVerwaist', 'feldDefinitionenVerwaist', 'bereicheVerwaistIdentitaet', // U2-ADR-187: dieselbe Sperre wie die Werte, die sie benennt
  '_letzterAnlass', '_wiedereinstiegHinweisGezeigt',
  ANTWORT_SEED_FELD,             // Wagen V2a: Krypto-Material des Ankers (Schlüssel je Stelle), nie in einer fremden Datei
]));

// Die Tripel eines Bausteins — dieselbe Quelle, aus der die Blätter gezeichnet werden.
function empfaengerBausteinTripel(bausteinId) {
  const b = _empfaengerBausteinById(bausteinId);
  if (!b) return [];
  const blatt = _angSituationById(b.blatt);
  if (!blatt) return [];
  const raus = [];
  for (const bl of (blatt.bloecke || [])) {
    for (const e of (bl.eintraege || [])) {
      if (!e || !e.quelle || typeof e.feld !== 'string') continue;
      raus.push(Object.assign({ quelle: e.quelle, feld: e.feld }, Array.isArray(e.arten) ? { arten: e.arten } : {}));
    }
  }
  return raus;
}
/* The rows of a list whose kind a sheet names (`arten`, 25.12.2026, finding KREIS-TESTAMENT-OHNE-NENNUNG). Without `kinds` every row. A row whose kind
   is not known does not count. Probe: tests/kreis-arten-je-blatt.test.js. */
function _rowsOfKinds(rows, kinds) {
  if (!kinds) return rows;
  return Array.isArray(rows) ? rows.filter((z) => kinds.includes(instrumentTypeOf(z))) : [];
}

/* DOKUMENTE IM BEREICHSTEIL (21.10.2026, Befund DOKUMENTE-NICHT-IM-BEREICHSTEIL, Nachtrag zu U2-ADR-156): ein Bereich trägt
   auch seine Dokumente — jeden Mappe-Eintrag mit diesem `bereich` und jeden Dokument-Datensatz mit dieser `sektorId`, dazu
   die Datei, auf die ein solcher Datensatz verweist (`mappeRef`). Derselbe Sensibel-Filter wie für die Felder: ein als
   sensibel markierter Eintrag bleibt beim engen Baustein zurück. Ein Eintrag in „allgemein“ gehört keinem Bereich und geht
   nur mit dem weiten Baustein. Der QR-Weg (`ohneDateien`) trägt weder Dateien noch Datensätze: ein Code fasst keine Datei.
   Gelesen werden nur Mappe und Dokumente des Depots, nie die der Mitschrift — darum eine eigene Funktion neben
   empfaengerZuschnittModell, die die Mitschrift liest. Ob ein Eintrag mitgeht (`offen`), entscheidet der Zuschnitt dort. Probe: tests/empfaenger-bereich-dokumente.test.js. */
function empfaengerBereichsDokumente(quelle, ohne, umzugIds, freiIds) {
  const mappe = (quelle && Array.isArray(quelle.mappe)) ? quelle.mappe : [];
  const dokumente = (quelle && Array.isArray(quelle.dokumente)) ? quelle.dokumente : [];
  const mappeIds = new Set();
  const dokumentIds = new Set();
  return {
    sammeln(bereich, offen) {
      // Aufgelöster Bereich (BEREICHE_AUFGELOEST): nur die Einträge aus `umzugIds`, gleich in welchem Bereich sie heute stehen.
      const ids = BEREICHE_AUFGELOEST.indexOf(bereich) >= 0 ? (umzugIds || new Set()) : null;
      // `ohne` (Kreis des Zielbereichs, U2-ADR-517): was er vor dem Feld-Umzug nicht sah, sieht er danach nicht (`id:<id>`).
      // `freiIds` (kreis.freigaben, `id:<id>`): die Person hat eine zurückgehaltene Datei für diesen Kreis selbst freigegeben.
      const frei = (id) => !!(freiIds && freiIds.has('id:' + id));
      const zurueck = (id) => !!(ohne && ohne.has('id:' + id)) && !frei(id);
      const passt = (eintragBereich, id) => ids ? ids.has(id) : (eintragBereich === bereich && !zurueck(id));
      // Ein Dokument zu einer Datei folgt der Datei: entsteht der Datensatz erst nach dem Umzug (dokumenteVerwaisteAufnehmen),
      // trägt er eine neue id, die Datei aber ihre alte; gilt sie als gezogen, gilt es auch das Dokument.
      const dateiId = (doc) => (doc.mappeRef && typeof doc.mappeRef.ref === 'string') ? doc.mappeRef.ref : '';
      const passtDok = (doc) => ids ? (ids.has(doc.id) || (dateiId(doc) !== '' && ids.has(dateiId(doc))))
        : (passt(doc.sektorId, doc.id) && !(dateiId(doc) !== '' && zurueck(dateiId(doc))));
      for (const m of mappe) if (m && passt(m.bereich, m.id) && offen(m)) mappeIds.add(m.id);
      for (const doc of dokumente) {
        if (!doc || !passtDok(doc) || !offen(doc)) continue;
        dokumentIds.add(doc.id);
        const datei = doc.mappeRef && mappe.find((m) => m && m.id === doc.mappeRef.ref);
        if (datei && offen(datei)) mappeIds.add(datei.id);
      }
    },
    eintragen(subset) {
      if (mappeIds.size) subset.mappe = mappe.filter((m) => m && mappeIds.has(m.id)).map(tiefKopie);
      if (dokumentIds.size) subset.dokumente = dokumente.filter((x) => x && dokumentIds.has(x.id)).map(tiefKopie);
    },
  };
}
// Ein QR-Code fasst keine Datei: weder Mappe noch Dokument-Datensätze, auch keine über ein Verweisfeld nachgezogene — und
// keine Ablageorte, die ohne ihre Dokumente stünden (Gegenlesung 07.11.2026, Dokument als Gegenstand).
function empfaengerOhneDateien(subset) { delete subset.mappe; delete subset.dokumente; delete subset.dokumentOrte; }

/* FREIGABE IN DER DATEI (31.10.2026, Befund UX-NOTFALLPAKET-OHNE-MEDIKAMENTE, HOCH): der Kern legte die geschützten Angaben eines
   Ab-Werk-Blatts in die Datei der Angehörigen, gab aber die Entscheidung nicht mit (`sensibelFelder` steht in EMPFAENGER_NIE). Die
   Lese-App fiel auf das Flag des Schemas zurück und zeigte Allergien und Medikamente als „hinterlegt“. Jetzt trägt die Datei:
   - `empfaengerFreigabe`: die Adressen (`bereich.feld`, bei Unterfeldern der Selektor) der geschützten Angaben, die DIESE Datei
     enthält. Nur Adressen, nie Werte, nie das Register der Inhaberin. Was die Person selbst zurückgenommen hat, steht nicht darin.
     Nur Felder der Bereiche: ein situationseigenes Feld bleibt beim Empfänger, wie es war (A64, kein `sit:`-Namensraum).
   - `empfaengerZurueckgehalten`: die Adressen der gefüllten geschützten Angaben eines Ab-Werk-Blatts, die die Person für diesen
     Kreis abgewählt hat (`kreis.ausnahmen`). Nie eine Angabe, deren Dasein schon ihr Inhalt ist (feldDaseinIstInhalt).
   Beide Listen liegen in der verschlüsselten Nutzlast, nicht in den gebundenen Feldern (Antwort Krypto vom 30.10.2026). Die Lese-App
   zeigt eine Angabe nur mit Adresse UND Wert. Probe: tests/ux-notfallpaket-befund.test.js, Wächter: tests/empfaenger-freigabe-zuschnitt.test.js. */
// Eine Angabe, deren Dasein schon ihr Inhalt ist: eine Auswahl mit genau einem Wert (Schwangerschaft, Weglaufgefährdung: nur „ja“)
// und jedes Feld, das nur mit einer solchen Auswahl erscheint (Termin, Umstände). Abgeleitet aus dem Schema, keine Aufzählung:
// ein neues Feld dieser Art gilt ohne weiteres Zutun.
function feldDaseinIstInhalt(sek, feldId) {
  const einWert = (d) => !!(d && d.typ === 'auswahl' && Array.isArray(d.optionen) && d.optionen.length === 1);
  const def = feldDefFuer(sek, feldId);
  if (!def) return false;
  if (einWert(def)) return true;
  const bed = def.sichtbarWenn;
  return !!(bed && typeof bed.feld === 'string' && einWert(feldDefFuer(sek, bed.feld)));
}
function _empfaengerFreigabeEintragen(subset, quelle, bausteine, kreis) {
  const freigabe = new Set();
  // Eine Angabe, deren Dasein ihr Inhalt ist, steht in keiner der beiden Listen, auch wenn ihr Wert mitgeht (Antwort Krypto).
  const frei = (sek, def, feldId) => feldIstSensibel(def || { id: feldId }, sek, quelle) && !angabeZurueckgenommen(sek, feldId, quelle) && !feldDaseinIstInhalt(sek, feldId);
  for (const sek of Object.keys(subset.sektoren || {})) {
    for (const feld of Object.keys(subset.sektoren[sek] || {})) {
      const def = feldDefFuer(sek, feld) || umzugQuelleDef(sek, feld, quelle);
      if (frei(sek, def, feld)) freigabe.add(sek + '.' + feld);
      const zeilen = subset.sektoren[sek][feld];
      if (!def || def.typ !== 'liste' || !Array.isArray(def.unterFelder) || !Array.isArray(zeilen)) continue;
      if (instrumentKindUnknown(feld)) continue;   // an address without its kind releases nothing
      for (const zeile of zeilen) {
        if (!zeile || typeof zeile !== 'object') continue;
        const type = instrumentTypeOf(zeile), typWert = (typeof type === 'string' && type) || '*';
        for (const uf of def.unterFelder) {
          if (!Object.prototype.hasOwnProperty.call(zeile, uf.id)) continue;
          const adresse = LISTEN_UNTERFELD_PRAEFIX + feld + ':' + typWert + ':' + uf.id;
          if (unterfeldIstSensibel(sek, feld, zeile, uf, quelle) && !angabeZurueckgenommen(sek, adresse, quelle)) freigabe.add(sek + '.' + adresse);
        }
      }
    }
  }
  subset.empfaengerFreigabe = [...freigabe].sort();
  // Abgewählt wird nur, was ein Ab-Werk-Blatt ohne Sensibel-Filter führt: ein Bereichsbaustein filtert ohnehin.
  const blattFelder = new Map();   // address → kinds of row that the chosen sheets name, null for every row
  for (const id of bausteine) {
    const b = _empfaengerBausteinById(id);
    if (!b || b.weit || b.bereich || empfaengerSensibelFilterGilt(b)) continue;
    for (const e of empfaengerBausteinTripel(id)) if (!e.quelle.startsWith('sit:')) {
      const adresse = e.quelle + '.' + e.feld, before = blattFelder.get(adresse);
      blattFelder.set(adresse, (before === null || !e.arten) ? null : (before || []).concat(e.arten));
    }
  }
  const zurueck = [];
  for (const adresse of ((kreis && Array.isArray(kreis.ausnahmen)) ? kreis.ausnahmen : [])) {
    if (typeof adresse !== 'string' || !blattFelder.has(adresse)) continue;
    const i = adresse.indexOf('.');
    const sek = adresse.slice(0, i), feld = adresse.slice(i + 1);
    if (subset.sektoren[sek] && Object.prototype.hasOwnProperty.call(subset.sektoren[sek], feld)) continue;
    if (feldDaseinIstInhalt(sek, feld)) continue;
    const def = feldDefFuer(sek, feld);
    if (!feldEingetragen(def, _rowsOfKinds(feldRohwert(sek, feld, undefined, quelle), blattFelder.get(adresse)))) continue;
    if (!feldIstSensibel(def || { id: feld }, sek, quelle)) continue;
    zurueck.push(adresse);
  }
  if (zurueck.length) subset.empfaengerZurueckgehalten = zurueck.sort();
}

/* UMZUG-FREIGABE-PROTOTYP (HOCH, Selbst-Einlass, 05.12.2026): Bereich, Situation und Feld eines Zuschnitts kommen teils aus
   dem Depot (`kreis.umzugFreigabe`), also aus einer Datei. Ein Name aus `Object.prototype` (`__proto__`, `constructor` …) oder
   `prototype` fand mit `X[id] || (X[id] = {})` ein GEERBTES Objekt vor; der Wert aus der Datei landete im Prototyp aller Objekte.
   Ein solcher Name wird nie Schlüssel eines Zuschnitts. */
function _zuschnittSchluesselErlaubt(n) {
  return typeof n === 'string' && n !== '' && n !== 'prototype' && !(n in Object.prototype);
}
/* Die Definition eines Bereichs auf das gekürzt, was Name und Anzeige der Angaben im Ausschnitt brauchen: nur Abschnitte und Felder mit einem
   Eintrag, je Liste nur die Unterfelder mit einem Eintrag, je Auswahl nur die gewählten Optionen, keine Erklärtexte. Ein Feld, das der
   Ausschnitt nicht trägt, wird auch nicht benannt. Für die QR-Übergabe (23.12.2026), mit eigener Probe. */
const _NAMEN_FELD_SCHLUESSEL = Object.freeze(['id', 'typ', 'label', 'einheit', 'sensibel']);
function _bereichNurNamen(def, daten) {
  const feld = (f, werte) => {
    const raus = {};
    for (const k of _NAMEN_FELD_SCHLUESSEL) if (typeof f[k] !== 'undefined') raus[k] = f[k];
    const text = JSON.stringify(werte);
    if (Array.isArray(f.optionen)) raus.optionen = tiefKopie(f.optionen.filter((o) => text.includes(JSON.stringify(Object(o) === o ? o.wert : o))));
    if (Array.isArray(f.unterFelder)) {
      const spalte = (u) => werte.flat().filter((z) => z && Object.prototype.hasOwnProperty.call(z, u.id)).map((z) => z[u.id]);
      raus.unterFelder = f.unterFelder.filter((u) => u && spalte(u).length).map((u) => feld(u, spalte(u)));
    }
    return raus;
  };
  const da = (f) => f && Object.prototype.hasOwnProperty.call(daten, f.id);
  return { label: def.label, sektionen: (Array.isArray(def.sektionen) ? def.sektionen : [])
    .map((s) => ({ id: s.id, label: s.label, felder: (Array.isArray(s.felder) ? s.felder : []).filter(da).map((f) => feld(f, [daten[f.id]])) }))
    .filter((s) => s.felder.length) };
}
/* Der Zuschnitt eines Kreises als DATEN-Objekt — nicht als Feldliste. Der Grund steht in
   der Vorab-Messung vom 21.08. (A414): Der gebaute Lesepfad nimmt `umschlagTabelle[0]`
   unbedingt, und eine Einheit ist das kleinste, was ein Umschlag tragen kann. Ein
   Empfänger bekommt darum seine EIGENE, zugeschnittene Datei — und die entsteht am
   billigsten, indem ein gepruntes `data` durch denselben Schreibweg geht wie das Depot
   selbst. Am Feld genau, ohne dass ein zweiter Schnitt-Begriff entsteht. */
// `codes` führt je einmal ausgefülltem Feld einen Eintrag, auch ohne Kodierung: seine Namen sagen, was es im Depot gibt. Eine Ausgabe trägt darum
// nur die Einträge der Felder, deren Wert sie selbst trägt. Probe: tests/weitergabe-nur-gewaehltes.test.js ([Kodierung]).
function _codesFuerAusgabe(codes, ausgabe) {
  const raus = {};
  for (const b of Object.keys(codes || {})) {
    const ort = b.startsWith('sit:') ? (ausgabe.situationen || {})[b.slice(4)] : (ausgabe.sektoren || {})[b];
    for (const f of Object.keys(codes[b] || {})) {
      if (!_zuschnittSchluesselErlaubt(b) || !_zuschnittSchluesselErlaubt(f)) continue;
      if (ort && Object.prototype.hasOwnProperty.call(ort, f)) (raus[b] || (raus[b] = {}))[f] = tiefKopie(codes[b][f]);
    }
  }
  return raus;
}
/* A person of the register for a narrow part (circle, compartment, view for relatives): without the sensitive subfields, read from the
   definition as in the PDF (`_personZeilen`). What the person has released goes along. Probe: tests/person-sensibles-im-ausschnitt.test.js. */
function _personWithoutSensitive(person, source) {
  const m = tiefKopie(person), area = bereichMitRolle('personenListe'), free = feldFreigabeTraegtUnterfelder(MENSCHEN_REGISTER_FELD, area, source);
  for (const sub of m ? MENSCHEN_REGISTER_FELD.unterFelder : []) {
    if (feldEingetragen(sub, m[sub.id]) && unterfeldAusgabeSensibel(area, MENSCHEN_REGISTER_FELD.id, m, sub, free, source)) delete m[sub.id];
  }
  return m;
}
/* What a narrow part leaves out at the very end: an entry of which an entered detail stays back and nothing entered is left. Its presence and the number of
   rows would tell of it. Compared are the row in the depot (behind its gate) and the row in the part, paired by the id; a row without an id stays, and so
   does one in which nothing was ever entered. A list without a row left is missing, and so is an area without a field left. A person of the register
   stays while something else in the part names it. Last step, because following a reference would bring the row back and "Privat" in place of a name is an
   entered detail. Only measurements for the person before sending ask for every row (`allRows`). A missing row never counts as removed when two versions
   are merged. Probes: tests/empty-rows-record-and-circle.test.js ([Leere Zeile · Kreis]), tests/fassungen-eintraege-zusammenfuehren.test.js. */
function _withoutEmptiedParts(subset, source) {
  const entered = (subs, row) => {
    if (subs) return subs.some((u) => row[u.id] != null && feldEingetragen(u, row[u.id]));
    const { id, ...rest } = row;
    return Object.values(rest).some((v) => feldEingetragen(undefined, v));
  };
  const left = (subs, rows, whole) => {
    const held = new Set((Array.isArray(whole) ? whole : []).filter((row) => row && row.id && entered(subs, row)).map((row) => row.id));
    return rows.filter((row) => !(row && held.has(row.id) && !entered(subs, row)));
  };
  for (const [area, fields] of Object.entries(subset.sektoren)) {
    for (const [field, rows] of Object.entries(fields)) {
      if (!Array.isArray(rows)) continue;
      const def = feldDefFuer(area, field) || umzugQuelleDef(area, field, source);
      const kept = left(def && def.unterFelder, rows, _wertNachTor(area, field, feldRohwert(area, field, undefined, source), source));
      if (kept.length === rows.length) continue;
      if (kept.length) fields[field] = kept; else delete fields[field];
      if (!Object.keys(fields).length) delete subset.sektoren[area];
    }
  }
  // A person carries details that the form does not show: here every detail but the id counts.
  const people = subset.menschen || [], named = left(undefined, people, source && source.menschen);
  if (named.length < people.length) {
    const rest = JSON.stringify(Object.assign({}, subset, { menschen: named }));
    subset.menschen = people.filter((m) => named.includes(m) || rest.includes(JSON.stringify(m.id)));
  }
  return subset;
}
/* The same for the records of documents: a record the app creates for an entry (from the catalogue, a proposal, an event, a module) names its kind, its row and
   its dates. `held` is what the depot holds at the places of the record, `there` what the part carries of it. Where a place is entered in the depot and
   missing here, the record stays out. With a file that comes along, a name of one's own, an address or a party it stays, without place, kind, name from the
   catalogue, dates and events. While the entry is still there, the record carries no kind, date or event that the entry does not show here. A
   dismissed proposal says that something was entered: it stays out. A record whose places are empty in the depot stays as it is; so does the owner's
   depot. An event at a flat field has no row: the fields the event module names for the kind are places too. While a date of the entry stays back, only a date
   shown here goes along, since the record may carry an older one. Known limit: a catalogue name from a language no longer installed cannot be told from a
   name of one's own, and dropping the latter would lose more. Runs after _withoutEmptiedParts and before the lists are divided for a compartment. Test: tests/kreis-dokument-ohne-eintrag.test.js. */
function _flatEventFields() {
  return ereignisAchseFelderAlle().concat(_ereignisAlleEntitaetPersonFelder().map(_ereignisAchseEintragFuer).filter((e) => e && e.ausTemplate)).filter((e) => e && e.instrumentTyp && !e.unterFeldId);
}
function _documentPlaces(doc, subset, source, flat) {
  const special = _eigenerWert(_VORSORGE_ABLAUF.standardRows || {}, doc.typ);
  const rowOf = (kind) => (row) => !!row && !!kind && (special ? instrumentTypeOf(row) === special.instrument && _eigenerWert(row, _VORSORGE_ORTE.artFeld) === special.kind : instrumentTypeOf(row) === kind);
  const entered = (row) => { const { id, ...rest } = row || {}; return Object.values(rest).some((v) => feldEingetragen(undefined, v)); };
  const known = standardDokumenteFuer(doc.sektorId).find((k) => k && k.typ === doc.typ);
  const own = Array.isArray(doc.felder) ? doc.felder.filter(Boolean) : [];
  const refs = own.length ? own : ((known && known.felder) || [{ sektorId: _VORSORGE_ORTE.bereich, feldId: _VORSORGE_ORTE.liste }]);
  const places = refs.concat(flat.filter((e) => e.instrumentTyp === doc.typ)).map((ref) => {
    // A proposal also names a row by its kind, or a column of it.
    const id = String(ref.feldId), line = id.startsWith(INSTRUMENT_ZEILE_PRAEFIX) ? id.slice(INSTRUMENT_ZEILE_PRAEFIX.length) : null, column = _listenSelektorZerlegen(id), namesKind = !!(line || column);
    const area = ref.sektorId, field = line ? _VORSORGE_ORTE.liste : (column ? column.listeId : id), ofKind = rowOf(line || doc.typ), def = feldDefFuer(area, field), here = (subset.sektoren[area] || {})[field];
    const whole = _wertNachTor(area, field, feldRohwert(area, field, undefined, source), source);
    if (!Array.isArray(whole)) return { ref, filled: feldEingetragen(def, whole), missing: here === undefined, held: whole, there: here };
    // Without the row the kind says which one is meant, in a list without kinds any of them: every row that could be meant has to be here.
    const instruments = area === _VORSORGE_ORTE.bereich && field === _VORSORGE_ORTE.liste;
    const named = ref.zeilenId ? whole.filter((row) => row && row.id === ref.zeilenId) : [];
    const rows = (named.length ? named : (instruments ? whole.filter(ofKind) : whole)).filter(entered), ids = new Set(rows.map((row) => row.id));
    const left = (Array.isArray(here) ? here : []).filter((row) => row && ids.has(row.id));
    return { ref, filled: rows.length > 0, missing: left.length < rows.length, held: rows, there: left, namesKind, instruments, kindShown: left.some(ofKind) };
  }).filter((place) => place.filled);
  const lines = places.filter((place) => place.instruments);
  return { places, kindShown: !lines.length || lines.some((place) => place.kindShown) };
}
function _documentNameFromCatalogue(doc, source) {
  const known = standardDokumenteFuer(doc.sektorId).find((k) => k && k.typ === doc.typ), key = 'dokument.' + doc.typ + '.name', names = new Set(['', doc.typ, known && known.name]);
  for (const language of Object.values(_TEXTSATZ_MODUL_REGISTRY)) for (const texts of Object.values(language || {})) if (texts && texts[key]) names.add(texts[key]);
  for (const m of ((source && source.logikModule) || [])) if (m && 'modul:' + m.id === doc.typ) names.add(String(m.titel || '').trim());
  return names.has(String(doc.name || '').trim());
}
function _withoutDocumentsOfEmptiedParts(subset, source) {
  if (!Array.isArray(subset.dokumente)) return subset;
  const files = new Set((subset.mappe || []).map((m) => m && m.id)), dates = ['gueltigAb', 'ablaufDatum', 'aktualisiertAm'], flat = _flatEventFields();
  const days = (text) => text.match(/\b\d{4}-\d{2}-\d{2}/g) || [];
  const cut = (doc) => {
    if (!doc || doc.quelle === 'erkannt-abgelehnt') return null;
    const { places, kindShown } = _documentPlaces(doc, subset, source, flat), left = places.filter((place) => !place.missing);
    if (!places.length) return doc;
    const file = !!doc.mappeRef && files.has(doc.mappeRef.ref), name = _documentNameFromCatalogue(doc, source) ? '' : doc.name;
    if (!left.length || !kindShown) {
      if (!(file || name || doc.adresse || doc.partei)) return null;
      const felder = left.filter((place) => !place.namesKind && (doc.felder || []).includes(place.ref)).map((place) => place.ref);
      return { id: doc.id, typ: '', name, sektorId: doc.sektorId, felder, mappeRef: file ? doc.mappeRef : null, istStandard: false,
        quelle: ['import', 'migration'].includes(doc.quelle) ? doc.quelle : 'eigen', sensibel: doc.sensibel === true, adresse: doc.adresse || '', partei: doc.partei || '' };
    }
    const held = JSON.stringify(places.map((place) => place.held)), there = JSON.stringify(left.map((place) => place.there));
    if (held === there) return doc;
    const copy = Object.assign({}, doc), gone = places.filter((place) => place.missing).map((place) => place.ref);
    if (gone.length && Array.isArray(doc.felder)) copy.felder = doc.felder.filter((ref) => !gone.includes(ref));
    const shown = days(there);
    if (shown.length < days(held).length) for (const date of dates) if (doc[date] && !shown.includes(String(doc[date]).slice(0, 10))) copy[date] = null;
    if (copy.mappeRef && !file) copy.mappeRef = null;
    delete copy.ereignisAnlaesse;
    return copy;
  };
  subset.dokumente = subset.dokumente.map(cut).filter(Boolean);
  if (!subset.dokumente.length) delete subset.dokumente;
  return subset;
}
function empfaengerZuschnittModell(kreis, d, opt) {
  if (_auswahlSchichten.length) return ohneAuswahl(() => empfaengerZuschnittModell(kreis, d, opt));
  const quelle = d || data;
  const subset = { schemaVersion: (quelle && quelle.schemaVersion) || SCHEMA_VERSION_AKTUELL,
    sektoren: {}, situationen: {}, menschen: [] };
  const bausteine = (kreis && Array.isArray(kreis.bausteine)) ? kreis.bausteine : [];
  const ausnahmen = new Set((kreis && Array.isArray(kreis.ausnahmen)) ? kreis.ausnahmen : []);
  // Die Freigaben des Kreises für geschützte Angaben seiner Bereiche (14.11.2026); `opt.alleFreigeben` misst das Angebot des Dialogs.
  const kreisFreigaben = (opt && opt.alleFreigeben) ? true : new Set((kreis && Array.isArray(kreis.freigaben)) ? kreis.freigaben : []);
  const istWeit = bausteine.some(id => { const b = _empfaengerBausteinById(id); return !!(b && b.weit); });
  let ziehtMenschen = false;
  // A narrow part draws the register of people only while the person has not taken it back at its place; whom a field of her own names is drawn with that field
  // (verweisZieleNachziehen). The wide part below stays wide (U2-ADR-156 §3).
  const drawPeople = (area, fields) => { if ([].concat(fields).some((f) => !angabeZurueckgenommen(area, f, quelle))) ziehtMenschen = true; };

  const ausgenommen = (sek, feld) => ausnahmen.has(sek + '.' + feld);
  // Feld-Umzug aus einem aufgelösten Bereich (BEREICHE_AUFGELOEST): `bereichOhne` hält zurück, was ein Bereichsbaustein vorher nicht
  // sah; `umzugFreigabe` ist alles, was der aufgelöste Baustein noch freigibt. Einträge `id:<id>` sind Dokumente und Mappe-Dateien.
  const bereichOhne = new Set((kreis && Array.isArray(kreis.bereichOhne)) ? kreis.bereichOhne : []);
  const umzugFreigabe = (kreis && Array.isArray(kreis.umzugFreigabe)) ? kreis.umzugFreigabe.filter((a) => typeof a === 'string') : [];
  // Ein Wert, der mit `kreis: 'genau'` umzog und hier zurückgehalten wird, geht erst mit, wenn die Person ihn im Kreis selbst freigibt.
  const umzugSelbstFrei = (a) => (kreisFreigaben === true || kreisFreigaben.has(a))
    && FELD_UMZUEGE.some((u) => u.kreis === 'genau' && (u.nach === a || u.ausweich === a));
  // `mitRuecknahme`: ein Blatt ohne Sensibel-Filter (EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER) trägt trotzdem nichts, was die Person
  // zurückgenommen hat (RUECKNAHME-ANGEHOERIGE-UND-NOTFALLKARTE); der weite Baustein bleibt weit (U2-ADR-156 §3), trägt aber nur
  // geltende Werte: ein Feld hinter seinem Tor geht auf keinem Baustein hinaus (Nachtrag zu §3 vom 03.11.2026).
  // `kinds` (`arten` of the sheet): only rows of these kinds; the other rows stay as another part has given them. `given` keeps the rows of each list at
  // their place in the depot, because the filters below keep number and order.
  const given = new Map();
  const setSektor = (sek, feld, mitSensibelFilter, mitRuecknahme, kinds) => {
    if (!_zuschnittSchluesselErlaubt(sek) || !_zuschnittSchluesselErlaubt(feld)) return;
    if (ausgenommen(sek, feld)) return;
    // Erst das Tor, dann Rücknahme und Sensibel-Filter (`_wertNachTor`, Befund AUSGABE-VERBORGENE-WERTE): auch weit.
    const roh = _wertNachTor(sek, feld, feldRohwert(sek, feld, undefined, quelle), quelle);
    if (typeof roh === 'undefined') return;
    let wert = mitSensibelFilter ? _empfaengerSektorWertOhneSensibel(sek, feld, roh, quelle, kreisFreigaben)
      : (mitRuecknahme ? _wertOhneZurueckgenommene(sek, feld, roh, quelle) : tiefKopie(roh));
    if (typeof wert === 'undefined') return;
    const address = JSON.stringify([sek, feld]);
    if (kinds) {
      if (!Array.isArray(wert)) return;
      const before = given.get(address) || [];
      const rows = wert.map((row, i) => (kinds.includes(instrumentTypeOf(roh[i])) ? row : before[i]));
      given.set(address, rows);
      wert = rows.filter(Boolean);
      if (!wert.length) return;
    } else if (Array.isArray(wert)) given.set(address, wert.slice());
    (subset.sektoren[sek] || (subset.sektoren[sek] = {}))[feld] = wert;
  };
  /* "Explicitly none" goes along with exactly the fields the circle gets, under the same conditions as a value: not left out, not behind its gate, not
     taken back, not protected. Before, only the whole depot carried it, and the sheet of every circle said it for every area. */
  const setNone = (sek, feld, mitSensibelFilter, mitRuecknahme) => {
    const none = _explicitlyNoneEntry(quelle, sek, feld);
    if (!none || !_zuschnittSchluesselErlaubt(sek) || !_zuschnittSchluesselErlaubt(feld) || ausgenommen(sek, feld)) return;
    if (_wertNachTor(sek, feld, [], quelle) === undefined || (mitRuecknahme && angabeZurueckgenommen(sek, feld, quelle))) return;
    if (mitSensibelFilter && _empfaengerSektorWertOhneSensibel(sek, feld, [], quelle, kreisFreigaben) === undefined) return;
    const all = subset.ausdruecklichKeine || (subset.ausdruecklichKeine = {});
    (all[sek] || (all[sek] = {}))[feld] = tiefKopie(none);
  };
  // The fields of an area: end dates and "explicitly none" stand beside the area. Read from the area alone they were on the sheet and not in the file.
  const placesOf = () => ['sektoren', 'feldGueltigkeit', 'ausdruecklichKeine'].map((k) => (quelle && quelle[k]) || {});
  const fieldsOf = (area) => [...new Set(placesOf().flatMap((p) => Object.keys(p[area] || {})))];
  const setField = (sek, feld, ...how) => { setSektor(sek, feld, ...how); if (!how[2]) setNone(sek, feld, how[0], how[1]); };   // how[2]: only rows of one kind
  const setSituation = (sitId, feld, mitSensibelFilter) => {
    if (!_zuschnittSchluesselErlaubt(sitId) || !_zuschnittSchluesselErlaubt(feld)) return;
    if (ausgenommen('sit:' + sitId, feld)) return;
    // The value and its protection from the depot that is asked for, not from the open one (finding FACH-LIEST-SITUATIONEN-AUS-FALSCHEM-DEPOT,
    // 27.12.2026): saving in another depot emptied the compartment of the main one. Test: tests/fach-situationen-aus-dem-eigenen-depot.test.js.
    const { feld: def, roh } = crossRefFeldUndRoh('sit:' + sitId, feld, quelle);
    if (mitSensibelFilter && feldIstSensibel(def, 'sit:' + sitId, quelle)) return;
    if (typeof roh === 'undefined') return;
    (subset.situationen[sitId] || (subset.situationen[sitId] = {}))[feld] = tiefKopie(roh);
  };
  const bereichsDokumente = empfaengerBereichsDokumente(quelle, bereichOhne,
    new Set(umzugFreigabe.filter((a) => a.indexOf('id:') === 0).map((a) => a.slice(3))),
    new Set(((kreis && Array.isArray(kreis.freigaben)) ? kreis.freigaben : []).filter((a) => typeof a === 'string' && a.indexOf('id:') === 0)));   // DOKUMENTE IM BEREICHSTEIL, die Sammlung steht bei der Funktion

  for (const bausteinId of bausteine) {
    const baustein = _empfaengerBausteinById(bausteinId);
    if (!baustein) continue;                       // ein unbekannter Baustein gibt nichts frei
    if (baustein.aufgeloest) {
      const sensibelFilter = empfaengerSensibelFilterGilt(baustein);
      for (const a of umzugFreigabe) {
        const i = a.indexOf('.');
        if (a.indexOf('id:') !== 0 && i > 0) setSektor(a.slice(0, i), a.slice(i + 1), sensibelFilter);
      }
      // Weiter unten wie jeder Bereichsbaustein: der Bereich ist leer, die Dokumente kommen über `umzugFreigabe` (id:).
    }
    if (baustein.bereich && !baustein.aufgeloest && umzugFreigabe.length) {
      // `kreis: 'genau'` (16.12.2026): ein bestehender Bereich gibt dazu genau die Stellen frei, an die seine Werte zogen. Die Herkunft
      // steht in der Umzugstabelle des Moduls; fehlt der Eintrag dort, gibt der Baustein die Stelle nicht frei (enger, nie weiter).
      const sensibelFilter = empfaengerSensibelFilterGilt(baustein);
      for (const a of umzugFreigabe) {
        const i = a.indexOf('.');
        if (a.indexOf('id:') === 0 || i <= 0) continue;
        if (!FELD_UMZUEGE.some((u) => u.kreis === 'genau' && (u.nach === a || u.ausweich === a) && u.von.split('.')[0] === baustein.bereich)) continue;
        setSektor(a.slice(0, i), a.slice(i + 1), sensibelFilter);
      }
    }
    if (baustein.bereich) {
      // Ein Bereichsbaustein gibt jedes Feld frei, das HEUTE in diesem Bereich steht — der Zuschnitt folgt dem Inhalt,
      // ein beim Anlegen leerer Bereich trägt nach dem nächsten Schreiben, was dann darin steht. Personenlisten wie oben.
      for (const feld of fieldsOf(baustein.bereich)) {
        if (bereichOhne.has(baustein.bereich + '.' + feld) && !umzugSelbstFrei(baustein.bereich + '.' + feld)) continue;
        if (bereichFeldHatRolle(baustein.bereich, feld, 'personenListe')) { drawPeople(baustein.bereich, feld); continue; }
        setField(baustein.bereich, feld, empfaengerSensibelFilterGilt(baustein));
      }
      /* SUB-DEPOT-PERSONEN (25.09.2026): die Personenliste eines Bereichs ist seit U2-ADR-022 das Register
         data.menschen, kein Schlüssel im Sektor mehr — die Schleife oben fand sie darum nie, und „Meine Menschen"
         ging ohne seine Menschen hinaus. Der Bereich, der die Rolle trägt, gibt sein Register mit. */
      const peopleFields = baustein.aufgeloest ? null : bereichRolle(baustein.bereich, 'personenListe');
      if (peopleFields != null) drawPeople(baustein.bereich, peopleFields);
      const sensibelFilter = empfaengerSensibelFilterGilt(baustein);
      bereichsDokumente.sammeln(baustein.bereich, (e) => !(sensibelFilter && e.sensibel === true));
      continue;
    }
    for (const e of empfaengerBausteinTripel(bausteinId)) {
      if (bereichFeldHatRolle(e.quelle, e.feld, 'personenListe')) { drawPeople(e.quelle, e.feld); continue; }
      // Eine Instrument-Zeile ist ABGELEITET (U2-ADR-089 Block 2) — ohne ihre Quellfelder
      // rechnet der Empfänger die Ableitung auf einem leeren Subset und sieht nichts.
      if (e.feld.startsWith(INSTRUMENT_ZEILE_PRAEFIX)) {
        // The line answers whether there is a document of ONE kind: it brings the rows of this kind, not the whole list.
        const kind = e.feld.slice(INSTRUMENT_ZEILE_PRAEFIX.length);
        if (_CARD_PLACES.instrumente) for (const q of instrumentZeileQuellFelder(kind)) {
          setSektor(_CARD_PLACES.instrumente.sektor, q, empfaengerSensibelFilterGilt(baustein), !baustein.weit, q === _CARD_PLACES.instrumente.feld ? [kind] : undefined);
        }
        continue;
      }
      /* Eine `liste:`-Zeile ist eine SICHT auf ein Trägerfeld, kein eigenes Feld. Sie wird
         hier übersprungen, weil jedes Blatt, das eine führt, ihr Trägerfeld
         (`advanceCare.provisionInstruments`) ohnehin einzeln führt — gemessen, nicht vermutet.
         Der Empfänger rechnet die Zeile aus dem Träger neu aus. */
      if (e.feld.startsWith('liste:')) continue;
      if (e.quelle.startsWith('sit:')) setSituation(e.quelle.slice(4), e.feld, !baustein.weit);
      else setField(e.quelle, e.feld, empfaengerSensibelFilterGilt(baustein), !baustein.weit, e.arten);
    }
  }
  bereichsDokumente.eintragen(subset);

  /* Der weite Baustein, nach den engen: er nimmt auf, was die Blätter nicht führen. Erst
     danach, damit ein enger Baustein nichts zurücknehmen kann, was der weite gegeben hat —
     die Vereinigung ist die Regel, nicht der Durchschnitt. */
  if (istWeit) {
    for (const sek of new Set(placesOf().flatMap((p) => Object.keys(p)))) {
      for (const feld of fieldsOf(sek)) setField(sek, feld);
    }
    for (const sitId of Object.keys((quelle && quelle.situationen) || {})) {
      for (const feld of Object.keys(quelle.situationen[sitId] || {})) setSituation(sitId, feld, false);
    }
    ziehtMenschen = true;
    for (const k of ['institutionen', 'dokumente', 'mappe', 'dokumentOrte', 'schwangerschaften', 'inhaberPersonId']) {
      if (EMPFAENGER_NIE.has(k)) continue;
      if (typeof quelle[k] !== 'undefined' && quelle[k] !== null) subset[k] = tiefKopie(quelle[k]);
    }
  }

  // Der Name der Inhaberin fürs Banner — dieselbe Ausnahme, die der Angehörigen-Cache führt.
  for (const { sektor, feld } of _CARD_PLACES.empfaengerName) {
    const roh = feldRohwert(sektor, feld, undefined, quelle);
    if (typeof roh !== 'undefined') (subset.sektoren[sektor] || (subset.sektoren[sektor] = {}))[feld] = roh;
  }
  /* Im Register steht die Inhaberin ohne zurückgehaltene Namensbestandteile; die Ausnahme fürs Banner gilt nur für die Zeilen oben.
     This holds for a compartment too: a shortened register stands in a unit of its own (COMPARTMENT_LISTS). */
  const registerKopie = (e) => {
    const p = _menschenFuerAusschnitt([e], quelle)[0];
    return istWeit ? p : _personWithoutSensitive(p, quelle);
  };
  if (ziehtMenschen && quelle && Array.isArray(quelle.menschen)) subset.menschen = quelle.menschen.map(registerKopie);
  const instrumentKopie = istWeit ? undefined : (zeile) => _followedRowReleased(_CARD_PLACES.instrumente, zeile, quelle, kreisFreigaben);
  verweisZieleNachziehen(subset, quelle, ausgenommen, registerKopie, instrumentKopie);
  /* VERWEIS ZIEHT SENSIBLE DATEI (21.10.2026, VD-SEC-029, HOCH): ein Verweisfeld (`ref:mappe`, etwa das Profilfoto) zog die Datei nach,
     auf die es zeigt, auch eine als sensibel markierte, in einen engen Zuschnitt. Eine sensible Datei geht nur mit dem weiten Baustein. Hier, am Ausgang,
     gilt das für jeden Weg in die Mappe. A reference to a file that does not come along is dropped too (supplement to U2-ADR-156 of
     2026-12-23). Tests: tests/empfaenger-verweis-sensible-datei.test.js, tests/fach-angehaengte-dokumente.test.js. */
  if (!istWeit && Array.isArray(subset.mappe)) {
    subset.mappe = subset.mappe.filter((m) => !(m && m.sensibel === true));
    if (!subset.mappe.length) delete subset.mappe;
  }
  if (!istWeit) _dropFileReferences(subset, quelle, (opt && opt.ohneDateien) ? [] : subset.mappe, !!(opt && opt.fuerFach));
  if (!istWeit) _nachgezogeneOhneZurueckgenommene(subset, quelle);   // RUECKNAHME-ANGEHOERIGE-UND-NOTFALLKARTE, wie im Angehörigen-Cache
  if (!istWeit && !(opt && opt.mitPrivaten)) _privateKontakteZurueckhalten(subset, quelle, !!(opt && opt.fuerFach));   // nach der Rücknahme: ein dort entfernter Verweis hält niemanden
  if (!istWeit && !(opt && opt.allRows)) _withoutEmptiedParts(subset, quelle);   // the last cut; what follows reads what is left
  if (!istWeit && !(opt && opt.allRows)) _withoutDocumentsOfEmptiedParts(subset, quelle);
  _empfaengerFreigabeEintragen(subset, quelle, bausteine, kreis);   // FREIGABE IN DER DATEI, die Regel steht bei der Funktion
  // Nach dem Nachziehen: auch eine Datei, auf die ein Feld verweist, passt in keinen Code.
  if (opt && opt.ohneDateien) empfaengerOhneDateien(subset);

  /* Die Beschriftungen und Kataloge, ohne die ein angedocktes Feld beim Empfänger namenlos
     dasteht. Sie tragen keine Bürgerdaten — sie sagen, wie ein Wert heisst. */
  for (const k of ['feldDefinitionen', 'codeListen', 'rechtsraumModule', 'textsatzModule',
                   'institutionsArten', 'formatModule', 'bereichsModule']) {
    if (opt && opt.nurNamen && quelle[k] && !Object.keys(quelle[k]).length) continue;   // im Code zählt jedes Zeichen: keine leeren Listen
    if (typeof quelle[k] !== 'undefined' && quelle[k] !== null) subset[k] = tiefKopie(quelle[k]);
    if (Array.isArray(subset[k])) subset[k] = subset[k].map(_ohneKaufbeleg);   // K1b: Kaufkennung und Kaufbeleg nie an Dritte
  }

  const codes = _codesFuerAusgabe(quelle && quelle.codes, subset);
  if (Object.keys(codes).length) subset.codes = codes;

  /* DIE DEFINITIONEN DER VERWENDETEN BEREICHE (19.10.2026, Befund PRO-AUSSCHNITT-OHNE-BEREICHSDEFINITION). Ein Bereich, den
     ein Produkt ab Werk mitbringt (die Pro-Kernbereiche, ein Berufsmodul wie die Kanzlei), steht nur in der Mitschrift
     (`abWerkMitschrift.bereich`), nicht in `bereichsModule`. Ohne sie zeigte Privat den Bereich des Berufsmoduls nicht und die
     Lese-App keinen Pro-Bereich: der Wert stand in der Datei und erschien nirgends. Mitgenommen wird, wie beim Sichern, die
     Definition jedes Bereichs, aus dem der Ausschnitt Werte trägt, und nur dieser: ein Bereich, den der Kreis nicht bekommt,
     wird nicht einmal benannt. Die Definitionen tragen keine Bürgerdaten. Keine Definition eines eingebauten Bereichs
     (BEREICH_IDS_EINGEBAUT, 20.10.2026): jedes Produkt und die Lese-App kennen sie selbst, und ihre Optionen hätten im Ausschnitt nur
     Wert und Beschriftung jeder Auswahl wiederholt. Das Fach in der Datei der Inhaberin gibt die
     Einheit `abWerkMitschrift` frei, deren Namen dieser Zuschnitt nennt; es öffnet sie, wie die Inhaberin sie geschrieben hat.
     `nurNamen`: die QR-Übergabe (ein einzelner Code, EMPFAENGER_QR_MAX_ZEICHEN) trägt nur die Namen der Felder, die im Ausschnitt stehen;
     `ohneMitschrift`: keine Definition. */
  if (!(opt && opt.ohneMitschrift)) {
    const ms = quelle && quelle.abWerkMitschrift;
    const verwendet = new Set(Object.keys(subset.sektoren));
    const bereich = [];
    for (const m of ((ms && Array.isArray(ms.bereich)) ? ms.bereich : [])) {
      const def = m && m.bereiche;
      if (!def || Array.isArray(def) || Object(def) !== def) continue;
      const ids = Object.keys(def).filter((id) => verwendet.has(id) && BEREICH_IDS_EINGEBAUT.indexOf(id) < 0);
      if (!ids.length) continue;
      const kopf = Object.assign({}, m);
      delete kopf.bereiche;
      if (opt && opt.nurNamen) { delete kopf.kennung; delete kopf.fassung; }   // die gekürzte Form ist nicht die ausgelieferte
      bereich.push(Object.assign(tiefKopie(kopf), { bereiche: Object.fromEntries(ids.map((id) => [id,
        (opt && opt.nurNamen) ? _bereichNurNamen(def[id], subset.sektoren[id]) : tiefKopie(def[id])])) }));
    }
    if (bereich.length) subset.abWerkMitschrift = { bereich };
  }

  // U2-ADR-523: Fragen gehen nur mit, wenn ihr Feld (und ihr Eintrag) im Ausschnitt steht.
  const _fragenMit = fragenImAusschnitt(quelle && quelle.fragen, subset);
  if (_fragenMit.length) subset.fragen = _fragenMit;

  /* Der Ausschnitt sagt SELBST, dass er einer ist. Ohne diese Marke sähe die Datei aus wie
     ein eigenes, sehr leeres Depot — und der Empfänger hielte für „alles, was sie hat",
     was in Wahrheit sein Ausschnitt ist. */
  subset.empfaengerAusschnitt = {
    kreisId: (kreis && kreis.id) || null,
    // Der Name des Kreises: daraus liest der Teil, wem er gehört, wenn er einer Anfrage antwortet (U2-ADR-437).
    kreisName: (kreis && typeof kreis.name === 'string' && kreis.name.trim()) || null,
    bausteine: bausteine.slice(),
    // Freigegeben hat die Person, der das Depot gehört, nur im eigenen Depot; im gepflegten Depot einer anderen Person nicht.
    freigabeDurchInhaberin: ((quelle && quelle.verwaltungsTyp) || 'eigen') === 'eigen',
    stand: new Date().toISOString(),
  };

  for (const k of EMPFAENGER_NIE) delete subset[k];   // Gürtel neben dem Hosenträger
  return subset;
}


/* Cache-Inhalt = geprunter `data`-Subset der EIGENEN Angehörigen-Liste (`_ANG_CACHE_ERLAUBT`).
   Läuft weiterhin über die Blätter — dort stehen Reihenfolge und die Sonderformen (Instrument-
   Zeilen, Personenlisten, `sit:`-Quellen) —, nimmt aber nur auf, was die eigene Liste führt.
   Dazu der Identitäts-Name fürs Banner. Nichts sonst — kein Master, keine anderen Sektor-Felder,
   keine Depot-Meta (kein angehoerigenCache-Rekurs). */
function angehoerigenCacheModell() { return ohneAuswahl(() => {
  const subset = { schemaVersion: (data && data.schemaVersion) || 27, sektoren: {}, situationen: {}, menschen: [] };
  // Sektor-Felder bleiben UNGEFILTERT (Reise 3/4, echte UI-Probe: „Blutgruppe" ist schema-
  // sensibel UND bewusst in dieser Allowlist — die AUFNAHME in ein Blatt selbst ist hier
  // die Vertrauensgrenze, nicht das allgemeine Flag). Nur die SITUATIONS-eigenen Felder
  // (`sit:`-Quelle, s. setSituation) hatten nie eine solche Prüfung — dort lag die echte Lücke
  // (Auftrag: „sieben Felder im Erbfall- und im Notar-Blatt ungeschützt").
  const setSektor = (sek, feld) => {
    // M1 Zug 5 / Zug 0 (18.08.2026): über dieselbe Auflösung wie PDF und Export-Übersicht.
    // Gemessen: `pflegegrad_befristet_bis` steht im Blatt „pflege-und-versicherung"; ohne den
    // Rückfallweg fehlte die Befristung in der Angehörigen-Sicht, ohne dass es jemand sähe.
    const roh = _wertNachTor(sek, feld, feldRohwert(sek, feld));   // erst das Tor (Befund AUSGABE-VERBORGENE-WERTE)
    if (!_zuschnittSchluesselErlaubt(sek) || !_zuschnittSchluesselErlaubt(feld)) return;
    if (typeof roh === 'undefined') return;
    // RUECKNAHME-ANGEHOERIGE-UND-NOTFALLKARTE: ohne das, was die Person zurückgenommen hat (Feld oder Unterfeld je Zeile).
    const wert = _wertOhneZurueckgenommene(sek, feld, roh);
    if (typeof wert === 'undefined') return;
    (subset.sektoren[sek] || (subset.sektoren[sek] = {}))[feld] = wert;
  };
  // Dieselbe Prüfung wie bei setSektor — über crossRefFeldUndRoh aufgelöst, damit hier
  // dieselbe Felddefinition (mit `sensibel`) steht wie in situationModell/akutZeileHTML.
  const setSituation = (sitId, feld) => {
    if (!_zuschnittSchluesselErlaubt(sitId) || !_zuschnittSchluesselErlaubt(feld)) return;
    const { feld: def, roh } = crossRefFeldUndRoh('sit:' + sitId, feld);
    if (feldIstSensibel(def, 'sit:' + sitId)) return;
    if (typeof roh === 'undefined') return;
    (subset.situationen[sitId] || (subset.situationen[sitId] = {}))[feld] = roh;
  };
  for (const { sektor, feld } of _CARD_PLACES.angehoerigenName) setSektor(sektor, feld);   // Anzeigename der Eigentümerin in der Angehörigen-Sicht
  let ziehtMenschen = false;
  for (const s of _angSituationen()) {
    for (const b of (s.bloecke || [])) {
      for (const e of (b.eintraege || [])) {
        /* DIE ENTKOPPLUNG, an genau EINER Stelle. Das Blatt sagt, was zum Anlass gehört; die
           eigene Liste sagt, was ein Angehöriger ohne Depot-Passwort sieht. Ein Feld, das nur
           auf dem Blatt steht, kommt hier nicht durch — und das ist keine Lücke, sondern die
           Entscheidung, die diese Zeile trägt. */
        if (!_ANG_CACHE_ERLAUBT.has(s.id + '|' + e.quelle + '|' + e.feld)) continue;
        if (bereichFeldHatRolle(e.quelle, e.feld, 'personenListe')) { if (!angabeZurueckgenommen(e.quelle, e.feld)) ziehtMenschen = true; continue; }   // taken back: only whom a field names
        // U2-ADR-089 Block 2: Eine Instrument-Zeile ist ABGELEITET — es gibt kein Sektor-Feld
        // dieses Namens. Der Cache muss ihre QUELLEN mitschneiden (Instrument-Liste + das
        // historische Gate), sonst rechnet die Angehörigen-Sicht die Ableitung später auf
        // einem leeren Subset und zeigt nichts. Genau die Sorte stiller Ausfall, um die es
        // in diesem Block geht — hier im Cache, wo sie am schwersten auffiele.
        if (typeof e.feld === 'string' && e.feld.startsWith(INSTRUMENT_ZEILE_PRAEFIX)) {
          for (const q of (_CARD_PLACES.instrumente ? instrumentZeileQuellFelder(e.feld.slice(INSTRUMENT_ZEILE_PRAEFIX.length)) : [])) {
            setSektor(_CARD_PLACES.instrumente.sektor, q);
          }
          continue;
        }
        if (typeof e.quelle === 'string' && e.quelle.startsWith('sit:')) setSituation(e.quelle.slice(4), e.feld);
        else setSektor(e.quelle, e.feld);
      }
    }
  }
  const personCopy = (m) => _personWithoutSensitive(m, data);
  if (ziehtMenschen && data && Array.isArray(data.menschen)) subset.menschen = data.menschen.map(personCopy);
  verweisZieleNachziehen(subset, data, undefined, personCopy);
  _nachgezogeneOhneZurueckgenommene(subset, data);
  return _withoutEmptiedParts(_angSichtOhnePrivate(subset), data);
}); }
/* Eine als „Privat“ markierte Person steht in der Angehörigen-Sicht nur, wo ein Verweis sie braucht: als Bevollmächtigte (Zweck ihres Felds)
   oder in einem Bereich, in dem die Person sie selbst einträgt, etwa als Notfallkontakt. An den übrigen Feldern der Rolle steht „Privat“
   ohne Kennung, und die Personenliste der Sicht führt sie nicht. Geändert wird an Kopien, nie am Depot. */
function _angSichtOhnePrivate(subset) {
  const inhaberin = _inhaberPersonIdFinden();
  const privat = new Set((Array.isArray(data.menschen) ? data.menschen : []).filter((m) => m && personWithheld(m) && m.id !== inhaberin).map((m) => m.id));
  if (!privat.size) return subset;
  const vertretung = _representativeField();
  const nurRolle = (f) => !!f && !!vertretung && (!vertretung.rolle || f.rolle === vertretung.rolle) && (!vertretung.verweisZweck || f.verweisZweck !== vertretung.verweisZweck);
  const verdeckt = (x) => {
    if (Array.isArray(x)) return x.map(verdeckt);
    if (!x || !privat.has(x.ref)) return x;
    const { ref, ...rest } = x;
    return Object.assign(rest, { override: STRINGS.kontaktNichtMitgebenLabel });
  };
  for (const [sek, felder] of Object.entries(subset.sektoren)) {
    for (const [feld, wert] of Object.entries(felder)) {
      const def = feldDefFuer(sek, feld) || _angedockteFeldDef(sek, feld);
      if (nurRolle(def)) { felder[feld] = verdeckt(wert); continue; }
      const spalten = ((def && def.unterFelder) || []).filter(nurRolle).map((u) => u.id);
      if (spalten.length && Array.isArray(wert)) felder[feld] = wert.map((z) => {
        if (!z || typeof z !== 'object') return z;
        const kopie = Object.assign({}, z);
        for (const s of spalten) if (s in kopie) kopie[s] = verdeckt(kopie[s]);
        return kopie;
      });
    }
  }
  const gebraucht = new Set();
  (function lauf(x) {
    if (!x || typeof x !== 'object') return;
    if (x.ref) gebraucht.add(x.ref);
    for (const k of Object.keys(x)) lauf(x[k]);
  })([subset.sektoren, subset.situationen]);
  subset.menschen = (subset.menschen || []).filter((m) => !(m && privat.has(m.id)) || gebraucht.has(m.id));
  return subset;
}
// Was verweisZieleNachziehen nachzieht (Instrument-Zeilen), kommt roh; auch dort gilt die Rücknahme. Über jede Liste des
// Ausschnitts: was schon ohne das Zurückgenommene steht, bleibt gleich.
function _nachgezogeneOhneZurueckgenommene(subset, quelle) {
  for (const [sek, felder] of Object.entries((subset && subset.sektoren) || {})) {
    for (const [feld, roh] of Object.entries(felder || {})) {
      if (!Array.isArray(roh)) continue;
      const wert = _wertOhneZurueckgenommene(sek, feld, roh, quelle);
      if (typeof wert === 'undefined') delete felder[feld]; else felder[feld] = wert;
    }
  }
  return subset;
}

/* PRIVATER KONTAKT IM EMPFÄNGERKREIS (22.12.2026, HOCH; Nachtrag zu U2-ADR-156). Ein Eintrag der Personenliste mit dem Haken „Privat“
   geht mit keinem engen Baustein mit, weder über die Liste noch als Ziel einer Vollmacht: dort steht an der Stelle des Namens „Privat“,
   der Empfänger sieht die Rolle (wie U2-ADR-466), nicht „nicht hinterlegt“, und keine Kennung. Eine Liste mit Bevollmächtigten gilt als
   Ganzes, auch wenn ein Verweis (Bankvollmacht) ihre Zeile nachzieht. Ein Fach öffnet außer seinen eigenen Listen (COMPARTMENT_LISTS) nur
   unveränderte Einheiten (`fuerFach`): dort bleibt der Verweis, wie er ist; ein eigener Text am Verweis hält die Einheit zurück, ebenso ein Name, den die Personenliste desselben Fachs
   trüge. Wen die Person in einem Bereich selbst einträgt, etwa als Notfallkontakt, der bleibt. Der weite Baustein ist nicht betroffen
   (U2-ADR-156 §3).
   Probe: tests/empfaenger-privater-kontakt.test.js. */
/* Which references name a person only with the role: those with the role of the authorised persons, as the area gives it to the field that the module
   names (`personsField`). A product without a list of provisions has none; with the list but without the role every reference counts. */
function _namedByRoleOnly(def) {
  const field = _representativeField();
  return !!field && (!field.rolle || (!!def && [def].concat(def.unterFelder || []).some((u) => u && u.rolle === field.rolle)));
}
// The field of the authorised persons in the list of provisions; {} if the module does not name it, null without such a list.
function _representativeField() {
  const list = _VORSORGE_ORTE.liste && feldDefFuer(_VORSORGE_ORTE.bereich, _VORSORGE_ORTE.liste);
  return list ? ((list.unterFelder || []).find((u) => u.id === _representation().personsField) || {}) : null;
}
function _privateKontakteZurueckhalten(subset, quelle, fuerFach) {
  const inhaberin = (quelle && quelle.inhaberPersonId) || (quelle === data ? _inhaberPersonIdFinden() : null);
  const privat = new Set(((quelle && Array.isArray(quelle.menschen)) ? quelle.menschen : [])
    .filter((m) => m && personWithheld(m) && m.id !== inhaberin).map((m) => m.id));
  if (!privat.size) return subset;
  const selbst = new Set();
  const nurMitRolle = [];
  const lauf = (x, nurRolle) => {
    if (Array.isArray(x)) { x.forEach((e) => lauf(e, nurRolle)); return; }
    if (!x || typeof x !== 'object') return;
    if (privat.has(x.ref)) { if (nurRolle) nurMitRolle.push(x); else selbst.add(x.ref); }
    for (const k of Object.keys(x)) lauf(x[k], nurRolle);
  };
  for (const [sek, felder] of Object.entries(subset.sektoren || {})) {
    for (const [feld, wert] of Object.entries(felder || {})) {
      lauf(wert, _feldNurMitRolle(sek, feld, quelle));
    }
  }
  lauf(subset.situationen, false);
  for (const x of nurMitRolle) {
    if (fuerFach && !x.override && !selbst.has(x.ref)) continue;
    x.override = STRINGS.kontaktNichtMitgebenLabel;
    delete x.ref;
  }
  if (Array.isArray(subset.menschen)) subset.menschen = subset.menschen.filter((m) => !(m && privat.has(m.id)) || selbst.has(m.id));
  return subset;
}

// KREIS-NACHGEZOGENE-VOLLMACHT-UNGEFILTERT (23.12.2026, HOCH): eine nachgezogene Zeile geht durch dieselben Filter wie in ihrem Bereich.
// Ist die ganze Liste geschützt, kommt sie nicht mit (null). Probe: tests/kreis-nachgezogene-vollmacht.test.js.
function _followedRowReleased(ort, zeile, quelle, freigaben) {
  const { sektor: sek, feld } = ort || {};
  if (!sek || !feldDefFuer(sek, feld)) return null;   // ohne Definition ist nicht entscheidbar, was geschützt ist
  const wert = _empfaengerSektorWertOhneSensibel(sek, feld, _wertNachTor(sek, feld, [zeile], quelle), quelle, freigaben);
  return Array.isArray(wert) ? wert[0] : null;
}

/* KEIN VERWEIS REIST OHNE SEIN ZIEL (Befund SUB-DEPOT-PERSONEN, 25.09.2026).
   Ein ref-Feld speichert nur { ref: id }; das Ziel steht woanders — je nach feld.entitaet im Register
   data.menschen (person), in data.institutionen (institution), in data.mappe (mappe) oder als Zeile einer
   Liste (Modul `row-references`). Ein Paket, das den Verweis trägt und das Ziel
   nicht, zeigt beim Empfänger „nicht hinterlegt" — gemessen an einer Anfrage-Antwort aus einem Sub-Depot, die
   dem Kliniksozialdienst die bevollmächtigte Tochter als „nicht hinterlegt" meldete.
   Nachgezogen wird GENAU, worauf das Paket verweist, nicht das ganze Register (Datensparsamkeit) — und das
   so lange, bis nichts Neues dazukommt: eine nachgezogene Vollmacht-Zeile verweist ihrerseits auf ihre
   Bevollmächtigten. Was das Paket schon trägt, bleibt, wie es ist. Hat die Inhaberin eine Liste für diesen Empfänger
   ausdrücklich ausgenommen (Kreis-Ausnahme 'people.menschen' bzw. 'advanceCare.provisionInstruments'), zieht nichts sie
   wieder herein — die Ausnahme geht vor. Wächter: tests/sub-depot-personenverweise.test.js
   über tools/pakete-verweise-messen.js (jeder Baustein, alle zusammen, der Angehörigen-Cache). */
/* NO REFERENCE WITHOUT ITS FILE (2026-12-23): where the excerpt points to a file of the depot that does not come along (`present`: the files that
   do), the reference is dropped; the entry beside it stays. Only in the copy, never in the owner's depot. Apart from its own lists
   (COMPARTMENT_LISTS) a compartment opens only unchanged units (`inCompartment`): there an entry with a reference inside stays as it is, else
   it would be missing altogether; only the identifier of the file goes out that way. A field that is itself the reference is dropped there too.
   Test: tests/fach-angehaengte-dokumente.test.js. */
function _dropFileReferences(subset, source, present, inCompartment) {
  const along = new Set((Array.isArray(present) ? present : []).map((m) => m && m.id));
  const missing = new Set(((source && Array.isArray(source.mappe)) ? source.mappe : []).map((m) => m && m.id).filter((id) => id && !along.has(id)));
  if (!missing.size) return;
  const gone = (v) => !!v && typeof v === 'object' && missing.has(v.ref);
  const without = (v) => {
    if (Array.isArray(v)) return v.filter((x) => !gone(x)).map(without);
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).filter(([, x]) => !gone(x)).map(([k, x]) => [k, without(x)]));
  };
  for (const group of (inCompartment ? [subset.sektoren] : [subset.sektoren, subset.situationen])) {   // the situations stand in one single unit
    for (const fields of Object.values(group || {})) {
      for (const id of Object.keys(fields || {})) {
        if (gone(fields[id])) delete fields[id]; else if (!inCompartment) fields[id] = without(fields[id]);
      }
    }
  }
  if (!inCompartment && Array.isArray(subset.dokumente)) subset.dokumente = subset.dokumente.map((x) => (x && gone(x.mappeRef) ? Object.assign({}, x, { mappeRef: null }) : x));
}
function verweisZieleNachziehen(subset, quelle, ausgenommen, personKopie, instrumentKopie) {
  if (!subset || !quelle) return subset;
  // Wo Personen und Instrumente wohnen, sagt das Modul card-places; ohne Modul wird von dort nichts nachgezogen.
  const { menschen: mo, instrumente: io } = _CARD_PLACES;
  const frei = (ort) => !!ort && !(typeof ausgenommen === 'function' && ausgenommen(ort.sektor, ort.feld));
  const instrumente = () => (((quelle.sektoren || {})[io.sektor] || {})[io.feld]);
  const ziele = [
    { liste: () => (frei(mo) ? quelle.menschen : null), hin: () => subset.menschen || (subset.menschen = []), kopie: personKopie },
    { liste: () => quelle.institutionen, hin: () => subset.institutionen || (subset.institutionen = []) },
    { liste: () => quelle.mappe, hin: () => subset.mappe || (subset.mappe = []) },
    { liste: () => (frei(io) ? instrumente() : null), hin: () => {
      const ac = subset.sektoren[io.sektor] || (subset.sektoren[io.sektor] = {});
      return Array.isArray(ac[io.feld]) ? ac[io.feld] : (ac[io.feld] = []);
    }, kopie: instrumentKopie },
  ];
  for (let runde = 0; runde < 8; runde++) {
    const ids = new Set();
    (function lauf(x) {
      if (Array.isArray(x)) { x.forEach(lauf); return; }
      if (!x || typeof x !== 'object') return;
      if (typeof x.ref === 'string' && x.ref !== '') ids.add(x.ref);
      for (const k of Object.keys(x)) lauf(x[k]);
    })([subset.sektoren, subset.situationen]);
    let neu = 0;
    for (const z of ziele) {
      const quellListe = z.liste();
      if (!Array.isArray(quellListe)) continue;
      const fehlend = quellListe.filter((e) => e && ids.has(e.id)).map((e) => (z.kopie ? z.kopie(e) : tiefKopie(e))).filter(Boolean);
      if (!fehlend.length) continue;
      const hin = z.hin();
      const da = new Set(hin.map((e) => e && e.id));
      for (const e of fehlend) if (!da.has(e.id)) { hin.push(e); neu++; }
    }
    if (!neu) break;
  }
  if (Array.isArray(subset.institutionen) && !subset.institutionen.length) delete subset.institutionen;
  if (Array.isArray(subset.mappe) && !subset.mappe.length) delete subset.mappe;
  return subset;
}

