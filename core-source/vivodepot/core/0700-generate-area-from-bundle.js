
// U2-ADR-421-Nachtrag (08.09.2026, gemessen im echten Browser, nicht im Node-Kern-Harnisch):
// eine Sektions-HÜLLE ohne `label` bricht `renderSektor()` — `escapeHTML(sek.label)` liest
// `undefined.replace(...)`. `_textsatzAufSektorenAnwenden([neu])` unten füllt `label` NUR, wenn
// AB_WERK_TEXTSATZ_DE einen Schlüssel für diese Sektions-ID kennt (s. `_textsatzKnotenFuellen`,
// „dieser Art-Slot existiert an dieser Kennung gar nicht" → `continue`, KEIN Rückfall) — für ein
// `bereichsErsatz.neu`-Sektion, die es nie gab, existiert dieser Schlüssel nie.
//
// ⚠ DIESE FUNKTION IST NICHT NUR FÜR bereichsErsatz.neu — sie erzeugt JEDEN Sektor, dessen
// SEKTOR_BY_ID-Eintrag noch fehlt, also beim ERSTEN Boot AUCH alle dreizehn nativen (s. Aufrufer,
// die Schleife in `buergermodulBuendelAnwenden` läuft über die NATIVEN
// `bereiche`). Ein Rückfall VOR dem Textsatz-Lauf (an dieser Stelle, in der `.map()`-Hülle)
// hätte `sek.label` für JEDE native Sektion vorab auf ihre rohe ID gesetzt — `labelSchonInline`
// in `_textsatzKnotenFuellen` liest das als „schon da" und überspringt die echte Übersetzung.
// GEMESSEN, real getroffen (damals 13 Sektoren × Sektions-Label auf die rohe ID zurückgefallen,
// die Generator-Probe des eingebauten Textsatzes fing es). Der Rückfall gehört darum NACH dem
// Textsatz-Lauf, nicht davor — nur was danach IMMER NOCH leer ist, bekommt die Sektions-ID
// (derselbe Kennung-statt-Text-Rückfall wie überall im Textsatz-Lauf, s.
// `_textsatzKnotenFuellen`: „knoten[art] = text !== null ? text : k").
function _bereichAusBuendelErzeugen(sektorId, roh, istBereichsErsatzSektor) {
  const neu = JSON.parse(JSON.stringify(roh));
  neu.id = sektorId;
  /* (10.09.2026) — `label` bleibt hier stehen, statt wie zuvor ausschliesslich
     verworfen zu werden: es dient NUR als Rueckfall (s. `_textGetterAnhaengen`, aufgerufen aus
     `_bereichsErsatzFelderLebendigMachen`, gleich nach dem eigentlichen Feld-Ersetzen) — fuer die
     dreizehn nativen Sektoren traegt `roh.sektionen[].label` ohnehin nie einen Wert (gemessen,
     s. Kommentar an `_bereichAusBuendelErzeugen`s Aufrufer), das Verhalten dort aendert sich um
     kein Zeichen. */
  neu.sektionen = (Array.isArray(roh.sektionen) ? roh.sektionen : [])
    .map((sek) => ({ id: sek.id, felder: [],
      label: (typeof sek.label === 'string' && sek.label.trim()) ? sek.label : undefined }));
  _exportBeschriftungenAnhaengen(neu);
  SEKTOREN = Object.freeze(SEKTOREN.concat([neu]));
  // T-1 (Code-Review vom 16.09.2026): `tun` explizit mitgeben — sonst leert dieser
  // Andock-Lauf TEXTSATZ_FEHLSTELLEN und fuellt es nur fuer `neu` neu, jede zuvor
  // gemessene Fehlstelle anderer Sektoren waere verloren. S. Kommentar an der
  // Schwester-Aufrufstelle (bereich-stellen-register.js-Andockweg) fuer die Herleitung.
  _textsatzAufSektorenAnwenden([neu], _TEXTSATZ_FUELLEN);
  for (const sek of neu.sektionen) {
    if (typeof sek.label !== 'string' || !sek.label.trim()) sek.label = sek.id;
  }
  /* „Pro-EN-Rubriken-Ruecknahme" (08.09.2026, fremd gemessen und
     selbst reproduziert): NUR fuer bereichsErsatz.neu-
     Sektoren derselbe lebendige Beschriftungs-Weg wie der Andock-Weg (s.
     bereichsModulPruefen oben: `get label() { return _bereichLabelText(id, label); }`) —
     NICHT die sechs `pro-*.label`-Kennungen in AB_WERK_TEXTSATZ_DE legen. Das ist der
     Sprachsatz des GERUESTS, die Sektoren gehoeren einem MODUL — wer Modulwissen in den
     Kern legt, damit ein Modul funktioniert, verschiebt genau die Grenze, die Vivodepot
     ausmacht (Pruefffrage: braucht ein neues Modul eine Zeile im Kern? Dann liegt das
     Wissen falsch). Ein Schnappschuss (`JSON.parse(JSON.stringify(...))`, oben) kann
     keinen Getter tragen — darum hier NACH Klon und Textsatz-Lauf angehaengt, mit dem
     bereits gefuellten String als Rueckfall: dieselbe Sicherung wie in `_bereichLabelText`
     selbst (ein leerer Text kommt nie zurueck, solange der Rueckfall nicht leer ist) —
     GEMESSEN, nicht angenommen: dieser Rueckfall kann darum niemals den v639-Bruch
     (`escapeHTML(undefined)`) an dieser Stelle reproduzieren.

     NUR fuer bereichsErsatz.neu, nicht fuer native Sektoren — diese Funktion erzeugt beim
     ERSTEN Boot AUCH alle dreizehn nativen (s. Kopf-Kommentar oben an der Funktion). Native
     Sektoren haben ihren eigenen, laengst funktionierenden Sprachwechsel-Weg
     (`textsatzNeuAnwenden` schreibt sie bei jedem Sprachwechsel neu) — den anzufassen ist
     nicht Teil dieses Befunds und waere unnoetiges Risiko an einem Mechanismus, der nicht
     kaputt ist. */
  if (istBereichsErsatzSektor) {
    const labelRueckfall = (typeof neu.label === 'string' && neu.label.trim()) ? neu.label : sektorId;
    Object.defineProperty(neu, 'label', {
      get() { return _bereichLabelText(sektorId, labelRueckfall); },
      enumerable: true, configurable: true,
    });
    //, (10.09.2026) — wörtlicher Spiegel des Labels direkt
    // darüber: `fertigerBereich`s eigener navUnterzeile-Getter (bereichsModulPruefen, der
    // ANDOCK-Weg für modulTyp:'bereich') greift hier NICHT — bereichsErsatz-Bereiche laufen
    // durch DIESE Funktion, nicht durch bereichsModulPruefen. Ohne diesen zweiten Getter
    // bliebe die Unterzeile das JSON.parse(JSON.stringify(roh))-Literal, in JEDER Sprache
    // — empirisch am gebauten pro-en-Produkt gefunden (Deutsch stand, wo Englisch sollte).
    // `undefined` statt leer, wenn kein Rückfall da ist: nicht jeder angedockte Bereich muss
    // eine Unterzeile tragen.
    _textGetterAnhaengen(neu, 'navUnterzeile', sektorId + '.navUnterzeile');
  }
  /* Index fortschreiben statt ueber `bereicheAlle()` neu bauen: diese Zeile laeuft beim Laden
     des Kerns, lange bevor ein Depot steht, und `bereicheAlle()` liest `data.bereichssatz`.
     Angedockte Bereiche, die spaeter dazukommen, bringt `_sektorIndexNeuBauen` ohnehin mit. */
  SEKTOR_BY_ID = Object.freeze(Object.assign({}, SEKTOR_BY_ID, { [sektorId]: neu }));
  return neu;
}

/* Wortgleicher Kunstgriff wie `_bereichLabelText`, an EINEM Objekt: liest die Kennung, faellt
   auf den bereits vorhandenen (oder `undefined`) Wert zurueck. Kein Text wird ERFUNDEN — ein
   leerer Rueckfall bleibt leer, bis irgendein Modul die Kennung fuellt. */
function _textGetterAnhaengen(objekt, feldname, kennung) {
  // Idempotenz-Wächter (Schnitt-Nachtrag, 17.09.2026, -96): ein zweiter Aufruf auf einem
  // inzwischen eingefrorenen Objekt (jede Eigenschaft nicht mehr konfigurierbar, unabhängig vom
  // eigenen configurable:true) warf "Cannot redefine property" — getroffen bei Pro-Sektoren mit
  // inline-Label-Herkunft über einen zweiten _bereichsModuleAusDepotAnmelden-Lauf.
  // Kehrt still um, wenn schon ein Getter dasteht — sicher NUR, weil jeder heutige Zweitaufruf
  // dieselbe `kennung` mitbringt (derselbe Weg, zweimal). Käme je eine ANDERE Kennung in einem
  // zweiten Lauf an, bliebe die alte Kennung unbemerkt stehen — dann bräuchte es einen echten
  // Update-Pfad, keinen stillen Rückzug.
  const bestehend = Object.getOwnPropertyDescriptor(objekt, feldname);
  if (bestehend && typeof bestehend.get === 'function') return;
  const rueckfall = (typeof objekt[feldname] === 'string' && objekt[feldname].trim()) ? objekt[feldname] : undefined;
  Object.defineProperty(objekt, feldname, {
    get() { let t = null; try { t = textLesen(kennung); } catch (_) { t = null; }
      return (typeof t === 'string' && t.trim()) ? t : rueckfall; },
    enumerable: true, configurable: true,
  });
}

/* „Die 56 Pro-Felder in die sieben Pro-Bereiche" (10.09.2026) — der Fund, der diese
   Funktion noetig macht: Sektion-, Feld-, UnterFeld- und Options-Beschriftungen eines
   bereichsErsatz-Sektors bekamen bis hierher GAR KEINEN lebendigen Textsatz-Weg. Der generische
   Sweep (`_textsatzKnotenFuellen`, ueber `_textsatzAufSektorenAnwenden`/`_textsatzFeldFuellen`)
   sieht zwar JEDEN Sektor aus `bereicheAlle()` — aber er FUELLT einen Art-Slot nur, wenn
   `AB_WERK_TEXTSATZ_DE.texte[kennung]` diese exakte Kennung SELBST schon kennt (s. dessen
   Kopf-Kommentar: „dieser Art-Slot existiert an dieser Kennung gar nicht"). AB_WERK_TEXTSATZ_DE
   ist die KERN-eigene, native Tabelle — ein Pro-Modul darf dort nie eine Kennung bekommen
   (Auftrag „Pro-EN-Rubriken-Ruecknahme": „Modulwissen gehoert nicht in den Kern").
   FUER JEDE PRO-KENNUNG SCHLAEGT DIESES GATE DARUM IMMER FEHL — strukturell, nicht zufaellig.
   Genau dieselbe Ursache, die fuer `navUnterzeile` am BEREICH belegt hat (s. dessen Bericht
   „Vier rote E2E nach Stufe 2"); hier trifft sie SEKTION, FELD, UNTERFELD und OPTION zugleich —
   ohne diese Funktion haette „die 56 Felder in die Fixture einbauen" nichts erreicht: die
   Beschriftungen waeren stur die deutsche Fixture-Fassung geblieben, auch im EN-Produkt, unter
   deutsch-leck-pruefen.js hindurch (das Werkzeug prueft TEXTSATZ-Kennungen, keine literalen
   Feld-Eigenschaften — ein Leck ohne Kennung ist fuer diesen Waechter unsichtbar).

   NUR fuer bereichsErsatz-Sektoren aufgerufen, native unangetastet — dieselbe Grenze wie beim
   Bereichs-Label selbst. Laeuft NACH `buergermodulSektorErsetzen`, wenn die echten Feld-Objekte
   schon an Ort und Stelle stehen (`_bereichAusBuendelErzeugen` erzeugt nur die leeren Huellen,
   s. dessen Kopf-Kommentar). */
function _bereichsErsatzFelderLebendigMachen(sektorId) {
  const sektor = SEKTOR_BY_ID[sektorId];
  if (!sektor) return;
  for (const sek of (sektor.sektionen || [])) {
    _textGetterAnhaengen(sek, 'label', sektorId + '#' + sek.id + '.label');
    for (const feld of (sek.felder || [])) {
      _textGetterAnhaengen(feld, 'label', sektorId + '.' + feld.id + '.label');
      if (typeof feld.hint === 'string' && feld.hint.trim()) {
        _textGetterAnhaengen(feld, 'hint', sektorId + '.' + feld.id + '.hint');
      }
      for (const uf of (feld.unterFelder || [])) {
        _textGetterAnhaengen(uf, 'label', sektorId + '.' + feld.id + '/' + uf.id + '.label');
      }
      for (const o of (feld.optionen || [])) {
        if (o && typeof o.wert === 'string') _textGetterAnhaengen(o, 'label', sektorId + '.' + feld.id + '/' + o.wert + '.label');
      }
    }
  }
}

/* U2-ADR-341c (06.09.2026) — NAMENTLICHE ERLAUBNISLISTE, kein Sonderfall im Gerüst.
   `todesfall-uebernahme` trug nativ einen `bloecke`-GETTER: der Block
   „digitale-nachbildung-ki-verfuegung" entsteht nur, wenn `_engineHasData('ki')` zur LESE-ZEIT
   wahr ist. Ein Schnappschuss (`JSON.parse(JSON.stringify(roh))` an einem leeren Depot,
   wie ihn `tools/situationen-ins-buendel-schreiben.js` zieht) friert diese Bedingtheit
   für immer als „nicht erfüllt" ein — GEMESSEN, real getroffen: der Block verschwand nach
   dem ersten Umzugsversuch, mit befülltem Depot, spurlos.

   Zwei Wege verworfen: die Situation nativ zu lassen (Vorabverzicht — die Bürgerapp soll das
   Gerüst VERLASSEN, nicht eine Ausnahme behalten) und ein NAMENTLICHER Sonderfall genau für
   diese Situations-ID hier im Gerüst (Prüffrage der Produktanlage: „müsste ein NEUES Modul
   eine Kernzeile ändern, um denselben Mechanismus zu nutzen? Dann liegt das Wissen falsch" —
   bei einem ID-Sonderfall: ja).

   Der Weg, der gilt (U2-ADR-146: ein Modul WÄHLT namentlich aus einer eingebauten Tabelle, es
   LIEFERT nicht — dieselbe Bauform wie die Funktionswerte in `documentEngine('pv')`): das Gerüst führt
   eine ERLAUBNISLISTE benannter Bedingungen. Ein Block im Bündel trägt optional
   `bedingung: '<Name>'` als WERT, nicht als Code. Die Filterung sitzt in
   `buergermodulSituationErsetzen`, NICHT hier in `_situationAusBuendelErzeugen` — GEMESSEN,
   real getroffen: der Anwender ruft `buergermodulSituationErsetzen` immer direkt im Anschluss
   auf (U2-ADR-341 §5, „kein zweiter Auffüll-Schritt"), und die baut `bloecke` dort komplett
   neu; ein hier gesetzter Getter würde ungenutzt überschrieben, bevor ihn je jemand liest. Ein
   unbekannter Bedingungsname WIRFT (kein stilles `false`, das genau den Block wieder
   verschwinden ließe, den diese Konstruktion retten soll — ohne rote Probe diesmal). */
// The names come from the engines (`condition`, vorsorge-ablauf); what a name asks is fixed: does the document have answers.
const SITUATION_BEDINGUNGEN_ERLAUBT = Object.freeze(Object.fromEntries(_ENGINE_NAMES.filter((n) => _vorsorgeMotor(n).condition)
  .map((n) => [_vorsorgeMotor(n).condition, () => _engineHasData(n)])));

function _situationBedingungAuswerten(name) {
  if (!_ENGINE_NAMES.length) return false;   // no engine at all, so no document has answers; with engines an unknown name throws
  const fn = _eigenerWert(SITUATION_BEDINGUNGEN_ERLAUBT, name);
  if (typeof fn !== 'function') {
    // Nicht in SITUATION_BEDINGUNGEN_ERLAUBT. Ein unbekannter Name gilt nie still als erfüllt oder nicht erfüllt, sonst verschwindet ein Block ohne rote Probe.
    throw _kennungsFehler('situation-bedingung-unbekannt', '', name);
  }
  return !!fn();
}

/* U2-ADR-341 (06.09.2026) — WOeRTLICHER SPIEGEL von `_bereichAusBuendelErzeugen` oben, MIT
   EINER STRUKTURELLEN ABWEICHUNG (gemessen, nicht angenommen — die Kontrakte unterscheiden
   sich real): `_bereichAusBuendelErzeugen` baut ein LEERES Sektionen-Skelett (`felder: []`),
   weil `buergermodulSektorErsetzen` mit `darfErzeugen` neue Feld-Objekte anlegen DARF
   (U2-ADR-319). `buergermodulSituationErsetzen` hat keine solche Eskalation — es gleicht
   AUSSCHLIESSLICH bestehende Eintraege an, die `_erstePartieErlaubteIdsFuerSituation` aus
   `situation.bloecke[].eintraege[].feld.id` ableitet (s. dort). Ein leeres Skelett ergäbe eine
   leere Erlaubnisliste, und JEDE nachfolgende `Ersetzen`-Anwendung würde alles mit
   `nicht-erlaubt` verwerfen. Das Skelett trägt darum den VOLLEN Bloecke-Inhalt aus dem
   vertrauenswürdigen, eingebetteten Bündel von Anfang an — kein zweiter Auffüll-Schritt, der
   nachfolgende `Ersetzen`-Aufruf gleicht denselben Inhalt nur noch einmal an (no-op im
   Regelbetrieb, derselbe Codepfad wie bei jeder Bündel-Reassertion). */
function _situationAusBuendelErzeugen(situationId, roh) {
  const neu = JSON.parse(JSON.stringify(roh));
  neu.id = situationId;
  SITUATIONEN = Object.freeze(SITUATIONEN.concat([neu]));
  _textsatzAufSituationenAnwenden([neu]);
  SITUATION_BY_ID = Object.freeze(Object.assign({}, SITUATION_BY_ID, { [situationId]: neu }));
  return neu;
}

/* U2-ADR-346 (A2, 06.09.2026) — WOeRTLICHER SPIEGEL von `_situationAusBuendelErzeugen` oben.
   Wie dort trägt der Bündel-Eintrag den vollen, vertrauenswürdigen Schritte-Inhalt von Anfang
   an — `buergermodulWizardErsetzen` hat keine `darfErzeugen`-Eskalation, es gleicht nur
   BESTEHENDE Schritte an. */
function _wizardAusBuendelErzeugen(wizardId, roh) {
  const neu = JSON.parse(JSON.stringify(roh));
  neu.id = wizardId;
  WIZARDS = Object.freeze(WIZARDS.concat([neu]));
  _textsatzAufWizardsAnwenden([neu]);
  WIZARD_BY_ID = Object.freeze(Object.assign({}, WIZARD_BY_ID, { [wizardId]: neu }));
  return neu;
}

/* U2-ADR-346 — EINE ERLAUBNISLISTE, GENAU ZWEI WEGE FÜR ZWEI BEGRÜNDUNGEN (U2-ADR-146: ein
   Modul WÄHLT namentlich, es LIEFERT nicht). `pvwiz`/`kiwiz` bleiben nativ — seit Strang A
   (17.09.2026) über den Umschlag der Moduldatei `dokumente` + `_korpusWizardAusAbWerkErzeugen`
   materialisiert, s. dortigen Kopf-Kommentar, zuvor als Literal direkt im `WIZARDS`-Array —
   und werden über den EIGENEN Bündel-Schlüssel `dokumente` +
   `_dokumenteAusBuendelMaterialisieren` befüllt — NICHT über diesen Weg: ihre `.schritte`
   entstehen aus den Schrittsätzen (STEP_SETS), deren Array-IDENTITÄT über `.splice()`
   erhalten bleiben muss, damit lazy Leser (`documentEngine('pv').bezugFuer`, `_engineOptionLabel` u. a.) dieselbe
   Referenz weiterlesen (Begründung: U2-ADR-344 §3/§4.1, nicht hier wiederholt). Ein
   `JSON.parse(JSON.stringify(...))`-Schnappschuss — der Weg, den DIESE Funktion für die
   übrigen fünf Wizards nimmt — würde genau diese Identität brechen (real getroffen, 06.09.2026:
   `steps[].feld.optionen[].label` verschwand testweise, sobald pvwiz über diesen Weg
   liefe). Ein `wizards`-Eintrag für `pvwiz`/`kiwiz` ist darum kein Bestandsfall, sondern ein
   Fund — WIRFT, statt die beiden Wege still gegeneinander laufen zu lassen. */
// The assistants of a document, named by the module `vorsorge-ablauf` (24.12.2026).
const WIZARD_BUENDEL_VERBOTENE_IDS = Object.freeze(Object.keys(_VORSORGE_ABLAUF.assistenten || {}));

/* Struktur-Mindestprüfung für einen rohen Situations-/Wizard-Bündel-Eintrag (Register-Ausbau,
   VDM1-Auftrag, 17.09.2026 — Entscheidung „Option B"): EIN Weg, ZWEI Aufrufer
   (der native Bündel-Zweig unten UND `_situationModulAbWerkSeed`/`_wizardModulAbWerkSeed`
   weiter unten) — vorher stand dieselbe Prüfung nur inline im nativen Zweig, ein zweites
   Vorkommen wäre ein Zwilling gewesen, kein zweiter Weg.

   ZWEI VERTRAUENSSTUFEN, ZWEI PRÜFER, BEWUSST GETRENNT (Entscheidung, nicht
   Zufall): ein FREMDES Modul (Bürgerin-/Drittanbieter-hochgeladen) hat keinen Eintrag auf der
   Sprachachse — sein Text MUSS literal dabeistehen, `situationsModulPruefen`/
   `wizardsModulPruefen` verlangen das zu Recht hart (`titel`/`schritte[].frage`), OHNE
   Textsatz-Rückfall. Diese beiden Funktionen bleiben unangetastet. Das EIGENE Register (aus der
   eigenen Sprachachse gespeist, ab Werk oder aus dem eingebetteten Bündel) trägt umgekehrt
   BEWUSST KEINEN literalen Text (`frage`/`hilfetext`/`titel` entstehen live aus dem Textsatz,
   s. `_textsatzAufSituationenAnwenden`/`_textsatzAufWizardsAnwenden`) — hier prüft nur die
   Struktur, nie der Text.

   BEOBACHTUNG, NICHT BAUAUFTRAG (für die ADR, s. Auftrags-Bericht): `bereichsModulPruefen`
   bedient seit dem 08.09.2026 („Das Label darf aus dem Textsatz kommen") BEIDE Vertrauensstufen
   in EINER Funktion (`textLesen(id+'.label')`-Rückfall, unabhängig von `abWerk`) — eine
   Ungleichheit zu Situation/Wizard, die niemand entschieden hat, nicht nachgezogen (Bereiche
   laufen, werden hier nicht angefasst), aber benannt, damit sie beim nächsten Fund nicht neu
   entdeckt werden muss. */
function _situationBuendelEintragGueltig(eintrag) {
  return !!(eintrag && Array.isArray(eintrag.bloecke));
}
function _wizardBuendelEintragGueltig(eintrag) {
  return !!(eintrag && Array.isArray(eintrag.schritte));
}

/* AB_WERK-Speisefunktionen für Situationen/Wizards (Register-Ausbau, VDM1-Auftrag, 17.09.2026)
   — wörtlicher Spiegel von `_bereichModulAbWerkSeed` (weiter oben), ZWEI Stufen statt drei
   (Entscheidung 17.09.2026: kein Gerüst-Bestand außerhalb der Marker für dieses
   Register — `BEREICH_QUELLEN_EINGEBAUT`/„wohnen" ist Übergangsmuster für einen Bereich, der
   vor einem tragenden Produkt aus dem Bündel musste, kein Vorbild; das Abschlusskriterium
   verlangt, dass ein Gerüst ohne Produkt am Ende NULL Situationen/Wizards zeigt — eine dritte,
   immer vorhandene Stufe wäre genau der eingebackene Rest, den das verhindert).

   RUFEN NICHT `situationsModulPruefen`/`wizardsModulPruefen` — das ist der strenge Weg für
   Fremdmodule (literaler Text zwingend, s. Kopf-Kommentar an `_situationBuendelEintragGueltig`
   oben). Rufen stattdessen `_situationAusBuendelErzeugen`/`_wizardAusBuendelErzeugen` DIREKT,
   genau wie der native Bündel-Zweig in `buergermodulBuendelAnwenden` es für
   `BUERGERMODUL_BUENDEL.situationen`/`.wizards` schon tut — dieselbe Vertrauensstufe (eigene
   Sprachachse), nur eine andere Quelle.

   VERTRAUENSGRENZE WIE BEI BEREICH: nur die eingebackene Konstante
   (`AB_WERK_SITUATIONEN_QUELLEN`/`AB_WERK_WIZARD_QUELLEN`) darf eine reservierte/eingebaute
   ID neu anlegen — sie steht in der ausgelieferten Datei selbst, wer sie ändert, hat die Datei
   ohnehin in der Hand. Die Mitschrift-Kopie (`d.abWerkMitschrift.situationen`/`.wizards`) kommt
   aus einer Depot-Datei, also von außen, und bleibt davon ausgeschlossen — sonst könnte eine
   manipulierte Depot-Datei eine eingebaute Situation/einen eingebauten Wizard kapern (derselbe
   Fall, den U2-ADR-398 §Sicherheitsgrenze für Bereiche beschreibt).

   JEDE ABWEISUNG WIRD BENANNT, nicht still übersprungen — der native Zweig durfte das früher,
   weil sein Bündel als vertrauenswürdig geprüft galt; diese Quelle wird von einem
   Konfektionierer befüllt, der sich irren kann, ein still verschwundener Eintrag fehlte sonst
   erst im ausgelieferten Produkt, ungesehen.

   OFFEN, NICHT GEBAUT: die Mitschrift-Tragfläche selbst (`d.abWerkMitschrift.situationen`/
   `.wizards`, analog zu `.bereich`/`.logikModul`) — `depotAnlegen()`s Mitschrift-Initialisierung
   (`{ bereich: [], sprache: null, logikModul: [] }`) kennt diese zwei Schlüssel noch nicht. Die
   Funktionen hier lesen sie defensiv (bleiben leer, wenn sie fehlen) — kein Fehler, nur noch
   keine Depot-übergreifende Portabilität für dieses Register. Eigener Auftrag, nicht Teil
   dieses Zuges. */
function _situationModulAbWerkSeed(d) {
  const ergebnis = [];
  const gesehen = Object.create(null);
  const einspeisen = (quelle, vertrauenswuerdig) => {
    for (const roh of quelle || []) {
      if (!roh || typeof roh !== 'object' || !roh.situationen || typeof roh.situationen !== 'object' || Array.isArray(roh.situationen)) {
        SITUATIONEN_MODUL_VERWORFEN.push({ herkunft: (roh && roh.herkunft) || null, grund: 'situationen' });
        continue;
      }
      for (const situationId of Object.keys(roh.situationen)) {
        const eintrag = roh.situationen[situationId];
        if (!_situationBuendelEintragGueltig(eintrag)) {
          SITUATIONEN_MODUL_VERWORFEN.push({ situationId, grund: 'keine-bloecke' });
          continue;
        }
        if (!vertrauenswuerdig && _nameReserved(SITUATION_IDS_EINGEBAUT, situationId)) {
          SITUATIONEN_MODUL_VERWORFEN.push({ situationId, grund: 'reserviert' });
          continue;
        }
        if (gesehen[situationId]) { SITUATIONEN_MODUL_VERWORFEN.push({ situationId, grund: 'doppelt-ab-werk' }); continue; }
        gesehen[situationId] = true;
        ergebnis.push({ situationId, eintrag });
      }
    }
  };
  einspeisen(AB_WERK_SITUATIONEN_QUELLEN, true);
  let mitschrift = null;
  try { if (d && Array.isArray(d.abWerkMitschrift && d.abWerkMitschrift.situationen)) mitschrift = _mitschriftNachInhalt(d.abWerkMitschrift.situationen, SITUATIONEN_MODUL_VERWORFEN); } catch (_) { /* Mitschrift nicht lesbar, bleibt leer */ }
  einspeisen(mitschrift, false);
  for (const { situationId, eintrag } of ergebnis) {
    /* GEMESSEN, real getroffen (18.09.2026, todesfall-uebernahme/digitale-nachbildung-ki-verfuegung):
       `_situationAusBuendelErzeugen` allein klont `eintrag.bloecke` unveraendert — ein Block mit
       `bedingung` (z. B. 'ki-hat-daten') haengt dann STATISCH fest, nie ausgewertet. Der native
       Zweig in `buergermodulBuendelAnwenden` (s. Kopf-Kommentar oben, "genau wie ... es schon tut")
       ruft darum IMMER `buergermodulSituationErsetzen` direkt danach — hier fehlte dieser zweite
       Schritt. Nachgezogen, kein neuer Mechanismus: derselbe bedingungsfaehige Getter, den
       `buergermodulSituationErsetzen` schon fuer den anderen Zweig setzt. */
    if (!SITUATION_BY_ID[situationId]) _situationAusBuendelErzeugen(situationId, eintrag);
    buergermodulSituationErsetzen(situationId, eintrag.bloecke);
  }
  return ergebnis;
}
/* RUHENDE SITUATIONEN (02.10.2026, U2-ADR-243 Teil 2) — Spiegel der ruhenden Bereiche (s. `_BEREICH_IDS_RUHEND`): der Tausch
   gilt für das ANGEBOT, nicht für die Lesbarkeit. Pro bietet seit Teil 2 eigene Situationen an statt der zehn privaten; eine
   ältere Pro-Datei kann in einer privaten Situation Einträge tragen. Eine Situation, die das Produkt nicht kennt, deren
   Definition in der Mitschrift der Datei steht und für die die Datei Werte trägt, wird beim Öffnen geweckt: sichtbar, lesbar,
   exportierbar — aber OHNE Anlass-Kachel, also nicht angeboten. Eine werteleere bleibt schlafend.
   VERTRAUENSGRENZE: die Mitschrift kommt aus der Datei. Der `reserviert`-Riegel in `_situationModulAbWerkSeed` schützt eine
   Definition, die das PRODUKT ausliefert, vor Übernahme durch eine Datei. Hier wird nur geweckt, was das Produkt NICHT kennt
   (`SITUATION_BY_ID` ohne Eintrag) — es gibt nichts zu übernehmen, die Datei zeigt nur ihre eigenen Werte.
   Beim nächsten Depot-Übergang werden die zuvor geweckten wieder entfernt.
   NUR ANLEGEN, NICHT ERSETZEN: `buergermodulSituationErsetzen` hat genau zwei benannte Rufer, eine Ratsche der Erste-Partei-Zone
   hält das fest. Eine ruhende Situation ist eine Lese-Ansicht; ein Block mit `bedingung` bleibt darin statisch. */
let _SITUATION_IDS_RUHEND = Object.freeze([]);
function _ruhendeSituationenWecken(d) {
  if (_SITUATION_IDS_RUHEND.length) {
    const weg = _SITUATION_IDS_RUHEND;
    SITUATIONEN = Object.freeze(SITUATIONEN.filter((s) => weg.indexOf(s.id) < 0));
    _situationIndexNeuBauen();
    _SITUATION_IDS_RUHEND = Object.freeze([]);
  }
  /* JSON-Daten: ein Objekt ist hier ein reines Objekt (`constructor === Object`) — ohne neue Zeichenketten im Gerüst
     (tools/geruest-waechter-pruefen.js zählt sie). */
  const reinesObjekt = (w) => !!w && w.constructor === Object;
  const werte = (d && reinesObjekt(d.situationen)) ? d.situationen : null;
  /* Die Mitschrift steht in der Datei: geweckt wird nur, was nach INHALT ab Werk ist (Rezept-Fingerabdruck oder eine früher
     ausgelieferte Fassung, _mitschriftNachInhalt). Alles andere wird nicht geweckt, sondern in SITUATIONEN_MODUL_VERWORFEN benannt —
     ein Feld der Datei, das „ab Werk“ behauptet, liest niemand (tests/vertrauen-nie-aus-selbstauskunft.test.js). */
  const mitschrift = (d && d.abWerkMitschrift && Array.isArray(d.abWerkMitschrift.situationen)) ? _mitschriftNachInhalt(d.abWerkMitschrift.situationen, SITUATIONEN_MODUL_VERWORFEN) : [];
  if (!werte || !mitschrift.length) return [];
  const leer = (w) => w == null || w === '' || (Array.isArray(w) && !w.length) || (reinesObjekt(w) && !Object.keys(w).length);
  const traegt = (id) => { const sd = werte[id]; return reinesObjekt(sd) && Object.keys(sd).some((k) => !leer(sd[k])); };
  const geweckt = [];
  for (const roh of mitschrift) {
    if (!reinesObjekt(roh) || !reinesObjekt(roh.situationen)) continue;
    for (const situationId of Object.keys(roh.situationen)) {
      if (SITUATION_BY_ID[situationId] || geweckt.indexOf(situationId) >= 0 || !traegt(situationId)) continue;
      const eintrag = roh.situationen[situationId];
      if (!_situationBuendelEintragGueltig(eintrag)) continue;
      const ohneAngebot = Object.assign({}, eintrag);
      delete ohneAngebot.anlass;
      _situationAusBuendelErzeugen(situationId, ohneAngebot);
      geweckt.push(situationId);
    }
  }
  _SITUATION_IDS_RUHEND = Object.freeze(geweckt);
  return geweckt;
}
function _wizardModulAbWerkSeed(d) {
  const ergebnis = [];
  const gesehen = Object.create(null);
  const einspeisen = (quelle, vertrauenswuerdig) => {
    for (const roh of quelle || []) {
      if (!roh || typeof roh !== 'object' || !roh.wizards || typeof roh.wizards !== 'object' || Array.isArray(roh.wizards)) {
        WIZARDS_MODUL_VERWORFEN.push({ herkunft: (roh && roh.herkunft) || null, grund: 'wizards' });
        continue;
      }
      for (const wizardId of Object.keys(roh.wizards)) {
        if (WIZARD_BUENDEL_VERBOTENE_IDS.includes(wizardId)) {
          WIZARDS_MODUL_VERWORFEN.push({ wizardId, grund: 'verbotene-id' });
          continue;
        }
        const eintrag = roh.wizards[wizardId];
        if (!_wizardBuendelEintragGueltig(eintrag)) {
          WIZARDS_MODUL_VERWORFEN.push({ wizardId, grund: 'keine-schritte' });
          continue;
        }
        if (!vertrauenswuerdig && _nameReserved(WIZARD_IDS_EINGEBAUT, wizardId)) {
          WIZARDS_MODUL_VERWORFEN.push({ wizardId, grund: 'reserviert' });
          continue;
        }
        if (gesehen[wizardId]) { WIZARDS_MODUL_VERWORFEN.push({ wizardId, grund: 'doppelt-ab-werk' }); continue; }
        gesehen[wizardId] = true;
        ergebnis.push({ wizardId, eintrag });
      }
    }
  };
  einspeisen(AB_WERK_WIZARD_QUELLEN, true);
  let mitschrift = null;
  try { if (d && Array.isArray(d.abWerkMitschrift && d.abWerkMitschrift.wizards)) mitschrift = _mitschriftNachInhalt(d.abWerkMitschrift.wizards, WIZARDS_MODUL_VERWORFEN); } catch (_) { /* Mitschrift nicht lesbar, bleibt leer */ }
  einspeisen(mitschrift, false);
  for (const { wizardId, eintrag } of ergebnis) {
    /* GEMESSEN, real getroffen (18.09.2026) — woertlicher Spiegel des Fundes bei
       _situationModulAbWerkSeed (s. dort): `_wizardAusBuendelErzeugen` allein klont
       `eintrag.schritte` unveraendert, ohne je `buergermodulWizardErsetzen` (den bedingungs-
       faehigen Nachzieh-Schritt, den der native Zweig in buergermodulBuendelAnwenden IMMER
       direkt danach ruft) zu durchlaufen. Nachgezogen, kein neuer Mechanismus. */
    if (!WIZARD_BY_ID[wizardId]) _wizardAusBuendelErzeugen(wizardId, eintrag);
    const quelleSchritte = (WIZARD_BY_ID[wizardId] && Array.isArray(WIZARD_BY_ID[wizardId].schritte))
      ? WIZARD_BY_ID[wizardId].schritte : (eintrag.schritte || []);
    const moduleDefs = quelleSchritte.map((s) => {
      const { feld, ...rest } = (s || {});
      return Object.assign({ feldId: feld && feld.id, feld }, rest);
    });
    buergermodulWizardErsetzen(wizardId, moduleDefs);
  }
  return ergebnis;
}

/* Die Texte der Dokumente (24.12.2026, U2-ADR-344 und U2-ADR-507, Nachträge): je Moduldatei `{ dokumente: { <name>: { … } }, korpusWizard: [ … ] }`.
   Der Name ist der, den ein Motor im Modul `vorsorge-ablauf` als `schrittsatz` nennt. Amtlicher Wortlaut und eigene Redaktion stehen in getrennten
   Dateien, der Kern behandelt sie gleich. Reine Ab-Werk-Saat ohne Signatur und ohne Vertrauensstufe: EINLASS_REGISTER kennt keinen Typ dafür, kein
   Depot, keine Datei und kein Netz füllt sie zur Laufzeit. Das Gerüst trägt keine. */
/* AB_WERK_DOKUMENTE:BEGIN */
const AB_WERK_DOKUMENTE = Object.freeze([]);
/* AB_WERK_DOKUMENTE:END */
// All documents of the region under their names; the first file with a name wins, a second one is named and left out. Without any: null.
function _documentTextsAbWerk() {
  const all = {};
  for (const file of AB_WERK_DOKUMENTE) {
    for (const [name, text] of Object.entries((file && file.dokumente) || {})) {
      if (_eigenerWert(all, name) !== undefined) console.error('doppelt-ab-werk:dokumente:' + name);
      else all[name] = text;
    }
  }
  return Object.keys(all).length ? all : null;
}

let _BUENDEL_DOKUMENTE = null;

function buergermodulBuendelAnwenden(buendel) {
  const bereiche = (buendel && buendel.bereiche && typeof buendel.bereiche === 'object' && !Array.isArray(buendel.bereiche))
    ? buendel.bereiche : null;
  // U2-ADR-308: eigener, gleichrangiger Schlüssel `situationen` — kein Unterschlüssel von
  // `bereiche`, eine andere Achse (s. Kommentar über buergermodulSituationErsetzen).
  const situationen = (buendel && buendel.situationen && typeof buendel.situationen === 'object' && !Array.isArray(buendel.situationen))
    ? buendel.situationen : null;
  // Seit 17.09.2026: dokumente kommt jetzt aus dem eigenen Ab-Werk-Slot, nicht mehr aus dem Buendel-
  // Parameter — der Wert selbst braucht kein Identitaets-Gate mehr (AB_WERK_DOKUMENTE ist
  // nativ, dieselbe Vertrauensstufe wie BUERGERMODUL_BUENDEL). Das Gate bleibt aber DAFUER
  // bestehen, OB dieser Aufruf ueberhaupt dokumente sieht: dieselbe Identitaetspruefung wie
  // `ausEingebettetemBuendel` unten (hier vorgezogen, weil `dokumente` frueher gebraucht wird) —
  // ein Fremd-/Test-Buendel (buendel !== BUERGERMODUL_BUENDEL) bekommt weiterhin null, GENAU wie
  // vorher, wo es nie ein `dokumente`-Feld trug. Sonst würde jeder synthetische Test-Buendel-
  // Aufruf plötzlich drei „dokumente uebersprungen"-Eintraege im Bericht tragen, die er vorher nie hatte.
  const dokumente = buendel === BUERGERMODUL_BUENDEL ? _documentTextsAbWerk() : null;
  // U2-ADR-346 (A2): dritter gleichrangiger Schlüssel für die FÜNF Wizards ohne amtlichen
  // Dokument-Bezug — pvwiz/kiwiz laufen über `dokumente` (s. WIZARD_BUENDEL_VERBOTENE_IDS oben).
  const wizards = (buendel && buendel.wizards && typeof buendel.wizards === 'object' && !Array.isArray(buendel.wizards))
    ? buendel.wizards : null;
  if (!bereiche && !situationen && !dokumente && !wizards) {
    return { angewandt: false, grund: 'kein-buendel', bereiche: 0, felder: 0, unterFelder: 0, situationen: 0, situationsEintraege: 0, wizards: 0, wizardSchritte: 0, dokumente: 0, verworfen: [], uebersprungen: [] };
  }
  /* DER RIEGEL IST DIE IDENTITAET, NICHT EIN FELD (U2-ADR-319). Erzeugen darf nur, wer die
     eingebettete Konstante SELBST uebergibt — nicht, wer ein Objekt mitschickt, das sich als
     solche ausgibt. Ein Flag (`{ausEingebettetemBuendel: true}`) koennte jedes Fremdmodul
     mitliefern; die Objekt-Identitaet der Konstante kann es nicht faelschen. Der Grund, warum
     die Konstante das darf, steht nicht in ihr selbst: sie liegt IN `vivodepot.html`, faellt
     unter `vivodepot.html.sha256` und die Signaturkette. Wer sie aendert, aendert die
     ausgelieferte Datei. */
  const ausEingebettetemBuendel = (typeof BUERGERMODUL_BUENDEL !== 'undefined'
    && BUERGERMODUL_BUENDEL !== null && buendel === BUERGERMODUL_BUENDEL);
  /* Der Zweig für `bereichsErsatz` (U2-ADR-348) ist entfernt (Nachtrag zu U2-ADR-348, 29.10.2026): Er lief nur am
     eingebetteten Bündel, und das ist seit dem 17.09.2026 `null`. `_BEREICH_IDS_ERSETZT` setzt die Zusammensetzung
     (s. „Nachtrag 18.09.2026 (B12-Reparatur)“ unten); ein Pro-Bereich kommt über `modulPfade`, nicht über diesen Weg. */
  const bericht = { angewandt: false, grund: null, bereiche: 0, felder: 0, unterFelder: 0, situationen: 0, situationsEintraege: 0, wizards: 0, wizardSchritte: 0, dokumente: 0, ersetzteBereiche: 0, verworfen: [], uebersprungen: [] };
  for (const sektorId of Object.keys(bereiche || {})) {
    const defs = _buendelBereichZuFeldDefs(sektorId, bereiche[sektorId]);
    if (!defs.length) { bericht.uebersprungen.push({ sektorId, grund: 'keine-felder' }); continue; }
    if (!SEKTOR_BY_ID[sektorId]) {
      if (!ausEingebettetemBuendel) { bericht.uebersprungen.push({ sektorId, grund: 'unbekannter-sektor' }); continue; }
      _bereichAusBuendelErzeugen(sektorId, bereiche[sektorId], false);
    }
    const r = buergermodulSektorErsetzen(sektorId, defs, ausEingebettetemBuendel);
    if (!r.angewandt) { bericht.uebersprungen.push({ sektorId, grund: r.grund }); continue; }
    bericht.bereiche++;
    bericht.felder += r.angenommen;
    bericht.unterFelder += r.unterFelder;
    for (const v of (r.verworfen || [])) bericht.verworfen.push(Object.assign({ sektorId }, v));
  }
  for (const situationId of Object.keys(situationen || {})) {
    const eintrag = situationen[situationId];
    if (!_situationBuendelEintragGueltig(eintrag)) { bericht.uebersprungen.push({ situationId, grund: 'keine-bloecke' }); continue; }
    const bloecke = eintrag.bloecke;
    /* U2-ADR-341c — woertlicher Spiegel des Bereichs-Zweigs oben: nur das VERTRAUENSWUERDIGE,
       eingebettete Buendel darf eine unbekannte Situation neu anlegen; ein citizen-uploaded
       Buendel bleibt beim Bestandsverhalten (unbekannte-situation), wie zuvor. */
    if (!SITUATION_BY_ID[situationId]) {
      if (!ausEingebettetemBuendel) { bericht.uebersprungen.push({ situationId, grund: 'unbekannte-situation' }); continue; }
      _situationAusBuendelErzeugen(situationId, eintrag);
    }
    const r = buergermodulSituationErsetzen(situationId, bloecke);
    if (!r.angewandt) { bericht.uebersprungen.push({ situationId, grund: r.grund }); continue; }
    bericht.situationen++;
    bericht.situationsEintraege += r.angenommen;
    for (const v of (r.verworfen || [])) bericht.verworfen.push(Object.assign({ situationId }, v));
  }
  // U2-ADR-346 (A2) — woertlicher Spiegel des Situations-Zweigs oben, MIT EINER Abweichung,
  // GEMESSEN nicht angenommen: `erstePartieWizardSchritteDefsPruefen` verlangt `def.frage` als
  // nicht-leeren String — `frage` ist eine Textsatz-INJIZIERTE Eigenschaft, die der Bündel-
  // Eintrag bewusst NICHT trägt (sonst stünde derselbe deutsche Text zweimal im Bestand, s.
  // U2-ADR-341b §10). `moduleDefs` aus dem rohen Bündel-Eintrag gebaut, wie bei Situationen,
  // verwirft darum JEDEN Schritt als „form". Der Ausweg gilt NUR für den Bootstrap-Fall (Wizard
  // existierte noch nicht, wird hier ERST erzeugt): erst erzeugen (das injiziert `frage` live
  // über `_textsatzAufWizardsAnwenden`), DANN `moduleDefs` aus dem so entstandenen, LEBENDEN
  // `WIZARD_BY_ID[wizardId].schritte` bauen — der nachfolgende Ersetzen-Aufruf gleicht sich
  // damit selbst an (no-op im Regelbetrieb). Existierte der Wizard bereits nativ, bleibt
  // `moduleDefs` aus dem gelieferten `eintrag.schritte` gebaut — der unveränderte Weg für ein
  // zweites, z. B. citizen-uploadetes Modul mit echtem, autorisiertem `frage`-Text.
  for (const wizardId of Object.keys(wizards || {})) {
    if (WIZARD_BUENDEL_VERBOTENE_IDS.includes(wizardId)) {
      // Dieser Assistent läuft über den `dokumente`-Schlüssel (U2-ADR-344), nicht über `wizards` (U2-ADR-346); zwei Wege überschrieben sich still.
      throw _kennungsFehler('wizard-nur-ueber-dokumente', '', wizardId);
    }
    const eintrag = wizards[wizardId];
    if (!_wizardBuendelEintragGueltig(eintrag)) { bericht.uebersprungen.push({ wizardId, grund: 'keine-schritte' }); continue; }
    let geradeErzeugt = false;
    if (!WIZARD_BY_ID[wizardId]) {
      if (!ausEingebettetemBuendel) { bericht.uebersprungen.push({ wizardId, grund: 'unbekannter-wizard' }); continue; }
      _wizardAusBuendelErzeugen(wizardId, eintrag);
      geradeErzeugt = true;
    }
    const quelleSchritte = geradeErzeugt
      ? ((WIZARD_BY_ID[wizardId] && Array.isArray(WIZARD_BY_ID[wizardId].schritte)) ? WIZARD_BY_ID[wizardId].schritte : [])
      : eintrag.schritte;
    const moduleDefs = quelleSchritte.map((s) => {
      const { feld, ...rest } = (s || {});
      return Object.assign({ feldId: feld && feld.id, feld }, rest);
    });
    const r2 = buergermodulWizardErsetzen(wizardId, moduleDefs);
    if (!r2.angewandt) { bericht.uebersprungen.push({ wizardId, grund: r2.grund }); continue; }
    bericht.wizards++;
    bericht.wizardSchritte += r2.angenommen;
    for (const v of (r2.verworfen || [])) bericht.verworfen.push(Object.assign({ wizardId }, v));
  }
  /* Dokumente: aus AB_WERK_DOKUMENTE (Ab-Werk-Saat, kein Bündel-Teil). Die Schritte stehen als Bauplan im Rechtsraum-Modul oder am Dokument
     selbst; ein Dokument zählt, wenn es ein Objekt ist (U2-ADR-507, Nachtrag 29.10.2026). */
  if (dokumente) {
    for (const name of Object.keys(dokumente)) {
      const inhalt = dokumente[name];
      if (!inhalt || typeof inhalt !== 'object' || Array.isArray(inhalt)) {
        bericht.uebersprungen.push({ dokument: name, grund: 'kein-objekt' }); continue;
      }
      bericht.dokumente++;
    }
    _BUENDEL_DOKUMENTE = dokumente;
  } else if (dokumente) {
    for (const name of Object.keys(dokumente)) bericht.uebersprungen.push({ dokument: name, grund: 'nicht-eingebettet' });
  }
  /* `angewandt` war frueher ab hier IMMER wahr — es sagte nur „ein Buendel lag vor", nicht
     „etwas ist angekommen". Gemessen am 06.09.2026 mit geleertem `SEKTOREN`: der Bericht
     meldete `angewandt: true` bei DREIZEHN uebersprungenen Bereichen und null angewandten
     Feldern. Das ist der Zustand „Depot vollstaendig leer" mit einer Erfolgsmeldung daneben —
     dieselbe Klasse Deckungs-Suggestion, gegen die sonst Waechter stehen, nur im Bericht
     selbst. Wahr ist es jetzt genau dann, wenn wenigstens ein Bereich oder eine Situation
     wirklich angewandt wurde. */
  bericht.angewandt = (bericht.bereiche + bericht.situationen + bericht.wizards + bericht.dokumente) > 0;
  if (!bericht.angewandt) bericht.grund = 'nichts-angewandt';
  return bericht;
}

/* Der Aufruf. Steht hier und nicht in einer Boot-Funktion, weil er von keinem
   Depot abhaengt: er faehrt einmal beim Laden des Kerns, wie der Bau von
   SEKTOREN selbst. Ohne Buendel ist er ein no-op — messbar, nicht geglaubt.

   ⚠ ER TRAEGT NICHT FUER `WIZARDS`, und das ist kein Versehen, sondern eine
   Struktureigenschaft (U2-ADR-304, unabhaengig gemessen und hier nachgeprueft):
   das `WIZARDS`-Literal steht rund 8000 Zeilen WEITER OBEN und ruft darin
   achtmal `_katalogOptionen(sektorId, feldId)`. Diese Funktion liefert
   `def.optionen` SOFORT zurueck — die Options-Arrays sind damit schon bei der
   Auswertung des Literals als WERT eingefangen, lange bevor diese Zeile laeuft.

   Ein Buendel, das die Optionen eines Katalogfeldes AENDERT, erreicht die
   Assistenten darum nicht. Solange das Buendel den nativen Bestand nur
   reasserted (der bewiesene Rundweg), faellt das nicht auf — es faellt erst auf,
   wenn jemand den Bestand wirklich austauscht, und dann still.

   WER DAS LOESEN WILL, loest es an den acht Stellen, nicht hier: `_katalogOptionen`
   muesste zur Aufrufzeit statt zur Auswertungszeit aufloesen (Getter oder
   Funktion), so wie `bereichsModulPruefen` es beim `label` bereits tut. Das ist
   ein eigener Gegenstand mit eigener Entscheidung — dieser Aufrufer ist fuer
   Sektoren richtig und fuer Assistenten schlicht nicht zustaendig. */
/* U2-ADR-341 (06.09.2026) — DIE KETTE, NAMENTLICH: alles, was auf den ZUSAMMENGESETZTEN
   Bestand angewiesen ist (nativer Block + Bündel), gehört HINTER diesen Aufruf — nicht in ein
   Literal davor. `WIZARDS` steht ~9000 Zeilen weiter oben und wird beim Skript-PARSE gebaut,
   lange bevor hier irgendetwas läuft; ein Feld, dessen Optionen aus einer Situation stammen,
   kann sie zu diesem frühen Zeitpunkt nicht kennen, wenn die Situation selbst erst über das
   Bündel entsteht. Diese Funktion schließt genau diese eine Lücke — für Situationen. Die
   verwandte, ÄLTERE und dokumentiert UNGELÖSTE Lücke bei SEKTOR-Katalogfeldern
   (`_katalogOptionen`, achtfach in WIZARDS, s. Kommentar über dem Bündel-Aufruf unten) ist
   davon NICHT berührt — eigener Gegenstand, eigene Entscheidung, hier bewusst nicht mitgelöst.

   AUFLAGE 1 (06.09.2026): Felder mit `optionenAus` tragen KEIN `optionen: []` — der
   Schlüssel fehlt vollständig. Ein verfrühter Leser bekommt `undefined`, laut und sofort, statt
   eines leeren, still falschen Auswahlfelds. AUFLAGE 2: der Durchlauf zählt seine Ausbeute und
   wirft, wenn er nichts materialisiert hat — sonst ist er grün, weil er nichts gefunden hat,
   und ein umbenanntes `optionenAus` liefe stillschweigend leer durch.

   NACHTRAG (06.09.2026, U2-ADR-346/A2) — AUFLAGE 2 WAR ZU WEIT GEFASST: Der einzige
   Träger von `optionenAus` ist `gebwiz`, und `gebwiz` existiert seit A2 nur, wenn ein
   `wizards`-tragendes Bündel tatsächlich angewandt wurde (nativ ist WIZARDS nur noch
   `[pvwiz, kiwiz]`). „Kein Bündel" ist ein GETRAGENER, U2-ADR-312-konformer Boot-Zustand — dort
   ist `gefunden === 0` die RICHTIGE Antwort, kein Fund. Die Zusicherung sollte einen verfehlten
   ANKER fangen, nicht einen abwesenden GEGENSTAND: wer sucht, muss sagen, ob er überhaupt etwas
   zu suchen hatte. Das Kriterium hängt darum am BERICHT (`wizardsAngewandt`, aus
   `_BUERGERMODUL_BUENDEL_BERICHT.wizards > 0` — NICHT an einer Heuristik wie „WIZARDS ist nicht
   leer", das wäre wieder ein Rückschluss aus dem Zustand statt eine echte Vorbedingung). Der
   scharfe Fall wirft unverändert — nur die Vorbedingung wurde enger, nicht die Strenge
   geringer. */
/* NACHTRAG (07.11.2026, Assistenten-Urteil W03): der Geburts-Assistent fragt nur noch nach dem Kind; mit `geburt_kind_kv` ging
   der letzte Träger von `optionenAus`. Der Wurf hängt darum zusätzlich daran, ob die Quelle der Assistenten überhaupt einen
   Verweis TRÄGT (`situationsVerweiseErwartet`, aus dem Quelltext der Quelle, nicht aus WIZARDS): trägt sie einen und der
   Durchlauf findet keinen, ist der Anker verfehlt und es wirft wie bisher; trägt sie keinen, ist null die richtige Antwort.
   Ohne zweites Argument gilt die alte Vorbedingung. Probe: tests/wizard-optionen-aus-materialisieren-u2-adr-341.test.js. */
function _wizardQuelleTraegtOptionenAus() {
  try {
    const quelle = JSON.stringify(AB_WERK_WIZARD_QUELLEN) + JSON.stringify(typeof BUERGERMODUL_BUENDEL === 'undefined' ? null : BUERGERMODUL_BUENDEL);
    return quelle.includes('"optionenAus"');
  } catch (_) { return true; }   // im Zweifel streng: die alte Vorbedingung
}
function _wizardOptionenAusMaterialisieren(wizardsAngewandt, situationsVerweiseErwartet) {
  const situationErwartet = situationsVerweiseErwartet === undefined ? wizardsAngewandt : (wizardsAngewandt && situationsVerweiseErwartet);
  /* ZWEI GETRENNTE ZÄHLER, NICHT EINER (06.09.2026): ein gemeinsamer
     `gefunden`-Zähler über beide Referenz-Arten hätte Auflage 2 GESCHWÄCHT statt vereinheitlicht
     — verschwindet der EINE `optionenAus`-Verweis, aber die acht `katalogOptionenAus`-Verweise
     bleiben, wäre die Summe weiterhin > 0, und genau die Referenz, die verschwand, bliebe
     unbemerkt. Real getroffen beim Bau: die bestehende Auflage-2-Gegenprobe (entfernt den
     einzigen `optionenAus`-Verweis) hörte auf zu werfen, sobald ein gemeinsamer Zähler kam. Jede
     Art hat darum ihre EIGENE Vorbedingung und ihren EIGENEN Wurf — „ein Mechanismus, eine
     Stelle" heißt hier: eine Funktion, ein Durchlauf, zwei unabhängig geprüfte Referenz-Arten. */
  let gefundenSituation = 0;
  let materialisiertSituation = 0;
  let gefundenKatalog = 0;
  let materialisiertKatalog = 0;
  for (const wiz of WIZARDS) {
    for (const schritt of (Array.isArray(wiz.schritte) ? wiz.schritte : [])) {
      const felder = [schritt.feld].concat(
        (schritt.feld && Array.isArray(schritt.feld.unterFelder)) ? schritt.feld.unterFelder : []);
      for (const feld of felder) {
        if (feld && feld.optionenAus) {
          gefundenSituation++;
          const quelle = feld.optionenAus;
          if (!quelle.situation || !quelle.feld) {
            // Immer ein Abbruch: anders als eine fehlende Situation (unten) ist ein Verweis ohne Ziel kein Depot-Zustand, sondern ein Fehler im Modul.
            throw new Error(`_wizardOptionenAusMaterialisieren: ${wiz.id}/${schritt.feld.id}: optionenAus-ohne-ziel`);
          }
          /* GRACEFUL, NICHT HART: fehlt die referenzierte Situation WIRKLICH (leeres Bündel,
             z. B. beim Rot-Beweis „nativer Block leer + Bündel leer"), ist das ein legitimer
             Boot-Zustand — der Kern muss LADEN, nicht sterben. `_situationFeldOptionen` selbst
             bleibt hart (wirft bei fehlender Situation) — das ist für DIREKTE Aufrufer richtig,
             die eine existierende Situation voraussetzen dürfen. Der Materialisierungs-Durchlauf
             prüft darum VOR dem Aufruf, statt den Wurf zu fangen. */
          if (!SITUATION_BY_ID[quelle.situation]) { feld.optionen = []; continue; }
          feld.optionen = _situationFeldOptionen(quelle.situation, quelle.feld);
          materialisiertSituation++;
          continue;
        }
        /* U2-ADR-346-Nachtrag (06.09.2026) — ZWEITE REFERENZ-ART, DERSELBE MECHANISMUS.
           Acht Wizard-Felder lasen ihre `optionen` nativ über `get optionen() { return
           _katalogOptionen(sektorId, feldId, erlaubteWerte); } }` — LIVE, bei jedem Zugriff neu,
           damit U2-ADR-304 gilt: ein Bereichs-Modul, das zur Laufzeit andockt (oder ein leeres
           SEKTOREN, U2-ADR-312), erreicht die Bürgerin AUCH über den Assistenten, nicht nur über
           den Bereich selbst. `JSON.parse(JSON.stringify(...))` (der Bündel-Schnappschuss, s.
           tools/wizards-ins-buendel-schreiben.js) friert einen Getter zu seinem Wert beim
           Erfassungszeitpunkt ein — GENAU der Fund, den `optionenAus` oben für Situationen schon
           löste, hier für Sektor-Kataloge. Anders als `optionenAus`: `feld.optionen` wird NICHT
           auf einen WERT gesetzt, sondern auf einen GETTER — `_katalogOptionen` muss bei JEDEM
           Zugriff neu laufen, nicht nur einmal hier, sonst wäre die Bindung wieder eingefroren,
           nur einen Materialisierungs-Schritt später. `_katalogOptionen` selbst ist bereits
           GRACEFUL (liefert `[]` bei fehlendem Bereich, U2-ADR-312) — kein zusätzlicher
           Vorab-Check nötig, anders als bei `optionenAus`/SITUATION_BY_ID oben. */
        if (feld && feld.katalogOptionenAus) {
          gefundenKatalog++;
          const quelle = feld.katalogOptionenAus;
          if (!quelle.sektorId || !quelle.feldId) {
            throw _kennungsFehler('katalog-optionen-verweis-unvollstaendig', '', `${wiz.id}/${schritt.feld.id}`);
          }
          Object.defineProperty(feld, 'optionen', {
            configurable: true, enumerable: true,
            get() { return _katalogOptionen(quelle.sektorId, quelle.feldId, quelle.erlaubteWerte); },
          });
          materialisiertKatalog++;
        }
      }
    }
  }
  if (situationErwartet && gefundenSituation === 0) {
    throw new Error('wizard-optionenAus-ohne-treffer');
  }
  if (wizardsAngewandt && gefundenKatalog === 0) {
    throw new Error('wizard-katalogOptionenAus-ohne-treffer');
  }
  const gefunden = gefundenSituation + gefundenKatalog;
  const materialisiert = materialisiertSituation + materialisiertKatalog;
  return { gefunden, materialisiert, gefundenSituation, materialisiertSituation, gefundenKatalog, materialisiertKatalog };
}

/* Does a source of a document say anything? An empty text, an empty list, a list with an empty entry and anything but words count like a missing one. */
function _documentTextFilled(w) { return Array.isArray(w) ? w.length > 0 && w.every(_documentTextFilled) : typeof w === 'string' && !!w.trim(); }
// Every text a document names around its sections (title, origin, signatures, confirmation, note on the form, foot): is there, and none is empty.
function _documentFrameFilled(w) {
  if (!w || typeof w !== 'object') return true;
  return w.satz || w.dokument ? _documentTextFilled(_vorsorgeText(w)) : Object.values(w).every(_documentFrameFilled);
}
function _dokumentTeilLesen(quelle, teil, feldId) {
  if (feldId) {
    const st = (Array.isArray(quelle.steps) ? quelle.steps : []).find(s => s.feld && s.feld.id === feldId);
    return st ? st[teil] : undefined;
  }
  return quelle[teil];
}
/* `quelle` darf fehlen (Bündel traegt das Dokument noch nicht, oder ueberhaupt kein Buendel-
   Dokumenten-Zweig) — das ist ein legitimer Boot-Zustand (leeres Buendel), kein Bug: `gefunden`
   zaehlt trotzdem jede Referenz im Literal (die Auflage, die einen umbenannten/entfernten
   Verweis fangen soll), nur `materialisiert` bleibt dann aus. Dieselbe Unterscheidung wie bei
   `_wizardOptionenAusMaterialisieren`/`SITUATION_BY_ID`. */
function _dokumentAbschnitteMaterialisieren(abschnitte, quelle, zaehler) {
  for (const abschnitt of (Array.isArray(abschnitte) ? abschnitte : [])) {
    for (const blk of (Array.isArray(abschnitt.bloecke) ? abschnitt.bloecke : [])) {
      if (blk.einleitungAus) {
        zaehler.gefunden++;
        const wert = quelle ? _dokumentTeilLesen(quelle, blk.einleitungAus.teil, blk.einleitungAus.feld) : undefined;
        if (typeof wert !== 'undefined') blk.einleitung = wert;
        if (_documentTextFilled(wert)) zaehler.materialisiert++;
      }
      if (blk.texteAus) {
        zaehler.gefunden++;
        const wert = quelle ? _dokumentTeilLesen(quelle, blk.texteAus.teil, blk.texteAus.feld) : undefined;
        if (typeof wert !== 'undefined') blk.texte = Array.isArray(wert) ? wert : [wert];
        if (_documentTextFilled(wert)) zaehler.materialisiert++;
      }
    }
  }
}
/* U2-ADR-344: the wording of a document stands in its module. The kernel keeps no copy: a block of the document names the part it needs
   (`einleitungAus`, `texteAus`), and the fill below writes it once the modules are read. Same two conditions as U2-ADR-341: a reference instead of a
   value up to this point, and it throws when no reference is found although a document is there.

   Creates the assistants from the envelope (`korpusWizard`) of the document files, in their order; the steps follow below from the step sets. No envelope,
   no assistant: that is the intended state of the kernel without modules. An unknown id throws in `_korpusWizardAusAbWerkErzeugen`. The envelope
   carries no text but belongs to the document of its legal area; a module for another one brings its own. */
function _korpusWizardsAnlegen() {
  const umschlaege = AB_WERK_DOKUMENTE.flatMap((file) => (file && Array.isArray(file.korpusWizard)) ? file.korpusWizard : []);
  const neue = [];
  for (const eintrag of umschlaege) {
    // Without the module `vorsorge-ablauf` no document exists, so no assistant either; the depot still opens. With the module an unknown name throws.
    if (!_VORSORGE_ABLAUF.assistenten) continue;
    if (WIZARD_BY_ID[eintrag && eintrag.id]) continue;
    neue.push(_korpusWizardAusAbWerkErzeugen(eintrag));
  }
  if (!neue.length) return;
  _textsatzAufWizardsAnwenden(neue);
  // VORN einreihen: pvwiz/kiwiz standen immer vor den Bündel-Wizards, die Reihenfolge bleibt.
  WIZARDS = Object.freeze(neue.concat(WIZARDS));
  WIZARD_BY_ID = Object.freeze(Object.assign({}, WIZARD_BY_ID, Object.fromEntries(neue.map((w) => [w.id, w]))));
}

/* U2-ADR-440 (27.09.2026): die Festlegungen der Patientenverfügung werden Kennungen im Bereich Vorsorge, damit eine Anfrage
   (etwa der Klinik) sie erfragen kann. Die Werte stehen längst in data.sektoren.advanceCare unter genau diesen Schlüsseln — der
   Assistent pvwiz schreibt dorthin (`_engineArea`); gefehlt hat nur die Deklaration als Feld des Bereichs. EINE QUELLE: die
   Sektion wird hier zur Laufzeit aus dem Schrittsatz des Motors abgeleitet (Id, Typ, Optionswerte, Sichtbarkeit), nicht ein zweites Mal
   gepflegt; Beschriftungen und Optionstexte kommen über den Textsatz, dessen Wortlaut die Sprach-Erzeuger aus dem Satz des
   Assistenten ableiten. Alle Felder sind sensibel (Freigabe einzeln), im Formular nur mit Wert sichtbar (`nurMitWert`) und dort
   nur angezeigt, nicht bearbeitbar (`nurAnzeige`) — die Eingabe bleibt beim Assistenten, der den amtlichen Wortlaut zusammensetzt.
   Keine Schemastufe: es wird deklariert, nicht verschoben. Probe: tests/pv-festlegungen-kennungen.test.js */
// The section is named by the engine that reads the area (`decisionsSection`, vorsorge-ablauf); without the name there is no section.
const _DECISIONS_ENGINE = _engineWhere('source', 'area');
const PV_FESTLEGUNGEN_SEKTION = _vorsorgeMotor(_DECISIONS_ENGINE).decisionsSection || null;
/* Kennzeichen eines abgeleiteten Feldes, nicht aufzählbar (bleibt aus jeder Serialisierung). Der W-5-Wächter verlangt es an jedem Feld
   der Sektion: ein von Hand eingefügtes Feld trägt es nicht (tools/w5-wizard-instrument-zeile-pruefen.js). */
const PV_FESTLEGUNG_ABGELEITET = 'derivedFromDocument';
/* Ein Bereichsobjekt nimmt die Sektion auf: beim Start der native Bereich, in Pro der aus BEREICHE_NATIV_KATALOG nachgereichte
   (B12-Weg in `_sektorIndexNeuBauen`, s. `_pvFestlegungenNachreichen`) — dieselbe Ableitung, kein zweiter Weg. */
function _pvFestlegungenSektionAbleiten(bereich) {
  const sek = bereich || _eigenerWert(SEKTOR_BY_ID, _VORSORGE_ORTE.bereich);
  if (!PV_FESTLEGUNGEN_SEKTION || !sek || !Array.isArray(sek.sektionen) || !_engineSteps(_DECISIONS_ENGINE).length) return;
  /* Steht die Sektion schon und trägt Felder, bleibt sie (ein von Hand eingefügtes Feld fängt W-5). Hat ein späteres Ersetzen des
     Bereichs sie geleert (`buergermodulSektorErsetzen` verteilt die Felder jeder Sektion neu, die Moduldatei trägt diese nie), wird
     sie neu abgeleitet — gefunden 28.09.2026 in der Abnahme „alle (damals dreizehn) Bereiche als Modul geladen". */
  const vorhanden = sek.sektionen.findIndex((x) => x && x.id === PV_FESTLEGUNGEN_SEKTION);
  if (vorhanden >= 0) {
    if (Array.isArray(sek.sektionen[vorhanden].felder) && sek.sektionen[vorhanden].felder.length) return;
    sek.sektionen.splice(vorhanden, 1);
  }
  /* Beschriftungen kommen über den Textsatz (advanceCare.<id>.label, advanceCare.<id>/<wert>.label), den die Sprach-Erzeuger aus dem
     Satz des Assistenten ableiten (tools/lib/pv-festlegungen-textsatz.js) — derselbe Wortlaut, eine gepflegte Fassung. */
  const felder = _engineSteps(_DECISIONS_ENGINE).map((st) => {
    const q = st.feld;
    const f = { id: q.id, typ: q.typ, sensibel: true, nurMitWert: true, nurAnzeige: true };
    for (const k of ['entitaet', 'sichtbarWenn', 'verborgenWenn']) if (q[k] !== undefined) f[k] = q[k];
    if (Array.isArray(q.optionen)) f.optionen = q.optionen.map((o) => ({ wert: o.wert }));
    Object.defineProperty(f, PV_FESTLEGUNG_ABGELEITET, { value: true, enumerable: false });
    _textsatzFeldFuellen(f, _VORSORGE_ORTE.bereich + '.' + f.id);
    return f;
  });
  const sektion = { id: PV_FESTLEGUNGEN_SEKTION, felder };
  _TEXTSATZ_FUELLEN(sektion, _VORSORGE_ORTE.bereich + '#' + PV_FESTLEGUNGEN_SEKTION, true);
  sek.sektionen.push(sektion);
}

/* U2-ADR-507 (Nachtrag 29.10.2026): der Bauplan eines Instruments — die Schritte von Patientenverfügung und Vollmacht — steht im
   Rechtsraum-Modul der Zusammenstellung (typen.<typ>.bauplan), nur aus der Ab-Werk-Saat, nie aus `data` oder einem eingelassenen
   Modul. Eine Kopie, damit der Textsatz-Lauf, der Beschriftungen an die Schritte hängt, die Ab-Werk-Region nicht verändert. Kein
   Bauplan (Gerüst, Produkt ohne Ergänzung, Typ ohne Schritte): null. */
function _rechtsraumBauplanLesen(typ) {
  const modul = _rechtsraumModulDerZusammenstellung();
  const eintrag = modul && modul.typen && modul.typen[typ];
  return (eintrag && Array.isArray(eintrag.bauplan) && eintrag.bauplan.length) ? JSON.parse(JSON.stringify(eintrag.bauplan)) : null;
}

function _dokumenteAusBuendelMaterialisieren() {
  const zaehler = { gefunden: 0, materialisiert: 0 };
  _korpusWizardsAnlegen();
  const documents = _BUENDEL_DOKUMENTE || {};
  let sectionsExpected = false;
  for (const [name, set] of Object.entries(STEP_SETS)) {
    const def = _vorsorgeMotor(name), text = _eigenerWert(documents, def.schrittsatz) || null;
    // The steps: the plan of the legal area for this kind of document, else the steps the document brings itself.
    const steps = _rechtsraumBauplanLesen(def.typ) || (text && Array.isArray(text.steps) && text.steps.length ? text.steps : null);
    if (steps) {
      set.steps.splice(0, set.steps.length, ...steps);
      // The assistants of this engine are built anew. The text set runs again over them: question and help are written at the step, not in the plan (U2-ADR-344 §5).
      for (const w of WIZARDS.filter((x) => _engineOfAssistant(x.id) === name)) {
        w.schritte = _assistantSteps(w.id);
        _textsatzAufWizardsAnwenden([w]);
      }
      if (def.fieldTexts) _textsatzOnStepFields(set.steps, def.fieldTexts);
    }
    const sections = documentEngine(name).abschnitte, own = { gefunden: 0, materialisiert: 0 };
    _dokumentAbschnitteMaterialisieren(sections, (steps || text) ? Object.assign({}, text || {}, { steps: steps || [] }) : null, own);
    zaehler.gefunden += own.gefunden; zaehler.materialisiert += own.materialisiert;
    if (text && Array.isArray(sections) && sections.length) sectionsExpected = true;
    // A document whose steps, wording or opening sentence are missing would come out as half a sheet. The product then does not offer it at all.
    if (!steps || own.materialisiert < own.gefunden || (def.opening === 'sentence' && !_documentTextFilled(_vorsorgeText(def.sentence)))) _DOKUMENT_MODUL_IM_REZEPT.delete(def.modul);
  }
  for (const row of _VORSORGE_DOKUMENTE) if (row.dokAusgabe && !_documentFrameFilled(row.dokAusgabe)) _DOKUMENT_MODUL_IM_REZEPT.delete(row.id);
  _pvFestlegungenSektionAbleiten();
  _pvFestlegungenNachreichen.bereit = true;

  /* Without a document, or with documents but no sections (Pro carries no document module, U2-ADR-243 §9), there is nothing to find: that is a valid
     start. A document with sections and not one reference is a missed anchor, and it throws. */
  if (sectionsExpected && zaehler.gefunden === 0) {
    // Kein Blockfeld mit einleitungAus/texteAus: eine Referenz ist umbenannt oder der letzte Verweis entfernt. Ein Durchlauf, der nichts findet, darf nicht grün aussehen.
    throw _kennungsFehler('dokumente-ohne-blockfelder');
  }
  return zaehler;
}
/* Register-Ausbau (VDM1-Auftrag, 17.09.2026) — läuft VOR `buergermodulBuendelAnwenden`, damit
   ein Produkt, das seine Situationen/Wizards ab Werk selbst mitbringt, sie zuerst registriert;
   der native Bündel-Zweig (unten, `if (!SITUATION_BY_ID[id])`/`if (!WIZARD_BY_ID[id])`) findet
   sie dann schon vor und legt nichts doppelt an — dieselbe Reihenfolge wie
   `_logikModulAbWerkSeed()` weiter oben. Ohne Depot (`d` undefiniert): nur die AB_WERK-Stufe
   greift, die Mitschrift-Stufe liest defensiv leer (s. Kopf-Kommentar an den Funktionen). */
try { _situationModulAbWerkSeed(); } catch (e) { /* s. Kommentar an _logikModulAbWerkSeed — TDZ-Fang, Re-Seed holt nach */ }
/* Von Hand nachgetragen (18.09.2026) aus Commit 96f87e41 (Arbeitsbaum wt-konfektion-nativ-lesen,
   heute früh) — dieser Zweig hier (Basis 71917c08 + Gesamtstand) hat den Commit nie geerbt
   (geprüft: `git merge-base --is-ancestor 96f87e41 71917c08` verneint), kein cherry-pick, weil
   die Kette das hier nicht erlaubt und sich der Baum seither geändert hat. Der Rückgabewert wird
   festgehalten, nicht verworfen — `_wizardOptionenAusMaterialisieren`s Wurf-Schranke (unten)
   hing bisher NUR an `_BUERGERMODUL_BUENDEL_BERICHT.wizards > 0`, das seit dem echten Schnitt
   unconditional 0 ist (BUERGERMODUL_BUENDEL immer null) — der Riegel konnte darum nie mehr
   feuern, unabhängig vom echten AB_WERK-Bestand. */
let _WIZARD_AB_WERK_GESAET = [];
try { _WIZARD_AB_WERK_GESAET = _wizardModulAbWerkSeed(); } catch (e) { /* dito */ }
const _BUERGERMODUL_BUENDEL_BERICHT = buergermodulBuendelAnwenden(BUERGERMODUL_BUENDEL);

/* DER BOOT-AUFRUFER DER BEREICHS-SAAT (Zug 0, 09.09.2026).

   Das Bündel wird beim LADEN des Skripts angewandt (die Zeile darüber). Die Ab-Werk-Saat lief
   bis hierher erst zur DEPOT-Zeit (`_bereichsModuleAusDepotAnmelden`). Solange nichts gesät
   ist, fällt das nicht auf — mit einem gesäten Bereich lieferte `bereicheAlle()` VOR dem
   ersten Depot einen weniger, für die Bürgerin sichtbar, bevor sie überhaupt ein Depot
   geöffnet hat.

   KEIN UMBAU DER BOOT-REIHENFOLGE, sondern ein zweiter Aufrufer für einen Weg, der ohnehin
   depotfrei ist: gemessen läuft `_bereichModulAbWerkSeed(null)` ohne Depot durch, und alle
   Abhängigkeiten (AB_WERK_TEXTSATZ_DE, textLesen, bereichsModulPruefen) stehen tausende
   Zeilen VOR dieser Stelle. `null` heisst ausdrücklich „kein Depot" — die Mitschrift-Stufe
   bleibt dabei leer, sie kommt erst mit dem Depot-Übergang dazu.

   IM NATIVEN GERÜST IST DER AUFRUF FOLGENLOS (beide Ab-Werk-Quellen sind leer). Er stellt
   nur her, dass `V.SEKTOREN` und `bereicheAlle()` überhaupt auseinanderfallen KÖNNEN — die
   Vorbedingung dafür, die zweiundvierzig Lesearten in `tools/` zusammenzuführen, ohne dass
   die Umstellung unbeweisbar bleibt. */
_bereichsModuleAusDepotAnmelden(null);

/* SEKTOREN als EINMALIGER Spiegel von bereicheAlle() an dieser Stelle, kein Getter (bereicheAlle()
   liest SEKTOREN selbst, ein Getter wäre rekursiv). NACH der Registry-Saat (Zeile darüber), VOR
   jedem Depot — kein bereichssatz kann hier schon gesetzt sein, der Schnappschuss ist der volle,
   ungefilterte Katalog.

   BLEIBT, KEIN WEGWERF-WÄCHTER (ENTSCHEIDUNG 18.09.2026, Pro-additiv-Klasse, „12 statt 6"-Fund):
   diese Zeile war zunächst als Ursache der Bereichs-Verdopplung verdächtigt, dann geprüft und
   bewusst behalten. Ohne sie bleibt SEKTOREN dauerhaft leer (der Einzeln-Weg über
   `_bereichAusBuendelErzeugen` ist seit dem Schnitt tot) — bei PRIVAT UND PRO, nicht nur bei Pro.
   `_feldDefFuerAlt` (Zeile ~43411, in `depotNormalisieren`) liest roh `SEKTOREN.find(...)` als
   Rückfall für alte Feld-Kennungen eines Import-Depots — ohne den Schnappschuss liefert das immer
   `undefined`, und der Import eines vor Monaten angelegten Depots bricht wieder (Schema-
   Migrationsstufe 55/57, s. Rot-Probe mit dem v515-Testdepot,
   „[V515-Testdepot·Alt-in-Pro]" — dort mit deaktivierter Zeile gegengeprüft, tatsächlich rot,
   nicht nur hergeleitet). Schwächer betroffen: die `imKatalog`-Schließungen bei Zeile
   ~16169/16211 lesen SEKTOREN ebenfalls roh als Dublettenwächter beim Einlass. Die Verdopplung,
   die diese Zeile verursachte, ist NICHT hier behoben, sondern an der Quelle:
   `_bereicheKanonischOrdnen`s `fremd`-Zweig trägt seither denselben Dublettenwächter wie der
   eingebaute Zweig (s. dort) — der Schnappschuss darf seither unbesorgt mit der Registry
   überlappen. Wer diese Zeile wegen der Verdopplung wieder streichen will: das Problem, das sie
   lösen sollte, ist schon gelöst, aber das Problem, das SIE löst — der Depot-Import —, ist es
   nicht. */
SEKTOREN = Object.freeze(bereicheAlle());

/* Nachtrag 18.09.2026 (B12-Reparatur, Auftrag): `_BEREICH_IDS_ERSETZT` hatte bis
   hierher EINEN einzigen Schreiber — den toten `bereichsErsatz`-Zweig (entfernt am 29.10.2026, Nachtrag zu U2-ADR-348) in
   `buergermodulBuendelAnwenden` (`ausEingebettetemBuendel` kann seit `BUERGERMODUL_BUENDEL = null`
   nie mehr wahr werden, s. Vermerk dort). `_BEREICH_IDS_ERSETZT` blieb darum IMMER leer —
   `_ruhendeBereichIds()` gab für JEDES Produkt sofort `[]` zurück (eigener früher Return, s. dort),
   unabhängig davon, was eine geöffnete Datei trägt. Im additiven Modell (Produktentscheidung, 18.09.2026:
   „Gerüst + Templates = Produkt") gibt es kein `bereichsErsatz` mehr, das diese Menge füllen
   könnte — die Menge ergibt sich jetzt direkt aus der Zusammensetzung: welche der dreizehn
   nativen Bereichs-IDs dieses Produkt NICHT in sein eigenes SEKTOREN gebacken hat. Für Privat
   bleibt das leer (alle dreizehn sind da) — unverändertes Verhalten, wie der Kopf-Kommentar an
   `_BEREICH_IDS_ERSETZT` selbst verlangt („leer heißt nichts ersetzt"). */
_BEREICH_IDS_ERSETZT = Object.freeze(BEREICH_IDS_EINGEBAUT.filter((id) => !SEKTOREN.some((s) => s.id === id)));

/* UND DER TEXTSATZ MUSS DIE GESÄTEN BEREICHE NOCH ERREICHEN (Stufe 2, 09.09.2026).

   DIE REIHENFOLGE, IM QUELLTEXT ABLESBAR: `SEKTOREN` entsteht weit oben und wird von
   `buergermodulBuendelAnwenden` (die Zeile darüber) mit den Bündel-Bereichen gefüllt — DABEI
   läuft der Textsatz über sie. Die Ab-Werk-Saat läuft erst hier, also DANACH. Ein gesäter
   Bereich kam nie an einem Textsatz-Lauf vorbei.

   WAS DAS HIESS, gemessen: `wohnen` trug seine fünfzehn Felder vollständig, aber ohne
   Beschriftung — `label: undefined`, `beispiel: undefined`. Bereichs- und Sektions-Texte
   kamen an, weil der Träger sie als LEBENDE GETTER hält; die Felder reisen roh durch und
   bekommen ihre Texte aus dem Füll-Lauf. Der Bereich war da, die Bürgerin hätte leere
   Beschriftungen gesehen.

   ES IST DER BESTEHENDE WEG, kein zweiter: `_textsatzOrteBegehen` läuft ohnehin über
   `bereicheAlle()` und erreicht die Registry damit von sich aus — er lief hier nur noch nicht
   wieder. Ein eigener Füll-Mechanismus für gesäte Bereiche wäre genau die Naht, gegen die
   dieser Umbau gebaut ist (s. den Kommentar an `_templateSektionenPruefen`).

   UND WARUM NICHT `textsatzNeuAnwenden()`, das naheliegender wäre: es begeht ALLE
   Textsatz-Orte, darunter `MENSCHEN_REGISTER_FELD` — und das ist an dieser Stelle noch nicht
   initialisiert. Gemessen, nicht vermutet: der Aufruf warf
   `ReferenceError: Cannot access 'MENSCHEN_REGISTER_FELD' before initialization`. Die
   temporale Totzone, die für die Bereichs-SAAT hier nachweislich nicht besteht, besteht für
   den vollen Textsatz-Lauf sehr wohl. Der enge Aufruf berührt nur die Bereiche — genau die,
   die neu dazugekommen sind.

   NACHTRAG 16.09.2026 (Code-Review Schranke 2, Befund S1, HOCH): `bereicheAlle()` war hier die
   ANZEIGE, nicht der Katalog. In Pro ersetzt `bereichsErsatz` die Bürger-Bereiche, und `housing`
   — der gesäte, dreizehnte — stand darum nicht in der Liste. Genau das oben beschriebene Symptom
   kam in Pro zurück: fünfzehn Felder ohne Beschriftung. Solange der Bereich ruhte, sah es niemand.
   Seit eine geöffnete Bürger-Akte ihn weckt (Datei-Weg, nach der Normalisierung), warf
   `renderSektor('housing')` in pro-de und pro-en an `escapeHTML(undefined)` — der Knopf stand,
   der Klick endete im Fehler. Die eingebauten Bürger-Bereiche traf es nicht, weil sie schon beim
   Bau von `SEKTOREN` beschriftet werden.
   WARUM HIER UND NICHT BEIM WECKEN: `_textsatzAufSektorenAnwenden` ohne `tun` leert
   `TEXTSATZ_FEHLSTELLEN`. Beim Wecken aufgerufen, hätte jedes Öffnen einer Datei die Fehlstellen
   des Boot-Laufs gelöscht, und der Wächter darauf (tests/textsatz-mechanismus.test.js) wäre nach
   dem Öffnen blind. Hier läuft der Lauf einmal und erreicht jeden Bereich, den es gibt. */
_textsatzAufSektorenAnwenden(_bereicheImKatalog());
const _WIZARD_OPTIONEN_AUS_MATERIALISIERT = _wizardOptionenAusMaterialisieren(
  (_WIZARD_AB_WERK_GESAET && _WIZARD_AB_WERK_GESAET.length > 0) || _BUERGERMODUL_BUENDEL_BERICHT.wizards > 0,
  _wizardQuelleTraegtOptionenAus());
/* NICHT hier aufgerufen: `_dokumenteAusBuendelMaterialisieren` liest documentEngine('pv')/documentEngine('ki'), die erst
   ~17000 Zeilen weiter unten als `const` initialisiert werden (Temporal Dead Zone —
   `ReferenceError: Cannot access 'documentEngine('pv')' before initialization`, selbst gemessen). Der Aufruf
   steht darum direkt hinter der letzten der vier Dokument-Module (documentEngine('bv')). */
/* ⚠ ERST JETZT GIBT ES EINEN BEREICH — und `aktiverSektorId` wurde rund 8 500 Zeilen weiter
   oben gesetzt (`let aktiverSektorId = (bereicheAlle()[0] && bereicheAlle()[0].id) || null;`).
   Zu jenem Zeitpunkt ist `SEKTOREN` seit dem Schnitt leer, `bereicheAlle()` liefert `[]`, und
   die Zuweisung faengt `null` ein — dauerhaft, denn sie ist ein WERT, keine Ableitung.

   WAS DIE BUERGERIN DAVON SAH: „Hier anfangen" oeffnete die App nicht. Keine Bereichs-
   Ueberschrift, kein Wurf, keine Meldung — der Startbildschirm blieb einfach stehen. Gefunden
   allein vom Weg durch die Oberflaeche (Probe „Weg 1: Depot anlegen"); JEDE
   Messung am geladenen Kern war gruen: damals dreizehn Bereiche, 266 Felder, Beschriftungen da.
   „Gebaut" und „erreichbar" sind eben zwei Dinge.

   Die Zeile oben bleibt stehen, statt hierher zu wandern: sie ist weiterhin richtig fuer einen
   Bau OHNE eingebettetes Buendel (dann steht der Bestand nativ, und der erste Bereich ist zu
   jenem Zeitpunkt bekannt). Hier wird nur nachgezogen, was dort mangels Bestand offenblieb. */
if (!aktiverSektorId) {
  const _ersterBereich = bereicheAlle()[0];
  if (_ersterBereich) aktiverSektorId = _ersterBereich.id;
}
// Code-System-Name -> angedockte Registry-systemId. KEINE klinischen Namen hier hartkodiert (andock-code-
// Invariante): aufgeloest gegen die @vd-codeliste-Registry per systemId / kuerzel / uri. Eine praezise
// systemId kommt direkt durch; ein mehrdeutiger Oberbegriff ohne eindeutige Liste bleibt unaufloesbar.
function _codeSystemId(name) {
  if (name == null || name === '') return null;
  const s = String(name);
  if (liesCodeListe(s)) return s;                          // exakte angedockte systemId (Praezisionsfall)
  const treffer = Object.keys(CODE_LISTEN).filter(id => {  // sonst per Kuerzel/URI — aber NUR wenn eindeutig
    const l = _eigenerWert(CODE_LISTEN, id);
    // Teil-Listen sind vom Oberbegriff-Matching ausgenommen (C2): ihr kuerzel/uri benennt das
    // Muttersystem, nicht die Liste — der Oberbegriff bleibt bewusst unauflösbar.
    return l && !l.teilliste && (l.kuerzel === s || l.uri === s);
  });
  // Mehrdeutig (ein Oberbegriff, den sich mehrere praezise Listen unter gleichem Kuerzel teilen) -> NICHT
  // aufloesen (Stufe-0-Regel C2). Genau ein Treffer -> aufloesen; null sonst -> Code faellt weg, Feld bleibt Text.
  return (treffer.length === 1) ? treffer[0] : null;
}
// U2-ADR-051 — Template-Code-Listen (Reise-als-Daten, Datenmodell-Konzept v1.2 §4).
// Namensraum-Disziplin wie bei den Feld-Definitionen: jede mitgebrachte Liste bekommt die
// tpl_-systemId — eine Template-Liste kann eine der fest eingebauten App-Listen strukturell
// NIE beschatten (dasselbe Präfix-Muster wie _tplFeldId).
function _tplCodeListeId(systemId, anbieterId) {
  const slug = umschriftKlein(systemId)
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const schlicht = _TEMPLATE_FELDID_PRAEFIX + (slug || 'codeliste');
  /* ══ DER ANBIETER GEHT IN DIE LISTEN-KENNUNG (A5-Nachbarposten, 20.08.2026) ═══════════════
     DIE LÜCKE, gemessen: bei den FELDERN trennt `_tplFeldId` zwei Anbieter seit U2-ADR-151
     (`tpl_<anbieter>__<slug>`, sobald ein fremder Anbieter den schlichten Namen belegt hat).
     Bei den LISTEN fehlte derselbe Griff. Zwei Kammern mit einer Liste namens `fachgebiete`
     ergaben dieselbe `tpl_fachgebiete` — **die zweite wurde als `id-kollision` verworfen**, und
     die Vorlage der zweiten Kammer kam ohne ihre Codes an.

     Das ist nicht nur ein verlorener Eintrag: die Felder der zweiten Kammer lösen dann gegen die
     Liste der ERSTEN auf, wenn sie durchkäme — ein Code aus einem fremden Vokabular, der
     aussieht wie ein Treffer. Genau die Klasse, die A378 für den Datensatz benannt hat.

     DERSELBE GRIFF, NICHT EIN ZWEITER: schlicht, solange niemand sonst den Namen führt;
     anbieter-qualifiziert, sobald ein FREMDER Anbieter ihn belegt hat. Wer zuerst da war,
     behält seine Kennung — sonst änderte sich eine bereits gespeicherte Kennung nachträglich. */
  const anb = _tplSlug(anbieterId);
  if (!anb) return schlicht;
  const belegt = (data && Array.isArray(data.codeListen)) ? data.codeListen : [];
  const fremd = belegt.find(l => l && l.systemId === schlicht
    && _tplSlug(l.anbieterId) && _tplSlug(l.anbieterId) !== anb);
  const id = fremd ? (_TEMPLATE_FELDID_PRAEFIX + anb + _TPL_AFTER_PROVIDER + (slug || _TPL_LIST_UNNAMED)) : schlicht;
  if (!NAME_ID) return id;
  // The same list again keeps its place; another list of this office whose name leaves the same rest gets one of its own (as the fields, _assignFieldIds).
  const name = String(systemId), gleich = belegt.find(l => l && l.quellSystemId === name && _tplSlug(l.anbieterId) === anb && l.systemId !== schlicht);
  if (gleich) return gleich.systemId;
  const dort = belegt.find(l => l && l.systemId === id);
  return (dort && dort.quellSystemId && !NAME_ID.sameName(dort.quellSystemId, name) && NAME_ID.uncertain(_tplCore(id), dort.quellSystemId, name, umschriftKlein))
    ? _tplCodeListIdFree(id, name, (x) => belegt.some(l => l && l.systemId === x)) : id;
}
function _tplCodeListUri(id) { return 'urn:vivodepot:tpl-codeliste:' + id; }
function _tplCodeListIdFree(id, name, vergeben) {
  return NAME_ID.free(id.slice(0, id.length - _tplCore(id).length) + (NAME_ID.full(name, umschriftKlein) || _TPL_LIST_UNNAMED), vergeben);
}
// Übersetzt template.codeListen (Generator-Vokabular: eintraege[{code, anzeige, synonym?}]) in
// Registry-Definitionen (anzeigeName/synonyme) unter der tpl_-systemId. Kollision INNERHALB eines
// Templates (zwei Listen -> derselbe Slug): erste gewinnt, zweite namentlich verworfen — wie die
// Slug-Kollision der feldIds. `map` (Original-systemId -> tpl_-systemId) speist die Feld-Auflösung.
function _templateCodeListenUebersetzen(template, anbieterId) {
  const roh = (template && Array.isArray(template.codeListen)) ? template.codeListen : [];
  const codeListen = [], verworfeneCodeListen = [], map = {};
  for (const l of roh) {
    if (!l || typeof l.systemId !== 'string' || l.systemId.trim() === '') {
      verworfeneCodeListen.push({ name: STRINGS.importVorlageListeOhneKennung, grund: 'systemid' }); continue;
    }
    let tplId = _tplCodeListeId(l.systemId, anbieterId);
    const vergeben = (x) => codeListen.some(c => c.systemId === x);
    const erste = codeListen.find(c => c.systemId === tplId);
    if (NAME_ID && erste && !NAME_ID.sameName(erste.quellSystemId, l.systemId) && NAME_ID.uncertain(_tplCore(tplId), erste.quellSystemId, l.systemId, umschriftKlein)) tplId = _tplCodeListIdFree(tplId, l.systemId, vergeben);
    if (map[l.systemId] !== undefined || vergeben(tplId)) {
      verworfeneCodeListen.push({ name: l.systemId, grund: 'id-kollision' }); continue;
    }
    const eintraege = (Array.isArray(l.eintraege) ? l.eintraege : [])
      .filter(e => e && typeof e.code === 'string' && e.code !== '')
      .map(e => {
        const d = { code: String(e.code), anzeigeName: String(e.anzeige != null && e.anzeige !== '' ? e.anzeige : e.code) };
        if (e.synonym != null && e.synonym !== '') d.synonyme = [String(e.synonym)];
        return d;
      });
    if (!eintraege.length) { verworfeneCodeListen.push({ name: l.systemId, grund: 'leer' }); continue; }
    codeListen.push({
      systemId: tplId, quellSystemId: String(l.systemId),
      /* Der Anbieter reist mit der Liste — er ist die Stelle, an der die nächste Vorlage
         entscheidet, ob sie sich denselben Namen teilen darf. Er kommt aus DEMSELBEN
         signierten Zertifikat wie der Schlüssel; kein zweiter Kanal. */
      anbieterId: (typeof anbieterId === 'string' && anbieterId) ? anbieterId : null,
      uri: (typeof l.uri === 'string' && l.uri) ? kanonischesCodeSystem(l.uri) : _tplCodeListUri(tplId),
      version: (typeof l.version === 'string') ? l.version : '',
      kuerzel: (typeof l.kuerzel === 'string' && l.kuerzel) ? l.kuerzel : String(l.systemId),
      lizenz: (typeof l.lizenz === 'string') ? l.lizenz : '',
      eintraege,
    });
    map[l.systemId] = tplId;
  }
  return { codeListen, verworfeneCodeListen, map };
}
/* ── Bekannte Feld-Eigenschaften (Nachtrag 23.08.2026, Auftrag „Das Einreich-Schema prüft
   nichts") ────────────────────────────────────────────────────────────────────────────
   ZUG 1 hatte gemessen: JEDE Eigenschaft, die `_templateFeldZuModell` unten liest, kommt an;
   was hier fehlt, verschwindet — ob erfunden (der ZUG-4-Beleg, `kardinalitaet`) oder
   schema-legal, aber nie verdrahtet (`provenienzPflichtig`, U2-ADR/A345, eigenständig in
   `tools/schema-wirkung-pruefen.js` geführt). DIE LISTE IST DIE EINE QUELLE FÜR „WAS DIE
   ÜBERSETZUNG LIEST" — sie MUSS mit jeder neuen `if (g && g.xyz)`-Zeile unten mitwachsen,
   sonst meldet der Wächter (`importPlanGeprueft`, unten) etwas Bekanntes als unbekannt. */
// U2-ADR-253 Teil 2 (04.09.2026) — die vier Verweis-Arten, die die Render-Schicht heute
// tatsächlich trägt (Zeile ~47860 ff., je ein eigener Picker-Zweig). Ein GESCHLOSSENES Set,
// weil ein fünfter, unbekannter Wert dort still auf den person-Zweig zurückfiele
// (`entitaet === 'institution' ? ... : personenVorschlag(...)`) — falsch, nicht laut. Alle
// vier kommen im nativen Bestand vor (person 29, institution 7, mappe 1, bankvollmacht 1 —
// gemessen, 04.09.2026): ein Einzelvorkommen ist kein Grund zum Weglassen, wenn
// es im Bestand steht, sonst würde exakt der NGO-Mechanismus (ein Bündel verwirft ein Feld
// endgültig, ohne zweite Chance) den Umzug von `identity.profilePhotoCoverPage`/der Bankvollmacht-
// Unterfeld selbst treffen.
/* REFERENCES TO A ROW OF A LIST (23.12.2026). Besides person, institution and folder a field may point to a row of a list, by the id of the
   row. The module `row-references` names per kind the area, the list, the condition on the row, the fields of its label and the texts.
   Only modules ab Werk are read. */
const ROW_REFERENCES = _tiefEingefroren(inhaltAusModul('row-references', 'objekt'));
const _ROW_REFERENCE_KINDS = Object.freeze(Object.keys(ROW_REFERENCES));
const _TEMPLATE_ENTITAET_BEKANNT = Object.freeze(['person', 'institution', 'mappe'].concat(_ROW_REFERENCE_KINDS));
const _TEMPLATE_FELD_BEKANNTE_SCHLUESSEL = Object.freeze(new Set([
  'feldname', 'feldtyp', 'bereich', 'pflicht', 'gruppe', 'mehrzeilig', '_vorlageVersion',
  'marken', 'sensibel', 'einheit', 'referenzbereich', 'warnWennJa', 'mitMessdatum',
  'pruefIntervallMonate', 'verborgenWenn', 'unterFelder', 'hilfetext', 'codeWerte', 'codeSystem',
  'provenienzPflichtig',   // schema-legal, heute NICHT verdrahtet (A345) — eigener, benannter Fall
  'situation',   // U2-ADR-246 (04.09.2026) — Alternative zu `bereich`: das Feld gehört einer
                  // Situation, nicht einem Bereich. Genau eins von beiden pro Feld, s. dort.
  // U2-ADR-253 Teil 2 (04.09.2026) — Struktur ja, Vokabular nein: `entitaet` ist ein
  // geschlossenes Set (s. _TEMPLATE_ENTITAET_BEKANNT), `rolle`/`verweisZweck` bleiben freie,
  // vom Modul mitgebrachte Strings. Kein Vorhandensein-Check gegen echte Personendaten hier —
  // das Feld ist zum Prüfzeitpunkt noch leer; die Auflösung gegen data.menschen/
  // data.institutionen geschieht bereits heute generisch zur Laufzeit (_verweisExportZeile),
  // unabhängig davon, ob die Feld-Definition nativ oder angedockt ist. Ein unbekannter
  // verweisZweck degradiert dort bereits sicher auf "nichts exportieren" (verweisExportFelder,
  // Zeile ~28590) statt zu brechen — keine geschlossene Liste nötig, keine neue Prüf-Fläche.
  'entitaet', 'rolle', 'verweisZweck',
  // U2-ADR-253 Teil 3 (04.09.2026) — der gebündelte Rest, mechanisch wie Pro Teil 2: einfache
  // Werte (String/Zahl/Boolean/kleines Objekt), durchgereicht wie sensibel/marken/..., keine
  // eigene Design-Frage. Formen gemessen am nativen Bestand, nicht angenommen: `beispiel`
  // (Platzhaltertext), `ebene`/`eingabeTyp`/`inputmode`/`codeListe`/`art`/`verweisKontextFeld`/
  // `unterdrueckeInZusammenfassungWennGesetzt` (Strings), `vorschlaege`/`zusammenfassungFelder`
  // (String-Arrays), `keineZukunft`/`mitGeburt` (Booleans), `datumJahrMin` (Zahl),
  // `gueltigkeitVorschlag`/`fristRegel` (kleine Objekte, je zwei Schlüssel). `sichtbarWenn`
  // separat behandelt (s. dort) — die Kehrseite von `verborgenWenn`, NICHT verlustfrei
  // umkehrbar (mindestens ein nativer Fall nutzt `minAnzahl`, ein Listen-Zähl-Vergleich, den
  // `verborgenWenn` strukturell nicht kennt).
  'beispiel', 'ebene', 'eingabeTyp', 'inputmode', 'vorschlaege', 'keineZukunft', 'datumJahrMin',
  'gueltigkeitVorschlag', 'fristRegel', 'codeListe', 'art', 'verweisKontextFeld',
  'zusammenfassungFelder', 'mitGeburt', 'unterdrueckeInZusammenfassungWennGesetzt', 'sichtbarWenn',
  // Nachtrag 16.09.2026 (Entscheidung, alle Feld-Eigenschaften): `ziel` — die externe Adresse eines
  // `verweis`-Felds. validateTemplate prüfte sie schon (https:), `_templateDefAlsFeld` las
  // `def.ziel` schon — nur dieses Tor kannte den Schlüssel nicht und verwarf das GANZE Feld.
  'ziel',
  // Befund TPLSLUG-LABEL (Nachtrag 08.11.2026 zu U2-ADR-409): die feste Kennung, die der Erzeuger einmal vergibt. S. `_tplFeldKennung`.
  'feldKennung',
]));
const _TEMPLATE_UNTERFELD_BEKANNTE_SCHLUESSEL = Object.freeze(new Set([
  'feldname', 'feldtyp', 'pflicht', 'sensibel', 'codeWerte', 'entitaet', 'rolle', 'verweisZweck',
  // U2-ADR-253 Teil 3 (04.09.2026) — wörtlicher Spiegel der Feld-Ebene oben.
  'beispiel', 'ebene', 'eingabeTyp', 'inputmode', 'vorschlaege', 'keineZukunft', 'datumJahrMin',
  'gueltigkeitVorschlag', 'fristRegel', 'codeListe', 'art', 'verweisKontextFeld',
  'zusammenfassungFelder', 'mitGeburt', 'unterdrueckeInZusammenfassungWennGesetzt', 'sichtbarWenn',
  'feldKennung',   // 24.12.2026: as at the field above, for columns whose names give no identifiers of their own
]));
// Uebersetzt EIN Generator-Template-Feld -> Feld-Modell-Definition ODER Verwerfung {grund,name}.
// `eigeneListen` (U2-ADR-051): Original-systemId -> tpl_-systemId der MITGEBRACHTEN Listen — sie
// haben Vorrang vor der App-Registry (deklarierte Absicht des Templates).
/* Ja und nein einer Bereichsdefinition mit `feldtyp 'jaNein'` (19.11.2026, Klasse EN-BEZIEHUNGSLISTE-DEUTSCH): vorher stand hier
   fest `label: 'ja'`/`'nein'`, in Englisch also Deutsch, wo der Satz keine eigene Kennung `<bereich>.<feld>/ja.label` trägt.
   Die Beschriftung liest jetzt beim Anzeigen den Satz; gemessen in tools/sprachluecken-messen.js, Teil D. */
function _jaNeinOptionen() {
  return [{ wert: 'ja', get label() { return STRINGS.jaNeinJa; } }, { wert: 'nein', get label() { return STRINGS.jaNeinNein; } }];
}
/* U2-ADR-531: ein Modul von außen bringt Dauer und Altersstufe des Gültigkeits-Vorschlags am Feld mit
   (`monate`, `altersgrenzeJahre`, `monateUnterGrenze`, `quelle`). Übernommen werden ganze Zahlen und eine nichtleere
   `quelle`; welche davon gelten, entscheidet erst `feldGueltigkeitVorschlagPruefen`. */
function _gueltigkeitVorschlagUebernehmen(gv) {
  const r = { ausFeld: String(gv.ausFeld), regel: gv.regel != null ? String(gv.regel) : '' };
  for (const [k, v] of Object.entries(gv)) if (Number.isInteger(v) && k !== 'quelle') r[k] = v;
  if (typeof gv.quelle === typeof r.ausFeld && gv.quelle.trim()) r.quelle = gv.quelle.trim();
  return r;
}

function _templateFeldZuModell(g, jetztSchema, eigeneListen, anbieterId) {
  /* Schnitt Glied 6 (1.4b): `g.feldname` ist entweder ein String (Normalfall) oder Sprachvarianten
     `{sprache: text, ...}`. `name` bleibt die REPRÄSENTATIVE Zeichenkette (ID-Bildung,
     Abschnittsname, Verwerfungs-Meldung) — sie braucht immer einen String, unabhängig davon,
     welche Sprache am Ende gezeigt wird. `def.label` trägt bei Sprachvarianten die volle Form. */
  const feldnameRoh = (g && g.feldname != null) ? g.feldname : '';
  const istVarianten = _istSprachvariantenObjekt(feldnameRoh);
  const name = istVarianten ? _sprachvarianteRepraesentativ(feldnameRoh)
    : (feldnameRoh != null ? String(feldnameRoh) : '');
  // Ohne Namen kein Feld (Entscheidung 07.10.2026): ein namenloses Feld würde in der Benutzersicht als Platzhalter oder als
  // Kennung stehen. Es wird abgewiesen und gezählt, nicht erfunden.
  if (!String(name || '').trim()) return { verworfen: true, grund: 'name', name: '' };
  const sektorId = g && _bereichZuSektorId(g.bereich);
  // U2-ADR-246: `situation` ist die Alternative zu `bereich`, kein Zusatz — ein Feld hat GENAU
  // eins von beiden. `bereich` gewinnt, wenn (fehlerhaft) beide gesetzt wären, statt eine dritte
  // Fehlermeldung zu erfinden; das Modul wird dafür nicht bestraft, es bekommt nur den einen Weg.
  const situationId = (!sektorId && g) ? _situationZuSituationId(g.situation) : null;
  if (!sektorId && !situationId) {
    return { verworfen: true, grund: 'bereich', name };
  }
  /* Nachtrag 23.08.2026 (Auftrag „Die automatisierte Modulprüfung schließen", Posten 1;
     Produktentscheidung: „es gibt keine Bestandsbündel — die scharfe Form ist heute
     kostenlos und später teuer"). Ersetzt die vorherige „melden, nicht sperren"-Haltung
     (U2-ADR-170) für DIESEN Fall: eine unbekannte Feld- oder Unterfeld-Eigenschaft weist das
     GANZE Feld ab, namentlich benannt. Der Erzeuger meldet weiterhin VOR der Einreichung
     (unverändert) — wer ihn benutzt, kommt gar nicht erst mit einem abweisbaren Bündel an.
     `provenienzPflichtig` bleibt ausgenommen (schema-legal, eigenständig getrackt, A345). */
  if (g) {
    for (const k of Object.keys(g)) {
      if (_TEMPLATE_FELD_BEKANNTE_SCHLUESSEL.has(k)) continue;
      return { verworfen: true, grund: 'unbekannte-eigenschaft', name: name + '.' + k };
    }
    if (Array.isArray(g.unterFelder)) {
      for (const u of g.unterFelder) {
        if (!u || typeof u !== 'object') continue;
        for (const k of Object.keys(u)) {
          if (_TEMPLATE_UNTERFELD_BEKANNTE_SCHLUESSEL.has(k)) continue;
          return { verworfen: true, grund: 'unbekannte-eigenschaft', name: name + '/' + String(u.feldname || '') + '.' + k };
        }
        if (u.entitaet !== undefined && _TEMPLATE_ENTITAET_BEKANNT.indexOf(u.entitaet) < 0) {
          return { verworfen: true, grund: 'entitaet', name: name + '/' + String(u.feldname || '') };
        }
      }
    }
    // U2-ADR-253 Teil 2 (04.09.2026): Struktur ja, Vokabular nein — nur `entitaet` selbst ist
    // ein geschlossenes Set (s. _TEMPLATE_ENTITAET_BEKANNT). Ein unbekannter Wert weist das
    // GANZE Feld ab, dieselbe Regel wie bei einer unbekannten Eigenschaft oben — sonst fiele er
    // in der Render-Schicht still auf den person-Zweig zurück (Zeile ~47881), falsch statt laut.
    if (g.entitaet !== undefined && _TEMPLATE_ENTITAET_BEKANNT.indexOf(g.entitaet) < 0) {
      return { verworfen: true, grund: 'entitaet', name };
    }
  }
  const kennungRoh = _tplFeldKennung(g);
  if (kennungRoh === false) return { verworfen: true, grund: _fieldIdReason(g), name };
  for (const u of (g && Array.isArray(g.unterFelder)) ? g.unterFelder : []) {
    if (_tplFeldKennung(u) === false) return { verworfen: true, grund: _fieldIdReason(u), name: name + '/' + _tplFieldName(u) };
  }
  const feldId = _tplFeldId(kennungRoh || name, anbieterId);
  // U2-ADR-246: die zwei Ziel-Formen unterscheiden sich NUR in diesen drei Zeilen — `sektorId`+
  // `abschnitt` (Bereichsfeld, wie bisher) ODER `situationId` OHNE `abschnitt` (Situationsfeld:
  // Gruppierung läuft dort über `bloecke`, nicht über einen Abschnitt-Namen). Jede Eigenschaft
  // ab hier (optionen/unterFelder/hilfetext/...) ist beiden Formen gemeinsam, unverändert.
  const def = sektorId ? {
    schemaVersion: (typeof jetztSchema === 'number' ? jetztSchema : 26),
    sektorId, feldId,
    abschnitt: (g && g.gruppe) ? String(g.gruppe) : (name || feldId),   // mitgebrachte Gruppe = Abschnittsname
    typ: (g && g.feldtyp === 'jaNein') ? 'auswahl' : (g && g.feldtyp ? String(g.feldtyp) : 'text'),
    label: name || feldId,
    pflicht: !!(g && g.pflicht),
  } : {
    schemaVersion: (typeof jetztSchema === 'number' ? jetztSchema : 26),
    situationId, feldId,
    typ: (g && g.feldtyp === 'jaNein') ? 'auswahl' : (g && g.feldtyp ? String(g.feldtyp) : 'text'),
    label: name || feldId,
    pflicht: !!(g && g.pflicht),
  };
  // `beschriftungen` reist NUR additiv mit — der stabile `label`-String oben bleibt für jede
  // bestehende Lesestelle unverändert; nur der Anzeigepfad (`_templateLabelAktiv`) kennt sie.
  if (istVarianten) def.beschriftungen = Object.assign({}, feldnameRoh);
  if (g && g.mehrzeilig) def.mehrzeilig = true;
  /* Kette, Auftrag 5 (20.08.2026): was eine Institution über ihr Feld sagt, kommt an —
     statt an dieser Grenze zu verschwinden. Jede Eigenschaft wird EINZELN geprüft; ein
     Objekt durchzureichen hiesse, dem Modul den Namensraum der Feld-Definition zu öffnen. */
  /* Der Anbieter steht AN der Definition: nur so ist beim nächsten Einlass zu sehen, wem das
     Feld gehört — und nur so kann `_tplFeldId` entscheiden, ob ein Namensraum nötig ist. */
  if (anbieterId) def.anbieterId = String(anbieterId);
  // Kette, Auftrag 6, Zug 2: die Fassung der VORLAGE steht an jeder ihrer Definitionen —
  // sonst könnte der Aktualisierungsweg nicht entscheiden, ob die neue Fassung neuer ist.
  if (g && Number.isInteger(g._vorlageVersion)) def.vorlageVersion = g._vorlageVersion;
  if (g && Array.isArray(g.marken) && g.marken.length) def.marken = g.marken.map(String);
  if (g && g.sensibel === true) def.sensibel = true;
  if (g && g.einheit != null && String(g.einheit).trim() !== '') def.einheit = String(g.einheit).trim();
  if (g && g.referenzbereich != null && String(g.referenzbereich).trim() !== '') def.referenzbereich = String(g.referenzbereich).trim();
  if (g && g.warnWennJa === true) def.warnWennJa = true;
  if (g && g.mitMessdatum === true) def.mitMessdatum = true;
  // Nachtrag 16.09.2026: die Form (https:) hat validateTemplate beim Einlass geprüft; hier reist sie
  // als Daten in die Definition, die `_templateDefAlsFeld` zu `f.ziel` macht.
  if (g && typeof g.ziel === 'string' && g.ziel.trim()) def.ziel = g.ziel.trim();
  // U2-ADR-253 Teil 2 (04.09.2026) — Wert bereits gegen _TEMPLATE_ENTITAET_BEKANNT geprüft
  // (oben); `rolle`/`verweisZweck` bleiben ungeprüftes, offenes Vokabular, wörtlich wie
  // `sensibel`/`marken`/... hier: durchreichen, wenn gesetzt, sonst weglassen.
  if (g && typeof g.entitaet === 'string' && g.entitaet) def.entitaet = g.entitaet;
  if (g && typeof g.rolle === 'string' && g.rolle.trim()) def.rolle = g.rolle.trim();
  if (g && typeof g.verweisZweck === 'string' && g.verweisZweck.trim()) def.verweisZweck = g.verweisZweck.trim();
  // U2-ADR-253 Teil 3 (04.09.2026) — der gebündelte Rest, mechanisch: durchreichen, wenn
  // gesetzt und von der gemessenen Form, sonst weglassen. Keine eigene Design-Frage.
  if (g && typeof g.beispiel === 'string' && g.beispiel.trim()) def.beispiel = g.beispiel.trim();
  if (g && typeof g.ebene === 'string' && g.ebene.trim()) def.ebene = g.ebene.trim();
  if (g && typeof g.eingabeTyp === 'string' && g.eingabeTyp.trim()) def.eingabeTyp = g.eingabeTyp.trim();
  if (g && typeof g.inputmode === 'string' && g.inputmode.trim()) def.inputmode = g.inputmode.trim();
  if (g && Array.isArray(g.vorschlaege) && g.vorschlaege.length) def.vorschlaege = g.vorschlaege.map(String);
  if (g && g.keineZukunft === true) def.keineZukunft = true;
  if (g && Number.isInteger(g.datumJahrMin)) def.datumJahrMin = g.datumJahrMin;
  if (g && g.codeListe != null && String(g.codeListe).trim() !== '') def.codeListe = String(g.codeListe).trim();
  if (g && typeof g.art === 'string' && g.art.trim()) def.art = g.art.trim();
  if (g && typeof g.verweisKontextFeld === 'string' && g.verweisKontextFeld.trim()) def.verweisKontextFeld = g.verweisKontextFeld.trim();
  if (g && Array.isArray(g.zusammenfassungFelder) && g.zusammenfassungFelder.length) def.zusammenfassungFelder = g.zusammenfassungFelder.map(String);
  if (g && g.mitGeburt === true) def.mitGeburt = true;
  if (g && typeof g.unterdrueckeInZusammenfassungWennGesetzt === 'string' && g.unterdrueckeInZusammenfassungWennGesetzt.trim()) {
    def.unterdrueckeInZusammenfassungWennGesetzt = g.unterdrueckeInZusammenfassungWennGesetzt.trim();
  }
  if (g && g.gueltigkeitVorschlag && typeof g.gueltigkeitVorschlag === 'object' && g.gueltigkeitVorschlag.ausFeld) {
    def.gueltigkeitVorschlag = _gueltigkeitVorschlagUebernehmen(g.gueltigkeitVorschlag);
  }
  if (g && g.fristRegel && typeof g.fristRegel === 'object' && g.fristRegel.dauer != null) {
    def.fristRegel = { dauer: g.fristRegel.dauer,
      quelle: g.fristRegel.quelle != null ? String(g.fristRegel.quelle) : '' };
    // U2-ADR-284: `stelle` reist mit `fristRegel` wie `dauer`/`quelle` — dieselbe Whitelist-
    // Stelle, ohne die ein angedocktes Feld seine Bezugsstelle stillschweigend verlöre.
    if (g.fristRegel.stelle != null) def.fristRegel.stelle = String(g.fristRegel.stelle);
  }
  // `sichtbarWenn` — die Kehrseite von `verborgenWenn`, kein Umkehrschluss (nicht jeder Fall
  // ist verlustfrei invertierbar, s. Kommentar an der Erlaubnisliste). Zwei Formen gemessen:
  // {feld, wert} (Gleichheit) und {feld, minAnzahl} (Listen-Zähl-Vergleich) — beide durchreichen.
  if (g && g.sichtbarWenn && typeof g.sichtbarWenn === 'object' && g.sichtbarWenn.feld) {
    if (Number.isInteger(g.sichtbarWenn.minAnzahl)) {
      def.sichtbarWenn = { feld: String(g.sichtbarWenn.feld), minAnzahl: g.sichtbarWenn.minAnzahl };
    } else if (g.sichtbarWenn.wert !== undefined) {
      def.sichtbarWenn = { feld: String(g.sichtbarWenn.feld),
        wert: Array.isArray(g.sichtbarWenn.wert) ? g.sichtbarWenn.wert.map(String) : String(g.sichtbarWenn.wert) };
    }
  }
  /* U2-ADR-167 (23.08.2026): dieselbe Lücke wie bei `sensibel`/den Marken — die Übersetzungs-
     stelle davor ist der eigentliche Ursprung, `_templateDefAlsFeld` (Renderer-Seite) reichte
     bislang nur weiter, was hier schon fehlte. Das Einreich-Schema/die Erzeuger-Oberfläche
     erlauben eine Institution heute noch nicht, diese Angabe tatsächlich zu übermitteln — das
     wäre ein eigener, größerer Bau (neuer Schema-Schlüssel, Erzeuger-UI). Diese Stelle macht nur
     den internen Weg widerspruchsfrei, damit er bereitsteht. */
  if (g && Number.isInteger(g.pruefIntervallMonate) && g.pruefIntervallMonate > 0) def.pruefIntervallMonate = g.pruefIntervallMonate;
  if (g && g.verborgenWenn && typeof g.verborgenWenn === 'object' && g.verborgenWenn.feld) {
    def.verborgenWenn = { feld: String(g.verborgenWenn.feld),
      wert: Array.isArray(g.verborgenWenn.wert) ? g.verborgenWenn.wert.map(String) : String(g.verborgenWenn.wert) };
  }
  if (g && Array.isArray(g.unterFelder) && g.unterFelder.length) {
    def.unterFelder = g.unterFelder.map((u) => {
      const uf = { id: _tplFeldId(_tplFeldKennung(u) || String((u && u.feldname) || ''), anbieterId), label: String((u && u.feldname) || ''),
        typ: (u && u.feldtyp === 'jaNein') ? 'auswahl' : ((u && u.feldtyp) ? String(u.feldtyp) : 'text') };
      if (u && u.pflicht) uf.pflicht = true;
      if (u && u.sensibel === true) uf.sensibel = true;
      // U2-ADR-253 Teil 2 (04.09.2026) — wörtlicher Spiegel der Feld-Ebene oben, Wert bereits
      // gegen _TEMPLATE_ENTITAET_BEKANNT geprüft.
      if (u && typeof u.entitaet === 'string' && u.entitaet) uf.entitaet = u.entitaet;
      if (u && typeof u.rolle === 'string' && u.rolle.trim()) uf.rolle = u.rolle.trim();
      if (u && typeof u.verweisZweck === 'string' && u.verweisZweck.trim()) uf.verweisZweck = u.verweisZweck.trim();
      // U2-ADR-253 Teil 3 (04.09.2026) — wörtlicher Spiegel der Feld-Ebene oben.
      if (u && typeof u.beispiel === 'string' && u.beispiel.trim()) uf.beispiel = u.beispiel.trim();
      if (u && typeof u.ebene === 'string' && u.ebene.trim()) uf.ebene = u.ebene.trim();
      if (u && typeof u.eingabeTyp === 'string' && u.eingabeTyp.trim()) uf.eingabeTyp = u.eingabeTyp.trim();
      if (u && typeof u.inputmode === 'string' && u.inputmode.trim()) uf.inputmode = u.inputmode.trim();
      if (u && Array.isArray(u.vorschlaege) && u.vorschlaege.length) uf.vorschlaege = u.vorschlaege.map(String);
      if (u && u.keineZukunft === true) uf.keineZukunft = true;
      if (u && Number.isInteger(u.datumJahrMin)) uf.datumJahrMin = u.datumJahrMin;
      if (u && u.codeListe != null && String(u.codeListe).trim() !== '') uf.codeListe = String(u.codeListe).trim();
      if (u && typeof u.art === 'string' && u.art.trim()) uf.art = u.art.trim();
      if (u && typeof u.verweisKontextFeld === 'string' && u.verweisKontextFeld.trim()) uf.verweisKontextFeld = u.verweisKontextFeld.trim();
      if (u && Array.isArray(u.zusammenfassungFelder) && u.zusammenfassungFelder.length) uf.zusammenfassungFelder = u.zusammenfassungFelder.map(String);
      if (u && u.mitGeburt === true) uf.mitGeburt = true;
      if (u && typeof u.unterdrueckeInZusammenfassungWennGesetzt === 'string' && u.unterdrueckeInZusammenfassungWennGesetzt.trim()) {
        uf.unterdrueckeInZusammenfassungWennGesetzt = u.unterdrueckeInZusammenfassungWennGesetzt.trim();
      }
      if (u && u.gueltigkeitVorschlag && typeof u.gueltigkeitVorschlag === 'object' && u.gueltigkeitVorschlag.ausFeld) {
        uf.gueltigkeitVorschlag = _gueltigkeitVorschlagUebernehmen(u.gueltigkeitVorschlag);
      }
      if (u && u.fristRegel && typeof u.fristRegel === 'object' && u.fristRegel.dauer != null) {
        uf.fristRegel = { dauer: u.fristRegel.dauer,
          quelle: u.fristRegel.quelle != null ? String(u.fristRegel.quelle) : '' };
        // U2-ADR-284: wörtlicher Spiegel der Feld-Ebene oben.
        if (u.fristRegel.stelle != null) uf.fristRegel.stelle = String(u.fristRegel.stelle);
      }
      if (u && u.sichtbarWenn && typeof u.sichtbarWenn === 'object' && u.sichtbarWenn.feld) {
        if (Number.isInteger(u.sichtbarWenn.minAnzahl)) {
          uf.sichtbarWenn = { feld: String(u.sichtbarWenn.feld), minAnzahl: u.sichtbarWenn.minAnzahl };
        } else if (u.sichtbarWenn.wert !== undefined) {
          uf.sichtbarWenn = { feld: String(u.sichtbarWenn.feld),
            wert: Array.isArray(u.sichtbarWenn.wert) ? u.sichtbarWenn.wert.map(String) : String(u.sichtbarWenn.wert) };
        }
      }
      if (_tplFeldKennung(u)) _GIVEN_IDS.add(uf);
      if (u && u.feldtyp === 'jaNein') uf.optionen = _jaNeinOptionen();
      else if (u && Array.isArray(u.codeWerte) && u.codeWerte.length) {
        uf.optionen = u.codeWerte.map(c => ({ wert: String(c.code), label: String(c.anzeige != null ? c.anzeige : c.code) }));
      }
      return uf;
    }).filter(u => u.label);
    _separateColumnIds(def, null, anbieterId);
  }
  if (kennungRoh) _GIVEN_IDS.add(def);
  if (g && g.hilfetext != null && String(g.hilfetext).trim() !== '') def.hint = String(g.hilfetext).trim();
  if (g && g.feldtyp === 'jaNein') {
    def.optionen = _jaNeinOptionen();
  } else if (g && Array.isArray(g.codeWerte) && g.codeWerte.length && (g.feldtyp === 'auswahl' || g.feldtyp === 'mehrfachauswahl')) {
    def.optionen = g.codeWerte.map(c => ({ wert: String(c.code), label: String(c.anzeige != null ? c.anzeige : c.code) }));
  }
  const eigenes = (eigeneListen && g && g.codeSystem != null) ? eigeneListen[String(g.codeSystem)] : undefined;
  const csid = eigenes || _codeSystemId(g && g.codeSystem);
  if (csid) {
    def.codeSystemId = csid;
    if (g && Array.isArray(g.codeWerte) && g.codeWerte.length) {
      def.codeWerte = g.codeWerte.map(c => {
        const e = { code: String(c.code), anzeigeName: String(c.anzeige != null ? c.anzeige : c.code) };
        if (c.synonym != null && c.synonym !== '') e.synonyme = [String(c.synonym)];
        return e;
      });
    }
  }
  return { def };
}
// Uebersetzt alle template.felder -> { feldDefinitionen:[...], verworfeneFelder:[{name,grund}] }.
function _templateFelderUebersetzen(template, jetztSchema, eigeneListen, anbieterId) {
  const _v = (template && Number.isInteger(template.version)) ? template.version : null;
  const felder = ((template && Array.isArray(template.felder)) ? template.felder : [])
    .map(f => (_v == null ? f : Object.assign({}, f, { _vorlageVersion: _v })));
  const feldDefinitionen = [], situationFeldDefinitionen = [], verworfeneFelder = [];
  const defs = [];
  for (const g of felder) {
    const r = _templateFeldZuModell(g, jetztSchema, eigeneListen, anbieterId);
    if (r.verworfen) { verworfeneFelder.push({ name: r.name, grund: r.grund }); continue; }
    defs.push(r.def);
  }
  /* Two fields with one identifier: the second one used to be dropped here (`id-kollision`, U2-ADR-037 no. 2); since 24.12.2026 it gets an identifier
     of its own (_separateFieldIds). Which identifier a field has in the depot is decided when the template is applied; here nothing is known of it.
     One name space for the fields of areas and of situations (U2-ADR-246). */
  const eigene = NAME_ID ? NAME_ID.assign(defs.map((d) => ({ name: d.label, given: _tplCore(d.feldId) })), umschriftKlein, _TPL_UNNAMED) : null;
  defs.forEach((d, i) => {
    if (!eigene && defs.some((x, j) => j < i && x.feldId === d.feldId)) { verworfeneFelder.push({ name: d.label, grund: 'id-kollision' }); return; }
    if (eigene && eigene[i] !== _tplCore(d.feldId)) {
      if (NAME_ID.tooLong(eigene[i])) { verworfeneFelder.push({ name: d.label, grund: _FIELD_ID_TOO_LONG }); return; }
      d.sourceFieldId = d.feldId;
      d.feldId = d.feldId.slice(0, d.feldId.length - _tplCore(d.feldId).length) + eigene[i];
    }
    (d.situationId ? situationFeldDefinitionen : feldDefinitionen).push(d);
  });
  return { feldDefinitionen, situationFeldDefinitionen, verworfeneFelder };
}

/* U2-ADR-421-Nachtrag (08.09.2026, „Pro-Produkt ersetzt statt ergänzt", Punkt 4) —
   ACHTE Ab-Werk-Saat, wörtlich nach dem Muster von AB_WERK_BEREICH_QUELLEN: markierte Region,
   Saat-Funktion, gebacken von produkt-konfektionieren.js. Kein neuer Weg — speist genau die
   Stelle (`_templateFelderUebersetzen`), die eine eingelassene, signierte Vorlage auch nimmt.

   REIHENFOLGE IST BEDINGUNG (08.09.2026): ein Feld referenziert seinen Sektor
   (`_bereichZuSektorId` schlägt in SEKTOR_BY_ID nach) — läuft diese Saat, BEVOR die Bereichs-Saat
   SEKTOR_BY_ID aufgebaut hat, verwirft `_templateFeldZuModell` jedes Feld mit `grund: 'bereich'`.

   GRENZZIEHUNG (08.09.2026, „e2 besitzt depotAnlegen()"): diese Datei baut GENAU EINE
   Funktion, `_abWerkVorlagenInsDepot(d)`, und ruft sie NIRGENDS selbst auf — kein Aufruf aus
   `depotAnlegen()` hier. Der Verteiler `_abWerkStrukturInsDepot(d)` (e2s Zug, ruft diese Funktion
   über einen `typeof`-Riegel an) und seine Verdrahtung in `depotAnlegen()` liegen in einem
   ANDEREN Zweig — nicht dieser Commit. Name ist fest, e2 schreibt gegen
   genau diesen.

   STRUKTUR GEHÖRT ZUR DATEI, NICHT ZUM PROGRAMM (U2-ADR-421, /Produktentscheidung, 08.09.2026,
   wörtlich): anders als Bereich/Sprache/Logikmodul (Script-Globals NEBEN `data`, nie Teil des
   Depots) schreibt diese Saat DIREKT in `data.feldDefinitionen[]`/`data.situationFeldDefinitionen[]`
   — dieselbe Stelle, die eine echte Vorlage auch füllt. Eine in Pro angelegte Datei behält ihre
   Feld-Definitionen darum auch nach einem Produktwechsel (Pro→Privat, dieselbe Datei) — das ist
   die Zusicherung, nicht die Ausnahme (s. eigener grüner Beweis in
   Probe zu Bereichsersatz und Vorlagen-Saat).

   NUR BEIM ANLEGEN, NICHT BEI JEDEM LADEN (Auflage 1 aus U2-ADR-421): darum ruft NICHTS in
   dieser Datei die Funktion aus `_alleModulRegisterAusDepotAnmelden` — das liefe bei JEDEM
   Depot-Übergang und schriebe jedes Öffnen eines Alt-Depots im Pro-Produkt seine Felder nach,
   obwohl die Bürgerin sie nie besaß. Der EINMALIGE Aufrufort ist e2s Verteiler-Zug.

   KEINE `ungeprueft`-MARKE (Auflage 2): `_templateFeldZuModell`s Definitions-Objekt trägt dieses
   Feld strukturell nie — die Marke lebt an Modul-Objekten (`bereichsModule[]` u. Ä.), nicht an
   einzelnen Feld-Definitionen. Nichts zu unterdrücken, nichts zu vergessen.

   EXPORT-AUSSCHLUSS (Auflage 3) GEMESSEN, NICHT ANGENOMMEN: `feldDefinitionen` steht bereits in
   VOLLEXPORT_STRUKTURELL_SCHLUESSEL (nur der interne Vollexport/vollExportJSON führt Struktur
   überhaupt) — der Bürger-Weg (`empfaengerDateiHerausgeben`/`flowHerausgeben*`) baut seine
   Nutzlast ausschließlich aus `data.sektoren`-WERTEN, kein einziger Treffer für
   `feldDefinitionen` in dieser Funktionsfamilie. Die Trennung „Werte gehen hinaus, Definitionen
   nicht" gilt darum bereits, unverändert durch diese Saat. */
/* AB_WERK_VORLAGEN_QUELLEN:BEGIN */
const AB_WERK_VORLAGEN_QUELLEN = Object.freeze([]);
/* AB_WERK_VORLAGEN_QUELLEN:END */

function _abWerkVorlagenFelder(jetztSchema) {
  const feldDefinitionen = [], situationFeldDefinitionen = [];
  for (const roh of AB_WERK_VORLAGEN_QUELLEN) {
    if (!roh || typeof roh !== 'object') continue;
    const r = _templateFelderUebersetzen(roh, jetztSchema, {}, roh.anbieterId || null);
    for (const d of r.feldDefinitionen) feldDefinitionen.push(d);
    for (const d of r.situationFeldDefinitionen) situationFeldDefinitionen.push(d);
  }
  return { feldDefinitionen, situationFeldDefinitionen };
}

// Name FEST — e2s Verteiler ruft exakt diesen an. `d` ist das frisch erzeugte
// `data`; additiv wie überall (kein Überschreiben), aber auf einem frischen Depot ist jede
// Ziel-Kombination (sektorId+feldId bzw. situationId+feldId) ohnehin leer — die Existenzprüfung
// ist Verteidigung, kein erwarteter Kollisionsfall.
function _abWerkVorlagenInsDepot(d) {
  if (!d || typeof d !== 'object') return;
  const { feldDefinitionen, situationFeldDefinitionen } = _abWerkVorlagenFelder(SCHEMA_VERSION_AKTUELL);
  if (feldDefinitionen.length) {
    if (!Array.isArray(d.feldDefinitionen)) d.feldDefinitionen = [];
    for (const def of feldDefinitionen) {
      const vorhanden = d.feldDefinitionen.some((x) => x && x.sektorId === def.sektorId && x.feldId === def.feldId);
      if (!vorhanden) d.feldDefinitionen.push(def);
    }
  }
  if (situationFeldDefinitionen.length) {
    if (!Array.isArray(d.situationFeldDefinitionen)) d.situationFeldDefinitionen = [];
    for (const def of situationFeldDefinitionen) {
      const vorhanden = d.situationFeldDefinitionen.some((x) => x && x.situationId === def.situationId && x.feldId === def.feldId);
      if (!vorhanden) d.situationFeldDefinitionen.push(def);
    }
  }
}

/* ════ U2-ADR-037 Stufe 3 — Render der eingewanderten Template-Felder (Kern-Look) ════
   Implementierte flache Typen; reservierte/unbekannte (ref, liste, ...) werden beim Rendern
   uebersprungen — die Definition BLEIBT im Depot (Daten-Verbleib), nur ohne Anzeige.
   `mehrfachauswahl` ist seit U2-ADR-063 ein echter Render-Typ (Checkboxen, Array-Wert). */
/* Kette, Auftrag 5, Zug 1 (20.08.2026): `textarea`, `liste`, `ref` und `refMehrfach` kommen
   dazu. Sie standen bis heute nicht hier, weil der Erzeuger sie gar nicht erst erzeugen konnte
   — ein Feld dieser Art wurde vor dem Einreichen still zu `text`. Beide Seiten sind im selben
   Zug gebaut; stünde nur eine, hielte sie allein. */
/* KEIN SPIEGEL DES ERZEUGER-ENUMS, und das gehört hier zu stehen, weil es genau so aussieht:
   diese Menge zählt die Typen des KERN-Feldmodells, nach der Übersetzung. `jaNein` fehlt
   darum zu Recht — der Übersetzer bildet es auf `auswahl` ab (s. `_templateFelderUebersetzen`,
   „feldtyp === 'jaNein' ? 'auswahl'"), also kommt es hier nie an.
   Bei der Enum-Erhebung zu A376 war das der erste Verdacht („neun statt zehn") und nach der
   Messung keiner. Wer ihn erneut fasst, findet hier die Antwort statt der Vermutung.
   `_TEMPLATE_FELDTYPEN` weiter unten IST der Spiegel — der wird bewacht. */
/* `verweis` (12.09.2026, Nutzer-Rückmeldung/Auftrag „ein Vorbereitungsblatt soll auf ein
   amtliches Register zeigen können") — ANDERES Wort-Feld als der bestehende `ref`/`refMehrfach`-
   „Verweis" direkt darunter: DER zeigt auf eine im eigenen Depot EINGETRAGENE Person/Institution,
   `verweis` zeigt auf eine EXTERNE Adresse (Web-URL). Beide heißen im Deutschen „Verweis", sind
   aber zwei verschiedene Dinge — nicht verwechseln, s. auch der Kommentar an `f.ziel` unten. */
const _TEMPLATE_RENDER_TYPEN = new Set(['text', 'textarea', 'zahl', 'datum', 'auswahl',
  'mehrfachauswahl', 'liste', 'ref', 'refMehrfach', 'verweis']);
