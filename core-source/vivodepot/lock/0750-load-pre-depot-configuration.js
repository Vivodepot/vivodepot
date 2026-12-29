
async function vorDepotKonfigurationLaden(ladeFn) {
  try {
    const roh = await _vorDepotSkriptLaden(ladeFn);
    return Array.isArray(roh) ? roh : [];
  } catch (e) { return []; }
}

/* Wendet die Vor-Depot-Konfiguration auf die Laufzeit an, GENAU einmal, vor dem ersten Render.
   `buendel` (optional) ist die Test-Nadelöhr — ein Array roher Signatur-Bündel; ohne Angabe wird
   `vorDepotKonfigurationLaden()` gefahren. Jedes Bündel läuft EINZELN durch
   `modulEinlassenGeprueft` (volle Zertifikatskette) in ein frisches `vorDepotKonfigurationLeer()`
   — ein kaputtes/nicht verifizierbares Bündel verwirft NUR sich selbst, nie die übrigen. Erst
   danach: Sprache über DENSELBEN Registrierungsweg wie ein normal eingelassenes Textsatz-Modul
   (_textsatzModuleAusDepotAnmelden) — kein Parallelmechanismus, nur eine andere Quelle. */
/* U2-ADR-404 (12.09.2026) — erkennt ein K9-Vorlagen-Zertifikat unter den Provisionierungs-
   Bündeln. Strukturell eindeutig, nicht erraten: ein `EINLASS_REGISTER`-Bündel ist IMMER ein
   Objekt `{providerCredentialJws, modulSignaturJws, …}` (oder dessen JSON-Text, beginnt mit
   `{`); K9s `provider-credential`-Format (s. `erkennen` an dessen formatListe('import')-Eintrag) ist
   die einzige signierte Form, die ein NACKTER JWS-Compact-String ist — drei Punkt-getrennte
   Base64url-Segmente, kein JSON-Objekt. Ein Element, das wie EINS aussieht, kann nie wie das
   ANDERE aussehen — keine Übergangszone, kein Rateweg. */
function _istVorlagenZertifikat(b) {
  if (typeof b !== 'string') return false;
  const teile = b.split('.');
  return teile.length === 3 && teile.every((t) => /^[A-Za-z0-9_-]+$/.test(t));
}

async function vorDepotKonfigurationAnwenden(buendel, root, opts) {
  const ziel = vorDepotKonfigurationLeer();
  _vorDepotVorlagenZertifikatePlan = [];
  _vorDepotVorlagenVerworfen = [];
  try {
    const liste = Array.isArray(buendel) ? buendel : await vorDepotKonfigurationLaden();
    const alle = Array.isArray(liste) ? liste : [];
    const leerBeiOffenemDepot = !!data && !alle.length;   // s. die Grenze vor der Registrierung unten
    /* U2-ADR-404 — K9-Vorlagen-Zertifikate laufen NICHT durch modulEinlassenGeprueft (andere
       Hülle, andere Prüfkette, s. _istVorlagenZertifikat), sondern über denselben geprüften Pfad,
       den ein von Hand importiertes Fremd-Zertifikat auch nimmt (`importPlanGeprueft`, Format mit
       der Rolle „template-certificate"). Sie referenzieren keinen Sektor eines Geschwister-Bündels aus
       DIESEM Stapel (anders als Assistent/Ereignis-Achse, s. Kommentar unten) — ein einziger
       Durchlauf genügt, VOR der zweistufigen EINLASS_REGISTER-Schleife, nicht Teil von ihr.
       Ein kaputtes/nicht verifizierbares Zertifikat verwirft NUR sich selbst. Das Ergebnis wird
       NICHT sofort geschrieben (kein offenes Depot existiert hier noch) — es landet in
       `_vorDepotVorlagenZertifikatePlan`, angewendet erst in `_vorDepotModulInsDepotUebernehmen`,
       nach `depotAnlegen()` — wörtlicher Spiegel von `_vorDepotTextsatzModule`/
       `_vorDepotZielGecached` direkt darüber. */
    for (const b of alle) {
      if (!_istVorlagenZertifikat(b)) continue;
      try {
        const plan = await importPlanGeprueft((importFormatWithRole('template-certificate') || {}).id, b, opts);
        if (plan && !plan.ungueltig && _vorlagenZertifikatPlanTraegtEintrag(plan)) {
          _vorDepotVorlagenZertifikatePlan.push(plan);
        } else {
          // v929: eine eingebackene Vorlage, die nicht eingelassen wird, wird gezählt und mit ihrem Grund gemerkt, nicht still übersprungen.
          _vorDepotVorlagenVerworfen.push({ name: (plan && plan.quelleLabel) || '', grund: (plan && plan.templateVerworfen && plan.templateVerworfen.grund) || (plan && plan.grund) || 'abgewiesen' });
        }
      } catch (e) {
        /* ein einzelnes kaputtes Zertifikat darf die übrigen nie verhindern — aber es wird gemerkt */
        _vorDepotVorlagenVerworfen.push({ name: '', grund: 'pruef-fehler' });
      }
    }
    /* U2-ADR-253 Teil 4 (NGO-Härtetest, 04.09.2026) — Weg C. VORHER: jedes Bündel wurde
       einzeln, in Datei-Reihenfolge, gegen die LIVE-Indizes (SEKTOR_BY_ID/SITUATION_BY_ID)
       geprüft — aber NICHTS in dieser Schleife registrierte ein geprüftes Bündel in diese
       Indizes, das passierte erst NACH der Depot-Anlage. Kein Bündel im Stapel sah je ein
       Geschwister-Bündel, unabhängig von der Reihenfolge; ein abgelehntes Bündel erreichte
       die spätere, korrekt geordnete Registrierung nie (kein zweiter Versuch).
       ERSTER ANSATZ VERWORFEN (eigener Rot-Beweis, 04.09.2026): eine Gruppierung nach
       `modulTyp` VOR der Prüfung scheiterte daran, dass `modulTyp` erst NACH erfolgreicher
       Signaturprüfung bekannt ist — er steckt in der signierten Nutzlast, nicht am
       Umschlag (`b.modulTyp` ist am rohen Bündel immer `undefined`). Ein ungeprüftes
       Peek in die JWS-Nutzlast wäre möglich gewesen, aber eine zusätzliche, für die Ordnung
       zuständige Parallel-Lesart derselben Nutzlast — genau die Sorte zweiter Weg, die diese
       Nacht wiederholt vermieden wurde.
       JETZT (Weg C, tatsächlich): ALLE Bündel laufen durch denselben, unveränderten
       `modulEinlassenGeprueft`-Weg wie vorher, in unveränderter Datei-Reihenfolge — aber
       ZWEIMAL, mit einer Registrierung dazwischen. Der erste Durchlauf verwirft ein
       Ziel-abhängiges Bündel (Assistent/Ereignis-Achse) genau wie vorher, wenn sein Ziel nur
       im selben Stapel existiert. Die Registrierung danach (_alleModulRegisterAusDepotAnmelden,
       baut dabei auch die Live-Indizes neu, wörtlicher Spiegel des bereits bewährten Wegs)
       macht dieses Ziel sichtbar. Der zweite Durchlauf prüft ALLE Bündel erneut — für die im
       ersten Durchlauf bereits angenommenen ist das ein Aktualisieren-statt-Einfrieren-No-op
       (_einbettenMitFassung, dieselbe Fassungs-Logik wie überall sonst), für das vorher
       abgelehnte Ziel-abhängige Bündel jetzt der zweite, erfolgreiche Versuch.
       Kein Bündel wird dabei unsicherer geprüft als vorher — derselbe volle
       Zertifikatsketten-Weg, zweimal statt einmal, kein Kurzschluss.
       Gemessen, nicht angenommen: keins der vier Register kennt eine
       Möglichkeit, auf ein Geschwister DESSELBEN Typs zu zeigen — der zweite Durchlauf
       braucht darum keine Sonderbehandlung für gruppeninterne Ziele, es gibt keine.
       DIESE AUSSAGE IST AN DIE HEUTIGE FORM DER VIER REGISTER GEBUNDEN: bekommt eines
       künftig ein Feld, das auf ein Geschwister DESSELBEN Typs zeigt, reicht ein einzelner
       zweiter Durchlauf u. U. nicht mehr (eine Kette von drei Geschwistern bräuchte einen
       dritten) — wer ein solches Feld hinzufügt, muss diesen Absatz vorher lesen. */
    for (const durchlauf of [1, 2]) {
      for (const b of alle) {
        try {
          const roh = typeof b === 'string' ? b : JSON.stringify(b);
          await modulEinlassenGeprueft(roh, ziel, opts);
        } catch (e) { /* ein einzelnes kaputtes Bündel darf die übrigen nie verhindern */ }
      }
      // Sofort registrieren, bevor der zweite Durchlauf beginnt — s. Kommentar oben.
      /* Nicht aus einem leeren Stapel, solange ein Depot offen ist (03.12.2026): Diese Funktion läuft nebenher (booteEingang) und
         löst ohne eingebackene Konfiguration erst nach VOR_DEPOT_NACHLADEN_DECKEL_MS auf, dann ohne Bündel. Ist bis dahin ein Depot
         geladen, nähme eine Anmeldung aus dem leeren Ziel ihm seine Module (gemessen: Rechtsraum GB nach dem Deckel weg). Ein spät
         eintreffender Stapel MIT Bündeln wirkt weiter (tests/vor-depot-konfiguration-spaete-ankunft.test.js).
         Probe: tests/vor-depot-spaet-registry.test.js. */
      if (durchlauf === 1 && !leerBeiOffenemDepot) {
        try { _alleModulRegisterAusDepotAnmelden(ziel); } catch (e) { /* Registry-Aufbau darf nie brechen */ }
      }
    }
    await _textsatzModuleBelegPruefen(ziel, opts);
    if (!leerBeiOffenemDepot) _textsatzModuleAusDepotAnmelden(ziel);   // dieselbe Grenze wie oben: ein offenes Depot behält seine Sprachmodule
    const letztesTextsatz = (Array.isArray(ziel.textsatzModule) && ziel.textsatzModule.length)
      ? ziel.textsatzModule[ziel.textsatzModule.length - 1] : null;
    _vorDepotSpracheAktiv = (letztesTextsatz && typeof letztesTextsatz.sprache === 'string')
      ? letztesTextsatz.sprache : '';
    // Produktentscheidung (01.09.2026): gemerkt für _vorDepotModulInsDepotUebernehmen()
    // — dieselben geprüften, cert-validierten Module, die gerade schon in `ziel` stehen.
    _vorDepotTextsatzModule = Array.isArray(ziel.textsatzModule) ? ziel.textsatzModule.slice() : [];
    // U2-ADR-252 Teil 2 — das volle Ergebnis selbst festhalten, nicht mehr auf den Aufrufer
    // angewiesen sein. Läuft, ob booteEingang() den Rückgabewert nutzt oder nicht.
    _vorDepotZielGecached = ziel;
    /* (28.08.2026, xShare-Beleg): _textsatzModuleAusDepotAnmelden befüllt NUR die
       Registry — SEKTOREN selbst (Sektor-/Feldbeschriftungen) wird beim Kern-Laden EINMAL gefüllt
       und bleibt sonst auf dem alten Stand, bis textsatzNeuAnwenden() erneut läuft. Beide
       bestehenden Post-Depot-Einlasswege rufen es bereits mit — der Vor-Depot-Weg fehlte, mit
       demselben Symptom, das ein eigenes Testskript zeigte (Sprache nach dem Fill-Lauf
       gesetzt statt davor). Muss NACH _vorDepotSpracheAktiv laufen, damit textsatzSpracheAktiv()
       während des Fill-Laufs schon die neue Sprache liefert. */
    textsatzNeuAnwenden();
    // (01.09.2026, WCAG 2.2 SC 3.1.1): derselbe Aufruf-Paar wie in depotLaden()
    // (:16650/:16647) — dort der einzige Aufrufer bisher, obwohl <html lang> lange VOR dem
    // ersten Depot steht. Kein neuer Mechanismus: dieselben zwei Funktionen, hier zusätzlich
    // gerufen, wo die Vor-Depot-Sprache tatsächlich zum ersten Mal gilt. Wirkung hängt am
    // `regeln`-Block des jeweiligen Moduls (textsatzRegeln(), :9786) — ein Modul ohne diesen
    // Block ändert hier nichts, wie bisher (kein Rückschritt, nur noch keine Wirkung).
    textsatzSchreibrichtungAnwenden();
    textsatzSprachkennungAnwenden();
    const letztesBranding = _letztesBrandingOderAbWerk(ziel.brandingModule);
    brandingAnwenden(letztesBranding, root);
    _markeAnzeigeAnwenden(letztesBranding, root);
    // U2-ADR-297 (05.09.2026) — Fall 2: nur HIER, am Vor-Depot-Aufrufort, füllt Branding auch
    // die Kopfzeile. Der spätere In-Depot-Andock-Pfad (_moduleEinlassWirken, Fall 1) ruft diese Funktion
    // nicht — s. Kommentar über _brandingProduktTopbarAnwenden.
    // KEIN Ab-Werk-Rückfall hier (anders als die zwei Zeilen darüber 10.09.2026): Fall 2
    // ist an ein ECHTES, signiertes Vor-Depot-Bündel gebunden, nicht an die Ab-Werk-Saat — sonst
    // färbte auch die native/Ab-Werk-Marke die Kopfzeile, ohne dass je ein Bündel andockte
    // (Rot-Beweis: [U2-ADR-297·VDK-Integration·Rot-Beweis] ein UNSIGNIERTES Bündel).
    /* Die eigene Marke über den Vor-Depot-Weg ist der native Zustand (07.10.2026, Befund MARKE-EIGENE-HERKUNFT-FAERBT-KOPFZEILE): seit das
       Erscheinungsbild ab Werk die Kopfzeile als Glas zeichnet, färbte ein Bündel mit der eigenen Marke des Hauses sie salbeigrün und wich so vom
       Produkt ohne Bündel ab. Erkannt wird die eigene Marke am Inhalt (_istEigeneMarkeInhalt), nie an einem Herkunftsfeld; ein Bündel, das sich
       nur so nennt, färbt wie jede Fremdmarke. Daraus folgt NUR die Darstellung der Kopfzeile und der Palette: keine Herkunfts- oder
       Vertrauensangabe, kein „ab Werk“, kein Wegfall von „ungeprüft“ oder des Fremdmarken-Rahmens, keine Signaturaussage (Grenze der
       Gegenlesung) — das Modul selbst behält seinen geprüften Stand. */
    const angedocktesBuendel = (Array.isArray(ziel.brandingModule) && ziel.brandingModule.length)
      ? ziel.brandingModule[ziel.brandingModule.length - 1] : null;
    const echtesBuendel = _istEigeneMarkeInhalt(angedocktesBuendel) ? null : angedocktesBuendel;
    /* White Label ab Werk (05.10.2026, U2-ADR-297-Nachtrag): EINE Quelle für Fall 2. Das signierte Bündel geht vor; fehlt
       es, gilt das Partner-Branding der Bau-Region (`_abWerkPartnerBranding`, nie die eigene Marke, nie eine Datei). Die
       Ausnahme oben („kein Ab-Werk-Rückfall") hatte nur die eigene Marke im Blick — ab Werk war damals immer Vivodepot.
       Das Modell (A Branding / B White Label) kommt aus derselben Quelle. Probe: tests/white-label-ab-werk-partner.test.js. */
    const faerbend = echtesBuendel || _abWerkPartnerBranding();
    const modell = _brandingModellAus(echtesBuendel || (faerbend ? AB_WERK_BRANDING_PRODUKT : null));
    _brandingProduktTopbarAnwenden(faerbend, root, modell);
    /* Dieselbe Grenze, derselbe Grund, eine Zeile weiter: die PALETTE folgt der Marke, nicht
       nur die Kopfzeilenfläche. Gemessen am 13.09.2026 blieb ein konfektioniertes
       Sparkassen-Produkt sonst grün — `--akzent` #4F6539 unverändert, die Unterkante der
       Kopfzeile grün, Seitenleiste und Links grün. „White Label ist, wenn kein VD Design übrig
       bleibt" (Produktentscheidung, 13.09.2026); U2-ADR-400 sagte es schon („alles Sichtbare
       gehört dem Partner"), gebaut war bis heute die Kopfzeile.
       AN `echtesBuendel` GEBUNDEN, nicht an die Ab-Werk-Saat — aus demselben Grund wie die
       Zeile darüber: sonst färbte die eigene Marke des Hauses die ganze Palette um, ohne dass je
       ein Bündel andockte. (Dass die eigene Farbe des Hauses durch die Ableitung wieder sie selbst
       wird, ist trotzdem geprüft — sonst wäre die Ableitung ein Umbau, keine Öffnung.) */
    _brandingPaletteAnwenden(faerbend, root);
    /* U2-ADR-473 W2: das Erscheinungsbild gehört dem PRODUKT — Vor-Depot-Bündel, sonst die Ab-Werk-Saat (dieselbe Rangfolge wie
       Name und Marke oben). Ein Bündel ersetzt das Profil als Ganzes, auch wenn es selbst keins trägt. */
    _brandingErscheinungAnwenden(letztesBranding, root && root.ownerDocument ? root.ownerDocument : undefined);
  } catch (e) {
    /* (06.09.2026, nach U2-ADR-313): dieses `catch` verschluckte einen Wurf
       mitten im Textsatz-Lauf (`textsatzNeuAnwenden`) bislang lautlos — mit dem Ergebnis, dass
       ALLE Sektor-Beschriftungen bereits zurückgenommen (`_TEXTSATZ_ZURUECK`), aber nie neu
       gefüllt waren: die Bürgerin sah „undefined" in der gesamten Seitenleiste, ohne einen
       einzigen Konsolen-Fehler. Ein stilles `catch` ist schlimmer als ein Absturz — der Absturz
       wird gemeldet. Laut machen, UNBEDINGT, unabhängig von der Ursache: */
    console.error('textsatz-lauf-abgebrochen:vorDepotKonfigurationAnwenden', e);
    /* Bestmögliche Wiederherstellung: NUR der Füll-Lauf erneut, NICHT die Rücknahme — die
       Rücknahme war die Stelle, an der es warf (ein zweiter Versuch würfe an derselben Stelle
       wieder, bevor er je zum Füllen käme). Der Füll-Lauf begeht dieselben Orte in derselben
       Reihenfolge (Sektoren vor Assistenten, `_textsatzOrteBegehen`) — was er VOR der defekten
       Stelle erreicht, bekommt seine Beschriftung zurück, auch wenn die defekte Stelle selbst
       erneut wirft. Eigenes try/catch: eine gescheiterte Wiederherstellung darf den Boot
       ebenso wenig verhindern wie der ursprüngliche Fehler. */
    try {
      TEXTSATZ_FEHLSTELLEN.length = 0;
      _textsatzOrteBegehen(_TEXTSATZ_FUELLEN);
    } catch (e2) {
      console.error('textsatz-wiederherstellung-gescheitert:vorDepotKonfigurationAnwenden', e2);
    }
  }
  return ziel;
}

/* Produktentscheidung (01.09.2026, wörtlich): „Die Datei muss doch die Eigenschaften des
   Moduls erben, mit dem sie erstellt ist. Wenn zb das Modul der ungarischen Hebammen im dt.
   Bürgerdepot geöffnet wird, macht es sonst überhaupt keinen Sinn." Das Depot trägt seine
   Module bereits richtig (_textsatzModuleAusDepotAnmelden/depotLaden, geprüft per Gegenprobe) —
   nur ein VOR dem Depot angedocktes Modul stand nie IN data.textsatzModule, darum fiel es beim
   nächsten depotLaden() heraus (data = obj ERSETZT die gesamte Registry-Quelle,:10021).

   KEIN Sonderfall: derselbe textsatzModulEinbetten() (:10000), den auch ein regulär im offenen
   Depot angedocktes Modul nimmt — das Depot sieht danach keinen Unterschied zwischen „vor" und
   "im" Depot angedockt, wie es der Bestand für jedes andere Einlass-Register auch nicht tut.
   Idempotent (aufrufbar bei JEDEM depotAnlegen/depotSerialisieren, ohne Dubletten — die
   Fassungs-Entscheidung in textsatzModulEinbetten sorgt dafür) und additiv (fasst
   `data.textsprache` nur an, wenn es noch leer ist — eine spätere, bewusste In-Depot-
   Sprachwahl der Bürgerin bleibt unberührt stehen). */
/* HERAUSGENOMMEN BLEIBT WEG (19.12.2026, Befund VORDEPOT-RUECKWEG, HOCH, Datenverlust-Klasse). Der Weg vor dem Depot bettet bei
   jedem Speichern jedes vor dem Depot angedockte Modul ein. Ein Modul, das die Person aus diesem Depot herausgenommen hat, kam so beim
   nächsten Speichern und nach dem nächsten Start still zurück. Die Herausnahme steht darum im Depot selbst (`herausgenommeneModule`,
   je Eintrag Registertyp und Kennung, nie ein Inhalt des Moduls), und der Weg vor dem Depot lässt diese Module aus. Liest die Person
   das Modul selbst wieder ein, gilt die Herausnahme nicht mehr. Ein anderes Depot erbt das Modul wie bisher.
   Probe: tests/vor-depot-herausgenommen-bleibt-weg.test.js. */
function _herausnahmeVermerken(ziel, typ, kennung) {
  if (!ziel || kennung == null) return;
  const k = String(kennung);
  if (!Array.isArray(ziel.herausgenommeneModule)) ziel.herausgenommeneModule = [];
  if (!ziel.herausgenommeneModule.some((h) => h && h.typ === typ && h.kennung === k)) ziel.herausgenommeneModule.push({ typ, kennung: k });
}
function _herausnahmeAufheben(ziel, typ, kennung) {
  if (!ziel || !Array.isArray(ziel.herausgenommeneModule) || kennung == null) return;
  const k = String(kennung);
  ziel.herausgenommeneModule = ziel.herausgenommeneModule.filter((h) => !(h && h.typ === typ && h.kennung === k));
}
function _istHerausgenommen(ziel, typ, kennung) {
  if (!ziel || !Array.isArray(ziel.herausgenommeneModule) || kennung == null) return false;
  const k = String(kennung);
  return ziel.herausgenommeneModule.some((h) => h && h.typ === typ && h.kennung === k);
}
function _vorDepotModulInsDepotUebernehmen(ziel) {
  ziel = _schreibQuelle(ziel);   // SUB-SICHERN-FENSTER: der Aufrufer nennt das Depot; ohne Angabe das sichtbare
  if (!ziel) return;
  // Ein Depot trägt seine Sprache (U2-ADR-426): die Sprache des Produkts, in dem es entsteht, steht in der Datei —
  // das Sprachmodul reist ohnehin über die Mitschrift mit. Eine spätere Wahl der Bürgerin bleibt unberührt.
  // Seit S8 (U2-ADR-428) trägt auch das deutsche Produkt ein Sprachmodul; die Sprache des Gerüsts ('de') schreibt kein Depot — das deutsche Depot trägt keine, wie bisher.
  if (!ziel.textsprache && AB_WERK_SPRACHE_PRODUKT && AB_WERK_SPRACHE_PRODUKT.sprache && sprachCodeNormalisieren(AB_WERK_SPRACHE_PRODUKT.sprache) !== TEXTSATZ_SPRACHE_EINGEBAUT) ziel.textsprache = sprachCodeNormalisieren(AB_WERK_SPRACHE_PRODUKT.sprache);
  if (Array.isArray(_vorDepotTextsatzModule) && _vorDepotTextsatzModule.length) {
    if (!Array.isArray(ziel.textsatzModule)) ziel.textsatzModule = [];
    const textsatzReg = _einlassRegisterFuer('textsatz');
    for (const m of _vorDepotTextsatzModule) {
      if (textsatzReg && _istHerausgenommen(ziel, textsatzReg.typ, textsatzReg.kennung(m))) continue;
      ziel.textsatzModule = textsatzModulEinbetten(ziel.textsatzModule, m);
    }
    if (!ziel.textsprache && _vorDepotSpracheAktiv) ziel.textsprache = _vorDepotSpracheAktiv;
  }
  /* U2-ADR-252 Teil 3 (04.09.2026, Kanal B) — dieselbe Vererbung für die übrigen neun
     Register-Typen. Generisch statt Typ für Typ: jedes Register bringt sein eigenes
     einbetten() bereits mit (EINLASS_REGISTER), kein zweiter Vergleichsweg nötig. textsatz
     bleibt oben, eigener Weg, weil er (inkl. textsprache) schon vor dieser Generalisierung
     bestätigt lief — zwei Wege für denselben Typ wären eine zweite Fehlerquelle. */
  if (_vorDepotZielGecached) {
    for (const reg of EINLASS_REGISTER) {
      if (reg.typ === 'textsatz') continue;
      const liste = Array.isArray(_vorDepotZielGecached[reg.slot]) ? _vorDepotZielGecached[reg.slot] : [];
      if (!liste.length) continue;
      if (!Array.isArray(ziel[reg.slot])) ziel[reg.slot] = [];
      for (const m of liste) {
        if (_istHerausgenommen(ziel, reg.typ, reg.kennung(m))) continue;
        ziel[reg.slot] = reg.einbetten(ziel[reg.slot], m);
      }
    }
  }
  // U2-ADR-404 (12.09.2026) — dieselbe Vererbung für provisionierte K9-Vorlagen-Zertifikate,
  // wörtlicher Spiegel des EINLASS_REGISTER-Blocks direkt darüber: verifiziert VOR dem Depot
  // (`vorDepotKonfigurationAnwenden`), geschrieben ERST hier, ins frisch angelegte `data` —
  // über dieselbe Schreiblogik (`_vorlagenZertifikatPlanAnwenden`), die auch ein von Hand
  // importiertes Fremd-Zertifikat nimmt (`importAnwenden`). Ein vorkonfektioniertes
  // Berufsprodukt und ein Nachkauf landen damit im SELBEN Fach (`data.importierteVorlagen[]`)
  // — additiv, aktualisierbar, widerrufbar, versioniert, ohne Produkt-Neubau.
  //
  // U2-ADR-404-NACHTRAG (12.09.2026, Fund): `modulEinlassen` (EINLASS_REGISTER-
  // Weg, Block direkt darüber) lehnt ein Modul, dessen Zielbereich im Produkt nicht existiert,
  // OHNE Wurf und OHNE Rückgabewert ab — folgenlos, solange niemand den Rückgabewert prüft.
  // GENAU DASSELBE Risiko gilt hier: eine Pro-Vorlage, deren `bereich` nach `bereichsErsatz`
  // nicht mehr existiert (oder nie existierte), würde `_templateFeldZuModell` mit JEDEM Feld
  // verwerfen — `_vorlagenPlanDefinitionenAnwenden` liefert das bereits benannt zurück
  // (`defVerworfen`), aber bis zu diesem Nachtrag wurde die Rückgabe hier verworfen, nicht
  // gelesen. Eine Bürgerin hätte bezahlt und ein Zertifikat bekommen, das keine einzige Frage
  // stellt — niemand hätte es erfahren, kein Log, kein Rückgabewert, keine Bürgerin. DAS wäre
  // dieselbe stille Ablehnung, nur eine Etage höher. Jetzt: jedes Ergebnis wird festgehalten,
  // UND ein Fund mit null tatsächlich gesetzten Feldern wird EXPLIZIT als Fehlschlag markiert
  // (`vollstaendigGescheitert: true`) — unterscheidbar von „eingelassen, aber leer" (das gibt es
  // für eine SIGNIERTE Vorlage strukturell nicht: ein Zertifikat ohne jedes brauchbare Feld ist
  // kein Sonderfall, sondern ein Fehlschlag). Aufrufer (heute: Tests; morgen: eine Provisionierungs-
  // Übersicht) lesen `_vorDepotVorlagenZertifikateBerichte()` und können „eingelassen" von
  // „abgelehnt" unterscheiden — genau der Maßstab, den die Entscheidung genannt hat. */
  _vorDepotVorlagenZertifikateBerichte = [];
  if (Array.isArray(_vorDepotVorlagenZertifikatePlan) && _vorDepotVorlagenZertifikatePlan.length) {
    for (const plan of _vorDepotVorlagenZertifikatePlan) {
      const defBericht = _vorlagenPlanDefinitionenAnwenden(ziel, plan);
      const vorlageBericht = _vorlagenZertifikatPlanAnwenden(ziel, plan);
      const feldeGesamt = (defBericht.defGesetzt || 0) + (defBericht.defAktualisiert || 0);
      _vorDepotVorlagenZertifikateBerichte.push(Object.assign({}, defBericht, vorlageBericht, {
        vorlageId: plan.vorlageId || null, anbieterId: plan.anbieterId || null,
        vollstaendigGescheitert: feldeGesamt === 0 && (vorlageBericht.vorlageAngelegt || vorlageBericht.vorlageAktualisiert),
      }));
    }
  }
  // v929: was beim Start nicht eingelassen wurde, wird hier gesagt — an der ersten Stelle, an der es eine Oberfläche gibt.
  try {
    const _vdText = importAnzeigeText(importAnzeigeModell('vor-depot-konfiguration', { ok: true, verworfene: _vorDepotVorlagenVerworfen }));
    importAnzeigeZeigen(_vdText);
  } catch (e) { /* die Meldung ist Zusatz; das Einlassen der übrigen bleibt davon unberührt */ }
}

/* REIN/testbar: einen Modul-Text einlassen. Nimmt den ROHTEXT einer Datei, damit derselbe
   Weg von einem Datei-Dialog, einem Test und einem künftigen Einlassknopf gefahren werden
   kann. Gibt IMMER ein Ergebnis zurück und wirft nie — ein kaputtes Modul ist ein Befund,
   kein Absturz.
   `data` wird nur bei Erfolg angefasst; ein abgelehntes Modul hinterlässt keine Spur. */
// U2-ADR-181 (27.08.2026, Markenneutralitäts-/Prüfstellen-Ausbau): `pruefstufe` — drei Werte,
// aus dem geprüften anbieterTyp der Kette abgeleitet, NICHT gespeichert/migriert (additiv,
// keine Bestandsdaten betroffen — alte UND neue Fälle laufen durch dieselbe Ableitung).
//   'intern'                    — Kette endet bei VIVODEPOT_KERN_ANBIETERTYP, direkt gegen den Anker,
//                                 oder läuft über die eigene Treuhand von Vivodepot (s. _istEigeneTreuhandKette).
//   'extern-geprueft:<rolle>'   — Kette läuft über eine Zwischenstufe (AUSGABESTELLE_ANBIETERTYP
//                                 ODER VIVODEPOT_PRUEFSTELLE_ANBIETERTYP); `rolle` kommt aus dem
//                                 optionalen `rolle`-Feld der Zwischenstufen-Nutzlast (`herausgeber`
//                                 = hat das Modul erstellt, `pruefer` = hat ein fremdes Modul nur
//                                 auditiert), Default `herausgeber` (heutiges vivodepot/ausgabestelle
//                                 fällt automatisch hier hinein).
//   'extern-ungeprueft'         — jede andere gültig verifizierte Kette (heute: ein direkt anker-
//                                 signiertes Zertifikat, dessen anbieterTyp weder Kern noch eine
//                                 Zwischenstufe ist — praktisch kein vorgesehener Modul-Einlassweg,
//                                 defensiver Fallback: nie eine höhere Stufe behaupten, als die
//                                 Kette hergibt).
/* VIVODEPOTS EIGENE TREUHAND-KETTE IST INTERN (16.09.2026, U2-ADR-416 Entscheidung 2).
   Die Sprachmodule von Vivodepot selbst werden je Version automatisch über die Treuhand signiert, nicht mehr
   mit dem Anker direkt. Bis hierher bekam jedes Bündel über eine Zwischenstufe `extern-geprueft`, und
   `eingelasseneModule` zählte es als fremd — gemessen am Betriebssatz-Bündel (vivodepot/anbieter unter
   vivodepot-ausgabestelle). Die Bürgerin sähe beim eigenen Sprachmodul von Vivodepot „außerhalb der
   Prüfkette".
   ENG GEFASST, drei Bedingungen zugleich: die Zwischenstufe ist eine AUSGABESTELLE (nicht Prüfstelle,
   nicht Behörde), ihre Kennung steht in EIGENE_AUSGABESTELLEN (vom Anker signiert, also nicht
   selbst behauptet), ohne abweichende `rolle`, und das Blatt trägt einen `vivodepot/`-Typ. Ein fremdes
   Blatt unter derselben Ausgabestelle bleibt `extern-geprueft:herausgeber`.
   EINE LISTE, KEIN EINZELWERT: eine zweite Signierende mit eigener Treuhand ist eine Zeile hier, mit
   der nächsten Version ausgeliefert — dieselbe Bauart wie WIDERRUFS_LISTE. Probe:
   tests/pruefstufe-eigene-treuhand-kette.test.js. */
const EIGENE_AUSGABESTELLEN = Object.freeze(['vivodepot-ausgabestelle']);
