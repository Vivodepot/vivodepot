
/* ════════════════════════════════════════════════════════════════════════
   DER EINLASSWEG — EIN Weg für alle Register, nicht drei
   ────────────────────────────────────────────────────────────────────────
   Glied 5 der Abendkette (17.08.2026). Gemessen (A271, hier neu bestätigt):
   `textsatzModulEinbetten`, `institutionsArtModulEinbetten` und
   `_rechtsraumModulEinbetten` kommen im ganzen Kern **je genau einmal** vor —
   nämlich in ihrer eigenen Definition. **Keiner hat einen Aufrufer.** Die
   drei Register werden beim Öffnen gelesen, aber niemand konnte je etwas
   hineingeben. Ein siebtes Register nach demselben Muster hätte dasselbe
   Loch geerbt.

   EIN WEG, NICHT DREI. Die Register unterscheiden sich in ihrer Prüfung und
   ihrem Slot, nicht im Weg dorthin. Drei Einlasswege wären dreimal dieselbe
   Fehlerbehandlung, dreimal derselbe Hinweis und drei Gelegenheiten,
   verschieden falsch zu liegen.

   OHNE SIGNATURZWANG — UND DAS IST DER UNTERSCHIED, DER GENANNT WERDEN MUSS.
   Die Signatur-Architektur bleibt unverändert (U2-ADR-040): ein SIGNIERTES
   Modul sagt „jemand steht dafür ein". Ein EINGELASSENES sagt „ich habe es
   selbst hineingelassen" — mehr nicht, und genau das trägt jedes eingelassene
   Modul als `ungeprueft: true` mit sich, damit die Anwendung es sagen kann.
   Ein eingelassenes Modul zertifiziert niemanden.

   DAS MODUL VERLÄSST DAS GERÄT NIE. Es landet in `data`, also innerhalb des
   Depot-Umschlags, der AEAD-authentifiziert und passwortgeschützt ist. **Der
   Umschlag wird dafür NICHT geändert** — das war die Abbruchbedingung des
   Auftrags, sie ist geprüft und trifft nicht zu: ein zusätzlicher Eintrag in
   einem bestehenden Array ist kein Formatwechsel.

   RESERVIERTE KENNUNGEN BLEIBEN RESERVIERT. Die Prüfung dafür steht schon in
   jedem Register (`grund: 'reserviert'`) und wird hier NICHT nachgebaut —
   der Einlassweg fragt sie, er ersetzt sie nicht.
   ════════════════════════════════════════════════════════════════════════ */
/* A464/A465 (Laufzettel Nacht 22./23.08.2026, letzter Posten der Strecke) — der MECHANISMUS
   für eine Größen-/Schachtelungstiefen-Grenze über alle Einlass-Register hinweg.

   VERDRAHTET 23.08.2026 („Modulprüfung schließen", Posten 2) — die Zahl ist
   entschieden (Produktentscheidung, 23.08.: 512 KB, Tiefe 40). `modulEinlassen` ruft
   `_modulGroesseTiefePruefen` jetzt für JEDES Modul auf, vor der typ-spezifischen Prüfung —
   „es gibt nichts zu schonen" (dieselbe Begründung wie Posten 1: keine Bestandsbündel, die
   scharfe Form ist heute kostenlos). Der Stresstest mit einem bösartigen Modul
   [S1·2]/[S1·3] sind entsprechend umgedreht: von Messung („keine Grenze") zu Zusage
   („512 KB/Tiefe 40 halten, ein Modul darunter geht durch").

   `_modulTiefe` misst ITERATIV (ein expliziter Stapel, keine Rekursion) — genau der Unterschied,
   der A465 überhaupt erst zeigte: das alte Messwerkzeug hing an `JSON.stringify`s rekursiver
   Tiefe und brach im Node-Harnisch bei anderer Stapelgröße als im echten Chromium. Eine Messung,
   die selbst nicht rekursiv ist, hängt an keiner Stapelgröße mehr — Harnisch und Produkt sehen
   dieselbe Zahl.

   SPRACHMODULE (U2-ADR-513, 22.10.2026): die 512 KB waren am größten damals gemessenen Textsatz
   hergeleitet (400 Texte), nicht an einem vollständigen Sprachmodul. Ein solches trägt jede Kennung
   des Produkts; eine vollständige Übersetzung durch Dritte reichte an die Grenze. Darum gilt für
   `textsatz` eine eigene Grenze von 1 MiB; jedes andere Register bleibt bei 512 KB. Die Tiefe gilt
   für alle gleich und wird weiter zuerst geprüft. */
const _MODUL_EINLASS_MAX_BYTES = 512 * 1024;
const _TEXTSATZ_MODUL_MAX_BYTES = 1024 * 1024;
const _MODUL_EINLASS_MAX_TIEFE = 40;
// Die eigene Grenze steht am Register-Eintrag (`maxBytes`); ein Typ ohne Eintrag bekommt die engere.
function _modulEinlassMaxBytes(modul) {
  const reg = _einlassRegisterFuer(modul && modul.modulTyp);
  return (reg && reg.maxBytes) || _MODUL_EINLASS_MAX_BYTES;
}
function _modulTiefe(wert) {
  if (!wert || typeof wert !== 'object') return 0;
  let maxTiefe = 0;
  const besucht = new Set();     // Zyklen nicht endlos verfolgen (JSON.stringify wirft davor ohnehin)
  const stapel = [[wert, 1]];
  while (stapel.length) {
    const [knoten, tiefe] = stapel.pop();
    if (tiefe > maxTiefe) maxTiefe = tiefe;
    if (besucht.has(knoten)) continue;
    besucht.add(knoten);
    for (const k of Object.keys(knoten)) {
      const v = knoten[k];
      if (v && typeof v === 'object') stapel.push([v, tiefe + 1]);
    }
  }
  return maxTiefe;
}
// Reine Prüf-Funktion: ohne `grenzen` (oder ohne die einzelne Zahl darin) prüft sie diese Achse
// gar nicht — das IST der heutige, ungebundene Zustand, nicht eine Umgehung davon.
// REIHENFOLGE ABSICHTLICH: die Tiefe zuerst, mit der iterativen (also stapelsicheren) Messung —
// erst DANACH, und nur wenn `maxTiefe` nicht schon abgelehnt hat, folgt `JSON.stringify` für die
// Byte-Größe. `JSON.stringify` selbst ist rekursiv (genau das A465-Artefakt) — ein extrem tiefes
// Modul, das über `maxTiefe` ohnehin fällt, muss diesen gefährlichen Aufruf nie erreichen.
function _modulGroesseTiefePruefen(modul, grenzen) {
  const g = grenzen || {};
  const tiefe = _modulTiefe(modul);
  if (typeof g.maxTiefe === 'number' && tiefe > g.maxTiefe) return { ok: false, grund: 'zu-tief', bytes: null, tiefe };
  let bytes;
  try { bytes = new TextEncoder().encode(JSON.stringify(modul)).length; }
  catch (e) { return { ok: false, grund: 'nicht-serialisierbar', bytes: null, tiefe }; }
  if (typeof g.maxBytes === 'number' && bytes > g.maxBytes) return { ok: false, grund: 'zu-gross', bytes, tiefe };
  return { ok: true, grund: null, bytes, tiefe };
}
// A476 (23.08.2026) — dieselbe Ausweitung wie bei `bereich`/`institutionsArt`, hier für den
// Rechtsraum (dessen Prüfer inline in `EINLASS_REGISTER` unten sitzt, keine eigene Funktion).
// `regeln` (U2-ADR-484): die Datumsregel des Rechtsraums. Ihren Wert prüft der erzeugte Bereich EINLASS-REGELN.
// U2-ADR-495: `name` (Name des Rechtsraums) und `rechtsformen` (seine Rechtsformen) sind freiwillig.
// R1: `hinweise` (Dokument-Fuß je Sprache), `formate` (rechtsraumgebundene Ausgabeformate). Die Marken-Zeile bleibt die letzte.
const _RECHTSRAUM_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'rechtsraum', 'moduleVersion', 'typen', 'name', 'rechtsformen',
  'hinweise', 'formate', 'codeListen', 'felder', 'regeln',
  'kennungsarten',   // Kennungsarten des Rechtsraums (15.12.2026, Bau-Wort PMO mit Kennung): System und Form je Art
  // U2-ADR-477: die Herkunft des übernommenen amtlichen Texts, nach dem Muster von `wortlautQuelle`.
  'quelle',
  'sprache', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft']);
const EINLASS_REGISTER = Object.freeze([
  Object.freeze({
    typ: 'textsatz', slot: 'textsatzModule', maxBytes: _TEXTSATZ_MODUL_MAX_BYTES,
    pruefen: (m) => textsatzModulPruefen(m),
    einbetten: (bestand, m) => textsatzModulEinbetten(bestand, m),
    kennung: (m) => (m && m.sprache) || null,
  }),
  /* U2-ADR-284 (05.09.2026) — wörtlicher Spiegel des Textsatz-Eintrags oben, Achse
     Rechtsraum statt Sprache (s. Kommentar an STELLENSATZ_EINGEBAUT). */
  Object.freeze({
    typ: 'stellensatz', slot: 'stellensatzModule',
    pruefen: (m) => stellensatzModulPruefen(m),
    einbetten: (bestand, m) => stellensatzModulEinbetten(bestand, m),
    kennung: (m) => (m && rechtsraumKennung(m.rechtsraum)) || null,   // U2-ADR-477: der Schlüssel, nicht der Rohwert
  }),
  Object.freeze({
    typ: 'rechtsraum', slot: 'rechtsraumModule',
    /* Der Rechtsraum hat keine eigene `…Pruefen`-Funktion — seine Prüfung steckt im
       Übersetzer. Verworfen wird hier, was auch die Boot-Registrierung verwerfen würde
       (`_rechtsraumModuleAusDepotAnmelden`): ohne `rechtsraum` und ohne `typen` ist es keins.
       A476 (23.08.2026) — dieselbe Ausweitung wie bei `bereich`/`institutionsArt`: die
       Top-Level-Schlüssel-Prüfung sitzt HIER (kein Herauslösen in eine eigene Funktion nötig,
       der Prüfer ist ohnehin schon inline). */
    pruefen: (m) => {
      if (!m || typeof m !== 'object') return { gueltig: false, grund: 'kein-objekt', verworfene: [] };
      const _rrVerworfen = [];
      for (const k of Object.keys(m)) {
        if (_RECHTSRAUM_MODUL_SCHLUESSEL.indexOf(k) < 0) _rrVerworfen.push({ schluessel: k, grund: 'unbekannt' });
      }
      const _rrKennung = rechtsraumKennung(m.rechtsraum);   // U2-ADR-477: String oder Liste
      if (!_rrKennung) return { gueltig: false, grund: 'rechtsraum', verworfene: _rrVerworfen };
      if (_rechtsraumCodeAbWerk(_rrKennung)) return { gueltig: false, grund: 'reserviert', verworfene: _rrVerworfen };
      if (m.quelle != null && !_rechtsraumQuelleGueltig(m.quelle)) return { gueltig: false, grund: 'quelle', verworfene: _rrVerworfen };
      if (!Number.isInteger(m.moduleVersion) || m.moduleVersion < 1) return { gueltig: false, grund: 'moduleVersion', verworfene: _rrVerworfen };
      const u = _rechtsraumModulUebersetzen(m);
      if (!u || !u.typen || !Object.keys(u.typen).length) return { gueltig: false, grund: 'typen', verworfene: _rrVerworfen.concat((u && u.verworfeneTypen) || []) };
      const listenGrund = _rechtsraumListenGrund(m);
      if (listenGrund) return { gueltig: false, grund: listenGrund, verworfene: _rrVerworfen.concat(u.verworfeneTypen || []) };
      /* 1.0a: ein `wortlaut` ist der laengste Text, den ein Modul mitbringt — er
         gehoert erst recht in eine benannte Sprache. */
      const sprGrund = _modulSpracheGrund(m);
      if (sprGrund) return { gueltig: false, grund: sprGrund, verworfene: _rrVerworfen.concat((u && u.verworfeneTypen) || []) };
      return { gueltig: true, grund: null, verworfene: _rrVerworfen.concat(u.verworfeneTypen || []) };
    },
    einbetten: (bestand, m) => _rechtsraumModulEinbetten(bestand, m),
    kennung: (m) => (m && rechtsraumKennung(m.rechtsraum)) || null,   // U2-ADR-477: der Schlüssel, nicht der Rohwert
  }),
  Object.freeze({
    typ: 'institutionsArt', slot: 'institutionsArten',
    pruefen: (m) => institutionsArtModulPruefen(m),
    einbetten: (bestand, m) => institutionsArtModulEinbetten(bestand, m),
    kennung: (m) => (m && m.herkunft) || null,
  }),
  /* Das elfte Register („blattformat", 07.09.2026) — wörtlicher Spiegel des
     sechsten (institutionsArt): `herkunft` als Kennung, kein Sonderweg. Setzt NUR die
     Papiergröße der fünf „Blatt"-Zeichenfunktionen (s. Kopfkommentar an blattformatModulPruefen);
     die Karte ('a6') ist eine KARTE, kein BLATT, und hängt an diesem Register nicht. */
  Object.freeze({
    typ: 'blattformat', slot: 'blattformatModule',
    pruefen: (m) => blattformatModulPruefen(m),
    einbetten: (bestand, m) => blattformatModulEinbetten(bestand, m),
    kennung: (m) => (m && m.herkunft) || null,
  }),
  /* Das vierte Register (U2-ADR-146, Glied 7). Es kam NACH dem Einlassweg und hat deshalb
     keinen eigenen gebaut — genau die Zusage, die U2-ADR-145 Punkt 1 gibt: ein Register
     unterscheidet sich in seiner Prüfung und seinem Slot, nicht im Weg hinein. */
  /* Bedingungskatalog (MyTerms v1-Schnitt, Teil B, 16.09.2026) — wörtlicher Spiegel von blattformat. */
  Object.freeze({
    typ: 'bedingungskatalog', slot: 'bedingungskatalogModule',
    pruefen: (m) => bedingungskatalogModulPruefen(m),
    einbetten: (bestand, m) => bedingungskatalogModulEinbetten(bestand, m),
    kennung: (m) => (m && m.herkunft) || null,
  }),
  Object.freeze({
    typ: 'format', slot: 'formatModule',
    pruefen: (m) => formatModulPruefen(m),
    einbetten: (bestand, m) => formatModulEinbetten(bestand, m),
    kennung: (m) => (m && m.format) || null,
  }),
  /* Das fünfte Register (A389). Es kam wie das vierte NACH dem Einlassweg und hat deshalb
     keinen eigenen gebaut — dieselbe Zusage wie U2-ADR-145 Punkt 1: ein Register
     unterscheidet sich in seiner Prüfung und seinem Slot, nicht im Weg hinein.
     Die Kennung ist die HERKUNFT des Bündels, nicht eine einzelne Bereichs-ID: ein
     Bündel bringt in aller Regel mehrere Bereiche mit, und beim Aktualisieren muss es
     als EIN Gegenstand ersetzt werden — sonst bliebe ein Bereich einer alten Fassung
     neben den neuen liegen. */
  Object.freeze({
    typ: 'bereich', slot: 'bereichsModule',
    pruefen: (m) => bereichsModulPruefen(m),
    einbetten: (bestand, m) => bereichsModulEinbetten(bestand, m),
    /* Mit Rueckfall auf die Herkunft (08.09.2026) — s. `_bereichsModulKennung`. Der
       Fassungsvergleich beim erneuten Andocken muss dieselbe Frage stellen wie das
       Einbetten, sonst vergleicht er eine andere Sache als er ersetzt. */
    kennung: (m) => _bereichsModulKennung(m),
  }),
  /* Das achte Register (U2-ADR-246, 04.09.2026) — wörtlicher Spiegel des fünften (Bereich).
     Kam wie das vierte/fünfte NACH dem Einlassweg und hat deshalb keinen eigenen gebaut. */
  Object.freeze({
    typ: 'situation', slot: 'situationsModule',
    pruefen: (m) => situationsModulPruefen(m),
    einbetten: (bestand, m) => situationsModulEinbetten(bestand, m),
    kennung: (m) => (m && m.herkunft) || null,
  }),
  /* Das neunte Register (U2-ADR-250, 04.09.2026) — wörtlicher Spiegel des achten (Situation).
     Kam wie das vierte/fünfte/achte NACH dem Einlassweg und hat deshalb keinen eigenen gebaut. */
  Object.freeze({
    typ: 'wizard', slot: 'wizardsModule',
    pruefen: (m) => wizardsModulPruefen(m),
    einbetten: (bestand, m) => wizardsModulEinbetten(bestand, m),
    kennung: (m) => (m && m.herkunft) || null,
  }),
  /* Das zehnte Register (U2-ADR-251, 04.09.2026) — wörtlicher Spiegel des neunten (Wizard).
     Kam wie das vierte/fünfte/achte/neunte NACH dem Einlassweg und hat deshalb keinen eigenen gebaut. */
  Object.freeze({
    typ: 'ereignisAchse', slot: 'ereignisAchseModule',
    pruefen: (m) => ereignisAchseModulPruefen(m),
    einbetten: (bestand, m) => ereignisAchseModulEinbetten(bestand, m),
    kennung: (m) => (m && m.herkunft) || null,
  }),
  /* Das dreizehnte Register (ANG1, 19.09.2026) — Angehörigen-Vorlagen, wörtlicher Spiegel des achten
     (Situation) für das EIGENE, PARALLELE Register: eine Vorlage bringt Blätter für die Vertrauensperson
     mit, keinen Anlass der Eigentümerin. Dieselben Vertrauensregeln wie bei den übrigen Modulen:
     der unsignierte Weg ist offen, die Vorlage trägt dann `ungeprueft: true` (sichtbar am Blatt) und
     kann kein ab-Werk-Blatt ersetzen; eine verifizierte Signatur (`ungeprueft: false`) darf es.
     Die Cache-Allowlist `_ANG_CACHE_ERLAUBT` kommt nur aus dem Bau — eine eingelesene Vorlage schaltet
     nichts frei. */
  Object.freeze({
    typ: 'angehoerigenVorlage', slot: 'angehoerigenVorlagenModule',
    pruefen: (m) => angehoerigenVorlagePruefen(m),
    einbetten: (bestand, m) => angehoerigenVorlageEinbetten(bestand, m),
    kennung: (m) => (m && m.herkunft) || null,
  }),
  /* Das sechste Register (A523, Zug 1 — 24.08.2026). Einziger Unterschied zu den ersten
     fünf: `nurGeprueft: true` — der unsignierte Weg ist für dieses Register versperrt,
     s. Kommentar an `brandingModulPruefen` und die Prüfung in `modulEinlassen` unten. */
  Object.freeze({
    typ: 'branding', slot: 'brandingModule',
    nurGeprueft: true,
    pruefen: (m) => brandingModulPruefen(m),
    einbetten: (bestand, m) => brandingModulEinbetten(bestand, m),
    kennung: (m) => (m && m.herkunft) || null,
  }),
  /* Das siebte Register („Siebtes Register — deklarative Vorlagen-Sprache für
     Logik-Module", 27.08.2026, Zug 1). Erstes Register für Frage-Antwort-/Auswertungslogik,
     nicht nur Daten-Kataloge — bleibt trotzdem reines JSON (kein eval/new Function), s.
     `logikModulPruefen` für die geschlossenen typ-Enums, die das garantieren. Kennung ist die
     `id`, nicht die `herkunft` (anders als bereich/branding) — ein Logik-Modul ist ein
     benanntes Einzelstück (wie „Erbschein-Vorbereitungsauszug"), kein Bündel mehrerer
     gleichartiger Einträge, das über die Herkunft ersetzt wird. */
  Object.freeze({
    typ: 'logikModul', slot: 'logikModule',
    pruefen: (m) => logikModulPruefen(m),
    einbetten: (bestand, m) => logikModulEinbetten(bestand, m),
    kennung: (m) => (m && m.id) || null,
  }),
  /* Das zwölfte Register (C3 Zug 2, 07.09.2026) — die Erscheinungs-Achse,
     wörtlicher Spiegel des sechsten (branding) OHNE `nurGeprueft`: Riegel-Matrix und
     Kennungsfrage stehen im Kopf-Kommentar an erscheinungModulPruefen/-Einbetten. */
  Object.freeze({
    typ: 'erscheinung', slot: 'erscheinungsModule',
    pruefen: (m) => erscheinungModulPruefen(m),
    einbetten: (bestand, m) => erscheinungModulEinbetten(bestand, m),
    kennung: (m) => (m && m.herkunft) || null,
  }),
  /* Das sechzehnte Register (U2-ADR-516, 29.10.2026) — der KI-Andockpunkt: ein signierter Verweis auf eine
     lokale Modelldatei. `nurGeprueft` wie branding; Feldliste und Riegel an lokalesModellModulPruefen. */
  Object.freeze({
    typ: 'lokalesModell', slot: 'lokaleModelle',
    nurGeprueft: true,
    pruefen: (m) => lokalesModellModulPruefen(m),
    einbetten: (bestand, m) => lokalesModellModulEinbetten(bestand, m),
    kennung: (m) => (m && m.id) || null,
  }),
  /* Das siebzehnte Register (Nachtrag zu U2-ADR-512, 29.11.2026) — die Gegenstelle für „An eine Stelle senden“. `nurGeprueft` wie
     branding und lokalesModell; Feldliste und Riegel an gegenstelleModulPruefen. */
  Object.freeze({
    typ: 'gegenstelle', slot: 'gegenstellenModule',
    nurGeprueft: true,
    pruefen: (m) => gegenstelleModulPruefen(m),
    einbetten: (bestand, m) => gegenstelleModulEinbetten(bestand, m),
    kennung: (m) => (m && m.id) || null,
  }),
]);
function _einlassRegisterFuer(typ) { return EINLASS_REGISTER.find(r => r.typ === typ) || null; }
