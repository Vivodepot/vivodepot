/* BEREICHE-VERWAISTE-RETTEN-LESEN:BEGIN — generierter Bereich (tools/build-kennung-mapping-region.js); Quelle: vivodepot.html (_proIdentitaetUebernehmen, _bereicheVerwaisteRetten, U2-ADR-187) */
/* Wörtlich aus dem Kern — hier NICHT von Hand ändern, sondern im Kern, dann
   `node tools/build-kennung-mapping-region.js`. Eine Namens-Anpassung: bereichsModulPruefen
   heißt hier bereichsModulPruefenLesen (s. Kommentar an VERWAISTE_BEGIN im Werkzeug).
   ABWEICHUNG ZUM KERN (U2-ADR-187, dort benannt): _bereicheVerwaisteRetten formuliert einen
   Vorrang-Fall als „Bürgerin war schneller — nicht überschreiben" — ein Szenario laufender,
   konkurrierender Bearbeitung, die es in einer read-only Lese-App PER DEFINITION nicht gibt
   (eine Sitzung, ein Laderaum, kein Schreibweg). Der Code bleibt unverändert (harmlos: der
   Zweig kann hier nie zwei widersprüchliche Werte vorfinden), nur das Szenario selbst tritt
   in der Lese-App nie ein. Zweitens: die Rettung wird bei JEDEM Öffnen neu berechnet, nie in
   eine Datei zurückgeschrieben (keine Schreibfähigkeit) — anders als im Kern, wo ein
   nachfolgendes Sichern den geretteten Zustand dauerhaft macht. */
const _PRO_IDENTITAET_FRUEHER = inhaltAusModul('pro-identitaet-frueher', 'objekt');
function _proIdentitaetUebernehmen(ziel) {
  try {
    if (!ziel || typeof ziel !== 'object') return ziel;
    const { von: bereichAlt, nach: bereichNeu, felder } = _PRO_IDENTITAET_FRUEHER;
    if (!bereichAlt) return ziel;                    // ohne das Modul zieht nichts um; die Rettung danach behält die Werte
    const leer = (w) => w == null || w === '' || (Array.isArray(w) && !w.length);
    if (!ziel.sektoren || typeof ziel.sektoren !== 'object') ziel.sektoren = {};
    const quellen = [['sektoren', ziel.sektoren], ['bereicheVerwaist', ziel.bereicheVerwaist]];
    for (const [name, ablage] of quellen) {
      const quelle = ablage && typeof ablage === 'object' ? ablage[bereichAlt] : null;
      if (!quelle || typeof quelle !== 'object') continue;
      const identity = (ziel.sektoren[bereichNeu] && typeof ziel.sektoren[bereichNeu] === 'object') ? ziel.sektoren[bereichNeu] : (ziel.sektoren[bereichNeu] = {});
      for (const [von, nach] of Object.entries(felder)) {
        if (!Object.prototype.hasOwnProperty.call(quelle, von)) continue;
        const wert = quelle[von];
        if (leer(wert)) { delete quelle[von]; continue; }
        if (leer(identity[nach])) { identity[nach] = wert; delete quelle[von]; continue; }
        if (identity[nach] === wert) delete quelle[von];
      }
      if (!Object.keys(quelle).length) {
        delete ablage[bereichAlt];
        if (name === 'bereicheVerwaist' && ziel.bereicheVerwaistIdentitaet) delete ziel.bereicheVerwaistIdentitaet[bereichAlt];
        if (ziel.bereichsIdentitaeten) delete ziel.bereichsIdentitaeten[bereichAlt];
      }
    }
    const fach = ziel.abWerkMitschrift && ziel.abWerkMitschrift.bereichsErsatz;
    if (fach && typeof fach === 'object' && fach.neu && typeof fach.neu === 'object'
        && Object.prototype.hasOwnProperty.call(fach.neu, bereichAlt)) {
      const nochWerte = ['sektoren', 'bereicheVerwaist'].some((n) => ziel[n] && ziel[n][bereichAlt]);
      if (!nochWerte) delete fach.neu[bereichAlt];
      if (Array.isArray(fach.ersetzt)) fach.ersetzt = fach.ersetzt.filter((id) => id !== bereichNeu);
    }
  } catch (_) { /* eine Übernahme darf das Öffnen nie brechen */ }
  return ziel;
}
function _bereicheVerwaisteRetten(ziel, keep) {
  try {
    if (!ziel || typeof ziel !== 'object') return ziel;
    const index = (typeof SEKTOR_BY_ID === 'object' && SEKTOR_BY_ID) ? SEKTOR_BY_ID : null;
    if (!index) return ziel;                         // Bereichsliste nicht lesbar → nichts anfassen
    /* A389: „bekannt" ist NICHT nur die Laufzeit-Registry. Ein Depot trägt seine angedockten
       Bereiche selbst (`data.bereichsModule[]`), und `depotNormalisieren` läuft auch dort, wo
       noch nichts angemeldet wurde — beim Import, in Proben, in Werkzeugen. Wer hier allein
       der Registry glaubte, räumte die Werte eines mitgereisten Bereichs in den Rettungsslot
       und meldete das als Rettung. Darum wird die Liste des DEPOTS mitgelesen. */
    const bekannt = Object.create(null);
    for (const k of Object.keys(index)) bekannt[k] = true;
    /* Umbauplan „Englisch vor v1", Plan-Commit 3: die Registry (SEKTOR_BY_ID/bereicheAlle) trägt
       bis zum Bereichs-Umbau (Plan-Commit G) weiter die ALTEN deutschen Bereichs-Ids. Ab Schema 81
       heißen die Sektoren-Schlüssel im Depot aber schon englisch (KENNUNG_MAPPING.bereichNeu) —
       ohne diese Zeile hielte diese Stufe jeden umbenannten Bereich für einen fremden/verwaisten
       und räumte ihn beim NÄCHSTEN Normalisieren komplett in bereicheVerwaist (Datenverlust am
       sichtbaren Ort, nicht im Depot selbst — aber genau das soll diese Rettungs-Stufe verhindern,
       nicht auslösen).
       DIESELBE Zeile trägt bewusst auch `bereichNeu`s Gegenstück `bereichAlt`: diese Stufe läuft
       bei JEDEM Öffnen und liegt in `depotNormalisieren` VOR der Schema-80→81-Umschreibung (s.
       dort) — ein Bestandsdepot unterhalb Schema 81 trägt an dieser Stelle in DERSELBEN
       Normalisierungs-Runde noch die deutschen Bereichs-Schlüssel (z. B. `vorsorge`). Ohne diese
       Zeile hielte diese Stufe SIE für verwaist und räumte den Altinhalt nach
       `bereicheVerwaist.vorsorge`, bevor die Umschreibung weiter unten ihn je erreicht — der
       Altinhalt würde für die laufende App unsichtbar, statt nach advanceCare.provisionInstruments
       zu wandern (gefunden 14.09.2026). Für ein bereits auf
       Schema 81 stehendes Depot sind die deutschen Schlüssel in `ziel.sektoren` nie mehr vorhanden
       (die Umschreibung entfernt sie), die Zeile schützt darum nie einen echten Fremdschlüssel. */
    if (Array.isArray(KENNUNG_MAPPING)) {
      for (const _z of KENNUNG_MAPPING) {
        if (_z && _z.bereichNeu) bekannt[_z.bereichNeu] = true;
        if (_z && _z.bereichAlt) bekannt[_z.bereichAlt] = true;
      }
    }
    if (Array.isArray(ziel.bereichsModule) && typeof bereichsModulPruefenLesen === 'function') {
      for (const m of ziel.bereichsModule) {
        let g = null;
        try { g = bereichsModulPruefenLesen(m); } catch (_) { g = null; }
        if (!g || !g.gueltig) continue;
        for (const b of g.bereiche) bekannt[b.id] = true;
      }
    }
    /* Befund KATALOG-BEREICH-VERWAIST (09.11.2026): ein Bereich des gebackenen Katalogs ist bekannt, auch wenn dieses Produkt ihn nicht
       einbäckt und die Umbenennungsliste oben ihn nicht nennt. Sonst läge sein Inhalt im Rettungsslot statt an seinem Platz. */
    if (typeof _BEREICHE_NATIV_DEFINITIONEN === 'object') for (const k of Object.keys(_BEREICHE_NATIV_DEFINITIONEN)) bekannt[k] = true;
    if (!ziel.sektoren || typeof ziel.sektoren !== 'object') ziel.sektoren = {};
    if (!ziel.bereicheVerwaist || typeof ziel.bereicheVerwaist !== 'object') ziel.bereicheVerwaist = {};
    // U2-ADR-187: die Identität reist mit, gleiches Umzugsmuster wie bei den Felddefinitionen
    // (`feldDefinitionenVerwaist`) — eigener Namensraum, kein Zusatzschlüssel in `bereicheVerwaist`
    // selbst (das ist ein FLACHER `{feldId: wert}`-Raum; ein Schlüssel wie `label` dort wäre von
    // einem echten, gleichnamigen Feld nicht zu unterscheiden).
    if (!ziel.bereicheVerwaistIdentitaet || typeof ziel.bereicheVerwaistIdentitaet !== 'object') ziel.bereicheVerwaistIdentitaet = {};

    const hatWert = (o) => o && typeof o === 'object'
      && Object.keys(o).some(k => { const v = o[k]; return v != null && v !== '' && !(Array.isArray(v) && !v.length); });

    // HINAUS
    for (const id of Object.keys(ziel.sektoren)) {
      if (Object.prototype.hasOwnProperty.call(bekannt, id)) continue;
      const inhalt = ziel.sektoren[id];
      if (!hatWert(inhalt)) { delete ziel.sektoren[id]; continue; }   // leere Hülle: nichts zu retten
      const bisher = ziel.bereicheVerwaist[id];
      /* GERETTETE-ANGABE-VERDRAENGT-NEUERE (27.12.2026, HIGH): the entry kept earlier won here, and what the person entered later was gone (U2-ADR-168: nothing
         entered is lost). The later one stands here now, a different earlier one goes to the note, with the name of its field. Test: tests/kept-entry-and-later-entry.test.js. */
      const former = (bisher && typeof bisher === 'object') ? bisher : {}, names = Object(Object((ziel.bereicheVerwaistIdentitaet || {})[id]).felder);
      const later = Object.fromEntries(Object.entries(inhalt).filter(([key]) => !(key in former) || hatWert({ [key]: inhalt[key] })));
      for (const key of Object.keys(former)) {
        if (!(key in later) || !hatWert({ [key]: former[key] }) || JSON.stringify(later[key]) === JSON.stringify(former[key])) continue;
        if (keep) keep(ziel, names[key] || id, former[key]);   // the reader passes none, it writes nothing down
      }
      ziel.bereicheVerwaist[id] = Object.assign({}, former, later);
      delete ziel.sektoren[id];
      // Letzter bekannter Name/Icon, falls vorhanden — Bestandsdepots, die diesen Bereich schon
      // vor U2-ADR-187 verloren haben, tragen hier nichts nach; das ist der ehrlich benannte,
      // rückwirkende Rest (s. Bericht/ADR), nicht stillschweigend aufgefüllt.
      if (ziel.bereichsIdentitaeten && ziel.bereichsIdentitaeten[id] && !ziel.bereicheVerwaistIdentitaet[id]) {
        ziel.bereicheVerwaistIdentitaet[id] = ziel.bereichsIdentitaeten[id];
      }
    }

    /* DER FREMDSCHLÜSSEL (Zug 4) — `data.feldDefinitionen[].sektorId` war ein FREIER WERT.
       Gemessen an drei Stellen (`vivodepot.html:16499`, `:17286`, `vivodepot-lesen.html:3582`)
       wird er ausschliesslich per Gleichheit gefiltert. Zeigt er auf einen Bereich, den es
       nicht (mehr) gibt, RENDERT das Feld einfach nicht — es verschwindet, ohne dass irgendwo
       etwas meldet. Zusammen mit dem Wert, den Teil A rettet, wäre die Definition dazu verloren
       gewesen: der Wert läge im Rettungsslot und niemand wüsste mehr, welches Feld das war.
       Darum reisen sie ab jetzt gemeinsam. Auch hier: Umzug, keine Löschung. */
    if (Array.isArray(ziel.feldDefinitionen)) {
      if (!Array.isArray(ziel.feldDefinitionenVerwaist)) ziel.feldDefinitionenVerwaist = [];
      const bleiben = [];
      for (const def of ziel.feldDefinitionen) {
        if (def && typeof def === 'object' && def.sektorId != null
            && !Object.prototype.hasOwnProperty.call(bekannt, def.sektorId)) {
          ziel.feldDefinitionenVerwaist.push(def);
        } else bleiben.push(def);
      }
      if (bleiben.length !== ziel.feldDefinitionen.length) ziel.feldDefinitionen = bleiben;
    }
    if (Array.isArray(ziel.feldDefinitionenVerwaist) && ziel.feldDefinitionenVerwaist.length) {
      if (!Array.isArray(ziel.feldDefinitionen)) ziel.feldDefinitionen = [];
      const nochVerwaist = [];
      for (const def of ziel.feldDefinitionenVerwaist) {
        if (def && typeof def === 'object' && Object.prototype.hasOwnProperty.call(bekannt, def.sektorId)) {
          // Rückkehr nur, wenn nicht inzwischen eine gleichnamige Definition da ist — sonst
          // entstünden zwei Definitionen auf EINEM Wert-Slot (der Fehler, den der Übersetzer
          // beim Import als 'id-kollision' ausdrücklich verhindert).
          const schonDa = ziel.feldDefinitionen.some(d => d && d.sektorId === def.sektorId && d.feldId === def.feldId);
          if (!schonDa) { ziel.feldDefinitionen.push(def); continue; }
        }
        nochVerwaist.push(def);
      }
      ziel.feldDefinitionenVerwaist = nochVerwaist;
    }

    // ZURÜCK
    for (const id of Object.keys(ziel.bereicheVerwaist)) {
      if (!Object.prototype.hasOwnProperty.call(bekannt, id)) continue;
      const gerettet = ziel.bereicheVerwaist[id];
      if (!gerettet || typeof gerettet !== 'object') { delete ziel.bereicheVerwaist[id]; continue; }
      if (!ziel.sektoren[id] || typeof ziel.sektoren[id] !== 'object') ziel.sektoren[id] = {};
      const ziellage = ziel.sektoren[id];
      const rest = {};
      for (const feldId of Object.keys(gerettet)) {
        const vorhanden = ziellage[feldId];
        if (vorhanden == null || vorhanden === '') ziellage[feldId] = gerettet[feldId];
        else rest[feldId] = gerettet[feldId];        // Bürgerin war schneller — nicht überschreiben
      }
      if (Object.keys(rest).length) ziel.bereicheVerwaist[id] = rest;
      else delete ziel.bereicheVerwaist[id];
      // Der Slot räumt sich mit — `_sektorIndexNeuBauen` schreibt für einen wieder bekannten,
      // angedockten Bereich ohnehin sofort einen frischen `bereichsIdentitaeten`-Eintrag.
      if (ziel.bereicheVerwaistIdentitaet && !ziel.bereicheVerwaist[id]) delete ziel.bereicheVerwaistIdentitaet[id];   // what is left keeps its names
    }
  } catch (e) { /* defensiv: eine Rettung darf das Laden nie brechen */ }
  return ziel;
}

/* ── U2-ADR-187 — verwaiste Bereiche lesbar zusammenführen, OHNE `bereicheAlle()` zu erweitern ──
   Bewusst eine EIGENE Funktion, kein Zusatz an `bereicheAlle()`: der Kommentar über
   `_bereicheVerwaisteRetten` macht „gilt nicht als gültiger Bereich" ausdrücklich zur
   Zusicherung — Zähler, Export-Mapping und Vollständigkeits-Prüfungen hängen an `bereicheAlle()`
   und dürfen einen verwaisten Bereich weiterhin nicht mitzählen. Wer ihn ANZEIGEN will (Sidebar,
   Gesamt-PDF, Herausgeben-Weg — Entscheidung je Aufrufstelle liegt noch als Produktentscheidung, s. ADR),
   liest hier.

   Fehlt die Identität (Bestandsdepot, verwaist VOR U2-ADR-187 — gemessen heute: kein einziger
   Fall, s. ADR), wird ein Anzeigename aus der ID selbst abgeleitet — Notlösung, ausdrücklich als
   solche markiert (`identitaetRekonstruiert: true`), niemals als der ursprüngliche Name
   ausgegeben. */
/* BEREICHE-VERWAISTE-RETTEN-LESEN:END */
