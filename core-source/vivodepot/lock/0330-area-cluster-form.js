
/* _BEREICH_CLUSTER_FORM und BEREICH_CLUSTER_REIHENFOLGE hierher vorgezogen (17.09.2026) —
   TDZ-Fund: bereichsModulPruefen() ruft ueber _bereichClusterPruefen() (s. u.) beide Konstanten
   ab und wird selbst top-level ueber buergermodulBuendelAnwenden(BUERGERMODUL_BUENDEL) waehrend
   des Boot-Vorgangs aufgerufen — vor der urspruenglichen Deklarationsstelle im Datei-Verlauf.
   Bisher unsichtbar, weil der Kanon-Buendel `bereichsErsatz` nie befuellt; die Kette feuert erst,
   wenn ein echter bereichsErsatz.neu-Eintrag mit `cluster` im Buendel steht. Nur die zwei
   Deklarationen ziehen um, nichts sonst — Definition und Nutzung von _bereichClusterPruefen
   bleiben unveraendert an ihrer Stelle. */
const _BEREICH_CLUSTER_FORM = /^[a-z][a-z0-9-]{1,39}$/;
// The groups of the product in their order (module `bereich-ablauf`, `groups`: id and text key); 'module' is the group of the core for the rest.
const BEREICH_CLUSTER_REIHENFOLGE = Object.freeze((_BEREICH_ABLAUF.groups || []).map((g) => g.id).concat('module'));
function bereichsModulPruefen(modul, opt) {
  const abWerk = !!(opt && opt.abWerk);
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', bereiche: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (BEREICH_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', bereiche: null, verworfene };
  }
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) {
    return { gueltig: false, grund: 'herkunft', bereiche: null, verworfene };
  }
  /* Schnitt Glied 5 (23.08.2026, A484): `bereiche` ist seither ein OBJEKT, Schlüssel = Bereichs-ID
     — dieselbe Form wie `arten` (institutionsArt) und `typen` (rechtsraum). Vorher die einzige
     Liste unter den fünf Einlass-Registern (Befund A484: „arten ist ein Objekt, bereiche eine
     Liste — dieselbe Sache, zwei Formen"). Gemessen (nicht geraten): 32 Bestandsstellen bauen
     `bereiche` als Liste, 128 bauen `arten`/`typen`/`texte` als Objekt — die Liste zieht den
     größeren Bestand um, das Objekt gewinnt. Ein doppelter Schlüssel innerhalb EINES Moduls ist
     jetzt strukturell unmöglich (ein Objektliteral kann ihn gar nicht tragen) — die frühere
     `gesehen`-Prüfung entfällt darum ersatzlos, nicht nur ungenutzt; der CROSS-Modul-Fall (zwei
     verschiedene Module, dieselbe ID) bleibt unverändert in `_bereichsModuleAusDepotAnmelden`. */
  if (!modul.bereiche || typeof modul.bereiche !== 'object' || Array.isArray(modul.bereiche)) {
    return { gueltig: false, grund: 'bereiche', bereiche: null, verworfene };
  }
  const _sprGrund = _modulSpracheGrund(modul);   // 1.0a
  if (_sprGrund) return { gueltig: false, grund: _sprGrund, bereiche: null, verworfene };
  const bereiche = [];
  for (const id of Object.keys(modul.bereiche)) {
    const roh = modul.bereiche[id];
    if (!roh || typeof roh !== 'object') { verworfene.push({ id, grund: 'kein-objekt' }); continue; }
    if (!_BEREICH_ID_FORM.test(id)) { verworfene.push({ id, grund: 'id' }); continue; }
    /* EINGEENGT AUF DAS EIGENE PRODUKT (18.09.2026, Produktentscheidung wörtlich: „eine Akte bringt ihre
       Kennungen mit. Wenn ich eine Datei von ungarischen Hebammen oder schottischen
       Schafzüchtern in einem japanischen privat-depot Produkt öffne, dann geht das!"). Bis
       hierher prüfte diese Zeile gegen `BEREICH_IDS_EINGEBAUT` — ALLE nativen IDs JEDES
       Vivodepot-Produkts, nicht nur die dieses einen. Damit verlor eine Privat-Akte beim Öffnen
       in Pro alle zwölf ihrer nativen Bereiche bis auf `identity` (housing, health, assets, …) —
       still, ohne Absturz, ohne Meldung (Befund: `privat-in-pro-zwoelf-bereiche-verschlossen-
       2026-09-18.md`).

       DIE REGEL (Produktentscheidung), EINFACHER ALS DER VORSCHLAG, DER VORLAG: eine Kaperung ist die
       Neudefinition einer Kennung, die DIESES PRODUKT SELBST FÜHRT — eine Kennung, die dem
       Produkt unbekannt ist, ist keine Kaperung, sondern der Inhalt der Akte. `SEKTOREN` ist
       genau diese Grenze: ein EINMALIGER, eingefrorener Spiegel des eigenen, ab Werk gebackenen
       Katalogs (gesetzt einmal beim Booten, vor jedem Depot — s. dort, „EINMALIGER Spiegel").
       Er wächst NICHT, wenn später ein fremdes Modul andockt — anders als `SEKTOR_BY_ID`, das
       genau deshalb hier NICHT verwendet wird: ein bereits einmal angedocktes fremdes Modul
       darf beim zweiten Öffnen derselben Datei nicht plötzlich als „eigen" gelten und
       zurückgewiesen werden, das wäre dieselbe Naht nur eine Ebene tiefer.

       DER RIEGEL BLEIBT VOLLSTÄNDIG: steht die Kennung in `SEKTOREN` (bei Pro heute nur
       `identity`), gewinnt weiterhin das Programm — dieselbe Rangfolge vom 08.09.2026, die
       ohnehin überall gilt. Nichts wird hier gelockert, nur der Geltungsbereich korrigiert:
       produktweit statt katalogweit. Rot-Beweise in beide Richtungen: tests/
       privat-bereiche-in-pro-verschlossen.test.js (wird mit dieser Änderung erwartungsgemäß
       ROT und ist damit an ihrem vorgesehenen Ende, s. deren eigener Kopf-Kommentar). */
    if (!abWerk && SEKTOREN.some((s) => s.id === id)) { verworfene.push({ id, grund: 'reserviert' }); continue; }
    /* Reiner Text (16.09.2026): ein Bereich trägt Beschriftungen an vielen Stellen (Label, Sektionen,
       Felder, Hinweise, Einführung) — jede Zeichenkette darin ist reiner Text, sonst fällt der ganze
       Bereich, benannt mit den Stellen. Gemessen: kein eigenes Bündel trägt hier HTML. */
    const _html = _nichtReineTextStellen(roh, '');
    if (_html.length) { verworfene.push({ id, grund: 'kein-reiner-text', stellen: _html }); continue; }
    /* ── DAS LABEL DARF AUS DEM TEXTSATZ KOMMEN (08.09.2026) ────────────────
       GEMESSEN, und es ist der Kern dieses Zuges: die Eintraege des eingebetteten Buendels
       tragen GAR KEIN Label — weder am Bereich noch an den Sektionen (`label: undefined`,
       an allen dreizehn nativen Bereichen). Jede Beschriftung kommt aus dem Textsatz.

       Der Einlassweg verlangte dagegen ein Inline-Label und verwarf sonst mit
       `kein-label`. Damit konnte ein Buendel-Eintrag den neuen Traeger gar nicht passieren —
       die erste Abweichung, die der Weg-gegen-Weg-Vergleich gefunden hat.

       EIN INLINE-LABEL ZU VERLANGEN WAERE DER FALSCHE AUSWEG: es froere deutschen Text in
       jedes Template ein, genau gegen den der lebendige Getter gebaut ist. Ein Template, dessen
       Rubrik im Textsatz steht, braucht keinen zweiten Ort dafuer.

       DIE GRENZE BLEIBT TROTZDEM SCHARF: weggelassen werden darf das Label nur, wenn der
       Textsatz die Kennung `<id>.label` TATSAECHLICH kennt. Ein fremdes Modul mit einer ID,
       die dort niemand kennt, faellt weiterhin mit `kein-label` — sonst entstuende ein
       Bereich ohne jede Beschriftung, und das ist der Zustand, den diese Pruefung seit jeher
       verhindert. Gemessen wird der Satz, nicht die Absicht. */
    const label = typeof roh.label === 'string' ? roh.label.trim() : '';
    if (!label) {
      let ausSatz = null;
      // Der Satz des Produkts samt den Namen der ab Werk bekannten Bereiche, die das Rezept mitgibt (AB_WERK_BEREICHE_BEKANNT.texte).
      try { ausSatz = _bereichLabelText(id, null); } catch (_) { ausSatz = null; }
      if (!(typeof ausSatz === 'string' && ausSatz.trim())) {
        verworfene.push({ id, grund: 'kein-label' }); continue;
      }
    }
    const m = bereichMerkmalePruefen(roh.merkmale);
    const r = bereichRollenPruefen(roh.rollen);
    for (const v of m.verworfen) verworfene.push({ id, grund: 'merkmal', was: v });
    for (const v of r.verworfen) verworfene.push({ id, grund: 'rolle', was: v });
    /* BIS ZUM 08.09.2026 STAND HIER `sektionen: Object.freeze([])`, mit dem Kommentar, das sei
       „kein Platzhalter, sondern die Aussage: dieser Bereich traegt keine eingebauten Felder".
       Die Aussage war richtig — und sie war die halbe Naht, an der der ganze 08.09.
       entlanggelaufen ist: ein Bereichs-Modul konnte einen Bereich tragen, aber keine Felder;
       eine Vorlage konnte Felder tragen, aber keinen Bereich. Pro brauchte beides, also zwei
       Mechanismen, deren Reihenfolge von Hand stimmen musste.

       DIE FORM, DIE HIER EINZIEHT, IST NICHT ERFUNDEN: das eingebettete Buendel traegt Bereich
       UND Felder seit jeher zusammen (`BUERGERMODUL_BUENDEL.bereiche[<id>].sektionen[].felder[]`,
       gemessen an allen dreizehn nativen Bereichen). Der Einlassweg bekommt hier dieselbe
       Gestalt — ein Weg, eine Reihenfolge, keine Naht.

       RUECKWAERTS VERTRAEGLICH: ohne `sektionen` bleibt es beim leeren Array und damit bei der
       alten Aussage. Ein Bestands-Modul aendert sein Verhalten um kein Zeichen. */
    /* ── WAS EINEN BEREICH SONST NOCH AUSMACHT (08.09.2026) ──────────────────
       DER ANLASS IST EINE EIGENE FALSCHE ZAHL. Stufe 1 meldete „0 unerklaerte Abweichungen"
       — wahr fuer das, was gemessen wurde (Rubrik, Icon, Sektionen, Feld-Definitionen), und
       falsch als Satz ueber das Produkt. Beim ersten echten Umzug (Stufe 2, `wohnen`) fielen
       110 Proben: der Traeger liess sieben Schluessel fallen, die keine Feld-Messung sieht.

       Sie reisen jetzt mit, jeder mit seinem Grund:
         format             der Ausgabe-Typ des Bereichs (alle dreizehn tragen ihn)
         einfuehrungstext   Buergertext ueber dem Bereich (zwoelf)
         exporte            welche Ausgabewege dieser Bereich anbietet (acht)
         wizards            REFERENZ auf Wizard-IDs, kein Inhalt (acht)
         standardDokumente  die Dokumente, die dieser Bereich fuehrt (sieben)
         deckblatt          Foto- und Namensfelder fuers Deckblatt (nur identitaet)
         wizardId           der Wizard, der diesen Bereich fuellt (nur vorsorge)

       DAMIT WAECHST DER TRAEGER von „Bereich plus Felder" auf „Bereich mit allem, was ihn
       ausmacht". Das ist kein Umfangswachstum, sondern die Entscheidung selbst: Templates
       KONSTITUIEREN das Modul, und ein Bereich ohne seine Wizards ist ein halber Bereich.
       Es steht hier, damit es benannt ist und nicht nebenbei entsteht. */
    const mit = {};
    for (const k of ['format', 'standardDokumente', 'deckblatt', 'wizardId', 'wizards']) {
      if (roh[k] !== undefined) mit[k] = roh[k];
    }
    /* Der Cluster, in dem der Bereich in der Navigation steht (17.09.2026): eine Kennung und eine
       Überschrift als Rückfall — dieselbe Form wie ein Bereich aus dem Bereichsersatz. */
    const clusterRoh = _bereichClusterPruefen(roh);
    if (clusterRoh) {
      mit.cluster = clusterRoh.cluster;
      if (clusterRoh.clusterTitel) mit.clusterTitel = clusterRoh.clusterTitel;
      if (clusterRoh.clusterRang !== null) mit.clusterRang = clusterRoh.clusterRang;
    }
    /* `einfuehrungstext` steht wie `hint` NICHT im Bündel-Eintrag — auch er ist eine
       Textsatz-Art und kommt aus dem Satz (`<bereich>.einfuehrungstext`, zwölf der damals dreizehn
       Bereiche tragen ihn). Derselbe lebendige Getter, dieselbe Reihenfolge: Satz zuerst,
       mitgeliefertes Inline zuletzt. */
    const einfInline = (typeof roh.einfuehrungstext === 'string' && roh.einfuehrungstext.trim())
      ? roh.einfuehrungstext : null;
    /* `navUnterzeile` fehlte hier bis 10.09.2026 ganz — weder Eigenschaftsliste noch Getter,
       darum verwarf ein andockendes Modul sie stillschweigend (leer, kein Fehler, kein
       Eintrag in `verworfene`). Dieselbe Reihenfolge wie `einfuehrungstext` direkt darüber:
       Satz zuerst, mitgeliefertes Inline zuletzt. Der Fund gehört U2-ADR-287s Pro-Auftrag
: Pro's sieben Pro-Bereiche brauchten diesen Getter, um überhaupt eine
       Unterzeile zeigen zu können — vorher strukturell unmöglich, empirisch geprüft. */
    const navUnterzeileInline = (typeof roh.navUnterzeile === 'string' && roh.navUnterzeile.trim())
      ? roh.navUnterzeile : null;
    const exp = _templateExportePruefen(id, roh.exporte, verworfene);
    if (exp !== undefined) mit.exporte = exp;

    /* EINGEBAUTE BEREICHE WERDEN NICHT EINGEFROREN (Stufe 2, 09.09.2026) — und das ist die
       DRITTE Stelle desselben Musters an einem Tag.

       Das Einfrieren härtet gegen Mutation durch fremden Code: ein ANGEDOCKTES Modul soll
       seinen Bereich nicht nachträglich verändern können. `tests/bereich-label-schaltet-mit`
       hält das ausdrücklich fest — für einen angedockten Bereich, und dort bleibt es.

       Für einen EINGEBAUTEN Bereich gibt es nichts zu härten: er ist Teil dieses Produkts.
       Er kam bis Stufe 2 aus dem Bündel, wo er nie gefroren war — gemessen: `identitaet` ist
       erweiterbar. Ein migrierter Bereich, der es plötzlich nicht mehr wäre, verhielte sich
       zur Laufzeit ANDERS als ein eingebauter, und genau das darf ein Umzug nicht tun.
       Gefunden hat es eine Probe, die `wohnen.rollen` setzt und an `Cannot assign to read
       only property` scheiterte.

       DAS MUSTER, dreimal an einem Tag: `angedockt` (Verwaisungs-Schnappschuss), `herkunft`
       (Fremdmarken-Rahmen) und hier das Einfrieren haben alle „kam über ein Modul" mit „ist
       fremd" verwechselt. Solange nur Fremdmodule über den Träger kamen, war das
       gleichbedeutend. Seit ein EINGEBAUTER Bereich denselben Weg nimmt, ist es das nicht
       mehr — und die Grenze ist überall dieselbe: `BEREICH_IDS_EINGEBAUT`. */
    const fertigerBereich = {
      id, icon: _modulIconPruefen(roh, id, verworfene, 'folder'),
      sektionen: _templateSektionenPruefen(id, roh.sektionen, verworfene),
      /* NUR SETZEN, WAS DER BEREICH WIRKLICH TRÄGT (Stufe 2, 09.09.2026).

         Bis hierher setzte der Träger `merkmale` und `rollen` IMMER — auch leer. Für ein
         angedocktes Modul fiel das nie auf; ein Bündel-Bereich ohne diese Schlüssel hat sie
         schlicht nicht. Beim ersten migrierten Bereich wurde daraus ein sichtbarer
         Unterschied: das erzeugte VD-Privat-Struktur-Bündel trug bei `wohnen` plötzlich
         `"merkmale":[],"rollen":{}`, wo vorher nichts stand — der Träger REICHERTE AN.

         Gefunden hat es der Drift-Wächter des Erzeugers, und die Auflage dazu hat sich
         bewährt: erst prüfen, warum er rot wird, statt den Ausgabestand neu zu backen. Neu
         gebacken hätte die Anreicherung im ausgelieferten Artefakt eingefroren.

         `bereichMerkmalePruefen`/`bereichRollenPruefen` normalisieren `undefined` ohnehin —
         beide Lesestellen im Kern gehen durch sie hindurch, sonst wäre der Bündel-Weg längst
         gestolpert. Weglassen ist damit gefahrlos und stellt die Zusicherung wieder her:
         derselbe Inhalt über den neuen Träger, ohne Zutat. */
      ...(m.merkmale && m.merkmale.length ? { merkmale: Object.freeze(m.merkmale) } : {}),
      ...(r.rollen && Object.keys(r.rollen).length ? { rollen: Object.freeze(r.rollen) } : {}),
      ...mit,
      get einfuehrungstext() {
        let t = null;
        try { t = textLesen(id + '.einfuehrungstext'); } catch (_) { t = null; }
        if (typeof t === 'string' && t.trim()) return t;
        return einfInline === null ? undefined : einfInline;
      },
      // Wortgleiche Reihenfolge wie `einfuehrungstext` direkt darüber — Satz zuerst, Inline
      // zuletzt, `undefined` wenn keins von beidem greift (nicht jeder Bereich trägt eine).
      get navUnterzeile() {
        let t = null;
        try { t = textLesen(id + '.navUnterzeile'); } catch (_) { t = null; }
        if (typeof t === 'string' && t.trim()) return t;
        return navUnterzeileInline === null ? undefined : navUnterzeileInline;
      },
      angedockt: true, herkunft: modul.herkunft,
      // Posten 3/1.1b — GETTER (kein neuer Render-Mechanismus, reines JS, derselbe Kunstgriff
      // wie `todesfall-uebernahme.bloecke`): die Rubrik schaltet mit der aktiven Sprache mit,
      // ohne dass das Modul neu registriert werden muss. `label` ist damit KEIN Datenfeld mehr
      // an diesem Objekt — 70 Lesestellen im Kern lesen `.label` unverändert, ein Getter ist von
      // einem String nicht zu unterscheiden.
      get label() { return _bereichLabelText(id, label); },
    };
    bereiche.push(BEREICH_IDS_EINGEBAUT.includes(id) ? fertigerBereich : Object.freeze(fertigerBereich));
  }
  if (!bereiche.length) return { gueltig: false, grund: 'leer', hinweis: _einlassHinweisFuerLeer(verworfene), bereiche: null, verworfene };
  return { gueltig: true, grund: null, bereiche, verworfene };
}

// Aktualisieren-statt-Einfrieren, wörtlich wie bei Textsatz, Rechtsraum, Arten und Format.
function bereichsModulEinbetten(bestehende, neu) {
  /* NACH KENNUNG, NICHT NACH HERKUNFT (08.09.2026). Bis heute stand hier
     `m.herkunft === neu.herkunft` — damit konnte ein Anbieter genau EIN Bereichs-Modul
     haben, und ein zweites verdraengte das erste STILL und vollstaendig. Eine Kammer mit mehreren Templates verlor alle bis auf eines lautlos. `_bereichsModulKennung` faellt auf
     die Herkunft zurueck, wo keine Kennung steht: Bestands-Module verhalten sich unveraendert,
     zwei Templates DESSELBEN Autors koennen aber nebeneinander leben.

     Die uebrigen sieben herkunftsgeschluesselten Register bleiben unangetastet — sie tragen
     je Anbieter tatsaechlich EINE Sache (eine Marke, ein Blattformat, eine Erscheinung). Nur
     Bereiche sind die Menge, aus der ein Modul besteht. */
  const kNeu = _bereichsModulKennung(neu);
  return _einbettenMitFassung(bestehende, neu, (m) => m && _bereichsModulKennung(m) === kNeu);
}
// U2-ADR-246: wörtlicher Spiegel der Funktion oben, für Situationen statt Bereiche.
function situationsModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.herkunft === neu.herkunft);
}

/*, Ab-Werk-Rangfolge (08.09.2026) — DAS AB-WERK-BEREICH: dasselbe Prinzip wie bei
   logikModul (Ab-Werk-Saat < Bürgerin, noch kein signierter Vor-Depot-Zwischenschritt für diesen
   Typ). `AB_WERK_BEREICH_QUELLEN` ist LEER im nativen Gerüst — ein konfektioniertes Produkt (z. B.
   Pro) bringt seine eigenen Bereiche (Sektor-IDs, die kein natives SEKTOR_BY_ID kennt) ab Werk
   mit, indem es diese Konstante beim Bauen befüllt.

   WARUM DAS VOR logikModul LAUFEN MUSS (08.09.2026): ein Pro-Logikmodul referenziert
   seinen eigenen Sektor (z. B. 'pro-vertretung-vollmachten') in `modul.sektor` UND in jedem
   `datenSchema`-Eintrag — `logikModulPruefen` prüft das GEGEN `SEKTOR_BY_ID`, das erst nach
   `_sektorIndexNeuBauen()` (am Ende von `_bereichsModuleAusDepotAnmelden`) den neuen Sektor
   kennt. Läuft die Bereichs-Saat NACH der Logikmodul-Saat, fällt ein Pro-Logikmodul durch einen
   Sektor, den es selbst erst mitbringt — s. `_alleModulRegisterAusDepotAnmelden`, dort steht die
   Reihenfolge fest verdrahtet, nicht dem Zufall der Funktionsliste überlassen. Zwischen den
   Markern nur die Nutzlast (ein Literal-Array, keine Logik) — dieselbe Auflage wie bei
   AB_WERK_SPRACHE_PRODUKT/AB_WERK_LOGIK_MODUL_QUELLEN (08.09.2026, „Antwort ist (d)"). */
/* DIE EINGEBAUTEN BEREICHE ALS TEMPLATES (Stufe 2, 09.09.2026) —
   getrennt von AB_WERK_BEREICH_QUELLEN, und die Trennung ist der Kern der Sache.

   `AB_WERK_BEREICH_QUELLEN` ist eine BACK-REGION: was ein PRODUKT mitbringt.
   der Backschritt ersetzt sie beim Bauen GANZ
   (`_regionNutzlastSetzen`), und `gerüstByteGleich()` normiert sie auf beiden
   Vergleichsseiten auf `Object.freeze([])` zurück (`_ohneAbWerkNutzlast`).

   BEIDES ZUSAMMEN heißt: was in der Region liegt, ist (a) von jedem Produkt mit
   eigenem `bereich`-Modul überschreibbar und (b) für den Byte-Gleich-Wächter
   unsichtbar. Ein Produkt, das einen eingebauten Bereich dadurch VERLÖRE, käme
   byte-gleich heraus — der Wächter würde den Verlust wegnormieren statt ihn zu
   zeigen. Der erste Anlauf zog `wohnen` genau dorthin; gefunden wurde es, bevor
   es gebaut war.

   Darum steht diese Konstante AUSSERHALB jeder Marker-Region — und damit
   INNERHALB der Byte-Gleich-Zusage. Sie trägt kein `AB_WERK_`-Präfix, weil sie
   keine Ab-Werk-Saat eines Produkts ist, sondern der eingebaute Bestand dieses
   Gerüsts (die Rangfolge-Prüfung erkennt Ab-Werk-Konstanten am
   Namensmuster und verlangte sonst eine Zeile in der Rangfolge-Tabelle, die
   sachlich falsch wäre). Sie steht neben `BEREICH_IDS_EINGEBAUT`, nicht neben
   den Ab-Werk-Regionen: dieselbe Menge, einmal als IDs, einmal als Templates.

   DIE RANGFOLGE BEIM LESEN (s. _bereichModulAbWerkSeed):

       eingebaut -> Produkt -> Mitschrift erste ID gewinnt

   Eingebaut steht VOR Produkt, damit ein Produkt einen eingebauten Bereich nicht
   STILL ersetzen kann. Dafür gibt es `bereichsErsatz` (U2-ADR-348) —
   ausdrücklich, geprüft, mit Identitäts-Riegel. Ein zweiter, leiser Weg zum
   selben Ergebnis wäre genau die Naht, gegen die dieser Umbau gebaut ist.

   `wohnen` ist der erste Bereich, der hierher gezogen ist. Er bleibt in
   `BEREICH_IDS_EINGEBAUT` — anderer Weg, nicht anderer Rang. */

/* AB_WERK_BEREICH_QUELLEN:BEGIN */
const AB_WERK_BEREICH_QUELLEN = Object.freeze([]);
/* AB_WERK_BEREICH_QUELLEN:END */

/* Die Bereiche aller Vivodepot-Produkte (Entscheidung 16.09.2026, U2-ADR-398). Nativ leer; der
   Konfektionierer backt in JEDES Produkt den `neu`-Teil jedes Vivodepot-Bereichsersatzes
   (tools/vivodepot-bereiche-bekannt.json). Gelesen in `_bereichModulAbWerkSeed` als dritte Quelle. */
/* AB_WERK_BEREICHE_BEKANNT:BEGIN */
const AB_WERK_BEREICHE_BEKANNT = null;
/* AB_WERK_BEREICHE_BEKANNT:END */
/* Die Bereiche der Berufsmodule zum Benennen (20.10.2026): null im nativen Gerüst, der Produktbau füllt sie. Gelesen in _bereichModulAbWerkSeed, Stufe 6. */
/* AB_WERK_BEREICHE_BENENNEN:BEGIN */
const AB_WERK_BEREICHE_BENENNEN = null;
/* AB_WERK_BEREICHE_BENENNEN:END */

/* U2-ADR-398 (08.09.2026) — `quelle` ist entweder die lebendige Ab-Werk-Konstante DIESES
   Produkts, oder — nur wenn die leer ist — die Mitschrift aus `d.abWerkMitschrift.bereich`
   (ein Depot, das in EINEM Produkt angelegt wurde, in einem ANDEREN geöffnet). Das lebendige
   Produkt gewinnt IMMER, wenn es selbst etwas trägt: dieselbe Rangfolge in einer Zeile,
   „nur wenn es keines hat, gilt die Kopie aus der Datei". */
/* ── DIE SAAT HAT ZWEI EINGAENGE, UND NUR EINER IST VERTRAUENSWUERDIG ──────
   GEFUNDEN AM 08.09.2026 BEI DER PRUEFUNG DIESES ZUGES, nicht vorher:

     (1) `AB_WERK_BEREICH_QUELLEN` — die beim Konfektionieren EINGEBACKENE Konstante.
         Sie steht in der ausgelieferten Datei selbst. Wer sie aendert, hat die Datei
         ohnehin in der Hand; das liegt ausserhalb des Vertrauensmodells.
     (2) `d.abWerkMitschrift.bereich` — der Rueckfall, wenn (1) leer ist. Er kommt aus
         einer DEPOT-DATEI, also VON AUSSEN.

   Der erste Entwurf dieses Zuges gab `{ abWerk: true }` am Aufrufer mit — und deckte damit
   BEIDE Eingaenge. Eine manipulierte Depot-Datei haette eine Mitschrift mit reservierter ID
   mitbringen und ueber den Saat-Weg einen eingebauten Bereich kapern koennen. Genau das ist
   der Fall, gegen den der `reserviert`-Riegel steht.

   DIE AUSNAHME GILT DARUM STRIKT FUER DIE EINGEBACKENE KONSTANTE, NIE FUER DEN
   MITSCHRIFT-RUECKFALL. Das ist derselbe Schnitt wie U2-ADR-384 fuer die Marke:
   „konfektionieren ist nicht einlassen" — der Riegel schluesselt auf den WEG, nicht auf die
   ID. Drei rote Beweise halten das fest (s. tests/mit-modul/template-traeger-stufe1.test.js);
   faellt einer aus, ist die Grenze nicht praeziser geworden, sondern weiter. */
/* Befund MITSCHRIFT-AB-WERK-NACH-POSITION (11.10.2026) — SICHTBARKEIT UND RECHTE SIND ZWEI DINGE.
   Jede Datei öffnet in jedem Produkt (U2-ADR-160, U2-ADR-398): JEDE strukturell gültige Bereichsdefinition aus der Mitschrift wird
   gesät und gezeigt, mit allen Angaben. Was nach INHALT ausgeliefert ist (_bereichsDefinitionAusgeliefert, beim Öffnen gemessen),
   behält, was die Definition trägt. Jede andere gilt als „aus der Datei“: sie erscheint als gewöhnliche Abschnitte und Felder, ohne
   die Eigenschaften, die über das Anzeigen hinaus wirken (_bereichAusDateiSchlicht), trägt den Rand „fremd“ und zählt im
   Herkunftssatz als Erweiterung ohne geprüfte Herkunft. In der Datei bleibt die Definition unverändert: verändert wird nur die Kopie
   für die Saat. Eine eingebaute Kennung geht unverändert an den Prüfer, der sie als `reserviert` benennt.

   WAS „AUS DER DATEI“ BEHÄLT, STEHT IN DREI GESCHLOSSENEN LISTEN (Einzelwort der Gegenlesung, 11.10.2026; jedes Wachsen braucht ein
   neues): allein die Darstellung der zwei Register, deren Zeilen im Depot liegen und nicht im Bereich. Ohne sie stünden die Zeilen
   des Stellen-Registers in keiner Ansicht. Eine Sektions-Rolle zählt nur, wenn sie auf eine Sektion DESSELBEN Bereichs zeigt; der
   Speicher des Stellen-Registers ist fest. Nicht behalten wird, was etwas zuspricht oder auslöst: Ankername, Familienstand,
   Kontaktkanäle, Auszüge, Regal und Rechnungen, Assistenten, Ausgaben, Dokumente, Deckblatt, Ausgabe-Typ. */
const _BEREICH_VERWEISE = Object.freeze(['wizardId', 'wizards', 'exporte', 'standardDokumente', 'deckblatt', 'format']);
const _BEREICH_AUS_DATEI_MERKMALE = Object.freeze(['personenRegister', 'stellenRegister']);
const _BEREICH_AUS_DATEI_SEKTIONS_ROLLEN = Object.freeze(['personenSektion', 'schutzbefohleneSektion', 'stellenSektion']);
